# FraudGuard - supplementary ITAI 2377 project

## Problem and approach
Support an educational analyst reviewing flagged payments by combining a classifier with retrieval over six demonstration investigation notes. This is a separate Data Science final, not evidence of the four other course requirements.

## Results
The saved hosted Colab CPU run removes 1,081 exact duplicate rows and uses 283,726 records. Training/validation/test sizes are 170,235 / 56,745 / 56,746. XGBoost selected by validation average precision has test AP 0.81168, precision 0.92208 and recall 0.74737 at the validation-selected threshold 0.437782. Test counts are 71 true positives, 6 false positives and 24 false negatives. MiniLM retrieval has top-1 accuracy 20/24 and recall@3 24/24 on the authored evaluation questions. This small synthetic question set is not a production retrieval benchmark.

All 11 code cells executed from the beginning on December 6, 2026 with no saved errors. All 144 response-structure checks passed. Across 100 warm assistant calls, median latency was 26.65 ms and p95 was 38.06 ms, excluding downloads, training and display. These checks validate response structure; they do not establish production safety or effectiveness.

## Run, data and dependencies
Open [the hosted Colab notebook](https://colab.research.google.com/drive/1mjSNsl1bceOX14xCxVGL8zPqdNtzIM2R) or the included notebook in Jupyter/Colab, select a CPU runtime and run all cells. The first cell installs missing direct dependencies, then downloads hash-checked ULB/Worldline data from the TensorFlow tutorial mirror and a MiniLM ONNX model. No key is required. The notebook records exact source URLs, hashes and installed versions. Dependencies include scikit-learn, XGBoost, FAISS CPU, ONNX Runtime, tokenizers, NumPy, pandas and Matplotlib. Downloads are excluded here.

## Provenance and limits
This executed reconstruction follows an earlier group project design. The notebook distinguishes historical group roles from this implementation and credits Codex assistance. No new teammate contributions or actions on real accounts are claimed. The coordinating chat confirmed the hosted run and provided the downloaded notebook and matching evidence. This portfolio preserves its code and saved outputs, with notebook metadata sanitized. See [execution provenance](execution_provenance.json).

Submitted to Canvas by the main chat on December 6, 2026 at 2:27 p.m. Central; the receipt contains all three required files. No Canvas action was performed by this portfolio chat. The Colab viewer is distinct from the [verified public portfolio repository](https://github.com/HonestAbeLabs/applied-ai-coursework-2026), whose 357-file base snapshot was anonymously cloned and exactly hash-matched by the main chat. Later documentation revisions are outside that recorded base snapshot.
