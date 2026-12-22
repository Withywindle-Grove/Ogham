---
status: built, merged 2026-12-03 (PR #412). Written by the designer from Francis's `/to-spec` of 2026-12-01 (loop 7b, all five specs at once; no interview, seams as ruled that day). The test seams, as Francis named them on 2026-12-01: seam 1 (the pack reader: a pack file in, entries and notes out; `pack:check`: a file or stack in, notes out), and seam 2 (the database tests on the TEST project) for this spec's one function change
loop: 7b, spec B of five (lb-9): A `docs/specs/setting-format.md`; B the adventure's format; C `docs/specs/setting-switches.md`; D `docs/specs/update-at-scale.md`; E `docs/specs/place-words.md`
rulings: docs/design/rulings/loop7b-setting-and-adventure-packs-2026-11-30.md (lb-4, lb-5, lb-18 for the words, lb-19 to lb-22, lb-23's A-F rows, lb-24's A-I1, the bundle folder line of "Every survey and audit item mapped"). Loop 7's format as built (`docs/specs/supplement-format.md`: parts, `replaces`, `--stack`, `pack:diff`, the hidden-fields split). K22a (an unidentified item stored as its face), hd-2, rg-1, p2p-1
intents: docs/intents/2026-11-30-setting-and-adventure-packs.md (accepted 2026-11-30)
mockups: none: data and logic only. "Added, not in the book" on a route, a companion on a Location, a rumour or hook given at a place, the timeline and the premades: their screens wait for the designer's follow-up page "Adventure shapes and Update all" (not yet drawn); no ticket here draws one
order: after 7b-E (`place-words`) merges to `main`: an Area here is a place of `type: "area"` in 7b-E's new words and format version. Side by side with 7b-A (they share only 07). Loop 7 spec A is on `main`
estimate: 7 / 9 / 13 builder turns, low / likely / high, before review rounds (sitting A's "5 to 7 tickets"; 6 expected)
---

# Spec: the adventure's format

Loop 7b of the build loop, spec B. It lets the pack format say what an adventure is made of, in the place words the screen uses (lb-18, 7b-E): **Areas** with their mode of play, their arrival place and their knowledge; people who can join the party; links the Pack Creator drew where the book draws none; rumours and hooks given out at one place; and the six survey items for adventures (the timeline and premades kept, an item that starts unidentified by itself, a hoard's printed order, a creature printed twice, a changelog, treasure tied to its item). The reader and `pack:check` carry it all; the app plays none of it yet beyond what is built. Every example is invented.

## Problem Statement

**An adventure's Areas have no shape.** The Pack Creator's adventure is a set of Areas, each played one way (point to point, a dungeon, a settlement), each with a place the party arrives at and the GM's knowledge of it. The format has places nested by `parentId` and nothing that says "this is an Area, played this way, entered here". The adventure pack is the model up to its third Area (lb-6); the rest waits on a shape.

**A person who can join the party is just a person.** A hireling, a retainer or a pet met at a Location reads as anyone else.

**Links the book never drew look like the book's.** Where the book draws no paths the Pack Creator draws them from the maps (lb-5); nothing marks those links, so the GM cannot tell them from the book's.

**A rumour or hook has no place.** The book gives some out in one settlement; the pack can only say "anywhere".

**Six adventure items fall through.** The timeline and the premades are dropped in the build though 07 rules them (A-F1, A-F2). One item may start unidentified in a category whose items do not (A-F4). Nothing says a hoard's list is in the printed order (A-F5). A creature printed on two pages becomes two stat blocks (A-F6). Nothing says what changed between two versions of a pack (A-F7).

**Treasure is tied to items by its words.** A treasure line names its item by words the build matches; a line that matches an item but carries no `itemId` is found by no one (A-I1).

**A bundle's folder is the Pack Creator's guess.** 07 says how the app reads a bundle, not how to lay out the folder it is made from (A-T4).

## Solution

**An Area** (lb-19). A place of `type: "area"` (7b-E's word) may carry `mode` (`"pointToPoint"`, `"dungeon"` or `"settlement"`), `arrivalId` (a Location inside it, where the party arrives) and `knowledge` (the GM's words). A settlement Area writes `mode: "settlement"` and carries its `settlement` block; the checker notes one without the other. Its rules are options in the adventure's part, as loop 7 built. An entrance is a route from one Area's place to another Area's Location, as routes are today. A dungeon Area's levels are its child places, each with its map.

**People who can join** (lb-20). `npcs[].canJoin`: `"hireling"`, `"retainer"` or `"pet"`. A pet is a person entry with its stat block. The Location lists them among its people, as today. Joining is M9's.

**Links added by the Pack Creator** (lb-21). `routes[].added: true`. The checker counts them per Area and lists them, so the Pack Creator can check each with the GM before the pack is finalized.

**Given at one place** (lb-22). `givenAt: <place id>` on a rumour row or an adventure hook; none means anywhere.

**The survey's adventure items** (lb-23). `timeline` and `premades` are read and checked as 07 §10 and §11 rule them, kept in the pack for the loops that play them. `startsUnidentified: true | false` on an item decides over its category. A hoard's list is in the printed order (07 says so). A stat block's `source` may be a list of pages. `meta.changelog: [{ version, date, text }]` says what changed (its place in the Update preview is spec D's).

**Treasure tied to items** (lb-24, A-I1). Every treasure line that names an item carries its `itemId`; the checker warns on a line whose words match an item of the pack or its stack but has none.

**The bundle folder** (A-T4). One convention line in 07 says how to lay out the folder a bundle is zipped from.

## User Stories

1. As the Pack Creator, I want to mark a place as an Area with its mode of play, so that the adventure's shape is in the pack, not in my notes (lb-19).
2. As the Pack Creator, I want an Area's arrival place named by id, so that the app can later put the party there on arrival.
3. As the Pack Creator, I want the checker to note an `arrivalId` that is not a Location inside its Area, so that a slip in the id is found before the GM finds it.
4. As the Pack Creator, I want a settlement Area written with `mode: "settlement"` and its `settlement` block together, and a note when one is missing, so that a town is never half-marked.
5. As the Pack Creator, I want an Area's own knowledge as the GM's words, so that what the GM knows about the whole Area has one home.
6. As the Pack Creator, I want an Area's `mode`, `arrivalId` or `knowledge` on a place that is not an Area noted, so that the fields sit only where they mean something.
7. As the Pack Creator, I want a `mode` outside the three words noted, so that a typo is caught.
8. As the Pack Creator, I want the checker to list each Area's entrances (routes from another Area), so that I see how the Areas connect.
9. As the Pack Creator, I want a dungeon Area's levels as its child places, each with its map, so that a level reads as the book's level map.
10. As the Pack Creator, I want to mark a person as one who can join (hireling, retainer or pet), so that the companions the book offers are in the pack (lb-20).
11. As the Pack Creator, I want a pet without a stat block noted, so that a pet can later fight and be carried as an entry.
12. As the Pack Creator, I want a `canJoin` outside the three words noted, so that a typo is caught.
13. As the Pack Creator, I want to mark a link I drew from the maps as added, so that the GM can tell it from the book's (lb-21).
14. As the Pack Creator, I want the checker to count and list added links per Area, so that I can check each one with the GM before the pack is finalized.
15. As the Pack Creator, I want `added` that is not `true` noted, so that "false" or "yes" never pass as a mark.
16. As the Pack Creator, I want to say a rumour or a hook is given at one place, so that the town that gives it can offer it later (lb-22).
17. As the Pack Creator, I want a `givenAt` naming no place of the pack noted, so that a rumour never points nowhere.
18. As a player, I want a rumour's or hook's place never sent to me with it, so that the GM decides what I learn.
19. As the Pack Creator, I want the timeline's beats and the premades read and checked, not left out as unknown, so that I stop dropping them from the build (A-F1, A-F2).
20. As the Pack Creator, I want a premade's class and items checked against the stack, so that a premade never names a class no attached pack has.
21. As the GM importing the adventure, I want the timeline and premades named in the import notes as kept for a later loop, among the expected notes, so that they do not drown a real problem.
22. As the Pack Creator, I want one item to start unidentified though its category does not (or not, though its category does), so that the book's one odd item reads right (A-F4).
23. As a player, I want an item that starts unidentified to reach me only as its face, exactly as one of an unidentified category does, so that its truth stays hidden.
24. As a player, I want a cursed item to start unidentified whatever its own `startsUnidentified` says, so that a curse is never given away by a pack's slip.
25. As the Pack Creator, I want 07 to say a hoard's list is in the printed order, so that I keep the book's order and no `order` field is needed (A-F5).
26. As the GM, I want a hoard's things in the pack's order on screen, as built, so that the hoard reads as printed.
27. As the Pack Creator, I want one stat block for a creature printed twice, its `source` a list of pages, so that the creature has one home (A-F6).
28. As the GM, I want a stat block whose source is a list to show each page, so that I can find both printings.
29. As the Pack Creator, I want a `meta.changelog` of versions, dates and lines, so that what changed travels with the pack (A-F7).
30. As the Pack Creator, I want a changelog line without a version, a date in another form or no words noted, so that the list stays readable.
31. As the Pack Creator, I want every treasure line naming an item to carry its `itemId`, and a warning on one whose words match an item but has none, so that no item in a hoard is missed (A-I1).
32. As the Pack Creator, I want the warning to look across the stack, so that a setting's item named by an adventure's treasure is found too.
33. As the Pack Creator, I want one 07 line saying how to lay out a bundle's folder, so that every bundle zips the same way (A-T4).
34. As the Pack Creator, I want a pack of the old format version, and a pack without any of these fields, to read as today, so that nothing in use breaks.
35. As the Pack Creator, I want 07 to say, for each new field, what the app does with it today ("kept; read later" where so), so that I know what reaches the table.
36. As the GM, I want a trip along a route into an Area's arrival place to cost no time from any Location, in its Area or another (an obstacle's extra turns still count, and the move's checks still come up), and leaving it to cost the usual time, so that a "0." arrival place works as the book's hub (ar-1, ar-1d to ar-1g, 2 Dec).

## Implementation Decisions

**One reading of an Area (B1; the first ticket after 7b-E).**
- A pure reader, `readArea`, takes a place entry and gives its Area fields (`mode`, `arrivalId`, `knowledge`) or none. It reads a place as an Area only through 7b-E's one function that reads a place's type by the file's format version (7b-E names it); this spec never compares the `type` string itself.
- **One shared rule, one function:** `areaOf(place, places)` gives the Area a place sits in (the nearest Area up its `parentId` chain, itself included). B1 adds it; the arrival check, the entrance list, the added-link count (B2) and `givenAt` (B2) reuse it.
- The checker's notes (`pack:check`, file and `--stack`): a `mode` outside the three words; `mode`, `arrivalId` or `knowledge` on a place that is not an Area; an `arrivalId` that is not a Location inside its Area (by `areaOf`); a settlement Area without its `settlement` block, or an Area with a `settlement` block and another `mode` or none (lb-19's mismatch); `knowledge` that is not words. A list per Area of its entrances: routes whose `to` is in it and whose `from` is in another Area.
- The importer keeps the fields on the place entry as written (a location is the GM's entry, never sent to a player). Nothing in the app reads `mode`, `arrivalId` or `knowledge` yet; 07 says so.
- **The free return** (ar-1, ar-1d to ar-1g, `design/rulings/adventure-arrival-return-2026-12-02.md`): a route whose `to` is some Area's `arrivalId` costs none of its own time, from any Location, in that Area or another (an entrance too); leaving the arrival place costs its way's own time; where no route exists, nothing new is offered. An obstacle on the route still adds its `extraTurns`; the move's checks (a place's check, `alsoWhen`) still come up. An app rule, not pack data: no new field, nothing for the Pack Creator to write. B1 adds it as one pure function beside `areaOf` (a route and the places in; out, whether the route's own time is free and the obstacle's `extraTurns` that still count). It does not use `areaOf` to gate the trip, only to find whether the route's `to` is its Area's `arrivalId`; nothing reads it in this spec. Move on, the database's move of no time (today refused below 1 turn) and any screen are its play (G-251, Out of Scope).
- An Area's own rules stay options naming the adventure's part (loop 7's `adventureRules`), campaign-wide. How an option says which Area it belongs to is not ruled: ⚑ B-2.

**People who can join, added links, given at a place (B2).**
- `npcs[].canJoin` read by the person reader as one of three words. Checker notes: a word outside them; `canJoin: "pet"` with no `statBlockId`. Kept on the GM's entry; nothing reads it until M9.
- `routes[].added` read by `readRoute` into the `Route` it gives. The players' ways-on read never sends it (as it sends no route field beyond the ways). Checker: a value other than `true` noted; a count and a list of added links per Area (the Area of the route's `from`, by `areaOf`), printed so the Pack Creator can take them to the GM (lb-21). "Added, not in the book" on the GM's screen waits for the follow-up page.
- `givenAt` read on a rumour row (`readRumourTable`'s rows) and an adventure hook (`readAdventureHooks`). Checker: a `givenAt` naming no place of the pack. Never sent to a player: a hook's send and a rumour's give carry the text alone, as built; the database tests on the TEST project pin that a sent hook and a given rumour leave `givenAt` out.

**The timeline, premades, changelog and source pages (B3).**
- `timeline` and `premades` become parts the reader knows (`PACK_PARTS` or a reader beside it, as `adventureHooks` is): read and checked, and left out of the library with an import note tagged expected (loop 7 spec B's expected-notes tag), "kept in the pack; the app reads it later". Storing them is the loop that plays them (Out of Scope).
- Checker, as 07 §10 and §11 rule the shapes: a beat's `day` a whole number from 1, its `gm` words; a premade's `classRef` and `itemRefs` resolving across `--stack`, `level` a whole number, `use` one of 07 §11's words.
- `meta.changelog` read into `PackMeta` as `changelog` (and kept in `extra`, so it is stored with the pack, as `prefers` is). Checker: an entry without `version`, a `date` not in the form 2026-12-01, a line without `text`. Spec D shows it.
- **One shared rule, one function:** a `source` that is words or a list of words is read by one function, `sourceWords`, giving the words to show ("p. 12, p. 40"); every place a stat block's source is shown uses it. The checker notes a list holding something that is not words.

**An item that starts unidentified by itself (B4; this spec's one function change).**
- `startsUnidentified: true | false` on an item. `true`: the item starts unidentified whatever its category. `false`: it starts identified though its category is marked `unidentified`. A cursed item (`cursed: true`, or a negative magic bonus) starts unidentified either way: the ruling sets the item over its category only.
- **One shared rule, one function** on each side of the wire: the database's `private.is_masked` (replaced in one migration, no stored data changed) and the app's one reading of "starts unidentified" (today a category check in the character module's play rules) both read the item's own value first, then its category, then the curse. A patch that targets an item by a category marked `unidentified` follows the same function. The migration runs on the TEST project first; its push to the main project is Francis's.
- Whether `startsUnidentified` is always split into the item's hidden part, or follows the item's own `gmOnly` as `cursed` does: ⚑ B-3. Until ruled, the ticket stops before choosing.
- 07's one home for hidden and unidentified items (lb-8, docs-sync) gains the field; until that home exists, it sits beside `appearsAs` with a link.

**Treasure tied to items, the printed order, the bundle folder (B5).**
- The app reads a treasure line's `itemId` as built (the hoard's thing row). The checker warns on a treasure line (a location's `treasure`, a table row's `treasure`) with no `itemId` whose words match an item's name in the pack or across `--stack`, using the name rule `pack:check` already uses for same-name pairs (`sameNameKey`). Whether the app also links such a line to its item by its words at import: ⚑ B-4.
- 07 §2 says a location's `treasure` and `hoards`, and a table row's `treasure`, are in the printed order; no `order` field. A reader test pins that the hoard keeps the pack's order.
- 07 §9 gains the bundle folder line: one folder, the pack file at its top, the pictures under it at the paths each map's `file` names; the folder zipped whole. The Pack Creator's A-T4 notes (private) are read before writing it; a difference is a ⚑ to the driver.

**Docs, in the same pull request.** 07: §1 (`meta.changelog`), §2 (an Area's fields in 7b-E's words, the settlement match, an entrance, a dungeon Area's levels, the printed order, `canJoin` on the people), §3 (`added`, and the GM check before a pack is finalized), §5 (`canJoin`), §7 and §7a (`givenAt`), §9 (the bundle folder), §10 and §11 (read and checked, not stored), §12 (a stat block's `source` as a list), items (`startsUnidentified`), each with its "What the app does with it" line. 04: a place's Area fields (Adventures), a person's `canJoin`. 11: G-rows for the play each field waits for (arrival, companions joining with M9, the timeline and premades as the appendix names). The converter skill: the GM check of added links, the bundle folder. `docs/testing.md`: the checker's new notes.

**Commands and permissions.** No new command, no new permission case. One migration (B4), additive: a function replaced; no stored data rewritten.

**Scope checks for the builder** (stop and ask):
- Any screen: every visible piece waits for the follow-up page.
- Comparing a place's `type` string anywhere instead of 7b-E's function.
- Storing `timeline` or `premades` in the library.
- Choosing between the two answers of ⚑ B-3 or ⚑ B-4.
- A field the rulings do not name (an `order`, a `stub`: lb-23 says neither exists).

## Testing Decisions

A good test gives the reader or the checker a small invented pack and checks what comes out: the entries kept, the notes said. It never checks private helpers. Each test's purpose is written first as a plain sentence. Every pack, place, person and item is invented ("The Sunken Mill", "Ferret named Pell").

**Seam 1: the pack reader and `pack:check`** (prior art: the reader's own tests, the checker's script tests and fixtures, the map keys' and `opensAfter`'s tests of loop 7 spec A).
- An Area in the new format version with each mode reads; its `arrivalId` outside it, a missing settlement block, a `mode` on a Location, each gives its note; an old-version pack reads as today.
- An entrance from another Area is listed; added links are counted per Area.
- The free return (ar-1, ar-1d, ar-1e), on an invented Area "Mirefen" whose arrival place is "0. The Landing": the route from "4. The Drowned Chapel" to The Landing is free; the route from The Landing to "1. The Reed Causeway" is not; the route from "The Ferry Stair" (Area "Saltmarsh Reach") to The Landing is free; a route to The Landing with an obstacle of `extraTurns` 1 is free with 1 extra turn still counted; a route to a Location of an Area without `arrivalId` is not.
- `canJoin` and a pet without stats; `givenAt` naming nothing; `added` as "yes".
- A timeline and premades read with expected notes, a premade's class missing from the stack noted; a changelog's bad date noted; a source list read by `sourceWords`.
- A treasure line matching an item by words with no `itemId` warned, across a stack too; one with its `itemId` silent.
- A hoard's order kept from the pack.

**Seam 2: the database tests on the TEST project** (prior art: the K22 unidentified-face tests, the hidden-field tests).
- An item with `startsUnidentified: true` in a plain category reaches a player as its face only; one with `false` in an unidentified category arrives named; a cursed one with `false` still masked.
- A sent hook and a given rumour carry no `givenAt` to a player.

## Out of Scope

- Any screen (the follow-up page "Adventure shapes and Update all").
- The place words themselves, the format version and the migration of stored place types (7b-E).
- The setting's format (7b-A); the switches (7b-C); the Update preview (7b-D).
- Playing an Area's mode, arriving at its arrival place, playing the free return (Move on's row, a move of no time, the clock and its checks, its mockup: G-251, ar-1g), an Area's rules limited to it (after M8b), joining (M9), the timeline's reminders and the premades at creation (the appendix's loops), storing `timeline` and `premades` in the library.
- The adventure's rebuild (loop 10) and its GM check of added links (lb-21, the Pack Creator's).
- Stub places (lb-23: none exist).

## Further Notes

**Tickets (a guess, 6):** B1 the Area reader, `areaOf`, its checker notes and entrances (after 7b-E); B2 `canJoin`, `added`, `givenAt`; B3 timeline, premades, changelog, `sourceWords`; B4 `startsUnidentified` and its migration (after ⚑ B-3); B5 treasure `itemId` warning, the printed order, the bundle folder line; B6 07's lines and the converter skill's (docs), or folded into each ticket.

**For sitting B (⚑):**
- ⚑ B-1 · An Area's `knowledge` and the built Knowledge. A place already carries Knowledge as `gm.sections` that the GM shares with a group (P4, `placeKnowledge.eye`). Is an Area's `knowledge` (lb-19) **A** a new field of GM words only, never shared, or **B** the Area's own `gm.sections`, shareable as any place's Knowledge? (No lean: lb-19 says "GM text"; B reuses what is built.)
- ⚑ B-2 · How an option says which Area it belongs to. lb-19 says an Area's rules are options in the adventure's part, campaign-wide until M8b. **A** nothing now: the option's words name the Area, a field comes with M8b; **B** an `areaId` on the option, kept as data now and read after M8b.
- ⚑ B-3 · Is `startsUnidentified` hidden data? **A** always split into the item's hidden part, as a patron's `cult` is (a player never reads that an item starts unidentified); **B** as written in the item's `gmOnly`, like `cursed`, with a checker note when it is `true` and not listed. (Hidden data, hard rule 5: Francis's.)
- ⚑ B-4 · Where lb-24's "words match as a fallback with a note" lives. **A** the Pack Creator's build only: the app reads `itemId` alone, as built, and the checker's warning is the note; **B** the importer also links a treasure line without `itemId` to an item whose name matches, with an import note.

**Depends on:** 7b-E's format version and its function reading a place's type (B1, B2); loop 7 spec B's expected-notes tag (B3; if spec B has not merged, the notes are plain and the tag follows from `main`).

**The parts it relies on** (checked in the code, 1 Dec, main 14bd58fe):

| Part | Where it lives |
|---|---|
| The pack file reader, `PACK_PARTS`, `PackMeta`, `ReadPack` | the library module's pack file reader |
| Places as the picker reads them (`PackPlace`, `typeWord`, `parentOf`, `ancestorsOf`) | the expedition module's place tree |
| A place made from a pack (`composePackPlace`, `place.fromPack`) | the expedition module |
| Routes (`readRoute`, `Route`, `routeOpen`) and the players' ways on | the library module; the database's ways-on read |
| Rumour tables (`readRumourTable`, `giveRumour`) | the library module |
| Adventure hooks (`readAdventureHooks`) | the library module; the checker's hooks helper |
| People (`npcs`, the person reader, `holds`) | the library module; the expedition module's person holds |
| A hoard's rows (`hoardRows`, `rowTreasure`), a thing row's `itemId` | the expedition module's hoard |
| An adventure's own rules (`adventureRules`) and parts | the library module's supplement groups and parts |
| Same-name pairs (`sameNameKey`) | the library module's namesakes; the checker's library helper |
| An unidentified item stored as its face (`private.is_masked`, `private.starts_unidentified`) and the play rules' category check | the K22 migration; the character module's play rules |
| `--stack`, `pack:diff` | the checker |
| The expected-notes tag | not found: loop 7 spec B builds it |
| The format version for place words, the function reading a place's type by it | not found: 7b-E builds them |
| `readArea`, `areaOf`, `canJoin`, `added`, `givenAt`, `startsUnidentified`, `meta.changelog`, `sourceWords`, the timeline and premades readers | not found: new in this spec |

**Ruled at sitting C (Francis, 2026-12-03):** F2 kept (a negative `magicBonus` starts the item unidentified, so its AC or attack figure stays hidden until revealed). #375 ⚑ 2: a cursed item in a plain category, patched through its category, follows the item's own hidden state (hidden means hidden); a follow-up ticket, not in #412. #376 ⚑ 1: no fixed folder for a bundle; each map's `file` says where it is. #376 ⚑ 2: the Pack Creator updates the private sync's bundle list after the merge. The source line "From your setting: Fen Rules, p. 12, p. 40" is approved as drawn.

**Ruled at sitting B (Francis, 2026-12-01, "Go with your leans"):** B-1 B (an Area's knowledge is its own `gm.sections`, shareable as any place's Knowledge). B-2 A (no field now; the option's words name the Area; a field comes with M8b). B-3 A (`startsUnidentified` always goes to the item's hidden part). B-4 A (the app reads `itemId` alone; the words match lives in the Pack Creator's build, the checker's warning is the note). Tickets: `sourceWords` on existing screens is a word change approved from the real screen at sitting C (T-1); the driver passes the Pack Creator's bundle-folder notes in the builder's brief (T-2); tickets 03 to 05 may start before 7b-E merges (T-3).
