---
status: written 2026-12-24 by a thread that followed `/to-spec` (a model cannot type it). Francis approved the tickets on a card, 2026-12-24 03:45 UTC. The six questions at the end are open
loop: the Magic tab
parent: #2130
rulings: `docs/design/rulings/magic-tab-2026-12-24.md` (mgt-1 to mgt-72). Read with it: ptb-14 and 99-P19 (`player-tab-2026-12-22.md`), mt-8, mt-25, mt-26, mt-28, mt-33 and mt-34 (`magic-tab-a-2026-12-10.md`), pt-1 to pt-14 (patrons)
intent: `docs/intents/magic-tab-2026-12-10.md`; the sitting opened on the audit of 2026-12-21 (private notes repository, `scratch/magic-tab-audit/`)
mockups: `docs/design/mockups/december/104-magic-tab.html` (page 104). Francis approved the tablet frames from 2026-12-23 16:28 UTC to 2026-12-24 02:21 UTC; the phone is approved by Claude, 2026-12-24
migrations: five, MM1 to MM5 below. Each is built on a local database and takes its stamp from the coordinator
order: the parts with no page of their own start from `main`. The page starts after the new Scene (`docs/specs/scene-build.md`) is on `main`. "Order and go-live" says which
replaces: the parts of `docs/specs/magic-tab-spell-books.md` (9c) and `docs/specs/magic-tab-spell-effects.md` (9d) that are not built. Nothing is built from those two files any more
tickets: filed 2026-12-24, sub-issues of the parent, with native blocked-by links; the list is under Further Notes. Reviewed once (Fable, high), and repaired
---

# Spec: the Magic tab

One page shows the spells that a character has ready. One row of tiles over it opens the rest: tomorrow's spells, the spell books, the patron, the downtime activities and the rules. Every example is invented (hard rule 2). Frame ids start with 104: A to H are the tablet, Q the phone.

**In plain words, for Francis:**
1. This builds the page you approved. Nothing in it is redesigned here.
2. The database gets new pieces: several spell books with a state, copying, a cast that puts a status on people, spell links that players may open, and a lock so that an unidentified scroll does not tell its spells.
3. Research, Seek counsel, Craft item, Rewrite and Replace open a downtime page that has no design. Until it has one, each button says so and does nothing.
4. The packs must gain a few things: the icons of powers, the patron's picture, the words for a druid's circle, the spells on a scroll. The page works without them, but is plainer.
5. Most of the work waits for nothing but the new Scene. "Order and go-live" lists what can start now.
6. Six questions wait for you, at the end, and a few small parts must still be drawn. None of them stops the first tickets.

## Problem Statement

A caster's page is long, and it shows levels, rules and next rest before the spells. The app cannot say that a spell book is lost. A player cannot copy a spell from a scroll. A spell that puts a status on three friends takes the GM three taps for each. The patron's page is cut into pieces. A class with powers and no spell slots has no Magic tab. In the spell lists a tap can open the wrong words (#1503).

## Solution

| # | Row | What changes | Frames |
|---|---|---|---|
| MGT1 | Pack format | The new fields for kinds of patron, icons, activities, copying and scrolls. | none: data and logic only |
| MGT2 | Spell books, stored | A list of books, each with a state. Copying. | none: data and logic only |
| MGT3 | A cast with statuses, stored | One change for the cast, its statuses and the ring. | none: data and logic only |
| MGT4 | Colours and icons | Tokens, the new icons, the six book pictures. | none of its own |
| MGT5 | A spell's pop-up | One shape for a spell and for a power; two ways. | 104-B1, B2, Q8 |
| MGT6 | The page | The tiles, the prepared spells, the grey row, the class with powers alone, the GM's view. | 104-A1 to A8, B3, Q1 to Q5, Q17 |
| MGT7 | Who the effect goes on | The party in a grid; the ring on the caster. | 104-H1 to H3, Q22, Q23 |
| MGT8 | Memorise and Pray | A strip of levels; a plus that becomes a counter. | 104-C1 to C5, Q6, Q7 |
| MGT9 | Grimoire | The books, the red box, the GM's three buttons. | 104-D1 to D5, Q9 |
| MGT10 | Copy a spell | The list, the roll, Failed and Copied. | 104-D6 to D10, Q10, Q11 |
| MGT11 | Arcana and Divinity | Rows with their details; turning the undead. | 104-E1 to E9, Q12 to Q16 |
| MGT12 | The patron | The patron's page, its status, the GM's form. | 104-F1 to F8, Q21, Q24 |
| MGT13 | Spellcasting | The open book: the rules and the spell lists. | 104-G1 to G4, Q18 to Q20 |
| MGT14 | Old parts go | The replaced parts leave; docs. | none: removal |

## User Stories

**The page**
1. As a caster, I want all my prepared spells in one list when the tab opens, so that I cast with one tap.
2. As a caster, I want embers beside each spell, so that I see what is left without reading.
3. As a caster, I want a spent spell to keep its place in grey, so that the list does not move.
4. As a caster, I want a grey Cast to say why, so that I am not left with a dead button.
5. As a player, I want a tap on my portrait to open the Player tab.
6. As a divine caster, I want my patron's icon to be gold or red, so that I know how I stand.
7. As a player who does not see colour, I want the same thing said in words or by a shape.
8. As a divine caster in a campaign without patrons, I want no Patron tile.
9. As a druid with a circle, I want the word "Circle", not "Patron".
10. As a player of a class with powers and no spell slots, I want the tab, with my powers as rows.
11. As a caster with nothing prepared, I want the page to say so.
12. As a player with a phone, I want the tiles and then the list, with no sideways scroll.
13. As a GM, I want the same page for a player's character, and what I do logged as mine.
14. As a player who uses a screen reader, I want each tile, row and button to have a spoken name, and the count of embers in words.

**A spell**
15. As a player, I want a tap on a spell to show its whole text, word for word.
16. As a caster, I want to pick the way when a spell has two.
17. As a caster, I want a ward to go on the friends that I tap, so that the GM does not add each status.
18. As a caster, I want to cast with nobody marked, so that a foe can be the target.
19. As a caster, I want a second ward on the same friend to start its time again.
20. As a caster who concentrates, I want a ring with the spell's name, so that I do not forget it.
21. As a player, I want one Undo in the Log for the cast and all its statuses.
22. As a GM, I want no player to add any other status.

**Next rest**
23. As an arcane caster, I want only the spells that I know in Memorise.
24. As a divine caster, I want only the spells that I may ask for in Pray.
25. As a caster, I want a level that I cannot cast to be absent.
26. As a caster who changes nothing, I want the same spells after the rest, with no tap.
27. As a caster on a slow line, I want each tap kept.

**The books**
28. As an arcane caster, I want to see which spells are in which book.
29. As an arcane caster, I want a red box when a book is lost or destroyed.
30. As a GM, I want to be the only one who marks a book lost, destroyed or found.
31. As an arcane caster, I want to copy a spell from a scroll or a book that I carry.
32. As a player, I want to roll at the table and then tap Failed or Copied.
33. As a player, I want the campaign's own rule beside the roll.
34. As an arcane caster, I want a spell that I failed to learn to stay grey, with the reason.
35. As an arcane caster with several books, I want to pick the book by its cover.

**Activities, powers and the patron**
36. As a caster, I want each activity with its time and cost, so that I choose before I read.
37. As a caster, I want the button to say what the activity does.
38. As a divine caster, I want my powers and turning in one list.
39. As a divine caster, I want the number to roll for each kind of undead.
40. As a divine caster, I want my patron's page as the setting prints it.
41. As a divine caster in disfavour, I want why, the penalty and how to make it good.
42. As a GM, I want to change the standing by hand, with Undo.
43. As a player, I want a spell named on that page to open.

**The rules**
44. As a caster, I want the setting's rules on magic, word for word, by section.
45. As a caster, I want only the spell lists that my character may use.
46. As a player, I want a spell in a list to open its own text, not another class's (#1503).

## Implementation Decisions

### Rules for the whole tab
- **Page 104 wins** over this text where the two differ on what a person sees. Its notes for builders are part of this spec.
- **What it takes from the new Scene, and does not build again:** the header, the raised tile (`src/ui/RaisedTile.tsx`), the status rings, the plain ✕, the GM's notices. A ticket that needs one and does not find it stops and says so.
- **One pop-up for a spell** (MGT5) for the Magic tab, the Player tab (#1836), the spell lists, the books and the links.
- **One reader for an entry** (MGT12, MGT13): the headings, lists, tables and links of a pack's text. The Player tab's Details and Reference (#1839, #1840) use the same one. Whichever ticket comes first builds it; the other adds to it.
- **No toast on this tab,** and no Take back: Undo is in the Log. The one exception stays as built: the cast that closes the choice of first spells (reading).
- **Embers alone** in each pop-up. The count is in the spoken name only. For the Player tab's pop-ups this is a reading (question 6).
- **The die** stands in each roll block: the player rolls at the table, and the app rolls nothing here.
- **Every button answers a tap** (hard rule 10). Page 104 approves three grey looks: Cast (104-A1, B3) and Use (104-A8) in a row, and a plus (104-C1, D6). `06` (Design principles; Component patterns, 4; Pop-up from the button) says so in the ticket that builds each, for these only. The line in `CLAUDE.md` changes once, in the last ticket, with Francis's word.
- **Every pop-up** has the dialog role, a spoken name, the focus inside, and Escape. The ✕ stands in the first row.
- **Colour is never alone.** A red tile says "in disfavour" or "a spell book is lost" in its spoken name.
- **The pack's words only.** The app writes no rule text. A field that a pack does not give shows nothing, or the fallback in the table of MGT1.
- **What is not drawn is not built as a screen.** The list is in the rulings file, Not designed. A ticket that meets one of these parts builds its data and its tests, and stops before the screen until the small design ticket has Francis's yes.
- **Offline, loading and failed states** keep today's patterns and words. Page 104 draws none.

### What the tab shows today, and where it goes

| Today | On the new page |
|---|---|
| The caster chip, the class line | Gone. The portrait's glow says arcane or divine |
| In memory today: the castings by level | The embers on each row |
| Next rest, "Same as today" | Memorise or Pray. No change means the same spells |
| Spellbook | Grimoire |
| Serves; the patron's pop-up; Full entry | Patron: the whole page |
| Turn the undead | A row of Divinity. Its pin on the Player tab stays |
| Magic rules, Spell lists | Spellcasting |
| Casting: what casting needs, what stops it | In the spell's pop-up, and in Spellcasting. The status that says "can't cast" stays on the Player tab |
| Running now | The Player tab: the light, the rings |
| Spell save | The Player tab: Saves |
| Level headers | The level in a row's small line |
| The Prepare sheet, for a class with no casting kind | Stays, behind a tile with its built name (reading) |

### MGT1: the pack format
Each field is optional. The checker names a wrong one.

| Field | What it holds | Without it |
|---|---|---|
| `patronKinds[]` in the setting's rules: `{ id, name, tile, word, disfavour: { label, ruleId }, icons: { favoured, disfavoured }, realmLabel, symbolItemId }` | For each kind of patron (a deity, a demon, a circle): the tile's word, the word in place of "deity", the name of its disfavour and the rule that it opens, two icons, the label of `realm`, the item in place of "Holy symbol" | "Patron", "deity", "Disfavour", the calf and the mask, no label |
| `rulesSets[].magic.sections[]`: `{ heading, castingTypes }` | The kind of caster that a section of the magic chapter is for | every caster sees the section |
| `patrons[].kind` | One of those ids. It closes #1738 | the first kind, else the fallback above |
| `patrons[].imageId`, `patrons[].imageCredit` | The picture, as an `art` image (07, section 9), and its artist's name | the text takes the room |
| `abilities[].icon` (classes, kindreds, items), and `spells[].icon` for a power picked from a list | An icon from the app's set. A spell of a class with slots always has the app's one spell icon | the sun |
| `spells[].usage`: `{ per, times }`, or `{ per, byLevel }` (planned in 07) | The limit of a power picked from a list | `known.usesPerDay`; without that, no limit |
| `downtime.activities[].classes`, `.castingTypes`, `.icon`, `.button` | Who has the activity in Arcana or Divinity, its icon, the word on its button | not shown; the hourglass; "Downtime" |
| `spellcasting.scrollCopy.onFailure`: `never`, `nextLevel` or `again` | What a failed copy does to that spell | `again` |
| `spellcasting.scrollCopy.when`: `anyTime` or `downtime` | Copy at once, or an activity that takes days | `anyTime` |
| `items[].spells` | The spell ids that a scroll or a book holds. **Read from MM4 on, never before** | the item is not in the copy list |

- **A scroll's spells are a secret until the thing is known** (hard rule 5). What players are sent of an unidentified thing is the whole entry less a list of keys (`private.item_face_data`), so a new key would show at once. **Migration MM4** adds `spells` to that list. It is on the main database before any pack carries the field; until then the checker refuses the field. The spells show when the thing's true name is told. A hidden-canary row covers it.
- The importer leaves out a top-level `downtime` today. From this row it keeps it.
- `ruleKey: "spell-books"`, its choices and its table come over from #997 (built, on the branch `magic-tab-spell-books`). `targets` and `cumulative` come over from #1003 (built, on `magic-tab-spell-effects`).
- An icon name that the app does not know falls back as the table says.
- No migration, unless the import refuses an unknown field. Then the ticket stops and says so.

### MGT2: spell books, stored
- **Migration MM1** adds a table of a character's books: a name, a state (empty, `lost` or `destroyed`) and its spells; and one of the spells that the character failed to learn, each with "never" or the level at which a new try is allowed. **MM5** adds the copy.
- **Expand first.** The old list `actors.spell_book` stays, with each spell of the books once. The database keeps the two equal. `public.cast_spell` and `public.confirm_level` read and write the old list as today and are **not replaced**. A later ticket (#1001) drops it, with Francis's word.
- **A write to the old list** (`confirm_level`, `creation.spellBook.set`, a redo): a spell that is new goes into the first book that is not lost or destroyed, else into the first book; a spell that is gone leaves every book; with no book yet, a book "Spell book" is made.
- An old list becomes one book, "Spell book". An empty list becomes no book.
- **Limits:** 8 books; 200 different spells in all the books together, which is the old list's limit today; 80 characters in an id.
- **Who writes:**

  | Act | Player, own character | GM |
  |---|---|---|
  | Lost, Destroyed, Found | no | yes |
  | Copy: Copied, Failed | yes | yes |
  | First spells, at creation | yes, as built | yes |
  | Add a spell, take one out, add or name a book | no | yes |

- **Copy is one change** (MM5): the spell joins the book, or the failure is kept; the scroll is used up where the pack says so. The database checks that the character carries the thing, that the thing is known to its holder and holds the spell (both refused in the same words), and that the book has room and is neither lost nor destroyed. One Undo in the Log puts all back.
- Each command is logged, has its Undo, its row in `logged_commands` and its permission cases.
- **Who reads:** the books' names and states, and the failed spells: the owner and the GM. The spells themselves stay readable by every member of the campaign, as the old list is today; no screen shows them to another player.
- **Every reader of the old list:** 26 files in `src` name it, without tests (`git grep -lE "spellBookOf|spell_book|[.]spellBook" -- src`, on `main` at dabda9a2f). #995 moves 14 to the new readers. #996 moves 9 with the store. 3 stay as they are until #1001 (FirstSpellsStep, LevelNotice, levelUpPickers): each needs only the sum.

### MGT3: a cast with statuses, stored
- **Migration MM2 replaces `public.cast_spell` and `private.status_rules`.** The second refuses each status that a player adds; it gets one opening, for a status that this cast adds. Open work replaces both: #2030 the first, #2002 the second. MM2 starts from the versions that are on `main` after them. No other ticket replaces either at the same time.
- The cast takes a list of party members. The database checks the status against the spell's `conditionId` in the campaign's library. The length comes from the device, worked out by `readDuration` at the caster's level, in the form that `add_status` takes today.
- **Refused:** a target outside the caster's party, a spell with no `conditionId`, a secret condition.
- **The same status on the same person:** `cumulative` true adds, false starts it again, and absent follows the condition's own stacking, as `renewOrAdd` (#1003) does.
- **A spell on the caster alone** puts its status on the caster and asks nothing.
- **A power picked from a list** (`known`, above level 0) may be used, up to its limit, and logs its use. Today the database allows that for level 0 only.
- A target may be a hireling or an animal of the party.
- **Concentration:** each spell with `concentration` puts a status on the caster, named after the spell. A second one takes it off, and takes off the first one's statuses on everyone (reading). The GM takes it off by hand; `public.remove_status` is not changed, so the caster may too (reading). By hand, only the ring goes.
- The cast, its statuses and what it ended are one change, with one Undo.
- **The Log** names the spell and the people. A hidden name shows as players read it.

### MGT4: colours and icons
- **Tokens,** light and dark: the red of disfavour (`#a81c1c`, `#ea5a4c`), the pale band of the open book, six covers, their gold and their brass. `--glow-favoured` and `--glow-disfavoured` go when their last reader goes (MGT14).
- **Icons** from game-icons.net, with their credits: `secret-book`, `pentacle`, `fire-shrine`, `oni`, `dolmen`, `erlenmeyer`, and each power's icon on page 104 that the set lacks. Every spell has the one spell icon that the app has. The calf is our own drawing and has no credit. The names and the files: the notes repository, `scratch/magic-tab-design/screens/icons/`.
- **The six books** ship as pictures, light and dark.
- Each text on each new colour has a contrast of 4.5 to 1; each icon 3 to 1. A test measures it.

### MGT5: a spell's pop-up
- The first row as 104-B1: icon, name, embers; at the right the star and ✕. Then the labelled lines (Duration, Range), the text, "To cast" where the pack has `castingNeeds` (reading), the source line, Cast.
- **Two ways:** a button for each way, at the foot. The row on the page says "⇄ or Make fear".
- **From a list, a book or a link** the same pop-up has no Cast.
- **For a power** the same pop-up has Use. A power with no limit has no embers and no Use.
- **It takes its text by the row it was opened from.** Today `src/app/SpellLists.tsx` finds the spell by the list's key, and gives `src/app/SpellSheet.tsx` the facts of the character's own class. This is the fault of #1503. The reader takes the key of the list; it is the test's first case.
- #1836 (Player tab) uses this pop-up. Whether its words "1 of 2 left today" fall away is question 6.

### MGT6: the page
- **The row of tiles** by character: the table in the rulings file. The tiles share the row's width when one is absent. The portrait opens the Player tab.
- **The Patron tile is absent** when the campaign's option for patrons is off, or the character has chosen none (reading).
- **The list** has two columns, filled left column first, by level and then in the order prepared, as built (reading). A row is as mgt-22 and mgt-23 say; its small line starts with the level.
- **Cast** acts at once. It opens the pop-up only for a spell with two ways, or one that asks who (MGT7).
- **None left:** the row is grey, with a cold ring. A tap on Cast says "None left today. It comes back after a night's rest."
- **A spell prepared twice** is one row with two embers.
- **In disfavour** a level that the GM holds back has grey rows with the reason, as built.
- **Nothing prepared:** the built words.
- **A class with powers and no spell slots** (#1998) has the tab: portrait and Spellcasting, then its powers as rows: "list · uses · …", embers, Use. A power of a later level does not show. A "power" here is a pick of the class's `spellcasting.known`, with the limit and the icon of MGT1; Use is MM2's. A caster of minor spells only, as 05 defines it (`known.listId`, given by a patch; pp-13), keeps no tab. Everyone else with no spell and no turning has no tab, as today.
- **The phone** has the portrait and the tiles in rows, then one column (104-Q1 to Q5, Q17).
- **The GM's view:** the same page, in the shell that the Scene gives.

### MGT7: who the effect goes on
- `castAsks` (from #1003) says if a cast asks. It asks only when the spell puts a status on someone other than the caster alone.
- The pop-up has the spell's name, one line ("Warded, 6 turns"), the party as circles with names, and Cast. A tap marks, a second tap takes the mark off. Nobody is marked at first. Hirelings and animals come after the characters. The caster is in the grid when `offerCaster` (#1003) says so.
- Nobody marked: Cast casts, with no status.
- Over a running concentration spell, once it is drawn, the line "Ends Steady flame" stands under the name (reading).
- Offline, it does what Cast does today.

### MGT8: Memorise and Pray
- One pop-up for both, as 104-C1 to C5. The first row has the search, the rule book icon and ✕. The strip has a tile for each level that the caster can cast, with an ember for each place. A row has a plus; a chosen row has − N +.
- **Each tap saves** through the built choice (`choiceSaves.ts`, #1991), and is kept on a slow line. There is no button that saves.
- A full level: its other pluses are grey and say why.
- **Memorise** lists the spells of the books that are neither lost nor destroyed. **Pray** lists the class's spells that the patron allows.
- **Every book lost or destroyed:** the list is empty. What stands over it is not drawn (question 3).
- The page's tile is red as mgt-33 and mgt-31 say. Pray is never red without a patron.

### MGT9: Grimoire
- As 104-D1: a book is a box with a chevron that folds it, its name in small capitals, and its spells by level with "2/3" where the campaign's rule has a limit by level. The rule book icon and ✕ stand in the first row; there is no title. A tap on a spell opens it.
- One book: one column, 520 px. Two or more: two columns. The Copy tile stands under the shorter column.
- **Lost or destroyed:** the red box, and Replace. Replace opens an activity (MGT11).
- **The GM** has Lost and Destroyed at the foot of a book, and Found on a lost one. A wrong Destroyed goes back by Undo in the Log.
- A campaign whose rules let nobody copy has no Copy tile. One with `when: "downtime"` has the tile, and it does what an activity's button does.

### MGT10: Copy a spell
- **The list** shows each scroll and each book that the character carries and that holds spells, with a plus beside each spell. A spell stays, grey, when its level is out of reach, when it is known already, or when a copy failed; the plus says why. Empty: "Nothing to copy from. A scroll or a spell book in your pack shows here."
- **The unidentified thing** (hard rule 5): a scroll that its holder does not know shows none of its spells here.
- **The roll:** the die, the chance, the ability row that gives it, the rule's words, the source, the books, then Failed and Copied. A rule with no roll has Copied alone. The first book with room is chosen; a lost or destroyed one is not offered; a full one is grey and says why.
- **Copied:** the spell is in the book. **Failed:** the line in red says what the campaign's rule says.

### MGT11: Arcana and Divinity
- **Arcana** lists the activities whose `castingTypes` or `classes` fit. **Divinity** lists turning, the divine powers, then the activities. The divine powers are the abilities of the character's class, up to its level, that have `uses` (reading: no pack marks them). Each row has its icon, name, time and cost. No button and no embers in a list. Divinity with one power and no activity opens that power at once. A list with nothing in it has the built empty form (reading).
- **A row's details:** the pack's whole rule, and one accent button with the pack's word.
- **The activity's button, until the downtime page is designed:** it stays tappable. A pop-up says: "Downtime is not in the app yet. Tell your GM what you want to do." Nothing is stored (question 4).
- **Turn the undead** (104-E9 with the first row of 104-Q16): the pack's die, the number for each kind, Turn. Turn spends one use and writes the Log. The app stops rolling: its roll and its toast go, on the Player tab's pin too. A turning with no limit of uses writes the Log only.

### MGT12: the patron
- **The page** is the pack's whole entry on two pages of an open book, with round chevrons to the next. On a phone it is one scroll. The name, the byname and the status are in the first row. The app writes no text.
- **The status:** Favoured or Disfavoured. A tap opens why, the penalty and "To atone" (only what the GM has filled), then the rule of `disfavour.ruleId`, whole.
- **The GM's form** as 104-F7 and Q24, over the built `character.setPatronStanding`. The penalty reads "−1 to attack". No figure changes, as today.
- **A patron with no text in the pack:** 104-F8.
- **The words and the icons** come from `patronKinds` in each place that writes them today: `patrons.ts`, `creationSteps.ts`, `PatronSheet.tsx`, `PrayScreen.tsx`, `CharacterSheet.tsx`, `MagicTiles.tsx`, `parts.tsx`.
- **Links:** a link in a bold lead-in is a link, never raw marks. A link that this person may not open is plain words.
- **Migration MM3** lets players keep a link to a spell. #2103 (built, waits for its push) keeps only links to items; MM3 adds the kind `spell` to `private.links_open_to_players`, with its copy in `src/testing/fakeDb/playerLinks.ts`. A link opens only a spell that this player may read. Without MM3 the page works, with plain words.

### MGT13: Spellcasting
- An open book: the sections at the left with a star, the words at the right; a second pack under its own name after a thin line. On a phone the sections come first.
- **The sections** are the setting's headings. One that `magic.sections` gives to the other kind of caster does not show (104-G1 against G2). It opens at the first section that is marked for this caster, else at the first (reading).
- **The part "Spell lists"** has only the lists that this character may use. A list shows its spells by level; a name opens the spell with that list's text.
- Sub-headings nest (#1292). A heading with no words of its own opens at its first sub-heading, and never a blank page (#1453).
- A section can be pinned as on the Player tab, when that loop's pins exist (PLT1). Before, the star is absent.

### MGT14: old parts go
- Go: `MagicTiles.tsx`, `MagicRulesSheet.tsx`, `NextRestSheet.tsx`, the spell levels and the head in `MagicTab.tsx`, `PatronMask`, the old pop-ups of the patron and the book, their tokens, their layout checks. `PrepareScreen.tsx` stays.
- The Docs to update are listed at the end of the rulings file.

### The migrations

| # | Holds | Replaces | Waits for |
|---|---|---|---|
| MM1 | The books, their states, the failed spells, the GM's commands | `private.guard_spell_book`, `private.scene_part_my_characters`, `private.player_tab_part_sheets` | the coordinator's stamp; check first that no open ticket replaces one of the three |
| MM2 | The cast with statuses and concentration; the use of a power picked from a list | `public.cast_spell`, `private.status_rules` | #2030 and #2002 on `main` |
| MM3 | Players' links to spells | `private.links_open_to_players` | #2103 |
| MM4 | A scroll's spells leave what players are sent of an unidentified thing | `private.item_face_data` | the stamp; the same check |
| MM5 | The copy | nothing | MM1, MM4 |

None drops, renames or deletes data. A new table or column has row-level security, is in the sandbox copy and is on the account-deletion path.

## Testing Decisions

A good test does what a person does and reads what a person reads. Its purpose is written first, in one plain sentence.

**Seams** (the two that the Scene, the Player tab and the Pack tab use):
1. **Commands and reads, through the shared scenarios** (`src/testing/scenarios/`), on the stand-in and on the real database.
2. **The whole Magic tab,** drawn from one invented test pack, with the stand-in behind it. Prior art: `src/app/packTabStore.test.tsx`.

The pack checker and the pure readers from #995, #997 and #1003 keep their own tests. Layout checks open the app's screen, not the gallery.

- **Leaks first.** Another player reads the names and states of a character's books, and the failed spells, by a direct call, and gets nothing. An unidentified scroll names no spell on any road: the face, the line, the library, the copy's refusal. A link names no spell that the reader may not read. The Log of a cast shows no hidden name.
- **Permissions:** for each new command, the owner, another player, the GM and an outsider; a draft, a dead and an archived character. The owner cannot mark a book, add a spell without a copy, or put any status but the spell's own.
- **#1503:** one spell that two lists give different words; each list opens its own.
- **The page:** arcane, divine, with and without a patron, with a circle, with powers alone, with neither; nothing prepared; 1 and 30 spells; a spell prepared twice; all spent; each state of the red tile.
- **Books:** none, 1, 2, 3 and 8; a lost, a destroyed, a found one; a level gained while the first book is lost; an old character's single list after MM1; a cast of a spell whose book is lost.
- **Copy:** each `onFailure`; a scroll that is used up, and Undo of it; a book with one place left, and none; no roll in the rule; two taps on Copied; a thing given away while the pop-up is open.
- **Who:** nobody, one, eight; the caster; a hireling; the same person twice with `cumulative` true and false; a second concentration spell; Undo of it; a person who left the party while the pop-up was open.
- **Rules in order get a pair of cases** where the wrong order gives another answer: what makes a row grey (none left, held back), and why a plus is grey (known, failed, level).
- **Memorise and Pray:** a tap while a save is on its way, then ✕; no line; two devices.
- **Turn:** with a use left, with none, with no limit; the app calls no random number.
- **Layout:** 1440, 1180, 1024, 820 and 375 px, light and dark, with pictures; long names, 0 and 999; larger text; targets of 44 px; no sideways scroll; contrast; axe clean. WebKit runs on GitHub. #1503 is also checked on an iPad.

## Out of Scope

- **The downtime page** (Research, Seek counsel, Craft item, Rewrite, Replace), and a copy that takes days.
- **Read** on a scroll (mp-17).
- A character with two casting classes.
- A limit on spells by the book (one setting has it): no count shows there.
- The die in the roll blocks of the Player tab and the Pack tab: their own loops (a comment on #1836 and #1838).
- A search of the setting's sources for a second concentration spell: it needs the PC.
- The text of the five circles: Francis edits it first.
- Any change of the Player tab but the shared pop-up, the turning pin and the ring.

## Further Notes

### The tickets
| Order | Ticket | Row | What | Waits for |
|---|---|---|---|---|
| 1 | #995 | MGT2 | every reader reads a list of spell books | nothing |
| 2 | #1738 | MGT1 | the new fields of the pack format | nothing |
| 3 | #1503 | MGT5 | Spell lists: each list opens its own text of a spell | nothing |
| 4 | #2131 | MGT4 | the colours, the icons and the six book covers | nothing |
| 5 | #2132 | MGT5 | one pop-up for a spell and for a power | #995, #1503 |
| 6 | #2133 | MGT11 | the player rolls a turning at the table | #2132 |
| 7 | #2134 | MGT12 | the patron's words and icons come from the pack | #995, #1738, #2131 |
| 8 | #2135 | MGT13 | Spellcasting, the open book | #1738, #2132 |
| 9 | #2136 | MGT12 | the patron's own page | #2134, #2135 |
| 10 | #2137 | MGT12 | the GM sets the patron's standing on the page | #2136, #1582 |
| 11 | #2138 | MGT8 | Memorise and Pray | #995, #2134, #1991, #1582 |
| 12 | #996 | MGT2 | spell books in the database (MM1) | #995 |
| 13 | #2139 | MGT1 | An unidentified scroll does not tell its spells (MM4) | #1738 |
| 14 | #2140 | MGT2 | the copy of a spell in the database (MM5) | #996, #2139 |
| 15 | #998 | MGT9 | the Grimoire | #2131, #2132, #996 |
| 16 | #1000 | MGT9 | the GM marks a spell book lost, destroyed or found | #998, #1582 |
| 17 | #999 | MGT10 | copy a spell from a scroll or a book | #1000, #2140 |
| 18 | #1002 | MGT3 | a cast that puts its status on people (MM2) | #996, #2030, #2002 |
| 19 | #2141 | MGT6 | the page | #2132, #2134, #1582 |
| 20 | #2142 | MGT11 | Arcana and Divinity | #2133, #2141 |
| 21 | #1005 | MGT7 | who a spell's effect goes on | #1002, #2142 |
| 22 | #1998 | MGT6 | a class with powers and no spell slots | #1005 |
| 23 | #2143 | MGT12 | players open a spell from a link (MM3) | #2132, #2136, #2103 |
| 24 | #2144 | MGT14 | the old parts go | #2137, #2138, #999, #1998, #2143 |
| 25 | #1001 | MGT2 | Drop the old spell book list | #2144 |
| 26 | #2145 | MGT6 | draw the small parts that are missing | nothing |
| 27 | #2146 | MGT1 | pack work: classic-advanced-2 | #1738 |
| 28 | #2147 | MGT1 | pack work: zine-compendium | #1738 |
| 29 | #2148 | MGT1 | pack work: fae-woodland-complete | #1738 |
| 30 | #2149 | MGT1 | pack work: homebrew | #1738 |

In the build order. #1582 is the new Scene. **From `main` at once, side by side:** #995, #1738, #1503, #2131, and the design ticket #2145. The next ones need no Scene either: #2132, #2133, #2134, #2135, #2136, #996, #2139, #2140, #998.

Older tickets that end with this loop, on Francis's yes: #1004, #1006, #1286, #1292, #1293, #1294, #1453 (each with the ticket that names it); #1287 (no approved picture shows the casting kind); #1290, if no other reader needs it.

### Order and go-live
1. The integration branch `magic-tab` starts from `main`. The first tickets change today's screens, or no screen, so they need no part of the Scene.
2. The page (MGT6) and what stands on it (MGT11's lists) start when the Scene is on `main` and merged into `magic-tab`.
3. MM1 and MM4 can be built first, with a stamp each. MM2 waits for #2030 (pull request #2050) and #2002 (pull request #2062), MM3 for #2103, MM5 for MM1 and MM4.
4. Each ticket names its files. Tickets that change one file are chained by a blocker, but for small lines in `SpellLists.tsx` (#1503 merges first) and in `03` and `06`.
5. **All goes live together,** after MM1 to MM5 are on the main database. Only #1503's repair may go to `main` before, by itself.
6. **Pack work** is on Francis's PC, by the Pack Creator, after MGT1; the spells on a scroll only after MM4 is on the main database. The tab works without it: the sun for a power, no activity in Arcana, no scroll in the copy list, the word "Patron".
7. The release note says: the levels are gone from the list; turning is in Divinity and you roll it yourself; only the GM marks a lost book.

### Questions for Francis
1. **Does a second concentration spell also end the first one's statuses on the others?** Built as yes.
2. **Who gives a character a second spell book, and names it?** No button is drawn. Built so that only the GM can, with no screen yet.
3. **What does Memorise show when every book is lost or destroyed?** Claude's proposal: the Grimoire's red box over an empty list. Drawn first.
4. **Are these words right on a downtime button, until that page exists:** "Downtime is not in the app yet. Tell your GM what you want to do."?
5. **May a power's own icon also show on the Player tab?** It changes 99-P1, which you approved. Not built until you say so.
6. **May the count in words ("1 of 2 left today") go from the Player tab's pop-ups too?** You struck it on the Magic tab. It changes 99-P18 and P19. Not built until you say so.

### Readings (Claude's; built this way, and Francis can change each at sitting C)
- "Claude's readings" in the rulings file all stand.
- `confirm_level`'s new spells go into the first book that is not lost.
- The Prepare sheet stays for a class with no casting kind.
- A second pack's sections stand after the setting's own.
- A copied spell that is known already is grey, not absent.
- Replace is an activity's button, so it answers as one.
