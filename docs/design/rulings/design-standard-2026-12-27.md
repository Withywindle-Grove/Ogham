---
status: pending
milestone: the standard look (no loop yet; it goes with the architecture review)
absorbed-into: `docs/06-screens-and-design.md`, The standard look (2026-12-27; std-18 to std-40 on 2026-12-29). Built: the shared parts (PR #2319). Each later ruling names its ticket below
supersedes: ft-1 (a foot button at its own width); R3-6 for buttons and chips (square corners); 96-1B (Not now stacked above the main button, on a tablet); the 2026-10-25 rule "tablet keeps the primary action top right"; 97-G68 for the look of a joined row (the open tab filled in the accent); 97-G27 for the grey fill and the glow of a person row; the "Figures" conformance row (the slashed zero); by the later rulings: the ink of std-4 and of the book sub-heading (cef-10, page 70) (std-23), the line "Average" of final drafts A3 and A5 (std-25), and the ⓘ on its own line at the right (#1330; std-21)
---

# The standard look (2026-12-27)

Francis asked for one look, taken from what is built, "as a standard for the next wave". Claude compared the built screens part by part. Francis then chose one version of each part from pictures. The look was then audited on nine real screens.

- **His exact words, the comparison, the audit and the picture tools:** the private notes repository, `scratch/design-standard/` (`ANSWERS.md`, `INVENTORY.md`, `AUDIT.md`).
- **"(Claude)"** marks a small matter that Claude set, or Claude's reading of an answer. Francis can change it.
- An answer here is about the look. It does not approve any page: each changed page still needs its own drawing (std-14).

## What Francis chose

| Id | Ruling | His answer |
|---|---|---|
| std-1 | Every button has round ends | "Round. No hanging dead space like the picture above" |
| std-2 | Only the first row of a pop-up makes room for the ✕. All rows below use the full width | the same message (Claude's reading) |
| std-3 | The older pages (the full sheet, the Log, the Library, Messages, the GM's Players and Rules, the campaign list) take the raised white tiles of the Scene | card, "B. Raised white tiles" |
| std-4 | A section heading is Bitter bold, 20 px, in ink (the ink is replaced: std-23). Small capitals stay for the small name on a tile | "A" |
| std-5 | A pop-up's title is red (`--book-label`), Bitter bold, 24 px. A pop-up that needs no title still has none | card, "A. Red titles" |
| std-6 | Buttons at a pop-up's foot fill the row: one is full width, two are equal halves, one height, the main one at the right | card, "B. They fill the row" |
| std-7 | A row of choices is joined: one pill cut into parts | "Joined, with yes/no on/off modalities represented by a toggle" |
| std-8 | A yes/no or on/off **setting** is a toggle. A question that needs an answer keeps its two buttons (Claude's reading) | the same message |
| std-9 | − and + are joined in one pill | card, "A. Joined" |
| std-10 | Lines between rows are thin and solid | card, "A. Solid lines" |
| std-11 | An error is words in a grey band with a line at the left (the built `form-error`), not the warning sign. A warning that is not an error keeps its sign (Claude) | card, "B. A band" |
| std-15 | A long list for reading, like the Log, is one raised tile with a line between the entries, not a tile for each entry (asked after the audit) | card, "A. One tile, thin lines" |
| std-16 | A row to pick in a pop-up (Give, Where) is a raised white tile, not flat grey (asked after the audit) | card, "A. White raised rows" |
| std-17 | The Log's icon is the scroll with a quill (`scroll-quill`, already in the set). The open book only opens a rule | card, "A. Scroll with a quill" |

## Added on 28 and 29 December 2026

Times are UTC. "Built with" names the ticket; until it is on `main` the ruling is not in the app. std-18 and std-20 are the same rulings as tsr-41 and tsr-50 (`scene-test-rulings-2026-12-28.md`).

| Id | Ruling | Francis's words | Built with |
|---|---|---|---|
| std-18 | A button that buys or pays with coins shows the two coins and the price of all that the tap takes, not a word, in the whole app. (Claude) the price is that of the whole count; a button that only asks the GM keeps its word, because no coin goes at the tap; a thing with no price keeps its word | 28 Dec, 22:26: "As drawn - the price as button should be a rule for buying anything with a coin cost" | #2400; the town (twn-64) |
| std-19 | A number that a person sets has the joined − and +; a tap on the number still types it. A box for a dice result has none, because it also takes "3/7". One exception: Roll for weather. (Claude) that it holds for every number field, and that a dice result's box has none | 28 Dec, about one drawing: "the number field needs steppers". The exception, 29 Dec, 01:05: "the value should be prepopulated with teh average and have steppers" | Roll for weather: #2452; else each page with its next change |
| std-20 | The word beside a − + control is bold, everywhere. The hit points box keeps its small capitals | 28 Dec, 23:03, card: "Bold, everywhere" | each page with its next change |
| std-21 | The ⓘ stands immediately after the words that it explains, on their line. Never at the far end of the row, never after a switch, a button that fills the row, or the ✕. Not the open book of a rule: that stays at the top right, beside the ✕ (one exception, the special seasons in the pop-up of the date and weather: #2432). (Claude) that it holds in the whole app | 29 Dec, 01:04: "same here, the "i" should be immediately next to what it explains" | #2456 |
| std-22 | An exception to std-13: in the book's text the book's own box stays, for example round a passage to read aloud. The app adds no box of its own inside a tile | 29 Dec, 01:11: "a. preserve source text formatting" (A was: the box stays, as in the book) | nothing to build |
| std-23 | A section heading is red (`--book-label`), everywhere, also a sub-heading inside a book's entry. It replaces the ink of std-4 and Francis's choice of 6 December (page 70) | 29 Dec, 01:12: "yes approve and add it to our standard" | #2455 |
| std-24 | The icons take the dawn and dusk palette. Plum is people, rose a fight, amber time, coral the land, blue things to read. White tiles; the marching order from plum to coral. (Claude) the exact values and the place of each icon | 29 Dec, 01:01: "the tiles of 1 with the marching order of 2"; 01:12, the same words as std-23 | #2455 |
| std-25 | A number that starts at the average has no word "Average" under it, and the ink of a typed number (Claude, the ink). It replaces A3 (12 November) and the line of final drafts A5. In character creation "Type what you rolled." may stand under it. (Claude) it goes on level up and on training, which are not creation, and "Set it to how many." goes under the foes defeated | 29 Dec, 01:25: "1. meaning remove average under the number? yes. 2. yes"; 02:50: "Character creation is the exception" | #2452, #2457, #2398 to #2400 |
| std-26 | A pop-up or a card with one clear end button has it in the main color. A choice between two answers, a list of requests, and Urgent (92-11) stay plain. One main-color button on a screen: while a card has it, Move on, or the GM's main button, is quiet | the "2. yes" of std-25 | #2452, #2457 |
| std-27 | Green is goods and trades, a caster's spell books too. A coin has the color of its metal. In dark, silver is brighter. The town's action tiles stay filled. (Claude) a coin with no metal stays muted; the money changer takes the metal of the most valuable coin (told to Francis) | 29 Dec, 01:22: "coins can be gold, silver, copper, or platinum"; 01:25: "approve"; 01:27: "Make Grimoire a different color, otherwise the entire row is blue"; 01:29: "let's go with green" | #2455 |
| std-28 | A card on the page that must be resolved before the party moves on has the red edge and the glow, for the person who can resolve it. It locks nothing | 29 Dec, 01:24: "hold, going back to an active tile which needs to be resolved before moving on - give it a glow"; 01:36: "right" | #2452 |
| std-29 | A weather icon is filled and takes the color of its weather, and each row of a weather table names its icon. Amber stays for time: the weather left std-24's amber | 29 Dec, 01:42: "the weather icon illustrates the weather"; 01:58: "They should be colored appropriate to the weather. I like B"; 02:05: "colors are right" | #2459, #2460 (the packs), #2452 (the card) |
| std-30 | The thin line in dark is lighter: `--rule` #3A342B becomes #474036 | 29 Dec, 02:02: "b" | #2452 |
| std-31 | A tile that can't be used now has the inactive look, and a tap says why. No reason stands on the page. Francis spoke of Next turn. (Claude) the tile beside it, and every other held tile | 29 Dec, 01:18: "in the case where next turn cannot be pressed show our "inactive" colors and format. the message appears if the gm tries to click"; pictures 01:37: "yes" | #2424 for the night; #2466 for the rest, after a drawing |
| std-32 | The weather card after the roll: no small title; the weather's own words are the title, 20 px, red; each effect on its own line, its name bold; the icon in a circle at the right, in the weather's color, with 48 px of space at its right on a tablet. The sizes: `06`, The standard look | 29 Dec, 01:41: remove "today's weather", keep the weather's own words, "add color and our up to date formatting"; 01:52: "Icon is too small, and should be centered in a circle"; 02:05: "The margin at right is too small compared to the open space at right"; 02:08: "This is the better spacing" | #2452 |
| std-33 | The title of every notice on the Scene is red, 24 px, and the moon of a night notice is amber. A place's own name stays black. (Claude) that a player's notice and the caller's suggestion follow: the question named a vote, a timer, a trap and travel | 29 Dec, 02:44: "Drawing is right" (the night, #2462); 02:49: "Oh yes the titles"; "No need to mock it up" | #2455, #2462 |
| std-34 | A pop-up may have a title that repeats what was tapped only where its ⓘ has no other words to stand after: Notes gets the title "Notes". Each other ⓘ that stood alone moves to the words that it explains. The ⓘ on a status with no time ("Only the GM changes the time left.") goes | 29 Dec, 10:27 UTC: "Yes", to the question with two pictures | #2456 |
| std-35 | Dice named in a card's words have the die's icon before them. (Claude) that it holds for every card, and that the words themselves do not change | 29 Dec, 13:52, on Finding the way: "The die roll needs the die icon"; the same minute, on the encounter card, at "1d4": "Needs the Die Roll." | #2452 |
| std-36 | A main button that stands alone on a Scene card stands at the right. (Claude) that it holds for every such card; the foot of a pop-up stays full width (std-6) | 29 Dec, 13:52, on the encounter card's Done: "Active button to the right." | #2452 |
| std-37 | The icons of the three-dots menu take std-24's colors, not red. Amber: Rest, Camp, Advance time, Timers. Plum: Grant XP, Split party, Hooks and rumours. Coral: End expedition, Exploration. End session is muted | 29 Dec, 14:01, on the picture of the menu, today beside new: "approved" | #2455 |
| std-38 | An exception to std-19 and std-20: a long number is a plain box to type in, without − and +. (Claude) long is four digits or more when the page opens | 29 Dec, 14:29: "for longform numbers, yes you can use just the box as you outline above" | #2483 |
| std-39 | A player's page does not show the book's optional rules: the GM decides on them. An exception to "the book's words come whole". Francis wrote it on the first step of character creation. (Claude) that it holds for every page where a player makes a choice, and that a rule which the GM has switched on for the campaign does show. Not ruled: the setting rules that a player can browse | 29 Dec, 14:34: "optional rules should not be shown here. that's for the gm to decide, not the player." | #2402 |
| std-40 | On a step of character creation, a book's rule or note is a pale blue tile: its name in ink, no icon, no button in it. A thing to pick (an alignment, a spell) is a white tile with its name and Pick. A tap on either tile opens the book's whole text; neither has an ⓘ. An exception to "tiles stay white", and on these steps only to std-21. (Claude) it holds for all four pages: the first step, Adjust scores, Who they are and First spells; the ⓘ stays where it is itself the button (an ability on Adjust scores, Help me choose); a screen reader hears that the tile opens; blue, because it already means things to read (std-24), and the book's box color cannot be told from a picked tile in dark; the color is `--info` mixed into `--tile-fill`, 14% in light (about #dee4e6), 24% in dark (about #434a4d), as a token of its own. A boxed rule at a place keeps the book's box color (twn-7) | 29 Dec, 15:08: two tiles of the book's notes in another color than the three to pick, "to denote that they contain notes"; 15:14: "Pale blue approved"; 15:16: "Remove the “I” from both pages tiles" | #2501 |

The palette's source is `docs/design/notes/style-direction-brief.md` (23 October 2026, a draft). The rest of that brief stays on hold.

## What the audit added (Claude)

| Id | Rule | Why |
|---|---|---|
| std-12 | Three foot buttons are equal thirds. Where a button's words do not fit its share, the foot becomes a list at full width, the main button last (B19). A joined row of three or four parts takes two rows; with more parts it becomes the list | std-6 covered one and two. At 375 px, "Point to point" needs 140 px and its quarter is 85 |
| std-13 | No box inside a tile (one exception: std-22). A heading has 24 px above it and 8 px below | On the full sheet, Movement is boxes in a box, and each heading touches its tile |

## The step for every redraw

| Id | Rule |
|---|---|
| std-14 | First list what the page of today shows and does. If the drawing drops or moves anything, show that to Francis with the drawing, before the approval. If nothing goes, say so in one line (the coordinator, not a ruling of Francis) |
