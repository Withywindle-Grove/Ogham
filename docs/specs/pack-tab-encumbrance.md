---
status: written 2026-12-10 from Francis's `/to-spec` in the sitting's thread (the third of four, pt-2; no interview: everything below was ruled at sitting A, pt-1 to pt-53, and drawn on page 85). Parts checked against the code on the branch's base (`main` at 6a909fc). The test seams are agreed and sitting B is ruled (Further Notes); the spec is final
loop: the Pack tab, loop 10c of four (pt-2): encumbrance in detail. Before it 10a the tab, lists and rules, and 10b make, give, reveal, divide and the purse; after it 10d item condition
parent: #1013
rulings: docs/design/rulings/pack-tab-a-2026-12-10.md (pt-2, pt-11, pt-26, pt-27, pt-34, pt-35, pt-39, pt-40, pt-41, pt-42, pt-43, pt-45, pt-49, pt-53, pt-54). Read with them: ga-1 (slot bands, 2026-11-03), of-1 (an option that extends another's choices, 2026-11-03), of-6 (the band that sets the speed), eq-5 (a bag that weighs by its fill), eq-6 (`carryBonus`), eq-3 (the GM's Carrying treasure switch), bq3-9 (what counts as treasure), tfb-4 and fb-3 (the burden pop-up as built), fx2-15 and fx2-17 (the heading and the level names)
intents: docs/intents/pack-tab-2026-12-10.md
tickets: EN-1 #1037, EN-2 #1038, EN-3 #1039 (filed 2026-12-10 after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). Home One: MG-1, EN-1, IC-1.
mockups: december/85-pack-tab-sitting-a.html (page 85), approved 2026-12-10 (pt-53): 85-H1, 85-H2, with the picks of 85-K (K1, the leaving fill), 85-L (L5, the band row) and 85-M (M1, the load bar). The PC does not differ from the tablet; the phone keeps the pop-up one column wide (06, 375 px rules)
when: written now; builds after spec 10a's tickets on its integration branch (this loop reads 10a's load bar, leaving fill and Load tile)
migrations: one (Home One): the database's load twin counts the purse's coin and the strength adjustment
replaced-in-part: 2026-12-22, by `docs/specs/pack-tab.md` (PKT11). The pop-up "Load and movement" (85-H1) is not built from this file. What stays here, and needs a drawing before its screen part: the item-based rule and two bands (85-H2), the strength adjustment, coin in slot mode, armour mode in the new look
---

# Spec: the Pack tab, encumbrance in detail (loop 10c)

**App-wide rules (`redraw-17-dec`).** Page 85 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: Give and Drop on a load's row are one group. At hand's row actions are 110 px wide now (09 `la-1130-icon-left`).

Today the Pack tab's load opens the burden pop-up (`BurdenSheet` and `burdenParts`, `src/app/LoadSummary.tsx`): where the character stands in words, the levels as a book table with the character's row in bold, what raises the limit, and the source. With slot bands it shows only the table of the band that sets the speed (of-6). The load is worked out by `carriedLoad` (`src/modules/inventory/encumbrance.ts`) in four modes: none, armour, coin and slot, slot with two bands (equipped and stowed, the slower wins; ga-1, G-115). What raises the limit is built: an item's `carryBonus` (eq-6, G-123) and a bag that weighs by its fill (eq-5, G-124). The purse's coin weighs nothing today, though 05 says it counts. The zine pack's item-based rule is in the pack only as words (a manual option with its table); no load reads it (G-67). The database keeps each character's load word in `carrier_loads.tier`, worked out by its own twin of the load (`private.load_tiers`, `private.campaign_encumbrance`).

Every example is invented (hard rule 2): Wenna Rook; a quilted coat, worn gauntlets of the mule, a bag that weighs what it holds; the bands Unhurried, Laden, Slowed and Burdened (the names come from the pack).

## Problem Statement

A player who opens the load sees a sentence and a table. The table says where they stand but not what makes the load, so they cannot see what to leave behind to move faster, and to give or drop it they must close the pop-up and find each thing. The speed a turn and the speed a round are one text in one column. The row they are in is bold only, hard to see at a glance. Under two bands (equipped and packed) they see only one band's table and cannot compare the two. The coins in their purse weigh nothing, so a character with a thousand gold walks as fast as one with none. A group that plays the zine's item-based rule (count things, not coins) cannot: the app has no way to count them, and the strength variant is only words.

## Solution

**Load and movement** (pt-11, pt-26, pt-27, pt-34, pt-35, pt-40, pt-45; 85-H1). The pop-up opened from the Load tile (spec 10a), from the Player tab's Load tile, the full sheet and creation's Gear step. Its title is **Load and movement**; a plain ✕ (mt-37); no red header (pt-35).

- **The load bar** at the top (M1, pt-43; spec 10a's part), the band names under it.
- **The bands** as one book table: **Band**, **Up to**, **A turn**, **A round** (the last three right-justified, pt-45). The band the character is in is the whole row in the L5 highlight (pt-40: the red name cell and the wash), bold; no "you" mark (pt-26). Past the last band, the pack's words ("Cannot move") as the table's last row, highlighted when the character is over.
- **What makes it** · the load ("What makes it · 173"): the heaviest things as rows, each with its weight, the purse as a row of its own ("Purse 64"), every thing its own row, no "N more things" row (B3, pt-54). Each row has **Give** and **Drop** as icon buttons in the leaving fill (K1 Rose, pt-39, pt-41), each with Undo (pt-27). The rows add up to the load.
- **What changes the limit**: one line a thing that raises it ("Worn gauntlets of the mule: you carry 200 more.") and a bag that weighs only what it holds ("counts its fill"), as built (G-123, G-124).
- **The source** at the foot ("Setting pack, Encumbrance").

**Two bands** (pt-11; 85-H2). Under a rule that counts equipped and packed things apart (the zine's item-based rule, or slot bands):

- A line that says which rule is on, in the pack's words ("The zine pack's item-based rule is on: items are counted, worn and packed apart, and the slower wins.").
- **Two tiles side by side**: "Equipped · 7 of 10" with its speed ("120 ft") and its fill bar (pt-49), and "Packed · 14 of 16 · the slower" with its speed, the slower one in the Selected wash. Each band's own table opens from its tile.
- With the strength variant on, one line: "With the STR variant, a strong character's packed limits grow (STR 16: +2)." (B2: packed only).
- The source at the foot ("Zine pack, Item-based encumbrance").

**The purse weighs** (05, "coin weight counts coins as one denomination"; 85-H1's "Purse" row). Every coin in the purse counts in the load: one coin's weight a coin in coin mode, the pack's `coinsPerSlot` in slot mode, and under the item-based rule one packed item for each 100 coins or part of 100. In armour mode coin is treasure: carried coin makes "carrying treasure" the pack's suggestion, and the GM's switch still wins (B5, ruled; eq-3). The Party stash's coin is not carried and counts in nobody's load.

**The item-based rule** (G-67, G-101). The zine pack's option joins the setting's encumbrance choice as one more way (of-1, `extends`), so the GM picks one of none, armour, coin or items in one place. Under it, each thing counts as the pack says, else 1, 2 for two hands or heavy armour, 0 for small things and clothing (B1), and what is worn or in hand is equipped, the rest packed; At hand counts as equipped (07). Each band is looked up in its own table and the slower wins, as slot bands do today.

## User Stories

1. As a player, I want the load's pop-up titled Load and movement, so that I know it tells me both.
2. As a player, I want the load bar at the top of the pop-up, so that it reads as the tile does.
3. As a player, I want the bands as a book table, so that I can read them as in the book.
4. As a player, I want my speed a turn and a round in their own columns, so that I can read either at a glance.
5. As a player, I want the numbers right-justified, so that they line up.
6. As a player, I want the band I am in highlighted across the whole row, so that I find it at once.
7. As a player, I want no "you" mark, so that the row says it alone.
8. As a player over the most I can carry, I want the pack's words for that highlighted, so that I know I cannot move.
9. As a player, I want to see what makes my load, so that I know what weighs me down.
10. As a player, I want the heaviest things first, so that I see what matters most.
11. As a player, I want my purse as its own row, so that I see what my coin weighs.
12. As a player, I want every thing as its own row, so that I can give or drop any one of them.
13. As a player, I want the rows to add up to my load, so that I trust the number.
14. As a player, I want Give beside a heavy thing, so that I can hand it to a friend from here.
15. As a player, I want Drop beside a heavy thing, so that I can leave it behind from here.
16. As a player, I want Give and Drop in the leaving fill, so that I can tell they send a thing away.
17. As a player, I want Undo after Give or Drop, so that a slip costs nothing.
18. As a player, I want the pop-up to show my new load after Give or Drop, so that I see what it changed.
19. As a player, I want to see what raises my limit, so that I know why I carry more than the table says.
20. As a player with a bag that weighs only what it holds, I want it said, so that its weight makes sense.
21. As a player, I want the source at the foot, so that I can find the rule in the book.
22. As a player, I want the pack's heading and band names, so that the words are my game's.
23. As a player with a full purse, I want my coin to count in my load, so that gold slows me as the book says.
24. As a player, I want the Party stash's coin not to count for me, so that only what I carry weighs.
25. As a player in a slot game, I want coin counted by the pack's coins a slot, so that it follows my rules.
26. As a player under the item-based rule, I want each 100 coins to count as one packed item, so that it follows the rule.
27. As a GM, I want the zine's item-based rule offered beside the setting's ways to count, so that I pick one in one place.
28. As a GM, I want the rules page to show the item-based rule only when the zine is attached, so that the choice is not offered for nothing.
29. As a player under the item-based rule, I want my worn and held things counted as equipped, so that my sword and armour count there.
30. As a player under the item-based rule, I want my At hand things counted as equipped, so that a ready torch counts there.
31. As a player under the item-based rule, I want everything else counted as packed, so that my backpack counts there.
32. As a player under the item-based rule, I want each thing to count as the rule says (one, two, none), so that my count is right.
33. As a player under the item-based rule, I want a bundle of up to three to count as one, so that three torches count as one.
34. As a player under the item-based rule, I want my two bands as two tiles, so that I can compare them.
35. As a player under the item-based rule, I want each tile to show its count, its most and its speed, so that I see both at once.
36. As a player under the item-based rule, I want the slower band highlighted and named "the slower", so that I know which sets my speed.
37. As a player under the item-based rule, I want each band's table a tap away, so that I can read its steps.
38. As a player under the item-based rule, I want the rule named at the top, so that I know which rule counts.
39. As a player with the strength variant, I want my strength to raise my limits, so that a strong character carries more.
40. As a player with the strength variant, I want a line saying how much it adds, so that I know why my limits differ.
41. As a player whose STR is low, I want the variant to lower my limits when the rule says so, so that it is fair both ways.
42. As a player over either band's most, I want to be told I cannot move, so that I drop something.
43. As a player with slot bands from a homebrew pack, I want the same two tiles, so that every two-band rule reads alike.
44. As a player in armour mode, I want the pop-up in the same format, so that every mode reads alike (B6).
45. As a GM, I want the Carrying treasure switch to stay, so that I can still overrule the pack in armour mode.
46. As a GM, I want the party's load words in the scene and on travel to count coin too, so that the pace is right.
47. As a player, I want my speed on the full sheet and the Player tab to count coin too, so that every screen agrees.
48. As a player making a character, I want the Gear step's load to count my starting coin, so that I see what I can carry before play.
49. As a player, I want the pop-up from the full sheet and creation to be the same, so that I learn it once.
50. As a player on a phone, I want the pop-up one column wide, so that it fits at 375 px.
51. As a player on a phone under two bands, I want the two tiles one above the other, so that each reads.
52. As a player in dark mode, I want the band row, the leaving fill and the bars to read in dark, so that the screen works at night.
53. As a player, I want every button at least 44 px, so that I can tap Give and Drop on a tablet.
54. As a player with a 45-letter item name, I want it to wrap beside its weight and buttons, so that nothing is cut off.
55. As a player with 999 of a thing, I want its weight to fit, so that a large stack reads.
56. As a player with nothing carried, I want the pop-up to say so and still show the bands, so that I know where I start.
57. As a player in a campaign that tracks no load, I want no pop-up, so that nothing asks about weight.
58. As a GM opening a player's load, I want the same pop-up with Give and Drop, so that I can help at the table.
59. As another player, I want not to see a friend's purse in the load, so that their coin stays private.

## Implementation Decisions

### The readers (pure; seam A; none: data and logic only)

- **The pop-up's parts** replace `burdenParts` (`src/app/LoadSummary.tsx`): one pure function from the load, the rules and the carrier's lines gives the band table's rows (name, up to, a turn, a round), the row the carrier is in (or the over row), what makes the load, what changes the limit, the bands' tiles when there are two, the rule's line and the source. No screen words that the pack does not give live in the screens' tests, not here.
- **A turn and a round.** One reader splits a band's movement text into the turn figure and the round figure ("120’ (40’)" → 120 and 40; "120 ft" → 120 and none), with the unit read as `speedUnitOf` reads it and a prime mark (’ or ′) read as "ft". Spec 10a's Load tile prints the round figure too ("40 ft a round in a fight"): whichever ticket comes first builds it, the other uses it. Its readers: the band table, the Load tile (spec 10a), the bands' tiles.
- **What makes the load.** The carrier's counted lines as things (a container weighed with all in it as one thing, as spec 10a's Heaviest, B4), heaviest first, ties by name, with the purse as its own row by its weight; every thing is a row, none summed (B3, pt-54). Each row's weight is its share of the load in the mode's unit, so the rows add up to the load (a sealed bag counts its own weight, a bag by fill its fill, eq-5).
- **The purse's weight.** `carriedLoad` takes the carrier's coin count beside its lines. Coin mode: each coin weighs one coin's weight (the rules' `coinsPerUnit`, else 1). Slot mode: the rules' `coinsPerSlot` coins a slot, rounded up (hard rule 8); with no `coinsPerSlot` the coin weighs nothing, as today. The item-based rule: one packed item for each 100 coins or part of 100 (the pack's number, else none). Armour mode: coin is treasure (B5, ruled): carried coin counts in the treasure load and makes "carrying treasure" the suggestion; the GM's switch (eq-3) still wins. Every reader of the load changes with it, each listed under Readers below.
- **The item-based rule as slot bands** (G-67; a technical decision, 09-new). The rule is the built slot bands (ga-1): two lists, equipped and stowed, the slower wins. 07's `mode: "items"` line is rewritten to say so: the zine's option `extends` the setting's encumbrance option with a choice whose `byOption` sets `mode: "slot"` with `slot.bands` (equipped and stowed tables with their speeds), `labels` (`stowed: "Packed"`), its own `coinsPerSlot` of 100 and its own `heading`. No new mode, no new band code: `bandedLoad`, `bandLoad` and `LoadBands` serve it. A thing's count is its `slots` where the pack gives one, else the default (B1, ruled): 2 for a two-handed item or heavy armour, 0 for a "small" item or clothing, else 1; a stack of `stack` counts as one, so a bundle of three torches is `stack: 3`.
- **The strength adjustment** (G-67's `strengthAdjust`, the zine's STR variant). `slot.bands.strengthAdjust` switches it on; the character's STR modifier, as the sheet reads it from the setting's ability table, is added to every limit of the stowed (packed) band only (B2, ruled), like a carry bonus (`raisedTiers`). A negative modifier lowers it. It shows in What changes the limit ("STR 16: +2").
- **G-101** needs no new app code: the `extends` join (of-1, built in the options reader, `src/modules/library/options.ts`) puts the zine's choice into the setting's group. A test proves it with an invented setting and an invented overlay.
- **Give and Drop from the load.** Give opens the built Give to sheet (`inventory.giveAway` and `inventory.move`, the MoveSheet, `src/app/ItemMoves.tsx`); Drop runs the built drop (`inventory.remove`; on a stack, the MoveSheet's how many) with Undo in the toast. The purse row: Give opens the purse's Give to and Drop opens the purse's Remove (built `purse.give`, `purse.remove`, `src/app/PurseSheet.tsx`; B4, ruled). A container row gives or drops it with all in it, as the container's sheet does (spec 10a).

### The commands and the database (seams B and D)

- **No new command.** Give, Drop, the purse's commands, the equip and At hand commands are built.
- **The load twin** (Home One, one migration). `private.load_tiers` and `private.campaign_encumbrance` change with `carriedLoad`: they count the purse's coin as above and add the strength adjustment, so `carrier_loads.tier` agrees with the screen. The purse's commands (`purse.add`, `purse.remove`, `purse.spend`, `purse.give`, `purse.take`, and spec 10b's Divide) record the tier again, as the inventory commands do (`record_load_tier`). The twin-check (`scripts/twin-check.mjs`) holds both sides.
- **Hidden means hidden** (hard rule 5): another player reads only the load word (`carrier_loads.tier`), never the purse's count or the What makes it rows; the pop-up's purse row shows only to the purse's own player and the GM (K9, K15), as the purse does.

### The screens (seam B; page 85)

- **`BurdenSheet`** (`src/app/LoadSummary.tsx`) is rebuilt to 85-H1 and 85-H2 from the parts above: the title, the load bar (spec 10a's M1 part), the band table in the book format with the L5 row (a named variant of `BookTable`'s marked row in 06), What makes it with Give and Drop (the leaving fill, spec 10a's tokens), What changes the limit, the source; or the two band tiles with their fill bars (pt-49).
- **Its readers** (each opens the same pop-up, so each changes with it): the Pack tab's Load tile (spec 10a), `LoadSummary` wherever it opens the pop-up: the Player tab's Load tile (`src/app/CharacterOverview.tsx`), the full sheet (`src/app/CharacterSheet.tsx`), creation's Gear step (`src/app/StartingGear.tsx`), `PackLoad` (`src/app/PackLoad.tsx`), Give's room line (`PackScreen`'s give sheet), and the gallery (`src/gallery/PackLoadSpecimens.tsx`). In creation and Give's room line the pop-up is read only: no Give or Drop (nothing is carried yet; a give in progress).
- **The readers of the load** that change when coin weighs (they print or use the number): the Pack tab's Load tile and Heaviest tile (spec 10a; the purse is not a thing, so Heaviest leaves it out), `LoadSummary` and `LoadBands`, `PackLoad` and its summary line (`packLoadSummary`, `src/modules/characters/sheetSummaries.ts`), the full sheet's Movement (`loadSpeed`, `src/modules/characters/movement.ts`), the Player tab (`src/app/CharacterOverview.tsx`), the characters list (`src/app/Characters.tsx`), creation's Gear step, travel's pace (`speedOf`, `src/app/travelView.ts`) and the scene's load words (`carrier_loads`, `src/modules/expedition/sceneForPlayers.ts`, `src/modules/expedition/travelPlay.ts`).

### The pack format (07; pack pass 2)

- 07's item-count line (G-67) becomes the slot-bands form above, with `strengthAdjust` on `slot.bands`, `coinsPerSlot` for coin, and At hand as equipped. G-67's row in 11 moves to "built" when this loop merges; G-101's row closes.
- Pack pass 2 writes the zine's data: its option's `extends`, the bands' tables with speeds, `labels`, `heading`, `coinsPerSlot: 100`, `strengthAdjust`, and the counts the zine's table gives (B1; the rest take the default). Until then a game with the zine reads its rule as words, as today.

### Not changed

- Armour mode's table and the Carrying treasure switch (eq-3), which take 85-H1's parts (B6): the movement table with the L5 row, What makes it with Give and Drop, the source; the table keeps its columns. The containers' own fill bars (spec 10a). The weight column and sort (spec 10a). Retainers', followers' and pack animals' loads (later). The zine's enhanced strength above 18 (extra coin load; its own rule, not drawn).

## Testing Decisions

- A good test checks what a player sees or what the load is, from the outside: the rows of the pop-up, the number, the band, the speed. Not how the parts are built.
- **Seam A, the readers** (Vitest): the pop-up's parts for each mode (coin, slot, slot bands, the item-based rule, armour and one-list slots with 85-H1's parts, B6), the turn and round split ("120’ (40’)", "120 ft", "30 per round", none), What makes it adding up to the load (sealed bags, bags by fill, stacks, containers), the purse in each mode (0, 99, 100, 101, 999,999 coins), the strength adjustment (+2, 0, −1; the packed band only), G-101's join with an invented setting and overlay. Prior art: `src/modules/inventory/encumbrance.test.ts`, `src/app/burdenStack.test.ts`, `src/app/loadMethod.test.ts`, `src/app/optionDefaultLoad.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the pop-up as 85-H1 and 85-H2 draw it, the highlighted row, Give and Drop with Undo, the purse row only for its player and the GM, read-only in creation. Prior art: `src/app/burdenPopUp.test.tsx`, `src/app/burdenTile.test.tsx`, `src/app/loadSummary.test.tsx`, `src/app/packLoad.test.tsx`.
- **Seam C, the real browser** (WebKit layout suite): the pop-up at 375 px, tablet and PC, light and dark, the long name, the over row, the two tiles stacked on the phone. Pictures beside 85-H1 and 85-H2 in each ticket's `pr-text.md`.
- **Seam D, the database** (Home One): the twin counts coin and the strength adjustment as the app does; a purse change records the tier again; another player reads only the word. Prior art: `supabase/tests/` load tests and the twin-check.

## Out of Scope

- Item condition (85-I1, 85-I2), G-35, G-51, G-52, G-144, G-264: loop 10d.
- One worn item of each kind (G-279), gear rules by class or race (G-275), `weightFactor` (G-246).
- Retainers, followers, pack animals, mounts and vehicles as carriers; the zine's mounts and vehicles line (coin capacity ÷ 100).
- The zine's enhanced strength (STR 19 to 21, extra coin load).
- Retrieving a packed item taking a round (the zine's optional line): the combat loop.
- Selling, valuing and the party fund: the money loop.

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes, the four seams"): four existing seams: A the pure readers, B the drawn screens, C the real-browser layout suite, D the database (the load twin counts the purse and strength; Home One). No new seam.

**Sitting B** (ruled by Francis 2026-12-10, one card each, plus B3 in words):

- **B1, an item's count under the item-based rule.** RULED by Francis 2026-12-10, 21:56 UTC (card "Pack first, then a default", the lean): the pack writes a count (`slots`) where the zine's table gives one; an item with none counts 1, 2 when it needs two hands, heavy armour 2, and 0 when it is "small" or clothing.
- **B2, the strength variant.** RULED by Francis 2026-12-10, 21:57 UTC (card "Packed only, as the book says", the lean). The zine says the modifier applies to the packed band; 85-H2 says "+2 each". Lean: packed only, as the book says; the line reads "packed limits grow".
- **B3, "4 more things".** RULED by Francis 2026-12-10, 22:01 UTC (in words, pt-54: "I don’t like “x more things” as a functionality"): every thing is its own row with its own Give and Drop; no summary row. 85-H1 redrawn.
- **B4, the purse row's Give and Drop.** RULED by Francis 2026-12-10, 22:28 UTC (card "Open the purse's Give and Remove", the lean): Give opens the purse's Give to (built); Drop opens the purse's Remove (built `purse.remove`, "left behind").
- **B5, coin in armour mode.** RULED by Francis 2026-12-10, 22:30 UTC (card "Yes, coins are treasure", the lean): coin is treasure: carried coin makes "carrying treasure" the pack's suggestion, and the GM's switch still wins (eq-3).
- **B6, armour mode and one-list slot mode.** RULED by Francis 2026-12-10, 22:30 UTC (card "Same parts as 85-H1", the lean). Not drawn on page 85: the same pop-up parts (the band table with the L5 row, What makes it with Give and Drop, the source); armour's table keeps its columns; pictures of the built screen go to Francis at sitting C.

**Order** (for `/to-tickets`): the database twin first (Home One), then the readers (the purse's weight, turn and round, What makes it, the strength adjustment, the pop-up's parts, G-101's join), then the pop-up, then its readers. It waits for spec 10a's load bar and leaving fill on the integration branch.

**Fragile.** Coin that weighs changes every character's speed the day it merges: a group with full purses may slow at once. Say it in CHANGELOG.md. The load word other players read now moves with coin; it says the band, never the amount.
