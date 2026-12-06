# SVM image classification: cats, dogs, and ships

**[Open the notebook](L03B_Ibrahim_Hasan_ITAI_1378.ipynb)** · [Recorded outputs](results/saved_outputs.txt) · [Metrics](results/metrics.json)

## Problem statement

Classify small images into cat, dog, or ship using a classical machine-learning baseline, and determine how the choice of SVM kernel and regularization affects validation performance.

## Approach

The notebook filters CIFAR-10 to three classes, converts RGB pixels to luminance-weighted grayscale, normalizes intensities to 0–1, and flattens each 32 × 32 image into 1,024 features. Stratified sampling yields 6,000 training and 1,500 validation examples. Four SVM configurations are compared on that validation split. The selected RBF configuration (`C=1`, `gamma='scale'`) is refitted on all 7,500 development images and tested on the separate 3,000-image official test subset.

## Results

| Configuration | Validation accuracy | Recorded fitting/evaluation time |
|---|---:|---:|
| Linear, C=1 | 0.5360 | 50.5 s |
| RBF, C=1 | 0.6453 | 36.6 s |
| RBF, C=10 | 0.6380 | 40.2 s |
| Polynomial, degree 2, C=1 | 0.6207 | 33.7 s |

The final test accuracy displayed in the notebook is **0.6507 (about 65.07%)**. Each test class has 1,000 examples. Ship recall is 0.802, compared with 0.585 for cat and 0.565 for dog. The largest individual confusion is 346 dogs classified as cats.

![Confusion matrix: cat 585 correct, dog 565 correct, ship 802 correct, with dog-to-cat the largest off-diagonal count at 346.](results/confusion_matrix.png)

![Validation comparison showing RBF C=1 highest at 0.6453.](results/validation_comparison.png)

All metrics and images above are taken from saved notebook outputs, not a new run. Timings describe the original recorded environment and are not hardware-independent benchmarks. The [CSV](results/validation_metrics.csv) records the same displayed values.

## Key findings and limits

The best validation result among these four configurations came from RBF C=1; increasing C to 10 did not improve it. Ship images were easier for this representation to distinguish than cats and dogs. Converting to grayscale discards color, and raw flattened pixels do not explicitly model spatial features. The experiment covers only three classes and a limited development sample, so its result should not be described as ten-class CIFAR-10 performance or a production-ready classifier.

These are artifact-based findings. The portfolio copy corrects one factual interpretation paragraph in original markdown cell 16 to explain the substantial cat–dog similarity and measured confusion: 312 cats were predicted as dogs and 346 dogs as cats. The original download remains untouched, and the exact correction is recorded in the local provenance evidence. All code, outputs, and other original prose are unchanged. Existing personal reflection still requires student confirmation.

## Technologies and dependencies

Python, Jupyter/Google Colab, NumPy, Matplotlib, TensorFlow/Keras (dataset loader), and scikit-learn. Exact package versions were not recorded in the source notebook; no tested lockfile is claimed.

## Dataset and attribution

[CIFAR-10](https://www.cs.toronto.edu/~kriz/cifar.html) was created by Alex Krizhevsky, Vinod Nair, and Geoffrey Hinton. The notebook loads it with:

```python
from tensorflow.keras.datasets import cifar10
(X_train_full, y_train_full), (X_test_full, y_test_full) = cifar10.load_data()
```

The dataset is downloaded at runtime. It is not bundled in the repository. Selected notebook figures contain sample images solely to document the experiment. The portfolio notebook is derived from the pre-existing `L03B_Ibrahim_Hasan_ITAI_1378.ipynb` course-work file; the documented factual paragraph correction and an appended attribution/provenance cell are its only changes. No model run was repeated.

## How to run

1. Open the `.ipynb` in Google Colab or Jupyter with a compatible Python environment containing the libraries above.
2. Allow internet access for the CIFAR-10 dataset download. Do not commit the downloaded dataset.
3. Run all cells in order. SVM training and the initial download may take several minutes or longer.
4. Check the sample counts, validation table, test report, and confusion matrix. Record the new environment versions if rerunning, and save the notebook with its outputs.

The portfolio assembly checked the saved artifact but did not perform a fresh training run. Its evidence directory records the original-versus-derived file relationship.
