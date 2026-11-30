---
status: absorbed
milestone: December first play (loop 5b, the town, the rest: sitting B of its spec; before 5 December)
absorbed-into: docs/specs/town-rest.md (status, User Story 13, Implementation Decisions: the pieces' table, Tickets, the cut order, Piece E, Piece K; Testing Decisions, seam 1; Further Notes), docs/09-decisions-log.md (2026-11-30); 05 and 06 at the build; built in PR #281 (town-rest, merged 49cecec, 2026-11-30), docs caught up in `docs-loop5b-catchup`
supersedes: l5b-2's words on the watch alone ("in Knowledge only, as built"; `loop5b-town-a-2026-11-29.md`, not rewritten), by trb-1; nothing else. trb-1 to trb-3 settle the three ⚑ left open in `docs/specs/town-rest.md` (Further Notes, B1 to B3); sitting A's rulings (l5b-1 to l5b-7, l5b-5a) stand
---

# The town, the rest: sitting B rulings (2026-11-30)

Sitting B of loop 5b (`process-loop-2026-11-27.md`), held with Francis on 29 and 30 Nov 2026 on `docs/specs/town-rest.md`. He approved the spec and the ticket list ("Yes"). The ids are `trb-1` to `trb-3`, one each for ⚑ B1 to B3. Each was the spec's lean, "A". Each 09 line is at the end of `docs/09-decisions-log.md`, dated 2026-11-30.

## Tickets

Thirteen tickets, #267 to #279, sub-issues of #266.

| Ticket | What | Issue | Rulings here |
|---|---|---|---|
| Pieces A and B | The two migrations: the map number in the players' town list; availability in words reads "?" | #267 | none |
| Piece C | The map number on the ask cards and in Ask for… | #268 | none |
| Piece D | The pack checker's shop error and two notes; the importer's fields warning | #269 | none |
| Piece L | A place picture that fails to load | #270 | none |
| Piece M | A save's own line; the general rule behind an ⓘ | #271 | none |
| Piece E | The town on the GM's place page (TC1) | #272 | trb-1, trb-3 |
| Piece F | Places in town and Things to do (TC2) | #273 | trb-3 |
| Piece G | A place opened in the wide sheet (TC3) | #274 | trb-3 |
| Piece H | The keeper's box (TC4) | #275 | none |
| Piece I | The eyes on a place's sheet (TC5) | #276 | none |
| Piece J | The GM's stock as the book's table (TC10) | #277 | none |
| Piece K1 | The players' town, "Places you know", a place's sheet for a player (TC14) | #278 | trb-2 |
| Piece K2 | "In town" as three tiles; "Where you stay" leaves (TC14) | #279 | none |

- A and B are one ticket: the two migrations go to the main project in one push (tac-12).
- K is split in two: K1 is the page and the sheet, K2 the tiles. A cut reaching either comes back to Francis, as K's did.
- L blocks G: #270 merges before #274 (the shared picture part; the spec allowed before G or after K, and the tickets chose before).

## Rulings

| ID | Question | Options | Ruling | Francis said |
|---|---|---|---|---|
| trb-1 | B1: the watch's box. l5b-2 keeps it "in Knowledge only, as built", but the built Knowledge sheet does not hold the watch: only the old town card draws it, so once the town moves to the place page the watch has no home | A: on the GM's card, where TW1 draws it, the built box reused. B: in Knowledge, drawn first. C: no watch on the page on 5 December | A: on the GM's place card, where frame TW1 draws it; the built box is reused. No new frame | "A" |
| trb-2 | B2: a setting's shop or lodging in "Places you know". It has no number and no parts to show, and page 54 draws only a pack's places | A: a plain row, no chevron, no tap. B: it opens the sheet, which says what it does. C: left off the list | A: a plain row, its name and its kind, no chevron, no tap, as the built line | "A" |
| trb-3 | B3: the cut rank of TC1, TC2 and TC3. l5b-1 names none; TC5 and TC10, never cut, cannot be built without them, and TC14 needs all five | A: never cut, as TC5 and TC10. B: a cut reaching them comes back to Francis | A: TC1, TC2 and TC3 are never cut, as TC5 and TC10 | "A" |

## What they mean

- **trb-1.** The watch's box stands on the GM's card in a town, its last part, as TW1 draws it. It is the box the old town card draws today, reused, never redrawn. It is the GM's only: no player is sent any of it (hidden means hidden). A town with no watch draws no box. The rest of l5b-2 stands: the town's facts and "About the town" stay in Knowledge only, and the card adds "Overview" and the Tables. What changes: l5b-2 said the watch stays in Knowledge, but Knowledge never held it; this is its one home. Cost: a small part of a turn in piece E (#272).
- **trb-2.** "Places you know" lists what the GM has shown. A setting's shop or lodging has no number and no parts, so its row has nothing to open: it reads as the built line, its name and its kind, with no chevron and no tap. It stands among the places with no number, by name. It is still offered in Ask for… (unchanged). A tap that opens nothing would be worse than no tap.
- **trb-3.** The cut order now reads: the save notes first, then TC8, then TC4. Never TC1, TC2, TC3, TC5, TC10, or the map numbers with C6. A cut reaching TC14 (K1 or K2) comes back to Francis. If the town's chain is not whole, the old town screen stays (l5-1), unchanged.

## Not checked

- TW1 draws the watch's box last, after the facts, "About the town" and the Tables. l5b-2 and page 23 move those three off the card, so the box's neighbour in TW1 is not on the built card. "Last on the card" is the reading here; it is seen built beside TW1 at sitting C (the spec's Pictures owed).
- No frame draws a setting's shop as a plain row in "Places you know": page 54 draws only a pack's places. Francis ruled knowing that. It is shown as built, beside 54-1, in #278's `pr-text.md`, and seen at sitting C.
- Whether the built watch box can be lifted from the old town card without that card: the builder of #272 reads it. If it cannot be reused as it is, that is a stop and a report, not a redraw.
- No built screen was run, and no private pack was read, at this sitting.

## Docs to update

- Now, in this commit: `docs/specs/town-rest.md`, `docs/09-decisions-log.md`. Nothing in `docs/10-open-questions.md` matched.
- At the build, with the spec's "Docs at the build": 06's "GM's place page" and "Town screen" rows (trb-1), "Players' town" (trb-2); 05's town screen (trb-1, trb-2).
