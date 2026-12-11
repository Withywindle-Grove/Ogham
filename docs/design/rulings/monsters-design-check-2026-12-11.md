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
| mdc-13 | The card on today's look (frames 63-12, 63-13): approve? | 63-12 and 63-13 as drawn after rounds 2 to 4 | APPROVED by Francis, 11 Dec 13:29 UTC ("approved") |

## Francis's picture comments, round 2 (11 Dec, 12:57 to 13:00 UTC; "go" at 13:00)

| Id | His comment (on frame) | What is drawn or proposed | State |
|---|---|---|---|
| mdc-14 | 63-13: "by default use our average roll + stepper format to set hp" | 63-15: in Add foes each foe has the Average stepper (06, Components), at the average until touched ("Average.", then "Rolled."). Supersedes m63-4 (the boxes), m63-6 (Average · Roll each) and the group and glyph parts of mdc-2 and mdc-4 for that row. The Hit Dice question (m63-5) stays | APPROVED by Francis, 11 Dec 13:07 UTC (pin on 63-15: "approved.") |
| mdc-15 | 63-13: "use our standard HP bar format ... but propose 5 alternatives" | Today's HP bar stays the default. 63-16 draws five others: 1 the number first, 2 a word for the state, 3 a ring, 4 dots, 5 a coloured edge. A pick changes the Foe group everywhere, so it is its own ruling | Ruled by Francis, 11 Dec 13:08 UTC (pin on 63-16): "keep existing bar, but we will used the 'word for the state' as well and it should be visible to the players". The GM's foe row: today's bar, the word, "N of M" (63-13, 63-14). Players see the word only, never hit points (63-20, 63-21); the word is worked out on the server (hard rule 5). Words: Unhurt (all), Hurt (more than half), Badly hurt (half or less), Down (0). 63-16, 63-20 APPROVED by Francis, 11 Dec 13:29 UTC ("approved") |
| mdc-16 | 63-12: a picture of the monster where the pack has one; shareable to players; full size; ✕ for GM and player | 63-17 G, 63-18, 63-19: a stat block's `imageId` (07, images, already in the format) shows small on its Detail row and in its pop-up; a tap opens it full size with ✕; Show players sends it as a place's pictures are shown. Today the importer reads only maps' pictures: new work (importer, storage, the players' view). Pack pass 2 writes the `imageId`s and art (mdc-12) | APPROVED by Francis, 11 Dec 13:29 UTC ("approved") (63-17, 63-18 with mdc-25); adds a piece to the spec |
| mdc-17 | 63-12: "the verbatim source material entry for the monster should also be available to the gm" | 63-17 H: the pop-up ends with **From the book**, the pack's whole entry in the book's words, and its source line. The pop-up shows the block's fields today, not the entry's prose: a stat block field for the whole entry is new (07; pack pass 2 fills it) | APPROVED by Francis, 11 Dec 13:29 UTC ("approved") (63-17); adds to piece A |
| mdc-18 | 63-12: kinds come from any pack's tables; "the gm may want to add a monster from any of those tables ad-hoc" | The kinds already come from whichever loaded pack's table was rolled. Adding any monster by search is the Add foes sheet's search and Bestiary (M6-4), out of this spec | "Later, with the combat loop" (card, 11 Dec 13:03 UTC). Ruled: this loop adds foes only from a creature on the card; adding any monster by search comes with the combat loop (M6-4) |
| mdc-19 | (found) Foes' XP (lu-34, 11 Dec) counts a card's foes from its count | Where foes were added on the card, Foes' XP's How many starts at the number added and not undone, per kind | Claude's (one count, one source) |
| mdc-20 | 63-17: "put add foes next to change no ..." | Add foes moves from under the Detail row to the picked line, beside Change… (63-12 B, 63-13, 63-14, 63-17). Read "no ..." as: its label loses the ellipsis, "Add foes" | APPROVED by Francis, 11 Dec 13:29 UTC ("approved"); label "Add foes", no ellipsis |
| mdc-21 | 63-17, 63-18: "standard open/closed eye instead of this button" | Show players becomes the standard eye (ds-2, as a place's): one 44 px button, the closed eye while the picture is hidden from the players, the open eye once shown, in the pop-up and full size | APPROVED by Francis, 11 Dec 13:29 UTC ("approved") |
| mdc-22 | (from mdc-15) when players see the foes | Lean was the card's Reveal… | "Each foe by its own eye" (card, 11 Dec 13:14 UTC). Ruled: each foe row on the GM's card has the standard eye; a foe is added hidden (closed eye); a player sees a foe and its word only once its eye is open (63-13, 63-14, 63-20, 63-21) |
| mdc-23 | 63-18: "why the buffer space on left/right? can we not maximize the picture?", and arrows drawn on it | The full-size picture has one slim bar (the name, the eye, ✕) and none at the foot; the picture fills the rest edge to edge, as large as it goes without cropping, and pinch zooms (63-18, 63-19) | redrawn |
| mdc-24 | 63-12: "we use the i on the left and the chevron on the right, why?" | Answered: the kinds list's row picks (so its ⓘ, at the right, only reads); a Detail row opens (so its ›). Kept as drawn | Francis, 11 Dec 13:18 UTC: "revisit this when we do the comprehensive design sweep loop" (loop 16, style and design review) |

| mdc-25 | 63-18, 11 Dec 13:19 UTC: "no box on the eye. i want the footer bar to remain with the eye down there."; 13:20 UTC, a reference picture (`december/png/63-ref-francis-full-picture-format.png`): "this is the format i'm looking for" | Supersedes mdc-23's top bar. The picture fills the width; one foot bar under it: the name at the left, zoom out, zoom in (boxed buttons), the eye with no box, then ✕ at the far right (Claude's placement, as in mdc-23). Players: the same bar without the eye. Pinch zoom too. The bare eye is for this bar only; the foe rows keep their eye buttons unless Francis says otherwise | redrawn 63-18, 63-19; 63-18 APPROVED by Francis, 11 Dec 13:29 UTC ("approved") |
| mdc-26 | Claude's audit of the phone frames 63-14, 63-19, 63-21 (375 px, 44 px targets, contrast in light and dark, messy data: 999 HP, long names wrap) | One finding, fixed on the whole page: the eye was drawn in a box. The built eye (ds-2, `EyeToggle` in `src/ui/parts.tsx`) is a bare 44 px button with a 28 px glyph, no box, as Francis asked on 63-18 (mdc-25). Every eye on page 63 is now drawn that way (63-13 to 63-21). Nothing else found: no text under 14 px, every tap 44 px, no overflow at 375 px | APPROVED by Claude, 11 Dec 13:45 UTC (phone frames are Claude's, 3 Dec 2026) |

## The design check is closed (11 Dec 2026 13:45 UTC)

Francis approved 63-12, 63-13, 63-16, 63-17, 63-18 and 63-20, and the label "Add foes" with no ellipsis ("approved", 13:29 UTC). 63-15 was approved at 13:07 UTC. Claude approved the phone frames 63-14, 63-19 and 63-21 (mdc-26). Next: the spec takes mdc-14 to mdc-26 (this branch), then the tickets are redone (Francis types /to-tickets), then the spec merges to main on Francis's word.
