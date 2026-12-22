---
status: written 2026-12-10 from Francis's `/to-spec` in the sitting's thread (the fourth of four, pt-2; no interview: everything below was ruled at sitting A, pt-1 to pt-54, and drawn on page 85). Parts checked against the code on the branch's base (`main` at 6a909fc) and the packs on Francis's PC. The test seams are agreed and sitting B is ruled (Further Notes); the spec is final
loop: the Pack tab, loop 10d of four (pt-2): item condition. Before it 10a the tab, lists and rules; 10b make, give, reveal, divide and the purse; 10c encumbrance in detail
parent: #1014
rulings: docs/design/rulings/pack-tab-a-2026-12-10.md (pt-2, pt-12, pt-28, pt-53). Read with them: the zine gaps ruling of 2026-11-01 (G-51 materials, G-52 damaged items, `design/rulings/m5b-zine-gaps-2026-11-01.md`), ZS-T10 (materials, longer), ZS-F6 (a weapon's failure by hand until the app rolls dice, G-264), it-1 (an item's own table, G-144, `design/rulings/m5b-item-tables-2026-11-04.md`), the status rulings (who adds and removes a status, 03), mt-37 (the plain ✕)
intents: docs/intents/pack-tab-2026-12-10.md
tickets: IC-1 #1040, IC-2 #1041, IC-3 #1042, IC-4 #1043, IC-5 #1044 (filed 2026-12-10 after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). Home One: MG-1, EN-1, IC-1.
mockups: december/85-pack-tab-sitting-a.html (page 85), approved 2026-12-10 (pt-53): 85-I1, 85-I2, with the picks of 85-J (J2) and 85-K (K1). The PC does not differ from the tablet; the phone keeps the sheets one column wide (06, 375 px rules)
when: written now; builds after spec 10a's tickets on its integration branch (this loop reads 10a's item sheet); the material's weight reads spec 10c's load
migrations: one (Home One): an inventory line's conditions and material, their commands' log rows, and the load twin's material weight
replaced-in-part: 2026-12-22, by `docs/specs/pack-tab.md` (PKT1, PKT3, PKT6). Conditions are not built from this file; "Mark condition" is now "Alter condition". What stays here, and needs a drawing before its screen part: a thing's material, "What can go wrong", Draw, breaking on use
---

# Spec: the Pack tab, item condition (loop 10d)

**App-wide rules (`redraw-17-dec`).** Page 85 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: the way-back buttons, Mark condition and Draw are one group with icons. At hand's row actions are 110 px wide now (09 `la-1130-icon-left`): the condition line on those rows must fit beside them at 375 px.

Today an item has no state of its own. A pack may carry conditions that apply to an item (07 `conditions[].appliesTo: "item"`, G-52; the zine pack has two, Bent Weapons and Broken Weapons, with their penalties, repairs and the step to destruction as words), materials (07 `rulesSets[].materials`, G-51; the zine pack has six, with armour, damage and weight changes and a bend or break on a natural 1), and an item's own roll table (07 `refs.tableId`, G-144). The app reads none of these: the conditions are offered only to characters (`readCondition`, `src/modules/expedition/statusPlay.ts`), the materials and `materialId` are read by nothing, and an item's table is not offered from the item. A firearm's misfire is a quality's words (G-264, by hand, ZS-F6). Nothing carries a chance to break on use yet (G-35). The app never rolls dice: a roll is tapped or typed (`TableRoll` and `TableRollPopUp`, `src/app/EncounterTables.tsx`).

Every example is invented (hard rule 2): Wenna Rook; a fen pistol of cold iron, damp; a marsh spear, bent; a bag of odd things with its own table.

## Problem Statement

A weapon bends, a pistol gets damp, a spear breaks, and the app cannot say so. The player writes it on paper or forgets it, and the GM must remember the penalty and the way back. A weapon made of bronze or cold iron reads as any other: its armour, damage and weight changes are in the book, not on the sheet. A thing with its own table (a bag of odd things, a deck of cards) has no way to draw from it where the thing is. The rule for a state is in the book, not one tap away.

## Solution

**The item's sheet** (pt-12, pt-28; 85-I1) gains its condition, in the book format of spec 10a's item sheet:

- **Condition chips** under the name: one chip a condition on the item ("⚠ Damp ›", "Bent ›"), each a tap to the condition's full rule (85-I2). A chip with a warning tone when the pack's condition stops the item working (Broken).
- **Material** as a row ("Material · Cold iron ·"): its changes are said beside the figures they change, and the dot is a tap to the material's words.
- **What can go wrong** as a row in the pack's words: "Misfires on 1–2; while damp on 1–4. A misfire leaves it fouled until cleaned." (G-264), "On a natural 1: bends" from the material (G-51), "May break: 1 in 6 each use" (G-35).
- **The buttons**: one way back for each condition on it, named by the pack ("Clean it", else **Repaired**), each ending that condition with Undo; **Mark condition** (a sheet of the conditions that apply to items, and a typed name and words, B5); **Draw** when the item has its own table (G-144).

**The condition's rule** (pt-28; 85-I2). A read-only pop-up, a plain ✕: the condition's name in red, "On · Fen pistol", then its words word for word in the book format, each lead-in ("Penalties:", "Repairs:", "Breakage:") as a sub-heading, and the source at the foot.

**Draw** (G-144). Opens the item's table with the built tapped-table pop-up: the player rolls at the table and taps the row (the app never rolls); the row's words show and nothing is stored; the GM plays out the result in the story (B6, ruled).

**Breaking on use** (G-35). After Use on an item that may break, the toast says so and offers **Mark broken** beside Undo (B7, ruled); the player rolls at the table first.

## User Stories

1. As a player, I want to mark my pistol damp, so that the table remembers it.
2. As a player, I want to mark my spear bent, so that I remember its penalty.
3. As a player, I want to mark my sword broken, so that I do not count on it.
4. As a GM, I want to mark a player's weapon bent, so that the state follows a fumble I narrate.
5. As a player, I want the conditions on an item as chips under its name, so that I see them at once.
6. As a player, I want a chip to open the condition's full rule, so that I can read what it does without the book.
7. As a player, I want the rule word for word in the book format, so that it reads as the book.
8. As a player, I want the rule's lead-ins as sub-headings, so that I find the repair or the penalty fast.
9. As a player, I want the source at the foot of the rule, so that I can find it in the book.
10. As a player, I want the rule pop-up read only with a plain ✕, so that it closes in one tap.
11. As a player, I want a broken thing's chip in a warning tone, so that I see it does not work.
12. As a player, I want a button to clean my damp pistol, so that the state ends when I clean it.
13. As a player, I want a Repaired button, so that the state ends when the smith is done.
14. As a player, I want the way back named as the book names it, so that the words are my game's.
15. As a player, I want Undo after marking or ending a condition, so that a slip costs nothing.
16. As a player, I want a bent weapon that bends again to become broken, so that the rule's step to destruction is kept (as the pack says).
17. As a player, I want the condition on the item's row in my pack, so that I see it without opening the sheet.
18. As a player, I want the condition beside the weapon on my attack sheet, so that I apply its penalty when I attack.
19. As a player, I want the penalty in words beside my attack figure, so that I do not need the book (B2: the figure changes, and its breakdown names the condition).
20. As a player, I want a condition to stay with the item when I give it away, so that a broken sword stays broken.
21. As a player, I want a condition to stay with the item in the stash, so that a bent spear stays bent.
22. As a player, I want the item's material on its sheet, so that I know it is cold iron.
23. As a player, I want the material's words a tap away, so that I know what it does.
24. As a player, I want the material's armour, attack and damage changes in my figures, so that the sheet is right (B3).
25. As a player, I want the material's weight change in my load, so that a light metal weighs less (B3).
26. As a player, I want armour of a light metal to count as light armour, so that my movement follows the book (B3).
27. As a GM, I want to set an item's material, so that a found blade is the metal the adventure says (B4: the GM only, from the item's sheet).
28. As a player, I want "On a natural 1: bends" on a bronze weapon, so that I know to mark it when I roll a 1.
29. As a player with a firearm, I want its misfire range on its sheet, so that I know when it fails.
30. As a player with a firearm, I want the misfire range while damp too, so that I know the worse range.
31. As a player with a thing that may break on use, I want the chance on its sheet, so that I know the risk.
32. As a player, I want the toast after Use to offer Mark broken, so that I record a break in one tap (B7).
33. As a player with a thing that has its own table, I want Draw, so that I draw from it where the thing is.
34. As a player, I want Draw to show the table and let me tap the row I rolled, so that I roll my own dice.
35. As a player, I want the drawn row's words shown, so that I know what came out (B6: shown, not stored).
36. As a GM, I want to see every condition on every item, so that I run the table fairly.
37. As another player, I want to see a friend's item's condition only where I see the item, so that nothing hidden shows.
38. As a GM, I want a hidden magic item's conditions to show like any thing's, so that a bent magic sword is still bent.
39. As a player, I want Mark condition to list only the conditions that apply to items, so that I do not see poisoned or tired.
40. As a player, I want a condition from an option that is off not to be offered, so that only my game's rules show.
41. As a player whose item has a condition from an option now off, I want it kept and shown, so that nothing is lost.
42. As a player, I want to type a condition the pack does not have, so that a damp bowstring can be noted (B5).
43. As a GM, I want the log to show who marked and ended each condition, so that I can check later.
44. As a player on a phone, I want the chips to wrap at 375 px, so that the sheet fits.
45. As a player on a phone, I want the rule pop-up one column wide, so that it reads.
46. As a player in dark mode, I want the chips and the warning tone to read in dark, so that the screen works at night.
47. As a player, I want every chip and button at least 44 px, so that I can tap them on a tablet.
48. As a player with a 45-letter condition name, I want its chip to wrap, so that nothing is cut off.
49. As a player with three conditions on one item, I want all three chips, so that none hides.
50. As a player with no conditions on an item, I want no empty chip row, so that the sheet stays calm.

## Implementation Decisions

### The readers (pure; seam A; none: data and logic only)

- **Item conditions.** One reader gives the setting's conditions whose `appliesTo` is `"item"`, read as `readCondition` reads a character's (`src/modules/expedition/statusPlay.ts`), with an option that is off kept for a condition already on (pp-4). `conditionsOf`'s character list leaves them out, as today.
- **A condition's rule in the book format.** Its `notes` through the built rule-text reader (`readRuleText`, `src/modules/library/ruleText.ts`); a line that starts with a lead-in ("Repairs:") is a sub-heading and its words. Its readers: the rule pop-up (85-I2), the Attack sheet's note.
- **The way back.** A condition's optional `endsWith` (07, new: the button's words, "Clean it") names its button; none reads **Repaired**. An optional `next` (07, new: a condition id) is what marking it again makes it ("bent" marked on a bent thing makes it "broken"); the zine's words say so, pack pass 2 writes it.
- **A condition's numbers** (B2, ruled). An item condition's optional `effects: { attack?, damage?, ac?, halfDamage?, minDamage? }` (07, new; whole numbers, `halfDamage` rounds up, `minDamage` the least a hit does) change the item's figures while it is on, the same way a material's do (below), each named in the breakdown. Several conditions add up. Without `effects` the condition's words show beside the figure.
- **The material.** One reader gives a line's material from the setting's `materials` by the line's `materialId`, with its changes: `ac`, `attack`, `damage`, `weightFactor`, `carriesAs`, `forArmour` and `forWeapons`, `exempt`, `onNatural1`, `notes` (07, G-51, ZS-T10). A material that does not apply to the item (`exempt`, `forArmour: false` on armour) is shown with "does not apply" and changes nothing. `costFactor` is read and not used until the money loop.
- **The figures with a material** (B3, ruled: all but price). The weapon's attack and damage (`weaponFigures`, `src/modules/characters/play.ts`) and the armour's AC add the material's `attack`, `damage` and `ac`; damage keeps the material's minimum of 1 as its words say. `carriesAs` is the armour type the load reads in armour mode (`wornArmour`, `src/modules/inventory/encumbrance.ts`). `weightFactor` multiplies the line's weight in the load, rounded to a whole number (hard rule 8; `carriedLoad`, spec 10c's reader). Each figure's breakdown names the material ("Cold iron −1").
- **What can go wrong.** One line from the weapon's misfire quality and its rule (G-264, by hand: words only), the material's `onNatural1` ("On a natural 1: bends"), and the item's `breaksOnUse: { chance }` (07, G-35: "1 in 6"). No roll is made.
- **An item's own table** (G-144). The item's `refs.tableId` names a table of any attached pack; the built table reader reads it.

### The commands and the database (seams B and D)

- **The line's conditions and material** are stored on the inventory line (a list of condition ids, typed ones with their name and words; a material id), in one migration on Home One. They move with the line (Give, the stash, Take).
- **Commands**, each logged, each with Undo, each in `permissionCases`: `inventory.markCondition` (a condition id, or a typed name and words, B5; marking one whose `next` is set while it is on makes it the next), `inventory.endCondition` (the way back), `inventory.setMaterial` (the GM only, from the item's sheet, B4). Who may: the item's owner and the GM, as with a character's statuses (B1, ruled); `inventory.setMaterial` the GM only (B4). Their rows in `public.logged_commands` in the same migration.
- **The load twin** (`private.load_tiers`, `private.campaign_encumbrance`) reads the material's `weightFactor` as the app does, in the same migration (spec 10c's twin).
- **Hidden means hidden** (hard rule 5): a line's conditions and material are read where the line is read; a hidden magic item's conditions show to its holder as on any thing, and its material shows its seeming one until the GM tells it (spec 10b's eye rows; a hidden material is one more fact, `material`).

### The screens (seam B; page 85)

- **The item's sheet** (spec 10a's, `src/app/ItemSheet.tsx`) gains the chips, the material row, what can go wrong, the way-back buttons, Mark condition and Draw, as 85-I1 draws them.
- **The rule pop-up** (85-I2): a new read-only sheet with the book format's parts (the red name, `BookLine` sub-headings, the source); a pop-up opened from inside a sheet keeps its own form (`SheetScope.Provider value={false}`).
- **Mark condition**: a sheet of the item conditions as a list (J2 group when four or fewer), and the typed row: a name and words, its way back Repaired, no figure changed (B5, ruled).
- **Draw**: the built tapped-table pop-up (`TableRollPopUp`, `src/app/EncounterTables.tsx`) opened on the item's table.
- **The readers of a condition** (each prints it): the item's row (`src/app/ItemRow.tsx`, its line under the name: "Bent"), the item's sheet, the Attack sheet and At hand rows (`src/app/AtHandSheets.tsx`: the figures changed by the condition's `effects` and named in their breakdowns, B2; its words when it has none), the Player tab's At hand, the GM's view of a pack, the stash's rows (`StashScreen`), Give's sheet.
- **The readers of a material** (each prints it or a figure it changes): the item's sheet, the item's row line, the Attack sheet and the Player tab's weapon figures (`src/app/player/playerFigures.ts`, `src/app/player/PlayerVitals.tsx`), the full sheet's weapons and AC (`src/app/CharacterSheet.tsx`, `src/app/lineInPlay.ts`), the load and every reader spec 10c lists for it.

### The pack format (07; pack pass 2)

- 07 gains `conditions[].endsWith`, `conditions[].next` and `conditions[].effects` (the shape above) for item conditions, `breaksOnUse: { chance }` stays as ruled (G-35), and a material may be told as a hidden fact. Pack pass 2 writes the zine's `next` (bent to broken), `effects` (bent: −1 attack and damage, at least 1; broken: −1 attack, half damage) and `endsWith` where the book names one.
- G-52 and G-51 move to built when this loop merges; G-144 to built; G-35 to built for the words and Mark broken; G-264 stays by hand (ZS-F6).

### Not changed

- The app rolls no dice (a misfire, a natural 1 and a break are marked by hand). Repair as a town service with its cost: the money loop and the town loop. Making a thing of a material for a price: the money loop. Character statuses (`statusPlay.ts`) are untouched.

## Testing Decisions

- A good test checks what a player sees and what is stored, from the outside: the chips, the rule's words, the figures with a material, the load with a material, the log.
- **Seam A, the readers** (Vitest): item conditions read from an invented setting (and left out of the character list), the rule's lead-ins, `endsWith` and `next`, a material's changes on a weapon and on armour (exempt, not for armour, minimum damage 1), `weightFactor` rounding (0.5 of 15 is 8), what can go wrong's line. Prior art: `src/modules/expedition/statusPlay.test.ts`, `src/modules/characters/play.test.ts`, `src/modules/inventory/encumbrance.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the sheet as 85-I1, the rule pop-up as 85-I2, Mark condition, a way back with Undo, Draw opening the table, the condition on the Attack sheet and the row. Prior art: `src/app/attackSheet.test.tsx`, `src/app/encounterTables.test.tsx`, the item sheet's tests.
- **Seam C, the real browser** (WebKit layout suite): the sheet and the pop-up at 375 px, tablet and PC, light and dark, three chips, a 45-letter condition. Pictures beside 85-I1 and 85-I2 in each ticket's `pr-text.md`.
- **Seam D, the database** (Home One): the commands' permissions (owner, GM, another player), the log rows, Undo, the twin's material weight, a line's conditions read only where the line is.

## Out of Scope

- Rolling dice for a misfire, a natural 1 or a break (ZS-F6: by hand until the app rolls dice).
- Repair costs and services, materials' prices: the money loop and the town loop.
- An item's `weightFactor` of its own (G-246), one worn item of each kind (G-279), gear rules by class or race (G-275).
- Charges and item powers (built; the Magic tab's 9a).

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes, the four seams"): four existing seams: A the pure readers, B the drawn screens, C the real-browser layout suite, D the database (a line's conditions and material, their commands; Home One). No new seam.

**Sitting B** (ruled by Francis 2026-12-10, one card each; B2 corrected by him in words):

- **B1, who marks and ends a condition.** RULED by Francis 2026-12-10, 23:16 UTC (card "Owner and GM", the lean): the item's owner and the GM, as with a character's statuses (03).
- **B2, a condition's penalty.** RULED by Francis 2026-12-10, 23:19 UTC ("B2b", his correction of the card he tapped): the penalty changes the figure. Pack pass 2 writes each item condition's penalty as numbers (`effects`, below); the attack, damage and AC figures change while the condition is on, and their breakdowns name it ("Bent −1"). A condition with no `effects` keeps its words beside the figure.
- **B3, a material's numbers.** RULED by Francis 2026-12-10, 23:19 UTC (card "All but price", the lean): armour, attack, damage, weight and "counts as" armour apply now; price waits for the money loop.
- **B4, who sets a material.** RULED by Francis 2026-12-10, 23:20 UTC (card "GM, on the item's sheet", the lean): the GM, from the item's sheet ("Material"), with Undo; a player names it on the make form only as words.
- **B5, a typed condition.** RULED by Francis 2026-12-10, 23:21 UTC (card "Yes, name and words", the lean): yes, a name and words, as a typed status; it has Repaired as its way back.
- **B6, what Draw keeps.** RULED by Francis 2026-12-10, 23:22 UTC (card "Show it, don't store it", the lean): the drawn row shows and is not stored; the GM acts on it in the story.
- **B7, breaking on use.** RULED by Francis 2026-12-10, 23:23 UTC (card "Toast offers Mark broken", the lean): after Use, the toast offers Mark broken beside Undo, only on a thing that may break; the player marks it after rolling at the table.

**Order** (for `/to-tickets`): the database first (Home One: the line's fields, commands, log rows, the twin), then the readers (item conditions, rule text, way back, material, figures, what can go wrong), then the sheet's parts, the rule pop-up, Mark condition, Draw, then the readers of a condition and of a material. It waits for spec 10a's item sheet and spec 10c's load on the integration branch.

**Fragile.** A material changes figures on the sheet the day it is set; the breakdown must name it, or a player sees a number move without a reason. A condition's penalty changes the figure only once pack pass 2 writes its `effects` (B2); until then its words show.
