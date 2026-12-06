---
status: merged to `main` at 49cecec on 2026-11-30 (PR #281). Ruled at sitting B; tickets #267–#279 and #283 (sub-issues of #266). The four test seams approved by Francis, 2026-11-29 ("Yes")
loop: 5b
rulings: docs/design/rulings/loop5-town-2026-11-28.md (l5-1 to l5-5; its "To check"); docs/design/rulings/loop5b-town-a-2026-11-29.md (l5b-1 to l5b-7, l5b-5a; its "Technical, for the spec"); docs/design/rulings/town-shop-numbers-2026-11-29.md (tsn-1 to tsn-6); docs/design/rulings/town-ask-buy-c-2026-11-29.md (tac-6, tac-9, tac-12); docs/design/rulings/town-rest-b-2026-11-30.md (trb-1 to trb-3, sitting B). The rows' own rulings stand as written: ap-8, ap-12, ap-13, ap-15, tn-2, tn-3, tn-5, tn-6, tr-1 (the town's, 2026-11-14, not the toast's), ge-1, pn-1, np-1, fr-1, fr-2, w12-1, w12-2 (2026-11-14); ap-21, ap-22, hx-2, sh-1 (2026-11-15); p2p-3, p2p-8 to p2p-15 (2026-11-18); the eight answers of 2026-11-25 on docs/plans/dec-16-town-carry.md (its ⚑ 1 to 8); the twelve answers of 2026-11-25 on docs/plans/dec-15-save-bonus.md (10 and 12 are used here); l4-2, sf-10, sf-11, sf-13 (loop 4, as built); G-70 (2026-11-02). Piece N: docs/design/rulings/loop5b-wide-book-popup-2026-11-30.md (wbp-1 to wbp-3). Piece I: docs/design/rulings/town-rest-i-2026-11-30.md (tri-1 to tri-4). Piece K1: docs/design/rulings/town-rest-k1-2026-11-30.md (trk-1)
intents: docs/intents/2026-11-29-town-shop-numbers.md (the map numbers). The town's rows have none: they come from page 19's rulings of 2026-11-14 and the plan below. The save's own line is Francis's test of 29 November (docs/design/rulings/player-feedback-2026-11-29.md, "A save's own description")
plans left: docs/plans/dec-16-town-carry.md (TC1 to TC5, TC14, TC8, TC10; kept for the record only); docs/plans/dec-15-save-bonus.md (row 6 and the first line of row 7 only; rows 3 to 5, the rest of row 7 and row 8 stay there, after 5 December)
mockups: december/19-the-town-whole.html, frames TW1, TW1b, TW2, TW2 at 375, TW3, TW4a, TW5 (approved 2026-11-14, ap-8), TW4c, TW12 (2026-11-14, ap-12), TW8, TW8j form (B), TW8k form (B) (2026-11-14, ap-13), TW8g (2026-11-14, ap-14), TW1d (2026-11-15, ap-21). december/23-locations-and-reading-ahead.html, frame LA1 (approved 2026-11-18): it wins where it and page 19 differ. december/54-the-players-town-and-a-place.html, frames 54-1, 54-3 to 54-6 (approved 2026-11-29 with findings 1 and 2, l5b-5) and 54-7 (approved 2026-11-29, one tile a row at 375 px, l5b-5a); 54-2 is not chosen. december/52-a-picture-that-fails-to-load.html, frames 52-1 to 52-3 (approved 2026-11-28 with finding 1, l5-4). december/42-save-bonuses-in-the-number.html (approved 2026-11-25): 42-29 and 42-28's third picture (the ⓘ's place), 42-19's fourth drawing (the pop-up), 42-19 and 42-20 (a save's own line). creation/wide-book-popup.html, frames WB2, WB3 A, WB5, WB6 (approved 2026-11-30, wbp-1 to wbp-3; piece N). Pictures under december/png/
order (l5b-1): if time runs short, cut the save notes first, then TC8, then TC4. Never TC5, TC10, or the map numbers with C6 (one database push). A cut reaching TC14 goes back to Francis. Never TC1, TC2 or TC3 either: TC5 and TC10 stand on them (trb-3). If the town's chain is not whole, the old town screen stays and the GM runs the rest from the book (l5-1)
estimate: 18.5 / 30 / 46.5 builder turns, low / likely / high, before review rounds (sitting A's "as ruled"; the plan's sizes and the designer's guesses; piece N's 0.5 / 1 / 1.5 added 2026-11-30)
---

# Spec: the town, the rest

Loop 5b of the build loop. Francis typed `/to-spec` for it on 29 November. Loop 5's sitting A split the town in two (l5-1): loop 5a, asking and buying, is merged (#226). This is the rest: the town on the GM's place page, a place opened in a wide sheet with eyes on its parts, the GM's stock table, the players' town, and a picture that fails to load. Four rows joined it on 28 and 29 November: map numbers on the places in town, availability in plain words read as "?", a slice of the save notes, and the words about hiding one field of an item.

Three pieces change the database, each with one migration (pieces A, B and K1, trk-1). Each runs on the test project first; the push to the main project is Francis's, all three in one push (tac-12). No other piece changes what is stored or who may read it: no new command and no new permission case are expected (Implementation Decisions). Every example is invented.

## Problem Statement

**The GM's town is the old screen.** Every other place has the place page: the card, the pieces with their eyes, Knowledge, the map. A town still draws the older town screen, so the GM learns two pages and a town has no pieces to show.

**A place in town opens as a small pop-up.** It says what the place does and whether it is open. The book's words for the place, its picture and its keeper are not there, and nothing of it can be shown to the players.

**A player in town sees plain lines.** The places the GM has shown are a list of names with no number and no tap. Nothing says what the party knows of each. Under them stand four plain buttons.

**The GM has no stock table.** The day's stock can be answered one ask at a time from the ask card (loop 5a). The book gives a shop its goods as a table; the app shows none, so the GM cannot see or set the day's stock at a glance.

**A card names a shop without its number.** "At The Reed Market." makes the table search the map by name. And a player cannot ask at a pack's shop at all: Ask for… offers only the setting's shops.

**A thing sold "in towns only" is answered "In stock" by the app.** Where a pack gives a thing's availability as plain words, the app reads it as no availability and answers at once. The GM should decide.

**A picture that fails shows a broken mark.** Or one line with no way to ask again but leaving the page.

**A save's sheet doesn't say what the save is for.** And every save's sheet repeats the same general rule. Francis: each save should carry its own description.

**The pack format promises to hide one field of an item, and the app hides none.** The importer's warning says the field "isn't one of its own fields", which misleads a pack's writer.

## Solution

**The town is a place page.** In a town the GM gets the same card as at any place (page 23), during an expedition and between them. The card adds "Overview" (Safe or Hostile, the cost of living); the town's facts and "About the town" are in Knowledge, with their eyes (l5b-2). Under it, "Places in town": numbered rows, an eye each, "2 of 7 shown", Hide all; then "Things to do" (TW1b).

**A place opens in a wide sheet.** The town's name over the place's heading; the picture and the keeper's box at the left; the description and each part at the right, in the book's format, an eye on each (TW2). A shop's sheet carries its stock (TW3).

**The stock is the book's table.** Item, Price, Availability, Stocked?, the three-position toggle last. Only the things to decide today stand in the table; the rest fold under it. A flip answers for the day, at once, with Undo; Reset puts every chance back on "?" (TW8j, form B).

**A player's town is the players' Scene.** The town's card lists "Places you know": each place the GM has shown, by its map number and name, with its first shown line. A tap opens the place in the wide sheet with only what an eye has opened. "In town" is three tiles: "Ask for…", "Sell…", "Things to do" (page 54).

**A place in town is named by its map number.** "At 3. The Reed Market." on the GM's ask card and the player's answer card. Ask for… offers a pack's shops by their numbered names. A place with no number reads by its plain name.

**Availability in plain words counts as "?".** The ask waits for the GM.

**A failed picture says so.** "The picture couldn't load." with Try again, for the GM and a player alike (page 52).

**A save's sheet opens with that save's own line**, in the pack's words. The general rule is said once, behind an ⓘ at the end of the Saves roll line.

**The warning tells the truth.** For `"fields.<label>"` it says hiding one field is not built yet and to hide the whole block.

## User Stories

**The town on the GM's place page (TC1)**
1. As the GM in a town, I want the same place page as anywhere else, so that I learn one page.
2. As the GM, I want it between expeditions and in Downtime too, where the party stayed, so that the town is one screen whenever I open it.
3. As the GM, I want the card in page 23's order (the trail, the name, the rule's button and Move on, "From the book, for the GM", Knowledge and Rules, the Calls to adventure line, the picture's row, the pieces, "+ Piece", Notes), each once, so that a town reads as any place.
4. As the GM, I want "Overview" on the card, saying Safe or Hostile and the cost of living, so that I see what Knowledge does not say (l5b-2).
5. As the GM, I want the town's facts and "About the town" in Knowledge, as built, with an eye a section, so that the card stays short and I can share a section (l5b-2, sf-13).
6. As the GM, I want the town's Tables on the page, each row with the table's icon and its name in regular weight, opening the table for reading, so that I roll from the book's own tables.
7. As the GM, I want a fact that names an entry to draw its link, so that I open the thing it names. **Cut from loop 5b** (sc5b-1; Piece E); ruled into loop 6 as the Link in text (pw-5, `design/rulings/loop6-popups-wide-2026-11-30.md`).
8. As the GM between expeditions, I want Move on and an eye to open a pop-up that says why nothing happens, and to write nothing, so that I am never left with a dead button.
9. As the GM, I want one accent on the screen ("Depart" in a town; Move on plain), so that the next step is clear.
10. As the GM, I want a town with no facts, no About and no tables to show nothing empty, so that a hamlet's page is short.
11. As the GM, I want a failed read to keep what it had and offer Try again, so that a dropped connection costs nothing.
12. As a player, I want none of the GM's facts, tables, watch or book text sent to my device, so that hidden means hidden.
13. As the GM, I want the watch's box on the card, where TW1 draws it, so that I can find who keeps the peace (trb-1).

**Places in town and Things to do (TC2)**
14. As the GM, I want a pack town's own places listed by their map numbers, "1. The Lantern Chapel", so that the list reads as the map's key (tn-3, p2p-3).
15. As the GM, I want a town with no places of its own to list the setting's shops, services and lodgings, as today.
16. As the GM, I want an eye on each row that shows or hides the place at once, with a toast and Undo, so that one tap puts a place before the players.
17. As the GM, I want "2 of 7 shown" to count everything the players can see, so that the count is honest.
18. As the GM, I want Hide all only while something is shown, hiding exactly what the count covers, in one log line with one Undo (hx-2).
19. As the GM, I want eight rows and then "Show all 40" (three rows on a phone), so that a big town does not bury the page.
20. As the GM, I want a find field once a town passes twenty places, so that I find a place by name (TW12).
21. As the GM, I want a closed place to say "Closed today." on its row.
22. As the GM, I want places still shown from the older town screen under "Still shown from before", counted and hidden by Hide all, and the heading gone once none is shown (TW1d, ap-21).
23. As the GM, I want a very long place name to wrap and its eye to keep its place.
24. As the GM, I want "Things to do" as rows, an entry's note folding under it.
25. As the GM, I want the "Safety and encounters" fact after Things to do, as today, until encounters become one line (TC16).
26. As the GM, I want a failed read of the places to say so with Try again.
27. As a player, I want never to be sent a place's own name where the GM has given it a players' name (pn-1).

**A place opened: the wide sheet (TC3)**
28. As the GM, I want a tap on a row to open the place in a wide sheet beside the folded rail, so that the Scene stays behind it (TW2).
29. As the GM, I want the town's name over the place's heading and the heading once, with its number.
30. As the GM, I want two columns from 960 px when there is a picture or people, and one column otherwise.
31. As the GM on a phone, I want the sheet to take the whole screen: the heading, the picture, then the words (TW2 at 375).
32. As the GM, I want the description and the parts parted by the dotted rule, in the book's format.
33. As the GM, I want "Open today" as a switch on the sheet, at once, with Undo.
34. As the GM, I want a place inside a place listed under "Inside", opening the same sheet with the way back to its parent (TW12).
35. As the GM, I want the sheet to close by its ✕, by Escape and by a tap outside, and focus to go back to the row that opened it.
36. As the GM at 375 px, I want to open a place, close it with Escape, and open a third, each time, so that the sheet never sticks.
37. As the GM, I want a failed read of the words to say so and keep the sheet open.
38. As the GM, I want a pop-up opened from inside the sheet to keep its own form.

**The keeper's box (TC4)**
39. As the GM, I want each person of the place in a box under the picture (last on a phone): "Name—Role", the description, then the pack's lines (np-1, ap-15).
40. As the GM, I want the dash kept on the name's line, so that it never starts a line.
41. As the GM, I want people stacked one under the other at every width (ap-22).
42. As the GM, I want people in the pack's own order, the keeper first where the pack's writer puts the keeper first.
43. As the GM, I want no "Carries" line and no send in the box until a person's sheet exists (l5-3).
44. As the GM, I want a failed read of the people to say so while the rest of the sheet opens.
45. As a player, I want to be sent no person of a place.

**The eyes on a place's sheet (TC5)**
46. As the GM, I want an eye on the description, on each part and on the picture's row, so that I show the players one thing at a time.
47. As the GM, I want a tap on an eye to show that piece to the group at once, with a toast and Undo.
48. As the GM, I want the eye to say its state by its shape and its spoken name, not by colour alone.
49. As the GM, I want to show a piece of a place the party has not entered, while the group is in the town (ge-1).
50. As the GM between expeditions, I want an eye to open "Not shown yet" and write nothing.
51. As the GM, I want the place's one GM line, the pack's one line for the place (shown when it has no description), to carry the crossed eye and "Only you see this." (l4-2, tri-3). **Made plain 2026-12-05 (`docs/design/rulings/fixes-loop-a-2026-12-05.md`, fxl-2; spec `fixes-loop.md`): the words are the eye's spoken name only, never text on the screen; the eye stays.**
52. As the GM, I want every eye 44 px with 8 px between.
53. As a player, I want to be sent only the pieces an eye has opened, nothing once my group leaves the town, and nothing of a place two levels down (tr-1).

**The GM's stock table (TC10)**
54. As the GM, I want a shop's sheet to carry its stock as the book's table: Item, Price, Availability, Stocked? (tn-5).
55. As the GM, I want Availability to show only the die's icon and "x-in-y", or "Always", or nothing.
56. As the GM, I want "Stocked?" as the three-position toggle, last, resting on "?" until I flip it (tn-4).
57. As the GM, I want a flip to answer for today at once, with Undo, so that the next ask for that thing is answered by the app.
58. As the GM, I want the table and the ask card to show the same answer, since they flip the same record.
59. As the GM, I want only the things to decide in the table, with "Always to be had" and "Not sold in a small town" folded under it (form B).
60. As the GM, I want a short shop's table to carry every thing.
61. As the GM, I want a find field over a long table.
62. As the GM, I want Reset to put every thing with a chance back on "?", in one log line with one Undo.
63. As the GM, I want a thing with no chance (a rarity only, a note in words, or sold by size in a town of unknown size) to show an empty cell and "?" (tn-6).
64. As the GM, I want a thing's name to open its entry, where its rarity and where it is sold are said.
65. As the GM at 375 px, I want each row stacked: the name, then availability, price and the toggle on one line (TW8k).
66. As the GM, I want a very long name and a price of 999 coins to read whole.
67. As the GM, I want a failed read of the stock to say so with Try again.
68. As a player, I want to be sent only the lines in stock, never one out or undecided, nor a chance.

**Map numbers (tsn-1 to tsn-6)**
69. As the GM, I want my ask card to say "At 3. The Reed Market.", so that I find the shop on the map (TW8g).
70. As a player, I want my answer card to say "1 heron. At 3. The Reed Market." (TW4a).
71. As a player, I want Ask for… to offer a pack's shops the GM has shown, by their numbered names, beside the setting's shops (TW4c).
72. As a player, I want a shop with no number named by its plain name, with no gap and no placeholder (tsn-3).
73. As a player, I want the number only of a place shown to my group, and nothing of a hidden place (tsn-6).
74. As a player, I want an ask I sent earlier to keep the words it had.
75. As a pack author, I want `pack:check` to fail a shop whose `locationId` names no location of the pack, so that the app can place every shop.
76. As a pack author, I want a note for a shop whose place has no `key` while another place under the same town has one, and a note for two places under one town sharing a `key`.
77. As a pack author, I want a note never to fail a pack.

**Availability in plain words (tac-6)**
78. As the GM, I want a thing whose pack gives its availability as plain words ("towns only") to wait for me, so that the app never says "In stock" for me.
79. As a player, I want such an ask to go to the GM with today's toast and Undo, as any undecided thing does.
80. As the GM, I want a thing with no availability at all still in stock by default (w12-2).

**The players' town (TC14)**
81. As a player in a town, I want the players' Scene, with the town's card and my marching order, so that a town looks like every other place (54-1).
82. As a player, I want "Places you know" in the town's card: a row for each place the GM has shown, its map number and name, its first shown line, and a chevron (l5b-3, tn-2).
83. As a player, I want a place's players' name where the GM gave one (pn-1).
84. As a player, I want no count beside "Places you know" (finding 2).
85. As a player, I want a place not shown to be absent, never a locked row.
86. As a player, I want a closed place to say "Closed today." on its row.
87. As a player, I want eight rows and then "4 more places. Show all 12", on a phone too.
88. As a player, I want "Your GM hasn't shown any places here yet." when the list is empty, and no blank box.
89. As a player, I want still bars while the list loads, so that nothing jumps.
90. As a player, I want a failed read to keep what was there and say "Couldn't load the places you know." with Try again.
91. As a player, I want a tap on a row to open the place in the wide sheet: the town's name over the heading, the picture where it is shown, the description and each shown part (54-3).
92. As a player, I want one column at the reading width when no picture is shown (54-3b).
93. As a player, I want a closed place's sheet to say "Closed today." under its heading (finding 1, 54-3c).
94. As a player, I want a part not shown to leave no gap and no mark.
95. As a player, I want no keeper's box until the keeper's lines have eyes (l5-3).
96. As a player, I want a piece the GM shows to arrive without a reload, and one hidden again to go.
97. As a player, I want "Nothing of it is shown to you now." when everything is hidden again while the sheet is open.
98. As a player, I want "Opening…" while the sheet reads, and "Couldn't open what you know of this place." with Try again when it fails, the sheet staying open (54-6).
99. As a player, I want the sheet to close by ✕, Escape and a tap outside, and focus to go back to the row.
100. As a player on a phone, I want the sheet to take the whole screen and a long name to wrap in its heading (54-4, 54-6).
101. As a player, I want nothing of a place kept once my group leaves the town.
102. As a player, I want "In town" as three tiles, "Ask for…", "Sell…" and "Things to do", each with its mark and one quiet line (l5b-4, 54-7).
103. As a player, I want the tiles two across on a tablet and one a row at 375 px (l5b-5a).
104. As a player, I want "Ask for…" only once a shop is shown, as today.
105. As a player, I want "Things to do" to say "3 here", and no line when nothing is listed; its pop-up still offers "Something else…".
106. As a player, I want each tile to open the pop-up its button opens today.
107. As the GM in my view as the player, I want the same town page, and the tiles' pop-ups to say they are the player's and write nothing, as today.

**A picture that fails to load (TC8)**
108. As the GM, I want a place's picture that fails to load to say "The picture couldn't load." with Try again, in the picture's place, never a broken mark (52-1).
109. As the GM, I want Try again to ask for the picture again, the still block showing while it asks, and the line back if it fails again.
110. As the GM, I want the row's eye to stay live on a failed picture.
111. As the GM, I want the same line under the still block in the picture's pop-up, with its foot's buttons kept (52-2).
112. As a player, I want the same line and Try again on my card, the small square left out (52-3, l5-5).
113. As anyone, I want Try again 44 px and never the accent.
114. As anyone, I want a failed link and a failed file to say the same line.

**The save notes (l5b-6)**
115. As a player, I want a save's sheet to open with that save's own line, in the pack's words, so that I know what the save is for.
116. As a player, I want no such line where the pack gives none; the app writes none.
117. As a player, I want an ⓘ at the end of the Saves roll line that opens the general rule: the roll line, the rule's words and the source, with "Got it".
118. As a player, I want the general rule on no save's sheet while the ⓘ is there, so that it is said once.
119. As a player of a setting with no roll line for saves, I want no ⓘ and the rule on each save's sheet, as today.
120. As a player of a setting with a roll line and no general rule, I want no ⓘ (ruling 10).
121. As a player, I want the ⓘ 44 px, 8 px from its neighbours, with a spoken name, and focus back on it when the pop-up closes.
122. As a player on a tablet at 1,024 px, I want the roll line with its ⓘ on its own row under "Saves".
123. As a player, I want the tiles and the sheet's numbers as they are today; the counted numbers come after 5 December.
124. As the GM opening a player's sheet, I want the same line and the same ⓘ.

**Hiding one field of an item (l5b-7)**
125. As a pack author, I want the importer's warning for `"fields.<label>"` to say that hiding one field is not built yet and to hide the whole block, so that I do not think my secret is kept.

**The builder and the reviewer**
126. As a builder, I want each piece to name its frame and its approval date, or say "none: data and logic only".
127. As a builder, I want each piece's cut rank written, so that a cut needs no new question.
128. As the reviewer, I want the three migrations named, each re-making or replacing a function and touching no data.
129. As the reviewer, I want every example in code, fixtures and tests invented (hard rule 2).

## Implementation Decisions

**Pieces, for the tickets.** Sizes are builder turns, low / likely / high: the plan's for the town's rows, the designer's guesses for the rest.

| Piece | Row | What | Frame (approved) | Cut (l5b-1) | Migration | Size | Order |
|---|---|---|---|---|---|---|---|
| A | Map numbers | The players' town list sends a shown place's map number | none: data and logic only | never | **yes** (1 of 3) | 0.5 / 1 / 1.5 | first; before C and K |
| B | C6 | Availability in plain words counts as "?" | none: data and logic only (TW8j draws the cell empty with "?") | never | **yes** (2 of 3) | 0.5 / 1 / 1.5 | beside A; one push with it and K1's; before J's last check |
| C | Map numbers | The number on the two cards; Ask for… offers a pack's shops | TW8g (2026-11-14, ap-14), TW4a (2026-11-14, ap-8), TW4c (2026-11-14, ap-12); the words carry the stop (tsn-2) | never | no | 0.5 / 1 / 1.5 | after A; before K (the same file) |
| D | Map numbers; #179 | `pack:check`'s one error and two notes; the importer's warning | none: data and logic only | never (the warning's words may wait with G-70's build) | no | 0.5 / 0.5 / 1 | beside any |
| E | TC1 | The town on the GM's place page | TW1, TW1b (2026-11-14, ap-8); page 23 LA1 (2026-11-18) wins; less what l5b-2 leaves in Knowledge | never (trb-3): TC5 and TC10 stand on it | no | 1.5 / 2.5 / 4 | the chain, first |
| F | TC2 | Places in town; Things to do | TW1b (ap-8), TW12 (2026-11-14, ap-12), TW1d (2026-11-15, ap-21) | never (trb-3) | no | 2 / 3 / 4.5 | after E |
| G | TC3 | A place opened: the wide sheet | TW2, TW2 at 375, TW3 (2026-11-14, ap-8) | never (trb-3) | no | 2 / 3 / 4.5 | after F |
| H | TC4 | The keeper's box, the pack's own order | TW2, TW3 (ap-8); ap-15; ap-22 (from the built screen) | **third** | no | 1 / 1.5 / 2.5 | after G |
| I | TC5 | The eyes on a place's sheet | TW2, TW2 at 375 (ap-8) | never | no | 2 / 3 / 5 | after G |
| J | TC10 | The GM's stock as the book's table | TW8j (B), TW8k (B), TW8, TW3 (2026-11-14, ap-13) | never | no | 2.5 / 4 / 6 | after G |
| K | TC14 | The players' town; a place as a player sees it; "In town" as tiles | page 54: 54-1, 54-3, 54-3b, 54-3c, 54-4, 54-5, 54-6 (2026-11-29, l5b-5); 54-7 (2026-11-29, l5b-5a) | **back to Francis** | K1: **yes** (3 of 3, trk-1); K2: no | 3 / 5 / 7.5 | after I, A and C; K1's migration in the one push |
| L | TC8 | A picture that fails to load | page 52: 52-1 to 52-3 (2026-11-28, l5-4) | **second** | no | 0.5 / 1 / 1.5 | not between G and K (the shared picture) |
| M | The save notes | A save's own line; the general rule behind the ⓘ | page 42 (2026-11-25): 42-29, 42-28's third picture, 42-19's fourth drawing, 42-19, 42-20 | **first** | no | 1.5 / 2.5 / 4 | beside any |
| N | Wide book pop-ups (wbp-1 to wbp-3) | A book entry opened as a pop-up, outside the Player tab, centred and fitted 440 to 720 px on a tablet | creation/wide-book-popup.html: WB2, WB3 A, WB5, WB6 (2026-11-30, wbp-1 to wbp-3) | not ruled; beside any | no | 0.5 / 1 / 1.5 | beside any |

**Tickets** (sitting B, sub-issues of #266): A and B #267 (one ticket, two of the migrations; K1's is #278's, trk-1); C #268; D #269; L #270; M #271; E #272; F #273; G #274; H #275; I #276; J #277; K is split, K1 #278 (the players' page, "Places you know", a place's sheet for a player) and K2 #279 ("In town" as tiles; "Where you stay" leaves); N #283. L blocks G: #270 merges before #274.

**The cut order (l5b-1).** If time runs short: M first, then L, then H. Never E, F, G, I, J, or A to D (the map numbers with C6 are one database push; I and J stand on E, F and G, trb-3). A cut that would reach K (K1 or K2) comes back to Francis. None of M, L, H is on the chain, so a cut frees a seat, not a day.

**The chain.** E, F, G, I and K replace the old town screen, one after another (shared files). They reach `main` whole or not at all: a GM's town with no eyes, or eyes with no players' sheet, is worse than the old screen (l5-1). How a half-built chain is held off `main` is the driver's and the builder's. H and J hang on G's sheet. A, B, C, D, L and M run beside the chain, within the Order column.

**Three migrations, named.** Piece A's, piece B's and piece K1's (trk-1), and no other. Each runs on the test project first (`npm run db:push:test`, then `npm run test:db`). The push to the main project is Francis's, all three in one push (tac-12), after the driver has said each in plain words and a backup is taken or confirmed.
- **A, in plain words:** the list of places in town that players read also carries each shown place's map number. The migration drops that one read function and makes it again with the number added, because Postgres cannot add a returned column to a function in place. A function only: no table, column or row is dropped, renamed or deleted, and no stored data is touched.
- **B, in plain words:** the rule that says what a thing reads as before the GM answers is replaced: availability written as words now reads "not decided". One function is replaced. Nothing is dropped, renamed or deleted.
- **K1, in plain words (trk-1):** a new read beside the list of places in town that players read (`scene_town`, unchanged), `scene_town_here`, in its two forms (the reader's own, and the GM's view as a player), tells a player that their group is in a town shown to them, even when no place there is shown yet. It sends the group's number and nothing else: never a place, an entry, a name or a count. Its rule is `scene_town`'s own, less the entries. A function only: no table, column or row is dropped, renamed or deleted, and no stored data is touched.
- If a builder of any other piece finds it cannot be built without a database change, that is a stop and a report to the driver, not a fourth migration.

**No new command, no permission case.** Every write here is a built, logged command: `town.showPlace`, `town.openPlace`, `town.showPiece`, `town.hidePiece`, `place.fromPack`, `stock.set`, `stock.reset`, `town.askFor`. A new logged command needs a row in the database's list of logged commands, so a migration: a stop and a report.

**Every carried screen is a port by hand, never a merge** (the plan's "How it is built"). The stack's new files are copied; its changes to shared files are made again against today's code. Parts are composed from 06's inventory, never copied. A pop-up opened from inside the wide sheet keeps its own form and gets a layout check.

**Piece A: the map number's read (tsn-1, tsn-6). A migration.**
- The players' town list (`scene_town`, in both its forms) also sends, for each shown `place:` entry, that place's map number: the pack location's `key`, kept on the place as `packKey` (04, Place). A `service:` or `lodging:` entry, a place with no `key` and a place made by hand send none.
- The number rides only on rows the read already sends. A hidden entry sends nothing, as today (hard rule 5).
- For a `place:` entry the name sent is the players' name where the GM gave the place one (pn-1). The builder checks this holds today; if it does not, it is put right in the same migration.
- The number reaches a player with the name from the moment the entry is shown, also for a place that has no row of its own yet (piece I makes the row when a piece is first shown). The builder says in `pr-text.md` where the number is read from.
- The migration drops the read function, in both its forms, and makes it again with the added column: Postgres cannot add a returned column in place. Its grants are given again as they were. No data is touched. The function-lineage check's "builds on" lines are kept.
- On the device, a town's place carries its number and the one helper names it (`townPlaceName`, through `keyedName`). The stand-in database sends it too.
- 04's Place line loses "`scene_town` does not send it yet".

**Piece B: availability in plain words (tac-6, tac-12). A migration.**
- An item's `availability` written as plain words (a string that is not empty) reads "undecided", in the device's rule and the database's rule together. The database test that compares the two keeps them in step.
- Unchanged: no availability at all reads "in" (w12-2); the written forms (`where`, `chance`, `rarity`, `note`) read as they do.
- What follows, with nothing more to build: the at-once answer leaves such a thing for the GM at a setting's shop (a pack's shop already answers from the GM's stored answers only); the players' read of what is in stock no longer counts it; piece J's table shows an empty cell and "?" for it.

**Piece C: the number on the cards and in Ask for… (tsn-2, tsn-3; TW8g, TW4a, TW4c)**
- Ask for…'s list of shops is every shop the GM shows: a pack's shops beside the setting's. A pack's shop is known on the player's device from the shown entry's kind, as the town list sends it; a pack's shop entry itself is the GM's and is never read by a player. The builder confirms the kind the GM's list stores for a pack's shop.
- Each shop reads by its numbered name, "3. The Reed Market"; with no number, its plain name (tsn-3).
- The ask is sent with the shop's `place:` key and its numbered name as words. So the GM's flip on the ask card writes the same stock record piece J's table flips (sh-1), and the cards read "At 3. The Reed Market." from the stored words. An ask sent earlier keeps its words.
- The things offered stay the setting's list, as TW4c draws.
- Nothing else on the two cards changes (loop 5a, as built).
- If the built ask refuses a pack's shop, that is a stop and a report.
- 05 (Buying) and 06 (Buy request) are brought up in the same pull request.

**Piece D: the pack checker and the importer's warning (tsn-5, l5b-7)**
- `npm run pack:check`, three checks. **An error**, failing the check: a shop's `locationId` names no location of its pack. **A note:** a shop's place has no `key` while another place under the same town has one. **A note:** two places under the same town share one `key`. A note never changes the exit code.
- Each message names the shop or the places by id, so the writer finds them.
- A shop with no `locationId` at all is the same error (sc5b-4 b): `scripts/pack-town.mjs:142-143`, `if (!place) errors.push(`shops: "${label(shop)}" names no place (locationId), so the app can't find the shop. …`)`.
- The importer's warning for a `gmOnly` entry of the form `"fields.<label>"` changes its words, and `pack:check` prints it: `items: "Grumbling blade" hides "fields.Curse". Hiding one field isn't built yet: on a plain item nothing is hidden. Hide the whole block: "fields".` The warning for any other unknown name keeps its words.
- 07 (§6, shops) loses "`pack:check` (not built yet)". 07's `gmOnly` line is already written (l5b-7).
- The warning's words may wait with G-70's build if this ticket runs short; the three checks may not.

**Piece E: the town on the GM's place page (TC1; l5b-2)**
- A GM in a town gets the place page, during an expedition and between them (in town and in Downtime: where the party stayed). The old town screen leaves the GM's Scene.
- The card is the place's card as built (page 23 wins over page 19: no "Players see", no Rename, no "Pieces" heading, the word button "+ Picture"). Its built parts arrive in a town unchanged and are tested there: the rule's icon button by Move on, "From the book, for the GM", Knowledge and Rules, the Calls to adventure line (shown in a settlement, p2p-15), the picture's row, "+ Piece", Hide all.
- **Overview** stands on the card where TW1 has the facts: Safe or Hostile, and the cost of living as words.
- **In Knowledge only, as built** (l5b-2): the town's facts and "About the town", a section's eye on its heading (sf-13). The card does not repeat them. The rest of TW1 after 5 December.
- **Tables** are the place page's own Tables card, as built for every place. A row carries the table's icon and its name in regular weight (the audit); the builder confirms the built row already does and adds a test in a town.
- **The watch's box on the card** (trb-1), where TW1 draws it: the card's last part. The box is the built one, reused from the old town card, never redrawn; no new frame. It is the GM's only: a player is sent none of it (story 12). A town with no watch draws no box. This replaces l5b-2's "in Knowledge only" for the watch alone: the built Knowledge sheet does not hold it.
- **Cut from loop 5b (sc5b-1):** a fact that names an entry draws no link yet. It needs a new part (a link inside prose, under 44 px) and a drawing; it goes to the next design loop with the pop-up widths (`plans/app-sweep.md`, S-24). User story 7 waits with it; ruled at loop 6's sitting A as the Link in text (pw-5, 2026-11-30), built with loop 6's spec.
- Between expeditions Move on and an eye stay tappable; each opens its pop-up and writes nothing.
- A refresh that fails keeps the page and says so in the players' built row (PL9), `RefreshFailedRow`: `src/app/PartyGroups.tsx:652`, `{gm && refreshFailed && <RefreshFailedRow words={GROUPS_UNREAD} … />}` (sc5b-4 f).
- One accent: in a town "Depart" carries it, as built in the band; Move on is plain.
- States: loading (still bars); a failed read keeps what it had, with Try again; a town with no facts, no About, no tables shows nothing empty; a long town name; 375 px; light and dark; Larger text.
- 06's rows "GM's place page" and "Town screen" are brought up in the same pull request.

**Piece F: Places in town and Things to do (TC2)**
- Under the card's head: "Places in town", a row a place, with the count and Hide all; then "Things to do"; then the "Safety and encounters" fact as built, until TC16.
- A town from a pack with places of its own lists those, in the map key's order, each by its numbered name (`numberedName`; tn-3, p2p-3). A town with none lists the setting's services and lodgings, as today.
- A row: the name, what it does in a few words, "Closed today." when closed, and its eye. The eye is `town.showPlace`, at once, with a toast and Undo.
- The count, "N of M shown", covers everything the players can see of the town's places. Hide all shows only while something is shown (hx-2) and hides exactly that set through the built `town.showPlace`, in one write: one log line, one Undo. If that cannot be done without a new command, it is a stop and a report.
- Eight rows, then "Show all N"; three on a phone. A find field once a town has more than twenty places.
- "Still shown from before" (TW1d): entries still shown that are not in the town's own list, as ordinary rows with their eyes, no number, under the shared small-capitals label; the heading only while one is shown.
- Things to do: the setting's town activities as rows; an entry's note folds under it.
- Between expeditions a place's eye and Hide all still work, as in Downtime shopping (sc5b-4 c); only a piece shown on the town's own visit needs an expedition under way (`src/app/GmTownParts.tsx:144-146`: `const withTown = on && underWay && visit !== null && !townShown;`).
- On a town's page with "Places in town" the right column's Locations card is hidden, as TW1 draws none (sc5b-2). **Not built:** ticket #287; the card still draws at `src/app/GmPlacePage.tsx:514`.
- States: none, one, eight, nine, forty places; a very long name; a place inside a place; a closed place; a failed read with Try again; 375 px; dark.
- 06's row "Town place row" is brought up in the same pull request.

**Piece G: a place opened, the wide sheet (TC3)**
- A tap on a row opens the place in the Sheet's Side variant made wide: a new named variant in 06, "Side, wide". Beside the folded rail from 1,024 px; the whole screen under 700 px.
- The book's heading, once: the town's name over it, the place's numbered name and its kind.
- Two columns from 960 px when there is a picture or people; else one. Left: the picture, then piece H's box. Right: the description and each part, parted by the dotted rule; a shop's stock (piece J); "Open today" as the switch (`town.openPlace`, at once, Undo); "Inside" for a place one level in, opening the same sheet with the way back to its parent.
- A setting's service or lodging opens the same sheet with what it does and its note, as its pop-up says today.
- The heading carries a kind word only for a setting's shop or lodging; a pack's place has none until packs carry one (sc5b-4 h): `src/app/TownPlaceSheet.tsx:97-100`, `place.place.group === 'shop' ? 'Shop' : place.place.group === 'lodging' ? 'Lodging' : ''`.
- On a place's sheet the GM-only line comes first; a place inside a place has no eyes and no Open today (sc5b-4 e): `src/app/TownPlaceSheet.tsx:15-17`, header comment "the pack's one line … stands first with the crossed eye … A place inside a place has no eyes".
- Closed by ✕, Escape and a tap outside; focus goes back to the row that opened it (a test; the shared Dialog does it). At 375 px: open a place, Escape, open another, Escape, open a third; each opens (the audit's finding 4: tried by hand first, fixed if real).
- Three tokens join 06's Design tokens, measured here and not copied from the stack: `--rail-edge`, `--sheet-side-column`, and `--card-widest` unless a token already says 1,120 px.
- States: no description; no parts; twenty parts; a long title; a place inside a place; a failed read of the words (it says so; the sheet stays open); 375 px; an upright tablet (one column); dark; Larger text.

**Piece H: the keeper's box (TC4; l5-3). Cut third.**
- Each person of the place in a box at the left, under the picture; last on a phone. "Name—Role" with the dash kept on the name's line; the description; then the pack's lines. The alignment prints after "Demeanour" only. People stack at every width.
- The pack's own order: the importer keeps each person's position in the pack's list, and the sheet lists a place's people in it. No pack field and no migration; a pack imported before this keeps the order by name until its next import (07, already written).
- No "Carries" line and no send until a person's sheet exists (TC15, after 5 December).
- No eye on the keeper's lines (TC6, after 5 December): the GM reads them aloud.
- The box keeps the watch's look (ap-22: its edge and surface), not TW2's full border (sc5b-4 g): `src/app/KeeperBox.css:1`, "the watch's box (`.place-facts__watch`, its edge and surface) holding a person".
- A failed read of the people says so; the rest of the sheet opens.
- 06 gains the row "Keeper's box".
- Cut: the sheet opens with no people's box, and nothing else changes.

**Piece I: the eyes on a place's sheet (TC5). Never cut.**
- An eye on the description, on each part and on the picture's row, in the sheet's line slot: the built Eye toggle, 44 px, 8 px between, its state said by shape and by its spoken name.
- A tap is `town.showPiece` or `town.hidePiece`, at once, with a toast and Undo. A place in town gets its own row and pieces from its pack entry when one is first needed (`place.fromPack`, built).
- An eye on a part of a place whose row in "Places in town" is hidden shows the row in the same tap (`town.showPlace`, built, the town with it if players don't see it yet): one toast naming both (proposed words, no frame: "Shown: The Lantern Chapel and its description", seen at sitting C); its Undo closes both if this tap opened the row. The database's rule that a part never arrives ahead of its place stays (tri-2).
- The first tap on a place nobody has touched uses the built commands, no migration: up to three lines, all the GM's alone (`town.showPlace`, `place.fromPack`, `town.showPiece`), one toast. If a later step fails, the first is put back, or the toast says what stayed done. The builder says in `pr-text.md` what the log shows (tri-4).
- The GM may show a piece of a place the party has not entered, while the group is in the town (ge-1).
- Between expeditions an eye opens "Not shown yet" and writes nothing.
- Only the place's one GM line carries the crossed eye, with the app's words "Only you see this." (l4-2; as the eye's spoken name only, fxl-2, 2026-12-05), not TW2's label: the pack's one line for the place (`identity`, as the town's list shows it), drawn only when the place has no description, never sent (tri-3). The place's notes stay on the place page.
- The database's cases for tr-1: a player is sent only shown pieces; nothing once the group leaves the town; nothing of a place two levels down; a place made by `make_place_from_pack` then shown through `show_town_place_piece`. The to-dos for later rows (a person, a keeper's line, a notice, the map) stay to-dos.
- Known gap (tri-1): a page reference into a GM's book in a shown piece's words still reaches players (mc-72 unenforced); its to-do stays open, sized after 5 December (10, Later).
- States: all hidden; some shown; a place not entered; 375 px; dark.

**Piece J: the GM's stock as the book's table (TC10). Never cut.**
- In a shop's sheet, the book's table, the shared part 06 lists: the title bar with the goods list's name; heads Item, Price, Availability, Stocked?; striped rows 52 px high.
- Item: the thing's name, a link to its entry. Availability: the die's glyph and "x-in-y", or "Always", or an empty cell; never rarity, size or a note (tn-5, tn-6). Stocked?: the built `StockToggle`, never a copy.
- A flip is `stock.set` for the campaign's day as the clock counts it, at once, with Undo. It is the record the ask card flips (loop 5a).
- A long shop is more than 12 things (`src/modules/requests/stockTable.ts:79`, `SHORT_SHOP = 12`, `:93`, `rows.length > SHORT_SHOP`); a fold holds three or more (`:100-101`, `always.length >= FOLD_AT_LEAST`); an opened fold repeats the table's heads (`src/app/StockTable.tsx:203-205`, a `BookTable` with its own `head`) (sc5b-4 d).
- Form (B): the table holds the things to decide today; "Always to be had" and "Not sold in <size>" are two folded rows under it, still the GM's to flip. A short shop's table carries every thing.
- A find field; "Reset" (`stock.reset`): every thing with a chance back on "?", one log line, one Undo.
- A pack's shop lists its own stock lines, its own availability and price winning (sh-2); a setting's shop lists the setting's things for sale.
- At 375 px the book table's stacked form: the name on its own line, then availability, price and the toggle on one line; at Larger text availability takes the line under the name (TW8k).
- A known gap, kept: no town size reaches the players' read, so a thing sold by size stays undecided for players.
- States: no things; three; sixty; a very long name; 999 of a coin; a town of unknown size; a pack's shop and a setting's; a failed read with Try again; 375 px; Larger text; dark.
- 06's lines for the toggle and the book's table (Code column) are brought up in the same pull request.

**Piece K: the players' town (TC14; page 54). A cut comes back to Francis.** Two tickets: K1 (#278) the page, "Places you know" and a place's sheet; K2 (#279) the tiles and "Where you stay" leaving.
- **K1's migration (trk-1).** A new players' read beside `scene_town`, `scene_town_here` (migration `20261130120000_town_rest_k1_scene_town_here.sql`), in its two forms, sends a signal that the group is in a town shown to that player, with no entry shown. It sends the group's number and nothing else: never a place, an entry, a name or a count (hard rule 5); nothing once the group leaves. `scene_town` is unchanged, so no reader of it, installed apps included, sees different rows. The device knows the town from it, so the empty line and a failed first read can be drawn. Readers of `scene_town` need not ignore anything: it carries no signal (`TownLine`, `TownActions` and the "which page" rule read `scene_town_here` for the town). Shape: the builder's departure (#278), 09 2026-11-30.
- During an expedition, a player whose group is in a town gets the players' Scene, not the old one column (the built test for "which page" changes with it).
- The top is the built players' top; this piece does not change it. If it differs from 54-1, the builder shows it in `pr-text.md` and redraws nothing.
- The town's card, as the players' place card is built (sf-10): the trail, the name, the rule's button, "What everyone knows" and "Rules", the shown description. Then **"Places you know"**, in the card, at the left (l5b-3), with no count (finding 2).
- A row for each place the GM has shown: its map number and name (the players' name where there is one), its first shown line, the chevron; "Closed today." on a closed place's row. In the map number's order; places with no number after, by name.
- A setting's shop or lodging the GM has shown is a plain row: its name and its kind, no chevron and no tap, as the built line (trb-2). It has no number, so it stands among the places with none, by name.
- Eight rows, then "N more places. Show all M", on a phone too. Empty: "Your GM hasn't shown any places here yet." Loading: still bars under the heading. A failed read, offline too: what was there stays, then "Couldn't load the places you know." and Try again.
- A tap opens the place in piece G's wide sheet, read through the built players' read of a town's shown parts: the town's name over the heading; the heading as the GM's; "Closed today." under it for a closed place (finding 1); left the picture where shown; right the description and each shown part, in the book's format; one column at the reading width with no picture. No keeper's box (l5-3). A part not shown leaves no gap.
- The sheet's states, in the built words: "Opening…"; "Nothing of it is shown to you now." when everything is hidden again; a failed read says "Couldn't open what you know of this place." with Try again and stays open, in place of the built "Close this and try again."; a picture only; a long name wraps.
- A piece shown arrives without a reload; one hidden goes. Nothing of a place is kept once the group leaves the town.
- **"In town"** is three tiles (l5b-4, 54-7): "Ask for…" ("Buy something"), "Sell…" ("An item, to a buyer"), "Things to do" ("N here": the things its pop-up lists; no line when there are none). Two across; one a row at 375 px (l5b-5a), and on an upright tablet (820 px) too (sc5b-4 i): the pair needs a 340 px container, `src/app/TownScreen.css:113`, `@container town-actions (min-width: 340px)`. "Ask for…" shows only once a shop is shown, as today. Each tile opens the pop-up its button opens today; no pop-up changes.
- "Where you stay", its pop-up's door and the stay line leave the screen. The command that picks a lodging and the stays already stored are untouched; the morning card stays as built.
- The tile is a new row in 06's inventory, "Town tile": the mark, the name, one quiet line; built once.
- The marching order is as built. The town's map for players is TC19, after 5 December: the right column may hold the marching order alone.
- The GM's view as the player shows the same page; the tiles' pop-ups stay the player's, as built.
- 06 gains the row "Players' town"; its rows "Players' page" and "Lodging picker" and its "Town on Scene" lines are brought up in the same pull request.

**Piece L: a picture that fails to load (TC8; l5-4, l5-5). Cut second.**
- The shared place picture, every place's: where the file does not arrive, the still block keeps the picture's place and, beside or under it, the warning line "The picture couldn’t load." (the app's apostrophe) and Try again, a plain 44 px button. A failed link says the same line: "couldn't be opened. Check your connection." goes.
- Try again asks for the picture again: the still block alone while it asks; the line back if it fails again. No automatic retry is asked for.
- The GM's row (52-1): the eye stays live; while it fails the row does not open the pop-up. The pop-up (52-2): the line under the still block, the foot's buttons kept. The players' card (52-3): the small square is left out and the line goes under the head, with Try again (l5-5).
- The image's own failure is caught; nothing is drawn broken.
- The map's failed line is already built (loop 5a, piece D).
- Cut: the built line stays.

**Piece M: the save notes (l5b-6). Cut first.**
- A slice of `docs/plans/dec-15-save-bonus.md`, a departure from its order with Francis's yes: its row 6, and the first line of its row 7. Nothing of rows 3 to 5 is built: the tile and the sheet's head keep the numbers they show today, and "Modifiers" keeps its built words.
- **A save's own line.** A save's sheet opens, under its head, with that save's line in the pack's words (`saveCategories[].notes`, through the built reader). None where the pack gives none; the app writes none.
- **The ⓘ.** The Saves roll line ends with an ⓘ, 44 px, 8 px from its neighbours, with a spoken name. It opens one pop-up in the book's format: the roll line, the pack's general rule (`saveRule`), the source, "Got it". Focus returns to the ⓘ.
- While the ⓘ is there, the general rule is on no save's sheet. The sheet's other lines stay as built.
- No roll line for saves: no ⓘ, and the rule stays on each sheet, as today. A roll line and no general rule: no ⓘ (ruling 10).
- The pop-up reads the pack's `saveRule` itself, never "the first of the sheet's lines".
- The general rule shown in blocks (`saveRule` as pf-18 blocks) waits for after 5 December (sc5b-3; `10`, Later).
- At 1,024 px the roll line with its ⓘ takes its own row under "Saves". The Scores and Skills headings are unchanged.
- The full sheet's page and the GM's view of it use the same piece and follow (ruling 12).
- 05's save lines and 06's rows Save row, Roll row and Breakdown sheet say which part is built.
- Cut: nothing changes.

**Piece N: the book's entries wider on a tablet (wbp-1 to wbp-3). Joined 2026-11-30.**
- Francis, of creation's Patron step on his iPad: "These boxes should be wider. They are text heavy and there is plenty of screen real estate." Mockup `creation/wide-book-popup.html`, frames WB2, WB3 A, WB5, WB6, approved 2026-11-30.
- **Where (wbp-1).** Every book entry opened as a pop-up (`EntryPanel` with `asSheet`) on every screen outside the Player tab: creation's steps, the Magic tab and Prepare, the Pack tab's Add item, the full sheet on its own. Every other pop-up keeps "beside its button" until sweep row S-24. Kindred, Class and Expertise from 700 px keep their panel beside the list (not a pop-up).
- **Width (wbp-2).** As the Player tab's (fb7-4): it fits its content, `--popup-width-min` (440 px) at least, `--popup-width-max` (720 px) at most, never wider than the screen less its margins. A text-heavy entry comes to 720; a short one (a closed patron) stays near 440. No new token.
- **Place (wbp-3).** Centred on the screen on a tablet, either way up, as the Player tab's. Under 700 px the sheet from the foot, unchanged.
- **Files.** `src/ui/creation.tsx`: `EntryPanel`'s `asSheet` branch sets `CentredPopUpScope` around its `Dialog`, as `BookDetailPopUp` does; no CSS (`.dialog--centred` is built). `src/ui/Dialog.tsx`: the `CentredPopUpScope` comment names its new user (a comment only). One new layout spec under `tests/layout/`.
- A pop-up opened from inside an entry inherits the scope through its portal: Table and Wide keep their place (`Dialog.tsx` excludes them); anything else that moves is a stop and ask. A `SheetScope.Provider value={false}` inside an entry (none found) is a stop and ask. An entry's words held to `--reading-width` leaving a gap at the card's right at 720: reported with a picture, the cap unchanged.
- Not in it: a long entry's head and Pick staying in view while its words scroll (sweep row S-25, unchanged).

**Docs at the build.** 04 (Place: the town list sends the number), 05 (the town screen; Buying; Saves), 06 (Components: GM's place page, Town screen, Town place row, the Sheet's "Side, wide", Keeper's box, the book's table and the toggle, Players' page, Players' town, Town tile, Lodging picker, Buy request, the place picture's failed line, Save row, Roll row, Breakdown sheet, Entry book format (piece N); Design tokens), 07 (§6: `pack:check` built). Each in the pull request of its piece.

## Testing Decisions

The four seams Francis approved (29 Nov, "Yes"). All four exist already; none is new.

| Seam | What it tests | Prior art |
|---|---|---|
| 1. The whole app on the stand-in database (Testing Library) | The GM's town page, the list, the sheet, the eyes and the stock table; a player's town, a place's sheet and the tiles; the number on the cards and in Ask for…; a failed picture; a save's sheet and the ⓘ; who may do each thing | `src/app/townScreen.test.tsx`, `src/app/gmPlacePage.test.tsx`, `src/app/playersScenePage.test.tsx`, `src/app/townRequests.test.tsx`, `src/app/placeCard.test.tsx`, `src/app/locationView.test.tsx`, `src/app/figureSheet.test.tsx`, `src/app/ruleHeading.test.tsx`, `src/app/gmViewScene.test.tsx`, `src/ui/stockToggle.test.tsx`, `src/modules/requests/shopStock.test.ts`, `src/modules/requests/askFor.test.ts` |
| 2. The real database, on the test project | The three migrations; what a player is and is not sent of a town | `supabase/tests/dec-3-town-hidden.test.ts`, `supabase/tests/m5b-6c-town-screen.test.ts`, `supabase/tests/dec-3-w4b-w4c-place-in-town.test.ts`, `supabase/tests/dec-3-w12-shop-stock.test.ts`, `supabase/tests/dec-16-tc12-ask-at-once.test.ts`, `supabase/tests/p4-players-place-card.test.ts` |
| 3. A pack file read as the checker and the importer read it, on invented packs | `pack:check`'s error and two notes; the importer's warning; a place's people kept in the pack's order | `scripts/pack-town.test.mjs`, `scripts/pack-format.test.mjs`, `src/modules/library/packFile.test.ts`, `src/modules/library/packShops.test.ts`, the fixtures under `scripts/fixtures/` |
| 4. The real screen in a browser (layout checks) | Each frame at 375 px and a tablet's width, light and dark, Larger text, long names, 0 and 999 | `tests/layout/townSections.spec.ts`, `tests/layout/townTop.spec.ts`, `tests/layout/stockToggle.spec.ts`, `tests/layout/askCard.spec.ts`, `tests/layout/playersPage.spec.ts`, `tests/layout/playersPlaceCard.spec.ts`, `tests/layout/pictureRow.spec.ts`, `tests/layout/ruleHeading.spec.ts`, `tests/layout/figure-popups-tf.spec.ts`, `tests/layout/gm-view-scene.spec.ts` |

- A good test checks what a person sees or hears, what a command returns, what the database sends, or what the checker prints; never how a part is built inside.
- Each test's purpose is written first, as a plain sentence.
- **Seam 1, the GM's town (E, F).** The GM in Reedmouth sees the place page, during an expedition and between them; the rule's button, the book's row, the Calls line and the picture's row each once; "Overview" reads Safe and the cost of living; a Tables row has its icon and is not bold; between expeditions Move on and an eye open their pop-up and write nothing; one accent. A pack town lists its own places in the key's order, "1. The Lantern Chapel"; a town with none lists the setting's; "2 of 7 shown" counts what players can see; Hide all hides exactly that with one Undo, and is absent with nothing shown; a leftover stands under "Still shown from before" only while shown; a failed read says so with Try again. The watch's box stands on the GM's card, last, with Reedmouth's watch; a town with no watch has no box; a player in Reedmouth is sent none of it (trb-1).
- **Seam 1, the sheet (G, H, I, J).** The title is drawn once; focus goes back to the row on ✕, Escape and a tap outside; open, Escape, open another, Escape, open a third; two columns only with something at the left; a failed read keeps the sheet open. The dash never starts a line; two people the pack lists keeper first are drawn keeper first; no "Carries". A tap on an eye shows the piece with a toast, and Undo hides it; between expeditions it opens "Not shown yet"; the GM line carries "Only you see this." (its eye's spoken name; fxl-2, 2026-12-05); a player's flip of an eye is refused. A flip in the table writes today's answer with Undo; Reset writes one line with one Undo; a thing with no chance shows an empty cell and "?"; a thing with availability in words shows the same (B); the table and the ask card show the same answer; a player's `stock.set` is refused.
- **Seam 1, the players' town (K, C).** A player in Reedmouth gets the players' page; "Places you know" lists the shown places by number and players' name, with no count; a hidden place is absent; a setting's shop the GM has shown reads as a plain row, its name and its kind, with no chevron, and a tap on it opens nothing (trb-2); twelve places show eight and "4 more places. Show all 12"; the empty line; the failed line with Try again. A tap opens the sheet with only the shown pieces; a closed place says "Closed today." on its row and its sheet; no person is drawn; a piece shown arrives and one hidden goes; "Nothing of it is shown to you now."; the failed sheet's Try again. Three tiles; no "Ask for…" with no shop shown; "3 here", and no line with nothing listed; each tile opens its pop-up; no "Where you stay" and no stay line. Ask for… lists "3. The Reed Market" beside a setting's shop; the GM's card reads "At 3. The Reed Market." and the answer card "1 heron. At 3. The Reed Market."; a shop with no number reads by its plain name; an ask sent before keeps its words; the GM's flip on that card and the table's toggle are one record. In the GM's view as the player the tiles' pop-ups write nothing.
- **Seam 1, the picture (L).** A picture whose file fails shows "The picture couldn’t load." and Try again on the GM's row, in the pop-up and on the players' card; Try again asks again and shows the picture once it loads; a second failure shows the line again; a failed link says the same line; the expected words of the built tests change with it.
- **Seam 1, the saves (M).** Fever's sheet opens with the pack's line for Fever; a save with no line has none; the ⓘ opens the roll line, the rule and the source, and focus returns; with the ⓘ no save's sheet shows the general rule; with no roll line there is no ⓘ and the sheets keep the rule; with a roll line and no general rule there is no ⓘ, and no modifier line is shown as the rule; the tiles' numbers are as before; the full sheet's page shows the same.
- **Seam 2.** The town list sends a shown pack place's number, none for a `service:` entry, a place with no `key` or a hidden place; an outsider and another campaign's member read nothing; a place's own name is never sent where it has a players' name. The database's default and the device's agree on every case, a string among them; an ask for a thing with availability in words waits for the GM at a setting's shop. A player is sent only shown pieces of a place in town, nothing after the group leaves, nothing two levels down, no person, no stock line out or undecided (the built cases, re-run). K1's signal (trk-1): an outsider and another campaign's member get nothing; a player in a town with nothing shown gets the signal and no entries; nothing once the group leaves.
- **Seam 3** runs the checker as the command does, on fixture packs written for it: a clean one; a shop naming no location (exit 1, the shop named); a shop's place with no `key` beside a numbered one (a note, exit 0); two places under one town with one `key` (a note, exit 0); an item hiding `"fields.Curse"` (the new words); an item hiding an unknown name (the old words). And the importer keeps three people of one place in the pack's order.
- **Seam 4** holds what a picture holds: every target 44 px with 8 px between; nothing cut or spilling at 375 px; the sheet's edge clears the folded rail at 1,024 px; a pop-up opened from the sheet keeps its form; a 72-character place name and the number 999 wrap; the stock table's stacked rows keep their columns, and a wrapped name's tap never covers the toggle above; the tiles one a row at 375 px and two across on a tablet; the ⓘ at the end of a wrapped roll line, and on its own row at 1,024 px; the failed picture's line beside the thumbnail at 375 px; one accent a screen; light and dark; Larger text.
- **Seam 4, piece N.** One new spec: at 1,180 x 820 and 820 x 1,180 a long book entry (a patron's) opens centred, 720 px wide, its words scrolling inside when taller than the screen; a short one (a closed patron) is between 440 and 720, as wide as its longest line; at 375 px it is the sheet from the foot, the full width; light and dark. Committed checks that measured an entry beside its button change with it; the ticket lists them.
- New layout fixtures go in the layout harness as flags and hold data, not words: a pack town with seven places (one long name, one closed, one inside another), a shop with sixty things, a town with nothing shown, a town with twelve shown, a place with a picture only, a picture that fails.
- Each chain piece adds its own layout spec file, so pieces never meet in one.
- Gallery pictures expected to change: those that hold the GM's Scene in a town, the players' Scene in a town, the picture's row with a failed picture, and the Saves heading with its ⓘ. Each ticket says which.
- Not covered, honestly: no private pack is read by any test, so how many shops sit at a numbered place and how many things give availability in words is known only from the Pack Creator's run of the checker. No test proves the page at a real table.
- The examples are invented ("Reedmouth", "The Lantern Chapel", "Wardens' Hall", "The Reed Market", "Hob Tanner's", "Wren", "herons", "Fever", "Bog folk", "Grumbling blade"): no game IP (hard rule 2).

## Out of Scope

- After 5 December, as the plan lists them: the keeper's lines' eyes (TC6), a person's own sheet (TC15), encounters as one line (TC16), the players' stock list (TC17), the board (TC18), the town's map for players (TC19), the phone's "Depart" (TC20), flat and hand-made towns' foot line (TC21), "About the town" on the card with eyes (TC22), and the rest of TW1 (l5b-2).
- Lodging on the players' screen: "Where you stay" comes back when lodging is drawn (l5b-4; finding 10).
- The save plan's counted numbers: the tile's line, its guards, the heading's line, "Only at times", the stops and the pack's flags (rows 3 to 5, the rest of 7, and 8).
- Hiding one field of an item (G-70): its own row with a migration, after 5 December (l5b-7).
- A map number for a place made by hand or for a setting's shop; an editor for the number (tsn-3, tsn-4).
- The town's map and its pins; asks already sent (not rewritten).
- "The Lantern Chapel (Chapel)" saying the kind twice (page 54's finding 4): one answer for both sheets, after 5 December.
- The What we know page's own failed-picture words: not a place's picture, and no frame.
- Asking and buying (loop 5a, built), but for the shop's name and the shops offered.
- dec-3's ⚑ 2 (a player and the log line of a thing coming in): stays open.

## Further Notes

**Ruled at sitting B** (29 and 30 Nov 2026, `docs/design/rulings/town-rest-b-2026-11-30.md`). Francis approved the spec and the tickets ("Yes"); each ⚑ was the lean, "A".

| Was | Piece | Question | Ruling | ID |
|---|---|---|---|---|
| B1 | E | The watch's box. l5b-2 keeps it "in Knowledge only, as built", but the built Knowledge sheet does not hold the watch: today only the old town card draws it | On the GM's card, where TW1 draws it; the built box reused. No new frame | trb-1 |
| B2 | K | A setting's shop or lodging in "Places you know". It has no number and no parts to show, and page 54 draws only a pack's places | A plain row: its name and its kind, no chevron, no tap, as the built line | trb-2 |
| B3 | E, F, G | The cut rank of TC1, TC2 and TC3. l5b-1 names none. TC5 and TC10, never cut, cannot be built without them, and TC14 needs all five | Never cut, as TC5 and TC10 | trb-3 |

**Ruled at sitting C** (Francis, 2026-11-30). Each line is in its piece above; the words are in 09.

| Id | Piece | Ruling |
|---|---|---|
| sc5b-1 | E | A fact that names an entry draws no link yet: cut; next design loop |
| sc5b-2 | F | Locations card hidden on a town's page with "Places in town"; ticket #287, not built |
| sc5b-3 | M | A save's general rule in blocks (`saveRule` as pf-18 blocks) after 5 December; `10` |
| sc5b-4 | C, D, E, F, G, H, J, K | The driver's settlements inside approved mockups, kept: (a) the builders' words where no frame gave any, (b) to (i) as in the pieces; (j) the database test at a pack shop is ticket #288 |

**Chosen where the rulings are silent** (each counts as ruled unless Francis objects at sitting B or C).
- Between expeditions and in Downtime a player keeps today's one column: no frame draws the players' page there. Its "In town" is the same part, so it shows the tiles too.
- "Places you know" and Ask for…'s shops are in the map number's order; places with no number follow, by name.
- "Things to do"'s "N here" counts what its pop-up lists, without "Something else…".
- Plain words (piece B) means `availability` written as a string that is not empty.
- The tile is a new row in 06, "Town tile" (sitting A left it to the spec).
- Tables in a town are the place page's built Tables card, at the right, not TW1's on the card: page 23 wins (⚑ 1 of 2026-11-25).
- A row is in "Places you know" from the moment the GM shows the place (tn-2), not from its first shown piece. The plan's test sentence said the second; page 54 is newer and wins.
- The importer's new words for `"fields.<label>"` (piece D) are the designer's.

**Pictures owed.** Francis has not seen, and sees built at sitting C:
- Page 54's redrawn parts, each drawn to a pick of his: 54-3c, 54-6 F, and 54-1, 54-4, 54-5 without the count and with the tiles.
- Piece E's card: TW1 less what l5b-2 leaves in Knowledge, with the watch's box last (trb-1).
- A setting's shop as a plain row in "Places you know" (trb-2): page 54 draws only a pack's places.
- Piece H: approved from the built screen (ap-22); shown again as built.
- Piece M on the full sheet's page and in the GM's view of it (ruling 12).
- Every visible piece shows its built screen beside its frame in its `pr-text.md`.

**To check, not to ask.**
- TC12's migration on the main database (carried from 28 November): the driver confirms it.
- The driver says each of the three migrations in plain words when asking Francis to push; one push (tac-12, trk-1).
- TW3's "Services" table on a shop's sheet: the plan's rows do not name it. It is built only if the stack's sheet has it; otherwise it waits, and the `pr-text.md` says so.
- W21's to-do on page references into a GM's book (mc-72): read on 30 Nov (#276's stop): the database does not drop them. Piece I goes ahead with it as a known gap (tri-1); the to-do stays open.
- sf-6b's detail rows are not drawn on a place in town's sheet: none are built there.
- A place made by hand has no number (tsn-4): a known gap.
- Finding 10, to say at the table: nobody can choose a lodging from the screen until lodging is drawn.
- Two rulings share the id tr-1; here it is the town's, of 14 November.
- Page 19's cards draw "At 3 The Reed Market." with no stop: a slip (tsn-2).

**Technical, from sitting A.**
- The chain's shared files: the GM's place page, the party's groups and the town's logic (E, F); the place's sheet, the list and the Dialog's styles (G to J); the players' town with the old town screen (K). The layout harness and the stand-in database are shared by every ticket.
- Piece C and piece K both change the player's town actions: C merges first.
- Piece L changes the picture part the sheet's left column and the players' card draw: it merges before G (#270 blocks #274).
- Piece M touches none of the town's files.
- `--rail-edge` is measured after the rail's own fix, not copied from the stack's 98 px.

**Not checked.**
- No built screen was run for this spec. "As built" is read from the code on `main` (a683267) and the approved frames.
- The stack's branch is in the old repository and was not read: what its sheet does for a setting's service, and whether it draws "Services", are the builder's to read.
- Whether the players' top in a town is built as TW5 draws it.
- Whether the built ask accepts a pack's shop key from a player (piece C stops if not).
- The sizes are guesses; the turn l5b-2 saves and the turn l5b-4 costs among them.
- No private pack was read.
