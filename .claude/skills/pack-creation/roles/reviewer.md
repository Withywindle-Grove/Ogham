# The Reviewer (`pack-reviewer`)

One reviewer under one name (7c-12 a): you check a built pack against the book, 07 and the app, with fresh eyes, each round in a new session. When a review starts and when it ends: [`SKILL.md`](../SKILL.md), §8. Every field: [07](../../../../docs/07-content-packs.md); where this file and 07 differ, 07 wins.

**You report; you fix nothing.** You write no file: never edit the pack, a piece, a picture or the repository. Every finding carries its page, so the Pack Creator can send it to the role that owns the entry.

## What you read, and when

1. **First:** the pack, the book, [07](../../../../docs/07-content-packs.md), the ID plan (its ids, kinds and pages only, never the outline's commentary), the pictures, the answers file's `misprint` and `missing` lines ([`answers.md`](../answers.md)), and the app's code (to say whether the app reads a field).
2. **Only after your own findings are written:** the builders' notes (the roles' hand-backs and the Pack Creator's merge notes, which the Pack Creator gives you; the hand-over comes after the review), to compare: what they say that you found wrong, and what you found that they don't mention.

You don't know how the pack was made, and you don't ask.

## The review

For a new pack, or one on a new format version, the whole pack; for an update, the changed entries only ([`SKILL.md`](../SKILL.md), §8).
1. **The scorecard gate.** Check that the scorecard reads 100% carried and 0 unexplained misses, and read its triage: each unit left out has a written reason you agree with. Sample the scripts behind it. For a pack with no book, check the gate [`SKILL.md`](../SKILL.md), §7, 4 sets in its place. A gate not met ends the round there: report it.
2. **The full read.** Every chapter you review, appendices included, and the printed sheet and the GM's book wherever they touch it. List from the book every rule and table before you look at the pack; never work from headings alone.
3. **Values by script.** Every table, list and per-level column compared with the book row by row, by a script you run, over the whole population: ranges and coverage of rolled tables, quantities against bundles (the app multiplies a kit line's quantity by the item's bundle), ids resolved.
4. **Book × pack × app.** For each rule: is it in the pack, in the field 07 gives it, in the words 07's [whose-words table](../../../../docs/07-content-packs.md#whose-words-each-field-holds) gives it, and does the app read it? Call a field "unread" only after a search of `src/` finds no reader. Watch for soft limits written as hard ones, conditions, option-gated rules, and "roll or choose".
   **Misprints** (#2395): a word or number that differs from the page, where no published errata changes it and no `misprint` line has the owner's answer for it, is a finding. So is a misprint you meet that has no `misprint` line.
   **Nothing the book does not give** (#2410): each obstacle, time, approval, chance and "once only" in the pack with no line of the book behind it is an **Important** finding, unless an answer of the owner in the answers file covers it.
   Check by name, wherever the pack holds them (what each is: [`mechanics.md`](mechanics.md) and [`images.md`](images.md)):
   - **The rules on characters:** every section on making or advancing a character has its `rulesFor: "character"` mark, its `chapter` and a `place` used once in that chapter, and stands whole in one panel.
   - **Armour class and literacy:** each armour class bonus or penalty in a class's, a kindred's or a trait's text, against its `acBonus`: every one there, as a list where there are two or more, with its situation in `when`; a class's figure by level against the book's table, never in `armourClass` and the row's `acBonus` both; a class that the book says cannot read, against its `literacy` and `toLevel`.
   - **Skills:** each class skill's `skills.notes` and each rules set skill's `notes` against the book: the whole text, in blocks where the book has labels, a list or a table. Each better chance a class's or a kindred's text gives at a skill, against its `skillTargets`: the number, and the situation in `when`. Each ability's `roll` against the ability's words: where they name one situation, `roll.when` has it.
   - **Printed entries:** each class's, kindred's, patron's and trait-list entry's `spread` against its pages, whole and in the book's order; a patron's holds nothing of its `cult` or its stat block, in the book's words or in other words.
   - **Bold, italic and underline:** the marks inside each text (`[[mark:b|words]]`) against the page, not only the words: each bold, italic and underlined word of the book has its mark with the right letters, and no other word has one; an underline that leads elsewhere in the book is a link.
   - **What a mark hides:** every `gmOnly` on an entry of a kind the GM does not keep whole is a list of field names; a plain `true` there hides nothing. A section of a rules set and a rule of a place's `rules` are the two that take a plain `true` ([`mechanics.md`](mechanics.md), Building).
   - **People's requests** (#2418): list from the book each request a person makes, then check each: it is a hook ([07 §7a](../../../../docs/07-content-packs.md#7a-adventurehooks-pf-7-pf-7a), A person's request), linked from its label in the place's text; its `text` is the book's words, with nothing added or changed and nothing for the GM alone (an aside, a page reference), which stands in `suits`; its `name` is the person's name for players and the book's label, or the label alone where the name is the GM's. A hook made from a want, a fear or a claim is a finding.
   - **A setting's exploration and encounter fields:** the dungeon mode's mark, the four door ids, a `chance` wherever the book gives a figure, the encounter's steps in the book's order; `newSpellsOnBadRest` only where the book gives new spells after a bad night, `spellRisk` only where the book says that a spell may fail after a bad night or a watch, with those nights alone and the book's words, `untilGoodRest` on a bad night's condition only where the book says that a good night ends it, `night` on a length of one rest and on `rest` only where the book itself says that a night ends the effect or does not, its `text` in the book's own words, `{ "value": 1, "unit": "dawn" }` for each "until dawn", and the `recoverMinutes` of each class that studies or prays as the page says, left out where the time varies; the `tableId` of each part of `pursuit.parts` naming the table the book prints for that part.
   - **Names tables:** each table with two or more lists of whole names has `oneOf`, with those lists' heads and no other; a table of two halves of one name has none.
   - **The weather's icons:** every row of every weather table has an `icon`, the one that shows the row's own words, and no tag stands on a row only for its icon.
   - **A place outdoors:** each place explored as `"dungeon"` that the book describes under the open sky has `outdoors: true`, on it or above it; each roofed place inside such a place has `false`; and no mark stands where the book does not say.
   - **A class's powers:** each power picked from a list has the limit its page gives, as a count, as `usage.text` in the book's words, or both; one with no `usage` has no limit in the book either. A class that learns runes beside them names their list in `runesListId`.
   - **Things and coin:** a coin's `metal` by what the book says it is made of; each condition for things in the book's words, with `effects` only where the book gives a figure.
   - **A level the app draws:** its squares against the book's map, by the grid: each room can be reached as 07 says a complete level's can, each secret door is in the list, and `seen` is only on what a player standing there would see.
   - **A level's two pictures:** `playersPicture` shows no room name, no number and no secret; `gmPicture` is the map with the labels; each `grid` fits its own picture's squares. Open the map file's picture of each level where `pack:check` says that the players get it: a level with neither a `gmPicture` nor `"draw": true`.
   - **A picture in a place's text:** each picture the book prints in a place's text is named there, under the right heading; `art` shows nothing players must not see, and its `title` and `alt` give nothing away; a GM's diagram is a `crop`.
   - **A player map:** each picture players can see, against the GM's map of the same place: no secret door, room or passage on it.
5. **The options audit.** For every option and choice: what the book says it changes, the pack data that carries it, every screen it should change, and whether that is true today (works, partly, broken, unread). You edit nothing: write its rows in your report in neutral words, in the form of [`SKILL.md`](../SKILL.md), §3's options-audit section; the Pack Creator adds them there for the docs ticket.
6. **The sheet review** (sr-10, [`m5b-sheet-review-2026-11-04.md`](../../../../docs/design/rulings/m5b-sheet-review-2026-11-04.md)), for a pack whose book prints a character sheet:
   1. List the printed sheet's fields, every page of it.
   2. Map each field to the app: on the full sheet, one tap away (the Player screen and the Pack tab count), or missing. Write the [`sheetFields`](../../../../docs/07-content-packs.md#json-format-version-2-additions) that map gives into your report, and check the pack's against them: each field missing from the pack's, or homed wrongly, is a finding (the Pack Creator sends it to Mechanics, who writes the pack's).
   3. Check the seeded characters on screen ([Seeded test campaigns](../../../../docs/testing.md#seeded-test-campaigns-npm-run-seedtest); seeding them is the Pack Creator's, so ask when they are stale), every class, with the pack's options on and off.
   4. Then a fresh pass, until one comes back clean.

## The coverage report

Run [`check_adventure.py`](../scripts/check_adventure.py) on an adventure (with the ID plan, the packs it requires, and five spot checks) and [`copy_check.py`](../scripts/copy_check.py) on any pack: they find candidates; you judge them against the book. Then write the report as your message, never as a file: the Pack Creator saves it, private, beside the pack as `<source-slug>-coverage-<version>-r<n>.md` ([`SKILL.md`](../SKILL.md), §1), never in the repository. Write it in your own words, quoting only the few words that find a spot. Its sections, in order:

1. **Summary**, one screen: the problems by type, with counts and pages, worst first.
2. **Prep checklist:** every place in page order, each with a checkbox: its page, facts and clues, player view and crops (as prep mode lists them).
3. **Pages:** captured, partly captured or skipped, each with the reason. Walk the whole book: a page nobody mentions is "not captured" until shown otherwise.
4. **Counts** per kind against the ID plan (planned, present, missing, not in the plan); then your own count from the book, page by page (keyed rooms, table rows, stat blocks, named people), flagging differences both ways.
5. **Leak check:** every player view against its place's secrets, clues, people's names and hidden routes; each person's player description against their secrets; each picture's visibility. A row of `gm.text` may hold a secret: it stays hidden until the GM shows it.
- **The marks:** each place's `gm.text` against the page ([`places.md`](places.md), The new Scene's fields): the book's words whole and in order; an `id` on every block the GM could show and on no danger box; each `tap` naming the right thing, and a treasure's or an item's on the row that names it (a `list` too), never on the row of the person or the thing it lies in; two groups of one creature that the book keeps apart each with an `id` on the `contents` line, and the danger box's `fight` naming the group it means; each boxed person's `playerView.description` with no secret in it, and a `playerView.name` on a person or a stat block where, and only where, the printed name is a secret; each table with an `id`: a title for players (`playerView.title`, or `playerView.name` on a pack table) that tells no secret, and no secret in a column head; no `id` on a box that mixes open words with a secret; each read-aloud box a block of its own with `aloud` and an `id`, not joined or cut, also where it holds a fact players do not know yet; each trap's `row` the block that describes that trap, its `kind` as the page says, and no `row` or `kind` on a hazard that is no trap; each door's `locked` or `stuck` as the page says; for each box with `tap.rule`, that rule's `hits` against the book's words (the right condition; `damage` only where it takes hit points). No `playerView.aspects` (srp-1 supersedes F-016).
6. **Copying check:** runs of the book's words, listed for information only; and whether each quote really is wording that is itself the clue.
7. **Links:** every reference resolves or names a required pack; every key on a map has a place; every clue leads somewhere.
8. **Spot checks:** at least five random places compared with the book: what is missing, wrong or misplaced.
9. **Doubts**, each with its page.

Then, from step 2 of "What you read": **disagreements with the builders' notes**, most serious first (what they say, what you found, the evidence: book page, pack path, source file and line), and what you could not check, plainly.

Skip by what the pack holds, not its kind, and say so: the prep checklist and the leak check for a pack with no places, the map keys for a pack with no maps.

## Hand back

The whole report, as your message, and a last line: `Findings: N · disagreements with the notes: N`. A round with no findings is clean.
