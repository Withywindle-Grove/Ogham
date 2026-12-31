---
status: written 2026-12-23; reviewed twice the same day (PR 1973); tickets filed; nothing merged
loop: print a character on the setting's own sheet, a loop of its own
rulings: docs/design/rulings/print-sheets-2026-12-23.md (prs-1 to prs-8). Read with them: sr-10 (`sheetFields`), ptb-26 (the ⋯ menu)
intent: docs/intents/2026-12-23-print-sheets.md
gaps: G-321 (docs/11-modelling-gaps.md)
mockups: december/101-print-sheets.html. 101-1, 101-2, 101-3 and 101-5 approved 2026-12-23 (Francis, with the real sheets); 101-4 asked for in his words (prs-4), redrawn 2026-12-23 with Print alone, approved 2026-12-23 (Francis, 17:06 UTC, prs-8); 101-6 and 101-7 approved 2026-12-23 (Francis, 16:00 UTC); 101-8 to 101-11 approved 2026-12-23 (Francis, 20:41 UTC, prs-9); 101-P1 to 101-P8 approved 2026-12-23 (Claude, phone)
migrations: one, PRS3
order: PRS1 first. PRS2 to PRS5 before the Player tab. PRS6 after #1833 and #1844
parent: #1974
tickets: PRS1 #1975, PRS2 #1976, PRS3 #1977, PRS4 #1978, PRS5 #1979, PRS6 #1980, PRS7 #1981 and #1982
---

# Spec: print a character on the setting's own sheet

A player or the GM prints a character on the printed sheet that belongs to the campaign's setting. The app writes the character's values into the sheet's boxes and makes a PDF. Every example here is invented (hard rule 2).

**In plain words, for Francis:**
1. The sheet comes with the setting pack. You add nothing to a campaign, and nothing of the sheet is in the public code.
2. A setting whose pack has no sheet shows no Print row.
3. The paper always shows what the player knows, also when you print it as the GM.
4. **Printing from the app on an iPad is not proven yet.** The first ticket makes a trial page for you to try. If it fails, we stop and choose another way before we build more.
5. One database change: players may read the sheet's empty pages. **This is an exception to your ruling of 2026-11-22 that no player reads a picture of a pack. You said yes on 2026-12-23 (prs-7).** Every map and every other picture stays closed.
6. The Print row waits for the new Player tab. The rest can be built before it.

## Problem Statement

A player who wants a character on paper copies each value by hand onto the setting's printed sheet. This is slow, and it is easy to make a mistake. The GM has the same work for a guest or a new player.

## Solution

- **Print** is a row in ⋯ on the Player tab (101-3), and on a character's page in the GM's view (101-4).
- It opens a pop-up with a small picture of each page (101-5). While the pages are made, it says "Making the pages" (101-6). If the sheet does not load, it says so and offers "Try again" (101-7).
- **"Print or save"** hands the finished PDF to the device: the share sheet on an iPad or a phone, a download on a PC.
- Long text gets smaller, and what still does not fit goes to an extra page (101-2).

## User Stories

**Printing**
1. As a player, I want to print my character on the setting's own sheet, so that I can play from paper.
2. As a player, I want to see the pages before I print, so that I do not waste paper.
3. As a player, I want to save the PDF, so that I can print it later at another place.
4. As a player with an iPad, I want the usual share sheet, so that I find my printer where I always do.
5. As a player on a PC, I want the PDF to download, so that I can print it with my own program.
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
- **Handing it over.** "Print or save" opens the share sheet when two things are true: the device can share a file (`navigator.canShare({ files })`), and its main pointer is a finger (`pointer: coarse`). In other cases the app downloads the PDF, as `src/app/download.ts` does for the export. The second condition is there because a browser on a PC can also say that it shares files, and its share window has no Print.
- **The share sheet opens only from a fresh tap.** So the PDF is ready before the button shows.
- **A share that the person closes** is not an error: the pop-up stays as it is. A share that fails for another reason downloads the PDF.
- **The proof.** A trial page beside the component gallery, never part of the app, draws the invented sheet of page 101 and has the button. The ticket commits that sheet's empty pages, its box list and its character as test material, and #1978 uses them again. The page can be put on the Home Screen and opened as an app; it has a manifest of its own, because the app's opens the app. Francis tries it on his iPad: the share sheet opens, Print is in it, and the paper has the sheet's own size with nothing cut off.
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
- **`show`:** what the app writes. One of the table below, or the key of a field of this layout (an outlook, a moon sign). A field that only the GM reads prints nothing.
- **A box with more than one thing** has a list: `"show": [ { "show": "spells", "label": "Spells in the book." }, { "show": "spellsReady", "label": "Ready today." }, { "show": "notes" } ]`. They stand one under the other, each `label` in bold (101-1).
- **`lines`:** `one` (the default) or `many`. **`align`:** `left` (the default), `center` or `right`. **`size`:** the largest letter size in points; without it, the app takes what suits the box.
- **`join`:** how a list is written: `lines` (the default) or `commas`. With `commas`, Tongues is one line. `skills` keeps one line for each kind of roll, with the skills of that kind after each other, as Knacks in 101-1.
- **`usual`:** what the box prints when the app has no value (reading 3).
- **`title`:** the heading on the extra page. Boxes that share a `show` share the title of the first one.
- **`option`:** the box counts only while that choice is on, as on a field (of-3).
- **Several boxes with the same `show` and `part`** are one run: the text or the list goes on from box to box, in the order of the file. This is how a sheet with 16 lines for things works.

| `show` | Writes |
|---|---|
| `name`, `class`, `race`, `title`, `company`, `level` | The word or the number that the Player tab shows. `class` with `with: "race"` or `with: "title"` writes both, with a comma |
| `portrait` | The character's portrait, cut to the box |
| `scores.<KEY>`, `abilityModifiers.<KEY>` | A score, and its modifier. A column's own figure: `abilityModifiers.<KEY>.<column>`. The column `literacy` reads as the sheet's own literacy field: a word typed by hand or saved, else the class's own while it holds, else the score's (#2753) |
| `saves.<key>`, `skills.<code>` | The number to roll |
| `skills`, `traits`, `languages`, `spells`, `spellsReady`, `notes` | A list; the notes are text. A trait has its name in bold and its text. `except` leaves out the skills that have a box of their own |
| `hp`, `hpMax`, `ac`, `acUnarmoured`, `attack`, `attackAgainst.<ac>` | The figures of the fight. `ac` and the attack follow the campaign's way of counting armour |
| `movement.<mode>` | The distance of that way of moving |
| `xp`, `xpNext`, `xpBonus` | Experience |
| `worn` | What is worn, then what is in hand |
| `stowed` | What is carried loose, then each container with its contents under it |
| `small` | Things that weigh nothing |
| `weapons`, `treasure`, `magicItems` | The things of that kind, wherever they are, as the player knows them. A thing in one of these boxes is not repeated in `worn` or `stowed` |
| `load`, `coinLoad`, `coin.<key>` | The whole load, the coins' part of it, and the count of one coin |

- **A thing's words** are the ones that the Pack tab shows: its name, "× 3" for a stack, ", in hand" and ", lit". `part` is `name`, `weight` or both. The weight is that of the whole stack, in the unit of the campaign's way of counting load: weight or slots. A campaign that counts no single thing leaves the weight empty.

- **Pictures.** `images` gets `type: "sheet"`: the page with empty boxes. The import keeps it with the pack as a JPEG of up to 3,508 pixels on its long edge, which is 300 dots an inch on A4, and under the 10 MB that the store takes. A map keeps 2,400 and art keeps 1,600. A `sheet` image needs no `alt` and no `visibility`: the app gives the page its spoken name (PRS5).
- **Its own name in the store:** `<pack id>/sheet!<image id>`. Players read by this name (PRS3), so nothing else may get it:
  - `library.addPicture` takes what the picture is (map, art or sheet) and its id, and builds the name itself. No caller gives it a name.
  - It refuses an id that is not a pack id: small letters, digits and single dashes (`ID` in `src/modules/library/entryId.ts`). A map's id passes this rule at the import today. **An art picture's id passes no rule today,** so an art picture with the id `sheet!keep` would be open to players. `readNamedArt` gets the same rule for the id as it is after its spaces are cut: the picture is not kept, and the checker names it.
  - The pack's owner can still write any name in their own folder by hand, outside the app. Those are the owner's own pictures, to give or not.
- **A pack that came without its pictures** (a .pack.json, or a .zip that misses a page): "Import the .zip…" and an Update from a .zip bring the pages, as they bring a map's picture. The built notice "2 pictures did not come with this file" counts the sheet's pages too (Claude's: with them left out, its number would be wrong).
- **Several `printed` parts** in one pack: the first layout whose option is on is used. An Update and an export keep `printed` and the pages.
- **The import** reads old packs as before. A `printed` part that it cannot read is left out and named. It never stops an import.
- **The checker** notes: a page with no image, or an image of another type; a box outside its page; two boxes that lie on each other; a `show` that names nothing; a page with no boxes; a list with no `title`; a page whose picture is not in the bundle, or is over the store's limit; a second `printed` part that no option tells apart.
- **A `sheet` image that a map, a person or a creature names** gets a note: nothing shows it there.
- `docs/07-content-packs.md`, `docs/pack-checker.md` and the pack-creation skill change in the same ticket.

### PRS3: players read the sheet's pages (one migration)

Today only the pack's owner, and the GM of a campaign that uses the pack, read a pack's pictures (`private.can_read_pack_file`). Francis ruled on 2026-11-22 that a player never reads one (`09b`, [perm]). This row makes one exception, for these pages only: "may a player's device load the empty sheet pages from your private pack?" **"Yes to all 1-6"** (Francis, 2026-12-23, 17:06 UTC, prs-7).

- The function gets one more case: **a member of a campaign that uses the pack reads a page of its printed sheet, and nothing else of the pack.** A file is a page when both are true: its name starts with `sheet!`, and the rest of the name is an image that a character layout of the pack names now, in `printed.pages`. So a page that an Update took out of the sheet closes again.
- **The function compares exactly:** `like 'sheet!%'` on the second part of the path. Never `ilike`, and never a trim: they would let in a name that the import does not write.
- **Before it opens anything,** the migration looks for a stored file of `pack-files` whose name already starts with `sheet!`. With one there, it stops and says which pack holds it.
- **Not proven:** that the store takes `!` in a file's name. The first test of the ticket writes one and reads it back on the local database. If the store refuses it, the ticket takes another sign that no pack id can hold, here and in PRS2.
- **Why the entries alone never decide.** A map's picture lies under the map's own id and no entry "names" it. A person's picture can be named in the hidden part of an entry, or in an entry that is marked removed. An old map can still lie under an id that an Update gave to something else. A rule that looks all of this up can miss one, and then a map is open. A name that the app gives to a `sheet` image only has no such gap. The look at the layouts can only close a file, never open one.
- A member is a person whom the campaign counts as one today. A person who left, or whose request to join waits, can read no page from that moment. A link made before that lives up to 60 minutes, as every picture's link does. The pages that their device keeps go by the rules of PRS5.
- The path keeps its two parts. Writing stays the owner's alone.
- The ticket replaces one database function, with the stamp that the driver's rule gives at the commit: the newest pushed stamp plus one minute, with 35 as the seconds. The driver checks that no other open ticket replaces that function.
- 03 (the row on pack pictures), 07 (§9) and 02 (Storage) say the exception in the same ticket.

### PRS4: the filled pages

One pure module in characters, with one entry: **a character's values and the layout's `printed` part in, the placed words of each page out.** A placed word has its page, its place, its size and its text. The drawing on a canvas is a thin step after it.

- **The values are the player's** (prs-4, reading 1). They come from the same functions as the Player tab. Nothing on the paper is worked out a second time.
- **On the GM's device** the rows hold the GM's truths. So one step comes first, and the module gets only what it gives: **the character as its player reads it.** This step is one function with a list of what it lets through. What is not on the list prints nothing. It builds on what the GM's view has today (`useSeesAsGm`, `asPlayerSees`), and holds these rules:
  - A thing that is not identified has its cover name and the kind that the player sees, before the things are sorted into boxes. So it is not in `magicItems`, and it is not missing from `stowed`.
  - A thing, a condition, a trait or a layout field that the player cannot see is not there at all.
  - `load`, armour and attack are the figures that the player's own page shows. A figure that a hidden fact changes keeps the player's number.
  - The GM's own line on the Pack and the true time left of a condition (pg32-4, gms-2) never enter.
- **No second migration** (Claude's). Reads "as this player" from the database would be the other way. They cost more, and the GM's view does not use them for the character's own rows today. If the leak test finds a value that this step cannot make from the GM's rows, the ticket stops and says so.
- **One line:** the letters start at the box's size and shrink to 8 points. A name that is still too long ends with "…".
- **Many lines:** the letters start at 11 points and shrink to 8 for the whole run. What is left goes to the extra page, whole traits and whole things only, and the last line of the box says "More on page 3". A list of things says how many: "6 more on page 3".
- **A run of one-line boxes** (16 lines for things): each line shrinks on its own. When there are more things than boxes, the last name box says "6 more on page 3" and its weight box stays empty. The weights follow the names: the name and the weight of one thing always stand in the same line.
- **The extra page** is plain, in the size of the sheet's paper: the character's name, the page's number, and one heading for each box that ran over (101-2). It can run on to a page after it.
- **A setting's option** that hides a value on the Player tab empties its box.
- **Letters:** EB Garamond, regular and bold. The app has it in one weight today (600, for headings), so the ticket adds these two from the package that it already uses: no new dependency. They load with the pop-up, before the first page is drawn, and go into the offline copy. 02 (Fonts) names them. A letter that the face does not have falls back to the device's own font.
- **The picture:** 300 dots an inch, one page at a time, so that an iPad does not run out of memory. The canvas is emptied after each page.
- **Measured** in Chromium on a cloud computer: about one second for two pages, 1.3 to 3.5 MB. The ticket measures it on WebKit.

### PRS5: the pop-up

- The pop-up of 101-5 to 101-10 and 101-P2 to 101-P7, built from the app's own pop-up and buttons. It is a component that takes a character and stands on no tab, so it can be built before the Player tab. `06` (Components) gets a row.
- **It opens at once** and shows empty pages of the sheet's shape, with "Making the pages". Then the pages appear, and the button with them.
- **More pages than fit** slide sideways, and the next page is cut at the edge, so that a person sees there is more (101-P2).
- **Not loaded:** "The sheet did not load. Check your connection, then try again." and Try again (101-7).
- **Pages that are not there.** A pack that was imported without its pictures names a sheet and has no pages. Then "Try again" cannot help, and the pop-up says: "The sheet's pages are missing. The GM can import the setting's .zip again." with no button (101-9). Importing its .zip brings the pages (PRS2).
- **Pages that cannot be made,** for example when the device has no memory left: "The pages could not be made. Try again." with Try again (101-10).
- **The GM's pop-up** has one line at the left of the button, over it on a phone: "The sheet shows what Sam knows.", with the player's name (101-8). The player's own pop-up does not have it.
- **A .zip that lacks a page of the sheet.** The import card shows the built row for pictures left behind with other words: "1 page of the printed sheet is not in this .zip." ("2 pages of the printed sheet are not in this .zip."), under it "Characters can be printed when it is there. Add the page to the .zip, then import it again." (for more: "when they are there", "Add the pages"), and "Import the .zip" (101-11). A .pack.json keeps the row's words of today.
- **Kept on the device.** After the first time, the empty pages stay on the device with the pack's copy and follow all its rules (`src/app/packCache.ts`): they go at sign-out, when another person signs in, when the pack is taken off, and when the campaign is no longer listed or kept. An Update of the pack replaces them. With no connection, the character's values and portrait are those of the device's copy; a portrait that is not there leaves its frame empty.
- **A change** to the character while the pop-up is open changes nothing in it. The next opening makes new pages.
- **Nothing is written:** no event, no log line, no Undo. Printing changes nothing in the game.
- **The file's name** is the character's name, without the signs that a file name cannot have; with nothing left, "Character".
- **Spoken names:** each page's picture says "Page 1 of 2, Brannoch's sheet". "Making the pages" is announced.

### PRS6: the Print row

- **⋯ on the Player tab** gets Print, under Edit and Your characters (101-3, 101-P1).
- **⋯ on a character's page in the GM's view** gets Print as its last row (101-4). It is there for every character whose page the GM can open in that view. The view's ⋯ button is drawn on 99-G1, and the Player tab's spec does not say what it holds. The menu holds Print alone (prs-8). A row that a later ruling of Francis has put there when this ticket starts stays.
- **101-4 is approved:** "the ⋯ menu holds only Print. OK?" "Yes to all 1-6" (Francis, 2026-12-23, 17:06 UTC, prs-8).
- The row is left out when no layout of the campaign's packs has `printed` (reading 2).
- When more than one pack of the campaign has a sheet, the setting's own is used, and a supplement's only when the setting has none (Claude's).
- It waits for #1833 (the new page) and #1844 (⋯ and Edit). Today's page gets no Print row, because it goes away.

### PRS7: the private setting packs

- Work on Francis's PC, one ticket a pack, for the two settings whose sheets he sent. Each gets its page pictures, its boxes and, where it is missing, its `sheetFields`.
- The box list that the design sitting made for each sheet is kept privately with the filled samples, and is the start.
- Each pack's sheet is filled for one real character and looked at by Francis before sitting C.
- Nothing of a pack is committed.

## Testing Decisions

A good test does what a person does and reads what a person reads. It never checks which inner function ran, and of the letters only that none is under 8 points.

**Seams** (Claude's proposal):

1. **The filled pages** (PRS4): the module's one entry, with an invented sheet and an invented character.
2. **The whole Player tab and the GM's view,** from one invented test pack, with the stand-in behind them (PRS5, PRS6).
3. **The database's read rule** (PRS3), on a real local database.

The checker's notes are tested as today, from an invented pack file.

- **The leak comes first.** The test sheet has a box for every row of the `show` table. The character has a marked hidden value in every place where the GM can know more: an unidentified magic thing, a cursed blade that the player takes for a good one, a hidden thing, a hidden condition with a true time, a hidden trait, a field that is the GM's, a hidden figure behind armour, attack and load. The GM prints from the GM's reads, and the player prints from the player's reads. The words on every page are equal, and hold no marked value. It runs on the stand-in and on the real database.
- **The read rule:** a player reads the sheet's page; not a map; not a person's or a creature's picture; not a map whose id is the same as a sheet's image; not a map that an Update turned into a sheet; not a page of a pack that the campaign no longer uses; not a page of another pack; not a stored `sheet!` file that no layout of the pack names now, or that only a layout marked removed names. `library.addPicture` refuses a map and an art picture whose id is not a pack id: `sheet!x`, ` sheet!x` with a space before it, `Sheet!x`. The import keeps no art picture with such an id, and the checker names it. A person who left, one whose request waits, and an outsider read nothing. A player cannot write.
- **Same number, two places:** for each figure in the `show` table that the Player tab shows, the paper holds the same. The ticket writes the function behind each row; a figure that no screen shows is tested on that function.
- **Nothing is lost:** for a run of 1, 16, 17 and 200 things, the boxes and the extra pages together hold each thing once.
- **Nothing leaves its box:** every placed word lies in its box, for a name of 100 letters, 0 and 999, and a character with nothing.
- **An option off** empties its box. **No value** prints `usual`, or nothing.
- **The PDF** opens in Chromium, has the right number of pages, and each has the paper's size.
- **States:** waiting, not loaded, Try again, no pages in the pack, pages that cannot be made, no connection with and without the pages on the device, a share that the person closes, a device that cannot share a file, and a PC that can.
- **Layout checks,** with pictures, in light and dark: 101-3 to 101-11 and 101-P1 to 101-P8 at their sizes, and at 1024 px, on an upright tablet and on a PC. Also with three pages.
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

1. Answered 2026-12-23: the GM's pop-up says "The sheet shows what Sam knows." (101-8, prs-9).
2. Answered 2026-12-23: the words for missing pages, for pages that cannot be made and for a .zip that lacks a page (101-9 to 101-11, prs-9).
3. Answered 2026-12-23: players may read the sheet's empty pages from the pack, and no other picture of it (prs-7).
4. Answered 2026-12-23: the GM's menu holds Print alone (101-4, prs-8).

### Order

- **PRS1** first: it settles whether the way of printing works.
- **PRS2** next. **PRS3** after PRS2. **PRS4** after PRS1 (its test sheet) and PRS2. **PRS5** after PRS1 and PRS4; it does not wait for PRS3, because its tests can put the pages on the device by the owner's read.
- **PRS6** after PRS3, PRS5, #1833 and #1844.
- **PRS7** after PRS2, and done before sitting C.
- **Tickets, estimate:** 7 low, 8 likely, 10 high.

### Risks

- **The iPad.** PRS1 settled it: Francis tried the trial page on his iPad on 2026-12-23, and Print is there. A print on real paper stays for sitting C.
- **A printed value drifts from the Player tab** when a later ticket changes a figure. The test "same number, two places" guards it.
- **A new printing of a sheet** moves its boxes. The pack then needs new pictures and a new box list.
