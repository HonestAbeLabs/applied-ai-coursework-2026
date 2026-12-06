# Narrated demo recording plan — target 4:00

Status: **not recorded**. Ibrahim should review and revise this guide, then narrate in his own words. Use the real local app and actual prediction output. Do not present a silent capture as a completed narrated video.

Before recording: run `python src/app.py`, open http://127.0.0.1:8138, prepare the two files in `results/demo_images/`, open results/metrics.json, close private windows and rehearse once. Record microphone plus screen. Use YouTube unlisted or Drive anyone-with-link only after review; insert the real URL in README and slide 12. No demo-video URL exists yet. The project repository is [https://github.com/HonestAbeLabs/waste-classifier-itai1378](https://github.com/HonestAbeLabs/waste-classifier-itai1378).

| Time | On screen | Narration cue |
|---|---|---|
| 0:00–0:25 | App title and upload control | Identify the material-classification problem, six outputs, and Tier 1 scope. State AI assistance honestly. |
| 0:25–1:15 | Upload plastic10_success.jpg and click Classify image | Explain the actual plastic prediction and top-three scores. Distinguish category from local disposal eligibility. |
| 1:15–2:15 | Upload trash89_failure.jpg and run again | The dataset labels this tissue trash. The model predicts paper with a very high score. Explain that visual similarity and label ambiguity are plausible causes and confidence is uncalibrated. |
| 2:15–2:50 | Try a non-image file using CLI or show invalid-input test evidence | Explain valid image input and clear error handling. Do not claim a browser file picker guarantees file validity. |
| 2:50–3:30 | Show results table and split counts | Report 329/381 correct, 86.35%, macro F1 0.843. Explain validation selection and exclusion of all six conflicting-label files. |
| 3:30–4:00 | Return to app and close | Explain weak trash/plastic categories and need for new household photos. Show the published repository link, and mention the actual benchmark scope and pending external validation. |

Script reminders: no claims that Ibrahim independently wrote all code or collected TrashNet. No invented hardware demonstration. The application stays local. Read the actual displayed latency because per-call timings vary. Explain a failure rather than hiding it. Keep the final recording between 3 and 5 minutes.

Actual examples: plastic10 is a correct plastic prediction; trash89 is a trash-to-paper error. These were held out from classifier-head training. After reviewing them, they are demonstration examples, not a fresh future test set.
