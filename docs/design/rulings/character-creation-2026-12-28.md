---
status: pending
milestone: character creation in the standard look (parent #2369)
absorbed-into: `docs/06-screens-and-design.md`, Character creation, guided (one line, 2026-12-28); each component row changes with its build
supersedes: the four-and-two score tiles on a tablet; the "Buy" button and the price under a row of the shop (cs-21, picture creation/final 21-F5); the Freeform page of M4b (one column of fields); "From your class" under each spell of the review
---

# Character creation in the standard look (2026-12-28)

Page 106, `docs/design/mockups/december/106-character-creation.html`, draws each step in the standard look (`design-standard-2026-12-27.md`) with the shared parts (`shared-parts-2026-12-27.md`). Francis asked for it on 28 December 2026: "Character creation needs to be updated to our current common design standards". Francis approved each picture on a card that day. Times are UTC. Nothing is built.

| Id | Ruling | Whose |
|---|---|---|
| crs-1 | Class, and each step where you pick from a list (Method, Kindred, Patron, First spells, Languages, Weapon skills, Backgrounds), as 106-1: raised tiles, two columns on a tablet, one while an entry is open beside them | Francis, card, 20:52 |
| crs-2 | Scores and Adjust scores as 106-2a and 106-2b: three and three, on a tablet and on a phone | Francis, card, 20:55 |
| crs-3 | Who they are as 106-3 | Francis, card, 20:59 |
| crs-4 | Gear as 106-4a: the load stands beside the starting coin | Francis, card, 21:07 |
| crs-5 | The shop as 106-4b: the button is two coins and the price, in place of "Buy". "cost should be in the button with coins next to it instead of "buy"" (21:09). The spoken name stays "Buy <thing>, <price>". The town's market takes the same row | Francis, card, 21:17; the spoken name and the market are Claude's |
| crs-6 | Details as 106-4c | Francis, card, 21:18 |
| crs-7 | The review as 106-5, one page for the player and the GM | Francis, card, 21:21 |
| crs-8 | Freeform as 106-6a: like the setting's printed character sheet, with Kindred and Class. "Make the free form page look like the setting character sheet" and "We used the characters sheet s for printing" (21:22) | Francis, card, 21:25 |
| crs-9 | The first page as 106-6b | Francis, card, 21:26 |
| crs-10 | The groups of Freeform, their order and what stands side by side come from the pack's `printed.boxes`. Only the boxes that the page asks for show. The rest stand last, under "Not on the sheet" | Claude, from crs-8 |
| crs-11 | A setting with no printed sheet takes the look of 106-6a with the groups of its sheet layout | Claude, from crs-8 |
| crs-12 | What stays: the Pick button of each row (ct-1, cs-3; std-16's tap on the tile is for pop-ups), the creation foot (G-208, ct3-5; std-6's equal parts are for pop-ups), and the move to the next step after a pick on Kindred or Class | Claude, from Francis's earlier rulings |
| crs-13 | "Pick a race first." says the step's own word, and the warning comes only after a tap on Next | Claude, from the voice guide (06, Words and voice) |
| crs-14 | The phone, and the states 106-S1 to 106-S4. Two findings to mend in the build: Back is at least 44 px wide; the three narrow names in Derived values get a 44 px target | Claude, after the audit on page 106 |
| crs-15 | At level up, a class that has a roll table with the same powers rolls its new power on that table, as 106-7 (#2404). A class that chooses keeps the rows with Pick (68-C1) | Francis, card, 21:41 |

What each page loses and what moves: the notes under each picture of page 106. Each was shown to Francis with its picture (std-14).

## Docs to update

- `docs/06-screens-and-design.md`: one line under Character creation, guided, with this file. The build of each ticket changes the rows of its own parts: Creation step shell, Option row, Entry (book format), Score tiles, Average stepper, Stock row, Add item sheet, Details step, Review step, Derived fields, Choice card.
- `docs/05-features.md`, Freeform: no change. It asks for Kindred and Class already; the build does not.
- `docs/09-new/claude-project-thread-iilqwl.md`: the lines of this file.
