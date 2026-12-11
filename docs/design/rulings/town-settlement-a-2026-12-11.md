---
status: pending
milestone: December first play (the town and settlement redesign loop: normal settlement play; downtime follows in loop 11e)
absorbed-into: —
supersedes: 05 Modes (the Adventure / Downtime switch, Start downtime, End downtime: ST10, ST11), once the spec absorbs this file; ST1 (three parts of the day) for time in a settlement; tn-1 (Buy it, then Spend N); the town on the players' Scene tab (l5b-3)
---

# The town and settlement redesign, sitting A (2026-12-11)

Intent: [`docs/intents/town-settlement-2026-12-11.md`](../../intents/town-settlement-2026-12-11.md). Mockup: page 87, [`december/87-town-settlement-sitting-a.html`](../mockups/december/87-town-settlement-sitting-a.html), 27 frames.

Francis answered 25 questions in the design thread (a1 to a25), then commented on five drafts of the page (c1 to c53, d1 to d7, e1 to e4, f1 to f6, g1). He approved the screens on 2026-12-11 at 19:49 UTC ("aprpoved with the one comment"; the comment is ts-55 and is applied). He then ruled five points on cards (ts-56 to ts-60). His words, in full, are in the private notes repository (`scratch/town-settlement/`: `answers.md`, `comments-draft-1.md` to `comments-draft-5.md`). Every name and number on page 87 and in this file is invented (hard rule 2).

The ids keep the numbers they had during the sitting, because the pack designer's notes cite them. A struck id is listed at the end.

Builds on: the wide place sheet, the stock table, the request cards, eyes, rumours (loop 5b), the bento rules of pages 79, 84 and 85 (la-5 to la-10), pop-ups (fx3-7), the Place picker.

## The model

| Id | Ruling | Francis |
|---|---|---|
| ts-1 | **A settlement is a place presumed safe that can be used outside expedition play.** Towns, inns, camps and keeps are examples, not categories. Encounters and fights can still happen there | intent; a2 ("presumed to be safe") |
| ts-2 | **Two states, two tabs: Expedition (the Scene) and Settlement.** The separate Downtime mode goes. Downtime is a set of activities inside Settlement; the downtime loop builds them and rules what opens them | a7 (card: "Yes, two states only"); ts-43 |
| ts-3 | **The tab a player sees follows where their character is.** A player cannot switch. The GM switches with Start expedition and End expedition, and can open either tab from the ⋯ menu ("View the Scene tab", 87-B2) | intent; a21 |
| ts-4 | **Reaching a settlement during an expedition asks the GM.** The arrival card is one row: the settlement's name, End expedition, Not now (87-D2). Not now keeps the Scene and the pack's travel rules | a8; c33 to c35 |
| ts-5 | **End expedition asks where the party is,** with the Place picker used for departing: search, Near here, Recently visited, Other (87-D1). Other makes a new settlement from the typed name (87-D3 is its empty state). "Transit time" sets the time the journey took; the GM may skip the travel | a16; c27, c28 |
| ts-43 | **No stay length.** The party stays until the GM starts the expedition again. Nothing is declared on arrival | d2, d3, d7 ("the party stays by default until the gm starts the expedition again") |
| ts-7 | **Asynchronous is the GM's toggle.** Off: one shared clock, the party moves together, a player may pass. On: each character fills its own time. It starts off. Its words sit behind an "i" beside it (87-D1) | a12, a14; c30 |
| ts-45 | **The Asynchronous toggle** is on End expedition and, after arrival, in the ⋯ menu (87-B2). The placing in the menu is the design agent's; Francis approved the frame | follows d7; approval |
| ts-8 | **One clock for the campaign.** A character left behind when an expedition starts keeps the Settlement tab. Each part of the day the expedition uses, a skipped journey included, opens the same time for each character in the settlement (87-G3: "The party is away", "1 more day has passed") | a21, a23, a24 |
| ts-9 | **Staying behind is extended downtime.** This loop gives such a character the normal activities; downtime activities and any bonus come with the downtime loop and the pack | a22 |

## Time

| Id | Ruling | Francis |
|---|---|---|
| ts-10 | **The app reads a setting's between-adventure parts of the day.** None given: one flat part, "downtime" (87-D3). A pack may name unequal parts with their hours and the hour the first starts | intent; a20 (card: "4 in the morning") |
| ts-13 | **Time moves only when the GM moves it** | intent |
| ts-44 | **The GM's two time buttons** (87-B1): "Advance time" moves to the next part of the day; the fast-forward button moves time by a custom amount, a number of days and the part of the day to stop at (87-B3) | d7 |
| ts-50, ts-53 | **The fast-forward button is its icon alone** (an exception to ts-24: the icon is universal). Its pop-up is titled "Fast-Forward"; its accent button reads "Advance time" with the fast-forward icon | e1, e2, f2, f3 |
| ts-56 | **Advance time while a character has not acted:** the GM is told first who has not acted, and then chooses to advance or to wait. Not drawn | card, 20:14 UTC ("The GM is told first") |
| ts-11 | **A visit to a place uses the character's part of the day.** While there, the character may buy and sell several things, use its services and message its people | a15 (card: "The visit to a place") |
| ts-12 | **A second visit in one part of the day goes to the GM, marked** ("Second visit at dusk", 87-B1). A routine activity past the limit also waits for the GM. The app refuses nothing | a11 (card: "It goes to the GM, marked") |
| ts-40 | **A character's own time** (asynchronous on) is a pop-up opened from "Your time" (87-G1, 87-G2), not a grid on the tab. An action takes the next free part of the day by itself | c41, c42 |
| ts-26 | **Words.** A player never reads "block". The app names the time ("dusk", "the morning") and writes its lines in story words: "Wenna spends dusk at the Reed Market" (87-C3) | c21, c26, c39 |

## The tab

| Id | Ruling | Francis |
|---|---|---|
| ts-23 | **The bento layout** and the rules of pages 79, 84 and 85 hold on the Settlement tab (87-A1, 87-B1) | intent; c1 |
| ts-28 | **The time tile is one compact row.** A player's buttons: "Custom action" and "Pass". The GM's: the fast-forward button and "Advance time" | c2, c3, c8, c13; d7 |
| ts-14 | **Each character's place in the settlement is recorded and everyone sees it,** in the list and on the map | a10 |
| ts-57 | **Other players' purchases:** a player sees where each character is, not what the character bought or paid. The GM sees all | card, 20:15 UTC ("Only where they are") |
| ts-29 | **Closed places** go to the foot of the list in a folded group, the whole row unavailable; a tap still says why (hard rule 10). No message goes to a person at a closed place | c6 |
| ts-31 | **The map opens full screen** (87-A3). A tap on a place opens a pop-up that asks to go there. The player's own place carries a pin in the list | c5, c9 |
| ts-46 | **The map has a key** where the map's source gives one: "Key" on the map tile opens the full-screen map, with the key beside it | d1 |
| ts-33 | **About and Settlement rules** sit under the map | c12 |
| ts-32 | **The lodging's name on the tab is a link** to the place's description and its rules text, as far as the player may see them | c10 |
| ts-34 | **The GM's tab reuses the Scene's buttons** Start encounter and Start expedition | c17 |
| ts-15 | **On arrival players see what the pack marks as public:** the overview, the map with its key, public places. Secrets and hidden places wait for the GM's eye | a13 (card: "What the pack marks as public") |
| ts-21 | **An encounter in a settlement** is started by the GM from the tab (87-F1); the characters at the place are ticked; only the characters in it get the encounter screens | a8, a9 (card: "Only the characters in it") |
| ts-22 | **The rules as a book.** The pack's settlement text opens for players in book form (87-H3) | intent |

## A visit

| Id | Ruling | Francis |
|---|---|---|
| ts-17 | **Buying spends the coins at once, with Undo.** Too little coin: the button stays tappable and explains (87-C1, 87-C3) | a17 (card: "Yes, with Undo") |
| ts-35 | **Message a person.** A place's person has "Message <name>" (87-C1, 87-C2); the message lands in the GM's "Waiting for you" (87-B1). The GM answers with the built request card's flow | c20 |
| ts-30 | **Rest happens at a place** (a lodging, a bathhouse, as the pack says). No Rest button on the tab; "Rest here" is on the place (87-H1) | c7 |
| ts-16 | **Routine activities.** The pack lists the possible activities; the GM ticks which are routine, in a tick list with search, Select all and Clear (87-E1). The app answers a routine ask at once; the rest go to Waiting for you | a4, a6 |
| ts-39 | **Add service adds one service at a time,** from a list filtered to the settlement's size; "All sizes" shows the rest (87-E2). A new service starts hidden from players. Where two packs give one service, the top pack's entry is shown, as `settlement.services` is read today | a25; c36 |

## Lodging and the money changer

| Id | Ruling | Francis |
|---|---|---|
| ts-18 | **Lodging: three ways to pay** (by the day, in advance, afterwards); the pack says which a setting allows | a18 |
| ts-41 | **"In advance" asks for the number of nights and shows the price** (87-H1). "By the day" holds only while the character is in the settlement: on Start expedition the player pays in advance to keep the room and what is left in it, or gives it up (87-H1b) | c44, c46 |
| ts-48, ts-51, ts-54, ts-55 | **Sharing a lodging.** The character who takes a room may share it with other characters of the party. One pays the full price; the others stay free and see "Paid by <name>" (87-H1c). "Share" sits at the right of the lodging pop-up, in line with the Take buttons, with no words beside it (87-H1); its pop-up, "Share the room", ticks the characters (87-H1d) | d5; e3; f4, f5; g1 |
| ts-59 | **Room sharers:** a room with a number of sleepers in the pack stops at that number; a room without one has no limit | card, 20:18 UTC ("The pack's number, else no limit") |
| ts-19 | **Money changers: coin exchange and safe storage** are in this loop. Loans wait for the Money loop | a19 (card: "Add money changers and storage") |
| ts-42, ts-58 | **"Change coins" shows only when the setting pack says yes;** a pack that says nothing has none (87-H2). "Stored coins" is a pop-up with Deposit and Withdraw (87-H2b) | c49 to c51; card, 20:17 UTC ("Only when the pack says yes") |
| ts-52 | **The word "Stored" in the pop-up's heading is the link** to the pack's rules, where the pack has them | d6; e4 |
| ts-60 | **A fee is rounded up** to a whole number of the smallest coin, and is never less than 1 coin | card, 20:24 UTC ("Round up, at least 1 coin") |

## Rules for every frame

| Id | Ruling | Francis |
|---|---|---|
| ts-24 | **Buttons.** Each button has an icon, left of its text. Buttons in one group share width and height. No "…" in a button's text; a "…" button has no text | c3, c4, c11, c16, c23, c24, c32, c33, c37, c40, c43, c52 |
| ts-25 | **No explainer text on a screen.** Where a control needs words, an "i" icon beside it opens them | c14, c22, c30, c31, c34, c38, c45, c47, c48, c53 |
| ts-27 | **"Party", not "Company",** on this tab. Francis rules it for the whole app (c19); that change is outside this loop and needs its own ticket | c18, c19 |
| ts-47 | **Steppers in one pop-up share one width** | d4 |

## Struck during the sitting

ts-6 (a declared stay length) and the stay stepper: replaced by ts-43. ts-20 (a ticked list of services): replaced by ts-39. ts-36: "Ask the party for coin" is struck (c25). ts-37 and ts-38 are folded into ts-5 and ts-4. ts-49 (a separate link to the lending rules): replaced by ts-52.

## The phone (87-P1), approved by Claude

Measured on the page at 375 px: no part runs past the frame; every button is 44 px or more; the muted text on a tile is about 6.6:1. Two notes for the spec: the back link (21 px high) and the "Key" link (36 by 24 px) need a 44 px tap area. On a phone the map tile shows numbers only; the characters' letters stay in the list. Not done: the full `impeccable audit` (there is no code to audit yet), Hallmark, and a measure of dark-mode contrast.

## Departures from the mockup convention

Page 87 draws one frame in dark (87-A2); the other frames are light only. Francis approved the page as drawn. The line under a date on the time tile ("2nd day in Mossford") is the design agent's, drawn after ts-43 removed the stay length. 87-H3 carries one stand-in sentence where a pack's own text goes.

## Not in this loop

Downtime activities and what opens them (loop 11e). Hiring, applicants and wages (a3: downtime, and the hirelings loop); finding specialists is downtime (a3). Loans. Haggling and reaction rolls on a deal. Games with stakes. Reputation. Owned businesses and strongholds. Magic for sale by settlement size. The settlement generator (it reuses the service list of ts-39). Prices that change by settlement.

Two follow-ups from the page's critique, logged by Francis's card of 20:27 UTC ("Neither now, log both"): a "Since you were here" tile for play between sessions; "Join <name>" on a place's row.

## Pack fields this needs

| Field | Serves |
|---|---|
| Named parts of the day with hours, and the hour the first starts | ts-10 |
| The length of a part of the day and the visits allowed in one (one visit per character; the app counts visits, not actions) | ts-11, ts-12 |
| A between-adventures section read across the pack stack, not an exploration mode | ts-2 |
| Each activity: its name, its text, where it can be done, normal or downtime. "Routine" is the GM's tick in the app, not a pack field | ts-16, ts-22 |
| Ways to pay for lodging | ts-18 |
| A room's number of sleepers (optional) | ts-59 |
| What is public on arrival: a mark on a settlement's overview, map and places | ts-15 |
| Whether coins can be changed: yes or no on the setting; silence is no | ts-58 |
| A service's settlement sizes, and a money changer's fee as a number | ts-39, ts-60 |
| A map's key (optional) | ts-46 |

## Pack work in this loop (Francis, 2026-12-11, 20:02 UTC)

Once these fields are final, on the PC and never in this repository: his own setting pack moves onto the rebuilt homebrew rules pack; day and night town encounter tables are added as his own content.

## Docs to update when the spec absorbs this file

05 (Modes, Settlements, Downtime, the Scene tab), 06 (the Settlement tab; new components: the parts-of-day strip, the "Your time" pop-up, the tick-list filter, the map with the party's letters and a key; tap budgets), 04 (a character's place in a settlement, a visit, a shared lodging, storage at a money changer), 03 (who sees a character's place; what is public), 07 (the fields above), 11 (the gaps not built).
