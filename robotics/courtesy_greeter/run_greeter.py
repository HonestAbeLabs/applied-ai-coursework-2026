#!/usr/bin/env python3
"""Default = simulation. Only --mode robot, gates and interactive phrase arm it."""
import argparse
from dataclasses import asdict
from datetime import datetime, timezone
import json
import math
from pathlib import Path
import sys
import threading
import time

from controller import Controller, Observation
from vision import detect_card, fixture


class JsonLog:
    def __init__(self, path, mode):
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        # Do not overwrite an earlier experiment's evidence.
        self.file = open(path, "x", encoding="utf-8")
        self.mode = mode

    def write(self, kind, **data):
        row = dict(utc=datetime.now(timezone.utc).isoformat(), mode=self.mode, kind=kind, **data)
        self.file.write(json.dumps(row, allow_nan=False) + "\n")
        self.file.flush()

    def close(self):
        self.file.close()


def simulate(log):
    """Two complete encounters, near obstacle, then a stale-camera fault."""
    controller = Controller()
    greets = 0
    transitions = []
    previous = None
    for i in range(150):
        now = round(i * 0.1, 3)
        # Pixel detector is actually executed, not replaced with a card boolean.
        kind = "green" if (10 <= i <= 39 or 75 <= i <= 104) else "red"
        detection = detect_card(fixture(kind))
        distance = 25.0 if 45 <= i <= 54 else 80.0
        sampled = now if i < 135 else now - 1.0
        obs = Observation(sampled, i, distance, detection.card)
        decision = controller.decide(obs, now)
        greets += decision.command == "greet"
        log.write("decision", elapsed_s=now, observation=asdict(obs),
                  vision=asdict(detection), decision=asdict(decision))
        if decision.state != previous:
            transitions.append([now, decision.state, decision.reason])
            print(f"{now:5.1f}s {decision.state:11} {decision.reason}")
            previous = decision.state
    result = dict(greetings=greets, final_state=controller.state,
                  expected_greetings=2, expected_final_state="FAULT", transitions=transitions,
                  physical_robot_executed=False)
    result["passed"] = greets == 2 and controller.state == "FAULT"
    log.write("summary", **result)
    return result


class SampleWorkers:
    """Independent workers let the supervisor detect a blocked sensor read.

    This is software fault detection, not a certified emergency stop. No process
    can guarantee braking during OS, driver, supply, or mechanical failure.
    """
    def __init__(self, dog, camera):
        self.dog, self.camera = dog, camera
        self.lock = threading.Lock()
        self.halt = threading.Event()
        self.distance = (None, -1.0)
        self.image = (None, -1.0, -1)
        self.error = None
        self.threads = []

    def start(self):
        for target in (self.range_loop, self.camera_loop):
            t = threading.Thread(target=self.guarded, args=(target,), daemon=True)
            self.threads.append(t)
            t.start()

    def guarded(self, target):
        try:
            target()
        except Exception as exc:
            with self.lock:
                self.error = type(exc).__name__ + ": " + str(exc)

    def range_loop(self):
        # Current SunFounder source provides a lock shared with its own reader.
        # Direct reading avoids accepting an unchanged cached distance forever.
        sensor = self.dog.ultrasonic
        method = getattr(sensor, "read_distance", None) or getattr(sensor, "read", None)
        if not callable(method):
            raise RuntimeError("Unsupported ultrasonic API: no read/read_distance")
        sensor_lock = getattr(self.dog, "sensory_lock", None)
        if sensor_lock is None:
            raise RuntimeError("Unsupported PiDog build: no sensory_lock; review adapter")
        while not self.halt.is_set():
            started = time.monotonic()
            # The timestamp precedes the read; a slow read cannot look fresh.
            with sensor_lock:
                value = float(method())
            if not math.isfinite(value):
                value = None
            with self.lock:
                self.distance = value, started
            self.halt.wait(0.1)

    def camera_loop(self):
        previous_sensor_timestamp = -1
        frame_id = 0
        while not self.halt.is_set():
            started = time.monotonic()
            request = self.camera.capture_request()
            try:
                sensor_timestamp = request.get_metadata().get("SensorTimestamp")
                if sensor_timestamp is None or sensor_timestamp <= previous_sensor_timestamp:
                    raise RuntimeError("Missing/repeated camera SensorTimestamp")
                previous_sensor_timestamp = sensor_timestamp
                # BGR888 produces RGB triples (Picamera2 manual Appendix A).
                rgb = request.make_array("main")[::4, ::4, :3].tolist()
                detection = detect_card(rgb)
            finally:
                request.release()
            frame_id += 1
            with self.lock:
                self.image = detection, started, frame_id
            self.halt.wait(0.1)

    def snapshot(self, operator_stop=False):
        with self.lock:
            distance, range_at = self.distance
            detection, camera_at, frame_id = self.image
            error = self.error
        observation = Observation(min(range_at, camera_at), frame_id, distance,
                                  detection.card if detection else False,
                                  detection is not None and error is None, operator_stop)
        return observation, detection, error

    def stop(self):
        self.halt.set()
        for t in self.threads:
            t.join(timeout=0.3)


class MotionAdapter:
    """Only tail movement. Head stays still so the ultrasonic beam stays aligned."""
    def __init__(self, dog):
        self.dog = dog
        self.moving = False
        self.color = None

    def apply(self, decision):
        if decision.command == "greet":
            if self.moving:
                raise RuntimeError("Refusing to queue overlapping greetings")
            self.moving = True
            self.dog.tail_move([[-12], [12], [0]], immediately=True, speed=20)
        elif decision.command == "stop" and self.moving:
            self.dog.body_stop()
            self.moving = False
        color = {"GREETING": "green", "CONFIRMING": "yellow", "WAITING": "blue",
                 "COOLDOWN": "white", "BLOCKED": "red", "FAULT": "red",
                 "STOPPED": "red"}[decision.state]
        if color != self.color:
            self.dog.rgb_strip.set_mode("breath", color=color, bps=1, brightness=0.25)
            self.color = color


def robot_run(args, log):
    # Imports that may reach hardware occur only after all operator gates.
    from picamera2 import Picamera2
    from pidog import Pidog
    camera = None
    dog = None
    workers = None
    try:
        camera = Picamera2()
        camera.configure(camera.create_preview_configuration(
            main={"size": (320, 240), "format": "BGR888"}, buffer_count=2))
        camera.start()
        # Pidog() can move servos into an initial pose, and calibrate the IMU.
        dog = Pidog()
        for name in ("tail_move", "body_stop", "close"):
            if not callable(getattr(dog, name, None)):
                raise RuntimeError("Unsupported PiDog API: missing " + name)
        if not hasattr(dog, "rgb_strip"):
            raise RuntimeError("RGB board unavailable")
        until = time.monotonic() + 3
        while not hasattr(dog, "ultrasonic") and time.monotonic() < until:
            time.sleep(0.05)
        if not hasattr(dog, "ultrasonic"):
            raise RuntimeError("Ultrasonic initialization failed")
        dog.body_stop()
        workers = SampleWorkers(dog, camera)
        workers.start()
        until = time.monotonic() + 3
        while time.monotonic() < until:
            obs, _, error = workers.snapshot()
            if error:
                raise RuntimeError(error)
            if obs.camera_ok and obs.distance_cm is not None:
                break
            time.sleep(0.05)
        controller = Controller()
        actuator = MotionAdapter(dog)
        start = time.monotonic()
        previous = None
        while time.monotonic() - start < args.seconds:
            now = time.monotonic()
            obs, detection, error = workers.snapshot(Path(args.stop_file).exists())
            decision = controller.decide(obs, now)
            actuator.apply(decision)
            log.write("decision", elapsed_s=round(now-start, 4), observation=asdict(obs),
                      vision=asdict(detection) if detection else None,
                      sensor_error=error, decision=asdict(decision))
            if decision.state != previous:
                print(decision.state, decision.reason, flush=True)
                previous = decision.state
            if decision.state in ("FAULT", "STOPPED"):
                break
            time.sleep(0.05)
        log.write("run_end", state=controller.state, physical_robot_executed=True)
        return 1 if controller.state == "FAULT" else 0
    except KeyboardInterrupt:
        log.write("operator_interrupt")
        return 0
    finally:
        # close() itself returns the robot to lie: keep the area clear.
        try:
            if dog is not None:
                try:
                    dog.body_stop()
                finally:
                    if workers is not None:
                        workers.stop()
                    dog.close()
        finally:
            if camera is not None:
                try:
                    camera.stop()
                finally:
                    camera.close()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--mode", choices=("sim", "robot"), default="sim")
    p.add_argument("--log", default=None)
    p.add_argument("--seconds", type=float, default=60.0)
    p.add_argument("--arm", action="store_true")
    p.add_argument("--operator-present", action="store_true")
    p.add_argument("--calibrated", action="store_true")
    p.add_argument("--stop-file", default="STOP")
    args = p.parse_args()
    if not math.isfinite(args.seconds) or not 1 <= args.seconds <= 120:
        p.error("--seconds must be 1-120")
    if args.mode == "robot":
        if not (args.arm and args.operator_present and args.calibrated):
            p.error("robot mode requires --arm --operator-present --calibrated")
        if Path(args.stop_file).exists():
            p.error("STOP file exists; inspect reason before manually removing it")
        if not sys.stdin.isatty():
            p.error("robot mode requires an interactive operator terminal")
        print("Initialization and shutdown can move servos. Calibrated PiDog V2/Pi 5 only.")
        print("Floor-level clear area; physical power switch within reach; no unattended run.")
        if input("Type ARM PIDOG to continue: ") != "ARM PIDOG":
            p.error("arming cancelled")
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    log = JsonLog(args.log or f"logs/{args.mode}_{stamp}.jsonl", args.mode)
    try:
        log.write("run_start", ai_assisted=True, results_require_operator_review=True)
        if args.mode == "sim":
            result = simulate(log)
            return 0 if result["passed"] else 1
        return robot_run(args, log)
    except Exception as exc:
        log.write("error", error_type=type(exc).__name__, error=str(exc))
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    finally:
        log.close()


if __name__ == "__main__":
    raise SystemExit(main())
