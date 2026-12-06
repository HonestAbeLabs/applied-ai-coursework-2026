# L06 — Object Detection and Image Segmentation

> Submitted L06 notebook with explicit AI-assistance disclosure. Waste classification is the selected project direction; this notebook demonstrates pretrained detection and segmentation.

## Problem statement

Compare what pretrained detection, instance segmentation, and box-prompted segmentation reveal in two demonstration images. Explore confidence thresholds and intersection over union (IoU) without treating visual plausibility as a dataset accuracy measure.

## Approach

The [executed notebook](Lab_06_Hasan_Ibrahim_ITAI1378.ipynb) uses YOLO11n for boxes and class predictions, YOLO11n-seg for instance masks, and SAM 2.1 small for masks prompted by five YOLO boxes. The package's bus and Zidane sample images provide reproducible inputs. All 15 code cells have saved execution counts, with no saved errors and ten embedded PNGs.

## Recorded results

| Observation | Saved result |
|---|---|
| Bus detections at confidence 0.10 / 0.25 / 0.70 | 6 / 5 / 4 |
| Zidane detections at confidence 0.25 | Two people (0.843, 0.771) and one tie (0.457) |
| YOLO segmentation masks | Six on bus image; three on Zidane image |
| SAM box prompts → masks | Five → five; semantic class labels are not attributed to SAM |
| Illustrative box IoUs | 0.9025, 0.285714, 0.025 |

See [run summary](outputs/run_summary.json), [execution audit](outputs/execution_validation.json), [saved output text](results/saved_outputs.txt), and [image provenance](results/image_manifest.json). Original run images are retained in `outputs/`; `results/` PNGs exactly reproduce the notebook's embedded images. Portfolio assembly did not rerun inference.

![Confidence threshold comparison](results/threshold_comparison.png)

![Box-prompted SAM masks](results/sam_masks.png)

![Computed overlap illustrations](results/iou_visualization.png)

## Findings and limitations

Increasing the threshold reduced the number of reported detections on this sample. Boxes locate objects, while masks show their pixel extent. SAM produces prompted masks; the YOLO prompts supply the object boxes rather than SAM assigning semantic classes.

These counts are not ground-truth precision, recall, mAP, or segmentation accuracy. There is no labeled evaluation set, controlled speed benchmark, model training, or deployment validation. The retained starter discussion about detection speed is conceptual; this run does not measure a controlled detector-versus-segmenter speed difference. Q10 records the student's selected Waste Classification Recycling Helper. Its 85% accuracy and sub-second latency targets describe planned work; they are not outcomes measured in this L06 notebook.

## Technologies and dependencies

Recorded CPU environment: Python 3.14.3, Ultralytics 8.4.211, PyTorch 2.15.0, NumPy, Pillow, Matplotlib, and Jupyter. The [recorded environment](results/environment-recorded.txt) is a snapshot, not a guarantee that every package is needed on another platform.

## Data, models, and attribution

The instructor's L06 starter structure and credits are retained in the notebook, together with explicit assistance and revision notes. Inputs are Ultralytics' packaged `bus.jpg` and `zidane.jpg` demonstration assets; “custom” in the recorded filenames means the second example, not a student-owned photograph. Official pretrained YOLO11n, YOLO11n-seg, and SAM 2.1 small weights are downloaded by Ultralytics when absent. Review the upstream [Ultralytics repository and license](https://github.com/ultralytics/ultralytics), [YOLO11 documentation](https://docs.ultralytics.com/models/yolo11/), and [SAM 2 documentation](https://docs.ultralytics.com/models/sam-2/). Full datasets and weights are excluded from this package.

## How to run

1. Create an isolated Python environment and install `ultralytics==8.4.211`, Jupyter, and the plotting/image dependencies above. Use the recorded versions when exact environment reproduction is needed.
2. Start Jupyter from this project directory and open the notebook. Run all cells in order on a CPU kernel.
3. Allow network access for initial package and official model downloads. The notebook creates local `assets/`, `outputs/`, and `.runtime/` directories and copies sample images from the installed package.
4. Inspect the regenerated outputs and JSON summary. Version/platform changes can change predictions; compare against this recorded run rather than expecting universal counts.
5. Read the assistance disclosure and distinguish the measured L06 demonstration results from the selected project's future targets.
