# Class-conditioned MNIST diffusion

## Problem
Generate handwritten digits conditioned on a requested class and evaluate the denoising process without treating a single diagnostic as overall image quality.

## Approach
The completed recovered-template notebook implements a 1,585,025-parameter U-Net with GELU blocks, time/class conditioning, a cosine noise schedule over 200 steps, context dropout and classifier-free guidance. Seed 42 partitions 60,000 MNIST training-source images into 48,000 training and 12,000 validation examples. The official 10,000-image test split remains separate. Training ran for 12 epochs with Adam, initial learning rate 0.0003 and batch size 128.

## Recorded results
Validation noise MSE in the training log decreases from 0.0633675 at epoch 1 to 0.0415806 at epoch 12. A separate final evaluation reports validation MSE 0.0414759 and test MSE 0.0415508, compared with zero-predictor test MSE 0.9997978. Distinct evaluation noise draws explain why the final check differs from the epoch log.

CLIP prompt agreement is 25.5% on 200 generated images and 26.5% on 200 real reference images. The evaluator's weak real-image result limits interpretation. This is neither calibrated generation accuracy nor official CLIPScore. Samples retain malformed or ambiguous digits. See [metrics](starter_results/noise_metrics.json), [CLIP](starter_results/clip_metrics.json), [history](starter_results/history.json) and [numerical checks](starter_results/numerical_checks.json).

![Recorded samples at epoch 12](starter_results/samples_epoch_12.png)

## Run and dependencies
Open `MD_Notebook_Ibrahim_Hasan_ITAI.ipynb` in Jupyter/Colab from this directory and run all cells. Install `requirements.txt` in a compatible environment first. The notebook downloads hash-checked MNIST archives and the pinned CLIP model, then writes `starter_results/`. Model weights and caches are intentionally omitted, so a fresh run trains the model. GPU/MPS is recommended. CPU works more slowly. Historical runtime: PyTorch 2.11.0 on MPS. The requirements are direct dependencies, not a newly tested environment lock.

## Data and source credits
MNIST comes from the public torchvision-compatible archive URLs listed in the notebook. The recovered blank public ITAI 2376 template is credited in the notebook and repository SOURCES.md. CLIP is `openai/clip-vit-base-patch32`, revision `3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268`. The six-page report explains the measured results. Codex assisted implementation, execution and analysis. Portfolio assembly did not rerun training.

## Submission status
Submitted to Canvas by the main chat on December 6, 2026 at 2:27 p.m. Central; both required files appear in the verified receipt. Canvas marks this submission late. No Canvas action was performed by this portfolio chat.
