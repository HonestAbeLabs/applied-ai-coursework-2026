# Robotics - ITAI 2374

## Featured project

[PiDog Courtesy Greeter](courtesy_greeter/README.md) implements a bounded greeting based on a centered green card and ultrasonic distance. The state machine checks distinct frames, distance, cooldown and stale data.

Thirty software tests pass. The saved synthetic simulation has 150 observations, two greetings, an obstacle block and a latched stale-data fault. These are software measurements. No PiDog run, real sensor accuracy or physical stopping time is asserted. The supplied CSV marks hardware measurements PENDING.

## Run and dependencies

From `courtesy_greeter/`, run `python3 -m unittest -v test_greeter.py`. Python 3.10+ and the standard library suffice. `python3 run_greeter.py` runs simulation by default. Use the project README and hardware checklist for any later supervised robot work. The portfolio task did not arm the robot.

## Data and attribution

Simulation images and distances are synthetic. SunFounder robot APIs and example lineage are credited in the project's SOURCES.txt. Codex assisted the new code, software tests and documentation. Ibrahim must review, understand and credit his own subsequent edits and hardware trials.

## Earlier coursework and gaps

Lab 1 still needs readable actual Pi 5 evidence. Lab 2 needs calibration/assembly records and authentic observations. Lab 7 needs actual steps and reflection, with no unsupported autonomous-recovery claim. The retrospective midterm journal exists in the private review package, but its individual details need confirmation. Private video frames and correction documents are deliberately excluded from this public collection. Their existence does not establish that the new final project ran on hardware.

Shared repository course path: [robotics](https://github.com/HonestAbeLabs/applied-ai-coursework-2026/tree/main/robotics). The course folder is included in the verified public base snapshot, anonymously cloned and hash-matched by the main chat on December 6, 2026.
