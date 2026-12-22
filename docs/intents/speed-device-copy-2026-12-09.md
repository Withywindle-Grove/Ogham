# Intent: open from the device, and every tap at once (the 10x)

Author: Francis · Date: 2026-12-09 · Status: done (pull requests 908, 1210), except start-up straight into the last campaign (#895); accepted (his words of 9 December 2026; compiled by the speed-pass thread)

## Problem
Measured on 9 December with seven devices on the test project over the real network (grimoire-notes `scratch/performance-2026-12-09/notes.md`): opening a campaign takes 4.3 to 4.6 s on a player's device, and 1.3 to 1.7 s the second time; the GM's Next day shows after 1.4 to 1.9 s; another person's change reaches the other screens 2.6 to 5 s after the tap. One round trip to the database already costs about 0.13 s, so trimming requests cannot reach 10x. Where the app shows a tap at once (giving an item), the result is on screen in 0.05 s: that is the 10x, and today only three taps have it.

## What Francis said (word for word)
- "we're still not fast enough"
- "When I say fast I want 10x speed. I want as close to immediate as we can get and I want outside the box thinking"
- On the two tracks of the speed pass (a small technical batch, and a design sitting for the device copy and instant taps): "both at once, start them now"
- His note to the button-look sitting: "Bento layout", "Button groups", "Additional performance", "Toast upgrade" (9 December; the performance part is folded in here)

## Outcome
Opening a campaign shows its screens at once from the device and refreshes them behind (under 0.3 s on every open after the first). Every tap shows its result at once, the GM's Next day included, and is put back with the error toast if the database refuses it. A layout change (bento, button groups, toasts) keeps these speeds.

## Touches
- The campaign store gets a disk copy under it (IndexedDB through Dexie, already allowed), as pa-3 planned (`src/core/campaignStore.ts`, `docs/specs/performance-store.md`, The store).
- Each command predicts its change in the store, as `character.setHp`, `inventory.move` and `purse.spend` do (`src/app/storePredictions.ts`, `src/core/commands.ts`). Next turn and Next day wait for the database today (spec performance-store, story 36): reopened here.
- What a screen shows while it refreshes from a copy, and what a refused tap looks like where page 71 does not draw it (`docs/design/mockups/`, page 71).
- Opening the last campaign straight away after start-up.
- The speed rules for a layout change (notes, "The button-look sitting and speed").

## Constraints
- Mockups first: anything a person can see (a refreshing state, a refusal, opening the last campaign) needs an approved mockup.
- Hard rule 5: hidden means hidden. The disk copy holds only what the database sent this person; sign-out or another person signing in deletes it (as the pack cache does).
- Hard rule 4: nothing erased; hard rule 10: undo over confirm; a tap shown at once keeps its toast and Undo.
- Hard rule 9: no new dependency.
- Before sitting B: check that every speed target can be reached, with numbers; each screen ticket carries its own speed check (the performance loop's retro, approved by Francis).

## Out of scope
- The small technical batch: `speed-batch-2026-12-09.md`.
- The GM's Scene on the store (its own loop, later; measured: 80 to 94 requests a tap).
- Sending the change instead of a tick (a spike first).

## Open questions
- ⚑ Does Next day (and Next turn) show the new day at once, with its consequences following?
- ⚑ What a screen shows while it refreshes from the device copy, if anything.
- ⚑ Open the last campaign straight away after start-up?

## Links (filled in later)
Measurements: grimoire-notes `scratch/performance-2026-12-09/notes.md` · Ruling: — · Spec: — · Pull request: —
