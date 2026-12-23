---
status: written 2026-12-23; tickets not filed
loop: print a character on the setting's own sheet, a loop of its own
rulings: docs/design/rulings/print-sheets-2026-12-23.md (prs-1 to prs-5). Read with them: sr-10 (`sheetFields`), ptb-26 (the ⋯ menu)
intent: docs/intents/2026-12-23-print-sheets.md
gaps: G-321 (docs/11-modelling-gaps.md)
mockups: december/101-print-sheets.html. 101-1, 101-2, 101-3 and 101-5 approved 2026-12-23 (Francis, with the real sheets); 101-4 shown to him 2026-12-23, asked for in his words (prs-4); 101-6 and 101-7 not seen by Francis yet; 101-P1 to 101-P4 approved 2026-12-23 (Claude, phone)
migrations: one, PRS3
order: PRS1 first. PRS2 to PRS5 before the Player tab. PRS6 after #1833 and #1844
parent: not filed
tickets: not filed
---

# Spec: print a character on the setting's own sheet

A player or the GM prints a character on the printed sheet that belongs to the campaign's setting. The app writes the character's values into the sheet's boxes and makes a PDF. Every example here is invented (hard rule 2).

**In plain words, for Francis:**
1. The sheet comes with the setting pack. You add nothing to a campaign, and nothing of the sheet is in the public code.
2. A setting whose pack has no sheet shows no Print row.
3. The paper always shows what the player knows, also when you print it as the GM.
4. **Printing from the app on an iPad is not proven yet.** The first ticket makes a trial page for you to try. If it fails, we stop and choose another way before we build more.
5. One database change: players may read the sheet's pages. They still cannot read a map or a picture that is the GM's.
6. The Print row waits for the new Player tab. The rest can be built before it.

## Problem Statement

A player who wants a character on paper copies each value by hand onto the setting's printed sheet. This is slow, and it is easy to make a mistake. The GM has the same work for a guest or a new player.

## Solution

- **Print** is a row in ⋯ on the Player tab (101-3), and on a character's page in the GM's view (101-4).
- It opens a pop-up with a small picture of each page (101-5). While the pages are made, it says "Making the pages" (101-6). If the sheet does not load, it says so and offers "Try again" (101-7).
- **"Print or save"** hands the finished PDF to the device: the share sheet on an iPad or a phone, the PDF itself on a PC.
- Long text gets smaller, and what still does not fit goes to an extra page (101-2).

## User Stories

**Printing**
1. As a player, I want to print my character on the setting's own sheet, so that I can play from paper.
2. As a player, I want to see the pages before I print, so that I do not waste paper.
3. As a player, I want to save the PDF, so that I can print it later at another place.
4. As a player with an iPad, I want the usual share sheet, so that I find my printer where I always do.
5. As a player on a PC, I want the PDF to open or download, so that I can print it with my own program.
6. As the GM, I want to print any character, so that I can give a sheet to a guest.
7. As a player in a setting with no sheet, I want no Print row, so that I do not tap something that cannot work.
8. As a player with no connection, I want to print if I printed on this device before, so that a bad connection does not stop me.

**What is on the paper**
9. As a player, I want every number on the paper to be the number on my Player tab, so that I can trust it.
10. As a player, I want the sheet's own words round my values, so that the paper looks like the book.
11. As a player with a long name, I want it to fit on its line, so that it does not run over the next box.
12. As a player with many things, I want the rest on an extra page, so that nothing is lost without a word.
13. As a player, I want the box to say that there is more, so that I look for the extra page.
14. As a player, I want a box with no value in the app to stay empty, so that I can write in it by hand.
15. As a player, I want my portrait in the sheet's frame, so that the sheet is mine.
16. As the GM, I want an unidentified item to print under its cover name, so that the paper gives no secret away.
17. As the GM, I want the paper to be safe to hand over also when I print it, so that I do not have to check it.

**Packs**
18. As a pack writer, I want to put the sheet's pages and boxes in the setting pack, so that every campaign of that setting can print.
19. As a pack writer, I want the checker to say which box is wrong, so that I do not find it on paper.
20. As a pack writer, I want an old pack to stay valid, so that I add the sheet when I have time.
21. As the owner of a pack, I want only the people who play with it to read the sheet, so that the publisher's work does not spread.

## Implementation Decisions

"Claude's" marks a technical choice. "Reading N" points to the ruling file: Francis can overrule each.

### PRS1: the PDF, and the proof on an iPad

- **One small PDF writer** (Claude's). In: finished pages as JPEG pictures, each with its paper size. Out: a PDF file with one picture a page, edge to edge. A PDF holds a JPEG as it is, so this needs no library (hard rule 9).
- **Handing it over.** When the device can share a file (`navigator.canShare({ files })`), "Print or save" opens the share sheet. In other cases the app downloads the PDF, as `src/app/download.ts` does for the export. The share sheet opens only from a fresh tap. So the PDF is ready before the button shows.
- **A share that the person closes** is not an error: the pop-up stays as it is.
- **The proof.** A trial page beside the component gallery, never part of the app, draws the invented sheet of page 101 and has the button. It can be put on the Home Screen and opened as an app. Francis tries it on his iPad: the share sheet opens, Print is in it, and the paper has the sheet's own size with nothing cut off.
- **If the proof fails,** the ticket stops with what it saw. The other tickets that do not depend on it may go on. Francis then chooses between saving the file and printing it from Files, and the browser's own print.

### PRS2: the pack's fields

A character layout (`fieldTemplates`, 07) may carry **`printed`**. Players already read layouts, so there is no new kind of entry.

```json
{ "id": "mf-sheet", "appliesTo": "pc", "fields": [],
  "printed": {
    "pages": [ { "imageId": "mf-sheet-front" }, { "imageId": "mf-sheet-back" } ],
    "boxes": [
      { "page": 1, "box": [1480, 1010, 2470, 160], "show": "name" },
      { "page": 1, "box": [600, 2520, 330, 290], "show": "scores.MUS", "align": "center" },
      { "page": 1, "box": [600, 4640, 2350, 2390], "show": "traits", "lines": "many", "title": "Traits" },
      { "page": 1, "box": [3100, 4640, 2350, 2390], "show": "traits", "lines": "many" },
      { "page": 2, "box": [3080, 1130, 1890, 170], "show": "stowed", "part": "name", "title": "Stowed" },
      { "page": 2, "box": [5020, 1130, 350, 170], "show": "stowed", "part": "weight", "align": "right" },
      { "page": 1, "box": [600, 7320, 330, 290], "show": "skills.pole-a-boat", "usual": "1" } ] } }
```

- **`pages`:** the sheet's pages in order, each an image of the same pack. `paper` is `a4` (the default) or `letter`.
- **`box`:** the left edge, the top edge, the width and the height, in tenths of a point from the page's top left corner. All are whole numbers (hard rule 8). An A4 page is 5953 by 8419. A PDF form's own fields give these numbers, but count from the bottom.
- **`show`:** what the app writes. One of the table below, or the key of a field of this layout.
- **`lines`:** `one` (the default) or `many`. **`align`:** `left` (the default), `center` or `right`. **`size`:** the largest letter size in points; without it, the app takes what suits the box.
- **`usual`:** what the box prints when the app has no value (reading 3).
- **`title`:** the heading on the extra page. Boxes that share a `show` share the title of the first one.
- **`option`:** the box counts only while that choice is on, as on a field (of-3).
- **Several boxes with the same `show` and `part`** are one run: the text or the list goes on from box to box, in the order of the file. This is how a sheet with 16 lines for things works.

| `show` | Writes |
|---|---|
| `name`, `class`, `race`, `title`, `company`, `level` | The word or the number that the Player tab shows. `class` with `with: "race"` writes both |
| `portrait` | The character's portrait, cut to the box |
| `scores.<KEY>`, `abilityModifiers.<KEY>` | A score, and its modifier. A column's own figure: `abilityModifiers.<KEY>.<column>` |
| `saves.<key>`, `skills.<code>` | The number to roll |
| `skills`, `traits`, `languages`, `spells`, `notes` | A list. A trait has its name in bold and its text. `except` leaves out the skills that have a box of their own |
| `hp`, `hpMax`, `ac`, `acUnarmoured`, `attack`, `attackAgainst.<ac>` | The figures of the fight. `ac` and the attack follow the campaign's way of counting armour |
| `movement.<mode>` | The distance of that way of moving |
| `xp`, `xpNext`, `xpBonus` | Experience |
| `worn`, `stowed`, `small`, `weapons`, `treasure`, `magicItems` | Things, one a line. `part` is `name`, `weight` or both. A thing that has a more exact box on the sheet is not repeated in a wider one |
| `load`, `coinLoad`, `coin.<key>` | The whole load, the coins' part of it, and the count of one coin |

- **Pictures.** `images` gets `type: "sheet"`: the page with empty boxes. The import keeps it with the pack at up to 3,508 points on its long edge, which is 300 dots an inch on A4. A map keeps 2,400 and art keeps 1,600.
- **The import** reads old packs as before. A `printed` part that it cannot read is left out and named. It never stops an import.
- **The checker** notes: a page with no image, or an image of another type; a box outside its page; two boxes that lie on each other; a `show` that names nothing; a page with no boxes; a list with names and no `title`. When the pack also has `sheetFields`, it notes a printed field with a home and no box.
- **A `sheet` image that something else names,** such as a map, a person or a creature, is an error in the pack: the page would be open to players (PRS3).
- `docs/07-content-packs.md`, `docs/pack-checker.md` and the pack-creation skill change in the same ticket.

### PRS3: players read the sheet's pages (one migration)

Today only the pack's owner, and the GM of a campaign that uses the pack, read a pack's pictures (`private.can_read_pack_file`).

- The function gets one more case: **a member of a campaign that uses the pack reads a page of a printed sheet, and nothing else of the pack.**
- A picture is a page only when a layout of that pack names it in `printed.pages`, and no other entry of the pack names it. When something else names it too, it stays closed (hide too much, never too little).
- A member is a person whom the campaign counts as one today. A person who left, or whose request to join waits, reads nothing.
- The path keeps its two parts, the pack's id and the picture's id. Writing stays the owner's alone.
- The ticket replaces one database function. The driver gives the stamp and checks that no other open ticket replaces that function.

### PRS4: the filled pages

One pure module in characters, with one entry: **a character's values and the layout's `printed` part in, the placed words of each page out.** A placed word has its page, its place, its size and its text. The drawing on a canvas is a thin step after it.

- **The values are the player's.** They come from the same functions as the Player tab, read as the character's player reads them (prs-4, reading 1). This holds for the GM too. Nothing on the paper is worked out a second time.
- **Also the reader's.** A value that the person who prints may not read, such as a player's private note for the GM, is left out.
- **Left out for the GM is not enough:** when the GM prints, the module never receives what the player may not know. So a mistake in the drawing cannot show it.
- **One line:** the letters start at the box's size and shrink to 8 points. A name that is still too long ends with "…".
- **Many lines:** the letters start at 11 points and shrink to 8 for the whole run. What is left goes to the extra page, whole traits and whole things only, and the last line of the box says "More on page 3". A list of things says how many: "6 more on page 3".
- **The extra page** is plain, in the size of the sheet's paper: the character's name, the page's number, and one heading for each box that ran over (101-2). It can run on to a page after it.
- **A setting's option** that hides a value on the Player tab empties its box.
- **Letters:** the app's book face, EB Garamond, which the app already has. A letter that it does not have falls back to the device's own font. The font is loaded before the first page is drawn.
- **The picture:** 300 dots an inch, one page at a time, so that an iPad does not run out of memory. The canvas is emptied after each page.
- **Measured** in Chromium on a cloud computer: about one second for two pages, 1.3 to 3.5 MB. The ticket measures it on WebKit.

### PRS5: the pop-up

- The pop-up of 101-5 to 101-7 and 101-P2 to 101-P4, built from the app's own pop-up and buttons. It is a component that takes a character and stands on no tab, so it can be built before the Player tab. `06` (Components) gets a row.
- **It opens at once** and shows empty pages of the sheet's shape, with "Making the pages". Then the pages appear, and the button with them.
- **More pages than fit** slide sideways, and the next page is cut at the edge, so that a person sees there is more (101-P2).
- **Not loaded:** "The sheet did not load. Check your connection, then try again." and Try again (101-7).
- **Kept on the device.** After the first time, the empty pages stay on the device with the rest of the campaign's copy, and go when the person signs out. An Update of the pack replaces them.
- **A change** to the character while the pop-up is open changes nothing in it. The next opening makes new pages.
- **Nothing is written:** no event, no log line, no Undo. Printing changes nothing in the game.
- **The file's name** is the character's name.
- **Spoken names:** each page's picture says "Page 1 of 2, Brannoch's sheet". "Making the pages" is announced.

### PRS6: the Print row

- **⋯ on the Player tab** gets Print, under Edit and Your characters (101-3, 101-P1).
- **⋯ on a character's page in the GM's view** gets Print, under Edit (101-4). It is there for every character that the GM can open, a dead one too.
- The row is left out when no layout of the campaign's packs has `printed` (reading 2).
- When more than one pack of the campaign has a sheet, the setting's own is used, and a supplement's only when the setting has none (Claude's).
- It waits for #1833 (the new page) and #1844 (⋯ and Edit). Today's page gets no Print row, because it goes away.

### PRS7: the private setting packs

- Work on Francis's PC, one ticket a pack, for the two settings whose sheets he sent. Each gets its page pictures, its boxes and, where it is missing, its `sheetFields`.
- The box list that the design sitting made for each sheet is kept privately with the filled samples, and is the start.
- Each pack's sheet is filled for one real character and looked at by Francis before sitting C.
- Nothing of a pack is committed.

## Testing Decisions

A good test does what a person does and reads what a person reads. It never checks a font size's exact number or which inner function ran.

**Seams** (Claude's proposal):

1. **The filled pages** (PRS4): the module's one entry, with an invented sheet and an invented character.
2. **The whole Player tab and the GM's view,** from one invented test pack, with the stand-in behind them (PRS5, PRS6).
3. **The database's read rule** (PRS3), on a real local database.

The checker's notes are tested as today, from an invented pack file.

- **The leak comes first.** The GM prints a character with an unidentified item, a hidden condition and a cursed blade that the player takes for a good one. The words on every page equal the words of the same print made by the player, and hold none of the hidden ones.
- **The read rule:** a player reads the sheet's page; not a map; not a person's picture; not a page that a map names too; not a page of a pack that the campaign no longer uses. A person who left, one whose request waits, and an outsider read nothing. A player cannot write.
- **Same number, two places:** for each figure in the `show` table, the paper holds what the Player tab shows.
- **Nothing is lost:** for a run of 1, 16, 17 and 200 things, the boxes and the extra pages together hold each thing once.
- **Nothing leaves its box:** every placed word lies in its box, for a name of 100 letters, 0 and 999, and a character with nothing.
- **An option off** empties its box. **No value** prints `usual`, or nothing.
- **The PDF** opens in Chromium, has the right number of pages, and each has the paper's size.
- **States:** waiting, not loaded, Try again, no connection with and without the pages on the device, a share that the person closes, a device that cannot share a file.
- **Layout checks,** with pictures, in light and dark: 101-3 to 101-7 and 101-P1 to 101-P4 at their sizes, and at 1024 px, on an upright tablet and on a PC. Also with three pages.
- **By hand, on Francis's iPad:** PRS1's proof, and one real print of each sheet at sitting C.

## Out of Scope

- A sheet that the app designs for a setting that has none.
- A sheet that a GM adds to a campaign by hand.
- A PDF whose boxes can still be typed in.
- Reading a filled sheet back into the app.
- Printing hirelings, foes, the party, the Pack or the log.
- Colour or size choices in the pop-up.

## Further Notes

### Questions for sitting B

1. Finding 1 of the critique: one line in the GM's pop-up, "The sheet shows what Sam knows." Claude's advice: yes.
2. The two pictures that Francis has not seen: 101-6 (waiting) and 101-7 (not loaded).

### Order

- **PRS1** first: it settles whether the way of printing works.
- **PRS2** next. **PRS3** and **PRS4** after PRS2. **PRS5** after PRS1 and PRS4.
- **PRS6** after PRS3, PRS5, #1833 and #1844.
- **PRS7** after PRS2, and done before sitting C.
- **Tickets, estimate:** 7 low, 8 likely, 10 high.

### Risks

- **The iPad.** No source says plainly that an installed app can share a PDF to a printer. PRS1 is there for this.
- **A printed value drifts from the Player tab** when a later ticket changes a figure. The test "same number, two places" guards it.
- **A new printing of a sheet** moves its boxes. The pack then needs new pictures and a new box list.
