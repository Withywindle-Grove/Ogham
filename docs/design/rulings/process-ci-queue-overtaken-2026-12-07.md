---
status: absorbed
milestone: process (CI after the PC's runners were retired)
absorbed-into: no spec line changes. cqo-1: `docs/testing.md` (The GitHub check) and docs/09-decisions-log.md (2026-12-02) already say it; cqo-2: `.claude/README.md` (Saving CI minutes) keeps cq-2 as it is; cqo-3: nothing held cq-2a; cqo-4: nothing held cq-1; the 09 lines are in `docs/09-new/design-ci-queue-overtaken.md` and `docs/09-new/design-cq1-overtaken.md`
supersedes: cq-1a (cqo-1) and cq-2a (cqo-3) in `process-ci-queue-2026-11-13.md`; cq-2 there stands (cqo-2); cq-1 in `dec-night-and-morning-2026-11-13.md` (cqo-4)
---

# The CI queue rulings, after the PC's runners went (2026-12-07)

`process-ci-queue-2026-11-13.md` was still marked pending. Its subject was the CI lanes on Francis's PC, and those were retired on 2 December (pull request #415, "CI: drop the PC runner fallback (audit finding 1)", merged 3 December). This file says, row by row, what is left of it.

| Id | Old row | Verdict | Whose |
|---|---|---|---|
| cqo-1 | cq-1a, one heavy job at a time (check and the layout shards in one queue) | **Closed: overtaken, not built on.** No job shares a queue across runs any more: check has a group of its own for each run, and so does each layout shard (`.github/workflows/check.yml`, the `concurrency` blocks of the check job and the layout shards). The queue protected the PC's memory; every job now runs on GitHub's machines. | Technical: cq-1a was the lead's call, and the 2 December line in 09 already names it superseded |
| cqo-2 | cq-2, small reviewed fixes merge as one batch | **Stands: kept.** It is written in `.claude/README.md` (Saving CI minutes) and was restated on 27 November (`process-integration-branch-2026-11-27.md`, row 7). | Francis, 2026-12-07: "keep" |
| cqo-3 | cq-2a, the repeat run after a merge is skipped when the tree is identical | **Withdrawn.** It stood on paper and was not found built. | Francis, 2026-12-07: "withdraw" |
| cqo-4 | cq-1 (`dec-night-and-morning-2026-11-13.md`), layout jobs run one at a time on CI | **Closed: overtaken, not built on.** The PC's runners were retired on 2 December, so there is no single machine for layout jobs to queue on. cq-1b's own groups stay: each layout shard has a group of its own per run (see cqo-1). | Francis, 2026-12-07: "yes, close it as overtaken" |

## Evidence

- **cq-1a.** #415 removed the `CI_RUNNER`, `CI_LOCAL_SLOTS` and `DB_RUNNER` switches and the PC's shared group from `.github/workflows/check.yml` and `scripts/ci-pick-runner.mjs`. The test `scripts/ci-jobs.test.mjs` (the concurrency cases) now requires that no job shares a group across runs. cq-1b (Francis, 18 November, "Yes relax for GitHub") is what remains: each job runs at once.
- **cq-2.** Nothing in CI depends on it: a merge batch is a way of working, not a workflow setting. No commit on `main` since 13 November names a merge batch, so it may never have been used (a search of commit messages only; not proof).
- **cq-2a.** Neither `scripts/ci-jobs.mjs` nor `.github/workflows/check.yml` compares trees. A job's earlier pass is reused only when a label is added to the same commit (`scripts/ci-jobs.mjs`, the `reuse` plan). A merge to `main` runs check and database on everything changed since main's last green run (Francis, 19 November, "Yes, add it"; `docs/testing.md`, The GitHub check). The old row says the Builder had "already written" it; no commit on any branch fetched here holds it.

## Francis's two rulings (2026-12-07)

| Id | Question | Ruling | What changes |
|---|---|---|---|
| cqo-2 | Keep the merge batch (cq-2)? | **Kept.** Francis: "keep". It is allowed, not required, and a handful of small fixes outside a spec can still share one run. | Nothing: `.claude/README.md` (Saving CI minutes) keeps its line |
| cqo-3 | Withdraw the identical-tree skip (cq-2a)? | **Withdrawn.** Francis: "withdraw". It was never built; main's run after a merge no longer waits behind a queue, and that run is the one check that catches two pull requests that each pass and break together. | Nothing to remove: no code and no spec line held it |

Weighed against: for cq-2, its reason was the PC's queue, and a spec's tickets already share one pull request (ib-1), so it may be a rule nobody uses. For cq-2a, main's run after a merge still spends runner minutes on a tree already tested, when the pull request was level with `main`.

## Honest notes

- The old file's "Why" says the Builder's watch follows `main` after every merge. That seat ended with rvw-6 (`process-after-review-2026-11-17.md`). What holds now: a red `main` is fixed before anything else merges, and a red night run first thing next day (`docs/testing.md`, The GitHub check). No row here changes that.
- cq-1 (Francis, "A", in `dec-night-and-morning-2026-11-13.md`) was named superseded by the same 2 December line in 09. It is his row in another file; Francis closed it here as cqo-4, and that file's header says so (its other rulings stay pending).
- Not checked: whether a merge batch was ever run (pull request titles could not be searched from this session).
- `docs/testing.md` was not edited (held). It needs no change for cqo-1.

Docs to update: none in the specs. The old file's header is marked `absorbed`, and the header of `process-ci-by-day-2026-11-13.md` no longer says cq-1a and cq-2a stand.

09 line: `docs/09-new/design-ci-queue-overtaken.md`.
