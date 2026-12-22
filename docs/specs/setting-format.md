---
status: built, merged 2026-12-03 (PR #385). Written by the designer from Francis's `/to-spec` of 2026-12-01 ("write all five 7b specs now"). The test seams as Francis gave them, 2026-12-01: seam 1 (the pack reader: a pack file in, entries and notes out) and seam 2 (`pack:check`: a file or a stack in, notes out)
loop: 7b, spec A of five (lb-9's split): A the setting's format and checker (this file); B the adventure's format; C the setting's switches; D Update at scale; E the place words (`docs/specs/place-words.md`)
rulings: docs/design/rulings/loop7b-setting-and-adventure-packs-2026-11-30.md (lb-2, lb-3, lb-7, lb-10, lb-12, lb-14, lb-17, lb-23 for C-F2 to C-F8, lb-24 for C-I2, lb-26, lb-27; ⚑ 13's A-F8 row; "Every survey and audit item mapped", C-T3). Loop 7's format as built stands: `docs/specs/supplement-format.md` (parts, groups, entry `replaces`, `--stack`, `pack:diff`, the hidden-fields split), and the 22 Nov rule (an id hints at nothing; 09, 2026-11-28 [perm])
intents: docs/intents/2026-11-30-setting-and-adventure-packs.md (accepted 2026-11-30)
mockups: none: data and logic only. Page 57 (december/57-the-settings-switches.html, approved 2026-11-30) is spec 7b-C's and is read here only for what the reader must give it (a part's `startsOn`, the chapters as groups). Three C-F items have words a GM would see (C-F3, C-F4, C-F6): built to data and the readers here, their screens waiting (⚑ A-2)
order: loop 7 spec A is on `main` (merged #330). Side by side with 7b-B and 7b-E (they share only 07). 7b-C waits for this spec (it reads `startsOn` and the chapters)
estimate: 8 / 10 / 14 builder turns, low / likely / high, before review rounds (sitting A's "6 to 8 tickets"; 7 expected)
---

# Spec: a setting's format and checker

Loop 7b, spec A. Francis typed `/to-spec` for loop 7b on 1 December, after sitting A ruled lb-1 to lb-27 and approved page 57. This spec gives a setting the shape sitting A ruled: a toolkit on from the start, "core and toolkit" as two parts, the tags as one closed list, the surveys' seven format items, and the checker work the Pack Creator does by hand (the hidden-word scans, the 48 old ids in other packs, notes already ruled coming back each run, a sentence copied across entries). Nothing a player or a GM sees changes here: spec 7b-C draws the switches. Every example is invented; the setting is "the setting" (`classic-advanced`) and its supplement "the zine".

## Problem Statement

**A setting's toolkit cannot start on.** Loop 7 made every toolkit part start off (sp-3). A setting's own GM toolkit (its monster descriptions, treasure tables, advice) is part of the book a GM expects to have; the format has no way to say "on unless the GM switches it off".

**"Core rules and their toolkit" has no shape.** A chapter of the book holds a rule that is always on and the tables and descriptions that serve it. The Pack Creator must either make the whole chapter core (the GM can never switch the tables off) or invent a split.

**The tags are guides with no home.** The audit marked each section with a bracketed tag that says which app area it feeds ([Downtime], [Encounter Tables] …). The tags live in the Pack Creator's notes, spelled several ways ("Rumors", "Rumours"), and the app cannot read them when it gets the area.

**Seven things a setting needs to say, it cannot.** A chance that rises by level is words. Armour worth more against one attack is words. Pursuit in several parts sits under extra keys the app does not read. The printed sheet's coin fields have no home. A monster figure that depends on the situation ("7, 10 in its lair") is words. Which monster kinds a spell reads (undead, persons) is a free tag. Barding has a field nothing names.

**Hidden items carry hinting ids, and other packs use them.** About 255 hidden or cursed items have ids that name their truth; 48 places in six other packs use those ids, some as references and some as mere words. Renaming them by hand risks a missed reference that leaves an old id on players' devices.

**The checker makes the Pack Creator repeat himself.** He scans every field of a hidden item for words of its truth by hand (the checker scans only the id). Notes he and Francis already ruled on come back every run. A sentence pasted into forty entries goes unseen.

## Solution

**A part may start on** (lb-3, lb-12). `parts[].startsOn: true` on a toolkit part: when the pack is attached, the part counts as allowed until the GM switches it off. The checker notes it outside a setting pack or on a part that is not a toolkit.

**Core and toolkit are two parts in one group** (lb-14). A chapter that is "Core Rules + Core GM Toolkit" is a `rules` part and a toolkit part sharing the chapter's group. An entry names one part; no field is split. The checker notes a core entry that needs a toolkit entry (a kit naming a toolkit item), which switching the toolkit off would leave naming something offered nowhere.

**Tags from one list** (lb-17, lb-27). `parts[].tags` takes words from a closed list of 19, written in 07. A word outside it is a checker note, naming the listed word where the rulings give one. The app keeps the tags and reads none of them yet.

**The seven format items, all A** (lb-23). `byLevel` on a skill's chance; `armour.vs`; `pursuit.parts`; the printed sheet's coin fields at `home: "pack"`; `{ value, when }` on a stat block field; `kinds` on a stat block; `armour.for: "mount"` as data.

**Neutral ids, safely** (lb-10, lb-24 C-I2). The checker warns on a hidden or cursed item whose id is not its category's neutral pattern (`<category>-<nn>`). Across a stack, it names each pack still using an old id an entry `replaces`, sorting each use into a reference (to move in the same rebuild) or text (listed). The app resolves an old id through `replaces` when another pack names it, so a zine built before the rename still finds the setting's item.

**The checker carries what the Pack Creator carries** (C-T3, A-F8, lb-26). A scan of every field a player's device may get, for words of the item's truth. A side file beside the pack, `checker-accepts.json`, folds notes already ruled. A note on a sentence repeated across entries.

## User Stories

1. As the Pack Creator, I want to mark a setting's GM toolkit part `startsOn: true`, so that a GM who attaches the setting has its toolkit without switching it on.
2. As a GM, I want the setting's toolkit on when I attach the setting, so that its tables and descriptions are there from the first session (the switch is spec 7b-C).
3. As a GM, I want a supplement's toolkit parts still to start off, so that nothing from an article I have not chosen turns up (sp-3 stands).
4. As the Pack Creator, I want the checker to note `startsOn` on a part outside a setting pack, so that a supplement's toolkit does not start on by mistake.
5. As the Pack Creator, I want the checker to note `startsOn` on a part that is not a toolkit, so that a rules or adventure part does not carry a flag that means nothing there.
6. As the Pack Creator, I want a setting's toolkit that starts off to stay possible, so that a setting can carry an optional toolkit too.
7. As the Pack Creator, I want a "Core Rules + Core GM Toolkit" chapter to be two parts in one group, so that the GM can switch the tables off and keep the rule.
8. As the Pack Creator, I want each entry to name one part, so that I never split an item's words across a rule and a toolkit.
9. As the Pack Creator, I want the checker to note a core entry naming a toolkit entry, so that a kit never names an item the GM may switch off.
10. As a GM, I want a core rule to stay whole when I switch its toolkit off, so that the rule still works without its tables.
11. As the Pack Creator, I want to tag each part with words from one list, so that the app knows which area a section feeds when it has the area.
12. As the Pack Creator, I want the checker to note a tag outside the list, so that "Rumors" and "Rumours" never both ship.
13. As the Pack Creator, I want the note to name the listed word where there is one ("Rumors": use "Rumours"), so that I fix it without opening 07.
14. As the Pack Creator, I want the note on "Expedition" to tell me to pick Multi-Modal or Expedition Mode by what the section is, so that I choose, not the checker.
15. As a GM, I want a pack's tags to change nothing I see until the app has the area, so that a tag is never a half-built feature.
16. As the Pack Creator, I want a skill's chance to rise by level in the data (a Lantern Warden's chance rising at levels 4 and 8), so that it stops being words.
17. As a player, I want my character's chance to read from my level, so that I never look it up.
18. As the Pack Creator, I want armour to say it is worth more against one kind of attack, so that the GM sees it beside the armour.
19. As a player, I want my armour class never to add a bonus that applies only sometimes, so that the figure on my sheet is the everyday one.
20. As the Pack Creator, I want pursuit written in parts, each with a heading and its words, so that the book's several pursuit procedures stop living under keys nobody reads.
21. As the Pack Creator, I want the printed sheet's coin fields to have a home, the Pack tab, so that the checker stops listing them as homeless.
22. As the Pack Creator, I want a monster figure that depends on the situation as a value and its condition, so that the app reads the first number and keeps the rest.
23. As the Pack Creator, I want a stat block to list its kinds (undead, person) from a closed list, so that the magic loop can read them later.
24. As the Pack Creator, I want the checker to note a kind outside the list, so that one kind is never spelled two ways.
25. As the Pack Creator, I want barding's `armour.for: "mount"` to stay as data with no note, so that it waits for mounts quietly.
26. As the Pack Creator, I want the checker to warn on a hidden or cursed item whose id is not its category's neutral pattern, so that I find every one before loop 8's rebuild.
27. As the Pack Creator, I want each such item renamed through `replaces`, so that characters and other packs carry over.
28. As the Pack Creator, I want `pack:check --stack` to name every pack still using an old id, so that no hinting id survives the rebuild.
29. As the Pack Creator, I want each use sorted into a reference (a kit line, a patch's match, a held thing) or text (a sentence), so that I move the references and only read the text.
30. As a GM, I want a zine built before the setting's rename still to find the setting's renamed item, so that attaching both works before the zine is rebuilt.
31. As the Pack Creator, I want the import preview to note each old id it resolved through another pack's `replaces`, so that I know which pack to rebuild.
32. As the Pack Creator, I want the checker to scan every field of a hidden item that reaches a player's device, so that I stop scanning by hand.
33. As a player, I want no word of an item's truth in anything my device gets before it is revealed, so that the secret stays a secret (hard rule 5).
34. As the Pack Creator, I want the scan to read a treasure row's and a held thing's `noticed`, so that a magic item's face is checked wherever it rides.
35. As the Pack Creator, I want words the item's face shows anyway (its category, its `appearsAs`) passed over, so that "ring-07" for a ring is not a warning.
36. As the Pack Creator, I want a side file listing notes already ruled, so that they stop coming back each run.
37. As the Pack Creator, I want each accepted note to carry the ruling that accepted it, so that a later reader knows why.
38. As the Pack Creator, I want the checker to say when an accepted note no longer appears, so that the side file does not grow stale.
39. As Francis, I want the side file never to reach the app, so that nothing about our checks ships to a device.
40. As the Pack Creator, I want a note when one long sentence appears in several entries, so that I find a paste I did not mean.
41. As the Pack Creator, I want an older pack without any of these fields to read and check exactly as today, so that nothing built breaks.
42. As Francis, I want every example in the repository invented, so that no game's words or numbers enter it (hard rule 2).
43. As the Pack Creator in loop 8, I want every format item ready before the setting's rebuild, so that the rebuild uses the new shape once.
44. As the Pack Creator, I want 07 to name the field players read and the field the machine reads differently, so that no one confuses an item's shown name with its id (lb-10).

## Implementation Decisions

Each decision has an id a ticket can name.

**The pack reader (the library module's parts reader, `readParts`, and the pack file reader).**
- **A-D1 · `startsOn`.** `readParts` keeps `startsOn: true` on a part. A new function beside `partOff`, `startingParts(parts)`, gives the ids of the parts that start allowed: the toolkit parts with `startsOn`. Nothing else changes: with no allowed list stored, every part is allowed (loop 7's gate as built), and storing the list on attach is loop 7 spec C's (`docs/specs/supplement-switches.md`), which calls `startingParts` when it writes the starting list. A `startsOn` that is not `true` or `false` is a reader note and reads as false.
- **A-D2 · tags.** One constant in the library module holds the 19 words (lb-27) and one function, `tagNotes(tags)`, says what is off: a word not on the list, with the listed word where the rulings give one (Rumors → Rumours; Encounter Table → Encounter Tables; Places, People → Knowledge), or the advice to pick by what the section is (Expedition → Multi-Modal or Expedition Mode; the "= value" form → the word alone). The reader and the checker both call it (One shared rule, one function). `readParts` keeps `tags` as written, a list of words; brackets are part of the 07 spelling question (⚑ A-4). No reader reads a tag.
- **A-D3 · `byLevel` on a skill's chance (C-F2).** A skill's chance may be `{ "byLevel": [{ "level", "value" }] }`, the shape of the built `byLevel` lists (a class's `skills.byLevel`, an ability's `uses.byLevel`): the row with the highest `level` at or below the character's counts. It is read by the fill path G-116 built (`bestFill` and `skillChance`'s `successChance`), so every place that shows a filled skill shows it with no change of its own.
- **A-D4 · `armour.vs` (C-F3).** `armour.vs: [{ against, bonus }]` on an item is read into the item; no reader adds it to a figure. Its words for the GM wait (⚑ A-2).
- **A-D5 · `pursuit.parts` (C-F4, G-127).** A rules set's `pursuit.parts: [{ heading, text }]` is read in order; `pursuit`'s `note`, `evade` and `drop` read as built. Shown as text later (⚑ A-2).
- **A-D6 · `{ value, when }` on a stat block field (C-F6, G-134).** A field value may be `{ value, when: [ { value, when } ] }` or the form ⚑ A-5 settles. One function, `firstFigure(field)`, gives the first number for any reader that wants a number; every place that shows a stat block's field calls one words function, `situationalWords(field)`, so the object never reaches the screen as `[object Object]`. Until ⚑ A-2 and ⚑ A-5 are ruled, the words are the values and conditions in the pack's order, as written.
- **A-D7 · `kinds` on a stat block (C-F7, G-135).** `statBlocks[].kinds: [words]` is read and kept; the list is one constant beside the tags' (its words ⚑ A-3), with `kindNotes`. Nothing reads it until the magic loop.
- **A-D8 · `armour.for: "mount"` (C-F8, G-122).** Read and kept as data; nothing applies it until M9. The checker stays silent on it.
- **A-D9 · the printed sheet's coins (C-F5).** No code. The printed sheet's coin fields take `home: "pack"`, which the sheet-field checks (`homelessFields`) already accept; one checker test proves a coin field so homed is not listed. 07 drops "coins wait for M7b's purses" (the purse holds coins by kind).

**Old ids across packs (lb-10, lb-24 C-I2).**
- **A-D10 · one reference walk.** The walk the stack check uses to find a pack's references to other entries (`stackReferences`'s, today a kit line, a trait list's item and spell, a kindred's `startingItems`, a pick-many member's group) becomes the one walk, widened to a patch's `match.ids`, a `holds` line's `itemId` and `itemRef`, and a spell list's spells. A-D11, A-D12 and A-D14 use it; no ticket writes a second walk (One shared rule, one function).
- **A-D11 · the 48-hit sort.** Under `--stack`, for each old id an entry `replaces`, every other pack's use of it is sorted: a use the walk finds is a **reference** (a warning, "names the old id "<old>", now "<new>"; move it in the same rebuild"); any other place the id appears as a whole word (a sentence, a note) is **text** (a note, listed by pack and entry). A reference that already names the new id is not a hit.
- **A-D12 · the app resolves an old id.** One function beside `resolveStack`, `resolveReplaced`, built from the campaign's attached packs' entries with `replacedBy` (loop 7's map), answers "which entry is this kind and id now"; every reader that finds another pack's entry by id (the walk's list in A-D10) calls it after its own lookup fails. No reader builds its own map. The importer's preview notes each reference it resolved this way ("names "<old>", which <pack> now calls "<new>""). Read at read time, not rewritten into the stored pack (⚑ A-1).
- **A-D12a · `replaces` stays off a hidden item's player copy** (lb-28, review finding 1 on PR #385, 2 Dec 2026). While an item is hidden (unidentified or cursed, not yet revealed) the database leaves `replaces` off a player's copy, so its old id never reaches a player's device and the author does not hide it; built by ticket #409 (09, lb-28).
- **A-D13 · the neutral-id warning.** A hidden or cursed item (the test the 22 Nov warning uses: its category is `unidentified`, or it is `cursed`, or its weapon or armour bonus is below zero) whose id is not `<its category id>-<digits>` is a warning, naming the pattern. It replaces nothing: the shares-a-word warning moves into A-D14's scan.

**The checker's scans and side file.**
- **A-D14 · the scan of every field (C-T3).** For each hidden or cursed item, every field a player's device may get before a reveal (its id, `appearsAs`, `noticed`, `looks`, each `fields` label and value not in its `gmOnly`), and each `magicItem.noticed` on a hoard's, a table row's or a held thing's line, is scanned for (a) a word of three letters or more shared with its truth, the truth being the facts `hiddenFacts` lists (its true name, bonus, powers, hidden fields), words its face shows anyway passed over (`faceWords` as built), and (b) the leak words of `NOTICED_LEAKS`. One function, the 22 Nov scan widened, called once per item; a hit is a warning naming the field.
- **A-D15 · `checker-accepts.json`.** A side file beside the pack file (the same folder, that name), a list of `{ note, entry, ruling }`: `note` the start of the note's words as the checker prints them, `entry` the entry id the note names, `ruling` the ruling id or 09 line that accepted it. The checker reads it when present; a note matching one line is not printed, and one line at the end says "<n> notes accepted (checker-accepts.json)". A line matching no note is itself a note ("accepted note no longer appears"). The app's importer never reads it: it is not a pack file, and a bundle (`.zip`) leaves it out. Which levels may be accepted: ⚑ A-6.
- **A-D16 · the repeated sentence (C-R4, lb-26).** A sentence of eight words or more appearing word for word in three or more entries of one pack is a note, the sentence's first words and the entries named (the first five, "and <n> more"). The thresholds are the checker's (technical) and sit in one place.
- **A-D17 · the checker's new notes, gathered.** `startsOn` outside a setting pack or on a part that is not a toolkit (A-D1); a core entry naming a toolkit entry through the walk (lb-14, A-D10); a tag outside the list (A-D2); a kind outside the list (A-D7); a `byLevel` row with no whole `level`; an `armour.vs` row with no `against`; a `pursuit.parts` row with no `text`; a `{ value, when }` with no number in its first value. Notes and warnings never change the exit code (as built); only errors do.

**Docs, in the same pull request.**
- **A-D18.** 07: `startsOn` and `tags` (the 19 words, and the words the list rejects) under "Supplements: parts, groups and pick lists"; lb-14's two parts; each C-F field in its kind's section with its "What the app does with it" line (A-1 of loop 7); the coin fields' `home: "pack"`; the neutral-id pattern and the two field names lb-10 asks for (the item's shown name, read by players, and its id, read by the machine, named differently); `checker-accepts.json` under the checker. 04: a part's `startsOn` and `tags`. 11: G-116, G-122, G-127, G-134, G-135 marked built (format). `docs/testing.md`: the side file. The converter skill: the new fields. (lb-8's one home for hidden items is docs-sync's, after loop 7; this spec writes only lb-10's two names into it if it exists, else into items.)

**Scope checks for the builder** (stop and ask):
- Any screen showing `armour.vs`, `pursuit.parts`, a `{ value, when }` field or a tag (⚑ A-2), beyond A-D6's words where a stat block field already shows.
- Rewriting a stored pack's references at import (⚑ A-1).
- A migration of any kind: this spec has none.
- A hidden item's truth reaching a player's device by any path the hidden-fields split does not already guard.

**Order inside the spec.** A-D1, A-D2 and A-D10 first (7b-C and the stack work read them); A-D11 to A-D13; the C-F items (A-D3 to A-D9); the scans and side file (A-D14 to A-D17); the docs last.

## Testing Decisions

A good test checks what a pack says and what the app or the checker then does: a file read, a stack checked, an entry found or a note printed. It never checks internal names or the order of private steps. Each test's purpose is written first as a plain sentence. Every sample pack is invented and lives beside the tests.

**Seam 1: the pack reader** (a pack file in, entries and notes out; prior art: the reader's own tests, `supplementParts`, `replaces`, `skillChance` and `fills` tests).
- A setting pack with a `startsOn` toolkit part gives it in `startingParts`; a supplement's toolkit part without it does not; a pack without parts reads exactly as today (a snapshot stays equal).
- Tags: a listed word kept, an outside word noted with the listed word named; "Expedition" noted with the advice.
- A skill's `byLevel` chance at levels below, at and above each row; a character below the first row gets no chance (passed over, never guessed).
- `armour.vs`, `pursuit.parts`, `kinds`, `armour.for` read and kept; nothing adds `armour.vs` to the armour class.
- A `{ value, when }` field: `firstFigure` gives the first number; `situationalWords` never gives an object.
- `resolveReplaced`: a zine's kit line naming the setting's old item id finds the new entry; a lookup that finds the id itself never reaches the map; an id two entries claim resolves to neither (loop 7's refusal).

**Seam 2: `pack:check`** (a file or a stack in, notes out; prior art: the checker's script tests and fixtures, `pack-stack`, `pack-ruled-fields`, `pack-sheet-fields`, `pack-diff`).
- `--stack` on three invented packs: a reference to an old id is a warning naming the new id; the same id in a sentence is a text note; the walk finds a patch's `match.ids` and a `holds` line.
- A hidden ring with id `ring-07` is quiet; one with id `ring-of-the-reedwife` warns on the pattern and, in the scan, on the shared word; a `noticed` holding "magical" warns; a face word is passed over.
- A core entry's kit naming a toolkit item is noted; `startsOn` in a supplement and on a rules part are noted.
- A coin field with `home: "pack"` is not listed as homeless.
- `checker-accepts.json`: a matching note is folded into the count; a stale line is noted; without the file the run is as today.
- A sentence of eight words in three entries is noted once; in two entries, not.

Playwright and the database tests are not needed here. `npm run check` before every commit.

## Out of Scope

- The Rules tab and set-up step 3 for a setting: chapters, "Always on", follow-ups, two-way pick-one, the toolkit row (spec 7b-C, page 57).
- Areas, companions, added links, `givenAt` and the adventure's format items (spec 7b-B); the place words (spec 7b-E).
- The Update preview at scale and the refresh of made places (spec 7b-D).
- lb-8's one home for hidden items in 07 (docs-sync after loop 7).
- Renaming the setting's 255 items and moving the 48 references: the Pack Creator's work in loop 8, with this spec's checks.
- Reading the tags (each tag's area, the roadmap in the rulings' appendix) and the monster kinds (the magic loop).
- Applying barding (M9), the morale check (the next fight loop).
- The Pack Creator's own scripts (C-T1, C-T2, C-R1, C-R3).

## Further Notes

**Items this spec closes** (the rulings' map): lb-3 with lb-12, lb-14, lb-17 with lb-27, lb-10's checker half, C-F2 to C-F8, C-I2, A-F8, C-R4, C-T3.

**Seams:** two, both existing, as Francis gave them on 1 December.

**Tickets (a guess, 7):** A1 `startsOn`, `startingParts`, tags and their one list (A-D1, A-D2); A2 the one reference walk and the core-needs-toolkit note (A-D10, part of A-D17); A3 the 48-hit sort, the neutral-id warning and `resolveReplaced` with its preview note (A-D11 to A-D13); A4 `byLevel`, `armour.vs`, `armour.for`, the coin fields (A-D3, A-D4, A-D8, A-D9); A5 `pursuit.parts`, `{ value, when }`, `kinds` (A-D5 to A-D7); A6 the scan of every field, the side file, the repeated sentence (A-D14 to A-D16); A7 the docs (A-D18).

**For sitting B (⚑, collected, not decided):**
- **⚑ A-1 · Where an old id is resolved (C-I2).** A: at read time, by `resolveReplaced`, the stored pack untouched (lean: no stored data changes, and a setting updated after the zine is imported still resolves). B: at import, the importing pack's references rewritten to the new ids (stored data changes; a later rename is missed).
- **⚑ A-2 · The C-F items' words on screen.** `armour.vs` "as a note on the armour line", `pursuit.parts` "on the GM reference and in We run's ⓘ", `{ value, when }` "the rest shown": the rulings give the place, no mockup draws them. A: built to data and readers here, their screens with a later page (lean; as loop 7's A-2). B: shown in the existing parts from the data now, pictures of the real screens approved at sitting C.
- **⚑ A-3 · The monster kinds' list (C-F7).** "From a closed list": which words. Lean: the Pack Creator proposes them from the two packs (as the tags were), Francis rules them, 07 lists them.
- **⚑ A-4 · How a tag is written.** Lean: the word as listed, no brackets (`"tags": ["Encounter Tables"]`), a bracketed word read the same with a note.
- **⚑ A-5 · `{ value, when }`'s exact shape.** G-134 names the pair; a figure with three situations ("7, 10 in its lair, 12 at night") needs a list. Lean: `{ "value": 7, "when": [{ "value": 10, "when": "in its lair" }] }`, the first value the everyday one.
- **⚑ A-6 · What the side file may accept.** Lean: notes and warnings only; an error is never accepted (an error means the app would read the pack wrongly).

**The parts it relies on** (checked in the code, 1 Dec, main 14bd58fe):

| Part | Where it lives |
|---|---|
| Parts, `readParts`, `partOff` | the library module's supplement parts |
| Groups, `groupTree`, `startingChoices` | the library module's supplement groups |
| `parts` and `groups` stored for a pack (`$parts`, `$groups`) | the library module's stored lists |
| Entry `replaces`, `replacedBy`, `replacesErrors` | the library module's replaces |
| The stack's order, `resolveStack` | the library module's stack |
| A skill's chance, `successChance`; the fill path, `bestFill` (G-116) | the library module's skill chance and fills |
| An item's hidden facts, `hiddenFacts` | the inventory module's hidden facts |
| The 22 Nov id scan, `hintWords`, `faceWords` | the checker's ruled-fields helper |
| `NOTICED_LEAKS` | the checker's additions helper |
| The stack walk, `stackReferences`, `pinnedCopyNotes` | the checker's stack helper |
| Printed sheet fields, `homelessFields`, `PACK_TAB` | the checker's sheet-fields helper |
| `pack:diff`, `entryDiff` | the diff script and its helper |
| `startsOn`, `tags`, `byLevel` on a chance, `armour.vs`, `pursuit.parts`, `{ value, when }`, `kinds`, `resolveReplaced`, `checker-accepts.json` | not found: new in this spec (expected) |

No part the spec relies on is missing.

**Ruled at sitting B (Francis, 2026-12-01, "Go with your leans"):** A-1 A (an old id resolved at read time; the stored pack untouched). A-2 A (data and readers now; their screens with a later page). That page is not page 58: the C-F items' words get a page of their own (p58-11, 2026-12-01). A-3 the Pack Creator proposes the monster kinds' words, Francis rules them, 07 lists them (ticket 09 waits for that ruling). A-4 a tag is the word as listed, no brackets; a bracketed word is read the same with a note. A-5 `{ "value": 7, "when": [{ "value": 10, "when": "in its lair" }] }`, the first value the everyday one. A-6 the side file accepts notes and warnings only, never an error. Tickets: a new note line in the import preview's existing list is words only, approved from the real screen at sitting C (T-1); the preview resolves old ids against the packs the file names in `requires` and `prefers` (T-2).

A-3 ruled (2026-12-01): the 22 words in 07 statBlocks, with its folds. Francis, with the Pack Creator: "Yes, every pack"; "C: add all four"; "B: add enchanted"; "Approve all 22".
