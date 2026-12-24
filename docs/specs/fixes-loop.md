---
status: built, merged 2026-12-06 (PR #671). Written 2026-12-05; sitting B done 2026-12-05 (Francis: the plain part and the six tickets, "Yes"; SB-8, "A"; SB-1 to SB-7 and SB-9 as written). Tickets filed, parent #653 (#655 to #660; Further Notes). FX7 added after sitting B, on Francis's word on #652 (2026-12-05); it was not part of sitting B's reading. FX7's readings ruled 2026-12-05 (Francis, one at a time, through the driver: a "Clear it", b "Drop it", d "Leave as built"; c stays a caveat; Further Notes, FX7's readings); ticket filed, #669, blocked by #660 (FX6: the shared checker files). Written by the designer from Francis's `/to-spec` of 2026-12-05 (the fixes loop, step 2; no interview, everything ruled at sitting A). The test seams, as Francis agreed them on 2026-12-05 ("Seem right"): seam 1 the app's rules without a screen (`knowledgeParts`; `describeEntry` with `part` and `replaces` hidden and the Slot and Category words; the place card's item detail; the import's missing-picture count); seam 2 the rendered screens (Give… on a Treasure piece; the "Only you see" words gone and the three kept things kept; the Imported panel's row and New campaign's row); seam 3 the pack checker (the arrival-place note and the person-plus-contents note); seam 4 the real-browser layout suite against page 67's frames, at 1180 × 820, the PC and 375, light and dark, Playwright at most `--workers=2`. FX7's seams (not read at sitting B): 1 the creation rules (which classes a method hides; the method row's line), 2 the rendered Class step, Kindred step and method row, 3 the checker's warning and error; no new layout scene. No database test: nothing here needs a migration
loop: the fixes loop (one spec)
rulings: docs/design/rulings/fixes-loop-a-2026-12-05.md (fxl-1 to fxl-9, each one's not-chosen lines, its assumptions, Left open); sitting C, docs/design/rulings/fixes-loop-c-2026-12-06.md (fxl-10 to fxl-14; 09 lines in docs/09-new/fixes-loop.md); 09 lines in docs/09-new/fixes-loop-a.md and docs/09-new/fixes-loop-spec.md. Earlier rulings read with them: sf-8 and pg30-1 (a Treasure piece opened from its words; changed for Treasure pieces, fxl-1), sf-16 (Edit piece behind the arrow), dg-10 (a person who carries things), l4-2, sb4-4 and pg32-4 (the words fxl-2 removes), tri-3 (a town place's GM line), sf-13 and sf-21 (an Area's knowledge and a share's reach; sf-13 widened, fxl-3), p2p-3 and lb-19 (a place's number; an Area's `arrivalId`), of-7 and lb-10 (hidden keys; no screen shows an id), p2p-27 (a pack's pictures arrive with it). FX7: docs/design/rulings/fixes-loop-basic-only-2026-12-05.md (fxb-1 to fxb-5, each one's not-chosen lines); 09 lines in docs/09-new/fixes-loop-basic-only.md; FX7's readings a, b and d, ruled 2026-12-05, are in this spec's Further Notes, their 09 line in docs/09-new/fixes-loop-spec.md; read with ca-3 and cs-6 (a class a method leaves out, picked with the GM's special approval, and the method row's line; changed for a marked class, fxb-1 to fxb-3), cr-7 (the fold), cw-13 (a draft kept on the device) and ct-2 (a kindred's Open classes)
intents: docs/intents/fixes-loop-2026-12-05.md (accepted 2026-12-05; its added item of 5 December is FX7)
mockups: december/67-fixes-loop-sitting-a.html, frames 67-1 to 67-19; 67-14 to 67-19 approved 2026-12-06 (67-14, 67-15, 67-17 and 67-18 by Francis; 67-16 and 67-19 by Claude, Home Two, with the toast above the sheet on a phone); 67-1 to 67-13 approved 2026-12-05: Francis the tablet frames 67-1 to 67-9 (the ruled drawings; one marked "Not chosen" is not approved) and the PC frame 67-10 with one fix ("×12" under "Lamp oil.", fxl-6); Claude the phone frames 67-11 B and 67-12 A, B, D and E with the same fixes. FX7 draws nothing new (the ruling, The mockups): the Class step and the method rows stand as approved, creation/final/02-race-and-class.html and creation/final/01-method-scores-adjust.html (both approved 2026-11-07), a hidden class simply absent. FX7's one new toast (FX7 a) is the built Toast with new words: the designer's, not yet seen by Francis, shown on the built screen at sitting C
order: FX1 then FX2 (both sit on the GM's place card's row). FX3, FX4, FX5 and FX6 share no app file or test with them or with each other (checked by a search of the removed words' uses, 5 December) and run beside them, two or three in flight; the one shared file is the layout harness, where each visible ticket adds its own scene. The build waits for the magic loop's build (Francis's order of 5 December). No ticket holds a migration, so none needs Home One. FX7 shares no app file or test with FX1 to FX5 (creation's rules and its Class step; read from the code, 5 December) and runs beside them. With FX6 it shares the checker's files, each its own lines (`scripts/check-pack.mjs`, `docs/pack-checker.md`, 07), so the two are not in flight together: FX7 (#669) is filed as blocked by FX6 (#660) and starts from the integration branch once FX6 is merged
estimate: 9 / 14 / 21 builder turns, low / likely / high, before review rounds (7 tickets: #655 to #660, and FX7, #669, 1 / 2 / 3; FX7 a's clear, its toast and its Undo are two call sites and a test, inside FX7's figure)
---

# Spec: the fixes loop

Francis played with the newest packs on 5 December and listed ten things. This spec builds what sitting A ruled from them: seven changes to the app and two notes in the pack checker. Loot on the GM's place card gets a **Give…** button. "Only you see this." leaves the screen. An Area's knowledge shows at every place inside it, rooms included. An item's details stop showing machine ids and lower-case words. An item's row on the place card shows its figures. A thing's name is no longer printed twice on its piece. A pack file imported without its pictures says so. And the pack checker gains two notes, so a pack that lists one being twice, or an arrival place not written "0. Arrival", is caught before it reaches the table. Nothing sent to a player's device changes. Every example is invented ("The Sunken Mill" an Area, "2. The Wreck" a place, "Wren" a character, "Flask of marsh-fire" an item).

**Added after sitting B (FX7, on Francis's word of 5 December).** A pack can mark a class as offered only by its own creation methods. The Marsh Chaplain, marked and written for the "Rolled" method alone, is then not offered at all to a player building with "Point buy": not in the list, not in the fold, nowhere to open. A player who picked it under "Rolled" and then changes to "Point buy" has the pick cleared, and a toast says so, with Undo. A class left out and not marked stays as today, in the fold with "Needs the GM's special approval". The pack checker says when the mark can do nothing.

## Problem Statement

**Loot does not say how to hand it out.** A Treasure piece on the GM's place card opens its find sheet from its words and from an arrow that looks like every other piece's arrow, which opens "Edit piece". Francis: "loot should have a button to give to players/party stash. right now you have to click the row which is ambiguos."

**The GM's screens say what is obvious.** "Only you see this." and "Only you see these details." stand under pieces on a screen only the GM has. Francis: "Remove "only you see this" it's obvious."

**An Area's knowledge is missing at most of its places.** It shows only at a place of the type "location" that sits directly in the Area. The newest pack's places are mostly rooms, so their Knowledge sheets leave it out. Francis: "knowledge of the area needs to be in each of it's locations".

**An item's details show machine words.** The pop-up lists "Part" and "Replaces" with raw ids, and "hand" and "weapon" in lower case.

**Some equipment shows no figures.** An item's row on the place card reads the item's `description` only. The packs write what a thing does in `notes`, and a weapon's figures in its weapon block, so "Flask of marsh-fire ×6" stands with nothing under it.

**A thing's name is printed twice.** A Treasure piece whose words are only the thing's name reads "Lamp oil.", then "Lamp oil ×12" under it, as if they were two things.

**A pack imported without its pictures says nothing.** Francis imported a pack's `.pack.json`; its map never showed, and nothing told him the pictures travel in the pack's `.zip`. "the new pack is not displaying the map".

**A pack can list one being twice, and nothing warns.** Written as a person and again as a contents entry, one creature makes two pieces on the place page. And an Area's arrival place is hard to find in a list when each pack names it its own way.

**A class written for one way of building is offered in the other.** A pack that gives two creation methods writes some classes for one of them only. Under the other method the app still lists such a class, in the fold, to be picked with the GM's special approval (ca-3, cs-6), and the method's row announces it. The Pack Creator's scope check of 5 December: these classes should not be there at all.

## Solution

**Give…** (fxl-1; 67-2 A, 67-10, 67-11 B). A Treasure piece with something left to give carries one plain button, "Give…" with the open palm, where its arrow stood. It opens the find sheet exactly as built: one thing, "To a character" and "To the party stash"; a hoard, a row a thing and "Send all". The piece's words stop being a tap, as on every other piece. When nothing is left to give, the arrow is back and opens where the thing went, with "Take it back". Move on keeps the screen's accent.

**No "Only you see this."** (fxl-2; 67-4, 67-13). The two labels are gone from the GM's place card and from over a person's Carries line; nothing takes their place. A hidden piece is told by its closed eye. The GM's line on an item in the Pack loses its lead-in "Only you see this:" and keeps its closed eye and the hidden facts.

| Stays as it is | Why |
|---|---|
| "Only you see this count." on the charges pop-up | another sentence (⚑ 7 B) |
| "Only you see the reaction." and the log's "Only you" (the encounter loop) | another sentence (⚑ 7 B) |
| The crossed eye on a town place's one GM line, and its spoken name | the words were never on screen there (tri-3) |

**The Area's knowledge everywhere inside it** (fxl-3; 67-5 A, 67-12 A). The Knowledge sheet of every place inside an Area shows the Area's part under the place's own: a room, a floor, a building, at any depth. The sheet is the one already approved (KN1). No new screen.

**An item's details read as words** (fxl-5; 67-7 B and C, 67-12 D). "Part" and "Replaces" are never rows, on any kind of entry. "Slot" reads Armour, Shield, Hand or Worn. "Category" reads the setting's own word: "Weapon", "Wondrous item".

**An item's row shows its figures** (fxl-7; 67-3 right, 67-4, 67-10). On the GM's place card: "Flask of marsh-fire ×6", then its weapon figures as the book labels them ("Damage", "Range"; a range in bands as one figure with the pack's own unit word, "Range 10 / 30 / 50 feet", fxl-14), then what it does, held to two lines ending "…" (fxl-10, sitting C; 67-14 to 67-16, approved 2026-12-06); the pop-up keeps the words whole.

**A name printed once** (fxl-6; 67-3 left, 67-4, 67-10, 67-11 B). Where a Treasure piece's words are only the thing's own name, the row under it drops the name: "Lamp oil.", then "×12" and the rule's first words.

**A file without its pictures says so** (fxl-9; 67-9, 67-12 E). After importing a `.pack.json` that names maps, the Rules library's "Imported" panel opens with one row: "4 pictures did not come with this file." and, quiet under it, "A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them." Its accent is "Import the .zip…". New campaign shows the same row under the pack, its button small and plain; the step's own buttons are as built, Next the accent (fxl-13), and Create campaign now is never blocked. A pack file picked under "Import the .zip…" gets its own words (fxl-11); after an Update the panel carries Undo (fxl-12) (sitting C; 67-17 to 67-19, approved 2026-12-06).

**The pack checker's two notes** (fxl-4, fxl-8). `npm run pack:check` notes an Area's arrival place that is not written "0. Arrival", and a place that writes one being as a person and again as a contents entry. The app itself gains no rule for either: it shows what the pack gives.

**A marked class is not offered by a method that leaves it out** (fxb-1 to fxb-5; no new drawing). A class may carry `creationMethodsOnly: true` beside its `creationMethods`. Under a method that list leaves out, the class is not at the Class step at all, and the method's row says nothing of it.

| The class, under a method its `creationMethods` leaves out | At the Class step | On the method's row |
|---|---|---|
| Marked (`creationMethodsOnly: true`) | not listed: not open, not in the fold, no entry to open | no line |
| Marked, and this draft already holds it (kept or opened again from before the pack carried the mark) | kept as picked, in the fold, "Needs the GM's special approval" (ca-3) | no line |
| Marked, picked, and the player then picks a method that leaves it out (FX7 a) | cleared at that tap: "Marsh Chaplain isn't offered with Point buy. Your class was cleared." with Undo, which puts the method and the class back | no line |
| Not marked | as today: in the fold, picked with the GM's special approval | as today: "The Fen Cantor then needs the GM's special approval" |

`npm run pack:check` warns when the mark is set on a class with no `creationMethods`, and faults a mark that is not `true` or `false`.

## User Stories

**Give… on loot (fxl-1)**
1. As a GM, I want a "Give…" button on a Treasure piece, so that I know what a tap does before I tap.
2. As a GM, I want the button where the piece's arrow stood, so that the row keeps its shape.
3. As a GM, I want the button to carry the open palm, so that it reads as the sheet's "To a character" does.
4. As a GM, I want "Give…" plain, never the accent, so that Move on stays the screen's one accent.
5. As a GM, I want "Give…" to open the find sheet as built, so that sending is the same two taps as today.
6. As a GM, I want a single thing's sheet to keep "To a character" and "To the party stash", so that nothing I learned changes.
7. As a GM, I want a hoard's sheet to keep a row a thing and "Send all", so that a strongbox is handed out as before.
8. As a GM, I want a Treasure piece's words to open nothing, so that every piece's words behave the same.
9. As a GM, I want "Edit the piece's words" to stay the sheet's last row, so that I can still change a Treasure piece's words.
10. As a GM, I want a partly sent hoard to keep "Give…", so that I can hand out the rest.
11. As a GM, I want a piece with nothing left to give to show its arrow again, so that the button never offers what is gone.
12. As a GM, I want that arrow to open where the thing went, with "Take it back", so that a wrong send is one tap from undone.
13. As a GM, I want "Give…" back on the piece after "Take it back", so that I can send the thing again.
14. As a GM, I want the rows inside a hoard's sheet to keep their arrows, so that the sheet reads as it did.
15. As a GM, I want a person who carries things to stay as built, her words and arrow opening her sheet, so that her piece is not mistaken for loot.
16. As a GM, I want a Treasure piece with nothing to send to keep its arrow to "Edit piece", so that "Give…" appears only where there is something to give.
17. As a GM, I want "Give…" on a hidden piece as on a shown one, so that I can hand out a thing I never showed.
18. As a GM, I want a send to keep its toast and Undo, so that nothing asks me to confirm.
19. As a GM on a phone, I want "Give…" at 44 px or more both ways and 8 px from the eye, so that I never hit the eye by mistake.
20. As a GM using a screen reader, I want the button to name its piece ("Strongbox: give its things"), so that I know whose loot it is.
21. As a player, I want my own place card unchanged, so that nothing of the GM's button reaches me.

**"Only you see this." goes (fxl-2)**
22. As a GM, I want no "Only you see this." under a hidden piece, so that the card stops saying what is obvious.
23. As a GM, I want no "Only you see these details." under a shown piece's rows, so that the rows follow the words with nothing between.
24. As a GM, I want no label over a person's Carries line, so that it reads as her stat line does.
25. As a GM, I want a hidden piece still told by its closed eye, so that I know what the players have not seen.
26. As a GM, I want the GM's line on an item to read the closed eye and the hidden facts alone, so that the line is shorter and says the same.
27. As a GM, I want "Only you see this count." kept on the charges pop-up, so that a hidden count is still explained where I set it.
28. As a GM, I want the crossed eye on a town place's GM line kept, so that the mark I know stays.
29. As a GM using a screen reader, I want an eye that marks GM-only words to keep its spoken name, so that the mark is not silent.
30. As a player, I want to receive exactly what I received before, so that removing a label reveals nothing (hard rule 5).

**The Area's knowledge at every place inside it (fxl-3)**
31. As a GM, I want a room's Knowledge sheet to show its Area's knowledge under the room's own, so that I read it where the party stands.
32. As a GM, I want the same at a floor, a building and a Location, so that the type of a place never hides the Area's knowledge.
33. As a GM, I want the same at a room inside a floor inside the Area, so that depth never hides it either.
34. As a GM, I want the Area's part under the Area's name, apart from the place's own, so that I know whose knowledge each section is.
35. As a GM, I want each section of the Area's part to keep its own eye, so that I share it from wherever I am.
36. As a GM, I want the line under an unshared section to name how far a share reaches, so that I know before I tap.
37. As a GM, I want an Area with no knowledge to add nothing to the sheet, so that no empty heading appears.
38. As a GM, I want a place outside every Area to show its own knowledge only, so that nothing is invented.
39. As a GM, I want an Area's own sheet to show its knowledge once, so that it is not doubled.
40. As a GM, I want a Region's knowledge still never added, so that the sheet stays the Area's (left open ◈).
41. As a player in a room, I want a section the GM shared for the Area, so that what the party learned stays with us at every place inside it.

**An arrival place reads "0. Arrival" (fxl-4)**
42. As a GM, I want every Area's arrival place to read "0. Arrival", so that I find it in any list.
43. As a player, I want the arrival place to read "0. Arrival" as the GM's does, so that we name it the same way.
44. As a Pack Creator, I want `pack:check` to note an arrival place whose key is not 0 or whose name is not "Arrival", so that I fix the pack before it ships.
45. As a Pack Creator, I want the note to name the Area and the place, so that I find it in the file.
46. As a Pack Creator, I want an Area with no `arrivalId` to earn no note, so that an Area without an arrival place is left alone.
47. As a GM, I want the app to add nothing of its own to the number or the name, so that the screen still matches the pack's map key (p2p-3).

**An item's details (fxl-5)**
48. As a player, I want no "Part" row on an item's details, so that I never read a machine id.
49. As a player, I want no "Replaces" row, so that I never read a list of old ids.
50. As a GM, I want the same in the Rules browser, on every kind of entry, so that no screen shows an id (lb-10).
51. As a player, I want "Slot" to read "Hand", so that the word is written as the app writes its other words.
52. As a player, I want "Category" to read the setting's own word, "Weapon", so that it matches the book.
53. As a player, I want a two-word category to read "Wondrous item", so that a stored "magic-misc" never shows.
54. As a player, I want a category the setting does not name to read the stored word with a capital and spaces, so that it is still readable.
55. As a GM, I want every other row of the details unchanged, so that nothing else moves.

**A name printed once (fxl-6)**
56. As a GM, I want "×12" under "Lamp oil." in place of "Lamp oil ×12", so that one thing reads as one thing.
57. As a GM, I want the rule's words kept after the count, two lines at most on the place card (fxl-10), so that I still read what the thing does.
58. As a GM, I want a piece with any other word ("Lamp oil, in a wicker hamper.") to keep the row's name, so that the row is named where the piece's words do not name it alone.
59. As a GM, I want capitals and a closing full stop not to matter, so that "lamp oil" and "Lamp oil." are the same name.
60. As a GM using a screen reader, I want the row to keep the thing's name ("Lamp oil, 12: read it"), so that "×12" is never read with no name.
61. As a GM, I want a thing with no count to show its rule alone, so that no empty "×" stands.

**An item's row shows its figures (fxl-7)**
62. As a GM, I want a weapon's figures on its row, labelled as the book labels them, so that I can run it without opening anything.
63. As a GM, I want the item's `description` after the figures, two lines at most on the place card ending "…" and whole in its pop-up (fxl-10), so that I read what it does at a glance and all of it in one tap.
64. As a GM, I want its `notes` where it has no `description`, cut the same way, so that the packs as written today show their words.
65. As a GM, I want an item with no figures and no words to be its name and count alone, so that no empty line stands.
66. As a GM, I want a tap on the row to open the item as before, so that the whole text is one tap away.

**One being listed once (fxl-8)**
67. As a GM, I want each being on a place page once, so that I do not count one creature as two.
68. As a Pack Creator, I want `pack:check` to note a person and a contents entry of one place with one stat block and the same words, so that I write the being once.
69. As a Pack Creator, I want the note to name the place, the person and the contents entry, so that I know which to remove.
70. As a Pack Creator, I want two beings that share a stat block and have different looks to earn no note, so that a pair that really is two stays two.
71. As a GM, I want the app to keep one piece for each entry, so that two beings who share a look are never merged.

**A pack file without its pictures (fxl-9)**
72. As a GM, I want the Imported panel to open after I import a `.pack.json` that names maps, so that I learn at once that its pictures did not come.
73. As a GM, I want the row to say how many ("4 pictures did not come with this file."), so that I know what is missing.
74. As a GM, I want "1 picture did not come with this file." for one, so that the words are right.
75. As a GM, I want the row to tell me the pictures are in the pack's .zip, so that I know which file to pick.
76. As a GM, I want "Import the .zip…" as the panel's accent, so that the fix is one tap from the notice.
77. As a GM, I want the .zip's pictures kept with the pack I just imported, so that I do not import the pack twice.
78. As a GM, I want the built toast ("The Sunken Mill imported, with 4 maps.") once they are in, so that I know it worked.
79. As a GM, I want a wrong file refused in plain words with the panel still open, so that I can pick again.
80. As a GM, I want the pack imported all the same, so that a missing picture never blocks its words.
81. As a GM making a new campaign, I want the same row under the pack, so that I learn it there too.
82. As a GM making a new campaign, I want "Import the .zip…" small and plain, Next still the step's accent and Create campaign now never blocked (fxl-13), so that I can carry on without the pictures.
83. As a GM, I want a pack that names no map to show nothing new, so that a setting's import is as quiet as today.
84. As a GM, I want an update from a `.pack.json` to count only maps whose picture the pack does not already keep, so that I get no false alarm.
85. As a GM, I want a .zip with a picture missing to behave as built, each missing picture named with "Add it…", so that the two cases stay apart.

**A class offered only by its own methods (fxb-1 to fxb-5)**
86. As a player building with "Point buy", I want the Marsh Chaplain, marked for "Rolled" alone, absent from the Class step, so that I am not offered a class this way of building does not have.
87. As a player, I want it absent from the fold too, so that I cannot pick it with a note.
88. As a player, I want no entry of it to open at creation, so that I do not read a class I cannot take.
89. As a player, I want a kindred's "Open classes" not to name it under that method, so that the Kindred step promises nothing the Class step lacks (FX7 b).
90. As a player choosing how to build, I want no line about it on the method's row, so that the row says nothing of a class I will never see.
91. As a player, I want a class left out and not marked to stay in the fold with "Needs the GM's special approval", so that nothing else changes.
92. As a player, I want the method's row to keep its line for those unmarked classes, counted without the marked ones, so that the line stays true.
93. As a player building with "Rolled", I want the Marsh Chaplain offered as any class is, so that the mark hides it only where its methods leave it out.
94. As a player whose kept draft already holds the Marsh Chaplain, I want it kept as picked with the approval note, so that the app does not lose my pick.
95. As that player, I want it gone from the list once I pick another class, so that it is not offered anew.
96. As a GM, I want such a kept pick flagged on my approval card as today, so that I still decide it.
97. As a GM, I want a character already made to keep its class and its flag, so that nothing is erased.
98. As a player, I want the step's built line when no class is left to offer ("No class is open to this pick. Go back and change it, or ask your GM."), so that an emptied list still tells me what to do.
99. As a Pack Creator, I want `pack:check` to warn when a class carries the mark with no `creationMethods`, so that I know the mark does nothing there.
100. As a Pack Creator, I want `pack:check` to fault a mark that is not `true` or `false`, so that a typo is caught before the pack ships.
101. As a Pack Creator, I want a class with no mark to earn neither, so that every pack written today checks as it did.
102. As a player who picked the Marsh Chaplain under "Rolled" and then changes to "Point buy", I want the pick cleared and a toast that says so, with Undo, so that I do not carry a class this way of building does not have, and one tap puts my method and my class back (FX7 a).

## Implementation Decisions

Six tickets are filed (Further Notes); a seventh, FX7, was added after sitting B and is filed as #669. The parts and their words are already in 05, 06, 07 and `docs/pack-checker.md`, each marked "ruled, not built"; a ticket's builder removes that mark for what it builds and keeps 06's Code column current.

**FX1. The rows under a piece on the GM's place card (fxl-2, fxl-6, fxl-7).**

- **The two labels go** (fxl-2). "Only you see this." under a hidden piece's GM-only rows, "Only you see these details." under a shown piece's, and the label over a person's Carries line are no longer drawn. Nothing takes their place: no mark, no extra space, no rule. The Carries line itself stays.
- **The spoken name stays.** Where an eye marks GM-only words (a town place's GM line), its spoken name stays "Only you see this." (the ruling's assumption). The string is kept for that use only; no visible text reads it.
- **Count alone** (fxl-6), a named variant of the Detail row (06). One pure rule decides it: the piece's words against the item's name, both trimmed, without regard to capitals, with or without one closing full stop. Equal: the row drops the name and shows the count ("×12") and the rule's first words; its spoken name keeps the thing's name ("Lamp oil, 12: read it"). Any other word in the piece's words: the row keeps its name. No count: the rule alone. No count and no rule: the row keeps its name, so there is still a row to tap.
- **Only Treasure pieces.** The variant is read where the row stands under a Treasure piece. A row in "From the book, for the GM" and a row under any other piece keep their name.
- **An item's row** (fxl-7). The item's detail is, in order: the weapon block's figures, then the first words of `description`, else of `notes`: on the place card, two lines at most, ending "…" (fxl-10, sitting C). What the row shows today from the item's other fields stays as built.
- **The figures** are Damage and Range, labelled and written as the item's own sheet writes them, through that sheet's reader. **One exception** (FX1 ⚑ 1, "Bands as one figure", ruled 2026-12-06): a range set out in bands, which that reader writes only as lines of its own, is one figure by the row's own reader, each band's far end and the pack's own unit word ("Range 10 / 30 / 50 feet"; fxl-14: no short forms); a range the bands' reader cannot trust is no figure. A weapon with no range shows Damage alone. Other weapon keys (qualities, hands) are not on the row. (Which figures, and a weapon whose figures sit in its modes: SB-6.)
- **"First words"** is the Detail row's built cut for a rule, unchanged.
- **Nothing sent changes.** The place card's Detail rows are the GM's read; no player read is touched.

**FX2. Give… (fxl-1).** After FX1: the same row.

- **The Give variant of a piece's row** (06, Room GM layer). It composes the Stacked button, secondary, the `open-palm` icon, the word "Give…", at the part's own size. Its spoken name carries the piece: "Strongbox: give its things". The row's columns are the words, the button, the eye; the button is 8 px from the eye.
- **When it shows.**

| The Treasure piece | At the right of its words | A tap there |
|---|---|---|
| Something left to give (one thing unsent; a hoard with a thing unsent, partly sent included) | Give… | the find sheet, as built |
| Everything sent | the arrow | the find sheet as it stands once sent: where it went, "Take it back", "Edit the piece's words" |
| Nothing to send (words only) | the arrow | Edit piece, as every other piece |

- **The words open nothing** on a Treasure piece. The find sheet keeps "Edit the piece's words" as its last row.
- **The sheet is untouched:** its rows, their arrows, "Send all", "Sent to Wren.", "In the party stash.", "Take it back", every toast and Undo.
- **Not on a person.** A person who carries things keeps her words and arrow, which open her sheet (dg-10, ⚑ 5 A).
- **The eye does not matter:** a hidden Treasure piece carries Give… as a shown one does.
- **No command changes.** The sends, their Undo and their permission cases are as built.
- **A phone** (67-11 B): the Stacked button at its phone width, 44 px or more both ways, 8 px from the eye; the words wrap beside it.

**FX3. An entry's details, and the GM's line on an item (fxl-5; fxl-2's lead-in).** One ticket: both sit on the item's sheet.

- **`part` and `replaces`** join the keys the details reader hides (of-7). They are the entry's own top-level keys; the reader already hides its bookkeeping keys at that level only, and that is unchanged. One reader serves the item's sheet, the Rules browser, the GM reference, the log and the stash's words, so one change reaches every kind of entry.
- **Slot.** An item's `slot` reads the app's own word: `armour` Armour, `shield` Shield, `hand` Hand, `worn` Worn. A stored word outside the four reads with a capital first letter.
- **Category.** An item's `category` reads, in order: the category's `singular`; its `name`; the stored word with a capital and its dashes as spaces.
- **One function for a category's word.** The rule already exists on the Player screen (the word an emptied "Appears as" reads) and in the database. It is lifted to one shared function and both callers read it; it is not copied. The details reader is given it by its caller, as it is given the reader of other entries' names today; called without one, it uses the last fallback.
- **Where the category's word comes from.** In a campaign: the campaign's rules sets, the highest in the stack that names the category. In the Rules library, with no campaign: the browsed pack's own rules sets (SB-5).
- **Other lower-case stored words** (an armour's type, a kind) are left as they are ◈.
- **The GM's line on an item** (pg32-4) loses "Only you see this:". The line is the closed eye, then the hidden facts joined by commas, with a closing full stop; its first letter is a capital (SB-7). The line still shows only where something is hidden. "Only you see this count." is untouched.

**FX4. The Area's knowledge at every place inside it (fxl-3).**

- **The rule** (`knowledgeParts`): a place's Knowledge is its own part, then the part of **the nearest Area above it in its chain**, whatever the place's type and however many places stand between. An Area's own sheet, a Region's and a place with no Area above it have no second part.
- **The sheet** is KN1 as built and approved: the place's own under its name, the Area's under the Area's name, each section with its own eye. No fold on the card.
- **An Area's section.** A share of it reaches the party at every place inside the Area, at any depth, and its lines name the Area ("Shared with the party: all of The Sunken Mill"). As built; no change.
- **A place's own section, two levels down: it stays as built (SB-8, ruled A at sitting B, 2026-12-05; the gap is `docs/11-modelling-gaps.md`, G-294).** 05 and 06 say a place's own shared section reaches "every place in its Area" (sf-21). As built, it reaches the places beside it under the same parent and the places inside it, and its "Not shared. A share reaches…" line names that parent. In an Area whose places all sit directly in it the two are the same. For a room on a floor they are not: the share reaches that floor's rooms, not the Area's other floors. This spec leaves it as built and changes neither the read nor the line; widening it is a migration and changes what a player's device receives.
- **No migration: read from the SQL, not run.** The players' read of a shared section (`public.knowledge_for_players`, as last written in the renamed-place-reads migration of 3 December) reaches a share through every place above the party's place, up to eleven levels, with no test of a place's type. So a room already receives its Area's shared sections; only the GM's sheet kept to "location". The ticket adds no database test; the built ones still run in CI.
- **What a player's device receives does not change.** It already received them.

**FX5. A pack file imported without its pictures (fxl-9).**

- **Which pictures are counted** (settled here; SB-1). The count is of **the maps the pack names whose picture is not kept with the pack once the import ends.** A pack's `images` may be of four types (map, handout, art, crop); the app reads and keeps maps only, and leaves the other three out at read, saying so once. A .zip import keeps maps' pictures only. So a handout, an art picture or a crop is not counted: the .zip could not bring it, and the row would promise what the app cannot do. When the app starts to read another type, it joins the count.
- **One pure function** gives the count from the read pack's maps and the maps whose picture is kept. The words: "1 picture did not come with this file." · "4 pictures did not come with this file."
- **When the row shows.** The imported file was not a .zip, and the count is 1 or more. A fresh import keeps nothing yet, so the count is the maps the pack names. An Update keeps the pack and its pictures, so only maps with no kept picture are counted (SB-2).
- **The Pictures left behind variant of Import result** (06). The same Side Sheet as IM1b, "Imported" over the pack's name ("Updated" after an Update): the ticked row for the file with "The pack: …", then one row with the warning sign, the count's sentence, and quiet under it "A .pack.json holds the pack's words only. Its pictures are in the pack's .zip: import that file to bring them." The foot's one accent is "Import the .zip…", the primary Button with no icon, as 67-9 draws it (FX5 ⚑ 2, fix round; at its own width on a phone). After an Update its foot also carries Undo at its start (fxl-12, below). The panel stands in place of the import's toast, as IM1b does.
- **"Import the .zip…"** (SB-3) picks one file. The .zip is read as a bundle; where it holds the same pack, its pictures are kept with the pack already imported, through the built picture command. The pack's words are not imported a second time: no preview, no second row in the library.

| The picked file | What happens |
|---|---|
| The pack's .zip, every picture in it | the panel closes; the built toast "The Sunken Mill imported, with 4 maps." |
| The pack's .zip, a picture missing from it | the panel becomes IM1b as built: each missing picture named, "Add it…"; after an Update, IM1b also carries Undo at its foot's start (⚑ C-3) |
| A pack file (JSON or Markdown) | "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." (fxl-11; ⚑ C-1: B; the pack's own name in place of "The Sunken Mill"); the panel stays |
| Any other file that is not a .zip (a photo too), or a .zip that cannot be read | the built message for it, the damaged-zip words, with none of its own (⚑ C-2, ruled no); the panel stays |
| A .zip of another pack | "That .zip holds another pack. Pick The Sunken Mill's .zip."; the panel stays |

- **"The same pack"** is told by the pack's own id in its `meta` (the id a pack is named by in another's `requires`). A .zip of another version of the same pack is taken: its pictures are found by each map's `file` path, and one it lacks is a missing picture as above. So is a file that the .zip's own pack keeps as another type (a map or a diagram there, a picture here; #2082).
- **New campaign.** The same warning row under the pack's row once the import is saved, with "Import the .zip…" as a small secondary. The step's buttons are as built: Next keeps the accent, Create campaign now is quiet, neither is blocked (fxl-13). Once a .zip of the pack is read there the row goes; a picture it lacks is asked for at its place, as a bundle's is today on that screen.
- **Only at the import** (SB-4). The row shows when the import ends, and on New campaign until that screen is left. The library's list does not mark the pack afterwards.
- **A .zip with a picture missing** is IM1b as built; after an Update ("Updated") it carries the same Undo, from the same part, in place of the Update's toast (⚑ C-3, ruled yes 2026-12-06; widens fxl-12; not drawn, the part is the same).
- **Undo after an Update** (fxl-12, sitting C; 67-18, 67-19 B and C, approved 2026-12-06). The Pictures left behind variant opened by an Update ("Updated") carries Undo at its foot's start: the small secondary Button with the turned-back arrow, the Update's own Undo (`updateWithUndo`). It lasts while the panel is open (✕ or Escape ends it). Tapped: the Update is undone; an Undo that fails or is stale: the built error toast, the panel stays. A first import's panel has no Undo. **Ruled yes with the frames (the designer's additions 1 and 2, 2026-12-06):** after the tap the panel closes with the toast "The Sunken Mill's update was undone." (no Undo); after the .zip is read, the toast that replaces the panel carries the Update's Undo, as an Update from a .zip with every picture has it; on a phone the panel asks for a toast above its top edge (`data-toast-above`, K22d), so an error toast does not cover its foot (67-19 A; critique finding 14; approved by Claude, Home Two, 2026-12-06).
- **No new command, no migration.** Pictures are kept by the built command; the read of which pictures are kept is the owner's read of their own pack's pictures (03).

**FX6. The pack checker's two notes (fxl-4, fxl-8).** Logic only; notes among the Format notes, never refusals; the exit code stays.

- **An arrival place not written "0. Arrival"** (beside the built Area notes). For each Area whose `arrivalId` names a place of the pack: a note when the place's `key` is not 0 (written as a number or as text), when its `name` is not "Arrival", or when it writes a `playerView.name` that is not "Arrival" (the name ruled after the sitting; SB-9). The note names the Area and the place and says what to write. An Area with no `arrivalId`, or one the built notes already fault, earns none of these.
- **One being written twice.** For each place: a note for each pair of a person its `playerView.people` names and one of its `contents` entries, where both use one stat block and carry the same words. "The same words" is the look each writes (the person's as the place gives it, else the person's own; the contents entry's `appearance`), compared trimmed, without regard to capitals or a closing full stop. A contents entry of one being (a count of 1, or none) with no `appearance` counts as the same words: that was the case of 07's struck fallback line (the designer's reading; SB-9). A contents entry of several ("×6") with no look earns no note: a person and six of her kind are seven beings. The note names the place, the person and the contents entry, and says to keep one.
- **No note** for two beings of one stat block with different looks, for a person with no stat block, or across two places.
- `docs/pack-checker.md` loses "ruled, not built: no script yet" on both lines and names each script; 07's two "(**not built**)" marks go.

**FX7. Basic-only classes (fxb-1 to fxb-5).** Added after sitting B. "Basic-only" is the ticket's nickname only: the app reads no method's name, and every word on screen is the pack's. No new part: a class leaves two lists. One set of new words, the toast of FX7 a.

- **The field** (07, classes). A class may carry `creationMethodsOnly` beside `creationMethods`. The app reads `true` and nothing else; any other value is "not marked". The importer keeps it as written, as it keeps every class field.
- **One rule, one pure function** (creation's rules). A method *hides* a class when the class is marked, its `creationMethods` is a list with at least one id, and the list does not hold the method's id. With no method (a pack that gives none) nothing is hidden. Every caller below reads this one function.
- **The Class step.** The step's list, from which both the open rows and the fold are made, leaves out every class the method being played hides, but for the class this draft holds. `classesFor` already drops a left-out class from the open rows; the fold is where it comes back today, so the rule is applied before both. With no row there is no entry to open.
- **A held class** (fxb-4). A draft whose own class its method hides keeps it: its row in the fold, picked, with "Not with Point buy" and "Needs the GM's special approval"; the review's card and the GM's flag as today. `whyNotOpen`, the fit line and the special-approval record are not changed: they are what a held class reads. Once the player picks another class, the class leaves the list; that pick's toast keeps its Undo, which puts the draft back as it was, the held class with it. Taking the held pick off (a tap on its Picked ✓) also removes it from the list, and as built that tap shows no toast, so there is no way back to it (FX7 d, ruled "Leave as built").
- **How a draft comes to hold one.** Only by being opened again: kept on the device (cw-13), or opened from the review (Change), from before the pack carried the mark; a kept draft that comes back under another method than it was left with is read the same way (Honest caveats). The player's own change of method never leaves one held: it clears the pick (next).
- **A method picked that hides the draft's class** (FX7 a, ruled "Clear it"). On How to build, a tap that picks a method (its row, or Pick in its entry) which hides the class the draft holds takes the class off and shows a toast with Undo: "Marsh Chaplain isn't offered with Point buy. Your class was cleared." (the class's name, the method's name; the designer's words, for sitting C). The rule is on the method being picked, so it holds from no method, from another method, and for a held class alike. Undo puts the method and the class back as they were before the tap (the method may have been none), on How to build. Today a method's tap shows no toast and has no Undo, and that stays for every tap that hides nothing: taking a method off (no method hides nothing), or picking one that offers the class. Only a hidden class is cleared: an unmarked class the method leaves out stays picked, with its note (ca-3). The clear takes the class alone, as a tap on its Picked ✓ does and as a change of kindred does for a kindred's own class (cs-4): trades and the patron are not reset, so Undo finds them as they were. After the clear the class has no row at the Class step.
- **The method's row** (fxb-3). `methodLeavesOut` leaves marked classes out of its names and its count. Left out, one marked and one not: "The Fen Cantor then needs the GM's special approval". Only marked ones: no line. A held class makes no exception here.
- **A kindred's Open classes** (FX7 b, ruled "Drop it"). On the Kindred step, a kindred's entry names its open classes as chips, each opening the class to read (ct-2). A class the method being played hides is not a chip, as a class whose optional rule is off is not (ct-10); the draft's held class stays one.
- **Nothing left to offer.** Where every class is hidden or closed, the step shows its built line: "No class is open to this pick. Go back and change it, or ask your GM."

| Stays as today | |
|---|---|
| A class a method leaves out, not marked | in the fold, picked with the GM's special approval; the method row's line (ca-3, cs-6) |
| An unmet requirement; a class a kindred's soft limit allows | the special-approval note (ca-3) |
| A class a kindred's hard limit closes | the fold's "Not open to <kindred>" row, Ask the GM (cr-7) |
| The order of the rows | cs-38 |
| A character already made | its class and its flag (nothing erased) |
| The Rules browser and the Rules library | the class is read there as any entry: it is not hidden data (hard rule 5 does not come into it), only not offered |
| The command that makes a character | takes the class as today; a held pick is a rightful one, so no server rule refuses a marked class |

- **The checker** (fxb-5), two lines for a class entry, read as its own file writes it:

| The class writes | `pack:check` says | Exit code |
|---|---|---|
| `creationMethodsOnly: true`, and `creationMethods` missing, not a list, or empty | a warning among the Format notes, naming the class: the mark does nothing without `creationMethods`; name the methods that offer the class | unchanged |
| `creationMethodsOnly` present and not `true` or `false` | an error among the Errors, naming the class: it should be true or false; the app reads only `true` | 1 |
| `creationMethodsOnly: false`, or no mark | nothing | unchanged |

- **The error is the one check of this loop that can change the exit code** (FX6's two are notes). fxb-5 rules it an error; the built check of an option's `manual` that is not true or false is only a note, and is left as it is.
- **The shared creation fixture** (`scripts/fixtures/`) and the layout harness's pack stay unmarked, so no built test or picture moves.
- **Docs.** The builder removes "ruled, not built" from 05, 06, 07 and `docs/pack-checker.md` for what it builds, names the script in `docs/pack-checker.md`, and keeps 06's Code column current (Option row, Fit line).
- **Seen as built.** No frame draws a class left out by a method (the ruling, The mockups). The ticket's `pr-text.md` shows the built Class step and How to build under each of two methods, for sitting C.
- **No command, no migration, no permission case.** What a player's device receives does not change.

**The older specs, changed here by fxl-2.** `docs/specs/scene-pack.md` (stories 11 and 12; "The label is one of two words"; row 1 of its plain table; its testing table), `docs/specs/dec5-gaps.md` (story 53; row 3 of its plain table) and `docs/specs/town-rest.md` (story 51 and its two later lines: the words are the eye's spoken name only) each carry a short note pointing to fxl-2, written in the same commit as this spec.

**Not in any ticket; a builder who needs one stops and writes a scope check.**

- A command, a migration, a permission case or a dependency.
- Anything that changes what a player's device receives.
- A rule in the app for an arrival place's number or name, or one that merges two pieces.
- A mark, an eye or a new word where the labels stood.
- "Give…" on a person's piece or on a row inside a hoard's sheet; any change to the find sheet's words.
- A fold for the Area's knowledge on a place card; a Region's knowledge.
- A capital on any stored word but Slot's and Category's.
- A mark on the library's row for a pack whose pictures are missing; reading handouts, art or crops.
- FX7: words where a hidden class stood ("isn't offered this way", fxb-3 A, not chosen); clearing the pick of a draft opened again (fxb-4 A, not chosen; the clear of FX7 a is at the player's own change of method only); a toast when a held class is taken off (FX7 d, not chosen); a hidden class as a chip on the Kindred step (FX7 b, not chosen); hiding a class that is not marked (fxb-2 A, not chosen); a mark on a method's choice; a check that `creationMethods` names real methods.

## Testing Decisions

A good test checks what a GM or a player sees and what a tap does: which rows show, what a button says and opens, what a notice reads. Never internal shapes. Each test's purpose is written first as a plain sentence. Every pack, place, person, item and number is invented.

**Seam 1: the app's rules without a screen** (unit tests; prior art: the place knowledge tests, the details reader's tests, the place card's lines-at-hand tests, the pack import tests).
- `knowledgeParts`: a room directly in an Area gets the Area's part; a room on a floor in an Area gets it too, two levels down; a floor and a building get it; a Location still does; an Area's own sheet has none; a place with no Area above it has none; a Region is never added; the nearest of two Areas is the one used; the reach named for an own section is as built (its parent), also two levels down.
- `describeEntry`: `part` and `replaces` give no line on an item, a stat block, a table and a class; a nested row is untouched; Slot reads Armour, Shield, Hand and Worn, and an unknown word with a capital; Category reads the `singular`, else the `name`, else the stored word tidied ("magic-misc" to "Magic misc"), and with no reader given, the last; every other row is as before.
- The category's word: one function, tested once, read by both callers.
- The place card's item detail: a weapon's Damage and Range, then `description`; `notes` where there is no `description`; `description` wins where both are written; no figures, the words alone; neither, the name and count alone.
- The name rule: "Lamp oil.", "lamp oil" and "Lamp oil" against the item "Lamp oil" drop the name; "Lamp oil, in a wicker hamper." keeps it; no count shows the rule alone; a count of 999 reads "×999".
- The import's count: four maps and none kept is 4; one is 1; no map is 0; two handouts and a crop beside one map is 1; an Update with three of four kept is 1; a .zip never shows the row.
- FX7, which classes a method hides (prior art: the creation rules' tests, `creation.test.ts` and `creationSteps.test.ts`): marked and left out is hidden; marked and named by the method is not; left out and not marked is not; a mark of `"yes"` or `1` is not a mark; marked with no `creationMethods`, or an empty list, is never hidden; no method hides nothing; a method the campaign sets hides as one the player picks does.
- FX7, the method row's line: one marked and one unmarked left out names the unmarked alone; two marked and three unmarked reads "3 classes then need…"; only marked gives no line; two same-named classes, one marked, still name the other (sn-1).

**Seam 2: the rendered screens** (component tests; prior art: the found treasure, hoard sheet, edit piece and place card tests; the GM's view of the Pack, reveal and face tests; the person sheet and place details tests; the town sheet's eyes test; the pack import and pack load tests).
- Give…: on a Treasure piece with a thing unsent the button shows and the arrow does not; a tap opens the find sheet; a tap on the piece's words opens nothing; after the send the arrow is back and opens "Take it back"; after "Take it back" the button is back; a partly sent hoard keeps the button; a hoard's rows keep their arrows; a person's piece has no button; a Treasure piece with nothing to send keeps its arrow to Edit piece; the button's spoken name names the piece.
- The words: "Only you see this." and "Only you see these details." are nowhere on the GM's place card, under a hidden piece, a shown piece or over a Carries line; the GM's line on an item has no "Only you see this:" and still lists its facts after the closed eye; "Only you see this count." still shows on the charges pop-up; the town place's eye keeps its spoken name.
- The existing tests that assert the removed words are changed in the same ticket, each to assert the words are gone.
- The Knowledge sheet at a room: the place's own part, then the Area's under the Area's name, each section with its eye.
- The item's sheet: no Part and no Replaces row; "Slot Hand"; "Category Weapon"; a two-word category.
- The Imported panel: the row with "4 pictures…" and its quiet line, the accent "Import the .zip…"; "1 picture…"; a pack with no map opens no panel; the .zip picked, the toast and the panel closed; a .zip with one picture missing turns the panel into IM1b (after an Update, with the Undo, ⚑ C-3); another pack's .zip is refused with the panel open.
- New campaign: the row under the pack with the small secondary; Next keeps the step's accent (fxl-13) and Create campaign now works with the row showing.
- FX7 (prior art: the creation shell's tests, which assert the method row's line today; the kept-creation and creation review tests): under "Point buy" the marked Marsh Chaplain is in neither the open rows nor the fold, and the unmarked Fen Cantor is in the fold with its note; under "Rolled" both are offered; the method's row has no line for the marked class and keeps the unmarked one's; a kept draft that holds the Marsh Chaplain under "Point buy" opens with it picked in the fold with the approval note, and after another pick it is gone and that pick's Undo brings it back; taken off by its Picked ✓ it is gone, with no toast (FX7 d); the cleared pick (FX7 a): the Marsh Chaplain picked under "Rolled", then "Point buy" picked on its row, shows "Marsh Chaplain isn't offered with Point buy. Your class was cleared." and the Class step has no row for it and nothing picked; Undo puts "Rolled" and the Marsh Chaplain back; the same from Pick in the method's entry; from no method, Undo leaves no method picked and the class back; a kept draft's held class is cleared the same way when a method that hides it is picked; the unmarked Fen Cantor picked and "Point buy" then picked stays picked with its note, and no toast shows; a change to a method that offers the class, and a method taken off, show no toast; a kindred's Open classes has no chip for it under "Point buy" and has one under "Rolled"; every class marked and left out shows the step's built line; the GM's approval card still flags a held pick. Messy: a 44-letter class name (in the toast too), a pack of 0 classes and one of 40.
- Messy: a 44-letter piece name beside Give…; a hoard of 0 left and of 999; a category with no name in the setting; a room with a long Area name.

**Seam 3: the pack checker** (`scripts/*.test.mjs`; prior art: the Area notes' tests, the repeated-sentence and treasure-items tests).
- The arrival note: key 3, name "Arrival"; key 0, name "The Sluice"; `playerView.name` "The Sluice"; key `0` as a number and as text earn none; an Area with no `arrivalId` earns none.
- The pair note: a person and a contents entry with one stat block and the same look; the same with no `appearance` and a count of 1; no `appearance` and a count of 6 earns none; different looks earn none; different stat blocks earn none; the same pair across two places earns none.
- A pack with neither earns neither note, and the exit code is unchanged.
- FX7 (prior art: the class limits' and the `manual` checks' tests): the mark with no `creationMethods`, with an empty list and with one that is not a list each earn the warning, naming the class, and the exit code stays; the mark as `"true"` or `1` earns the error and the exit code is 1; `true` beside a list, `false`, and no mark earn nothing; the built creation fixture earns neither.

**Seam 4: the real-browser layout suite** (`tests/layout/`; prior art: the GM's Scene, find card, place details, person's Carries, town sheet, Knowledge and GM's Pack checks, several of which assert the removed words today and change with their ticket; the Imported panel and New campaign have no layout file today, so FX5 adds one and its harness scene).
- At 1180 × 820, the PC (1440) and 375, light and dark, Playwright at most `--workers=2`: 67-2 A, 67-3 (both rows as ruled), 67-4 (left), 67-5 A, 67-7 B and C, 67-9 (both), 67-10; the phone's 67-11 B and 67-12 A, D and E.
- Give… is 44 px or more both ways and 8 px from the eye at each width; nothing overflows with a long piece name, a long item name, a two-word category and "×999"; the notice row's words wrap inside the panel at 375.
- 67-6 and 67-12 B (the lists with "0. Arrival") and 67-8 need no new check: the app draws what the pack gives.
- Gallery pictures expected to change are listed per ticket (the GM's place card, the item's sheet, the Knowledge sheet, the Rules library's panel).
- FX7 adds no scene and changes none: it draws no new part. The Class step's built checks (`tests/layout/layout.spec.ts`, the scene "guided-unmet-requirement", which opens the fold; `tests/layout/wrap.spec.ts`, "Class step and its foot") run as they are, on a harness pack that carries no mark. No gallery picture is expected to change.

**Not tested here.** No database test: FX4 changes no SQL, and FX7 reads only what the pack already gives. The private packs' own changes are checked by the Pack Creator with `pack:check`.

## Out of Scope

- The slow-taps review (Francis's item 2): its own loop, after this one and before loop B.
- Loop B: playing an Area's arrival, the free trip back (G-251, G-254).
- The older fixes list (pp-19, enc-9): the intent's parking lot.
- The private packs' own changes (fxl-4: arrival places renumbered and renamed, `playerView.name` included; fxl-8: each being written once): the Pack Creator's, with the two notes once FX6 merges.
- The private pack's own mark (fxb-5): the Pack Creator adds `creationMethodsOnly: true` to each class written for one method alone and runs the checker, once FX7 merges. Until then nothing is hidden: no pack carries the mark.
- 07's corrected worked example and its struck fallback line: already written at sitting A.
- A Region's knowledge on a Knowledge sheet ◈; a fold for the Area's knowledge on a card (⚑ 8 B, not chosen).
- Capitals on other stored words of an entry ◈.
- A mark on a shown piece's GM-only rows (⚑ 6 B, not chosen); the two verbs "Give…" and "Send all" (a cost he took).
- Reading handouts, art and crops from a pack; a lasting mark in the library for a pack without its pictures.
- Any change to what a player's device receives.

## Further Notes

**Tickets (six, filed by `/to-tickets` on 2026-12-05: parent #653; FX1 #655, FX2 #656 (blocked by #655), FX3 #657, FX4 #658, FX5 #659, FX6 #660; a seventh, FX7, added after sitting B, filed as #669, blocked by #660).** Each fits one fresh worker (about 150,000 tokens, under 15 files).

| Ticket | What | Mockup (page 67, approved 2026-12-05) | Seams | Blocked by |
|---|---|---|---|---|
| **FX1** | The rows under a piece: the two labels and the Carries label gone, Count alone, an item's row with its figures and words | 67-3, 67-4 (left), 67-10, 67-11 B, 67-13 | 1, 2, 4 | none |
| **FX2** | Give… on a Treasure piece: the row's Give variant, the words no tap, the arrow back with nothing left | 67-2 A, 67-10, 67-11 B | 2, 4 | FX1 |
| **FX3** | An entry's details: `part` and `replaces` hidden, Slot and Category words, the shared category word; the GM's line on an item without its lead-in | 67-7 B and C, 67-12 D; the GM's line: page 32, M3g2 (approved 2026-11-21), less its lead-in (SB-7) | 1, 2, 4 | none |
| **FX4** | The Area's knowledge at every place inside it | 67-5 A, 67-12 A | 1, 2, 4 | none |
| **FX5** | A pack file without its pictures: the count, the Imported panel's row, "Import the .zip…", New campaign's row | 67-9, 67-12 E | 1, 2, 4 | none |
| **FX6** | The pack checker's two notes; `pack-checker.md`, 07 | none: data and logic only | 3 | none |
| **FX7** | Basic-only classes: a marked class a method leaves out is not offered (the Class step, a kindred's Open classes) and has no line on the method's row; a held pick kept, flagged; a pick cleared when a method that hides it is picked, with a toast and Undo (FX7 a); the checker's warning and error | not page 67. No new drawing: a class leaves a list, no new part (the ruling, The mockups); the toast is the built Toast with the designer's words, shown at sitting C. The screens stand as approved: `creation/final/02-race-and-class.html` (the Class step and its fold) and `creation/final/01-method-scores-adjust.html` (the method rows, no line), both approved 2026-11-07. The built screens are shown in `pr-text.md` | 1, 2, 3 | FX6 |

FX1 and FX2 share the place card's row and its tests, so they run one after the other. FX3 to FX6 share no file with them or with each other. `/to-tickets` kept the split, and Francis approved it at sitting B ("Yes"). FX7 was not part of that reading: it joined on his word of 5 December, once the ruling's pull request (#652) had merged. It shares no app file or test with FX1 to FX5; with FX6 it shares the checker's entry file, `docs/pack-checker.md` and 07, each its own lines, so the two are not in flight together: its ticket, #669, is blocked by FX6's, #660.

**Sitting B (held 2026-12-05).** Readings the designer made where the rulings leave room, put to Francis together. He ruled SB-8 ("A") and changed none of the others: each is built as written.

- **SB-1. Which pictures are counted (fxl-9).** The maps only, since maps are the only pictures the app reads and keeps; a handout, an art picture or a crop is not counted. The driver's brief leaned to "every picture the pack names"; the code read on 5 December says the .zip could not bring the others, so the row would never clear.
- **SB-2. An Update from a `.pack.json`.** Only maps with no picture already kept with the pack are counted, so updating a pack's words after its .zip was imported says nothing.
- **SB-3. What "Import the .zip…" does.** It brings the pictures to the pack already imported and does not import the pack's words again. Another pack's .zip is refused: "That .zip holds another pack. Pick The Sunken Mill's .zip." (new words, the app's).
- **SB-4. The notice shows at the import only.** A pack imported last week without its pictures carries no mark in the library's list. A lasting mark would be a new part and its own drawing.
- **SB-5. "Category" in the Rules library.** With no campaign, the word comes from the browsed pack's own rules sets; an item in a supplement whose setting defines the category reads the stored word tidied ("Magic misc") there, and the setting's word in a campaign.
- **SB-6. An item's row: which figures (fxl-7).** Damage and Range only, as frame 67-3 draws them ("Damage 1d8", "Range 10 / 30 / 50 feet", the pack's own unit word since fxl-14) and as the item's sheet writes them; a weapon whose figures sit in its modes shows the first mode's.
- **SB-7. The GM's line on an item starts with a capital** once its lead-in is gone: "The true figure is d20 −1, cursed, 3 charges left." It is not drawn on page 67; its drawing is page 32's, and the built line is shown at sitting C.
- **SB-8. A place's own shared section, two levels down (fxl-3 makes it visible).** The docs say it reaches every place in its Area (sf-21); as built it reaches the same floor's rooms and the places inside the shared place. **A** (this spec): leave it as built, no migration, and write it in `docs/11-modelling-gaps.md`. **B**: widen it to the whole Area: one migration and a database test on Home One, about two builder turns more, and players on other floors start to receive those sections. The designer's lean is A for this loop: every other ticket here changes nothing a player receives. **Ruled A** (Francis, "A", sitting B, 2026-12-05): it stays as built; the gap is G-294.
- **SB-9. The checker's two notes, where the ruling's words leave room.** The arrival note also covers a written `playerView.name` that is not "Arrival" (his "Yes" after the sitting). The pair note treats a single contents entry with no look as "the same words".

**Sitting C (held 2026-12-06).** Five questions from the local review of #671 and its fix round, ruled by Francis through the driver, every one (a), as relayed: `docs/design/rulings/fixes-loop-c-2026-12-06.md`, fxl-10 to fxl-14; the drawings are page 67's 67-14 to 67-19, **approved 2026-12-06** (the tablet and PC frames by Francis, the phone frames by Claude, Home Two), with ⚑ C-1 to ⚑ C-3 and the designer's two additions answered the same day: the visible pieces of fxl-10, fxl-11 and fxl-12 may be handed to a builder.

- **fxl-10.** An item's words on the GM's place card stop at the end of their second line, ending "…"; the figures are never cut; every item row on the card (under a piece, Count alone too, and in the book's fold); the pop-up keeps the words whole; visual only (a screen reader hears them whole). The encounter card, the Rules browser and the item's sheet are untouched.
- **fxl-11.** A pack file picked under "Import the .zip…" (on the library's panel and on New campaign): "That's a pack file, not a .zip. Pick The Sunken Mill's .zip here." (the pack's own name in place of "The Sunken Mill"; ⚑ C-1: B, Francis, 2026-12-06; the lean's "Pick it with Import a file." not chosen). Any other non-.zip, a photo too, keeps the built words, none of its own (⚑ C-2, ruled no).
- **fxl-12.** Undo on the panel after an Update, as in FX5 above; the same Undo on IM1b after an Update from a .zip with a picture missing (⚑ C-3, ruled yes). After the tap the panel closes and a toast says "The Sunken Mill's update was undone." (no Undo of its own); after the pack's .zip is read, the toast keeps the Update's Undo (the designer's additions 1 and 2, ruled yes).
- **fxl-13.** New campaign's Setting rules step as built: Next the accent, Create campaign now quiet; the spec's and 06's words follow.
- **fxl-14.** A range in bands keeps the pack's own unit word ("feet"); no short forms.
- **Review nit 7** (`docs/testing.md`, gate items 35 and 50) is not part of this sitting; it waits for the designer's next docs pass.

**Carried from the rulings as written.**
- fxl-6's reading (capitals and a closing full stop do not matter; any other word keeps the name; no count shows the rule alone) is the ruling's own, "not asked at the sitting", and is built as written.
- fxl-2's assumption: an eye that marks GM-only words keeps the spoken name "Only you see this."
- The critique's findings 4 (the Stacked button is heavy for a row) and 9 (New campaign's notice may read as a stop) stand untouched; finding 8 is the build rule for Count alone's spoken name.
- Frame 67-9 B sketches New campaign as one card: only the row and its button are approved, and the built screen is shown beside it in the ticket's `pr-text.md`.

**FX7's readings (ruled 2026-12-05 by Francis, asked one at a time through the driver; not read at sitting B).** fxb-1 to fxb-5 are ruled; these are the four places the code showed that the ruling does not name. a, b and d are ruled and written into FX7 above; c stays a caveat.

- **FX7 a. The method changed after the pick.** A player picks the Marsh Chaplain under "Rolled", goes back, and changes to "Point buy". As built, a change of method never clears the class. **Ruled: "Clear it"** (not the lean). A change of method that hides the class already picked clears the pick, with a toast and Undo; Undo puts the method and the class back as they were. fxb-4 stands for a draft opened again from before the pack carried the mark: kept, flagged. The toast's words, "Marsh Chaplain isn't offered with Point buy. Your class was cleared.", are the designer's, in 06's toast pattern beside the built "Class changed. Your patron was cleared."; Francis has not seen them, and sitting C shows them on the built screen. **Not chosen** (the lean): the draft holds the class, kept and flagged; it left a way to a marked class under the other method.
- **FX7 b. A kindred's "Open classes".** The ruling names the Class step. On the Kindred step, a kindred's entry lists its open classes as chips that open each class to read. **Ruled: "Drop it"** (the lean). A class the method hides is not a chip. **Not chosen:** the chips as today, and the class read there though never offered.
- **FX7 c. The checker reads one file (a caveat, not asked).** A supplement that puts the mark on a class of the pack it requires, the `creationMethods` being in that other pack, would earn the warning when checked alone. Left so: the warning is a note, and how a supplement changes another pack's class was not read. The builder says in `pr-text.md` what it found.
- **FX7 d. Taking a held class off.** fxb-4 says the class is gone "once the player picks another class". A tap on the held class's Picked ✓ takes it off too, and as built that tap shows no toast: one tap, and a class the draft was allowed to keep cannot be picked again. **Ruled: "Leave as built"** (the lean). No toast on that tap; the player took it off. The cost stands: a stray tap loses it for good. **Not chosen:** a toast with Undo on that tap ("Marsh Chaplain taken off.").

Docs to update (done with this ruling): this spec (FX7, its stories, its tests), 05 (Guided creation revisited) and 06 (Option row), each still "ruled, not built"; 10 loses FX7 a, b and d. 09: 2026-12-05 — [ui] [words] Fixes loop, FX7 readings: a change of method that hides the picked class clears it with a toast and Undo; no chip for a hidden class on the Kindred step; taking a held class off stays without a toast — Francis, "Clear it", "Drop it", "Leave as built" (the full line is in `docs/09-new/fixes-loop-spec.md`).

**Honest caveats.**
- "No migration" for FX4 is read from the SQL, not run. If a builder finds a room does not receive its Area's shared section, that is a stop and a scope check, not a quiet migration.
- The checker's pair note leans on 07's field names for a place's people and contents as written today; the builder reads 07 (Adventure packs: `contents`; a place's `playerView.people`) and says in `pr-text.md` if the packs write them another way.
- Whether the owner's read of a pack's kept pictures can list them in one call was not checked; if not, each map's picture is asked for by its path. Either is the owner's own read.
- Where the row's figures come from on a weapon with modes was not read in the code.
- How an Update tells that a file is the same pack was not found in the code; FX5's builder reads it and uses the same test, or the `meta` id where there is none.
- SB-8's "as built" is read from the SQL and from `knowledgeParts`, not run with a pack three levels deep.
- The estimate's widest ticket is FX5: it adds a layout file and a harness scene that do not exist today.
- FX7 is read from the code, not run: `classesFor`, `whyNotOpen`, `methodLeavesOut`, the Class step and the Kindred step's chips in `GuidedCreation.tsx`, and where the checker gathers its notes and errors. Not read: every other place a class might be named at creation (Help me choose lists the open rows only, which was read), and the private pack.
- The comment on `methodLeavesOut` and the December creation plan cite a picture "17-B2" for the method row's line; no file of that name is in the mockup folder or its index, and the ruling says no approved frame draws the line. Not resolved here; FX7 only removes a marked class from that line.
- FX7's "no file shared with FX1 to FX5" is from what each ticket's section names, not from a search of every file each will touch.
- FX7 a is read from the code, not run: a method's tap is a bare change of the method at two places (the row, and Pick in its entry), with no toast and no Undo today; that the clear leaves trades and the patron alone follows the built unpick of a class and cs-4's clear, and was not tried with a patron picked.
- FX7 a's toast was not measured: with a 44-letter class name and a long method name it wraps to three or four lines at 375 px. The built Toast wraps; the builder shows that case in `pr-text.md`.
- Not asked, and read as fxb-4 (kept, flagged): a kept draft that comes back under another method than it was left with (its method gone from the campaign, or the campaign now sets one), holding a class that method hides. No tap changed the method, so FX7 a's clear does not fire. If Francis wants that draft cleared too, it is a new ruling.
