# Visual monitoring agent: rules, memory, and zones

**[Open the notebook](Lab_09_Hasan_Ibrahim_ITAI1378.ipynb)** · [Results summary](results/summary.json) · [Saved outputs](results/saved_outputs.txt)

> Executed in a clean Colab CPU session on November 15, 2026. The seven AI-assisted responses retain their disclosure and student-review requirement. No real alert transmission occurred.

## Problem statement

Build and evaluate a simple educational visual-monitoring loop that perceives objects, applies explicit rules, and records a decision. Investigate how a cooldown and a restricted-area rule change repeated alerts.

## Approach

YOLOv8n supplies detections from public worker-area and store-aisle videos. Python rules filter by object class, confidence, and count. A five-second cooldown suppresses repeated person alerts. A rectangular-zone rule tests each detection's bottom-center point, treating it as an approximate feet location. A separate ReAct-style trace routes confidence ≥ 0.6 to `ALERT`, 0.3–0.6 to `HUMAN_REVIEW`, and lower values to `IGNORE`.

These actions are printed messages and local log records. The starter's phrase “Sent to a human” is simulated console output; nobody was contacted.

## Results

| Experiment | Recorded result | Meaning |
|---|---:|---|
| Basic person rule, first 20 seconds | 57 alerts | Repeated frame-level alerts, not 57 people or incidents |
| Five-second cooldown, same 20 seconds | 4 alerts | Memory reduced repeated notifications |
| Zone rule, first 40 seconds | 37 alerts | A different-duration run; not directly comparable to 57 |
| Zone rule, shared first 20 seconds | 12 alerts | Same-duration comparison with the basic rule |
| Store confidence decisions | 106 ALERT, 8 HUMAN_REVIEW, 7 IGNORE | Decisions about detected candidates, not unique shoppers |
| Cup target, first 30 seconds, confidence 0.4 | 0 alerts | A valid observed zero; it does not prove cups were absent |

![Restricted-zone preview from the public worker video, with the selected area outlined in red.](results/cell_20_output_00.png)

The [basic](results/basic_log.json), [memory](results/memory_log.json), [zone](results/zone_log.json), [cup](results/cup_log.json), and [decision](results/react_trace.json) logs preserve the observed run evidence. All ten explicit rule checks passed in the source execution, covering confidence/count boundaries, cooldown, inclusive zone membership, bottom-center geometry, escalation thresholds, and changing the object class.

## Key findings and limits

Memory and zone rules reduce repeated or out-of-area alerts by changing the decision policy, not by making the detector more accurate. Confidence routing provides a review branch but does not prove confidence is calibrated. Neither event-level ground truth nor operational safety performance was measured. This is an educational rule-based agent, not a validated safety system.

Both supplied videos have the same recorded frame rate, about 59.94 FPS. The starter uses a shared FPS variable for some timestamps; use per-video timing before adapting it to clips with different rates. The student should review the proposed application and the AI-assisted personal analysis rather than treating them as established preferences or experience.

## Technologies and dependencies

Python 3.13.18, Ultralytics 8.4.214, PyTorch 2.14.1+cpu, and OpenCV 5.0.0 were reported by the cloud runtime summary. See [recorded environment](results/environment-recorded.txt) and [cloud evidence](results/cloud_evidence.json). These are observed versions, not a full dependency lock. The notebook's inherited Python metadata is not authoritative runtime evidence.

## Data and attribution

The notebook adapts Patricia McManus's ITAI 1378 Lab 09 starter, with its credits and AI-assistance disclosure retained. Videos come from Intel IoT DevKit sample-videos contributors: [worker-zone-detection.mp4](https://github.com/intel-iot-devkit/sample-videos/blob/master/worker-zone-detection.mp4) and [store-aisle-detection.mp4](https://github.com/intel-iot-devkit/sample-videos/blob/master/store-aisle-detection.mp4). They are public sample footage, not personal recordings, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the source [license text](VIDEO_LICENSE.txt) is included. Modifications are sampled frames, detector overlays, and a drawn zone.

Full source videos and weights are excluded. The notebook's download function retrieves the video URLs shown in its `VIDEOS` dictionary; `YOLO('yolov8n.pt')` loads/downloads the model. [Source hashes](results/source_manifest.json) identify the files used for the recorded run.

## How to run

1. Open the notebook in a compatible Jupyter/Colab environment with this project directory as the working directory.
2. Run all cells in order. Setup installs the core libraries; the first run needs network access for missing public videos and YOLOv8n weights.
3. Inspect the basic/cooldown/zone comparisons and the decision trace. Confirm all ten final rule checks pass. The final cell writes logs and summary files to `outputs/`.
4. Save the notebook with outputs. If using a new run in the portfolio, refresh `results/` and its documented measurements from that actual run.

The notebook is an exact copy of the final canonical source after clean Colab CPU restart and run-all. All 12 code cells and seven embedded figures retain their actual cloud outputs. Logs, source hashes, and runtime summary are copied from the cloud exports, including the obtained empty cup log. No experiment was rerun for portfolio integration.

Colab execution and saving are complete. Student review of the AI-assisted responses and final publication/submission decisions remain; no real alert transmission, public deployment, or Canvas submission is claimed.
