---
state: REPLACED by `docs/specs/town.md` (2026-12-27; Francis approved the new design that day, `docs/design/rulings/town-2026-12-27.md`). Build nothing from this file. It is kept as the record of the paused branch `town-settlement` (draft PR 1165)
status: written 2026-12-11 from the `/to-spec` step (Francis typed it in the sitting's thread, after he approved page 87 at 19:49 UTC and ruled ts-56 to ts-60). No interview: everything below was ruled at sitting A, or at sitting B (answered 2026-12-11, sb-1 to sb-5; Further Notes, "Sitting B"). The test seams agreed by Francis on 2026-12-11 (card: "The four existing test places"; Further Notes, "Seams")
loop: the town and settlement redesign (normal settlement play; downtime follows in loop 11e)
parent: #1136
rulings: docs/design/rulings/town-settlement-a-2026-12-11.md (ts-1 to ts-60); docs/design/rulings/town-settlement-b-2026-12-11.md (sb-1 to sb-5, sitting B); 09 lines in docs/09-new/claude-project-thread-7bnvzk.md. Earlier rulings read with them: ST1 to ST12 (05 Settlements); dt-2, dt-9 (the split of End expedition and Start downtime; the arrival card); tn-1 (Buy it, then Spend N; replaced by ts-17); l5b-3 (the town on the players' Scene tab; replaced by ts-3); la-5 to la-10 (the bento rules of pages 79, 84, 85); fx3-7 (pop-ups); hr10-1 (a blocked button stays tappable); added 2026-12-22: ts-61 (healing), ts-62 (a full day of rest) and scn-8 to scn-11 (`scene-build.md`, the questions at the end)
intents: docs/intents/town-settlement-2026-12-11.md
mockups: december/87-town-settlement-sitting-a.html, 27 frames, approved 2026-12-11 (Francis the tablet, "aprpoved with the one comment"; Claude the phone, 87-P1, measured at 375 px; Hallmark, the full `impeccable audit` and dark-mode contrast are not done); december/88-town-settlement-sitting-b.html, 4 frames, approved 2026-12-11 (Francis, sitting B)
order: builds start after the look of the app is on `main` (it changes the Player tab head, the tiles and the buttons this tab reuses). The pack reader piece (SM1) may start at once
migrations: seven, each its own ticket on Home One, one at a time (SM2, SM4, SM6, SM7, SM8, SM9, SM10). None drops, renames or deletes data
tickets: #1139 to #1161 (STL1 to STL23; Francis approved the breakdown on a card, 2026-12-11). The migration tickets: #1141, #1146, #1150, #1151, #1153, #1155, #1158
---

# Spec: the town and settlement redesign (the Settlement tab, time in a settlement, a visit, lodging, the money changer)

**App-wide rules (`redraw-17-dec`).** Page 87 and 88 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: every row of two or more buttons is one group (Custom action · Pass; Yes · No; Cancel · Advance time; Sell · Ask for another item; End expedition · Not now; Rest here · Cancel · Pay; Wait · Advance time; Give up the room · Pay). The way of exploring, where Start expedition asks for it (scn-9), stays a choice. The room's "paid by the day; it ends when <name> leaves" line goes behind ⓘ. The End card's Start downtime · Not yet is a group on `main` now; this loop still takes Start downtime off every screen (SM3). "Party" is app-wide now (#1133), so this spec's "on this tab only" lines are gone. Waiting for you moves to the Notices button (#1297, page 92, `redraw-17-dec`: built before this loop's screens): where this spec says the GM answers in Waiting for you, the card lands in Notices; the frames move there once Francis answers page 92.

A settlement is a place presumed safe that the party uses outside expedition play. A player whose character is in a settlement sees the Settlement tab in place of the Scene tab. The GM ends an expedition at a settlement and starts the next one from it. Time in a settlement follows the pack's named parts of the day, and only the GM moves it. A character visits one place in each block of time, buys with its own coins at once, messages a place's people, takes a room, and uses the money changer. Every example is invented ("Wenna Rook", "Mossford", "Eel and Lantern", "Saltmere Exchange").

## Problem Statement

The town is built as a part of the Scene tab and of a separate Downtime mode. The GM must switch modes by hand (Start downtime, End downtime). Players read the town in the same tab as the expedition, so the two kinds of play mix on one screen. Time in town is three equal parts of the day for every setting, and a setting with other parts cannot say so. The app does not record where a character is in town, so the GM keeps that on paper. A purchase needs two steps (Buy it, then Spend N). A player cannot message a person at a place, take a room for several nights, share a room, change coins or store coins. A character who stays behind when the party leaves has no screen for its time.

## Solution

**Two states, two tabs** (ts-1, ts-2, ts-3; 87-A1, 87-B1, 87-B2). The campaign's play is in one of two states for each character: on an expedition (the Scene tab) or in a settlement (the Settlement tab). A player sees the tab of where their character is and cannot switch. The GM switches with Start expedition and End expedition, and opens the other tab from the ⋯ menu ("View the Scene tab", "View the Settlement tab"). The Downtime mode and its two buttons leave the screens.

**Arriving and leaving** (ts-4, ts-5, ts-43, ts-7, ts-45; 87-D1, 87-D2, 87-D3). When the party reaches a settlement during an expedition, the GM's arrival card is one row: the settlement's name, End expedition, Not now. End expedition asks where the party is, with the Place picker: search, Near here, Recently visited, Other. Other makes a new settlement from the typed name. "Transit time" sets the time the journey took. The Asynchronous toggle is on this pop-up and in the ⋯ menu; it starts off, and its words are behind an "i". No stay length is declared: the party stays until the GM starts an expedition.

**Time** (ts-8, ts-10, ts-11, ts-12, ts-13, ts-26, ts-28, ts-40, ts-44, ts-50, ts-53, ts-56; 87-B1, 87-B3, 87-G1, 87-G2, 87-G3). The campaign has one clock. The app reads the setting's between-adventures parts of the day (in the homebrew pack: dawn, day, dusk, night, of unequal length) and the pack's block of time (4 hours there). A setting that gives none has one flat part, "downtime". The time tile is one compact row with the day, the parts, and the buttons. The GM's buttons are the icon-only fast-forward button and "Advance time". Advance time moves the clock by one block. The fast-forward button opens "Fast-Forward": a number of days and the part of the day to stop at, with the accent button "Advance time". Before the clock moves, the GM is told who has not acted, and chooses to advance or to wait. A player's buttons are "Custom action" and "Pass". With Asynchronous on, the tile also carries "Your time", a pop-up of the character's own days. A character left behind reads "The party is away" and, when the expedition uses time, "1 more day has passed". A player never reads "block": the app names the time ("dusk") and writes story words ("Wenna spends dusk at the Reed Market").

**The tab** (ts-14, ts-15, ts-23, ts-29, ts-31, ts-32, ts-33, ts-34, ts-46, ts-57; 87-A1, 87-A2, 87-A3, 87-B1, 87-P1). The bento layout holds. The places list shows each place with the letters of the characters there; the player's own place carries a pin. Closed places sit in a folded group at the foot of the list, unavailable; a tap says why. The map tile opens the map full screen; a tap on a place there asks to go. "Key" opens the full-screen map with its key beside it, where the pack gives a key. About and Settlement rules sit under the map. The lodging's name is a link to the place's description. On arrival, players see what the pack marks as public. A player sees where each character is, never what another character bought or paid. The GM's tab carries Add service, Routine activities, Waiting for you, Start encounter and Start expedition.

**A visit** (ts-11, ts-12, ts-16, ts-17, ts-30, ts-35, ts-39; 87-C1, 87-C2, 87-C3, 87-E1, 87-E2). A place opens as the wide place sheet. "Go here" makes the visit and uses the character's block. While there, the character buys and sells, uses the services and messages the people. Buying spends the coins at once, with Undo. With too little coin the button stays tappable and explains. "Message <name>" sends words to the GM's Waiting for you. A second visit in one block is not refused: it goes to the GM, marked "Second visit at dusk", with Yes and No. The GM ticks which activities are routine; the app answers a routine ask at once. Add service adds one service at a time from a list filtered to the settlement's size; a new service starts hidden.

**Lodging** (ts-18, ts-30, ts-41, ts-48, ts-51, ts-54, ts-55, ts-59; 87-H1, 87-H1b, 87-H1c, 87-H1d). The lodging pop-up lists the rooms with the ways to pay that the pack allows: by the day, in advance, afterwards. In advance asks for the number of nights and shows the price. "Share" opens "Share the room", which ticks characters of the party; one pays, the others read "Paid by <name>". A room with a number of sleepers stops at that number. A room paid by the day ends when the character leaves: at Start expedition the player pays in advance to keep it, or gives it up. "Rest here" is on the place; the tab has no Rest button.

**The money changer** (ts-19, ts-42, ts-52, ts-58, ts-60; 87-H2, 87-H2b). "Change coins" shows only when the setting pack says yes. It shows what the character gives, the fee and what the character gets. "Stored coins" is a pop-up with the stored amount, the day it started, the fee to take the coins out now, Withdraw and Deposit. The word "Stored" in its heading is the link to the pack's rules, where the pack has them. A fee rounds up to a whole number of the smallest coin and is never less than 1 coin.

**An encounter and the rules** (ts-21, ts-22, ts-61, scn-10; 87-H3; 87-F1 and 87-H4 are redrawn first). Start encounter uses the new Scene's encounter steps, with a "Who" step first (scn-10): where and who, with the characters at that place ticked. Only the characters in the encounter get the encounter screens. The pack's settlement text opens for players as a book.

## User Stories

**The GM**

1. As the GM, I want End expedition to ask where the party is, so that the app knows which settlement the party is in.
2. As the GM, I want to find the settlement by search, Near here or Recently visited, so that I pick it in one or two taps.
3. As the GM, I want "Other" to make a new settlement from the name I typed, so that a camp or an inn the pack does not hold still works.
4. As the GM, I want to set the transit time when I end the expedition, so that I can skip a journey I do not play out.
5. As the GM, I want an arrival card with End expedition and Not now, so that reaching a settlement does not force the end of the expedition.
6. As the GM, I want Not now to keep the Scene and the pack's travel rules, so that the party can pass through.
7. As the GM, I want the Asynchronous toggle on End expedition and in the ⋯ menu, so that I choose how time moves and can change it later.
8. As the GM, I want the toggle's words behind an "i", so that the pop-up stays calm.
9. As the GM, I want no stay length to declare, so that the party stays until I start the next expedition.
10. As the GM, I want "Advance time" to move the clock by one block, so that the most frequent step is one tap.
11. As the GM, I want an icon-only fast-forward button, so that I can advance by days and stop at a chosen part of the day.
12. As the GM, I want the Fast-Forward pop-up to show the day and part it will stop at, so that I do not overshoot.
13. As the GM, I want to be told who has not acted before the clock moves, so that no player loses their time by accident.
14. As the GM, I want to advance anyway or wait, so that the choice is mine.
15. As the GM, I want Undo on every move of the clock, so that a wrong tap costs nothing.
16. As the GM, I want the time tile to show what each character does in the current time ("has dusk free", "at the market", "passed"), so that I see the table at a glance.
17. As the GM, I want to see each character's place in the list and on the map, so that I do not track it on paper.
18. As the GM, I want a second visit in one block to reach me marked, with Yes and No, so that I rule on it.
19. As the GM, I want messages to a place's people in Waiting for you, with the person, the place and the time, so that I answer as that person.
20. As the GM, I want to answer a message with the request card's flow I know, so that there is nothing new to learn.
21. As the GM, I want to tick which activities are routine, with search, Select all and Clear, so that the app answers those for me.
22. As the GM, I want an ask that is not routine to wait for me, so that I keep control of the rest.
23. As the GM, I want Add service to add one service at a time, filtered to the settlement's size, so that a settlement with no place list gets services fast.
24. As the GM, I want "All sizes" to show the rest, so that I can add an unusual service.
25. As the GM, I want a new service to start hidden from players, so that I reveal it when I choose.
26. As the GM, I want hidden places marked "Hidden from players" on my list, so that I know what the players see.
27. As the GM, I want "5 of 6 shown" and "Hide all" on the places tile, so that I manage what is shown in one place.
28. As the GM, I want Start encounter to ask where and who, with the characters at that place ticked, so that an encounter takes only the characters present.
29. As the GM, I want Start expedition on the Settlement tab, so that I leave from where the party is.
30. As the GM, I want to leave some characters behind when an expedition starts, so that a player who stays still plays.
31. As the GM, I want the time the expedition uses to open for the characters left behind, so that one clock serves the whole campaign.
32. As the GM, I want to open the Scene tab or the Settlement tab from the ⋯ menu, so that I run both groups.
33. As the GM, I want the two switches (Out and about today, Active tonight) and the pack's two encounter checks, so that the settlement's day check and night check are mine to call.
34. As the GM, I want to see every purchase and payment, so that I can check the books.
35. As the GM, I want the settlement's rules text as a book, so that I read a rule in the pack's own words.
36. As the GM, I want closed places folded at the foot of the list, so that the open ones come first.

**A player**

37. As a player, I want the Settlement tab when my character is in a settlement, so that I see only what matters there.
38. As a player, I want the Scene tab back when the expedition starts, so that I never switch tabs by hand.
39. As a player, I want the day and the parts of the day in one row, so that I know what time it is.
40. As a player, I want the time named in story words, so that I never read a game-system word.
41. As a player, I want to see the public places of a settlement on arrival, so that I can act at once.
42. As a player, I want a place the GM hides to stay hidden, so that secrets hold.
43. As a player, I want to open a place and tap "Go here", so that my character goes there.
44. As a player, I want to go to a place from the full-screen map, so that the map is useful.
45. As a player, I want a pin on my own place, so that I find my character.
46. As a player, I want to see where the other characters are, so that we can meet.
47. As a player, I want my purchases to stay private from other players, so that my character's business is its own.
48. As a player, I want to buy a thing in one tap, with the coins spent at once, so that I do not do the sum twice.
49. As a player, I want Undo on a purchase, so that a wrong tap costs nothing.
50. As a player, I want the Buy button to explain when I have too little coin, so that I know why nothing happened.
51. As a player, I want to buy and sell several things during one visit, so that shopping is one visit.
52. As a player, I want "Message <name>" on a place's person, so that I can ask a question in my own words.
53. As a player, I want a second visit in one block to go to the GM, so that the app never refuses me.
54. As a player, I want "Pass", so that the table does not wait for me.
55. As a player, I want "Custom action", so that I can do something the pack does not list.
56. As a player, I want a routine activity answered at once, so that I do not wait for the GM.
57. As a player, I want a closed place to say why it is closed when I tap it, so that I can come back later.
58. As a player, I want the lodging's name to open its description, so that I know what I pay for.
59. As a player, I want to pay for a room by the day, in advance or afterwards, as the setting allows, so that it matches the rules we play.
60. As a player, I want "in advance" to ask for the nights and show the price, so that I know the cost before I pay.
61. As a player, I want to share my room with other characters, so that one payment covers us.
62. As a player, I want to read "Paid by <name>" on a room someone shares with me, so that I do not pay twice.
63. As a player, I want the share list to stop at the room's number of sleepers, so that we do not overfill a room.
64. As a player, I want to choose at Start expedition to keep my by-the-day room or give it up, so that my things stay safe if I pay.
65. As a player, I want "Rest here" on a place that allows rest, so that rest happens where the pack says, and each character decides its own rest (scn-8).
66. As a player, I want to change coins where the setting allows it, and see the fee before I confirm, so that I know what I get.
67. As a player, I want to deposit and withdraw stored coins, and see the fee to take them out now, so that I can leave money safe.
68. As a player, I want "Stored" to link to the pack's rules, so that I can read how storage works.
69. As a player, I want the settlement's rules as a book, so that I read them at the table.
70. As a player, I want About to open the settlement's overview, so that I know the place.
71. As a player, I want the map's key beside the full-screen map, so that I can read the numbers.
72. As a player with Asynchronous on, I want "Your time", so that I see my character's days and fill the free time.
73. As a player with Asynchronous on, I want an action to take my next free time by itself, so that I do not pick a cell.
74. As a player with Asynchronous on, I want "Pass the rest of day 15", so that I catch up in one tap.
75. As a player whose character stayed behind, I want to read "The party is away" and how much time has passed, so that I know I can act.
76. As a player whose character stayed behind, I want the normal activities, so that I still play.
77. As a player not in an encounter, I want to keep the Settlement tab, so that an encounter elsewhere does not take my screen.
78. As a player on a phone, I want the same tab in one column, with every tap area 44 px or more, so that it works in my hand.
79. As a player on a phone, I want the map tile to show numbers only, so that it stays readable.

**The pack designer**

80. As the pack designer, I want to name a setting's parts of the day with their hours and the hour the first starts, so that the app follows the setting's day.
81. As the pack designer, I want to state the block of time and the visits allowed in it, so that the visit rule is data.
82. As the pack designer, I want a between-adventures section read across the pack stack, so that a rules pack sits on any setting.
83. As the pack designer, I want to list activities with their text, their places and whether they are normal or downtime, so that the app offers the normal ones now.
84. As the pack designer, I want to state the ways to pay for lodging, a room's sleepers, whether coins can be changed, a service's sizes and a fee as a number, so that the app does the sums.
85. As the pack designer, I want to mark a settlement's overview, map and places as public, and to give a map's key, so that players see the right things on arrival.
86. As the pack designer, I want the pack checker to know these fields, so that a mistake is found before import.

## Implementation Decisions

**What is already built (no work, unless a piece below says so)**

- The town's read of the pack: `src/modules/expedition/town.ts` (`packTownPlaces`, `inTownOrder`, `townPlaceName`; the types `TownService`, `TownLodging`, `TownPlace`). It reads `settlement.services[]` and the downtime `lodgings[]` and `lifestyles[]`, field by field across the stack. A lodging's `sleeps` is read there today.
- Showing and closing a place: `src/modules/expedition/townPlaces.ts` (`showTownPlace`, command `town.showPlace`; `openTownPlace`, command `town.openPlace`). Players read `public.scene_town`.
- Showing and hiding a piece of a place: `src/modules/expedition/townParts.ts` (commands `town.showPiece`, `town.hidePiece`).
- The players' list of places: `src/modules/expedition/playersTown.ts` (`placesYouKnow`, `loadTownsHere`).
- The wide place sheet's words: `src/modules/expedition/townPlaceSheet.ts` (`loadTownPlaceWords`, `loadTownPartsShown`); its screen is `src/app/TownPlaceSheet.tsx`.
- The two switches: `src/modules/expedition/townSwitches.ts` (commands `town.outDay`, `town.activeNight`, `town.reset`; `reachesMorning`).
- Requests in town: `src/modules/requests/townRequests.ts` (command `town.askFor`; `chooseStay`, command `town.stay`; `undoBuy`, command `request.undoBuy`; `currentStay`, `overnightLines`) and `src/modules/requests/requests.ts` (commands `request.send`, `request.withdraw`, `request.answer`, `request.reply`). The request kinds in use for the town are `buy`, `sell`, `stay`, `lodging` and `askGm`.
- The stock table: `src/modules/requests/stockTable.ts`, `src/app/StockTable.tsx`.
- The GM's Waiting for you: `src/app/WaitingForYou.tsx`, with `src/app/RequestCard.tsx`.
- The purse: `src/app/PurseSheet.tsx` (commands `purse.spend`, `purse.give`, `purse.take`, `purse.add`, `purse.remove`).
- The Place picker: `src/app/PlacePicker.tsx` (`PlacePickerBody`, with `PickedPlace` kinds `place`, `pack`, `other`, `unnamed`).
- The clock and its moves: `src/modules/expedition/clock.ts`; `src/modules/expedition/play.ts` (`advanceTime`, command `time.advance`; `advanceTimeBy`, command `time.advanceBy`; `nextPartOfDay`, command `time.partOfDay`). Each takes its seconds from the app.
- Start and End expedition, who went, and the full rest: `src/modules/expedition/play.ts` (`startExpedition`, command `expedition.start`; command `expedition.end`; an expedition's `whoWent`; `fullRest`, command `expedition.fullRest`). The card after an expedition ends: `src/modules/expedition/endCard.ts` (`endCardRows`), `src/app/EndCard.tsx`.
- The tabs: `src/app/navTabs.ts` (`PlayerTab`, `TABS`, `playerTabs`, `phoneTabs`). The phone holds five tabs.

**Not built (found by search on `main` e0373ea3)**: a character's place in a settlement; a record of a character's time; the Asynchronous toggle; a message to a person; routine activities; Add service; ways to pay, paid nights and sharing for a room; changing coins; stored coins (no reader of `downtime.storedPlaces` is in `src/modules`); a public mark; a map's key; named parts of the day from a pack.

**Words of this spec.** A **block** is the pack's unit of a character's time in a settlement (4 hours in the homebrew pack). A named part of the day holds one or more blocks (there, Day and Night hold two each: 87-G2 draws six cells for one day). The word "block" is for the pack, the code and this spec only (ts-26).

**The pieces**

- **SM1, the pack reader.** A rules set may carry a `betweenAdventures` section, read across the stack as the town is read, the top pack's field winning. Its fields:
  - `option` (the option that switches the section on);
  - `time`: `parts[]` (`id`, `name`, `hours`), `startsAt` (the hour the first part starts), `block` (`hours`, `visits`). The part hours sum to the day. `block.hours` divides each part's hours;
  - `lodging.pay`: a list from `byDay`, `inAdvance`, `afterwards`;
  - `coinChanging`: `true` or absent; absent is no (ts-58);
  - `checks[]`: `id`, `name`, `parts[]`, `chance` (`die`, `on[]`), `onlyWhen`;
  - `procedure[]`: `id`, `name`, `icon`, `kind`, `text`;
  - `actions[]`: `id`, `name`, `kind` (`settlement` or `downtime`), `at[]` (place types), `text`, `source`. "Routine" is not a pack field (ts-16);
  - `book`: `title`, `items[]` (text blocks, or a `ref` to an action).
  `time`, `book`, and each entry of `checks`, `procedure` and `actions` may carry its own `option`; a part whose option is off is not read, so the two options switch their own parts. A `book` item that holds text may carry an `id`.
  On a service in `settlement.services[]`: `sizes[]` (optional) and `fee` (`share`, `unit: "percent"`; optional). A service's `kind` gains one value, `change`, for the money changer's exchange (today's kinds have none for it). On a stored place in `downtime.storedPlaces[]`: its `fee` as 07 gives it, and `rulesRef`, the `id` of a `book` item or of an action. On a settlement's location entry, its map and its places: `public: true` (optional). On a settlement's map: `key[]` (`mark`, `name`; optional).
  The four points the pack designer built are confirmed: the pack's two options start on; there are two options, not one; settlement sizes are a plain table, and a service's `sizes` holds the same words as a place's `settlement.size`; there is one encounter check for dawn, day and dusk and one for night. A field the held pack names `shareLimit` or `who` is not read and comes out of the pack. The pack checker learns each field; `docs/pack-checker.md` and 07 gain their lines. No migration.
- **SM2, the two states and arrival** (migration). The app records, for each character, the settlement it is in and its place there. End expedition takes the picked place and the transit time, moves the clock by the transit time, and puts each character who went into that settlement. "Other" creates the place as a settlement. The campaign records the Asynchronous toggle (a GM command; off at each End expedition unless the GM sets it). Start expedition takes who goes; a character not taken stays in its settlement. The sheet draws it as 97-G53 and 97-G54 (STL25; they replace 88-5): the sheet asks Where, then "Who goes": the party with each one's place, all selected at first, an outline on each one who goes, a count; Start with nobody selected says "Pick who goes first" (88-5b). It asks for the way of exploring only where the pack has no mark (scn-9; `scene-build.md`, SB2), so 88-5's Exploration method goes. Francis approved the redrawn sheet on 2026-12-22 at 03:37 UTC (page 97; phone 97-H15 and 97-H16). The arrival card redraws as one row (87-D2): the settlement's name, End expedition, Not now. A player reads another character's settlement and place through a view, never through the row (hard rule 5).
- **SM3, the Settlement tab.** A sixth tab id joins the tab list, and a player is shown either Scene or Settlement, never both, so the phone's five hold. The GM's tab follows the party: Scene while an expedition is open, Settlement when none is. The ⋯ menu (87-B2) carries "View the Scene tab" or "View the Settlement tab", and the Asynchronous toggle. The tab draws the bento of 87-A1 (player) and 87-B1 (GM): the head with the back link and the settlement's name and size; the time tile; Places; the map tile with "Key"; About and Settlement rules; for the GM also Add service, Routine activities, Waiting for you, Start encounter and Start expedition, which are the Scene's own buttons reused (ts-34). The town leaves the Scene tab (l5b-3 is replaced). Start downtime and End downtime leave every screen; their two commands stay registered so that old log lines still read (hard rule 4). The phone (87-P1): one column; the back link and the "Key" link get a 44 px tap area; the map tile shows numbers only.
- **SM4, time in a settlement** (migration). The app records what a character does with each block: a visit to a place, a custom action, a pass, a rest. The time tile (87-A1, 87-B1) shows the day, the line under it ("2nd day in Mossford"), the named parts with the current one marked, and the buttons of ts-28. With Asynchronous off, a character acts in the clock's current block. With Asynchronous on, and for a character left behind, an action takes the character's next free block up to the clock's current block (ts-40, a23), and "Your time" (87-G2) lists the character's days, with "Pass the rest of day N". A night block with a room and no other record reads "Slept". "Advance time" moves the clock by one block through the built clock move, with Undo. "Fast-Forward" (87-B3) moves it by the chosen days to the chosen part. Before either moves the clock, where a character in the settlement has a free block that the move would close, a pop-up names those characters with "Wait" and "Advance time" (ts-56; 88-1). One tap moves one block (sb-1). A second visit in one block, and a routine activity past the limit, become a request to the GM marked "Second visit at <part>" (ts-12). The left-behind tile is 87-G3.
- **SM5, places, the map and who is where.** The Places tile lists the open places first, each with the letters of the characters there and a pin on the player's own; closed places sit in the folded group "Closed now · N" with the reason on the row ("Closed at dusk"), the row `aria-disabled` and still tappable (ts-29). No message can be sent to a person at a closed place. The map opens full screen (87-A3); a tap on a place opens the pop-up that asks to go there; the key sits beside the map when the pack gives one. A wide place sheet gains "Go here" (87-C1).
- **SM6, public on arrival** (migration). Players read a settlement's overview, its map and key, and each place the pack marks `public`, from the moment their character is in the settlement, without the GM's eye. A place without the mark waits for the GM as today (`town.showPlace`). In settlements only (scn-11): everywhere else players see nothing until the GM shows it. A public place gives players what `town.showPlace` gives of it today, read live from the pack, and nothing more: no row of the book's words, no Danger box, no stat line, no hazard. Rows of a town's place show only by the new Scene's eye (`scene-build.md`, M1). If the GM hides a public place, the hide wins. The database enforces it (hard rule 5); the views that players read change, the tables do not.
- **SM7, a visit's trade and messages** (migration). Buying from a shown stock row spends the price from the buyer's purse in the same command, with Undo (ts-17; tn-1's second step "Spend N" is replaced). With too little coin the Buy button stays tappable and the pop-up says what is missing (87-C3). A new request kind carries "Message <name>": the person, the place, the block and the words; it lands in Waiting for you and the GM answers through the built request card (ts-35). What a player may read of another character's requests narrows to none of the buy, sell and lodging kinds (ts-57).
- **SM8, routine activities and Add service** (migration). The GM's Routine activities pop-up (87-E1) lists the pack's `actions` of kind `settlement`, with search, Select all and Clear. A player's ask for a ticked activity is answered at once; another ask waits for the GM. Add service (87-E2) lists the stack's services filtered to the settlement's size, with "All sizes"; one tap adds one service to this settlement, hidden from players. Where two packs give one service, the top pack's entry is listed (ts-39).
- **SM9, lodging** (migration). The lodging pop-up (87-H1) lists each room with a Take button for each way to pay in `lodging.pay`, and "Share" at the right, in line with the Take buttons, with no words beside it. In advance asks for the nights with a stepper and shows the price, and spends it at once with Undo. By the day spends one day's price at each morning the character is in the settlement. With too little coin, the player and the GM are told that the room is lost at nightfall unless paid, and to find another place to sleep; not paid by nightfall, the room is lost and both read one line (sb-5; 88-4). Afterwards records the nights and asks for the sum at Start expedition (88-2). "Share the room" (87-H1d) ticks characters of the party, up to the room's `sleeps` where given (ts-59); a sharer reads "Paid by <name>" (87-H1c) and pays nothing. At Start expedition, a character whose room is by the day gets 87-H1b: "Keep it for" with a nights stepper and the price, "Give up the room", "Pay". "Rest here" on a lodging, or on a place whose type an action's `at` names for rest, records the rest for the block (ts-30). The built pick of a lodging (`chooseStay`) is replaced by these commands; its old rows still read.
- **SM10, the money changer** (migration). On a place that has a service of kind `change` or a stored place, the sheet has the two tabs of 87-H2. "Change coins" shows only when `coinChanging` is true: an amount stepper, the coin to change into, "You give", the fee line, "You get", and the accent "Change coins"; one command takes and gives the coins and the fee, with Undo. "Stored coins" (87-H2b) shows the character's stored amount, "Since" with the day, the fee to take the coins out now, Withdraw and Deposit; "Stored" in the heading links to the stored place's `rulesRef` where present. Every fee is `amount × share ÷ 100`, rounded up to a whole number of the setting's smallest coin, and at least 1 (ts-60). Stored coins are integers per coin (hard rule 8) and belong to one character at one place.
- **SM11, an encounter in a settlement.** One way everywhere (scn-10): Start encounter on the Settlement tab opens the new Scene's encounter steps (`scene-build.md`, SB7), with a step before them: "Where" with the place, "Who" with every character in the settlement, those at the place ticked. 87-F1's own pop-up goes; its two questions are redrawn as a step of the Scene's run, for Francis's yes. The encounter opens for the ticked characters only, through SB7's one function for who is in it. A player whose character is not in it keeps the Settlement tab (ts-21). The ticket's scout says whether an encounter already holds its members; if it does not, this piece gains a migration ticket.
- **SM12, the rules as a book and About.** "Settlement rules" opens the pack's `book` in the book form of 87-H3; an item that is a `ref` shows the action's text once. "About <name>" opens the settlement's overview as far as the reader may see it. 87-H4 is the morning: the built overnight summary (`overnightLines`) is shown at the first block of a new day, for the characters in the settlement. Healing in a settlement follows the setting pack's own rest rule and nothing else (ts-61), so 87-H4's "Heal 1" goes and the frame is redrawn. **This ticket builds no healing:** the players and the GM change hit points as today. A full day of rest is a day of rest and then a full sleep of 8 hours, and the healing comes on waking (ts-62). By default the character rises at dawn, rests all day, goes to sleep at dusk and rises at dawn healed; a character who sleeps by day keeps the same order, from one waking to the next. A night that no day of rest came before heals nothing, and a broken sleep heals nothing. What interrupts the waking hours is not ruled (⚑, `docs/10-open-questions.md`); the process flow comes before any screen.
- **SM13, the two encounter checks.** The pack's day check belongs to "Out and about today" and its night check to "Active tonight" (the built switches). When the clock enters a check's first part with its switch on, the GM reads a notice with the check's name, its chance and the switch (sb-4; 88-3). The GM rolls at the table; players see nothing.
- **Docs.** 05: Modes loses the Adventure / Downtime switch; Settlements is rewritten to this spec; 06: the Settlement tab, its tiles and pop-ups join the components inventory with their Code column; 07: the fields of SM1; 04: the new records; `docs/generated/` is regenerated. The rulings file's status becomes `absorbed`.

**Every reader of what changes** (found by searching callers on `main` e0373ea3)

- *The parts of the day in a settlement* (three equal parts become the pack's named parts and its block). `src/modules/expedition/clock.ts`: `PARTS_OF_DAY`, `partOfDay`, `morningStarts`. `src/modules/expedition/sceneTop.ts`: `partOfDayWords`, `partOfDayFact`. `src/modules/expedition/play.ts`: the Advance button's label ("Next part of day") and the two mode lines that print "<mode>, <part>". `src/modules/expedition/stepPlan.ts`: the step's words, and the morning used for the town reset. `src/modules/expedition/townSwitches.ts`: `reachesMorning`. `src/modules/requests/townRequests.ts`: the morning a stay ends at (through `morningStarts`). `src/app/SceneTime.tsx`: the town's top (the part's words, its fact, the Advance label). `src/app/PartyGroups.tsx`: "a part of the day" in the town's step words. Three more files only test for a part-of-day unit to leave such a mode out, and do not print it: `src/modules/expedition/modes.ts`, `src/modules/expedition/encounterSequence.ts`, `src/modules/expedition/playersWays.ts`. A settlement mode's `step` of a part of the day in an older pack keeps reading as built (three parts) when the stack has no `betweenAdventures` time.
- *The campaign's mode* (the app stops setting Downtime). `src/modules/expedition/play.ts` (`campaignMode` on the scene). `src/modules/expedition/sceneTop.ts`: `showsTownTop`, `showsDowntimeTop`. `src/app/SceneTime.tsx` (`inTown`, `inDowntime`). `src/app/PartyGroups.tsx` (the `adventure` flag it passes). In the database, two readers of `campaigns.mode = 'downtime'`: the secret check's reveal (migration `20261029200000_m5_check_reveal.sql`) and the reminders (migration `20261029180000_m5_reminders.sql`). The column stays; no migration here changes it. The two database readers stay: a campaign no longer enters Downtime, so nothing reveals a secret check but the GM's hand (sb-3).
- *A purchase's words and steps* (ts-17 replaces tn-1). The files that read the `buy` kind: `src/modules/requests/requests.ts`, `src/modules/requests/stockTable.ts`, `src/modules/expedition/town.ts`, `src/app/RequestCard.tsx`, `src/app/WaitingForYou.tsx`, `src/app/TownRequestCards.tsx`, `src/app/TownActions.tsx`, `src/app/townTrade.ts`, `src/core/events.ts`; and the purse sheet's opening from a purchase's toast (`src/app/PurseSheet.tsx`), which goes.

## Testing Decisions

A good test here states a rule a person can see or a rule the database must hold: who may do it, what is hidden, what the screen says. It does not test how a function is built. Each test's purpose is written first as a plain sentence. Every example is invented.

- **Seam 1, the pack reader** (Vitest). SM1: each field read; the stack order; absent fields (no parts gives one flat "downtime" part; no `coinChanging` gives none); bad shapes refused by the checker (part hours that do not sum to the day; a block that does not divide a part). Prior art: `src/modules/expedition/town.test.ts`.
- **Seam 2, the commands and the database** (`src/testing/permissionCases.ts`, `supabase/tests/`; the database tests run on Home One). Each new command has allowed and not-allowed cases: only the GM moves time, sets Asynchronous, adds a service, ticks routine activities and starts an encounter; a player acts only for their own character. Hidden means hidden: a player cannot read another character's purchase, payment or stored coins; a place without the public mark is not readable before the GM shows it. Sums: the fee rounds up and is at least 1; a share stops at `sleeps`; a purchase with too little coin changes nothing. Undo is a reversing event for a purchase, a room, a change of coins, a deposit and a move of the clock. Prior art: the town's cases in `src/testing/permissionCases.ts`; `supabase/tests/m3-health.test.ts` for the logged commands.
- **Seam 3, the drawn screens** (Testing Library). The tab a player gets by where their character is; the time tile's words for each state (87-A1, 87-B1, 87-G1, 87-G3); no screen prints "block" or "Company"; a closed place and a too-poor Buy stay tappable and explain; the second visit's mark; "Paid by <name>"; "Change coins" absent without the pack's yes. Prior art: `src/app/townScreen.test.tsx`, `src/app/playersTown.test.tsx`, `src/app/timeInTown.test.tsx`, `src/app/townRequests.test.tsx`, `src/app/placePicker.test.tsx`, `src/app/endInSafety.test.tsx`.
- **Seam 4, the real-browser layout suite** (`tests/layout/`). The Settlement tab at tablet landscape and at 375 px, light and dark: no overflow; 44 px targets (the back link and "Key" included); the full-screen map; each pop-up of page 87 inside a sheet keeps its own form. WebKit runs on Home One.

Each visible piece shows its built screen beside its frame of page 87 in its `pr-text.md`.

## Out of Scope

- Downtime activities and what opens them (loop 11e); the pack's `actions` of kind `downtime` are read and not offered.
- Hiring, applicants and wages; finding specialists. Loans. Haggling and reaction rolls on a deal. Games with stakes. Reputation. Owned businesses and strongholds. Magic for sale by settlement size. The settlement generator. Prices that change by settlement.
- "Since you were here" and "Join <name>" (Francis's card of 2026-12-11, 20:27 UTC: logged as follow-ups).
- Any drop or rename of `campaigns.mode`, and the removal of the two downtime commands.
- The pack work (below): it is done on the PC, never in this repository.

## Further Notes

- **Seams.** The four seams above are the ones every earlier spec uses. Francis agreed them on a card on 2026-12-11 ("The four existing test places"). No new seam.
- **Sitting B** (answered 2026-12-11: `docs/design/rulings/town-settlement-b-2026-12-11.md`, page 88). sb-1: Advance time moves one block. sb-2: the full rest stays on the card after End expedition (`expedition.fullRest`, as built; it closes the expedition, so scn-8 does not change it). sb-3: only the GM's hand reveals a secret check. sb-4: the encounter checks reach the GM as a notice (88-3). sb-5: a by-the-day room not paid by nightfall is lost (88-4). The two owed frames are drawn and approved: 88-1 (ts-56), 88-2 (a room paid afterwards).
- **Migrations.** Seven tickets carry one each (SM2, SM4, SM6, SM7, SM8, SM9, SM10). `/to-tickets` may join two where one ticket stays a size for one worker. All go to Home One, one at a time, TEST first; the push to the main database is Francis's at sitting C.
- **Order.** SM1 first (no screen, no migration). SM2 before every other piece. SM3 before SM4 to SM12. SM4 before SM7 and SM9 (a visit and a night need the record of time). SM6, SM10, SM11 and SM12 share no file with each other once SM3 is merged.
- **Pack work in this loop** (Francis, 2026-12-11, 20:02 UTC; on the PC). When SM1 is merged: the held homebrew pack and the held zine are renamed to these fields by script and take the owed checks; his own setting pack moves onto the rebuilt homebrew rules pack and gains its public marks and map key; day and night town encounter tables are his own content, one sample first for his approval.
- **Fragile.** The readers of the three fixed parts are many (list above); a pack without `betweenAdventures` time must keep reading as today. The tab a player sees depends on one fact per character; a wrong fact shows the wrong tab to a whole table. Page 87 draws one dark frame only; dark-mode contrast is measured on the built screens at the review.
- **Model.** This spec was written on Fable; the loop's brief named Opus, medium.
