---
status: written 2026-12-28 from the `/to-spec` step (Francis typed it, 22:25 UTC). No interview: each line was ruled on 28 December, or is marked "(Claude)". Francis answered the last lines with "Approve all" (22:41 UTC)
loop: the feedback loop of 28 December 2026, findings F1 to F67 of the big test of the live app
parent: #2369
rulings: `docs/design/rulings/scene-test-rulings-2026-12-28.md` (tsr-1 to tsr-57), `design-standard-2026-12-27.md` (std-18 to std-33), `move-by-map-2026-12-28.md` (mbm-1 to mbm-9), `character-creation-2026-12-28.md` (crs-1 to crs-15), `requests-as-quests-2026-12-28.md` (raq-1 to raq-7). Of the town, on the branch `town`: twn-53, twn-59
mockups: `docs/design/mockups/december/106-character-creation.html` (Francis, 2026-12-28). The other approved pictures hold a private book's words, so they stand in the private notes repository; each part below names its folder. What is not drawn: "Open places"
branches: `scene-repairs` (PR 2407), then `text-marks` (PR 2394), then `place-page`; pull requests of their own: #2378 (PR 2391), #2386 (PR 2409), #2416, #2423, #2446. What comes after them: "Order"
migrations: "The database", below. None drops, renames or deletes data
---

# Spec: the repairs after the big test

Francis tested the live app on 28 December 2026. This spec holds what changes because of it. Every example is invented ("Old Hamo", "Lantern glow", "herons").

**How to read it.** A sentence in the present tense says what must be true when the loop is done. What is built today stands only in "What is built". The tickets stand under #2369, and each part names its own. Where a ticket and this file differ, stop and ask.

## Problem Statement

The GM reads a place on the Scene, and the page falls short of the book. Bold, italics and underlines are lost. Names that lead somewhere are dead words. Nothing shows which row gives treasure. Some taps are hidden behind a second tap, and a box named "Hidden here" repeats what the text says. To move the party, the GM leaves the map and picks from a list.

The app also made up rules: a gold piece may give 1 XP where the pack names no figure, a square is 5 feet, a nap at noon lasts until dawn. A pack held obstacles and times that its book does not give.

Players meet smaller faults. A button casts a spell that they only wanted to read. A notification that was read stays. Hit points stop at the maximum. One invite serves one player. Character creation still has the old look.

## Solution

- **The book's words, whole.** A text keeps the book's bold, italics and underline. A name that the pack links opens what it names.
- **Treasure you can see.** A row, a box or a word that can give something now has an open hand after its last word. When all is given, it says "✓ Given".
- **Fewer taps.** Next turn and Move on stand beside Rules. "Hidden here" goes. The eye of the book's own line does its work.
- **Move by the map.** The GM taps the map's key or a number and reads that place ahead. A red Relocate party asks for the turns. The caller taps the map to suggest a place.
- **No rule of our own.** Where a pack is silent, the app asks the GM.
- **Weather outdoors, where the campaign has weather rules,** in each way of exploring. For players also Light, in the dark or while something is lit; the GM reads it in the marching order.
- **A person's request is a hook** that players find in Quest.
- **For players:** temporary hit points by hand, Reverse turns a spell's page, notifications go when they are read, one link invites the whole table, and creation takes the standard look.

## User Stories

**The GM reads a place**

1. As the GM, I want bold, italic and underlined words as the book prints them, so that I find the detail that the book points to.
2. As the GM, I want a tap on a creature's name to open its stat block, so that I do not search for it.
3. As the GM, I want a tap on a place's name to open that place read ahead, so that I can follow the book's references.
4. As the GM, I want a tap on a rule's name to open the rule, so that I never open the book.
5. As the GM, I want a tap on a link to win over its row's tap, so that both work.
6. As the GM, I want a link that leads nowhere to be plain words, so that no tap is dead.
7. As the GM, I want a rule's name once when its heading and its only lead say the same, so that the page is calm.
8. As the GM, I want a place's Notes to hold only my own words, so that I can trust them.
9. As the GM, I want no "Hidden here" button, so that I read each fact once.
10. As the GM, I want the eye of the book's own line to show the hidden way too, so that one tap does it.
11. As the GM, I want a secret door on a drawn level to keep Reveal, so that the party can go through once it is found.
12. As the GM, I want small-arrow rows with their bold lead and their tap, so that the page has the book's shape.

**The GM gives treasure**

13. As the GM, I want to see which row gives treasure, so that I do not try each one.
14. As the GM, I want the sign on the row that names the treasure, not on the person who holds it, so that the tap is where I look.
15. As the GM, I want a thing that a person holds to be given from its own row, so that I do not look for the person.
16. As the GM, I want a thing that a sentence names to show the sign on its word, so that I can give a bottle out of a story.
17. As the GM, I want to give a thing that nobody holds in the pack, so that the book's words are enough.
18. As the GM, I want "✓ Given" when all is gone, and Undo to bring the sign back, so that I know where we are.
19. As the GM, I want to choose how many on each give, so that the second give is like the first.
20. As the GM, I want Destroy to take the number that I pick, so that a part can burn.
21. As the GM, I want the worth of one and of all, so that I can answer a player who wants to sell one.
22. As the GM, I want no price when a lot does not divide, so that the app never tells me a wrong one.
23. As the GM, I want a thing's details to say "Appearance" and "Properties" and nothing about how it starts, so that they read like a book.

**The GM runs time, moves and encounters**

24. As the GM, I want Next turn in one tap, so that the most common step is quick.
25. As the GM, I want Move on to show the ways at once, so that I do not tap twice.
26. As the GM, I want to tap a row of the map's key and read that place ahead, so that I can prepare it.
27. As the GM, I want to tap a number on the map for the same, so that I do not look it up in the key.
28. As the GM, I want Relocate party to be the red button there, so that the next step is clear.
29. As the GM, I want the app to suggest the turns of travel and let me change them, so that lights and checks follow.
30. As the GM, I want to open eyes while I read ahead, so that the words are ready when the party arrives.
31. As the GM, I want a way with no time to ask me for the turns, so that the clock does not stand still by accident.
32. As the GM, I want a way out of the Area to name where it leads, so that it does not seem to lead back.
33. As the GM, I want the encounter's tile as tall as its words, so that nothing scrolls inside it.
34. As the GM, I want the Encounter pop-up wide, so that I can read a table.
35. As the GM, I want to see which encounters of a table were resolved, so that I do not repeat one by mistake.
36. As the GM, I want ranges written "1–2" in every table, so that they read like dice.
37. As the GM, I want no hat tile behind Rules, so that each tile does something.

**The GM and the book's rules**

38. As the GM, I want the weather in each way of exploring, so that a storm is a storm on every road.
39. As the GM of a campaign with no weather rules, I want no weather at all, so that nothing asks me for it.
40. As the GM, I want to be asked for the weather at a session's start only when the day has none, so that I roll once a day.
41. As the GM, I want to mark a place outdoors or indoors, so that the right tile shows.
42. As the GM, I want to pick a special season, so that its own table is rolled.
43. As the GM, I want both the wind and the weather on water, so that both of the book's rules count. (Not in this loop: #2450 waits for the design of water exploration.)
44. As the GM, I want to set the waking hour, so that a sleep at noon ends in the evening.
45. As the GM, I want to be asked which effects end for a bad sleeper, so that the book decides and not the app.
46. As the GM, I want tiredness to last until a good night where the book says so.
47. As the GM, I want to set how many foes give XP, so that my own judgement decides.
48. As the GM, I want treasure to give no XP where the pack names no figure, so that the app makes no rate of its own.
49. As the GM, I want to type the size of a map's square when no pack gives it, so that light shines the right way.
50. As the GM, I want each misprint and each gap of a book on a list, so that I decide on each.
51. As the GM, I want a pack's update to reach every place that I did not edit, so that a repair is not lost.
52. As the GM, I want an update to keep a line that I reworded, so that my words stay.

**Requests**

53. As the GM, I want to give a person's request from the place's text, so that it becomes something to track.
54. As the GM, I want to give it to the party or to one character, and to end it, as with any hook.
55. As a player, I want a request in Quest, under Hooks, with who asked, where and when, so that I can find it again.
56. As a player, I want the book's words without the GM's asides, so that no secret is spoiled.

**The players' Scene**

57. As a player, I want Weather outside, and Light in the dark or while a light burns, so that the tiles say what matters now.
58. As a player, I want the book's bold and italics in what I am shown.
59. As the caller, I want to tap a place on the map and suggest it, so that I point at the place we mean.
60. As a player, I want nothing on my device that I have not found, so that there is no secret to see.

**A player's character**

61. As a player, I want + at the maximum to add a temporary point, so that a blessing counts.
62. As a player, I want temporary points beside a wound, so that 3 of 5 and 3 temporary is possible.
63. As a player, I want points from two sources to add up.
64. As a player, I want Reverse to turn a spell's page without a cast, so that I can read it first.
65. As a player, I want the log to name the way that I cast.
66. As a player, I want the spell's symbol on a light that a spell lit, so that I know it from a torch.
67. As a player, I want a notification to go when I have read it, and its call to stay in Quest.
68. As a player, I want the book's chance of failure at the cast after a bad night, so that I roll it.

**A new campaign and a new character**

69. As the GM, I want a new campaign to open on inviting players, so that I know what comes first.
70. As the GM, I want one link for the whole table until I turn it off, so that I send one message.
71. As the GM, I want the first Scene to ask where and when the campaign starts, so that I can begin.
72. As a new player, I want to make my character first and land on it, so that I never see an empty Scene.
73. As a player, I want creation to look like the rest of the app, so that I read one style.
74. As a player, I want the price in the shop's button, so that I know what the tap costs.
75. As a player, I want Freeform to look like the setting's printed sheet, so that I can copy my paper.
76. As a player, I want a class's later powers on the same roll table as the first, so that one list has one look.
77. As a player on a phone or with a screen reader, I want every one of these things too, so that I am not left out.

## Implementation Decisions

"(Claude)" marks a reading that Francis did not give in words.

### Rules for every part

- **The app makes no rule of its own** (tsr-1, tsr-2). Where a pack is silent it asks the GM or takes nothing. The exceptions that Francis allowed: one hour of study for the whole party (tsr-30), a closed door stops light and marker (tsr-33), a week of 7 days with no calendar (tsr-34), points from two sources add up (tsr-20).
- **Hidden stays hidden** (hard rule 5). A player's device gets no id of a link, no place that waits, no pin of a place whose way is not in that player's own list, no worth, no GM's aside. Each leak test is written before its read.
- **No added request** when the Scene opens. A read that a pop-up needs runs when the pop-up opens.
- **Undo** takes back the whole act, from the toast and from the log.
- **A price is the button.** A button that buys with coins shows two coins and the price of the whole count, in the whole app (tsr-41). Its spoken name keeps the thing, the count and the price. Ask keeps its word, because no coin goes at that tap (tsr-41). A thing with no price keeps its word (Claude).
- **The word beside a − + control is bold,** on every screen; the hit points box keeps its small capitals (tsr-50). The approved pictures of "How many", "Temporary" and "Turns of travel" are older and show it plain: build it bold. A number that a person sets has − and +, and a tap on the number types it. A box for a dice result has none (both Claude, from Francis's "the number field needs steppers").
- **A built screen goes to Francis as a picture** before its merge, tablet landscape, light and dark. The phone is Claude's.

### BT1. Links in a text (#2355, #2373)

- On the GM's card a name that the pack links is a tap. A place opens its page read ahead, a creature its stat block, a person their sheet, a thing what its box opens, a table its rows, a rule the rule.
- The link's tap wins; the rest of the row keeps its own. The party never moves by a link.
- Each such name has the link's line under it, also where the book prints none (tsr-39). It is the app's one Link in text, in the accent, not bold.
- A link that nothing in the packs answers is plain words. So is a link to a rule that this person may not read: no dead tap and no hint.
- A rule opens in the pop-up of today, whole, with its book and page. A rule that is off says "Off in this campaign". This holds on each screen that reads links. The disfavour rule keeps its own pop-up.
- A link in a heading that folds, or in a trap's heading, is plain words, because the heading is the tap (Claude). The name that begins a trap's row still opens the trap.
- A player's card gets no link.

### BT2. The book's marks (#2365, #2366, #2367, #2415)

- **The mark:** `[[mark:<letters>|words]]`, letters b, i, u, each once, in that order. A mark may hold whole links. A link holds no mark, and a mark no mark. The words hold no `]` and no `|`.
- **Two underlines:** an underline alone points to a detail in the same text and is no tap; it is drawn in ink. A link is a tap, in the accent.
- Marks stand in rule text, in table rows and in a place's book text. Never in a name, a title, an id or a lead.
- The screens draw the marks on the GM's card, in rule text, in an entry's notes and on a player's card. The app adds no look that the book lacks: item boxes are not italic by themselves, and a stat line's labels are bold only where the pack marks them.
- **Readers that keep plain words:** a log line, a toast, a list's one line, names and titles, and the entries that the Player, Pack and Magic tabs read (a later step).
- **A player's copy keeps the underline too** (tsr-52), as #2366 and #2367 have it. Known and accepted: an underline can tell a player that the GM holds more on that word. It never carries that detail, an id or a name.
- **A player's copy** keeps the marks in a shown row and in a place's rules; each link becomes its label. A magic thing's true name stays covered with a mark round it, inside it or across it.
- **A row with the small arrow** may have a bold lead and a tap. A lead may end as the book prints it: a comma, a colon or nothing. The app then adds no full stop. A pack of today reads as before.

### BT3. Giving treasure (#2356, #2360, #2382, #2383, #2384, #2385)

- **The tap stands on the row that names the treasure** (tsr-14). A point of a list may carry it, for a hoard or an item only.
- **A held thing** opens its details, with Give at the foot. A magic item that the pack marks in rows opens its own sheet, which has Give already. The order of the look-up: treasure still here, then what a person here holds, then the plain details. If two people hold the same thing, there is no Give.
- **The sign** (tsr-13, tsr-57): the open hand after the last word, alone. No line stands round the row or the box; a box that the book prints keeps its own plain edge (std-22). No word moves when the hand comes. It is no link and no underline.
- **Which row has it:** a row whose tap can give something now. A fight, a person, a rule and a trap never have it. One function answers "to give", "given" or "neither".
- **When all is given:** the sign goes and "✓ Given" stands there. Where all was destroyed, or went outside the party, nothing stands there. While the sends are not read, neither shows and the room is kept.
- **On a word** (tsr-16, tsr-17): the thing must lie in this place's treasure, or be in the hands of a person who is here. A mere mention is a plain link, with Give on its details. After a give, "✓ Given" follows the word and Give stays, because the app does not know how many the text means. A link inside a row that has the sign has none of its own.
- **The number** (tsr-15): for a stack of two or more, the treasure's own sheet has "How many" with − and +, starting at all that is left, on each give. The foot says "Destroy 3" and "Give 3". Destroy takes that number. Coin and a held thing have no Destroy. One thing alone has no number.
- **The worth:** "50 herons each, 400 herons in all". A lot's price is divided only where nothing is left over; else "47 of them were worth 1,000 herons". **Printed by:** the hoard's rows and sheet, an encounter's treasure, what a person holds, and the row "How many". The GM's alone.
- At a place read ahead there is no sign and no Give. A player's card never has either.

Pictures (those of 28 December still show the silver outline, which went on 29 December, tsr-57): private notes, `scratch/give-treasure-sign/pictures/`: `choice-*`, `box-*` (21:08 UTC), `number-tablet-*` (21:20), `named-B-tablet-*`, `gloves-tablet-light` (21:22), approved by Francis 2026-12-28.

### BT4. The tiles of the Scene (#2357)

- **The GM's bottom row:** Rules, Next turn, Move on. Next turn passes the step at once. Move on opens the ways at once and keeps the accent. Where the way of exploring has no step: Rules and a wide Move on.
- On the GM's Scene the word "Travel" goes, and "Move on" takes its place. **Printed by:** the tile, the sheet's spoken name and the step's small line. **A player's bottom tiles do not change:** the word "Travel" stays there, and in the player's suggestion sheet. #2357 does not name them (Claude).
- **Behind Rules:** Region and Adventure alone.
- **The top tile** (tsr-22, tsr-54; outside a town, the rows with no weather rules are Claude's). The GM has no Light tile anywhere: "no need for the light tile. we have light shown in the marching order" (Francis, 29 December):

| Campaign | Where the party is | GM | Player |
|---|---|---|---|
| with weather rules | outdoors by day | Weather | Weather; Light too while something is lit |
| with weather rules | outdoors in the dark | Weather | Weather and Light |
| no weather rules | outdoors by day | nothing | Light while something is lit, else nothing |
| no weather rules | outdoors in the dark | nothing | Light |
| either | in a dungeon, indoors or underground | nothing | Light |

- **Light by day outdoors** is for players only (tsr-54). It stands only while a light of the party burns, because a torch burns down by day too. Its tap and its list, with the carriers and the turns left, are as today. When the last light goes out, the tile goes (tsr-42).
- The GM's top row is Caller, Weather and Encounter. In a Dungeon, or with no weather rules, it is Caller and Encounter.
- With weather rules and nothing to show, the tile says "Weather", and its sheet says why. A failed read says that it failed.
- **"Outdoors"** is the rule of BT10 (`outdoors`, #2438). Until BT10 is in, it means each way of exploring but a Dungeon: a place played as a Dungeon has no Weather, also under the open sky.

### BT5. Encounters (#2358, #2368, #2375, #2434, #2446)

- The encounter's tile is as tall as its words, and the page scrolls. In Surprise the roll stands over the words, at full width. The Encounter pop-up is wide in both its parts.
- A table to roll on shows its title, its own line, bold row numbers and the marks of BT2. A creature that the book prints in bold brings its stat block.
- **A resolved row** is grey and struck through: this campaign ended an encounter of this table and row with Resolve encounter. An Undo of the end takes the mark away. The row stays a tap (Francis, 22:41 UTC). A row picked by hand with no check makes no encounter, so it is never marked.
- **A place in two regions** offers the encounter table of each on a hit. Each stands in the list with its own name; the GM picks, and nothing rolls before that (#2434; tsr-46). The first region stays the place's region. A place with one region is as today. A table that no active pack has is named in the list's words for that. No player's device gets a name of a table. The picture of the built list goes to Francis before the merge.
- **A creature met only by chance** (tsr-47, #2446): its `contents` line may carry `ifMet: true`. The list "Location" leaves it out, also where an old piece was made from the line. The fight box and Fight on the creature's own sheet keep its number. A marked line never joins an unmarked one. A creature that the GM typed stays. No player's device gets the mark. A pack with no mark is as before.
- **A range reads "1–2"** in every roll table. **Printed by:** creation's tables, languages and names, kindred tables, the first-powers table, the weather sheet, the place's "Roll…" pop-up and the encounter tables.

### BT6. Details, rules and notes (#2359, #2361, #2363)

- "Appears as" reads "Appearance". **Printed by:** a thing's details, its own sheet, "What players see", the thing's forms and the category's words.
- One property stands beside "Properties" with no name of its own. Two or more keep their names. "Starts unidentified" is no row; the field still works.
- A rule whose text has one lead with the rule's own name, and no heading, prints that name once: in Region, on a player's card and in the rule reader.
- A pack never writes a place's Notes. An Update empties notes that are exactly the old pack's own lines. Notes that the GM touched stay whole. The Update's Undo puts them back.

### BT7. "Hidden here" goes (#2364, #2437)

- The button and its pop-up go at every place (mbm-7).
- **The eye of the book's line that describes the hidden way shows the line and the way,** and hides both (#2437). Two lines for one way: the way stays while one of them is shown. If the second step fails, the line stays shown and the error says that the way is not.
- **The pack field** (#2437, after #2364): a route may carry `rows`, `{ "from": "<row id>", "to": "<row id>" }`, each optional. No pack has it today. Until one has it, the app shows only the secret doors of drawn levels. The changelog says so.
- A secret door on a level that the app draws keeps Reveal, then stands on the players' map and in their ways (mbm-8).
- **Any other hidden way that no line names:** the GM tells the players. It never stands in their list, also after they used it (mbm-9).
- A look of a hazard shown before #2346 joins "Players still see", so that the GM can hide it. The chance of a Search stays in its rule.
- Each word that sends the GM to "Hidden here" changes, the door's pop-up too.
- **The lines "Wren searched here on turn 4"** and "No one has searched here yet." go from the place (tsr-43). The log's line of a Search gets the place: "Ana chose Search for Wren this turn, Flooded cellar." The logged event holds the place's id already. The name is the one that the reader may read: a reader whose group was not shown the place reads the line with no place. An old line that has the id gets the name too. **Printed by:** `turnActionSentence` (`clockLog.ts`). The clock's own line ("This turn: Wren (Search, Flooded cellar)") names the place today and stays. Other Player Actions keep their words (Claude).

Pictures: private notes, `scratch/move-by-map/pictures/H1-*`, `H2-*` (Francis, 2026-12-28, 21:31 UTC).

### BT8. Moving by the map (#2362, #2387, #2388, #2389, #2390, #2411)

- **The key** (mbm-1): each row of the GM's map key closes the map and opens that place read ahead. The row of the party's own place only closes the map.
- **The numbers:** a map entry may carry `pins`, `[{ "locationId", "x", "y" }]`, in percent of the picture. The tap area of a pin is 44 px, and the nearer pin wins where two overlap. A tap there does what its key row does. A drag is no tap. Nothing is drawn. The importer keeps `pins` for the GM alone. The keyboard and a screen reader use the key.
- **Relocate party** (mbm-2 to mbm-4) is the red button of a page read ahead, and Move on is not red there. It opens "Turns of travel": the suggested turns between − and +, and Relocate party, which moves. ✕ moves nobody. At 0 turns, and with a split party, the party moves at once with no time.
- **The suggestion:** the time of the way from here, in the way of exploring in force, with its obstacle's extra turns. Else the shortest sum along the ways. No way known, or a stretch with no time on a sum of more ways: 0. From 0 to 1000.
- 1 turn or more is the time strip's own move: lights burn, reminders come, the check follows, one Undo.
- **A way with no time** (tsr-4) opens the same pop-up from Move on, and from the GM's Yes to the caller. It suggests 0, or the obstacle's extra turns where the pack gives some (#2411). Relocate party suggests the same for that one way. Its red button says "Move on". The question on a lock or an obstacle comes first. At 0 turns the clock stands still, but the place's check on each move is raised, because the pack gives that rule. Relocate at 0 raises none.
- A `travel` of 0 is a time that the pack gives: one tap moves the party and the clock stands still (Claude).
- Such a way keeps its name: "climbing, no time given". **Printed by:** the GM's Move on, a player's ways on, and the caller's ask.
- **Eyes while reading ahead** (mbm-5): the eye of each line works. An open eye there means that players get the words when the party arrives. Before that they get nothing: no word, no count, no sign that something waits. At the arrival the words are copied from the pack as they are then. An Undo of the arrival takes them back. Another group gets nothing of what waits for the first. Pictures, treasure, fights and traps still refuse: "Do this once the party arrives."
- **The caller** (mbm-6): a ring stands over each place whose way is in that player's own list. A tap opens a pop-up with the name, the way's words and Suggest to GM. An unexplored place is "Unexplored". Its ring stands on the map as in the approved picture C2, so the caller learns where that way leads, but no name and no word more. Two ways: one ring, two rows. No key, and no rings for other players. A tap elsewhere does nothing, the same everywhere.
- **A way out of the Area** says where it leads: "0. Landing – walking, 1 hour, to the Salt Moor". A player reads that name only where the player's reads already send it; else today's words stay.

Pictures: private notes, `scratch/move-by-map/pictures/R1-*`, `R2-*`, `C1-*`, `C2-*` (Francis, 2026-12-28, 21:31 UTC).

### BT9. A person's request is a hook (#2417, #2418)

- What the book itself writes as a request is an entry of `adventureHooks` (raq-1, raq-6). No new field. A want, a fear or a claim is none.
- `text`: the book's words, less the asides for the GM and the page references. `suits`: the GM's line, never sent. `name`: the person's name as players may read it, and the book's label ("Odo Marsh: Requests"); where the name is the GM's and players have no other, the label alone (raq-4, raq-5). An absent `pays` is no fault.
- On the GM's card the book's label is a link, and the stabbed note stands after the last word. The tap opens the built pop-up that asks who hears it. After it is told, "✓ Given" stands in the note's place and the link stays (raq-2, raq-3).
- Read ahead: no note, and the tap says why not.
- A place outside a settlement shows "Calls to adventure" only for hooks that its own text does not link (raq-7).
- Send, Quest, Archive and End work as for any hook. No player's screen changes.

Pictures: private notes, `scratch/requests-as-quests/pictures/q1-quest-*` (part A, 21:47 UTC), `q2-gm-*` (21:53), approved by Francis 2026-12-28.

### BT10. Weather (#2416, #2431, #2432, #2438, #2464)

The order: #2416, #2438, #2464, #2432, then the town's #2421.

- **Only a campaign with weather rules has weather** (tsr-9): an active pack holds a weather block, or a way of exploring with its own. Any other campaign has no tile, no line and no question.
- **Any active pack** may give it. A rules set that extends another joins its base: seasons and special seasons by id, `weather` field by field. So the homebrew pack's copied tables work (tsr-23). The last pack in the campaign's order wins. A mode's own block still wins. The app and the database give the same answer.
- **One day has one weather,** in every way of exploring (tsr-8). Outdoors shows it, an adventure place too. Indoors and underground shows no weather; players read Light there (tsr-12, tsr-54).
- **A new day of weather starts at dawn,** in town and on the road (tsr-53, #2464), not at the hour the party left. Only where the weather is rolled once a day; another step still counts from the start of the expedition.
- **Outdoors:** the pack says it with one optional field on a place, `outdoors` (#2438): `true` is outdoors, `false` is indoors. A mark counts for the places inside too, and the nearest one holds. The name, the `false` and the reach inside are Claude's choice. The GM's own mark (#2432) wins and an Update keeps it (tsr-24). With no mark, a place played as a Dungeon is indoors and any other is outdoors. No field of today means it: `exploration: "wilderness"` stands over houses too, and so does `terrain`.
- **When the app asks:** at a new day, and at a session's start when the day has no weather. The second roll at each session's start goes (tsr-10, tsr-11).
- **On water** the wind and the weather are both rolled (tsr-26). **Not in this loop** (Francis, 29 December 2026): it waits for the design of water exploration (#2450). Until then a wind step works as today. The wind then gets its own tile. What follows is for that later work. The weather is asked for once a day, the wind as its step says. Each keeps its own effects, "Change", line in the log and Undo. This is #2450, after #2416: the database keeps one live roll for a step today (`weather_rolls_one_per_step`), and no drawing shows two results.
- **The GM's own mark** (#2432) is a switch "Outdoors" at the foot of the Weather pop-up, only in a campaign with weather rules. The GM has no Light pop-up any more (tsr-54), so where the switch stands while no Weather tile shows is open: it needs a new picture.
- **An effect with no number in the rule set** is the book's words, and the GM decides (tsr-25).
- **A special season:** the GM picks one on the weather card and ends it. Its table is rolled, and the pack's words on its start stand beside it. The app starts none (tsr-27).
- **Read by:** the Weather tile and sheet for the GM and players, the travel view, the day's question, and the weather functions of the database. The town's reader is #2421, in the town's loop.
- **"Until dusk" and "Until dawn"** use the hours of the town's #2271: the GM's, else the pack's, else 06:00 and 18:00. Daylight and darkness do not change.

Pictures: private notes, `scratch/loop-last-screens/sheets/2432-special-season-*` and `2432-outdoors-*`, approved by Francis 2026-12-28, 23:18 and 23:44 UTC (the phone: Claude).

### BT11. Nights (#2424, #2425, #2426, #2462)

- **The waking hour** (tsr-28): the choice "Until morning" is named "Sleep", and the GM sets the hour there, at "Rest until". The notice says the hour that was set ("Party rests until 21:00"). 8 hours are filled in, and the hour of study when a caster is there. A night may end before dawn. **Read by:** the time strip and the players' Rest sheet, which shows the length and cannot set it. Lights and timed effects follow the clock.
- **A condition from a bad night** (tsr-29) ends at that character's next good night, where the pack's condition says that it lasts until a good night's rest. Any other ends as the pack says (Claude, from tsr-1). The builder names the field that says so; where the pack is silent, the condition stays after any night, the app asks nothing, and the GM takes it off by hand, as any other status (the coordinator's choice; Francis can change it). Bad nights add up where the pack marks the condition so. One that the GM put on by hand is not taken off.
- **For a bad sleeper** the GM is asked if an effect "until rest" ends or stays, but only where the book leaves it open whether it lasts through the night (#2462; tsr-29 and its notes). The row shows the book's words. Nothing is picked before. An end that the book fixes gets no row: "until dawn" ends, a rest of a whole day stays. One Undo takes the night back.
- **"Until dawn" ends at dawn,** not only at Morning, also for someone who did not sleep (#2462).
- **For a good sleeper** each effect "until rest" ends without a question (#2462). One that the pack marks as "stays" stays for a good sleeper too (Claude).
- **The chance that a spell fails:** the pack says the chance, its words, and what gives it (a bad night, a watch). Only then can the GM mark who stood watch. That character's cast shows the words until the next good night. The table rolls; the app rolls nothing and takes no spell. A watch still does not break the night.
- **The limit** (tsr-49): "Approve spells after a bad night, only for settings that use that rule". Without the pack's rule there is no watch row, no rule line on the notice and no line at the cast. The watch row shows only characters who cast spells.
- **Pack work of its own, on the PC (#2439, for #2426):** the setting pack `fae-woodland` holds the chance as words in a condition that `onBadRest` names. It lacks `newSpellsOnBadRest`, so a bad night gives no spells back today, and a watch stands only as words in a note. The pack needs that field and the new one. The app's part alone changes nothing at the table.

Pictures: private notes, `scratch/loop-last-screens/sheets/2424-*`, `2425-*`, `2426-*`, approved by Francis 2026-12-28 (the phone: Claude). What stands on them and is not above is in the tickets' "Mockup".

### BT12. XP and the size of a square (#2428, #2429)

- **Foes who were not killed** (tsr-31): the XP step stays as it is today. The number starts at all that were met, and the GM changes it. The app does not ask, and no pack field says which foes count. The pack's own words stand under the table. #2427 is not built.
- **Treasure** (tsr-32): with no figure in the pack (`xp.treasure.perGp`), or a figure of 0, treasure gives no XP, whatever the stored setting says. With a figure: as today. The GM adds other XP under Additional XP. No switch and no figure to type. XP given before does not change. Logic only.
- **A square** (tsr-34): a map file with no size waits until the GM types the feet, at "Feet in one square". The same line stands on the level's page, and the GM can change it there. Maps from before keep 5 ft until the GM changes them (Claude). A level that the app draws from a pack's squares, with no file, is not in this loop: no campaign has one yet. The rule for it stays (Claude): it takes 5 ft, its page has the same line, and the GM's number is kept. It is built with #1864, on the grid of #1862. **Read by:** the light's reach, the fog, the marker's walk and the map's words, for the GM and players.

Pictures: private notes, `scratch/loop-last-screens/sheets/2429-*`, approved by Francis 2026-12-28, 23:12 UTC.

### BT13. Hit points and spells (#2370, #2371, #2380, #2386, #2430)

- **Temporary hit points** (tsr-18, tsr-19): + at the maximum adds one; below it, + heals. − takes temporary points first. The pop-up has a line "Temporary" with its own − and +. A typed number above the maximum becomes the maximum and temporary points. Points by hand stay until used or set to 0.
- **Two sources add up** (tsr-20). The coordinator's reading, told to Francis on 28 December: 3 by hand and 4 from an ability give 7; all go when the newest ability ends; the same ability again replaces only its own points. This replaces the second sentence of tsr-20, and point 6 of #2380 as first written. A hit takes the newest source first (Francis, 22:41 UTC). An amount stored before this counts as one source.
- The pop-up of an ability then says that its roll is added. Those words are new, so Francis sees them in the built picture.
- **"Temporary" replaces "bonus"** for hit points only. **Printed by:** the tile, the party's circle, the end card, the toast, the log and its table of records, the ability's button and pop-up, the Counts line, the character's summary and sheet, the errors and the spoken names.
- **Reverse and Cast** stand at the foot of a spell that can be cast both ways. Reverse turns the page and does nothing else. Cast casts the way that shows. It opens at the spell's own way. Reverse gets the two-faced mask, not Undo's arrow (tsr-38, tsr-51; `scratch/loop-last-screens/sheets/2430-*`, row B).
- **The log** names the way that was cast. A line from before stays as stored. A reader without the spell's name reads no word of the way.
- A light that a spell lit has the spell's symbol before its name, lit or ended.

Pictures: private notes, `scratch/temporary-hit-points/pictures/` (Francis, 2026-12-28, 20:43 UTC).

### BT14. Notifications (#2372)

- The menu lists only what waits. "Got it" and ✕ put away for good.
- A row that opens something opens it. Closing it, by ✕, Escape or a tap outside, puts it away. A row that opens nothing goes at the tap. Each has a toast with Undo: "Kept in the Quest sheet" for a call or a rumour, "Put away" for the rest, as the branch of #2372 has them (`usePlayersNotices.tsx`).
- A call or a rumour is found again in the Quest sheet. No Quest row stands in the menu (tsr-21).
- In the GM's view of a player, nothing is put away. A refused tap brings the row back and says why.

### BT15. A new campaign (#2374, #2378, #2381)

- After "Create campaign" the GM lands on Players with the invite form open. Every later opening is the Scene.
- **One link** lets each player who opens it join, until the GM taps "Deactivate link" or 14 days pass. Undo opens it again. Players who joined stay in. The limit on wrong codes stays. An invite that is open when this goes live also serves many.
- **The first Scene** of a campaign that never started an expedition is one card: "Where does the campaign start?" and "When?". The date and the time are both set under "When?" (tsr-40). Start starts the session there; the GM may start with no place. The place stays on the GM's device until Start.
- "Go to the Scene ›" stands on Players while there are none, and "Invite a player ›" in the empty marching order.
- A player with no approved character sees their characters and "Create your character", never the Scene. With one, they land on the Player tab.

Pictures: the project's files, `new-campaign-invites/first-scene-drawing.png` (20:54 UTC), `one-link-panel-drawing.png` (20:58), approved by Francis 2026-12-28.

### BT16. Character creation and level up (#2376, #2377, #2379, #2396 to #2404)

Page 106 draws each step; crs-1 to crs-15 rule it.

- **Every step:** raised tiles, two columns on a tablet, one on a phone or beside an open entry. The rules text is 16 px and as wide as its table. The Pick button of a row, the foot, and the move on after a pick stay (crs-12).
- **Scores** stand three and three. **Who they are:** the fields stand side by side where they fit. **Gear:** the load stands beside the starting coin.
- **A kit's button** is two coins and the price too; a free kit keeps "Pick" (#2400; tsr-41).
- **The shop's button** is two coins and the price. The form for a thing with a count shows the price of the whole count.
- **Take it** on a table's sheet has the tick; so have Take it and Take these under Gear.
- **The review:** one page for player and GM, in the order of the steps.
- **Freeform** takes the groups, the order and the places of the pack's `printed.boxes`. Only the boxes that the page asks for show. The rest stand last, under "Not on the sheet". It asks for Kindred and Class. With no printed sheet, the groups are those of the sheet layout.
- **The warning** at a step's foot uses the step's own word, and its sign comes only after a tap on Next.
- **A class's later powers** are the class's own roll table again, with the level in its heading, in creation and at level up. A power that the character has is refused: "Already yours: roll again". Such a level says "Roll", never "Pick" or "Choose": in the level-up preview, on the button of the choice and in the pop-up (#2404; tsr-48). It takes the place of "Choose" in the note of frame 106-7. The dice stay at the table; the app does not roll. A class that chooses keeps the rows with Pick.
- The first ticket cuts the creation style sheet into one file for each step, with no change of the look, in a commit of its own.

### BT17. Packs, their updates and the lights (#2392, #2393, #2395, #2410, #2414, #2419, #2423, #2439 to #2443, #2447)

- **An Update** follows the pack at each place where the only difference is a line that players were shown, or a line that the place never got. A shown line keeps its row, its words and its state. A line that the GM reworded stays, and the rest is updated (tsr-37). A line that the GM removed does not come back. A place that the GM edited in another way stays whole.
- **The pack creation skill** lists each misprint and each gap of the book, with its page, and corrects or fills none by itself. The owner decides (tsr-6). An obstacle, a time, an approval, a chance or a "once only" with no line of the book is an Important finding of the reviewer.
- **The pack work** is done on Francis's PC, never in this repository. Our obstacles and estimated times go out of the packs (tsr-3); the times go only when a way with no time asks the GM (BT8). The 31 approved corrections stay (tsr-7). No import of the adventure pack on the main project before #2423 is live (tsr-35). The four lines that two campaigns lost stay lost (tsr-36).
- **The packs get the new fields** in #2439 (a bad night) and #2440 (places outdoors, `rows`, `pins`, second encounter tables, and the end of the estimated times). #2447 marks the creatures that are met only by chance. #2439 also fills the field of #2425 that says when the tiredness ends, and puts the book's own words on foes in the note that stands under the XP table.
- **The real packs are tried on the new app** on the PC, on the test database, before each review: #2441 for `scene-repairs` and `text-marks`, each in its own turn; #2442 for what comes after them. The review starts with the list of faults (#2293).
- **The Scene's lights** come in one fixed order, so that two reads of one state are equal (#2414). The other lists of the Scene's read follow (#2443).

### Pack fields, new or read in a new way

| Field | Part | Shape |
|---|---|---|
| marks in a text | BT2 | `[[mark:bu\|old man]]` |
| the small arrow on a lead or a paragraph; a lead's own end mark | BT2 | named at the build |
| `tap` on a `list`, for `hoard` and `item` | BT3 | as on the other rows |
| `rows` on a route | BT7 | `{ "from", "to" }` |
| `alsoTableRefs` on a place's `encounterCheck` | BT5 | a list, each written as `tableRef` is: `["reed-setting:hill-beasts"]` |
| `ifMet` on a line of a place's `contents` | BT5 | `true` or absent: `{ "statBlockId": "marsh-rat", "count": "4d6", "ifMet": true }` |
| `pins` on a map | BT8 | `[{ "locationId", "x", "y" }]` |
| a way with a name and no value | BT8 | `{ "by": "climb", "name": "Climbing" }` |
| a request as a hook | BT9 | `adventureHooks`, as today |
| a place outdoors or indoors | BT10 | `outdoors`: `true` or `false`; it counts for the places inside too, the nearest one holds |
| the chance that a spell fails | BT11 | named at the build |

Each is optional, and a pack without it reads as today. Each goes into `docs/07-content-packs.md`, the checker, and the skill's role file, reviewer list and team file, together.

### Shapes that the packs in use hold today

Read on Francis's PC, 28 December (#2293); the full list: private notes, `scratch/big-test-repairs/pack-fields-2026-12-28.md`. The examples are invented. The app must read each of these.

| Field | Shapes in use | For |
|---|---|---|
| `seasons` | `[{ "id": "thaw", "name": "Thaw" }]` | BT10 |
| `specialSeasons` | `{ id, name, source, start, … }` with exactly one of `weatherFrom` (a season's id) and `weatherTableId`. `start` is `{ text, chance: { die, on: [1] }, length, when? }`; `length` has a `value` or a `roll`, in days. Optional: `encounterSwap`, `effects` (words) | BT10 |
| `weather` | `{ rollEvery: { value: 1, unit: "day" }, tables: { "thaw": "<table id>" }, tags: { "wet": { name, note? } }, source }`, on a rules set, and under `byOption` with `note` and sometimes `budget`. `tables` may name special seasons too | BT10 |
| the same in a rules set that has no `exploration` and extends another | the homebrew pack | BT10 |
| a mode's own weather | in no pack; the rule for it stays | BT10 |
| `onBadRest` | `[{ "condition": "<id>" }]`, one or more, on the sleep step of more than one mode | BT11 |
| `newSpellsOnBadRest` | in no pack | BT11 |
| `stacks` | `true` or absent, sometimes with `maxStacks`. A condition of a bad night may have none: then it does not add up | BT11 |
| `xp.sources` | `[{ id, name, note }]` with `foes` and `treasure`; or no `sources`, or no `xp` | BT12 |
| `travel` | one amount `{ value: 1, unit: "turn" }`; the same with **0**; a list `[{ by, name, value, unit }]` of 1 or 2 ways; or **no `travel` at all**, on each route of the setting pack. A way with a name and no value is in no pack yet | BT8 |
| `barrier` | `{ name, extraTurns, note }`, with or without `needsApproval` and `through`; or with no `extraTurns` | BT8 |
| `locked` | `{ keyItemId, note }`, either one alone, or **`{}`** | BT8 |
| `printed.boxes` | always `page` and `box`. `show` is a word, a path (`"scores.STR"`), a list, or absent (a box with a `mark`). `size` may be a decimal or absent. `loadBy` is a word or a list | BT16 |

### The database

The date part of each stamp is 20270102. The coordinator gives the stamps. The numbers 000140, 000150, 000160, 000200, 000210, 000220, 000230 and 000240 were taken back and are never used. No two tickets that replace one function run at once.

| Stamp | Ticket | What it does |
|---|---|---|
| 000110 | #2367 | the marks in a player's copy |
| 000120 | #2378 | replaces `public.redeem_invite` |
| 000130 | #2386 | one more argument, last and false by default, on `public.cast_spell` |
| from the coordinator, at the start | #2388 | a new table of the lines that wait, the GM's alone; replaces `private.put_place_rows_aside` |
| from the coordinator, at the start | #2390 | a new read, the rings of the caller's map |
| from the coordinator, at the start | #2411 | replaces `private.route_ways` |
| 000190 | #2414 | replaces `private.scene_part_lights` |
| 000930 (was 000260) | #2416 | replaces `private.weather_every` |
| from the coordinator, at the start | #2425 | replaces `private.apply_rest_flow` and `public.end_night` |
| from the coordinator, at the start | #2426, likely | builds on #2425's `public.end_night` |
| from the coordinator, at the start | #2432, if needed | the GM's outdoors mark and the picked season |
| from the coordinator, at the start | #2443 | a fixed order in 16 more `private.scene_part_…` functions |

- **The main database goes first,** then the merge, for #2378 and #2386, and for `text-marks`.
- The town's #2274 may replace `private.apply_rest_flow` too, and its #2421 the weather functions. They never run beside #2425, #2416 or #2432.

### What is built (28 December 2026, 22:30 UTC)

Nothing of this loop is live. "Built" means pushed on its branch; it is not reviewed.

| Ticket | Branch | Where |
|---|---|---|
| #2355 | `scene-repairs-2355` | `src/app/bookLinkTaps.ts`, `src/ui/LinkedWords.tsx` |
| #2356 | `scene-repairs-2356` | `src/app/bookItemTap.tsx`, `src/app/BookDetail.tsx` |
| #2365 | `text-marks` | `textRuns` in `src/modules/library/linkMarks.ts` |
| #2366 | `scene-2366-marks-on-screen` | `src/app/PlaceBook.tsx`, `src/app/bookLinkTaps.ts` |
| #2367 | `scene-2367-marks-for-players` | the migration 000110 |
| #2370, #2371 | `scene-repairs` | `src/app/SpellSheet.tsx`, `src/app/LightSection.tsx` |
| #2372, #2373 | `scene-2372-notifications-go` | `src/app/PlayersNotices.tsx`, `src/app/placeLinesAtHand.ts` |
| #2374, #2381 | `scene-2381-first-scene` (its date row changes still) | `src/app/FirstScene.tsx`, `src/app/GmCampaign.tsx` |
| #2376, #2377, #2379 | `scene-repairs` | `src/ui/creation.css`, `src/app/firstSpellsPicker.tsx` |
| #2378 | `scene-2378-one-link` | the migration 000120 |
| #2382 | `scene-2382-list-tap` | `tapsOn` in `src/modules/expedition/bookRows.ts` |
| #2386 | `scene-2386-log-cast-way` | the migration 000130 |
| #2418 | `scene-2418-requests-format` | `docs/07-content-packs.md`, the pack checker |
| #2395, #2410 | `scene-2410-no-added-rules` | `.claude/skills/pack-creation/` |

## What goes

**The "What goes" list of BT16** is on page 106, under each picture. Francis approved each picture with its list on 28 December.

| Page | Goes | Moves | Francis |
|---|---|---|---|
| 106-1, steps with a list | nothing | tablet: "Step N" to the right end of the scores line; "Help me choose" to the right end of the step's line | 20:52 |
| 106-2a, 106-2b, Scores | nothing; the prime score loses its dark edge and the box round "Prime", the experience table its box | nothing | 20:55 |
| 106-3, Who they are | the heading "Who they are" inside the step, where a group has the step's name; "(optional)" after "Add a portrait" | the portrait beside "Roll for a name"; hit points right of the starting level; the backstory right of the first own field | 20:59 |
| 106-4a, Gear | nothing; the heading "Starting coin" becomes the tile's small name | the load, "Undo last" and "Last taken" to a tile right of the coin | 21:07 |
| 106-4b, the shop | the word "Buy" and the price under a row; the link to the campaign; the Log's button | "to spend" right of the search; "‹ Gear" becomes "Back"; the groups in two columns. The ⋯ menu of the steps comes | 21:17 |
| 106-4c, Details | the die alone beside the info icon under Body; the second roll line where the table's tile says its die | the info icon beside "Body" | 21:18 |
| 106-5, the review | "From your class" under each spell (the source stands once under its line); the commas between languages | the tiles in two columns, in the order of the steps | 21:21 |
| 106-6a, Freeform | "New character in …"; the Log's button; the link to the campaign; "(optional)"; the group headings of the layout | the fields, to the places of the printed sheet. Kindred and Class come | 21:25 |
| 106-6b, the first page | "New character in …"; the Log's button; the link to the campaign; the underlined Back at the foot | Back to the top left; the title's question under the title | 21:26 |
| 106-7, level up | the Pick buttons, for a class with a roll table | nothing | 21:41 |

What page 106 lists under "Not drawn" keeps its words and controls.

**BT13, hit points.** From the approved drawing (private notes, `scratch/temporary-hit-points/STATUS.md`; Francis, 20:43 UTC):

| Today | Then |
|---|---|
| + at the maximum says why it stops | goes: it adds a temporary point |
| A typed number above the maximum, "over max" | goes: the part above becomes temporary |
| "+4 bonus stays as it is." in the pop-up | goes: the line "Temporary" shows them |
| The word "bonus" for hit points | becomes "temporary" |
| Type a value, Cancel, Set, Set max, Undo, an ability's source and end, − at 0 says why | stay |

Hit points stored above the maximum before this keep the words "over max" until a tap or Set changes them (Claude).

**BT11, the night** (the approved drawings; Francis, 2026-12-28): the name "Until morning" on the choice and in the notice goes, and so does the night that runs to dawn by itself (#2424). #2425 and #2426: nothing goes or moves.

**The other parts that change a built screen.** Each line comes from Francis's words of 28 December, on the ticket named.

| Part | Goes or moves | Then | From |
|---|---|---|---|
| BT1 | "Bold and underlined words are emphasis, never links" (srp-1) | a name that the pack links is a tap | #2355; F7, F17, F20 |
| BT2 | item boxes italic by themselves; the bold labels of a stat line that the pack does not mark | the book's own marks alone | #2366; "ALWAYS PRESERVE SOURCE FORMATTING" (19:20 UTC) |
| BT5 | the encounter's panel that scrolls by itself; the roll at the left of the words; the pop-up's narrow width | the page scrolls; the roll over the words; the wide pop-up | #2358; F12, F13, F21 |
| BT5 | "57 to 58" in a table's range | "57–58" | #2375 |
| BT6 | the row "Starts unidentified"; the name of a lone property; "Appears as"; a rule's name printed twice; the pack's lines in a place's Notes | nothing; nothing; "Appearance"; once; empty notes | #2359, #2361, #2363; F15, F26, F27, F29, F47 |
| BT8 | Relocate party at once, with no time (97-G37); the key as words only (fx3-6) | "Turns of travel", at once only at 0 turns or with a split party; each row a tap | #2387; F19 |
| BT8 | "The party isn't here" on the eye of a line read ahead | the eye works, and the words wait for the arrival | #2388; mbm-5 |
| BT10 | the second weather roll at each session's start | the app asks only when the day has no weather | #2416; tsr-10, tsr-11 |
| BT10 | "and each session" in the line under the weather table; "Change weather" moves to the foot of the pop-up, at its full width | the weather is rolled once a day; the switch "Outdoors" stands there too (but see BT10: its place needs a new picture) | #2432; the approved drawings |
| BT12 | the line "each square counts as 5 ft"; the i mark of that pop-up moves beside the ✕ | "Feet in one square" | #2429; the approved drawing |
| BT13 | the cast button for each way of a spell (104-B2); the turning arrow on Reverse | Reverse and Cast; the two-faced mask | #2370, #2430; F51, tsr-51 |
| BT15 | "a used invite never opens again" | one link lets each player join | #2378; F66 |

**BT3 and BT9: nothing goes.** In BT3 one thing changes: Destroy takes the number picked, not always all that is left (Francis, 21:20 UTC). BT9: raq, "What goes: nothing."

**BT4, BT7, BT14 and BT15's first Scene** have the four lists A to D below. They are copied from the private notes, `scratch/big-test-repairs/WHAT-GOES.md`, made from the code on `main` (340d6c10e) and the running screens. "Built" there means on a branch, not on `main`. The lines marked Q1 to Q5 had no words of Francis. Francis answered them at 22:41 UTC ("Approve all"), and the lists hold that answer.

### A. #2357: the GM's Scene tiles, behind Rules, a player's top tiles

Francis: "Remove "Travel" and let Move On function as Travel as it originally did." (F4) "Place "Next Turn" between Rules and Move On" (F5) "This should be showing weather, not light. we are outside and it's daytime" (F14) "missing weather, showing light outside during day" (F58, a player's Scene) "remove the wizard hat icon under rules for now" (F59)

#### GM, top tiles

**Changed on 29 December (tsr-54):** the GM's Light tile goes everywhere, with its pop-up. The four rows below that keep it hold no longer. Gone with it: one list of all the lights. The marching order shows each light.

| Today | Then | Words or ruling |
|---|---|---|
| Caller: the name or "No caller"; its tap opens Elect caller and Notes | stays | |
| Weather, when there is weather to show: word, symbol; its tap opens the sheet | stays; with weather rules it stands outside at all times | F14, tsr-22 |
| In the weather sheet: effects, "Lasts until the next weather roll.", who rolled, Change weather, Which season?, Which table, a row picked by hand, info icons | stays | |
| "Roll for weather" with its die, when a roll is due | stays | |
| "No weather to roll now." | stays; a failed read gets words of its own | #2357 point 4 |
| Light tile outside by day, when there is no weather to show | goes while nothing is lit; stays while something is | F14; Francis, 22:41 (Q1) |
| The pop-up behind that tile, outside by day: each light in the party, its carrier, the turns left, burnt out | stays while something is lit; else it goes with the tile | Francis, 22:41 (Q1) |
| Light tile outside in the dark | stays without weather rules. With them Weather has its place, and Light stands beside it while something is lit | tsr-22; Claude, from Q1 |
| Light tile in a Dungeon, with its pop-up | stays | |
| Encounter; it glows when a check is due | stays | |

#### GM, bottom tiles
| Today | Then | Words or ruling |
|---|---|---|
| Rules | stays | |
| Move on, wide; opens two tiles | stays; opens the ways at once | F4 |
| Behind it: Next turn (or "Next day", or the step's own word) | moves to the first row, between Rules and Move on | F5 |
| Behind it: Travel | goes as a word and a tile; Move on does its work | F4 |
| Behind it: "Set place", when the party is at no place | stays, as the word on Move on | |
| A way of exploring with no step: Rules and the wide Move on | stays | |
| Start session, Resume | stays | |

#### GM, behind Rules
| Today | Then | Words or ruling |
|---|---|---|
| A tile with a wizard hat, no word, no tap | goes | F59 |
| Region; Adventure | stay, two in the row | |

#### A player, top tiles
| Today | Then | Words or ruling |
|---|---|---|
| Caller, with Vote and Notes | stays | |
| Weather, only when the Scene has weather | stays; with weather rules it stands outside at all times. Without weather rules: no tile | F58, tsr-22 |
| Light outside by day, when the group has a light lit | stays | Francis, 22:41 (Q1), in place of F58 |
| Its tap: puts out the player's own light, with Undo, or asks "Light which?" | stays | Francis, 22:41 (Q1) |
| Its pop-up for a player with no light of their own: the group's lights | stays | Francis, 22:41 (Q1) |
| Light outside in the dark; Light in a Dungeon | stays | |
| The tiles in a town | stay | |
| Bottom tiles: Quest, Adventure, Move on with Rest, Wait, Travel | stay, the word "Travel" too: #2357 does not name them (Claude) | |

### B. #2364: the pop-up "Hidden here" (GM only)

Francis: "Remove it that button at all locations. it serves no purpose as it's information is contained within the larger text box itself and i prefer it that way." (F3) "Yes remove the apps addition. We keep the eye in location tile like everything else" "Only you tell them" (card, 21:25 UTC, a hidden way that no line names)

| Today | Then | Words or ruling |
|---|---|---|
| The button on the place card | goes | F3 |
| Each hidden way: its kind ("a secret door"), the pack's note, where it leads | goes; the book's text has it where the book says it, and Move on's list names the way with "hidden from players" | F3 |
| The eye of a way that a line of the book names | moves to that line's eye, once the pack names the line (`rows`) | "We keep the eye in location tile" |
| The eye of a secret door on a level that the app draws | moves to Reveal in the door's pop-up (there today) | "when they find the secret door they can move through it" |
| The eye of any other hidden way | goes; the GM tells the players | "Only you tell them" |
| The Search chance beside a way | moves to the rule Search (Rules, Adventure) | F3 |
| Each hazard: its name, what springs it, its chance | goes; the place's text has it where the book says it. `pack:check` notes a hazard with no line | F3 |
| A hazard's eye | moves to its line's eye (there today) | F3 |
| Closing an old hazard look that players still see | moves to ⋯, Players still see | #2364 point 4 |
| "Pell searched here on turn 12.", one line for each search on this expedition | goes from the place; the log's line of a Search gets the place's name | Francis, 22:41 (Q2) |
| "No one has searched here yet." | goes; nothing says it | Francis, 22:41 (Q2) |
| "The pack hides nothing here.", "A place typed by hand hides nothing the app knows of.", the reading and failed-read words | go with the pop-up | F3 |

### C. #2372: the Notifications menu (a player; built on `scene-2372-notifications-go`)

Francis: "tapping the note or the X on the detail screen should make the notification go away" (F57) "Notifications are a temporary holding zone." (20:57 UTC)

| Today | Then | Words or ruling |
|---|---|---|
| The menu lists what was put away: a call, a rumour, a level, a vote's result, what a trap did | goes; the menu lists only what still waits | F57 |
| Reading a call or a rumour again there | moves to the Quest sheet | F57 |
| Reading a level again there | moves to the level tile on the Player tab | F57 |
| Reading a vote's result again there | moves to the log | F57 |
| Reading again what a trap did | moves to the log: who was caught, the hit points lost, the statuses | F57 |
| The words that the GM typed for that player in a trap's alert | goes once the alert is put away: the players' log does not have them, only the GM's | Francis, 22:41 (Q3) |
| A tap on a row opens a call, a rumour or a level | stays; closing it now puts it away | F57 |
| "Got it" and ✕ on the Scene's notices | stay; they now put away for good | F57 |
| The toast "Put away under Notices" with Undo | stays, new words: "Kept in the Quest sheet" or "Put away" | #2372 point 6 |
| "No closed notifications." | goes; "Nothing new." stands there | #2372 point 6 |
| The count "N waiting" | stays | |
| The row to the Player tab's own notices (no light, a change that waits, a level) | stays; each goes when its matter is done, as today | |
| On the Scene, Notices opens this menu | goes; it opens the Player tab's own notices alone, as the Scene's tiles show the rest | Francis, 22:41 (Q4) |
| Notices put away before this change | go from the menu at once; calls and rumours are in Quest | F57 |
| The GM's view of a player: rows open to read | stays; it puts nothing away | |

### D. #2381: the first Scene of a new campaign (built on `scene-2381-first-scene`)

Only until the campaign's first expedition starts. After the first expedition ends, the page between expeditions is as today. The Mentors list and the Table library stand only on that page, so in effect they come after the first expedition, not in it.

Francis: "Players should get the option to create a character and then go to player tab when it's created. they dont see scene before they have a character. GM can go to scene but it's our new scene, not one showing mentors and steps of play. Prompt GM to choose a starting location and time for the campaign" (20:50 UTC). Drawing: "Yes, use it" (20:54 UTC).

| Today (GM) | Then | Words or ruling |
|---|---|---|
| Steps of play: Describe, Question, Act, Test, Resolve, or the pack's own; a step opens its rule | goes from this page; the rules stay in the GM reference | "not one showing mentors and steps of play" |
| Mentors: the list, each mentor's Show players | goes until after the first expedition; no other screen shows a mentor to players | the same words |
| "Mark a person as a mentor", with its info icon; "No mentors yet." | goes until after the first expedition | the same words |
| Table library ›: every table, Find, each table's rows | moves to the GM reference (the open book), panel Tables, which has a search | the drawing has no link |
| Pin a table, in the Table library only | goes until after the first expedition: during an expedition no pin can be set today either | Francis, 22:41 (Q5) |
| The line of facts between expeditions | goes; the card "Where does the campaign start?", "When?" stands there | the drawing |
| Caller, Encounter, Weather if any | stay | |
| Marching order with Edit | stays; empty, it has "Invite a player ›" | the drawing |
| Rules (Region, Adventure), Start | stay | |
| Menu, Notices, the sun, the day, ⋯, Urgent | stay | |

| Today (a player) | Then | Words or ruling |
|---|---|---|
| With no approved character: their characters and "Create your character", no Scene | stays | "they dont see scene before they have a character" |
| With one: the app opens on the Player tab | stays | the same words |

## Owed before a ticket starts

No question is open. The underline in a player's copy stays (tsr-52, 23:46 UTC). Francis answered the five lines of the "What goes" lists that had no answer ("Approve all", 22:41 UTC): Q1, Light stays outdoors by day while something is lit (since 29 December for players only, tsr-54); Q2, the searched lines go from the place and the log's line gets the place's name; Q3, Q4 and Q5 go. What the packs in use hold (#2293) is in: "Shapes that the packs in use hold today". The drawings that some tickets still wait for stand under "Open places".

## Testing Decisions

A good test states a rule that a person can see, or a rule that the database must hold. It does not test how a function is built. Its purpose is written first, as a plain sentence. Every example is invented.

**The seams** are the four that Francis agreed on for the town. No new seam (Francis, card, 2026-12-28, 22:30 UTC).

1. **The pack reader and the checker** (Vitest). Each new field, its absence and each bad shape; a pack with none of them reads as before. The weather's join to its base; the suggested turns; the groups of Freeform; the worth of a lot. Prior art: `bookRows.test.ts`, `pack-rule-text.mjs`' tests.
2. **The commands and the database** (`permissionCases.ts`, the shared scenarios on the stand-in and on a local database, `supabase/tests/`). **The leak tests come first:**
   - no id of a link and no true name, with a mark round, inside and across it (BT2)
   - lines that wait: each player's read is the same with some waiting and with none (BT8)
   - the caller's rings: a hidden way, a hidden place, another group's ways and a map not shown give no row; an unexplored place gives its position and way alone, with no name and no number (BT8)
   - a hidden way that no line names, also after a move along it (BT7)
   - a hook's `suits`, and a giver's hidden name (BT9)
   - no pin, no worth, no weather table and no reason for a mark in a player's read
   - who slept badly (BT11)

   Then: one Undo for each act; two taps at once; two players on one link at the same moment; two Updates in a row (BT17); a night that adds a condition, and one that ends it. Prior art: `link-marks-player-reads.test.ts`, `dec-9-scene-hidden.test.ts`, `hiddenCanaryScene.ts`.
3. **The drawn screens** (Testing Library). Which tap wins; the sign, "✓ Given" and Undo; each row of BT4's table for the GM and for a player; Relocate with 0 and with 3 turns; Reverse twice, then Cast; the menu after ✕; the first Scene. Prior art: `placeBook.test.tsx`, `personSheet.test.tsx`, `spellSheet.test.tsx`.
4. **The browser suite** (`tests/layout/`). Tablet landscape and 375 px, light and dark: no overflow, 44 px targets, long names, 0 and 999, a table of 20 rows, a map fitted and zoomed. No word moves when a sign comes late. Prior art: `bookRows.spec.ts`, `gmPlaceBook.spec.ts`. The new focus or touch behaviour runs in WebKit too.

**Speed.** The request counts of the Scene, the Player tab and the books do not rise. `scene_for_players` on the large sample takes no longer with marks than without.

## Out of Scope

- An obstacle that the GM adds by hand: later, with the GM toolkit (#2412, tsr-5).
- A Quest row in Notifications: refused (tsr-21).
- The shared parts, with the range buttons of a long table (F62): PR 2319 and `shared-parts-2026-12-28.md`.
- The wind and the weather both on water (#2450): it waits for the design of water exploration.
- A light that throws a beam (#2435): the app does not know where a beam points, so it needs a design sitting.
- The town (#2238), with its weather (#2421) and its hours of dawn and dusk (#2271).
- The marks in the entries that the Player, Pack and Magic tabs read on a player's device.
- A way to take a player out of a campaign.
- Showing in the log of today which old casts were reversed: the way was not kept.
- The size of a square on a level that the app draws from a pack's squares: #1864.
- F48 (withdrawn), F49 and F50 (questions, answered).

## Open places

One drawing of this loop is not approved:

- **The switch "Outdoors"** (#2432): where it stands, now that the GM has no Light pop-up (tsr-54).

## Further Notes

### Which finding stands where

| Part | Findings |
|---|---|
| BT1 | F7, F17, F20, F25, F31, F32, F55 |
| BT2 | F2, F6, F8, F9, F10, F16, F33 |
| BT3 | F18, F30, F34, F35, F37, F38, F43, F44 |
| BT4 | F4, F5, F14, F58, F59 |
| BT5 | F11, F12, F13, F21, F24, F61 |
| BT6 | F15, F26, F27, F29, F47 |
| BT7 | F1, F3 |
| BT8 | F19, F41, F42, F45 |
| BT9 | F39 |
| BT10 | F14, F58 |
| BT11, BT12 | none: from Francis's answers of 28 December, 22:03 UTC |
| BT13 | F51, F52, F53, F54 |
| BT14 | F57 |
| BT15 | F60, F66, F67 |
| BT16 | F63, F64, F65 |
| BT17 | F22, F23, F28, F36, F40, F46 (the pack), and the tickets that came of them |
| no work here | F48, F49, F50, F56, F62 |

### Order

1. `scene-repairs`: #2355 to #2363, #2370 to #2377, #2379, #2381. It goes to `main` first.
2. `text-marks`: #2365, #2382, #2366, #2367, #2395, #2410, #2414, then #2383. Its database part goes to the main project before its merge.
3. After PR 2319 is on `main`: #2368, #2380.
4. `place-page` starts from the tip of `text-marks` when #2383 is in it, and takes in `scene-repairs` before #2364 starts. It takes in `main` with #2416 before #2411 starts. It holds:
   - #2384 and #2364; then #2385 (after #2364), then #2437 and #2415
   - #2387 (after #2364), then #2411 (also after #2416 and #2437), #2389, #2390, one after the other
   - #2417 after #2415 and #2389; #2388 after #2417 and #2437, because they share the GM's place page
   - #2434 after #2416, #2368, #2375 and #2411, because they share files

   The blocker links on the tickets hold this order.
5. Creation: #2396 from the pushed tip of #2368, with `scene-repairs` taken in; it does not wait for `main`. Then #2397 to #2402 one after the other; #2400 also after #2380. #2403 also waits for the pack part of PR 2088. #2404 waits for #2379 and #2396.
6. #2416 has a pull request of its own, from `main` after `scene-repairs` is there; it is built from the tip of #2357, on the branch `scene-2416-weather`. #2411, and the town's #2421 and #2246, wait for that pull request. #2438 after #2416, then #2464, #2432 and the town's #2421. #2450 is not in this loop. #2425, then #2426, then #2462, which also waits for #2464; #2424 not beside them. #2431 after the town is on `main`; it does not hold up the loop. Pull requests of their own: #2423, now; #2446, from `main` after `text-marks` is there, never beside another ticket that adds a pack field. #2418 after #2382 and #2395. #2443 after #2416 and the town's #2243, #2245 and #2421.
7. The packs, on the PC: the marks and links after BT2 is live; the taps on lists after #2382; #2439 after #2393, #2425 and #2426; #2440 after #2439, #2389, #2411, #2434, #2437 and #2438; #2447 after #2446; #2419 after #2417 and #2418. #2441 before the review of `scene-repairs` and of `text-marks`; #2442 before the review of what comes after them.

The coordinator decides which branch takes what is in none of these three. The state of each ticket: private notes, `scratch/big-test-repairs/PLAN.md`.

### Fragile

- Until the packs have `rows` and `pins`, a hidden way outside a drawn level cannot be shown to players, and a map's numbers are no taps.
- The sign, "✓ Given" and the note of a request rest on the read of the sends. A late read must move no word.
- Three clocks of one night (sleep, study, lights) follow one number that the GM types.
- Many tickets change the GM's place page. Two at once make rework.
- The app and the database each join the weather of packs. One shared test holds them together.
- A night that starts in the evening may now end before dawn. A table would notice it. Francis sees it with the drawing of #2424.

### Readings of Claude that a table would notice

Francis approved these four (22:41 UTC): a resolved row can still be picked; the page read ahead asks for no turns with a split party; a hit takes the newest temporary points first; the shop's Ask keeps its word. Francis can change these at the check after the review: only a Search gets the place's name in its line; the ring of an unexplored place shows where that way leads on the caller's map; a dice result's box has no − and +; a bad night's condition stays until the GM takes it off, where the pack does not say when it ends.
