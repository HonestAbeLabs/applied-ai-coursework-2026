# Computer Vision — ITAI 1378

This course collection connects image representation and classification with the practical problem of evaluating what a vision system can reliably claim. The selected notebooks contain saved code outputs and written analysis.

## Featured work

1. **[SVM image classification](L03-SVM-Image-Classification/README.md):** preprocess images, compare candidate SVMs on validation data, then evaluate the chosen configuration on a held-out test set.
2. **[MLP image classification](L04-MLP-Chihuahua-Muffin/README.md):** reproduce the original protocol and compare learning rates, epochs, and seeds, preserving the distinction between historical and controlled results. Completed AI-assisted analysis and reflective journal included.
3. **[CNN image classification](L05-CNN-Chihuahua-Muffin/README.md):** compare epochs, learning rate, network depth, and MLP baselines on a small fixed validation set. Completed AI-assisted analysis and reflective journal included.
4. **[Detection and segmentation](L06-Detection-and-Segmentation/README.md):** compare pretrained YOLO boxes/masks, SAM box-prompted masks, and threshold effects. Demonstration counts are not precision or recall. The submitted notebook records waste classification as the selected project; its proposed performance targets are not measured L06 outcomes.
5. **[VLM reliability audit](L08-VLM-Reliability-Audit/README.md):** inspect cat-image patches, test false premises, and audit chart-reading responses against known data in a public excerpt that omits a personal photo.
6. **[Visual monitoring agent](L09-Visual-Monitoring-Agent/README.md):** compare basic, cooldown, and zone rules, with confidence-based review decisions recorded locally. Personal reflection review remains.
7. **[Video tracking comparison](L10-Video-Tracking/README.md):** change one ByteTrack setting and compare track counts, timelines, timing, and sampled dwell on identical frame indices. Personal reflection review remains.
8. **[Detector optimization and API rollback](L11-Optimization-and-API/README.md):** compare Colab CPU latency and detection quality, test a local upload API, and verify restoration of a baseline configuration. Personal reflection review remains.

## What the artifacts show

The SVM experiment separates model selection from final testing and reports where classes are confused. The VLM experiment extends evaluation beyond whether a response sounds plausible: a correct month can still be an incomplete answer when the requested sales value is absent. Together, these projects demonstrate two different approaches to checking a vision system against evidence.

The selected projects are documented from existing work. Additional assignments may be incorporated after their notebooks, outputs, and reflections pass review; unfinished placeholders are not presented as completed projects here.

Labs09–11 reflect completed clean Colab CPU runs from November 15, 2026. Their cloud results replace earlier local measurements; personal review remains pending; the course files are included in the verified public repository. Lab10’s missing runtime CSVs are explicitly documented and are not reconstructed from old local data.

## Final system

[Waste Classification Recycling Helper](final_waste_classifier/README.md) adds a completed December 6 classifier, local upload app, saved checkpoint and measured failures. Test accuracy is 329/381 (86.35%), macro F1 0.84293. CPU app median inference is 33.659 ms, excluding startup and browser/HTTP overhead. The standalone final-project repository is verified public; the narrated demonstration remains pending. The source explicitly credits the earlier proposal author and substantial AI assistance.

Shared repository course path: [computer_vision](https://github.com/HonestAbeLabs/applied-ai-coursework-2026/tree/main/computer_vision). The course folder is included in the verified public base snapshot, anonymously cloned and hash-matched by the main chat on December 6, 2026.
