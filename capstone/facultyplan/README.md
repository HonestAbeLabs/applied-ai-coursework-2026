# FacultyPlan Capstone review package

This repository is a sanitized, runnable teaching package derived from the existing FacultyPlan project on December 6, 2026. It preserves the actual scheduling core and selected regression tests. It does not replace, deploy, or connect to the live application.

All faculty identities, scheduling examples, and machine-learning records distributed here are synthetic. Archived catalog course definitions are reference metadata and are not claims of current curriculum approval. No personnel workbook, database, account credential, student record, or private raw dataset is included.

## Run the local demo

Requires Node.js 22.13 or later and a modern browser. No API key or login is required. Compiled browser modules are included, so this command works without installing packages:

```sh
npm start
```

Open http://127.0.0.1:4178. Stop with Ctrl+C. If that port is busy, run `PORT=4179 npm start` on macOS/Linux and open the matching address. The server binds only to localhost.

## Rebuild and test

```sh
npm install
npm run build
npm test
npm run test:demo
```

The only development dependency is TypeScript 5.9.3. The eight test scripts cover the real optimizer, workload/term safety, reoptimization route, assistant route with simulated provider responses, pending changes, placements, faculty profiles, and archived degree-plan arithmetic. No test makes a live provider request or changes a database.

## Reproduce the trained demonstration

Requires Python 3.10 or later; the experiment uses only its standard library.

```sh
python3 ml/train.py
```

This regenerates raw and preprocessed CSVs, group splits, model weights, predictions, EDA, and evaluation JSON. The seed is 20261206. The model is logistic regression trained on simulated review-needed labels. It is deliberately separate from the production optimizer. It does not make or authorize faculty assignments.

## Repository map

- `lib/`: selected original TypeScript modules. The scheduler is `planning-workspace.ts` and placement rules are `planner-domain.ts`.
- `web/`: complete lightweight review interface, compiled ESM core, and saved demonstration model.
- `scripts/`: build/server runners and selected original test suites.
- `app/api/` and `components/`: original route/UI excerpts required by synthetic integration tests. These excerpts document the production architecture and are not a complete deployable production application.
- `ml/`, `models/`, `data/`, `results/`: complete synthetic model pipeline and outputs.
- `PROVENANCE.json`: file hashes and the disclosed modifications to copied source.

The original application uses React, Vinext, Cloudflare Workers/D1, and Better Auth. This package includes a small browser frontend around the same core so reviewers can run it without production access. Server-dependent source excerpts are exercised only through test stubs. The full private application, auth configuration, migrations, deployment bindings, and private imports are intentionally not distributed here.

## Demonstration sequence

1. Optimize the standard synthetic schedule: 11 of 13 sections fill, and missing approvals remain visible.
2. Lock an assigned section, then reoptimize unlocked sections. The lock remains.
3. Select Spring 2027: the schedule is empty rather than copied from Fall.
4. Select qualification scarcity and optimize: 4 of 13 sections fill.
5. Select the greedy coverage trap and optimize: the optimizer fills 4 sections where the greedy baseline fills 3.
6. Run the separate synthetic model prediction. The probability is advisory demonstration output and never changes the schedule.
7. Export draft CSV if needed. Reset/reload discards local in-memory changes.

## Limits and review obligations

This is a recovery package prepared on December 6, not evidence that earlier phase submissions were completed by their original deadlines. The included tests establish modeled behavior on synthetic cases, not production security certification or actual scheduling outcomes. Search status `budget_limited` means the full objective is not proven optimal. Chair policy/qualification approval, actual usability measurements, public GitHub publication, the final live presentation, and audience Q&A remain outside this package.

AI assistance was used to prepare this review package, documentation, demonstration interface, and separate model experiment. The existing FacultyPlan code was inspected and reused as identified in the provenance manifest. The presenter should review and explain the artifacts, and follow the course's applicable disclosure rules. No independent-authorship or teammate-contribution claim is made.

## Portfolio reconciliation

The completed December 6 source handoff was reconciled after rebuild and tests. The additional compiled-core test checks standard 11/13 coverage, source nonmutation, 13 CSV rows and the saved model prediction. All records are synthetic; browser download completion is not claimed. The [shared repository](https://github.com/HonestAbeLabs/applied-ai-coursework-2026) is verified public through the main chat's anonymous clone and exact hash check of the base snapshot.
