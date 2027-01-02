---
name: pack-creation
description: Make or update a private content pack from a book the owner has, or from the owner's own material, as the Pack Creator. The procedure in order (intake, the audit, the survey and fit check, compare with the earlier build, asking, the build, the checks, the review and its end, the hand-over), who the team is, and the owner's own packs. Use at the start of every pack job.
---

# Pack creation

The procedure for making a pack, in order. **What a pack is** (every field, shape, closed list and content rule) is [07](../../../docs/07-content-packs.md): this skill names it by link and never restates it. **Where this skill and 07 differ, 07 wins.** Every step that names a folder, a drive or a source is in **the private pack runbook** (the notes repository); this file says the step in neutral words and points there. Rulings: [loop 7c](../../../docs/design/rulings/loop7c-pack-creation-skill-2026-12-03.md), [7c-13 and 7c-14](../../../docs/design/rulings/loop8-intent-flags-2026-12-03.md), [7c-15 to 7c-19](../../../docs/design/rulings/491-flags-2026-12-03.md).

Packs are private and never committed; this skill and its tests hold invented examples only ([`CLAUDE.md`](../../../CLAUDE.md), hard rule 2). The repository names a pack only by its neutral alias ([`00-start-here.md`](../../../docs/00-start-here.md), Where things are).

## The team

You are the Pack Creator: you run this procedure, own the ID plan, start the roles, merge their pieces, run the checks and hand over. Each role keeps a short file of its own steps.

| Role | Its file | Writes | Runs | Model |
|---|---|---|---|---|
| Reader | [`roles/reader.md`](roles/reader.md) | The outline, the ID plan, the page map, the read-aloud boxes | First, for any book: started at intake's last step (§1) | Opus, medium |
| Mechanics | [`roles/mechanics.md`](roles/mechanics.md) | Every kind the two rows below don't name: rules, tables, stat blocks, items, treasure, shops, hooks | After the Reader, beside Places and Images | Opus, medium |
| Places | [`roles/places.md`](roles/places.md) | Places, routes and added links, people, factions, rumours, tracks, timeline, pre-mades, an adventure's hooks, in any kind of pack | After the Reader, beside Mechanics and Images | Opus, medium |
| Images | [`roles/images.md`](roles/images.md) | Maps, handouts, art and crops, a VTT file for each square-grid dungeon map, the manifest, the bundle, in any kind of pack | After the Reader, beside Mechanics and Places | Sonnet |
| Reviewer (`pack-reviewer`) | [`roles/reviewer.md`](roles/reviewer.md) | The coverage report, handed back as its message for you to save; it fixes nothing | Last, in a fresh session, each round | Opus, high (its agent file) |
| Conversion | `roles/conversion.md` | After loop 10, not written (7c-1b) | — | — |

Who a job needs follows what the book holds, not the pack's kind: the Reader for any book (a small homebrew from a request has none: you write its small ID plan); Mechanics for rules and the kinds above; Places when the book has places, people or routes; Images when it has maps, handouts, art or read-aloud boxes; the Reviewer always. A setting with a places section gets Places and Images as an adventure does. Start each role as a subagent told to follow its file, with its page range and its part of the ID plan; start Mechanics, Places and Images in one message so they run together. Without subagents, run them one after another yourself, each from its file.

**Models and size** (the driver's token rules, 4 Dec; technical). You, the Pack Creator, run at the model `.claude/README.md` gives you; a role does not inherit it: name the model from the table when you start it. Page reads, text dumps and extraction, and every scripted check (`pack:check`, `pack:diff`, the text check, the scorecard, the bench), run on Sonnet; a plain lookup on Haiku. Judgement stays on the row's model: the ID plan, a doubt's suggestion, a reading the book leaves open. One chunk per worker, under about 150k of context, a fresh worker for each chunk; no worker is resumed. Every worker prompt starts with `Row: <pack>-<stage>` (for example `Row: zine-4`), so `npm run usage:report` can count it. Clear your own seat at about 200k, after a hand-over note.

## 1. Intake

1. **Read the answers file** beside the pack, before anything else and before any question, where the pack has one (an update, a rebuild, a later stage): nothing already answered is asked again. A new pack's file is made at step 3.
2. **Rights.** Only material the owner says they own or may use. A request to share a pack publicly is out of scope: it needs its own IP review.
3. **The source's name.** Ask "What's this source called?", pre-filled from the PDF's title, and slug it (lowercase, dashes; an edition or publisher suffix when two sources clash). The private files carry the slug; the real name lives only in them and in `meta.name`. Every file below sits beside the pack, in the private pack folder; how it gets there: the runbook.

   | File | Name |
   |---|---|
   | The pack | `<source-slug>-<version>.pack.json` |
   | A build candidate | `build/<source-slug>-candidate-<version>.pack.json` |
   | A conversion pack | `conv-<from-slug>-to-<to-slug>-<version>.pack.json` |
   | The answers: a copy of [`answers.md`](answers.md) | `<source-slug>-answers.md` |
   | The audit: a copy of [`audit.md`](audit.md) | `<source-slug>-audit.md` |
   | The gap report: the survey and the fit check (§3) | `<source-slug>-gaps.md` |
   | A coverage report, one per review round (§8) | `<source-slug>-coverage-<version>-r<n>.md` |

4. **The kind**, from three questions: rules or places; stand alone or lean on another pack; add, change or decorate. Answer them from the book's contents pages and the owner's audit if there is one, then pick the kind as [07](../../../docs/07-content-packs.md) sets them. A book that could be more than one (a rules section and a places section can be a setting with an adventure part, or a setting and an adventure) is a shape doubt: suggest one and ask the owner at once (§5). The survey (§3) checks the answer section by section; a change it finds is a shape doubt too.
5. **Format version and `meta`** as 07 sets them: [Pack basics](../../../docs/07-content-packs.md#1-pack-basics-ruling-1-ruling-13) (`meta.id`, `meta.code`, `meta.requires`, `meta.pageOffset`, `meta.changelog`) and [Versions](../../../docs/07-content-packs.md#versions). `meta.id` is the neutral alias, never the slug: propose one and the owner approves it, as any id (§5). The new `meta.id` goes to the driver with the hand-over (§9), and a docs ticket, opened for a new `meta.id` even when there are no rows for 11, adds it to [`00-start-here.md`](../../../docs/00-start-here.md)'s list (and writes the pack's 11 rows, if any). Ask the owner for an adventure's code and the setting packs it goes with; propose a code from the title. `meta.pageOffset` comes from the Reader (step 9).
6. **A rebuild or an update** (7c-7 B). A pack rebuilt after 7c takes a **new** `meta.id` and sits beside the old pack in the same account; the old pack's name is untouched. An update keeps its pack id (lb-7). Inside a rebuilt pack entry ids are kept, a rename going through `replaces` (lb-10's neutral hidden-item ids apply). Packs that need each other move together: a rebuilt supplement's `requires` names the rebuilt setting's new id, and the pins pack between two settings is rebuilt against that new id in the same loop (7c-14; pins: [References between packs](../../../docs/07-content-packs.md#13-references-between-packs-ruling-13)).
7. **Tools.** The Python tools are in [`scripts/`](scripts/) (each prints its usage with `-h`); rendering and cropping use PyMuPDF, pictures Pillow. If either is missing, say what it is and why and **wait for a yes** before installing. Run Python with `py -E` (Windows) or `python3 -E`, never `-I`.
8. **Other sources.** A rulings export from the app: fit-check each ruling, update the homebrew pack its header names, bump its version, list the ruling ids applied in the hand-over. A GM's plain request ("a two-headed goat as a pet"): ask only what matters (the kind of entry, its numbers and rules in the GM's words, the setting it extends, an option gating it, who sees it), write a small homebrew pack named after the request's subject, and check it like any pack (it has no book: §7, 4 sets its gate).
9. **Start the Reader**, for any book, once the kind and `meta.id` are set: a subagent told to follow [`roles/reader.md`](roles/reader.md), with what its "From the Pack Creator" line names. Read the audit (§2) while it runs; the survey (§3) waits for its hand-back, which gives `meta.pageOffset`, the outline's page ranges and the ID plan.

## 2. The audit

The owner's audit of the book is optional and preferred (7c-5 A, 7c-6 A); its template and the guide to writing one are [`audit.md`](audit.md). Read it **in full before the build**, and again **beside each section** as you build it. Where it and your survey disagree, **the audit wins**: build to it and list the difference in the hand-over. With no audit, write your survey in the audit's template and hand it to the owner to correct **before the build**.

## 3. The survey and the fit check

The survey (before any conversion, after the Reader's hand-back): the three questions' answers, checked section by section (§1, step 4); who sees what, entry by entry, from the Reader's ID plan; a chapter map with the Reader's page ranges and a count per kind; the rules that touch the app's systems; anything unusual. Give a section a tag or a stat-block kind only after reading the section, never from its heading alone.

The fit check: each rule and data shape against 07 and the app. Before shaping a field, read its 07 section's **"What the app does with it"** line. It fits (build it); it needs a format extension or an app change (a format doubt: §5); or it is out of scope (leave it out with the reason). Never invent a shape when one in 07 fits. `meta.proposedExtensions` is no longer used (7c-3).

Both go in the gap report (`<source-slug>-gaps.md`, §1), whether or not there is an audit. With no audit, also copy the survey's per-section lines into the audit's template for the owner to correct (§2). The gap report's form, in neutral words where a line could reach the repository:

```
## Survey
- Kind: <the kind>; <rules | places | both>; <stands alone | leans on <pack id>>; <adds | changes | decorates>
- Chapter map: <pp. first–last> | <what is there> | <count per kind>
- Who sees what: <entry or group> | <players | GM | a part of each>
- Rules that touch the app: <the rule> | <the system it touches>
- Unusual: <what>
## Fit check
- <the shape> | fits | <its 07 section>
- <the shape> | gap | <the doubt as sent (§5)>
- <the shape> | left out | <the reason>
## Rows for 11
- <one row per gap, in 11's columns and neutral words (§5)>
## Options audit
- <the option> | <the choice> | <what the book says it changes> | <the pack data that carries it> | <the screens it should change, and what> | <works | partly | broken | unread> | <note>
```

The options-audit rows are the reviewer's ([`roles/reviewer.md`](roles/reviewer.md), step 5), in [the options audit's](../../../docs/plans/options-audit-2026-11-03.md) columns and neutral words. The Pack Creator adds them to this section; the same docs ticket joins them to that file.

## 4. Compare with the earlier build (7c-13)

For a pack that replaces an older pack of the same book. After intake, before the build: read the old pack's change list (`meta.changelog`). As each section is built, compare the two packs entry by entry, by id, a neutral rename matching through `replaces`: `npm run pack:diff -- <old> <new>` ([`docs/testing.md`](../../../docs/testing.md#running-the-checks)). Each difference is a doubt carrying your suggestion, asked as §5 says, and counted (§9). An old pack with no `meta.changelog`: the comparison is the whole input, and the hand-over says the old pack had no change list.

## 5. Asking, not guessing (7c-3 A, 7c-4 A)

| The doubt | What the skill does | Who answers |
|---|---|---|
| It changes a shape, an id, or many entries | Stops that part at once and asks; the rest of the book goes on | The book's owner (Francis); a shape the format can't hold goes to Design |
| A rule the format can't express | One message per gap to Design, with options and a lean; nothing is built for it until ruled; a register row for 11 in your neutral list | Design, then Francis |
| One entry's reading | Builds it with the skill's suggestion, lists it in the role's hand-back with its page, asks in one batch at the section's end | The book's owner |

- Every question carries your suggestion and the page. Send it, and each gap message, through whoever started your session (the driver, when there is one); the owner answers in the session itself when it is theirs. Each question and its answer go into the answers file, in its line form with the doubt's kind ([`answers.md`](answers.md)), as soon as asked and as soon as answered: §9 counts from it.
- A gap message to Design has six parts: what the book does (in neutral words), an invented example, what the pack and the app do today, the options with a lean, the timing (by when a ruling is needed: what in play first meets the rule), and what the lean would **not** cover, counted.
- **A register row for 11** (l8-6 B, loop 8's sitting A): you commit nothing to the repository. Keep each row, written as [11](../../../docs/11-modelling-gaps.md)'s header says, in the gap report's neutral list (§3, `## Rows for 11`); the list goes to the driver with the hand-over (§9), and one docs ticket after the hand-over writes every row. The reviewer's options-audit rows go in the same report, in its own section (§3). The format doubt itself still goes to Design at once (7c-4 A).
- **How to read a book.** The book's words in every field but the pack's own ([Whose words each field holds](../../../docs/07-content-packs.md#whose-words-each-field-holds)). Where the book gives nothing, the pack gives nothing. Two volumes disagree: errata first, then the subject's home volume; a summary page loses to the full entry; a line in the entry's `notes`. Errata and misprints: [07's "Around the table"](../../../docs/07-content-packs.md#whose-words-each-field-holds). A pack that draws on another book keeps to that book's spirit: its own terms, and its silences left silent.
- **Misprints** (#2395). Every role lists each misprint it meets in its hand-back, with its page: what the book prints, what the pack holds, and a suggestion. A reference that points to a wrong page or number is one too. The entry keeps the printed words until the owner answers, also where the suggestion is clear; the rule is [07's "Around the table"](../../../docs/07-content-packs.md#whose-words-each-field-holds). Ask them in the section's batch, each as a `misprint` line in the answers file ([`answers.md`](answers.md)). One with a line that has an answer is not asked again.
- **Nothing the book does not give** (#2410). Never add a rule, an obstacle, a time, a chance, a number or a "once only" that the book does not give, and never infer one from a map or a picture. List each gap in the role's hand-back with its page: what is missing, and what the app does without it. The owner decides, and nothing is built for a gap before the answer. Each answer is a `missing` line in the answers file ([`answers.md`](answers.md)); a gap with an answer there is not asked again.
- **No gender limits** (Francis, 2026-12-30). Never limit or presume the gender of a class, race or kindred: no field for it, no Male names without Female names (nor the other way round), and no "brother" or "he" in a short line of ours. Where a book itself sets such a limit, do not build it, and ask Francis: only he approves one, case by case. The rule: [07, No gender limits](../../../docs/07-content-packs.md#characters-xp-and-spells-m7-and-m7b).

## 6. The build

- **Stages:** a setting is built in stages, a stage is a group of chapters from the Reader's outline, split along chapter breaks, and each stage is a minor version (0.1.0, 0.2.0, …), each ending with the checks (§7); an adventure is built whole, split by page range along chapter breaks.
- **Crops, always** (Francis, 3 Dec): every read-aloud box gets its crop, with the pack's other pictures, as [07's adventure content rules](../../../docs/07-content-packs.md#adventure-packs-content-rules) list them. The Reader plans them, Images renders them, Places lists them on their places. Where a box's text goes: [07](../../../docs/07-content-packs.md#whose-words-each-field-holds).
- **VTT files, a trial** (Francis, 10 Dec; a trial until he approves the method): a dungeon map on a square grid gets a VTT map file beside the pack, its check picture and its side file of doors, where the sealed check passes; otherwise hand back what it said, and no file for that map ([`roles/images.md`](roles/images.md), VTT files). The first map's check picture goes to the owner before the others are made. The pack's level carries a `vtt` block that names the file ([07](../../../docs/07-content-packs.md), A level's map).
- **A class's and a kindred's spread** (fx2-19, fx2-23; [07, the spread](../../../docs/07-content-packs.md)): for every class and kindred, `spread` holds its pages as the book prints them, in rule text blocks in the book's order: the header block first as `lead` blocks (one a labelled line: requirement, hit dice, and the like), then each sub-heading as `h`, each paragraph as `p`, each list as `list`, each table as `table` (or `tableRef` to the pack's own table), a sidebar as `box`, and the pages last as `source`. Text the book gives from a level on ("after reaching level 9") goes in `afterLevel`, one `{ level, text }` a level, and never in `spread` too: the app writes its heading. Write no page breaks: the app makes the pages. The checker's notes on both fields: [`pack-checker.md`](../../../docs/pack-checker.md).
- **A patron's, a background's and a trade's spread** (#1830; [07](../../../docs/07-content-packs.md#json-format-version-2-additions)): the same blocks on every patron and every trait-list entry the book prints an entry for, with no `afterLevel`; the fields the app reads stay beside it, in the same words. A patron's holds nothing of its `cult` or its stat block, no `statLine` and no link to it. `pack:check` refuses a copied sentence, not one told in other words: read each patron's spread against its `cult`. A class's `restrictions` is a list, one of the book's lines each.
- **A rare class, a second class and a lifespan** (#2678, #2679, #2611; [07](../../../docs/07-content-packs.md)): a pair the book only calls rare has the `word` "Rare" or "Occasional" on its `classMaxLevels` entry, and `soft: true` only where the GM must allow it; a kindred of two classes has `twoClasses`, an optional rule for more than one class has `severalClasses`; a lifespan with dice is `usual.lifespan`.
- **Who may learn a language, and a height in words** (#2659, #564; [07](../../../docs/07-content-packs.md)): a language that only some kinds may learn, and they with the GM's leave, has `learnableBy` with `leave: true`; a height, weight or age that the book gives only in words stands in the race's own `height`, `weight` or `age`, with none in `usual`.
- **Two rolls for hit points** (#2636; [07](../../../docs/07-content-packs.md)): a race's ability that lets the character roll each hit die twice and take the better one has `hitPointsTwice: true`.
- **A challenge for a level, an ability that grows, and the option to roll high** (#2641, #2657; [07](../../../docs/07-content-packs.md)): the words of a level's challenge go in `progression[].challenge`; an ability's or a power's new words at a level in its `byLevel[].note`; the optional rule to roll high for a score is `rolls.abilityCheck.pass: "addModifier"` in the option's patch.
- **More than one armour class bonus, and a class that cannot read** (#2583, #2594; [07](../../../docs/07-content-packs.md)): each armour class bonus or penalty the book gives a class, a kindred or a trait is a part of its `acBonus`, a list where there are two or more; a class that cannot read whatever the score has `literacy`, with `toLevel` where the book names the level. An armour class by level goes in `armourClass` or in the level row's `acBonus`, never the same gain in both (#2582).
- **The book's formatting** (#2365; Francis, 28 Dec 2026, "always preserve source formatting and text verbatim"): each bold, italic and underlined word inside a text keeps its mark ([`roles/mechanics.md`](roles/mechanics.md), Cutting entries), in every kind of pack. The text check reads the words alone, so the reviewer compares the marks with the page.
- **What each skill does** (#1838; [07, `skills.notes`](../../../docs/07-content-packs.md)): a class's `skills.notes.<code>` and a rules set's `skills[].notes` hold the book's whole text for the skill. Write blocks where the book sets it out with labels, a list or a table; plain words otherwise.
- **A table that a rule cites** (#2530; Francis, 29 Dec 2026; [07, Rule text set out like the book](../../../docs/07-content-packs.md)): an ability or a spell whose words cite a table carries the whole table straight after them. A table by level is a `table` block with "Level" as its first head, so that the character's own row is bold; a table that is the GM's is a `tableRef`, so that no player's device gets it.
- **A better chance in one situation** (G-85, #2532; [07, `skillTargets`](../../../docs/07-content-packs.md)): a class's, a kindred's or a trait-list entry's target that holds only at times ("5 or more when foraging") goes in its `skillTargets` with `when`, and never into the figure that always holds; a trait's chance that always holds goes there too, as a kindred's (#2662). An ability's own chance that holds in one situation only has that situation in `roll.when` (#2555).
- **Bonuses** (#2597; [07, `bonuses`](../../../docs/07-content-packs.md)): each bonus or penalty the book gives a class, a kindred, a trait or one of their abilities to attack, damage, reactions, loyalty, a score, a save, initiative or surprise is an entry of `bonuses`, with the book's words for its situation in `when`. `scores` always has a `when`; a change of a score that always holds is the kindred's `abilityModifiers`. A save or a loyalty bonus stands in `bonuses` or in the older `saveBonus` or `retainerLoyaltyBonus`, never in both. Reaction, initiative and surprise show since #2599, on the GM's encounter sheets, where `when` stands after the number ("+1 with herons"). Armour class stays in `acBonus`.
- **Attacks of the body and gear by the user** (#2601, #2651, #2643; [07](../../../docs/07-content-packs.md), `attacks`, `handsAllowed`, `disallowedGear`): fists, claws or a breath that a class, a kindred, a trait or an ability gives is an entry of `attacks`, never an item; the hands a weapon takes for one kindred or class go in `handsAllowed`; an optional rule for gear the class does not allow is `disallowedGear`, and then no `byOption` opens the limits.
- **The Scene redesign's needs** (Francis, 21 Dec; [`scene-redesign-pack-2026-12-21.md`](../../../docs/design/rulings/scene-redesign-pack-2026-12-21.md), gaps G-304 to G-312; from the rulings of 22 Dec, G-314 and G-316 to G-318): 07 names every field, so every adventure pack is built with them, without asking. Places: the marks in `gm.text` (`id`, `aloud`, `tap`, `statLine`, `sub` for a row with the small arrow, `asPrinted` for a lead with no mark after it), a treasure's or an item's `tap` on the row that names it, a `list` too, an `id` on a `contents` line for a group that stands apart, `ifMet` on one for a creature met only by chance (#2446), a `picture` where the book prints one in the text, a trap's `row` and `kind`, a door's `locked` or `stuck`, a hidden way's `rows` (#2437), Knowledge in the area's and the region's `gm.sections`, a way's `mode`, a person's `holds`, `playerView.description` and, where the printed name is a secret, `playerView.name`, a table's title for players (`playerView.title` in the text, `playerView.name` on a pack table), a hook's `suits` and `giver`, a hook for each request a person makes (#2418), a rumours table's roll line ([`roles/places.md`](roles/places.md), The new Scene's fields). Mechanics: `rules` and `encounterCheck` at each level with the `encounter` mark, the second table of a place in two regions (`alsoTableRefs`), a treasure stack per kind, a stat block's `playerView.name` where the printed name is a secret, `magicItem.properties`, `rulesFor: "adventuring"` ([`roles/mechanics.md`](roles/mechanics.md), The new Scene's fields); in a setting, a night's rest (`newSpellsOnBadRest`, `spellRisk`, `recoverMinutes`, a condition's `untilGoodRest` and `notesSayEnd`; what a night does to an effect, `night` and `text` on a length of one rest and on `rest`, and the unit `dawn`; the same file, A setting's exploration and encounter fields). Images: `art` per creature or person, named by its `imageId` ([`roles/images.md`](roles/images.md)). A pack is ready for the new Scene when `pack:check` says nothing about these fields that you and the owner have not ruled.
- **The fields added since** (07 names each; build them without asking): what a place's rule does (`hits`), the rules on characters, the words of a creation step (`step`: the methods, Adjust scores, the alignments, a class's or a kindred's own rule on first spells; `choice`, `optionalRule`), a table's row that says to roll twice (`instruction`), the Pack tab's fields, the limit of each of a class's powers (`usage`, with `text`) and its list of runes (`runesListId`), the mark on a rule its book leaves open (`noDefault`), a setting's exploration and encounter fields, a class's roll or language at later levels (`runeRoll`, `languagesAtLevels`), the things a class itself gives at creation (`startingItems`), a list whose results may not come twice (`distinct`, `repeats`), a setting's town fields (`betweenAdventures` with its `fullDayRest`, a service's `sizes` and `fee`, a stored place's `freeAfter`), and what a town sells (a place's `offers` and `quality`, a settlement's `prices`, a merchant's `trades`, `buys` and `services`, a service's `price`, `per` and `onItem`, an inn's room (a service's `innList` and `sleeps`), an item's `establishment` and `innList`, the `group` mark), and the `icon` of each row of a weather table, the book's words on a light (`lightTypes[].rule`), the `oneOf` of a names table, and the first spells by a score (`firstSpellsColumn`) ([`roles/mechanics.md`](roles/mechanics.md)); a settlement's `arrival` picture, a town map's `key`, a level the app draws, a level's two pictures (`gmPicture`, `playersPicture`), where each number stands on a map (`pins`), and the read of a player map ([`roles/images.md`](roles/images.md)); a place's `outdoors` ([`roles/places.md`](roles/places.md)). What a `gmOnly` mark hides: [`roles/mechanics.md`](roles/mechanics.md), Building. The reviewer checks each by name ([`roles/reviewer.md`](roles/reviewer.md), step 4).
- **A new pack field** goes into the skill's role file, the list in [`roles/reviewer.md`](roles/reviewer.md) and the list here together (flagged twice: #1795, #1943).
- **The ID plan is yours:** only you change it. A role proposes an unplanned id in its piece; you accept, rename or merge it and tell the others. Merge the pieces into the pack; the same id from two pieces is a conflict: keep the plan owner's and note the other.
- **Build by script.** Every extraction and every fix is a script; re-running the chain rebuilds the pack. A fix script is named by its topic and date, and a second run gives the same bytes. A data-only fix edits the pack file as bytes and proves that only the intended keys differ (`pack:diff`). A build script that no longer makes the shipped pack says so at its top. A hand edit that can't be avoided goes in `meta.changelog`, so the next rebuild folds it into a script. Paths are constants at a script's top. Never force-delete a folder tree: make a new folder.
- **After a ruling**, re-shape in one scripted pass that the merge calls last, so later stages come out right.
- **A verify step** compares a unit only with entries from its own printed page or the one beside it, never with a match anywhere in the pack.
- **A setting's conversion targets** (7c-14): while you read a setting, write into the answers file's conversion section how it expresses each rules area (one line per area; the list is in [`answers.md`](answers.md)). Nothing is converted: conversion is its own loop after loop 10.
- **A fault seen in passing**, outside the job, is reported, not fixed.
- Book text dumps stay private with the pack (the runbook), never in the repository.

## 7. The checks, in order

What each check does is [`docs/testing.md`](../../../docs/testing.md#running-the-checks) and [`docs/pack-checker.md`](../../../docs/pack-checker.md); a rule a checker enforces is not restated here.

1. `npm run pack:check -- <pack>` (an update: with `--previous <the version before>`, which names each row id the new version lost; a lost id hides a row the GM had shown): nothing left out, no error; explain anything the editor still asks about. A note you and the owner have ruled goes in `checker-accepts.json` (07, "What `pack:check` adds for a setting").
2. The stack check: `npm run pack:check -- --stack <setting> <pack> …`, lowest first.
3. Inside each stage, before the scorecard: every table and per-level value compared with the book **by script, over the whole population**; the text check ([`text_fidelity.py`](scripts/text_fidelity.py)) on the merged pack, each miss sent to the role that owns the entry, fixed or kept with a reason (for places it counts the blocks of `gm.text`, marked and unmarked apart); for an adventure, [`check_adventure.py`](scripts/check_adventure.py), whose count of marked blocks, by kind, goes beside the scorecard: look at each place it lists with book text and no mark; kits and stacks; on the Pack bench, each class's level 1 character (the bench makes one per class) levelled up once by hand, skipped and said in the hand-over for a pack with no classes; the import on the Pack bench ([`docs/testing.md`](../../../docs/testing.md#the-pack-bench-npm-run-benchsetup-npm-run-benchrun)), its preview's counts matching the checker's. The copy check ([`copy_check.py`](scripts/copy_check.py)) is information only.
4. **The scorecard** ([`book_units.py`](scripts/book_units.py) → [`map_units.py`](scripts/map_units.py) → [`score.py`](scripts/score.py), with [`triage_list.py`](scripts/triage_list.py)): a gate, 100% carried and 0 unexplained misses. **A pack with no book** (the owner's own material, a homebrew from a GM's request) has no scorecard: an independent read of it, and every count added up by script, are its gate (F16, 3 Dec, sitting C of #500).
5. The review (§8).

Before you trust an empty result, see "Empty results" below. Before a pack is shared, run the checker from `main`, never the working copy's own commit; what else must pass, and the sharing itself: the runbook.

## 8. The review and when it ends (7c-10 B, 7c-11 A, 7c-12 a)

| A pack is | Its checks, in order | It ends when |
|---|---|---|
| New, or on a new format version | §7, 1 to 4: `pack:check`; the stack check; the checks inside each stage; the scorecard (a gate; §7, 4 for a pack with no book); then independent reviewer rounds | A reviewer round comes back clean; no round limit |
| An update | `pack:diff`; `pack:check --stack`; the checks inside each stage (§7, 3), on the changed entries only; the scorecard on the changed chapters; reviewer rounds on the changed entries only | The same |

Start each round as a new, fresh `pack-reviewer` session; what it reads, and when, is [`roles/reviewer.md`](roles/reviewer.md). Give it the roles' hand-backs and your merge notes, for after its own findings. It writes no file and hands its coverage report back as its message: save it as `<source-slug>-coverage-<version>-r<n>.md` beside the pack (§1; the runbook). Sort its findings by the role that owns the entry and send each role its list; a page-map or ID-plan problem is yours. Fix the root cause too (usually a tool), re-merge, re-check, and start a new round.

## 9. The hand-over

Tell the owner, in a few short lines:
- where the pack, its pictures and the coverage report are (the runbook);
- the counts per kind and the checker's result;
- the open items, each with its page and what to decide (or "nothing open");
- **"Gaps: what the book does not give"** (§5), in one list beside the misprints, each with its page, what is missing, what the app does without it and the owner's answer or "not answered"; or "no gap seen";
- **the counts** (7c-12 h, 7c-13), from the answers file's lines for this job ([`answers.md`](answers.md)): doubts asked; entries built on a suggestion; those the owner overturned; and, for a pack that replaces an older one, the differences the compare raised (or that the old pack had no change list);
- where the audit and your survey differed;
- **the misprints of this job** (§5), in one list, each with its page and the owner's answer or "not answered", or "no misprint seen". For an update too: the ones met in the changed entries, and each older correction of a printed word that has no `misprint` line with an answer (ask it as §5 says);
- the version's lines added to `meta.changelog`; the gap report's rows for 11 and its options-audit rows (§3), and the new `meta.id`, to the driver for the docs ticket (§5); the ruling ids applied, for a rulings export;
- for a bundle: [07 §9](../../../docs/07-content-packs.md#9-images-ruling-9), the folder a bundle is zipped from.

The private pack index and the back-up: the runbook.

## The owner's own packs

For packs the owner writes (7c-12 g; R115 to R117, R132, R133, ruled "c" on 3 Dec):
- Unapproved text is marked as a draft; tables are approved batch by batch.
- One sample before the batches. Every approval is kept in the owner's words with its date. Drafts stay outside the pack's folder until the owner says to put them in. A short or unclear yes is read narrowly, and the reading told back.
- The owner's own files are the owner's to edit; a later mark-up by the owner wins over the built pack.
- The owner's own characters are never adapted, trimmed or renamed into another place: write a new one, and ask before reusing one.
- The packs follow the owner's voice guide; where it is: the runbook.
- After the last batch, the gate for a pack with no book: §7, 4.

## Empty results

A check that comes back empty is evidence only when it could have found something: try it once against a thing you know is there. Traps on the Windows PC that return nothing, or the wrong thing, with no error (and those in [`CLAUDE.md`](../../../CLAUDE.md), Things Claude gets wrong: `python -I`, long heredocs):
- The Grep tool, or plain `rg`, from the repository's root finds nothing in a git-ignored folder: use `rg -uu "<text>" <folder>`, or give the folder itself as the path.
- `npm` in PowerShell is refused under the default policy: `npm.cmd`, `npx.cmd`, or Git Bash.
- `>` or `Out-File` in Windows PowerShell 5.1 writes UTF-16, which `grep` then misses: redirect from Bash.
- `2>&1` in Windows PowerShell 5.1 makes a command that worked read as failed: read `$LASTEXITCODE`.
- `git rev-parse --short A B` fails: one revision per call.
- A Windows path in a `sed` pattern, or a doubled backslash typed into an agent's Bash, matches nothing: replace in Python or Node, or run a saved script.
- A list cut short (`head`, a tool's default limit) is not complete: count first.
