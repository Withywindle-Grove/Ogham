---
status: built, merged 2026-12-19 (PR #1049). Written 2026-12-08 from Francis's `/to-spec` (no interview; everything ruled at sitting A, lu-1 to lu-32, and on page 75). Sitting B held 9 Dec 2026 (Francis, 12:06 to 12:14 UTC): 12 tickets, B1 as specified, B2 out of this loop, B3 by the session number, the four seams approved; written in 9 Dec (Further Notes, "Sitting B"). Parts checked against the code on `main` at 3d9f8862
loop: level-up-loop (one spec, two ticket groups: Francis, 8 Dec, "One loop, two ticket groups")
rulings: docs/design/rulings/level-up-loop-a-2026-12-08.md (lu-1 to lu-32); the walk, docs/design/notes/level-up-dry-run-notes.md; 09 lines in docs/09-new/claude-project-thread-c2mhv5.md (the sitting's, dice entry A, and this spec's own choices). Read with them: E36 (Who shares), E43 (Learn a spell), E44 (fixed HP gains), mg-3 and mg-11 (cantrips at level-up, page 68), pt-6 and pt-8 (garb is given free), cs-13 (starting XP), pp-23 (the Experience bonus), ar-1 as superseded by Francis's ruling of 8 Dec 19:50 UTC (no going back to arrival after leaving)
intents: docs/intents/level-up-loop-2026-12-08.md
mockups: december/75-level-up-loop-sitting-a.html (page 75), approved 2026-12-08: the tablet frames 75-A1 to M2 and RA to RC by Francis ("huge improvement. dice roll A", then "approved", pass 2); the phone frames 75-P1 to P6 by Claude after the impeccable audit. The PC does not differ. The readers and the pack format have no frame: none, data and logic only; and december/86-foes-xp-and-last-share-out.html (page 86), approved 2026-12-11: the tablet frames 86-A1 to A4 and C1 to C4 by Francis ("Approved", option A; 86-B1 was option B, not chosen), the phone frames 86-P1 to P3 by Claude after the audit (LU13; rulings `docs/design/rulings/level-up-foes-xp-2026-12-11.md`, lu-33 to lu-37)
when: written now; **no ticket thread starts until loops 4 to 7 of Francis's order of 8 Dec are merged to `main`** (creation entry format and encounter B; fixes loop 3; then the button-look sitting and the Pack Creator job; the encounter steps loop; the scene loop). Before the first ticket thread, the driver checks this spec's "as built" lines against `main` then (Further Notes, F1)
order: group 1, the XP award (LU1 to LU6), then group 2, the level up (LU7 to LU12); see Further Notes, "The tickets". LU1, LU2 and LU8 first. **Migrations:** LU2 and LU7 each add one; they run on Home One, never in a cloud thread
estimate: 18 / 24 / 34 builder turns, low / likely / high, before review rounds, for the 10 tickets of the first draft; sitting B's cut into 12 adds the prefactor LU8 (about 1 to 2 turns more) and moves work without adding any
---

# Spec: the level-up loop, from XP gained to the sheet updated

**App-wide rules (`redraw-17-dec`).** Page 75 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: Training's Not yet · Allow is one group (icons cancel, check-mark); Alone and With a mentor have icons (walk, three-friends). "Alone: the weeks come next", "With a mentor: pick one the GM has shown you", "Tap a person to leave them out or put them back", "Shares follow your setting's rules", each rule sheet's source line and Foes' "A foe with no XP in the pack counts nothing here" go behind ⓘ. Who shares keeps its circles with each share under the name: it is a picker, not the marching order (D9). The built screens (`FoesXp.tsx`, `TrainingRequestCard.tsx`, `SharePartyXp.tsx`, `LevelNotice.tsx`, `GiveXp.tsx`, `GmMentors.tsx`) take these rules in a fix ticket after the loop's catch-up merge of `main`. Waiting for you moves to the Notices button (#1297, page 92, `redraw-17-dec`: built before this loop's screens): where this spec says the GM answers in Waiting for you, the card lands in Notices; the frames move there once Francis answers page 92.

Francis's players level up at the table today, from paper, and "characters miss new abilities, stat and modifier changes, and struggle finding rules across sections and sources" (the intent). The app shows a character's XP and level (the Player tab's level block) and nothing else of levelling: no XP is gathered, nothing is shared out, nothing says a level is ready, and no screen applies one. Sitting A (8 Dec) walked the whole flow on paper and ruled lu-1 to lu-32; page 75 draws it. This spec builds it: party XP, the share-out back in safety, the gates a setting puts on levelling (training among them), the level-up preview, and the GM's exception. Gaining a level only.

Every example is invented (hard rule 2): Wren, a Bog folk Lantern Warden; Odo, a hedge caster; Sister Hale, a priest of the Heron Mother; Pip, Odo's retainer at a half share; Ash, a hireling; the village Brindle; the coin herons; the setting "Fen Almanac".

## Problem Statement

**XP has nowhere to go.** A character's XP is a number on its class entry (`actors.classes[].xp`, set at creation: `createCharacter`, `src/modules/characters/commands.ts`; `startingXp.ts`). Nothing in the app adds to it. Foes beaten, treasure brought home and the GM's awards are worked out on paper and typed in by hand, if at all.

**Nobody sees the XP the party has earned but not yet received.** In Francis's settings, XP is earned in the dungeon and only given out when the party is back in safety. Until then it is in nobody's head for long.

**The share-out is long arithmetic.** Each source's total, divided among the characters who went, with half shares for retainers, a bonus per character for a high prime score, rounding, and a one-level-per-session limit. It is done on paper, slowly, and wrong.

**Nothing says a level is ready, or what still stands in the way.** A setting may let a character take a level at once, only in downtime, or only after training with a mentor for weeks at a cost. None of it is on screen.

**Levelling up is where things are missed.** New hit points, attack, saves, spell slots, skills, new and changed abilities, a talent or a spell to pick, a garb tier: each is in a different table or section of the book, or in another pack. Players miss some, and the GM checks by hand.

**The GM sometimes breaks the rules on purpose.** A milestone level at the keep's door, or XP for a clever plan, given at once. There is no way to do it.

## Solution

**Party XP** (lu-1 to lu-7, lu-9; 75-A1, 75-A2). The XP the party earns waits in one shared pot, **party XP**, until it is shared out. Players and the GM both see it: a row under the character's own XP on the Player tab, "Party XP · 55", "Shared by the party. Given out back in safety". A tap opens a book pop-up with one row per source as the pack lists them (foes, treasure, the GM, and any the pack adds), what fed each, the sum, a line naming treasure carried but not yet counted, the pack's own words and page.

**What feeds it.** Foes beaten or got past add their XP when the GM closes the encounter's card: Done asks how many of each and whether they pay, from the pack's words (lu-33 to lu-36; 86-A2). Treasure counts only when it reaches a settlement, once per treasure, and only the kinds the setting counts (non-magical; magical too where an optional rule says so). The GM can add XP to it at any time. A source a pack adds (exploration, a shrine's blessing) is a bucket of its own.

**Back in safety and Share party XP** (lu-8, lu-10 to lu-12; 75-B1 to B3, M1, M2). When the party is back in a safe place, the GM's Back in safety card offers "Share party XP · 255". The GM opens a whole-screen sheet: the sources as a book table; **Who shares** as the marching order's person circles, each saying its share (full, half for a retainer, none for a hireling, and why); the split as a book table (each person's share, bonus and what they get); the sum under it; one accent, "Give out 259 XP". A tap on a person's row shows where their XP comes from. A share that would take a character past the setting's one-level limit is capped, "Capped · 1,781 lost", with Keep for a house rule.

**Ready to level, and the gates** (lu-13 to lu-15; 75-C1 to C3). When a character has the XP for a level, a notice says so in the Notices box. If the setting puts no gate on taking it, the notice's one button is Level up. If it does, the notice reads "Level 4 waits · Training" and opens a book pop-up listing every need, ticked or not (the XP, downtime, training), each with Rules ›. In downtime the pop-up's accent is Plan training.

**Training** (lu-16 to lu-19; 75-D1 to D5). A sheet in stages: first Alone or With a mentor; With a mentor opens the mentors the GM has shown, who can train the character's class to that level, each with where to find them; back on the sheet, the weeks (entered as a roll, dice entry A) and the cost against the purse; the accent asks the GM. The GM allows or says Not yet from Waiting for you; Allow takes the cost from the purse and starts the weeks. The GM's mentor list holds every loaded pack's mentors and any person the GM marks as one, each with Show players. While training runs, the notice says the week, and XP that would come is lost where the pack says so (shown, with Keep).

**The level-up preview** (lu-20 to lu-27; 75-E1 to E3, RA). A whole-screen sheet, as Prepare is built. Left: hit points (the roll entered with creation's stepper, starting on the average; a set gain where the class has one) and **What changes** as a book table, old to new. Right: **Abilities and traits** as the Player tab draws them, marked New or Changed, each with Read; **Choices** as rows to creation's pickers; "Read your class's level rules ›". Confirm stays tappable and its foot says what is left. Every choice is made before Confirm; there is no "decide later". Confirm applies everything at once, one toast with Undo.

**The GM's exception** (lu-28 to lu-30; 75-G1 to G4). "Give XP or a level" under the GM console's ⋯: XP or A level as a segmented control; To opens a pop-up of the party's circles (Party XP among them); how much each; why. XP given to a character, and a given level, are taken at once with no gate. A given level raises the character's XP to the level's start when it is below.

**Undo** (lu-31, lu-32; 75-F1, F2). The player undoes a level from its toast; after that, only the GM, from the log. Undo takes off everything the level brought; the level waits again, and the preview reopens with the earlier picks. Training done stays done.

## User Stories

Party XP
1. As a player, I want to see the party's waiting XP on my Player tab, so that I know what we have earned before it is given out (lu-1, 75-A1).
2. As a player, I want it labelled "Party XP", not mixed into my own XP, so that I do not think it is already mine (lu-1).
3. As a player, I want to tap it and see each source and what fed it, so that I know where it came from (lu-6, 75-A2).
4. As a player, I want treasure we carry but have not brought to a settlement named as not counted yet, so that I do not wonder where it went (lu-3, 75-A2).
5. As a player, I want the pack's own words on how XP is won, with the book's page, so that I can check the rule (75-A2).
6. As a GM, I want foes' XP added to party XP when I close an encounter's card, so that I never add it by hand (lu-33, lu-34; 86-A2).
7. As a GM, I want the pack's words on which endings pay beside No XP and Add N XP, so that I apply my setting's rule in one tap (lu-34; 86-A2).
8. As a GM, I want treasure's XP counted when the party brings it to a settlement, so that the rule "XP when brought to safety" holds (lu-3).
9. As a GM, I want each treasure counted once, so that leaving and coming back does not count it twice (lu-3).
10. As a GM, I want only the treasure my setting counts to count (non-magical, unless an optional rule says magical too), so that the app follows my setting (lu-7).
11. As a GM, I want a wayside inn to count as a settlement, so that one Safe mark serves foes and treasure (lu-9).
12. As a GM, I want a bucket for each source my pack names, so that a setting's own sources (exploration, a shrine) show apart (lu-5, lu-6).
13. As a GM, I want a source my pack has only in words flagged as a gap, so that I know the app does not count it yet (lu-5).
14. As a GM, I want to edit or remove a line of party XP before it is shared, so that a mistake does not reach the characters (05).

The share-out
15. As a GM, I want the Back in safety card to offer "Share party XP · N", so that I share when the party is safe and not before (lu-8, 75-B1).
16. As a GM, I want nothing shared by itself, so that I check the split first (lu-8).
17. As a GM, I want the sources as a book table at the top of the sheet, so that I see what is being shared (75-B2).
18. As a GM, I want to add XP from the GM on the same sheet, so that a bonus joins the share-out (75-B2).
19. As a GM, I want Who shares as the marching order's circles, each saying its share, so that I see who shares and how much at a glance (75-B2; Francis, 8 Dec).
20. As a GM, I want the characters who went on the expedition chosen by default, so that I rarely change it (E36).
21. As a GM, I want a retainer at the pack's fraction (a half share), named as whose retainer, so that the split follows my setting (lu-11).
22. As a GM, I want a hireling shown left out with "No share: a hireling", so that I see why they get nothing (75-B2, ⚑ 2 as drawn).
23. As a GM, I want to tap a person to leave them out or put them back, so that I can follow a table ruling (75-B2).
24. As a GM, I want the split as a book table, each person's share, bonus and total, so that I can check it like the book (lu-11, 75-B2).
25. As a GM, I want the sum under the split ("255 ÷ 3½ = 73 a full share"), so that I see how it was worked out (75-B2).
26. As a GM, I want shares rounded as my pack says (halves up when it says nothing), so that I do not round by hand (05).
27. As a GM, I want each character's bonus named and added (the prime score's, a kindred's, a trait's), so that I do not work out percentages (lu-10, pp-23).
28. As a GM and as a player, I want to tap a person's row to see where their XP comes from, so that every number explains itself (lu-10, 75-B3).
28a. As a player, I want a "Last share-out" row under Party XP that opens where my last share came from, so that I can check it after the GM gives it out (lu-37; 86-C1, C3).
29. As a GM, I want the one-level-per-session limit applied when my pack has it, with "Capped · N lost" and Keep, so that the rule holds and I can still overrule it (lu-12, 75-M1).
30. As a GM, I want the foot to say the total and the button "Give out 259 XP", so that I know what one tap does (75-B2).
31. As a GM, I want the share-out to be one step with Undo, so that a wrong split is easy to put back (hard rule 10).
32. As a player, I want a quiet "+77 XP" when the XP is given out, so that I know without looking (05).
33. As a GM with nothing waiting, I want the sheet to say what fills it, so that an empty sheet is not a puzzle (75-M2).

Ready to level and the gates
34. As a player, I want a notice when my character has the XP for a level, so that I do not miss it (lu-13, 75-C1).
35. As a player in a setting with no gate, I want the notice's button to be Level up, so that it is one tap (75-C2).
36. As a player in a setting with a gate, I want the notice to say what the level waits on ("Level 4 waits · Training"), so that I know before I open it (lu-13).
37. As a player, I want the gate's pop-up to list each need, ticked when met, with Rules ›, so that I know what is left and where the rule is (lu-15, 75-C1).
38. As a player in downtime, I want the pop-up's accent to be Plan training, so that I can start from there (75-C3).
39. As a GM, I want each setting's gates to come from its pack, and none where the pack says none, so that the app follows each setting (lu-14).
40. As a GM, I want gates to combine (training that must also happen in downtime, in a town), so that my setting's rule is whole (Francis, 8 Dec).
41. As a GM, I want the place gate to hold the award and the time and requirement gates to hold taking the level, so that each gate sits where the rule puts it (lu-14).
42. As a GM, I want to switch the time gate on or off for my campaign, so that my table's custom wins (05, `levelUp.when`).

Training
43. As a player, I want to choose Alone or With a mentor first, so that the sheet asks one thing at a time (75-D1; Francis, 8 Dec).
44. As a player, I want the mentors the GM has shown me in a pop-up, only those who can train my class to that level, each with where to find them, so that I know where to go (lu-16, 75-D2).
45. As a player, I want a mentor of another class named, not listed, so that I know why they are not offered (75-D2).
46. As a player, I want to enter the weeks as a roll made at the table, starting on the average, so that one or two taps do it (75-D3, dice entry A).
47. As a player, I want the cost worked out (weeks × level × rate) and set against my purse, so that I know I can pay (75-D3).
48. As a player, I want to ask the GM, and the cost to leave my purse only when the GM allows, so that nothing is spent before it is agreed (lu-17).
49. As a GM, I want the request in Waiting for you with Allow and Not yet, so that I answer where I answer everything (lu-17, 75-D4).
50. As a GM, I want a list of mentors from every loaded pack, with class, level and place, so that I do not look them up (lu-16, 75-D4).
51. As a GM, I want to mark a person in my campaign as a mentor, so that my own people can train characters (lu-19).
52. As a GM, I want Show players on each mentor, so that I share a mentor's place when the party learns of it (lu-16).
53. As a player, I want the notice to say the week while training runs, so that I know how long is left (75-D5).
54. As a player, I want to be told that no XP comes while training, in the pack's words, so that a lost share is not a surprise (lu-18, 75-D5).
55. As a GM, I want XP that would come during training lost where the pack says so, shown, with Keep, so that the rule holds and I can overrule it (lu-18).

The level-up preview
56. As a player, I want one sheet that shows everything my level brings, so that I miss nothing (lu-20, 75-E1).
57. As a player, I want to enter my hit point roll with the stepper creation uses, starting on the average, so that it is quick (75-E1, dice entry A).
58. As a player whose class gains a set number of hit points at this level, I want no roll and the reason said, so that I do not roll for nothing (E44, 75-E3).
59. As a player, I want What changes as a book table, now and at the new level, so that I see every figure that moves (lu-20).
60. As a player, I want each line's source, so that I can check it in the book (lu-20).
61. As a player, I want new and changed abilities drawn as the Player tab draws them, marked New or Changed, each with Read, so that I recognise them (75-E1; Francis, 8 Dec).
62. As a player, I want "Read your class's level rules ›", so that what a pack has only in words is one tap away (lu-21).
63. As a player, I want each choice as a row that opens creation's picker, so that a talent, a spell or a cantrip is picked the way I picked at creation (lu-23, page 68).
64. As a player whose class learns spells from books only, I want no Learn a spell row, so that I am not offered what my class cannot do (lu-24).
65. As a player, I want a garb tier my patron gives at this level put into my pack, free, so that I do not add it by hand (lu-27).
66. As a player, I want Confirm to stay tappable and the foot to say what is left, so that I know why it does nothing yet (lu-25, hard rule 10).
67. As a player who cannot decide, I want to close the sheet and come back, with the level still waiting, so that there is no "decide later" half state (lu-25).
68. As a player, I want Confirm to apply everything at once, with one toast and Undo, so that a mistake is one tap to put back (lu-26).
69. As a player with several levels waiting, I want one preview after another, so that each level is checked (05).
70. As a GM, I want the log to name the level and any mentor, so that I can see what happened (lu-22, lu-26).
71. As a player, I want to level up without asking the GM, so that a ready level does not wait for them (lu-22).

The GM's exception
72. As a GM, I want "Give XP or a level" under the console's ⋯, so that it is there when needed and out of the way otherwise (lu-28).
73. As a GM, I want XP and A level as one segmented control, so that I switch between them in one tap (75-G1; Francis, 8 Dec).
74. As a GM, I want To to open a pop-up of the party's circles, Party XP among them, so that I pick who gets it (75-G2; Francis, 8 Dec).
75. As a GM, I want XP I give to a character taken at once, with no wait for safety, so that the exception is an exception (lu-29).
76. As a GM, I want XP I give to party XP to wait for safety like any other, so that the pot keeps one rule (lu-29).
77. As a GM, I want a level I give taken at once, with no gate, and the XP raised to the level's start when below, so that the milestone works (lu-29, lu-30).
78. As a GM, I want a reason that the log and the player's notice say, so that everyone knows why (lu-28, 75-G4).

Undo
79. As a player, I want Undo on the level's toast, so that I can take back a mistake at once (lu-32).
80. As a GM, I want Undo on the level's log line, so that I can take it back later (lu-32, 75-F2).
81. As a player, I want an undone level to wait again with my earlier picks kept, so that I redo it quickly (lu-31).
82. As a player, I want my training to stay done after an undo, so that I do not pay twice (lu-31).

Every screen
83. As a player or GM on a phone, I want each sheet as a whole screen or a sheet from the foot, so that it fits (75-P1 to P6).
84. As a player or GM using a screen reader, I want each person circle heard with its name, its share and whether it is chosen, so that I hear what I see.
85. As a player or GM, I want every button at least 44 px tall and every screen readable in light and dark, so that it works at any table.
86. As a GM with long names and five-digit numbers, I want nothing cut off, so that messy data does not break a sheet (75-M1).

## Implementation Decisions

### The pack format (07) and the pack checker (LU1; none: data and logic only)

All shapes below are new or newly read; invented examples only. `pack:check` checks each and names what it cannot read. Each shape's 07 line says what the app does with it.

- Required: **XP sources**, `xp.sources: [{ id, name, note? }]` on the rules set. The three core sources, `foes`, `treasure` and `gm`, need not be listed and are always there (lu-5). A pack's own source is a bucket of its own (lu-6). A source a pack names and the app cannot feed yet is flagged as a gap (11, a new row) and fed only by the GM.
- Required: **treasure** keeps 07's `xp.treasure` (`{ perGp }`, now read) and adds `xp.treasure.magical: false | true | { option }` (lu-7; absent, false).
- Required: **the share** reads 07's `xp.retainerShare` (now read; `retainers.xpShare` and the older names already point there) and `xp.rounding` (now read; absent, nearest with halves up). A new `xp.shares: { hireling: 0 }` names who gets no share (absent: hirelings none, retainers `retainerShare`).
- Required: **the one-level limit** reads 07's `xp.maxOneLevelPerSession` (now read) and adds `xp.excess: "lost" | "kept"` (absent, `lost`): a share-out gives at most one level, and the character stops one XP short of the level after it; the rest is lost (lu-12, 75-M1).
- Required: **gates**, `levelUp.gates: [{ kind: "place" | "time" | "requirement", ... }]` on the rules set, replacing 07's `levelUp.when` (the checker maps `when: "downtime"` to a time gate and `anyTime` to none). No entry, no gate. A gate may carry `option` (of-3, of-12): it holds only while that choice is on (fae-woodland's training is an option). Several gates combine.
  - `place`: XP from party XP is given out only in a safe place. Its words: `note`, `source`.
  - `time`: a level is taken only in downtime.
  - `requirement`: `{ id, name, note, source, weeks: { roll } | { set }, cost: { coin, perWeek, timesLevel?: true }, by: { sameClass?: true, levelAbove?: true }, alone?: { weeksTimes, costTimes }, xpWhile: "lost" | "kept", inDowntime?: true }` (the training rule as the pack check found it in words; G-32).
- Required: **mentors**, on a person entry (`npcs[]`, `07` §5): `mentor: { classes: [class ids] | "any", level, trainsTo?, placeId? }`. The place is the person's own `locationId` when `placeId` is absent.
- Required: **level-scaled abilities** keep 07's `abilities[].fromLevel` and `uses.byLevel` (read). Read now: an ability's own `byLevel` table (the pack check, gap 7) as "Changed" at the level its row changes.
- Required: **picks at later levels**, 07's `traitLists[].atLevels` with `forClasses` (G-263; now read at level-up).
- Required: **a fixed hit point gain**, a progression row's `hpGain: { fixed, addCon }` (E44, G-250; now read).
- Required: 11 rows updated: G-32, G-244, G-250, G-263 (built, by this loop's commit), and new rows for a pack source the app cannot feed and the treasure mark.

### The data (LU2 and LU7; one migration each, on Home One)

The database changes are additions only: no column dropped or renamed, no data deleted. Each new command's name is a row of `public.logged_commands` in the same migration (`supabase/tests/m3-health.test.ts` checks it). Row-level security: party XP is read by every member of the campaign (lu-1); a mentor mark and a mentor's place only by the GM until shown (hard rule 5).

- Required, LU2: **party XP lines**, one row each, `{ campaign, source, amount, what (words: "Bog lurker"), from (the event or treasure it came from), shared_in (the share-out it went out in, or none), created }`. A line is never deleted: a line edited or removed before sharing is changed by a command, and Undo puts it back (hard rule 4).
- Required, LU2: **the treasure mark**: a treasure counted for XP is marked on its line (the item or the find it came from) with the XP it gave, so it is never counted again (lu-3).
- Required, LU2: **the share-out record**: per character, the XP given and its parts (each source's part, each bonus by name, the cap's loss), so that where-from (lu-10) reads it later. The character's own XP stays on `actors.classes[].xp`.
- Required, LU7: **training**: per character, `{ level, mentor (a person or "alone"), weeks, cost, started (the campaign's day), state: asked | allowed | done }`, kept after a level is undone (lu-31).
- Required, LU7: **mentor marks**: the GM's mark on a campaign person (lu-19), and a per-mentor "shown to players" flag (lu-16), as places keep theirs.
- Required, LU7: **a level-up record** per level taken: the level, the picks made (traits, spells, cantrips, the hit point roll), the mentor, so that Undo reopens the preview with the earlier picks (lu-31).
- Required, LU7: **a given level**: the GM's `level.give` stored with its reason, so that the gate reader reads a level the GM gave as having no needs (lu-29) and the notice says "Level N · From the GM" (sitting B, 9 Dec: "A level" moved from group 1 to group 2, since group 1's migration has no place for it).

### The readers (pure; seam 1)

- Required: **party XP** `partyXpOf(lines, sources)`: the buckets in the pack's order (core three first), each with its lines and sum, the total, and the treasure carried but not yet counted (lu-6, 75-A2).
- Required: **the split** `splitOf({ total, people, rules, bonuses, levels, xpTables, session })`: each person's share by fraction, rounding as the pack says, each bonus by name (the prime score's from `advancementOf`'s parts, `src/modules/characters/advancement.ts`; a kindred's or trait's `xpBonus`, `bonuses.ts`), the one-level cap and its loss, the training loss (lu-18), and the sum line ("255 ÷ 3½ = 73 a full share, 36 a half"). The same reader serves the GM's Give XP to several characters.
- Required: **where-from** `whereFromOf(share)`: the rows of 75-B3, from the share-out record.
- Required: **the gate** `levelGateOf({ character, xp, xpTables, gates, choices, phase, training })`: ready or not; the needs in order (XP, then each gate), each met or not, with its rule's words and source (lu-15). A level the GM gave has no needs (lu-29).
- Required: **training** `trainingOf(rule, { level, mentor | alone, weeks })`: the cost (coin × weeks × level, the alone factors) and the mentors who qualify (same class, level above, `trainsTo` at or above the level).
- Required: **the preview** `levelUpPreviewOf({ character, from, to, pack stack, choices })`, in four groups (lu-20):
  - Hit points: the class's die (`hitDie`) or the row's `hpGain` set gain (with `addCon`), the average for the stepper, the new maximum.
  - What changes: the fills at the old and the new level (`src/modules/library/fills.ts`, the `levelUp` fill hooks and `classProgression`), every figure that differs, old → new, with its source; a modifier that stops applying (`hpGain.addCon: false`) as its own row.
  - Abilities and traits: abilities whose `fromLevel` is the new level (New); abilities whose `uses.byLevel` or own `byLevel` row changes (Changed); the kindred's too; a garb tier reached (`src/modules/characters/patrons.ts`, `garb`, `atSpellLevel`), New, "given free, into your pack" (lu-27).
  - Choices: trait lists with `atLevels` holding the new level (G-263); Learn a spell from `spellcasting.learnByLevel` (E43; none for a book-only caster, lu-24); cantrips from `spellcasting.known.byLevel` (mg-3, mg-11); expertise points from `skills.points.perLevel` (G-208). Each says how many to pick.
  - "Read your class's level rules ›" always, to the class's entry (lu-21).

### The commands (seam 2; each logged, each undoable)

- Required: `xp.addToParty` (the GM at an encounter card's close, Add N XP: foes, lu-35; at a settlement: treasure; the GM: any source), `xp.editPartyLine` and `xp.removePartyLine` (the GM, before sharing).
- Required: `xp.shareOut` (the GM): writes every character's XP and the share-out record, marks the lines shared, in one request, one log line, one Undo.
- Required: `xp.give` (the GM): to characters, taken at once; or into party XP (lu-29). With a reason.
- Required: `level.give` (the GM): a level now, with a reason; raises XP to the level's start when below (lu-30).
- Required: `training.ask` (the player, in downtime; a request kind `training` beside `REQUEST_KINDS`, `src/modules/requests/requests.ts`), `training.allow` and `training.notYet` (the GM, from Waiting for you; Allow spends the cost through the purse, `spendCoin`, `src/modules/inventory/purse.ts`), training done when the weeks end on the campaign's calendar.
- Required: `mentor.mark`, `mentor.unmark`, `mentor.show`, `mentor.hide` (the GM).
- Required: `level.confirm` (the player for their own character, or the GM): the new level, hit points, every pick, the garb item, the `levelUp` fill hooks' values, the level-up record; one request, one log line naming the level and any mentor, one Undo (lu-26). It refuses, with the reason, while any choice is unmade (lu-25) or a gate's need is unmet.
- Required: Undo of `level.confirm` is the existing `undo_request` (02, Foundation 1); the player's only from its toast, then the GM's from the log (lu-32). The level-up record stays, so the preview reopens with its picks; training stays done (lu-31).
- Required: every command's allowed and not-allowed cases in `src/testing/permissionCases.ts`; the `levelUp` and `xpAwarded` events (07 Events) fire, so pack hooks on them run where a runner exists.

### Where party XP is fed (LU3)

- Required: the foes' XP is added where a fight or an encounter ends, as built when this loop starts (the encounter steps loop, number 6 in the order, may move those ends: the ticket finds them by the callers of the end commands). A stat block's XP figure is read as the pack writes it.
- Required: treasure is counted when the party's group arrives at a settlement place (a place the pack marks a settlement, `settlement`, `src/modules/expedition/placePlay.ts`, a wayside inn included, lu-9), from every treasure the party carries that the setting counts and that is not yet marked (lu-3, lu-7).

### The screens (seam 3; page 75)

- Required, LU3: **the Party XP row** in the Player tab's level block (`PlayerLevelBlock`, `src/app/player/PlayerLevel.tsx`): a List row under the experience line, "Party XP · N", "Shared by the party. Given out back in safety", hidden while party XP is 0; its pop-up a book pop-up (06, the book format) with the sources' book table (75-A1, A2). The same row and pop-up on every screen that draws the level block, found by the callers of `PlayerLevelBlock` (the Player tab; the GM's view of a character).
- Required, LU4: **Back in safety** (75-B1): the Expedition ended card (`EndCard`, `src/app/EndCard.tsx`), once "In a safe place?" is Yes (`SafePlaceQuestion`, `src/app/EndSafety.tsx`), gains the row "Share party XP · N" with its sources in words. No row while party XP is 0, or where the setting has a place gate and the answer is No.
- Required, LU4 (75-B2, M2, P1) and LU5 (75-B3, M1): **Share party XP**: a whole-screen sheet as Prepare is built; left, the sources' book table, "XP from the GM", Who shares; right, the split's book table and its sum; the foot's words and the one accent. **The person circle** is the marching order's (06, Components, the marching order's person), as a toggle: chosen, a 2 px selected edge and a tick; left out, a dashed edge and the name muted; the share in words under the name. The phone: one column, the foot kept (75-P1). LU5 adds where-from (the whole row of the split table opens it: critique finding 1, ruled for the build), the one-level cap with "Capped · N lost" and Keep, and long names and five-digit numbers.
- Required, LU6 (the XP half; 75-G1, G2, P5, P6) and LU9 (the "A level" half; 75-G3, G4): **Give XP or a level**: under the GM console's ⋯; a book pop-up; XP · A level as the segmented control (06, `seg3` as built); To, a field showing the chosen circles, opening **Give to** (75-G2), the party's circles with Party XP's (the sack icon), Party XP clearing the people; How much each (XP only); Why; one accent naming what and how many.
- Required, LU9: **the notice** (75-C1 to C3, G4, D5): an urgent source (`registerUrgentSource`, `src/core/urgent.ts`) read by the Notices box (`src/app/player/PlayerNotices.tsx`, `NoticesSheet.tsx`): "Ready for level N · Level up" (a one-tap action); "Level N waits · Training" (opens the gate's book pop-up with its needs); "Training · Week 1 of 3"; "Level N · From the GM". The gate's pop-up ends on Got it, or on Plan training in downtime.
- Required, LU10: **training** (75-D1 to D4): the training sheet in stages; the mentors pop-up; the weeks with dice entry A; the cost line, and when it is above the purse, "Wren has 210 herons: 390 short", Ask the GM still tappable (critique finding 4, ruled for the build); the GM's request card in Waiting for you; the GM's Mentors list with Show players and "Mark a person as a mentor".
- Required, LU11: **the preview** (75-E1 to E3): the whole-screen sheet; **dice entry A**: `RollRow` (`src/ui/dice.tsx`) then `AverageStepper` (`src/ui/creation.tsx`), opening on the average and saying so, as creation's hit points (Francis, 8 Dec, "dice roll A"); What changes as a book table; Abilities and traits as the Player tab's rows (`bAbilities` on page 72, `PlayerTraits.tsx`) with a New or Changed tag and Read; Choices as List rows opening creation's pickers; the foot. The same stepper for the training weeks.
- Required, LU12: **after Confirm and Undo** (75-F1, F2): the toast with Undo (`useToast`, `src/ui/ToastHost.tsx`); the log line and the GM's Undo (`LogView`, `src/app/LogView.tsx`).
- Required, LU13: **Foes' XP at an encounter card's close** (86-A1 to A4, P1; lu-33 to lu-36): Done on either encounter card (`EncounterDoneButton`, `src/app/EncounterMetCard.tsx`; `EncounterWaiting.tsx`), once the run has an answer and a foe on the card has XP (`foesXpOf`), opens a pop-up: the foes' book table (Foe, How many, XP; How many an `AverageStepper` at the card's count, a dice count at its average with its quiet line), the pack's words and source line, No XP and the accent Add N XP. Add runs `encounter.dismiss` then `xp.addToParty` (two requests, no migration); its toast's Undo takes the line out. Otherwise Done closes as built.
- Required, LU13: **Last share-out** (86-C1 to C4, P2, P3; lu-37): a List row under the Party XP row in `PlayerLevelBlock`, "Last share-out, +N", its day and place under it, opening `WhereFromPopUp` (LU5) for the character's latest share-out record not undone; no row before the first share-out; shown while Party XP is 0.

### Creation's pickers outside the step shell (LU8; none: nothing visible changes)

- Required: the trait, spell, cantrip and expertise picker bodies, built inside creation's step shell (`CreationStep`), are taken out of it so that any sheet can open them (the preview, LU11). Creation looks and works as before; its existing tests pass unchanged. A prefactor, ruled at sitting B (9 Dec): make the change easy, then make the easy change.

### Not changed

Creation's behaviour and screens (its pickers are reused; LU8 only moves their bodies), the sheet's figures (they read the new level as they read any level), Lose a level, the marching order, any setting's pack (the pack tasks are the Pack Creator's, after this spec: Further Notes).

## Testing Decisions

A good test checks what a player or GM sees, or what a reader or command returns, never how it is built. Each test's purpose is written first as a plain sentence. Invented packs only (hard rule 2).

Seams approved by Francis at sitting B (9 Dec 2026, "as proposed"). No new kind of seam.
- **Seam 1, the app's rules without a screen** (the readers and the pack checker). Prior art: `src/modules/characters/advancement.test.ts`, `startingXp.test.ts`, `learnByLevel.test.ts`, `src/modules/library/fills` tests, `kindredGrants.test.ts`. Cases: buckets in order with a pack's own source; treasure not yet counted; the split with a half share, a hireling's none, rounding halves up, each bonus by name; the cap and its loss at an exact threshold and one past; the training loss; each gate kind alone and combined, with an `option` off; a GM-given level with no needs; the training cost alone and with a mentor; mentors filtered by class, level and `trainsTo`; the preview's four groups for a class with a set gain, a garb tier, an `atLevels` pick, a book-only caster (no Learn a spell), a modifier that stops; the checker's notes on each new shape.
- **Seam 2, commands against the stand-in database** (`createFakeDb`, `runCommand`, as `src/modules/requests/askFor.test.ts`), and the real one on Home One (`supabase/tests/`, as `dec-16-tc12-ask-at-once.test.ts`). Cases: feed, edit, remove and share out, each with Undo; a treasure counted once across two returns; give XP and give a level; training ask, allow (the cost spent), not yet; confirm, and Undo restoring every row and keeping the record and the training; a player refused on another's character; a player reading party XP and not a hidden mentor (hard rule 5).
- **Seam 3, rendered screens** (Testing Library). Prior art: `src/app/player/PlayerLevel.test.tsx`, `PlayerNotices.test.tsx`, `src/app/endCard.test.tsx`, `src/ui/averageStepper.test.tsx`. Cases: each frame's state on page 75, including the empty sheet, the cap with Keep, a long name.
- **Seam 4, the real-browser layout suite** against page 75: 1180 × 820, the PC and 375, light and dark; every button 44 px; the whole-screen sheets and their feet; the pop-ups opened from inside a sheet keep their own form (`SheetScope.Provider value={false}`, CLAUDE.md). Playwright at most `--workers=2`.

## Out of Scope

- Lose a level (R2; Francis: this flow is only for gaining a level).
- A classless starting level graduating to level 1 (its own loop, cl-8); kindred abilities at that level.
- Retainers' own level-ups (M9, with hirelings); their share is in.
- Split Loot itself and its treasure table (lu-11's "the same table for treasure in Split Loot"): Split Loot is not built; it takes this loop's split table when it is.
- Manual level-up ("I'll enter it myself") and Use / Keep for figures edited by hand (05's R1 preview): not on page 75; out of this loop (Francis, sitting B, 9 Dec: B2). A later ruling if a table needs them.
- A requirement on one grant rather than on the level (a rune by training, a spell mentor): the pack check keeps these apart; words only.
- XP from items studied, and downtime projects (G-54, G-69).
- The downtime screen itself: the notice shows there once it is built (lu-13); until then the Notices box and Waiting for you carry it.
- The pack tasks (Further Notes): the Pack Creator's job, run on Francis's word.

## Further Notes

**The tickets** (sitting B, Francis, 9 Dec 2026: 12 tickets in the two groups of 8 Dec; sub-issues of #817, native blocked-by links). Each ticket names its frames, its seam and its docs.

| Ticket | Issue | What | Blocked by | Frames |
|---|---|---|---|---|
| LU1 | #823 | Pack format for XP and levels, and the checker | none | none: data and logic only |
| LU2 | #824 | Migration A: party XP lines, the treasure mark, the share-out record (Home One) | none | none: data and logic only |
| LU3 | #826 | Party XP fills, and the Party XP row | LU1, LU2 | 75-A1, A2 |
| LU4 | #827 | Share party XP: Back in safety, the split and the sheet | LU3 | 75-B1, B2, M2, P1 |
| LU5 | #828 | Where-from and the one-level cap | LU4 | 75-B3, M1 |
| LU6 | #829 | Give XP (the GM's exception, the XP half) | LU4 | 75-G1, G2, P5, P6 |
| LU7 | #830 | Migration B: training, mentor marks, the level-up record, a given level (Home One) | LU2 | none: data and logic only |
| LU8 | #825 | Creation's pickers outside the step shell (prefactor) | none | none: nothing visible changes |
| LU9 | #831 | Ready to level, the gates, the notice, and Give a level | LU1, LU6, LU7 | 75-C1, C2, C3, G3, G4 |
| LU10 | #832 | Training and mentors | LU9 | 75-D1 to D5, P3, P4 |
| LU11 | #833 | The level-up preview | LU1, LU8, LU9 | 75-E1, E2, E3, RA, P2 |
| LU12 | #834 | Confirm, Undo, and the docs | LU10, LU11 | 75-F1, F2 |
| LU13 | #1090 | Foes' XP at an encounter card's close, and Last share-out (added 11 Dec, lu-33 to lu-37) | LU3, LU5 | 86-A1 to A4, C1 to C4, P1 to P3 |

Frames 75-RB, RB2 and RC are the dice entries not chosen (Francis chose A): no ticket. At once: LU1, LU2 and LU8 first (no shared files; LU2 on Home One); then LU3; then LU4; then LU5 and LU6 together. LU7 can run on Home One any time after LU2.

Why 12, not the first draft's 10: the old ticket 4 held more than one fresh worker can carry, so it is LU4 and LU5; "A level" needs group 2's data, so it moved from Give (LU6) to the gate ticket (LU9) and migration B (LU7); the preview opens creation's pickers from a sheet, so the prefactor LU8 comes first; and LU12 waits for training (LU10) so it can test "training stays done".

**F1, before the first ticket thread.** Loops 4 to 7 come first and touch the encounter's end, the arrival and the scene. The driver re-reads this spec's "as built" lines (the End card, the encounter ends, the Notices box, Waiting for you) against `main` then, and brings any that moved up to date before a builder branches.

**Sitting B** (Francis, 9 Dec 2026, 12:06 to 12:14 UTC; ruled, nothing open):
- The cut: 12 tickets, as the table above.
- B1: where the GM reads party XP between returns: as specified. The Player tab's row on any character the GM opens, and the Back in safety card. 05's quiet line on the GM console is dropped.
- B2: 05's manual level-up and Use / Keep are out of this loop; a later ruling if a table needs them.
- B3: "one level per session" counts by the campaign's session number as built (`Session 4.`).
- The four test seams: approved as proposed (Testing Decisions).

**Spec choices** (technical, no screen; 09-new): the readers' names and shapes; one migration per group; the request kind `training`; `levelUp.gates` replacing `levelUp.when` with the checker's mapping.

**The pack tasks** (sitting A, "Pack tasks"; the Pack Creator's, after the pack format lands): gates as data per setting (fae-woodland's and the old classic pack's training option; the place gate of both settings); XP sources; mentors in the adventures that name trainers; levels on level-scaled abilities; fae-woodland's fighter talents to `atLevels`; restore the training option the rebuilt classic pack lost. Until a pack is updated, "Read your class's level rules ›" carries what it has in words.

**Docs to update in the tickets** (sitting A, "Docs to update"): 05 XP and levels (LU12 rewrites it from the rulings); 06 Award XP (now Share party XP), XP and level up, the preview, the Notices box, the console's ⋯, Components (the person circle as a toggle; the whole-screen sheet; Code columns); 07 `levelUp.gates`, `xp`, the mentor shape, `atLevels`, `hpGain` (LU1); 08 the level-up loop row; 11 G-32, G-244, G-250, G-263 and the new rows. 10 holds nothing open for this.
