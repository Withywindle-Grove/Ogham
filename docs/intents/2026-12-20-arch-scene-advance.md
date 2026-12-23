# Intent: the Scene advance in the expedition module

Author: architecture pass 6, from Francis's rulings · Date: 2026-12-20 · Status: done (`docs/specs/scene-advance.md`, PR #1724; ap6-4, ap6-5, ap6-8; Francis: "Go with your choices", "Yes to each")
Source: the architecture review of 20 Dec 2026 (grimoire-notes `scratch/architecture-review-2026-12-20/architecture-review.html`, candidate 3). Ogham `main` at 5050f8e5. Rulings already in force: the Scene trial (arch1-13, arch1-14; `docs/intents/2026-11-28-arch-scene-state.md`), held and never started; the clock-step plan (ap5-1), built.

## Francis's words

- Q3: "Go with your choices": its own small loop, data and logic only, no drawing; candidate 6 waits for it.
- Q6: "Yes to each": it starts after the log-words loop's expedition ticket merges.

## Problem

`src/app/SceneTime.tsx` is 4,213 lines; one function runs from line 261 to 3713, with 90 pieces of state and 24 effects. Its `advance()` (about lines 1303-1460) reads the travel days, runs the move or the clock command, counts treasure on arrival, and works out the day words, the town lines, the move-check lines, the "nothing due" rule, the toasts and the chained Undo. Only render tests reach these rules. The arrival step (`countTreasureOnArrival`) is also called from `src/app/placeActions.ts`, `src/app/DungeonMap.tsx` and `src/app/DungeonMapWays.tsx`.

## Outcome

- One expedition module function takes the database port and the step, and returns the lines, the toasts and the undo chain. The screen calls it and draws the result.
- The arrival step lives in that module once; the other three screens call it.
- The advance's rules are tested on the module, with the stand-in, without a screen.

## Touches

- `src/app/SceneTime.tsx`, `src/app/placeActions.ts`, `src/app/DungeonMap.tsx`, `src/app/DungeonMapWays.tsx`.
- `src/modules/expedition/` (beside `play.ts`).
- The `sceneTime*.test.tsx` files whose cases move to the module.

## Constraints

- Mockup: none: data and logic only. The Scene's layout pictures stay identical; that is the proof.
- No migration, no stored data change, no new command.
- The first ticket maps the advance's effects and their order and changes no code (arch1-14's rule).
- Starts after the log-words loop's expedition ticket merges (ap6-8); the driver checks no ticket in flight holds `SceneTime.tsx`.

## Out of scope

- The Scene's other slices and the Scene read per viewer (candidate 6, ap6-5).
- Any change to what the Scene shows.

## Open questions

- none.

## Links (filled in later)

Ruling: `docs/design/rulings/arch-pass-6-2026-12-20.md` (ap6-4, ap6-5, ap6-8) · Spec: `docs/specs/scene-advance.md` · Pull request: #1583 (spec), #1724 (built) · Status report: —
