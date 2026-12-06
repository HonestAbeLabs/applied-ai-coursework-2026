# Presentation rehearsal notes

These are AI-assisted speaking cues. Ibrahim must revise and understand them before presenting without AI assistance. No recording has been made. Project repository: [https://github.com/HonestAbeLabs/waste-classifier-itai1378](https://github.com/HonestAbeLabs/waste-classifier-itai1378).

## Final — 10 minutes total

| Slide | Time | What to explain |
|---|---:|---|
| 1 Title | 0:20 | Problem, name, Tier 1, honest AI assistance. |
| 2 Problem | 0:30 | One household/classroom user and why a category estimate helps. |
| 3 Application | 0:35 | Trace photo through local model to category and alternatives. |
| 4 Demo | 1:10 | Run plastic success and tissue failure. Explain score overconfidence. |
| 5 How it works | 0:55 | Frozen features, train-only scaling and trainable head. |
| 6 Data | 0:55 | Credits, six exclusions and split boundaries. |
| 7 Results | 1:05 | Compare targets, interval, macro F1 and latency scope. |
| 8 Blueprint changes | 0:45 | Explain PyTorch, explicit model variant and validation split. |
| 9 Challenges | 0:50 | Show why complete-group exclusion matters and class weighting limits. |
| 10 Lessons/next steps | 0:45 | State engineering conclusions, then fresh household data and calibration. |
| 11 Error analysis | 1:20 | Read rows of confusion matrix; plastic-to-glass and small trash support. |
| 12 Sources/status | 0:50 | Dataset, pretrained weights, AI log, published repository and pending recording status. |

The detailed native PPTX notes contain cues and sources on every slide. For online asynchronous submission, record a ten-minute talk over slides. The separate 3–5 minute narrated demo is also required. For on-campus delivery, rehearse the live demo and keep a real backup recording.

## Corrected blueprint — 5 minutes total

1. Title and review status: 0:20.
2. Problem and user: 0:35.
3. Input/model/output solution: 0:35.
4. Technical approach and why Tier 1: 0:45.
5. Named dataset, size, labels and cleaning: 0:45.
6. Accuracy and latency targets: 0:40.
7. Phase plan, with current recovery status: 0:40.
8. Top risks, Plan B, cost, published repository and pending narration: 0:40.

Do not present the corrected proposal as if it had been written before the measured run. It is dated December 6 and explicitly distinguishes targets from the current implementation.

## Questions to answer unaided

- What is transfer learning, and which parameters actually changed?
- Why fit standardization on training features only?
- Why is validation separate from the final test split?
- What would go wrong if only the second file of a conflicting pair were removed?
- Why can a score near 100% still accompany a wrong category?
- How do recall and macro F1 reveal weaknesses accuracy hides?
- What do the latency measurement and accuracy interval include/exclude?
- How would new household photographs differ from TrashNet?

Review source code and answer these in personal notes. Do not invent personal reflections or unobserved training work.
