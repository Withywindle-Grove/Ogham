---
status: built, merged to `main` 2026-12-22 as 9bb0abc2 (PR #1570; parent #1556). Departures: see "Built, with departures" at the foot. Written 2026-12-21 by /to-spec
loop: pack format for the Scene (loop 1 of 3 in Francis's order of 2026-12-21: pack format, then the Scene build, then the pack updates)
rulings: docs/design/rulings/scene-redesign-pack-2026-12-21.md (srp-1 to srp-11); the player sitting's pack additions (grimoire-notes scratch/scene-sitting/DESIGN.md, "What a pack must hold", items P5, P7 to P9, P23)
intents: docs/intents/2026-12-21-pack-format-for-the-scene.md (accepted 2026-12-21)
gaps: G-304 to G-312 (docs/11-modelling-gaps.md)
mockups: none: data and logic only (no screen; the Scene build draws these fields)
rulings-spec: pfs-1 test seam (Francis, 2026-12-21 21:05 UTC, "Checker and import (one test pack)"); pfs-2 notes stop goes live with the new Scene (21:07 UTC, "With the new Scene"); pfs-3 a long GM fact is read from the book text (2026-12-22 12:29 UTC, "Read them from the book text")
migrations: none (Implementation Decisions, "No migration")
go-live: the new Scene goes live together with the rebuilt packs (Francis, 2026-12-21 21:02 UTC), so nothing here keeps a fallback for the old Scene
---

# Spec: the pack format for the new Scene

The new Scene shows the book's own words and acts on the rows, boxes and tables inside them. Today's pack format cannot say where those rows, boxes and tables are. This spec names the fields for the nine changes of `scene-redesign-pack-2026-12-21.md` (G-304 to G-312) and the player sitting's four additions. It also makes the pack checker check them, makes the import keep them, and makes the pack-creation skill build them. No screen changes. No database change. Every example is invented (hard rule 2).

**In plain words, for Francis:**
1. A place's book text gets small marks. A mark says "this row can be shown to players", "this box starts a fight", "this box opens a person" and so on. The new Scene reads the marks. Nothing else in the book text changes.
2. Five of the thirteen needs are already in the format today. For those, the spec adds only a check and a note in the skill: a person's gear (`holds`), area and region Knowledge (`gm.sections`), area and region Rules (`rules`), encounter checks at each level (`encounterCheck`), and a rumour table's roll line (`description`).
3. Seven needs get a new field or a new word: the book-text marks, a mark on the encounter rule's words, a time per exploration mode on a way on, a magic item's rows, a creature's picture, a hook's "may suit" line and giver, and the "adventuring" chapter mark.
4. The pack checker warns about each new field when it is wrong or missing. Old packs still pass and still import.
5. The pack-creation skill and its roles build the new fields instead of listing them in the hand-back.
6. No migration and no screen. The Scene build (loop 2) draws all of it. The pack updates (loop 3) rebuild the packs with it.

## Problem Statement

**The book's words carry no handles.** The new Scene shows only the book's own words for a place (srp-1). The GM taps a box to start a fight, open a person or open an item (srp-2 to srp-4), and taps an eye to show one row to the players. Today a place's `gm.text` is words only. The app cannot tell which row the GM may show, which box is a danger box, or which person a box is about. The pack builder rewrote those rows as separate pieces beside the text (`playerView.aspects`, `people`, `appearance`), and srp-1 removes those pieces.

**The Region sheets have nothing to read.** Knowledge and Rules of the area and region must be the book's words, one section per level, narrowest first, with the narrowest encounter rule winning (srp-9). The format has the fields, but no reader walks the levels, and nothing marks which rule's words are the encounter rule.

**Ways on have one time.** The Travel sheet shows a time for each way on in the current exploration mode (srp-10). A route's `travel` can list ways of moving, but no way says which exploration mode it is for.

**A magic item is one block of words.** The GM must show a magic item's true name and each property one by one (srp-5). A `magicItem` holds its name and one `text`.

**Creatures have no picture.** The GM can show a creature's or a person's picture to the players (srp-7). The format lets a stat block or a person name an image, but the import keeps only maps.

**Hooks and rumours lose the book's set-out.** The players' Quest sheet shows a hook in the book's words, without its "may suit" line, and with its origin (P5, P7, P9). The rumour table shows its roll line (P8). The Adventure tile shows the adventuring chapter (P23). The format has no field for the "may suit" line, no giver for a hook that no person entry gives, and no mark for the adventuring chapter.

**The import writes the book into the GM's notes.** Secrets, quotes, creatures, hazards, the encounter check and the page go into a place's notes (`composePackPlace`, `src/modules/expedition/placeFromPack.ts`). The notes are the GM's own words only (srp-11).

## Solution

| # | Row | What changes | Gap | Rulings |
|---|---|---|---|---|
| PF1 | Book-text marks | A block of a place's `gm.text` may carry an `id` (a row the GM can show), `aloud` (read-aloud) and `tap` (what a tap on the box does). A new `statLine` block sits inside a box. | G-304 | srp-1, srp-2, srp-3, srp-4 |
| PF2 | Levels: Knowledge, Rules, encounter rule | Knowledge and Rules of a region or an area stay in `gm.sections` and `rules`. A rule may carry `encounter: true`. One reader lists the levels, narrowest first. | G-305, G-306, G-307 | srp-9 |
| PF3 | Ways on by exploration mode | A way in a route's `travel` list may carry `mode`: `dungeon`, `wilderness` or `waterborne`. | G-308 | srp-10 |
| PF4 | Stacks by kind, a person's gear | No new field: one treasure line per kind with `qty`; a person's gear in `holds`. New checker notes. | G-309, G-310 | srp-3, srp-8 |
| PF5 | Magic item rows | A `magicItem` may carry `properties`, one row each. The plain face name is the line's own `text`. | G-311 | srp-5, srp-6 |
| PF6 | Creature and person pictures | A stat block's or a person's `imageId` names an image of type `art`. The import keeps its picture with the pack. | G-312 | srp-7 |
| PF7 | Hooks, rumours, the adventuring chapter | A hook may carry `suits` (GM-only) and `giver`; its `text` may be blocks. A rumour table's roll line is its `description`. `rulesFor` takes `"adventuring"`. | none (player sitting) | P5, P7, P8, P9, P23 |
| PF8 | The GM's notes | The import writes nothing from a pack into a place's notes; switched on by the Scene build. | none | srp-11, pfs-2 |
| PF9 | The skill, the docs and the gaps | 07, `docs/pack-checker.md`, 11 (G-304 to G-312 closed), the pack-creation skill and its roles. | G-304 to G-312 | srp-1 to srp-11 |
| PF10 | A hazard's row (#1653, added after sitting B; asked by `scene-build.md`, SB3) | A `hazards` entry may carry `row`, the `id` of the `gm.text` block that describes it to the players. Two new checker errors. | none | SB3 |

PF8's timing (Francis, 2026-12-21 21:07 UTC, "With the new Scene"): this loop writes the rule and its test; the Scene build switches it on, so it goes live with the new Scene.

## User Stories

1. As a GM, I want each row of a place's book text that the book lets me reveal to carry its own eye, so that I show the players one row at a time.
2. As a GM, I want the read-aloud part marked, so that the Scene sets it apart with its left rule.
3. As a GM, I want a danger box to start its encounter at one tap, so that I do not hunt for the creatures.
4. As a GM, I want the stat line at the foot of a danger box to open the full creature sheet, so that I read the whole creature box.
5. As a GM, I want a person's box to open that person's sheet, so that I see what they carry and can give it, fight or hire.
6. As a GM, I want an item's box to open the item's sheet, so that I can give or destroy it.
7. As a GM, I want a rule box to name the rule it applies, so that a tap asks "Who slipped?" and applies its effect.
8. As a GM, I want a table in the book text to be the pack's table, so that a row tap applies the row's effect.
9. As a GM, I want a book row that hides treasure to open the place's treasure, so that I hand it out from the row where the book says it lies.
10. As a GM, I want a box that must never reach players (a danger box) to have no eye, so that I cannot show it by mistake.
11. As a GM, I want the marks to keep their names across a pack's versions, so that what I showed stays shown after an Update.
12. As a GM, I want the Region Knowledge sheet to list the book's words for the area and the region the party is in, narrowest first, so that I read what the book says about where we are.
13. As a GM, I want the Region Rules sheet to list the book's rules for each level, narrowest first, so that I apply the right rule.
14. As a GM, I want only the narrowest encounter rule shown as in force, so that I never roll two encounter checks.
15. As a GM, I want the narrowest encounter check to be the one the app counts, so that the Encounter tile glows at the book's rate.
16. As a GM, I want a level with nothing of its own left out of the Region sheets, so that I read no empty headings.
17. As a GM, I want each way on to give its time in the party's exploration mode, so that Travel moves the clock by the book.
18. As a GM, I want a way on with one time to keep working, so that a pack that gives no mode still travels.
19. As a GM, I want a hoard split into one stack per kind, so that I give 4 swords and keep 4 daggers.
20. As a GM, I want a person's gear as item stacks, so that the person sheet's Carries list has a Give on each row.
21. As a GM, I want a magic item split into its true name and each property, so that I show each one when the players learn it.
22. As a player, I want to see a magic item by its plain face name ("green glass dagger") until the GM shows its name, so that the game keeps its mystery.
23. As a player, I want never to receive a magic item's hidden rows before the GM shows them, so that hidden means hidden.
24. As a GM, I want a creature's or a person's picture on its sheet, so that I can show it to the players.
25. As a GM, I want only pictures the book shows to players to be showable, so that I never share a GM map by mistake.
26. As a player, I want a hook in the book's own words, bold ask and rewards, so that it reads like the book.
27. As a player, I never want to see a hook's "may suit" line, so that the GM's advice stays the GM's.
28. As a player, I want a hook's origin line to name its giver, role and place, so that I remember who offered it.
29. As a GM, I want a hook given by someone with no person entry to still name its giver, so that its origin line is whole.
30. As a GM, I want a rumour table's roll line, modifier and reroll rule as the book prints them, so that I roll it right.
31. As a GM, I want each rumour's true or false mark kept and never sent, so that the players learn the truth only in play.
32. As a player, I want the Adventure tile to open the book's adventuring chapter, so that I read how to adventure in this setting.
33. As a GM, I want my notes to hold only my own words, so that the notes are mine (srp-11).
34. As a GM, I want the book's source line at the foot of "From the book", so that I can find the page.
35. As a pack builder, I want 07 to name every field the new Scene reads, so that I build each one once.
36. As a pack builder, I want the checker to warn when a mark names something the pack does not have, so that I fix it before the import.
37. As a pack builder, I want the checker to warn when a mark is on the wrong kind of block, so that the Scene acts on what I meant.
38. As a pack builder, I want the checker to warn when a pack has none of the new fields, so that I know it is not ready for the new Scene.
39. As a pack builder, I want an old pack to pass the checker and import as before, so that nothing in use breaks.
40. As a pack builder, I want the pack-creation skill and its roles to say how to build each field from the book, so that the next rebuild builds them without asking.
41. As Francis, I want the gaps G-304 to G-312 closed with their fields named, so that 11 shows what is left.
42. As a builder of the Scene (loop 2), I want one reader per new field, so that the Scene reads each field one way.

## Implementation Decisions

### How this loop is cut

- **Format, checker, readers and import; no screen.** This loop writes the fields into 07, adds the checker's notes, adds one reader per field in the library or expedition module, and makes the import keep what the Scene needs. The Scene build (loop 2) draws the fields and stores what the GM shows.
- **No fallback for old packs in the readers.** The new Scene goes live with the rebuilt packs (Francis, 2026-12-21 21:02 UTC). A reader returns an empty answer for a pack without the field. The checker still accepts old packs (the intent's constraint): every new field is optional, and its absence is one note per pack, never an error.
- **One note for an unready pack.** `pack:check` gives one note, "Not ready for the new Scene", for an adventure pack none of whose places has a marked `gm.text` block. It lists the places with `gm.text` and no mark. It is a note: the exit code stays.
- **No migration.** Every field the import keeps lives in a library entry that is already the GM's: a place (kind `location`), a person (`npc`), a stat block, a route, an adventure hook, a table. A picture goes in the existing `pack-files` bucket, whose rule reads only the path's pack id (`private.can_write_pack_file`, migration `20261122160000_b14_pack_files.sql`). What the GM shows, and what a player's device reads of it, is the Scene build's to store, and its migration is that loop's.
- **Hidden means hidden (hard rule 5).** Every new field lives in a GM-only entry or a GM-only part. A row's words reach a player only through the Scene build's narrow read, after the GM shows the row. A hook's `suits` never travels with a send. A magic item's rows never reach a player before the GM shows each one.

### PF1: marks in a place's book text (G-304)

A place's `gm.text` keeps pf-18's shape (07, "Rule text set out like the book"). The marks below are additive. They are read only in a place's `gm.text`; anywhere else they are words of no meaning and the checker notes them.

- **`id`** on any block except `source` and `statLine`: the block is a **row** the GM can show to the players, with its own eye. Without an `id`, a block is never shown to the players. The id is the pack's: unique in its place, written in lower case letters, digits and dashes, and kept the same across the pack's versions, so a row shown before an Update stays shown after it. A whole `list` block is one row; its strings are its sub-list (▸).
- **`aloud: true`** on a `p` or a `box`: the read-aloud text. The Scene sets it first, with its left rule.
- **`tap`** on a `box`, a `lead` or a `p`: what one tap does. Exactly one key:
  - `{ "fight": ["<stat block id>", …] }`: a **danger box**; a tap starts that encounter at once. Each stat block's count comes from the place's `contents` line that names it (07 §2), else 1. A danger box never carries an `id`: it is never shown to the players.
  - `{ "npc": "<person id>" }`: a **person's box**; a tap opens the person's sheet (srp-3), with what they `hold`.
  - `{ "item": "<item id>" }`: an **item's box**; a tap opens the item's sheet (srp-4). The item is an item of the pack, or of a pack it `requires`.
  - `{ "rule": "<rule id>" }`: a **rule box**; a tap applies that rule of the place's `rules` (07, "A place's rules"), for example "Who slipped?".
  - `{ "hoard": "<hoard name>" }`: a **row that hides treasure**; a tap opens the place's Treasure here sheet at that hoard (07 §2, `hoards`).
- **`statLine`**, a new block: `{ "statLine": "<the book's stat line, as printed>", "statBlockId": "<stat block id>" }`. It sits only inside a `box` (the one block allowed to break pf-18's "no nesting" rule, and only one level). A tap opens the creature sheet: the stat block, word for word. It is the GM's alone: never a row, never shown.
- **A table the Scene acts on** is a `tableRef` block naming the pack's table, whose rows carry their effects (07, tables). An inline `table` block stays words only.
- **The source line** is the last block, `source`, as pf-18 says. Where a place has a `source` field and its `gm.text` has no `source` block, the reader adds one with the place's `source` (srp-11).

Invented example:

```json
"gm": { "text": { "blocks": [
  { "id": "sl-arrive", "aloud": true, "p": "Rain drums on a slate roof. A lantern swings over a bolted door." },
  { "id": "sl-door", "lead": "Bolted door", "text": "Iron-banded; the bolt is on this side." },
  { "id": "sl-straw", "lead": "Straw", "text": "Heaped in the corner, damp and sour.", "tap": { "hoard": "Under the straw" } },
  { "box": [ { "p": "Two bog lurkers wait under the straw." },
             { "statLine": "Bog lurker: AC 7, HD 2, Att 1 bite, MV 30'", "statBlockId": "bog-lurker" } ],
    "title": "Danger", "tap": { "fight": ["bog-lurker"] } },
  { "id": "sl-wren", "box": [ { "p": "Wren the lantern warden, wet and wary." } ], "tap": { "npc": "sl-npc-wren" } },
  { "box": [ { "p": "Anyone crossing the wet slates slips on a 1 in 6." } ], "title": "Slick slates", "tap": { "rule": "sl-slick" } },
  { "source": "p. 4" } ] } }
```

- **Reader** (one): `bookRowsOf(place)` in the expedition module returns the blocks in order, each with its `id` (or none), `aloud`, its `tap` resolved to the entry it names (or a "names nothing" mark), and the source line. It reads a plain-string `gm.text` as one paragraph with no rows.
- **Checker notes** (each a note; the exit code stays): an `id` repeated in one place; an `id` not in lower case letters, digits and dashes; an `id` on a `source` or `statLine`; an `id` on a block whose `tap` is `fight`; `aloud` on a block other than `p` or `box`; a `tap` with no key, two keys or an unknown key; a `tap` on a block other than `box`, `lead` or `p`; a `fight`, `npc`, `item`, `rule` or `hoard` that names nothing in the pack (or its stack, with `--stack`); a `statLine` outside a box, without `statBlockId`, or naming no stat block; a mark outside a place's `gm.text`; an `id` that an earlier version of the pack had and this one lacks, when `--previous` is given (a shown row would be lost).
- **The old pieces.** srp-1 removes the app's rewritten pieces. The new Scene does not read `playerView.text`, `playerView.aspects`, `playerView.people`, a `contents` or `hazards` entry's `appearance`, or the hoard's own words as pieces. The fields stay valid in 07 (old packs still pass); 07 says the new Scene does not read them, and the skill stops building `playerView.aspects` (F-016 is superseded by srp-1). `playerView.name` and `playerView.exits` stay: the players' place name and the ways on still read them.

### PF2: Knowledge, Rules and the encounter rule at each level (G-305, G-306, G-307)

The format already holds all three. This loop adds one mark, one reader and the checker's notes.

- **Knowledge** of a region or an area is its own `gm.sections`, in the book's words (07, Place facts; B-1 ruled B, 2026-12-01: there is no `knowledge` field). An area's read-aloud arrival text is not Knowledge: it is the arrival place's `gm.text`, marked `aloud`.
- **Rules** of a region or an area are its own `rules` (07, "A place's `rules`"), each `text` in pf-18's blocks, tables included (a modifier table is a `table` or `tableRef` block in the rule's text).
- **Encounter checks at each level** are the `encounterCheck` chain as built: the nearest place up the `parentId` chain that has a check decides, then the setting's mode (07 §4). G-307 needs no new field; the skill writes each check at the level the book sets it, instead of merging it onto one place.
- **New mark `encounter: true`** on a place's rule: these words are the book's encounter rule for that level, and the level's `encounterCheck` is its countable form (how often, what die). The narrowest level that has an encounter rule or an `encounterCheck` wins: the wider levels' encounter rules are marked "superseded".
- **Reader** (one): `levelsAt(place)` in the expedition module returns the levels from the place up to the region, narrowest first, each with its name, its `gm.sections`, its `rules` (each encounter rule marked in force or superseded) and its `encounterCheck`; a level with none of these is left out. The setting's level is the last, with the mode's check only.
- **Checker notes:** a rule marked `encounter` on a place with no `encounterCheck` (words with nothing to count); two rules marked `encounter` on one place; an `encounter` that is not `true`; a region or area whose `gm.sections` are empty while the pack has `gm.sections` elsewhere (likely missed Knowledge).

### PF3: ways on timed per exploration mode (G-308)

The ⚑ of the intent, checked against 07 §3: a route's `travel` is one amount, or a list of ways of moving, each with `by`, `name`, `value` and `unit` (pt-f1, 2026-11-11). The list fits G-308; it lacks only which mode each way is for.

- **New field `mode`** on a way in the `travel` list: `"dungeon"`, `"wilderness"` or `"waterborne"`, the app's three exploration modes (DESIGN.md, "Exploration mode"). Invented: `"travel": [ { "mode": "dungeon", "value": 2, "unit": "turn" }, { "mode": "waterborne", "by": "row", "name": "Rowing", "value": 1, "unit": "turn" } ]`.
- **Reader** (one): `travelFor(route, mode)` in the library's routes reader returns the way for that mode; else the first way with no `mode`; else, for a route with one amount, that amount; else nothing ("no time for this mode").
- **Players.** The players' read of the ways on (`campaign_ways_on`) sends `by`, `name`, `value` and `unit` and nothing else of `travel` (mc-28a). Sending `mode` with them is the Scene build's (its migration), if its Travel sheet needs it.
- **Checker notes:** a `mode` outside the three words; two ways of one route with the same `mode`; a list where some ways have a `mode` and some do not.

### PF4: treasure stacks by kind, a person's gear (G-309, G-310)

No new field.

- **A stack per kind** (G-309): a hoard is one treasure line per kind, each with its `qty` and its `hoard` name (07 §2, built B15). The hoard's own words (`hoards[].text`) keep the book's line. Splitting a stack per unit on Give is the Scene build's.
- **A person's gear** (G-310): `holds` on the person (07 §5, built by loop 3), one line per kind, with `qty` and `itemId` or `itemRef`. A magic thing held carries `magicItem` on its line (PF5).
- **Checker notes:** a treasure line with no `qty` whose `text` starts with a number above 1 or a number word ("Four swords"); a treasure line whose `text` joins two counted things ("4 swords and 4 daggers"); a person whose box in a place's `gm.text` (`tap.npc`) exists and who has no `holds`, when that person's stat block names gear (a note to look, never an error).

### PF5: a magic item as rows (G-311)

- **New field `properties`** on a `magicItem` (wherever one sits: a place's treasure line, a table row's treasure, a person's `holds` line): `[{ "id", "text", "lead"? }]`, each one property in the book's words, one row each, in the book's order. `id` is unique in the item and stable across versions. The item's `name` is the name row. With `properties`, `magicItem.text` may be left out; a reader of the old shape reads the properties joined.
- **The plain face name** is the line's own `text` (the thing as found, "Green glass dagger"), as built (07, "A treasure entry's magic item, as a piece"). No new field.
- **Reader** (one): `magicRowsOf(line)` in the library module returns the name row then each property row, each with its id, for the GM; and the face name.
- **Hidden:** the rows are the GM's until the GM shows each one (the Scene build stores which). The one scan (A-D14) still reads `noticed`; it now also reads each property's `lead` for words that name the item.
- **Checker notes:** `properties` that is not a list; a property with no `text`; a property `id` repeated or missing; a `magicItem` in a table marked `"gmOnly": false` (its rows would reach players: an error, as a rumour table marked so is).

### PF6: a creature's or a person's picture (G-312)

- **The field exists:** `imageId` on a stat block or a person (07 §9). It names an image of `type: "art"` and `visibility: "revealable"`, with its `file` and `alt`. A person's `gm.portrait` stays unread (G-287).
- **The import** keeps each `art` picture that a stat block's or a person's `imageId` names, the way a map's picture is kept: from the bundle, made smaller (art up to 1600 px on its long edge, 07 §9), in `pack-files` at `<pack id>/<image id>`. It does not keep `art` that nothing names. On the GM's stat block or person entry it keeps the image's `alt` and `title` beside `imageId`, so the sheet needs no second entry (no new entry kind, so no migration). Showing it to the players copies it into the campaign: the Scene build's.
- **Reader** (one): `pictureOf(entry)` returns the picture's path, `alt` and `title`, or nothing.
- **Checker notes:** an `imageId` that names no image; one that names an image not of type `art`, or not `revealable`; an `art` image with no `alt`; in a bundle, a named picture whose file is missing.

### PF7: hooks, rumours and the adventuring chapter (the player sitting)

- **A hook's book words** (P7): `adventureHooks[].text` may be pf-18's blocks (a bold ask is a `lead`, the rewards in the book's words), as well as a plain string.
- **New field `suits`** on a hook: the book's "may suit" line, words or blocks. Always the GM's: a send carries the hook's `text` alone, never `suits` (hard rule 5).
- **New field `giver`** on a hook: `{ "name", "role"?, "placeId"? }`, for a giver with no person entry. With `giverNpcId`, the person's `name`, `role` and `locationId` are the giver and `giver` is not read. The origin line (place, date, giver as known) is the Scene build's.
- **A rumour table's roll line** (P8): the table's `description`, word for word: the roll, its modifier and its reroll rule. No new field. Each row's `truth` stays the GM's (07 §7).
- **`rulesFor: "adventuring"`** (P23): `rulesFor` takes a second word, `"adventuring"`, marking a group, part, panel or panel entry as the setting's adventuring chapter, as `"gear"` marks gear's (07, `rulesFor`, LR-3). The Adventure tile reads the parts so marked that are not GM-only.
- **Readers:** the hooks reader (`adventureHooks.ts`) reads `suits` and `giver`; the `rulesFor` reader takes the new word.
- **Checker notes:** a `suits` or a `giver` that is not the shape above; a `giver.placeId` naming no place; a hook with both `giverNpcId` and `giver`; a rumour table with no `description`; a `rulesFor` outside `"gear"` and `"adventuring"`.

### PF8: the GM's notes (srp-11)

- **Rule:** the import writes nothing from a pack into a place's notes: not `gm.notes`, secrets, creatures, hazards, quotes, the encounter check, "Hidden until searched." or the source. Those are in the place's book text, and the source line is its last block (PF1).
- **Timing** (Francis, 2026-12-21 21:07 UTC, "With the new Scene"; pfs-2): today's Scene still shows those lines in the GM's notes. This loop writes the rule in 07 and gives `composePackPlace` a choice to write no notes (its test asserts empty notes); the default stays as today. The Scene build turns the default off, so it goes live with the new Scene and the rebuilt packs.
- **A long GM fact** (pfs-3): a GM-only fact over 1,000 characters is still cut in its piece. The new Scene shows its full words from the place's stored book text (`gm.text`), which the import keeps whole; none of it goes to the notes. The Scene build does this.
- **Notes already stored** are cleaned in loop 3 (pack updates), with Francis's explicit OK at that loop's spec (it changes stored data).

### PF9: the docs and the skill

- **07** gets each field above in its own section, with an invented example and its "What the app does with it" line naming its reader.
- **`docs/pack-checker.md`** gets one line per new note.
- **11:** G-304 to G-312 are closed, each naming its field (or the existing field and its new check).
- **The pack-creation skill** (`SKILL.md`, `roles/places.md`, `roles/mechanics.md`, `roles/images.md`, `audit.md`): the "build them once 07 names them" lines become build steps naming the 07 fields; the hand-back no longer lists them. Places: mark the rows, boxes and tables in `gm.text`; stop building `playerView.aspects` (srp-1 supersedes F-016); Knowledge in the area's and the region's `gm.sections`. Mechanics: rules per level, the `encounter` mark, `encounterCheck` per level, `mode` on ways, stacks per kind, `holds`, `magicItem.properties`, `suits`, `giver`, the rumour table's `description`, `rulesFor: "adventuring"`. Images: `art` per creature or person, named by its `imageId`. The skill's scripts (`check_adventure.py`, `text_fidelity.py`) count the marked blocks in the scorecard.
- **09-new:** the lines of this spec's decisions (no migration; the picture's `alt` kept on the entry; F-016 superseded; `encounter` mark; `mode` on ways).

### Every reader of what changes (to-spec rule 3)

- `gm.text` is read today by `readPlaceFacts` and `bookText` (`src/modules/expedition/placeFacts.ts`), `placeCompare.ts`, the rule-text reader (`src/modules/library/ruleText.ts`) and the book mode (`bookFold.ts`). The marks are additive: each reader must ignore `id`, `aloud` and `tap`, and must read a `statLine` block as its words (the GM's book mode shows it). A test per reader proves the words they print are unchanged by the marks.
- A route's `travel` is read by `src/modules/library/routes.ts` (`readRoute`), the GM's Move on, `campaign_ways_on` in the database, and the way-out read. `mode` is additive; each still reads `value` and `unit` as before.
- A `magicItem` is read by `magicItemOf` (`placeFromPack.ts`), the hoard reader (`hoard.ts`), the find card and held sends (`heldSend.ts`), and the hidden scan (`scripts/pack-hidden-scan.mjs`). `properties` is additive; with `text` left out each reads the properties joined.
- A place's notes are written only by `composePackPlace` (`placeFromPack.ts`) and read by the GM's notes card; PF8 changes the writer only.

## Testing Decisions

- **The seam** (Francis, 2026-12-21 21:05 UTC): the pack checker and the import, fed one invented test pack. One fixture pack, `pack-format-for-the-scene`, holds one region, one area, two places and every new field, right and wrong. The checker's test asserts the notes it prints. The import's test asserts what the library entries keep (and, for PF8, what the notes hold). A reader is tested through the import's output, not on its own, except where a reader has a rule the fixture cannot reach in one place (the narrowest-wins order of PF2: a test where the area and the region give different answers, so the order is tested: "Things Claude gets wrong").
- **A good test** names its purpose first in a plain sentence, asserts what a person or the next loop sees (a note's words, an entry's field), and never a private helper.
- **Old packs:** the existing pack fixtures still pass the checker with no new error, and import to the same entries (each existing pack test stays green unchanged).
- **Hidden means hidden:** a test that a hook's send never holds `suits`; a test that a `magicItem` with `properties` in a table marked `"gmOnly": false` is refused; a test that `art` that nothing names is not kept.
- **Prior art:** the checker's tests in `scripts/pack-*.test.mjs` (for example `pack-adventure-hooks.test.mjs`, `pack-dungeon-maps.test.mjs`, `pack-rule-text.test.mjs`); the import's in `src/modules/library/packFile.test.ts`, `packPictures.test.ts`, `packBundle.test.ts`; the place's in `src/modules/expedition/hoard.test.ts` and `b15Hoard.test.ts`.
- **No database test:** nothing here changes the database (`npm run test:db` needs no new case). No layout test: no screen.

## Out of Scope

- Any screen, and storing what the GM shows (the Scene build, loop 2, and its migration).
- Rebuilding any pack, and cleaning notes already stored (the pack updates, loop 3).
- Sending a way's `mode` to players (the Scene build, if its Travel sheet needs it).
- Splitting a stack per unit on Give, the Give sheet, the magic spark (the Scene build; srp-6 needs nothing from a pack).
- A creature picture copied into the campaign and shown to players (the Scene build).
- A person's `gm.portrait` (G-287 stays open).
- Weather from an adventure pack (the piece-sources table names it; 07 already lets a rules set carry weather).

## Further Notes

- **Order** (Francis, 2026-12-21 21:00 UTC): this loop is merged to `main` before the Scene build starts, and the Scene build before the pack updates.
- **Estimate:** 5 / 7 / 9 builder tickets, low / likely / high. Likely cut: PF1 (one ticket, the biggest), PF2, PF3 with PF4, PF5, PF6, PF7, PF8 with PF9's docs; the skill's changes as their own ticket.
- **Field names are the spec's choice** (srp, "The field names are not set here"). Sitting B may rename any of them before the tickets.
- **Readings for sitting B:** the `tap` on a `lead` or `p` (not only a `box`) serves the "Straw" row of the sitting (item 111); a `list` block is one row with its sub-list, not one row per string.

## Built, with departures

PR #1570 (tickets #1558 to #1565, #1653). Its text lists every departure, ticket by ticket. Those that change what a reader of this spec would write or call:

| Spec line | Built as |
|---|---|
| PF1: marks on a book text's blocks | A mark inside a box is not read; put it on the box (the checker says so) |
| PF2: `levelsAt(place)` | It takes the chain of places and the setting's `{ name, check }` |
| PF3: the example's dungeon way with no `by` | Every way needs its `by`; the reader leaves out one without it |
| PF5: a magic item's rows | The name row's id is `''`; the properties are joined by a space when `text` is left out |
| PF6: `pictureOf(entry)` | `pictureOf(entry, packId)`; the import keeps only art that is `revealable` |
| PF7: a hook's `text` in blocks | The entry keeps the blocks; a sent hook carries plain words |
| PF8: "one setting" | A constant and an option in code, not a stored setting |
