# Intent: each module words its own log lines and names its own undo kind

Author: architecture pass 6, from Francis's rulings · Date: 2026-12-20 · Status: done (pull request 1540); accepted (ap6-3, ap6-11; Francis: "Go with your choices")
Source: the architecture review of 20 Dec 2026 (grimoire-notes `scratch/architecture-review-2026-12-20/architecture-review.html`, candidate 1). Ogham `main` at 5050f8e5. Rulings already in force: arch1-5, arch1-6 (the second spec, on Francis's word), ap5-14 (the undo kind on the command definition).

## Francis's words

- Q2: "Go with your choices": start the second log-words spec now, with the undo kind; every log line word for word the same.

## Problem

`defineCommand` is called about 290 times; about 20 commands give their own `describe`. The rest are worded in core's `describeEntry` (`src/core/events.ts:773-2302`, 222 cases). Core also names about 90 module command strings in `UNDOABLE_DELETIONS` and `UNDOABLE_MAKINGS` (`src/core/undo.ts:20-130`). So one command's parts sit in up to 8 places, and core knows module words, against the spirit of hard rule 6.

## Outcome

- Each module moves its cases from `describeEntry` to its commands' `describe` (or `registerKind` for an older kind), word for word. The trial's safety net proves no sentence changed.
- The command definition gains an undo kind (making, deletion, or none). The lists in `src/core/undo.ts` are built from the registry; one test checks them against the database's lists (ap5-14).
- The `describeEntry` tests for a module move beside that module's commands.

## Touches

- `src/core/events.ts`, `src/core/commands.ts`, `src/core/undo.ts`.
- Each module's command files under `src/modules/` (one module per ticket, ap6-11).
- The `events.*.test.ts` files.

## Constraints

- Mockup: none: data and logic only. Every log line reads word for word as today.
- No migration, no stored data change, no new command, no permission case.
- Runs beside the scenarios loop (ap6-8). The expedition module's ticket merges before the Scene advance loop starts.

## Out of scope

- Core's own kinds (`campaign.*`, `invite.*`, `session.*`, `member.*`).
- Any change to a sentence's words.

## Open questions

- none.

## Links (filled in later)

Ruling: `docs/design/rulings/arch-pass-6-2026-12-20.md` (ap6-3, ap6-11) · Spec: `docs/specs/log-words-rest.md` · Pull request: #1514 · Status report: —
