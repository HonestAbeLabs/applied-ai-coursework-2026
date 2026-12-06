# Capstone - FacultyPlan, ITAI 2277

## Problem and approach

FacultyPlan explores scheduling under qualification, term and workload constraints. The [runnable project](facultyplan/README.md) preserves the scheduling core with synthetic profiles, a local browser interface and regression tests. A separate logistic-regression demonstration predicts a simulated review-needed label. It does not make or approve faculty assignments.

## Results

The standard scenario assigns 11/13 sections; qualification scarcity assigns 4/13. Eight test scripts pass in the source run and in an independently staged portfolio copy. The separate model uses 1,200 synthetic records split 720/240/240. Test accuracy is 0.7500 versus the majority baseline 0.6333, F1 is 0.6875 and ROC AUC is 0.83497. These figures measure the synthetic generator and test scenarios, not real faculty suitability or institutional outcomes.

## Run and dependencies

From `facultyplan/`, run `npm start` with Node.js 22.13+ and open the printed loopback URL. Precompiled browser modules need no install. Rebuilding/testing uses `npm install`, `npm run build` and `npm test`; the only development dependency is TypeScript 5.9.3. `python3 ml/train.py` regenerates the synthetic model pipeline with Python 3.10+ and its standard library. Read the project README for architecture and scope.

## Data, sources and privacy

Included faculty profiles and all model records are synthetic. Archived public catalog definitions are reference metadata, not a claim of current curriculum approval. No original personnel workbook, live database, credential, school account or private raw record appears in this copy. The source provenance identifies reused code and modifications. Codex assisted the review package, model experiment and portfolio.

## Snapshot boundary

The completed final handoff contains 72 source files. The portfolio reviewed five changed files, added nine files and removed an obsolete retry log; 58 existing public files remained unchanged. Prompt examples were anonymized, and a synthetic data dictionary, CSV export example and compiled-core test were added. The isolated rebuild, eight original test scripts and new integration/CSV/model check passed. Prior public sanitation was retained. This reconciliation does not assert Canvas submission of any Capstone phase. Repository upload/access verification, user review, live presentation and Q&A remain pending.

Repository: [FacultyPlan course folder](https://github.com/HonestAbeLabs/applied-ai-coursework-2026/tree/main/capstone). The repository is created; this folder awaits upload and anonymous-access verification.
