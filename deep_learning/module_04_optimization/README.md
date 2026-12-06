# A04: Gradient descent

Ibrahim Hasan · Individual · ITAI2376

Module 04 is Convolutional Neural Networks. This assignment selects gradient descent for an explanation aimed at an 11-year-old.

A04_Individual_IbrahimHasan_ITAI2376.pptx passed coordinator review as a USER-REVIEW DRAFT. Student approval and submission have not occurred.

The robot launcher teaching example uses L(w)=(w-6)^2, w0=2 and learning rate 0.25. Four updates produce settings 4, 5, 5.5, 5.75 with losses 4, 1, 0.25, 0.0625. These are illustrative arithmetic, not neural-network results. The deck includes source links and AI illustration provenance.

The separate gradient_demo.py / CSV supplement uses L(w)=(w-3)^2 and is NOT the A04 result.

## Run and dependencies
From this directory run `python3 gradient_demo.py` using Python 3.10 or newer. The script needs only the standard library, writes `gradient_demo.csv`, and asserts decreasing scalar loss. This supplemental calculation is independent of the launcher example in the deck.

## Data and results
No dataset is used. For the supplement, w starts at zero and approaches 3 under step size 0.2. The source CSV records 11 points. The deck's target is 6 and uses a different step size, as stated above.
