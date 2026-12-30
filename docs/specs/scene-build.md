---
status: sitting B done, ready for tickets (questions answered 2026-12-21 and 22; written 2026-12-21 by `/to-spec`, typed by Francis 23:18 UTC)
loop: the Scene build (loop 2 of 3 in Francis's order of 2026-12-21: pack format, Scene build, pack updates)
rulings: `docs/design/rulings/scene-redesign-pack-2026-12-21.md` (srp-1 to srp-11); the sitting's items GM 1-113 and player P1-P62 (private notes repository, `scratch/scene-sitting/DESIGN.md`), restated here in full; pfs-2; scn-1 to scn-14 (the questions at the end); pts-1 to pts-28, `docs/design/rulings/scene-dungeon-movement-2026-12-22.md` (dungeon movement: SB20 to SB23, with SB5, SB8, SB10, SB14, SB16, SB17); pts-29 to pts-35 and trp-11, `docs/design/rulings/scene-last-pictures-2026-12-22.md` (the last pictures: SB8, SB20, SB21, SB23, SB24); trp-1 to trp-10, `docs/design/rulings/scene-traps-2026-12-22.md` (traps: SB24, with SB3 and SB14); gms-1 to gms-5, `docs/design/rulings/scene-gm-status-2026-12-22.md` (the GM's statuses: SB25, with SB12); atr-1 and atr-2, `docs/design/rulings/scene-encounter-end-2026-12-22.md` (the end of an encounter: SB7); nrs-1 to nrs-12, `docs/design/rulings/scene-night-rest-2026-12-22.md` (a night's rest: SB26, with SB11, SB16); sfm-1 to sfm-3, `docs/design/rulings/scene-folds-and-map-labels-2026-12-23.md` (folding sections: SB3, SB4; the labels on a map: SB5, SB20, SB21, SB23)
intent: docs/intents/2026-12-21-scene-build.md
mockups: `docs/design/mockups/december/97-scene-sitting-a.html` (pictures, one frame for each screen and state) and `97-scene-wireframe.html` (the approved wireframe, tappable). Approved by Francis 2026-12-21 20:52 UTC (GM and player, tablet); phone (97-H, 97-Q) by Claude the same day. Added later and approved by Francis: the Exploration switch (97-G46, 97-G47; 2026-12-21 23:44 UTC) and the timers (97-G48 to 97-G52, 97-P24 to 97-P30; 2026-12-22 02:05 UTC); their phone frames (97-H11 to 97-H14, 97-Q11 to 97-Q13) by Claude, 2026-12-22. Dungeon movement and the rule reader (97-G60 to G69, 97-P31 to P35; 2026-12-22; whose yes each has stands in `docs/design/mockups/index.md`). The last ones, approved by Francis 2026-12-22 17:10 to 17:17 UTC: 97-G61, G62, G63, G67, G68, P32, P34 and the new 97-G100 to G104; their phone frames (97-H21 to H25, 97-H50 to H52, 97-Q14 to Q16) by Claude, 2026-12-22, after `impeccable audit`. Traps (97-G70 to G75, 97-P36; 2026-12-22; "Readings on traps" at the end says whose yes each has), their phone frames (97-H26 to H31, 97-Q17) by Claude, after `impeccable audit`. The trap pop-up (97-G71 to G74) has the row of states that Francis chose at 17:19 UTC (trp-11). 97-G70 and G77 have no yes of their own; "Readings on traps", The pictures, says how they are built. The GM's statuses (97-G76 to G80, approved by Francis 2026-12-22 16:52 to 16:57 UTC, but not G77 by itself), their phone frames (97-H32 to H35, 97-H60 to H62, 97-Q40) by Claude, after `impeccable audit`. The end of an encounter (97-G81 and 97-G83, chosen by Francis 2026-12-22 17:00 UTC; 97-G82, the long name, drawn after it, no separate yes), its phone frames (97-H36, 97-H37) by Claude, after `impeccable audit`. A night's rest (97-G95 to G97, 97-P45, 97-P46) by Francis, 2026-12-22 03:52 to 17:09 UTC; 97-G98 by Francis, 2026-12-22 18:02 UTC (nrs-11); 97-G99 by Francis, 19:56 UTC (nrs-12); the phone (97-H45 to H48, 97-Q25) by Claude, 2026-12-22.
migrations: thirteen, M1 to M13 below, and one for the go-live (#2176). Each is built and tested on the PC (Home One).
order: starts after the pack format loop is on `main` (PR 1570). M1 starts after #1193 is on `main`. Rows that change `src/app/SceneTime.tsx` start after the Scene advance loop is on `main`.
go-live: together with the rebuilt packs (Francis, 2026-12-21 21:02 UTC). No fallback for an old pack.
tickets: (from /to-tickets)
---

# Spec: the new Scene (GM, player, phone)

The GM reads the book's own words on one card and taps them to act. A few large tiles hold everything else. Players see only what the GM has shown, and they can vote, suggest a move and follow their quests. The phone holds the same Scene in one column. Every example is invented (hard rule 2). Frame ids start with 97: G is the GM's tablet, P the player's tablet, U the upright tablet, H the GM's phone, Q the player's phone.

**In plain words, for Francis:**
1. This builds the wireframe you approved. Nothing in it is redesigned here.
2. The database gets thirteen new pieces: what you have shown, pictures, votes, timers, suggestions, rest for the whole party, put-away notices and hooks, the Region switches, giving part of a stack, the planned way on a dungeon map, six door states, a trap's state with its alert, and a night's rest.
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
| SB3 | The place card | The book's words, rows with eyes, boxes and tables. Each heading folds its section. | 97-G1, 97-H2; the folding sections: 102-G1, 102-G2, 102-H1; a trap's row: SB24 |
| SB4 | What a box opens | Creature, person and item sheets, magic item rows, a shown picture, "Who slipped?", a table's rows. | 97-G29 to 97-G34 |
| SB5 | Finding a place | Breadcrumb, Areas, Locations, reading ahead, the map pop-up. | 97-G35 to 97-G38, 97-H8; the map tile with its labels: 102-G1; in a dungeon SB20 |
| SB6 | Caller, Weather, Light | Three tiles and their sheets (the GM's Light tile goes: tsr-54, #2357). | 97-G5 to 97-G10, 97-H5, 97-H7 |
| SB7 | Encounter | The sheet, the run, the panel, Resolve. | 97-G11 to 97-G21, 97-G45, 97-H3, 97-H6; the panel with its results: 97-G81, 97-G82, 97-H36, 97-H37; after it: 97-G83 |
| SB8 | Rules, Region | The Rules tile opens a placeholder, Region (Knowledge and Rules, with two switches) and Adventure. | 97-G67, 97-G68, 97-G69; the switches: 97-G24 |
| SB9 | Give and treasure | The one Give sheet, Treasure here, part of a stack, Destroy. | 97-G27, 97-G28, 97-G30 |
| SB10 | Move on and time | Next turn, Travel, Advance time, roll back. | 97-G3, 97-G4, 97-G25, 97-G26, 97-H4 |
| SB11 | Rest | On an expedition: all or none, answered by the caller. | 97-G39, 97-P19, 97-P20 |
| SB12 | Marching order | One file, front at the right, drag to change. | 97-G1, 97-P1, 97-P3, 97-P4 |
| SB13 | Hooks and rumours, GM | One sheet to tell them from. | 97-G41 to 97-G44 |
| SB14 | The player's Scene | Its tiles, its card, browsing, notifications. | 97-P1, 97-P2, 97-P21 to 97-P23, 97-Q1, 97-Q2, 97-Q4, 97-Q10; the trap's alert: 97-P36, 97-Q17 |
| SB15 | Votes | The caller asks, players answer in secret. | 97-P5 to 97-P8, 97-P24, 97-P25, 97-P28, 97-P29, 97-Q11, 97-Q6 |
| SB16 | Suggestions | Rest, Wait or Travel, to the caller, then to the GM. | 97-P13 to 97-P17, 97-Q5, 97-Q8 |
| SB17 | Quest, Adventure, Light, summary | The player's four other sheets. | 97-P9 to 97-P12, 97-P18, 97-P35, 97-Q7, 97-Q9 |
| SB19 | Timers | The GM starts, pauses and stops a timer for the table, pauses a vote, and sets the vote's length. | 97-G48 to 97-G52, 97-P26, 97-P27, 97-P30, 97-H11 to 97-H14, 97-Q12, 97-Q13 |
| SB20 | The dungeon map | The GM draws a plan; Next turn carries it out. The key's eyes show rooms. | 97-G60 to 97-G62, 97-G65, 97-G100, 97-G103, 97-H21 to 97-H23, 97-H50, 97-H52; the labels on a pack's own picture: 102-G3 |
| SB21 | Doors | Six states. A tap shows the state, then only the actions that fit it. | 97-G63, 97-G101, 97-H24, 97-H51; the open door: 97-G60, 97-P31; the broken door: 97-G102; out of sight: 97-G104 |
| SB22 | Stairs and the way out | A small group at the stair. Relocate party is the fast way out. | 97-G64, 97-G66, 97-H25 |
| SB23 | The players' dungeon map | A blank map that opens as they explore; two door looks, a line as a suggestion. | 102-P1; 97-P31 to 97-P34, 97-Q14 to 97-Q16, without their room numbers |
| SB24 | Traps | The GM taps a trap's name, sets its state in one row, and picks who is caught. Each player who is caught gets a notice. | 97-G70 to 97-G75, 97-P36, 97-H26 to 97-H31, 97-Q17 |
| SB25 | The GM adds a status | Big rings on the Player tab, the GM's + at their end, one list with a time, a custom status. | 97-G76 to 97-G80, 97-H32 to 97-H35, 97-H60 to 97-H62, 97-Q40 |
| SB26 | A night's rest | Rest offers One turn or Until morning. The GM runs one check, then taps who slept well after a broken night, or after a quiet one where the setting asks for a sleep roll. | 97-G95 to 97-G99, 97-P45, 97-P46, 97-H45 to 97-H48, 97-Q25 |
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

**The dungeon map**
87. As a GM, I want to draw where the party goes and see where this turn ends, so that I tell the walk before it happens.
88. As a GM, I want Next turn to carry out the plan with the time, the lights and the checks, so that one tap plays the turn.
89. As a GM, I want to move the party with no suggestion from anyone, so that the table can say it aloud.
90. As a GM, I want a tap on a door to tell me its state and what can be done, so that I answer the players at once.
91. As a GM, I want to show a room, or the whole level, with an eye, so that a found map or a rumour reaches the players.
92. As a GM, I want a shown level to keep its secret doors and what lies behind them dark, so that the map gives nothing away.
93. As a player, I want to draw a line on our map, so that the caller sees what I mean.
94. As a caller, I want to pass a player's line on, or draw my own, so that the GM sees our wish.
95. As a player, I want a blank map that opens as we explore and shows which doors are open, so that we find the dungeon ourselves (sfm-3).
96. As a player, I want my own chances beside the rule, and nobody else's, so that I choose for myself.

**Traps**
97. As a GM, I want a tap on a trap's name to tell me its kind, its state and its chance, so that I run it at once.
98. As a GM, I want to spring a trap on the people it catches, with each one's damage and effects, so that one tap brings it into the game.
99. As a GM, I want a sprung trap to stay sprung until I arm it again, so that I do not run it twice.
100. As a player, I want a notice that a trap caught me and what it did, so that I know my new hit points and effects.
101. As a player, I want the app never to tell me of a trap that the GM has not shown, except that one caught me, so that the table finds it.

**The GM's statuses**
102. As a GM, I want a character's statuses as big rings, so that I read them at a glance.
103. As a GM, I want to add a status with one tap from a list, with its time, so that the game does not stop.
104. As a GM, I want a status of my own words, so that the story is not held to the pack's list.

**The end of an encounter**
105. As a GM, I want the encounter rules one tap away in the panel, so that I can run a fight, a talk or an escape.
106. As a GM, I want to end every encounter in the same way, however it went, so that I have one thing to learn.
107. As a GM, I want to count an encounter's time myself, so that no turn passes that I did not tap.

**A night's rest**
108. As a player, I want to suggest a night's rest, so that my spells come back without ending the expedition.
109. As a GM, I want one check for the whole night, so that a night takes a minute at the table.
110. As a GM, I want to tap who slept well after a broken night, so that healing, spells and the setting's effects follow without a rule book.
111. As a GM, I want to start a night myself, so that it does not wait for a player's tap.

## Implementation Decisions

### Rules for the whole Scene
- **Tiles.** Every tile is a raised button (light: a lighter fill and a soft shadow; dark: the ink at 11% over the page, and a stronger shadow). A new named part in the Components inventory, with these variants: quiet, glowing, open (ink ring), accent. The place card is the only tile that is not a button. New colours and shadows are tokens (hard rule 7).
- **Tile words** never end in "…". All words in one row shrink together from 24 px to 16 px, the icon with them. A word that still does not fit then wraps between words, never inside one. "Roll for weather" must shrink before it wraps (the wireframe gets this wrong in 97-G9).
- **A tile that opens tiles** (Caller, Region, Move on) shows them under its row. A second tap hides them. They have no ✕.
- **One glow at a time.** While the encounter panel or a notice glows, the Encounter tile does not. Glow shows in both light and dark mode, and stands still under reduced motion.
- **Sheets** fit their contents. The close is one plain ✕, 44 px. The source line is at the foot. On a phone every sheet comes from the foot, at most 90% high (the status list and its Custom form are always 90%: SB25). A sheet opened from a sheet keeps its own form (`SheetScope`, CLAUDE.md).
- **Characters** are avatar circles.
- **A drawn frame wins over a general rule of the write-up** where they differ. One case: the encounter panel opens with Start encounter and Done (97-G13), although the write-up says a tap on Danger starts the encounter "at once" (it opens the panel at once; Start encounter begins the run). A title, or the small line above it, is not such a case: none repeats what was just tapped or where the GM is (pts-7; the frames, and what goes from each: #1745).
- **Faults found on the drawings, to build right:** breadcrumb links 44 px high; stat labels, "Party here" and the selected "Hooks · N" pill at 4.5:1 contrast in both modes; the words on the accent tile use `--on-accent`; the quiet eye 3:1; no button inside a button (a box with an inner stat box is two buttons side by side in the page's structure); one hidden page heading for screen readers.
- **Blocked actions** stay tappable and say why (hard rule 10). `aria-disabled` only.

### What is already built, and is used
- `encounter.meet`, `encounter.queue`, `encounter.start`, `encounter.surprise`, `encounter.distance`, `encounter.initiative`, `encounter.reaction` (`src/modules/expedition/encounterPlay.ts`); `place.set` for Relocate party; `place.moveOn`; `time.advanceBy`; `xp.addToParty`; `find.give`; `inventory.giveAway`; `hook.send`, `hook.seen`, `rumour.give`; `weather.enter`, `weather.correct`; `light.light`, `light.douse`; the How-many prompt; the status rings and their details; the level-up pop-ups (page 75, no change).
- The pack format loop's readers: `bookRowsOf` (the marked blocks), `levelsAt`, `travelFor`, the magic item rows, the picture reader, a hook's `suits` and `giver`, `rulesFor: "adventuring"`, and the import's no-notes choice. Only `bookRowsOf` is on its branch today; the rest must be merged before the row that reads them starts.

### SB1: the way of exploring
- **One reader** answers Dungeon, Wilderness or Waterborne for a group's place. The light warning, the rest rule, the run's rules (distance above all), the Travel times, the Light or Weather tile, and the turn's length read it, and nothing else decides it.
- **Where it comes from.** No pack field says "inside" or "on water" today (07 has only an Area's `mode`: `dungeon`, `pointToPoint`, `settlement`). This spec adds one optional field to a place and to an area: `exploration`: `"dungeon"`, `"wilderness"` or `"waterborne"`. The nearest one up the place's chain decides. **The GM has a switch** (scn-2, scn-12): a ⋯ row "Exploration" with the current way beside it (97-G46). It is always there: where no mark covers the place the GM chooses, and where one does the GM may override it. A tap opens Dungeon, Wilderness and Waterborne; one tap sets it and closes (97-G47). The choice is kept for that place and the places inside it, in the campaign (with M4), is logged, and has Undo. The nearest answer up the chain decides, the pack's or the GM's; on the same place the GM's wins. To pick the way the pack gives ends the override, so the pack's mark decides again. Until the GM chooses, an Area played as a dungeon is Dungeon and everything else is Wilderness. So a point-to-point area stops being a dungeon by default, and a pack marks its inside places `dungeon`. A mark that a later pack update brings wins over a choice made where there was none; an override of a mark stays until the GM ends it, so M4 keeps which of the two a choice is. Francis approved both drawings on 2026-12-21 at 23:44 UTC; they are not in the wireframe. 07, the checker and the pack-creation skill get the field in this row; the pack updates loop fills it.
- **In a settlement** the same rule holds: the GM's override, else the pack's mark, else the GM's switch, else Wilderness. An Area's `mode: settlement` is not a way of exploring. So a fight in a town with no mark starts with the wilderness rules, but at the distance of the setting's settlement mode, where the pack gives one (#2049). The encounter's sheets do not name the rules in use (scn-13); the GM sees them in the ⋯ menu's Exploration row. A pack marks the settlement's own place `wilderness` once, and `dungeon` only on a place inside it that needs a light of its own (#1943); the pack updates loop does it.
- **Where the group's place is not known** the expedition's method answers: a setting's own turn mode is a Dungeon. A place with no mark, in an Area that is not played as a dungeon, has its distances in yards (#1655).
- **Travelling in darkness goes.** Nothing reads or writes the campaign setting any more. The stored value stays where it is, unread; no migration. Players' "No light" shows in a Dungeon only.
- **Readers to change:** `darkness.ts`, `Darkness.tsx`, `SceneTime.tsx` (the switch, the reminder, the day's light words); `modes.ts` (`pointToPoint`, whose turn unit makes it count as a dungeon, and `settingModeFor`), `procedure.ts`, `encounterSequence.ts`, `stripSteps.ts`, `areas.ts`, `sceneTop.ts`, `EncounterCardRun.tsx`. The ticket searches again and lists each line, toast and log sentence that prints a turn, a rest or a distance.

### SB2: the frame
- Header: the menu and notices at the left; "Session N, turn N"; the time diagram in the middle; "Day N, D Month"; ⋯ and "!" at the right. No place or adventure name. The top 24 px is empty on every screen of the app. The Messages button stays hidden.
- **Time diagram:** 54 px high; sun by day, moon by night, at the hour; 12 faint dots; a faint line. It rises at the right and sets at the left. It is one picture with a spoken name ("Afternoon, 15:20. Advance time"). A campaign clock without hours shows the diagram at its part of the day.
- **⋯ menu**, in this order: Start or End expedition; Start or End session; Rest (on an expedition only); Camp (only where the way of exploring has a camp, until the wilderness is designed; #1670); Grant XP; Advance time; Timers (SB19); Split party; Hooks and rumours; and the way of exploring (SB1), always there (scn-12). The rows between expeditions, and "Players still see…": `06`, Scene header. Gone from it: Encounter tables, Procedure, Exploration method, Advance by, Reminders, Travelling in darkness, and the lines that explain. Their screens go only where nothing else opens them (SB18).
- **Start expedition** (scn-9) asks Where. It asks for the way of exploring, Dungeon, Wilderness or Waterborne, only where neither the picked place nor a place above it has a mark. The row then starts on SB1's default, so Start needs no answer to it, and the choice is the GM's switch for that place (SB1, M4), written in the same request, also for a place made at Start ("Other"). `expedition.start` still stores a mode, which the app now picks: Point to point where the place's Area has that `mode`, as today; else the setting's first mode stepped by turns for Dungeon, by days for Wilderness and Waterborne; else the setting's first mode. With a mark, the sheet has no such row, and that is the normal sheet; the GM overrides a mark from the ⋯ menu, not here (scn-12). "Exploration method" and its line "Set by …" go. "Who goes" comes with the settlement loop (`town-settlement.md`, SM2), because only that loop records who stays in a settlement; until then the whole party goes, as today. The frames are 97-G53 (a mark), 97-G54 (no mark) and 97-G55 (the first version, without Who goes; on a marked place it has no Way of exploring row either); Francis approved them on 2026-12-22 at 03:37 UTC. They replace 88-5. The page behind the sheet and the picture beside the place are stand-ins.
- **GM notices** sit above the place card at the left, one short glowing tile each, closed by its ✕ or a tap: the rest's answer, a vote's result, the caller's suggestion, a running timer (SB19), a night's rest (SB26).
- **Layouts:** two columns at 1180 and 1024; upright per 97-U1 (its layout only); PC the same two columns, wider (not drawn: the first built picture at 1440 goes to Francis at sitting C); phone per 97-H1 and 97-H2, whose order is fixed: header, notices, tiles, marching order, encounter, place card, map, bottom tabs.
- **A split party:** the page shows one group, chosen as built. Its tiles, card and notices are that group's.
- **In a settlement and in downtime** the page keeps today's town parts under the new header, tiles and place card (scn-5), until the town loop redraws them. The two town switches (Out and about today, Active tonight) and Next part of day stay too. The ⋯ menu's order leaves room for the town loop's "View the Settlement tab".

### SB3: the place card
- It draws `gm.text` through `bookRowsOf` and nothing the app rewrote (srp-1): read-aloud, then the ➽ rows with their ▸ lists, then danger, encounter and location rules, then the reference boxes (people, items, tables). Bold and underlined words are emphasis. A name that the pack links is a link where the packs can open it: a place opens read ahead, a creature its stat block, a person their sheet, a thing what its box opens, a table its rows; any other is plain words (Francis, 2026-12-28; it replaces srp-1's "never tappable" for a linked name; #2355). No book-mode switch. The source line is at the foot.
- **Each heading folds its section** (sfm-1; 102-G1, 102-G2, 102-H1; #2038). Every section starts shut, at each place and for each group anew; nothing is stored. What stands above the first heading never folds. A shut heading says how many of its rows and pictures players see: "2 shown". The words, their order and their eyes stay as they are.
- **A picture or a diagram of the book stands inside its section** (sfm-1; 102-G2; #2043, its pack fields #2046), above the section's words. A shut section shows a small copy of its first one at the right of its heading. A picture of type `art` has SB4's eye. A cut of the book's page (`crop`) has none and never reaches a player.
- **An eye on each block that has an `id`.** Shut is hidden, open is shown. A tap shows or hides the row for the group on the page, at once, with Undo.
- **Migration M1: what was shown.** A new command stores the show of one row: campaign, place, group, the row's id and **the row's words, copied by the database from the pack's entry**, never sent by the GM's device. A creature's row stores its name (its name for players, where the pack gives one) and its words. A person's row stores only the name and the pack's description for players (spb-1, spb-2; #2058). Neither ever stores a `statLine` block. A table stores only the row the GM tapped, after the table's title for players, else its printed title (#2092). A Danger box is refused. A row keeps its words if the pack is updated later; hiding and showing again copies the new words.
- **A trap's reveal follows the new eye.** Whether players may learn that a trap was sprung is #1193's rule. The one exception is the alert of a player who was caught (SB24), which names no trap. It is not on `main`: it waits on branch `fix-1193-trap-answer` (its function there is `private.trap_revealed`, which reads the old `piece_shows`). On `main` today an answer reaches players at the next Downtime. #1193 merges first; if it has not, M1's ticket stops and says so. M1 then makes that function count a show of the trap's row; a show in the old store still counts, but only for an answer with no row (#1668; The link, below). The four rules of #1193 stay: a show on any visit counts; hiding the row later changes nothing; Undo of the show hides the answer again; a trap with no description for players stays the GM's. So M1 keeps the record of a show after a hide, and tells a hide from an Undo.
  - **Who learns it.** Only the players the row was shown to: the group of the show. A row shown to group 1 tells group 2 nothing. This is narrower than the branch, which tells the whole campaign.
  - **The link.** Nothing ties a hazard to its row today (`hazards[]` has a name and a look; a block has an `id`). This spec adds one optional field, `row`, to a `hazards[]` entry: the `id` of the block that describes the trap to players. The checker refuses a `row` that is not a block of the same place, or that two hazards share. When the GM springs a trap (SB24), the database reads the hazard's `row` from the pack's entry and keeps it with that line. It then compares that `row`, at the answer's own place, with the shows. It never matches by the hazard's number or name, because a pack update can move one and two hazards can share the other. An answer kept without a `row` follows the branch's rule for old shows only. A `public` mark (scn-11) is never a show of a trap's row. 07, the checker and the pack-creation skill get the field with M1; the pack updates loop fills it.
  - **The trap card** (82-8) has no place on the new Scene: SB24 takes its place, and its code is gone (#1693). Where Hidden here (`src/app/HiddenHere.tsx`) stays, its eye on a hazard shows the same row; page 97 does not draw it. Players then read that row on their place card, as from the row's own eye, and no other words of the hazard (Francis, 2026-12-28: "The book's row about the trap"; #2346). What follows a show of the row (A trap's reveal, above) follows it from this eye too. A hazard with no row the GM can show keeps a shut eye, which says why; one whose row is a table has an open eye while a row of it is shown, and those rows' own eyes show and hide them.
- The players' read of the Scene returns only these stored words, for the player's own group, in the book's order. It never returns that other rows exist.
- The stored shows of the old pieces (`piece_shows`, `knowledge_shares`) stay in the database. The new player card does not read `piece_shows`. It does read what is shared of a place's Knowledge and rules (rgs-2; SB8, SB14). Places visited before the go-live then show none of their rows to players until the GM opens an eye. This is accepted with "no fallback for old packs"; the release note says it.
- **A settlement is the one exception** (scn-11): what the pack marks public there shows to players on arrival, with no eye tapped. Everywhere else nothing shows until the GM shows it. The settlement loop builds the exception (`town-settlement.md`, SM6), because the `public` mark is its field. Until then a town's places keep today's eyes (`town.showPlace`). The mark makes known that the place is there, with what `town.showPlace` shows of it. It opens no row of the book's words: a row shows only by its eye, through M1, in a settlement too.
- **Notes** leave the card: they open from the Caller tile (SB6). "Recently" leaves both Scenes.

### SB4: what a box opens
- One tap, one action, by the block's `tap` mark: danger → the encounter panel with that creature and number; rule → "Who slipped?"; table → its rows; person → the person sheet; item → the item sheet; a row that hides treasure → Treasure here.
- **"Who slipped?"** takes its title and its button's words from the rule. Several people can be picked. The tap applies the rule's effect to each (a status, a hit point change) in one logged change with one Undo. A rule with no effect the app can apply logs who it hit, and the button says the same.
- **Creature sheet:** the picture with its eye, the pack's box word for word, one Fight. **Person sheet:** the pack's box, Carries rows with Give, Fight and Hire. **Hire** (scn-4): it asks one thing, who the employer is; a tap on a character's circle adds the person to the party as that character's hireling, with their stats and what they carry, as one logged change with one Undo (Francis, 2026-12-22 03:00 UTC; before, it asked nothing). The employer is stored as today, in the hireling's `employerActorId` (04). The GM types the wage later on their sheet. **The step's picture is not approved:** Hire's screen part waits for Francis's yes on it; its data, rules and tests may be built first. What they carry then leaves the place's treasure. A tap on Hire for someone already hired changes nothing and says so. It uses the built way of making a hireling; if the stats or the gear cannot go in with it as one change, the ticket adds that to M5. **Item sheet:** the pack's box, Destroy and Give.
- **Magic item:** a row for the name and for each property, each with its eye. Until the name is shown, players see the plain face name everywhere the item shows: their Pack, the place card, toasts and the log. That name is the one the book gives the thing, not the name of the setting's item it is tied to (#2075). The spark stands before the title once any row is shown. **Migration M2** stores each shown row for the item, and copies the words as M1 does. It extends the built item truth (`show_item_truth`), which shows the whole truth at once: an item already shown in full stays shown in full. When the last property is shown and the name is not, nothing else opens by itself.
- **Picture. Migration M3:** showing copies the picture from the pack's files into the campaign's, with its alternative text, because players may not read a pack's files. Players get a tile with the picture only. One tap puts it away, for that player. Hiding it removes the tile for all. A pack's map or diagram that a new version makes a picture can't be shown before the new version's file is in (#2082).
- A shown picture's file name must not name the creature.

### SB5: finding a place
- The region's name opens Areas; the area's name opens Locations. Both use the map key's rows. A tap on an area opens its locations inside the sheet. A tap on a location reads it ahead.
- **Reading ahead** shows "Back to the Scene" and "Relocate party". Relocate moves the group at once with no time passing (`place.set`), and Undo. It counts as an arrival (treasure, shown again), through the arrival step of the Scene advance loop.
- The map tile has no words and no zoom. A tap opens the map with its key. In a dungeon, on a level that keeps a grid, it opens the dungeon map (SB20) in place of 97-G38 (pts-8).
- **A map may hold two pictures** (sfm-2, sfm-3; #2044, its pack fields #2046): the GM's, with the names of the rooms on it, and the players', blank. The tile and the pop-up show the GM's. The eye shows players the blank one only. A map with no blank picture is not offered to players as a picture. The GM can take back a labelled one that players were sent before.

### SB6: Caller, Weather, Light
- **Caller** shows the caller's name or "No caller", and opens Elect caller and Notes. Elect caller: one circle each, and a dotted "No caller"; a tap sets it and closes. Stored where it is today (`campaigns.settings.caller`).
- **GM Notes:** one writing box for the place on the page. It saves as the GM types, into the place's own notes. The app menu gets "GM notes": the places with notes, newest first. The clean-up of notes that old imports filled is the pack updates loop's.
- **Weather** shows the weather's name only. A tap opens its rule and "Change weather". The stored words hold a link mark's label, never its id (#2072). It asks for a roll at the start of each day and each session unless the pack says otherwise.
- **Light** has no tile on the GM's Scene, in a Dungeon neither (tsr-54, #2357; **ruled, not on `main` yet**): the marching order shows it. The player's tile stays (SB17). As built before: it takes Weather's place in a Dungeon, glowing while someone in the group has a light, else dark, and its sheet is the one of page 93, 93-21.

### SB7: encounters
- **The tile** glows while an encounter check is due. A tap opens Table, Location or Ad-hoc ("Under construction"). In Table a row's tap opens the panel; in Location the GM picks one or more, then Start encounter. It opens at its first step each time.
- **The run:** Surprise → Distance → Initiative → Reaction. Each answer moves to the next. ✕ ends the whole run and keeps the answers given. No Back, no step count. Each sheet shows only the rules for the current way of exploring (SB1), and does not name it (scn-13): the sheets stay as page 97 draws them. A step the setting does not have is skipped.
- **The panel** is above the place card. A tap on the shrunk card swaps them. It shows a box for each creature or person, a row for each treasure with Give, then the results. Reroll starts the run again. Resolve encounter ends it. Until an answer stands, its foot is Start encounter and Done (97-G13); from the first answer on, also after a run closed with ✕, it is Reroll and Resolve encounter (reading 5). Done ends the encounter with no XP and no treasure step.
  - **Its head** (97-G81, 97-G82) is one line: the encounter's name and, in the top right corner, the book icon (atr-1). The panel has no ✕ (reading 1). The line stays in view while the panel scrolls. A long name wraps beside the icon. The word "Encounter" over the name (97-G13, G19, H3) goes (pts-7, #1745).
  - **The book icon** is the Rule book of `06`, Components, with that part's tap area (the drawing has 48 px). Spoken: "Encounter rules". It opens the rule reader (97-G69, SB8) at the setting's encounter rules, whole: the text that `encounterRulesOf` (`src/app/encounterRulesOf.ts`) reads today. Where that finds none there is no icon. The rules on fighting and escaping are in the reader's list. The party's figures stand over the text only where the pack gives them, as for every rule there. Closing the reader changes nothing. The icon replaces the built "Encounter" link (es-3). Until the rule reader is built, the icon opens the built pop-up of the same rules (`EncounterRulesPopUp`). The run's sheets show their own rule words and have no icon (reading 6).
  - **After the last answer** the panel opens at its results, with the foot in view (97-G81; reading 2), not at its top as 97-G19 draws it.
  - **On a phone** (97-H36, 97-H37) the name is 24 px, and Reroll stands above Resolve encounter, each the full width. This replaces the wireframe's two buttons side by side. A thin line parts the head from what scrolls under it. A stat's label and its number stay on one line. The results' labels take a column of 88 px, so that "No one surprised" keeps one line.
- **After the reaction** the players say what they do, and the table plays it. Fight, talk and escape have no button in the panel and no new log line (pts-1, pts-3). Every log line that an encounter has today stays. Fights, morale and chases are not in this loop (reading 4).
- **Resolve** is the one end once the run has an answer, however the encounter went; the app does not ask how. XP first: a stepper for each kind of foe, starting at the number met, and Additional XP. The GM counts foes that were outwitted, captured or scared away like foes killed (reading 3).
  - **The XP goes to party XP** (`xp.addToParty`, as built); nothing is shared out here (05, Party XP). So 97-G20's line "Each of 6 characters gets 5 XP" goes. The built words on where the XP goes stay behind their ⓘ (`FOES_XP_LEAD`, `src/app/FoesXp.tsx`; reading 7).
  - **What the built Foes' XP has stays** (lu-34 to lu-36): the pack's words on which endings pay, where it has them; "No XP in the pack"; a dice count at its average; the toast "Added 35 XP to party XP." with Undo.
  - Then Treasure: what was not given. A commit or a Skip on one tab opens the other; after both, the encounter ends and the place card is back. Leaving with ✕ ends nothing.
- **No time passes by itself** (atr-2; 97-G83). When an encounter ends the app adds no turn and offers none: no notice and no toast about time. The one exception is a night that the encounter broke (SB26). The toasts of the XP and of the end, with Undo, stay as built. The GM taps Next turn, which also carries out a drawn plan, or Advance time, which does not (SB10). This holds until the combat loop, which looks at it again.
- "Two tide crabs" with a count rolled on the table: the GM's number is set in the panel's box, as built.
- **Each creature has its own hit points** where the place gives them, all in one box (chp-1 to chp-7, #2010). A `contents` line with an `id` is a group that stands apart; a Danger box that names the group meets that group only (#2096).
- **In a settlement** the same tile, run, panel and Resolve are used (scn-10); there is no second encounter pop-up. The settlement loop adds a "Who" step before the run (`town-settlement.md`, SM11). For that, one function answers who is in an encounter, and the run, the panel, Resolve and the players' read all ask it. In this loop it answers the group, as today, and nothing new is stored.
- **Readers of the old run:** the encounter card in the "!" pop-ups, the notices, the log and the players' Scene line. Each opens or names the new panel.

### SB8: Rules, Region and Adventure
- **The tile** (pts-5, pts-6, pts-29; 97-G67). The GM's d20 tile reads **Rules**. It opens three places of one width: a placeholder, **Region** (a map icon) and **Adventure**. The placeholder is the wizard hat with no word. It is a picture, not a button, until it gets a purpose (reading 11). The players' tiles do not change (reading 11).
- **Region** (pts-29; 97-G68) opens one sheet with no title and two tabs, Knowledge and Rules. It opens on Knowledge (reading 11). The close button stands on the tabs' line. The Rules tab holds the two switches as 97-G24 draws them (reading 11). 97-G22 and 97-G23 are replaced.
- **Adventure** (97-G69) opens the rule reader of SB17 for the GM, with the whole party's figures in one table over the rule. No best figure is marked. Only the GM gets this table (pts-4, pts-5).
- **Knowledge** and **Rules** show the book's sections by level, narrowest first (`levelsAt`), and leave out a level with nothing of its own. Of several encounter rules only the narrowest shows (srp-9). The area's arrival read-aloud is not knowledge.
- **A level's short facts** ("Tides. Two a day.") stand first under its name on Knowledge, with no heading and no eye (rgs-1). A level with facts alone shows too.
- **An eye stands at the right end of each heading**, on Knowledge and on Rules, the place card's eye (rgs-2). There is no count and no line under it. A tap writes at once, with Undo in the log.
  - A Knowledge section starts shut (rgs-3). Open, it is shared with everyone in the campaign, a split party's other group too (`placeKnowledge.share`; #1924, in place of ppf-3).
  - A rule starts open, as built (mc-51, rgs-3). Shut, it is closed to every player (`placeRule.eye`). A rule that the book keeps for the GM has the crossed eye, and its tap says so.
  - No migration: both stores are built (`knowledge_shares`, `place_rule_switches`).
- **Migration M4: the two switches.** Encounters and Resting are set for the region or area the party is in. Off means: no check falls due, no glow and no check at Move on; or no rest falls due. It extends the built switches (`place_rule_switches`), which know one rule at one location today. The narrowest set switch counts. The Encounters switch takes the place of the older one on a place's own check (rg-5, rg-5a; #1680). All readers go through one function: the step's schedule, the step plan, Move on, the rest flow, and the tile.

### SB9: Give and treasure
- **One Give sheet for the whole app** (srp-8): the party, hirelings, animal companions, and "Someone else" as rows with circles; Send to party stash; Give. It replaces the Pack tab's Give sheet and its stacked foot (page 96, `src/app/ItemMoves.tsx`); Drop and Move keep theirs. "Someone else" then asks who, as built. A person who is too loaded can still be given to, with the built warning.
- **Part of a stack:** the sheet's title holds the count for a stack of two or more, "Give − 3 + dry rations", starting at all (pkb-5, Francis, 2026-12-22, `docs/design/rulings/pack-tab-2026-12-22.md`; page 100, frames 100-P13 and 100-Q13). No How-many prompt comes first. What is not given stays where it was.
- **Migration M5:** the database's give takes a number of units and accepts an animal as the receiver; the hoard's record of what was sent holds how many of each row; and Destroy for an item found at a place marks its units as gone. Destroy on a carried item is the built removal. Each has Undo. Two GM devices that give the same units at once: the second is refused with how many are left.
- Treasure here has one row for each stack and "Send all to party stash", one logged change and one Undo.

### SB10: Move on and time
- **Next turn** moves one turn of the current way of exploring. In a dungeon it also carries out each group's plan (SB20), from this tile and from the map. It shows no toast with Undo: the GM undoes it from the log, or rolls time back (pts-14; that this holds for every Next turn, the Scene advance loop's built toast included, is reading 2). A refused Next turn still says why.
- **In a dungeon,** on a level that keeps a grid, Travel opens the dungeon map (pts-8, pts-9). Everywhere else a tap on a way moves the party and the clock at once; nothing is planned (pts-10). Wilderness, water and point-to-point keep this until Francis designs them (on hold). **Ruled, not built** (tsr-55, #2454): the list of ways has the title "Move on", with no number of feet a turn and no Familiar ground.
- **Travel** lists the ways on with the time for that way of exploring (`travelFor`), and what is in the way. A way with no time reads "no time given" and moves the party with no time. A tap moves the party. Beside a way there is no "Somewhere else". With no ways on, the sheet says so and has one row, "Somewhere else – no time passes" (twe-1): it opens the place picker, and the pick moves the party with no time.
- **Advance time:** one stepper and Turns, Hours or Days. It moves the clock only; it carries out no plan (reading 1). "Set the time" goes.
- **Roll back** (below zero) undoes whole moves of the clock, newest first, each as its own Undo with everything it did (the Scene advance loop's Undo chain). It adds up moves until it has the time asked.
  - A move is never cut. If the time asked ends inside a move, the tap explains and changes nothing: "The last move was 6 turns. Roll back 6 turns or more."
  - If a move cannot be undone because of a later change, the roll back stops there and says what it did take back and why it stopped.
  - It takes back what the moves did, a plan carried out by a Next turn included, and only that. What people did in that time (a purchase, a wound) stays, as with Undo today.
  - Its toast has no Undo. Advance time puts time forward again (hard rule 4: each Undo is a logged, reversing event).
- Every move goes through the Scene advance loop's function. No tile gets its own copy.

### SB11: rest
- **On an expedition only** (scn-8). In a settlement, between expeditions, each character rests for itself: no caller answers, and M6's command is refused for a group with no expedition open. The settlement loop builds that rest (`town-settlement.md`, "Rest here" on a place: ts-30, SM9). Until then rest between expeditions stays as built, and the ⋯ menu shows Rest on an expedition only.
- **Migration M6:** rest has one answer for a group on an expedition: rest or push on. The caller's player gives it for everyone; the database checks that they play the caller now. The GM may answer too. It writes each character's rest as today, so statuses, the log and Undo keep working.
- ⋯ Rest opens the Rest sheet first (SB26). Its "One turn", or a rest that falls due, puts "Rest due" on the caller's screen, with the rule. With no caller, every player gets "Elect a caller", and it changes to Rest due for the new caller once the GM sets one. The GM gets "Party rests." or "Party pushes on."
- While Resting is off for the region, nothing falls due; ⋯ Rest still works.
- **⋯ Rest never moves the clock.** It opens the answers; the GM's Next turn applies them, as today (`restFlow.ts`, `stepPlan.ts`).
- **Readers of the old answers for each character:** the rest pop-up, `restFlow.ts` ("N of M answered"), the step plan, `clockLog.ts`, `campRestStatus.ts` and the "!" item. "Who rests" is always everyone.

### SB12: marching order
- One file, front at the right, on both Scenes. Drag changes it: at once for the GM; after a hold for a player. Players also have "Edit marching order", a list with up and down for each row; the GM's keyboard path is the same list. A tap on a circle: the GM opens that character's Player tab (only once the GM's + is there: SB25, Order rule); a player opens their own tab, or another's summary.
- No side by side and no ranks. Stored orders keep their rows of one to three; the reader puts them in one file, front row first, left to right. The next change writes rows of one. No migration.
- **Readers of ranks:** the players' Scene read, the light's reach, the encounter's fight order, the log's sentence, Split party.

### SB13: hooks and rumours, for the GM
- ⋯ Hooks and rumours: every pack of the campaign, the adventures first and the setting rules in a section of their own below (#2087); their hooks and whether given; places, their rumour tables. A row opens "Who hears it?": the party, or one character. True or false shows to the GM only. The tick shows a rumour already heard.
- **Migration M7** (with SB14 and SB17): a send stores the party's place and the day; a put-away mark for each player and notice; an archive mark for each player and hook. A hook's `suits` line and a rumour's true or false mark never leave the database for a player.

### SB14: the player's Scene
- The same frame. Top row: Caller, Weather, Light. Bottom row: Quest, Adventure, Move on. ⋯ holds "Edit marching order" only. **Ruled, not built** (tsr-56, #2452): "What we know" and Reference leave the page. The trail over a place's name is the way back to a visited place; a map shared at a place that the party has left can't be opened again.
- **The card** is the GM's without what is hidden: no eyes, no shaded boxes, no Danger, no stat line, and only the shown rows. A place with nothing shown reads its name and no empty box. A settlement's public places are the one exception (scn-11, SB3).
- **What the GM shares of Knowledge and rules** (rgs-2, SB8) stands in the card under the shown rows: the heading, then the book's words, whole. It takes the place of the buttons Knowledge and Area Rules. The reads are built (`knowledge_for_players`, `place_rules_for_players`). A wider place's encounter rule that a narrower one replaces does not show (srp-9), as on the GM's sheet.
- **On arrival** in a dungeon's room players read its name, as anywhere (pts-15).
- **Actions are said aloud** (pts-1). The app asks a player nothing in a turn: "What do you do?", "The party this turn" and the GM's Player Actions (`dungeon-turn.md`, DT2) have no place in the new Scene, in any way of exploring, and neither have a place's own activities, the players' time tile and Split party on the players' page (reading 9). **As built:** between expeditions the part of the day stays as a tile (`06`, Players' page). What the app does model it still logs: spells, encounters, the GM's tools (pts-3).
- **Browsing:** Areas and Locations list only visited places. A read place shows what was shown there and "Back to the Scene". Nothing on it moves the party.
- **Notes** (Caller tile): one writing box for each player and campaign, the GM's box in look (97-G7), saved as they type. The player and the GM can read it, no other player (scn-3); only the player can write it. The GM reads it in the built view of a player (the View band), not on the GM's own Scene. An ⓘ by the title says "Your GM can read this." It needs one small table, in M7. The older character notes, which everyone reads, stay where they are.
- **Notifications:** one tile each above the card. ✕ puts it away, stored for the player so that it holds on all their devices. What waits for the player now (a vote, a GM's ask, Rest due) goes to "!"; what can wait (a level, a hook, a rumour) goes to the notices, with a count. A tile that is answered leaves both. A trap's alert (SB24) can wait too: it goes to the notices. **Put away, a notice is gone (Francis, #2372):** the menu lists only what still waits, a tap on its row opens its details, closing them puts it away, and a call or a rumour stays in the Quest sheet. This replaces 97-P23's menu of what was put away, and what SB14 said of it.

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
- It has a table of its own, `scene_suggestions` (#1661): the whole group can read the built requests, and a suggestion is read only by its writer, the caller and the GM. A new suggestion from the same player replaces their last one. A suggestion ends when the party moves, rests or waits, or when it is put away. A suggested night ends in the morning; while the night is open only the GM does not see it (#1805). A suggestion never changes the game by itself.
- **In a dungeon** a Travel suggestion is a line on the map (SB23), in the same chain: a player to the caller, the caller to the GM (pts-8). A stair is suggested the same way: a line that ends on it. No step is needed: the GM can always move the party alone (pts-12).
- **A rest suggestion opens the Rest sheet** (SB26) and stores its length, the due rest or until morning, on every step of the chain. Passed on, it keeps its length; the caller can change it.
- A rest can be suggested on an expedition only (scn-8): between expeditions the Rest suggestion is not there.
- **Wait rows:** a turn, an hour, until dusk, until dawn, each with its turns. In a campaign clock without hours, only "a turn" shows.
- An unknown place reads "Unexplored", with no number (sfm-3, #2045); only the GM's line says "Location 3". The players' read of the ways gains the way's `mode` and still sends nothing the GM has not opened.

### SB17: Quest, Adventure, Light, the summary
- **Quest:** Hooks and Rumours. A hook in the book's words, with its origin line: giver, place, day. This overturns p7-6 (no source for players). Archived hooks and those the GM ended sit in a fold. Rumours stand under the area directly above the place where they were heard, newest open, and each names its own place; a place with no area the player may know is a heading itself (#2055).
- **Adventure:** the chapters marked for adventuring, a list at the left and the page at the right; on a phone the list, then the page. With several packs: one list in the packs' order; the source line names the pack. Panels marked for the GM are never sent.
- **A rule and your own figures** (pts-4; 97-P35). In Adventure, a rule with actions shows the player's own chances over the rule's text: the action, what changes it, the figure. The book's text and layout stay whole and word for word; the app only adds. No player's screen shows another character's figure for a rule, or compares the party. This reader and the Player tab take a figure from the same code. The app needs from the pack each rule's actions, their die, the base figure and what changes it (07 does not hold them for a rule yet: `docs/11-modelling-gaps.md`, G-315). A rule with none shows its text alone.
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

### SB20: the dungeon map (GM)
The words "reading N" point to the table "Readings on dungeon movement" at the end: Francis was told them, or they were written after the sitting, and he has not answered. "Claude's" marks a technical choice. A line that names a pts ruling is ruled.

- **When.** The group is in a dungeon, on a level that keeps a grid (`place.addGrid`, `docs/specs/dungeon-maps.md`, DM3). The reader of SB1 decides "in a dungeon"; the old test on the mode's `forArea` goes, in `src/app/PartyGroups.tsx` and wherever else a dungeon map asks it. A level with no grid keeps 97-G38 and Travel's list.
- **The sheet** (pts-7, pts-25, pts-27, pts-28; 97-G60). No title. On one line: the levels as one button group, a bare eye, the close button. When the levels do not fit, the group slides sideways and fades at its cut edge; it opens with the level on the map in view, and the eye and the close button stay in place (pts-35; 97-G103, 97-H52). On a phone up to three levels share the line and a long name wraps in its button (97-H21); more than three keep each name on one line and slide (Claude's). Under it the map at the left and the key at the right. Players' view and Familiar ground stand at the foot of the right column; a long key scrolls above them. At the foot: the feet, Clear, Next turn (the accent). No Key button, no Reveal button, no legend. **Ruled, not built** (tsr-55, #2454): the map alone has the feet left and Familiar ground, not the GM's page beside it; its foot says "x of y ft left" in every state, also during a drag.
- **On a phone** (97-H21 to 97-H23, 97-H50, 97-H52; Claude's):
  - The levels, the eye and the close button stand 8 px apart: a tap that slips off the close button must not show the level to the players. Up to three level names wrap on two lines at most. When a name needs a third line, or the names do not fit, the group slides as with more than three (97-H52). It opens with the current level in the middle, clear of the faded edges.
  - The map and the key scroll together between the head line and the foot, which stay in view. A hair rule stands over the foot; the head gets one under it once the page has scrolled. A drag that starts on the map moves the map or draws a plan, and never scrolls the sheet. So the map leaves at least two rows of the key in view, on a short phone too (not drawn).
  - At Fit the whole level stands above the zoom buttons, and they cover none of it. − and + are 48 px.
  - **Words on the map are 14 px, at any zoom:** a room's number in its circle (the GM's map), the S of a secret door, the letter in a circle. The marker is drawn about 28 px wide, at any zoom too. (Drawn to the map's scale, a number was 8 px.) A number that would lie under a circle or a line stands beside it in the same room.
  - A long name in the key wraps, with 4 px above and under it. The whole row of Players' view and of Familiar ground is the switch.
  - Buttons that do not fit side by side at a larger text size go to the next line, whole (not drawn).
- **On every device** (Claude's; they follow from `docs/06-screens-and-design.md`):
  - No word on the map is ever under 14 px on the screen; the tablet's frames draw them larger at Fit.
  - The marker and each door have a tap area of at least 44 px, also where they are drawn smaller. Where two areas meet, the nearer one wins. A drag from the marker draws. A tap inside a door's area picks the door, not the square under it; once the GM zooms in, the area covers fewer squares, and a drag reaches any square at any zoom.
  - Spoken names: "Dungeon map" for the sheet. An eye has one name and its state says on or off (`06`, Eye toggle): "This level shown to the players", "Long store shown to the players".
- **The labels** (sfm-2; 102-G3; #2044). On a pack's own picture the names of the rooms are the picture's: the app draws no number in a circle over them. The key stays beside the map, with its eyes. On a map that the app draws itself the numbers in circles stay. Where a level has both, the GM sees the pack's picture, unless the level says `draw: true` (07).
- **The plan** (pts-9, pts-10). A drag of the group's marker draws a plan. The marker does not move. The GM's own drag waits too. The line starts at the marker: the dashes that the tablet's frames draw behind it, from room 1, are a leftover of the drawing and are not built. Each group has one plan; a new one replaces it; Clear removes it.
  - **The drag is the finger's own line,** square by square (pts-12). The app does not look for a way round (pts-11: it follows no corridor, and the GM finishes the move; 97-G62). The line ends at the first wall, or at the first door that is not open or broken (reading 4); the finger going on changes nothing.
  - **A tap on a square,** when zoomed in, still draws the built shortest way there (`shortestPath`, `src/modules/expedition/gridPath.ts`). It counts a wall and a door that is not open or broken as closed, so it goes round them. A square with no open way gives no plan, and the built words say why (`noPath`, `tooLong`). (Reading 17.)
  - The part within the turn's feet has the accent and ends in a ring. The part past it is grey and waits for the turn after. The foot reads "60 ft this turn, 25 ft next turn". The built warning past the turn's feet (82-2 W) goes: the marker stops at the turn's distance.
  - Where a wall or a door ends the plan before the feet are used, the foot says so: "Stops at a wall after 40 ft, 20 ft left" (pts-11, pts-31; 97-G62). The GM draws on from there.
  - **With no plan** the foot reads "No move yet, up to 60 ft this turn", and there is no Clear, because there is nothing to clear (pts-31; 97-G100, 97-H50). When a caller's line shows, Clear is there and removes it. Next turn works with no plan: time passes and nobody moves. (The last two: Claude's.)
- **Next turn** (pts-9 to pts-14) carries out the plan of every group, a split party's too, on one clock. In this order: the night check that may stop it (it comes first, as the Scene advance has it: `src/modules/expedition/stepPlan.ts`); each marker along its plan up to the turn's feet; the dark cleared; the place set (`place.set` in a numbered room, else the level); then time, lights, rest and checks for the new place. What is left of a plan stays for the turn after. Then the map closes, and the Scene shows the new place's card and what the turn brought (97-G65).
  - **One Undo** takes back all of it, and gives each group its plan of before the tap (the plan: reading 17). The rooms entered and the doors' looks that came with a move go back with it: each names the move's row. It goes through the Scene advance loop's function and its Undo chain; no copy. Roll back does the same.
  - The plan is read again at the tap: a door shut since then stops the marker there (Claude's).
  - Only Next turn moves the party on the map. "Advance time" does not (reading 1).
- **The light and the dark.** The rule of what a move clears stays (dxa-10), but it reads another door. Today sight reads the map file's own `closed` mark (`sightGrid`, `src/modules/expedition/gridFog.ts`). On the new Scene the light and the marker both read the door's state of SB21. The file's `closed` is read by nothing there: many map files mark every door closed, and a door is open when the source says nothing (pts-19; that the file is not "the source" is reading 10).
- **Put anywhere** stays at once, with no feet and no time (pts-10; built, `party.place`). So does Relocate party (SB5). Either one removes the group's plan, because the plan starts at the old square (Claude's).
- **The caller's line** shows as a guide in the warning colour, with the caller's circle at its end (pts-12, pts-31; 97-G61). It never becomes the plan, and there is no accept button: the GM drags the marker. It goes on Next turn or Clear. After Clear the caller's own map keeps the line until the party moves or the caller takes it back; the app does not tell the caller that the GM cleared it (reading 12). A line that comes while the GM's map is closed lands in Notices, as SB16's other suggestions do; a tap opens the map with it.
- **Showing the map** (pts-22, pts-25). The eye on a row of the key shows that room; the eye at the top shows the level, also a level the party has not reached. A tap on an open eye hides it again; what the party explored stays shown, so on a room that the party explored whole the tap changes nothing and a pop-up says why (hard rule 10; Claude's words, the ticket shows them). The built Reveal list (82-4) goes. A shown room gives its shape and doors, no words and no number.
  - **The whole level** leaves out every unfound secret door, and every part that can be reached only through one. The GM shows those by hand. It sends the squares that can be reached from the level's ways in without crossing an unfound secret door. #1785 builds this rule on today's map; the new eye uses the same function. Built and on `main` (PR 1809): `src/modules/expedition/levelReach.ts`. It also leaves out what only an unshown hidden way leads to; a level with no way in marked is walked from where the party first stood. The cover over a hidden room on a map with open rock is #1816.
  - A corridor behind such a door is left out too (reading 6). What is left out is covered with the map's own rock; a map with no open rock keeps it dark (#1816).
- **Migration M10: the plan.** (Claude's, all of it.)
  - **One row for each group:** the level, the squares in order from the marker (at most the built limit of one path, `PATH_MOST_SQUARES`), and the way it takes at its end (SB22). The GM's alone, read and write; no player's read returns it.
  - **Two commands,** `plan.set` and `plan.clear`, the GM's. Each writes an event with the audience "GM" and no log line, because the plan changes nothing in the game. They are not offered for Undo: Clear and a new drag do that work.
  - **One call for the whole turn, all groups.** One database function takes, for each group, the squares walked, the squares cleared, the place, the rooms entered and the looks of the doors in sight (M11), and the rest of the plan; and the clock's step. It does all of it or none, so a lost connection cannot do half a turn. It calls the built functions for a move, a place and the clock inside itself and copies none of them. If the clock's function cannot be called from it, the ticket stops and says so.
  - **The GM's device works out** what a move clears, as for `step_party` today. The database checks what it checks today: the squares are on the map and next to each other, and the group is of this campaign. It also refuses squares that do not begin the stored plan, so a second device with an old plan cannot move the party.
  - The plan's squares join the hidden-values canary (`docs/testing.md`).
- **Lines and icons, to build right.** Each line on the map has the light edge that 97-G60 and 97-P32 draw, so that it has 3:1 on every ground (without it the guide has 1.9:1 and the grey part 2.4:1). The guide and the plan differ by more than colour: the guide ends in the caller's circle.

### SB21: doors
- **Six states** (pts-9, pts-16): open, locked, stuck, secret, blocked, broken. Blocked is anything that holds a door: rubble, a spell, spikes, a trick of the players. This replaces the four states of dxa-7.
- **At first** (pts-18, pts-19) a door is locked, stuck or secret where the pack says so, else **open**. The code reads such a door as stuck today (`doorStateOf`, `src/modules/expedition/doors.ts`).
- **The pop-up** (pts-32; 97-G63, and 97-G101 with all six states) replaces 82-8. It has no title. First the state with its icon, the **book icon** and the close button; then the key line of a locked door, as built (`KeyLine`); then one group with only the actions that fit. The tapped door has a ring on the map. It has no Listen, no "who tries", no chance and no "Stays shut": the GM taps when something worked, and the app records no try (pts-1, pts-3).
- **It closes at once** after a tap on an action, and the map shows the door's new state (pts-33). A wrong tap is put right with a new tap on the door, or with Undo in the log. A tap that is refused (Lock with no key) leaves it open under the words that say why (Claude's).
- **On a phone** (97-H24, 97-H51; Claude's): the pop-up comes from the foot, over the sheet, with a hair rule on its top edge: in the dark theme the two have the same colour. The tapped door stays in view above it. One, two or three buttons share the full width; at a larger text size one that does not fit goes to the next line, whole (not drawn).
- **The pop-up's spoken name** gives the state, on every device: "Door, locked" (Claude's).
- **The book icon** is the open book alone, with no box and no word (Francis, 2026-12-22 16:26 UTC; `docs/06-screens-and-design.md`, Components, Rule book). It opens the rule reader at the pack's rule on doors, with the party's figures (SB8). Its spoken name is "Doors rule". Where the pack has no rule on doors there is no icon (reading 17).

| State | Buttons, and what each gives |
|---|---|
| Open | Lock (Locked) · Stuck (Stuck) · Block (Blocked) |
| Stuck | Force open (Broken) · Block (Blocked) |
| Locked | Unlock (Open) · Break (Broken) · Block (Blocked) |
| Secret | Reveal (Open, or what the pack says: locked or stuck) |
| Blocked | Unblock (the state before the block) |
| Broken | Block (Blocked) |

- **Ruled in this table:** forcing or breaking a door is for good, so a broken door can only be blocked (pts-16); an open door is locked only with its key (pts-17); a secret door is open once revealed unless the pack says otherwise (pts-18). **The buttons of each state** are approved as 97-G101 draws them (pts-32). What the other buttons give is reading 15: Francis read it and did not object.
- **Lock** (pts-17). It works when someone in the party carries the door's key. A door with no lock in the pack has no Lock button. Where nobody carries the key the button stays, and a tap says why (hard rule 10). (The last two: reading 15.)
- **Who may pass** (reading 4). Only an open or a broken door lets the marker and the light through.
- **Secret** is not stored as a state: it is a way that the pack hides (a route of `type: "secret"`, or `hidden: true`) before its `way.reveal` (`dungeon-turn.md`, DT3). One store (Claude's). Reveal shows the door, not the room behind it (reading 6).
- **An open door** is drawn as a leaf with a swing arc, on the GM's map and the players' (pts-23). For the GM a secret door stays dashed with "S".
- **A broken door** is drawn for the GM as its leaf in two pieces, with no arc (pts-32; 97-G102). On the players' map it looks like an open one (pts-24).
- **Migration M11: the states.** (Claude's, but for the lines that name a ruling.)
  - `door_states` and `set_door_state` take `blocked` and `broken`, and keep the state under a block, so that Unblock gives it back.
  - **An old `spiked` means spiked open.** The built app lets the party through it (`doorLetsThrough`, `doors.ts`). So a stored `spiked` reads as **open**, and no stored row is renamed. New spikes that hold a door shut are "blocked" (pts-9). Francis approved this with the pop-up (pts-32).
  - **The door of the file and the door of the pack.** The states are kept by the pack's route; the players' read of a level knows only the file's doors. Today the tie is made on the GM's device (`doorOfRoute`, `levelMap.ts`: within half a square). M11 keeps the tie in a small table of its own: the grid's id (a replaced map file is a new grid, with new door numbers), the door's number in the file, the route's id, and whether the way is hidden. It leaves `level_grids.doors` alone, because a stored level refuses any change to its doors (`private.level_grid_rules`). The GM's device sends the ties when the map file is added, and for a level added before, when the GM opens that map. Only the GM reads the table. The players' read leaves out a door that either the file's own `secret` mark or this table hides, until its way is revealed.
  - **A door in the file with no route** has no lock, is never secret and starts open (pts-19). The GM can still block, force or break it: its state is kept by the level and the door's number in the file. It has no Lock button.
  - **A wrong tie must hide too much, never too little.** Where a hidden way names a square and no door is within half a square, every door of the file that touches that square is kept as hidden in the table of ties. The doors with their looks are a new field of the players' read, and the new Scene draws only that field. It is empty for a level whose ties are not sent yet. Today's field `doors` stays for today's Scene and goes with it (SB18); it also leaves out each door that the table of ties hides. **One open path stays until the GM opens the map:** on a level with no ties sent, today's field still gives a hidden door that the file does not mark, as it does on `main` today. #1802 closes it, there too.
- **What players read of a door:** open or shut, never its state (pts-24), and no word that says why. A revealed secret door joins it (owed today, `docs/05-features.md`, Levels).
  - **When a look changes** (pts-34; 97-G104): a group sees each door as it was when the group last had it in sight. The GM's device sends, with each change of a door and each move, the doors in each group's sight; M11 keeps that look for each group. So a door that somebody shuts far away does not change on the players' map. A door that the GM shows with an eye, never yet in sight, shows its look of that moment. **A door with a tie or a number but no kept look shows shut,** never its live state. When the GM opens a level explored before M11, the device sends the ties, and the looks of the doors in each group's sight then; every other door shows shut until a group sees it. A move's looks travel in the call of M10.
- **The rooms entered** (pts-26, replaced by sfm-3). No room's number reaches a player, entered or not. #2045 takes the numbers out of the players' read and stops sending them; what M11 stored stays, and only the GM reads it.
- **The canary** gets the state of a door, the state under a block, and the number of a room, entered or not.
- **Pack:** one new field, `stuck: true` on a door's route (07 §3, not built yet). `locked` exists. On a secret door the two say what it is once revealed.

### SB22: stairs and the way out
- **A stair in the plan** (pts-20; 97-G64). When the plan ends on a way between levels, a small group stands at the stair and points at it, one button for each level it leads to, with an arrow up or down. No pop-up and no close button. It stands clear of the zoom buttons and of the stair. It replaces "Take the stairs?" (82-5).
  - **On a phone** (97-H25; Claude's) the buttons are 44 px high, and at least 8 px part them from the zoom buttons. The group stands under the stair, or above it when there is no room under it. Names that do not fit side by side stand one under another (not drawn).
- The chosen way joins the plan. Next turn carries it out when the party gets there; the stair costs one square; the map closes, and the Scene shows the far level's place (reading 7). A level with no map says so, as built. A way that leaves the dungeon and leads to no level is not in the group: the GM uses Relocate party.
- **The way out** (pts-21; 97-G66). The new Scene mounts no **Leave the dungeon** prompt (its code is gone, #1693; 05, Leave the dungeon). The GM reads the place outside ahead and taps Relocate party. No time passes and nothing is checked; the GM taps Advance time if the story needs it. A pack's escape rule (`dungeonExit`, 07) shows as words in the rule reader (07 has them only as fields today: `docs/11-modelling-gaps.md`, G-315), and the GM rolls at the table. On foot, the GM draws one long plan and taps Next turn each turn.

### SB23: the players' dungeon map
- **What it shows** (97-P31). As built: the explored and shown parts, the levels visited or shown, their own marker, no key, no trap, no hidden word. What a move clears follows the same rule (dxa-10), with the doors of SB21.
- **Doors have two looks** (pts-24): open (open or broken) and shut (locked, stuck, blocked). A secret door shows only after Reveal.
- **The map is blank** (sfm-3; 102-P1; #2044, #2045): no name, no number and no key, in a room that the party entered too. It opens as the group explores. "No room number" of `dungeon-maps.md` holds. The ways on the map carry no number either. Players still read a room's name on the Scene when they arrive.
- **The players' copy of a level's picture** is made from the blank picture, never from the GM's labelled one (#2044, #2046). With no blank picture, players get the app's own drawing or none. A level whose only picture is its map file's keeps the copy of that picture, as before; the pack checker warns about it. The database refuses a picture that was painted before something was taken back on that level; the GM's device then reads and paints again (#1925), from the place page too (#1910). Until then players have no picture of that level.
- **On a phone** (97-Q14 to 97-Q16; Claude's): the sizes and the zoom buttons are those of SB20. SB20's "On every device" lines hold on the players' map too.
- **A line is a suggestion** (pts-8, pts-11, pts-12). A player drags a line from the marker. With no line there is no foot (97-P31). With one the foot reads as the GM's, but it never says that the line stops, or where; the buttons are Clear and "Suggest to Caller" (pts-30; 97-P32). The caller gets the tile of 97-P17; a tap opens the map with the line in the warning colour and the player's circle at its end (97-P33).
  - "Suggest to GM" passes the line on. A drag of the caller's own replaces it, in the accent. "Not now" drops it; the player gets no message.
  - After sending, the foot reads "Suggested to GM", with one button, "Take back" (pts-30; 97-P34).
  - With no caller, a player's line goes to the GM (SB16).
- **The line may go into the dark** and stops at a door (pts-8). There it is the finger's own line, and it stops only at a door that the players can see (reading 8). **Nothing the app answers may tell where a hidden wall or door is** (hard rule 5): no refusal, no bend, no shorter line.
- Players and the caller see the line they sent, never the GM's plan (reading 3).
- **Stored** in the suggestion of M8: the level, the squares and the feet, as the caller's ask has them today (`moveOn` with a path, migration `20261211180000`); a player's suggestion to the caller takes the same fields. It never writes the plan of M10.
- **A stair** (pts-8). A line may end on a stair that the players see. No group opens for them: up or down is said aloud (reading 16), and the GM picks it in SB22.
- **It replaces the caller's path of `dungeon-maps.md`** (DM8, 82-10, #961): no Move button on a card, no path through a closed door, and every player may drag.

### SB24: traps
A line marked "reading" points to "Readings on traps" at the end. "Claude's" marks a technical choice.

- **In the place's text** (scn-14, trp-3; 97-G70). Nothing opens when the party enters. The trap's row stands whole, in the book's words, with its eye shut. The name that begins it is underlined, and a tap on the name opens the pop-up. This is the one exception to SB3's "never links". A row that begins with no name (no `lead` and no bold words) is a button as a whole, with no underline (Claude's). The text shows no kind and no state. The app finds the row by the hazard's `row` (SB3, "The link"). A hazard without a `row` is words only: no pop-up and no state. If the row has a `tap` of its own (a chest's treasure), the name opens the trap and the rest of the row keeps its tap, two buttons side by side (reading 1).
- **The pop-up** (97-G71 to G74). It has no title. On one line: the kind's icon in a ring, the kind as a word ("Room trap"), the eye, the book icon, the close button. Under it the row's whole text, the chance, and the row of states.
  - **Kind** (trp-1): a pit for a room trap, a chest for a treasure trap, from the hazard's `kind` (07). A trap with no `kind` reads "Trap", which names no kind; the ring then holds a plain trap mark. Neither is drawn (reading 2).
  - **State** (trp-2, trp-4): the ring glows red for Armed, green for Disarmed, blue for Sprung, and the state's own button in the row is filled with the same colour, so the word always goes with the colour. A trap with no record is armed.
  - **The chance** shows while the trap is armed: "Springs on 1–2 on d6". It is the trap's own `chance`, else the setting's. No pack field holds the setting's chance as a number yet (`11` G-315); until then a trap with no `chance` shows no such line.
  - **The eye** is the row's own eye of SB3: one store, two places to tap it.
  - **The book icon** opens the rule reader at the pack's rule on traps, with the party's figures, for the GM only (SB8). Spoken: "Trap rules". Where the pack has no such rule there is no icon.
- **The row of states** (trp-11): Armed, Disarmed, Sprung, always all three, in this order. The current one is filled. A tap on another one is the action; there are no Spring, Disarm or Re-arm buttons.

  | Trap is | Tap Armed | Tap Disarmed | Tap Sprung |
  |---|---|---|---|
  | Armed | nothing: it is the current one | disarmed (`trap.disarm`) | "Who is caught?" opens |
  | Disarmed | armed (`trap.rearm`) | nothing | a pop-up says that the trap must be armed first (hard rule 10) |
  | Sprung | armed (`trap.rearm`) | disarmed (`trap.disarm`) | nothing |

  A tap on Armed or Disarmed changes the state and closes the pop-up, as a door's does (reading 12). A failed roll, a search that finds nothing and a failed try to disarm need no tap. "Not sprung" is gone. For a screen reader the row is one group of three choices, the current one marked as chosen.
- **A tap on Sprung** opens "Who is caught?" (trp-6, trp-10, trp-11; 97-G75) with the row's text over the people of the group on the page: characters, hirelings and animals, the last two with a dashed circle. A tap picks a person. Each one picked has a damage stepper from 0, and "+ Effect". The app rolls nothing.
  - **+ Effect** opens the GM's status list (SB25; 97-G79). A status goes on the character and on the alert. Typed words ("Save vs poison") can go on the alert only. The time row does not count for them. Each effect shows as a small tag with a ✕, spoken "Remove On fire, 3 turns" (Claude's).
  - **Apply** names who is caught: "Apply to Ash and Wren"; from four people, "Apply to 5 people" (reading 3). One tap takes the hit points, adds the statuses, marks the trap Sprung and sends the alerts. With nobody picked the button reads "No one is caught", and the trap is Sprung.
  - ✕ closes it and changes nothing: the trap stays armed, and the row shows Armed until Apply.
- **The player's alert** (trp-8, trp-9; 97-P36, 97-Q17): a notice tile of SB14. "You fell for a trap! Be more careful.", and under it "4 damage taken. On fire for 3 turns." With no damage, only the effects; with neither, only the first line. A tap anywhere on it puts it away, and the notices show it again. Only the players of the characters who are caught get one. For a hireling or an animal no player gets one; the GM's log has it.
- **On a phone** (97-H26 to 97-H31, 97-Q17; Claude's):
  - The underlined name in the text has a tap area 44 px high. Where two names stand closer, each area ends half way.
  - The eye, the book icon and the close button stand 8 px apart: a tap that slips off the book must not open the trap to the players. When the text is so long that the pop-up scrolls, the head line and the row of states stay in view, and the words scroll between them (not drawn).
  - "Who is caught?": the − and + are 48 px. Apply stays in view on a solid foot with a hair rule over it, and no row shows under it. An effect's tag that does not fit goes to the next line, whole. When the names do not fit on one line of the button, it reads "Apply to 2 people", and for one long name "Apply to 1 person" (not drawn).
  - In the alert a number and its unit stay on one line ("3 turns").
- **What players read** (trp-7). The trap's words come only by its eye; Spring does not open it. The state is not in the players' read of the Scene, before the eye or after it. In the log, Spring's line and any note on it follow the rule of SB3: the GM's until the group was shown the row. The lines of Disarm and Re-arm, and notes on them, stay the GM's for good (reading 8).
  - **The alert holds only what its player may read of what happened:** the damage, and each effect as that player sees the status. A status with a hidden time gives no time; a secret condition gives the name players see. The database writes it from the statuses it adds; the GM's device sends no words for it, except the typed ones. It holds no name, id, row, place or kind of the trap, and its mark is the same for every trap.
  - The lines that tell of the lost hit points and the new statuses do not name a trap either.
  - A player with two characters caught gets one alert for each, and its second line then begins with the character's name (reading 9).
- **Migration M12** (Claude's; #1796). It adds the trap's state, by campaign, place and `row`, the GM's alone; and the alert, which its player and the GM read. **Three commands,** `trap.spring`, `trap.disarm` and `trap.rearm`, the GM's, each logged, with Undo. Spring needs an armed trap; Disarm takes an armed or a sprung one; Re-arm a disarmed or a sprung one. Spring is one request that does all of it or none. It uses the built ways to change hit points and to add a status, and copies neither. One Undo takes all of it back: the state, the hit points, the statuses, the alerts.
  - **The state belongs to the trap in the campaign,** not to a group or a visit: a pit that one group sprang is sprung for the next. A sandbox copy keeps it.
  - **Old answers** (`check.record`, "sprung" and "not sprung") stay in the log and set no state: on the new Scene every trap starts Armed (reading 4). They name a trap by its number in the pack and by a visit, so nothing ties them safely to a row.
  - It also lets a put-away mark (M7's `player_marks`) be of a trap's alert. The trap's row, state and kind join the hidden-values canary.
- **What counts as a trap.** The app takes each hazard with a `row` for a trap. So a pack gives no `row` to a danger that is no trap (fumes, a weak floor): it stays words, and a rule of the place can still open "Who slipped?" (SB4). (Reading 10.)

### SB25: the GM adds a status
Rulings gms-1 to gms-5, `docs/design/rulings/scene-gm-status-2026-12-22.md`.

- **The way in.** The GM's tap on a circle of the marching order opens that character's Player tab (SB12), in place of today's card. **Order rule:** today's card is the GM's only place to add a status. So the tap changes only in the same ticket that puts the + on the Player tab, or after it, never before. A hireling and an animal have no Player tab: a tap on their circle keeps today's card with its + Status until the hirelings design gives them a page (Claude's).
- **The rings** (gms-1, gms-2; 97-G76) stand beside the portrait on the Player tab (on a phone under it, below), 84 px, with no names and no section title. A tap on a ring opens its details, as built. Screen readers hear the name, the stacks and the time left. Players get the same rings.
- **For the GM only,** in the GM's view of the Player tab: a + at the row's end, and the true time left on a status whose time is hidden from players. This is an exception to pg32-3 (the view shows the player's numbers exactly). A status added there is logged as the GM's, not as the player's (Claude's: only the GM may add one).
- **The list** (gms-3, gms-5; 97-G77, 97-G78). No title and no Cancel. On one line the search field, Custom, the close button; the same on a phone. Under it the time, then the rows. The field takes no focus by itself.
  - **The time** is a number with − and + and one joined group: Turns, Hours, Days, Until rest, Until removed. It is the control of Advance time (97-G3), one listed part. "Other" goes, and with it Rounds. A unit that the campaign's clock does not have is left out (`timerUnits`). The list opens on Until removed: the number shows a dash and there is no eye; a tap on + or on a unit starts at 1 (Claude's).
  - **The eye** at the end of the time row replaces "Hide time left from players".
  - **A tap on a row adds the status** and closes. A status with a time of its own in the pack keeps that time, shown at the right of its row.
  - **Kept as built, not drawn:** families; a secret condition's row says what players will read, with the closed eye (KG-5); a condition that asks for its length or figures; "Whose?" for a capped one; a condition whose option is off is not in the list.
- **Custom** (gms-5; 97-G80) opens a form in place of the list: the name, what it does, the time row, Stacks, "Add <name>". The arrow goes back. Words from the search field go into the name (Claude's). It is kept in the campaign's homebrew, as built.
- **At a trap** (gms-4; 97-G79) "+ Effect" of SB24 opens the same list. A tap makes a tag in "Who is caught?", and the status is added at Apply (Claude's). Typed words give one row more, "Only on the player's alert.": nothing stays on the character.
- **One part.** `AddStatus` (`src/app/Statuses.tsx`), drawn today only by `CharacterStatuses`, serves the Player tab and the trap; the foes of a fight use it when M6 builds them. No migration is expected: the kinds of time and the hidden time exist today. A ticket that finds it needs one stops and says so.
- **On a phone** (97-H32 to 97-H35, 97-H60 to 97-H62, 97-Q40; Claude's):
  - **The rings** have a line of their own under the portrait, as today, because beside it there is room for two only. They are 84 px, 8 px apart, three to a line, without the names and times of 64-C1. The GM's + is 52 px there, so that it fits after the third ring. Up to four show, as on the tablet (ps-5); with more, four and the built "+N", then the GM's +. The built phone shows three and "+N" (`inView` in `PlayerHead.tsx`): a line of its own has room for the fourth. Down and the casting ring lead and count, as built. With no status the GM sees the + alone, and a player sees no line.
  - **The list and the Custom form** are always 90% high, also with few rows. So the search field does not move while the GM types, and the keyboard leaves the first two rows in view (97-H62). The rows scroll clear of the keyboard, so the GM can reach the last one while it is up.
  - Custom stands beside the search field, as on the tablet. The time's units take two rows. The whole Stacks line is the switch.
- **Spoken names of the sheets:** "Add a status to Ash", at a trap "Add an effect to Wren", "A custom status for Ash" (Claude's).
- **Not tried:** 1024 px; a real phone and its keyboard (97-H62 takes 336 px for it); WebKit; a phone on its side.

### SB26: a night's rest
"Reading N" points to "Readings on the night's rest" at the end. "Claude's" marks a technical choice.

- **On an expedition only,** as SB11. The healing of a full day of rest is the settlement loop's (nrs-4).
- **The Rest sheet** (97-P45, 97-P46, 97-G98) has no title. Two choices in one group: the rest of the current way of exploring, with its own length ("One turn · 10 minutes"; a day where the rule says a day), and "Until morning" with its hours. A way of exploring with no rest rule shows "Until morning" alone. The close button ends their row. Under them the setting's own rule for the choice, whole and in the book's words, then its source. There is no book icon: the rule is on the sheet. A setting with no rule for a choice shows no text and no source.
  - **Hours of the night** (nrs-4): 8 hours of sleep. The time to make spells ready comes from the pack, once for the group, when someone in it has spells (reading 5; one new optional field, `11` G-318; absent, none). A night never ends before dawn (reading 7). It may start at any hour. The hours shown are the night's real length, and its end is fixed when it starts. In a campaign clock without hours, "Until morning" shows no hours and goes to the next day.
- **Who starts it.** A player suggests it (SB16); the suggestion keeps its length. The GM starts it from ⋯ Rest: the same sheet with the button "Rest" (97-G98; nrs-11). "One turn" opens the caller's answer, as SB11 says. "Until morning" opens the tile below. **Neither moves the clock.**
- **The GM's tile** "Party rests until morning" (97-G95) is a notice of SB2. The caller's suggestion is a suggestion notice (SB2); the GM's tap on it starts the night, and so does the GM's own Rest. The clock does not move yet. ✕ puts it away, and no night happened. It holds the encounter check of the place, rolled once for the whole night (nrs-3): the chance and the die are the place's own, as the Encounter tile has them (SB7). The GM may roll more checks at the table. Where encounters are off for the region (SB8), or the place has no check, that line is not there.
- **Quiet night** is the night's one tap. It ends the night with everyone "slept well". The one exception (nrs-12; 97-G99, 97-H48): where the setting asks for a sleep roll on a quiet night, too (its camp's sleep step), Quiet night opens the tile "A quiet night". It is the broken night's tile with every circle on. The table rolls, the GM taps off each one who failed, then Morning. Nothing is stored before Morning (Claude's; M13 does not change): after a reload the tile "Party rests until morning" shows again. If nobody has a circle, Quiet night ends the night at once.
- **Encounter** marks the night as broken and opens the Encounter sheet (SB7). While the group has an encounter open, no night tile shows (one glow). When it has none open, the tile shows again as "The night is broken" (97-G96, 97-G97), also when the GM put the encounter away without a run. A wrong tap on Encounter is undone from the log. This is the one exception to SB7's rule that the end of an encounter shows no notice about time (atr-2; nrs-6: "after the encounter completes, this tile pops up for the gm"): the tile is about the night, which still runs. The encounter itself adds no turn.
- **The night is broken.** "Who slept well?" has a circle for each character for whom the night has an effect in this setting. After an encounter all are off (nrs-2). The table makes any roll that the setting asks for; the GM taps who slept well. Under them two lines say what each result does in this setting. **Morning** ends the night. No hours are asked (nrs-7, nrs-8).
- **What the end of a night does,** in one logged change with one Undo. The GM's device works out the spells and the uses that come back with `restApply`, and sends them with who slept well as a part of the clock's request, as the rest and the camps go today (`stepPlan.ts`). The database checks that each id is in the group, and applies all or nothing. Not one `setSpells` for each caster. Undo opens the night again with its tile.
  1. The clock goes to the night's end, or stays if it is already there, through the Scene advance loop's one function (SB10). Lights burn down and statuses end on the way. **No encounter check and no rest falls due for the group on the way**: the night had its own check.
  2. **Everyone in the group has rested,** well or badly: "until rest" statuses and the push-on condition end, and the countdown to the next rest starts again where the way of exploring has one (M6's rest; reading 8). Outdoors it does not count as the rest day.
  3. **Slept well:** the character's chosen spells are ready with no casts (as `applyNightRest` does today; nobody chose, then the same as before), uses "a rest" come back, and the setting's `onGoodRest` is applied: the GM's tap on Morning or Quiet night is its confirm. Healing is only what `onGoodRest` gives; absent, it is none. Healing given as dice is rolled at the table: the line names the dice, and the app changes no hit points.
  4. **Slept badly:** the setting's `onBadRest` is applied, after 2. The spells stay as they were, unless the setting says that a bad night keeps new spells (one new optional pack field, `11` G-317); then they come back as in 3, and the setting's own chance to fail is a status with its words. The table rolls it.
  5. Uses "a day" come back for everyone in the group, well or badly (Claude's).
  6. A plan on a dungeon map (SB20) is not carried out: a party that sleeps does not walk. It stays, and waits for the first Next turn after the night (reading 2).
- **No toast** (pts-14; reading 3). The band shows the morning. The GM undoes it from the log, or rolls time back: a night is one move. Undo is refused, with the reason, once one of the spells it gave back is cast (Claude's).
- **A split party** has one clock (Claude's). Each group has a night of its own, one at a time. A group that is awake may play on through it: its turns move the clock, and its own checks fall due. It gets nothing back from the other group's night. Two groups may sleep the same night: the second Morning finds the clock at its end, or moves it only the rest of the way.
- **While a night is open,** Next turn, Advance time, Move on, ⋯ Rest, ⋯ Camp (#1805), Split party, Regroup and End expedition on that group's page change nothing and say why: "The party rests until morning. End the night, or put it away." End session leaves the night open for the next session (Claude's).
- **The two result lines** are the app's short words, made from the setting's fields (the sleep step of the current way of exploring; if it has none, the setting's first way that has one) ("New spells.", "1 HP back"; a condition's name and its brief effect). The app holds no setting's rule of its own. The book icon on the GM's tiles opens the setting's whole rule on a night's rest in the rule reader (SB8). Spoken: "Night's rest rule". No such rule, no icon.
- **Who has a circle:** a character with spells, with a use "a rest", or for whom `onGoodRest` or `onBadRest` does something. If nobody has one, the tile shows only Morning.
- **Migration M13:** the open night of a group: the group, when it began, whether it is broken, and its end. One command starts it, one marks it broken and one puts it away. The clock's request ends it. All are the GM's; each is logged for the GM alone, with Undo. No link to the encounter is kept. It is a table of its own. M6 does not change: M13 calls its rest.
- **Readers of the old way:** End expedition's Full rest keeps its list (`src/app/NightRest.tsx`), and Start downtime's own rest stays (`src/app/SceneTime.tsx`, `beginDowntime`). The built Camp stays as it is and is not redrawn here; where a camp is open for the group, its own sleep step gives the morning, and "Until morning" explains that and changes nothing (Claude's: two ways to end one night would heal twice).
- **What players see:** the clock, and one log line, "The party rested until morning." It names no result, and its data for players holds none. What a character got is a line for its player and the GM. A condition from a bad night shows as any status does. Players never read the open night, the check or the list of who slept well.

### SB18: old parts go
- The import's no-notes choice is switched on (srp-11, pfs-2).
- Removed with their tests and gallery specimens: the book mode, the place's rewritten pieces on both Scenes, the old encounter sheets, the rest pop-up for each character, "Recently", the reminders entry, the kept darkness switch, the old Move on sheet; from the dungeon: the door pop-up 82-8, the Reveal list 82-4, "Take the stairs?" 82-5, the feet warning 82-2 W, the Leave the dungeon prompt, the trap card 82-8, "What do you do?" and Player Actions; and the field `doors` of the players' read of a level (SB21), in a migration after the go-live. Stored rows stay.
- **Not removed here:** the town parts under the card, the two town switches, Next part of day, and Start and End downtime. They leave with the settlement loop.
- 03, 04, 05, 06 (layouts, Components with their Code column), 07 (`exploration`, `stuck`, a hazard's `kind`), `docs/testing.md`'s checklist and `CHANGELOG.md` are brought up to date.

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
| M10 | A plan for each group on a dungeon map, and the one function that carries it out | SB20, SB22 |
| M11 | Six door states and the state under a block; the ties of the file's doors to the routes; the look each group last saw; the hold on levels shown whole before; open or shut and found secret doors in the players' read of a level (entered rooms' numbers left it with sfm-3, #2045) | SB21, SB23 |
| M12 | A trap's state; the one request that springs it; the player's alert. After M1 and M7 | SB24 |
| M13 | The open night of a group, its three commands, and its end as a part of the clock's request. After M6 | SB26 |

- Each only adds; M1 also widens the one function of #1193, and M11 the check of a door's state, the players' read of a level and the one of its painted copies. Today's Scene keeps its answers, with one exception: **a level shown whole before M11.** That row holds no squares (`grid_reveals.squares` is null), and the players' read turns it into every room, those behind secret doors too. The database cannot tell which rooms those are, not even on a level with no door marked secret (a hidden way may have no door in the file). So M11 sets `hidden` on each live row of that kind, as the GM's own Hide does. The built trigger (`private.hide_players_copy`) then holds back the painted copies, and the device paints new ones without the hidden rooms. The players keep what they explored and the rooms shown one by one; the GM shows the level again when needed. `reveal_grid` refuses a row with no squares from then on, so M11 goes to a database only after the app of #1785, which sends the squares, is live there. Both change what today's Scene does, and the ticket's pull request says so. None drops or renames data, so MAIN can take them before the new Scene goes live and today's Scene keeps working. A ticket that finds it must change what today's Scene reads stops and says so.
- Every new table has row-level security, is in the sandbox-copy lists, and is on the account-deletion path. Every new logged command is in `logged_commands` with its Undo.
- If the database's functions for the players' Scene are replaced by several of these, the tickets run in the order M1, M3, M7, M8.
- **One migration waits for the go-live: the end of the old GM reminders** (Francis: "End them at go-live"; #2176). It stops every GM reminder that still runs, in every campaign, because no screen of the new Scene can stop one. Today's Scene still uses them, so MAIN takes it in the same evening as the app, not before. Each stop has a log line with no person on it; the line of the GM's own reminder is the GM's only. It deletes nothing. The new Scene's timers (SB19), the setting's own reminders and items that recharge do not change. An old copy of the app can still start one after the push, so the list of running reminders is read again a day later.

## Testing Decisions

**Seams** (Francis, 2026-12-21 23:32 UTC: "Database rules plus whole screens"; scn-1):
1. **Commands and players' reads, through the shared scenarios**, on the stand-in and on the real database. Everything stored or hidden is tested here.
2. **The whole GM Scene and the whole player Scene**, drawn from one invented test pack (the pack format loop's fixture, grown as rows need it), with the stand-in behind them. Tests tap what a person taps and read what a person reads. No test for a single tile.

- **Hidden data comes first.** For M1, M2, M3, M7 and M8, the first scenario of the ticket is the leak: a player reads the Scene, the store and the log, and finds no unshown word, no row count, no answer, log line or note on a line of a trap whose row was never shown to them (SB3: the four rules, the other group, a pack update that reorders the hazards, two hazards with one name, and a public place, one case each; the trap's row joins the hidden-values canary), no true or false mark, no `suits` line, no real item name, no other player's ballot and no other player's Notes. A player of the other group finds nothing of this group's. The GM finds no ballot.
- **The dungeon map's leaks:** a player reads the level, the suggestions, the log and an error after a refused line, and finds no plan, no state of a door beyond open or shut, no unfound secret door, no square behind one after "whole level", no name and no number of a room, entered or not (sfm-3). Also: a level shown whole before M11, by its squares, its walls, its doors and its painted copy, also where the hidden way's door is not marked or is not in the file; `reveal_grid` with no squares, refused; a hidden way whose square misses its door; a level whose ties are not sent yet (the new field is empty); a door shut out of the players' sight; a door explored before M11 that has no kept look; a second group that never saw the door.
- **Traps' leaks:** a player who is caught, one who is not, and one of the other group each read the Scene, the store, the log and the notices, before and after the GM opens the eye. Until then none finds the trap's name, id, row, place, kind or state, not in the alert, in a line on hit points or a status, or in an error either. After it, they find the words and that it sprang, and never a Disarm or a Re-arm. The alert of a status with a hidden time holds no time, and that of a secret condition holds the players' name only.
- **Traps:** each state with each command, a refused one too (Spring on a sprung or a disarmed trap); every tap in SB24's table of states, with "Who is caught?" closed by ✕ after a tap on Sprung; Spring with nobody, with 0 damage, with an effect only, with typed words, on a hireling and on an animal; a request that fails half-way changes nothing; one Undo; two devices that spring at once (one result); two groups at one trap; a pack update that moves the hazard; a hazard with no `row` and one with no `kind`; an old "sprung", which leaves the trap armed; an alert put away and gone from the menu too (#2372); a player with two characters caught. Layout at 375 px, with pictures: the trap pop-up with a text long enough to scroll, and "Who is caught?" with two names too long for the button.
- **The end of an encounter:** the clock, the lights and a drawn plan before and after Resolve are the same, with XP and treasure given, with both skipped, and with Done before the run; one Next turn after it moves one turn. ✕ on Resolve leaves the encounter open. The steppers start at the number met. The foot before an answer, after one, and after a run closed with ✕. Undo of the XP line, of the end and of Done. The panel opens at its results, and the name's line stays in view, with a long name too. The book icon with an encounter rule and without one. A player's reads and log never hold the reaction.
- **The GM's statuses:** the + and the true time left are in the GM's view only, never on the player's own Player tab or its data; each kind of time; a status with its own time against the time picked in the list; a hidden time; a secret condition; Custom from typed words; the GM has a way to add a status at every commit where the circle's tap has changed, to a hireling and an animal too; a clock with no hours.
- **The plan and Next turn:** each stop alone and against the next one (a wall, each of the four states that do not let the party through (locked, stuck, secret, blocked), and an open and a broken door that do, the turn's feet); a split party with two plans; a door shut after the plan was drawn; a drag round a corner against a tap on the same square; a refused Next turn, and one whose connection drops, that leave the marker, the place and the clock where they were; one Undo that takes back the marker, the dark, the place, the clock and the lights, and gives back the plan; an old `spiked` door that stays open; a plan left for the next turn; Advance time with a plan waiting. Every door state with every button of SB21's table, and Block then Unblock from each; the pop-up closes after each and stays open after a refused Lock. Next turn with no plan. Seven levels in the row, with the current one in view.
- **The night:** a quiet night in a setting with a sleep roll, with all well and with one who failed; a quiet night and a broken one, in a setting where a night gives spells only and in one with healing, a status and spells kept; two casters with one slept well; no caster at all; a night begun after midnight; lights that end on the way; no check falling due on the way; a night with a plan waiting; put away, then Undo; Undo after a spell of the new day (refused); a second night of the same group (refused); two groups asleep at once, and one asleep while the other plays on; each refused button while a night is open; a session that ends with a night open; roll back over a night; an encounter put away without a run; healing as dice; an "until rest" status on one who slept badly; one request with an id of the other group (refused, and nothing changes); a player who sends each command (refused); a player reads no open night, no check and no other character's result.
- **Timers and votes with a clock:** the tests set the time; none waits. The cases: a vote ended by the last ballot, by the clock, and by two devices at once (one result); a ballot after the end; a pause longer than the time left; a player who tries to pause.
- **Rules in order get a pair of cases** where the wrong order gives another answer: the way of exploring up the chain, and a GM's override against a mark on the same place; the narrowest encounter rule; the narrowest switch; roll back's stop.
- **Layout checks** at 1180, 1024, 820 upright, 1440 and 375, light and dark, for the frames named in the Solution, opened in the app's own screens and never from the gallery. Each checks: words not cut, 44 px targets, one glow, text contrast. Messy data: a caller called "Bartholomew Underhill", "Freezing fog", session 12, turn 148, day 999.
- **Reads for each tap** must not go up from today's count for Next turn.
- **WebKit** on the PC once at the review, with drag and hold first.
- Prior art: the shared scenarios (`docs/testing.md`, Shared scenarios), `sceneForPlayers` tests, `gmPlacePage` tests, `encounterRun` tests.

## Out of Scope

- The pack format and its checker, other than `exploration` and a hazard's `row` and `kind` (loop 1). Rebuilding packs and cleaning old notes (loop 3).
- Ad-hoc encounters. Fights, morale and chases, and the outcome buttons Fight · Talk · Avoid (05, Outcomes): the combat loop. The Messages button. Any change to level-up.
- The town page's own redesign, and downtime's.
- Charter votes, titles and the company (M8).
- "Rest until X", a rest to a chosen hour (Francis, 2026-12-22 17:09 UTC: "later, but not now"). Camp on the new Scene: the built one stays.
- One read of the Scene for each viewer (architecture candidate 6).
- The new sheets of Grant XP and Split party: only their place in the menu changes.
- How the party moves in the wilderness, on water and from point to point: on hold (Francis, 2026-12-22 16:16 UTC for the first two; the third was never walked). A session on what the log keeps (pts-3).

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
11. **Answered** (Francis, 2026-12-22 03:47 UTC, scn-14), traps: "Springing traps is manual by gm, not automatic"; traps get a design session. It was held the same day, 16:17 to 16:37 UTC (trp-1 to trp-10); the row of states came at 17:19 UTC (trp-11). In SB24.

### Readings to confirm (built this way unless Francis says no)
- The sun rises at the right and sets at the left.
- What is left of a hoard stays at the place.
- Dropping "Set the time" means that a wrong clock is fixed with Advance time and roll back only.
- Old shown texts do not carry over to the new player card (SB3).

### Readings on dungeon movement (built this way, and Francis can change each at sitting C)

Francis was told readings 1 to 9 on 2026-12-22, and has not answered them. Readings 10 to 17 come from writing and reviewing this spec, and he has not seen them, except the door table of 15. **Two are ruled since:** the old "spiked" door of reading 5 (pts-32) and reading 13 (pts-34).

| # | Reading | Row |
|---|---|---|
| 1 | "Advance time" (today's "Advance by" too) moves the clock and carries out no plan; only Next turn moves the party | SB10, SB20 |
| 2 | No toast with Undo on any Next turn, the Scene advance loop's built one included (he said it on one picture); a refused one still says why | SB10 |
| 3 | Players and the caller see the line they sent, not the GM's plan | SB23 |
| 4 | Only an open or a broken door lets the marker and the light through | SB21 |
| 5 | "Secret" is the built `way.reveal`, one store. An old "spiked" reads as open, not as blocked, because it means spiked open: **ruled, pts-32** | SB21 |
| 6 | A corridor behind a secret door is left out when the whole level is shown: rock where the map has open rock, else dark (#1816); Reveal shows the door only, not the room behind it | SB20, SB21 |
| 7 | The chosen stair joins the plan, Next turn carries it out, it costs one square, the map closes | SB22 |
| 8 | In the dark a player's line is the finger's own, and stops only at a door that players can see | SB23 |
| 9 | "What do you do?" and Player Actions have no place in any way of exploring; a place's own activities are not shown; the players' time tile and Split party leave the players' page | SB14 |
| 10 | The map file's own mark "this door is closed" is not the source of pts-19: only the pack's words are | SB20, SB21 |
| 11 | The Rules tile: the hat is a picture and not a button; Region opens on Knowledge; the two switches stand on its Rules tab; the players' tiles keep their names | SB8 |
| 12 | The caller is not told that the GM cleared the suggested line | SB20 |
| 13 | On the players' map a door changes its look only when the group has it in sight, not when the GM taps: **ruled, pts-34** | SB21 |
| 14 | A room that the party only walks through counts as entered; its number no longer shows to players (**sfm-3**) | SB21 |
| 15 | The rows of the door table that no ruling names, and the two Lock rules marked there. He read the table and did not object | SB21 |
| 16 | A player who draws a line to a stair says aloud whether up or down | SB23 |
| 17 | A tap on a square draws the shortest way, round shut doors; a tap within a door's 44 px area picks the door and not the square under it; Undo and roll back give the plan back; no book icon where the pack has no such rule | SB20, SB21 |

**The pictures.** Nothing of the dungeon map waits for Francis's yes: he approved the last frames and the parts that were not drawn before (pts-29 to pts-35).

**Not asked, taken as the simplest:** a hidden part with its own stair from another level counts as reachable only once the party has used that stair, or it stands in a part already reachable. "Suggest to Caller" and "Suggest to GM" are the words on the dungeon map; the other suggestion buttons keep the words of 97-P14 to P16.

### Readings on traps (no word from Francis but where a line says so; built this way, and he can change each at sitting C)

| # | Reading | Told to him |
|---|---|---|
| 1 | A trap's row that also hides treasure: the name opens the trap, the rest of the row opens the treasure | no |
| 2 | A trap that the pack does not mark shows no kind: the word "Trap" and a plain mark in the ring | that no kind shows, yes, 16:22 UTC; the word and the mark, no |
| 3 | "Apply to 5 people" from four people; "No one is caught" with nobody picked; ✕ leaves the trap armed | that the GM can close it with no one caught, yes |
| 4 | Every trap starts Armed on the new Scene, also one that today's card recorded as sprung; the GM taps Sprung with nobody caught | no |
| 5 | Only the players of the characters who are caught get the alert | yes, 16:33 UTC |
| 6 | The state is the trap's in the campaign, for every group | no |
| 7 | A found secret door gives no alert: the GM shows it by hand (SB21) | no |
| 8 | After the eye is open, players may read in the log that the trap sprang; they never read that the GM disarmed or re-armed it | no |
| 9 | A player with two characters caught gets two alerts | no |
| 10 | A danger that is no trap has no pop-up; whether it gets "Who is caught?" too stays open | no |
| 11 | The pop-up does not say who walks first, as today's card does: the marching order is on the page | no |
| 12 | After a tap on Armed or Disarmed the trap's pop-up closes at once, as he ruled for a door (pts-33) | no |
| 13 | A tap on Sprung while the trap is disarmed says that it must be armed first; a sprung trap can go straight to Disarmed. With reading 12, from Disarmed to Sprung takes a tap on Armed, the name again, then Sprung | no |

**The pictures.** Francis approved 97-G75 and 97-P36 on a card (16:36 UTC), which said that the builders can start on the trap rulings. He chose the row of states of 97-G71 to G74 from three forms (17:19 UTC, trp-11); their screens may be built. **Two frames have no yes of their own:** 97-G70, the underlined name in the place's text, drawn from trp-2 and trp-3 and shown to him at 17:34 UTC; and 97-G77, how the status list opens (SB25), shown to him at 16:59 UTC. The driver lets both be built (17:24 and 17:35 UTC), an exception to "Mockups first" of `CLAUDE.md`: 97-G70 from those rulings, and 97-G77 from gms-3 and gms-5, with Claude's reading of how the list opens. Their built pictures go to him first at sitting C, and he can change either. Not drawn: a long trap text, more than eight people, 1024 px, "No one is caught".

### Readings on encounters (no word from Francis; built this way, and he can change each at sitting C)

| # | Reading | Told to him |
|---|---|---|
| 1 | The encounter panel has no ✕, so the book icon stands alone in the corner, on the line of the name, and that line stays in view | yes, 17:00 UTC; not answered |
| 2 | After the last answer the panel opens at its results, not at its top | yes, 17:00 UTC; not answered |
| 3 | Foes outwitted, captured or scared away count for XP like foes killed; the stepper starts at the number met, and the GM lowers it or taps Skip; the app never asks how it ended | yes, 17:00 UTC; not answered |
| 4 | Fights, morale and chases are not in this build | yes, 17:00 UTC; not answered |
| 5 | Done shows until an answer stands, and ends the encounter with no XP and no treasure step; after that, Reroll and Resolve encounter | no |
| 6 | The panel has the book icon before the run too (97-G13 is drawn without it); the run's sheets have none | no |
| 7 | No line says what each character gets (97-G20): the XP goes to party XP, and the ⓘ says so, as built | no |

**The pictures.** Francis chose 97-G81 (atr-1) and 97-G83 (atr-2) from two pictures each. Only the panel counts in 97-G81 and G82, and only the open Move on in 97-G83. 97-G82 had no card of its own. Not drawn: 1024 px, the panel before the run with the icon, the reader opened from this icon. The first built pictures of 97-G82 and of the panel before the run go to him at sitting C.

### Readings on the night's rest (Claude's; Francis ruled on none of them)

Built this way, and he can change each at sitting C. The numbers 1 and 6 are not used: he ruled on them (nrs-12, nrs-11). "Told to him" means that a message to him said it, not that he answered.

| # | Reading | Told to him |
|---|---|---|
| 2 | A plan on the dungeon map waits through the night | no |
| 3 | A night shows no toast, like Next turn | no |
| 4 | The book icon stands on 97-G95 also, by his rule of 16:26 and 17:00 UTC; he approved that tile before the rule | no |
| 5 | The hour of study is added once for the party | yes, 03:42 UTC |
| 7 | A night that starts early, at noon for example, runs to dawn and not for its hours only | no |
| 8 | "Until rest" statuses and the push-on condition end for those who slept badly, too: the party rested its 8 hours (nrs-7) | no |

### Order and size
- **First:** SB1, SB2 and M1. Then SB3. Then the rest side by side where they share no file. The rows that need `SceneTime.tsx` (SB2, SB7, SB10, SB11) run one after the other, after the Scene advance loop.
- **The dungeon map:** M10 and M11 first (PC), then SB20 with SB21 and SB22 after SB2 and SB10's Next turn, then SB23 after SB16. #1785 can go to `main` before all of them.
- **Traps:** M12 (#1796, PC) after #1193 and #1668 (the log's rule reads `private.trap_revealed`), M1, M7 and the notices of SB14 (#1689); the pack's `kind` (#1795); then the screens (#1697), whose "+ Effect" waits for SB25's list.
- **The GM's statuses:** the list and the + on the Player tab first, then the tap on the circle (SB25, Order rule). No migration.
- **A night's rest:** M13 (PC) after M6 and the Scene advance loop's function; the pack fields (G-317, G-318) beside it; then the screens, after SB2's notices, SB7 and SB16. The Rest sheet's "Until morning" shows only when the night works.
- **SB18 last.** The old Scene stays until the new one covers it, so the branch is always playable.
- **Tickets, estimate** (written before SB20 to SB25): 18 low, 22 likely, 29 high; 9 of them are on the PC for their migration. Several rows are two tickets: the PC's database part, then the cloud's screen part.
- **The branch lives long.** It cannot merge to `main` before the packs are rebuilt, and the order says that loop 3 starts "after" this one. Read as: loop 3 starts when this loop passes sitting C on its branch, and both go live together. The driver merges `main` into the branch after each group of tickets, so that the branch does not drift.
- **Not checked at this step:** the wireframe with a screen reader; drag on a real iPad; how the page reads with a long real place text. The first ticket of SB3 checks the last with the longest invented text.
