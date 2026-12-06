# AI usage log

Date for all entries: December 6, 2026. Tool: OpenAI Codex. These are actual assistant actions in this session, not claims that Ibrahim independently performed them. Student learning and revision remain to be filled by Ibrahim after review. This log does not make AI-authored work compliant with student-authorship requirements by itself.

| # | Question / problem | AI suggestion or action | Kept / changed and evidence | What Ibrahim learned / how personally applied |
|---|---|---|---|---|
| 1 | Initial training stopped on identical pixels under different labels. | Group all decoded-pixel hashes before selecting records. | Kept: excluded all 6 files from 3 ambiguous groups, no relabeling. `results/data_audit.json`. | Pending genuine student review. |
| 2 | Needed a feasible six-class transfer model. | Freeze ImageNet MobileNetV3 Small, compare a linear head with a 128-unit MLP. | Kept: validation selected MLP at epoch 35. `src/train.py`, `results/metrics.json`. | Pending genuine student review. |
| 3 | Prevent evaluation leakage. | Stratified train/validation/test split, train-only standardization, validation-only model selection. | Kept: 1762 / 378 / 381 and unique exact hashes. Near-duplicates remain a limitation. | Pending genuine student review. |
| 4 | Official weight download failed in sandbox and Python certificate handling. | Use permitted network execution and system curl to fetch official weights. | Kept: HTTPS download with verification, SHA-256 prefix matched official filename. No TLS checks disabled. | Pending genuine student review. |
| 5 | Turn classifier into a working application. | Add offline inference CLI and loopback HTTP upload UI with ranked categories. | Kept: `src/infer.py`, `src/app.py`; invalid file responses tested. Fixed JavaScript newline escaping. | Pending genuine student review. |
| 6 | Check that saved results reflect actual inference. | Reload checkpoint, compare six class examples, recompute accuracy, test real HTTP round trip. | Kept: `tests/verify_pipeline.py`, `results/verification.json`. | Pending genuine student review. |
| 7 | Need honest speed and failure evidence. | Randomize 50 held-out images, warm up, measure full image prediction on CPU, inspect confident errors. | Kept: `results/app_latency.json`, `results/demo_examples.json`. Replaced class-ordered timing as presentation evidence. | Pending genuine student review. |
| 8 | Prepare final/blueprint and preserve attribution. | Draft exact slide sequences, README, evidence, speaker notes and recording plan. | Kept as AI-assisted review drafts. Old PDF credits Muhammad Ayan Syed. Videos/public links remain pending. | Pending student authorship revision and unaided explanation. |
