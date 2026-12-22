---
status: built, merged 2026-12-10 (PR #931). Sitting B approved 2026-12-09 (Francis, card: "Yes, approve as is"; fx3-7 scope "Keep columns, centre pop-ups"). Written 2026-12-09 from the `/to-spec` step (Francis typed it, 16:25 UTC: "/to-spec fixes loop 3"). No interview: everything below was ruled at sitting A (fx3-1 to fx3-14), in the Pack item rows ruling (pir-1 to pir-3), or filed as a fault with Francis's word to fix it here. The same message said yes to the three pending retros: the fixes loop 2 retro's finding 1b puts #791 in this loop (FX3-17). The test seams are four, all existing ones (Testing Decisions); agreed by Francis on 2026-12-09 ("Yes, the four seams").
loop: fixes loop 3 (item 5 of Francis's order of 8 Dec; one spec)
parent: #859
rulings: docs/design/rulings/fixes-loop-3-a-2026-12-09.md (fx3-1 to fx3-14); docs/design/rulings/pack-item-rows-2026-12-09.md (pir-1 to pir-3); 09 lines in docs/09-new/claude-project-thread-5flfpo.md and docs/09-new/claude-project-thread-fuws4x.md. Read with them: ar-1 to ar-1g (replaced by fx3-1), pw-1 to pw-8 (pop-up widths), HM5 and page 50 (a person's sheet), fxl-1, fxl-6, fxl-7, 67-3 (the place card's rows), sf-6b (lines at hand), elb-8 (encounter loop B: coin a person carries)
intents: docs/intents/fixes-loop-3-2026-12-09.md (items 1 to 15)
mockups: december/77-fixes-loop-3-sitting-a.html, approved 2026-12-09 (the tablet by Francis, "approve"; the phone by Claude after the audit on the page; the PC does not differ); december/76-pack-item-rows.html, approved 2026-12-09 (frames 76-B1, 76-B2 by Francis; 76-P1, 76-P2 by Claude)
order: FX3-1 first (Francis: "First in the loop"). Builds start after encounter loop B and fixes loop 2 are on `main` (intent, Constraints). The file overlaps are under Further Notes, "Order".
migrations: one, FX3-17 (#791), built and pushed on Home One only. Every other row: none; a row that finds it needs one stops and reports.
---

# Spec: fixes loop 3 (the table's faults of 8 December, and the faults filed since)

Francis met faults and small frictions at the table on 8 December, on screens he uses every session. Builds and reviews since then filed more. This loop removes them. The GM's place page puts the common action first and says each thing once; the players' scene shows no empty card; each screen says where its way back goes; every sheet opens in the middle of the screen. Every example below is invented ("Wren", "The Sunken Mill", "Lamp oil", "the Lantern of the Drowned").

## Problem Statement

Playing on 8 December (feedback F-001 to F-023), Francis found:

- The character's Pack tab sat on "Opening…" for over 10 seconds.
- After the party left the place where it landed ("Arrival"), Where to? still offered to row back there.
- Give… opened as a panel fixed at the right edge of the window, where every other sheet opens in the middle.
- On the Party stash, a bare arrow was the only way back, and he could not tell where it went.
- The GM's area page said the pack gives no knowledge for an area that should have some.
- The GM's map had no key to its numbered places.
- Start encounter, which he uses most, was squeezed into the foot beside + Piece and + Picture.
- Under the players' map, a card showed a heading and nothing else.
- A magic cutlass, named by the place, read like a plain cutlass: its row showed its damage but not its bonus.
- A thing's row read "×12", not "Lamp oil ×12".
- "From the book, for the GM" repeated the words that the place's pieces already carry.
- The GM could give a person's things only one at a time.

Builds and reviews found more:

- With two weapons wielded, At hand shows neither (#822).
- A good rest at camp heals a character who has no HP maximum to 0, and lowers HP that is above the maximum (#835).
- In town, Undo on one place's show can undo another place's change (#847).
- About 36 screens pick the row that Undo reverses by hand, and two picked the wrong row (#849).
- The database's load words do not follow the burden levels that the app renamed in fixes loop 2 (#791).

And Francis asked for one new look: the Pack's item rows show the weight at the right and a short description under the name (pir-1 to pir-3).

## Solution

**The Pack tab opens at once** (FX3-1, #815). The cause is measured on a build with the performance loop, named, and removed. The tab shows its "Opening…" no longer than the Player tab's own reads take.

**No way back to a landing place** (FX3-2, #812, fx3-1; 77-D). Once the party has left an Area's arrival place, Where to? (the GM's and the players') and Move on no longer list it. The GM's "Somewhere else…" still reaches it.

**Every sheet opens in the middle** (FX3-3, #813, fx3-7; 77-E). On a tablet and the PC, every pop-up that opens today as the Side panel opens as the centred pop-up, between 440 and 720 px wide. The phone keeps the sheet from the foot.

**The Party stash says where its way back goes** (FX3-4, #814, fx3-8; 77-F). The bare arrow becomes the worded back link "‹ Wren’s pack".

**An area's knowledge shows on its places** (FX3-5, #816's fault half). The cause is found first: the pack or the app. If the app does not read knowledge that the pack holds, the Knowledge pop-up shows it. If the pack holds none, the row reports it for the Pack Creator.

**The GM's map has a key** (FX3-6, F-004, fx3-6; 77-C). The GM's map pop-up lists the Area's numbered places, number then name, at the right (under the map on a phone). The players' map has no key.

**Start encounter has its own row** (FX3-7, F-005, fx3-4; 77-A). It leaves the foot and takes a full row above it, in the shape of Knowledge and Rules. + Piece and + Picture stay in the foot with the count and Hide all.

**No empty card under the players' map** (FX3-8, F-006, fx3-5; 77-B). The players' place card is not drawn until it has its first row.

**An item's row says its bonus and its name** (FX3-9, F-014, fx3-9, fx3-13; 77-G). An item's row reads "Bonus +1" before Damage and Range, the item sheet's own word. A thing's row always reads its name and count, "Lamp oil ×12".

**The book fold says nothing twice** (FX3-10, F-016, fx3-10; 77-H). On a place with pieces, "From the book, for the GM" keeps only the stat lines and items that no piece names, not the book's words. Folded, its quiet line names those rows. With no rows left, the fold is not drawn.

*Replaced by bk-1 (20 Dec), here and wherever this spec repeats it:* the book's text shows whole, word for word; the stat lines and items no piece names still follow it.

**The GM gives what a person carries** (FX3-11, fx3-12, fx3-14; 77-E, 77-I). A piece that names a thing carries Give… where its arrow stands. A person's sheet gets Send all, its one accent, into the built Send step. In Give's sheets and a person's sheet, each thing's row ends with the open-palm give icon.

**Two weapons in hand** (FX3-12, #822, fx3-11, sc-3, sc-4). Wield on a second weapon keeps the first in hand while both fit two hands. A two-handed weapon puts the other away. The item sheet's Hold and the equip warning's "anyway" and offer follow the same rule. The toast and the log's line name the weapon put away. At hand shows each weapon in hand.

**A heal never lowers hit points** (FX3-13, #835). A good rest at camp heals as the scene's rest pad does: with no maximum it adds the amount; it never lowers HP above the maximum.

**Undo in town takes back its own change** (FX3-14, #847). Undo on a place's show takes back that place's change only.

**Each command names the row Undo reverses** (FX3-15, #849). The command answers the row it changed, and one test checks every undoable command.

**The Pack's item rows** (FX3-16, pir-1 to pir-3; page 76). The weight at the right of the name's line; under the name, one quiet line: the state words, then the item's description.

**The database's load words follow the app's** (FX3-17, #791). One fix-forward migration, and a test where the app and the database read the same pack stack and give the same level.

## User Stories

**The Pack tab (FX3-1)**
1. As a player, I want my Pack tab to open as fast as my Player tab, so that I don't wait at the table.
2. As a player with 25 or more things, I want the same, so that a full pack is not a slow pack.
3. As a player, I want the second open of the tab to be as fast as the first or faster, so that switching tabs costs nothing.
4. As Francis, I want the cause named in plain words in the ticket's status, so that I know what was slow and why.

**The landing place (FX3-2)**
5. As a GM, I want Where to? to stop listing an Area's arrival place once the party has left it, so that nobody rows back to the landing.
6. As a GM, I want Move on to leave it out too, so that the two lists agree.
7. As a player, I want my Where to? to leave it out, so that I never propose going back.
8. As a GM, I want "Somewhere else…" to still reach it, so that I can send the party back in the rare case.
9. As a GM, I want the arrival place listed as it is today before the party first arrives, so that the party can land.
10. As a GM whose pack names no arrival place, I want nothing to change, so that other Areas play as they do.

**Sheets in the middle (FX3-3)**
11. As a GM on a tablet or a PC, I want Give… and its steps to open in the middle of the screen, so that every sheet looks the same.
12. As a GM, I want a person's sheet and Who do they meet? to open in the middle too, so that I always look in one place.
13. As anyone on a tablet or a PC, I want every sheet that opens at the side today (About this app, an imported pack, a place in town) to open in the middle, so that there is one look.
14. As anyone, I want the sheet to fit its content between 440 and 720 px, so that short sheets stay small and long ones stay readable.
15. As a phone user, I want the sheet from the foot as today, so that I can reach it with my thumb.
16. As anyone, I want ✕, Escape and a tap outside to close it as today, so that nothing I know changes.

**The Party stash's way back (FX3-4)**
17. As a player on the Party stash, I want the way back to say "‹ Wren’s pack", so that I know where it goes.
18. As a player with a long name, I want the link cut with "…" on a phone and the whole name spoken, so that it fits and still makes sense.

**An area's knowledge (FX3-5)**
19. As a GM on a place inside an Area, I want the Knowledge pop-up to show the Area's knowledge that the pack gives, so that I can read and share it.
20. As a GM whose pack gives no knowledge for the place or its Area, I want the pop-up to say so, as today, so that I don't look for it.
21. As Francis, I want to know whether the pack or the app was at fault, so that the right person fixes it.

**The GM's map key (FX3-6)**
22. As a GM, I want my map pop-up to list the Area's numbered places, number then name, so that I can read the map without my book.
23. As a GM, I want the key to name places the party has not explored, by their true names, so that I have all of it.
24. As a GM on a phone, I want the key under the map, scrolling with it, so that the map stays as big as it can.
25. As a player, I want my map without a key, as today, so that nothing unexplored is named.
26. As a GM, I want the key as words only, no taps, so that it adds nothing to learn.

**Start encounter (FX3-7)**
27. As a GM, I want Start encounter on its own full row, so that the button I use most is the easiest to find.
28. As a GM, I want + Piece and + Picture kept with the count and Hide all, so that the foot holds the editing tools.
29. As a GM, I want Start encounter shown only when it is shown today, so that it never appears where it does nothing.
30. As a GM, I want Move on to keep the card's one accent, so that the next step stays clear.

**The players' place card (FX3-8)**
31. As a player, I want no card under the map while it has no row, so that I see nothing empty.
32. As a player, I want the card to show as today once the party knows its first place, so that nothing else changes.

**An item's row (FX3-9)**
33. As a GM, I want a magic weapon's row to read "Bonus +1" before Damage and Range, so that I can tell it from a plain one.
34. As a GM, I want the same word and figure as the item's own sheet, so that the two agree.
35. As a GM, I want no sum worked out on the row, so that the row says only what the pack says.
36. As a GM, I want a cursed or unidentified item's bonus hidden until it is told, as on its sheet, so that the row gives nothing away.
37. As a GM, I want a thing's row to read "Lamp oil ×12", also under a piece whose words are only its name, so that the row says what it is.
38. As a GM, I want every screen that shows these rows (the place card, the place's facts, the encounter's creatures and card, linked notes, the scene) to read the same, so that a row is one thing everywhere.

**The book fold (FX3-10)**
39. As a GM on a place with pieces, I want "From the book, for the GM" to keep only the stat lines and items no piece names, so that nothing is said twice.
40. As a GM, I want its folded line to name those rows ("Eel, Old Harl"), so that I know what is inside.
41. As a GM, I want no fold when no row is left, so that the page has no empty part.
42. As a GM on a place with no pieces, I want the book's words kept, so that I still have them.

**Giving what a person carries (FX3-11)**
43. As a GM, I want a piece that names a thing (the Lantern of the Drowned) to carry Give… where its arrow stands, so that I can hand it over from the page.
44. As a GM, I want a person's piece to keep its arrow, so that it still opens her sheet.
45. As a GM, I want Send all at the foot of a person's sheet, as the sheet's one accent, so that I can give everything she carries at once.
46. As a GM, I want Send all to open the built Send step (To a character, To the party stash), so that I choose where it goes as for a find.
47. As a GM, I want one thing at a time to still work from its row, so that I can give only part.
48. As a GM, I want her arrow back once all is sent, as on a Treasure piece, so that the page says nothing is left.
49. As a GM, I want coin she carries to go with Send all as encounter loop B builds it, so that nothing is left behind.
50. As a GM, I want each thing's row in Give's sheets and her sheet to end with the give icon, not the arrow, so that I read it as sendable.
51. As a GM, I want "Edit the piece's words" to keep its arrow, so that editing and giving look different.

**Two weapons (FX3-12)**
52. As a player, I want Wield on a dagger to keep my sword in hand while both fit two hands, so that I can fight with two weapons.
53. As a player, I want Wield on a two-handed weapon to put the other away, so that I never hold more than two hands allow.
54. As a player, I want At hand to show each weapon in hand, so that I can attack with either.
55. As a player, I want Undo of the Wield to bring back what was in hand before, so that a wrong tap costs nothing.
56. As a player whose item has no Hands, I want it counted as one hand, so that the pack's silence does not block me.

**A heal (FX3-13)**
57. As a GM, I want a good rest at camp to add the amount to a character with no HP maximum, so that nobody is healed to 0.
58. As a GM, I want a heal never to lower HP that is above the maximum, so that bonus hit points stay.
59. As a GM, I want the camp rest, the scene's rest pad and the HP box to heal by one rule, so that the three never disagree again.

**Undo in town (FX3-14)**
60. As a GM, I want Undo on a place's show to take back that place's change only, so that a second change in the same town is safe.
61. As a GM, I want a change in another town untouched, as today, so that nothing else moves.

**The row Undo reverses (FX3-15)**
62. As a player or GM, I want every Undo to take back exactly the change its toast names, so that I can trust it.
63. As Francis, I want one test to check every undoable command, so that a new command can't pick the wrong row.

**The Pack's item rows (FX3-16)**
64. As a player, I want the weight at the right of the name's line, so that I can scan what is heavy.
65. As a player, I want one quiet line under the name, the state words then the item's description, so that I know what a thing is without opening it.
66. As a player, I want small gear to show "small" where the weight goes, so that I know why it has no figure.
67. As a player, I want a weightless tiny thing to keep "—", so that it is not taken for small gear.
68. As a player, I want a bag that fills to show what it weighs now and "Holds 40 of 600, half full" first in its line, so that I see both.
69. As a player, I want a long description cut at one line with "…", and whole in the item's pop-up and for a screen reader, so that the list stays tidy.
70. As a player, I want the row to stay one target, so that a tap anywhere opens the item.
71. As a player with treasure in coin mode, I want its weight shown, or the row to say it has none, so that the load adds up.

**The database's load words (FX3-17)**
72. As a player, I want the log's "… is now <level>" line to use the level's name that the tile shows, so that the two words agree.
73. As a GM whose packs stack burden levels, I want the database to read the same levels as the app, so that travel speed and load agree.
74. As Francis, I want one test that gives the app and the database the same pack stack and checks they give the same level, so that the two copies can't drift again.

## Implementation Decisions

**What is already built (no work)**
- The centred pop-up and its widths: `Dialog` gives every card `.dialog--centred` from 700 px (`src/ui/Dialog.tsx`; `.dialog--centred` in `src/ui/Dialog.css`; `--popup-width-min`, `--popup-width-max` in `tokens.css`).
- The Side variant: `Dialog`'s `side` prop (`true` or `'wide'`; `.dialog--side`, `.dialog--side-wide` in `src/ui/Dialog.css`; the toast above it in `src/ui/ToastHost.tsx` and `.dialog--side` in `src/ui/parts.css`).
- The Pack tab's worded back link, the model for FX3-4 (06, "One top row": "‹ <campaign>").
- The Send step and Which character (`SendSheet`, `WhichCharacter`, `src/app/HoardSheet.tsx`); a person's sheet (`src/app/PersonSheet.tsx`); Give… on a Treasure piece (fxl-1).
- An item's detail row: `itemRowParts` (`src/app/placeLinesAtHand.ts`) gives its Damage and Range; `BookDetailRow` (`src/app/BookDetail.tsx`) draws it, its Count alone variant (the `alone` prop, words by `countAlone`, fxl-6) drops the name.
- The item sheet's "Bonus" line: `bonusOf` in `src/modules/library/itemFields.ts` (shown only once told, K22a).
- Where each stat line and item stands, and what is left for the fold: `linesAtHand` (`src/modules/expedition/pieceNames.ts`); the fold's heading `BOOK_TEXT_HEADING` (`src/app/PlaceFacts.tsx`).
- A place's Knowledge with its Area's part: `knowledgeParts` (`src/modules/expedition/placeKnowledge.ts`); the pop-up's "no knowledge" words (`src/app/KnowledgeSheet.tsx`).
- Wield: `equipItem` (`inventory.equip`, `src/modules/inventory/inventory.ts`) sets one line's `equipped`; At hand's choice is `atHandAction` and the lines it keeps (`src/modules/inventory/packView.ts`); an item's `hands` is read for weapon skills (`src/modules/characters/weaponSkills.ts`).
- Hit points: `src/modules/characters/hp.ts`; the camp rest's heal (`healAll` in `src/app/CampCard.tsx`); the scene's rest pad (`src/app/SceneTime.tsx`); bonus HP soaking damage (`src/app/HpInPlace.tsx`).
- The row Undo reverses: `ChangeTarget` (`src/core/undo.ts`); a town place's show and open on the town's `places` row (`townRow`, `src/modules/expedition/townPartShow.ts`; used by `src/app/GmTownParts.tsx`, `src/app/TownScreen.tsx`, `src/app/useTownPartEyes.ts`).
- The Pack's rows: `ItemRow` (`src/app/ItemRow.tsx`, its weight from `amountText`), drawn by `CarrierItems` (`src/app/CarrierItems.tsx`) for the Pack tab and the Party stash.
- The arrival place: the Area reader `readArea` and `arrivalTrip` (`src/modules/expedition/areas.ts`); encounter loop B adds the place page's arrival place (EB2, `sceneTop.ts` on the `encounter-loop-b` branch).

**FX3-1. The Pack tab's open (#815; no screen change)**
- Measure first, on a build with the performance loop: the time from the tab's tap to its first full draw, and the reads it waits for, with 25 lines and with 200. Use the performance loop's measures (`scripts/perf-run.mjs`, `scripts/perf-count.mjs`). Name the cause in `pr-text.md`.
- No time target is set before the measure (performance retro, finding 1). After it, the builder states the time reached and what holds the rest.
- The fix stays inside the store's rules (pa-9: the setting rules and the campaign's settings read on their own path). A fix that would change what the tab shows stops and reports.
- If the Pack tab joins the performance gate's screens (`MOVED_SCREENS`, `scripts/perf-count.mjs`), it joins in this ticket's own commit (performance retro, finding 1b).

**FX3-2. No way back to a landing place (#812, fx3-1; 77-D)**
- One rule, pure, in the expedition module: given the Area's `arrivalId` and the places the party's group has been, whether a way's far end is a landing place already left. "Left" means the group has stood at that place in this campaign and stands elsewhere now: a `group_places` row for the place, not undone, with `moved_on` true (read as `loadLastPlaces` reads them, `src/modules/expedition/townPlaces.ts`; set by the move commands). No new stored state.
- Every list of destinations takes it: the GM's Where to? and Move on rows (`moveOnWays`, `moveOnRows` in `src/modules/expedition/`) and the players' Where to? (`playersWays.ts`). The GM's "Somewhere else…" (the place picker) does not.
- `arrivalTrip`'s free trip back (ar-1) is retired: the trip is no longer offered, so the rule that priced it goes, with its tests.
- Built on top of encounter loop B (EB2 reads the Area's arrival place on the place page).

**FX3-3. Every Side panel opens centred (#813, fx3-7; 77-E)**
- Every `Dialog` caller that asks for `side` or `side="wide"` opens as the card: Give… and its steps (`HoardSheet.tsx`: the find, Send, Send to), a person's sheet and its steps (`PersonSheet.tsx`), Who do they meet? (`MeetAtPlace.tsx`), About this app (`AboutThisApp.tsx`), an imported pack's card (`LibraryScreen.tsx`), a place in town (`TownPlaceSheet.tsx`, `PlayersTown.tsx`), and the gallery's specimen (`src/gallery/PopupsFitSpecimens.tsx`).
- The card's width follows pw-1 (440 to 720 px); a place in town, a book entry, keeps the 720 px cap (cef-8). The phone keeps the sheet from the foot.
- The Side variant is retired once it has no caller: the prop, its CSS (`.dialog--side`, `.dialog--side-wide`, `.dialog__side-body`) and the toast's `side` placement. The builder checks the toast still stands above the card.
- 06: the Detail sheet's "Side, wide" variant, the Components inventory's Side rows, Pop-up widths ("Side … keep their own sizes") and Sheet widths are brought in line in the same pull request.
- Scope (sitting B, Francis: "Keep columns, centre pop-ups"): only the `Dialog` Side variant changes. The columns beside the page stay as they are: the Pack tab's Add item and its summary, and the full sheet beside the Player screen, on a landscape tablet (`side` and `beside` props of `PackScreen`, `StashScreen`, `CharacterSheet`, `PlayerScreen`). The calls have no Side pop-up.

**FX3-4. The Party stash's back link (#814, fx3-8; 77-F)**
- The Party stash's bare arrow becomes the worded back link "‹ <character>’s pack", the Pack tab's back-link part, at the top left; same handler. A long name is cut with "…" on a phone; its spoken name stays whole ("Back to Wren of the Lantern Wardens’ pack").
- A GM's view of the Party stash (no character) keeps the back link its screen has today, worded by the same part.

**FX3-5. An area's knowledge (#816's fault half; no screen change)**
- Find first: with the pack that Francis played (on the PC, Home One; never in a cloud thread, the pack is private), whether its Area entry holds knowledge sections. Report the answer in `pr-text.md` without the pack's name or words.
- If the pack holds them and the app misses them: fix the reader (`knowledgeParts` and the chain it is given, `loadPlaceChain`), with a test on an invented pack of the same shape.
- If the pack holds none: no app change; the row reports it for the Pack Creator and closes.
- The players' Knowledge button is not this row (scene loop).

**FX3-6. The GM's map key (F-004, fx3-6; 77-C)**
- `MapPopup` (`src/ui/MapParts.tsx`) takes an optional key: a list of number and name. The GM's map (`PlaceMap.tsx`, the GM's opener) passes the Area's numbered places in number order, by the GM's names, explored or not. The players' opener passes none.
- Words only, no taps. At the right of the map on a tablet and the PC; under the map on a phone, scrolling with it. With no numbered place, no key.

**FX3-7. Start encounter's row (F-005, fx3-4; 77-A)**
- On the GM's place page (`GmPlacePage.tsx`), Start encounter leaves the foot and takes a full row above it, icon and word on one line, in the shape of Knowledge and Rules; no accent. Shown when it is shown today. The foot keeps the count, + Piece, + Picture and Hide all. The phone's 65-11 C rule for three stacked buttons goes with it.
- Encounter loop B changes this page; this row is built on top of it.

**FX3-8. The players' place card (F-006, fx3-5; 77-B)**
- The players' place card (`PlayersPlaceCard.tsx`) is not drawn while it has no row. From its first row, as today.

**FX3-9. An item's row: its bonus and its name (F-014, fx3-9, fx3-13; 77-G)**
- `itemRowParts` gives "Bonus" and its signed figure first, then Damage and Range, from the item's `weapon` (or `armour`) block's `magicBonus`, by the rule the item sheet uses (the local `bonusOf` in `src/modules/library/itemFields.ts`; the character's own bonuses are `src/modules/characters/bonuses.ts`, not this): hidden on a cursed or unidentified item until told. One reader serves both, or the row calls the sheet's.
- `BookDetailRow`'s Count alone variant keeps the name: "Lamp oil ×12" (fx3-13 replaces 67-3 B's "×12" alone). A dice count keeps its comma form ("Bog lurker, 1d4").
- Every screen that draws `BookDetailRow` takes both (search its callers again before building): `PlaceCard.tsx`, `PlaceFacts.tsx`, `GmPlacePage.tsx`, `EncounterMetCard.tsx`, `EncounterCreatures.tsx`, `LinkedNote.tsx`, `SceneTime.tsx`, through `placeMeet.ts`. Give's rows (`thingWords`, `src/modules/expedition/hoard.ts`; `heldThingWords`, `src/modules/expedition/personHolds.ts`) already name the thing with its count.

**FX3-10. The book fold (F-016, fx3-10; 77-H)**
- On a place with one or more pieces, "From the book, for the GM" (`PlaceFacts.tsx`) holds only `linesAtHand`'s fold rows (the stat lines and items no piece names); the book's words leave it. Its folded line names those rows, comma-joined, in place of the book's first line. With no fold rows, no fold. A place with no pieces keeps the book's words as today.
- `ON_THEIR_ROWS` (`placeLinesAtHand.ts`), the fold's quiet line where pieces carry lines, is replaced by the names line.
- Opened, the fold has no quiet line at its foot, as built (sc-2; frame 77-H1 drew the old one).

**FX3-11. Giving what a person carries (fx3-12, fx3-14; 77-E, 77-I)**
- A piece that names a thing (its GM facts name an item, `idsInFacts`, not a person) carries Give… where its arrow stands, opening the find's Give flow for that thing, as on a Treasure piece (fxl-1). A person's piece keeps its arrow.
- A person's sheet (`PersonSheet.tsx`) gets Send all at its foot, the sheet's one accent, opening the built Send step with every thing she carries; coin goes with it as encounter loop B builds it (elb-8). Once all is sent, her piece shows its arrow again.
- In Give's sheets and a person's sheet, each thing's row ends with the open-palm give icon (one icon from the app's set, `src/ui/iconSet.ts`, recorded with its author and licence) in place of the arrow; "Edit the piece's words" keeps its arrow.
- Page 50's finding 1 ("no Send all" on a person's sheet) is replaced; 05 and 06 say so.
- Built after FX3-3 (the same files).

**FX3-12. Two weapons in hand (#822, fx3-11; no mockup: built rows)**
- Wield on a weapon: the weapons in hand stay while the hands of all of them, the new one included, are two or fewer (an item's `hands`, 1 when not given); otherwise every other weapon in hand is put away. The rule is pure, in the inventory module, with a test table.
- The put-aways and the Wield are one change with one Undo that brings back what was in hand. The builder first checks whether the built line changes, under one request id, undo together; if they cannot without a new database function, the row stops and reports (a database function is a migration: Home One).
- At hand shows each weapon in hand, in its built rows. The cause of "neither" is found and named first (the fake database or `packView.ts`).
- Sitting C (sc-3): the item sheet's Hold and Wear, and the equip warning's "anyway" and its offer, call the same rule (`putAwayOnWield`), never a copy; armour, a shield or a worn weapon put on puts nothing away. `inventory.equipAnyway` takes the same `putAway` list.
- Sitting C (sc-4): the toast reads "Eel knife in hand; Boat hook put away", and the log's line "You equipped Eel knife; Boat hook put away." A put-on from the item sheet that puts nothing away keeps its old toast.

**FX3-13. A heal never lowers hit points (#835; no screen change)**
- One function in `src/modules/characters/hp.ts`: hit points after a heal or damage of N, given current, maximum and bonus HP. A heal with no maximum adds N; a heal never lowers HP above the maximum; damage takes bonus HP first (as `splitHpChange`).
- The camp rest (`CampCard.tsx`), the scene's rest pad (`SceneTime.tsx`) and the HP box (`HpInPlace.tsx`) call it. What each shows does not change.

**FX3-14. Undo in town (#847; no screen change, no data change)**
- Undo on a place's show reverses that place's own change: the toast keeps the place's key with the town's row, and Undo refuses or reverses by that key, so a newer change of another place on the same row stays. No change to what is stored. If that proves impossible without a data change, the row stops and reports (a data change needs a ruling first).
- Built after FX3-15 (both change how town screens name their Undo row).

**FX3-15. Each command names the row Undo reverses (#849; no screen change)**
- Each undoable command's result carries the `ChangeTarget` it wrote. The screens pass that to the toast and the log and stop picking the row by hand.
- "No row" is one convention: the look-ups answer `ChangeTarget | null`, never the empty id (`rowOf`, `src/app/undoWords.ts`; `placePlay.ts`, `townParts.ts`, `groupPlay.ts` and five screens).
- `show_place_piece` and `show_town_place_piece` already return the show row; the commands answer it, and the second read goes.
- The fake database follows the real one where they differ (the recharge event).
- No database function changes. If one must, the row stops and reports.

**FX3-16. The Pack's item rows (pir-1 to pir-3; page 76)**
- `ItemRow` as ruled: the weight at the right of the name's line (the List row's value place); under the name one quiet line, the state words then the description (`description`, else `notes`, as `itemRowParts` reads it), joined by ". ", cut at one line on screen only. Small gear shows "small"; a weightless tiny thing "—". A filling bag: its weight now at the right, "Holds 40 of 600, half full" first in the line.
- Every screen that draws `ItemRow` takes it: the Pack tab and the Party stash (`CarrierItems.tsx`, from `PackScreen.tsx`), and `WeaponInHand.tsx` (search again before building). At hand rows are out of it (pir-1).
- Treasure in coin mode: check what a treasure line weighs and show it; if the rules give it none, a departure in `pr-text.md`.
- 06 Pack groups is already updated (PR 836).

**FX3-17. The database's load words (#791; Home One)**
- One fix-forward migration: `private.campaign_encumbrance` reads a lower pack's coin levels as the app does; `private.load_tiers` keeps a level with no label; the load words read `levelNames`, so `carrier_loads.tier` and the log's load line use the level's name.
- A database test (seam 3): the app's reader and the database read the same invented pack stack (two packs, a renamed level, an unnamed one) and give the same level for the same load.
- Applied to the test project first (`npm run db:push:test`), then `npm run test:db`. The push to main follows the project's rule (Francis's yes, a backup, manual mode).
- Built on Home One only. No cloud thread writes under `supabase/migrations/`.

**Docs** (each ticket for its part): 05 (the landing place, Give and Send all, Wield, the heal); 06 (the Side variant's end, the Party stash's link, the map key, the place page's rows, the fold, the item rows, the give icon); `docs/testing.md` only if a measure or a check is added; a 09 line in `docs/09-new/<branch>.md` for each technical decision.

## Testing Decisions

- **A good test** checks what a player or the GM sees or gets: the words, the list, the number, the row Undo reverses. It does not check how a function is built. Each test's purpose is a plain sentence written first. Each fault's test fails on today's build before the fix.
- **Seam 1, the app's rules without a screen (Vitest).** The landing-place rule (left, not yet reached, no `arrivalId`); the hands rule (1 + 1, 1 + 2, a weapon with no `hands`); the heal function (no maximum, at maximum, above maximum, the bonus band); `itemRowParts` with a bonus, a hidden bonus, none; the fold's rows and names line; the map key's list; the Pack row's line (state words, description, both, neither, "small", "—"); every undoable command's `ChangeTarget` names a row that holds the event the command wrote (one generic test over the fake's commands). Prior art: `src/modules/expedition/areas.test.ts`, `src/modules/expedition/pieceNames.test.ts`, the tests beside `hp.ts` and `packView.ts`, `src/core/undo` tests.
- **Seam 2, rendered screens (Vitest with the DOM).** Where to? and Move on without the left landing place; each former Side pop-up as the card; the Party stash's link; Start encounter's row; no empty players' card; "Bonus +1" and "Lamp oil ×12" rows; the fold; Give… on a thing's piece, Send all, the give icon; At hand with two weapons; the camp rest's heal; Undo on the older of two town shows leaves the newer. Prior art: the screen tests beside each screen in `src/app/`, `src/testing/changeBeforeLook.ts`, `src/app/knowledgeSheet.test.tsx`.
- **Seam 3, the database, Home One (FX3-17 only).** The parity test above; `logged_commands` still matches. Prior art: `supabase/tests/m3-health.test.ts`, the load tests under `supabase/tests/`.
- **Seam 4, the real-browser layout suite.** Each frame of page 77 and page 76 as a harness scene at 1180 × 820, the PC and 375, light and dark; the former Side pop-ups centred; the messy cases (a 45-letter name on the stash's link, 999 in a count, a long description, "+999" bonus); 44 px targets, 8 px apart. Playwright at most `--workers=2`. A changed picture is checked by eye before it is accepted. Prior art: `src/testing/layoutHarness.tsx` and the layout specs of fixes loop 2.
- **The Pack tab's measure (FX3-1)** is not a seam: it is the performance loop's measure, run before and after, its numbers in `pr-text.md`.
- No real book's or pack's words, names or numbers in any test or file (hard rule 2).

## Out of Scope

- The players' Move on, the Common activities sheet and the players' Knowledge button (scene loop).
- Encounter steps (encounter steps loop).
- The Pack tab's weight column, column heads and sorting (Pack tab loop, F-021).
- The cutlass's once-a-day power (Magic tab loop, #750).
- The button look (its own sitting, F-008).
- One area piece per bold lead-in with its full text (the Pack Creator's, F-016's pack half).
- A town design sitting (it will revisit FX3-14).
- The twin check of the fixes loop 2 retro (finding 1a), and the other retro fixes: the retro-fixes branches, not this loop.
- The layout suite on store screens in the cloud container (performance retro, 5a): its own ticket.
- Any migration but FX3-17's.

## Further Notes

**Seams** (agreed by Francis, "Yes, the four seams"). Four, all existing: 1 rules without a screen, 2 rendered screens, 3 the database (Home One, FX3-17 only), 4 the real-browser layout suite. No new seam.

**Shared parts this spec changes, and the open loops that touch them** (creation entry format retro, finding 2):
- `Dialog` (FX3-3, the Side variant). The encounter steps spec changes `Dialog`'s head (ES2) and its rules pop-up opens over a sheet; it does not use `side`. No clash; whichever merges second runs the other's layout specs.
- `BookDetailRow` (FX3-9). The encounter steps spec's card (ES3, `EncounterMetCard`) draws it; ES3 changes the card, not the row. No clash.
- `GmPlacePage`, `PersonSheet`, `placeLinesAtHand`, `moveOnWays` (FX3-2, FX3-7, FX3-9, FX3-10, FX3-11). Encounter loop B changes all four; this loop builds on it.
- `PackScreen`, `SceneTime`, `campView` (FX3-1, FX3-13). The setting-in-play integration branch changes these files. Before FX3-1 and FX3-13 start, the driver lists the files each open integration branch changed against `main` and orders the overlap (performance retro, finding 3).

**Order** (as the tickets' blockers set it, 9 Dec): FX3-1 (#815) first. Then FX3-16 (#867) after #815 (`PackScreen`, `CarrierItems`); FX3-12 (#822) after #815 and #867. FX3-3 (#813) and FX3-7 (#863) before FX3-11 (#869) (`HoardSheet`, `PersonSheet`, `GmPlacePage`). FX3-9 (#865) before FX3-10 (#868) (`placeLinesAtHand`, `PlaceFacts`). FX3-13 (#835) and FX3-15's expand (#866) before its contract (#849); #849 before FX3-14 (#847) (town Undo). The rest at once where they share no file: FX3-2 (#812), FX3-4 (#814), FX3-5 (#861), FX3-6 (#862), FX3-8 (#864), FX3-17 (#791, Home One).

**The scout before sitting B** (driver.md, sb4-8; 9 Dec). Every named part found on `main`, but encounter loop B's (EB2, elb-8), which are on its branch. Over 15 files: #813 (eight callers, `Dialog`, its CSS, `ToastHost`, tests), #849 and #866 (the undoable commands), #865 (`BookDetailRow`'s callers); each stays one ticket, as a sweep of one change. Lines in the ticket bodies, not their acceptance criteria: FX3-13's damage through bonus HP first; FX3-16's `notes` fallback; FX3-3's widths and the phone's sheet; FX3-9's dice-count comma form; FX3-14's way (refuse or reverse by key). Possible migrations not named: #822 and #847, each told to stop and report. `npm run migrations:pending` (9 Dec): the pending migrations not on main are encounter loop B's (`20261209120000_eb7_804_method_change.sql`, `20261209150000_eb8_805_way_states.sql`) and older branches' leftovers; FX3-17's migration is stamped after them and pushed after encounter loop B's.

**For sitting B.** fx3-7's scope ruled (FX3-3: columns stay, pop-ups centre). The scout of the driver's list (`.claude/agents/driver.md`, The spec's parts) runs after the tickets.

**The issues become the tickets.** `to-tickets` may reuse #812, #813, #814, #815, #816, #822, #835, #847, #849 and #791 as tickets (sub-issues of this spec's parent) rather than file them again. #816 stays open for the players' button (scene loop) once its fault half is done.

**Fragile.** FX3-3 changes every Side pop-up at once: ten callers, one prop. FX3-12's one Undo for two line changes may need a database function; the row says so before building past it.
