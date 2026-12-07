---
status: pending
milestone: process (CI after the PC's runners were retired)
absorbed-into: pending. cqo-1 needs no spec line: `docs/testing.md` (The GitHub check) and `docs/09-decisions-log.md` (2026-12-02) already say it; cqo-2 and cqo-3 wait for Francis
supersedes: cq-1a in `process-ci-queue-2026-11-13.md` (cqo-1). cq-2 and cq-2a there stand until Francis rules cqo-2 and cqo-3
---

# The CI queue rulings, after the PC's runners went (2026-12-07)

`process-ci-queue-2026-11-13.md` was still marked pending. Its subject was the CI lanes on Francis's PC, and those were retired on 2 December (pull request #415, "CI: drop the PC runner fallback (audit finding 1)", merged 3 December). This file says, row by row, what is left of it.

| Id | Old row | Verdict | Whose |
|---|---|---|---|
| cqo-1 | cq-1a, one heavy job at a time (check and the layout shards in one queue) | **Closed: overtaken, not built on.** No job shares a queue across runs any more: check has a group of its own for each run, and so does each layout shard (`.github/workflows/check.yml`, the `concurrency` blocks of the check job and the layout shards). The queue protected the PC's memory; every job now runs on GitHub's machines. | Technical: cq-1a was the lead's call, and the 2 December line in 09 already names it superseded |
| ⚑ cqo-2 | cq-2, small reviewed fixes merge as one batch | **Stands, Francis's to rule.** It is written in `.claude/README.md` (Saving CI minutes) and was restated on 27 November (`process-integration-branch-2026-11-27.md`, row 7). Recommendation: keep it. | Francis ("Yes batch") |
| ⚑ cqo-3 | cq-2a, the repeat run after a merge is skipped when the tree is identical | **Stands on paper, not found built, Francis's to rule.** Recommendation: withdraw it. | Francis (with cq-2) |

## Evidence

- **cq-1a.** #415 removed the `CI_RUNNER`, `CI_LOCAL_SLOTS` and `DB_RUNNER` switches and the PC's shared group from `.github/workflows/check.yml` and `scripts/ci-pick-runner.mjs`. The test `scripts/ci-jobs.test.mjs` (the concurrency cases) now requires that no job shares a group across runs. cq-1b (Francis, 18 November, "Yes relax for GitHub") is what remains: each job runs at once.
- **cq-2.** Nothing in CI depends on it: a merge batch is a way of working, not a workflow setting. No commit on `main` since 13 November names a merge batch, so it may never have been used (a search of commit messages only; not proof).
- **cq-2a.** Neither `scripts/ci-jobs.mjs` nor `.github/workflows/check.yml` compares trees. A job's earlier pass is reused only when a label is added to the same commit (`scripts/ci-jobs.mjs`, the `reuse` plan). A merge to `main` runs check and database on everything changed since main's last green run (Francis, 19 November, "Yes, add it"; `docs/testing.md`, The GitHub check). The old row says the Builder had "already written" it; no commit on any branch fetched here holds it.

## The two questions for Francis

**⚑ cqo-2. Keep the merge batch (cq-2)?**
- Recommendation: **keep**. It is allowed, not required; it costs nothing to leave; a handful of small fixes outside a spec can still share one run.
- Against: its reason was the PC's queue ("seven small pull requests cost seven slots"). On GitHub's machines runs go side by side, and a spec's tickets already share one pull request (ib-1). It may be a rule nobody uses.
- If withdrawn: `.claude/README.md` loses its merge-batch line (Saving CI minutes).

**⚑ cqo-3. Withdraw the identical-tree skip (cq-2a)?**
- Recommendation: **withdraw**. It was never built; main's run after a merge no longer waits behind a queue; and that run is the one check that catches two pull requests that each pass and break together. Building the skip now would cost a workflow change for a small saving.
- Against: main's run after a merge still spends runner minutes on a tree already tested, when the pull request was level with `main`.
- If kept: it becomes a ticket (a workflow change, no screen), not a line in a ruling.

## Honest notes

- The old file's "Why" says the Builder's watch follows `main` after every merge. That seat ended with rvw-6 (`process-after-review-2026-11-17.md`). What holds now: a red `main` is fixed before anything else merges, and a red night run first thing next day (`docs/testing.md`, The GitHub check). No row here changes that.
- cq-1 (Francis, "A", in `dec-night-and-morning-2026-11-13.md`) was named superseded by the same 2 December line in 09. It is his row in another file; this file does not touch it.
- Not checked: whether a merge batch was ever run (pull request titles could not be searched from this session).
- `docs/testing.md` was not edited (held). It needs no change for cqo-1.

Docs to update: none for cqo-1. After Francis rules: this file's header and the old file's header (`absorbed` or `superseded`), and `.claude/README.md` only if cq-2 is withdrawn.

09 line: `docs/09-new/design-ci-queue-overtaken.md`.
