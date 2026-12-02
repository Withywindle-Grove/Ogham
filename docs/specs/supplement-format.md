---
status: built and merged to `main` in 80985f5d (2026-12-01; tickets #302–#313, one round of review fixes); docs caught up 2026-12-01 (docs-sync). Ruled at sitting B, 2026-11-30 ("yes"); tickets #302–#313 (A), #314–#321 (B), #322–#329 (C), and #340–#345 filed at sitting C (below). Written by the designer from Francis's `/to-spec` of 2026-11-30. The test seams approved by Francis, 2026-11-30 ("yes"): seam 1 (the pack reader and the checker) and seam 2 (the database tests, for this spec's one migration)
loop: 7, spec A of three (sp-19): A format, checker and adventure shapes; B `docs/specs/supplement-import.md`; C `docs/specs/supplement-switches.md`
rulings: docs/design/rulings/loop7-supplement-packs-2026-11-30.md (sp-1, sp-7, sp-8 to sp-13 for the format, sp-16 all twelve items, sp-19; its "36 pain items mapped" and its two appendices). G-70 (2026-11-02) and l5b-7 for F12. The rulings of the format as built stand: of-1 to of-14, pf-19, plf-4 to plf-11, pt-9, pt-13, ls-4
intents: docs/intents/2026-11-30-supplement-packs.md (accepted 2026-11-30)
mockups: none: data and logic only. Page 56 (december/56-a-supplement-in-a-campaign.html, approved 2026-11-30) is drawn for specs B and C and is read here only for the words a reader must supply (the counts, "Written for <setting>"). F15's players' map has no mockup: its tickets build the data and stop before the screen. F5 to F8 are built to data and the readers only (A-2 A); their screens are page "Adventure shapes and Update all" (`docs/design/mockups/december/58-adventure-shapes-and-update-all.html`, page 58; its ⚑ ruled 2026-12-01, `docs/design/rulings/page-58-adventure-shapes-update-all-2026-12-01.md`; the page itself awaiting approval)
order: first. Specs B and C branch from `main` after this spec's pull request merges. The adventure-shape tickets come last on this branch; if they are still open when the rest is done, they leave the pull request and follow from `main` (ib-1), so B and C are not held
estimate: 10 / 13 / 18 builder turns, low / likely / high, before review rounds (sitting A's "7 to 10 tickets"; 9 expected)
---

# Spec: supplement packs, the format and the checker

Loop 7 of the build loop, spec A. Francis typed `/to-spec` for loop 7 on 30 November, after sitting A ruled sp-1 to sp-23 and approved page 56. This spec gives a supplement one known shape: its parts and their kinds, the setting it was written for, nested groups and pick lists, and the twelve format items of ⚑ 8. It gives the checker a stack, a diff and the checks the Pack Creator now does by hand, and it builds G-70 (one hidden field of an item) with this spec's one migration (spec B has its own, B-1 A). It also takes the adventure shapes the draft's spec D held. Nothing a player or a GM sees changes in this spec except through parts already built; specs B and C put the new shape on screen. Every example is invented; the supplement is "the zine" (`zine-compendium`).

## Problem Statement

**A supplement is one heap of options.** A supplement carries three kinds of content: optional rules, a GM toolkit (creatures, things, tables, advice) and adventure modules. The format has no word for any of them. The Pack Creator files a toolkit article's creatures under an invented option so a GM can turn them off, and a module's rules sit in the same flat list as the zine's own. A GM sees one long list and cannot tell what is a rule and what is a place.

**A list of new classes is all or nothing.** Sixteen new kin-classes can only be one switch, or sixteen options in a row. Rules of one topic cannot sit together, and a "pick one" rule (the setting's casting, or one of the zine's two) is written as a `ruleKey` rival the Pack Creator has to know about.

**A supplement cannot say where it belongs.** `meta.requires` is a hard need; a supplement written for one setting but playable on another has nowhere to say so.

**Twelve things a pack needs to say, it cannot.** An entry cannot be renamed. A patch cannot add a section another pack's entry lacks. A table row cannot hold treasure; a treasure row does not say whether its worth is each or the lot. One skill cannot use another die inside a percentage class. One field of an item cannot be hidden: `gmOnly: ["fields.<label>"]` is accepted and hides nothing. Who wrote a line ends up in player text. A players' map cannot hide its keys. A route cannot open only after a visit, nobody can fly, and a held thing loses the hidden part a treasure row would have kept. An adventure pack written as format 3 is read as format 1.

**The checker sees one file.** The Pack Creator checks a stack (the setting, the zine, an overlay) by copying them together by hand, checks references across packs by eye, has no report of what changed between two builds, and runs the checker from a hand-made copy of the repository. A bad table in one pack blocks every commit. What a field does is learned from the code: 07 gives the shape, not the behaviour.

## Solution

**A pack names its parts** (sp-8). A top-level `parts` list gives each article's worth of content an id, a name, a kind (rules, toolkit or adventure), an optional group, a blurb, notes and a source. Any entry names its part. While a toolkit or adventure part is not allowed in a campaign, its entries are not there, exactly as an entry whose option is off. A pack without `parts` reads as today.

**A pack names its home** (sp-9). `meta.prefers` names the setting the supplement was written for, beside `meta.requires`, which stays a hard need. `prefers` only gives words.

**Rules nest and pick** (sp-10, sp-11). A top-level `groups` list nests two levels at most (a heading, then a rule set). A group may be pick one (one option, the setting's own way first) or pick many (a list of classes or kindreds, each allowed one by one). `extends` and `ruleKey` stay; `category` reads as a group with no id.

**The twelve items, all A** (sp-16). Entry `replaces`; a patch that adds a section; `opensAfter` on a route; a `fly` way and a way's `requires`; `rows[].treasure` and `valueOf`; a skill's own `die`; G-70 built; `meta.credits` and a GM-only `provenance`; map keys as data; a held thing keeping the treasure row's hidden parts. Format 3 is read as format 3.

**The checker grows to fit how packs are built.** `pack:check` runs on any folder from the main checkout, checks a stack of packs together (references across them, their tables, a pinned copy against its source), and `pack:diff` reports what changed between two builds. 07 gets a line per field saying what the app does with it.

## User Stories

1. As the Pack Creator, I want to list a supplement's parts once, each with its kind, so that I stop inventing options to make a toolkit article switchable.
2. As the Pack Creator, I want any entry (an item, a stat block, a table, a class, a spell, a location) to name its part, so that the app knows which article it came from without my moving it out of its array.
3. As the Pack Creator, I want a part to carry a name, a blurb, notes and a source, so that a GM reads what an article holds before allowing it.
4. As a GM, I want a toolkit or adventure part's things to be absent from my campaign while the part is not allowed, so that nothing from an article I have not chosen turns up at the table (sp-12; the switch itself is spec C).
5. As a GM, I want an older pack without parts to behave exactly as today, so that nothing I already use changes.
6. As the Pack Creator, I want an optional rule to name its part too, so that the list groups it under its article.
7. As the Pack Creator, I want to say which setting a supplement was written for, separately from what it strictly needs, so that a GM sees "Written for <setting>" and nothing is blocked.
8. As a GM, I want a supplement that needs nothing to still name its home, so that I know where it fits best.
9. As the Pack Creator, I want to nest groups two levels deep (Magic, then Casting), so that rules of one topic sit together.
10. As the Pack Creator, I want the checker to refuse a third level of nesting, so that a GM never folds three times to reach a switch.
11. As the Pack Creator, I want a pick-one group to be one option whose first choice is the setting's own way, so that "the setting's casting, tiring casting or wild casting" is one row.
12. As the Pack Creator, I want a pick-one that rivals the setting's own option to carry the same `ruleKey`, so that the built rule card shows it (tf-1).
13. As the Pack Creator, I want a pick-many group that names what it lists (classes or kindreds), so that each entry in it can be allowed one by one.
14. As the Pack Creator, I want each class or kindred to name its pick-many group, so that the group knows its members without a second list to keep in step.
15. As a player, I want creation to offer only the classes and kindreds the GM allowed, so that I never build a character with something the table does not use (the reader here; the screens are spec C).
16. As the Pack Creator, I want `category` to keep working as a heading with no id, so that packs written before groups still read.
17. As the Pack Creator, I want `extends` to keep adding choices to one existing option, so that a supplement can widen the setting's rule without a rival.
18. As the Pack Creator, I want to rename an entry and list its old ids in `replaces`, so that a bad id does not stay forever.
19. As the Pack Creator, I want the checker to refuse a `replaces` that names an id still present, or the entry's own id, or an id two entries both claim, so that a rename is never ambiguous.
20. As the Pack Creator, I want a patch to add a section another pack's entry lacks (objects only), with the checker naming each, so that an overlay can place its rule (F3).
21. As the Pack Creator, I want the checker to refuse a patch that would make or pad a list, so that pf-19's rule still holds.
22. As the Pack Creator, I want a table row to hold treasure in the hoard's shape, hidden parts included, so that the curved green dagger travels with its row (F7).
23. As the Pack Creator, I want a treasure row to say whether its worth is each or the lot, the lot by default, so that I stop asking per hoard (F8).
24. As the Pack Creator, I want a held thing to carry the treasure row's hidden parts, so that a guard's keys keep their secret (F1).
25. As a player, I want a hidden part of a row's treasure or of a held thing never to reach my device, so that the GM's secrets stay secret (hard rule 5).
26. As the Pack Creator, I want one skill in a percentage class to roll on its own die, shown as that skill's own chance, so that "2-in-6" stops being words (F11).
27. As the Pack Creator, I want `gmOnly: ["fields.<label>"]` to hide exactly that one field of an item, so that a catalogue shows while where it lies stays hidden (F12, G-70).
28. As a player, I want the other fields of that item to stay visible to me, so that hiding one fact does not hide the whole entry.
29. As the Pack Creator, I want `meta.credits` for the pack and a GM-only `provenance` on any entry, so that who wrote a line never lands in player text (F14).
30. As a GM, I want to see an entry's provenance, so that I know where a line came from.
31. As the Pack Creator, I want a map's keys as data, each marked as seen by players or not, so that I stop drawing a second picture by hand (F15).
32. As a player, I want a key marked GM-only never to reach my device, so that the map shows me only what my character would know.
33. As the Pack Creator, I want a route to open only after a place is visited, so that I stop shaping links to fake it (F5).
34. As the Pack Creator, I want a `fly` way and a way that names who can use it, so that flying is said in the data and the GM's call is shown as words (F6).
35. As the Pack Creator, I want an adventure pack written as format 3 to be read as format 3, so that its parts are not dropped or misread (I5).
36. As the Pack Creator, I want to run `pack:check` on any folder from the main checkout, so that I stop building a copy of the repository by hand (T2).
37. As the Pack Creator, I want `pack:check --stack setting zine overlay`, so that a stack is checked as a campaign would hold it (T4).
38. As the Pack Creator, I want references across a stack checked (a kit naming another pack's item, a patch naming another pack's class), so that I stop checking them by eye (T5).
39. As the Pack Creator, I want a pinned copy checked against the pack it was pinned from, so that the conversion pack does not go stale silently (T7).
40. As the Pack Creator, I want the table tests folded into the stack check, so that one bad table is reported where it lies instead of blocking every commit (T9).
41. As the Pack Creator, I want `pack:diff old new`, so that I see every entry added, removed, renamed and changed between two builds (T3), and a second read can be scoped by it (R5).
42. As the Pack Creator, I want the checker to note a class ability switched by an option (F2), a count with no unit word (F9), an ability roll the app does not read (F10) and a source code `meta.sourceTitles` does not name (F13), so that the built shapes are used, not just allowed.
43. As the Pack Creator, I want the checker to warn on a part no entry names, an entry naming no known part, and a part of kind rules holding things that are not rules, so that the kinds stay honest.
44. As the Pack Creator, I want 07 to say what the app does with each field, so that I stop learning it from the code (R3).
45. As the Pack Creator, I want the converter skill to note the search and shell traps of the PC, so that a check is never silently empty (T10).
46. As Francis, I want every example in the repository invented, so that no game's words or numbers enter it (hard rule 2).
47. As the Pack Creator in loop 8, I want every format item ready before the zine's rebuild, so that the rebuild keeps every id it uses today and uses the new shape once.

## Implementation Decisions

**The pack reader (the library module's pack file reader and its types).**
- `parts` is read into the pack as a list of parts: id, name, kind (`rules`, `toolkit` or `adventure`), optional group, blurb, notes and source. An unknown kind is a note and the part reads as `rules`.
- An entry's `part` is kept on the entry. For a toolkit or adventure part, the entry is gated exactly as an entry whose `option` is off: the existing gate (the one that sets `optionOff` and that `entriesInPlay` reads) learns one more reason, "its part is not allowed". Every reader already behind that gate (creation, Add foe, Add item, the shop, encounter tables, the hand-out) follows without change. What "allowed" is in a campaign is spec C's; this spec gives the gate a function that takes the campaign's allowed parts and treats every part as allowed when none is given, so nothing changes before C.
- A rules part's entries are not gated by the part; its options are what switch.
- `meta.prefers` (a pack id), `meta.credits` (text) are read into the pack's meta. `prefers` never blocks and never resolves anything; the words are spec C's.
- `groups` are read into a tree: id, name, optional `parentId`, optional `mode` (`pickOne` or `pickMany`), and for pick many `of` (`classes` or `races`). Two levels at most. An option, a part or a pick list names its `group`. A class or race names its pick-many group with `group`. `category` with no group reads as a group with no id, as today's topics do (`topicOf`).
- A pick-one group holds exactly one option; its first choice is the setting's own way. The reader supplies the setting's own option's name when the pick-one carries the setting's `ruleKey`, so the screen can say the setting's name (C10). Rival options across packs keep `ruleKey` as built; `extends` keeps adding choices to one existing option.
- A pick-many group's members are read from the entries that name it; the reader gives spec C "the members of group G" and "the entries gated by the campaign's allowed ids". With no allowed ids stored, every member is off (sp-3).
- An adventure part's own options (sp-13) are its rules: options naming an adventure part are listed under it. Their default is on when the part is allowed (sp-4); the reader marks them so.
- Entry `replaces: [old ids]` is read on any entry and kept; the reader gives a map from each old id to its new entry, for spec B. Lookups by id elsewhere are not changed here.
- A patch may set a section that the target entry lacks, objects only (F3). The patch path reader (pf-19's "set creates keys") widens from a key to a section; a list is never made or padded.
- `tables[].rows[].treasure` is read in the hoard's shape, its `gmOnly` parts included (F7); `valueOf` (`each` or `lot`, default `lot`) on a treasure row (F8).
- A held thing (`npcs[].holds`, as built for G-228) carries the treasure row's `gmOnly` parts (F1's rest).
- `classes[].skills` may give a skill its own die in `dice: { "<skill code>": "d6" }`, keyed like `names` (sitting C, A1: kept as built, not `die` on each skill); the skill's chance reader (`skillChance`) uses it and the figure shows as that skill's own chance, in the space it already has (F11).
- `provenance` on any entry is GM-only: the reader files it with the entry's hidden fields, so the database keeps it from players by the split already built.
- `images[].keys: [{ n, x, y, label, players }]` is read; a key with `players: false` is filed with the image entry's hidden fields, the same way (F15), riding the split as built with no second migration (A-3 A); if the split cannot take a key inside an image list without a trigger change, that is a second migration and comes back to Francis. Drawing the keys over the picture is not built here.
- Routes: `opensAfter: <place id>` (F5); a `fly` way and `requires: "<word>"` on a way (F6), read by the routes reader. The words a GM sees are as built (the way's name and its note); a closed route is offered by nothing until the place it names has been visited, the GM included (p58-4); a `fly` way keeps the plain way mark (p58-5); a way's `requires` shows to the GM as "Only for: <word>." in the way's step, never to players (p58-6); a table row's treasure is a Treasure Detail row on the encounter card opening the find sheet, and `valueOf` shows under a thing, GM only (p58-7, p58-8). F5 to F8 are built to data and the readers only; a new screen for them waits for the follow-up page (A-2 A, ruled at sitting B).
- Format 3 is read as format 3 (I5): the reader's known versions widen to 1, 2 and 3; a format 3 file's adventure parts are read by the readers already built for them, and the version note no longer fires.

**G-70: one hidden field of an item (F12), this spec's one migration.**
- `gmOnly: ["fields.<label>"]` on an item hides that one custom field and only that. The database trigger that splits an entry's hidden fields into the GM-only table learns the dotted form; the player's copy keeps every other field.
- One migration, applied to the TEST project first (`npm run db:push:test`, then `npm run test:db`); the push to the main project is Francis's. It drops and renames nothing. Its test runs as a player.
- The reader stops dropping the dotted form with a note (l5b-7's interim), and the checker stops warning on it.

**The checker (`pack:check` and its helpers).**
- Runs on any folder or file from the main checkout, with no copy of the repository, no linked modules and no build config set by hand (T2). Its first line says which checkout it ran from.
- `--stack a b c`: reads the packs in order, applies `requires`, patches and overlays as a campaign would, and checks the result (T4). Cross-pack references in the stack are resolved (T5): a kit, a patch, a `holds`, a spell list or a pick-many naming another pack's entry. A pinned copy is compared with its source pack in the stack (T7). The table tests run on the stack's tables and report the table by pack and id (T9).
- `pack:diff old new` (a new script, the same reader): entries added, removed, renamed (through `replaces`) and changed, by kind and name; with `--stack`, per pack (T3).
- New notes: a part named by no entry; an entry naming no part when the pack has parts; a toolkit or adventure part holding options that are not its own rules; a group deeper than two; a pick-one holding other than one option; a pick-many whose members are not of its `of`; `prefers` naming the pack itself; a `replaces` clash (story 19); a patch adding a section (named, not refused); `valueOf` other than each or lot; a key with no `players`.
- The built shapes are checked as read (F2, F9, F10, F13): a class ability gated by an option, a counted item with no unit word, an ability `roll` in a form the reader does not take, a source code `meta.sourceTitles` does not name.
- The checker never sends a file anywhere and never reads `packs/` itself; the Pack Creator points it at a folder.

**Docs, in the same pull request.** 07: the new fields under their sections (Rules overlay packs; a new "Supplements: parts, groups and pick lists" section beside it; `meta.prefers`, `meta.credits` and entry `replaces` beside `meta.replaces`; F-fields in their kinds' sections), and R3's "What the app does with it" line for each field this spec touches. 04: an entry's `part`; a pack's parts and groups. 11: the G-rows this spec closes marked built (G-70, G-229, G-230, G-231, G-232; G-218's patch half), and new rows for F4, F11 and F14 marked built. The converter skill: the PC's search and shell traps (T10), and the new fields. `docs/testing.md`: the checker's `--stack` and `pack:diff`.

**Scope checks for the builder** (stop and ask):
- Anything a GM or a player would see differently, beyond what the existing screens show from the new data (the Rules tab's grouping, the switches and the pick lists are spec C's).
- A second migration, or a change to a migration already applied.
- A key, a provenance or a treasure part reaching a player's device by any path other than the hidden-fields split.
- F11 needing new space on the creation or Player screens.

**Order inside the spec.** The reader's parts, prefers and groups first (specs B and C read them); the checker's stack and diff next; the twelve items and G-70 after; the adventure shapes (F5, F6, F15, I5) last, free to trail (front matter).

## Testing Decisions

A good test checks what a pack says and what the app then does: a file read, a stack checked, an entry present or absent, a field a player can or cannot read. It never checks internal names or the order of private steps. Each test's purpose is written first as a plain sentence. Every sample pack is invented and lives beside the tests.

**Seam 1: the pack reader and the checker** (pure functions and `pack:check`; prior art: the reader's own tests, the checker's script tests and the fixtures beside them).
- A pack with parts, groups, a pick-one and a pick-many reads into the tree spec C needs; the same pack without `parts` and `groups` reads exactly as today (a snapshot of today's read of an existing fixture stays equal).
- A toolkit part's entries are out of play when the part is not allowed and in play when it is; a rules part's entries never are gated by the part.
- An adventure part's own options default on when the part is allowed.
- `replaces` maps old ids to new; each refusal of story 19 is one test.
- A patch adds a missing section; a patch that would make a list is refused.
- Treasure rows, `valueOf`, a skill's `die`, `provenance`, map keys, `opensAfter`, a `fly` way, format 3: each read and each fault named.
- `pack:check --stack` on three invented packs finds a reference that only resolves across them, a stale pinned copy and a bad table; `pack:diff` on two builds lists added, removed, renamed and changed.
- The checker runs from the checkout on a folder outside it.

**Seam 2: the database tests on the TEST project** (prior art: the hidden-field and pack-hidden database tests).
- As a player, an item with `gmOnly: ["fields.<label>"]` shows every field but that one; as the GM, all of them.
- As a player, an entry's `provenance`, a map key with `players: false` and a treasure row's hidden part are not readable; as the GM, they are.
- The migration applies on the test project before any push to the main one.

Playwright is not needed here. `npm run check` before every commit.

## Out of Scope

- The GM's switches, the pick list's pop-up, the GM's flag and every screen of page 56 (spec C).
- Update carrying characters through `replaces`, the Update preview's names, Update all from a folder, grouped import notes, bundles, the bench account (spec B).
- Drawing map keys over a picture, and any screen for F15 (its own mockup later, sp-16).
- The zine's rebuild (loop 8), and loop 8's pack-creation skill (sp-20).
- The Pack Creator's own scripts outside the repository: T1, T6, T8, R1, R2, R4 and R5 (technical, the Pack Creator's work; R5 uses this spec's `pack:diff`).
- **The later GM toolkit expansion**: what a toolkit part could do beyond being allowed. See the rulings file, "Appendix (a) · The later GM toolkit expansion"; not copied here.
- **The rules the zine carries that the app does not yet run**, with when and how: the rulings file, "Appendix (b)"; not copied here.
- The "one random tome at the start" (sp-6, the magic loop).

## Further Notes

**Pain-list items this spec closes** (the rulings file's 36-item map): F1 (the rest), F2 (checker note), F3, F4 (format), F5, F6, F7, F8, F9 (checker note), F10 (checked as read), F11, F12, F13 (checker note), F14, F15 (data only), T2, T3, T4, T5, T7, T9, T10 (the converter skill's notes), I5, R3: 24 of 36. Spec B closes F4 (Update), I1, I2, I3 (by sp-17), I4, I6. The Pack Creator's scripts carry T1, T6, T8, R1, R2, R4, R5.

**Seams:** two, both existing; approved by Francis on 30 November ("yes").

**Tickets (a guess, 9):** A1 parts, prefers, credits and the part gate; A2 groups, pick one and pick many; A3 entry `replaces` and a patch that adds a section; A4 the checker's stack and diff, runnable from the checkout, the built-shape notes; A5 treasure rows, `valueOf`, a held thing's hidden parts, a skill's `die`, `provenance`; A6 G-70 and its migration; A7 R3 and the converter skill's notes (docs); A8 format 3, `opensAfter`, `fly` and a way's `requires`; A9 map keys as data.

**Sitting B (2026-11-30):**
- A-1 · R3's form. Ruled at sitting B: A, a "What the app does with it" line beside each field in 07, written by hand, section by section; the loop's fields first, then the rest in A7 (driver, technical).
- A-2 · The adventure shapes' visible ends (F5, F6, F7, F8). Ruled at sitting B: A, built to data and the readers only, as F15; their screens wait for the designer's follow-up page "Adventure shapes and Update all" (the next free page in `docs/design/mockups/december/`, not yet drawn; F5 to F8, Update all from a folder and the grouped import notes) ("a").
- A-3 · F15's hidden keys and F14's provenance. Ruled at sitting B: A, they ride on the hidden-fields split already built (no second migration); if the split cannot take a key inside an image list without a trigger change, that is a second migration and comes back to Francis (driver, technical).

**The parts it relies on** (checked in the code, 30 Nov, main e0b5cd75):

| Part | Where it lives |
|---|---|
| The pack file reader, its versions 1 and 2, `ReadPack`, `comparePacks` | `src/modules/library/packFile.ts` |
| The option gate, `optionOff`, `entriesInPlay`, `withAbilitiesInPlay` (plf-11) | `src/modules/library/optionGate.ts` |
| Options, `readOptions`, `topicOf` (today's `category` as a topic) | `src/modules/library/options.ts` |
| `ruleKey` groups, `withExtends` | `src/modules/library/ruleGroups.ts` |
| Patches and the patch path (pf-19, of-14) | `src/modules/library/patches.ts`, `patchPath.ts` |
| `meta.sourceTitles` (G-212) | `src/modules/library/sourceTitles.ts` |
| An ability's roll (G-236) | `src/modules/library/abilityRoll.ts`, `scripts/pack-ability-rolls.mjs` |
| A skill's chance | `src/modules/library/skillChance.ts` |
| A person's held things (G-228) | `src/modules/expedition/personHolds.ts`; checker `holdsRefNotes` in `scripts/pack-ruled-fields.mjs` |
| A count's unit word (G-233) | `src/modules/inventory/hiddenFacts.ts`, `src/app/packHelpers.ts` |
| Routes and ways | `src/modules/library/routes.ts`, `waysOn.ts` |
| Maps and pictures | `src/modules/library/packMaps.ts`, `packPictures.ts` |
| The hidden-fields split (`split_hidden_fields`, the GM-only entry table) | `supabase/migrations/` (latest `import_pack` and the split trigger) |
| G-70's interim note (the dotted form dropped) | `src/modules/library/packFile.ts` |
| The checker, several files as a library | `scripts/check-pack.mjs` and its helpers (`scripts/pack-*.mjs`), fixtures in `scripts/fixtures/` |
| `meta.prefers`, `meta.credits`, `parts`, `groups`, `pickOne`/`pickMany`, entry `replaces`, `provenance`, `opensAfter`, `valueOf`, `rows[].treasure`, `images[].keys`, `--stack`, `pack:diff`, format 3 | not found: new in this spec (expected) |

No part the spec relies on is missing.

## Built: what was ruled during the build

Merged in 80985f5d (2026-12-01). The rulings and technical calls of the build, each with its 09 line (`docs/09-decisions-log.md`); the reader and checker lines themselves are in `docs/07-content-packs.md` ("What the app does with it").

| Subject | What stands | Where |
|---|---|---|
| G-70 (#310) | An item with one hidden field keeps its whole `fields` block in the hidden part; the readable part loses only the hidden labels; a patch on a hidden label is the GM's to read. One migration (`20261130200000_g70_one_hidden_field.sql`), edited once after it ran on TEST only (a one-off; "never edit an applied migration" stands) | 09, 2026-11-30 (two lines) |
| `opensAfter` (#311) | A place counts as visited once anyone in the campaign, any group, has stood there (a visit not undone, in an expedition not undone); once open it stays open; Move on and the players' ways-on read use the one rule | 09, 2026-11-30 |
| `campaign_ways_on` and format 3 (#311, database half) | Migration `20261201100000`: the players' read leaves out a route whose `opensAfter` place nobody has visited; `packs.format_version` accepts 1, 2 and 3, so a format 3 file is stored as 3 and an edit keeps it 3; `readRoute` adds `opensAfter` only when the pack gives one | 09, 2026-11-30 |
| A table opened to players (#308) | `"gmOnly": false` drops each row's whole `treasure`, with a note from `pack:check` and the importer; the GM keeps it by leaving the table the GM's | 09, 2026-11-30 |
| An adventure's own rule with no `on` choice (#304) | Keeps its default when its adventure is switched on, as built; `pack:check` and the preview note it | 09, 2026-11-30 |
| A map key's `x` and `y` (#312) | Percentages of the picture, 0 to 100 from the left and the top, as a pin's are; a key outside is kept and named by the reader (`pack:check` and the preview) | 09, 2026-12-01 |
| Review R1 to R4 | A patch's `change` path starting at `provenance` is left out with a note; `parts` and `groups` are stored in the pack's extra meta as `$parts` and `$groups` (`storedLists.ts`; no migration; a file's meta cannot write them; an export writes them back at the top level), so spec C reads a stored pack's lists; `openRoutes` reads from the places routes wait for to their visits, a page at a time; `pack:check` reads `opensAfter` trimmed, notes another pack's place with `meta.requires`, and leaves the `valueOf` note to the importer | 09, 2026-12-01 |
| Sitting C, A1, A2 | `classes[].skills.dice: { code: die }` kept (not `die` on each skill). An open table (`"gmOnly": false`) drops `provenance` at import with a note: no second migration | 09, 2026-12-01 |

**Sitting C (Francis, 2026-12-01).**
- **B:** 07 says what the code does; each unbuilt promise is a row in `11` (G-241 to G-250), and 07's "What the app does with it" lines were the check. B1: the fight engine is built, no screen runs it; wiring is owed (`08`, Roadmap). B4: a character file holds the character's row only, `grimoire-character` version 1, with no Restore (07, Character files).
- **C (the review's other findings):** tickets filed (#340 part ids by pack and #341 group ids by pack, both spec C; #342 `valueOf` on things and #343 replaces across packs, both spec B; #344 the Expertise step shows a skill's own die, after spec A; #345 Move on re-reads ways, later). Accepted: C4 (a map read without its hidden part, with F15's screen) and C8 (`pack:diff` has no `--json`).
- **Departures from this spec:** the table above (A1's `dice` name is the one that changes a line of this spec; the rest add detail).
