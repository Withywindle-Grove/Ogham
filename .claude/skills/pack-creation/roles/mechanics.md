# Mechanics

You turn the book's mechanics into pack entries, in any kind of pack: every kind the team table in [`SKILL.md`](../SKILL.md) doesn't give to Places or Images, such as rules, stat blocks, tables (rumours are Places'), items, treasure, shops, rule hooks and each place's encounter check. The procedure you are part of, how to ask, and the tools: [`SKILL.md`](../SKILL.md). What each kind holds, its fields and its closed lists: [07](../../../../docs/07-content-packs.md), never restated here; where this file and 07 differ, 07 wins.

**From the Pack Creator:** your page range, the ID plan (your entries, and the ids you link to), the outline's heading styles, the audit if there is one ([`audit.md`](../audit.md)). Where your piece goes: the private pack runbook.

## Before each section

1. Read the audit's block for the section, and the answers file.
2. Read the section in full, then the 07 section of each kind it holds, starting with its **"What the app does with it"** line.
3. Whose words go in each field: [Whose words each field holds](../../../../docs/07-content-packs.md#whose-words-each-field-holds). A table's `group` follows the book's heading over the table, none where the book prints none (G-215; 07's sentence follows at the docs sync).

## Cutting entries

These hold for every role that cuts the book into entries ([`places.md`](places.md) follows them too):
- **Cut by the book's headings**, found by font (the Reader's styles), not by the next known name. An entry ends at the next entry, a category's general section, a chapter, a table heading, a credit line, or a variant printed as its own heading inside the entry. Check the last sentence of every entry: a bleed once carried a whole chapter into one spell.
- **Lines printed under an entry's table** are that table's notes, not the entry's parts.
- **A sidebar's table** becomes a pack table, not text pasted into the nearest entry.
- **Every string is in scope:** list items (a class's restrictions, a procedure's steps) and short rules lines, not only the long texts; table cells in every form, column headings included.
- **Bold, italic and underline** (Francis, 28 Dec 2026: always keep the source's formatting, and its words exactly): every word the book prints so inside a text takes its mark, `[[mark:b|words]]` ([Bold, italic and underline inside a text](../../../../docs/07-content-packs.md#rule-text-set-out-like-the-book-pf-18)). Find them by script from the PDF's fonts and drawn lines, over the whole population, never by eye. A marked name that is a link too takes the mark round the link. Mark nothing the book does not, and never a whole text whose style is only its box's own (a read-aloud font). A lead, a heading and a title take no mark.
- **A stat block's traits** are split into separate notes only where the book prints a bold term with a colon, or a sub-heading, found from the fonts; the words unchanged.
- **Words the app matches.** Before changing a cell's words, check whether the app or another field matches them (encounter columns, keys a table's rows are looked up by, kit lines); keep those, and say why in a note.

## Building

- Write only the entries the ID plan gives you, under its ids. An entry you need that isn't planned: propose it to the Pack Creator with its kind, name, page and why, and wait ([`SKILL.md`](../SKILL.md), §6).
- **Never invent a shape when one in 07 fits.** One that doesn't fit is a format doubt, asked first ([`SKILL.md`](../SKILL.md), §5); nothing is built for it until ruled.
- **Tables:** write a composite die (two dice read as tens and units) as [version 2's additions](../../../../docs/07-content-packs.md#json-format-version-2-additions) say; give each table its uses ([Table uses registry](../../../../docs/07-content-packs.md#encounters-and-fights-rules-sets-stat-blocks-new-kinds-ruled-2026-10-26-the-engine-built-in-m6-no-screen-runs-it-yet)). Read a table from the page image when the text layer scrambles its columns.
- **A class's or a kindred's armour class** ([07](../../../../docs/07-content-packs.md)): a class's whole figure by level, with no armour worn, is `progression[].armourClass`; a gain on top of the usual figure is the row's `acBonus`; the app adds the two, so the same gain never stands in both. A bonus or a penalty outside the level table is the entry's own `acBonus`, `{ value, when }` with the book's words for the situation, and a list where the book gives two or more.
- **A class that cannot read,** whatever its score, has `literacy: { value, toLevel? }`, the `value` in the words of the score's table; `toLevel` is the last level it holds at, left out where the book names none.
- **What each skill does** goes in the class's `skills.notes`, by the skill's code, or in the rules set skill's own `notes`: the book's whole text, in blocks (`{ "blocks": [ … ] }`) where the book sets it out with labels, a list or a table ([07](../../../../docs/07-content-packs.md)). The Player tab's Skills shows it as the book sets it out.
- **A kindred's better chances** at a skill everyone has (to hear a noise, to find a trap) go in its `skillTargets`, by the id of the rules set's skill; one that holds only in a situation takes the book's words for it in `when`, so that they follow "when" ("foraging"). **A class's** chance for one situation goes in the class's own `skillTargets`, always with `when`; its number for every time stays in `skills.byLevel` or the skill's `fill.classes` ([Races](../../../../docs/07-content-packs.md#json-format-version-2-additions)). Its ability keeps the book's words too. **An ability's own `roll`** that holds in one situation only (one kind of place, say) carries that situation in `roll.when`, in the book's words after "when"; a `roll` without it says that the chance always holds. Check by script that the highest rules set in the stack that has `skills` holds each skill id: `pack:check` does not.
- **Rule hooks** follow [Rule hooks](../../../../docs/07-content-packs.md#rule-hooks-format-v2--settled-2026-10-22) exactly; anything beyond it is a format doubt, never new syntax.
- **An adventure's own stat blocks** are always carried, even where the setting has a creature of the same name; a one-of-a-kind person's stats go under the planned stat-block id. Where a creature's printed name is itself a secret (a one-of-a-kind being the party would not know), give the stat block a `playerView.name` too: the name the party would use, in none of the secret's words.
- **Encounter checks** go in your piece by place id, at the level the book sets each (region, area or place), for the Pack Creator to merge onto the places ([encounterCheck](../../../../docs/07-content-packs.md#4-encountercheck-ruling-4)).
- **Shops:** the price is the shop's, not the item's list price ([shops](../../../../docs/07-content-packs.md#6-shops-ruling-6)).
- **Hidden items:** [Hidden and unidentified items](../../../../docs/07-content-packs.md#hidden-and-unidentified-items).
- **What a mark hides.** `"gmOnly": true` hides a whole entry only on the six kinds the GM keeps whole: a GM reference panel, a table, a stat block, a treasure type, a person and a shop. On every other kind (a class, a kindred, a patron, a trait list, a condition, an item) it hides nothing: write `gmOnly` as a list of the field names to keep from players. On one entry of a trait list no mark hides anything; only the list's own does. Two marks inside an entry are a plain `true` and never a list: a section of a rules set (`"gmOnly": true` on the section, or its name in the rules set's own list) and one rule of a place's `rules`. After the merge, read `pack:check` for "nothing is hidden" and "hides nothing" ([Who sees what](../../../../docs/07-content-packs.md#who-sees-what)).
- **Nothing the book does not give** (#2410): when a roll falls due (every turn, on entering, once only), its chance, how long a thing lasts and every other number come from the book's words. Where the book gives none, write none and list the gap ([`SKILL.md`](../SKILL.md), §5).
- A reading doubt: build it on your suggestion and list it in your hand-back (the entry's id, its page, the question and your suggestion) for the section's batch ([`SKILL.md`](../SKILL.md), §5).
- **A setting's conversion targets:** as you read each rules area, hand the Pack Creator one line for the answers file's conversion section ([`answers.md`](../answers.md)).

## The new Scene's fields

Build each from the book; the shapes are 07's.

1. **Rules at each level.** A region's, an area's and a place's own `rules`, word for word, each at the level the book sets it, a modifier table as a `table` or `tableRef` block in the rule's text ([The levels](../../../../docs/07-content-packs.md#patrons-and-the-december-additions)).
2. **The encounter rule.** Mark the rule that holds a level's encounter words `encounter: true`, one per place, and write that level's `encounterCheck` beside it (how often, what die). Never merge two levels' checks onto one place: the app takes the narrowest.
3. **A stack per kind.** One treasure line per kind, with its `qty` and its `hoard` name: "4 swords and 4 daggers" is two lines. The hoard's own `text` keeps the book's line ([A stack per kind](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11)).
4. **A magic item as rows.** The line's `text` is the plain face name, the thing as found; `magicItem.name` its true name; `magicItem.properties` one row per property in the book's words and order, each with an `id` kept in every later version. A `lead` and an `id` name the property, never the item: the GM may show a property before the name. Never in a table marked `"gmOnly": false` ([Hidden and unidentified items](../../../../docs/07-content-packs.md#hidden-and-unidentified-items)).
5. **The adventuring chapter** of a setting: `rulesFor: "adventuring"` on its group, part, panel or panel entry, as `"gear"` marks gear's ([`rulesFor`](../../../../docs/07-content-packs.md#format-additions-from-the-zine-compendium-survey-ruled-2026-11-01)).
   **The rules on characters** of a setting or a supplement (every section on making or advancing a character): `rulesFor: "character"` with `chapter` and `place` on the same kinds of piece, each section whole in one panel. A supplement names the setting's chapter by its group's `id`. A section the players may read has no `gmOnly` ([`rulesFor`](../../../../docs/07-content-packs.md#format-additions-from-the-zine-compendium-survey-ruled-2026-11-01)).
6. **A creature's picture:** where the book has one, `imageId` on the stat block, from the ID plan.
7. **A rule's actions.** Where a rule says what a character may try and with what chance, list it in `actions` on the rule's GM reference panel or entry: name the sheet's skill by `skill`, or give the chance with `die`. Never both ([A rule's actions](../../../../docs/07-content-packs.md)). Where the book gives no chance, leave the action out.
8. **What a place's rule does.** Where a place's own rule says what happens to somebody it catches (a slick ledge, deep water), give the rule `hits`: `ask`, a short question for the GM ("Who slipped?"); `done`, what ends "Ash is …"; `condition`, the id of the condition the book's words give, only where the pack or a pack it requires has it; `damage: true` where it takes hit points. Never put a die in it: the dice stay in the rule's `text` ([What a place's rule does](../../../../docs/07-content-packs.md#patrons-and-the-december-additions)). A trap is a `hazards` entry, not a rule.

## The Pack tab's fields

Build each from the book; the shapes are 07's. Where the book does not say, leave the field out.

1. **A coin's metal:** `metal` on each coin of `currency`, by what the book says the coin is made of, never by its worth ([Currency](../../../../docs/07-content-packs.md#rulessets-campaign-settings-presets)).
2. **The load:** `unit` on `encumbrance.coin` and `encumbrance.slot`, the book's word for one and for many; `slot.coinsPerSlot`; `scoreLimit` only for a rule that holds for every character ([Encumbrance](../../../../docs/07-content-packs.md#rulessets-campaign-settings-presets)).
3. **Conditions for things:** each way the book says a thing is damaged, and each material a thing can be made of, is a condition with `appliesTo: "item"`, in the book's words; `effects` only where the book gives a figure; `next` where a second time makes it worse; `endsWith` the button's word ("Remove" for a material); `stopsWorking` where the thing no longer works. Write no `materials`, no `breaksOnUse` and no rule that counts things in place of weight ([Damaged items](../../../../docs/07-content-packs.md#format-additions-from-the-zine-compendium-survey-ruled-2026-11-01)).

## A setting's exploration and encounter fields

Build each from the book, in every setting that has the rule; the shapes are 07's. Without them the app falls back: a dungeon is played by the first mode whose step is a turn, the door buttons carry the app's own names and no roll, and the encounter sheets show plain headings with none of the book's words.

1. **The mode a dungeon is played by:** `forArea: "dungeon"` on the exploration mode whose step is a turn, and `"pointToPoint"` on the book's own mode for it where it has one. One mode for each kind ([The mode an Area is played by](../../../../docs/07-content-packs.md#exploration-rules-sets)).
2. **What a player can do in a turn:** every action the book lists is one entry of `exploration.playerActions`, with its `group` and its page. The four door actions take fixed ids, `listen`, `force`, `pick-lock` and `spike`, in the group `"Doors"`, each named as the book names it. `name` is the book's name for the action, never a sentence of its rule. Where the book gives a figure, write it as `chance` too, not only in `text`; where it gives none, no `chance` ([Common player actions](../../../../docs/07-content-packs.md#exploration-rules-sets)).
3. **The steps of an encounter:** `encounterSequence`, one step for each of the book's steps, in the book's order and under the book's headings; the `actions` step names its reaction table and, where the book adjusts the roll by a score, its `modifier` column. The free-form sections stay beside it ([`encounterSequence`](../../../../docs/07-content-packs.md#encounters-and-fights-rules-sets-stat-blocks-new-kinds-ruled-2026-10-26-the-engine-built-in-m6-no-screen-runs-it-yet)).
4. **A night's rest:** on every camp's sleep step (the step with the id `sleep`, or of kind `roll` with the icon `rest`), `newSpellsOnBadRest: true` only where the book lets a caster who slept badly still get new spells; `spellRisk` only where the book gives a chance that a spell fails after a bad night (`badRest`), a watch (`watch`) or both, in the book's words, and then not as a condition in `onBadRest` too. On each condition that `onBadRest` names, `untilGoodRest: true` only where the book says that a good night's rest ends it, and then without that end in its `notes`; where the book does not say, leave it out: no night ends it, and the GM takes it off. On each class that studies or prays in the morning, `spellcasting.recoverMinutes` beside `recover`: the book's time in whole minutes. Where the book gives no time, leave it out; where the time varies, by level or by spell, leave it out too and list the doubt On each length of one rest (a condition's, a spell's, `grantsTempHp`'s) and on a way of exploring's `rest`: `night: "ends"` only where the book says that any night ends it, slept or not, `night: "stays"` only where the book says that a night does not end it, and neither where the book leaves it open; then `text`, the book's words on the end, word for word with its bold and italics. Until dawn is `{ "value": 1, "unit": "dawn" }`, never words. In an adventure too ([conditions](../../../../docs/07-content-packs.md#conditions), What a night does to an effect; [Camp](../../../../docs/07-content-packs.md#exploration-rules-sets), [`spellcasting.recover`](../../../../docs/07-content-packs.md#characters-xp-and-spells-m7-and-m7b)).
5. **Escape and pursuit:** `pursuit`, with `note` for the rule and one entry of `parts` for each procedure the book sets apart (in a dungeon, in the wilderness, on water, running), each under the book's heading, in its words and order. A part whose chance the book sets out as a table names it: that table is a table of the same pack, and the part's `tableId` is its id; keep the table's rows out of `text`. A part that is a heading and a table with no words: list the doubt (the app leaves out a part with no `text`) ([`pursuit`](../../../../docs/07-content-packs.md#encounters-and-fights-rules-sets-stat-blocks-new-kinds-ruled-2026-10-26-the-engine-built-in-m6-no-screen-runs-it-yet)).
6. **The weather's icons:** every row of every weather table names its `icon`, one of 07's nine words, by what the row's own words say. `cold` or `heat` only when the row names no wind, cloud, rain, storm, snow or fog. Give a row no tag only for its icon: players read a tag as an effect ([Seasons and weather](../../../../docs/07-content-packs.md#exploration-rules-sets)).

## A setting's town fields

Build each from the book, in every setting or homebrew that has the rule; the shapes are 07's. Where the book does not say, leave the field out: the app has a default for each ([Between adventures](../../../../docs/07-content-packs.md#exploration-rules-sets), under Settlements).

1. **The parts of the day:** `betweenAdventures.time`, only where the book names them, with the hours it gives. The part that starts at dawn has the id `dawn`, and the one that starts at dusk the id `dusk`, whatever the book calls them: the app takes a room's price at dawn and ends an unpaid room at dusk by these ids.
2. **Paying for a room and changing coins:** `lodging.pay`, each way the book allows; `coinChanging: true` only where the book lets a character change coins.
3. **The town's encounter checks:** one entry of `checks` for the day and one for the night, each with its `parts`, its `chance` and its table in `onHit.tableId`; `onlyWhen: "active"` where the book checks only for characters who are out and about.
4. **A common service:** `sizes`, the settlement sizes the book gives it, in the words the places' `settlement.size` uses; a money changer is `kind: "change"`, its share in `fee`.
5. **A stored place:** in `downtime.storedPlaces`, its `fee`, and `freeAfter` where the book ends the fee after a time, in the book's own unit (a month is `{ "amount": 1, "unit": "month" }`, never 30 days).
6. **A full day of rest:** `betweenAdventures.fullDayRest`, its `heal` (a number or dice) and the book's words in `text`, only where the book gives a full day something a night does not.

## What a town sells

In a setting, a region or an adventure, for each settlement; the shapes are 07's ([locations](../../../../docs/07-content-packs.md#2-locations-ruling-2-ruling-11), [shops](../../../../docs/07-content-packs.md#6-shops-ruling-6)). Where the book does not say, leave the field out.

1. **What each place offers:** `offers` on every place in a settlement that sells, serves for coins or takes guests. A place with none of the three has no `offers`. A price at a place that sells nothing (a ferry, a toll) is a `shops` entry with only `services`.
2. **An inn's quality:** `quality`, the book's grade as `poor`, `common` or `fancy`; two words where the rooms and the food differ. The setting's own rooms and dishes are items with `establishment` and `innList`. An inn whose rooms and prices the book prints has them written on it, and no `quality` unless the book also grades it: each is a line of its merchant's `services`, a room with `innList: "lodging"`, its price for a night and its beds in `sleeps`. Never write such a room as a `downtime.lodgings` entry with a `placeId`: players never read it there.
3. **The town's own prices:** `settlement.prices`, the rule in the book's words in `text` and its sums as whole percentages (half as much again is 150).
4. **A merchant's trades:** one entry of `trades` for each trade the book gives it. `goods` are the setting's own items by `itemRef`; a line has a `price` only where this merchant's differs. With `makes`, write the plain one too. `inStock` only where the book says what is usually there. `specialWork` is the book's line.
5. **What it buys:** `buys` with `kinds`, `items` and `share` where the book limits it; `false` where it buys nothing. Never words alone.
6. **A service:** `price`, `per` and `onItem`; a price with two ends is `{ "from": …, "to": … }`. `special: true` only for a line the book keeps from ordinary customers.
7. **A group:** `group: true` on the entry of a gang, a guild or a society, or on its box where it has no entry.

## A class's powers

**The limit of each power** picked from a list (a class with powers and no slots): `usage` on the spell, read from the power's own entry and from the general rule of its kind. Where the book gives a count, `per` with `times` or `byLevel`; where it gives a limit that is no count ("once per traveller"), or where its words say more than the count, `text` in the book's words, short, with no full stop at its end. With neither the app says "at will", so leave `usage` out only where the book gives no limit, and list each power without one ([`spells[].usage`](../../../../docs/07-content-packs.md#characters-xp-and-spells-m7-and-m7b)).

**A second list of powers** (runes learned beside the class's own): `spellcasting.runesListId` on the class names its spell list, with the book's name for each level in `levelNames`. Write a rune's limit as `usage.text` only: the app reads no count on a rune ([`runesListId`](../../../../docs/07-content-packs.md#characters-xp-and-spells-m7-and-m7b)).

## Before handing back

- Every entry carries its printed page.
- Every table and per-level value compared with the book by script, over every row ([`SKILL.md`](../SKILL.md), §7).
- The text check runs on the merged pack ([`SKILL.md`](../SKILL.md), §7): fix, or keep with a reason, each miss the Pack Creator sends back. The copy check is information only: never reword the book to quiet it.

## Hand back

Your piece, its counts per kind, the pages partly built or skipped (with why), the ids you propose, the doubts asked and the entries built on a suggestion (each with its page), the misprints and the gaps ([`SKILL.md`](../SKILL.md), §5), and the conversion lines.
