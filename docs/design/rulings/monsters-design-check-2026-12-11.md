---
status: pending
milestone: The design check of "Monsters at the table" (page 63, spec `docs/specs/monsters-at-the-table.md`, parent #576) against main on 2026-12-11, before its build
absorbed-into: pending (the spec's lines are edited in the same branch; docs-sync folds the 09 lines)
supersedes: nothing as a file. mdc-1 updates user story 13 of the spec (es-2); mdc-8 lifts the spec's "Pause and decide before build"
---

# Monsters at the table: the design check (2026-12-11)

Francis, 10 Dec 2026 23:53 UTC: the loop builds as soon as its design check is done. Page 63 and the spec date from 4 Dec 2026. Since then main gained the encounter loop (page 65), encounter loop B, encounter steps (page 78, PR 925, merged 11 Dec as a94227b0), fixes loop 3 (PR 931), device copy (page 80, PR 908, merged 11 Dec as 1d24733d) and the look of the app rulings (page 79, la-1 to la-15; built on its own branch, not yet on main). This file says what in page 63 and the spec is stale, and what is still to decide.

m63-1 to m63-12 stand. Nothing here changes a choice Francis made on 4 Dec.

## Carried over with no question (Claude's: each applies a ruling already in force)

| Id | What is stale | What it becomes | Source |
|---|---|---|---|
| mdc-1 | Page 63 draws the card's buttons as Reveal…, Message…, Done; user story 13 names them | Reveal…, Again (once an answer stands), Done with its tick beside the word, as built (`EncounterDoneButton`). No Message… | es-2, encounter steps sitting C fix 2 |
| mdc-2 | Page 63 draws plain sheet-coloured buttons | Every button and button-like part of the loop takes the fill: Add foes…, Change…, the stepper's − and +, Average and Roll each. Average and Roll each stand as one button group (G2: one height, equal widths); the chosen one keeps the selected wash and ✓ | la-1 to la-4 |
| mdc-3 | Page 63 draws the old dark toast | "Picked Reed drake, grown." and "Added 3 Mudlings." use the T1 toast (light card, no ✕) with Undo; the failed save (state O) uses T1's error mark | la-6 |
| mdc-4 | "Roll each" has no die glyph | The die glyph stands before "Roll each", as before every roll | la-12 |
| mdc-5 | The spec says nothing on when a tap shows | Pick a kind, Add foes and a foe's hit points show at once on the GM's device, before the server answers, with Undo at once; the waiting tag as the card's other taps have it; a foe's hit points as the Damage pad's hit points do today (no tag) | dc-1, dc-2, device copy ⚑4 |
| mdc-6 | The spec, page 63 and the rulings never reached main (draft PR 575, branch 1,600 commits behind) | Moved onto a fresh branch from main; PR 575 is closed in favour of it. Page 63's file name is kept, though main's creation loop page is also numbered 63: the file names differ | CLAUDE.md: a spec is merged to main before a builder branches |
| mdc-7 | Sitting B ⚑5: #578's migration waits for #565 and #566 | Both are closed: the wait is over. #578 joins Home One's queue | home-one queue |
| mdc-8 | The spec's front matter: "No ticket is handed to a builder before Francis decides" | Decided: builds once this check is done (Francis, 10 Dec 23:53 UTC) | work order |
| mdc-9 | m63-10, the line in a pop-up | Stands: hr10-1 (2026-12-10) keeps a blocked button tappable with its why; inside a pop-up the why is a line by the button | hr10-1 |

## Asked (one at a time)

| Id | The question | Lean | Francis's answer |
|---|---|---|---|
| mdc-10 | On a row naming a family, when does Start encounter show? | After a kind is picked: the steps name the other side, and the card already hides Start encounter where the row names no one | "After a kind is picked" (card, 11 Dec 03:25 UTC). Ruled: on a row naming a family, Start encounter shows once a kind is picked; before the pick Done is the accent (63-12 A, B) |
| mdc-11 | Does Add foes… also stand on a card made at a place (EN5)? | Yes: that card has the same Detail rows | "Yes, on both cards" (card, 11 Dec 03:26 UTC). Ruled: a card made at a place gets Add foes… under each creature's Detail row, and its foes stand on it, as on a table's card. Piece D stores foes against either card; pieces E and F serve both |
| mdc-12 | Which pack pass writes `statBlockOneOf`, `hitDiceChoices` and `monsterHitDie` into the private pack? | Pack pass 2: pack pass 1's brief is final, and piece A must merge first | "Pack pass 2" (card, 11 Dec 03:27 UTC). Ruled: pack pass 2 writes `statBlockOneOf`, `hitDiceChoices` and `monsterHitDie` into the private pack, after #577 merges; pack pass 1's brief is unchanged |
| mdc-13 | The card on today's look (frame 63-12): approve? | — | pending |
