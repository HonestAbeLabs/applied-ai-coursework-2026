# Chihuahua or muffin: CNN experiments

**[Executed notebook](Lab05_CNN_Chihuahua_Muffin.ipynb)** · [Experiment table](results/summary.csv) · [Completed reflective journal](L05_Ibrahim_Hasan_ITAI_1378.pdf)

> Executed CNN experiments and completed reflective journal. AI assistance is explicitly disclosed; the reflection connects the recorded results to confirmed dealership inventory work.

## Problem statement

Classify 64 × 64 RGB images as Chihuahuas or muffins, measure how epochs, learning rate, and architecture affect validation performance, and compare a CNN with a multilayer perceptron while distinguishing historical submissions from fresh experiments.

## Approach

The baseline has three convolution/ReLU/max-pooling blocks with 32, 64, and 128 channels, then a 512-unit dense layer, ReLU, dropout, and two logits. Fresh experiments use seed 42 and 120 training / 30 validation images. Training uses augmentation; validation does not. Separate variants increase 10 to 20 epochs, reduce Adam's learning rate from 0.001 to 0.0001, or add a fourth convolution/pooling block. The extra block also shrinks the dense input, changing parameter count as well as depth.

Two fresh MLP comparisons use the earlier lab's architecture: original three-epoch SGD settings, and a run matching the CNN's preprocessing, Adam, and ten-epoch budget. Results are measured at the specified final epoch, without selecting the best validation epoch afterward.

## Results — fresh repair run

| Configuration | Validation accuracy | Correct / 30 | Training time | Validation time |
|---|---:|---:|---:|---:|
| Baseline CNN, 10 epochs, Adam 0.001 | 93.33% | 28 | 2.37 s | 0.29 s |
| CNN, 20 epochs | 96.67% | 29 | 4.46 s | 0.59 s |
| CNN, Adam 0.0001, 10 epochs | 90.00% | 27 | 2.29 s | 0.29 s |
| CNN, four convolution blocks | 93.33% | 28 | 2.32 s | 0.31 s |
| MLP, original settings | 93.33% | 28 | 0.15 s | 0.03 s |
| MLP, matched preprocessing/optimizer/budget | 80.00% | 24 | 0.53 s | 0.11 s |

These single CPU timings include data loading/augmentation within training and time validation separately. Setup and plotting are excluded; concurrent workloads can affect them.

![Validation accuracy and cross-entropy curves for the six fresh runs.](results/learning_curves.png)

The baseline confusion matrix is `[[15, 2], [0, 13]]`, with rows/columns ordered Chihuahua, muffin. Both errors are Chihuahuas predicted as muffins. The four-block variant instead misclassifies two muffins as Chihuahuas and reduces parameters from 4,289,090 to 1,290,946. [Per-image predictions](results/predictions.json) and [complete histories and metrics](results/experiments.json) support the reported results.

![Two baseline errors: Chihuahua images 44.jpg and 67.jpg predicted as muffins.](results/baseline_errors.png)

## Historical versus new evidence

The historical CNN submission reported **93.33%**, while the previous MLP submission reported **83.33%**. The fresh CNN baseline again reached 93.33%, but this fresh original-settings MLP reached **93.33%**, not the historical 83.33%. These are distinct executions; the new result does not replace or relabel the old score.

## Key findings and limits

More epochs helped by one validation image, while a lower learning rate performed worse within the fixed budget. The matched-settings MLP trained to 98.33% but validated at 80%, consistent with overfitting. These results do not show that CNNs always win: architecture, preprocessing, optimizer, randomness, and environment affect comparisons.

Each validation image changes accuracy by about 3.33 percentage points. The same 30 images were inspected repeatedly, so there is no untouched final test set. Hashes rule out byte-identical split overlap, not near duplicates. The displayed errors suggest hypotheses about visual detail, not proven causes. The completed reflection connects the findings to dealership inventory workflows without claiming independent student execution.

## Technologies, data, and attribution

Python, PyTorch, torchvision, NumPy, Matplotlib, Pillow, tqdm, and scikit-learn; see the [recorded environment](results/environment-recorded.txt). Source versions include Python 3.14.3, PyTorch 2.15.0, and torchvision 0.29.2. No environment was newly installed or training repeated during integration.

Course material derives from the [SJSU ML Club workshop](https://github.com/sjsumlclub/workshop-chihuahua-vs-muffin), whose README credits a deepsense.ai tutorial and contributors Andrew Jong, Jing Zhao, and Jason Do. The notebook's acknowledgments are retained. Supporting references include [Deep Learning, chapter 9](https://www.deeplearningbook.org/contents/convnets.html) and the [PyTorch classifier tutorial](https://docs.pytorch.org/tutorials/beginner/blitz/cifar10_tutorial.html) for theory/workflow, not for these measured scores.

The run used a retained course archive verified against original hashes. Full dataset files are excluded. The [150-file manifest](evidence/dataset_manifest.json) retains the exact relative image paths/hashes; only its descriptive source field was sanitized to remove a machine path. The upstream SJSU repository's current availability could not be verified during integration. The reviewed L04 project identifies a [course fork](https://github.com/patitimoner/workshop-chihuahua-vs-muffin) at commit `665014963d033523614a7984d4fc4746d4332875`; the L04 and L05 retained manifests match on all 150 paths and hashes. Use matching retained course data or retrieve that pinned fork and verify its files against this notebook's manifest. Network retrieval from the fork was not repeated during portfolio integration.

## How to run

1. Obtain the workshop dataset. Put `train/` and `validation/` under this project's `data/` directory: expected counts are 65/55 Chihuahua/muffin training images and 17/13 validation images.
2. Keep `evidence/dataset_manifest.json` beside the notebook. Its setup verifies every image hash; resolve mismatches rather than silently changing the manifest.
3. Install compatible libraries using the environment snapshot as a reference. Open Jupyter with this project as the working directory and run all cells. Setup deliberately avoids upgrading packages mid-run.
4. Inspect all metrics, curves, and errors; save the executed notebook. Fresh JSON/CSV/PNG results are written to `results/`. Label any later run distinctly.

All 11 code cells executed without errors. The notebook and journal are byte-identical copies of the final sources. All code and saved outputs also match the earlier portfolio execution. The public `evidence/` folder contains only the dataset hash manifest needed by the code. No training was repeated during integration.

The final notebook retains source-workspace references to historical evidence. Historical notebooks stay outside this public collection; use `results/environment-recorded.txt` for recorded dependencies. The required public image-hash manifest remains at `evidence/dataset_manifest.json`; full image data must be obtained as described above.
