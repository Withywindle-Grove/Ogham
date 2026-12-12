---
status: pending
milestone: Design sitting A of the area "Monsters at the table" (page 63), ahead of its spec (sitting B, `/to-spec`)
absorbed-into: docs/09-decisions-log.md (2026-12-04, by the fold); docs/06-screens-and-design.md (Component patterns 4, the blocked action's variant "the line in a pop-up"). Pending until sitting B's spec and docs update carry the rest, and Francis has looked at the redrawn frames
supersedes: nothing as a file. m63-6 supersedes "Roll once" in `m6-rulings.md` M6-4 (2026-10-26) for adding foes
---

# Page 63, monsters at the table: sitting A (2026-12-04)

Page: `docs/design/mockups/december/63-monsters-at-the-table.html`. Intent: `docs/intents/monsters-at-the-table.md`. Francis answered each question by the label of the option he chose; the labels are quoted. A ruling in words is not an approval of a screen: what he approved from pictures is in the last table.

## The questions

| Id | Frames | His answer | The ruling | Docs to update |
|---|---|---|---|---|
| m63-1 | 63-1 A, 63-2 C | "A: tap picks, ⓘ reads (Recommended)" | In a row naming a family, a tap on a kind picks it; its ⓘ opens the stat block without picking. | 05 (encounters: a row naming a family); 06 (Encounter waiting card: the variant **One of**) |
| m63-2 | 63-1 B | "A: fold to the pick (Recommended)" | After the pick the list folds to that kind's Detail row, with a toast and Undo. The way back to the list is m63-8. | 05; 06 (Encounter waiting card) |
| m63-3 | 63-5 Q, 63-6 | "A: on the card, tracked (Recommended)" | Added foes stand on the encounter's card, numbered, each with its hit points, until the fight screens exist; a tap opens the Damage pad. Only the GM's device holds a foe's hit points (hard rule 5). The one-line way (63-5 R) is not chosen. | 04 (foes and their hit points stored before a fight); 03 (who reads them); 05 (Add foes; encounters); 06 (Foe group: the variant **on the card**); 08 if the build order changes |
| m63-4 | 63-4 F, 63-8 | "A: boxes in the pop-up (Recommended)" | Roll each: one box a foe in the Add foes pop-up itself; an empty box takes the average. Replaces 05's "one quick screen of boxes, the next opening on its own". | 05 (Add foes, Hit points); 06 (Add foes sheet: the variant **from a card**) |
| m63-5 | 63-4 H, I | "A: pack names choices (Recommended)" | For a line over a range of Hit Dice the pack names the choices and the setting names a monster's hit die; the GM taps one, and the app gives the dice and the average. | 07 (the two fields; a scripted pass over the pack); 05; 11 if a pack's lines cannot give their choices by script |
| m63-6 | 63-3, 63-4, 63-8 | "Drop Roll once" (critique finding 6) | The hit-points row has two buttons, **Average** and **Roll each**. Roll once is gone for adding foes. | 05 (line "After picking": Average · Roll each); 06 (Add foes sheet); the Combat setting **Monster HP**, if it lists Roll once |
| m63-7 | 63-1 to 63-6 | "Approve frames + words" | The tablet frames 63-1 to 63-6 are approved with the answers above and Roll once dropped, and the nine new words as the page lists them (see m63-8 for the two that changed). | `design/mockups/index.md` (done here); 06 (Words: the new lines) |

## The critique's findings ("Take 3, 4 and 7")

| Id | Finding | The ruling | Docs to update |
|---|---|---|---|
| m63-8 | 3 | "Other kinds…" is folded into "Change…": one pop-up shows the table's row, then the kind. Of the nine words, "Other kinds…" goes, and "One of 4 kinds." moves to the picked line. **Drawn after the approval** (63-1 B, 63-11, 63-10, the phone's 63-7): awaiting Francis's look. | 05; 06 (Encounter waiting card: "Change…") |
| m63-9 | 4 | "Add foes…" becomes a main button of the card when fights are built. Nothing changes until then. | 06 (Encounter waiting card), with the fight screens' own drawing |
| m63-10 | 7 | A blocked button inside a pop-up says why not in a line by the button, on the tap: a named variant of the blocked-action rule, **the line in a pop-up**. Never a pop-up on a pop-up. | 06, Component patterns 4, Accessibility and calm, Words (done here) |

Findings 1, 2, 5 and 8 to 12 were not picked: the frames stand as drawn. Finding 2 is answered by m63-1.

## What is approved from pictures

| Frames | State |
|---|---|
| 63-2, 63-5 (Q), 63-6 | Approved by Francis 2026-12-04, as drawn |
| 63-1, 63-3, 63-4 | Approved 2026-12-04 from the frames as first drawn; redrawn after (m63-6, m63-8); the redrawn frames approved by Francis at sitting B, 2026-12-04 ("Yes" to the spec's ⚑ 1) |
| 63-10, 63-11 | Redrawn or new after the approval (m63-8); approved by Francis at sitting B, 2026-12-04 ("Yes" to the spec's ⚑ 1). What each tap in the pop-up from "Change…" does is ruled as drawn ("Yes" to ⚑ 2) |
| 63-7 to 63-9 (phone) | Claude's (ruled 2026-12-03). The impeccable audit ran on 2026-12-04; its four findings are fixed on the phone frames only (the solid HP bar at every size, the stepper's − and + at 48 px, a foe as its number, the back ‹ a named 44 px target) and the 18 pictures retaken. Approved by Claude 2026-12-04 |

## Left open

- What the pop-up from "Change…" does on each tap (63-11's caption: another kind closes it; another row picks that row) is drawn, not ruled: Francis's look settles it. **Settled at sitting B, 2026-12-04:** ruled as drawn ("Yes" to the spec's ⚑ 2).
- Done with foes on the card (finding 11) and a foe added at 0 hit points (finding 8) stand as drawn; the fight screens' drawing takes them up.
- 05 and the spec are not edited here: sitting B follows.

## The 09 lines

In `docs/09-new/design-63-monsters-at-table.md`, one per ruling.
