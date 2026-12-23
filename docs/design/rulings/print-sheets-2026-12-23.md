---
status: absorbed
milestone: print a character; a loop of its own, its last ticket after the Player tab
absorbed-into: docs/specs/print-sheets.md (PRS1 to PRS7), 2026-12-23
supersedes: (none)
---

# Print a character on the setting's own sheet (2026-12-23)

Francis ruled this on pictures, cards and one list of questions, 15:17 to 17:06 UTC. He saw the pictures with the two real printed sheets. Those sheets are the publishers' work, so the committed page shows an invented sheet of the app's own drawing: `docs/design/mockups/december/101-print-sheets.html`.

## Rulings

- **prs-1** (15:17) "we also need one additional piece of functionality - the ability to print created characters on official sheets based upon setting".
- **prs-2** (15:27, card "Yes, use this look") The app writes the character's values into the boxes of the setting's own sheet (101-1).
- **prs-3** (15:28, card "Yes, in the ⋯ menu") Print is a row of the Player tab's ⋯ menu, under Edit and Your characters (101-3). It opens a pop-up that shows the pages first, with one button, "Print or save" (101-5).
- **prs-4** (15:28) "gm should be able to print it too can they access that menu". The GM prints any character: the same row stands in ⋯ on the character's page in the GM's view (101-4).
- **prs-5** (15:30, card "Yes, an extra page") Long text gets smaller, down to 8 points. What still does not fit goes to a plain extra page, and the box says so (101-2).
- **prs-6** (16:00) "Yes to print pop up", on the pictures of the two states: the pages are being made (101-6), and the sheet did not load (101-7).
- **prs-7** (17:06) Asked: "may a player's device load the empty sheet pages from your private pack? This is an exception to your rule that players never read a pack's pictures. Without it, only the GM can print." Answer: "Yes to all 1-6". The exception holds for the sheet's empty pages only; every other picture of a pack stays closed to players (2026-11-22).
- **prs-8** (17:06) Asked: "the ⋯ menu holds only Print. OK?", with the picture of 101-4. Answer: "Yes to all 1-6".
- **prs-9** (20:41, card "Yes to all four") The four last pictures. The GM's pop-up says "The sheet shows what Sam knows." (101-8). The words when the sheet's pages are missing (101-9), when the pages could not be made (101-10), and on the import card when a .zip lacks a page of the sheet (101-11).

## Readings (Claude's, Francis can overrule each)

1. **Paper shows what the player knows,** also when the GM prints it. An unidentified item prints under its cover name. Told to him with 101-4; no objection.
2. **No sheet, no row.** A setting whose pack holds no sheet has no Print row in ⋯.
3. **A box that the app has no value for** prints the number that the pack gives as the sheet's usual one, or stays empty.
4. **Current hit points print** beside the full number, when the sheet has a box for each.
5. **Players read the sheet's empty pages** from the private pack. Now a ruling: prs-7.

## Findings of the critique (page 101), for Francis to pick

| # | Finding | Claude's advice |
|---|---|---|
| 1 | The GM's pop-up does not say that the paper shows only what the player knows. A GM can take it for the full truth | Add one line in the GM's pop-up: "The sheet shows what Sam knows." Approved: prs-9 |
| 2 | The words on the small pages cannot be read in the pop-up. A mistake shows only after "Print or save" | Leave it. The device's own preview shows the page large |

Fixed at once, on Claude's phone frames: the words of the phone's wide button stood at its left edge. They stand in the middle now.

## Not proven, not drawn

- **Printing from the installed app on an iPad is not proven.** The first ticket proves it before anything else is built on it.
- Not drawn: 1024 px, an upright tablet, the PC, the GM's menu on a phone, a pop-up with three pages.
- 101-4 was first drawn with an Edit row, which nothing decides. It was redrawn on 2026-12-23 with Print alone, and Francis approved it (prs-8). What else ⋯ holds in the GM's view is the Player tab's to say.
- The real sheets were filled in Chromium only.
