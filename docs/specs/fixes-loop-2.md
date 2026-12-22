---
status: built, merged 2026-12-08 (PR #764). Written 2026-12-07 by the designer from Francis's `/to-spec` of 2026-12-07 (fixes loop 2, step 2; no interview, everything ruled at sitting A). Sitting B done 2026-12-07 (Francis, one question at a time through the driver): B1 "a" (the star on abilities and traits only; a pinned patron to a later loop, with a frame); B2 "a" (no spread: today's pop-up unchanged, no Tables tab); B3 "a" (the "pictures did not come" row and the Undo after an Update keep today's look at the top of the new card; "Import the .zip…" the accent when pictures were left behind; drawn in 72-H2, his yes at sitting C); B4 "a" (one notice with no action: the box says its words, a tap opens the notices sheet); B5 "a" (the after-level text is on the spread's last pages only); B6 "yes" (FX2-14's migration); B7 read, "no changes"; B8 "a" (turns below one hour, then hours); B9 "a" (the hit dice line by the field's `fill` only); B11 "a" (the picture save reports each picture; the pack's own save is one step, no count); the plain part and the ticket list, "yes". B10 and B12 to B30 were ticketed by the driver. The test seams, agreed by Francis 2026-12-07 ("yes"): seam 1 the app's rules without a screen (the burden's level words and heading, fx2-15, fx2-17; the save number, fx2-16; the item fields reader, fx2-6, fx2-7; the clean-break page function, fx2-29; the notice button's choice, fx2-9; the session-number command and its event, fx2-2, fx2-25; the Reference filter, G3, G6); seam 2 rendered screens (Details, the save tiles, the star in the player's own view, Prepare's full list, the item pop-up, Depart's 2 by 2 grid, the import result, the class and kindred pages); seam 3 the pack checker (unnamed burden levels; the new spread, after-level-N and quality-words fields); seam 4 the database test, on Home One (G3 against row-level security; the session number's migration); seam 5 the real-browser layout suite against page 72 at 1180 × 820, the PC and 375, light and dark, every pop-up fitting the screen with the page scrolled (item 11), Playwright at most `--workers=2`. No new seam. The thirty questions of sitting B (B1 to B30) are ruled or ticketed: Further Notes. Parts checked against the code 2026-12-07 at `main` 758f4378
loop: fixes loop 2 (one spec)
rulings: docs/design/rulings/fixes-loop-2-a-2026-12-07.md (fx2-1 to fx2-29, the clean-break rule, Notes for the spec); 09 lines in docs/09-new/fixes-loop-2-sitting-a.md and docs/09-new/fixes-loop-2-spec.md (the spec's own choices). Earlier rulings read with them: dec-save-bonus-in-number-2026-11-24.md (an always-on save bonus is in the number; restated by fx2-16), pg28-7 and euf-2 (the pinned pop-up's moves and its star), tfb-4 (the burden's levels in a pop-up), fxl-5, fxl-7, fxl-9 and fxl-12 (an item's words; the import's panel; `docs/specs/fixes-loop.md`), cef-1, cef-2 and cef-10 (the book format; `docs/specs/creation-entry-format.md`), pf-18 (rule text in blocks), p2p-5 (Depart's methods), pp-33 (bonus hit points)
intents: docs/intents/fixes-loop-2-2026-12-07.md (accepted 2026-12-07; each item's number is the intent's)
mockups: december/72-fixes-loop-2-sitting-a.html (page 72), approved 2026-12-07: the tablet frames 72-A1, A2, A2b, A3, A3b, A4, B1, B2, B3, B4, B5, B5b, B5c, B6, B6b, B7, C1, C2, D1, E1, E2, G1, G2, G3, H1, H2, H3 by Francis ("approved"); the phone frames 72-P1 to P7 by Claude, after the impeccable audit. The PC does not differ. Pieces with no frame: G3, G6, G7, G59, G71 and the save number: none: data and logic only
order: FX2-1 (G3) first, alone: hidden data (hard rule 5). Then three chains, which run side by side. Chain A, the sheet (`src/app/CharacterSheet.tsx`): FX2-4, FX2-5, FX2-6, then FX2-11a, then FX2-11b. Chain B, the checker and 07 (`scripts/check-pack.mjs`, `docs/pack-checker.md`, `docs/07-content-packs.md`): FX2-5, FX2-8, FX2-10; FX2-10 before FX2-11a. Chain C, the GM's Scene (`src/app/SceneTime.tsx`): FX2-13, then FX2-14. FX2-7 (Dialog) early, before the pop-up tickets FX2-8, FX2-9, FX2-11a and FX2-11b. FX2-9 after `creation-entry-format` is merged to `main`, and before FX2-11a (FX2-9, FX2-11a and FX2-11b touch `src/ui/creation.tsx`). FX2-2, FX2-3, FX2-12, FX2-15 and FX2-16 share no app file with the others and run beside them, two or three in flight. The one file all share is the layout harness, where each visible ticket adds its own scene. Migrations: FX2-14 (always) and FX2-1 (only if a leak is found); both go to Home One. After the performance loop (08). Issues: parent #741; FX2-1 to FX2-10 are #742 to #751, FX2-11a #752, FX2-12 to FX2-16 #753 to #757, FX2-11b #758. **Push order** (`npm run migrations:pending -- --before 20261207160000`, run 2026-12-07): eight migrations on other branches come first, in stamp order: `20261206234000_perf_723_ticks_and_scene_read`, `20261207015100_perf_723_scene_read_no_pictures`, `20261207060000_perf_726_scene_time_parts`, `20261207083500_perf_727_shared_reader_parts`, `20261207110000_perf_733_player_reader_parts`, `20261207120000_perf_728_player_tab_parts`, `20261207140000_perf_738_host_parts` (all `performance-store`) and `20261207030000_fix_732_repeat_overlap` (`fix-732-repeat-overlap`). FX2-14's migration is stamped after `20261207140000` and is pushed only once those eight are on the test project and `main`; so is FX2-1's, if it has one. None of the eight changes `public.sessions` or its trigger (`perf_726` only reads sessions)
estimate: 22 / 32 / 46 builder turns, low / likely / high, before review rounds (17 tickets: FX2-1 to FX2-16, FX2-11 in two halves; the figures are those of the 16, not counted again). The wide ones: FX2-5 (the burden, cause unknown), FX2-10, FX2-11a and FX2-11b (the spread), FX2-15 (the import's card)
---

# Spec: fixes loop 2

Francis played on 6 December and sent twenty-one notes. Sitting A, on 7 December, took about twenty-four things into this loop: the faults, the small changes, three larger pieces (what a pack import shows, the session number set by hand, a class's and a kindred's pages from the book) and five older faults. This spec builds them. The Player tab's Details sits closer and loses its hit dice line. The burden shows, under its own heading, with levels that have names. The notice box says the notice and does its one action. A player stars their own abilities and traits. Pop-ups keep inside the screen. An item's pop-up reads as words, for every kind of item. Prepare lists every spell. Depart's methods are a 2 by 2 grid. The GM sets the session number. A pack import says what came in, at the top of the screen. A class and a kindred open as the book's spread, in pages. One check comes first: whether a player's device can receive a GM reference panel.

Every example is invented: "Wren" a character, "Lantern Warden" a class, "Bog folk" a kindred, "Reed sling" an item, "The Sunken Mill" an adventure pack, "Fen Almanac" a setting pack.

## Problem Statement

**A player's Reference may list the GM's panels** (G3). Unproven. If it is true, hidden data reaches a player's device.

**The Player tab wastes space and misses things.** Details has wide gaps and a hit dice line (item 1). A label reads "Backgrounds" (item 2). The burden does not show though the setting has a burden rule (item 5); when it shows it has no heading, and each level is named by its own limit, "Up to 400 coins", so the table says the same thing twice (item 6). The notice box reads "1 notice" and hides that it only lights a torch (item 20). Francis asked for the save's modifier under its number (item 3).

**A player cannot star their own things** (item 8): "[The player] cannot favorite any traits abilities or patron but should be able to". The GM's view of the same sheet has the star.

**Pop-ups are hard to read or to reach.** "Pop up sheets should always [fit] the screen" (item 11). Move up and Move down are two wide rows (item 4). An ability's rules text is one paragraph (item 7a). "the sling and other item detail panels are horrible" (item 16): they list Category, Slot, Blurb and Weapon tags as raw fields.

**Prepare hides spells** behind "7 more at level one" (item 15).

**The GM's Scene has rough edges.** Depart's Exploration method is three pills and a fourth wrapped alone (item 9). A session number moved forward in a test cannot be set back (item 12). The end card does not show a bonus to hit points (#716), and the bonus band says "until you rest" for a bonus a clock ends (#715).

**"Pack importing updates look like bugs"** (item 10): the result is a toast and a panel below the fold; "Currently I need to scroll".

**A class's info lacks its tables** (item 19): Francis wants the class's whole spread as the book prints it.

**Long names are cut** in the marching order (item 21).

**Older faults wait** (pp-19): a patch that removes an entry still shows it (G6); the options list misses one option (G7); the GM's place page shows the players' cropped map (G59); a panel loses its line breaks (G71).

## Solution

**G3 first** (fx2-1). A database test proves what a player's device receives. A leak is closed in the database, never in the screen. No leak: the test stays as the proof.

**Details** (items 1, 2; 72-A1, P1). Lines sit 8 px apart. A line that opens an entry is one button, the whole row. No hit dice line. The label reads what the campaign's character field is called (Implementation Decisions, item 2).

**Saves** (item 3, fx2-16; 72-A1, A4). The tile shows the number to roll, an always-on bonus counted in. A line under it only for a bonus that holds at times ("9 vs rot"). The save's pop-up lists the base and each modifier on its own line. Nothing is redrawn; a test pins it.

**The burden** (items 5, 6; fx2-15, fx2-17; 72-A1, A2, A2b, P1). The tile shows whenever the campaign tracks a burden. It has its own heading beside Movement: the pack's word ("Load"), else "Encumbrance". The whole tile opens the levels. A level reads its name ("Burdened"). The setting's own names come first; where it names none, the names come from another pack in the campaign, and the pop-up says which ("Level names: from your Reed Marches homebrew pack."). With no names anywhere the level reads as built, and the pack checker warns.

**The notice box** (item 20, fx2-9; 72-A1, A3, A3b, P1). One notice with an action: the box says the notice and its action, "No light · Light a torch", and one tap does it, with the toast and Undo as built. One notice with no action: the box says the notice's words, and a tap opens the notices sheet (B4). Several: "2 notices", and a tap opens the sheet. None: "No notices", in the same place.

**The star and the moves** (items 8, 4; 72-B1). In the player's own view an ability's or a trait's pop-up carries the star, as the GM's view does. A pinned one's pop-up ends with "Order in At hand" and two 44 px icon buttons, up and down.

**An ability in book format** (item 7a, fx2-10; 72-B2). A pack that writes an ability's text in blocks gets sub-headings, a list, a book table, its uses as a labelled line and a cross-reference as a link, in the one look of cef-1. No roll control (7b is parked).

**Pop-ups fit** (item 11; 72-B3). Every pop-up and sheet keeps inside the screen wherever the page is scrolled: its name and its foot stay in view and its words scroll inside it. A short one hugs its words.

**An item's pop-up** (item 16; fx2-6, fx2-7; 72-B4, B5, B5b, B5c, P2). The description; then the fields that fit the kind; every quality written out in full; Cost (Value for treasure) and Weight; the source. No raw field.

| Kind | Shown, in this order |
|---|---|
| Weapon | description · Weapon · Damage · Qualities, a labelled line each, in full · Ammunition and its count · Cost · Weight |
| Armour | description · Armour (its type) · Armour class · Qualities · Cost · Weight |
| Gear | description · Gear (its category's word) · the figures the item has ("Burns: 4 turns a refill of oil") · Cost · Weight |
| Treasure | description · Treasure (its category's word) · Value · Weight |

**A class and a kindred as the book's spread** (item 19; fx2-18 to fx2-23, fx2-26 to fx2-29; 72-B6, B6b, B7, P3). Where the pack holds the spread, the pop-up opens on its first page: the header block, the words, the tables, what comes after a given level. A chevron at each side turns the page; past either end there is none. The foot says "Page 1 of 3". Pages break where the screen fills, by the clean-break rule, so a phone has more pages; on a phone the chevrons sit in the foot. A cross-reference is a link to that rule's entry. In creation the side panel holds the same pages, with Pick at its foot. A pack with no spread keeps today's pop-up.

**Prepare** (item 15, fx2-14; 72-C1, C2, P6). Every spell is its own row. A chosen spell's name is bold. − at 0 is as built.

**The marching order** (item 21; 72-D1, P4). A name shows whole: it wraps, and a long one steps down to 16 px. Each person's figures sit at the foot of their place, so a rank lines up.

**The bonus band and the end card** (#715, #716; 72-E1, E2). The band says the time left, "Bark hide, 6 turns left", and from one hour up in hours, "2 hours left" (B8); a bonus a rest ends keeps "until you rest". The end card's row shows "+4 bonus" under the hit points.

**Depart** (item 9, fx2-24; 72-G1, P5). The methods are a 2 by 2 grid of equal buttons. One line under it says where the chosen one came from.

**The session number** (item 12; fx2-2, fx2-25; 72-G2, G3). "Session 4." in the GM's head is underlined as "Set the date" is. It opens a small pop-up: the number, and Set. A number used before is allowed. After Set: the head reads "Session 2.", the toast says "Session 4 is now Session 2." with Undo, and the log keeps both.

**The import** (item 10; fx2-11, fx2-25; 72-H1, H2, H3, P7). After Save to your library the screen is at its top, where one card stands. While it runs: "Importing The Sunken Mill…", what it is doing and a bar. When done: "The Sunken Mill is in your library.", what came in, a fold for what the pack did not say clearly (each line says what is wrong and what to do), Close, and Browse it as the one accent. The new pack's row is marked in the list.

**The older faults** (G6, G7, G59, G71). A removed entry is gone from the rules browser and the GM reference. The options list shows every option. The GM's place page shows the GM's whole map. A panel keeps its line breaks.

## User Stories

Hidden data
1. As a player, I want my device to receive no GM reference panel, so that hidden means hidden.
2. As the GM, I want a test that proves it against the database, so that I do not rely on the screen.

Details and Saves
3. As a player, I want Details' lines closer together, so that more of my sheet fits the screen.
4. As a player, I want no hit dice line in Details, so that I read only what I use.
5. As a player, I want a Details line that opens an entry to be one tap on the whole row, so that I do not aim at a word.
6. As the GM, I want a character field's label to read as I named it, so that "Background" is my word and not the app's guess.
7. As a player, I want each save tile to show the number I roll, with every always-on bonus counted, so that I do no sums.
8. As a player, I want a line under a save only for a bonus that holds at times, so that the tile stays calm.
9. As a player, I want the save's pop-up to list the base and each modifier on its own line, so that I see where the number comes from.

The burden
10. As a player, I want the burden tile on my Player tab whenever the campaign tracks a burden, so that I know my speed.
11. As a player, I want the same on the Pack tab, so that both agree.
12. As a player, I want the tile under its own heading, in my setting's word, so that I find it.
13. As a player, I want each level to have a name, so that the table does not repeat its limit.
14. As a player, I want the pop-up to say which pack gave the names when my setting gave none, so that I know whose words they are.
15. As a player, I want the whole tile to open the levels, so that the tap is easy.
16. As the GM, I want a burden of 999 over a limit of 800 to read "Overloaded", so that messy figures still read.
17. As a pack author, I want the checker to warn when my burden levels have no names, so that I add them.

The notice box
18. As a player with one notice, I want the box to say it and its action, so that one tap lights my torch.
19. As a player, I want the toast and Undo after that tap, so that a slip costs nothing.
20. As a player with several notices, I want the count, so that I open the sheet and choose.
21. As a player with none, I want "No notices" in the same place, so that nothing under it moves.

Stars and moves
22. As a player, I want the star on my own ability's pop-up, so that I pin it to At hand.
23. As a player, I want the star on my own trait's pop-up, so that I pin that too.
24. As a player at the limit of pins, I want the star to stay a button and say why, so that I am not left guessing.
25. As a player, I want Move up and Move down as two small icon buttons, so that the pop-up is short.
26. As a player using a screen reader, I want each icon named ("Move Steady flame up in At hand"), so that I know what it does.
27. As a player, I want no up button on the first pinned one and no down button on the last, so that there is no dead button.

Book format and pop-ups
28. As a player, I want an ability's sub-headings, list and table set out as the book sets them, so that I read it at a glance.
29. As a player, I want its uses as a labelled line, "Uses: 1 of 3 left today", so that the count is words.
30. As a player, I want a cross-reference to be a link, so that I open the rule it names.
31. As a player, I want every pop-up to keep inside my screen when the page is scrolled, so that I never scroll to find its ✕.
32. As a player, I want a long pop-up's name and foot always in view, so that I can close it.
33. As a player, I want a short pop-up to hug its words, so that it does not fill the screen.
34. As a phone user, I want a sheet from the foot to be at most 90% high, so that I see what is behind it.

The item pop-up
35. As a player, I want a weapon's pop-up to show Weapon, Damage, each quality in full, Cost and Weight, so that I need no book.
36. As a player, I want every quality written out, not behind a tap, so that I read it in one look.
37. As a player, I want the ammunition and its count on their own line, so that I see what is left.
38. As a player, I want armour to show its type and armour class, so that I see what it gives.
39. As a player, I want gear to show its own figures, so that a lantern says how long it burns.
40. As a player, I want treasure to show its value, so that I know what it is worth.
41. As a player, I want no Category, Slot, Blurb or Weapon tags row, so that I never read raw data.
42. As a player, I want the pack's short description first when it has one, so that I know what the thing is.
43. As a player, I want the rolls, Give to…, Put in… and Drop as built, so that nothing I use moves.
44. As the GM, I want an unidentified item to show no more than today, so that nothing hidden is told.

The class and the kindred
45. As a player, I want my class's info to open as the book's spread, so that I read it as the book prints it.
46. As a player, I want it in pages with a chevron at each side, so that I am not overwhelmed.
47. As a player, I want "Page 1 of 3" in the foot, so that I know how much there is.
48. As a player, I want no chevron past either end, so that there is no dead button.
49. As a player, I want a heading kept with its text, so that no page ends on a heading.
50. As a player, I want a table that fits a page never split, so that I read it whole.
51. As a phone user, I want a long table split between rows, with its head row again and "(continued)", so that I keep my place.
52. As a phone user, I want the chevrons in the foot, so that my thumb reaches them.
53. As a player, I want my own level's row bold in the tables, so that I find my row.
54. As a player, I want a cross-reference in the spread to be a link, so that I open the rule.
55. As a player who turns the tablet, I want to stay on the page that holds the line I was reading, so that I do not lose my place.
56. As a player in creation, I want a kindred's pages in the side panel with Pick at the foot, so that I read and choose in one place.
57. As a player whose pack has no spread, I want today's pop-up, so that nothing is lost.
58. As a pack author, I want a field for the spread and a field for the after-level-N text, so that I can write them.
59. As a pack author, I want the checker to check both fields, so that a fault is found before play.

Prepare, marching order, band, end card
60. As a caster, I want every spell as its own row in Prepare, so that I see the whole list.
61. As a caster, I want a chosen spell's name bold, so that I see my picks.
62. As a caster with nothing prepared, I want "0 of 3", so that the count is honest.
63. As a player, I want a long name whole in the marching order, so that I know who is where.
64. As a player, I want each person's figures at the foot of their place, so that a rank lines up.
65. As a player, I want the bonus band to say its time left, so that I know when it ends.
66. As the GM, I want "+4 bonus" under a character's hit points on the end card, so that I heal the right amount.

The GM's Scene
67. As the GM, I want Depart's methods as a 2 by 2 grid of equal buttons, so that none stands alone.
68. As the GM, I want one line that says where the chosen method came from, so that I trust the pick.
69. As the GM, I want to set the session number by hand, so that a test session does not spoil the count.
70. As the GM, I want a number I used before to be allowed, so that I am never blocked.
71. As the GM, I want the log to keep both sessions of one number, each with its date, so that nothing is erased.
72. As the GM, I want Undo in the toast, so that a wrong number costs one tap.
73. As a player, I want no way to set the number, so that only the GM does.

The import
74. As the GM, I want the screen at its top after an import, so that I see the result without scrolling.
75. As the GM, I want one card that says what is happening while a pack is saved, so that it does not look like a bug.
76. As the GM, I want a second tap on Import a file to be answered while one runs, so that I know why nothing started.
77. As the GM, I want the card to say what came in, so that I know the import worked.
78. As the GM, I want what the pack did not say clearly in a fold, each line with what to do, so that I can fix it.
79. As the GM, I want the new pack's row marked in the list, so that I find it.
80. As the GM, I want Browse it as the one accent, so that the next step is plain.

The older faults
81. As the GM, I want an entry a patch removed to be gone from the rules browser and the GM reference, so that the table plays the patched rules.
82. As the GM, I want every option in the options list, so that I can choose each.
83. As the GM, I want my place page to show the whole map, so that I see what the players do not.
84. As the GM, I want a reference panel to keep its line breaks, so that I can read it.

## Implementation Decisions

A line that says "built" names the file and the function that hold it, read at `main` 758f4378. Everything else is a requirement.

### FX2-1. G3: what a player's device receives (hard rule 5)

- Built: the database keeps a rules set's `gmReference`, `monsters`, `magicItems` and `procedures`, and any section marked `gmOnly`, from players (`supabase/migrations/20261102130000_m5b_g5_gm_reference_hidden.sql`, `private.overrides_for_players`, line 13, and `private.hidden_keys`, line 44). The GM reference screen gives a player nothing (`src/app/GmReference.tsx`, `useReferenceMenuItem`, line 67). A player's Reference is the rules browser in a campaign (`src/app/RulesBrowser.tsx`, fed by `campaignEntriesInPlay` at line 545).
- Required: a database test, as a player of the campaign, reads every rules set of an invented pack that has a `gmReference`, a `gmOnly` section and a `byOption` override that carries each. The read holds none of them. A second test at seam 1 builds the rules browser's list from that read and finds no GM panel.
- A leak found: a new migration closes it (fix forward), applied on Home One; the screen is not the fix. No leak: no migration, and the two tests stay.

### FX2-2. G6 and G7: entries and options in play

- G6. Built (as of 2026-12-08; since the setting-in-play loop it is `bookView`, `src/modules/library/settingInPlay.ts`): `campaignEntriesInPlay` (`src/app/campaignSetting.ts`, line 180; called at `RulesBrowser.tsx` 545 and `GmReference.tsx` 112) leaves out an entry marked `removed` and an entry whose option is off. Its callers: `src/app/RulesBrowser.tsx` and `src/app/GmReference.tsx`. Required: an entry that an attached pack's patch removes is in neither screen. The first test is written against today's build, with an invented supplement whose patch removes one entry; if it passes, the builder says so in `pr-text.md` and G6 closes with the test.
- G7. Built: `readOptions` (`src/modules/library/options.ts`, line 87) reads entries of kind `option` only, drops a choice with no id and drops an option with no choices. Its nine call sites, in six files: `NewCampaign.tsx` (166), `SettingRules.tsx` (219, 308), `SettingRulesPack.tsx` (111), `RulesForCampaign.tsx` (424), `campaignSetting.ts` (143, 254), `src/modules/library/campaignPacks.ts` (360, 416). Required: every option an attached pack gives shows in the campaign's options list. The cause is unproven: the builder gets the option's shape from the driver (the private pack), writes it as an invented fixture, and fixes the reader. An option the reader still leaves out is named by the pack checker, not dropped in silence.

### FX2-3. G59 and G71

- G59. Required: the GM's place page shows the GM's whole map, not the players' cropped view. G71. Required: a reference panel keeps the line breaks its text has.
- Neither fault was found in the code by two searches. The ticket carries the gap list's own words for each (the driver's list of 5 December). Each fix starts with a test that fails on today's build.

### FX2-4. The Player tab: Details, the notice box, the bonus band, the save number

- Details, item 1. Built: `PlayerDetails` (line 99) and `detailsItems` (line 37) (`src/app/player/PlayerDetails.tsx`); the lines' spacing is `.player-details > .book-line` (`src/app/player/PlayerDetails.css`, line 70). Required: 8 px (`--space-2`) between lines; a line that opens an entry is one button, the whole row, at least 44 px high, named "Class: Lantern Warden. Open".
- The hit dice line. Built: Details' rows are the campaign's character fields (`playerDetailRows` from `detailFieldRows`, `src/app/CharacterSheet.tsx`); a field that shows a filled figure names it in `fill` (`src/modules/characters/fields.ts`). Required: the Player tab's Details has no line for a field whose `fill` is `hitDice`. The full sheet's "Details and backstory" is not changed.
  - Where: `detailFieldRows` (`CharacterSheet.tsx`, line 1614) feeds both the full sheet (line 2423) and `playerDetailRows` (line 2593). The new filter goes in `playerDetailRows` only: it already finds each row's field by key (`fieldDefs.find`), and the field holds `fill` (`fields.ts`, line 32).
  - Not this: `r.name !== "hitDice"` at `CharacterSheet.tsx` 2085 is another list, the Abilities' worked-out figures, which it leaves the hit dice out of by the filled value's name. No Details row is taken out there. The spec's wording stands. Ruled (B9): the line is matched by the field's `fill` only; a hand-made hit dice field with no `fill` keeps its line.
- Item 2. Built: a Details label is the character field's own label, `field_definitions.label`, copied from the pack's sheet layout when the campaign was made (`sheetSections`, `src/modules/characters/fields.ts`), and the GM can rename it (`field.update`, the same file). So "Backgrounds" is the pack's word. Decided: the app does not make a label singular; it shows the label as given. The fix is the label: the pack's layout says "Background" (pack work), and in a campaign already made the GM renames the field under Setting rules, Character fields. No app change; no ticket line beyond a test that the label shows as given.
- The save number, item 3. Built: `saveWorking` (`src/modules/characters/saveWorking.ts`, line 119; called at `CharacterSheet.tsx` 1901) counts every bonus that always holds into `figure`; `SaveTiles` (`src/app/FigureSheets.tsx`, line 87) shows `figure` and the at-times lines; `saveSheetOf` (the same file, line 48) gives the pop-up its rows. Where `saveWorking` returns null the tile shows the uncounted figure. Required: tests at seam 1 for each shape of always-on bonus the packs use (a kindred's, a class's, a trait's, one by a score's row): the tile's number has it counted, and the pop-up lists the base and each modifier. A shape that is not counted is the fault item 3 saw, and is fixed in `saveWorking`.
- The notice box, item 20. Built: `noticesWords` (line 12) and the box, `PlayerNotices` (line 96) (`src/app/player/PlayerNotices.tsx`); a notice's action is its `act` (`noLightNotice`, the same file, line 27); the sheet is `NoticesSheet`. The one notice built is "No light", handed in at `src/app/PlayerScreen.tsx` 536. Required: one pure function chooses what the box does: no notice, "No notices"; one notice with an action, the notice's words and the action's ("No light · Light a torch"), and a tap runs the action; two or more, the count, and a tap opens the sheet. The box keeps its place and size in all three. Its spoken name says the same ("No light. Light a torch, 3 left"). On a phone the box sits under hit points (72-P1).
- The bonus band, #715. Built: `bandSourceWords` (`src/modules/characters/hp.ts`, line 278; drawn at `src/app/HpInPlace.tsx` 296) says the source and "until you rest"; a bonus a clock ends holds `endsAt`.
  - The end is stored: `characters.bonus_hp_ends_at`, seconds on the campaign clock (`supabase/migrations/20261206030000_pp_bonus_hit_points.sql`). Its setter is `character.grantBonusHp` (`hp.ts`, line 124), from `bonusEndOf` (`src/app/bonusHpHeld.ts`). `useBonusHpHeld` (the same file) reads it with the clock now. No field and no command is missing.
  - `inUnit` (`src/modules/expedition/clock.ts`, line 129) turns seconds left into a count of one unit, rounded up. Not stored: the unit the bonus was given in. Required (B8): a bonus with `endsAt` and less than one hour left reads in turns, the campaign's exploration step, "Bark hide, 6 turns left", "1 turn left" for one; with one hour or more left it reads in hours, "2 hours left", "1 hour left" for one; each count rounded up, as `inUnit` does, and the words are the campaign's own time units. A bonus a rest ends reads as built.

### FX2-5. The burden (items 5, 6a, 6b)

- Built: the tile is `LoadSummary` (`src/app/LoadSummary.tsx`, line 28); its callers are `CharacterSheet.tsx` (1982: the Player tab and the full sheet), `CharacterOverview.tsx` (125), `PackLoad.tsx` (65), `PackScreen.tsx` (719, 833) and `StartingGear.tsx` (910); the gallery draws it twice (`src/gallery/PackStandardSpecimens.tsx`). The Player tab draws it only when `showLoad` holds (`CharacterSheet.tsx`, line 1944): a load was read (`useCarriedLoad`, line 528), the campaign's stored mode is not `none` (`loadInventorySettings`, `src/modules/inventory/inventory.ts`, line 827) and the setting has an encumbrance section (`combineEncumbrance`, `src/modules/inventory/encumbrance.ts`, line 163). `readTiers` (the same file, line 147) drops a level that has no `label`.
- The stored mode is `campaigns.settings.encumbrance.mode`, read by `encumbranceModeOf` (`src/core/campaignSettings.ts`, line 142). Its setters: the new campaign (`src/app/NewCampaign.tsx`) and `rules.setOptions` (`src/modules/library/campaignPacks.ts`, `setPackOptions`).
- Item 5, required: where an attached pack's rules give a burden mode and the campaign has not chosen "Not tracked", the tile shows on the Player tab and the Pack tab. The cause is unknown. The three places to look, in order: the stored mode left at `none` when the campaign was made; the read that fails and leaves no load; levels dropped for having no label. The builder gets the campaign's facts from the driver and writes the fault as a failing test first.
- A level with no `label` is kept, not dropped.
- **Two new pack fields** (the spec's choice; 09 line in `docs/09-new/fixes-loop-2-spec.md`), both in a rules set's `encumbrance` section. `heading`: the setting's word for the burden ("Load"). `levelNames`: a list of words, lowest level first, for the levels of the mode in play (`["Fleet", "Laden", "Weighed down", "Staggering"]`). A pack with no levels of its own may give `levelNames` alone, as a homebrew pack does.
- A level is **unnamed** when it has no `label`, or its `label` holds its own limit's figure ("Up to 400 coins").
- The level's word, one pure function: the level's own `label` when named; else the name at its place in the `levelNames` of the highest pack in the campaign's stack that gives a list as long as the levels; else as built. The function also says which pack gave the names, when it is not the pack that gave the levels.
- The heading, one pure function: the `heading` of the highest pack in the stack that gives one, else "Encumbrance". It is the tile's heading, beside Movement's, and the pop-up's title and table caption ("Load by weight").
- The whole tile is one button that opens the levels (`levelsPopUp`), named "Encumbrance: Burdened, 412 of 800 coins’ weight. Open the levels". The pop-up gains one labelled line, "Level names", only when another pack gave them. Every caller of `LoadSummary` reads the same words; the heading beside Movement is the Player tab's and the full sheet's.
- The checker: a warning, among the Format notes, for a rules set whose burden levels are unnamed and whose own `levelNames` is absent; a note for a `levelNames` that is not a list of words, or not as long as the pack's own levels; a note for a `heading` that is not words.

### FX2-6. The star and the moves (items 8, 4)

- Built: the star is `EntryPinStar` (line 59) and the moves are `PinMoves` (line 42) (`src/app/player/PlayerTraits.tsx`); the Player tab hands them to the sheet as `sheetPins` (`src/app/PlayerScreen.tsx`, line 393); the sheet puts the star on an opened entry only when its name is among `pinnableNames`, the rows of Abilities and Traits (`src/app/CharacterSheet.tsx`, line 2267; the star at 2732, the moves at 2734). The commands are `character.pin` (line 24) and `character.movePin` (line 57) (`src/modules/characters/pins.ts`), allowed to whoever may change the character.
- Item 8, required: signed in as the character's own player, every pop-up of an ability or a trait on the Player tab carries the star, whichever row or link opened it. The path that lacks it is not found; the first test renders the tab as a player and opens each way in. Ruled (B1): the star is on abilities and traits only; a pinned patron goes to a later loop, with a frame, and the patron has no star here.
- Item 4, required: `PinMoves` draws one row, the words "Order in At hand" at its left and two 44 px square icon buttons at its right, 8 px apart, named "Move Steady flame up in At hand" and "… down …". The first pinned one has no up button and the last no down button (as built: no disabled button). Each moves at once and the pop-up stays open.

### FX2-7. Pop-ups fit the screen (item 11)

- Built: `Dialog` (`src/ui/Dialog.tsx`) is drawn in a portal, fixed to the screen; `.dialog` has a most height of the screen less its gutters and scrolls as a whole (`src/ui/Dialog.css`); `.dialog--wide`, `.dialog--picture`, `.dialog--preview`, `.dialog--full`, `.dialog--drawer` and `.dialog--side` set no most height.
- Required, for every form of Dialog but the full-screen one: it is never taller than the screen less its margins and the safe areas, wherever the page is scrolled; its head (the name and ✕) and its foot (the buttons) stay in view, and the part between scrolls; a short one is as high as its words. A phone's sheet from the foot is at most 90% high (as built). A pop-up opened from a sheet keeps its own form (`SheetScope.Provider value={false}`).
- The cause of what Francis saw is not found. The first layout check opens a long pop-up on a scrolled page at 1180 × 820 and at 375 × 812 and fails on today's build.

### FX2-8. The item's pop-up (item 16)

- Built: the Pack's pop-up is `ItemSheet` (`src/app/ItemSheet.tsx`, line 186), which lists the line's fields through `describeEntry` (`src/modules/library/describe.ts`, line 261; called at `ItemSheet.tsx` 266, 279 and 283). A second reader, `itemEntryParts` (`src/app/ItemEntry.tsx`, line 30), gives `ItemEntry` its lines in Add item (`AddItem.tsx`, 330), the stock table (`StockTable.tsx`, 221) and the weapon skills step (`WeaponSkillsStep.tsx`, 171).
- Required: one item fields reader, pure, gives the table in Solution for a weapon, armour, gear and treasure: the description (`description`, else `blurb`, then `notes`), the kind's lines, the qualities, Cost or Value, Weight, the source. `ItemSheet` and `ItemEntry` both draw from it, so the four screens read alike. A field with no line in the table is not shown. Nothing unidentified or hidden is told that today's pop-up does not tell; the GM's hidden lines and "Reveal…" are as built.
- **Every screen that shows an item**, from the callers of the two readers: the Pack's pop-up, Add item, the stock table and the weapon skills step take the new reader. The rules browser (`RulesBrowser.tsx`), the GM reference (`src/modules/library/gmReference.ts`) and the GM's place card row (`src/app/placeLinesAtHand.ts`) show the entry as the pack writes it (fxl-5, fxl-7) and are not changed; a picture of each goes to sitting C to show it.
- **A new pack field** (the spec's choice): a rules set's `itemQualities`, `[{ "name": "Blunt", "text": "Strikes without an edge." }]`. `name` is matched without regard to case against an item's `qualities`, its weapon's `qualities` and its `weaponTags`; a quality whose first word is followed by figures ("Missile (30/60/90)") is matched by that word, and its figures are said in the line. The highest rules set in the stack that names a quality gives its words. A quality with no words shows its name alone. The checker notes an item's quality that no `itemQualities` entry names, once a quality.
- The ammunition's line sits above Cost and Weight (the phone audit's finding 24). The rolls, Give to…, Put in…, Hide from At hand and Drop are as built.

### FX2-9. An ability in book format (item 7a)

- Built: a trait's note written in blocks (pf-18) is read by `readTraitNote` (`src/modules/library/ruleText.ts`, line 200), carried as `noteBlocks` (`src/modules/characters/bonuses.ts`, line 249) and set out by `RuleText` (`src/ui/RuleText.tsx`, line 15) inside `EntryPanel` (`src/ui/creation.tsx`, line 965). A note in plain words is one paragraph.
- **How it rides on `creation-entry-format`.** That spec is written and not built here; it changes the book format's shared faces (`.book-subhead`, `.book-line`, the book label; CEF1) and redraws the Player tab's pictures (CEF4). FX2-9 adds no second look. It starts from `main` after that spec's pull request is merged, and makes `RuleText`'s blocks in an entry's pop-up take those faces: a heading block as the sub-heading, a list, a table as the book table, a lead block as a labelled line.
- Required: an ability's uses are a labelled line, "Uses: 1 of 3 left today". A link mark in the text is a link to its entry (the built Link in text). No roll control.
- The pack's own text is the sweep 7c, after this loop (fx2-13). The tests use an invented ability written in blocks.

### FX2-10. The spread: the pack's fields, the checker, the pages (no screen)

- **The storage format** (fx2-19, the spec's choice): rule text in blocks (pf-18; `readRuleText`, `src/modules/library/ruleText.ts`, line 117). Why: it is the format the Scene's "For the GM" text already uses, it has one reader shared with the checker (`scripts/pack-rule-text.mjs`), and its blocks (a heading, a paragraph, a list, a labelled line, a table, a link) are the units the clean-break rule breaks on. No new parser and no new dependency.
- **Two new fields, on a class entry and on a kindred entry.** `spread`: `{ "blocks": [ … ] }`, the entry's spread as the book prints it, in the book's order; the header block is a run of `lead` blocks. `afterLevel`: `[{ "level": 8, "text": … }]`, `text` plain words or blocks; it is the text that holds from that level (fx2-23). The spread's pages end with each `afterLevel` entry, in level order, under the sub-heading "After reaching level 8"; a pack does not write that text in `spread` too.
- The second copy is in private packs only (hard rule 2). Tests, seeds and the harness use invented text.
- **The page function**, pure: from the blocks, each block's measured height and the page's height, it gives the pages. It follows the clean-break rule of the ruling file (fx2-29), row for row: a heading with at least the first two lines of what follows; a paragraph split only between lines, two on each side, one of four lines or fewer moved whole; a list split only between items, two on each side; a labelled line and a header block never split; a table that fits a page moved whole; a longer one split between rows, three on each side, its head row again and "(continued)" on each later part; no page starts with white space or ends with a heading. It also answers which page holds a given line, for a screen that changes size.
- The checker: `spread` and each `afterLevel` `text` go through the rule text checks; a note for an `afterLevel` whose `level` is not a whole number of 1 or more, for two entries of one level, and for a `spread` that holds a heading "After reaching level N" while `afterLevel` is also given. `docs/pack-checker.md` gets a line for each; 07 gets the two fields, and the Pack Creator's skill (`.claude/skills/pack-creation/`) says how to fill them.
- Size, counted on the base: about 12 files (`scripts/check-pack.mjs`, a new check file and its test, the page function and its test, the fields' reader and its test, `src/modules/library/describe.ts` and its test, `docs/pack-checker.md`, 07, the skill's `SKILL.md`). Under 15: no split.

### FX2-11. The spread: the pages on screen (item 19)

- Built: a class's or a kindred's entry is made by `classEntry` (line 119) and `raceEntry` (line 106) (`src/modules/characters/listEntries.ts`; three calls in `CharacterSheet.tsx`) and drawn by `EntryPanel` (`src/ui/creation.tsx`, line 965): from the Player tab's Details (`CharacterSheet.tsx`, the `entry` pop-up) and in creation's side panel (`src/app/GuidedCreation.tsx`, five uses of `EntryPanel`). An entry's page reference is its `source` (07, "Any entry").
- Size, counted on the base: `EntryPanel` is used 28 times in 16 files (12 app, 4 gallery). The ticket's own reach is about 17 files: `creation.tsx` and its CSS, the new pages part with its CSS and test, `RuleText.tsx`, `Dialog` (the side chevrons, the phone's foot), `CharacterSheet.tsx`, `listEntries.ts` and its test, `GuidedCreation.tsx`, two rendered tests, the layout harness and its spec, a gallery specimen, 05 and 06. Over 15, so it is two tickets (B13, the driver): FX2-11a (#752), the pages part and the Player tab's pop-up (tablet, PC, phone; the bold row; the link); FX2-11b (#758), creation's side panel with Pick, and the size change. FX2-11b follows FX2-11a.
- Required: an entry whose pack gives a `spread` opens as pages, from both places. No tabs (fx2-26). The tablet and the PC: a chevron at each side of the words, 44 px, none past either end; "Page 1 of 3" in the foot beside the pop-up's own button (Got it, or Pick as the accent in creation). The phone: the chevrons in the foot beside "1 of 4", one sheet height on every page. The source line reads the pack's pages ("Fen Almanac, pp. 18 to 19").
- The character's own level's row is bold in a table whose first column is the level (from the Player tab; not in creation). A link mark is a link to the rule's entry (fx2-22).
- When the screen's size changes the pages break again and the page shown holds the line that was at the top.
- An entry with no `spread` is today's pop-up, unchanged, with no Tables tab, until the pack job fills the spreads (fx2-28; B2). The after-level text is not shown without a spread: it is on the spread's last pages only, and the field is kept (B5).

### FX2-12. Prepare (item 15)

- Built: `PrepareSheet` (`src/app/PrepareScreen.tsx`, line 270) folds spells into a `FoldedGroup` row, "7 more at level 1" (line 369). `FoldedGroup` itself is in `src/ui/creation.tsx` (line 1478) and is used in ten other files: it stays; only Prepare's use and import go. Required: no fold; every spell is its own row with its − and +; a spell with one or more chosen has its name bold; the row order is as built. − at 0 is as built (its pop-up says why). This replaces frame 06 of the first-spells page (fx2-14).

### FX2-13. Depart's grid and the end card (item 9, #716)

- Built: Depart's methods are a `ButtonRow` (`src/app/SceneTime.tsx`, line 2608, the Depart sheet). The chosen one is `departMethodOf` (`src/modules/expedition/sceneTop.ts`, line 438), which gives the method and not where it came from; the place's own is `placeMethodOf` (the same file). The line's source is new work there. Required: a grid of two equal columns, each button at least 44 px high, the chosen one marked as built; with three methods the third is alone at the left; with five or more the grid goes on. Under it one quiet line says where the chosen method came from ("By boat is the Drowned Steps’ own way in, from the adventure."), and nothing when the GM picked it by hand. Start is the accent, as built.
- Built: the end card's rows show "6 of 8" (`src/app/EndCard.tsx`, `HitPoints`, line 135). A row is an `EndCardRow` (`src/modules/expedition/endCard.ts`, line 19), which holds no bonus today: the ticket adds it there, read from the character's stored bonus (FX2-4's band names the columns). Required: a character with bonus hit points now (`bonusHpNow`, `src/modules/characters/hp.ts`) shows "+4 bonus" under the hit points, bold, 14 px. Messy: "+999 bonus".

### FX2-14. The session number (item 12)

- Built: `session.start` (line 433) and `session.end` (line 441) (`src/modules/expedition/play.ts`; the names are confirmed) call the database's `start_session` and `end_session` (`supabase/migrations/20261029170000_m5_clock.sql`, lines 288 and 310); the head's line is `sessionLine` (`src/modules/expedition/sceneTop.ts`, line 27); the log says "started session N" (`src/core/events.ts`, line 1310). A unique index, `sessions_number`, allows one session of a number in a campaign (the same migration, line 53).
- Built, and in the way: the trigger function `private.session_rules` (the same migration, line 115) gives a new session the highest number plus 1, and refuses any change to a session's number ("That can't be changed.", line 130). Its triggers were made again in `20261124160000_account_deletion_keeps_rows.sql` (lines 155 to 158). No command sets a number today.
- Required: a command, `session.setNumber`, GM only, that sets the running (or latest) session's number to a whole number of 1 or more and writes an event. It is logged: its row goes in `public.logged_commands`, and its allowed and not-allowed cases in `src/testing/permissionCases.ts`. The log reads "set session 4 to session 2". The next session started takes the latest session's number plus 1.
- **A migration, on Home One.** It drops the index `sessions_number`, so two sessions may hold one number (fx2-25); it adds the function the command calls. It also replaces `private.session_rules`, so that the new function alone may change a number and a new session takes the latest session's number plus 1, not the highest (B10: in #755). It removes no row and no column. Francis's OK, 2026-12-07 ("yes", B6): the dropped index and the replaced `private.session_rules`; on the test project first, on the main one only on his yes after `npm run db:backup`.
- The screen: "Session 4." in the head is a quiet link, underlined as "Set the date" is, 44 px high, named "Session 4. Change the number". Its pop-up: "Session number", a number field, Set (the accent), ✕; under them, "The next session will be 3." and, when the number is used, "Session 2 is in the log already: both stay, each with its date." A field left empty, 0 or not a whole number: Set stays a button and says why. After Set the toast reads "Session 4 is now Session 2." with Undo, which is a reversing event.
- A player has no link: the line is plain words.

### FX2-15. The import (items 10a, 10b)

- Built: after a save the Rules library moves to the pack's Browse button with `scrollIntoView({ block: 'nearest' })` (`src/app/LibraryScreen.tsx`, line 371); the result is a toast, and the `ImportedPanel` (line 576) only when pictures were left behind (the same file; fxl-9). The save is one command, `importPack` (called at line 322), then `savePackPictures` (`src/app/packImport.ts`, line 134), one picture at a time. The importer's notes are sorted by `groupImportNotes` (`src/modules/library/expectedNotes.ts`, line 61).
- Not built: neither step reports how far it is. Required (B11): FX2-15 makes `savePackPictures` report after each picture (how many are saved, of how many), and the step line and the bar read it, "Saving its maps: 3 of 5."; the pack's own save (`importPack`) is one step, said in words with no count.
- Required: after Save to your library the screen is at its top and the card stands where the preview stood. While saving: "Importing The Sunken Mill…", a line for the step ("Saving its maps: 3 of 5.") and a bar; Import a file is not the accent while the card shows, and a tap on it gets the toast "One import at a time: The Sunken Mill is still saving its maps." When done: "The Sunken Mill is in your library." with the tick; one line of what came in, by kind ("An adventure: 14 places, 22 people and creatures, 9 tables and 5 maps."); a fold, "3 things the pack didn’t say clearly", closed at first, only when there is one; Close and Browse it (the one accent). The fold's lines are the importer's own notes, each with what is wrong and what to do. The new pack's row is first in the list, marked, and reads "New, version 1" until the card is closed.
- A failed import says so in the card, with what to do; nothing half-saved is listed. The preview before the save is as built.
- Required (B3; 72-H2, the part added at sitting B, for Francis's yes at sitting C): fxl-9's row ("4 pictures did not come with this file." and where they are) and fxl-12's Undo after an Update keep today's look (as built: `PicturesLeftBehindRow`, `src/app/PicturesLeftBehind.tsx`; the Undo of `ImportedPanel`, `src/app/LibraryScreen.tsx`), at the top of the new card. When pictures were left behind, "Import the .zip…" is the one accent and Browse it steps down. A first import has no Undo, as built.

### FX2-16. The marching order (item 21)

- Built: `src/app/MarchingOrder.tsx` and `MarchingOrder.css`. Required: a name is never cut. It wraps; a name longer than 20 letters steps down to 16 px on the tablet, and longer than 14 letters on the phone's cards. Each person's figures (hit points, the bar, the light) sit at the foot of their place, so the places of one rank end on one line. Messy: a 45-letter name; 0 of 999. On the phone, two cards a row (72-P4).

## Testing Decisions

A good test says, in one plain sentence first, what a player or the GM sees or cannot do. It reads what the screen shows or what the command returns, never how the code is laid out. Each fault's test fails on today's build before the fix.

| Seam | What it tests | Prior art |
|---|---|---|
| 1. Rules without a screen | the level's word and the heading (FX2-5); the save number for each shape of bonus (FX2-4); the item fields reader, a case a kind and one unidentified (FX2-8); the page function, a case for each row of the clean-break rule and for a size change (FX2-10); the notice box's choice at 0, 1 and 2 (FX2-4); `session.setNumber`, its event and its permission cases (FX2-14); the Reference list for a player and a removed entry (FX2-1, FX2-2); `readOptions` (FX2-2); the band's words (FX2-4) | `src/modules/characters/saveWorking.test.ts`, `src/modules/library/describe.test.ts`, `src/modules/library/ruleText.test.ts`, `src/testing/permissionCases.ts` |
| 2. Rendered screens | Details; the save tiles; the star as the character's own player; the moves; Prepare's full list; the item pop-up, a kind each; Depart's grid at 3, 4 and 5 methods; the end card; the import's card in each state; the class's and the kindred's pages, and today's pop-up with no spread | `src/app/PrepareSheet.test.tsx`, `src/app/gmReference.test.tsx` |
| 3. The pack checker | unnamed levels; `levelNames`, `heading`, `itemQualities`, `spread`, `afterLevel`, a passing and a failing fixture each, invented | `scripts/pack-ability-rolls.test.mjs`, `scripts/pack-rule-text.mjs` |
| 4. The database, Home One | G3 as a player against row-level security; the session number's function, its permission, two sessions of one number; `logged_commands` matches | `supabase/tests/m3-health.test.ts` |
| 5. The real-browser layout suite | every frame of page 72 as a harness scene at 1180 × 820, the PC and 375, light and dark; every form of pop-up on a scrolled page inside the screen (FX2-7); 44 px targets, 8 px apart; the messy cases (999 of 800 coins, a 45-letter name, +999 bonus); Playwright at most `--workers=2` | `src/testing/layoutHarness.tsx` and the layout specs of the fixes loop |

Each visible ticket shows its built screen beside the approved frame in its `pr-text.md`. Gallery pictures that change are announced in the ticket: the Player tab, the item pop-up, Prepare, the Depart sheet, the end card, the Rules library, the marching order.

## Out of Scope

- 7b (a roll marked on an ability), G8 (a follow-up option under its parent) and 7c (the sweep of the newest pack): later (fx2-13).
- Items 14 and 18 (every spell in book text; the books' quick reference tables): a later loop (fx2-4). The wizards' step addresses: dropped (fx2-5).
- The three reviews of what the Player, Magic and Pack tabs show (fx2-12).
- The pack work: level words for the homebrew pack; the spread and the after-level-N text for each class and kindred; the "Background" label. The Pack Creator does it once this spec is merged; none of it is committed (hard rule 2).
- The open work of `performance-store`, `creation-entry-format` and `encounter-loop*`: not touched. FX2-9 waits for `creation-entry-format`'s merge.
- The full sheet's "Details and backstory"; the rules browser's, the GM reference's and the place card's item lines; the preview before an import.

## Further Notes

**Sitting B, ruled 2026-12-07** (Francis, through the driver; his letter in quotes).

| No. | Question | Ruling |
|---|---|---|
| B1 | Item 8 names the patron. A pin is a spell or a trait (`src/modules/characters/pins.ts`); no frame shows a pinned patron in At hand. What does a pinned patron show there? | "a": the star on abilities and traits only; a pinned patron goes to a later loop, with a frame |
| B2 | fx2-28 says a pack with no spread keeps today's pop-up "with its Tables tab". Today's pop-up (`EntryPanel`) has no tabs, and page 72 draws none (72-B7: "keeps today's panel"). Is the Tables tab wanted, with a frame, or is today's pop-up kept as it is until the pack job fills the spreads? | "a": today's pop-up unchanged, no Tables tab, until the pack job fills the spreads |
| B3 | fx2-25 redraws the whole import result as H1 to H3. They do not draw fxl-9's row ("4 pictures did not come with this file.", Import the .zip…) or fxl-12's Undo after an Update. Where do they sit on the card, and which is the accent when pictures were left behind? | "a": both keep today's look at the top of the new card; "Import the .zip…" is the accent when pictures were left behind; added to 72-H2, for Francis's yes at sitting C |
| B4 | One notice that has no action is not drawn. Proposed: the box says the notice's words and a tap opens the sheet | "a": as proposed. The box shows the notice's words; a tap opens the notices sheet |
| B5 | Where does the after-level-N text show for a class whose pack has no spread? | "a": not shown without a spread; it is on the spread's last pages only |
| B6 | The migration of FX2-14 drops the unique index `sessions_number` (no data). Francis's OK | "yes": the index dropped and `private.session_rules` replaced (B10); no data removed or renamed; the test project first, the main one only on his yes after `npm run db:backup` |
| B7 | The spec's own choices, for his reading: item 2 is the pack's label and the GM's rename, with no app change; the hit dice line leaves the Player tab's Details only; a level is "unnamed" when its label holds its own limit; the new fields `heading`, `levelNames`, `itemQualities`, `spread`, `afterLevel` | read: "no changes" |

**From the scout's parts** (a part not found, or a ticket too wide), ruled or ticketed 2026-12-07.

| No. | Question | Ruling |
|---|---|---|
| B8 | #715. The bonus keeps its end as a time on the clock, not the unit it was given in. "6 turns left": in which unit? Proposed: the campaign's exploration step (the turn) | "a": turns below one hour, then hours: "6 turns left", "2 hours left" |
| B9 | The hit dice line is found by the field's `fill`. A campaign whose hit dice field has no `fill` (a GM's own field, typed by hand) keeps its line. Accepted, or matched by label too? | "a": by `fill` only; a hand-made field keeps its line |
| B10 | FX2-14's migration must also replace the trigger function that refuses a changed session number and numbers a new session. No data goes. #755 names only the index: its text needs the line (the driver), and B6's OK should cover it | ticketed by the driver (in #755); covered by B6's "yes" |
| B11 | The import's "Saving its maps: 3 of 5." and its bar have nothing to read: the save reports no progress. Built in FX2-15 (a progress report from the picture save; the pack's own save is one step with no count), or the card shows the step's words only? | "a": FX2-15 makes the picture save report each picture; the pack's own save is one step, with no count |
| B12 | The new pack fields would print as raw rows where an entry's fields are listed (`describeEntry` shows a key it has no label for): `spread` and `afterLevel` in the rules browser and today's class pop-up. FX2-10 must leave them out there; #751 says "no screen changes" and does not name it. Add to the ticket? | ticketed by the driver (in #751): FX2-10 leaves both out of the listed fields |
| B13 | FX2-11 reaches about 17 files (over 15). Proposed split: FX2-11a, the pages part and the Player tab's pop-up (tablet, PC, phone; the bold row; the link); FX2-11b, creation's side panel with Pick, and the size change. FX2-10 is about 12 files: no split | split by the driver: FX2-11a (#752) and FX2-11b (#758) |

**Implementation Decisions no ticket's acceptance criteria named.** Each is ticketed, none cut (the driver, 2026-12-07; `docs/09-new/fixes-loop-2-spec.md`). A line a named frame draws is counted as named.

| No. | Ticket | The line |
|---|---|---|
| B14 | FX2-4 (#745) | One tap on the box runs the notice's action, with the toast and Undo as built (the criteria test the choice only, not the tap) |
| B15 | FX2-4 | The box keeps its place and size with none, one and several notices |
| B16 | FX2-5 (#746) | A level with no `label` is kept, not dropped |
| B17 | FX2-5 | A pack with no levels of its own may give `levelNames` alone; borrowed names only where the list is as long as the levels |
| B18 | FX2-5, FX2-8 | 07 and `docs/pack-checker.md` get `heading`, `levelNames` and `itemQualities` (FX2-10's criteria name its own two fields; these name none) |
| B19 | FX2-5 | The heading beside Movement is on the full sheet too, not the Player tab only |
| B20 | FX2-7 (#748) | The most height also leaves out the device's safe areas |
| B21 | FX2-8 (#749) | The description is `description`, else `blurb`, then `notes` |
| B22 | FX2-8 | The highest rules set that names a quality gives its words; a quality with no words shows its name alone |
| B23 | FX2-8 | A picture of the rules browser, the GM reference and the place card row goes to sitting C, to show them unchanged |
| B24 | FX2-10, FX2-11a (#751, #752) | The spread's pages end with each `afterLevel` text, in level order, under "After reaching level 8" (no criterion in either ticket) |
| B25 | FX2-11a | The source line reads the pack's pages ("Fen Almanac, pp. 18 to 19") |
| B26 | FX2-11a | On a phone, one sheet height on every page |
| B27 | FX2-12 (#753) | This replaces frame 06 of the first-spells page (the mockup index's mark) |
| B28 | FX2-14 (#755) | With no session running, the command sets the latest session's number |
| B29 | FX2-14 | The log reads "set session 4 to session 2" |
| B30 | FX2-15 (#756) | Import a file is not the accent while the card shows; what came in is one line by kind; the fold is closed at first; each fold line says what is wrong and what to do; the row reads "New, version 1" until the card is closed |

**Technical caveats (not for Francis).**
- Three causes are not found: item 5 (why the tile is not drawn), item 8 (which way in lacks the star) and item 11 (which pop-up left the screen). Each ticket starts with a failing test, and its figure in the estimate is the widest.
- G59 and G71 were not found in the code; their tickets need the gap list's words from the driver. G6 and the save number may already hold: then the test is the whole of the work.
- The page function needs each block's measured height, so the screen measures and the function decides. Not checked: its cost on a slow phone with a long spread.
- Borrowed level names go by place, so they are used only where the list is as long as the levels.
- Parts the scout did not confirm, now confirmed: Depart's `ButtonRow` (`SceneTime.tsx` 2608), the command name `session.start`, and "6 of 8" on the end card (`EndCard.tsx` 135 to 142). The scout's "no setter of a bonus's end" was wrong: `character.grantBonusHp` sets it.
- Blockers by a database restriction: only FX2-14 writes a restricted value (a session's number: the index and the trigger), and its own migration changes both. No other ticket needs a blocker for one.
- Values from other specs: `sessions.number` (stored, m5_clock); the book faces of `creation-entry-format` (unbuilt: FX2-9 waits for its merge); fxl-5, fxl-7, fxl-9 and fxl-12 (built, `fixes-loop`). The five new pack fields are stored in the pack's entries as written; no later spec reads them yet.
- cef-2's pop-up heading is ruled and not built; the burden's pop-up takes it when `creation-entry-format` merges.

**Docs to update at the build** (the designer, with each ticket's merge): 05 (burden; favourites; Prepare; the session; importing a pack; options; Reference), 06 (Details, Save tile, Load bar and its pop-up, Notices box, Dialog's sizing, the item's pop-up, the entry's pages, Prepare, the marching order card, the HP bar's bonus band, the end card, Depart, the import's card; the Components table's Code column), 07 and `docs/pack-checker.md` (`encumbrance.heading`, `encumbrance.levelNames`, `itemQualities`, `spread`, `afterLevel`), `docs/testing.md` (the gate list's lines), `docs/generated/` by `npm run docs:gen` (the new command). The ruling file is marked absorbed when they land.

**Tickets** (parent #741; the list read by Francis at sitting B, "yes"). FX2-1 (#742) G3 · FX2-2 (#743) G6, G7 · FX2-3 (#744) G59, G71 · FX2-4 (#745) the Player tab (Details, notice box, bonus band, save number) · FX2-5 (#746) the burden · FX2-6 (#747) the star and the moves · FX2-7 (#748) pop-ups fit · FX2-8 (#749) the item's pop-up · FX2-9 (#750) an ability in book format · FX2-10 (#751) the spread's fields, checker and pages · FX2-11a (#752) the spread on screen: the pages and the Player tab's pop-up · FX2-11b (#758) the spread in creation's side panel, and the size change · FX2-12 (#753) Prepare · FX2-13 (#754) Depart's grid and the end card · FX2-14 (#755) the session number · FX2-15 (#756) the import · FX2-16 (#757) the marching order.
