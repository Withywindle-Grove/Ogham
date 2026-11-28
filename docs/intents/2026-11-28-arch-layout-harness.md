# Intent: the layout harness, a file per scene

Author: architecture pass 1 (loop step 7), from Francis's ruling · Date: 2026-11-28 · Status: accepted (arch1-15, Francis: "A")

## Problem
`src/testing/layoutHarness.tsx` is one file of 2,104 lines that holds every scene the layout check draws, one per URL flag. It changed in 69 commits in four weeks, more than any other file measured. Two builders working side by side both edit it and collide. A worker reads the whole file to add one scene.

## Outcome
Each scene is its own file. The harness keeps only the part that reads the URL flag and picks the scene. A ticket that adds a scene adds a file.

Test code only. Nothing ships. The layout pictures stay unchanged.

## Touches
- `src/testing/layoutHarness.tsx` and new scene files beside it.
- Nothing under `src/app/`, `src/core/` or `src/modules/`. Nothing in `tests/layout/`.

## Constraints
- Mockup: none: test code only.
- A plain move: every URL flag and what its scene shows stay exactly as they are (arch1-16).
- The driver starts it when no ticket in flight holds the file, and merges it fast: every hour it stays open, another ticket may edit the old file.
- `src/testing/fakeDb.ts` is not touched.

## Tests
- Kept unchanged: every layout spec in `tests/layout/` and every picture. They are the proof.
- New: none. Deleted: none.

## Tickets (1 or 2)
1. The scenes move to a file each; the harness picks by flag. If the diff is too large for one worker, a second ticket takes the second half of the scenes.

## Out of scope
- Splitting `src/testing/fakeDb.ts` (the next architecture pass, on the driver's count of merge conflicts in it).
- Any new scene or any change to a scene.

## Ruling
`docs/design/rulings/arch-pass-1-2026-11-28.md`, arch1-15 and arch1-16.
