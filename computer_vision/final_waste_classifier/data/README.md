# TrashNet data

Source: Gary Thung and Mindy Yang, https://github.com/garythung/trashnet
Archive: https://raw.githubusercontent.com/garythung/trashnet/master/data/dataset-resized.zip
SHA-256: 0bf472790f8b20e5c950d5b5012a9d38af0d3392efd65f8ce171334fc16b07c2
Original images: 2,527 at approximately 512×384, six labels. Source repository MIT license is retained in docs/licenses/TrashNet-MIT.txt.

Decoded RGB pixels plus dimensions identify exact duplicates. Three groups disagree across labels. Every file in those groups is excluded before splitting, with no relabeling. The original files remain unchanged. There are no additional same-label exact duplicates. Retained: 2,521.

Excluded pairs:
- glass115.jpg / metal91.jpg
- glass176.jpg / plastic152.jpg
- glass389.jpg / plastic332.jpg

The exact file/hash audit is results/data_audit.json. The seeded stratified split manifest is results/split_manifest.csv. Identical pixels never cross splits. Physical-object grouping and near-duplicate detection were not available, so related photographs may still span splits.

Raw images, archive and feature/weight caches are excluded from the shareable source package. Training downloads the official data and pretrained weights if absent. Demo samples in results/demo_images are selected held-out source images, accompanied by source paths in results/demo_examples.json. They remain under upstream attribution and license.
