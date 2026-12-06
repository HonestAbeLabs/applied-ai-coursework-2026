# Vision-language model reliability audit

**[Open the notebook](L08_hasan_ibrahim_ITAI1378.ipynb)** · [Recorded outputs](results/saved_outputs.txt) · [Metrics](results/metrics.json)

## Problem statement

Evaluate whether a small vision-language model can provide reliable visual answers for a tutoring-center chart-reading task. This public excerpt also examines cat-image patching and susceptibility to false premises. The personal photo and dependent exercises are omitted.

## Approach

The notebook uses [SmolVLM-500M-Instruct](https://huggingface.co/HuggingFaceTB/SmolVLM-500M-Instruct) through a single `ask(image, question)` helper. A credited public cat image supports visual-question experiments. Synthetic sales charts provide known ground truth. The independent audit queries three charts with three equivalent phrasings each, scoring the selected month, the complete month/value pair, and the requested labeled format separately.

## Results

| Test | Saved result | Interpretation |
|---|---:|---|
| Basic chart questions | 2/3 correct | The model answered a 210 − 120 difference as 65 instead of 90 |
| False-premise questions | 2/4 rejected | Both cat-image traps were rejected; the chart elicited an invented clock time and bicycle color |
| Audit: correct highest month | 9/9 | The month was consistent across the tested phrasings |
| Audit: complete correct month/value pair | 3/9 | Six responses omitted the requested value |
| Audit: exact labeled format | 0/9 | The requested `Month: ...; Units: ...` structure was not followed exactly |

The audit's nine responses are three prompts applied to **three images**, not nine independent images. These results describe a small controlled example and are not a general accuracy estimate.

![Audit chart C: January 30, February 110, March 45, April 90, May 75, June 105. February is the highest month.](results/audit_chart_c.png)

For this chart, all three responses named February, but each omitted 110 units. This concrete failure distinguishes factual correctness from answer completeness.

## Key findings and limits

The model resisted false premises on one image and accepted them on another. The saved audit memo recommends human review for the tested tutoring scenario, because missing values and unsupported claims make unsupervised use difficult to justify from this evidence.

The patch grids are explanatory visualizations. Changing the displayed patch size does not change the pretrained model architecture. No model training occurs in this notebook. The personal-reflection section is omitted from this excerpt; the portfolio adds no claims about personal experience.

## Technologies and dependencies

Python, PyTorch, Hugging Face Transformers, Accelerate, Pillow, Matplotlib, and IPython. The saved environment output records Transformers **5.18.0**, Accelerate **1.15.0**, and PyTorch **2.11.0+cu130**; the setup output reports a **Tesla T4**. These are historical notebook records, not a claim that these versions were installed or tested during portfolio assembly. The notebook pins Transformers and Accelerate in its setup cell. Other package versions were not recorded.

## Images, model, and attribution

- **Starter notebook:** Patricia McManus, with Claude (Anthropic) credited as collaborator in the original header. Those credits are retained.
- **Model:** [HuggingFaceTB/SmolVLM-500M-Instruct](https://huggingface.co/HuggingFaceTB/SmolVLM-500M-Instruct); model weights are loaded from the model repository and are not bundled here.
- **Cat:** [Hugging Face documentation-images](https://huggingface.co/datasets/huggingface/documentation-images), whose dataset card lists CC BY-NC-SA 4.0. The [source image](https://huggingface.co/datasets/huggingface/documentation-images/resolve/main/diffusers/cat.png) is downloaded by the notebook, resized, and displayed as a patch grid. The saved derivative retains this attribution; no license is granted here over third-party material.
- **Personal photo omitted:** the original truck image, embedded bytes, three derivative exports, dependent interview/alt-text exercises, and associated personal reflections are excluded because public reuse permission has not been confirmed. The original is preserved locally outside this candidate. Permission would be needed to restore it; the retained audit can be reproduced without it.
- **Charts:** created in the notebook from explicit values. Chart A is `[120, 95, 140, 180, 165, 210]`; B is `[210, 180, 165, 140, 120, 95]`; C is `[30, 110, 45, 90, 75, 105]`, each ordered January through June.

## How to run

1. Open the notebook in Google Colab, preferably with a GPU runtime. The notebook includes a CPU fallback, but inference may be slower.
2. Run setup and all cells in order. Internet access is needed for the model weights and cat image; charts are generated locally; no personal image is needed.
3. Inspect the printed question/answer pairs and the audit summary. Recheck ground-truth scoring if model versions or prompts change.
4. Save the executed notebook with its outputs. Do not include downloaded model weights in GitHub.

No fresh inference was run during portfolio assembly. Saved responses are evidence of the original notebook execution and may differ on a future run. This is a documented excerpt of the executed notebook: all retained code cells and their outputs are unchanged. It is not a complete assignment-submission copy.
