# Intent: the place's encounter check as three named cases

Author: architecture pass 1 (loop step 7), from Francis's ruling · Date: 2026-11-28 · Status: accepted (arch1-11, Francis: "A")

## Problem
`PlaceCheck` (`src/modules/expedition/placeRules.ts`, line 213) always holds a check, with flags beside it. A place with no random encounters (G-27) is stored as a dummy check with `none: true`. Each of about 15 readers in six files must test the flags first. A reader that forgets runs the dummy check.

## Outcome
The place rules module answers "which encounter check applies here?" with one of three named cases: the setting's own check, this place's stand-in, none here. "None here" holds no check, so no reader can run one by mistake.

Nothing a player or GM sees changes. No stored data changes. The pack format stays.

## Touches
- `src/modules/expedition/placeRules.ts`, `procedure.ts`, `moveOn.ts`, `moveOnRows.ts`.
- `src/app/SceneTime.tsx`, `GmPlacePage.tsx`, `PlaceRules.tsx`.
- `src/testing/fakeDb.ts` only if it reads the flag.
- No migration, no permissions, no events, no command added.

## Constraints
- Mockup: none: data and logic only.
- `"encounterCheck": { "none": true }` in a pack reads as it does today (G-27, dg-1, dg-2).
- The GM's switch on a stand-in (rg-5) and "each move" (pf-12) behave as today.
- The screens' ticket starts only when no loop 4 ticket holds `SceneTime.tsx`.

## Tests
- Changed in form only: the module's tests name the three cases in place of flag pairs. Each case they cover today stays covered.
- Kept unchanged: the screens' tests and the layout pictures.
- Deleted: none.

## Tickets (2)
1. The expedition module: the three cases, its readers in the module, its tests.
2. The three screens. The old flags go.

## Out of scope
- Any change to what a place's rules show.
- The pack format.

## Ruling
`docs/design/rulings/arch-pass-1-2026-11-28.md`, arch1-11 and arch1-12.
