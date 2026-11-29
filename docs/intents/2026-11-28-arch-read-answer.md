# Intent: a read says "failed" or "nothing there"

Author: architecture pass 1 (loop step 7), from Francis's rulings · Date: 2026-11-28 · Status: accepted (arch1-8 and arch1-9, Francis: "A")

## Problem
A command answers ok, not allowed, failed or stale. A loader answers with one empty value, and the caller must know each loader's habit: `loadLog` answers null when the read failed; `latestChange` answers null for "none" and for "failed" alike. A failed read then shows as "nothing" (against cs-22, `docs/12-coding-standards.md`).

## Outcome
A read answers one of three ways: here it is, nothing there, could not read. The type makes the caller choose, so the type check finds a caller that forgot the third case. The three log loaders use it first. From then on a loader moves to it when its module is next touched.

Nothing a player or GM sees changes in this ticket. No stored data changes.

## Touches
- Core: the read answer, beside the command result in `src/core/commands.ts` or a file next to it.
- `src/core/events.ts`: `loadLog`, `loadCommandLog`, `loadTargetLog`, and their callers.
- `src/core/undo.ts`: the undo module's own three-way answer becomes this one (arch1-3).
- `docs/12-coding-standards.md`: one line under cs-22, the standing rule.

## Constraints
- Mockup: none: data and logic only.
- Starts after the undo module's spec merges (`2026-11-28-arch-undo-module.md`).
- Every screen keeps today's picture on a failed read. A place that shows "nothing" on a failed read is listed as a ⚑ in `pr-text.md` (arch1-9).
- No sweep: no other loader moves in this ticket.

## Tests
- New: each of the three loaders, with a read that fails and with a read that finds nothing.
- Kept unchanged: the log's tests and the undo module's tests.
- Deleted: none.

## Tickets (1)
1. The read answer, the three log loaders and their callers, the undo module's answer, the standards line.

## Out of scope
- The other loaders (about 112 returns in some 40 files, the report's count): each moves when its module is next touched, under the standing rule.
- New words or pictures for a failed read: a design sitting, in batches (arch1-9).

## Ruling
`docs/design/rulings/arch-pass-1-2026-11-28.md`, arch1-8 to arch1-10.
