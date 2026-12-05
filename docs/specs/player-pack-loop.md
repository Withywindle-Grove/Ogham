---
status: written by the designer from Francis's `/to-spec` of 2026-12-05 (the player tab and pack tab loop, step 2; no interview, everything ruled at sitting A); sitting B not yet held; nine ⚑ for it (Further Notes); tickets filed 5 Dec (#619 to #631, parent #617). The test seams, **agreed by Francis 2026-12-05**: seam 1 the database's own tests (`npm run test:db`), for pp-3 and the status changes pp-16 and pp-17 store; seam 2 the Player tab and the Pack tab rendered in tests over an invented setting read by the setting reader, `pack:check` run beside it on the same invented packs, for pp-4 to pp-17; seam 3 the real-browser layout suite against page 64's frames, at 1180 × 820, 1440 and 375, light and dark, Playwright at most `--workers=2`
loop: the player tab and pack tab loop (one spec; pp-1)
rulings: docs/design/rulings/player-pack-loop-a-2026-12-05.md (pp-1 to pp-20; ⚑ 1 to ⚑ 9 ruled at sitting A, 5 Dec; pp-18 the parking lot, pp-19 the fixes loop after this one); 09 lines in docs/09-new/player-pack-loop-a.md. Earlier rulings read with them: k22 (the unidentified face, 2026-11-22, its ⚑ 3: lines in play stay as they are), the M3 clean-up (2026-10-22: earlier log lines cleaned of hidden fields), eq-1, eq-2, eq-7 and mb-4 (the equip check), of-3, of-8, of-13 and of-14 (options, the every-weapon die, patches), cs-7 (traits and AC bonuses), the save bonus rulings of 2026-11-25 (`dec-save-bonus-in-number-2026-11-24.md`, plan `dec-15-save-bonus`), AS-T1, ZS-T1, ZS-T8, ZS-T11, ZS-F13 (07, the format additions), M5's statuses (D27, B6), tfb-1 (the Player tab's pop-ups), cl-1 and cl-3 (the creation loop)
intents: docs/intents/player-pack-loop-2026-12-05.md (accepted 2026-12-05)
mockups: december/64-player-pack-loop-sitting-a.html, frames 64-A1 to A6 (the traits and their counted bonuses, with AC by level), 64-B1 to B4 (a save tile's short word; "The rule" in the Light pop-up), 64-C1 to C7 (a timed condition, its time left, its end), 64-D1 to D3 (a caster at the cap asked which effect ends); approved with fixes 2026-12-05 (pp-20): Francis the tablet and PC frames, Claude (Home One) the phone frames. Everything else in this loop that a person sees (pp-4, pp-5, pp-7, pp-9, pp-10, pp-11, pp-12, pp-13) is approved from pictures of the real screen at sitting C (pp-20); the pieces ⚑ B-6 names wait for sitting B, and 64-A1's and the saves' at-times lines wait for ⚑ B-4
order: pp-3 first (alone); then pp-4, pp-5, pp-6, pp-7, pp-8, pp-9; then pp-10; then pp-11, pp-12, pp-13; then pp-14, pp-15, pp-16, pp-17 (pp-2). Builds on `main` as it stands, except: pp-12's supplement class following a setting's option needs the creation loop's cross-pack key (cl-1), and pp-13 needs its patch form that adds a section holding lists (cl-3); those two tickets start once the creation loop's integration branch has merged to `main`. pp-17 builds on pp-16
estimate: 16 / 23 / 35 builder turns, low / likely / high, before review rounds (13 tickets filed, 11 before PP8 and PP10 were split; two migrations, pp-3's and pp-16/pp-17's, if ⚑ B-5b is ruled as leaned)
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

**Bonuses counted** (pp-14; 64-A). A kindred's, class's and picked trait's `acBonus` count into armour class and their `saveBonus` into the saves; a bonus with a `when` shows at times, never counted in. Each counted part is a Breakdown row named by its source. A trait's entry gains one labelled line, **Counts**, saying what it adds and where. The chip adds no word.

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
13. As a GM, I want to keep seeing an unidentified item's value myself (from its entry in the setting, and on its sheet as ⚑ B-8 rules), so that I can price and split treasure.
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
96. As whoever puts the effect on for a caster at the cap (the GM in this loop, per ⚑ B-5a), I want to be asked which running effect ends before the new one goes on, so that the choice is made, not the app's.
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

## Implementation Decisions

**pp-3. An unidentified item's value (first; the database; a migration, the builder's).**
- **Where it leaks** (read 5 Dec in the face's newest replacement, migration 20261202130000, which took `replaces` off it; k22's 20261122100000 made it): the database's face of an item that starts unidentified (`private.item_face_data`) takes the entry's visible part less a list of keys (name, bonus, cursed, properties, description, source, notes, appearsAs, noticed, unitName, pluralName, replaces) and the hidden facts of its blocks. `value` is not on that list. Two roads build a face: a line made from an entry (the copy-details trigger on inventory lines) and a player's read of the setting (`public.campaign_library`). Both carry the value today.
- **What the migration must change.** (1) The face leaves `value` out, so both roads carry none (one change to the face, the two roads follow). (2) The tell (`public.tell_item`) copies `value` from the entry and its hidden part onto the line when the name is told (or "everything"), as `unitName` and `pluralName` already come back with the name. Not a fact of its own: the Reveal pop-up's facts and the device's mirror of them are unchanged. An Undo of the tell puts the line back as it was, value gone (the tell's events are hidden from players while undone, k22). (3) The shop's at-once answer (`private.stock_price_for`, read by `public.ask_for_thing`) says no price for an item that starts unidentified for the asker: the request waits for the GM, as an "in" thing with no price does today. (4) A patch that changes an unidentified item's `value` is the GM's, as a patch on its other facts is: the check of what a patch touches of the face (`private.patch_touches_face`, k22; read by the library, a player's plain read, the log and a pack update's line) adds `value` to its facts (read 5 Dec: today it lists name, bonus, cursed, properties, description, source, notes, appearsAs, noticed, unitName, pluralName and the blocks' magic, not `value`). (5) One bump of the seen stamp of every campaign using a pack with an item that starts unidentified, so a device's pack cache (Dexie: only the setting's entries are kept on the device; lines and the log are read live) fetches the face again, as the `replaces` fix did. (6) Lines already made and old log lines: as ⚑ B-1 rules. Hidden means hidden (hard rule 5): the database does it, never a screen.
- **The GM's view.** The face is the stored line, so after the fix the line's copy holds no value for the GM either; the GM's item sheet today shows the line's copy (its Value row) and adds the entry's hidden fields not yet told. What the GM's sheet shows of the value: ⚑ B-8.
- **Every road, and its test.** The line's copy and the item's sheet (its Cost line reads the copy): none. The player's read of the setting (rules browser, Add item): none. The shop's answer and its log line: none at once. A sale: the suggested price is worked out on the GM's device from the GM's read (checked 5 Dec), and the player's request carries ids and names only: unchanged, tested. The players' shop stock reader returns item ids only (checked 5 Dec): no value. A patch: (4) above. The load: reads weights, never a worth: unchanged. A thing sent from a hoard is made from its item as any line, so it arrives as the face; the hoard's worth is the GM's (#342). The character download reads the lines as the player reads them. The log: a new line's snapshot is the face, so none. Each has a test (Testing, seam 1, and seam 2 for the screens).
- **"Made unidentified later."** No command makes an identified line unidentified; the cases are the Undo of a tell (above) and a pack update that makes an entry start unidentified, whose library read becomes the face without value while lines already identified stay as they are (k22 ⚑ 3: their value was told).
- **09.** The Standing rulings' named exception for unidentified items (the pack entry id reaching devices) lists no fields, so it needs no change; the 09 line pp-3 is written.

**pp-4. Conditions switched off (logic; one reader).** The conditions reader (`conditionsOf`, the expedition module's status play) is read for two things today: what is **offered** (+ Status, the status list in the app's camp view, At hand's "inflicts" line) and the **lookup** of a status already on (its ring's symbol and tone, its effect words, `statusEffect`, the rings' view). The offers leave out an entry the setting reader marked off by its option (of-3), through one reader the three share, so they cannot disagree; the lookup still finds a switched-off condition, so a status already on keeps its symbol, tone and words. A status on a character is never ended by this (nothing erased). Built parts only.

**pp-5, pp-6. The equip check (logic).**
- **What a weapon is** (pp-5): the equip check treats an item as a weapon for the class's list only when its category is a weapon category, read as ⚑ B-2 rules. Gear whose category is not one is never refused by the list, whatever weapon block or weapon tags it carries; ammunition stays excused. At hand's attack line for it is unchanged.
- **Through its base** (pp-6): the equip check (the inventory module's equip warnings, and the line-as-item reading the screens give it) reads an item with a `baseId` through its base entry: the class's list (eq-1: passes when the item's id or its base's passes), the weapon rules' category match (the base's `category` and weapon tags, plus the item's own tags added), and the kindred's limit (eq-2). **Checked 5 Dec:** the equip check reads the item's own id, tags and category only; `baseId` is read by weapon skills and modes, not by the equip check. So eq-1's 07 line becomes true with this build. A base the setting lacks: the item is read on its own, as today.
- `pack:check`: no new note for gear filed as a weapon (the app can't tell one from the other; technical, decided here).

**pp-7. No damage figure (a bug fix with its test).** The play module's weapon figures (`weaponFigures`) and every reader of the every-weapon die (`ruleWeaponDamage`, `weaponDamageRule`) apply the rule's die only to a weapon whose own `weapon.damage` is words; a weapon with none keeps none, and its At hand line shows no die and no reason.

**pp-8. Armour class by level (logic and the Breakdown; 64-A2).** The play module's AC working (`workOutAc`) takes, with no armour worn, the class's progression row at the character's level (the latest at or below it, as `acBonusesOf` already reads `acBonus`): its `armourClass`, when a whole number, is the base in place of the setting's unarmoured figure, its row "Unarmoured, <class> level <N>". Every bonus adds to it as it adds to the setting's figure. With armour worn the armour's figure is the base and `armourClass` is not read. `acBonus` is counted as today, whatever is worn. 07 gives `armourClass` as one number (no per-style pair, unlike the setting's unarmoured figure), read in the campaign's AC direction as the pack writes it (not checked against a descending-AC pack: Not checked, below).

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
- **Armour class.** The AC bonuses reader (`acBonusesOf`, the characters module's bonuses) adds each picked trait-list entry's `acBonus` (ZS-T8, the race shape), after the kindred's and the class's, named by the entry; a bonus with a `when` stays at times (`acBonusCounts`), a muted Breakdown row not added in (today's words: "Stone kin: +1 in the dark, counted at the table"). 64-A1 also draws an at-times line on the Armour class tile ("16 in the dark"); that line is the at-times variant 06 rules for a Save tile only and is not built: ⚑ B-4.
- **Saves.** The one save counting (the characters module's save working) adds a picked trait's `saveBonus` beside the kindred's, by the 2026-11-25 rules. What a player sees of it waits for the Save row's at-times line (⚑ B-4).
- **Experience bonus and retainers' loyalty**: as ⚑ B-3 rules. Retainer loyalty has no figure until M9: its Counts line alone (Assumption 5).
- **Bonus hit points by level.** `grantsTempHp` is read by nothing today (M7's granting is not built; bonus HP by hand is). This loop reads `byLevel`'s row for the character's level into the entry's Counts line only ("Bonus hit points at your level (5): 2d4, until you rest"); granting them waits for M7 (⚑ B-7).
- **The Counts line.** A trait's entry (the built entry panel in the book format) gains one labelled line, **Counts**, after what it does: one sentence a figure it counts, with where it shows ("+1 to armour class, in the dark only (shown on your Armour class tile)."). None when it counts nothing. The words beyond the lead are the voice guide's (◈). The chip's label is unchanged (`chipLabel`).

**pp-15. A short word, a light's rule (format ⚑ 4, ⚑ 5; 64-B).**
- `short` on a `saveBonus` entry, a `saveBonusByCon` entry and a `saveModifiers` entry: the save working carries it beside the condition's whole words; the tile's at-times line shows `short` and is heard and labelled with the whole words; the Breakdown and every other place say the whole words. What a player sees waits for the Save row's at-times line (⚑ B-4).
- `pack:check` notes a `short` over 12 letters, and two entries with one `vs` and different shorts.
- The Light pop-up (the players' light fact sheet, PL8) adds, under the state, the labelled line "The rule" with the light type's `notes` as plain words with link marks; one line a light type the state names; none without notes. **Its foot stays as built** (the one act "Light", or none while lit): frame 64-B2's "Put out" and "Got it" were drawn from a description, not the built pop-up, and are not built to.

**pp-16. A condition that counts down (format ⚑ 6, ⚑ 7; logic, + Status, the ring, the toast; 64-C).**
- **Reading `duration`.** + Status (the GM's) reads a condition's `duration` with the effects reader (`readDuration`, the expedition module's effects; built, read by nothing until now). Read 5 Dec: it reads `{ value, unit }` and `{ formula, unit }` with `level` (a formula left with dice becomes a roll), and not `{ roll, unit }`, the unit `rest` or `spellLevel`: it gains those three. `{ value, unit }` and `{ formula, unit }` set the timer at once; `{ roll, unit }` asks for the roll (the dice named; the GM types it); words set no timer and show as the status's length. Units `round`, `turn`, `hour`, `day` on the clock (days move with travel and downtime); `{ "value": 1, "unit": "rest" }` sets the status's built "until rest" mark (it ends when its character's rest is applied, B6); `level` and `spellLevel` in a formula.
- **The ask** (64-C4). A formula with `level` or `spellLevel`: + Status asks for the one it needs ("Caster's level", "Spell's level") with the built figure stepper, filled from the last answer given for that condition in the campaign (Assumption 6), else 1. No spell or ability puts a status on today (03: a status comes from the GM), so the ask is the only road in this loop (⚑ B-5a).
- **`duration` and `defaultRounds`.** Outside a fight `duration` wins; `defaultRounds` stays the fight's.
- **The ring.** A status with the "until rest" mark shows a full ring (the ring's "past the span: a full ring"), not the dashed track, which stays "no end" (Assumption 9). The time left reads "until you rest" (words the voice guide's). A secret length keeps "time hidden" for players.
- **The sheet** (64-C2): "2 of 4 days left. Ends after 4 days: the caster's level (4)." The figure it came from is kept on the status (⚑ B-5b).
- **The end** (64-C3). The database already ends a status whose timer ran out as the clock moves (status.timerEnd, the GM's log line; checked 5 Dec). Each device that shows the character (its player's, the GM's) gives one toast when such an end is new since its last read, as the light's burnout toast does: "<Status> ended for <character>." with no Undo; several in one move: "3 statuses ended: …". The ring goes at once. The ring's "ran out" state is then not shown for a timed condition.

**pp-17. A cap that asks first (format ⚑ 8, ⚑ 9; logic, a command, the pop-up; 64-D).**
- **The format.** A class ability may carry `cap: { count | byLevel, conditions: [condition ids] }` (ZS-F13); `byLevel` rows as the skills' shape, the row at the character's level.
- **The count.** Running statuses of those conditions whose caster is the character, on anyone; "oldest" is the earliest put on. A status today records how it was set (condition, typed, rest), not who caused it, so the status gains its caster (⚑ B-5b). + Status asks "Whose?" for a capped condition (the characters with the ability); its picture is ⚑ B-6.
- **The ask** (64-D1, D3). When the new one would pass the cap, before anything changes, the Player tab's pop-up you act in (tfb-1: the centred card on a tablet, the sheet from the foot on a phone, its heading in the built book red) titled from the ability ("Which ward ends?"): a line saying the count and what goes on where; one full-width row a running effect, the oldest first and named so ("The oldest. 2 turns left"), each 44 px or more, 8 px apart; the foot's quiet line "Close this and nothing changes". Nothing picked first; no accent; no Got it. A row ends that effect and puts the new one on **in one request** (one log entry naming both; Undo of the request takes both back, as the log's own Undo does). ✕, Escape or a tap outside close it with nothing changed. **A named exception to hard rule 10** (09's `[ui]` line). In this loop the GM sees it, from + Status (Assumption 8), since a player puts no status on (⚑ B-5a).
- **After the choice.** The new ring appears; the ended one goes from its wearer; the wearer's player and the GM get one toast, "<Effect> ended for <wearer>.", no Undo, by the same road as pp-16's end toast. The status sheet keeps "Yours: 2 of 2 running (on Ada, on Cole)." (64-D2).
- `pack:check` notes a `cap` naming a condition no checked pack has, a `cap` with neither `count` nor `byLevel`, and a count below 1.
- 11 G-270's proposed answer already says the caster is asked (updated at sitting A): no change.

**Commands, migrations, permissions.** Two migrations, each named in its ticket: **pp-3's** (the face, the tell, the shop's answer, the seen stamp, and ⚑ B-1's clean-up if ruled), and **pp-16/pp-17's** (a status's caster and the figure its length came from, and the add command ending one status and adding another in one request), if ⚑ B-5b is ruled as leaned. The add command (`status.add`, the GM's) gains its optional caster and an optional status to end; no new command and no new permission case is expected beyond its `permissionCases` rows for the new inputs (a player still adds none). Anything else (a new command, a new table, a migration that drops or renames) is a scope check. No new dependency.

**Docs, in the same pull request** (the rulings left 05, 06 and 07 to the spec): 05 (Items: what an unidentified item hides, value added; Statuses: switched-off conditions, timed lengths, the end toast, the cap asked first; Equipping: gear, the base, bars, the merged class; Weapon rules; Armour class by level and the counted bonuses; the Experience bonus; Magic: minor spells only); 06 (Traits section: the Counts line, no word on the chip; Breakdown: the source rows and "Unarmoured, <class> level N"; Save row: `short` heard with the whole words; the Light pop-up's "The rule"; Status ring: a rest's full ring, the end toast, the several-ended toast; Player tab pop-ups: "Which ward ends?" and rule 10's exception; + Status: the length's ask and "Whose?"; the inventory's Code column); 07 (`weaponRules` `bars`; `armourAllowed` by option, an example; `spellcasting.known.listId`, a minor-only caster, a list's `castingType`; ZS-T8 and ZS-T11 read; `saveBonus.short`; `lightTypes[].notes` read by the Light pop-up; AS-T1 read, unit `rest`, `level` and `spellLevel` for conditions; a class ability's `cap`; `tableRef` in spells and abilities read; item notes' links; eq-1 and eq-7 through the base; of-8's line for a weapon with no damage; G-61's `armourClass` read; and ⚑ B-3's fields if ruled); `pack-checker.md` (the notes of pp-11, pp-12, pp-13, pp-15, pp-17); 04 (a status's caster and its length's figure, if ⚑ B-5b is ruled as leaned); 03 (the add command's caster and end, still the GM's); 11 (G-61, G-85, G-222, G-223, G-270, G-276, G-278, G-289 built; a row for pp-13's minor-only caster if none covers it); 10 (G-222's line out); `docs/testing.md` (the manual checks for the end toast and the ask).

**Scope checks for the builder** (stop and ask):
- Anything on page 64 built differently, or anything visible not drawn there, not named here and not in pp-20's list for sitting C.
- The Light pop-up's foot changed (64-B2's "Put out").
- A migration beyond the two named; any change to stored rows beyond ⚑ B-1's ruling; a new command, table or permission case.
- A player putting a status on, or a spell or ability putting one on (⚑ B-5a).
- Any reading of a weapon category other than ⚑ B-2's ruling.
- A Save row or Armour class tile change beyond ⚑ B-4's ruling.
- A field beyond those ruled (`bars`, `known.listId`, `short`, `cap`, the unit `rest`, `level` and `spellLevel`) and ⚑ B-3's.
- A value hidden by a screen rather than the database.

## Testing Decisions

A good test checks what a player or GM sees and what a tap does: what a player's device receives, whether the torch goes in hand, what the Breakdown's rows say, which conditions + Status offers, what the toast and the pop-up say, what the checker prints. Never internal shapes. Each test's purpose is written first as a plain sentence. Every setting, class, kindred, item, condition, spell, table and light is invented.

**Seam 1: the database** (`npm run test:db`, the test project only, one turn at a time; prior art: the k22 unidentified face and tell tests, the shop's ask tests, the M3 hidden-data clean-up tests, the status tests).
- An item that starts unidentified, made into a line: the player's read of the line has no `value`; the GM's read of the entry has it. A player's read of the setting returns the face without `value`; the GM's returns the entry whole.
- The tell: telling the name brings the value; "everything" brings it; the Undo of the tell takes it away; a player reads none of it while undone.
- The shop: a player's ask for an item that starts unidentified gets no price at once and waits; a plain item's ask is answered as today.
- The log: a player's read of the events of a new unidentified line carries no `value`; and ⚑ B-1's case for lines and events made before the fix.
- A patch that changes such an item's `value` is not read by a player (library, plain read, log, a pack update's line); a patch on a plain item's value is.
- The seen stamp moves for a campaign with such an item and not for one without.
- A plain item: its value reaches players as today.
- If ⚑ B-5b is ruled as leaned: the GM adds a capped status with its caster; a player cannot set a caster or add a status; the add that ends one and adds another is one request, and its Undo takes both back; a timed end still ends by the clock.

**Seam 2: the Player tab and the Pack tab rendered over the setting reader** (prior art: the equip-warning and At hand tests, the weapon damage tests, the AC and bonuses tests, the save working tests, the first spells tests, the statuses and status rings tests, the light section tests, the rule text tests; `pack:check`'s own tests for its notes).
- pp-3's screens: an unidentified line's item sheet shows no value to its player; the GM's shows it as ⚑ B-8 rules; the player's sell request card carries no suggested price.
- pp-4: a condition whose option is off is in none of + Status, the status list, At hand's "inflicts"; a status already on stays, with its symbol, tone and effect words.
- pp-5, pp-6: a torch with a weapon block goes in hand for a class whose list lacks it; its attack line shows; a magic twin passes where its base passes and is refused where the kindred's limit refuses the base; a weapon rule for the base's category reaches the twin; the item's own tag is added.
- pp-7: a net shows no die with the every-weapon rule on; a sword shows the rule's die.
- pp-8: an unarmoured Lantern Warden at level 5 reads its class figure, the Breakdown "Unarmoured, Lantern Warden level 5", the shield and the kindred's bonus added; with armour worn, the armour's figure.
- pp-9, pp-10: a spell's notes with a `tableRef` draw the table; a GM-only table draws nothing for a player; an item's notes draw their link.
- pp-11: a bar refuses a weapon a class's own list names; `exceptClasses` is out of the bar; the pop-up names the rule and note; the Attack sheet's penalty agrees.
- pp-12: a class `byOption` and a patch widen `armourAllowed` while the option is on; armour worn when it goes off shows disallowed; the cross-pack case once cl-1 is on `main`.
- pp-13: a class given `known` by a patch (cl-3) is offered its minor picks at creation and the next at level-up from `known.listId`, has no slots, no spell book and no casting status.
- pp-14: a trait's `acBonus` counts with its row; a `when` bonus shows at times only; the trait's entry shows its Counts line, none when it counts nothing; the chip's label is unchanged.
- pp-15: the save working carries `short` and the whole words; the Light pop-up shows "The rule" from `notes`, none without.
- pp-16: + Status sets a timer from `{ value }`, from a formula with the asked level (filled from the last answer), asks for a roll, sets none for words; `rest` gives the "until rest" mark and a full ring; an end by the clock gives one toast to the player's and the GM's views, several give one; no Undo.
- pp-17: at the cap the pop-up shows, oldest first; a row ends that one and adds the new one; closing it adds nothing; the toast reaches the wearer's view; the sheet says "2 of 2 running".
- `pack:check`: each new note (pp-11, pp-12, pp-13, pp-15, pp-17) on an invented pack, and none on a clean one.

**Seam 3: the real-browser layout suite** (`tests/layout/`; prior art: the Player screen's, the status rings', the Light section's and the traits' layout checks).
- At 1180 × 820 and 375, light and dark: 64-A1, A2, A3, A5, A6; 64-B2, B4 (and B1, B3 per ⚑ B-4); 64-C1, C2, C3, C4, C5, C6, C7; 64-D1, D2, D3. The PC frame 64-A4 at 1440. Every target 44 px and 8 px apart (D1's rows, C4's stepper); nothing overflows with the 48-letter trait name, the 37-letter character name in D1's rows, three rings at 375, 0 and 999. Playwright at most `--workers=2`. Under ⚑ B-4's lean, the Armour class and Save tiles are checked as built (no at-times line). Gallery pictures expected to change are listed per ticket.

## Out of Scope

- **The parking lot** (pp-18): 39, three ways to cast (G-259), and 48, a spell and an item changing each other's figures (G-271): their own loops. 40, a form that changes the sheet (G-262): its own loop. 37, 38, 41, 44, 45 (G-260, G-261, ZS-F9, G-269, G-283): the phased plan after all packs are in. 42, XP fields unread (G-244, G-36, G-37): an XP loop. 43, the character file (G-245): its own loop. 16, 17, 19, 21, 22 (G-275, G-279, G-280, G-246, G-264): a later gear loop. 20, setting items with no slot figure: the Pack Creator.
- **The fixes loop after this one** (pp-19): items 3, 6, 7, 71 and 59.
- A spell or an ability that puts a status on by itself, and a player putting one on (⚑ B-5a).
- Granting bonus hit points from a source (M7).
- A rest other than a night's as a condition's length (◈, until a pack needs it).
- The pack's own work: writing `short`, `bars`, `cap`, `known.listId` and `duration` into the packs (the pack sessions).

## Further Notes

**Tickets (filed 2026-12-05, before sitting B; parent #617), in order:**
- #619 PP1 the value kept from players: the migration (face, tell, shop's answer, seen stamp, ⚑ B-1), and the screens' checks (pp-3; seams 1 and 2). Its migration is named in the ticket. Alone.
- #620 PP2 conditions switched off, and no die for no damage (pp-4, pp-7; seam 2).
- #621 PP3 gear and twins in the equip check (pp-5, pp-6; seam 2).
- #622 PP4 armour class by level (pp-8; 64-A2; seams 2 and 3).
- #623 PP5 a table where the notes name it, links in an item's notes (pp-9, pp-10; seam 2).
- #624 PP6 `bars`, armour by option, their checker notes (pp-11, pp-12; seam 2). Blocked by #621 (a bar reaches a twin through its base); pp-12's cross-pack case after the creation loop's cl-1.
- #625 PP7 minor spells only (pp-13; seam 2). Blocked by #607 (the creation loop's patches into another pack's lists, cl-3) and by the creation loop's pull request #615 reaching `main`.
- #626 PP8a bonuses counted in the figures (pp-14 less the Counts line; 64-A1, A2, A4, A5; seams 2 and 3).
- #627 PP8b the trait's Counts line (pp-14's Counts line; 64-A3, A6; seams 2 and 3). Blocked by #626.
- #628 PP9 a light's rule, and `short` in the save working and the checker (pp-15; 64-B; seams 2 and 3; the tile per ⚑ B-4).
- #629 PP10a a condition's length read by + Status, and its ring (pp-16 less the end; 64-C1, C2, C4, C5, C7; seams 1, 2 and 3; the status migration's length part).
- #630 PP10b the toast when a condition ends on its own (pp-16's end; 64-C3, C6; seams 2 and 3). Blocked by #629.
- #631 PP11 the cap that asks first (pp-17; 64-D; seams 1, 2 and 3; the status migration's caster and the add command's end). Blocked by #629 and #630.

PP8 and PP10 were each split in two by the scout's count of 5 Dec (over 15 files each), as this spec said they would be. PP1 and PP11 may pass 15 files with their tests (the scout's estimate): each builder says so in its `pr-text.md` rather than stopping. The docs lines go with each ticket's own piece.

**⚑ for sitting B** (one at a time; each with the designer's lean):
- **B-1 · Lines and log lines made before the fix (pp-3).** Lines already made from an unidentified item hold its value, and so do their log lines; a device reading them gets it. k22 ⚑ 3 kept lines in play as they were; the M3 clean-up (2026-10-22) cleaned earlier log lines of hidden fields. **Lean: clean them, as M3 did:** the migration takes `value` off the stored face of every unidentified line and off its log lines' snapshots, the value staying where the GM reads it (the entry; for a line whose entry is gone, the line's GM-only part), and says so in plain words before Francis pushes it (a change to stored rows needs his explicit OK). Alternative: fix forward only; items in play before the fix keep the leak.
- **B-2 · What counts as a weapon category (pp-5).** Neither 07 nor the code names one, and item categories are the pack's own ids. **Lean: read the category's words**, as ammunition is read today (#552): a category whose id holds the word "weapon" (`weapon`, `weapons`, `magic-weapon`) is a weapon category; weapon tags alone never make gear a weapon. Alternative: a new `weapon: true` on `itemCategories` (a new field; the packs would need it).
- **B-3 · The kindred's experience bonus and retainers' loyalty (pp-14).** 07 has no field for either (it says an XP bonus other than the prime requisite's is a `factor` hook, which nothing applies); the packs carry `xpBonus` (a whole percent) and `retainerLoyaltyBonus` (a whole number) on a kindred. **Lean: write both into 07 as the packs carry them, on a kindred and a trait entry:** `xpBonus` added to the Experience bonus as its own Breakdown row named by its source; `retainerLoyaltyBonus` in the Counts line until M9. Alternative: the Counts line only for both, the XP figure waiting for the XP loop (42).
- **B-4 · The at-times line is not built (pp-14, pp-15).** 06 rules the at-times line under a tile's figure as a Save tile's variant, and it is not built: the save bonus plan (`dec-15-save-bonus`, approved 2026-11-25) built its counting, read by no screen; its rows 3 to 7 (the line and its 12 px guards, the heading's line, the ⓘ, the save's sheet) wait. Page 64 draws that line on the Armour class tile (64-A1 to A4, "16 in the dark") and on the save tiles of every frame, `short` included (64-B1, B3). **Lean: this loop reads `short`, a trait's `saveBonus` and the at-times AC bonus into the counting, the Breakdowns and the checker; both tiles keep their built look until those rows are built, in their own loop** (64-B1, B3 and the at-times lines of A, C and D wait; seam 3 compares the tiles as built). Alternative: take rows 3 and 4 (the line and its guards) into this loop for the Save and Armour class tiles, rows 5 to 7 staying out (more turns: their share of that plan's 9 to 20, not re-sized here).
- **B-5a · Who is asked (pp-16, pp-17).** Today only the GM adds a status (03); no spell or ability puts one on. So "from the cast" and "the caster puts on" (64-D1, drawn on Ada's Player tab) have no road yet. **Lean: + Status only, the GM's, in this loop:** the level asked (64-C4), "Whose?" for a capped condition, and "Which ward ends?" shown to the GM (Assumption 8). Alternative, as drawn: the caster's own road, a player putting a capped effect on from their Player tab (an ability or spell that puts its condition on, a 03 change letting a player add that status, its own command and permission cases; several more turns, and frames for the player's side beyond D1).
- **B-5b · What a status keeps (pp-16, pp-17; a migration).** A status records how it was set (condition, typed, rest), not who caused it, nor the figure its length came from. **Lean: one add-only migration** gives a status its caster (a character) and the figure its length came from (for "Ends after 4 days: the caster's level (4)" and "Last time: 4"), and lets the add command end one status in the same request; nothing dropped or renamed. Alternative: no migration: no cap count by caster, no "how it was worked out" line (pp-17 and part of 64-C2 not buildable).
- **B-6 · Visible pieces with no frame (pp-16, pp-17).** + Status's "Whose?" step, its ask for a rolled length, the several-ended toast ("3 statuses ended: …") and the GM's view of "Which ward ends?" are not on page 64 and not in pp-20's list. **Lean: approved from pictures of the real screen at sitting C,** as pp-20 does for the rest: each reuses a built part (+ Status's steps, the stepper, the toast, 64-D1's pop-up). Alternative: a short page 65 before PP10 and PP11 are built.
- **B-7 · Bonus hit points by level (pp-14).** pp-14 reads `grantsTempHp.byLevel` "where `grantsTempHp` is read"; nothing reads it today. **Lean: the row for the level in the trait's Counts line only (64-A6);** granting waits for M7.
- **B-8 · The GM's sheet of an unidentified item (pp-3).** After the fix the line holds no value for the GM either, and the GM's item sheet reads the line's copy for its Value row (it adds only the entry's hidden fields). **Lean: the GM's sheet shows the entry's value with its other GM lines** ("Value: 40 herons", as a hidden field not yet told is shown), so the GM loses nothing; built parts only. Alternative: none on the line; the GM reads the value in the rules browser.

**Noticed (for the record, not decisions):**
- 64-D1's caption still says "no toast (an assumption)"; Francis ruled the toast after the redraw ("Yes, a toast"). The ruling wins; the frame's picture is unchanged.
- 64-B2's foot ("Put out", "Got it") was drawn from a description; the built Light pop-up's one act is "Light", none while lit. Only "The rule" is new (pp-15 above).
- A timer's end is logged as the GM's line (status.timerEnd, GM-only in the logged commands); the player's toast comes from the status's end, not from a log line they read.
- eq-1 (a class list accepts a magic weapon's base) is in 07 but not built in the equip check; pp-6's "as today" is read as "as 07 says", and pp-6 builds it.
- 64-A1's "16 in the dark" on the Armour class tile uses the Save tile's unbuilt at-times variant (⚑ B-4).

**Not checked** (each ticket checks its own before building):
- Whether level-up offers the next count of `known.byLevel` today (pp-13).
- `armourClass` against a descending-AC pack (pp-8).
- How a link to something the reader may not see is drawn by the link part in an item's notes (pp-10, story 42).
- The toast's road to the wearer's player on another device: assumed to be the light burnout toast's (a change seen since the last read), not read in detail (pp-16, pp-17).
- Whether any other road carries an item's `value` to a player beyond those listed (pp-3); the database tests are the proof.
- The real packs: no shape here was checked against them beyond what the rulings say; the pack sessions write the new fields.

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
| The save counting | the characters module's save working |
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
| A status's caster, and the figure its length came from | not found: no column and no setter. Already ⚑ B-5b; nothing new for sitting B |
