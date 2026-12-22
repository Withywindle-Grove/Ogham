# Intent: the look of the app (buttons, button groups, bento tiles, the toast)

Author: Francis · Date: 2026-12-09 · Status: done (pull request 1051); his table feedback of 8 December 2026, F-007 part 4 and F-008, and his note of 9 December; compiled by Claude for sitting A
## Problem
Ordinary buttons are a white fill on a white card in light mode, and a near-black fill on a near-black pop-up in dark mode. They read as flat boxes, and the answers of a step (the encounter's Surprise answers) look "uninspiring". Rows of buttons on one card mix shapes (icon over word, icon beside word) and widths. The toast's look was ruled on 25 November (page 43) but is not built, and Francis wants it looked at again with a new reference.

## Outcome
A button reads as something to press at a glance, in both themes, and still never competes with the screen's one accent button. A row of buttons looks like one group. Where a screen shows a few facts of different weight, the most important one is the biggest. The toast looks finished.

## What Francis said (his words; descriptions where a picture carries the note)
1. F-007 part 4: the four Surprise answers "look uninspiring". Can they be livened up, "even with just a pale colour from the app's scheme"?
2. F-008: standard buttons are white on white in light mode and black on black in dark mode. He wants alternatives in a design session, then a sweep of every affected button.
3. Note of 9 December, "Include this in scope": "Bento layout" (with a link to a bento grid guide), "Button groups", "Additional performance", "Toast upgrade" (with a link to a set of toast and snackbar designs).

## Touches
06 (Design principles, Buttons; Design tokens, a new button fill token in light and dark; Components: Button, Button row, the toast); the toast's ruling (`design/rulings/toast-restyle-2026-11-25.md`) and its unbuilt plan (`plans/dec-17-toast-restyle.md`); screens that show buttons (all). No pack format change, no data change.

## Constraints
Hard rule 7 (tokens only; one accent button per screen; 44 px targets with 8 px between; contrast in light and dark), hard rule 10 (never a disabled button). The Selected wash (tf-4) must still read as chosen. Fixes loop 3 (fx3-4: Start encounter's own row; fx3-7: centred pop-ups; fx3-14: the give icon) and the encounter steps loop (es-4: ‹ Back at the foot's left; es-5: round 44 px page chevrons) are ruled and must not clash. Builds wait for those loops' files to merge.

## Out of scope
"Additional performance" (the speed pass thread; passed to the coordinator 9 Dec). Pack data. The Pack tab's weight column and sorting (Pack tab loop).

## Open questions
- ⚑ Listed in the rulings file, one at a time.

## Links (filled in later)
Ruling: `docs/design/rulings/look-of-the-app-a-2026-12-09.md` · Mockup: `docs/design/mockups/december/79-look-of-the-app-sitting-a.html` · Spec: — · Pull request: —
