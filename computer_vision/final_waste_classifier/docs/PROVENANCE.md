# Sources and attribution

Project: Waste Classification Recycling Helper. Student: Ibrahim Hasan. Course: ITAI 1378. Date: December 6, 2026. Codex assisted with implementation, debugging, evaluation and document drafting; the work is not represented as independently authored.

The earlier proposal `MD_MuhammadAyan_Syed_ITAI1378.pdf` credits **Muhammad Ayan Syed**. It supplies the project concept, Tier 1 scope, TrashNet categories, MobileNet transfer-learning approach and targets of 85% accuracy and less than one second per image. That original file remains unchanged. Ibrahim is not credited as its author. The present implementation uses PyTorch MobileNetV3 Small with a newly trained head.

TrashNet images and repository: **Gary Thung and Mindy Yang**, https://github.com/garythung/trashnet. The repository's MIT license, copyright 2017 Gary Thung, is retained in `docs/licenses/TrashNet-MIT.txt`. Source annotations are treated as dataset labels, not independently verified material identities. Original repository training code was not used for this implementation.

Pretrained architecture and weights: **torchvision MobileNetV3 Small**, `IMAGENET1K_V1`, https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.mobilenet_v3_small.html. Torchvision and its weights have their own upstream terms. Installed versions are recorded in `results/environment.json`.

Project repository: https://github.com/HonestAbeLabs/waste-classifier-itai1378

All reported predictions derive from the saved checkpoint. Evaluation uses the held-out TrashNet split and a local CPU timing sample. It includes no independently collected household test set or hardware demonstration. The specific AI assistance is documented in `docs/AI_ASSISTANCE.md`.
