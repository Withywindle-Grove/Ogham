---
status: tickets filed (#1749 to #1776, sub-issues of #1735), none built (written 2026-12-22 by /to-spec)
loop: one private setting pack from three books; it comes after the new Scene in priority
list: the settled list with its pages is private (grimoire-notes scratch/setting-packs/LIST.md; Francis, 2026-12-22); this spec names no page
rulings: fwc-1 one pack for all three books; fwc-2 what is left out; fwc-3 which player tables open; fwc-4 the new id, no `replaces`; fwc-5 the same checks as the last packs (Implementation Decisions); bk-1 (book text word for word, for every place); docs/design/rulings/scene-redesign-pack-2026-12-21.md (srp-1 to srp-11)
gaps: G-313 (rumours and hooks from a setting pack: open, not decided here)
mockups: none: data and logic only
migrations: none
order: no build and no PC work starts from this spec until the coordinator gives it a place after the Scene work. FW1 to FW4 need nothing else. Francis's look at the finished pack (FW8) needs the Scene build on `main`
estimate: the private build is not estimated (each group is still to be read in full); FW9 and FW10 are 1 / 2 / 3 builder turns, low / likely / high
---

# Spec: the fae woodland setting, whole, in one pack

One new private setting pack, `fae-woodland-complete`, holds the setting's three books: the player volume, the creature volume and the GM volume. The two old packs (`fae-woodland`, `fae-woodland-region`) stay as they are. The pack is private and never committed. The repository gets the neutral id, one fix in the list of places, and rows in 11. Every example here is invented.

**In plain words, for Francis:**
1. You get one new pack with all three books. Your two old packs and the campaigns on them do not change.
2. Nearly all the words come from the old packs. The new work is their shape: the book text of 855 places, the class and kindred pages, the creature pictures, the maps, and the starter adventure.
3. Players read the player volume, without combat stats. Everything from the other two books is the GM's.
4. The pack is built group by group and checked the same way as your last packs. You look at it in the app once, when it is finished.
5. Two things wait for the app. Rumours and hooks cannot be given to players from a setting pack yet. The 16 uncommon spells can be read by the GM, but not cast, because the app cannot hide a spell from players yet.
6. The pack is complete and usable without those two.

## Problem Statement

**The setting is in two packs, and neither is ready for the new Scene.** The region pack keeps the book text of its 855 places in the GM's notes. The new Scene does not import a pack's notes (PF8, srp-11). A GM who imports the old region pack into the new Scene sees places with no text.

**Parts of the books are missing.** Neither old pack has the starter adventure, 11 of the 12 town maps, the lore maps, the players' map, the player volume's gazetteer, the page on reading a hex, or the pronunciation guide.

**Parts have an old shape.** Classes and kindreds have no book pages. Stat blocks have no kinds and no pictures. Magic items are one block of words, so the GM cannot show one property at a time. The old rules pack has no level-up rules and no parts.

**Players see less than the book gives them.** In the old pack, 38 of the player volume's 107 tables are the GM's only. Francis opened 36 of them.

## Solution

| # | Row | What is built | Where | Waits for |
|---|---|---|---|---|
| FW1 | Intake | The answers file, the ID plan, the parts and groups, and the scripts that carry the old packs' words over | PC | the coordinator's go |
| FW2 | The player volume | Characters, classes, kindreds, magic, gear, adventuring, appendices | PC | FW1 |
| FW3 | The creature volume | Stat blocks with kinds and pictures, their small tables, monster rumours, encounter tables | PC | FW1 |
| FW4 | The GM volume's rules | Lore, factions, running a campaign, exploring, treasure, magic items, uncommon spells, pronunciation | PC | FW1 |
| FW5 | One region first | One region with its hexes, places, people and at least one settlement, in the new shape | PC | FW2 to FW4 |
| FW6 | The other regions | The ten other regions and the rest of the settlements | PC | FW5, with its checks clean |
| FW7 | The starter adventure and the rumours | The adventure as a part of its own; the rumour tables and the hooks | PC | FW5; the end of the book's hexes in FW6 for links |
| FW8 | Whole-pack checks and review | Every check on the whole pack, reviewer rounds, the hand-over | PC | FW2 to FW7; the Scene build on `main` for Francis's look |
| FW9 | A switched-off part's places | The lists of places leave out the places of a part the campaign does not allow | cloud | nothing |
| FW10 | The docs | The id in 00, rows in 11 | cloud | FW8 |

FW6 is more than one ticket: `/to-tickets` cuts it by region, one fresh worker for each piece.

## User Stories

1. As a GM, I want one pack to hold the whole setting, so that I attach one thing to a campaign.
2. As a GM, I want my old packs left alone, so that a running campaign does not change.
3. As a GM, I want the new pack never to act as an update of an old one, so that no import changes what I have.
4. As a player, I want each class's and kindred's own pages as printed, so that I choose from the book's words.
5. As a player, I want the text of later levels on those pages, so that I see where a class goes.
6. As a player, I want the level-up rules, so that the app takes me through a new level by the book.
7. As a player, I want the player volume's tables open to me, so that I can read what the book gives me.
8. As a GM, I want the two reaction tables kept from players, so that a stranger's mood stays a surprise.
9. As a player, I want the gazetteer and the players' map, so that I know what my character knows.
10. As a player, I want the spells of each kind of magic with their lists, so that I can pick and cast them.
11. As a player, I want the priced gear with its costs and weights, so that I can shop.
12. As a player, I want the Adventure tile to open the book's adventuring chapter, so that I find the rules there.
13. As a player, I want the calendar and its signs, so that the date means something.
14. As a GM, I want each optional rule in the group the book puts it in, so that I switch rules on by topic.
15. As a GM, I want an optional rule that the app does not apply to say so, so that I know to run it by hand.
16. As a GM, I want every creature's stat block with its kinds, so that a rule about a kind finds it.
17. As a GM, I want each creature's picture on its sheet, so that I can show it to the players.
18. As a GM, I want each creature's own small tables linked from its stat block, so that I find its lair and its habits.
19. As a GM, I want ready-made adventurers, everyday folk and animals, so that I can fill a scene quickly.
20. As a GM, I want the encounter tables once, so that I never wonder which copy is right.
21. As a GM, I want each region as a place of its own with its Knowledge and Rules, so that the Region sheets have the book's words.
22. As a GM, I want each region's encounter check at the region, so that the narrowest check wins.
23. As a GM, I want each hex to hold the book's words in the book's set-out, so that I read it as I read the page.
24. As a GM, I want each row that I may reveal to carry its own eye, so that I show one thing at a time.
25. As a GM, I want a box about a fight, a person, an item or a rule to act on one tap, so that I do not search.
26. As a GM, I want each hex's small map and terrain, so that I see where the party is.
27. As a GM, I want the page on reading a hex, so that I understand the format.
28. As a GM, I want each settlement with its map, buildings, people and shops, so that I can run a visit.
29. As a GM, I want each person linked to a stat block where the book gives one, so that a fight can start.
30. As a GM, I want each person's gear as separate stacks, so that I can give one thing.
31. As a GM, I want the GM's map kept apart from the players' map, so that I never share a secret by mistake.
32. As a GM, I want a magic item's name and properties as rows, so that I show each when it is learned.
33. As a player, I want no id, file name, part name or picture title to tell me a secret, so that a find stays a find.
34. As a GM, I want the factions, their leaders and their relationships to read, so that I can play them.
35. As a GM, I want the lore maps beside their lore, so that roads and lines make sense.
36. As a GM, I want the uncommon spells to read, so that I know what waits at a place.
37. As a player, I never want to see an uncommon spell before I find it, so that the find is real.
38. As a GM, I want the starter adventure as a part with its own switch, so that it stays out of a campaign that does not use it.
39. As a GM, I want a switched-off adventure's places out of my list of places, so that I pick only from what is in play.
40. As a GM, I want the starter adventure's areas, maps, treasure and hooks as the book gives them, so that I can start a first evening from it.
41. As a GM, I want every rumour table kept with each rumour's truth, so that I can read one aloud until the app can give it.
42. As a player, I never want to receive a rumour's truth, so that I learn it in play.
43. As a GM, I want the pronunciation guide, so that I can say the names.
44. As the Pack Creator, I want one region built and checked before the others, so that a wrong shape is fixed once.
45. As Francis, I want shape doubts at once and reading doubts in a batch for each group, so that I answer quickly.
46. As Francis, I want each difference from the old packs listed, so that no hand fix is lost.
47. As the Pack Creator, I want the old packs' words carried by script, so that 855 places are not typed again.
48. As the Pack Creator, I want each page read in full when its group is built, so that a carried word is still checked against the book.
49. As Design, I want each rule the app cannot play as a row in 11, so that the register stays the one list.

## Implementation Decisions

### What Francis settled (2026-12-22)

- **fwc-1, one pack.** All three books go in one pack of kind `setting`. This replaces the plan of three packs.
- **fwc-2, left out.** The introductions, worked examples of play, credits, indexes and repeated tables of all three books. The pages are in the private list.
- **fwc-3, who sees what.** The player volume is open to players, except its stat blocks. Of its 107 tables, 69 are open in the old pack and 36 more open now. Two stay the GM's: encounter reactions and hiring reactions. All of the creature and GM volumes is the GM's.
- **fwc-4, the id.** `fae-woodland-complete`. `meta.replaces` names neither old pack: that would make the import an update of one.
- **fwc-5, the checks.** The same checks as the last packs, with no extra look at one region first (Francis, on a card).

### The whole pack

- **Format version 4.** The pack holds places, and 07 asks version 4 of every new pack with places (07, Versions). The fields of the new Scene are the same in version 4.
- **Entry ids.** An entry keeps its old id when the id gives no secret away and does not clash. A magic, hidden or cursed item gets a neutral id (lb-10). A changed id goes in the entry's own `replaces`. The ID plan is the first thing built, because every later group links to it.
- **The old packs' words are a source, not proof.** Scripts carry the words over. Each page is still read in full against the book when its group is built. A difference from an old pack is listed as a doubt (7c-13).
- **Nothing hidden rests on a name.** Players may read the names of parts, groups and optional rules, so none of them gives a secret away. A GM reference panel is open to players unless it says `"gmOnly": true` (7c-18), so every panel from the creature and GM volumes says so.
- **Stacking.** The pack stands alone: `meta.requires` is empty. It is not meant to be attached beside either old pack. The conversion pack to `classic-advanced` names the old rules pack, so it does not work with this one. A new conversion pack is a job of its own.

### Parts and groups

- **Groups** follow each book's own chapters.
- **Player volume chapters** are `rules` parts.
- **The bestiary, the GM volume's material and the setting's own places** are `toolkit` parts with `startsOn: true`. This is the answer to "which part does a hex belong to". Places link to creatures and treasure, and the checker notes a core entry that names a toolkit entry, so places and creatures sit in the same kind of part.
- **An option never sits in a toolkit part** (07). The GM volume's 10 optional rules sit in a `rules` part of the same group.
- **The starter adventure** is an `adventure` part. It starts off.

### FW2: the player volume

- Every class, kindred and kindred-class has `spread` and `afterLevel` (07, a class's and a kindred's spread).
- The rules set has `levelUp`.
- The adventuring chapter has `rulesFor: "adventuring"`. The gear chapter has `rulesFor: "gear"`.
- The 15 stat blocks of this book have `kinds`.
- The 36 opened tables say `"gmOnly": false`. The two reaction tables do not.
- The gazetteer is a panel that players can read. The players' map: "Maps and pictures", below.
- **To check on the Pack bench:** two kinds of caster have no spell slots. The code reads as if they get no Magic tab; nobody has run it. If the bench shows the fault, it becomes a row in 11 and the build goes on.

### FW3: the creature volume

- Every stat block has `kinds`, taken from the book's own list by type. That list itself is a repeated table and is left out.
- A creature's picture is an image of type `art`, `revealable`, with its `alt`, named by the stat block's `imageId` (PF6). The import drops art that is not `revealable`. The GM still decides when to show it.
- Each creature's small tables are linked from its stat block's `tables` (G-129).
- The monster rumour tables have the `world.rumours` use, so the database keeps them the GM's.
- The encounter tables are printed in two books. They go in once, from the creature volume, as the old pack rules it (09b, 2026-11-03).

### FW4: the GM volume's rules

- **Factions** are written twice, on purpose: as `factions` entries for the day the app reads them (G-286), and as GM panels in the book's words, which the GM can read today.
- **Lore that the app cannot act on** (ley lines, shrines, fairy roads, seasonal changes: G-153, G-156, G-159, G-160) is book text in GM panels and at its places. No new field is made up for it.
- **Magic items** have `properties`, one row each (PF5).
- **Uncommon spells** are words in a GM panel. They are **not** entries in `spells`: players read every entry there, and the ruling of 2026-11-05 (us-1) keeps them out until the app can hide one. Their finished entries wait in a private side file, outside the pack.
- **The pronunciation guide and the page on reading a hex** are GM panels.

### FW5 and FW6: the places

- **The tree.** The setting is the top place, a `region`. The 11 regions are `region` places under it. A hex is a `location` with its `hex` key and `terrain`, as 07 and `place-words` have it. The places in a hex sit under that hex. A settlement is an `area` with `"mode": "settlement"` and its `settlement` block; its buildings sit under it. If the first region shows that the new Scene cannot walk this tree, that is a shape doubt: the build stops there and asks.
- **Book text.** Each place's words are in `gm.text`, whole, in the book's order and set-out (bk-1), with the marks of PF1: `id`, `aloud`, `tap`, `statLine`, and the source line last. Nothing is left only in `gm.notes`, `secrets` or `hiddenUntilSearched`, because the new Scene imports none of it.
- **A row gets an `id` only when the GM may show it whole.** A row that mixes plain and secret words stays whole, and the GM decides when to show it (Francis's ruling for the keep pack, 2026-12-22).
- **Region sheets.** A region's Knowledge is its `gm.sections`. Its rules are its `rules`, with `encounter: true` on the encounter rule, and its `encounterCheck` sits at the level where the book sets it (PF2).
- **People.** Each is one entry, linked to a stat block where the book gives one (220 of 250 have no link today). What a person carries is in `holds`, one line per kind (PF4). A being is never both a person and a `contents` entry.
- **Shops** keep their stock and prices and take their building's place.
- **The first region** has a settlement, a danger box, a shop, a person with gear, a hidden thing and a magic item. The Pack Creator picks it. It goes through the group's checks and one reviewer round before FW6 starts. Francis is not asked to look at it (fwc-5).

### FW7: the starter adventure, the rumours and the hooks

- The adventure's 13 areas, 2 maps, creatures, treasure and 3 hooks all name the adventure's part. Its dungeon is an `area` with `"mode": "dungeon"` and an arrival place.
- The 13 rumour tables and the 3 hooks are built in full, in 07's shape, with `truth`, `givenAt`, `giver` and `suits`. They stay the GM's.
- **Open, G-313.** The app gives rumours and hooks to players only from a pack of kind `adventure`: `loadCalls` (`src/modules/library/callsToAdventure.ts`) and the database function `give_rumour`. A change needs a design ruling and a migration. This spec does not decide it. Until then the GM reads a rumour from its table and says it aloud. When the app changes, the pack needs no rebuild for it, unless the ruling changes the shape.

### Maps and pictures

- The import reads only images of type `map`, and `art` that a stat block or a person names. So every map here is of type `map`: the 6 lore maps, the 12 town maps, the 2 adventure maps, the small map on each hex page, the players' map and the GM's map.
- **One place has one map.** The app takes the first map tied to a place, and a place without one takes the map of the nearest place above it. So the players' map is tied to the top place, and the GM's map to each of the 11 regions. The two are never tied to one place.
- A map that shows a secret is `gm`. Before a map is marked `revealable`, someone looks at it for hidden places. The keep pack's players' map showed hidden passages.
- The lore maps have no place of their own. If a map tied to nothing cannot be opened in the app, that is a gap for 11, not a reason to tie it to a wrong place.
- **Size.** The bundle has about 320 pictures. That number is an estimate from the list, not a count. The hand-over names the count and the total size, and the storage free on the main project, before anyone imports the bundle there. Anything that raises the monthly cost is Francis's to decide.

### FW9: a switched-off part's places (the one app change)

07 says that the entries of a part a campaign does not allow "are not there". The lists of places do not follow it: `loadPackPlaces` (`src/modules/expedition/placePlay.ts`) reads every location of every attached pack and reads no part.

- A list to pick a place from leaves out the places of a part that is not allowed, with the same rule every other list uses (`partOff`).
- A place the campaign has already made stays, with its words. The party can stand in it and leave it.
- A place that names no part is always there.
- When the GM switches a part, the kept list is read again.
- **Every reader of the list:** `PlacePicker`, `TravelCard`, `SceneTime`, `PlaceCard`, `GmPlacePage`, `GmTownParts` (all in `src/app`). The ticket says for each whether it picks (filtered) or looks up a place in play (not filtered).
- No migration and no new screen: rows are missing from a list, as in every other gated list.

### FW10: the docs

- `docs/00-start-here.md` gains the id `fae-woodland-complete`.
- `docs/11-modelling-gaps.md`: the pack's id joins "Seen in" on each row it meets, and each new gap gets a row in neutral words.

## Testing Decisions

- **A good check** looks at what the pack holds and what a GM or a player sees, never at how a script made it.
- **The seam for the pack is the one the last packs used** (fwc-5): the pack checker and the import. No new seam and no test in the repository, because the pack is private.
- **For each group**, in the skill's order: `pack:check`; every table and number compared with the book by script; the text check, places included; the group's checks on the Pack bench.
- **For the whole pack** (FW8): `pack:check` run from `main`; the import on the Pack bench, its counts equal to the checker's; the scorecard at 100% with no unexplained miss; then fresh reviewer rounds until one is clean.
- **Checks this pack adds**, because the checker does not make them for a setting:
  - The note "Not ready for the new Scene" is for adventure packs only. A script lists every place with no marked block in `gm.text`, and every place with words in `gm.notes` that are not in `gm.text`. The second list must be empty.
  - A script lists everything a player can read: every open table, panel, class, item name, spell, option, part and group name. The list is compared with fwc-3. The two reaction tables, all rumour tables, all stat blocks and all uncommon spells must be absent.
  - The old packs' entries are counted against the new pack's, by kind. Each one that is missing has a reason.
- **By eye:** Francis looks at a new campaign on the whole pack, once, in the new Scene (FW8).
- **FW9** has tests beside the existing ones for the list of places (`src/modules/expedition/packPlacesPerPerson.test.ts`): a place of a switched-off part is not listed; it is listed when the part is on; a place with no part is always listed; a place already in play is still found when its part is off.

## Out of Scope

- Giving rumours and hooks to players from a setting pack (G-313: Design first).
- Hiding a spell from players, and casting the uncommon spells.
- A screen for factions, ley lines, shrines, fairy roads or a tappable hex map.
- Any change to the two old packs, or moving a campaign from them.
- A conversion pack for the new id.
- Making the app apply the 20 optional rules of the player volume that the GM runs by hand today.
- Anything on Francis's list of what is left out (fwc-2).

## Further Notes

- **Watch:** nobody should import the old region pack into the new Scene. Its places would show no text. This pack is the answer to that.
- **Counts** come from the old packs and a trial merge of the two, which passed `pack:check` with 3,010 entries. That trial did not run the import, the app, or the new Scene's checks. The first import on the Pack bench will show if the pack's size is a problem.
- **Answers to carry over:** the build session copies Francis's three answers into the pack's private answers file at FW1. They are in the notes today, not in that file.
- **What Francis checks:** the shape doubts as they come, the batch of reading doubts for each group, and the finished pack at the hand-over.
