---
status: sitting B done, ready for tickets (questions answered 2026-12-21 and 22; written 2026-12-21 by `/to-spec`, typed by Francis 23:18 UTC)
loop: the Scene build (loop 2 of 3 in Francis's order of 2026-12-21: pack format, Scene build, pack updates)
rulings: `docs/design/rulings/scene-redesign-pack-2026-12-21.md` (srp-1 to srp-11); the sitting's items GM 1-113 and player P1-P62 (private notes repository, `scratch/scene-sitting/DESIGN.md`), restated here in full; pfs-2; scn-1 to scn-11 (the questions at the end)
intent: docs/intents/2026-12-21-scene-build.md
mockups: `docs/design/mockups/december/97-scene-sitting-a.html` (pictures, one frame for each screen and state) and `97-scene-wireframe.html` (the approved wireframe, tappable). Approved by Francis 2026-12-21 20:52 UTC (GM and player, tablet); phone (97-H, 97-Q) by Claude the same day. Added later and approved by Francis: the Exploration switch (97-G46, 97-G47; 2026-12-21 23:44 UTC) and the timers (97-G48 to 97-G52, 97-P24 to 97-P30; 2026-12-22 02:05 UTC); their phone frames (97-H11 to 97-H14, 97-Q11 to 97-Q13) by Claude, 2026-12-22.
migrations: nine, M1 to M9 below. Each is built and tested on the PC (Home One).
order: starts after the pack format loop is on `main` (PR 1570). M1 starts after #1193 is on `main`. Rows that change `src/app/SceneTime.tsx` start after the Scene advance loop is on `main`.
go-live: together with the rebuilt packs (Francis, 2026-12-21 21:02 UTC). No fallback for an old pack.
tickets: (from /to-tickets)
---

# Spec: the new Scene (GM, player, phone)

The GM reads the book's own words on one card and taps them to act. A few large tiles hold everything else. Players see only what the GM has shown, and they can vote, suggest a move and follow their quests. The phone holds the same Scene in one column. Every example is invented (hard rule 2). Frame ids start with 97: G is the GM's tablet, P the player's tablet, U the upright tablet, H the GM's phone, Q the player's phone.

**In plain words, for Francis:**
1. This builds the wireframe you approved. Nothing in it is redesigned here.
2. The database gets nine new pieces: what you have shown, pictures, votes, timers, suggestions, rest for the whole party, put-away notices and hooks, the Region switches, and giving part of a stack.
3. Players' devices never receive a row, a picture, a rumour's true or false mark, or a vote that you have not let them see.
4. Rolling time back undoes whole moves. If the last move was six turns, you roll back six turns, not two.
5. No question is left. Your answers are at the end ("Questions for sitting B").
6. It is the largest loop so far: about 22 tickets. It does not go live until the packs are rebuilt.

## Problem Statement

At the table on 20 December the Scene asked for too much reading and too many taps. The GM read a rewritten version of the book instead of the book. Encounters, light, weather, moving on and resting sat in different places and worked in different ways. Giving an item looked different on each screen. Players had a long page with little to do on it. They had no way to vote, to suggest a rest or a way on, or to follow their quests. On point-to-point maps the app counted every place as a dungeon, so its light warnings, rests and distances were wrong outdoors.

## Solution

| # | Row | What changes | Frames |
|---|---|---|---|
| SB1 | Way of exploring | The app always knows Dungeon, Wilderness or Waterborne: from the pack, unless the GM overrides it, or from the GM's switch. Travelling in darkness goes. | 97-G46, 97-G47 (the switch); the rest: data and logic only |
| SB2 | The frame | Header, time diagram, ⋯ menu, tiles, notices, upright and phone layouts, the plain ✕. | 97-G1, 97-G2, 97-G39, 97-G40, 97-U1, 97-H1, 97-H2, 97-H9, 97-H10; Start expedition's sheet: 97-G53 to 97-G55, 97-H15 to 97-H17 |
| SB3 | The place card | The book's words, rows with eyes, boxes and tables. | 97-G1, 97-H2; the trap card: **held** for the trap design session |
| SB4 | What a box opens | Creature, person and item sheets, magic item rows, a shown picture, "Who slipped?", a table's rows. | 97-G29 to 97-G34 |
| SB5 | Finding a place | Breadcrumb, Areas, Locations, reading ahead, the map pop-up. | 97-G35 to 97-G38, 97-H8 |
| SB6 | Caller, Weather, Light | Three tiles and their sheets. | 97-G5 to 97-G10, 97-H5, 97-H7 |
| SB7 | Encounter | The sheet, the run, the panel, Resolve. | 97-G11 to 97-G21, 97-G45, 97-H3, 97-H6 |
| SB8 | Region | Knowledge and Rules, with two switches. | 97-G22 to 97-G24 |
| SB9 | Give and treasure | The one Give sheet, Treasure here, part of a stack, Destroy. | 97-G27, 97-G28, 97-G30 |
| SB10 | Move on and time | Next turn, Travel, Advance time, roll back. | 97-G3, 97-G4, 97-G25, 97-G26, 97-H4 |
| SB11 | Rest | On an expedition: all or none, answered by the caller. | 97-G39, 97-P19, 97-P20 |
| SB12 | Marching order | One file, front at the right, drag to change. | 97-G1, 97-P1, 97-P3, 97-P4 |
| SB13 | Hooks and rumours, GM | One sheet to tell them from. | 97-G41 to 97-G44 |
| SB14 | The player's Scene | Its tiles, its card, browsing, notifications. | 97-P1, 97-P2, 97-P21 to 97-P23, 97-Q1, 97-Q2, 97-Q4, 97-Q10 |
| SB15 | Votes | The caller asks, players answer in secret. | 97-P5 to 97-P8, 97-P24, 97-P25, 97-P28, 97-P29, 97-Q11, 97-Q6 |
| SB16 | Suggestions | Rest, Wait or Travel, to the caller, then to the GM. | 97-P13 to 97-P17, 97-Q5, 97-Q8 |
| SB17 | Quest, Adventure, Light, summary | The player's four other sheets. | 97-P9 to 97-P12, 97-P18, 97-Q7, 97-Q9 |
| SB19 | Timers | The GM starts, pauses and stops a timer for the table, pauses a vote, and sets the vote's length. | 97-G48 to 97-G52, 97-P26, 97-P27, 97-P30, 97-H11 to 97-H14, 97-Q12, 97-Q13 |
| SB18 | Old parts go | The replaced screens and settings leave; the import stops writing GM notes; docs. | none: removal |

## User Stories

**The frame**
1. As a GM, I want the header to say the session, the turn and the day only, so that I read it at a glance.
2. As a GM, I want a sun or moon on an arc, so that I see the hour without numbers.
3. As a GM, I want a tap on the arc to open Advance time, so that time is changed where it shows.
4. As a GM, I want large tiles with one word each, so that I find a thing without reading.
5. As a GM, I want a tile to open its own small tiles under it, so that I never leave the page.
6. As a GM, I want one glow at a time, so that I know what needs me now.
7. As a GM, I want notices above the place card, closed by one tap, so that they do not cover the book.
8. As a GM between sessions, I want Resume where Move on was, so that I start the next session with one tap.
9. As a GM on an upright iPad, I want the map in the top row, so that the book keeps the page.
10. As a GM on a phone, I want Move on on the first screen, above the long card.

**The place card**
11. As a GM, I want only the book's own words, so that I read what the author wrote.
12. As a GM, I want read-aloud text first, with its own rule at the left, so that I can start to speak at once.
13. As a GM, I want an eye on each row, so that I show one row at a time.
14. As a GM, I want to undo a show, so that a wrong tap is not a secret lost for good on their screens.
15. As a GM, I want a tap on the Danger box to start that fight, so that I do not look for the creature.
16. As a GM, I want a tap on a stat line to open the whole creature, so that I see its specials.
17. As a GM, I want a tap on a rule box to ask who it hits, so that the app applies it to them.
18. As a GM, I want a tap on a table to show its rows, and a tap on a row to apply it, so that I roll my own dice.
19. As a GM, I want a tap on a person to show their words and what they carry, so that I can fight, hire or give.
20. As a GM, I want a tap on a row that hides treasure to open all the treasure here.
21. As a GM, I want the book's page at the foot of the card, so that I can open the book.
22. As a GM, I want my notes to be mine only, so that an import never fills them.
23. As a GM, I want all my place notes in one menu list, so that I find them without going there.
24. As a GM, I want to show a magic item's name and each power one by one, so that players learn it in play.
25. As a GM, I want to show a creature's picture, so that players see it when I describe it.
26. As a GM, I want to destroy an item with Undo, so that a burnt letter leaves play.

**Finding a place**
27. As a GM, I want the breadcrumb to open the areas and the locations, so that I reach any place in two taps.
28. As a GM, I want to read another place without moving the party, so that I can prepare.
29. As a GM, I want to move the party to a place at once, without time passing, so that I can fix a wrong move.
30. As a GM, I want the map and its key in one pop-up, so that I match a number to a name.

**Tiles**
31. As a GM, I want to name the caller with one tap, so that the table can move on.
32. As a GM, I want "No caller" as a choice, so that I can clear it.
33. As a GM, I want the weather tile to ask for a roll when one is due, so that I do not forget it.
34. As a GM underground, I want the light tile in the weather's place, so that I see what matters there.
35. As a GM outdoors, I want no darkness warning, so that the app does not nag.

**Encounters**
36. As a GM, I want to start an encounter from the place's table or from who is here.
37. As a GM, I want the run as short sheets, each with one answer, so that I go from surprise to reaction in four taps.
38. As a GM, I want ✕ to end the whole run, so that I am never stuck in a step.
39. As a GM, I want the rules for the party's way of exploring only, so that I do not read the other two.
40. As a GM, I want the best modifier and the caller's modifier shown, so that nobody searches sheets.
41. As a GM, I want the encounter above the place card, and the card one tap away, so that I can use both.
42. As a GM, I want to give treasure during the encounter, from its row.
43. As a GM, I want Resolve to add XP, then hand out what is left, so that I forget neither.
44. As a GM, I want the share worked out by the campaign's rule, so that I do no sums.

**Region**
45. As a GM, I want what people here know, in the book's words, narrowest place first.
46. As a GM, I want only the encounter rule that counts here, so that two rules do not clash.
47. As a GM, I want to switch encounters or resting off for this region, so that a safe village stays calm.

**Give and treasure**
48. As a GM, I want one Give sheet everywhere, so that I learn it once.
49. As a GM, I want to give some of a stack to one person and the rest to another.
50. As a GM, I want to give to an animal companion or to someone outside the party.
51. As a GM, I want one tap that sends all treasure to the party stash.
52. As a player, I want the same Give sheet on my Pack tab.

**Time and rest**
53. As a GM, I want Next turn in two taps, so that time costs nothing.
54. As a GM, I want the ways on with their times and what blocks them, so that I can move the party in one tap.
55. As a GM, I want the caller's ask to glow on its row, so that I can say yes with one tap.
56. As a GM, I want to move many turns, hours or days forward, and every step's rules to run.
57. As a GM, I want to roll time back, so that lights, statuses, checks and rests are as they were.
58. As a GM, I want rest to be one answer for the whole party, so that I do not chase six players.
59. As a caller, I want to choose Rest or Push on, with the rule beside it.
60. As a player with no caller, I want to be told to choose one.

**Marching order**
61. As a GM, I want one row with the front at the right, so that I read it as a direction.
62. As a player, I want to change the order by dragging, or by arrows in a list.
63. As a player with a screen reader or a keyboard, I want the list's buttons, so that I need no drag.

**Hooks and rumours**
64. As a GM, I want each adventure's hooks and whether they are given.
65. As a GM, I want each rumour table with true or false for my eyes only, and a tick on what was heard.
66. As a GM, I want to choose who hears it: the party or one character.

**The player's Scene**
67. As a player, I want the place in the book's words as the GM shows them, so that I can read it again.
68. As a player, I want to read again any place we have visited.
69. As a player, I want each notice as its own tile, and to find it again after I close it.
70. As a player, I want what waits for me under "!" and what can wait under the notices.
71. As a caller, I want to put a question to the party, and each player to answer in secret.
72. As a player, I want to change my vote until the vote ends.
73. As a player, I want to see the result, and never who voted what.
74. As a player, I want to suggest a rest, a wait or a way on to the caller.
75. As a caller, I want to pass a suggestion on to the GM with one tap.
76. As a player, I want our hooks in the book's words with who gave them, where and when.
77. As a player, I want to archive a hook, for me only.
78. As a player, I want the rumours we heard, by place, newest first.
79. As a player, I want the rules for adventuring in one reader.
80. As a player, I want to light or put out my light with one tap.
81. As a player, I want a short summary of another character: hit points, speed and statuses.
82. As a player, I want never to receive what I must not see, so that the game keeps its secrets.
83. As a player, I want a vote to end by itself after 3 minutes, so that a player who is away does not hold us back.
84. As a GM, I want to set a timer for the table at any time, so that a talk or a puzzle has an end.
85. As a GM, I want to pause a timer or a vote and go on again, so that a break does not cost the players their time.
86. As a GM, I want to set how long a vote lasts.

## Implementation Decisions

### Rules for the whole Scene
- **Tiles.** Every tile is a raised button (light: a lighter fill and a soft shadow; dark: the ink at 11% over the page, and a stronger shadow). A new named part in the Components inventory, with these variants: quiet, glowing, open (ink ring), accent. The place card is the only tile that is not a button. New colours and shadows are tokens (hard rule 7).
- **Tile words** never end in "…". All words in one row shrink together from 24 px to 16 px, the icon with them. A word that still does not fit then wraps between words, never inside one. "Roll for weather" must shrink before it wraps (the wireframe gets this wrong in 97-G9).
- **A tile that opens tiles** (Caller, Region, Move on) shows them under its row. A second tap hides them. They have no ✕.
- **One glow at a time.** While the encounter panel or a notice glows, the Encounter tile does not. Glow shows in both light and dark mode, and stands still under reduced motion.
- **Sheets** fit their contents. The close is one plain ✕, 44 px. The source line is at the foot. On a phone every sheet comes from the foot, at most 90% high. A sheet opened from a sheet keeps its own form (`SheetScope`, CLAUDE.md).
- **Characters** are avatar circles.
- **A drawn frame wins over a general rule of the write-up** where they differ. Two cases: the small line above the title in Weather, Encounter, Areas, Locations and the map stays as drawn, although the write-up says "no kicker"; and the encounter panel opens with Start encounter and Done (97-G13), although the write-up says a tap on Danger starts the encounter "at once" (it opens the panel at once; Start encounter begins the run).
- **Faults found on the drawings, to build right:** breadcrumb links 44 px high; stat labels, "Party here" and the selected "Hooks · N" pill at 4.5:1 contrast in both modes; the words on the accent tile use `--on-accent`; the quiet eye 3:1; no button inside a button (a box with an inner stat box is two buttons side by side in the page's structure); one hidden page heading for screen readers.
- **Blocked actions** stay tappable and say why (hard rule 10). `aria-disabled` only.

### What is already built, and is used
- `encounter.meet`, `encounter.queue`, `encounter.start`, `encounter.surprise`, `encounter.distance`, `encounter.initiative`, `encounter.reaction` (`src/modules/expedition/encounterPlay.ts`); `place.set` for Relocate party; `place.moveOn`; `time.advanceBy`; `xp.addToParty`; `find.give`; `inventory.giveAway`; `hook.send`, `hook.seen`, `rumour.give`; `weather.enter`, `weather.correct`; `light.light`, `light.douse`; the How-many prompt; the status rings and their details; the level-up pop-ups (page 75, no change).
- The pack format loop's readers: `bookRowsOf` (the marked blocks), `levelsAt`, `travelFor`, the magic item rows, the picture reader, a hook's `suits` and `giver`, `rulesFor: "adventuring"`, and the import's no-notes choice. Only `bookRowsOf` is on its branch today; the rest must be merged before the row that reads them starts.

### SB1: the way of exploring
- **One reader** answers Dungeon, Wilderness or Waterborne for a group's place. The light warning, the rest rule, the run's rules (distance above all), the Travel times, the Light or Weather tile, and the turn's length read it, and nothing else decides it.
- **Where it comes from.** No pack field says "inside" or "on water" today (07 has only an Area's `mode`: `dungeon`, `pointToPoint`, `settlement`). This spec adds one optional field to a place and to an area: `exploration`: `"dungeon"`, `"wilderness"` or `"waterborne"`. The nearest one up the place's chain decides. **The GM has a switch** (scn-2, scn-12): a ⋯ row "Exploration" with the current way beside it (97-G46). It is always there: where no mark covers the place the GM chooses, and where one does the GM may override it. A tap opens Dungeon, Wilderness and Waterborne; one tap sets it and closes (97-G47). The choice is kept for that place and the places inside it, in the campaign (with M4), is logged, and has Undo. The nearest answer up the chain decides, the pack's or the GM's; on the same place the GM's wins. To pick the way the pack gives ends the override, so the pack's mark decides again. Until the GM chooses, an Area played as a dungeon is Dungeon and everything else is Wilderness. So a point-to-point area stops being a dungeon by default, and a pack marks its inside places `dungeon`. A mark that a later pack update brings wins over a choice made where there was none; an override of a mark stays until the GM ends it, so M4 keeps which of the two a choice is. Francis approved both drawings on 2026-12-21 at 23:44 UTC; they are not in the wireframe. 07, the checker and the pack-creation skill get the field in this row; the pack updates loop fills it.
- **In a settlement** the same rule holds: the GM's override, else the pack's mark, else the GM's switch, else Wilderness. An Area's `mode: settlement` is not a way of exploring. So a fight in a town with no mark starts with the wilderness rules. The encounter's sheets do not name the rules in use (scn-13); the GM sees them in the ⋯ menu's Exploration row. A pack marks a settlement's streets and buildings; the pack updates loop does it.
- **Travelling in darkness goes.** Nothing reads or writes the campaign setting any more. The stored value stays where it is, unread; no migration. Players' "No light" shows in a Dungeon only.
- **Readers to change:** `darkness.ts`, `Darkness.tsx`, `SceneTime.tsx` (the switch, the reminder, the day's light words); `modes.ts` (`pointToPoint`, whose turn unit makes it count as a dungeon, and `settingModeFor`), `procedure.ts`, `encounterSequence.ts`, `stripSteps.ts`, `areas.ts`, `sceneTop.ts`, `EncounterCardRun.tsx`. The ticket searches again and lists each line, toast and log sentence that prints a turn, a rest or a distance.

### SB2: the frame
- Header: the menu and notices at the left; "Session N, turn N"; the time diagram in the middle; "Day N, D Month"; ⋯ and "!" at the right. No place or adventure name. The top 24 px is empty on every screen of the app. The Messages button stays hidden.
- **Time diagram:** 54 px high; sun by day, moon by night, at the hour; 12 faint dots; a faint line. It rises at the right and sets at the left. It is one picture with a spoken name ("Afternoon, 15:20. Advance time"). A campaign clock without hours shows the diagram at its part of the day.
- **⋯ menu**, in this order: Start or End expedition; Start or End session; Rest (on an expedition only); Grant XP; Advance time; Timers (SB19); Split party; Hooks and rumours; and the way of exploring (SB1), always there (scn-12). Gone from it: Encounter tables, Procedure, Exploration method, Advance by, Reminders, Travelling in darkness, and the lines that explain. Their screens go only where nothing else opens them (SB18).
- **Start expedition** (scn-9) asks Where. It asks for the way of exploring, Dungeon, Wilderness or Waterborne, only where neither the picked place nor a place above it has a mark. The row then starts on SB1's default, so Start needs no answer to it, and the choice is the GM's switch for that place (SB1, M4), written in the same request, also for a place made at Start ("Other"). `expedition.start` still stores a mode, which the app now picks: Point to point where the place's Area has that `mode`, as today; else the setting's first mode stepped by turns for Dungeon, by days for Wilderness and Waterborne; else the setting's first mode. With a mark, the sheet has no such row, and that is the normal sheet; the GM overrides a mark from the ⋯ menu, not here (scn-12). "Exploration method" and its line "Set by …" go. "Who goes" comes with the settlement loop (`town-settlement.md`, SM2), because only that loop records who stays in a settlement; until then the whole party goes, as today. The frames are 97-G53 (a mark), 97-G54 (no mark) and 97-G55 (the first version, without Who goes; on a marked place it has no Way of exploring row either); Francis approved them on 2026-12-22 at 03:37 UTC. They replace 88-5. The page behind the sheet and the picture beside the place are stand-ins.
- **GM notices** sit above the place card at the left, one short glowing tile each, closed by its ✕ or a tap: the rest's answer, a vote's result, the caller's suggestion, a running timer (SB19).
- **Layouts:** two columns at 1180 and 1024; upright per 97-U1 (its layout only); PC the same two columns, wider (not drawn: the first built picture at 1440 goes to Francis at sitting C); phone per 97-H1 and 97-H2, whose order is fixed: header, notices, tiles, marching order, encounter, place card, map, bottom tabs.
- **A split party:** the page shows one group, chosen as built. Its tiles, card and notices are that group's.
- **In a settlement and in downtime** the page keeps today's town parts under the new header, tiles and place card (scn-5), until the town loop redraws them. The two town switches (Out and about today, Active tonight) and Next part of day stay too. The ⋯ menu's order leaves room for the town loop's "View the Settlement tab".

### SB3: the place card
- It draws `gm.text` through `bookRowsOf` and nothing the app rewrote (srp-1): read-aloud, then the ➽ rows with their ▸ lists, then danger, encounter and location rules, then the reference boxes (people, items, tables). Bold and underlined words are emphasis, never links. No book-mode switch. The source line is at the foot.
- **An eye on each block that has an `id`.** Shut is hidden, open is shown. A tap shows or hides the row for the group on the page, at once, with Undo.
- **Migration M1: what was shown.** A new command stores the show of one row: campaign, place, group, the row's id and **the row's words, copied by the database from the pack's entry**, never sent by the GM's device. A creature's or person's row stores its name, its description and, for a person, its traits, and never a `statLine` block. A table stores only the row the GM tapped, after the table's name. A Danger box is refused. A row keeps its words if the pack is updated later; hiding and showing again copies the new words.
- **A trap's reveal follows the new eye.** Whether players may learn that a trap was sprung is #1193's rule. It is not on `main`: it waits on branch `fix-1193-trap-hidden` (its function there is `private.trap_revealed`, which reads the old `piece_shows`). On `main` today an answer reaches players at the next Downtime. #1193 merges first; if it has not, M1's ticket stops and says so. M1 then makes that function count a show of the trap's row; a show in the old store still counts. The four rules of #1193 stay: a show on any visit counts; hiding the row later changes nothing; Undo of the show hides the answer again; a trap with no description for players stays the GM's. So M1 keeps the record of a show after a hide, and tells a hide from an Undo.
  - **Who learns it.** Only the players the row was shown to: the group of the show. A row shown to group 1 tells group 2 nothing. This is narrower than the branch, which tells the whole campaign.
  - **The link.** Nothing ties a hazard to its row today (`hazards[]` has a name and a look; a block has an `id`). This spec adds one optional field, `row`, to a `hazards[]` entry: the `id` of the block that describes the trap to players. The checker refuses a `row` that is not a block of the same place, or that two hazards share. When the GM answers, the database reads the hazard's `row` from the pack's entry and keeps it with the answer. It then compares that `row`, at the answer's own place, with the shows. It never matches by the hazard's number or name, because a pack update can move one and two hazards can share the other. An answer kept without a `row` follows the branch's rule for old shows only. A `public` mark (scn-11) is never a show of a trap's row. 07, the checker and the pack-creation skill get the field with M1; the pack updates loop fills it.
  - **The trap card** (82-8, `src/app/TrapCard.tsx`: Sprung or Not sprung on entering) is **held** (scn-14): the GM springs a trap by hand, and nothing opens by itself when the party enters. Do not build or mount the card on the new page before the trap design session rules what takes its place. Until then the trap's words are read in the place's text. Where Hidden here (`src/app/HiddenHere.tsx`) stays, its eye on a hazard shows the same row. Page 97 draws neither.
- The players' read of the Scene returns only these stored words, for the player's own group, in the book's order. It never returns that other rows exist.
- The stored shows of the old pieces (`piece_shows`, `knowledge_shares`) stay in the database. The new player card does not read them. Places visited before the go-live then show no text to players until the GM opens an eye. This is accepted with "no fallback for old packs"; the release note says it.
- **A settlement is the one exception** (scn-11): what the pack marks public there shows to players on arrival, with no eye tapped. Everywhere else nothing shows until the GM shows it. The settlement loop builds the exception (`town-settlement.md`, SM6), because the `public` mark is its field. Until then a town's places keep today's eyes (`town.showPlace`). The mark makes known that the place is there, with what `town.showPlace` shows of it. It opens no row of the book's words: a row shows only by its eye, through M1, in a settlement too.
- **Notes** leave the card: they open from the Caller tile (SB6). "Recently" leaves both Scenes.

### SB4: what a box opens
- One tap, one action, by the block's `tap` mark: danger → the encounter panel with that creature and number; rule → "Who slipped?"; table → its rows; person → the person sheet; item → the item sheet; a row that hides treasure → Treasure here.
- **"Who slipped?"** takes its title and its button's words from the rule. Several people can be picked. The tap applies the rule's effect to each (a status, a hit point change) in one logged change with one Undo. A rule with no effect the app can apply logs who it hit, and the button says the same.
- **Creature sheet:** the picture with its eye, the pack's box word for word, one Fight. **Person sheet:** the pack's box, Carries rows with Give, Fight and Hire. **Hire** (scn-4): it asks one thing, who the employer is; a tap on a character's circle adds the person to the party as that character's hireling, with their stats and what they carry, as one logged change with one Undo (Francis, 2026-12-22 03:00 UTC; before, it asked nothing). The employer is stored as today, in the hireling's `employerActorId` (04). The GM types the wage later on their sheet. **The step's picture is not approved:** Hire's screen part waits for Francis's yes on it; its data, rules and tests may be built first. What they carry then leaves the place's treasure. A tap on Hire for someone already hired changes nothing and says so. It uses the built way of making a hireling; if the stats or the gear cannot go in with it as one change, the ticket adds that to M5. **Item sheet:** the pack's box, Destroy and Give.
- **Magic item:** a row for the name and for each property, each with its eye. Until the name is shown, players see the plain face name everywhere the item shows: their Pack, the place card, toasts and the log. The spark stands before the title once any row is shown. **Migration M2** stores each shown row for the item, and copies the words as M1 does. It extends the built item truth (`show_item_truth`), which shows the whole truth at once: an item already shown in full stays shown in full. When the last property is shown and the name is not, nothing else opens by itself.
- **Picture. Migration M3:** showing copies the picture from the pack's files into the campaign's, with its alternative text, because players may not read a pack's files. Players get a tile with the picture only. One tap puts it away, for that player. Hiding it removes the tile for all.
- A shown picture's file name must not name the creature.

### SB5: finding a place
- The region's name opens Areas; the area's name opens Locations. Both use the map key's rows. A tap on an area opens its locations inside the sheet. A tap on a location reads it ahead.
- **Reading ahead** shows "Back to the Scene" and "Relocate party". Relocate moves the group at once with no time passing (`place.set`), and Undo. It counts as an arrival (treasure, shown again), through the arrival step of the Scene advance loop.
- The map tile has no words and no zoom. A tap opens the map with its key.

### SB6: Caller, Weather, Light
- **Caller** shows the caller's name or "No caller", and opens Elect caller and Notes. Elect caller: one circle each, and a dotted "No caller"; a tap sets it and closes. Stored where it is today (`campaigns.settings.caller`).
- **GM Notes:** one writing box for the place on the page. It saves as the GM types, into the place's own notes. The app menu gets "GM notes": the places with notes, newest first. The clean-up of notes that old imports filled is the pack updates loop's.
- **Weather** shows the weather's name only. A tap opens its rule and "Change weather". It asks for a roll at the start of each day and each session unless the pack says otherwise.
- **Light** takes Weather's place in a Dungeon: glowing while someone in the group has a light, else dark. Its sheet is the built one (page 93, 93-21): the lights, or "No light." with the book's rules.

### SB7: encounters
- **The tile** glows while an encounter check is due. A tap opens Table, Location or Ad-hoc ("Under construction"). In Table a row's tap opens the panel; in Location the GM picks one or more, then Start encounter. It opens at its first step each time.
- **The run:** Surprise → Distance → Initiative → Reaction. Each answer moves to the next. ✕ ends the whole run and keeps the answers given. No Back, no step count. Each sheet shows only the rules for the current way of exploring (SB1), and does not name it (scn-13): the sheets stay as page 97 draws them. A step the setting does not have is skipped.
- **The panel** is above the place card. A tap on the shrunk card swaps them. It shows a box for each creature or person, a row for each treasure with Give, then the results. Reroll starts the run again. Resolve encounter ends it.
- **Resolve:** XP first: a stepper for each kind of foe beaten, Additional XP, and the share line by the campaign's rule. Then Treasure: what was not given. A commit or a Skip on one tab opens the other; after both, the encounter ends. Leaving with ✕ ends nothing.
- "Two tide crabs" with a count rolled on the table: the GM's number is set in the panel's box, as built.
- **In a settlement** the same tile, run, panel and Resolve are used (scn-10); there is no second encounter pop-up. The settlement loop adds a "Who" step before the run (`town-settlement.md`, SM11). For that, one function answers who is in an encounter, and the run, the panel, Resolve's shares and the players' read all ask it. In this loop it answers the group, as today, and nothing new is stored.
- **Readers of the old run:** the encounter card in the "!" pop-ups, the notices, the log and the players' Scene line. Each opens or names the new panel.

### SB8: Region
- **Knowledge** and **Rules** show the book's sections by level, narrowest first (`levelsAt`), and leave out a level with nothing of its own. Of several encounter rules only the narrowest shows (srp-9). The area's arrival read-aloud is not knowledge.
- **Migration M4: the two switches.** Encounters and Resting are set for the region or area the party is in. Off means: no check falls due, no glow and no check at Move on; or no rest falls due. It extends the built switches (`place_rule_switches`), which know one rule at one location today. The narrowest set switch counts. All readers go through one function: the step's schedule, the step plan, Move on, the rest flow, and the tile.

### SB9: Give and treasure
- **One Give sheet for the whole app** (srp-8): the party, hirelings, animal companions, and "Someone else" as rows with circles; Send to party stash; Give. It replaces the Pack tab's Give sheet and its stacked foot (page 96, `src/app/ItemMoves.tsx`); Drop and Move keep theirs. "Someone else" then asks who, as built. A person who is too loaded can still be given to, with the built warning.
- **Part of a stack:** a tap on Give for a stack of two or more first shows the built How-many prompt, starting at all. What is not given stays where it was.
- **Migration M5:** the database's give takes a number of units and accepts an animal as the receiver; the hoard's record of what was sent holds how many of each row; and Destroy for an item found at a place marks its units as gone. Destroy on a carried item is the built removal. Each has Undo. Two GM devices that give the same units at once: the second is refused with how many are left.
- Treasure here has one row for each stack and "Send all to party stash", one logged change and one Undo.

### SB10: Move on and time
- **Next turn** moves one turn of the current way of exploring. **Travel** lists the ways on with the time for that way of exploring (`travelFor`), and what is in the way. A way with no time reads "no time given" and moves the party with no time. A tap moves the party. No "Somewhere else".
- **Advance time:** one stepper and Turns, Hours or Days. "Set the time" goes.
- **Roll back** (below zero) undoes whole moves of the clock, newest first, each as its own Undo with everything it did (the Scene advance loop's Undo chain). It adds up moves until it has the time asked.
  - A move is never cut. If the time asked ends inside a move, the tap explains and changes nothing: "The last move was 6 turns. Roll back 6 turns or more."
  - If a move cannot be undone because of a later change, the roll back stops there and says what it did take back and why it stopped.
  - It takes back only what the moves did. What people did in that time (a purchase, a wound) stays, as with Undo today.
  - Its toast has no Undo. Advance time puts time forward again (hard rule 4: each Undo is a logged, reversing event).
- Every move goes through the Scene advance loop's function. No tile gets its own copy.

### SB11: rest
- **On an expedition only** (scn-8). In a settlement, between expeditions, each character rests for itself: no caller answers, and M6's command is refused for a group with no expedition open. The settlement loop builds that rest (`town-settlement.md`, "Rest here" on a place: ts-30, SM9). Until then rest between expeditions stays as built, and the ⋯ menu shows Rest on an expedition only.
- **Migration M6:** rest has one answer for a group on an expedition: rest or push on. The caller's player gives it for everyone; the database checks that they play the caller now. The GM may answer too. It writes each character's rest as today, so statuses, the log and Undo keep working.
- ⋯ Rest, or a rest that falls due, puts "Rest due" on the caller's screen, with the rule. With no caller, every player gets "Elect a caller", and it changes to Rest due for the new caller once the GM sets one. The GM gets "Party rests." or "Party pushes on."
- While Resting is off for the region, nothing falls due; ⋯ Rest still works.
- **Readers of the old answers for each character:** the rest pop-up, `restFlow.ts` ("N of M answered"), the step plan, `clockLog.ts`, `campRestStatus.ts` and the "!" item. "Who rests" is always everyone.

### SB12: marching order
- One file, front at the right, on both Scenes. Drag changes it: at once for the GM; after a hold for a player. Players also have "Edit marching order", a list with up and down for each row; the GM's keyboard path is the same list. A tap on a circle: the GM opens that character's Player tab; a player opens their own tab, or another's summary.
- No side by side and no ranks. Stored orders keep their rows of one to three; the reader puts them in one file, front row first, left to right. The next change writes rows of one. No migration.
- **Readers of ranks:** the players' Scene read, the light's reach, the encounter's fight order, the log's sentence, Split party.

### SB13: hooks and rumours, for the GM
- ⋯ Hooks and rumours: adventures, their hooks and whether given; places, their rumour tables. A row opens "Who hears it?": the party, or one character. True or false shows to the GM only. The tick shows a rumour already heard.
- **Migration M7** (with SB14 and SB17): a send stores the party's place and the day; a put-away mark for each player and notice; an archive mark for each player and hook. A hook's `suits` line and a rumour's true or false mark never leave the database for a player.

### SB14: the player's Scene
- The same frame. Top row: Caller, Weather, Light. Bottom row: Quest, Adventure, Move on. ⋯ holds "Edit marching order" only.
- **The card** is the GM's without what is hidden: no eyes, no shaded boxes, no Danger, no stat line, and only the shown rows. A place with nothing shown reads its name and no empty box. A settlement's public places are the one exception (scn-11, SB3).
- **Browsing:** Areas and Locations list only visited places. A read place shows what was shown there and "Back to the Scene". Nothing on it moves the party.
- **Notes** (Caller tile): one writing box for each player and campaign, the GM's box in look (97-G7), saved as they type. The player and the GM can read it, no other player (scn-3); only the player can write it. The GM reads it in the built view of a player (the View band), not on the GM's own Scene. An ⓘ by the title says "Your GM can read this." It needs one small table, in M7. The older character notes, which everyone reads, stay where they are.
- **Notifications:** one tile each above the card. ✕ puts it away, stored for the player so that it holds on all their devices. What waits for the player now (a vote, a GM's ask, Rest due) goes to "!"; what can wait (a level, a hook, a rumour) goes to the notices, with a count. A tile that is answered leaves both.

### SB15: votes
- **Migration M8** (with SB16). A vote belongs to the group: who called it, its state and its result. A ballot belongs to one player: yay, nay or abstain.
- **Only the caller calls a vote.** Another player's tap on Vote explains it: "Only the caller can call a vote." This narrows 03 for these Scene votes only; charter votes (M8) are not touched. One vote is open at a time.
- The caller's ballot is Yay from the start. One tap votes; a vote can change until the vote ends. **It ends when every player has voted, or when its timer reaches 0:00** (scn-6); the votes given then count, and a player who gave none counts for neither side. The database works out the result once: more yays than nays, "The Yays have it!"; fewer, "Proposition fails! Do better."; equal, "Tie. All smoke, no fire." Abstain counts for neither side.
- **Secret** (standing ruling): a ballot can be read by its own player only, the GM not included. No count shows. The log says who called the vote and the result, never a ballot; a ballot writes no log line, and its event, if the command layer needs one, holds no choice and is not readable. 04 says a secret ballot stores no voter; this one must, so that it can change. The rule above keeps it hidden, and 04 gets the difference.
- **Who votes:** each player with an active character in the group. The question is spoken at the table; the app stores no words. A player who is away holds nothing back: the timer ends the vote (scn-6).
- **The timer** (scn-6, 97-P24, 97-P25, 97-P28, 97-P29): 3 minutes, unless the GM set another length (SB19). The tile shows the time left at the right of its title, and under the buttons 24 small runes in six groups of four, with three stacked dots between the groups. They go dark from the right, each after its share of the time. On a phone there are 12 runes in three groups (97-Q11). The current rune glows more, softly; it brightens and fades out over about 3 seconds. The runes are drawn paths, for show only, hidden from a screen reader; the clock is the spoken timer, and it speaks at the start, at 1 minute, at 30 seconds and at the end, not each second. With "reduce motion" the glow is still and a rune goes out at once. The glow is red, one new token, `--rune-glow` (light `#e8321c`, dark `#ff4a2e`); it never carries words.
- **Who ends it:** the vote stores its end time from the database's clock, and a device counts down to that. While the GM has it paused (SB19) it stores the seconds left instead, players can still vote, and it still ends when all have voted. A ballot after the end is refused. The first device to reach 0:00, or to open the Scene later, asks the database to end the vote; the database refuses before the end time and works out the result once, whoever asks and however often.

### SB16: suggestions
- A player's Rest, Wait or Travel goes to the caller as a tile with their circle and words. The caller's own, or any player's while there is no caller, goes to the GM. The buttons say which: "Suggest to Wren", "Suggest to the GM". A Wait or a Travel row sends at one tap, with Undo.
- The caller's tap on a suggestion opens the same sheet with that row marked; one tap passes it on. The GM's Travel sheet makes the asked row glow, with the caller's circle.
- It extends the built requests (`requests`, whose kind `moveOn` goes from the caller to the GM only). A new suggestion from the same player replaces their last one. A suggestion ends when the party moves, rests or waits, or when it is put away. A suggestion never changes the game by itself.
- A rest can be suggested on an expedition only (scn-8): between expeditions the Rest suggestion is not there.
- **Wait rows:** a turn, an hour, until dusk, until dawn, each with its turns. In a campaign clock without hours, only "a turn" shows.
- An unknown place reads "Location 3". The players' read of the ways gains the way's `mode` and still sends nothing the GM has not opened.

### SB17: Quest, Adventure, Light, the summary
- **Quest:** Hooks and Rumours. A hook in the book's words, with its origin line: giver, place, day. This overturns p7-6 (no source for players). Archived hooks and those the GM ended sit in a fold. Rumours by the place where they were heard, newest open.
- **Adventure:** the chapters marked for adventuring, a list at the left and the page at the right; on a phone the list, then the page. With several packs: one list in the packs' order; the source line names the pack. Panels marked for the GM are never sent.
- **Light:** the tile glows with the group's light; the tap acts on the player's own: lit, it goes out, with Undo; not lit, "Light which?" with each source and what it costs. With nothing to light, the sheet says so.
- **Summary** of another character: portrait, name, level, class, titles, hit points, one speed (the one that counts now), and status rings. It shows nothing the overview hides from other players today.

### SB19: timers
- **⋯ → Timers** (97-G48, 97-G49) opens one sheet. At the top: minutes with − and +, and "Start timer". Under a line: "Vote timer", minutes with − and +, 3 at first. Both go from 1 to 60 by one minute; at an end the button stays tappable and says why. There is no row for a timer that does not exist: a later kind of timer adds its own row (Francis, 2026-12-22 01:54 UTC).
- **The GM's timer** is one for the campaign, for every player in every group. It starts at the length on the sheet and remembers it for next time. While it runs, "Start timer" explains: "A timer is running. Stop it first."
- **On the GM's Scene** it is a notice tile (97-G50): the time left, pause, and ✕, which stops it. Paused (97-G51), it reads "Paused", the time is quiet, and ▶ goes on. A running vote shows there too (97-G52) with its time and pause, and no ✕: the GM cannot end a vote.
- **On a player's Scene** it is a tile with the clock and the runes of SB15 (97-P26), and "Paused" while it is paused (97-P30), also on the Vote tile. A player cannot pause, stop or close a running timer.
- **At 0:00** the tile becomes "Time is up!" (97-P27), for players and the GM, closed by its ✕ for that person only. The GM's timer changes nothing in the game. A stopped timer leaves every screen with no word.
- **Phone:** 97-H11 to 97-H14, 97-Q12, 97-Q13. There the GM's paused tile says "Paused" in the place of its title, so that the buttons fit.
- **Migration M9:** the campaign's timer (its length, its end time, or the seconds left while paused) and the campaign's vote length, a whole number of minutes; and the paused state of a vote. Players read the timer; only the GM changes it. Five commands, GM only: start, pause, go on, stop, set the vote's length. A new length counts from the next vote. Each writes its event; none writes a log line, and none needs Undo, because the opposite button is on the tile.
- **Same clock everywhere:** as for a vote, a device counts down to the database's end time and corrects for its own clock. Offline, the count goes on; a pause made meanwhile shows when the device is back.

### SB18: old parts go
- The import's no-notes choice is switched on (srp-11, pfs-2).
- Removed with their tests and gallery specimens: the book mode, the place's rewritten pieces on both Scenes, the old encounter sheets, the rest pop-up for each character, "Recently", the reminders entry, the kept darkness switch, the old Move on sheet. Stored rows stay.
- **Not removed here:** the town parts under the card, the two town switches, Next part of day, and Start and End downtime. They leave with the settlement loop.
- 03, 04, 05, 06 (layouts, Components with their Code column), 07 (`exploration`), `docs/testing.md`'s checklist and `CHANGELOG.md` are brought up to date.

### The migrations

| # | Holds | Row |
|---|---|---|
| M1 | Shown book rows and the players' narrow read, a settlement's places included; the trap's reveal reads them. After #1193's migration | SB3 |
| M2 | Shown rows of a magic item | SB4 |
| M3 | A shown picture, copied to the campaign, and who put it away | SB4 |
| M4 | The Region's two switches; the GM's way of exploring for a place | SB1, SB8 |
| M5 | Give part of a stack, to an animal; destroy at a place; Hire as one change, if it needs it | SB4, SB9 |
| M6 | One rest answer for a group on an expedition | SB11 |
| M7 | Put-away and archive marks; place and day on a send; a player's Notes | SB13, SB14, SB17 |
| M8 | Votes (with their end time) and ballots; suggestions; `mode` on the players' ways | SB15, SB16 |
| M9 | The campaign's timer and its vote length; a vote's pause. After M8 | SB19 |

- Each only adds; M1 also widens the one function of #1193, and today's Scene keeps its answers. None drops or renames data, so MAIN can take them before the new Scene goes live and today's Scene keeps working. A ticket that finds it must change what today's Scene reads stops and says so.
- Every new table has row-level security, is in the sandbox-copy lists, and is on the account-deletion path. Every new logged command is in `logged_commands` with its Undo.
- If the database's functions for the players' Scene are replaced by several of these, the tickets run in the order M1, M3, M7, M8.

## Testing Decisions

**Seams** (Francis, 2026-12-21 23:32 UTC: "Database rules plus whole screens"; scn-1):
1. **Commands and players' reads, through the shared scenarios**, on the stand-in and on the real database. Everything stored or hidden is tested here.
2. **The whole GM Scene and the whole player Scene**, drawn from one invented test pack (the pack format loop's fixture, grown as rows need it), with the stand-in behind them. Tests tap what a person taps and read what a person reads. No test for a single tile.

- **Hidden data comes first.** For M1, M2, M3, M7 and M8, the first scenario of the ticket is the leak: a player reads the Scene, the store and the log, and finds no unshown word, no row count, no answer, log line or note on a line of a trap whose row was never shown to them (SB3: the four rules, the other group, a pack update that reorders the hazards, two hazards with one name, and a public place, one case each; the trap's row joins the hidden-values canary), no true or false mark, no `suits` line, no real item name, no other player's ballot and no other player's Notes. A player of the other group finds nothing of this group's. The GM finds no ballot.
- **Timers and votes with a clock:** the tests set the time; none waits. The cases: a vote ended by the last ballot, by the clock, and by two devices at once (one result); a ballot after the end; a pause longer than the time left; a player who tries to pause.
- **Rules in order get a pair of cases** where the wrong order gives another answer: the way of exploring up the chain, and a GM's override against a mark on the same place; the narrowest encounter rule; the narrowest switch; roll back's stop.
- **Layout checks** at 1180, 1024, 820 upright, 1440 and 375, light and dark, for the frames named in the Solution, opened in the app's own screens and never from the gallery. Each checks: words not cut, 44 px targets, one glow, text contrast. Messy data: a caller called "Bartholomew Underhill", "Freezing fog", session 12, turn 148, day 999.
- **Reads for each tap** must not go up from today's count for Next turn.
- **WebKit** on the PC once at the review, with drag and hold first.
- Prior art: the shared scenarios (`docs/testing.md`, Shared scenarios), `sceneForPlayers` tests, `gmPlacePage` tests, `encounterRun` tests.

## Out of Scope

- The pack format and its checker, other than `exploration` and a hazard's `row` (loop 1). Rebuilding packs and cleaning old notes (loop 3).
- Ad-hoc encounters. The Messages button. Any change to level-up.
- The town page's own redesign, and downtime's.
- Charter votes, titles and the company (M8).
- One read of the Scene for each viewer (architecture candidate 6).
- The new sheets of Grant XP and Split party: only their place in the menu changes.

## Further Notes

### Questions for sitting B
1. **Answered** (Francis, 2026-12-21 23:36 UTC, scn-2): "Pack identifies but when it cannot, gm should have the switch". In SB1.
2. **Answered** (Francis, 2026-12-21 23:43 UTC, scn-3): "The player and the GM". In SB14.
3. **Answered** (Francis, 2026-12-21 23:54 UTC, scn-4): "Joins the party at once". Changed on 2026-12-22 at 03:00 UTC: "Hire asks who the employer is", then the person joins. In SB4.
4. **Answered** (Francis, 2026-12-21 23:58 UTC, scn-5): "New Scene, today's town parts below". In the header and card rules above.
5. **Answered** (Francis, 2026-12-22, scn-6 and scn-7): a vote has a 3 minute timer, drawn as runes ("Go with 2", 01:51 UTC; "Make the runes red glow after all", 01:54 UTC), and the GM has a Timers sheet with a pause ("Don't add timer categories until we create them. Right now that's only vote. I need a pause button for timer", 01:54 UTC; the drawings approved 02:05 UTC). In SB15 and SB19.
6. **Answered** (Francis, 2026-12-22 02:38 UTC, scn-8), who decides a rest in a settlement: "Each character decides". On an expedition the caller still answers for the party. In SB11.
7. **Answered** (Francis, 2026-12-22 02:40 UTC, scn-9), what Start expedition asks: "Where and who goes"; the way of exploring only where the pack has no mark. In SB2.
8. **Answered** (Francis, 2026-12-22 02:49 UTC, scn-10), the Scene's encounter steps in a settlement too: "Yes, one way everywhere", with a "Who" step there. In SB1 and SB7. The sheet named the rules in use; Francis crossed that out on 2026-12-22 at 03:47 UTC (scn-13).
9. **Answered** (Francis, 2026-12-22 02:51 UTC, scn-11), a settlement's public places on arrival: "Yes, in settlements only". In SB3 and SB14.
10. **Answered** (Francis, 2026-12-22 03:14 UTC, scn-12), who sets the way of exploring: "Way of exploring is only chosen manually when the location/region/area does not specify or if the gm overrides". In SB1 and SB2.
11. **Answered** (Francis, 2026-12-22 03:47 UTC, scn-14), traps: "Springing traps is manual by gm, not automatic"; traps get a design session. In SB3.

### Readings to confirm (built this way unless Francis says no)
- The sun rises at the right and sets at the left.
- What is left of a hoard stays at the place.
- Dropping "Set the time" means that a wrong clock is fixed with Advance time and roll back only.
- Old shown texts do not carry over to the new player card (SB3).

### Order and size
- **First:** SB1, SB2 and M1. Then SB3. Then the rest side by side where they share no file. The rows that need `SceneTime.tsx` (SB2, SB7, SB10, SB11) run one after the other, after the Scene advance loop.
- **SB18 last.** The old Scene stays until the new one covers it, so the branch is always playable.
- **Tickets, estimate:** 18 low, 22 likely, 29 high; 9 of them are on the PC for their migration. Several rows are two tickets: the PC's database part, then the cloud's screen part.
- **The branch lives long.** It cannot merge to `main` before the packs are rebuilt, and the order says that loop 3 starts "after" this one. Read as: loop 3 starts when this loop passes sitting C on its branch, and both go live together. The driver merges `main` into the branch after each group of tickets, so that the branch does not drift.
- **Not checked at this step:** the wireframe with a screen reader; drag on a real iPad; how the page reads with a long real place text. The first ticket of SB3 checks the last with the longest invented text.
