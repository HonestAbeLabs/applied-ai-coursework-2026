# Provenance and authorship

Prepared on December 6, 2026 for Ibrahim Hasan, ITAI 1378. This is a new AI-assisted implementation and review draft. It is not a claim of independent student authorship.

The supplied earlier proposal `[private original source path omitted]` explicitly credits **Muhammad Ayan Syed**. Its project concept is Waste Classification Recycling Helper, Tier 1, MobileNet transfer learning, TrashNet six classes, 85% accuracy and under one second per image. That old PDF remains unchanged. Ibrahim is not credited as its author. This implementation adopts the supplied concept but uses PyTorch MobileNetV3 Small and a new trained head. No teammate contribution is inferred.

The course requirements previously saved from Canvas are in the original course-work folder. They identify a 10–12 slide final, an eight-slide blueprint, accessible GitHub links, narrated video, and student understanding. The guide evidence also says AI may assist learning/debugging but must not substitute for the student's own proposal, slides or core learning. These generated artifacts therefore require Ibrahim's review, revision and genuine explanation before submission. The AI log leaves personal learning entries pending rather than inventing them. No instructor reason for the midterm zero is established here.

TrashNet images and original repository: Gary Thung and Mindy Yang, https://github.com/garythung/trashnet. MIT license copyright 2017 Gary Thung is retained in `docs/licenses/TrashNet-MIT.txt`. Original repository code was not used as the training implementation. Its labels are treated as dataset annotations, not independently verified physical materials.

Pretrained architecture and weights: torchvision MobileNetV3 Small, `IMAGENET1K_V1`, https://docs.pytorch.org/vision/stable/models/generated/torchvision.models.mobilenet_v3_small.html. The torchvision implementation/weights have their own upstream terms, not the TrashNet license. Installed versions are recorded in `results/environment.json`.

The parent chat supplied the initial train.py. Codex diagnosed its conflicting-label assertion, implemented group exclusions, executed training, added local inference/application code, tested it, generated measurements and drafted the supporting files. All reported predictions derive from the real checkpoint. No narrated recording, public repository, new household photos or hardware demonstration has been claimed.
