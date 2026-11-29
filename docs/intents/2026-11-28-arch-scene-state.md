# Intent: the Scene's state apart from its drawing (the trial: the clock)

Author: architecture pass 1 (loop step 7), from Francis's ruling · Date: 2026-11-28 · Status: accepted, held until after the 5 December session (arch1-13, Francis: "A")

## Problem
`src/app/SceneTime.tsx` is 3,462 lines, most of it one function: 74 pieces of state, 26 effects, the loaders, the rules and the drawing together. It is the file that changes most (20 commits in four weeks). A test must mount the whole screen to reach one rule. A worker reads the whole file to change one line. Standard cs-10 (`docs/12-coding-standards.md`) says to find the second module in it.

## Outcome
A "scene state" module loads, watches and works out what the scene shows. The screen draws and passes taps down. This spec moves one slice only: the clock (the time, the turn, what is due).

The pictures stay identical. Nothing a player or GM sees changes. No stored data changes.

## Touches
- `src/app/SceneTime.tsx` and a new scene state module beside it.
- No migration, no permissions, no events, no command added.

## Constraints
- Mockup: none: data and logic only.
- Not before the 5 December session. The driver starts it when no ticket in flight holds `SceneTime.tsx`.
- The layout check's pictures of the Scene are unchanged; that is the proof.
- The first ticket changes no code: it maps the 26 effects and the order they depend on (arch1-14). The report says they depend on each other's order; that was not verified.

## Tests
- New: the clock's rules, asked of the state module directly, without mounting the screen.
- Kept unchanged: the nine test files that mount the Scene, and the layout pictures.
- Deleted: none.

## Tickets (3, the trial)
1. A map of the Scene's effects and their order, as a note in the spec's folder. No code.
2. The scene state module with the clock slice, and its tests.
3. The screen reads the clock from the module. The old state and effects for the clock go.

## After the trial
The driver brings Francis the result: were the pictures identical, did the tests get simpler, what did it cost. On his yes, the other slices follow, one ticket each: place and check, rest and weather, the end of an expedition.

## Out of scope
- The other slices.
- `Characters.tsx` and `CharacterSheet.tsx` (the next architecture pass).
- Any change to what the Scene shows.

## Ruling
`docs/design/rulings/arch-pass-1-2026-11-28.md`, arch1-13 and arch1-14.
