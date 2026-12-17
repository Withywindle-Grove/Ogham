---
status: built, merged to `main` 2026-12-16 as c4397404 (PR #1053; tickets #1022 to #1030, #1054, #1080, #1083, #1263 and fix rounds A to O; no migration here, LR-10's and LR-11's two and one are on the test project, not yet on main). Departures: see "Built, with departures" at the foot; sitting C ruled on 16 Dec 2026 (rulings 1 to 16, in `docs/09-new/review-1053-fixes-k.md`). Written 2026-12-10 from Francis's `/to-spec` in the sitting's thread (the first of four, pt-2; no interview: everything below was ruled at sitting A, pt-1 to pt-53, and drawn on page 85). Parts checked against the code on the branch's base (`main` at 6a909fc). The test seams are agreed and sitting B is ruled (Further Notes)
loop: the Pack tab, loop 10a of four (pt-2): the tab, lists and rules. Then 10b make, give, reveal, divide and the purse; 10c encumbrance in detail; 10d item condition
parent: #1008
rulings: docs/design/rulings/pack-tab-a-2026-12-10.md (pt-1 to pt-53; the proposals pt-3 to pt-12 stand with page 85's approval, pt-53). Read with them: la-4 (a button group), la-9 (the Pack tab's bento, 79-9 C), la-1 to la-6 (button fill, groups, toast), pir-1 to pir-3 (item rows, #867), F-021 (weight column, sort), mt-10 (every item pinnable), mt-17, mt-21 (the top bar), mt-37 (the plain ✕), pin-2 (pins, 2026-11-15)
intents: docs/intents/pack-tab-2026-12-10.md
tickets: LR-1 #1022, LR-2 #1023, LR-3 #1024, LR-4 #1025, LR-5 #1026, LR-6 #1027, LR-7 #1028, LR-8 #1029, LR-9 #1030, LR-10 #1054, LR-11 #1080, LR-12 #1083 (filed 2026-12-10; LR-10, LR-11, LR-12 on 2026-12-11 for B7, the speed batch's rules read and the architecture review after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). Home One: LR-10, LR-11, MG-1, EN-1, IC-1.
mockups: december/85-pack-tab-sitting-a.html (page 85), approved 2026-12-10: the tablet frames by Francis (85-G1 pt-22; 85-P2 pt-47; 85-B1, 85-C1 pt-52; the page pt-53), the phone frames 85-P1 and 85-P2 by Claude after the audit. This loop builds 85-A1, 85-A2, 85-B1, 85-B2, 85-C1, 85-G1, 85-G2, 85-G3, 85-N, 85-P1, 85-P2, and the picks 85-J (J2), 85-K (K1), 85-M (M1). The PC does not differ from the tablet
when: written now; **no ticket thread starts until the Magic tab loop (9a) is merged to `main`** (Francis's order of 8 Dec: 9 the Magic tab, then 10 the Pack tab); the bento also waits for the look of the app loop (#896 to #898) on `main`
migrations: none (item pins are built: `inventory.pin`, `pinItem` in `src/modules/inventory/inventory.ts`, the line's `pinned`)
---

# Spec: the Pack tab, lists and rules (loop 10a)

The Pack tab today is one long list: the load and its bar first, the groups by where things are carried, the Party stash as a row, the items waiting for the GM as a card, and Add item on the foot (`src/app/PackScreen.tsx`, `PackTab`). It cannot sort. A container cannot fold. A thing can be pinned only from its sheet. A player cannot read the setting's equipment chapter in the app, or browse an equipment list. This loop rebuilds the tab as page 85 draws it: the list at the left with column heads that sort, each container its own box that folds, a pin star on every row, tiles at the right, the item's sheet with Move to as a button group, Add item from every loaded pack, and the equipment rules and lists word for word. Making items, giving, revealing magic, dividing the stash and the purse are loop 10b; the load in detail is 10c; item condition is 10d.

Every example is invented (hard rule 2): Wenna Rook (magic-user, level 5), Saltmere Fen; a quilted coat, a fen cloak, a plain silver ring, a storm lantern, a willow wand, a copper ladle, a backpack, a belt pouch, reed arrows and silver-tipped arrows in a quiver, an eel knife, a flask of oil.

## Problem Statement

At the table a player hunts for a thing in a long list that cannot be sorted, and a full backpack pushes everything else off the screen. The player cannot pin the flask of oil they throw every fight, as they can a spell. The load, the purse and the stash are rows in the list, not things seen at a glance. Moving a thing takes a sheet with a word list. The setting's equipment chapter (what gear does, how treasure weighs, animals and vehicles) is in the pack and nobody reads it in the app: players open the book. A player who wants to know what a lantern weighs, or what the other packs offer, has no way in. Add item lists one pack's items at a time and does not say what you already have. On the Player tab, the load is a plain bar that does not say how close the next band is.

## Solution

**The head** (pt-3; mt-17, mt-21; 85-A1). No screen title. The top bar holds, centred, the character's name and the class and level, as the Magic tab's head.

**The list** (pt-4 to pt-6, pt-13, pt-29, pt-48; 85-A1, 85-A2). The left column is the list (la-9).

- **Column heads**: Name and Weight. A tap on a head sorts by it inside each group; a second tap turns the order round; the arrow shows which. The groups stay in their order. The choice is kept on the device, one for every character's pack (F-021; B3).
- **Groups**, in order: **At hand** (the things pinned, with their action button, "2 pinned with an action"), **Worn and in hand**, **Carried loose**, then **each container as its own box** ("Backpack", "Holds 63 of 400", its fill bar, its things inside), then the **quiver** ("arrows only, 22 of 24"), then **Tiny things** folded to one line ("6 items: Needle, Tinder, Twine…").
- **A container's box folds** (pt-13): ▾ open; ▸ folded to one line ("2 items: Chalk, Rushlights ×4"). The fold is kept on the device for each container.
- **Every row** carries the pin star at its start (muted; the accent when pinned), the name with "×3" for a stack, the line under it (where it is and its words), the weight at the right (pir-1), and › to its sheet. A pinned thing shows on the Player tab At hand (mt-10).
- **The quiver** (pt-29): with two kinds in it, one is marked **In use ✓**; another kind carries a **Fire these** button that makes it the one fired (ruling 3; the built Quiver mode, `src/modules/inventory/weaponModes.ts`).
- The right column's tiles stay in view while the list scrolls (pt-48, finding 1).

**The tiles** (pt-7, pt-14 to pt-16, pt-43, pt-49, pt-50; 85-A1). The right column is the bento of 79-9 C, each tile's value in the heading type at 24 px, a chevron on a tile that opens more, the whole tile the tap.

- **Load and movement** (across): the band's name ("Unhurried"), the feet a turn ("120 ft a turn"), **the load bar** (M1, pt-43: four blocks, one a band, from pale to red, the load as the dark fill, the band names under it), and a line under (commas, no middle dot, words rule 11, ruling 7: "173 of 1,000, Laden at 250"). The tap opens the built burden pop-up (`BurdenSheet`) until loop 10c redraws it.
- **Heaviest**: the three heaviest things, each with its weight, each a tap to its sheet (⚑ 3 closed, pt-48; ⚑ B4). The tile has no › of its own (ruling 4).
- **Purse**: the gold as its value, the other coins under it, and **Purse** (an icon button, no "…", pt-50) at the tile's right; it opens the built purse sheet (`src/app/PurseSheet.tsx`).
- **Party stash**: "5 things, 412 gold" and **Stash** at the tile's right; it opens the built `StashScreen`.
- **Made by you**: "1 waiting" and the first thing's name; the tap opens the built list of things waiting for the GM (the `WaitingCard`'s sheet). Making itself is loop 10b. When nothing waits, the tile is left out.
- **Equipment rules** and **Equipment lists**: one button group across the column (la-4).
- No tile carries words that explain it (pt-16).

**The foot** (85-A1): the count ("24 items"), **Make an item** (no "…" in a button's words, #1133 rule 2, ruling 9; it opens the built make sheet until loop 10b), and **Add item** (the screen's one accent button).

**An item's sheet** (pt-8, pt-17, pt-48; 85-B1, APPROVED). The book format: the name as the heading with the pin star and a plain ✕ (mt-37); one line of labelled facts a space apart, no middle dot (words rule 11; ruling 7): "Weight 25 coins  Cost 1 gold  Type Adventuring gear", where Type is the pack's name for the item's category (ruling 8); the pack's words; the source line ("Setting pack, Equipment").

- **Move to**: a button group of the places this character has that can take it, the place it is in first, marked with the Selected wash (finding 4). One tap moves, at once, with Undo in the toast. A place that cannot take it (full, or the wrong kind) stays tappable and says why in a pop-up (hard rule 10).
- **Give to, Use a charge, Drop** (the built actions, no "…"; Use a charge only on a thing with charges) sit on one row in **the leaving fill** (K1 Rose, pt-39): they take the thing out of the pack. No words explain the fill (pt-17).
- "Type", never "Kind" (pt-23).

**A container's sheet** (pt-18, pt-19, pt-49; 85-B2). The same, with "Holds 63 of 400 coins' weight, weighs 20 empty" (a comma, words rule 11), the fill bar (the load bar's look: a track from pale to red, the fill dark, pt-49), its things as rows, then "Move the backpack and all in it to": **Worn** (or **In hand** where the container has no worn slot: one place, ruling 2), **Party stash** (never Carried loose, pt-18), then **Empty** (all in it to Carried loose at once, with Undo, no question, pt-19), **Give to…**, **Drop** (the leaving fill; they take the container with all in it).

**Add item** (pt-9, pt-20, pt-21, pt-31, pt-44, pt-48; 85-C1, APPROVED; 85-P2, APPROVED). For what is found and what the GM grants; it never pays (pt-21: buying is in town only).

- The search across, and **All packs ▾** at its right end (pt-44), which opens the packs sheet (85-G3). The search row stays in view under the pop-up's title while a long list scrolls (ruling 12). A thing put At hand gets a line of its own and never joins a same-name stack (ruling 1).
- **The type** as a button group (J2): All, then each type the loaded packs have, in the setting's `itemCategories` order.
- **One book table** of every loaded pack's items that match: Item (with its words under), Cost (as reference), Weight, Pack, "You have 1" where the character has it, and + (a stepper once chosen). A table caption says how many were found.
- **The foot**: **Into the backpack ▾** (a button that opens the places, At hand first, pt-21; finding 3), "Not here? Make an item", and **Add 1 Storm lantern** (the accent).
- On a phone (85-P2): the search, All packs ▾ (kept at the search's right end, with the "found" bar, ruling 11), the type group in two rows, the rows with pin star, weight and +, "Into the backpack" and **Add 1** on the foot. "Not here? Make an item" stays, on its own line above the foot (ruling 10).

**Equipment rules** (85-G1, APPROVED). A sheet: the setting's equipment chapter, the adventuring chapter's encumbrance and treasure rules, word for word in the book format, headings as contents, other packs' rules after under their own names (⚑ B1).

**Equipment lists** (pt-31; 85-G2, 85-G3). A sheet: the search, **All packs ▾**, the type as a button group (J2), and one book table a type (Weapons: Cost, Weight, Damage, Qualities, and the pack's own columns); a row opens the item's sheet (read only: no Move to). **The packs sheet** (85-G3): every loaded pack with a tick; the button then names what is shown ("3 packs ▾"). The same sheet serves Add item.

**The picks applied everywhere this loop draws** (pt-38, pt-39, pt-43, pt-49):

- **The button group** (J2): a tinted track; the chosen one raised, white (the rule colour in dark), its words in the accent (the lighter copper in dark, ruling 6); a ✓ only where several can be chosen. A variant of la-4's group, named in 06's components.
- **The leaving fill** (K1 Rose): its own pair of tokens, light and dark (hard rule 7).
- **The load bar** (M1) and **the fill bar** (pt-49): one part.

**The Player tab's Load tile** (pt-51; 85-N). The built Load tile takes the M1 load bar: the band's name as its value, the four blocks with the dark fill, and "173 of 1,000, Laden at 250" under it. The tap opens the burden pop-up, as built.

**The phone** (85-P1). One column: the Load and movement tile across, Purse and Party stash side by side, Rules and Lists as one group, then the list with its heads, then the foot.

## User Stories

1. As a player, I want the Pack tab's top bar to name my character and class, so that I know whose pack I am looking at.
2. As a player, I want to sort my pack by name, so that I find a thing by its name quickly.
3. As a player, I want to sort my pack by weight, so that I see what is heavy when I need to lighten my load.
4. As a player, I want a second tap on a column head to turn the order round, so that I can see the lightest things first.
5. As a player, I want the groups to stay in their order when I sort, so that I still know where each thing is carried.
6. As a player, I want my sort kept on my device, so that I do not set it again each time I open the tab.
7. As a player, I want things I pinned to show in an At hand group at the top, so that what I use every fight is first.
8. As a player, I want every row to have a pin star, so that I can pin any thing in my pack, not only spells and traits.
9. As a player, I want a pinned thing to show on the Player tab At hand, so that I can use it without opening the Pack tab.
10. As a player, I want to unpin a thing with the same star, so that At hand holds only what I want there.
11. As a player, I want each container to be its own box with how full it is, so that I see what is in the backpack and how much room is left.
12. As a player, I want to fold a container, so that a full backpack does not push everything else off the screen.
13. As a player, I want a folded container to say in one line what it holds, so that I do not have to open it to remember.
14. As a player, I want each container's fold kept on my device, so that the pack opens as I left it.
15. As a player, I want the quiver to say what it takes and how full it is, so that I know when to buy more arrows.
16. As a player with two kinds of arrows, I want one marked In use, so that I know which I fire.
17. As a player, I want one tap on another kind of arrow to make it the one in use, so that I can switch to silver-tipped arrows for a fight.
18. As a player, I want tiny things folded to one line, so that needles and twine do not crowd the list.
19. As a player, I want every row to show its weight at the right, so that I can read the weights down one column.
20. As a player, I want the tiles to stay in view while the list scrolls, so that I always see my load and purse.
21. As a player, I want one tile with my band, my speed and the load bar, so that I see at a glance how I move.
22. As a player, I want the load bar to redden band by band, so that I see how close the next band is.
23. As a player, I want the line under the bar to say my load, my speed in a fight and where the next band starts, so that I know how much more I can carry.
24. As a player, I want a tap on the load tile to open the load's rules, so that I can see the bands.
25. As a player, I want a tile with my three heaviest things, so that I know what to drop first.
26. As a player, I want a tap on a heavy thing to open its sheet, so that I can drop or move it from there.
27. As a player, I want my gold on a Purse tile and a Purse button, so that I can spend or give coin without hunting for it.
28. As a player, I want a Party stash tile with what the stash holds, so that I know what the party has without opening it.
29. As a player, I want a Made by you tile that shows what waits for the GM, so that I remember what I asked for.
30. As a player, I want Equipment rules and Equipment lists as buttons on the tab, so that I can read the book's equipment chapter at the table.
31. As a player, I want the tiles to carry no explaining words, so that the screen stays calm.
32. As a player, I want an item's sheet in the book format, so that it reads like the book.
33. As a player, I want the item's weight, cost and type on one line, so that I read its facts at a glance.
34. As a player, I want Move to as a button group of my places, so that one tap moves a thing.
35. As a player, I want the place a thing is in first and marked, so that I see where it is now.
36. As a player, I want a move to happen at once with Undo, so that a wrong tap costs nothing.
37. As a player, I want a full place to stay tappable and say why it cannot take a thing, so that I am never left guessing.
38. As a player, I want Give, Use and Drop in their own colour, so that I see they take the thing out of my pack.
39. As a player, I want a container's sheet to say how much it holds and what it weighs empty, so that I know its room.
40. As a player, I want to move a backpack with all in it to Worn, In hand or the Party stash, so that I can hand it over or put it down in one go.
41. As a player, I want Empty to put all in a container into Carried loose at once, so that I can drop a sack quickly.
42. As a player, I want Empty to have Undo and no question, so that it is quick and safe.
43. As a player, I want Add item to search every loaded pack at once, so that I find a thing wherever it is from.
44. As a player, I want All packs at the end of the search row, so that I can narrow the search to one pack.
45. As a player, I want the type as a button group, so that I can narrow the list with one tap.
46. As a player, I want the found items as one table with cost, weight and pack, so that I can compare them.
47. As a player, I want "You have 1" on a thing I already have, so that I do not add it twice by mistake.
48. As a player, I want a stepper on the chosen row, so that I can add three torches at once.
49. As a player, I want to choose where an added thing goes from one foot button, so that it lands in the right place.
50. As a player, I want At hand among the places for an added thing, so that a found torch can go straight to my hand.
51. As a player, I want Add item never to take coin, so that what I find or the GM gives me is free.
52. As a player, I want "Not here? Make an item" on Add item's foot, so that I can make a thing the packs do not have.
53. As a GM, I want to grant a thing through Add item on a character's pack, so that what I hand out lands at once.
54. As a player, I want to read the setting's equipment chapter word for word, so that I do not need the book.
55. As a player, I want the chapter's headings as contents, so that I can jump to the part I need.
56. As a player, I want other packs' equipment rules after the setting's, under their own names, so that I know which book says what.
57. As a player, I want the equipment lists as book tables, one a type, so that I read them as in the book.
58. As a player, I want the lists to search and filter by pack and type, so that I find a thing fast.
59. As a player, I want a list row to open the item's sheet, so that I can read its words.
60. As a player, I want a packs sheet with a tick a pack, so that I choose which packs I see.
61. As a player, I want the All packs button to name what is shown after I choose, so that I know the list is narrowed.
62. As a player on the Player tab, I want the Load tile to show the new load bar, so that the two tabs read the same.
63. As a player on a phone, I want the tiles in one column above the list, so that the tab fits my screen.
64. As a player on a phone, I want Add item to fit at 375 px, so that I can add a thing at the table.
65. As a player in dark mode, I want the leaving fill, the button group and the load bar to read in dark, so that the screen works at night.
66. As a player, I want every button at least 44 px, so that I can tap it on a tablet.
67. As a player with a 45-letter item name, I want it to wrap beside its weight, so that nothing is cut off.
68. As a player with 999 of a thing, I want the count to fit, so that a large stack reads.
69. As a player with an empty pack, I want the tab to say there is nothing yet and offer Add item, so that I know what to do.
70. As a GM looking at a player's pack, I want the same tab, so that I see what they see.

## Implementation Decisions

### The readers (pure; seam A; none: data and logic only)

- **The tab's view model.** One pure function in the inventory module (beside `groupPack` and `packGroupsWithTiny`, `src/modules/inventory/packView.ts`) gives the whole tab as data: the groups in order (At hand from the pins, Worn and in hand, Carried loose, each container as a box with its fill and fold summary, the quiver with what it takes and the one in use, Tiny things), each sorted by the chosen head and direction, and the tiles' values (the load, the heaviest three, the purse, the stash, what waits). It composes the built readers (`groupPack`, `carrierLoad`, `roomLeft`, `atHandLines`, `isTiny`, `carriedLoad`, `bagFill`) and never repeats them. No words: the screens hold the words.
- **Sorting** (F-021): by name (A–Z, the built `shownName`) or weight (heaviest first), inside each group; "small" sorts as 0. A stack sorts by its whole weight.
- **A container's fold summary**: its count and its first names ("2 items: Chalk, Rushlights ×4"); its readers: the folded box (85-A1) and the phone (85-P1).
- **The heaviest three**: the three heaviest things the character carries, a container weighed with all in it as one thing (B4, ruled), ties by name.
- **A carrier limited by count and kind** (G-280): `container.capacityCount` and `container.holds` are read now, for the quiver's "arrows only, 22 of 24" and for Move to's "cannot take it" reason. G-280's row closes in part.
- **Item pins** are built: the line's `pinned`, set by `inventory.pin` (`pinItem`, `src/modules/inventory/inventory.ts`), with Undo, as the item's sheet does today (`src/app/ItemSheet.tsx`); a pin leaves with the item (B2, ruled: this one thing). This loop adds the star on every row, which runs the same command. Its readers: the Pack tab's At hand group and the Player tab's At hand (`PackScreen`'s At hand only view).
- **Add item's table.** A pure reader of every attached pack's items that match the search, the packs ticked and the type: one row an item, its pack's name, its cost as words, its weight, and "you have N" from the character's lines. It replaces Add item's one-pack list; the creation variant (`ShopMode`, `src/app/StartingGear.tsx`) keeps its shop.
- **The places an added thing can go**: At hand, Carried loose, Worn where the item has a worn slot, each container that can take it. The one chosen first (B5, ruled) is the first container whose `holds` takes the item's type, else Worn for an item with an armour or worn slot, else Carried loose.
- **The equipment chapter.** A pure reader over the built chapter tree (`src/modules/library/settingChapters.ts`) and rule text (`readRuleText`): every rule a pack marks as gear's rules (B1), the setting's first, then other packs' under their names; headings as contents.
- **The equipment lists.** A pure reader of every attached pack's items by type, in the setting's `itemCategories` order and names (as `gmReference`'s Equipment panel, `src/modules/library/gmReference.ts`, reads them), with each type's columns from the fields its items carry.

### The screens (seam B; page 85)

- **`PackTab`** (`src/app/PackScreen.tsx`) is rebuilt as the head, the list with its heads and groups, and the bento of tiles (la-9's grid, the look of the app loop's tile parts). The load row, the stash row and the waiting card leave the list for their tiles. Its readers: `PackScreen`, the GM's view of a player's pack (`gmViewPack.test.tsx`).
- **The load bar** (M1) is one part in `src/ui/parts.tsx`, with the fill bar (pt-49) as its one-band form. Its readers, each to change in the same ticket (one part, one look): the Pack tab's Load tile, `LoadSummary` (`src/app/LoadSummary.tsx`) wherever it shows a bar, the Player tab's Load tile (`src/app/CharacterOverview.tsx`), the full sheet (`src/app/CharacterSheet.tsx`), creation's Gear step (`src/app/StartingGear.tsx`, through `LoadSummary`), `PackLoad` (`src/app/PackLoad.tsx`), a container's box and sheet, and the gallery (`src/gallery/PackStandardSpecimens.tsx`, `PackLoadSpecimens.tsx`). B6, ruled: one look everywhere.
- **The button group** (J2) is a named variant of la-4's group in 06's components, with its tokens. Its readers in this loop: Add item's type and the lists' type, Move to, the phone's Rules and Lists. Other screens keep la-4's look until a ruling moves them.
- **The leaving fill** (K1 Rose) is a pair of tokens in 06 (light `#F4DCD3` with `#B0705E`, dark `#43302B` with `#9A6253`, as drawn) and a button variant. Its readers: the item's sheet, the container's sheet; loop 10c adds the load pop-up's Give and Drop.
- **`ItemSheet`** (`src/app/ItemSheet.tsx`) takes the book format, the pin star, Move to as a group in place of `MoveSheet`'s list (`src/app/ItemMoves.tsx`), and the leaving fill. Its readers: `ItemRow`, the gallery (`AtHandSpecimens.tsx`, `PackStandardSpecimens.tsx`), the Equipment lists (read only).
- **`AddItem`** (`src/app/AddItem.tsx`) is rebuilt for the Pack tab as 85-C1 draws it; its creation variant is not changed.
- **Folds** use the built device memory (`src/app/packOpen.ts`), widened to one key a container.
- **New sheets:** Equipment rules (85-G1), Equipment lists (85-G2), the packs sheet (85-G3). Each a sheet from the tab, closed by a plain ✕.
- **Words** follow the voice guide (06): "Name", "Weight", "At hand", "Worn and in hand", "Carried loose", "Tiny things", "In use", "Holds 63 of 400", "Load and movement", "Heaviest", "Purse", "Party stash", "Stash", "Made by you", "1 waiting", "Equipment rules", "Equipment lists", "Move to", "Empty", "All packs ▾", "Into the backpack ▾", "Not here? Make an item", "You have 1". The pack's words stay the pack's.
- **Sizes** (mt-35): the sheets of this loop take the larger reading size; the final draft's impeccable audit checks them.

### Pack format (07) and the pack checker (none: data and logic only)

- One new optional mark (B1): on any rule text (a chapter, a rules part, a rules set's section), naming it as gear's rules. `pack:check` notes an unknown value. Pack pass 2 sets it in every live pack.

### Not changed

- The commands that move, add, give, use and drop (`moveItem`, `addItem`, `removeItem` and the built give and use), the purse's and the stash's commands and sheets, the burden pop-up's contents (loop 10c), the make sheet (loop 10b), creation's shop.

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes in a real browser), never how a part is built inside. Each test's purpose is written first as a plain sentence. No real book's words, names or numbers (hard rule 2): invented packs only.
- **Seam A, the pure readers** (Vitest, in `src/modules/inventory/`, beside `carrierLoad.test.ts`): the view model's groups in order with pins, containers, a quiver of two kinds, tiny things; sorting by name and weight both ways, "small" and stacks; a fold summary; the heaviest three with ties; `capacityCount` and `holds`; Add item's rows across three packs with "you have N"; the places for an added thing; the equipment chapter's sections in order with another pack's after; the lists by type. Prior art: `packHelpers.test.ts`, `packTiny.test.tsx`, `loadSummary.test.tsx`, `src/modules/library/gmReference.test.ts`, `src/modules/characters/pins.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the head; the column heads sort and keep; a container folds and keeps; the row's pin star pins (the built `inventory.pin`) and the thing shows At hand on both tabs; the quiver's In use; each tile's value and tap; Move to's group, the marked place, Undo, a place that says why; the leaving fill's buttons; Empty with Undo; Add item's search, packs, type, table, "You have 1", the foot's place, no coin taken; the Equipment rules contents; the lists and the packs sheet; the Player tab's Load tile. Prior art: `src/app/packTabStore.test.tsx`, `itemPopup.test.tsx`, `packCount.test.tsx`, `burdenTile.test.tsx`, `src/app/magicTabPin.test.tsx`.
- **Seam C, the layout suite** (real browser, WebKit): page 85's built frames at 1180 and 375 px, light and dark, with a 45-letter item name, a backpack of 20 things, 999 arrows and an empty pack; the tiles in view while the list scrolls; 44 px targets; the load bar's four blocks and the leaving fill visible in both modes. Prior art: `tests/layout/k29-pack-rows.spec.ts`, `tests/layout/gm-view-pack.spec.ts`, `tests/layout/packCount.spec.ts`, `tests/layout/gallery.spec.ts`.

## Out of Scope

- Making an item, the GM's approval, giving, revealing a hidden magic item, dividing the stash, the purse's sheet as page 85 draws it (85-D, 85-E, 85-F): loop 10b.
- Load and movement's pop-up as page 85 draws it (the band table with L5's row, what makes the load with Give and Drop, what changes the limit; 85-H1, 85-H2), G-67, G-101, G-115, G-123, G-124: loop 10c. This loop's Load tile opens the built pop-up.
- Item condition (85-I1, 85-I2), G-35, G-51, G-52, G-144, G-264: loop 10d.
- Moving by dragging (⚑ 1, pt-48: buttons only now).
- Split Loot in full, the party fund, selling and trading back, valuing gems and jewellery, towns and banks: the money loop.
- Transfers to retainers, followers and pack animals; mounts and vehicles as carriers (Francis's goal 7, "later").
- One worn item of each kind (G-279), gear rules by class or race (G-275), `weightFactor` (G-246).
- Item powers with uses (mt-10's power half): the Magic tab's 9a, ⚑ B2.

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes, the four seams"): A the pure readers, B the drawn screens, C the real-browser layout suite. Seam D (the database) was agreed for an item-pin migration; the pin turned out to be built (`inventory.pin`), so this loop writes no migration and D has no test.

**Sitting B** (ruled by Francis 2026-12-10, 21:24 to 21:26 UTC, one card each):

- **B1, which rules are the equipment rules.** RULED by Francis 2026-12-10, 21:24 UTC: "a mark in the pack anywhere rules pertaining to equipment, encumbrance, treasure or other relevant fields are identified". A new optional mark on any rule text in a pack (a chapter, a rules part, a rules set's section), set by pack pass 2 wherever a rule bears on equipment, encumbrance, treasure or other gear; Equipment rules shows every marked rule, the setting's first, then other packs' under their names. Until a pack is marked, the sheet shows the encumbrance rule and the chapter the setting names "equipment".
- **B2, what a pin points at.** RULED by Francis 2026-12-10, 21:24 UTC (card "This one lantern"): one line in the pack (this storm lantern); if the line is dropped or given away, the pin goes quiet.
- **B3, where the sort is kept.** RULED by Francis 2026-12-10, 21:25 UTC (card "Device, every character"): on the device, one choice for every character's pack.
- **B4, Heaviest and containers.** RULED by Francis 2026-12-10, 21:25 UTC (card "Container with contents", against the lean): a container counts with all in it, as one thing; things inside it are not listed apart.
- **B5, where an added thing goes first.** RULED by Francis 2026-12-10, 21:25 UTC (card "Where the pack suggests", against the lean): the pack's data decides: a container whose `holds` takes the item's type (arrows to the quiver), then Worn for armour and worn things (the item's slot), else Carried loose.
- **B6, the load bar's other readers.** RULED by Francis 2026-12-10, 21:26 UTC (card "Yes, everywhere"): the bar is one part, so creation's Gear step and the full sheet take the M1 look too; the ticket shows each moved picture.
- **B7, what players read of the gear rules.** RULED by Francis 2026-12-11, 01:06 UTC (card "Open every non-GM panel", the second option): most of a pack's rules prose sits in GM reference panels, which the database keeps from players today (11 G-247). All of G-247 is built: a panel reaches players unless it carries `"gmOnly": true` (07, 7c-18), so a player's Equipment rules shows the whole gear chapter. New ticket LR-10 (#1054, Home One, a migration) blocks LR-9 (#1030). Before it reaches `main`, every live pack's GM-only panels are re-marked `"gmOnly": true` (a pack pass, on the PC).
- **LR-12, the equip command works out its own plan** (architecture review, candidate 12; ruled by Francis 2026-12-11, 10:32 UTC, card "Yes, add both", ap5-8). Technical, nothing on screen changes: the two-hands rule (`putAwayOnWield`) moves from the item's row and sheet into one plan inside the inventory module (`equipPlan(line, lines)`), which feeds the write, the change and its prediction, and the toast. Callers pass only the line. #1064's fix left the rule in the screens, so the ticket is whole. LR-12 (#1083) comes first and blocks LR-6 and LR-7, which rebuild those screens.

**Order** (for `/to-tickets`): the readers (view model, sort, folds, G-280, Add item's table, chapter, lists), then the parts (load bar, J2 group, leaving fill), then the tab, then the sheets (item, container, Add item, rules, lists, packs), then the Player tab's Load tile. The bento uses the look of the app loop's tile parts, so it waits for that loop on `main`.

**Fragile.** The load bar part is read on five screens: their pictures move together. `ItemSheet` is read At hand too. The ticket that changes either lists every moved picture.

## Built, with departures

PR #1053 (tickets #1022 to #1030, #1054, #1080, #1083, #1263; fix rounds A to O; merged `c4397404`, 16 Dec 2026). Migrations: `20261211020000_lr10_1054_open_panels`, `20261211021000_lr10_1054_panel_provenance` (LR-10) and `20261213020000_lr11_1080_open_panels_over_rules_read` (LR-11); on the test project, to go to `main` in one push after the speed batch's read. Page 85 is the picture of record. "Ruling n" is sitting C on PR 1053, 16 Dec 2026.

| Spec line | Built as | Where |
|---|---|---|
| The tiles' values come from the view model, Purse included | The view model carries no purse; the Purse tile takes the `purse` prop the screen passes (LR-6) | `src/app/PackTabTiles.tsx:97` |
| A carrier limited by count and kind is the quiver | Any container with `capacityCount` or `holds` is a quiver box (LR-1) | `src/modules/inventory/packTabView.ts:230` (`if (limit) {`) |
| Groups in order, then Tiny things | Armour mode's Gear and the animal and vehicle groups sit after the quiver (LR-1) | `src/modules/inventory/packTabView.ts:246` |
| Heaviest: the three heaviest things | A thing that weighs 0 is left out (LR-1) | `src/modules/inventory/packTabView.ts:257` (`.filter((r) => r.weight > 0)`) |
| "You have 1" | Counts the things in the lines: 18 arrows read "You have 18", not 1 (LR-2) | `src/modules/inventory/addItemTable.ts:76` |
| Equipment rules: every rule marked as gear's | The mark may sit on one entry of a GM reference panel. A pack with no mark falls back to names ("Equipment", "Encumbrance") and the optional rule keyed `encumbrance` (LR-3) | `src/modules/library/rulesFor.ts:19`, `src/modules/library/gearRules.ts:99` |
| B7: a panel reaches players unless it carries `"gmOnly": true` | Read fail-closed: a panel opens only with no `gmOnly` or `false`; "true", "yes", 1 stay the GM's (LR-10, fix A) | `src/modules/library/packFile.ts:103` |
| A panel, whole | An open panel reaches players without its `provenance`; a list mark takes `provenance` into the list (LR-10, fix C) | `src/modules/library/packFile.ts:115` |
| Equipment rules, "Only you" | Marks a panel closed to players, and a top-level list that names `entries`; an open list mark is not "Only you" (fix C, D) | `src/modules/library/gearRules.ts:78` |
| LR-12: callers pass only the line | `equipPlan(line, lines, first = [])`: a third argument, the ids the equip warning's offer takes off first, which still count in the hands | `src/modules/inventory/wieldHands.ts:30` |
| Add item into At hand: carried loose, then pinned | One request: `inventory.add` takes `pinned`, writes the pin with a new line and never joins a same-name stack, so no Undo in toast or log. This breaks sw-10; ruling 1 keeps them apart (fix A; 09 adds the case to sw-11's list) | `src/modules/inventory/inventory.ts:329`, `src/app/PackAddItem.tsx:187` |
| Add item's places | No "In hand" place: a weapon goes to the hand from its sheet. A full container stays listed and says why (LR-2, LR-8) | `src/modules/inventory/addItemTable.ts:151` |
| Add item: the search, packs and type group | The sheet is a pop-up over the tab; one thing is chosen at a time; the GM's note and magic armour's "Which base armour?" stay under the table; 85-P2's pin star on each phone row is not built | `src/app/PackAddItem.tsx:296` |
| Add item's search row | Stays under the pop-up's title while a long list scrolls (ruling 12) | `src/app/PackAddItem.tsx:322` (`add-item__search-row--stuck`) |
| "Not here? Make an item…" and "Make an item…" | No "…": #1133 rule 2 is newer than page 85 (ruling 9). On a phone the tab's button reads "Make"; "Not here? Make an item" stays on its own line above the foot (ruling 10) | `src/app/PackAddItem.tsx:379`, `src/app/PackScreen.tsx:1388` |
| Quiver: "a tap on another makes it the one fired" | A "Fire these" button on the other kind (spoken "Fire Reed arrows instead"), the row's own tap still opens its sheet (ruling 3) | `src/app/PackScreen.tsx:1030` |
| Heaviest, each tap to its sheet | The tile has no › (ruling 4); each row opens its thing | `src/app/PackTabTiles.tsx:123` |
| The load tile | Slot and armour modes keep the built `LoadSummary` (page 85 draws coin mode); the levels' names show on the Pack tab only | `src/app/PackTabTiles.tsx:48` |
| Move to: a J2 group | Separate buttons three a row (two under 700 px), the place a thing is in on the Selected wash; the J2 track is Add item's and the Equipment lists' (fix K, ruling 7) | `src/app/ItemSheet.tsx:849` (`<ButtonGroup rowsOfThree>`) |
| Move to a container: Worn, In hand, Party stash | One worn place: Worn for a worn slot, else In hand, the row's words (`wornText`); an item line stores one `equipped` flag (LR-7, ruling 2). A stack moves whole | `src/modules/inventory/moveToPlaces.ts:20` |
| Empty | One tap to Carried loose with Undo; the built Empty dialog's other choices (stash, give all, drop all) are gone (LR-7) | `src/app/ItemSheet.tsx:878` |
| Icons | The set's nearest: container `swap-bag`, Worn `leather-boot`, In hand `grab`, Carried loose `open-palm`, stash `open-chest`, Empty `jug`; the lists' button `spell-book` (85 draws icons the set lacks) | `src/app/ItemSheet.tsx:930`, `src/app/EquipmentFilters.tsx:18` |
| A container sheet's head | The bag icon before the name (ruling 14: 85-B2 draws a knapsack, the set has none) | `src/app/ItemSheet.tsx:566` (`titleIcon`) |
| A container's things | Rows with pin star and › (LR-7b); an action on a thing closes its sheet and the container's shows again; the thing's sheet opens over the container's | `src/app/PackScreen.tsx:982` (`<CarrierItems`) |
| The facts line's Type | The pack's name for the item's category (`itemCategories[].name`), else the kind word; a weapon's or armour's own line stands for Type (ruling 8) | `src/app/ItemSheet.tsx:313` |
| The count ("×3") | 14 px, regular, on the tab and the container's sheet; 85-A1 and 85-B2 draw 16 px (ruling 16) | `src/app/ItemSheet.css:41` |
| 85-A1: the list wider than the tiles | List 23 to tiles 20, no rule, only while the tab shows its own tiles (ruling 15) | `src/app/PackScreen.css:625` |
| 85-G3: the packs sheet | Count under the pack's name, dotted rules, none over the first pack (ruling 13); the title "Packs" and the buttons keep the book's face | `src/app/EquipmentFilters.tsx:64` |
| J2's chosen words in dark | The lighter copper, Accent 4, 5.08:1 on the rule colour, not the accent (4.17:1): ruling 6 | `src/ui/tokens.css:253` (`--track-chosen-text: var(--accent-4);`) |
| Equipment lists: a row opens the item's sheet, read only | Opens the item's entry (`ItemEntry`), not the item sheet; the type group starts with All, which shows every type's table; the first column head is "Item"; a pack's short name under each item when several packs have items; the last column reads "You have N" | `src/app/EquipmentSheets.tsx:190` |
| Equipment rules | One page at a time, chosen from the contents, the first open | `src/app/EquipmentSheets.tsx:50` (`useState<string | null>(null)`) |
| Facts line and the sort mark | No middle dot, and the sort arrow stays the chevron, not 85-A1's filled up-triangle (words rule 11, ruling 7) | `src/app/PackTabList.tsx:97`, `src/app/ItemSheet.tsx:577` |

**Not departures, built later.** The container's things with a star and › (a LR-7 departure) came with LR-7b; the six places in a list came back to rows of three in fix B.

**Sitting C.** Ten rulings kept what was built (1 to 6, 9 to 11, 16; 5 is "Not now" on a player's Rules list); six went to fix K (7b, 8, 12 to 15), with fixes M, N and O after the delta reviews.

**Owed.** The spec's `carrierLoad` line is left for its own ticket. `docs/10`'s Pack tab sitting entry and `G-280`'s row in `11` are for the shared docs (see the report).

Decisions: `docs/09-decisions-log.md`, 2026-12-10 to 2026-12-16, tags `[items]`, `[ui]`, `[perm]`, `[packs]`, `[words]` (`docs/09-new/lr-*.md`, `lr10-*`, `lr12-*`, `review-1053-fixes-*`).
