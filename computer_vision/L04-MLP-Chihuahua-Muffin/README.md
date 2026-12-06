# Chihuahua or muffin: MLP baseline and controlled experiments

**[Executed notebook](Lab_04_Hasan_Ibrahim_ITAI1378.ipynb)** · [Comparison table](results/comparison.csv) · [Completed reflective journal](L04_IbrahimHasan_ITAI_1378.pdf)

> Executed MLP experiments and completed reflective journal. AI assistance with the experiments, analysis, and reflection is disclosed; the reflection connects the recorded results to confirmed dealership inventory work.

## Problem statement

Build a two-class image classifier and investigate how learning rate, epoch budget, and seed affect a small validation set. Preserve the original workshop protocol while distinguishing it from new controlled comparisons.

## Approach

The MLP flattens a 64 × 64 RGB image into 12,288 inputs and uses dense layers of 128, 64, 32, and 2 units. Its output supplies logits directly to cross-entropy. The original workshop uses SGD at learning rate 0.1 for three epochs. The repair reproduces that protocol, then evaluates six training trajectories: learning rates 0.1/0.01 across seeds 42/7/123, recording checkpoints at 3, 10, and 20 epochs for **18 endpoints**.

The controlled loader protocol differs from the original one, including its earlier shuffled preview's effect on randomness. Therefore even the seed-42, SGD-0.1, three-epoch controlled endpoint is a separate measurement from the original-protocol baseline.

## Results

| Evidence | Recorded result | Interpretation |
|---|---|---|
| Historical baseline, freshly reproduced with original protocol | 25/30 = 83.33%; confusion `[[12,5],[0,13]]` | Five Chihuahuas predicted as muffins |
| Controlled seed 42, learning rate 0.1, three epochs | 27/30 = 90.00% | Different loader/randomness protocol |
| Illustrative selected seed 42, learning rate 0.01, 20 epochs | 28/30 = 93.33%; confusion `[[15,2],[0,13]]` | Selected using validation results, not independent test accuracy |
| Highest three-seed mean | Learning rate 0.1, three epochs: 88.89%, sample SD 1.92 percentage points | Group summary over three seeds |

![Learning curves for the controlled learning-rate and seed experiments.](results/learning_curves.png)

All [18 endpoint records](results/experiments.json), [120 epoch records](results/learning_curves.csv), [selected validation predictions](results/selected_validation_predictions.csv), and [run metadata](results/run_metadata.json) are included. No endpoint reached the workshop's aspirational 100% challenge. The source run also repeated the seed-42, learning-rate-0.1, three-epoch controlled experiment and obtained exactly equal probabilities in that environment.

## Key findings and limits

The individually selected 93.33% endpoint and the best three-seed mean answer different questions; neither should be presented as a universal best setting. The experiment reuses a 30-image validation set for selection and has no untouched test set. Three seeds do not establish population generalization. File hashes check exact duplicate overlap, not near duplicates, and the notebook reports zero exact overlap.

The original 83.33% MLP result is the appropriate historical comparison for L05's original submission. New L04 and L05 runs use their own documented protocols; comparing the selected L04 maximum to an untuned CNN as if all conditions matched would be misleading. CNN and transfer learning are possible extensions; this L04 notebook trains an MLP.

## Technologies, data, and attribution

Python, PyTorch, torchvision, NumPy, Matplotlib, Pillow, tqdm, and Jupyter; see the [recorded environment](results/environment-recorded.txt). Source versions include Python 3.14.3, PyTorch 2.15.0, and torchvision 0.29.2, with CPU execution and two PyTorch threads.

The course uses the [workshop Chihuahua-vs-muffin repository](https://github.com/patitimoner/workshop-chihuahua-vs-muffin), pinned for the reviewed run to commit `665014963d033523614a7984d4fc4746d4332875`. Its SJSU ML Club workshop lineage and original notebook acknowledgments remain intact. There are 120 training and 30 validation images; full dataset and model weights are not bundled. [Dataset hashes](results/dataset_manifest.json) identify the images used.

## How to run

1. Install compatible packages using the environment snapshot as a reference. Clone the linked course repository into `workshop-chihuahua-vs-muffin/` under this project and check out commit `665014963d033523614a7984d4fc4746d4332875` to match the recorded dataset/code source.
2. Open the notebook in Jupyter from this project folder. Its portable setup searches for the local clone and otherwise attempts a fresh clone. Pin the commit before running if reproducing the recorded experiment; the automatic clone alone does not pin it.
3. Run all cells in order. The notebook changes working directory to the dataset clone but writes experiments under the initial project `results/` directory. Inspect the baseline, all endpoints, validation-selected result, and repeatability assertions.
4. Save the notebook with outputs. Distinguish any new run from these recorded results and recheck dataset hashes and environment versions.

All 20 source code cells executed without errors. The notebook and journal are byte-identical copies of the final sources. All code and saved outputs also match the earlier portfolio execution. No training was repeated during integration.

The final notebook retains source-workspace references to historical evidence. Historical notebooks stay outside this public collection; use `results/environment-recorded.txt` for recorded dependencies. The notebook keeps its established portfolio filename; the source was named `Workshop_1.ipynb`.
