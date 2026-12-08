---
status: pending
milestone: three small design questions owed before build, ruled 2026-12-08 (sdq-1 to sdq-4): encounter loop B's sent coin, creation entry format's table in Advantages, the Update preview's empty find (#568 item 1)
absorbed-into: `docs/09-new/claude-project-thread-wkgyoy.md` (the 09 lines; sdq-5's in `docs/09-new/claude-project-thread-8iqp80.md`); `docs/design/mockups/index.md` (pictures 74-A1, 74-A2, 74-P1, 74-B1, 74-C1; page 74, `december/74-small-design-questions.html`, drawn in full after the rulings, with its critique and phone audit; approved 2026-12-08, the tablet by Francis, the phone by Claude). Not yet in a spec, 05 or 06: see "Docs to update" under each ruling
supersedes: none. sdq-1 confirms the last clause of elb-8 (`encounter-loop-b-a-2026-12-06.md`, on the branch `encounter-loop-b-sitting-a`)
---

# Three small design questions, 8 December 2026

A short design sitting, Francis with the designer in a project thread. One question at a time, each with pictures and a decision card. Nothing here is built.

| Id | Question | Francis | Ruling |
|---|---|---|---|
| sdq-1 | After a person's coin is sent on, what does her sheet show? (page 69, frame 69-13 C; critique finding 2) | "a" (typed) | The coin's row leaves her list |
| sdq-2 | Does a table named in a class's or a kindred's Advantages show at creation? (the held flag of #706) | A (card) | Yes, under the bullet that names it |
| sdq-3 | What does the Update preview show when a kind's find matches nothing? (#568 item 1) | A (card) | One quiet line, no list headings |

## sdq-1: coin a person carries, once sent

The rulings file of encounter loop B already said "once given, it leaves her list" (elb-8). That clause was the driver's reading of 7 December, not Francis's pick. He has now chosen it himself.

Francis first asked whether this list is one the players see. It is not: the sheet is the GM's sheet of a person at a place, and a person's coin stays the GM's (page 69, "Hidden from players").

| Option | What | |
|---|---|---|
| **A** | The coin's row leaves her list once sent; a toast says where it went, with Undo | **Chosen** |
| B | The row stays as a sent thing does today: "Sent to the party stash." with "Take it back" (the designer's recommendation) | Not chosen |
| C | As drawn: the row stays with "In the party stash." | Not chosen |

- Her "Carries" line on the place's card stops naming the coin once it is sent.
- A wrong send is taken back from the toast's Undo or from the log. The sheet keeps no "Take it back" for coin.
- **For the spec:** a sent thing (not coin) still stays on her list as "Sent to Wren." with "Take it back", as built (`src/app/PersonSheet.tsx`). Coin now differs from a thing on the same list. The spec states both rules side by side.
- Not checked: how the built find shows coin after a send; how a priced lump with no coin count is given.

Picture: `docs/design/mockups/december/png/74-C1-person-sheet-coin-sent-light.png`. Frame 69-13 C on page 69 is still not redrawn.

**Docs to update:** page 69, frame 69-13 C (redraw the "after"), on `encounter-loop-b-sitting-a`; the loop's spec at `/to-spec`. 09: the sdq-1 line.

## sdq-2: a table named in Advantages, at creation

Ruling C of 6 December says a `tableRef` in a creation entry is drawn as the table (`docs/specs/creation-entry-format.md`, on the branch `creation-entry-format`). #706 built it for the entries that draw rule-text blocks: the spells. A class's and a kindred's Advantages at creation are bullets of words, so a table named there drew nothing. The builder held the flag.

| Option | What | |
|---|---|---|
| **A** | The table is drawn under the bullet that names it, as the book's table block | **Chosen** |
| B | Words only, as built | Not chosen |

- It holds for a class's and a kindred's entry at creation, for Advantages and Disadvantages.
- The table takes the bullet's text width: it starts at the bullet's words, not at the bullet's mark.
- A table the viewer may not see draws nothing, title included (hard rule 5; pp-9).
- A reference the reader cannot find draws nothing.
- Cost, said to Francis: a long table makes the entry long, and on a phone the player scrolls further to reach Pick.
- Not drawn: a wide table at 375 px; a bullet that names two tables. The builder follows the built table block's rules for both.

Pictures: `74-A1` (tablet, light; shown), `74-A2` (tablet, dark; not shown), `74-P1` (375 px, light; shown). They are sketches on frame 70-D1 with an invented table. No impeccable critique or audit is run on them.

**Docs to update:** `docs/specs/creation-entry-format.md` (the "A `tableRef` in a creation entry" line: add a class's and a kindred's list bullets), on `creation-entry-format`, by the designer when the loop resumes; a new ticket in that loop; 06, "Entry, book format". 09: the sdq-2 line.

## sdq-3: the Update preview's find that matches nothing

In the Update preview, a kind with more than 50 changes has a find field over its list (page 58, frame 58-4; `src/app/UpdateChanges.tsx`). Page 58 draws no state for a find that matches nothing. As built it shows bare "Removed", "New" and "Reworded" labels over empty lists, or a blank pop-up.

| Option | What | |
|---|---|---|
| **A** | One quiet line under the find field; no list headings | **Chosen** |
| B | Blank, as built | Not chosen |

- **Words:** "No <kind> matches “<what was typed>”." The kind's word is the one the find field uses ("Find an item" gives "No item matches “quill”."). It follows the library's "No pack matches “…”." and the place picker's "No place matches “…”.".
- The line is the muted meta line, left-aligned, in the list's place.
- While some lists still match, a list with no match is not drawn, heading included.
- The find field keeps what was typed. ~~Back stays.~~ The pop-up closes by ✕ only, with no Back (sdq-5, below).

Picture: `74-B1` (375 px, light). Dark and the tablet pop-up are not drawn; the parts are built ones.

**Docs to update:** #568 item 1 can now go to a builder (its mockup: `74-B1`, approved 2026-12-08); 06, the Update preview's row; `docs/specs/update-at-scale.md` if a loop takes it. 09: the sdq-3 line.

## sdq-4: a person's sheet with nothing left (ruled after the drawing)

Raised by page 74's critique (finding 2). Before sdq-1 a person's list could not empty, since sent things stay on it.

| Option | What | |
|---|---|---|
| **A** | Under "Carries", one quiet line: "Nothing now." | **Chosen** (Francis, the card, 8 Dec) |
| B | Neither the label nor a line | Not chosen |

The words follow the place card's built "Carries nothing now.". Frames 74-C2 and 74-P7.

**Docs to update:** the encounter loop B spec at `/to-spec`; 06, the Hoard sheet's person's dress. 09: the sdq-4 line.

## For the spec, from page 74's critique and audit

- The no-match line is a status a screen reader hears (finding 5).
- When the coin's row leaves, focus goes to the next row, or to "Edit the piece's words" (finding 11).
- On a phone the toast sits just above the sheet's top edge, as built (finding 9).

## sdq-5: the kind's pop-up closes by ✕ only (ruled after the build, #794)

The review of #795 found that page 58 (frame 58-4) and page 74 (frames 74-B1 to 74-B3) draw a Back button at the foot of a kind's pop-up, and sdq-3 said "Back stays". The app has had only ✕ there since departure D2 of #476 (merged 2026-12-04): the preview is inline, so a kind's list opens as a pop-up.

| Option | What | |
|---|---|---|
| **✕ only** | The pop-up closes by ✕ at its head, as built; no Back at its foot | **Chosen** (Francis, "x only", 8 Dec) |
| Back | Add Back at the foot, as drawn | Not chosen |

- It holds for a kind's list, the renames' list and Compare in the Update preview (frames 58-4 and 58-6) and for page 74's B frames.
- Frames 58-4 (the kind and the renames, phone), 58-6 (Compare) and the page 74 B frames are redrawn without Back. Compare is covered too (Francis, "yes", 8 Dec); the built Compare already has ✕ only.
- The sketch `74-B1-update-find-nothing-375-light.png` still shows Back; the page 74 frame is the drawing of record.

**Docs to update:** none in a spec (`docs/specs/update-at-scale.md` does not name Back). 09: the sdq-5 line.
