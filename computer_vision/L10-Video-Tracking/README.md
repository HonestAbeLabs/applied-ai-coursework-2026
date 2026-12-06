# Video tracking: one baseline and one setting change

**[Open the notebook](Lab_10_Hasan_Ibrahim_ITAI1378.ipynb)** · [Metrics](results/metrics.json) · [Configuration record](lab10_config_record.json) · [Saved outputs](results/saved_outputs.txt)

> Executed in a clean Colab CPU session on November 15, 2026. All six AI-assisted responses retain their disclosure and student-review requirement. No deployed tracking system is claimed.

## Problem statement

Compare object-tracking behavior on the same camera clip before and after changing one ByteTrack setting. Examine track fragmentation, timing, and sampled zone occupancy without confusing track IDs with the number or identity of people.

## Approach

The notebook analyzes the 28–58-second segment of a public worker-area video. YOLOv8n detects only the person class. A stride of six samples approximately 9.99 frames per second from the 59.94 FPS source, producing 300 analyzed frames per run. A fresh model/tracker is created for each run. The only changed configuration value is `match_thresh`, from 0.8 to 0.5; the [baseline](baseline_bytetrack.yaml) and [changed](changed_bytetrack.yaml) settings are included.

The notebook summarizes each track's first/last timestamp, box count, and span; plots timelines; compares three matching timestamps; and estimates zone dwell by counting sampled bottom-center points inside a rectangle and multiplying by the sampled interval.

## Results

| Measure | Baseline, match_thresh 0.8 | Changed, match_thresh 0.5 |
|---|---:|---:|
| Analyzed frames | 300 | 300 |
| Track IDs | 4 | 14 |
| Tracks spanning less than one second | 0 | 8 |
| IDs entering the zone | 4 | 4 |
| Total sampled dwell across IDs | 10.8108 s | 10.8108 s |
| Median tracking-call time | 113.68 ms | 115.92 ms |
| p95 tracking-call time | 187.56 ms | 190.48 ms |
| Measured calls below 100 ms | 0/300 | 0/300 |

![Baseline track timeline with four track IDs.](results/cell_15_output_00.png)

![Changed-setting timeline with fourteen track IDs and more short tracks.](results/cell_17_output_01.png)

The saved verification output confirms identical analyzed timestamps across runs. The actual cloud track CSVs, full changed-summary CSV, raw timing arrays, and `analyzed_frames.json` were not retrieved; earlier local files are not substitutes. The [baseline summary](results/baseline_summary_from_display.csv) is derived from the complete saved table. The [baseline dwell](results/baseline_dwell_from_display_rounded.csv) and [changed dwell](results/changed_dwell_from_display_rounded.csv) tables are derived from printed dictionaries rounded to one decimal. See [data origin and limits](results/DATA_ORIGIN.txt). Side-by-side comparisons use 34.1, 35.8, and 48.01 seconds.

## Key findings and limits

The changed setting produced more IDs and more short tracks on this clip; that pattern is consistent with increased fragmentation, but track counts alone are not an accuracy score. Static snapshots cannot prove identity continuity, and there are no annotated ground-truth tracks here. The unchanged aggregate dwell does not show that individual identities or event attribution were correct.

None of the 300 measured calls in either run finished below 100 ms. The cloud tracking calls alone could not sustain the target of approximately ten analyzed frames per second, even before video decoding and thumbnail creation. These timings depend on the runtime; completing a prerecorded clip does not establish real-time performance. Sampled feet-point occupancy is an approximation, not verified attendance or a count of unique workers. The analysis distinguishes measured call times from future performance guarantees.

## Technologies and dependencies

Python, Ultralytics YOLO 8.4.211, ByteTrack, OpenCV, PyTorch, NumPy, pandas, Matplotlib, PyYAML, and LAP. The notebook pins Ultralytics in its setup cell. The [recorded environment notes](results/environment-recorded.txt) identify the verified Ultralytics pin. Full cloud package versions and Python version were not verified; inherited notebook language metadata does not establish them. Integration did not rerun tracking or benchmark calls.

## Data and attribution

The notebook adapts Patricia McManus's ITAI 1378 Lab 10 starter and retains its AI-assistance disclosure. Source footage is Intel IoT DevKit sample-videos contributors' [worker-zone-detection.mp4](https://github.com/intel-iot-devkit/sample-videos/blob/master/worker-zone-detection.mp4), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [VIDEO_LICENSE.txt](VIDEO_LICENSE.txt). The lab samples the 28–58-second segment, creates half-size thumbnails, and adds boxes, track IDs, and zone overlays. It is not a personal recording.

The full video and YOLOv8n model weights are not included. The notebook downloads the source URL in its video-loading cell and loads/downloads `yolov8n.pt`.

## How to run

1. Open the notebook in a compatible Jupyter/Colab environment, using this project directory as the working directory.
2. Run all cells in order. The setup cell installs the listed core dependencies; network access is needed for missing public assets and packages.
3. Inspect both timelines, the three timestamp comparisons, summaries, dwell outputs, and configuration record. The final assertions check stride, 300 frames per run, identical analyzed indices, a single changed setting, and zone boundaries.
4. Save the notebook with outputs. Reruns create CSVs and JSON under `outputs/`; refresh portfolio `results/` from new measurements if replacing the recorded evidence.

The final notebook contains 13 executed code cells, no saved errors, and eight cloud figures. It is byte-identical to the final canonical source. Colab upload, Drive save, and clean restart/run-all are complete; the saved notebook was retrieved through the Drive connector. No tracking or benchmark inference was repeated for portfolio integration.

Student review and publication/submission decisions remain. AI-assistance disclosure and the limitations of the sampled tracking experiment are retained. No deployed system or Canvas submission is claimed.
