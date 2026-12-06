"""Software-only tests: synthetic pixels, policy inputs and mocked PiDog calls."""
import math
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

from controller import Controller, Observation
from run_greeter import MotionAdapter, SampleWorkers
from vision import detect_card, fixture


def obs(t, frame=None, distance=80.0, card=True, **kwargs):
    return Observation(t, int(round(t*10)) if frame is None else frame, distance, card, **kwargs)


def start_greeting(controller):
    controller.decide(obs(0), 0)
    controller.decide(obs(0.1), 0.1)
    return controller.decide(obs(0.2), 0.2)


class PolicyTests(unittest.TestCase):
    def setUp(self):
        self.c = Controller()

    def test_requires_three_distinct_frames(self):
        self.assertEqual(self.c.decide(obs(0), 0).command, "stop")
        self.assertEqual(self.c.decide(obs(0.1), 0.1).command, "stop")
        self.assertEqual(self.c.decide(obs(0.2), 0.2).command, "greet")

    def test_repeated_frame_does_not_confirm(self):
        for i in range(20):
            self.assertNotEqual(self.c.decide(obs(i*.1, frame=1), i*.1).command, "greet")

    def test_near_obstacle_blocks_even_with_card(self):
        for i in range(20):
            self.assertEqual(self.c.decide(obs(i*.1, distance=35), i*.1).state, "BLOCKED")

    def test_zone_boundaries(self):
        for distance, expected in ((44.9, False), (45, True), (120, True), (120.1, False)):
            with self.subTest(distance=distance):
                c = Controller()
                for i in range(3):
                    d = c.decide(obs(i*.1, distance=distance), i*.1)
                self.assertEqual(d.command == "greet", expected)

    def test_missing_consent_never_greets(self):
        for i in range(30):
            self.assertEqual(self.c.decide(obs(i*.1, card=False), i*.1).command, "stop")

    def test_fault_latches(self):
        self.assertEqual(self.c.decide(obs(0, distance=-1), 0).state, "FAULT")
        self.assertEqual(start_greeting(self.c).state, "FAULT")

    def test_invalid_distances(self):
        for distance in (None, -1, 0, 1.99, 400.01, math.nan, math.inf):
            with self.subTest(distance=distance):
                self.assertEqual(Controller().decide(obs(0, distance=distance), 0).state, "FAULT")

    def test_camera_failure_and_staleness(self):
        self.assertEqual(Controller().decide(obs(0, camera_ok=False), 0).state, "FAULT")
        self.assertEqual(Controller().decide(obs(0), .81).state, "FAULT")

    def test_future_and_nan_sample_time(self):
        self.assertEqual(Controller().decide(obs(1), 0).state, "FAULT")
        self.assertEqual(Controller().decide(Observation(math.nan, 0, 80, True), 0).state, "FAULT")

    def test_clock_reversal_and_nan(self):
        self.c.decide(obs(1), 1)
        self.assertEqual(self.c.decide(obs(.5), .5).state, "FAULT")
        self.assertEqual(Controller().decide(obs(0), math.nan).state, "FAULT")

    def test_frame_counter_reversal(self):
        self.c.decide(obs(0, frame=5), 0)
        self.assertEqual(self.c.decide(obs(.1, frame=4), .1).state, "FAULT")

    def test_estop_is_latched(self):
        start_greeting(self.c)
        d = self.c.decide(obs(.3, operator_stop=True), .3)
        self.assertEqual((d.state, d.command), ("STOPPED", "stop"))
        self.assertEqual(self.c.decide(obs(.4), .4).state, "STOPPED")

    def test_obstacle_interrupts_motion(self):
        start_greeting(self.c)
        d = self.c.decide(obs(.3, distance=20), .3)
        self.assertEqual((d.state, d.command), ("BLOCKED", "stop"))

    def test_lost_card_interrupts_motion(self):
        start_greeting(self.c)
        self.assertEqual(self.c.decide(obs(.3, card=False), .3).command, "stop")

    def test_out_of_zone_interrupts_motion(self):
        start_greeting(self.c)
        self.assertEqual(self.c.decide(obs(.3, distance=130), .3).command, "stop")

    def test_greeting_has_time_limit(self):
        start_greeting(self.c)
        self.assertEqual(self.c.decide(obs(.3), .3).command, "hold")
        self.assertEqual(self.c.decide(obs(1.21), 1.21).command, "stop")

    def test_held_card_never_repeats(self):
        start_greeting(self.c)
        for i in range(3, 150):
            self.assertNotEqual(self.c.decide(obs(i*.1), i*.1).command, "greet")

    def test_release_and_cooldown_allow_second_encounter(self):
        start_greeting(self.c)
        for i in range(3, 70):
            self.c.decide(obs(i*.1, card=False), i*.1)
        for i in range(70, 73):
            d = self.c.decide(obs(i*.1), i*.1)
        self.assertEqual(d.command, "greet")

    def test_release_without_cooldown_cannot_repeat(self):
        start_greeting(self.c)
        for i in range(3, 6):
            self.c.decide(obs(i*.1, card=False), i*.1)
        for i in range(6, 60):
            self.assertNotEqual(self.c.decide(obs(i*.1), i*.1).command, "greet")

    def test_short_false_detection_is_rejected(self):
        for i, card in enumerate((True, True, False, True, True, False)):
            self.assertNotEqual(self.c.decide(obs(i*.1, card=card), i*.1).command, "greet")


class VisionTests(unittest.TestCase):
    def test_accepts_centered_green_rectangle(self):
        d = detect_card(fixture())
        self.assertTrue(d.card)
        self.assertAlmostEqual(d.area_fraction, 400/(64*48))

    def test_negative_fixtures(self):
        for kind in ("red", "blue", "dark", "background", "noise", "offcenter", "blank"):
            with self.subTest(kind=kind):
                self.assertFalse(detect_card(fixture(kind)).card)

    def test_bad_shapes(self):
        for frame in ([], [[(0, 0, 0)]], [[(0, 0)]*8]*8):
            with self.assertRaises(ValueError):
                detect_card(frame)

    def test_nonfinite_pixels_rejected(self):
        for value in (math.nan, math.inf, -1, 256):
            frame = fixture()
            frame[0][0] = (value, 1, 1)
            with self.assertRaises(ValueError):
                detect_card(frame)


class AdapterTests(unittest.TestCase):
    def test_tail_only_bounded_movement(self):
        dog = Mock()
        a = MotionAdapter(dog)
        c = Controller()
        a.apply(start_greeting(c))
        dog.tail_move.assert_called_once_with([[-12], [12], [0]], immediately=True, speed=20)
        dog.head_move.assert_not_called()
        dog.legs_move.assert_not_called()
        dog.do_action.assert_not_called()
        a.apply(c.decide(obs(.3, distance=20), .3))
        dog.body_stop.assert_called_once()

    def test_no_action_queue_growth_while_greeting(self):
        dog = Mock()
        a = MotionAdapter(dog)
        c = Controller()
        a.apply(start_greeting(c))
        for i in range(3, 10):
            a.apply(c.decide(obs(i*.1), i*.1))
        self.assertEqual(dog.tail_move.call_count, 1)

    def test_worker_error_invalidates_camera(self):
        w = SampleWorkers(None, None)
        w.distance = (80, 0)
        w.image = (detect_card(fixture()), 0, 1)
        w.error = "camera disconnected"
        observation, _, _ = w.snapshot()
        self.assertEqual(Controller().decide(observation, 0).state, "FAULT")

    def test_snapshot_uses_older_sensor_timestamp(self):
        w = SampleWorkers(None, None)
        w.distance = (80, 0)
        w.image = (detect_card(fixture()), 1, 1)
        observation, _, _ = w.snapshot()
        self.assertEqual(Controller().decide(observation, 1).state, "FAULT")

    def test_cli_cannot_arm_accidentally(self):
        p = subprocess.run([sys.executable, "run_greeter.py", "--mode", "robot"],
                           capture_output=True, text=True, cwd=Path(__file__).parent)
        self.assertNotEqual(p.returncode, 0)
        self.assertIn("requires --arm", p.stderr)

    def test_full_simulation_and_no_log_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"sim.jsonl"
            args = [sys.executable, "run_greeter.py", "--log", str(path)]
            p = subprocess.run(args, capture_output=True, text=True, cwd=Path(__file__).parent)
            self.assertEqual(p.returncode, 0, p.stderr)
            self.assertIn('"passed": true', path.read_text())
            original = path.read_bytes()
            p = subprocess.run(args, capture_output=True, text=True, cwd=Path(__file__).parent)
            self.assertNotEqual(p.returncode, 0)
            self.assertEqual(original, path.read_bytes())


if __name__ == "__main__":
    unittest.main(verbosity=2)
