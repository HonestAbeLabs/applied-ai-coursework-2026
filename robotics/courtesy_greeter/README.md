# PiDog Courtesy Greeter

AI-assisted Robotics final prototype for Ibrahim Hasan, ITAI 2374. Prepared December 6, 2026. **Software simulation is tested; real PiDog operation is pending.** This package does not establish independent student authorship. Ibrahim must inspect, understand and honestly identify his own subsequent changes and hardware work.

## Behavior

PiDog makes one short, quiet tail greeting when a centered green card is visible in three distinct camera frames AND the ultrasonic distance is 45-120 cm. It stays in its initial lying posture. Keeping the head still preserves the forward ultrasonic beam. Movement is a bounded three-position tail command at speed 20; no walking, head tracking, microphone, API key, remote command service, or cloud inference is used.

The visual cue is a green roughly rectangular connected component, 4-45% of the image, at least 75% filled, aspect ratio 0.6-1.7, horizontally centered. HSV thresholds are hue 0.22-0.45, saturation >=0.45 and value >=0.25. A similarly colored object can fool it; this is not identity recognition or authenticated consent. Test it in the real lighting before accepting results.

A distance <=35 cm blocks movement. Leaving the greeting zone or removing the card interrupts a greeting. Missing/invalid sensor data, stale data >0.8 s, repeated camera capture timestamps, and operator stop cause a latched stop. After a greeting, at least three no-card frames and the five-second cooldown after its one-second window are required before a new encounter.

## Run the software-only checks

Python 3.10+; no third-party packages for simulation or tests. From this folder:

```sh
python3 -m unittest -v test_greeter.py
python3 run_greeter.py
```

The default mode is simulation and never imports `pidog` or `picamera2`. The supplied `simulation_trace.jsonl` is a real software execution on a Mac using synthetic images and synthetic distances. It is NOT a hardware sensor log. Its expected result is two greetings followed by a stale-data FAULT. Output logs are created exclusively, so a previous experiment is never overwritten.

## Raspberry Pi preparation (operator present)

1. Confirm the actual robot is the Pi 5-compatible PiDog V2; the older Standard kit is not Pi 5-compatible. Verify the physical HAT/servo revision, power and assembly against SunFounder's guide. The local presentation is not proof of the installed revision.
2. Follow the official setup and calibration instructions linked in SOURCES.txt for the installed kit. Do not blindly replace working vendor libraries. The hardware adapter requires `Pidog.ultrasonic` with `read_distance()` or `read()`, a shared `sensory_lock`, `tail_move`, `body_stop`, `rgb_strip.set_mode`, and `close`. Unsupported versions fail closed and require adapter review.
3. Use Raspberry Pi OS with the vendor-supported PiDog/Robot HAT environment and Picamera2. Picamera2 is normally installed with the system package `python3-picamera2`. No additional vision package is needed. A virtual environment must expose these system/vendor packages.
4. Close other camera applications. Copy this folder onto the Pi and open a terminal in it. Run `python3 collect_environment.py --output environment_evidence.json`. This is read-only and does not import PiDog. Review this file before sharing it.
5. Read the one-page HARDWARE_RUN_CHECKLIST.pdf. Keep the calibrated robot on the floor in a clear supervised area. Keep fingers clear and the hardware power switch accessible.

## Deliberately arm one bounded hardware run

Run only while physically present:

```sh
sudo python3 run_greeter.py --mode robot --arm --operator-present --calibrated --seconds 60
```

The terminal then requires `ARM PIDOG`. **`Pidog()` can move servos during initialization; `close()` moves back to lie.** The flags are declarations by the operator, not automated evidence of calibration. Do not run the command remotely without someone at the robot. A missing library or sensor raises an error; do not bypass the guard to make the demo run.

Ctrl+C requests cleanup. Creating a file named `STOP` in this folder also requests a stop on the next supervisor iteration. For a physical or software failure, use the hardware power switch. Software stopping cannot remove servo torque or guarantee an immediate physical stop. Inspect the reason before manually removing a STOP file and restarting.

The polling target is 50 ms and stale-data threshold is 0.8 s; neither is a measured real-world stopping latency. Vendor calls and the OS can stall. An in-flight vendor servo command may finish after `body_stop()`. This is a supervised educational prototype, not a protective safety controller.

## Files

- `controller.py`: pure state machine with fresh-frame confirmation and latched faults.
- `vision.py`: RGB-to-HSV segmentation and connected-component geometry.
- `run_greeter.py`: simulation, log writer, operator gates, sensor workers and tail adapter.
- `test_greeter.py`: software tests, including negative inputs and mocked actuation.
- `collect_environment.py`: read-only Pi/model/software evidence collector.
- `simulation_trace.jsonl`, `simulation_console.txt`: actual simulation evidence.
- `SOURCES.txt`: upstream API and seeded-example references, with provenance.
- `hardware_results.csv`: unfilled physical experiment record. PENDING is not a result.

## Contribution boundary and final assessment

SunFounder supplies the robot drivers, calibration procedures, action concepts and seeded examples. The package adds a custom card-and-distance policy, connected-component visual gate, cooldown/release logic, freshness checks, arming gates, structured logs and software tests. These additions were generated with AI assistance. No independently authored contribution by Ibrahim has been verified in this preparation session. Record Ibrahim's actual code edits and hardware trials after they occur. Do not convert this distinction into a claim that he independently wrote the package.

The final requires a real robot demonstration and a live explanation without notes prepared by others. This package deliberately contains no presentation script. Ibrahim should study and modify the code, then explain the actual design and results in his own words. Final rubric acceptance and any requirement for a different kind of motion remain instructor decisions.
