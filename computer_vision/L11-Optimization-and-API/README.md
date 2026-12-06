# Detector optimization and API rollback

**[Open the notebook](Lab_11_Hasan_Ibrahim_ITAI1378.ipynb)** · [Lab record](results/lab_record_derived.csv) · [Raw timings](results/benchmark_raw.json) · [API source](detection_api.py)

> Executed in a clean Colab CPU session on November 15, 2026. Student review/rewrite of the AI-assisted reflections is still required. No public deployment is claimed.

## Problem statement

Measure whether reducing detector input size improves latency enough to justify the observed quality change, then verify a local image-upload API contract and rehearse restoring the baseline configuration.

## Approach

The experiment holds the YOLOv8n weights, eight images, confidence threshold 0.25, CPU device, batch size 1, and `rect=False` constant. The only experimental setting changed is `imgsz`, from 640 to 320. Each condition receives 10 warmup calls and 104 timed calls. Timing wraps `model.predict` on images already in memory, so it includes preprocessing, inference, and postprocessing but excludes disk reads, model loading, drawing, and network transfer.

Quality is measured on eight COCO8 images containing 30 reference objects. A class-aware greedy matcher uses IoU ≥ 0.5 to count unmatched references as misses and unmatched predictions as false positives. This is a small fixture analysis, not COCO mAP evaluation.

## Results

| Input size | Median call time | p95 call time | Timed calls | Misses | False positives |
|---|---:|---:|---:|---:|---:|
| 640 | 226.38 ms | 380.59 ms | 104 | 11 | 5 |
| 320 | 61.27 ms | 98.81 ms | 104 | 18 | 7 |

![CPU call-time distributions for 640 and 320 input sizes.](results/timing_comparison.png)

The smaller input reduced the recorded median latency to about 27% of the baseline, while missing seven additional reference objects and adding two false positives. Weight size stayed 6.55 MB because the same model was used. The [per-image table](results/quality_per_image_derived.csv) records where the counts changed. Both CSV tables are derived from saved cloud outputs, not claimed as original runtime CSV downloads. The raw timing JSON contains the actual cloud timing arrays.

![Side-by-side detections at input sizes 640 and 320 on the image with the largest change in misses.](results/detection_comparison.png)

## Key findings and limits

The faster candidate trades detection quality for speed on this fixture. Repeating eight images 13 times provides 104 timing observations per condition, not 104 independent quality examples. All baseline timings preceded candidate timings, so runtime load and ordering effects were not eliminated. The results support investigating application-specific acceptance thresholds and a larger representative test set; they do not establish production readiness.

The saved execution includes passing tests for a valid image response, invalid and empty uploads returning HTTP 400, expected response fields, candidate activation, and rollback to the 640 baseline with full detection equality on the known image. FastAPI `TestClient` runs in process: these checks establish local behavior, not network latency or load capacity. Optional ONNX export was skipped.

## Technologies and dependencies

Python, Ultralytics YOLO, PyTorch, OpenCV, NumPy, pandas, Matplotlib, FastAPI, and HTTPX. Cloud output verifies Ultralytics 8.4.214, PyTorch 2.14.1+cpu, and FastAPI 0.141.1 on Linux x86_64 with two CPU cores; the raw export records one Torch thread. [requirements.txt](requirements.txt) pins the verified package versions where available and leaves other dependencies unpinned. The [environment notes](results/environment-recorded.txt) are not a complete package lock. Cloud Python version is unverified; inherited notebook metadata is not runtime evidence. See [cloud evidence](results/cloud_evidence.json) for checks and measurement provenance.

## Data and attribution

The notebook adapts the ITAI 1378 Lab 11 starter supplied by Patricia McManus. Its AI-assistance disclosure is retained. [COCO8](https://docs.ultralytics.com/datasets/detect/coco8/) is an Ultralytics testing subset of eight COCO images; see its documentation and the original COCO work by Lin et al. for attribution. The notebook downloads the public archive from the URL shown in its data-loading cell, then reads YOLO-format labels. Sample result figures are retained, but the dataset archive, full images/labels directory, and YOLO weights are excluded from this repository.

`YOLO('yolov8n.pt')` retrieves the model if it is not present. The executed model's SHA-256 is `f59b3d833e2ff32e194b5bb8e08d211dc7c5bdf144b90d2c8412c47ccfc83b36`; verify the hash when reproducing the recorded configuration.

## How to run

1. Open the notebook in a compatible Jupyter/Colab environment, using this project directory as the working directory. Install the listed libraries if needed; the notebook also includes a setup cell.
2. Run all cells in order. The first run downloads YOLOv8n weights and COCO8. The notebook writes `detection_api.py`, `active_config.json`, and the measurement files in its working directory.
3. Check the record table, timing/detection figures, and every PASS line. The final active configuration should be `cfg-640` with `imgsz=640`.
4. Save the executed notebook with outputs. If replacing the portfolio evidence with a new run, copy its measurement files into `results/` and update the README from those actual measurements.

All 14 code cells retain their actual cloud execution counts and outputs. Twelve saved PASS checks cover API behavior, candidate activation, rollback, and exported benchmark coverage. The notebook is byte-identical to the final canonical source; `detection_api.py` is extracted from its code and `active_config.json` reflects the demonstrated rollback baseline. No benchmark or API runtime was repeated for portfolio integration.

Colab execution and saving are complete. Personal review and publication/submission decisions remain; the API was exercised in-process with TestClient, not exposed as a public service.
