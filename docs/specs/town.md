---
status: APPROVED by Francis 2026-12-27 01:08 UTC (card). Added after his yes, from the drawings that came later: Rest here and the full day of rest, M131 to M137, and three readings (a deposit's own day, both healings, spells in a town). He has approved their pictures since. The 44 tickets are filed: #2241 to #2284 (Francis, 2026-12-27 03:49 UTC)
loop: the town
parent: #2238
replaces: `docs/specs/town-settlement.md` (parent #1136), whole. Nothing is built from that file any more
rulings: `docs/design/rulings/town-2026-12-27.md` (twn-1 to twn-41). Still in force and read with them: ts-1, ts-4, ts-5, ts-8, ts-9, ts-17 to ts-19, ts-30, ts-41, ts-42, ts-43, ts-48, ts-51, ts-52, ts-54, ts-55, ts-57 to ts-62 (`town-settlement-a-2026-12-11.md`), sb-2, sb-3, sb-5 (`town-settlement-b-2026-12-11.md`), scn-8 to scn-10 (`scene-build.md`), tsn-6
mockups: the approved pictures M27 to M109, tablet, light. And M110 to M137, approved by Francis on cards, 2026-12-27, 01:16 to 12:08 UTC. They hold a published book's words, so they are NOT in this repository: private notes repository, `scratch/settlement-review/model-town/`. Approved by Francis from 2026-12-26 to 2026-12-27 00:28 UTC. A ticket names its picture by M number and the date. What is not drawn: "Open places", below
base: `main` once the Player, Pack and Magic tabs are on it (PR 2193, branch `pack-tab`). Where this spec names a file, it names the `pack-tab` version at de9ce353e
order: the three tabs go live; then the architecture review; then this build. The review may move code, so behaviour comes first here, and files stand only in "What is built today" and "What stays of the paused branch"
migrations: MT1 to MT8 below, eight groups; a ticket that changes the database has a file of its own. Each is tested on a local database and takes its stamp from the coordinator. None drops, renames or deletes data
---

# Spec: the town

A town is played on the Scene page. Each character moves alone. The page shows the book's words for the place, and red tiles for what a person can do there. Every example is invented ("Mossford", "the Eel and Lantern", "Wenna", "Briar").

## Problem Statement

Today a town is a set of old lists under the new Scene. A player cannot go to a place alone. To buy a thing takes an ask, an answer, and a second step to spend the coins. A sale pays nothing (#1642). A player cannot take a room for some nights, share it, pay for a bath, change coins or store them. The first redesign answered this with a tab of its own, and with a count of time in blocks. The app's new look and Francis's review replaced both.

## Solution

**One page.** In a town the Scene keeps its header and its card. The card holds the book's words for the place. The GM opens each paragraph with an eye. The tiles at the right are Weather, Encounter (the GM's only) and Map. Under them stand the red action tiles: Shops and Services on the town's page, Lodgings and food at an inn, one tile for each trade at a merchant, Start expedition on a road out. People, groups and boxed rules are full tiles under those.

**Moving.** The map shows who is where. A player taps a place, then Move on. There is no limit on visits, and moving takes no time. Only the GM moves the clock.

**Acting.** Buy, Sell, Pay and Take move the coins on the tap, with Undo. Anything the shop does not offer goes to the GM as an Ask.

**Arriving and leaving.** Arrival fills every screen with the town's art and name. The GM ends the expedition there, or passes through. Start expedition asks where, who goes, and if the travel is fast.

**Night.** A room is paid by the day, in advance or afterwards. At dawn the app takes what is due. A room that is not paid by nightfall is lost.

## User Stories

**The GM: arriving, reading, moving**

1. As the GM, I want every screen to fill with the town's art and name when the party arrives, so that arriving feels like an event.
2. As the GM, I want End expedition and Not now on that screen, so that I choose if the party stays or passes through.
3. As the GM, I want a drawn skyline where the pack has no art, so that my own town has an arrival too.
4. As the GM, I want the whole entry of a place on the card, word for word, so that I never open the book.
5. As the GM, I want an eye on each paragraph, person, group and rule, so that I show one thing at a time.
6. As the GM, I want everything to start hidden, so that nothing is given away by accident.
7. As the GM, I want a person's name in the text to open that person, so that I can play them at once.
8. As the GM, I want to minimize the tiles at the right, so that a busy place stays calm.
9. As the GM, I want the page to remember what I left open, so that I do not set it twice.
10. As the GM, I want to read a place without moving anyone, so that I can prepare.
11. As the GM, I want an eye on the map and one on the key, so that I can show the picture and keep the names.
12. As the GM, I want to see each character's circle on the map and in the key, so that I know where everyone is.
13. As the GM, I want to tap some circles, a place and Move on, so that I can move a part of the party.
14. As the GM, I want a numbered list where there is no map, so that a town with no art plays the same way.

**The GM: trade, time, encounters**

15. As the GM, I want an eye on each row of Shops and Services, so that a secret shop stays secret.
16. As the GM, I want prices and stock to follow the town's own rule, so that I do no sums.
17. As the GM, I want to change one price or one item's stock with a tap, so that I can rule on the spot.
18. As the GM, I want to hide one make of a shop's goods, so that a rare craft is found in play.
19. As the GM, I want to add an item to a shop, so that my own things can be sold.
20. As the GM, I want an ask to arrive as a notice tile, so that I see it and can finish what I do.
21. As the GM, I want to answer an ask with a price and a day, or Not available, so that one pop-up settles it.
22. As the GM, I want to describe a special order in the Pack tab's own form, so that the thing works like one from the book.
23. As the GM, I want to set what share a shop pays, or stop it buying, so that a poor village does not buy a hoard.
24. As the GM, I want to see who paid for a service and which item was left, so that I can set the days and give the answer.
25. As the GM, I want to see who sleeps in which room, so that I know who is there at night.
26. As the GM, I want one switch for the lifestyle rule, so that my table can use it or not.
27. As the GM, I want Midday, Dusk, Midnight and Dawn on Advance time, so that a town day takes one tap.
28. As the GM, I want the Encounter tile to glow when a town check is due, so that I do not forget it.
29. As the GM, I want no glow when everyone is in their lodgings, so that a quiet night stays quiet.
30. As the GM, I want a switch that stops the checks, so that a safe town stays safe.
31. As the GM, I want to pick who is in an encounter, so that a fight at the docks leaves the others out.
32. As the GM, I want Undo on each act of trade and on each move of the clock, so that a wrong tap costs nothing.

**The GM: leaving**

33. As the GM, I want to start an expedition from the map, a road's page or the ⋯ menu, so that I leave from where I am.
34. As the GM, I want to pick region, area and location in turn, so that I find a place among hundreds.
35. As the GM, I want Fast travel with a travel time, so that a known road takes one tap.
36. As the GM, I want to leave some characters behind, so that a player who stays still plays.

**A player: the town**

37. As a player, I want to see the arrival on my own screen, so that I share the moment.
38. As a player, I want to read only what the GM has shown, whole, so that I trust what I read.
39. As a player, I want my place's words and tiles on one page, so that I know what I can do there.
40. As a player, I want to pick a place and tap Move on, so that I go there without asking.
41. As a player, I want to see where the others are, so that we can meet.
42. As a player, I want a grey tile to tell me why it is grey, so that I do not think the app is broken.
43. As a player, I want to suggest where the party goes next, so that the GM knows what we want.

**A player: shops and services**

44. As a player, I want to see each item with its stock and price, so that I can choose.
45. As a player, I want to open an item's details before I pay, so that I know what I get.
46. As a player, I want to buy several at once, so that eight candles are not eight taps.
47. As a player, I want the coins to leave my purse on the tap, so that I do no sum.
48. As a player, I want to be told what is missing when I have too little coin, so that I know why nothing happened.
49. As a player, I want to ask for a thing that is not in stock, or not listed, so that I can have special work done.
50. As a player, I want to read the price and the day before I order, so that I can leave it.
51. As a player, I want to pay when I collect, so that I do not lose coins on work I never get.
52. As a player, I want to cancel an order before I pay, so that I can change my mind.
53. As a player, I want to sell a thing and get the coins at once, so that treasure turns into gear.
54. As a player, I want to pay for a service on one of my items, so that I can have a ring read.
55. As a player, I want to change coins and see the fee first, so that I carry less weight.
56. As a player, I want to store coins and see what it costs to take them out, so that they are safe.
57. As a player, I want no other player to see what I buy, sell, store or pay, so that my business is my own.

**A player: nights and staying**

58. As a player, I want to take a room by the day, in advance or afterwards, as the setting allows, so that it follows our rules.
59. As a player, I want to share my room, so that one payment covers us.
60. As a player, I want to read who paid for the room I share, so that nobody pays twice.
61. As a player, I want food, baths and stabling in the same pop-up, so that an evening at an inn is one stop.
62. As a player, I want Rest here to be its own tap, so that paying does not put me to bed.
63. As a player, I want to be told in the morning that my room is not paid, so that I can act before nightfall.
64. As a player, I want to keep my room when I leave, or give it up, so that I choose what it costs.
65. As a player, I want to choose how I live and pay one sum a day, where the rule is on, so that I stop counting meals.
66. As a player whose character stays behind, I want the town's page as before, so that I still play.
67. As a player on a phone, I want the same page in one column, so that it works in my hand.

**The pack designer**

68. As the pack designer, I want to mark a named place as a shop or a service, so that it stands in the right list.
69. As the pack designer, I want to mark which sizes of town have a common service, so that each town gets the right ones.
70. As the pack designer, I want to mark an inn's quality, so that it opens the right prices.
71. As the pack designer, I want to state a town's price rule and what it does not sell, so that the app does the sums.
72. As the pack designer, I want to state a merchant's goods, makes and usual stock, so that the shop is ready to play.
73. As the pack designer, I want to give an arrival picture with no numbers, so that the arrival looks right.
74. As the pack designer, I want the pack checker to know these fields, so that I find a mistake before import.

## Implementation Decisions

### Words of this spec

- **Settlement, town:** the same thing here: a place that the pack marks as a settlement, or that a GM made as one.
- **The town's page:** the page of the settlement's own entry. **A place:** a numbered place inside it.
- **Named:** a place whose name a player may read ("What each player may read").
- **In a town:** a character has a place record in a settlement, and is not on an expedition.

### TWN1: the pack fields

The reader takes them across the pack stack; the top pack wins. The pack checker learns each one. Names are Claude's. No migration.

| Field | On | Holds |
|---|---|---|
| `offers` | a place in a settlement | what it offers: `shop`, `service`, `lodging`; one, or more |
| `sizes` | a common service | the settlement sizes that have it (built on the paused branch) |
| `quality` | an inn | `lodging` and `food`, each `poor`, `common` or `fancy`. One word stands for both |
| `prices` | a settlement | the rule's words; a factor for each kind of item, as a whole percentage; the kinds that are not sold; the only things sold of a kind |
| `trades` | a merchant | each trade's name, icon and goods: standard items, the makes it offers, each make's cost as a factor or a sum, what is usually in stock, the book's line on time for special work |
| `buys` | a merchant | what it buys, and the share it pays. Absent: anything with a price, at the setting's own share |
| `price`, `per`, `onItem` | a service line | the price, the unit in words, and if it works on an item. A price with a lower and an upper end shows Ask |
| `arrival` | a settlement | a picture with no numbers |
| `fullDayRest` | the setting | what a full day of rest gives, as a number or a die, and the rule's words. Absent: there is no full day to choose |
| `group` | a full tile's entry | the entry is a group: a gang, a guild, a society |
| `dawn`, `dusk` hours | the setting | the GM's own hours, if set; else the start of the pack's part of the day; else 06:00 and 18:00 (twn-53), set under Calendar start in Rules for this campaign (twn-69, M143). Not from the setting's daylight |

- `coinChanging`, `lodging.pay`, a stored place's `fee` with `freeAfter`, and a check's table are read as the paused branch reads them, with two repairs. `freeAfter` takes a unit (a month), not only days. `onlyWhen: "active"` is the GM's to judge: the app reminds, and works nothing out (twn-54).
- A field that is absent never breaks the page. A merchant with no `trades` shows its stock lines as one trade, "Goods". An inn with no `quality` shows the rooms and prices written on it; with none of those, it has no Lodgings and food tile. A price with no coin the setting names shows Ask.
- 11, G-340 (a shop's own terms) is closed by `prices` and `trades`. G-341 (a price at a place with no shop) is closed by a service line on any place in a settlement. G-248 goes: nothing reads a chance by size.

### TWN2: where a character is, and moving (MT1)

- The app keeps one live record for each character in a town: the settlement, and the place inside it. With no place, the character is on the town's page.
- **Move on** sets the place for the characters picked. It takes no time, asks nobody, and has Undo. A player can move only their own characters. The GM can move any.
- The GM's circles: a tap picks one, with the selected look. With none picked, all the characters in the town go (twn-11).
- A place that the player cannot name is not in the player's lists, and cannot be picked on the map. The database refuses such a move with the same answer as for a place that does not exist.
- A GM move may put a character at a place that is not named to its player. The move names it to that player.
- **Reading is not moving.** The trail over the place's name goes back to the town's page (r27). The character's circle stays where it is. The GM reads any place through the trail's lists, as reading ahead does today (`scene-build.md`, SB5), and in a town every eye works there, because a town's characters are spread. On the GM's page this replaces "The party isn't here" for a town's places.
- The GM's page opens on the place last read or moved to, and on the town's page after an arrival.
- **At go-live:** where no expedition is open and the last one ended in a settlement, each character that went reads as on that town's page. No row is written until somebody moves.
- Between expeditions, in no settlement, the Scene stays as it is today.

### TWN3: the page

- **The card** draws the whole entry with the parts the Scene's card uses. For the GM, a shut paragraph has a quiet shut eye; an open one has the accent eye. For a player, open paragraphs only, with no gap, no count and no line that says something is missing. A place with nothing open shows its name.
- An underlined name of a person opens a white pop-up with the person's words and picture, for the GM. In a player's text it is plain words, not a link.
- **The top row** and **the action tiles**: twn-5, twn-6, twn-18. A row of action tiles holds up to three; a fourth starts a new row. Each is an accent tile (`RaisedTile`, look `accent`). A place with lodging and a trade has both tiles (ours).
- **Unavailable:** Shops or Services with no row for this person uses the built unavailable tile. The GM reads "This town has no services." A player always reads "You know of no services here." (or "no shops"), if there are none or if they are hidden.
- **Full tiles:** the order is people, groups, rules, each in the pack's order. The state open or minimized is kept on the device, for each person and place.
- **Light:** the Light tile is not on the page. The clock burns no light of a character in a town. A lit light keeps its time until the character leaves (ours, r62).
- The town parts under the card today, the two town switches, Next part of day, Start downtime and End downtime leave the screens. Their commands stay registered, so that old log lines read and undo (hard rule 4).
- Between expeditions counts as downtime for the level gate (ruled 2026-12-20, #1462).

### TWN4: what is open to players (MT2)

- An eye has one state for the whole campaign: open or shut. What it opens is read by the characters who are at that place, now or later (twn-55).
- What a character read at a place stays in What we know after it leaves, as in the Scene.
- **The key's eye** names every place in the key (r2). A place that the pack marks hidden stays out of the key until its own eye is opened.
- **The eye on a row of Shops, Services or Places** names that place and puts it in that list. A shut row takes it out of the list. If the key is open, the name still stands in the key.
- Lodgings and food has no eye. It is open to each character at the inn. A drink or a dish the book marks as special has its own eye, shut at the start.
- A common shop or service starts open, for it is in no book entry and gives nothing away (twn-55; M87).
- An eye writes a log line that only the GM reads, with Undo.
- The town's places move to this from the older stores (`places.town`, and the pieces' shows). A place that the GM had shown stays shown. Nothing that was hidden opens.

### TWN5: the big map and Places

- The map with its key beside it (M54, M55, M64): numbers, names, circles, the selected row and its ring on the map, Start expedition, and Move on at the right. The selected look comes from the tokens.
- **A player** taps a number on the map, or its row in the key, then Move on. Move on with nothing picked says "Pick a place first."
- **The GM's tap** on a place opens its page, and moves nobody (twn-57). At the top of that page stands a row: a circle for each character that is elsewhere in the town, and the red "Move all here", or "Move 2 here" for the circles picked (twn-65, M139). Circles picked on the map stay picked. With everybody there, no row. The GM's map has no Move on.
- **A player, with the map shut:** the Map tile becomes the Places tile, with the places named to that player (ours). **The map open, the key shut:** the picture is there; only named places have a row and can be picked. A tap on another number says "You don't know this place yet."
- **No map in the pack:** the Places tile for everybody (M106 to M108). The GM's rows have an eye.
- A map with a second, blank picture for players follows the Scene's rule (sfm-2). In a town the players' map keeps its numbers (tsn-6).

### TWN6: arrival and End expedition (MT1, MT3)

- The party arrives when its place becomes a settlement, by any way: Move on, a relocation, or Fast travel. Each arrival fills the GM's screen and the screens of the players whose characters are there (M103, M104).
- **What it shows:** the region's name if it is known, the town's name, the day and the date. The name fades in and the art moves slowly closer. With reduced motion, nothing moves.
- **It ends** for all when the GM taps. A player's tap on the screen closes it on that device only (ours). A device that opens later does not show an arrival the GM has answered.
- **End expedition** ends it at this town. Each character that went gets a record on the town's page. The end card (experience, the full rest: sb-2) follows as today.
- **Not now:** the expedition goes on. The page is the town's, and the party moves as one, on the GM's or the caller's word. The tiles work. ⋯ End expedition ends it later (ours).
- **End expedition from the ⋯ menu, away from a town:** one pop-up, "Where does the party end up?" (#2496). It replaces the two pop-ups of the paused branch, Where and its search (Francis, 29 Dec 2026, 14:41 UTC, card; fewer taps to the nearest place: 3, not 5).
  - Three headings: Near here, Recently visited, New place. A heading with no place under it is not shown. The path of the party's place (World, Region, Area, Location) stands over them, where the search stood. A tap on a name in the path opens that level over Near here, as the Scene's tree does. A tap on a place picks it.
  - **Near here** goes up from the party's place until it is outside the dungeon. A settlement in that same Area or hex comes first and is picked. With none, the hex outside the dungeon is picked, and the hexes beside it follow. With neither, the Region's settlements are listed in the pack's order and none is picked. Three rows at most, and no distance is shown. Recently visited has two at most.
  - **New place** is a field. A typed name is the pick, and it can make a new settlement (ts-5). An empty field brings the earlier pick back.
  - Transit time stays. There is no Asynchronous switch. The main button names the picked place. With none picked it reads "End expedition", and a tap says "Pick a place first".
- **No art:** a skyline drawn from the name and the size (M105, M109). The same name and size always give the same picture. It is drawn on the device, from the tokens, and is stored nowhere.

### TWN7: Shops, Services, and a shop (MT4)

- **The lists** (M85 to M87): the named places first, by number, then the common ones. A named row has Move on, which moves the reader's own character. For the GM it moves the circles picked on the map, else all (as twn-11). A common row opens its pop-up at once, from any place in the town.
- **A shop** (M44, M81): the picture or an icon, the merchant, who is here, the shown words, the makes, the table, Sell, Ask for another item, the purse, Leave. Leave and ✕ both close the pop-up. The make that is picked has the selected fill. M44 to M48 draw it black, before r75; r75 wins, as M81 shows.
- "Who is here" names only characters at that place.
- **Stock** has two states, in or out. The GM's switch sets it. It starts from the merchant's usual stock; for a common shop, everything that a town of its size can sell is in stock. Goods with no word on stock are in, if the town can sell them. An item with a chance in the book starts out, and the GM reads the chance in the item's details (twn-45). The day's stock of today (in, out, undecided) is not carried over.
- **A price** is the book's price, times the make, times the town's rule. The rule changes only the kinds of goods that the pack names, never a service, a room or a meal (twn-46). It is worked out in whole smallest coins and rounded up. The GM's own price for an item at a shop wins, until the GM clears it. The database works out the price; the device only shows it.
- If the price or the stock changed while the pop-up was open, the purchase is refused, and the pop-up shows the new price, or Ask where the item is now out of stock. Nothing is taken. The words never say that somebody else bought it: a purchase does not change the stock, and L8 forbids it. The words are "This is out of stock now. You paid nothing." (M123).
- **The GM's shop** is M50: the eye of the shop, the eye of the make, the stock switches, the prices as buttons, who ordered, "Buys used items" with its share, Add an item. Add an item opens the Pack tab's list and its custom item form.

### TWN8: buying, selling, asking (MT5)

- **Buy** takes the price from the character's purse and puts the thing in the pack, in one request, with Undo. It lands where the Pack tab's Add item puts a thing. A bundle comes whole. The count goes from 1 to 99.
- **Which coins pay** (twn-34): any coins of that worth, with change. The app takes the price's own coin first, then smaller ones, then larger ones. This holds wherever the town takes a price: a shop, a service, a room, a meal, the lifestyle and a fee. A price is 13gp; the purse holds 5gp and 90sp; the purchase goes through when those coins are worth 13gp or more in the setting's own rates.
- **The button of a row** (twn-44, M138) shows the coins and the price, in place of the word "Buy"; a screen reader still hears "Buy", the name, the count and the price. The price is that of the whole count. The table has no price column. All its buttons have one width. In this spec "Buy" is the name of that button.
- **A row with Ask** has its price small under "Not in stock"; a price with two ends, or in words, stands there as the book says it. An order that waits has its price under "Ready day 21".
- **Too little coin:** Buy stays tappable, and says what is missing. Nothing changes.
- **Undo** of a purchase puts back the coins and takes back the thing. It is refused once the thing was used, moved to another person or changed, as today.
- **Sell** (M49) lists the character's own things. A thing with a price has "You get" and Sell; the shop's share is rounded down. A thing with a condition, with no price, not of the shop's trade, or whose share is less than one smallest coin has Ask. A thing with hidden facts sells as what the player sees it as; it always has Ask, and its row looks like any other row with Ask.
- **Ask**, on a row that is out of stock, and **Ask for another item**, in words (up to 500 characters), send a request. The GM gets a notice tile, never a pop-up. The GM's answer is M43 for a listed item and M52 for a written one: a price; Now, or Later with a number of days; Offer or Not available. At Later the pack's words for the time (`orderTime`) stand beside the days (twn-66, M140).
- **The player's answer** (M45): Leave it, or Order. An order takes no coin. An offer that is ready Now puts Buy in the row (ours).
- **An order** stands first in the shop's list, for its owner and the GM only: "Ready day 21", then Buy from that day on. Cancel order stands in its details until it is paid. A finished order waits until it is collected (twn-61).
- An offer to buy the player's thing works the same way: the GM names a price, and the player takes it or keeps the thing.
- A sale pays its coins in the same request. This closes #1642.
- The built steps "Buy it, then Spend N", the three-way stock toggle on the GM's card, and the app's own answer to an ask leave (tn-1, tn-4, tn-7, tn-8).

### TWN9: services, and an item left behind (MT5)

- A service row (M77) has its unit under the name, and Pay: a button with the coins and the price, as in a shop (twn-44, twn-64). A price with two ends stands beside the unit, with Ask. Pay takes the coins at once, with Undo. A tap on the name opens its words. Ask for another service works as Ask for another item.
- **On an item** (M78): Pay first asks which item. The item leaves the pack and stays at the place. It keeps its owner, its state and what is hidden about it. Its weight does not count while it is there.
- The GM gets a notice with the player, the service and the item. It opens M134: the book's words, the days, the answer in the GM's own words, Save. The answer can come later. Not available gives back the coins and the item.
- The item then stands first in that service's list for its owner: "Waiting for the GM", then "Ready day 17" (M131), then "Ready" and Collect (M132). From the ready day on, Collect or a tap on the item's name opens M133: the answer, if there is one, and Collect. The item goes back in the pack and keeps the answer with it, with Undo. The player cannot read the answer before the ready day (twn-40).
- A character who left the town finds the item there on the next visit.

### TWN10: the money changer (MT6)

- One pop-up, two tabs (M79, M80). Change coins is there only where the setting says yes (ts-58). Stored coins is there only where the setting has a stored place. With neither, there is no money changer row.
- **Change:** a number, a coin, the coin to change into; then "You give", "The fee" and "You get". What does not divide comes back in the next smaller coins. The fee is rounded up, and is at least 1 smallest coin (ts-60). Where the pack gives no fee, the GM types a percentage in their own Money changer pop-up, from Services, with Save (M141); it starts at 0, and at 0 nothing is taken (twn-50, twn-67).
- **Stored:** the sum for each coin, the day of the first deposit still there, the fee to take it out now, and the day from which there is no fee. Each deposit keeps its own day for the fee, and the oldest coins leave first (twn-42). The fee is due at the withdrawal, on those of the coins taken out that are not free yet. The app fills in the sum and the GM confirms it; the coins move at that tap (twn-49). Until then the player reads "Waiting for the GM" and can cancel; the GM's notice opens the fee, which the GM can change (twn-68, M142).
- **Deposit** (M135) starts at 0 and has no fee. **Withdraw** (M136) starts at all of that coin; the fee line shows only while a fee is due. One kind of coin for each tap. More than there is: "You have 64gp.", and no coin moves. The rate and the time come from the pack.
- Stored coins belong to one character, in one town. They carry no weight and do not count in the purse.

### TWN11: lodgings and food, and the dawn (MT7)

- The pop-up is M90 for a player and M91 for the GM, who has no buttons in it but the eyes. Food and more is bought with a count, as in a shop, with the price in the button (twn-44, ours). A room keeps its price a night and the word Take. It is paid and goes in the log; it puts nothing in the pack.
- **Take** picks a room. Pay by the day, in advance with a number of nights, or afterwards; only the ways the setting allows are shown. With none given, the room is paid each night (twn-47). The button that pays shows the coins and the sum, not the word "Pay"; so does the one at leaving (twn-64). A screen reader still hears "Pay" and the sum.
- **By the day:** the app takes one day's price at each dawn that the character is in the town. **In advance:** the sum goes at once, with Undo. **Afterwards:** the nights are counted, and paid at Start expedition (M95).
- **Share** (M93): circles, up to the room's beds. Those who share read "Paid by Wenna" and "Staying" (M92), and can leave the room.
- **A room not paid** (M96): at dawn, with too little coin, the player and the GM get a notice. At dusk, if it is still not paid, the room is lost, and both read one log line. Those who share it lose it too.
- **Rest here** is the character's own rest (scn-8). The player starts it, with no approval by the GM, and it moves no clock. It offers "Sleep" (M125, drawn with the older words "Until morning"; twn-74) and, where the pack has `fullDayRest`, "A full day" (M124). The sheet shows the day it ends.
- **A full day** runs from waking to waking (ts-62): a day of rest, a full sleep, healed at dawn. Started at dusk, it is sleep, a day, sleep. Started at another hour, the app fills in the first dawn after one whole day of rest and one sleep (twn-75). The GM can change the end (twn-52): in Lodgings and food, one row for each character who rests, with the end as a button that opens Day and Hour (twn-71, M145).
- **Only the GM ends it early** (twn-37), by a tap on the character's circle (M129). Nothing the player does ends it: not Move on, not a shop, not a service. A resting character walks about the town and still heals at dawn (M127); the map gives no warning. The tile (M126) says how long the rest lasts and has no button to stop. A wrong tap on Rest here has Undo, as everywhere. A character who leaves the town with an expedition no longer rests. A rest that ended early gives nothing for the unfinished day; finished days and each night slept still count (twn-63).
- **Healing is the pack's rule (ts-61). The app holds no number of its own, and no rule such as "a night alone heals nothing".** A night gives the `onGoodRest` of the way of living, else of `settlement.overnight`, else of the sleep step (sf-2: the most specific wins; `[]` gives nothing). A single room has no healing of its own (Francis, 29 Dec 2026, 14:29 UTC: a gap is modeled when a pack shows it, not before). It comes back when a real pack needs it. A full day adds `fullDayRest`. Both count (twn-38).
- **At dawn** a tile (M128) shows what the night gave, and the day's die to enter where there is one. The table rolls it. One tap heals, with Undo, never above the maximum. At full hit points there is no roll and no button. After "Sleep" it shows the night's row only.
- A night in a town gives no spells back by itself. A caster's player gets "Prepare spells" on the waking tile, as after a camp; with full hit points it stands there alone (twn-51, twn-72, M146).
- **Leaving** (M94, M95): each character that goes and has a room by the day keeps it for some nights, or gives it up. The question goes to its player. Start expedition does not wait. With no answer the GM is asked, in the player's own pop-up with the line "Wren has not answered." (twn-70, M144). Until then the room is neither given up nor paid, and the first answer counts, the player's or the GM's (twn-48, twn-76).
- **The dawn** works in this order for each character in a town: count the night; end a room whose nights in advance are used; take the room's price, or the lifestyle's; send the notice if there is too little coin. A step over several days does this for each dawn, and for each dusk, in order. It is part of the clock's own change. One Undo, or a roll back, puts back the coins, the rooms and the notices with the time.

### TWN12: lifestyle (MT7)

- The campaign's option decides if the row is there for players. The GM's switch on the pop-up (M100, M101) and the option in the setting rules are one setting.
- A player picks one of four (M99); the pick stands until it is changed. The price is taken at each dawn in a town, in place of a room by the day. With too little coin, the notice of a room not paid is used.
- The GM sees by circles who lives how. A player sees only their own pick.
- **Rooms while the rule is on** (twn-35): a character with a lifestyle takes a room of that quality, or a poorer one, for nothing. A better room costs its own price, on top of the lifestyle's. So the app still knows where they sleep. A character with no lifestyle picked pays for the room each night (twn-62).

### TWN13: time and encounters (MT8)

- **Advance time** (M75) is the Scene's pop-up with a top row: Midday, Dusk, Midnight, Dawn, the next one first. The button names the choice ("Advance to dusk"). A choice in the top row clears the number, and the other way round. It uses the Scene's own advance and its roll back.
- The Encounter tile glows as often as the pack's own checks say, if Encounter checks is on: for a day check from dawn, for a night check from dusk, and once a day from dawn where the pack makes no difference. The app does not work out who is away from their lodgings: the GM decides who is active (twn-54). The glow ends when the GM rolls, or when the check's part of the day ends.
- **The Encounter pop-up** (M76) lists the day table, the night table, Start an encounter, and the switch Encounter checks. The switch is the Scene's Encounters switch, set for this town.
- The two switches "Out and about today" and "Active tonight" are replaced by this.
- **Who** (scn-10): before the run, the GM taps the circles of those who are in it. Those at the GM's page's place are picked at the start (ours). Only they get the encounter's screens. One function says who is in an encounter; the run, the panel, Resolve and the players' read ask it. The Who step is M130. It does not ask where. Next with nobody ticked says "Pick who is in it."

### TWN14: Start expedition, and those who stay (MT3)

- Region, area, location, one column after another (M70 to M72), with a search. The circles are all picked at the start. Start with nobody picked says "Pick who goes first."
- **Fast travel** (M73): the clock moves by the travel time, and the party stands at the place. If that is a settlement, it arrives (TWN6). Off: the expedition starts, and the place's own way of exploring leads (scn-2). Where the pack marks no way of exploring, the sheet asks for it (scn-9; M137: a row over the circles, shown once a place is picked; it starts on what the place says, as the Scene's own Start does (#2296; Francis, 2026-12-27): Point to point where the place has a way on, but Wilderness at a place in a settlement; it stays with Fast travel on). A player's Suggest never has the row.
  - The row has four choices: Dungeon, Point to point, Wilderness, Waterborne (twn-39). No words stand before the row (twn-41); it keeps a spoken name (ours). In the code Point to point is a method of the expedition, not a way of exploring. So Start stores the method for it, as it does today for an Area that the pack marks `pointToPoint`, and stores no way: light, rest and an encounter's distance follow the place's default (ours). For the other three, Start stores the way, as today.
  - Until point to point is designed, that choice plays as such an Area plays today (`scene-build.md`, SB10): Travel lists the ways on, a tap moves the party and the clock at once, and with no ways the sheet has "Somewhere else".
- **A player's sheet** (M74) lists only places that player knows. Suggest sends it as the Scene's suggestions go; in a town there is no caller, so it goes to the GM.
- Those who are not picked stay where they are and keep the town's page. The clock is one for all (ts-8). Its dawns count for them too.
- **The GM, with an expedition open and characters in a town:** the page chooses between the groups as it does for a split party today. The town is one group there (ours). Each town's characters are one group.

### What each player may read

The database decides; the screen never filters (hard rule 5). Each row is one read, or one part of a read, and names the leak it must stop. Each has its own leak test, written first.

| # | A player reads | Never reads | The leak test |
|---|---|---|---|
| L1 | At the place of their own character: its open paragraphs, people, groups and rules, by the names for players | That more exists: no count, no gap, no id, no "hidden" mark | Two shut paragraphs, one open: the read has one, and no number tells of the others |
| L2 | The names and numbers of named places | A place that is not named: not in the map's list, Places, Shops, Services, the trail, a search, the log or an error | A hidden shop and a hidden service: no read of any kind holds a name, an id or a number of theirs |
| L3 | Where each other character in the town is, if that place is named to them; else only that the character is in the town | The name or the number of a place that is not named, through a circle | The GM moves Briar to a hidden place: Wenna's read says "in Mossford" and no more |
| L4 | The map's picture when its eye is open; the key when its own eye is open | The picture's file or link while the eye is shut. A labelled map where a blank one exists | The map shut: no link, no size, no file name. Shut again: no new link. A link already given may open the picture for up to an hour (twn-56) |
| L5 | "You know of no shops here." | If there are none, or if they are hidden | A town with none and a town with a hidden one give the same answer, byte for byte |
| L6 | A shop that is open to them: its open makes, items, stock as in or out, prices | A hidden make; the chance; the share before Sell; "the GM changed this" | A hidden make: no chip, item, price or order names it, for a player at the counter |
| L7 | An item's details, as the pack shows it to players | A magic or cursed item's own facts and true name | An unidentified ring in Sell, in "which item" and among the items left behind: only its face |
| L8 | Their own asks, offers, orders, purchases, sales, services and items left | The GM's answer on an item before its ready day. Another player's: no count, no line, no notice, no "sold out by Wenna" | Wenna buys, asks, orders and sells: Briar's Scene, log, notices and store hold nothing of it |
| L9 | Their own stored coins, lifestyle, room, rest and what is owed | Another character's, but for the room they share | Wenna stores 40 coins: no read of Briar's names a sum, a day or a place |
| L10 | In a room they share: who else is in it and who paid | Who sleeps in any other room | Three rooms taken: Briar reads the circles of one |
| L11 | On arrival: the town's name for players, the date, the art; the region if it is known | The town's words, its places, its size as a number; the map itself, or a picture that shows a number, a name or a hidden way of it | A town with a players' name: the arrival never sends its own name. No arrival is sent before the party is there |
| L12 | Start expedition: places they know | A place they do not know, also in a search | A search for a hidden place's exact name finds nothing, and says what a misspelt name says |
| L13 | An encounter, only if their character is in it | That a check was due, was rolled or was switched off; an encounter they are not in | A check falls due and is rolled: the player's read and the time it changed are the same as before |
| L14 | The town's price rule, in words, in a shop that is open | The same paragraph on the town's page while its eye is shut | The rule's paragraph shut, a shop open: the page's read does not hold it |
| L15 | A move to a place they cannot name | — | The answer is the one for a place that does not exist: same words, same code |

- **Words for players.** A person's, creature's or item's name goes through the built functions for players' names, and pack text through the built link rule. A player's text keeps a link only to a thing that player may open.
- **Every way out counts:** the page's read, the campaign store and its copy on the device, live messages, the log and its Undo, notices, the GM's view as a player, errors, file names. A shut eye takes the words off a device at its next read.
- **The GM's view as a player** reads what that player reads, not less and not more.

### The migrations

| | Holds |
|---|---|
| MT1 | the record of where a character is; the read of who is where (L3); Move on; the arrival's answer |
| MT2 | the eyes of a town; the players' read of a place, the map, the key and the lists (L1, L2, L4, L5) |
| MT3 | End expedition at a place; Start expedition with who goes; Fast travel |
| MT4 | a shop's stock, prices, makes and share; the reckoning of a price |
| MT5 | buy, sell, ask, offer, order, cancel; services; an item left and collected |
| MT6 | change coins; stored coins |
| MT7 | rooms, sharing, lifestyle; Rest here, a full day of rest and its healing; the dawn and the dusk in the clock's change |
| MT8 | the town's encounter checks; who is in an encounter |

- Coins and counts are whole numbers (hard rule 8). A repeated request is applied once (`repeated-requests`, #1092): each new function that adds a row or moves a coin takes a request id.
- MT1, MT3 and MT7 change functions that other work changes too (the expedition's rules, the clock). Each starts from the newest version on `main`. MT7 and MT8 never run at once.
- Each new command has its cases in the permission cases, its log sentence, its undo kind and its row in the logged commands.

### What is built today, and what becomes of it

| Built (`pack-tab`) | Then |
|---|---|
| The Scene's frame, card, tiles and header (`GmScenePage`, `PlayersScenePage`, `PlaceCard`, `PlayersPlaceCard`, `RaisedTile`) | Used, with a town's own tiles |
| Eyes on book rows (`bookRowShows.ts`, table `place_row_shows`) | Used for a town's paragraphs: one store of what is shown, not two |
| Reading ahead and the lists behind the trail (`FindPlace.tsx`, `readAhead.ts`) | Used for the GM's reading; the columns of Start expedition build on them |
| Advance time (`AdvanceTimeSheet`), roll back, the Encounter tile and run, the Encounters switch | Used, each with the change named above |
| The pop-up of a thing, the custom item form with modifiers and qualities (`ThingPopUp`, PKT13), the Purse, Add item | Used in the shop |
| Requests and the GM's notices (`requests.ts`) | Used for Ask; new kinds for the offer and the order |
| `town.ts`, `packShops.ts` (the pack's services, lodgings, shops) | Kept, and extended by TWN1 |
| `GmTownParts`, `PlayersTown`, `TownActions`, `TownPlaceSheet`, `TownScreen`, `GmTownSafety`, `StockTable`, `TownRequestCards` | Leave the screens, then the code, when the last ticket no longer needs them. What goes with them: the ruling file, What goes (twn-43) |
| `townSwitches.ts`, `townPlay.ts`, `shopStock.ts`, `townRequests.ts` | No screen uses them. Commands stay registered; old lines read and undo |

### What stays of the paused branch

Branch `town-settlement` (draft PR 1165, tip 29b42387) is not merged into anything. It is 8 tickets on a `main` of 20 December. A trial merge into `pack-tab` gives 314 conflicts, most of them in files the branch did not mean to change. **A new integration branch starts from `main`, and the parts below are copied over by hand.**

| Part | Then |
|---|---|
| The between-adventures reader and the town's fields (`betweenAdventures.ts`, `townFields.ts`), with their tests | Stay underneath: parts of the day, ways to pay, coin changing, checks and their tables, stored places. The block, the visits, the activities, the procedure and the book go: nothing reads them |
| The checker's rules (`pack-between-adventures.mjs`) | Stay, less the fields that go |
| The settlement record, "who is where", End expedition at a place, Start with who goes (migration `20261212140000`) | The shape stays. The migration is written again, with a new stamp. **As it stands it would undo a leak fix:** it replaces `private.expedition_rules` from a version older than #1589's. The Asynchronous column is never made. L3 is new |
| End expedition's pop-up (`EndExpedition.tsx`) | Stays for the ⋯ menu, without the toggle. Its two pop-ups become one, "Where does the party end up?" (TWN6; Francis, 29 Dec 2026; #2496) |
| The arrival card, and when it is due (`arrival.ts`) | The rule of when stays. The card goes for the full screen |
| The Settlement tab (`SettlementTab.tsx`), its place in the tabs, the ⋯ rows | Go |
| The level gate between expeditions | Stays as it is |
| "Read where everyone is only when it can change" | The rule stays, as a test on the new page |

The unmerged branches `stl6-settlement-tiles` and `stl9-character-time` go whole.

### The accent button

`docs/06` says one accent button on a screen. Francis ruled two exceptions, now written there: the action tiles of a town (r79), and each Move on in the Shops and Services lists (r80). In a pop-up, the one main button is the accent, at the right. Buy, Sell and Pay in a table's rows are plain. These exceptions hold in a town only.

## Open places

All of them are now drawn: private notes repository, `scratch/settlement-review/SCREENS-3.md`, with the pictures in `model-town/screens-3/`. They hold a published book's words, so they never come here.

- **Settled: M110 to M137, tablet.** Francis approved all of them on cards (2026-12-27, 01:16 to 12:08 UTC).
  - M110 to M123: empty, loading, not read, offline, and refused. M124 to M129: the full day of rest. M130: Who. M131 to M134: an item left at a service. M135, M136: Deposit and Withdraw. M137: the way of exploring. M138: the price in the button. M139 to M146 (28 December): the row that brings characters to a place, the time of an order, the typed fee, the fee confirmed, dawn and dusk, the room with no answer, the end of a rest, Prepare spells. They are in the notes, `scratch/town-build/changes-28-dec/pictures/`, named by ticket.
- **Settled: the day of a second deposit** (TWN10). Each deposit keeps its own (twn-42; Francis, 2026-12-28).
- **Settled: what ends a full day of rest.** Only the GM (twn-37; Francis, 2026-12-27).
- **Settled: the phone.** Claude decided the layouts; SCREENS-3.md, part 4, lists the choices to check at sitting C.
- **Settled: the dark theme.** It is the app's own. Words on the accent use `--on-accent`. The choice Now or Later (M43, M52) takes the selected fill, not black.
- **Not drawn, made of the same parts:** the GM offline; a tavern with food only; no encounter tables; no stored coins.
- **Not measured yet:** contrast, `impeccable audit`, a real phone, larger text. Three targets are drawn too small and are built at 44 px: the circles on the map, the links at the top of the page, and "+" in M52.

What must be true offline, drawn or not: the page opens from the device's copy. A tap that moves coins, things or people says that it needs a connection, and changes nothing.

## Testing Decisions

A good test states a rule that a person can see, or a rule that the database must hold. It does not test how a function is built. Each test's purpose is written first, as a plain sentence. Every example is invented.

The four seams are those of the older spec, which Francis agreed on 2026-12-11 ("The four existing test places"). No new seam.

1. **The pack reader and the checker** (Vitest). Each field of TWN1, the stack's order, each absent field, each bad shape. Prior art: `town.test.ts`, `packShops.test.ts`.
2. **The commands and the database** (`permissionCases.ts`, `supabase/tests/`, on a local database). **The leak tests come first: L1 to L15, each before its read is written.** Prior art: `dec-3-town-hidden.test.ts`, `dec-9-scene-hidden.test.ts`, `hiddenCanaryScene.ts`. A canary town has a hidden place, shop, service, make, person, group, rule and paragraph. Each hidden word is looked for in every read, live message, log line and error that a player can get.
   - Coins: rounding up for a price and a fee, down for a sale; a price of 0; 999 of a thing; a purse that holds "7 zz", a coin the setting does not name; two taps at once on the last coins; the same request twice.
   - The clock: one dawn; three dawns in one step; a room lost on the way; the roll back of each; a dusk with no coin; a character that left between two dawns.
   - Undo of each act, and its refusal once the thing was used.
3. **The drawn screens** (Testing Library). The tiles that each person gets at each kind of place; the grey tile's words; Buy with too little coin; the price that changed under an open pop-up; the order from Ask to Buy; the arrival for the GM, for a player, and for a late device. Prior art: `gmScenePage.test.tsx`, `playersScenePage.test.tsx`, `stockTable.test.tsx`.
4. **The browser suite** (`tests/layout/`). Tablet landscape and 375 px, light and dark: no overflow, 44 px targets, a town name of 40 letters, 21 places in the key, 8 circles at one place, a shop of 60 items, the reduced-motion arrival. Prior art: `gmScenePage.spec.ts`, `playersTown.spec.ts`.

**Speed.** The arrival must be on the screen within 1 second of the GM's tap on Francis's tablet, with the picture already on the device or with the skyline in its place. A Next turn or a Move on elsewhere reads no town again. A town page adds no request to the Scene's per-tap count. A scout checks these three numbers before the tickets are approved.

## Out of Scope

- Downtime activities, training, projects and what takes several days, but for an order and a service (loop 11e).
- Hiring, applicants and wages. Loans. Haggling and reaction rolls. Games with stakes. Reputation. Property and strongholds. The settlement generator.
- Market days, parades and other things by the calendar; a guard's arrival times as a timer. The book's words say them, and the GM runs them.
- A drop or a rename of any column, `campaigns.mode` included.
- Five parts of the first design, dropped (twn-36): routine activities; Add service; places marked Closed; the settlement rules as a book, with About; the morning summary. The eye hides a place, the card holds the book's words, and the log tells what the dawn took.
- The pack work: it is done on the PC, never in this repository.

## Further Notes

### Questions for Francis (all answered)

1. **Which coins pay.** Answered (Francis, 2026-12-27: "Yes, pay with any coins"): twn-34, in TWN8.
2. **Rooms while the lifestyle rule is on.** Answered (Francis, 2026-12-27: "Free at that quality or poorer"): twn-35, in TWN12.
3. **Old parts with no place in the new design.** Answered (Francis, 2026-12-27: "Yes, drop all five"): twn-36, in Out of Scope.

### Claude's readings to check

Each is marked "(ours)" above. The ones a table would notice: Lodgings and food needs no eye; passing through moves the party as one. The others of the first list are answered (twn-45 to twn-63).

### Proposal: the 8 joined tickets

All eight are closed on GitHub, and their work is on the paused branch only. This sorts the work. Approved with the spec; none of these eight needs a change on GitHub.

| Ticket | Was | Proposal |
|---|---|---|
| #1139 STL1 | the between-adventures reader | **Change:** copy it over, less the block, the visits, the activities, the procedure and the book |
| #1140 STL2 | the town's fields and the checker | **Change:** copy it over, less the public mark; add TWN1's fields |
| #1175 STL24 | a check names its table | **Keep** |
| #1141 STL3 | where a character is | **Change:** keep the shape; write the migration again (MT1, MT3), with L3 and without Asynchronous |
| #1142 STL4 | End expedition's pop-up, the arrival card | **Change:** keep the pop-up for the ⋯ menu, as one pop-up (TWN6, #2496); the card becomes the full screen |
| #1143 STL5 | the Settlement tab | **Close:** the tab goes. Its rule that no screen reads the Downtime mode stays |
| #1462 STL26 | the level gate between expeditions | **Keep** |
| #1464 STL27 | fewer reads of where everyone is | **Close:** its code goes with the tab. Its rule becomes a test |

**The 19 open tickets** (#1144 to #1161, #1235): closed when this spec was approved, each pointing at this file. Their work, where it lives on, gets new tickets: #1147 in TWN5; #1151 and #1152 in TWN7 and TWN8, without the message to a person; #1155 to #1157 in TWN11; #1158 and #1159 in TWN10; #1160 in TWN13; #1235 in TWN14; #1145 in TWN13. Nothing lives on of #1144, #1146, #1148 to #1150, #1153, #1154 and #1161 (twn-36). #1642 closes with TWN8. PR 1165 and parent #1136 close last.

### The pack work (PC only)

It starts when TWN1 is merged, because the names of the fields are fixed there. No book name and no book word goes into this repository.

1. Mark each named place as a shop, a service or a lodging.
2. Mark each common service with the settlement sizes that have it. The setting pack's own books name no money changer in any town; the player book gives them by size.
3. Mark each inn's quality. One inn has fancy rooms and common food.
4. Give each town its price factors by kind of item, and what is not sold there. Five of the twelve change prices; three more only limit what is sold.
5. For each merchant: its trades, standard items, makes with cost and effects, and what is usually in stock. Every stock list is empty today.
6. Join the shops' services and the inns to the player book's priced rows.
7. Mark the special drinks and dishes that start hidden. Mark the entries that are groups.
8. An arrival picture without numbers for each of the twelve towns.
9. A sheet for each person who is underlined in the text. The book's own PDF links are the guide.
10. Turn the lifestyle option's four costs on for reading, and check them against the book.
11. In the homebrew pack: the two values that the readers did not know, `onlyWhen: "active"` and a `freeAfter` in months. TWN1 reads both now, so the pack stays as it is.
12. Fill `fullDayRest` and the night's healing from the setting's own rule.
13. Run the checker, then compare three towns with the book, page by page.

### Order

TWN1 first (no screen, no migration). Then TWN2, TWN4 and TWN3, with L1 to L5: the page can be read and walked. Then TWN5 and TWN6. Then three lines that share little: TWN7, TWN8 and TWN9; TWN10; TWN11 and TWN12. Then TWN13 and TWN14. The old town parts leave the screen in one step, when TWN3 to TWN8 are in, so that no table loses its shop for a week. `/to-tickets` cuts the pieces.

### Fragile

- One fact, where a character is, decides the page, the reads, the dawn and the encounter. A wrong record shows the wrong page.
- The dawn takes coins with no tap. Its roll back must be exact.
- The sum of a town's price needs three pack fields to be right. A wrong factor is wrong for a whole town.
- The pictures show one setting. A setting with no sizes, no inn quality or no coins to change must still have a calm page.

### Shared parts that meet other loops

`RaisedTile`, `AdvanceTimeSheet`, the custom item form and the Purse are changed by the `pack-tab` branch, which is on `main` before this build. The paused parts of `scene-build.md` that name this loop's old file (SB2, SB3, SB7, SB11, SB14, SB18) are read against this one; a docs-sync brings their words over after approval.
