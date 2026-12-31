---
status: written 2026-12-22 by `/to-spec`, typed by Francis (22:49 UTC). Sitting B is closed (23:00 to 23:16 UTC): "Questions for sitting B", at the end
loop: the Pack tab
parent: #1854
rulings: `docs/design/rulings/pack-tab-2026-12-22.md` (pkb-1 to pkb-41). Read with it: ptb-15, ptb-24 and ptb-26 (`player-tab-2026-12-22.md`), srp-8 (`scene-redesign-pack-2026-12-21.md`), sitting B of `docs/specs/pack-tab-item-condition.md` (B1, B2, B5)
intent: none of its own; the sitting opened on the audit of 2026-12-21 and the feedback of the game of 2026-12-20 (private notes repository, `scratch/pack-tab-audit/`)
mockups: `docs/design/mockups/december/100-pack-tab-sitting-a.html` (page 100). Francis approved the tablet frames on 2026-12-22 from 20:34 to 22:48 UTC. The phone frames are Claude's to approve. 100-P26, P27, P29 and P30 to P32 were drawn after the sitting: "Questions for sitting B"
migrations: four, KM1 to KM4 below. Each is built and tested on the PC (Home One)
order: starts after the new Scene (`docs/specs/scene-build.md`) is on `main`, and after two database tickets of the Player tab, #1825 and #1828
replaces: the screens of `docs/specs/pack-tab-encumbrance.md` (10c) and the conditions of `docs/specs/pack-tab-item-condition.md` (10d). Nothing is built from those two files any more
tickets: #1868 to #1889, sub-issues of #1854, and #1084 (approved by Francis on a card, 2026-12-22 23:32 UTC)
---

# Spec: the Pack tab

One page shows what a character carries, where it is, and how heavy it is. Each thing opens one pop-up. The purse, the Party Stash, Add item and the load are pop-ups over the same page. Every example is invented (hard rule 2). Frame ids start with 100: P is the player's tablet, G the GM's tablet, U the upright tablet, W the PC, Q the player's phone, H the GM's phone.

**In plain words, for Francis:**
1. This builds the page you approved. Nothing in it is redesigned here.
2. The database gets three new pieces: conditions on a thing, what happens to a dead character's things, and who may see and move coin.
3. Today the other players can read the purse of a Down character. You ruled "only the player gives". I read that as an end to this too. It is my reading, not your words.
4. Coin and things that a player adds count at once. That rule is built with the Player tab. This loop draws the buttons.
5. Of the two older specs, some parts end here, some join, and little is left (your ruling of 23:12 UTC). A material is a condition. What goes wrong with a weapon gives it a condition. Draw is new here. The rule that counts things in place of weight is dropped.

## Problem Statement

On a phone, a player sees no item when the Pack tab opens. On a tablet, the tiles and the list repeat each other. One item has two different sheets, and the Party Stash is a separate, older screen. A player cannot add the coin they found, and cannot note that a pot has a hole in it. The load says where a character stands, but not what makes the load. When a load is past the limit, the page does not say clearly that the character cannot move. When a character dies, nothing says who gets the things.

## Solution

| # | Row | What changes | Frames |
|---|---|---|---|
| PKT1 | Conditions, stored | A thing keeps its conditions. They go where it goes. | none: data and logic only |
| PKT2 | The dead and the Down | All that a dead character carries goes to the Party Stash. Nobody takes from a Down character. | none: data and logic only |
| PKT3 | Pack format | The metal of a coin, the unit of the load, and what a condition does to a thing. | none: data and logic only |
| PKT4 | The page | The top row, the places in two columns, the GM's view, the sizes. | 100-P1 to P4, G1, U1, W1, Q1 to Q4, Q28, H1 |
| PKT5 | A thing's pop-up | One shape for every thing: the words, the places, Give, Drop. | 100-P5 to P8, P26, P27, P30 to P32, Q5 to Q8, Q26, Q27, Q30 to Q32 |
| PKT6 | Conditions, shown | Alter condition, the list, a custom condition. | 100-P9 to P11, Q9 to Q11 |
| PKT7 | Give | The Scene's one Give sheet, with the count in its title. | 100-P12, P13, Q12, Q13 |
| PKT8 | Purse | A box for each coin; Spend, Give, Gain. | 100-P14, P15, Q14, Q15 |
| PKT9 | Party Stash and Divide | A pop-up. A plus takes a thing. Divide with a circle for each character. | 100-P16 to P20, Q16 to Q20 |
| PKT10 | Add item and Custom item | A plus adds at once. | 100-P21 to P23, Q21 to Q23 |
| PKT11 | Load | The bands, what changes the limit, every thing by weight. | 100-P24, P25, P29, Q24, Q25, Q29 |
| PKT12 | Old parts go | The replaced parts leave; docs. | none: removal |
| PKT13 | Custom item: modifiers and qualities | A made thing has the rules' modifiers and qualities, and a person's own. A person's own modifier changes figures. | the custom item's form and "Your own modifier", approved 2026-12-26, 17:33 UTC (#2229) |

## User Stories

**The page**
1. As a player, I want to see my things as soon as the tab opens, also on a phone, so that I find one fast.
2. As a player, I want what I wear and hold at the left and each bag at the right, so that I know where to look.
3. As a player, I want a thing to stay in its column when a bag fills, so that I do not search for it again.
4. As a player, I want an icon for the kind of each thing, so that I find a draught among the gear.
5. As a player, I want the weight at the right of each row, so that I compare them.
6. As a player, I want each bag to show how full it is, so that I know what still fits.
7. As a player, I want a bag past its limit in red, so that I see it at once.
8. As a player, I want to fold a bag, so that a full pack stays short.
9. As a player, I want one star on a row, so that one tap pins the thing to my Player tab.
10. As a player, I want a tap on my portrait to open the Player tab, so that I go back fast.
11. As a player, I want my load, my coin, the stash and Add item in one row, so that each is one tap away.
12. As a player, I want colour on the icons of that row, so that I tell them apart.
13. As a player with an empty pack, I want the page to say "Nothing yet", so that I know it has loaded.
14. As a player with long names and 999 of a thing, I want every name whole.
15. As a GM, I want the same page for a player's pack, so that I help at the table.
16. As a GM, I want the page to say whose pack it is, and that what I do is logged as mine.
17. As a player who uses a screen reader, I want each tile, icon and button to have a spoken name.

**A thing**
18. As a player, I want a tap on a thing to show the book's words, whole, with the page.
19. As a player, I want one tap to move a thing to another place, with Undo.
20. As a player, I want a full bag to look full, and to say why when I tap it.
21. As a player with full hands, I want to put a thing in hand all the same, so that I do not first put another away.
22. As a player with two things in hand, I want to be asked which one I replace.
23. As a player with a stack, I want − and +, so that I count rations as I eat them.
24. As a player, I want to use a thing from its pop-up when it has an act of its own.
25. As a player, I want to empty a bag in one tap, and to draw from a deck and read only the card that I drew.
26. As a player, I want Give and Drop at the same place in each pop-up.
27. As a player, I want to choose in the Give sheet how many of a stack I give.

**Conditions**
28. As a player, I want to mark my spear bent, so that the table remembers it.
29. As a player, I want the rules' own conditions in a list, so that I do not type them.
30. As a player, I want to write a condition of my own, so that the pot has a hole in it.
31. As a player, I want the condition above the book's words, so that I read it first.
32. As a player, I want a tap on a condition to show its whole rule.
33. As a player, I want a condition to change my roll, and the roll to say why.
34. As a player, I want one button to take the condition away, with Undo.
35. As a player, I want a condition to stay with the thing when I give it.
36. As a player, I want a thing that does not work to show in red.
37. As a player, I want the condition on the thing's row, so that I see it without a tap.

**Coin**
38. As a player, I want a box for each coin, so that I type two coins in one act.
39. As a player, I want Spend, Give and Gain side by side, so that I choose after I type.
40. As a player, I want each coin in the colour of its metal, so that I do not mix them.
41. As a player, I want the coin I gain to count at once.
42. As a player who types more than I have, I want to read what I have.

**The Party Stash**
43. As a player, I want the stash over my page, so that I do not leave it.
44. As a player, I want one tap to take one of a thing, with Undo.
45. As a player, I want to read a thing in the stash before I take it.
46. As a player, I want to take some of the stash's coin.
47. As a player, I want to give a thing from the stash to a friend.
48. As a party, we want to share the stash in one act, with one Undo.
49. As a party, we want to see what each gets before we divide, and what stays.
50. As a player, I want one tap on a circle to mark who gets a thing.

**Adding**
51. As a player, I want a search that finds a thing as I type.
52. As a player, I want one tap to add a thing, and − to take it back.
53. As a player, I want to read where the thing went.
54. As a player, I want to add a thing that no list has.
55. As a player whose search finds nothing, I want to make that thing with the name I typed.
56. As a player, I want to copy a thing from the lists and change it.
57. As a GM, I want to read what a player added, with Undo.

**The load**
58. As a player, I want the load as a number with its unit, and the most I can carry.
59. As a player, I want each band with its two speeds, so that I know what I gain if I drop a thing.
60. As a player, I want the speed of exploring and the speed of combat to look different.
61. As a player past the limit, I want "Overburdened: Cannot move!" in red at the top.
62. As a player, I want to see what raises or lowers my limit, and to open it.
63. As a player, I want every thing by weight, heaviest first, so that I see what to leave.
64. As a player, I want one tap to drop a thing there, with Undo.
65. As a player, I want the rule one tap away.

**Down and dead**
66. As a player whose character is Down, I want to give my things to the others.
67. As a player, I want nobody to take from my Down character, or read its purse.
68. As a party, we want the things of a dead character in the Party Stash.
69. As a GM who marked the wrong character dead, I want Undo to put the things back.

**Modifiers and qualities of a made thing** (PKT13)
70. As a player, I want to give a thing I make the modifiers and qualities of the rules, so that it works as one from the book.
71. As a player, I want to write a modifier of my own, with a name, words and what it changes, so that a strange find has its own rule.
72. As a player, I want its numbers in my attack, damage, armour class, load and value at once, so that I add nothing in my head.
73. As a player, I want each figure to name the modifier that changed it.
74. As a player, I want a quality of my own with my own words.
75. As a GM, I want the same form for what I give, and to find what I made in the lists again, with its modifiers and qualities.
76. As a GM, I want nobody to read the modifiers of an unidentified thing before I tell all of it.

## Implementation Decisions

### Rules for the whole tab
- **Page 100 wins** over this text where the two differ on what a person sees. Its notes for builders are part of this spec.
- **What it takes from other loops, and does not build again.** A ticket that finds one of them missing stops and says so.
  - From the new Scene: the header (`TimeDiagram`), the raised tile (`src/ui/RaisedTile.tsx` on the branch `scene-build`), the plain ✕, the GM's notices, the one Give sheet (#1672).
  - From the Player tab: a player's coin and one-off that count at once, and the data of the GM's note (#1825); the note (#1843); `character.die` (#1828); the pop-up for a pinned thing and the grey look of a blocked tile (PLT3, PLT4).
- **One pop-up for a thing.** The Pack tab and the Player tab draw the same component. The Pack adds the places, Alter condition, Empty, and the − and + of a stack. The Player tab shows no weight (tfh-1).
- **One pop-up at a time.** A pop-up opened from a pop-up takes its place, and ✕ goes back to the page. The small answers of 100-P6 and P7 are the exception: they stand over the pop-up.
- **One reader for a figure.** A weight, a load, a speed and a count come from the code that works them out today (`src/modules/inventory/packTabView.ts`, `encumbrance.ts`). A tile and a pop-up never work it out twice.
- **Undo, not a question,** for each act (hard rule 10), with the built toast.
- **Hidden data** (hard rule 5). An unidentified thing shows its face everywhere, also in the stash, in Divide and in the load. No player reads another's purse.
- **Offline, loading and failed states** keep the patterns and the words of today's tab. None is drawn on page 100.
- **Colour** is on the icons of the top row only: gold for Purse, red for Party Stash, blue for Equipment (pkb-14). They use the tokens of the Player tab's three tiles.
- **No title** on Purse, Party Stash, Divide, Add item, Custom item, the list of conditions and Load. Each still has a spoken name.

### What the tab shows today, and where it goes

| Today | On the new tab |
|---|---|
| At hand | The Player tab. The star stays on the row |
| Heaviest; the sort by weight and by name | The Load pop-up. The rows of a place stand by name |
| Made by you | Gone: a thing counts at once. A thing that waited before #1825 is a row in Carried loose, "Waits for the GM", with its built Cancel in the pop-up |
| Tiny things, their fold | Rows in their place, with no weight |
| Other (animals, vehicles) and Gear (armour mode) | Built groups, last in the left column, in the look of a place |
| The quiver's "In use" | On the row's quiet line. A tap opens the pop-up, which has "Use these" as its own button |
| The find card | Stays above the page, as built |
| The stash's own screen; Put in; "You are taking for"; who put a thing in, and when | The pop-up. Put in is Give. The taker is the character of this page. Who and when are in the log |
| The GM's eye rows and "Hidden from players"; What players see; Recharge; Add to campaign homebrew | Stay in the GM's pop-up, as built, between the words and the places |
| The class's gear check (A10), "anyway", "Stow the shield" | Stays, as built, when a thing goes to Worn or In hand |
| The GM's list "Whose pack" (`src/app/GmCampaign.tsx`) | Stays. It opens the new page |
| Loot, a hoard at a place | The Scene's |

### PKT1: conditions, stored
- **Migration KM1.** An inventory line keeps a list of conditions. Each is a condition's id from the pack, or a custom one: a name and words.
- **Commands:** `inventory.markCondition` and `inventory.endCondition`, each logged, each with Undo. The owner and the GM may use both (B1). On a thing in the Party Stash only the GM may, because its pop-up has no such button (100-P18).
- A pack condition is on a thing once. A custom condition has a name of 1 to 60 characters, and words of up to 500.
- **A condition with `next`** (PKT3): when it is marked a second time, the next one takes its place.
- **It goes with the thing** by give, move, take, divide and death. A thing with a condition does not join a stack of things that have none. On a stack, a plus in the list first asks how many, with the prompt that Drop uses today, starting at one. That part becomes a row of its own, in the same change with one Undo (reading). When its last condition ends, it joins the stack again if one of the same thing stands in the same place.
- **Who reads it:** whoever reads the line, a custom condition's words too.
- A condition whose option is switched off stays on the thing and shows. The list does not offer it.

### PKT2: the dead and the Down
- **Migration KM2.** When a character dies, everything they carry goes to the Party Stash: worn, in hand, loose, each container with its contents, and all the coin of the purse (pkb-27; that the coin goes too is Claude's reading). It is part of `character.die` (#1828): one logged change and one Undo. If #1828 is on the branch, KM2 extends its function. It never adds a second command.
- **On the way** a thing is no longer worn, in hand or pinned. A lit light goes out. Its conditions, charges, face and told facts stay as they are.
- A thing that still waits for the GM (from before #1825) goes too, and still waits.
- **Undo of Dies** always takes the death back. Things and coin still in the stash go back to where they were. For the rest the toast says what did not: "The reed spear did not come back. Wren took it." Coin comes back up to what the stash still holds.
- **The log** has one line that everyone reads: "Brannoch has died. What Brannoch carried is in the Party Stash." It names no amount.
- A dead character's Pack tab is the empty page. Add item, Gain and a gift to a dead character say that the character is dead.
- **Divide leaves the dead out.** Today `divide_stash` and `loadSharerRows` (`src/modules/inventory/stashDivide.ts`) leave out only the archived.
- **A Down character** (pkb-27, pkb-28): its own player gives and drops as at any time. The other players get no way to take.
- **Migration KM3, first part.** Two things that are built today end: other players may take coin from a Down or dead character's purse (`purse.take`), and may read that purse (the read rule on `purses`). Both change in the database, not only in the app. `purse.take` stays: the stash's Take uses it, and the GM uses it.
- **Hirelings and animals** are not part of this row. Their packs keep the built rules. A hireling's purse closes to the other players in the same way, because one read rule serves both.

### PKT3: the pack format
- **`currency[].metal`**: `gold`, `silver`, `copper` or `pale`. It gives the coin icon its colour. Without it the icon has the quiet colour of the other icons. The app never works the metal out from the worth.
- **`encumbrance.coin.unit` and `encumbrance.slot.unit`**: the word after the limit, as one and many. Without it the app says "coins" and "slots".
- **`appliesTo: "item"`** on a condition is in 07 and nothing reads it yet. From this loop a condition with it is offered for things and no longer for characters. Its optional fields, from 10d: `endsWith` (the button's word, "Repaired" when left out), `next`, `effects` (`attack`, `damage`, `ac`, `halfDamage`, `minDamage`), and a new one, `stopsWorking: true`, which turns its sign red.
- **A material is a condition** (Francis, 2026-12-22 23:12 UTC: "1 is a condition"). There is no material row and no command for it. A pack writes "Bronze" as a condition for things, with its `effects`, its words, and "Remove" as its `endsWith`. The format's `materials[]` and `materialId` (G-51) are marked as replaced in 07. A pack that has `materials[]` still imports; the app reads nothing from it, and the checker warns that a condition replaces it. Writing the old materials as conditions is pack work, on Francis's PC. A material that changes the weight says so in its words; the app does not change the weight (reading).
- **What goes wrong gives a condition** ("2 causes a condition"). A misfire, a natural 1 or a break has no row and no button of its own. The rule is in the thing's words; the player then uses Alter condition. The prompt planned for `breaksOnUse` (G-35) is not built.
- **`encumbrance.scoreLimit`**, new: how a score changes the limit. `{ "ability": "<id>", "table": [{ "min": 16, "add": 50 }] }`; the highest `min` that the score reaches counts; `add` is a whole number in the unit of the mode and may be below 0. It moves every band and the most, as `carryBonus` does. None of Francis's packs has such a rule for every character today; until one does, no row shows.
- **`encumbrance.slot.coinsPerSlot`** is in 07 and read by nothing. It is read from now on (PKT11).
- **An item's own table** (it-1): `refs.tableId`, and the table's `uses`. Draw reads only a table with `treasure.itemUse`.
- **The checker** says: a `scoreLimit` with an ability it does not know or two rows with one `min`; a metal it does not know, a `next` that names no condition, `effects` on a condition that is not for things.
- `docs/11-modelling-gaps.md`: G-52 moves to built when the loop merges. The coin's metal is G-320 there, and this ticket closes it.
- 07 and the pack-creation skill get the fields in this ticket. No migration, unless the import refuses an unknown field; then the ticket stops and says so.

### PKT4: the page
- **The top row:** the portrait (a tap opens the Player tab), Load, Purse, Stash, Equipment, Add item. No tile has a heading. Load has the band's name, one line ("260 of 1,200, Laden at 450") and the bar. Purse has the largest coin held and the others under it, or "No coin". Add item is the one accent.
- **Larger text:** at 125 % the row takes two lines where a word does not fit its tile. No word is cut.
- **Equipment** opens two tiles under the row, Rules and Lists; a second tap closes them. Both open the built sheets (`src/app/EquipmentSheets.tsx`). Lists takes the strip of type tiles of Add item.
- **The left column:** Worn and in hand, then Carried loose. **The right column:** one box for each container, in the order of the pack today. The columns never balance.
- **A row:** star, icon of its kind, name, count, one quiet line, weight. The quiet line has the place (Worn, In hand, lit), charges left, and conditions. A thing with no weight has an empty right end. A tap on the row opens the pop-up. A tap on the star pins.
- **The head of a container:** the chevron folds it, and the fold is kept on the device. The rest of the head opens the container's own pop-up. It shows "holds 58 of 380" and a bar; past its limit both are red. A container with no limit shows its weight. A quiver counts things: "holds 18 of 24".
- **Weights:** a campaign that does not track load has no Load tile and no weights. In slot mode the figures are slots.
- **The GM's view** (100-G1, H1): the same page with "‹ Scene" or "‹ Players", the band, and no "!". What the GM does here is logged as the GM's.
- **Other sizes:** the upright tablet, the PC and the phone as page 100 draws them. The reading order and the focus order follow what shows.
- **On the phone** (100-Q1 to Q29), where it differs from the tablet:
  - The page: Add item is a full-width button under the row Purse, Stash, Equipment. The two Equipment tiles open between them.
  - A thing: Alter condition has a line of its own above Give and Drop.
  - Give: the button Give is first, and Send to party stash is under it.
  - Purse: four coins stand two by two. Divide: the circles stand under the name.
  - Load: past the limit, the alert has a line of its own above the bar. Load and Custom item scroll as a whole.

### PKT5: a thing's pop-up
- **The shape** (ptb-24): icon, name, star, ✕; what is left now; conditions; the book's words, whole, with the source line; the places; the buttons.
- **What is left now:** a weapon has its two rolls with their parts, and its grip switch when it has two grips; a stack has − and + with "left, weight 5 each"; a thing with charges has them.
- − stops at 1 and says "To be rid of it, Drop it.", as built. − and + are `inventory.setQty`, as built.
- **The places** are one strip of tiles, an icon and a name each. The one the thing is in has the selected look. A tap moves the whole stack and closes the pop-up; the toast has Undo.

  | Place | When it is there |
  |---|---|
  | Worn; In hand | Worn as today (`src/modules/inventory/moveToPlaces.ts`); In hand for a thing or a bag that a hand can hold. A bag may show both (100-P27) |
  | Loose | Always for a thing. For a container only while it is there, as built |
  | Each container | When it can hold this kind of thing |

- **A full container** is grey. It stays a button (`aria-disabled`, never `disabled`). A tap says "The belt pouch is full. Make room in it first." Full means that this thing, with its whole count, does not fit.
- **In hand is never grey** (pkb-5, pkb-7). What is replaced goes to Carried loose, in the same change with one Undo.

  | In hand now | The new thing | What happens |
  |---|---|---|
  | Anything | needs both hands | All that is in hand goes to Loose |
  | A shield | a shield | The shield in hand goes to Loose, whatever else is in hand; the app does not ask (#2686) |
  | Hands to spare for it | any | It goes in hand |
  | One thing that fills both hands | needs one hand | That thing goes to Loose |
  | Two things | needs one hand | "Both hands full. Which do you replace?", with a button for each |

- **A row of the pack in hand counts as one thing,** also one that holds several ("Reed shield ×2") (reading; as built for weapons).
- **This changes the built rule** (`src/modules/inventory/wieldHands.ts`), which counts weapons only. From now on everything in hand counts: a weapon, a held shield, a light. A thing takes the pack's `hands`, or 1. Worn things take no hand.
- **Readers of that rule,** which all change with it: this pop-up, Wield on the Player tab, the gear check's "anyway" and "Stow the shield", the toast's words. The ticket searches for more and lists each one.
- **A pack already past two hands** on the first day stays as it is. The rule runs when a thing goes in hand. When more than two things are in hand, the question has a button for each, and the one picked goes.
- **The buttons:** Alter condition, Give, Drop, one row of three equal parts. In the stash: Take and Give (PKT9).
- **A thing with an act of its own** (Use a charge, Light, Put out, Drink, Read) has that button at the right end of the line under the name, beside what it uses: "3 charges left", then Use a charge (100-P26). **A container** has the same line: what it holds, its bar, and Empty at the right (100-P27). Empty takes what is directly inside to Carried loose at once, with Undo (`inventory.empty`, as built, to `carried`). A bag inside keeps its own things. An empty bag's Empty says "Nothing is in it." This is what the built sheet does (`src/app/ItemSheet.tsx`). 
- **Draw** (Francis, 23:12 UTC: "lets draw this now"; 100-P30 to P32; approved for now: question 6). A thing whose own table is for use has the button Draw in the line under the name, beside the number of rows ("18 cards").
  - Draw opens the list: "Draw a real card, then tap it here." and one tile for each row, with its name. What stands in brackets at the end of a row's name is the small line ("Queen of cups"). A table with a die says "Roll d100, then tap the row.", as the built pop-up does (`TableRollPopUp`, `src/app/EncounterTables.tsx`), and its small line is the number.
  - A tap opens that row alone: its name, its words, the source, and Draw another, which goes back to the list. ✕ goes back to the page.
  - The app draws and rolls nothing. Nothing is stored or logged (B6 of 10d).
  - **Who sees it** (hard rule 5): the holder and the GM, and only when the holder knows the thing's true name. A player's device cannot read a pack's tables today. KM3 adds one read for this: the names of the rows, and the words of the one row that is asked for, without a part that is marked for the GM. A table that says what was found (`treasure.itemFound`) or that the GM reads (`treasure.itemReference`) gives a player nothing, by the app or by a direct call.
- **Drop** on a stack asks how many, as built. A container is dropped as today.

### PKT6: conditions, shown
- **In the pop-up** each condition is a row above the book's words: the warning sign, the name, its words, and its way back at the row's end. The way back has the pack's word, or "Repaired"; a custom one has "Remove". The sign is red when the thing does not work. A tap on the row opens the whole rule, in the book's format, with its source. For a custom one it opens nothing.
- **Alter condition** opens the list (100-P10): the setting's conditions for things, each with a plus. A plus marks at once (a stack asks how many first, PKT1), and the row then reads "Added". A tap on "Added" takes it away. At the foot is "+ Custom condition", which opens a name, the words, and the accent Add (100-P11).
- With no such condition in the setting, the button opens the custom form at once.
- **A condition with `next` that is on** keeps its plus beside "Added", so that it can be marked again (reading).
- **The figures.** A condition with `effects` changes the thing's figures, and the roll's lines name it: "Bent −1". Several add up. `halfDamage` rounds up. No damage goes under `minDamage`.
- **Readers of a condition** (each prints it, or a figure it changes): the thing's row and pop-up on the Pack tab; the weapon in hand, the pinned row and the pop-up on the Player tab; armour class there; the full sheet's weapons and armour class; the rows of the stash and of Divide; the GM's view of each. The ticket searches again and lists each one it finds. The Attack tile of the Player tab holds no weapon, so it does not change.
- **The icon** of Alter condition is a new file in the app's set: `anvil-impact`, by Lorc, game-icons.net, CC BY 3.0, with its author's line.
- The book's words never change (pkb-30).

### PKT7: Give
- **The Scene's one Give sheet** (srp-8, SB9, #1672) opens from the thing's pop-up and takes its place. A stack has − and + in the title, "Give − 3 + dry rations", and starts at all. No How many prompt opens first. This changes SB9 for the Scene too.
- On a player's own Pack the list leaves out the giver. Every Give sheet leaves out the dead.
- If #1672 is built with the old prompt when this loop starts, this ticket changes it, on every screen that opens the sheet.

### PKT8: Purse
- One tile for each coin the setting has, a coin of which there is none too: the count, the coin's name, its worth in the next coin, its icon, a box. A tap on the box opens the device's number keyboard. Four coins make the pop-up wider.
- **Spend** takes the coin out of play (`purse.spend`). It asks for no "What for" (pkb-9); the command keeps the field for the town's purchases.
- **Give** opens the Give sheet with the amount as its title, and the Party Stash as the first place.
- **Gain** adds the coin at once (`purse.add`, #1825). The GM gets the note (#1843).
- After an act the pop-up closes, and the toast has Undo.
- **Nothing typed:** a tap on a button says "Say how many: a whole number, 1 or more.", as built. **More than there is:** Spend and Give say "Brannoch has 30 herons.", as built, and change nothing.
- **For the GM** (100-G1) the three buttons do the same on that character's purse: Spend runs `purse.remove`, Gain runs `purse.add`, Give runs `purse.give`. **Migration KM3, second part:** `purse.give` also takes the GM, from any character's purse that the GM may change today.
- The Player tab's Purse tile opens this pop-up. The built purse sheet goes when nothing else opens it; the town's payment (`src/app/spendSheet.tsx`) keeps its own.

### PKT9: Party Stash and Divide
- **The pop-up** (100-P16): the coin as the first row, the loose things, then a box for each container. A row has an icon, a name, a count and a plus. No weight in a row.
- **The plus** takes the thing to this page's character, to Carried loose, with Undo. It takes one of a stack (Francis, sitting B, 2026-12-22 23:00 UTC); the row's count goes down by one, and the last one takes the row away. Quick taps on one row join into one change with one Undo, as in PKT10. To take more in one act, the player taps the row.
- **A tap on a row** opens the thing's pop-up (100-P18): the words, a Weight line, conditions, Take and Give. No star, no places. A stack has − and + there, starting at all; they choose how many to take and change nothing by themselves. A tap on a container's name opens the same pop-up; Take takes it with all in it.
- **The coin's plus** opens 100-P19: the Purse's boxes with the stash's coin, "You have 30" under each, and the accent Take (`purse.take`).
- **Divide** (100-P20). The line at the top says what each gets and what stays. Each thing is a row with one small circle for each character. A tap marks who gets it, a second tap takes the mark away. No mark: it stays. One accent button does it all in one change with one Undo (`stash.divide`, as built).
- **Who shares** (pkb-14): every approved character that is not archived and not dead, the Down too. Nobody can be taken out. The command still takes a list, and the sheet sends them all.
- When the circles do not fit beside the name, they take a second line in the row. Each circle has the character's name and the thing's as its spoken name. Where two characters have the same first letter, their circles show two letters, until portraits are built.
- Nothing to divide, or no connection: the button says why, as built.
- **An empty stash** (100-P17) keeps Divide. A tap says that there is nothing to divide, as built.
- The stash as the GM opens it from the list of packs has no character. There the rows have no plus, and the pop-up has Give alone (reading).

### PKT10: Add item and Custom item
- **Add item** (100-P21): the search, one strip of type tiles, the rows of every attached pack in one list. A player sees what is for sale, the GM everything, as built. A strip with more types than fit scrolls sideways by itself; the page does not.
- **A plus adds one at once** (`inventory.add`). The row becomes − N +. A second plus adds to the same line. − takes back what this pop-up added, down to none, and never touches what the character had before. A thing sold as a bundle adds its units, and − takes the bundle back.
- **Where it goes** (told to Francis step by step on 2026-12-22, 21:30 UTC, and approved with pkb-17 and pkb-18). The first line that fits:

  | The thing | It goes |
  |---|---|
  | A container made for it has room (a quiver for arrows) | There, as built |
  | Armour, and no armour is worn | Worn |
  | A weapon or a shield, and the hands it needs are free (a shield: none is in hand, #2686) | In hand |
  | Any other, and a container has room | The first container with room |
  | None of these | Carried loose |

  Adding never replaces what is worn or in hand, and never asks. Armour or a weapon that the class may not use goes to a container or Loose (reading). A shield counts as a weapon here: in hand when a hand is free (reading). The row says where it went: "You have 1, in the backpack". **This changes the built rule** (`addPlaces`, `src/modules/inventory/addItemTable.ts`), which puts armour on also when other armour is worn, puts no weapon in hand, and leaves the rest loose. Its readers are this pop-up and the custom item's form.
- A thing that needs an answer still asks it, as built: the base of a magic armour, the GM's roll of charges.
- A tap on a row opens the thing to read: its words, weight and cost.
- **Quick taps** join: the pop-up shows the count at once, and sends one change for a run of taps on one row. The GM's note names the thing once, with its count.
- **Nothing found** (100-P22): the accent reads "Make “eel hook”", and opens the form with that name.
- **Custom item** (100-P23): the name, six types, the type's own field, Weight with Small, How many, Value, the words, "Copy a list item", and the accent Add. The checks are the built ones (`src/modules/inventory/makeItem.ts`). Value is a whole number of the coin whose worth is 1, or of the first coin when none is; the label names it.
- It counts at once (#1825). What the GM makes goes into the campaign's homebrew first, as built.
- Gone from Add item: the packs' filter, the cost, the weight, the pack's name, the place button, the Add button, the GM's note.

### PKT11: Load
- **It opens from** the Load tile, and from the places that open the burden pop-up today: the full sheet and creation's Gear step open it to read, with no minus. The Player tab's Load tile opens the Pack tab (ptb-25), not this pop-up.
- **The head:** the load, "of 1,200 coins", the key ("Exploring, a turn", "Combat, a round"), the book icon and ✕. The book icon opens the setting's rule on load, with its source. No rule in the pack: no icon.
- **Each band** is a tile: its name, "up to 450", its two speeds. The band the character is in has the selected look. The speeds come from `turnAndRound` (`packTabView.ts`). A band with no round figure shows one speed. A band with words and no figure shows the words.
- **Past the last band:** the load and the bars are red, no band is selected, and the alert stands beside the key: "Overburdened:" over "Cannot move!". These words are the app's, and never change (pkb-26). The pack's `overMax` words show in the rule only. In the dark, the alert's glow stays as drawn: its words pass the contrast check only as large words. The Load tile on the page past the limit is 100-P29 (phone 100-Q29): "Overburdened", then "1,510 of 1,450. Cannot move!" in red, with red bars.
- **What changes the limit:** one is a full row; two or more are half tiles; the last odd one stays at the left. Each has its figure, "+200" or "−50". A tap opens the thing's pop-up, or the rule of what is not a thing. The list comes from the one reader of the load. Today that reader knows things that raise the limit and containers that add room. This ticket adds the score of `scoreLimit` (PKT3), as 100-P25 draws it: "Muscle 16, +50". A tap opens the score's rule.
- **Every thing that weighs,** heaviest first, then by name. The purse is a row. Each container is a row with its own weight, and its contents are rows too. A bag that weighs by how full it is, or always the same, is one row with that weight, and its contents are not listed. The rows add up to the load. The flat weight for small gear, where the setting has one, is a last row with no minus.
- **The minus** drops one, with Undo. On a container that holds something it opens the container's pop-up in place of dropping. The Purse has no minus; a tap opens the Purse.
- **#1084** (one reading of the carried load) comes first, and joins this loop. It is built on an old branch (6c1e9435); the ticket brings that commit forward.
- **Coin in slot mode** (Francis, 23:12 UTC: "figure out the rule"). `coinsPerSlot` coins take one slot, and a part of that number takes a whole slot: at 100, 1 to 100 coins take 1 and 101 take 2. The count is all coins together. With two bands, coin counts in the stowed one (reading). Without the field, coin takes no slot, as today. Francis's slot setting has 100. In coin mode and armour mode coin counts already (`src/modules/inventory/encumbrance.ts`).
- **Its readers:** each place that prints or uses the load or its band. They are listed under "Readers" in 10c; the ticket searches again.
- **Armour mode** keeps the built pop-up ("7 keep"). So does the built slot rule with **two bands** (equipped and stowed), which Francis's slot setting uses.

### PKT12: old parts go
- Gone: At hand, Heaviest, Made by you and the sort on this tab; the stash's screen; the old item sheet, purse sheet, Add item table, places sheet and Divide sheet, with their tests and gallery specimens. The burden pop-up stays for armour mode and two bands. A part goes only when no other screen uses it.
- The commands stay registered, so that old log lines and their Undo still read.
- Closed by this loop: #1740, #1413. #1407 (the stash's stored name) goes with PKT9 if it is still open. The tickets of the two older specs, #1037 to #1044, #1013 and #1014, were closed as replaced on 2026-12-22 (Francis's yes, 23:32 UTC).
- Docs: 03 (the Down or dead rows, conditions, the GM's give), 04 (InventoryLine, Purse), 05 (Purses; Inventory and encumbrance), 06 (layouts, Components with their Code column), 07, 11, `docs/testing.md`'s checklist, `CHANGELOG.md`.

### PKT13: modifiers and qualities of a made thing
Added 2026-12-26 for #2229. **Francis's words**, 26 Dec: "Gm needs the ability to set modifiers description keywords etc just like adding a custom item in pack." (17:26 UTC); "Make sure custom modifiers and traits are possible" and "Yes here and in pack - make sure" (17:28); "Yes modifiers in same release" (17:42). He approved the two drawings (17:33). **"(reading)"** marks what is Claude's and not his.

- **A modifier is a condition on the thing** (PKT1, PKT3; reading). There is no second list. The form offers the setting's conditions for things, and "Your own". A setting's own modifiers work as before.
- **How it is stored.** The form writes a list in the new thing's item data. The database checks the list and moves it to the line's `conditions` in the same write, so there is one line in the log. The item data of a line never holds the list.

  | Where | Shape |
  |---|---|
  | `item_data.modifiers`, on its way in and in a homebrew item | `{ "id", "name" }` for the setting's; `{ "custom": true, "name", "words", "effects" }` for one's own |
  | `conditions`, on the line | `{ "id", "name" }`; `{ "id", "custom": true, "name", "words", "effects" }` |
  | `effects` | only what changes something: `attack`, `damage`, `ac`, `weight` (added), `value` (times) |
  | `item_data.qualities`, `weapon.qualities`, `armour.qualities` | names: the setting's, or a bare name of one's own |
  | `item_data.ownQualities` | `[{ "name", "words" }]`: one's own with words |

- **What each effect changes.** Attack, damage and armour class come from the drawing, as do weight and value; the details are readings.

  | Effect | Whole number | It changes |
  |---|---|---|
  | Attack | −99 to 99 | The attack roll of that weapon, with a line by the modifier's name |
  | Damage | −99 to 99 | The damage roll of that weapon, with a line by its name |
  | Armour class | −99 to 99 | The wearer's armour class while the thing is worn or in hand, also when it is no armour. A plus is always better for the wearer, also where a low figure is the good one |
  | Weight | −9999 to 9999 | Its weight in the unit of the mode, for each: the row, its bag, what fits, the load and its band, in the app and in the database. Never under 0. A Small thing has no weight until a modifier makes it heavier |
  | Value | × 1 to 100 | The value on its sheet, and the XP of a treasure that has a price. Two modifiers multiply. A made thing's own value still counts in no total (B2) |

- **Limits** (reading): a name of 1 to 60 characters, words up to 500, 20 modifiers and 20 qualities on a thing. A wrong one on a made thing refuses the thing and says why. A wrong one in an item of the lists is left out, so that the thing can still be had.
- **Qualities change no figure by themselves**, but the rolls read "Melee" and "Missile", and "Two-handed" takes both hands (reading).
- **Made armour with an armour class counts for its wearer** (reading). Before this ticket it had no place on the body, and its figure counted for nobody. Armour made before stays as it was until the GM's Edit saves it.
- **Who may write one:** whoever may add the thing today. The GM anywhere; a player on that player's own character; any member in the Party Stash. It counts at once (#1825). Later, Alter condition puts one on or takes one off by its own rule (PKT1), and writes only a name and words (reading).
- **What a player may see:** whoever reads the line reads its modifiers and qualities, a person's own words too. **An unidentified thing** says neither, in the pack, the log or the lists, until the GM has told all of it. Until then its modifiers count in no figure (reading). When the GM hides something of it again, they go again.
- **It goes with the thing** by give, take, move, Divide and death, and comes back with the Undo of each. A thing with a modifier joins no stack.
- **Undo.** The add is one change. An add has no Undo in the log today, for any thing; Drop is the way back, and its Undo brings the thing back with its modifiers.
- **The GM's homebrew** keeps the modifiers and qualities. Each thing added from it has them. "Copy a list item" fills them in.
- **Out of scope:** effects on a condition written in Alter condition; a setting's condition that changes weight or value (a later change of the pack format); a price for a modifier; the creation shop's weight sum, which does not count the modifiers of a homebrew item; a change to a thing's modifiers from the GM's Edit.
- **Part A** is the data, the migration and the figures. **Part B** is the form and the pop-up.

### The migrations

| # | Holds | Row |
|---|---|---|
| KM1 | A line's conditions, two commands | PKT1 |
| KM2 | A dead character's things and coin go to the stash, inside `character.die`; Divide leaves out the dead. After #1828 | PKT2 |
| KM3 | No take from, and no read of, a Down or dead character's purse by other players; the GM's `purse.give`; the read of one row of a thing's own table | PKT2, PKT5, PKT8 |
| KM4 | The load's twin counts coin in slot mode and the score of `scoreLimit`. A change of a purse or of that score records the load's word again | PKT11 |
| 20261230 / 000150 | A made thing's modifiers become its conditions; their weight counts in the load's twin | PKT13 |

None drops, renames or deletes data. KM3 takes a right away; it removes no row. A new table has row-level security, is in the sandbox-copy lists, and is on the account-deletion path. A new logged command is in `logged_commands`, with its Undo and its permission cases. 

## Testing Decisions

A good test does what a person does and reads what a person reads. It does not test how a part is made. Its purpose is written first, in one plain sentence.

**Seams** (Claude's proposal, question 6; the two the new Scene and the Player tab use):
1. **Commands and reads, through the shared scenarios** (`src/testing/scenarios/`), on the stand-in and on the real database. Everything stored, allowed or hidden is tested here.
2. **The whole Pack tab,** drawn from one invented test pack, with the stand-in behind it. No test for a single tile. Prior art: `src/app/packTabStore.test.tsx`, `src/app/gmViewPack.test.tsx`.

The pack checker has its own tests, as each format change does. Layout checks open the app's screen, not the gallery.

- **Leaks first.** Another player reads the purse of a character who is well, Down and dead, by the app and by a direct call, and gets nothing. The log line of a death names no amount. An unidentified thing keeps its face in the stash after a death, in Divide and in Load.
- **Permissions:** for each new or changed command, the owner, another player, the GM and an outsider; a draft, a Down, a dead and an archived character.
- **Conditions:** mark, end and Undo of each; the same one twice; `next`; a custom one; one of a stack of twenty, all twenty, and the way back into the stack; through give, move, take, divide and death; an option switched off; `effects` alone and added up; `halfDamage` on an odd number; at `minDamage`.
- **Death:** a full pack with a container in a container, a lit light, a thing that waits, coin of each kind; an empty pack; Undo at once; Undo after one thing and some coin were taken; Undo after a Divide; a death while another player has the stash open.
- **Hands:** each row of the table in PKT5; a shield; a lit torch; a thing the class may not hold; a pack already past two hands.
- **Places:** a container with exactly enough room, and one too little; the wrong kind; a stack that fits only in part; seven places.
- **Rules in order get a pair of cases** where the wrong order gives another answer: where an added thing goes (each line of the table in PKT10 against the next), and what is replaced in hand.
- **Purse:** nothing typed; one more than there is; two coins at once, one of them too much; 0 and 999,999,999; three and four coins; a setting with one coin; no `metal`; the GM's three buttons.
- **Stash:** four quick taps on a stack of four take four, with one Undo; the last thing taken by two players at the same time (one gets it, the other reads why); a container taken with all in it; coin that does not divide; 2 and 8 characters; a character who dies while Divide is open.
- **Add item:** twenty quick taps are 20 things, few changes and one name in the note; − back to none; − never under what was there before; a bundle; nothing found.
- **Draw:** a deck and a table with a die; another player, and a holder who does not know the true name, get nothing by a direct call; a `treasure.itemFound` table gives a player nothing; a row with a part for the GM; 100 rows.
- **Coin in slots:** 0, 1, 99, 100, 101 and 999,999 coins; no `coinsPerSlot`; two bands. **The score:** each side of a `min`, below the lowest, a negative `add`; the app and the database give the same band.
- **Load:** 0; exactly at a limit, and one over; past the last band; none, one, two and three things that change the limit; coin and slot; a load that is not tracked; a bag that weighs by how full it is; the rows add up to the load.
- **Layout:** 1440, 1180, 1024, 820 and 375 px, light and dark, with pictures; long names, 0 and 999; an empty pack and one with forty things; larger text; targets of 44 px; no sideways scroll; text contrast, the red alert and the combat figure too; axe clean. On a phone the first thing shows without a scroll. The keyboard does not cover the Purse's buttons at 1024 × 768. WebKit runs on GitHub.

## Out of Scope

- **Dropped** (Francis, 23:12 UTC: "Drop 4"): the rule that counts things in place of weight (10c, G-67), with its strength variant. `docs/11-modelling-gaps.md` says so.
- Armour mode, and the built slot rule with two bands, in the new look.
- A change to a custom item after it is made. The sitting named it (pkb-30), but no drawing shows the button. Until then: drop it and make it again.
- Treasure at a place, and the GM's sends (the Scene).
- Hirelings' and animals' packs.
- Prices, selling, the party fund and Split Loot.
- The full sheet's page and creation, apart from the pop-ups they share.
- The GM's correction of a line of party experience (its own session).

## Further Notes

### The tickets

| Row | Tickets |
|---|---|
| PKT1 | #1869 (KM1) |
| PKT2 | #1870 (KM2), #1871 (KM3) |
| PKT3 | #1868 |
| PKT4 | #1873, #1874 |
| PKT5 | #1875, #1876 (in hand), #1886 (Draw), #1871 (Draw's read) |
| PKT6 | #1877, #1878 (the figures) |
| PKT7 | #1879 |
| PKT8 | #1880, #1871 (the GM's give) |
| PKT9 | #1881, #1882 (Divide) |
| PKT10 | #1883, #1884 (Custom item) |
| PKT11 | #1084, #1872 (KM4), #1885 |
| PKT12 | #1887 |
| PKT13 | #2229 |
| Pack work | #1888, #1889 |

### Order and go-live
1. The new Scene is on `main` first. Then #1825 and #1828 of the Player tab. The integration branch `pack-tab` starts from the tip of `player-tab` while the Player tab is not on `main`, because it uses that loop's pop-up and pinned rows; after that, from `main`.
2. #1084, PKT3 and the migrations have no screen and come first. KM2 comes after #1828.
3. PKT4 comes before the other screens. PKT5 follows it. PKT6 and PKT7 follow PKT5. PKT8 comes before PKT9, which uses its boxes. PKT10 and PKT11 follow PKT4. PKT12 is last. Tickets that change `src/app/PackScreen.tsx` or the pop-up do not run at the same time.
4. This loop and the Player tab share the pop-up of a thing: whichever ticket comes first (PLT3 or PKT5) builds it, and the other adds to it.
5. The Pack tab does not go live before the Player tab's left side: At hand leaves here, and the pinned things show there.
6. **Pack work** (private packs, by the Pack Creator, after PKT3): each coin's `metal`; conditions for things with `effects`, `next` and `stopsWorking`. Without it the tab works: the coin icons are plain, and a condition shows its words and changes no figure.
7. The release note says: your pinned things are on the Player tab; coin you add counts at once; when a character dies, the party gets the things.

### Questions for sitting B
1. **Does the plus in the Party Stash take the whole stack, or one?** RULED (Francis on a card, 2026-12-22 23:00 UTC): "One at a time" (pkb-31). A tap on the row takes any number.
2. **Is 100-P26 right (a thing with a button of its own)?** APPROVED (Francis on a card, 2026-12-22 23:03 UTC; pkb-32), as drawn.
3. **Is 100-P27 right (a bag's own pop-up, with Empty)?** APPROVED (Francis on a card, 2026-12-22 23:04 UTC; pkb-33), as drawn.
4. **Is 100-P29 right (the Load tile past the limit)?** APPROVED (Francis on a card, 2026-12-22 23:07 UTC; pkb-34), as drawn.
5. **May the parts of 10c and 10d that were not redrawn wait?** ANSWERED (Francis, 2026-12-22 23:12 UTC): "Drop 4 / 1 is a condition / 2 causes a condition / 3 lets draw this now, [...] / 5 is drawn / 6 figure out the rule I think is 100/slot / 7 keep". (pkb-35 to pkb-41, in that order; the example he named is left out, hard rule 2). The numbers: 1 material, 2 what can go wrong, 3 Draw, 4 load by number of things, 5 a score that raises the limit, 6 coin in slots, 7 armour mode. Not named: 8, a change to a custom item. It waits.
6. **Is Draw right as drawn (100-P30 to P32)?** APPROVED for now (Francis, 2026-12-22 23:16 UTC): "Approve for now we’ll revisit when we encounter a draw item". Built as drawn; looked at again when a thing with Draw comes up in play.
7. **Are the two test seams right?** RULED (Francis on a card, 2026-12-22 23:16 UTC): "Yes, the same two" as for the Player tab.

### Readings (Claude's; built this way, and Francis can change each at sitting C)
- The readings in the rulings file all stand.
- The Down or dead exception ends for reading a purse too, not only for taking from it.
- Undo of a death brings back what is still in the stash, and names what is not.
- A light that is replaced in hand and goes to Loose stays lit. The player puts it out.
- Everything in hand counts for the two hands, also on the Player tab.
- An added thing that the class may not use goes to a bag or Loose, never on. A shield goes in hand when a hand is free.
- A dead character's coin goes to the Party Stash with the things.
- A minus on a bag that holds something opens the bag, and drops nothing.
- A condition on a stack asks how many, starting at one, and that part becomes a row of its own.
- Everyone who is not dead shares in Divide, also a character whose player is absent.
- Coin in slots rounds up, and counts as stowed.
- PKT13 (#2229): each line there that says "(reading)"; the limits of each effect; an armour class modifier counts on any thing worn or in hand; two value modifiers multiply, and count in a treasure's XP; a Small thing made heavier weighs what the modifier adds; an unidentified thing's modifiers count in no figure until all is told.
- What the stash showed of who put a thing in, and when, is in the log only.
- The GM's note on a thing given ("From the drowned shrine") goes with the old Add item.
