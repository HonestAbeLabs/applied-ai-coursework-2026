# StudyPilot - Interactive Learning Companion

Ibrahim Hasan | Individual | ITAI 2376 Deep Learning

StudyPilot is a local agent for five introductory learning topics. It plans tool use,
retrieves cited notes, performs bounded arithmetic, remembers format preferences,
grades a small authored practice bank, and adjusts a practice path from recorded
answers. It uses no language model, neural network, cloud service, model download
or API key. Language interpretation is lexical and output is assembled from templates.

## Run

Use Python 3.10+ with the standard `sqlite3` module. Tested with Python 3.14.3.
No package installation is needed. From this directory:

```bash
python3 -m learning_companion ask "Explain gradient descent | calc: 2-0.1*3"
python3 -m learning_companion feedback 1 0.8
python3 -m learning_companion path
python3 -m learning_companion practice
python3 -m learning_companion answer 1 B
python3 -m learning_companion profile
python3 -m unittest discover -s tests -v
python3 evaluate.py
python3 evaluate_assessment.py
python3 demo.py
```

Replace `1` with the ID printed by the relevant operation. Episode IDs for
`feedback` and assessment-attempt IDs for `answer` belong to separate tables.
The displayed example answer `B` applies only to the first default practice item;
read each question before answering. `practice` chooses the current recommended
topic, or accept an explicit topic: `practice gradient`. Exact topic keys are
`splits`, `overfitting`, `gradient`, `rate`, and `bandits`.

One database is one local learner profile. Put `--db` before the subcommand to
use a different profile without deleting existing work:

```bash
python3 -m learning_companion --db another_profile.sqlite3 practice gradient
python3 -m learning_companion --db another_profile.sqlite3 profile
```

`ask "calc: (2+3)*4"` performs arithmetic alone. Use exactly ` | calc: ` to combine
retrieval and calculation. `ask "overfitting" --greedy` uses the best stored format
without UCB exploration. `interactive` supports the note/calculation conversation
and optional usefulness ratings; use the explicit CLI commands above or notebook
API for graded practice.

## Architecture

For explanations: validate input -> explicit plan -> DocumentTool and/or
CalculatorTool -> check results -> choose format -> output/citation/limitations ->
SQLite episode. A usefulness rating updates the topic-specific UCB1 preference.

For practice: read assessment history -> select a question at the recommended
level -> save an unanswered snapshot -> accept a bounded response -> deterministic
grading -> store response/score -> constructive feedback -> derive the next path.
See `architecture.txt` for both flows.

- `learning_companion/agent.py`: request routing, planning, composition and API.
- `tools.py`: local document processing/retrieval and bounded arithmetic.
- `memory.py`: episode storage, reward validation and UCB1 preference policy.
- `assessment.py`: validated exercise bank, grading, durable attempts and path rules.
- `__main__.py`: CLI, including practice, answer, path and profile commands.
- `data/notes.json`: five authored short notes with primary-source citations.
- `data/exercises.json`: 20 original authored practice exercises and explanations.
- `tests/`: 46 behavioral tests, including 19 assessment/path tests.
- `evaluate.py`: 18 scenario contracts, 30-seed preference study and 90 rotated runs.
- `evaluate_assessment.py`: 40 correct/wrong answer fixtures and seven path checks.
- `evidence/`: actual executed outputs; all experimental responses are scripted.
- `demo.py`: a reproducible execution trace of tools, feedback, grading and restart.

## Grading and progress rules

Each topic has two foundation items and two application items. Exercises are
multiple choice (exact A/B/C, case-insensitive) or numeric (a finite decimal literal,
up to 64 characters and magnitude 1e12). Numeric tolerances are stated on the
question: exact for counts/gaps, 0.000001 for decimal calculations. Expressions,
units, NaN and infinity are rejected without consuming the pending attempt.

The agent withholds the answer key until grading, then returns a score (0 or 1),
the expected answer and an authored explanation. One pending attempt per topic is
reused if practice is requested repeatedly. A submitted attempt cannot be regraded;
request a new item for a new attempt. SQLite transactions also reject a duplicate
answer from another connection. Each attempt stores the issued exercise snapshot,
so subsequent bank edits cannot change its grading key.

The recommended order is **data splits -> overfitting -> gradient descent ->
learning rate -> bandits**. Within a topic, two **distinct** correct foundation
items advance to application; two distinct correct application items mark the
finite practice stage complete and recommend the first unfinished topic. Any wrong
answer returns that topic to foundation review and clears its stage qualification.
Other topics stay unchanged. A wrong optional review of a previously completed
topic reopens it in the path. Explicit topic practice can bypass the recommendation;
the planner still reports the first unfinished topic in the declared order.

The profile preserves every issued/graded attempt, responses, timestamps, scores,
recorded-attempt accuracy, distinct-item counts and current stage. Repeated attempts
remain visible. **Practice complete is not mastery.** Twenty public, inspectable
items cannot establish retention or transfer. These are prescribed path rules,
not a learned curriculum model. No free-text or essay grading is attempted.

## Learning from experience

The separate UCB1 policy chooses concise explanation, worked example or self-check
quiz using optional usefulness rewards in [0,1]. It explores untried formats,
then maximizes Q + sqrt(2 ln(N)/n). Rewards update the sample mean:
Q <- Q + (reward-Q)/n. Unrated requests do not train it; duplicate ratings are rejected.

Usefulness and assessment are deliberately separate: a pleasing explanation does
not certify a correct answer, and an incorrect practice response does not rewrite
content or automatically change a format rating. The old `ask` self-check format
shows its answer; **graded practice uses `practice` and `answer` instead**.

## Evaluation and limitations

Run both evaluators to reproduce the JSON evidence. The preference simulation
uses invented stationary reward probabilities .25/.85/.45. It compares adaptive,
fixed concise, uniform-random and oracle policies; a separate check rotates the
best label. These results test policy mechanics, not ratings from real students.
The assessment evaluator supplies authored right/wrong fixtures and scripted path
transitions; it is not a human learning study or a benchmark of open-ended grading.

The 18/18 scenario metric includes correct fallback behavior. One relevant query
using “memorising” is missed, giving 10/11 concept requests answered in this small
authored set. Retrieval is lexical, can misrank ambiguous requests, and uses the
top of at most two candidates. Overlap scores are not calibrated probabilities.
The agent cannot browse current facts or generate arbitrary explanations.

Assessment has a tiny public item bank, fixed path order and a conservative reset
rule. Repeated exposure can encourage memorization. It has no psychometric mastery
estimate, free-text scoring, delayed retention measure or evidence of educational
effectiveness. Future work should test more unseen items and learner outcomes.

Only the calculator's allowlisted AST nodes execute arithmetic; no eval/exec,
shell or network API is available to retrieved text. Documents and exercises are
trusted local configuration and must be reviewed. A missing or invalid exercise
bank causes an explicit initialization/CLI error, not fabricated grading.

Memory is local and unencrypted. Do not enter sensitive personal information.
Use one database per learner; this is not a multi-user service. Database failures
produce errors. Databases, `.env` and cache files are excluded from the source ZIP.

## Notebook and provenance

`FN_Notebook_IbrahimHasan_Individual_ITAI2376.ipynb` embeds the source and creates
a fresh temporary workspace. Upload this single file to Colab and Run all: no
archive, pip install, GPU, credentials or API call is needed. Nine code cells were
executed locally with captured outputs; a hosted Colab run is not claimed. Save
or download the notebook after execution to retain outputs.

The project was recovered from earlier local StudyPilot work and extended on
December 6, 2026. Codex assisted in code, notes, authored exercises, tests, evaluation
and documentation. Student review and understanding remain pending; no independent
authorship, human evaluation, personal learning testimony or teammate work is claimed.
See `SOURCES.txt` for references and assistance details.

The instructor requires a public GitHub repository and a narrated 3-5 minute
screen recording. The GitHub identity is HonestAbeLabs and the [shared repository](https://github.com/HonestAbeLabs/applied-ai-coursework-2026) has been created. Content upload, anonymous-access verification and the actual recording remain separate final-review actions. The ZIP alone does not satisfy publication.

## Portfolio copy verification

The portfolio repeated all 46 unit tests from this copied source. Both evaluators and the demo were also rerun in an isolated copy. Grading checks passed 40/40 and path checks 7/7. The portable notebook retains nine locally executed cells. Source code and saved notebook outputs were preserved; metadata was sanitized. No hosted StudyPilot run, real learner outcome or narrated recording is claimed.
