# Robotics — ITAI 2374

## Problem and approach
The [Courtesy Greeter](courtesy_greeter/README.md) implements a bounded tail-greeting controller for a centered green card and distance checks. HSV detection, distinct-frame tracking, cooldown and a latched sensor-fault stop are implemented in Python.

## Recorded software results
Thirty software tests pass. A trace with synthetic images and distances produces two greetings followed by a stale-data fault. These are software results, not measurements from a physical PiDog. No real hardware run or calibration record is documented.

## Run, data and dependencies
Python 3.10+ runs the tests and default simulation without robot libraries. See the project README for commands and separate supervised hardware prerequisites. Synthetic inputs are generated locally; no private video frames or personal records are distributed.

## Sources and limits
SunFounder documentation and source lineage are credited in SOURCES.txt. Codex assisted code, tests and documentation; independent student authorship is not established. This collection does not establish completion of physical labs, narrated demonstrations or a hardware final project.

[Public course folder](https://github.com/HonestAbeLabs/applied-ai-coursework-2026/tree/main/robotics).
