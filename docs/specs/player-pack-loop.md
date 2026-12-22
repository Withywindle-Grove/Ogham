---
status: built, merged 2026-12-06 (PR #651). Written by the designer from Francis's `/to-spec` of 2026-12-05 (the player tab and pack tab loop, step 2; no interview, everything ruled at sitting A); **sitting B held 2026-12-05, all ⚑ B ruled** (pp-21 to pp-29, Further Notes) and the tickets approved ("Approved", on the list of 11, before the scout's split of PP8 and PP10 made 13: #619 to #631, parent #617, filed 5 Dec); the four ⚑ C found while writing them in **ruled 2026-12-05** (pp-30 to pp-33, Further Notes); four tickets come from the rulings: #632 PPat (filed), and PPsheet, PPhp1 and PPhp2 (to file; PPhp2 is built only after page 66 is approved, pp-33: approved 2026-12-06). The test seams, **agreed by Francis 2026-12-05**: seam 1 the database's own tests (`npm run test:db`), for pp-3 and the status changes pp-16 and pp-17 store; seam 2 the Player tab and the Pack tab rendered in tests over an invented setting read by the setting reader, `pack:check` run beside it on the same invented packs, for pp-4 to pp-17; seam 3 the real-browser layout suite against page 64's frames, at 1180 × 820, 1440 and 375, light and dark, Playwright at most `--workers=2`
loop: the player tab and pack tab loop (one spec; pp-1)
rulings: docs/design/rulings/player-pack-loop-a-2026-12-05.md (pp-1 to pp-20; ⚑ 1 to ⚑ 9 ruled at sitting A, 5 Dec; pp-18 the parking lot, pp-19 the fixes loop after this one); 09 lines in docs/09-new/player-pack-loop-a.md. Sitting B's rulings, pp-21 to pp-29 (5 Dec), are written in this spec (Further Notes), their 09 lines in docs/09-new/spec-player-pack-loop.md; so are the four ⚑ C rulings, pp-30 to pp-33 (5 Dec). Earlier rulings read with them: k22 (the unidentified face, 2026-11-22, its ⚑ 3: lines in play stay as they are), the M3 clean-up (2026-10-22: earlier log lines cleaned of hidden fields), eq-1, eq-2, eq-7 and mb-4 (the equip check), of-3, of-8, of-13 and of-14 (options, the every-weapon die, patches), cs-7 (traits and AC bonuses), the save bonus rulings of 2026-11-25 (`dec-save-bonus-in-number-2026-11-24.md`, plan `dec-15-save-bonus`), AS-T1, ZS-T1, ZS-T8, ZS-T11, ZS-F13 (07, the format additions), M5's statuses (D27, B6), tfb-1 (the Player tab's pop-ups), cl-1 and cl-3 (the creation loop)
intents: docs/intents/player-pack-loop-2026-12-05.md (accepted 2026-12-05)
mockups: december/64-player-pack-loop-sitting-a.html, frames 64-A1 to A6 (the traits and their counted bonuses, with AC by level), 64-B1 to B4 (a save tile's short word; "The rule" in the Light pop-up), 64-C1 to C7 (a timed condition, its time left, its end), 64-D1 to D3 (a caster at the cap asked which effect ends); approved with fixes 2026-12-05 (pp-20): Francis the tablet and PC frames, Claude (Home One) the phone frames. Everything else in this loop that a person sees (pp-4, pp-5, pp-7, pp-9, pp-10, pp-11, pp-12, pp-13) is approved from pictures of the real screen at sitting C (pp-20), and so are the four pieces pp-27 names (+ Status's "Whose?", its ask for a rolled length, the several-ended toast, the GM's view of "Which ward ends?"). The at-times lines page 64 draws (64-A1 to A4, 64-B1, B1b, B3) are built in this loop (pp-24), the line itself to page 42's frames (december/42-save-bonuses-in-the-number.html: 42-29, 42-28's third picture, 42-25's stopped tiles; approved 2026-11-25); on the Armour class tile the line's number in ink, its place under the tile's caption and the tile set by hand are approved from a picture at sitting C (pp-31). The save's sheet (pp-30) is built to page 42's frames 42-26 and 42-25 (approved 2026-11-25). The grant of a trait's bonus hit points (pp-28) is drawn on page 66, frames 66-A1 to 66-E2 (`december/66-a-traits-bonus-hit-points.html`), **approved 2026-12-06**: Francis the tablet and PC frames (66-A1, B1, B2, C1, C2, C3, D1, D2, D4, E1; no critique finding picked), Claude the phone frames (66-A2, B3, C4, C5, C6, D3, E2) after the audit, no fix; PPhp2 (#637) is built to it (pp-33)
order: pp-3 first (alone); then pp-4, pp-5, pp-6, pp-7, pp-8, pp-9; then pp-10; then pp-11, pp-12, pp-13; then pp-14, pp-15, pp-16, pp-17 (pp-2). Builds on `main` as it stands, except: pp-12's supplement class following a setting's option needs the creation loop's cross-pack key (cl-1), and pp-13 needs its patch form that adds a section holding lists (cl-3); those two tickets start once the creation loop's integration branch has merged to `main`. pp-17 builds on pp-16. The at-times line (pp-24, #632) is built before pp-14's and pp-15's tiles, and the save's sheet (pp-30, PPsheet) after it; bonus hit points kept and taken first (pp-32, PPhp1) at any time; what a person sees of their grant (pp-33, PPhp2) after PPhp1, pp-14's Counts line, pp-16's ask and page 66's approval
estimate: 16 / 23 / 35 builder turns, low / likely / high, before review rounds, for the 13 tickets filed (11 before PP8 and PP10 were split; two migrations, pp-3's and pp-16/pp-17's, pp-26). Revised at sitting B: #632 (PPat) adds 3.5 / 5 / 8 (the save bonus plan's batch B, rows 3 and 4, at 3 / 4 / 6.5, and the Armour class tile's share), so 19.5 / 28 / 43 for 14 tickets. Revised again with the ⚑ C rulings: PPsheet adds 2 / 3 / 4.5 (the plan's row 7), PPhp1 2 / 3 / 4.5 and PPhp2 2 / 3 / 4.5 (the 4 / 6 / 9 he was told, halved; a designer's guess, nothing of bonus hit points is built to read a size from), so **25.5 / 37 / 56.5 for 17 tickets**, three migrations (pp-3's, pp-26's, pp-32's) and one new command. Page 66 is a designer's run and Francis's look, outside the builder turns
---

# Spec: the player tab and pack tab loop

The rebuilt setting, its supplement and the adventures carry rules for the Player tab and the Pack tab that the app does not read yet, and one of them leaks. This spec closes the leak first: an item that starts unidentified stops sending its value to players' devices. Then the app reads what the packs already say: conditions an option switches off, gear that can be thrown, a twin weapon's rules, a weapon with no damage, a class's armour class by level, a table named in a spell's notes, link marks in an item's notes. Then three new shapes ruled at sitting A: a weapon rule that bars, an option that widens a class's armour, minor spells for classes that have none. Last, four things on the sheet and in play: the kindred's and class's bonuses counted, a save tile's short word and a light's rule, a condition that counts down and ends on its own, and a cap on effects running at once that asks the caster which one ends. Every example is invented ("Fen Rules" the setting, Bram Underhollow a Stone kin Lantern Warden, Ada Fenwright a caster with Lantern wards).

## Problem Statement

**An unidentified item's value reaches players.** A ring that starts unidentified arrives on a player's device as its face, but the face still carries the item's `value`. A player who looks at what their device holds, or at the item's Cost line, learns what it is worth before the GM says what it is.

**Conditions the table switched off are still offered.** The GM's + Status, the status list and a weapon's "inflicts" line offer a condition whose option is off.

**A torch is refused as a weapon.** A torch, a flask of oil or holy water carries a weapon block so it can be thrown, and a class whose weapon list lacks it can't take it in hand.

**A twin weapon doesn't follow its twin.** A magic blade with a `baseId` is checked by its own id and tags only, so a class allowed the ordinary blade may be refused its magic twin, and a kindred's or a weapon rule's limit on the ordinary one doesn't reach it.

**A net shows a damage die.** While every weapon's damage is set by a rule, a weapon with no damage figure is given one.

**A class's armour class by level is ignored.** An unarmoured class whose armour class grows with level shows the setting's plain unarmoured figure.

**A table named in a spell's notes draws nothing.** The book's table is missing where the spell says "roll on the table below".

**Link marks show raw in an item's notes.**

**A weapon rule can let a weapon in, never keep one out**; **an option can't let a class wear armour its list forbids**; **minor spells given to extra classes stay words**, and a class with no spell list has nothing to pick them from.

**The kindred's and class's bonuses are not counted.** Stone kin's +1 to armour class, a picked trait's armour class or save bonus, a kindred's experience bonus and its retainers' loyalty are words on a chip, not figures.

**A long condition wraps in a save tile**, and **the Light pop-up has no words for the light's rule.**

**A condition's length is not read.** The GM times "Mire-sleep, as many days as the caster's level" by hand and remembers to take it off.

**A cap on effects running at once is kept by hand.** "No more than two Lantern wards at once" is the GM's count.

## Solution

**The value stays with the GM until the item is identified** (pp-3). The database leaves `value` off an unidentified item's face, on every road a player reads it by: the line's copy, the player's read of the setting, the shop's answer, a patch that changes it, the log. When the GM tells its name, the value comes with it. A device that already holds the value drops it on its next read of the setting.

**Conditions switched off are not offered** (pp-4), through one reader the three places share. A status already on a character stays until taken off.

**Gear is not a weapon** (pp-5). An item whose category is not a weapon category (a torch, oil, holy water) is never refused by a class's weapon list, whatever weapon block it carries; At hand's attack line shows for it as for any weapon, and the GM judges the use.

**A twin follows its twin** (pp-6). The equip check reads an item with a `baseId` through its base: the class's list, the weapon rules' categories, the kindred's limits. The item's own tags are added to its base's.

**No damage figure, no die** (pp-7). The every-weapon die sets only a weapon that has a damage figure.

**Armour class by level** (pp-8; 64-A2). With no armour worn, the class's progression `armourClass` for the character's level is the base; a shield, the kindred's and a trait's bonus and a worn item's `acBonus` still add. The Breakdown names it "Unarmoured, Lantern Warden level 5".

**A table where the notes name it** (pp-9). A `tableRef` block draws its table where it stands, in a spell's notes and a class ability; a table the viewer may not see draws nothing, title included.

**Links in an item's notes** (pp-10), with the existing link part.

**Three new shapes** (pp-11 to pp-13; ruled ⚑ 1 to ⚑ 3). A weapon rule's `bars` keeps classes, class categories and kindreds from a weapon of its category, whatever any list allows. A class's `byOption` (or a patch) changes its `armourAllowed`, and the equip check reads the class as merged. A patch adds `spellcasting.known` to a class, with `known.listId` naming the list it picks from: such a class is a caster of minor spells only.

**Bonuses counted** (pp-14; 64-A). A kindred's, class's and picked trait's `acBonus` count into armour class and their `saveBonus` into the saves; a bonus with a `when` shows at times, never counted in. Each counted part is a Breakdown row named by its source. A trait's entry gains one labelled line, **Counts**, saying what it adds and where. The chip adds no word. A kindred's or a trait's `xpBonus` adds to the Experience bonus with its own Breakdown row; `retainerLoyaltyBonus` is said in the Counts line until retainers have a loyalty figure (pp-23).

**The at-times line** (pp-24; 64-A1 to A4, 64-B1, B1b, B3). Under a Save tile's figure and the Armour class tile's, one small line a bonus that holds at times, the number first ("10 vs rot", "16 in the dark"): rows 3 and 4 of the save bonus plan, built here on both tiles. A Save tile's figure becomes the counted number. On the Armour class tile the line stands under the tile's caption, its number in ink as on a Save tile, and there is none while the armour class is set by hand (pp-31).

**The save's sheet** (pp-30; 42-26, 42-25). A save's sheet shows how its number is made: the class's number, a row a counted bonus with the number it gives, then **Only at times** over the bonuses that hold at times, each ending "→ N". Row 7 of the save bonus plan, so the sheet agrees with the counted tile.

**A trait's bonus hit points** (pp-28, pp-32, pp-33). A trait with `grantsTempHp` grants them in this loop, not in words only: taken from the trait's entry, the roll typed, kept apart from hit points, lost first, gone at the next rest, with Undo. The app keeps them on the character and one new command takes them (pp-32). What a person sees of it (the button, the ask, the band after the HP bar, the split) is drawn on page 66 and approved before it is built (pp-33).

**A short word and a light's rule** (pp-15; 64-B). A `saveBonus` may carry `short`, what the save tile's at-times line shows in place of `vs` ("10 vs rot"); the tile is heard, and its Breakdown reads, with the whole words. The Light pop-up shows the light type's `notes` under "The rule".

**A condition that counts down** (pp-16; 64-C). + Status reads a condition's `duration`: a number or a formula sets the timer at once, a roll asks the GM for it, words set none. Units `round`, `turn`, `hour`, `day` and `rest`; a formula may use the caster's `level` and the spell's `spellLevel`, which + Status asks for (a figure stepper, filled from the last answer). A status lasting until a rest shows a full ring. When the time runs out, the ring goes, the character's player and the GM get one toast ("Reed-pollen sneeze ended for Bram."), no Undo, and the log keeps its line.

**A cap that asks first** (pp-17; 64-D). A class ability's `cap` names its conditions and how many may run at once, counted per caster. A caster at the cap who puts on another is asked "Which ward ends?" first, one row a running effect, the oldest first; each row ends that one and puts the new one on at once. Closing it changes nothing. A named exception to hard rule 10. After the choice, the wearer's player and the GM get one toast ("Mist ward ended for Bram."), no Undo, and the log keeps one line naming both.

## User Stories

**The unidentified item's value (pp-3)**
1. As a GM, I want an item that starts unidentified to reach players without its value, so that its worth gives nothing away before I identify it.
2. As a player, I want the strange ring's sheet to show no worth while it is unidentified, so that I learn what it is in play, not from a figure.
3. As a GM, I want the value to reach players when I tell the item's name, so that identifying it tells everything a plain item shows.
4. As a GM, I want "Tell everything" to bring the value too, so that one tap tells it all.
5. As a GM, I want the value to go away again if I undo the tell, so that Undo puts the line back exactly as it was.
6. As a GM, I want the setting's own copy of an unidentified item, as a player's device reads it, to carry no value, so that the rules browser and Add item give nothing away.
7. As a GM, I want a player's device that read the value before the fix to drop it on its next read of the setting, so that the leak closes on every device.
8. As a GM, I want a player who asks a shop for an item that starts unidentified to get no price at once, the request waiting for me, so that the shop's answer gives nothing away.
9. As a GM, I want the log a player reads to carry no unidentified item's value, so that scrolling back gives nothing away.
10. As a GM, I want a sale's suggested price to stay on my device, as today, so that the player never sees the worth through a sale.
11. As a GM, I want a thing sent from a hoard to arrive as its face, without its worth, so that a find gives nothing away.
12. As a player, I want my character's download to carry only what I may see, so that a saved file gives nothing away.
13. As a GM, I want to keep seeing an unidentified item's value myself (from its entry in the setting, and on its sheet among the GM's lines, pp-29), so that I can price and split treasure.
14. As a GM, I want a plain item's value to reach players as today, so that nothing else changes.
15. As a GM, I want what an identified cursed item hides to stay as ruled, so that the curse keeps its own secrets.

**Conditions switched off (pp-4)**
16. As a GM, I want + Status to leave out a condition whose option is off, so that I'm not offered what my table doesn't play.
17. As a player, I want the status list to leave it out too, so that I don't read a condition that can't happen.
18. As a player, I want a weapon's "inflicts" line to leave it out, so that its attack names only what can happen.
19. As a GM, I want a status already on a character to stay when its option is turned off, keeping its symbol, tone and words, so that nothing is erased or blanked behind my back.
20. As a GM, I want the three places to agree, so that a condition is never offered in one and missing in another.

**Gear and twins (pp-5, pp-6)**
21. As a player, I want to take a torch, a flask of oil or holy water in hand whatever my class's weapon list says, so that carrying and lighting gear is never refused.
22. As a player, I want At hand to show such gear's attack line as for any weapon, so that I can throw the oil when I need to.
23. As a GM, I want to judge whether a throw of gear is a weapon use, so that the app never refuses it for me.
24. As a player, I want a magic twin of a weapon my class may use to pass the class check, so that a better blade is never refused.
25. As a player, I want a twin of a weapon my kindred may not use to be refused as the ordinary one is, so that the kindred's limit holds.
26. As a player, I want a weapon rule for the ordinary weapon's category to reach its twin, so that the rules read the same for both.
27. As a GM, I want an item's own tags added to its base's, so that a twin with an extra tag keeps its base's tags too.
28. As a player, I want ammunition to stay excused from the class check, as today, so that arrows are never refused.

**No damage, no die (pp-7)**
29. As a player, I want a net or a lasso to show no damage die while every weapon's damage is set by a rule, so that At hand never invents a figure.
30. As a player, I want every weapon with a damage figure to read the rule's die, as today, so that the option still works.

**Armour class by level (pp-8)**
31. As a player of an unarmoured class, I want my armour class to read my class's figure for my level when I wear no armour, so that my sheet matches my book.
32. As a player, I want my shield, my kindred's and my trait's bonus and a worn ring's bonus added to it, so that every part counts.
33. As a player, I want the Breakdown to name the row "Unarmoured, Lantern Warden level 5", so that I see where the figure comes from.
34. As a player, I want armour worn to replace the class's figure, so that the two never add.
35. As a player, I want my class's `acBonus` always counted, as today, so that a bonus is never lost.
36. As a player whose class has no armour class by level, I want the setting's unarmoured figure, as today, so that nothing changes for me.

**Tables and links in notes (pp-9, pp-10)**
37. As a player, I want a table a spell's notes name to draw where the notes name it, titled, so that I roll on it without the book.
38. As a player, I want the same in a class ability on the library's browse page, so that every place the ability shows reads alike.
39. As a player, I want a GM-only table to draw nothing, not even its title, so that a hidden table stays hidden.
40. As a pack writer, I want `pack:check` to name a `tableRef` naming no table, so that a typo is caught (built: the rule-text check warns already).
41. As a player, I want link marks in an item's notes drawn as links, so that I can open what they name.
42. As anyone, I want a link in an item's notes to behave as links do in a place's facts, so that the same mark reads the same everywhere.

**A weapon rule that bars (pp-11)**
43. As a GM, I want a weapon rule's `bars` to keep a class, a class category or a kindred from a weapon of its category, so that the book's ban plays.
44. As a GM, I want a bar to win over every allow, the class's own list included, so that the ban is never undone by a list.
45. As a player, I want a barred weapon's pop-up to name the rule and its note, so that I know why.
46. As a GM, I want a class on the rule's `exceptClasses` to be out of its bar too, so that the exception keeps its meaning.
47. As a GM, I want a bar on a category to reach a twin through its base, so that a magic copy is barred too.
48. As a player already holding a newly barred weapon, I want it shown in the disallowed state, as today, so that nothing is taken from me.
49. As a pack writer, I want `pack:check` to note a `bars` naming a category, class or kindred no pack has, so that I catch a typo.

**Armour by option (pp-12)**
50. As a GM, I want a class's `byOption` that widens its `armourAllowed` to let its players wear that armour while the option is on, so that the option plays.
51. As a GM, I want a patch on several classes to do the same, so that a rule for many classes is written once.
52. As a GM, I want a supplement's class to follow the setting's option through its cross-pack key, so that one switch reaches the supplement.
53. As a player wearing armour when the option is turned off, I want it to stay worn, shown in the disallowed state, so that nothing is taken from me.
54. As a pack writer, I want `pack:check` to note an `armourAllowed` under `byOption` that drops a type the base had, so that a typo doesn't narrow the list.

**Minor spells for extra classes (pp-13)**
55. As a player of a class a supplement gives minor spells, I want to pick them at creation by the patch's count for my level, so that the option plays as written.
56. As a player, I want the next count at level-up, so that my picks grow as the table says.
57. As a player of a class with no spell list, I want the picks to come from the list `known.listId` names, so that I have something to pick from.
58. As a player, I want my sheet to show them as known minor spells, with no slots and no spell book, so that I'm not shown a caster I'm not.
59. As a GM, I want such a class's casting type read from its list, else arcane, so that gates by casting type read sensibly.
60. As a pack writer, I want `pack:check` to note a `known` with no list to read from, so that a class is never given picks from nothing.

**Bonuses counted (pp-14)**
61. As a player, I want my kindred's `acBonus`, my class's and a picked trait's counted into my armour class, so that the figure is my book's.
62. As a player, I want each counted part a Breakdown row named by its source ("Stone kin", "Bark hide"), so that I see where every point comes from.
63. As a player, I want a bonus with a `when` ("in the dark") shown at times, not counted in, so that the figure is what always holds.
64. As a player, I want my kindred's and a trait's `saveBonus` counted into the saves by the one counting, so that saves and armour class follow one rule.
65. As a player, I want my kindred's experience bonus added to my Experience bonus, with its own Breakdown row, so that my XP is right without the book.
66. As a player, I want a kindred's bonus to retainers' loyalty said in its entry's Counts line, so that I know it until retainers have a loyalty figure.
67. As a player, I want a trait's bonus hit points for my level said in its Counts line ("2d4, until you rest"), so that I know what it grants now.
68. As a player, I want a trait's entry to say on one labelled line what it counts and where it shows, so that I don't hunt for it.
69. As a player, I want a trait that counts nothing to show no Counts line, so that the entry stays short.
70. As a player, I want the chip to say nothing more than today, so that the Traits section stays calm.

**A short word and a light's rule (pp-15)**
71. As a player, I want a save tile's at-times line to use the pack's short word ("10 vs rot"), so that it fits on one line.
72. As a player using a screen reader, I want the tile read with the whole words ("Doom 12, 10 vs marsh-rot fever"), so that the short word loses nothing.
73. As a player, I want the Breakdown to say the whole words, so that I can read what "rot" means.
74. As a player, I want a pack with no short word to wrap the whole words, as ruled, so that nothing is cut.
75. As a pack writer, I want `pack:check` to note a `short` over 12 letters and two entries with one `vs` and different shorts, so that the word stays short and clear.
76. As a player, I want the Light pop-up to say the light's rule under its state, so that I don't open the book to know how far it reaches.
77. As a player, I want a light with no notes to show no rule line, so that nothing empty is drawn.

**A condition that counts down (pp-16)**
78. As a GM, I want + Status to set a condition's timer from its `duration`, so that I don't work out its length.
79. As a GM, I want a length written as a roll to ask me for the roll, the dice named, so that I roll it my way.
80. As a GM, I want a length in words to set no timer and show its words, so that nothing is guessed.
81. As a GM, I want a length by the caster's level to ask me for that level with a figure stepper, filled from my last answer for that condition, so that it is one tap most times.
82. As a GM, I want a length by the spell's level asked the same way, so that both formulas work.
83. As a GM, I want a length "until a night's rest" to end at the party's next rest, so that it ends when the book says.
84. As a player, I want a status lasting until a rest to show a full ring, so that I see it has an end.
85. As a player, I want the time left in turns, hours, days or "until you rest" under each ring, so that I see how long it lasts.
86. As a player, I want a status's sheet to say how its length was worked out ("Ends after 4 days: the caster's level (4)"), so that I trust it.
87. As a player, I want the ring to go when its time runs out, so that the head shows only what holds.
88. As a player and as the GM, I want one toast when a status of my character ends on its own, with no Undo, so that I notice without looking.
89. As a GM, I want a jump of the clock that ends several statuses to give one toast naming them ("3 statuses ended: …"), so that I'm not buried in toasts.
90. As a GM, I want the log to keep "ended: its time ran out", so that I can look back.
91. As a GM, I want a secret length to keep the ring's "time hidden" for players, so that a hidden length stays hidden.
92. As a GM, I want `duration` to win outside a fight and `defaultRounds` to stay the fight's, so that both fields keep a meaning.

**A cap that asks first (pp-17)**
93. As a GM, I want a class ability's `cap` to count its conditions running at once for each caster, so that I stop keeping count.
94. As a GM, I want the count to read each status's caster, on whoever wears it, so that a ward on a friend counts for its caster.
95. As a GM putting a capped condition on by hand, I want + Status to ask whose it is (the characters with the ability), so that it counts for the right caster.
96. As whoever puts the effect on for a caster at the cap (the GM in this loop, pp-25), I want to be asked which running effect ends before the new one goes on, so that the choice is made, not the app's.
97. As the one asked, I want the oldest first and named so ("The oldest. 2 turns left"), so that I see what the book would end.
98. As the one asked, I want one tap on a row to end that effect and put the new one on, so that it takes one tap.
99. As the one asked, I want ✕, Escape or a tap outside to close it and change nothing, so that I can change my mind.
100. As the wearer's player and the GM, I want one toast when a ward on my character is ended this way ("Mist ward ended for Bram."), with no Undo, so that I know what happened.
101. As a GM, I want the log to keep one line naming both, so that I can look back.
102. As a player, I want the status sheet of a capped effect to say "2 of 2 running" and on whom, so that I see the cap.
103. As a pack writer, I want `pack:check` to note a `cap` naming a condition no pack has, so that the cap counts something real.

**Everywhere**
104. As anyone, I want every new line, row and pop-up to fit at 375 px with long names and 0 or 999, in light and dark, so that the phone reads as the tablet.
105. As anyone, I want each new target 44 px and 8 px from the next ("Which ward ends?"'s rows, the stepper's − and +), so that I tap what I mean.
106. As anyone, I want harm and boon rings told apart by symbol and words as well as colour, so that greyscale reads (64-C7).

**The at-times line (pp-24)**
107. As a player, I want my Armour class tile to say what it is at times under its figure ("16 in the dark"), so that I don't open the Breakdown to know it.
108. As a player, I want a save tile's figure to be the counted number with its at-times line under it ("10 vs rot"), so that I read the number to roll from the tile.
109. As a player, I want the small line to be the only text under 14 px anywhere, and never under 12, so that the screen stays readable.
110. As a player using a screen reader, I want each tile heard with its line ("Armour class 15, 16 in the dark"), so that I lose nothing.

**A trait's bonus hit points granted (pp-28, pp-32; what is seen of it to page 66, pp-33)**
111. As a player whose trait grants bonus hit points, I want to take them from the trait's entry, the dice named and my roll typed, so that the app keeps them and I don't.
112. As a player, I want them shown apart from my hit points and lost first, so that I see what is left of each.
113. As a player, I want them gone when I next rest, so that "until you rest" needs no remembering.
114. As a player, I want Undo on taking them, so that a mistyped roll costs nothing.
115. As a GM, I want to take a trait's bonus hit points for any character, so that a player away from the table loses nothing.

**The save's sheet (pp-30)**
116. As a player, I want a save's sheet to show how its number is made, each counted bonus with the number it gives, so that the sheet agrees with the tile.
117. As a player, I want the bonuses that hold only at times under their own label, each with the number to roll then ("→ 11"), so that I never add one twice.
118. As a player using a screen reader, I want the arrow heard as "gives 11", so that I lose nothing.

## Implementation Decisions

**pp-3. An unidentified item's value (first; the database; a migration, the builder's).**
- **Where it leaks** (read 5 Dec in the face's newest replacement, migration 20261202130000, which took `replaces` off it; k22's 20261122100000 made it): the database's face of an item that starts unidentified (`private.item_face_data`) takes the entry's visible part less a list of keys (name, bonus, cursed, properties, description, source, notes, appearsAs, noticed, unitName, pluralName, replaces) and the hidden facts of its blocks. `value` is not on that list. Two roads build a face: a line made from an entry (the copy-details trigger on inventory lines) and a player's read of the setting (`public.campaign_library`). Both carry the value today.
- **What the migration must change.** (1) The face leaves `value` out, so both roads carry none (one change to the face, the two roads follow). (2) The tell (`public.tell_item`) copies `value` from the entry and its hidden part onto the line when the name is told (or "everything"), as `unitName` and `pluralName` already come back with the name. Not a fact of its own: the Reveal pop-up's facts and the device's mirror of them are unchanged. An Undo of the tell puts the line back as it was, value gone (the tell's events are hidden from players while undone, k22). (3) The shop's at-once answer (`private.stock_price_for`, read by `public.ask_for_thing`) says no price for an item that starts unidentified for the asker: the request waits for the GM, as an "in" thing with no price does today. (4) A patch that changes an unidentified item's `value` is the GM's, as a patch on its other facts is: the check of what a patch touches of the face (`private.patch_touches_face`, k22; read by the library, a player's plain read, the log and a pack update's line) adds `value` to its facts (read 5 Dec: today it lists name, bonus, cursed, properties, description, source, notes, appearsAs, noticed, unitName, pluralName and the blocks' magic, not `value`). (5) One bump of the seen stamp of every campaign using a pack with an item that starts unidentified, so a device's pack cache (Dexie: only the setting's entries are kept on the device; lines and the log are read live) fetches the face again, as the `replaces` fix did. (6) Lines already made and old log lines are cleaned, as M3 did (pp-21): the migration takes `value` off the stored face of every unidentified line and off its log lines' snapshots; the value stays where the GM reads it (the entry; for a line whose entry is gone, the line's GM-only part). This changes stored rows: the ticket says what it removes in plain words, and Francis's explicit OK on that list comes before the push. Hidden means hidden (hard rule 5): the database does it, never a screen.
- **The GM's view.** The face is the stored line, so after the fix the line's copy holds no value for the GM either; the GM's item sheet today shows the line's copy (its Value row) and adds the entry's hidden fields not yet told. The GM's sheet shows the entry's value among its GM lines ("Value: 40 herons"), as a hidden field not yet told is shown (pp-29); for a line whose entry is gone, from the line's GM-only part (pp-21). Built parts only; a player's sheet shows none.
- **Every road, and its test.** The line's copy and the item's sheet (its Cost line reads the copy): none. The player's read of the setting (rules browser, Add item): none. The shop's answer and its log line: none at once. A sale: the suggested price is worked out on the GM's device from the GM's read (checked 5 Dec), and the player's request carries ids and names only: unchanged, tested. The players' shop stock reader returns item ids only (checked 5 Dec): no value. A patch: (4) above. The load: reads weights, never a worth: unchanged. A thing sent from a hoard is made from its item as any line, so it arrives as the face; the hoard's worth is the GM's (#342). The character download reads the lines as the player reads them. The log: a new line's snapshot is the face, so none. Each has a test (Testing, seam 1, and seam 2 for the screens).
- **"Made unidentified later."** No command makes an identified line unidentified; the cases are the Undo of a tell (above) and a pack update that makes an entry start unidentified, whose library read becomes the face without value while lines already identified stay as they are (k22 ⚑ 3: their value was told).
- **09.** The Standing rulings' named exception for unidentified items (the pack entry id reaching devices) lists no fields, so it needs no change; the 09 line pp-3 is written.

**pp-4. Conditions switched off (logic; one reader).** The conditions reader (`conditionsOf`, the expedition module's status play) is read for two things today: what is **offered** (+ Status, the status list in the app's camp view, At hand's "inflicts" line) and the **lookup** of a status already on (its ring's symbol and tone, its effect words, `statusEffect`, the rings' view). The offers leave out an entry the setting reader marked off by its option (of-3), through one reader the three share, so they cannot disagree; the lookup still finds a switched-off condition, so a status already on keeps its symbol, tone and words. A status on a character is never ended by this (nothing erased). Built parts only.

**pp-5, pp-6. The equip check (logic).**
- **What a weapon is** (pp-5): the equip check treats an item as a weapon for the class's list only when its category is a weapon category: a category whose id holds the word "weapon" (`weapon`, `weapons`, `magic-weapon`), read from the id as ammunition's is today (#552; pp-22). Weapon tags alone never make gear a weapon; no new field. Gear whose category is not one is never refused by the list, whatever weapon block or weapon tags it carries; ammunition stays excused. At hand's attack line for it is unchanged.
- **Through its base** (pp-6): the equip check (the inventory module's equip warnings, and the line-as-item reading the screens give it) reads an item with a `baseId` through its base entry: the class's list (eq-1: passes when the item's id or its base's passes), the weapon rules' category match (the base's `category` and weapon tags, plus the item's own tags added), and the kindred's limit (eq-2). **Checked 5 Dec:** the equip check reads the item's own id, tags and category only; `baseId` is read by weapon skills and modes, not by the equip check. So eq-1's 07 line becomes true with this build. A base the setting lacks: the item is read on its own, as today.
- `pack:check`: no new note for gear filed as a weapon (the app can't tell one from the other; technical, decided here).

**pp-7. No damage figure (a bug fix with its test).** The play module's weapon figures (`weaponFigures`) and every reader of the every-weapon die (`ruleWeaponDamage`, `weaponDamageRule`) apply the rule's die only to a weapon whose own `weapon.damage` is words; a weapon with none keeps none, and its At hand line shows no die and no reason.

**pp-8. Armour class by level (logic and the Breakdown; 64-A2).** The play module's AC working (`workOutAc`) takes, with no armour worn, the class's progression row at the character's level (the latest at or below it, as `acBonusesOf` already reads `acBonus`): its `armourClass`, when a whole number, is the base in place of the setting's unarmoured figure, its row "Unarmoured, <class> level <N>". Every bonus adds to it as it adds to the setting's figure. With armour worn the armour's figure is the base and `armourClass` is not read. `acBonus` is counted as today, whatever is worn. 07 gave `armourClass` as one number; **as built it is also read as a pair `{ ac, aac }`**, one figure for each direction, as an armour block's is (`src/modules/characters/play.ts:994-996`: `armourAc(input.classAc.figure, direction)`, a whole number or the setting's unarmoured figure; a figure with none for the campaign's direction leaves the setting's), because `pack:check` has accepted the pair since G-61 and the packs write it (09, 5 Dec; Francis has not ruled it).

**pp-9, pp-10. Rule text (drawing).**
- The book-format block reader (the expedition module's place rules, which the shared rule-text part draws) turns a `tableRef` block into a titled table block from the table entry the viewer's setting holds (its title the table's name, its die, its rows' ranges and results), in a spell's notes (the Magic tab's opened spell, the rules browser) and in a class ability's notes on the library's browse page. A table the viewer's setting lacks (a GM-only table on a player's device: the database never sends it) or a reference that names none draws nothing. One reader; the drawing is the built table block.
- `pack:check` already warns on a `tableRef` naming no table in the pack (the rule-text check; built): no change.
- An item's plain `notes` (the item's entry, its sheet) are read through the link-marks reader and drawn with the existing link part, as a place's facts are.

**pp-11. `bars` (format ⚑ 1; logic; the checker).**
- The weapon rules reader keeps `bars: { classCategories?, classes?, races? }` on an entry (eq-7). The equip check reads a bar **before** any allow: a class whose category, id or kindred a bar names is refused a weapon of that rule's category (through its base, pp-6), whatever its list, its optional ids or another rule say; a class on `exceptClasses` is out of the rule and its bar. The block names the rule and its `note` in the built pop-up. Gear already held shows in the disallowed state, as today.
- The Attack sheet's "Not your class's weapon" reads the same verdict (`classAllowsWeapon`), so the penalty and the block never disagree.
- `pack:check` notes a `bars` naming a class category no class carries, a class or a kindred no checked pack has.

**pp-12. Armour by option (format ⚑ 2: no new field; logic; the checker).**
- **Checked 5 Dec:** the setting reader already gives every entry its `byOption` for the campaign's choices and its patches in play, a class included, and the equip context reads the class from there. So the ticket starts with tests that prove a class's `byOption` and a `patches[]` entry on several classes reach the equip check's `armourAllowed`; it fixes only what a test shows. A class form's own `armourAllowed` still replaces the class's (eq-8).
- A supplement's class follows a setting's option through the cross-pack key (cl-1); this case's test waits for the creation loop.
- `pack:check` notes an `armourAllowed` under `byOption` (or a patch) that drops a type or the shields the base had ("narrows").

**pp-13. Minor spells (format ⚑ 3; logic; the steps as built).**
- The format: `spellcasting.known.listId` (the list the minor spells come from; default `spellcasting.listId`). A patch adds `spellcasting.known` to a class that lacks `spellcasting` through ZS-T1's third form (read by cl-3).
- A class whose `spellcasting` holds `known` and no `listId` or slots is a **caster of minor spells only**. The first spells plan already reads `known` standing alone (F45); it reads the list from `known.listId`. Creation's spells step offers its picks by `known.byLevel` as built for `known` (level-up's offer of the next count: Not checked, below; if it isn't built, the ticket says so in its `pr-text.md` and builds creation's only); the sheet shows them as known entries (G-49); it has no slots and no spell book of its own. Its `castingType`, when left out, is the list's `castingType` (some packs write one on a list; 07 gains the line), else `arcane`.
- Every reader that tests "is a caster" by `spellcasting` (the spell book, `blockedBy`, the casting status, gates by `castingType`) is checked against such a class in tests: none may offer slots, a spell book or a casting status.
- `pack:check` notes a `known` with no list to read from (no `known.listId`, no `spellcasting.listId`, or a list no pack has).

**pp-14. Bonuses counted (logic, the Breakdowns, the trait's entry; 64-A).**
- **Armour class.** The AC bonuses reader (`acBonusesOf`, the characters module's bonuses) adds each picked trait-list entry's `acBonus` (ZS-T8, the race shape), after the kindred's and the class's, named by the entry; a bonus with a `when` stays at times (`acBonusCounts`), a muted Breakdown row not added in (today's words: "Stone kin: +1 in the dark, counted at the table"). 64-A1 also draws an at-times line on the Armour class tile ("16 in the dark"): the line is built in this loop (pp-24, below); this piece gives it its number and its words.
- **Saves.** The one save counting (the characters module's save working) adds a picked trait's `saveBonus` beside the kindred's, by the 2026-11-25 rules. A player sees it in the Save tile's counted figure and its at-times line (pp-24, below).
- **Experience bonus and retainers' loyalty** (pp-23). 07 gains both fields as the packs carry them, on a kindred and on a trait-list entry: `xpBonus` (a whole percent) and `retainerLoyaltyBonus` (a whole number). `xpBonus` is added to the Experience bonus, as its own Breakdown row named by its source ("Stone kin: +10%" (the one percentage writer's form, C1)); 07's line that an XP bonus other than the prime requisite's is a `factor` hook is brought up to this. `retainerLoyaltyBonus` has no figure to count into until M9: its Counts line alone (Assumption 5). `pack:check` reads both as whole numbers, noting one that is not (technical, decided here; PP8a's, with its line in `pack-checker.md`).
- **Bonus hit points by level.** `grantsTempHp` is read by nothing today. The entry's Counts line reads `byLevel`'s row for the character's level ("Bonus hit points at your level (5): 2d4, until you rest"; 64-A6). Granting them is in this loop too (pp-28): its own piece, below.
- **The Counts line.** A trait's entry (the built entry panel in the book format) gains one labelled line, **Counts**, after what it does: one sentence a figure it counts, with where it shows ("+1 to armour class, in the dark only (shown on your Armour class tile)."). None when it counts nothing. The words beyond the lead are the voice guide's (◈). The chip's label is unchanged (`chipLabel`).

**pp-15. A short word, a light's rule (format ⚑ 4, ⚑ 5; 64-B).**
- `short` on a `saveBonus` entry, a `saveBonusByCon` entry and a `saveModifiers` entry: the save working carries it beside the condition's whole words; the tile's at-times line shows `short` and is heard and labelled with the whole words; the Breakdown and every other place say the whole words. The line itself is pp-24's (below); this piece gives it the short word.
- `pack:check` notes a `short` over 12 letters, and two entries with one `vs` and different shorts.
- The Light pop-up (the players' light fact sheet, PL8) adds, under the state, the labelled line "The rule" with the light type's `notes` as plain words with link marks; one line a light type the state names; none without notes. **Its foot stays as built** (the one act "Light", or none while lit): frame 64-B2's "Put out" and "Got it" were drawn from a description, not the built pop-up, and are not built to.

**pp-16. A condition that counts down (format ⚑ 6, ⚑ 7; logic, + Status, the ring, the toast; 64-C).**
- **Reading `duration`.** + Status (the GM's) reads a condition's `duration` with the effects reader (`readDuration`, the expedition module's effects; built, read by nothing until now). Read 5 Dec: it reads `{ value, unit }` and `{ formula, unit }` with `level` (a formula left with dice becomes a roll), and not `{ roll, unit }`, the unit `rest` or `spellLevel`: it gains those three. `{ value, unit }` and `{ formula, unit }` set the timer at once; `{ roll, unit }` asks for the roll (the dice named; the GM types it); words set no timer and show as the status's length. Units `round`, `turn`, `hour`, `day` on the clock (days move with travel and downtime); `{ "value": 1, "unit": "rest" }` sets the status's built "until rest" mark (it ends when its character's rest is applied, B6); `level` and `spellLevel` in a formula.
- **The ask** (64-C4). A formula with `level` or `spellLevel`: + Status asks for the one it needs ("Caster's level", "Spell's level") with the built figure stepper, filled from the last answer given for that condition in the campaign (Assumption 6), else 1. No spell or ability puts a status on today (03: a status comes from the GM), so the ask is the only road in this loop (pp-25); the caster's own road is on the roadmap (08, Later / maybe).
- **`duration` and `defaultRounds`.** Outside a fight `duration` wins; `defaultRounds` stays the fight's.
- **The ring.** A status with the "until rest" mark shows a full ring (the ring's "past the span: a full ring"), not the dashed track, which stays "no end" (Assumption 9). The time left reads "until you rest" (words the voice guide's). A secret length keeps "time hidden" for players.
- **The sheet** (64-C2): "2 of 4 days left. Ends after 4 days: the caster's level (4)." The figure it came from is kept on the status (pp-26).
- **The end** (64-C3). The database already ends a status whose timer ran out as the clock moves (status.timerEnd, the GM's log line; checked 5 Dec). Each device that shows the character (its player's, the GM's) gives one toast when such an end is new since its last read, as the light's burnout toast does: "<Status> ended for <character>." with no Undo; several in one move: "3 statuses ended: …". The ring goes at once. The ring's "ran out" state is then not shown for a timed condition.

**pp-17. A cap that asks first (format ⚑ 8, ⚑ 9; logic, a command, the pop-up; 64-D).**
- **The format.** A class ability may carry `cap: { count | byLevel, conditions: [condition ids] }` (ZS-F13); `byLevel` rows as the skills' shape, the row at the character's level.
- **The count.** Running statuses of those conditions whose caster is the character, on anyone; "oldest" is the earliest put on. A status today records how it was set (condition, typed, rest), not who caused it, so the status gains its caster (pp-26). + Status asks "Whose?" for a capped condition (the characters with the ability); the step has no frame and is approved from a picture of the real screen at sitting C (pp-27).
- **The ask** (64-D1, D3). When the new one would pass the cap, before anything changes, the Player tab's pop-up you act in (tfb-1: the centred card on a tablet, the sheet from the foot on a phone, its heading in the built book red) titled from the ability ("Which ward ends?"): a line saying the count and what goes on where; one full-width row a running effect, the oldest first and named so ("The oldest. 2 turns left"), each 44 px or more, 8 px apart; the foot's quiet line "Close this and nothing changes". Nothing picked first; no accent; no Got it. A row ends that effect and puts the new one on **in one request** (one log entry naming both; Undo of the request takes both back, as the log's own Undo does). ✕, Escape or a tap outside close it with nothing changed. **A named exception to hard rule 10** (09's `[ui]` line). In this loop the GM sees it, from + Status (Assumption 8), since a player puts no status on (pp-25); the GM's view of it is approved from a picture at sitting C (pp-27).
- **After the choice.** The new ring appears; the ended one goes from its wearer; the wearer's player and the GM get one toast, "<Effect> ended for <wearer>.", no Undo, by the same road as pp-16's end toast. The status sheet keeps "Yours: 2 of 2 running (on Ada, on Cole)." (64-D2).
- `pack:check` notes a `cap` naming a condition no checked pack has, a `cap` with neither `count` nor `byLevel`, and a count below 1.
- 11 G-270's proposed answer already says the caster is asked (updated at sitting A): no change.

**pp-24. The at-times line on the Save and Armour class tiles (ruled at sitting B; rows 3 and 4 of `docs/plans/dec-15-save-bonus.md`; ticket #632).**
- **What is built.** Rows 3 and 4 of the save bonus plan, as that plan writes them (its rows and its rulings 1, 5, 6, 7 and 12 hold, and it wins where this piece is shorter), on the Save tiles; and the same line on the Armour class tile. Rows 5 and 6 (the heading's line, the ⓘ) and the held row 8 stay out; row 7 (the save's sheet) is its own piece, pp-30 below.
- **Row 3, the Save tile.** The tile's figure is the counted number from the built save working (the plan's rows 1 and 2: built, read by no screen until now), with no caption and no signed number. Under it, one line a bonus that holds at times on this save: the number, a no-break space, "vs" and the condition (the pack's `short` where it has one, pp-15), at 12 px by the role token `--text-save-line`, the number in ink and the words muted. It wraps at its spaces, nothing cut; a word too wide breaks inside itself as a last resort (ruling 7); two conditions are a line each; two sources with one condition are one line (ruling 6). Five across holds. Heard with "against" for "vs" and the whole words. The sheet's head and its roll line take the counted figure in the same change. With no `rolls.save` the tiles are as built. The full sheet's page and the GM's view of it use the same piece and follow, approved from pictures (ruling 12).
- **The Armour class tile** (64-A1 to A4). The same part and the same one rule. Under the figure, one line a bonus with a `when` that the AC bonuses reader holds at times (`acBonusCounts`): the armour class with that bonus counted in, in the campaign's AC direction, a no-break space, then the bonus's `when` words ("16 in the dark"); no "vs". Heard "Armour class 15, 16 in the dark". Not drawn, and built by the plan's rules for a Save tile until a picture at sitting C says otherwise: two bonuses with different `when` words a line each; two sources with the same words one line, both counted in (as ruling 6). The tile lives in the Player tab's vitals, which the plan said no row edits: this piece edits it.
- **The Armour class tile's line: its look and its place** (pp-31). One look for both tiles: the number in ink and the words muted, as a Save tile's line, so the Armour class tile differs from 64-A1 to A4 (drawn all muted) by that one colour. The tile's built caption (what a score changes, "Nimbleness +1") stays where it is, and the at-times line stands under it, last. While the armour class is set by hand there is no at-times line: nothing is counted then, as for a save set by hand, and the caption says "set by hand" as built. All three are approved from a picture of the real tile at sitting C.
- **Row 4, the guards, now for two tiles.** 06's one named exception under 14 px is restated (pp-24): the at-times line of a Save tile **and of the Armour class tile**, nothing else. The token is defined once and used in exactly one rule, the at-times line's, which both tiles share (one named variant of the Stat tile's caption; never a second rule for the Armour class tile). The guard test holds the token to that rule; the layout checks' "nothing under 14 px" lets that one selector through by name, down to 12 px and no further; the 80 px check ("20 vs venom" is one line, or breaks "20 vs" / "venom", the number never alone) runs in WebKit and in Chromium, Chromium for that one spec file only (ruling 5: a browser download, no new package).
- **What page 64 shows of it.** 64-A1 to A4 (the Armour class tile's line), 64-B1 and B3 (`short`), 64-B1b (no short word: the whole words wrap), and the save tiles of the C and D frames. 64-A1 draws the Armour class line all muted, where page 42 and 64-B1 draw a Save tile's number in ink: the number in ink is built on both (pp-31).
- **The save's sheet beside it.** The sheet's head and its roll line take the counted figure here (row 3); its working rows are pp-30's, the next ticket (PPsheet). Between the two merging into the integration branch the sheet shows the counted figure over the built Modifiers words ("To the roll: +2 from Bog folk."), which reads as "add 2 more": the plan sent tile and sheet to `main` together, and here they reach it together in the spec's one pull request.
- No migration, no stored data, no new command. The plan's test characters (`saves`, `savesmessy`, `saveslow`, `savesstop`) come with it, and one for the Armour class tile (Bram, Stone kin: 15, "16 in the dark").

**pp-30. The save's sheet beside the counted tile (ruled 2026-12-05, ⚑ C-1; row 7 of `docs/plans/dec-15-save-bonus.md`; ticket PPsheet, after #632).**
- **What is built.** Row 7 of the save bonus plan, as that plan writes it (its row and its rulings 1, 6 and 11 hold, and it wins where this piece is shorter), to page 42's frames 42-26 (the second, fourth and fifth sheets) and 42-25 (the first and fifth sheets; its flagged sheets are the held row 8's), with 42-19 and 42-20 for the save's own line, the rows' words and messy data, as the plan says. Approved 2026-11-25.
- **The sheet.** Under the head, the save's own line in the pack's words (`saveCategories[].notes`; none where the pack has none). The roll line, then a second one a bonus at times on this save ("Vs venom: 11 or higher succeeds."). **Modifiers**, only when something changes the number: the class's number at this level, then a row a counted bonus, the bonus at the left in the book's sign ("+2 from Bog folk") and the number it gives at the right in bold. Then the quiet small-caps label **Only at times** over the rows that hold at times, each ending "→ N" (heard "gives N"). Two sources with one condition are one row naming both; a character with no class has no class row; a row the stop held back says "no lower than 1" (or "no higher than 20") under it; an at-times row past the hard end ends "→ 21".
- **With rows 5 and 6 out, three things differ from the plan** (each named here, none a ruling of its own). (1) The general rule stays on each save's sheet where it is built: row 6 is what moves it behind the ⓘ. 42-26's sheets (opened 5 Dec) draw the head, the save's own line, the roll lines, Modifiers, the source and "Got it", with no general rule; so the built sheet differs from them by that block, the one difference found, and the plan's "the sheet with nothing to count is as before, less the general rule" reads "as before", the rule included. (2) A bonus every save shares (`saveModifiers`) has no heading line to stand in (row 5's): it shows on each save's sheet among the Only at times rows, with its number, where the built sheet shows it today, and on no tile; the plan's test "the same number is on the tile's line or in the heading's line" holds for the tile's line only. (3) Of 06's inventory, the Breakdown sheet's line comes with this ticket; the lines rows 5 and 6 would bring (the Save row's shared line, the Roll row's ⓘ) do not.
- **A picked trait's bonus, and `short`.** The rows come from the one save working, so a picked trait's `saveBonus` (pp-14) is a row named by the trait once PP8a has merged, and a condition with `short` (pp-15) is written in its whole words on the sheet, never the short word. Neither blocks this piece.
- The full sheet's page and the GM's view of it use the same piece and follow, approved from pictures (ruling 12). `saveModifierLines` gives way to the working for a save with `rolls.save` and is kept for one without. No migration, no stored data, no new command.

**pp-28. Granting a trait's bonus hit points (ruled at sitting B; how it is kept, pp-32, and what is seen of it, pp-33, ruled 2026-12-05; tickets PPhp1 and PPhp2).**
- **What is built today** (read 5 Dec). Nothing. 03, 04, 05 and 06 rule bonus hit points (2026-10-29: a character carries an amount, its source and an optional end; damage takes them first; a separate band after the HP bar; "Add bonus HP…" in the character's ⋯, the player's for their own and the GM's for anyone, logged with Undo) for M6, whose fights are not built (04's "built in M6" names the milestone; the last gate tagged is M5). So the code has no stored bonus hit points, no command, no band on the HP bar and no split. `grantsTempHp` is checked by `pack:check` and read by nothing. Sitting B's "grant them now" was answered against a line of this spec that said the by-hand part was built; it was not.
- **Parts the grant can use.** Built: the trait's entry panel, the figure stepper, the rest that ends an until-rest status (B6), the HP box and its command (`character.setHp`), the log's Undo. This loop's own, built before it: the Counts line (PP8b) and the ask for a rolled length (pp-16, PP10a).
- **How it works** (the lean Francis ruled: ⚑ C-3 "A", ⚑ C-4 "A"; the last column names the ticket):

| | What is built | Ticket |
|---|---|---|
| When it is offered | On the trait's entry (opened from its chip), after the Counts line: one plain block, "Take bonus hit points". At any time: `grantsTempHp` says how many and how long, never how often, so the table says when, not the app. Never offered by itself at a rest or at an expedition's start. **Francis confirms "at any time" on page 66** | PPhp2, to page 66 |
| Who | The character's player, and the GM for anyone (03's ruled row for "Add bonus HP…"), exactly as `character.setHp` allows | PPhp1 (the command and its permission cases); PPhp2 (where the GM takes them, to page 66) |
| Who rolls | The dice are named from `byLevel`'s row for the character's level, else `dice` ("Roll 2d4"); whoever takes them types the roll with the figure stepper, as a rolled length is asked (pp-16). A `formula` is worked out, not asked | PPhp2, to page 66 |
| How they show | 05's and 06's ruled look: a separate band after the HP bar, with 06's ruled words ("+4 bonus"); public like HP | PPhp2, to page 66 (the band is not built, and its one drawing, page 14's states frame, was never approved) |
| Damage | Taken from the bonus hit points first, the rest from hit points (05); the split's words are 06's ("3 from bonus HP, 2 from HP": a comma, no middle dot, Francis 6 Dec, page 66 finding 1) | PPhp1 (the split and the one write); PPhp2 (the HP box's taps and the words, to page 66) |
| Taken again | The new roll replaces what is left; never added (04 holds one). **Francis confirmed it on page 66 (2026-12-06)**; PPhp1 builds it so, on 04's word, and another answer there is a small change to the command, not a new store | PPhp1 |
| How they end | "until rest": at the character's next rest applied, the rest that ends an until-rest status (B6). A length on the clock: by the clock. At 0: gone. The band goes quietly, with no toast; the log keeps the line of their taking | PPhp1 |
| Undo | Taking them is one logged event with Undo; Undo puts back what was there before | PPhp1 |

- **Not in this piece, whatever is ruled:** "Add bonus HP…" by hand in ⋯ (M6), bonus hit points from a spell, an item or a class ability (M7), the fight's damage pad and its split (M6). A trait's `grantsTempHp` only (a kindred's trait or a picked trait-list entry).

**pp-32. Bonus hit points kept and taken first (ruled 2026-12-05, ⚑ C-3; ticket PPhp1; data and logic only).**
- **The migration**, `pp_bonus_hit_points` (the loop's third; add-only: nothing dropped, nothing renamed, no stored row changed). On `public.actors`, where `hp_current` is, a character's bonus hit points as 04 rules them: the amount (a whole number above 0, empty when there are none; never on a monster), the source (what granted them: the trait's id and name, so the band and the log can name it), an until-rest mark, and the optional end on the campaign clock. Proposed names: `bonus_hp`, `bonus_hp_source`, `bonus_hp_until_rest`, `bonus_hp_ends_at`; the builder may choose others and says so in its `pr-text.md`. Who may change them is who may change `hp_current`, by the same rule, in the database and tested there; they are read as `hp_current` is read (04's "public like HP", as HP is today). `private.apply_rest_flow` is replaced from its newest copy (20261103120000, g6c) with one step more: where a rest ends a character's until-rest statuses, it ends that character's until-rest bonus hit points. One new `logged_commands` row, `('character.grantBonusHp', 'simple', false)`. No `undoable_makings` row and no change to Undo: a grant changes the character's row, `actors` is already among `public.undoable_tables` (20261023120000), and Undo puts a changed row back whole, new columns included, as it does for an HP change.
- **The command**, `character.grantBonusHp` (the characters module, beside `character.setHp`). Input: the character, the amount (a whole number, 1 or more), the source, and how they end (until rest, an end on the clock, or neither). Allowed exactly as `character.setHp` is: an approved character still in play, by its owner or the GM. It replaces what is left (amount, source and end together) in one logged event at the simple level; its Undo puts back what was there before, the earlier amount with its source and end, or none. It is named for what it does, not for traits, so M6's "Add bonus HP…" by hand and M7's spells call it later with another source; in this loop only a trait's grant is offered.
- **Its permission cases** (`permissionCases`): a player grants their own character bonus hit points (allowed); the GM grants a player's character bonus hit points (allowed); a player cannot grant another player's character any; an outsider cannot.
- **Damage.** `character.setHp` writes a figure, not a blow, so the split is worked out before the write, by one pure function: damage of N against bonus B and hit points H gives what is left of each, the bonus losing first and the rest coming off hit points; healing never refills the bonus. `character.setHp` gains an optional input, the bonus hit points left, and writes both figures in the one change, so one log line and one Undo put both back. A bonus brought to 0 is stored as none. Which taps count as damage (the HP box's −, a typed figure) is wired in PPhp2, to page 66.
- **How they end.** At the rest, as above. By the clock: gone once the campaign clock passes their end; whether that is applied with the statuses' timed ends (`private.end_statuses`) or at the read is the builder's, said in its `pr-text.md`; either way nobody sees them after the end and no later write brings them back. **Built at the read** (`src/modules/characters/hp.ts:93`, `bonusHpNow`: none once the clock has reached `bonus_hp_ends_at`; kept while no clock is read), and ruled so (⚑ #636, A, Francis, 6 Dec): **except Set time… backwards**: a bonus that ended on the clock is back when the clock is set to before its end, because nothing was written when it ended. At 0. No toast for any of the three; the log keeps the line of their taking, and the rest's own line.
- **Nothing a person sees.** No screen calls the command until PPhp2, so this piece is reached by its tests only (the command, the database, the split).
- **What it costs later** (said to Francis with ⚑ C-3). M6's first step (08) moves HP into its own table, read by everyone only when Show each other's HP is Yes. Bonus hit points kept now sit where HP is today, move with it then, and 04's "public like HP" follows that rule when it comes.

**pp-33. What a person sees of the grant: page 66 first (ruled 2026-12-05, ⚑ C-4; ticket PPhp2, #637).**
- **Page 66 is approved (2026-12-06)**: frames 66-A1 to 66-E2 (`december/66-a-traits-bonus-hit-points.html`); Francis the tablet and PC frames ("66 approved", no critique finding picked, so none applied), Claude the phone frames after `impeccable audit`, no fix. It draws, on a tablet (1180 × 820) and at 375, light and dark, the PC where it differs: the trait's entry with its button ("Take bonus hit points") after the Counts line; the ask for the roll (the dice named, the figure stepper); the HP box with its band at 0 (no band: the box as built), 4 and 999; the split, damage taking the bonus first.
- **It starts from 06's ruled words**: the band "+{N} bonus", the split "{N} from bonus HP, {N} from HP" (a comma: Francis, 6 Dec, overruling the middle dot of 06's first wording; `noMiddleDot.test.tsx` stays). A change of words is Francis's to make on the page.
- **Francis confirmed two things on it** (with the page's approval, 2026-12-06): (1) they are taken at any time from the trait's entry (the table says when, not the app); (2) a new roll replaces what is left.
- **Also shown on it, for his approval with the frames** (the designer's readings, R1 to R8 on the page; taken as drawn with its approval, 2026-12-06): the HP box's − taps are damage and take the bonus first; a figure typed on the keypad sets hit points and leaves the bonus as it is; the GM takes them for a character from the trait's entry on the GM's view of that character's sheet; the others see the band wherever they see the HP bar.
- **Before it goes to him**: the designer's self-review and `impeccable critique`, its findings beside the drawing; the band told from the bar by its words and its place, never by colour alone (a greyscale strip and the measured contrast, both modes). Francis approves the tablet frames, and the PC's where it differs; Claude the phone frames, after `impeccable audit`.
- **What PPhp2 builds then**: the button on the entry of a trait with `grantsTempHp` (none on one without), the ask, the band (a named variant of the HP bar in 06's inventory, never a second bar), the HP box's taps wired to pp-32's split, and the split's words, on the Player tab, the full sheet and wherever the HP bar shows. Its ticket names the page, its frames and the approval date (2026-12-06).

**Commands, migrations, permissions.** Three migrations, each named in its ticket: **pp-3's** (the face, the tell, the shop's answer, the seen stamp, and the clean-up of lines and log lines made before the fix, pp-21: stored rows change, so Francis's explicit OK on the plain-words list comes before the push), and **pp-16/pp-17's** (pp-26: add-only, a status's caster and the figure its length came from, and the add command ending one status and adding another in one request; nothing dropped or renamed), and **pp-32's** (`pp_bonus_hit_points`: add-only, a character's bonus hit points on `public.actors`, the rest ending them, one `logged_commands` row; nothing dropped or renamed, no stored row changed). As read on 5 Dec the three change no table and no function in common (pp-3's: the face, the tell, the shop's answer, the lines and their log lines; pp-26's: the statuses and `add_status`; pp-32's: `public.actors`, `private.apply_rest_flow`, one `logged_commands` row), so no order is forced between them beyond one TEST turn at a time; each builder checks that against the integration branch's tip; should pp-26's migration replace `private.apply_rest_flow` too (it calls `add_status`), the later of the two starts from the earlier's copy. One new command, `character.grantBonusHp` (pp-32), with its four permission cases and its `logged_commands` row; `character.setHp` gains its optional bonus hit points left. The add command (`status.add`, the GM's) gains its optional caster and an optional status to end, with `permissionCases` rows for the new inputs (a player still adds none). Anything else (a new command, a new table, a migration that drops or renames) is a scope check. No new dependency.

**Docs, in the same pull request** (the rulings left 05, 06 and 07 to the spec): 05 (Items: what an unidentified item hides, value added, and the GM's sheet showing it, pp-29; Save bonuses in the number: the tile's part built, the Armour class tile's line; Statuses: switched-off conditions, timed lengths, the end toast, the cap asked first; Equipping: gear, the base, bars, the merged class; Weapon rules; Armour class by level and the counted bonuses; the Experience bonus; Magic: minor spells only); 06 (Traits section: the Counts line, no word on the chip; Breakdown: the source rows and "Unarmoured, <class> level N"; Type and its table: the one exception under 14 px restated for a Save tile and the Armour class tile, pp-24; Save row and Stat: the at-times line built, its variant named for both tiles, the Code column; the gallery tests' line; Save row: `short` heard with the whole words; the Light pop-up's "The rule"; Status ring: a rest's full ring, the end toast, the several-ended toast; Player tab pop-ups: "Which ward ends?" and rule 10's exception; + Status: the length's ask and "Whose?"; the inventory's Code column); 07 (`weaponRules` `bars`; `armourAllowed` by option, an example; `spellcasting.known.listId`, a minor-only caster, a list's `castingType`; ZS-T8 and ZS-T11 read; `saveBonus.short`; `lightTypes[].notes` read by the Light pop-up; AS-T1 read, unit `rest`, `level` and `spellLevel` for conditions; a class ability's `cap`; `tableRef` in spells and abilities read; item notes' links; eq-1 and eq-7 through the base; of-8's line for a weapon with no damage; G-61's `armourClass` read; `xpBonus` and `retainerLoyaltyBonus` on a kindred and a trait entry, with the `factor` hook's line brought up to them, pp-23; what a weapon category is, pp-22); `pack-checker.md` (the notes of pp-11, pp-12, pp-13, pp-15, pp-17, and pp-23's two fields); 04 (a status's caster and its length's figure, pp-26); 03 (the add command's caster and end, still the GM's); 11 (G-61, G-85, G-222, G-223, G-270, G-276, G-278, G-289 built; a row for pp-13's minor-only caster if none covers it); 10 (G-222's line out); `docs/testing.md` (the manual checks for the end toast and the ask; the Chromium download's first-time line, pp-24). With PPsheet: 05 (Save bonuses in the number: the sheet's part built, the general rule still on it), 06 (Breakdown sheet: the working-rows variant, "Only at times", the "→" figure, the Code column). With PPhp1: 03 (a row for taking a trait's bonus hit points, the player's own and the GM's for anyone, logged with Undo; "Add bonus HP…" by hand stays M6's), 04 (`bonusHp`: its until-rest mark; kept from this loop for a trait's, the rest still M6's and M7's), 05 (Bonus HP: a trait's kept, lost first, replaced by a new roll, ended by a rest), 07 (Temporary HP and ZS-T11: read for a trait from this loop, the rest from M7), 08 (M6's first step: bonus hit points move with HP into its table), 11 (G-278 built; G-23's and G-243's lines brought up to it). With PPhp2, once page 66 is approved: 05 (what a person sees of it), 06 (the HP bar's band built, the Bonus HP words, the Traits section's button, the ask among the Player tab's pop-ups, the Code column).

**Scope checks for the builder** (stop and ask):
- Anything on page 64 built differently, or anything visible not drawn there, not named here and not in pp-20's list for sitting C.
- The Light pop-up's foot changed (64-B2's "Put out").
- A migration beyond the three named; any change to stored rows beyond pp-21's clean-up (`value` off unidentified lines and their log lines); a new command beyond pp-32's `character.grantBonusHp`, a new table, or a permission case beyond those named.
- A player putting a status on, or a spell or ability putting one on (pp-25: the roadmap's).
- Any reading of a weapon category other than pp-22's (an id holding "weapon").
- A Save row, save's sheet or Armour class tile change beyond pp-24's and pp-30's (rows 3, 4 and 7): the heading's line, the ⓘ, the general rule moved off a save's sheet, a second use of the 12 px token; an Armour class tile built otherwise than pp-31 says (its caption moved or dropped, an at-times line while it is set by hand).
- Bonus hit points: anything a person sees of them (the button, the ask, the band, the split's words) before page 66 is approved (pp-33); a grant the app offers by itself at a rest or an expedition's start; "Add bonus HP…" by hand, or a spell's, an item's or a class ability's bonus hit points (M6, M7); HP moved into its own table (M6).
- A field beyond those ruled (`bars`, `known.listId`, `short`, `cap`, the unit `rest`, `level` and `spellLevel`, `xpBonus`, `retainerLoyaltyBonus`).
- A value hidden by a screen rather than the database.

**Rulings made in the build, 6 Dec (sitting C; lc-3).** Francis ruled these on the built loop; each keeps the build as it is unless it says a ticket follows. Their `09` lines are in `docs/09-new/docs-sync-player-pack.md` (folded into 09).

| Ticket | Rule | Code |
|---|---|---|
| #636 | A bonus that ended on the clock is back if Set time… sets the clock to before its end: the end is read, never written | `src/modules/characters/hp.ts:93` |
| #637 ⚑1 | A clock-ended bonus's band shows no time left. **Follow-up ticket after the merge, with a small mockup first** ("Bark hide, 6 turns left") | none yet |
| #637 ⚑2 | A burst of − then + that took bonus hit points keeps the words as built | `src/modules/characters/hp.ts` (`splitWords`) |
| #637 ⚑3 | The end card of a take shows no "+N bonus". **Follow-up ticket after the merge, with a small mockup first** | none yet |
| #637 ⚑4 | **Two grants the app cannot read.** A grant worked from the level (a formula such as `level/2`) has no Take button, though the Counts line says it; a grant that lasts "until dawn" (a length it cannot read) has no end it can keep | `src/app/BonusHpTake.tsx:39` (`takeableAt`); `src/app/bonusHpHeld.ts:47` (`bonusEndOf`) |
| #626 ⚑1 | A trait entry picked twice counts once: one reader gives each entry once, as its powers are | `src/modules/characters/traitLists.ts:628` (`pickedTraitEntries`) |
| #625 | A caster of minor spells only is left out of the Casters-on-watch line and the last-watch rule. **Small fix ticket after the merge**; built as before until then | none yet |
| #624 | The kindred bar (`bars.races`) is not read by the Attack sheet: it checks the class's bar only (the equip check reads both) | `src/modules/inventory/equipWarnings.ts:320` (`weaponBar(weaponRules, cls, null, item)`) |
| #631 | "Whose?" offers player characters only, not hirelings (the hirelings' names are read only to say "on whom") | `src/app/Statuses.tsx:93-98` (`casters`, `names`) |
| #691 ⚑1 | Every trait list makes a Picked group in Traits, as built | `src/app/CharacterSheet.tsx:2244-2250` |
| #623 | A `tableRef` in a creation entry is drawn as the table: added to #706 (CEF3); the line is in `specs/creation-entry-format.md` | `specs/creation-entry-format.md` |

**Rulings made earlier in the build** (Francis, 5 and 6 Dec; their lines are in 09; each is built, and 05 and 06 carry the ones a person sees):

| Ticket | Rule |
|---|---|
| #619 pp-21 ⚑1 to ⚑9 | The value kept for the GM alone in `inventory_line_secrets.value`; shop asks made before the fix lose the price unless waiting or bought, a left ask loses its answer's price on the request row; the GM's Price… keeps the pack's price line from the GM's own copy; creation's shop leaves out a thing that starts unidentified; a left ask's card drops an empty "In stock" line |
| #627 ⚑2, ⚑3 | A kindred's own bonuses have their Counts line on the kindred's entry (Kindred in Details); a picked entry's Counts line follows its words in the order lead, From, Rules, Counts |
| #629 ⚑1 | Push on's rest condition draws the full ring and "until you rest", as an until-rest status does; the dashed track stays "no end" |
| #629 (ls-1) | On a landscape tablet the head keeps bare rings; the time under a ring shows on a phone and an upright tablet only (departs from 64-C1; Francis, 6 Dec, "C") |
| #631 ⚑1, ⚑2 | "Whose?" ends with "No one's (not counted)"; with a caster picked, the length's ask starts "Caster's level" at that caster's level |
| #621 ⚑1 | Gear (an item in no weapon category) never carries the Attack sheet's "Not your class's weapon" row |
| #637 | The split's words take a comma, "3 from bonus HP, 2 from HP" (the pp-28 and pp-33 lines above) |

## Testing Decisions

A good test checks what a player or GM sees and what a tap does: what a player's device receives, whether the torch goes in hand, what the Breakdown's rows say, which conditions + Status offers, what the toast and the pop-up say, what the checker prints. Never internal shapes. Each test's purpose is written first as a plain sentence. Every setting, class, kindred, item, condition, spell, table and light is invented.

**Seam 1: the database** (`npm run test:db`, the test project only, one turn at a time; prior art: the k22 unidentified face and tell tests, the shop's ask tests, the M3 hidden-data clean-up tests, the status tests).
- An item that starts unidentified, made into a line: the player's read of the line has no `value`; the GM's read of the entry has it. A player's read of the setting returns the face without `value`; the GM's returns the entry whole.
- The tell: telling the name brings the value; "everything" brings it; the Undo of the tell takes it away; a player reads none of it while undone.
- The shop: a player's ask for an item that starts unidentified gets no price at once and waits; a plain item's ask is answered as today.
- The log: a player's read of the events of a new unidentified line carries no `value`; and a line and its log lines made before the fix carry none after the migration, while the GM still reads the value (from the entry; from the line's GM-only part where the entry is gone) (pp-21).
- A patch that changes such an item's `value` is not read by a player (library, plain read, log, a pack update's line); a patch on a plain item's value is.
- The seen stamp moves for a campaign with such an item and not for one without.
- A plain item: its value reaches players as today.
- The status changes (pp-26): the GM adds a capped status with its caster; a player cannot set a caster or add a status; the add that ends one and adds another is one request, and its Undo takes both back; a timed end still ends by the clock.
- Bonus hit points (pp-32): the character's owner and the GM write them and nobody else can; a monster holds none; a rest ends a character's until-rest bonus hit points and leaves those with an end on the clock; the grant is logged and its Undo puts back what was there before; HP lowered with the bonus left is one event, and its Undo puts both figures back.

**Seam 2: the Player tab and the Pack tab rendered over the setting reader** (prior art: the equip-warning and At hand tests, the weapon damage tests, the AC and bonuses tests, the save working tests, the first spells tests, the statuses and status rings tests, the light section tests, the rule text tests; `pack:check`'s own tests for its notes).
- pp-3's screens: an unidentified line's item sheet shows no value to its player; the GM's shows the entry's value among its GM lines (pp-29); the player's sell request card carries no suggested price.
- pp-4: a condition whose option is off is in none of + Status, the status list, At hand's "inflicts"; a status already on stays, with its symbol, tone and effect words.
- pp-5, pp-6: a torch with a weapon block goes in hand for a class whose list lacks it; an item in a category whose id holds "weapon" is checked against the list, and gear with weapon tags alone is not (pp-22); its attack line shows; a magic twin passes where its base passes and is refused where the kindred's limit refuses the base; a weapon rule for the base's category reaches the twin; the item's own tag is added.
- pp-7: a net shows no die with the every-weapon rule on; a sword shows the rule's die.
- pp-8: an unarmoured Lantern Warden at level 5 reads its class figure, the Breakdown "Unarmoured, Lantern Warden level 5", the shield and the kindred's bonus added; with armour worn, the armour's figure.
- pp-9, pp-10: a spell's notes with a `tableRef` draw the table; a GM-only table draws nothing for a player; an item's notes draw their link.
- pp-11: a bar refuses a weapon a class's own list names; `exceptClasses` is out of the bar; the pop-up names the rule and note; the Attack sheet's penalty agrees.
- pp-12: a class `byOption` and a patch widen `armourAllowed` while the option is on; armour worn when it goes off shows disallowed; the cross-pack case once cl-1 is on `main`.
- pp-13: a class given `known` by a patch (cl-3) is offered its minor picks at creation and the next at level-up from `known.listId`, has no slots, no spell book and no casting status.
- pp-14: a trait's `acBonus` counts with its row; a `when` bonus shows at times only; a kindred's `xpBonus` adds to the Experience bonus with its own row, and `retainerLoyaltyBonus` is in the Counts line (pp-23); the trait's entry shows its Counts line, none when it counts nothing; the chip's label is unchanged.
- pp-15: the save working carries `short` and the whole words; the Light pop-up shows "The rule" from `notes`, none without.
- pp-24: a Save tile shows the counted figure and, under it, its at-times line with the number first; with `short` the line shows the short word and the tile is heard with the whole words; two conditions are two lines, two sources with one condition one line; no tile carries a signed number; with no `rolls.save` the tiles are as built. The Armour class tile shows "16 in the dark" under 15 for a `when` bonus, none for a character without one, and is heard with it; the line's number is in ink as a Save tile's, it stands under the tile's caption, and there is none while the armour class is set by hand (pp-31). The guard test: the token is defined once and used in exactly one rule, and the check that finds a second use is shown to catch one.
- pp-16: + Status sets a timer from `{ value }`, from a formula with the asked level (filled from the last answer), asks for a roll, sets none for words; `rest` gives the "until rest" mark and a full ring; an end by the clock gives one toast to the player's and the GM's views, several give one; no Undo.
- pp-17: at the cap the pop-up shows, oldest first; a row ends that one and adds the new one; closing it adds nothing; the toast reaches the wearer's view; the sheet says "2 of 2 running".
- `pack:check`: each new note (pp-11, pp-12, pp-13, pp-15, pp-17; an `xpBonus` or a `retainerLoyaltyBonus` that is not a whole number, pp-23) on an invented pack, and none on a clean one.
- pp-30: a save's sheet opens with the pack's line for this save and writes none of its own; the last counted row's number is the head's; each at-times row ends with the number to roll then, the number on the tile's line; a bonus every save shares is among them, never without its number; the class's row shows only when something changes the number, and never for a character with no class; two sources on one condition are one row with one number, the tile's; a held row says so, and the row that lands on the face says nothing; the sheet with nothing to count is as built, the general rule still on it; a screen reader hears "gives 11", not an arrow.
- pp-32 (PPhp1): `character.grantBonusHp`'s four permission cases (the player's own and the GM's allowed; another player's and an outsider's not); a second grant replaces what is left; the split takes the bonus first and the rest from hit points; healing never refills the bonus; a bonus at 0 is none; bonus hit points past their end on the clock count as none, wherever the builder applies the end; one Undo puts back both figures.
- pp-33 (PPhp2): written with the ticket, to page 66 (approved 2026-12-06) (the button on a trait with `grantsTempHp` and none on one without, the ask naming the dice for the character's level, the band's words, the split's words, the GM taking them for anyone; seams 2 and 3).

**Seam 3: the real-browser layout suite** (`tests/layout/`; prior art: the Player screen's, the status rings', the Light section's and the traits' layout checks).
- At 1180 × 820 and 375, light and dark: 64-A1, A2, A3, A5, A6; 64-B1, B1b, B2, B3, B4; 64-C1, C2, C3, C4, C5, C6, C7; 64-D1, D2, D3. The PC frame 64-A4 at 1440. Every target 44 px and 8 px apart (D1's rows, C4's stepper); nothing overflows with the 48-letter trait name, the 37-letter character name in D1's rows, three rings at 375, 0 and 999. Playwright at most `--workers=2`. The Armour class and Save tiles are checked **with** their at-times lines (pp-24): 64-A1 to A4's "16 in the dark", 64-B1 and B3's short words on one line ("13 vs smoke" on two at 375, the ruled break), 64-B1b's whole words wrapping, five tiles across at 375, tiles in a row one height. The plan's row 4 checks come with them, in their own spec file: nothing under 14 px but that one selector, never under 12; at an 80 px tile "20 vs venom" is one line or breaks after "vs", in WebKit and in Chromium (Chromium runs that one file only). The line's number and its words are 4.5 to 1 or better on the tile, light and dark. PPsheet's own spec file (the plan's `tests/layout/saveBonusSheet.spec.ts`): the sheets of 42-26 and 42-25 at 375, 1024 and 1180, light and dark, with the plan's messy data. Page 66's frames at 1180 × 820 and 375, light and dark, once approved (PPhp2). Gallery pictures expected to change are listed per ticket.

## Out of Scope

- **The parking lot** (pp-18): 39, three ways to cast (G-259), and 48, a spell and an item changing each other's figures (G-271): their own loops. 40, a form that changes the sheet (G-262): its own loop. 37, 38, 41, 44, 45 (G-260, G-261, ZS-F9, G-269, G-283): the phased plan after all packs are in. 42, XP fields unread (G-244, G-36, G-37): an XP loop. 43, the character file (G-245): its own loop. 16, 17, 19, 21, 22 (G-275, G-279, G-280, G-246, G-264): a later gear loop. 20, setting items with no slot figure: the Pack Creator.
- **The fixes loop after this one** (pp-19): items 3, 6, 7, 71 and 59.
- **The caster's own road** (pp-25): a spell or an ability that puts a status on by itself, and a player putting a capped or timed effect on from their own Player tab. On the roadmap: `docs/08-roadmap.md`, Later / maybe.
- Bonus hit points from a spell, an item or a class ability (M7), "Add bonus HP…" by hand, the fight's damage pad and HP in its own table (M6). A trait's are granted in this loop (pp-28, pp-32, pp-33).
- The save bonus plan's rows 5 and 6 (the heading's line, the ⓘ) and its held row 8 (pp-24). Row 7, the save's sheet, is in (pp-30).
- A rest other than a night's as a condition's length (◈, until a pack needs it).
- The pack's own work: writing `short`, `bars`, `cap`, `known.listId` and `duration` into the packs (the pack sessions).

## Further Notes

**Tickets (filed 2026-12-05, before sitting B; parent #617; approved by Francis at sitting B, "Approved", as the list of 11 before PP8 and PP10 were split), in order.** The filed issues' own text still says "per ⚑ B-x" where this spec now names a ruling, and #632's says "as ⚑ C-2 rules" and that row 7 stays out: the driver brings them up to it. Three more come from the ⚑ C rulings, to file (PPsheet, PPhp1, PPhp2): the driver puts their numbers in.
- #619 PP1 the value kept from players: the migration (face, tell, shop's answer, seen stamp, and the clean-up of lines and log lines made before the fix, pp-21, pushed only after Francis's OK on its plain-words list), the GM's sheet showing the entry's value (pp-29), and the screens' checks (pp-3; seams 1 and 2). Its migration is named in the ticket. Alone.
- #620 PP2 conditions switched off, and no die for no damage (pp-4, pp-7; seam 2).
- #621 PP3 gear and twins in the equip check (pp-5, pp-6; a weapon category is an id holding "weapon", pp-22; seam 2).
- #622 PP4 armour class by level (pp-8; 64-A2; seams 2 and 3).
- #623 PP5 a table where the notes name it, links in an item's notes (pp-9, pp-10; seam 2).
- #624 PP6 `bars`, armour by option, their checker notes (pp-11, pp-12; seam 2). Blocked by #621 (a bar reaches a twin through its base); pp-12's cross-pack case after the creation loop's cl-1.
- #625 PP7 minor spells only (pp-13; seam 2). Blocked by #607 (the creation loop's patches into another pack's lists, cl-3) and by the creation loop's pull request #615 reaching `main`.
- #632 PPat the at-times line on the Save and Armour class tiles (pp-24: rows 3 and 4 of `dec-15-save-bonus`; the line itself to page 42's frames 42-29, 42-28's third picture and 42-25's stopped tiles, approved 2026-11-25, and on the Armour class tile as 64-A1 to A4 draw it, approved 2026-12-05; seams 2 and 3). Blocked by nothing; it owns the tiles' part of the layout checks (64-A1 to A4's line, 64-B1b, the guards). #626, #628 and PPsheet are blocked by it. On the Armour class tile: the number in ink, the line under the built caption, none while set by hand, each from a picture at sitting C (pp-31).
- **PPsheet** (to file) the save's sheet beside the counted tile (pp-30: row 7 of `dec-15-save-bonus`; seams 2 and 3, with its own layout spec file). Blocked by #632 (the counted tile and head, and the same files). Mockup: page 42 (`december/42-save-bonuses-in-the-number.html`), frames 42-26 and 42-25, with 42-19 and 42-20 for the words, approved 2026-11-25; the general rule still on the sheet is the named difference from the frames (pp-30).
- #626 PP8a bonuses counted in the figures (pp-14 less the Counts line, with `xpBonus` and its Breakdown row, pp-23; 64-A1, A2, A4, A5; seams 2 and 3; `pack:check` reading the two fields, with its line in `pack-checker.md` and its test). Blocked by #632 (it gives the Armour class tile's line its number and words).
- #627 PP8b the trait's Counts line (pp-14's Counts line, `retainerLoyaltyBonus` and the bonus hit points' row in it; 64-A3, A6; seams 2 and 3). Blocked by #626.
- **PPhp1** (to file) bonus hit points kept and taken first: the migration, the command, damage, rest (pp-32; seams 1 and 2). Its migration is `pp_bonus_hit_points` (add-only: a character's bonus hit points on `public.actors`, `private.apply_rest_flow` replaced so a rest ends them, the `logged_commands` row `('character.grantBonusHp', 'simple', false)`); its command `character.grantBonusHp`, with four permission cases (the player's own and the GM's allowed; another player's and an outsider's not); `character.setHp`'s optional bonus left, and the split. Blocked by nothing: it shares no file with #627 and waits for no screen; its migration takes its TEST turn apart from #619's and #629's. Mockup: none, data and logic only.
- **PPhp2** (#637; page 66 approved 2026-12-06) taking a trait's bonus hit points: the button, the ask, the band, the split (pp-33; seams 2 and 3). Blocked by PPhp1, by #627 (the entry's Counts line, and its reading of the row for the character's level), by #629 (the roll's ask, so the app asks for a roll one way) Mockup: page 66, frames 66-A1 to 66-E2 (`december/66-a-traits-bonus-hit-points.html`), approved 2026-12-06 (Francis the tablet and PC frames, Claude the phone frames).
- #628 PP9 a light's rule, and `short` in the save working and the checker (pp-15; 64-B; seams 2 and 3). Blocked by #632 (it gives the Save tile's line its short word, and owns 64-B1's and B3's checks).
- #629 PP10a a condition's length read by + Status, and its ring (pp-16 less the end; 64-C1, C2, C4, C5, C7; seams 1, 2 and 3; the status migration's length part, pp-26; the ask for a rolled length from a picture at sitting C, pp-27).
- #630 PP10b the toast when a condition ends on its own (pp-16's end; 64-C3, C6; seams 2 and 3). Blocked by #629.
- #631 PP11 the cap that asks first (pp-17; 64-D; seams 1, 2 and 3; the status migration's caster and the add command's end, pp-26; the GM only, pp-25; "Whose?" and the GM's view of the pop-up from pictures at sitting C, pp-27). Blocked by #629 and #630.

PP8 and PP10 were each split in two by the scout's count of 5 Dec (over 15 files each), as this spec said they would be. PP1 and PP11 may pass 15 files with their tests (the scout's estimate): each builder says so in its `pr-text.md` rather than stopping. The docs lines go with each ticket's own piece.

**⚑ of sitting B: all ruled, 2026-12-05** (Francis's words quoted; the rulings are pp-21 to pp-29, their 09 lines in `docs/09-new/spec-player-pack-loop.md`). He also agreed the seams ("Agree") and approved the tickets ("Approved", the list of 11 before the split of PP8 and PP10).
- **B-1 · Lines and log lines made before the fix (pp-3). Ruled A: "A" (pp-21).** Lines already made from an unidentified item hold its value, and so do their log lines. They are cleaned, as M3 did (2026-10-22): PP1's migration takes `value` off the stored face of every unidentified line and off its log lines' snapshots, the value staying where the GM reads it (the entry; for a line whose entry is gone, the line's GM-only part). k22 ⚑ 3 (lines in play stay as they are) gives way for `value` on an unidentified line only. Stored rows change: his explicit OK on the plain-words list still comes before the push. Not taken: fix forward only.
- **B-2 · What counts as a weapon category (pp-5). Ruled A: "A" (pp-22).** A category whose id holds the word "weapon" (`weapon`, `weapons`, `magic-weapon`) is a weapon category, read from the id as ammunition's is (#552); weapon tags alone never make gear a weapon. No new field. Not taken: `weapon: true` on `itemCategories`.
- **B-3 · The kindred's experience bonus and retainers' loyalty (pp-14). Ruled A: "A" (pp-23).** Both go into 07 as the packs carry them, on a kindred and a trait entry: `xpBonus` (a whole percent) is added to the Experience bonus with its own Breakdown row named by its source; `retainerLoyaltyBonus` (a whole number) is in the Counts line until M9. Not taken: the Counts line only for both.
- **B-4 · The at-times line (pp-14, pp-15). Ruled B: "B" (pp-24).** Rows 3 and 4 of the save bonus plan (`dec-15-save-bonus`: the line under a tile's figure and its 12 px guards) are built in this loop, on the Save tiles and the Armour class tile, as page 64 draws them; 06's one exception under 14 px now names both tiles. Rows 5 to 7 stay out (row 7 came in since, pp-30). Its piece: Implementation Decisions, pp-24; its ticket: #632. Not taken: both tiles as built, the line in its own loop. Two things it left for him, ruled since: ⚑ C-1 (pp-30) and C-2 (pp-31).
- **B-5a · Who is asked (pp-16, pp-17). Ruled A, with a roadmap line: "A but add expansion this functionality to the roadmap" (pp-25).** In this loop only the GM puts a status on, from + Status: the level asked (64-C4), "Whose?" for a capped condition, and "Which ward ends?" shown to the GM (Assumption 8). The caster's own road (a player putting a capped or timed effect on from their own Player tab) is on the roadmap: `docs/08-roadmap.md`, Later / maybe.
- **B-5b · What a status keeps (pp-16, pp-17; a migration). Ruled A: "A" (pp-26).** One add-only migration gives a status its caster (a character) and the figure its length came from, and lets the add command end one status in the same request; nothing dropped or renamed. Not taken: no migration.
- **B-6 · Visible pieces with no frame (pp-16, pp-17). Ruled A: "A" (pp-27).** + Status's "Whose?" step, its ask for a rolled length, the several-ended toast ("3 statuses ended: …") and the GM's view of "Which ward ends?" are approved from pictures of the real screen at sitting C, as pp-20 does for the rest; each reuses a built part. Not taken: a page 66 before PP10 and PP11.
- **B-7 · Bonus hit points by level (pp-14). Ruled B: "B" (pp-28).** A trait's bonus hit points are granted in this loop, not said in the Counts line only (the Counts line stays, 64-A6). How: Implementation Decisions, pp-28, pp-32 and pp-33; its tickets: PPhp1 and PPhp2. The lean he ruled against said only granting "waits for M7"; nothing of bonus hit points is built, so the grant needed more than he was told: ⚑ C-3 and C-4, ruled since (pp-32, pp-33).
- **B-8 · The GM's sheet of an unidentified item (pp-3). Ruled A: "A" (pp-29).** The GM's sheet shows the entry's value with its other GM lines ("Value: 40 herons", as a hidden field not yet told is shown), so the GM loses nothing; built parts only. Not taken: none on the line.

**⚑ C, found while writing sitting B's rulings in: all ruled, 2026-12-05** (Francis's words quoted; the rulings are pp-30 to pp-33, their 09 lines in `docs/09-new/spec-player-pack-loop.md`).
- **C-1 · The save's sheet beside the counted tile (pp-24). Ruled A (pp-30): first "B", then in his next message "C-1 a c-2 both"; A is final.** Row 3 makes a Save tile's figure, and its sheet's head, the counted number, over Modifiers words that then read as "add 2 more". Row 7 of the save bonus plan, the save's sheet, is built in this loop as its own ticket after #632 (PPsheet), to frames 42-26 and 42-25, approved 2026-11-25; rows 5 and 6 (the heading's line, the ⓘ) stay out, so the general rule stays on each save's sheet. pp-24's "rows 5 to 7 stay out" gives way for row 7 only. Not taken: the sheet's words as built until the save sheet's own loop.
- **C-2 · The Armour class tile's at-times line: its colour, and the tile's caption (pp-24). Ruled both leans: "c-2 both" (pp-31).** (a) One look for both tiles, the number in ink and the words muted; the Armour class tile differs from 64-A1 to A4 (drawn all muted) by that one colour. (b) The tile's caption stays as built and the at-times line stands under it, last; no at-times line while the armour class is set by hand. All approved from a picture of the real tile at sitting C. Not taken: all muted as drawn; the at-times line in the caption's place.
- **C-3 · Bonus hit points have nowhere to be kept (pp-28; a migration and a new command). Ruled A: "A" (pp-32).** The least of it is built in this loop: one add-only migration (a character's bonus hit points: the amount, the source, an until-rest mark and the optional end on the clock that 04 rules; nothing dropped or renamed); one new command to take them, the player's for their own character and the GM's for anyone, logged with Undo, with its permission cases and its `logged_commands` row; the HP write taking damage from them first; the rest ending them. Its cost beyond turns, as he was told: M6's first step (08) moves HP into its own table, and bonus hit points kept now move with it then. Its piece: Implementation Decisions, pp-32; its ticket: PPhp1. Not taken: B-7 back to the Counts line only until M6.
- **C-4 · What a player sees of the grant (pp-28; no approved frame). Ruled A: "A" (pp-33).** A short page 66 before PPhp2 is built (the entry with its button, the ask, the HP box with its band at 0, 4 and 999, the split, on a tablet and at 375, light and dark); he approves the tablet frames. **Page 66 approved 2026-12-06** (Francis the tablet and PC frames, "66 approved", no finding picked; Claude the phone frames after the audit), which confirmed both: taken at any time from the entry (the table says when), and a new roll replacing what is left. Its piece: Implementation Decisions, pp-33; its ticket: PPhp2. Not taken: approved from pictures of the real screen at sitting C, as B-6.

**Noticed (for the record, not decisions):**
- 64-D1's caption still says "no toast (an assumption)"; Francis ruled the toast after the redraw ("Yes, a toast"). The ruling wins; the frame's picture is unchanged.
- 64-B2's foot ("Put out", "Got it") was drawn from a description; the built Light pop-up's one act is "Light", none while lit. Only "The rule" is new (pp-15 above).
- A timer's end is logged as the GM's line (status.timerEnd, GM-only in the logged commands); the player's toast comes from the status's end, not from a log line they read.
- eq-1 (a class list accepts a magic weapon's base) is in 07 but not built in the equip check; pp-6's "as today" is read as "as 07 says", and pp-6 builds it.
- 64-A1's "16 in the dark" on the Armour class tile uses the Save tile's at-times variant, built in this loop on both tiles (pp-24).
- Bonus hit points are ruled for M6 (03, 04, 05, 06; 04's "built in M6" names the milestone), and M6 is not built: the code has no stored field, no command, no band and no split (read 5 Dec). The error was this spec's own line, "bonus HP by hand is" built, which B-7 was asked against.
- The save bonus plan said no row edits the Player tab's vitals; pp-24's Armour class line does.
- 06 rules the band's and the split's words ("+{N} bonus", "{N} from bonus HP, {N} from HP"); this spec's lean wrote "4 bonus hit points". Page 66 starts from 06's.
- The plan's row 7 was written with rows 5 and 6 beside it; pp-30 names what differs without them (the general rule still on the sheet, no heading line for a shared bonus).

**Not checked** (each ticket checks its own before building):
- Whether level-up offers the next count of `known.byLevel` today (pp-13).
- `armourClass` against a descending-AC pack (pp-8).
- How a link to something the reader may not see is drawn by the link part in an item's notes (pp-10, story 42).
- The toast's road to the wearer's player on another device: assumed to be the light burnout toast's (a change seen since the last read), not read in detail (pp-16, pp-17).
- Whether any other road carries an item's `value` to a player beyond those listed (pp-3); the database tests are the proof.
- The real packs: no shape here was checked against them beyond what the rulings say; the pack sessions write the new fields.
- How a rest's Undo brings back what the rest ended (an until-rest status): PPhp1 follows it for bonus hit points and says what it found in its `pr-text.md`; where a rest's Undo brings nothing back today, it says so and builds no new road (pp-32).
- Whether pp-26's migration replaces `private.apply_rest_flow` (pp-32's does).
- `character.setHp`'s rule for a hireling's employer (03's row): pp-32 takes the built rule as it is.

**The parts it relies on** (checked in the code, 5 Dec, on the loop's sitting-A branch, which differs from `main` only in the pack file reader and one database test):

| Part | Where it lives |
|---|---|
| An unidentified item's face | the database: `private.item_face_data`, newest in migration 20261202130000 (sf-409, `replaces` off the face); made in 20261122100000 (k22's unidentified face) |
| The line copy | `private.copy_item_details`, the inventory lines' copy-details trigger; newest in 20261122100000 |
| The player's read of the setting | `public.campaign_library`, newest in 20261203140000 (the supplement review fixes, where it is dropped and made again); k22's is 20261122100000 |
| The tell | `public.tell_item`, newest in 20261128120000 (dec5 d, the face's unit) |
| The shop's at-once price | `private.stock_price_for`, 20261126100000; read by `public.ask_for_thing`, newest in 20261126150000 |
| What a patch touches of the face | `private.patch_touches_face`, 20261122100000 |
| The seen stamp | `private.bump_seen_revs`, 20261111110000 (the hidden-data cache fix) |
| The hidden-data family the face is read through | `private.starts_unidentified` and `private.entry_masked_for_me`, 20261122100000; `private.is_masked` and `private.hidden_keys`, newest in 20261202150000 (af-375, starts unidentified) |
| The item's sheet (a line's details, the GM's lines) | the app's item sheet |
| The device's pack cache | the app's pack cache (Dexie) |
| A sale's suggested price | the app's town trade view; the requests module's town requests |
| The setting reader (an entry's option mark, `byOption`, patches) | the app's campaign setting; the library module's option gate and patches |
| The conditions reader, + Status, the status list, the add command, a status's timer | the expedition module's status play and status timer; the app's statuses; the app's camp view |
| The status table | `public.character_statuses`, 20261031120000 (m5 statuses). Its checks: `source` in condition, typed, rest; `end_reason` in removed, timer, rested, stepped. No column for a caster or for the figure a length came from |
| A status's "until rest" mark | the column `until_rest`, 20261102350000 (g6 until rest); the add command's `untilRest` input (the expedition module's status play). Built; the duration unit `rest` that sets it is new |
| The add command in the database | `status.add`: `public.add_status`, newest in 20261102350000 (13 arguments; a change to its arguments drops the function and makes it again, as g6 did: a signature, no data); its `logged_commands` and `undoable_makings` rows, 20261031120000 |
| The effects reader (`readDuration`) | the expedition module's effects |
| The status ring and its words | the app's status rings |
| A timed end by the clock | the database's status ends: `private.end_statuses`, 20261031120000 (m5 statuses) |
| The equip check, the weapon rules reader, the line as an item | the inventory module's equip warnings; the app's equip warning |
| The every-weapon die, the weapon figures | the characters module's weapon damage; the play module's weapon figures |
| The AC working, the setting's unarmoured figure, the AC bonuses reader | the characters module's play (`workOutAc`, `unarmouredAc`) and bonuses (`acBonusesOf`) |
| The save counting | the characters module's save working (the save bonus plan's rows 1 and 2: built, read by no screen) |
| The at-times line, its 12 px token and its guards (the plan's rows 3 and 4) | not found: no stylesheet defines `--text-save-line`; built by pp-24 |
| The Armour class tile and its caption | the Player tab's vitals; the characters module's explain (`acCaption`) |
| Bonus hit points (a stored amount, a command, the HP bar's band, the split) | not found: ruled 2026-10-29 in 03, 04, 05 and 06, not built. The HP box and its command (`character.setHp`, which writes `hp_current` on `public.actors`) are the characters module's hp. Kept, granted and split by pp-32; the band and the rest of what is seen by pp-33, to page 66 |
| The rest that ends an until-rest status | `private.apply_rest_flow`, newest in 20261103120000 (g6c, next rest due) |
| The commands the log names | `public.logged_commands`, 20261023100000 (m3 health): one row a command; `character.setHp` is there at the verbose level |
| The save's sheet's Modifiers words | the app's figure sheets; the characters module's play (`saveModifierLines`); the UI's Breakdown sheet |
| The trait chips, the traits reader, the trait's entry panel | the characters module's trait chips and bonuses; the UI's creation parts |
| The Experience bonus and its Breakdown | the app's character sheet; the characters module's advancement |
| The first spells plan, `known` | the characters module's first spells |
| The book-format block reader and the rule-text part | the expedition module's place rules; the UI's rule text; the library module's rule text |
| The link-marks reader and the link part | the library module's link marks; the UI's link in text |
| The item's entry | the app's item entry |
| The Light pop-up | the app's light section (the light fact sheet) |
| The rule-text check (`tableRef`) | the pack checker's rule text |
| The pack checker (the notes of pp-11, pp-12, pp-13, pp-15, pp-17) | `scripts/check-pack.mjs`; its checks one line each in `docs/pack-checker.md` |
| `bars`, `known.listId`, `short`, `cap`, the duration unit `rest`, the Counts line, "Which ward ends?", the end toast | not found: new in this spec |
| A status's caster, and the figure its length came from | not found: no column and no setter. pp-26's add-only migration adds them |
