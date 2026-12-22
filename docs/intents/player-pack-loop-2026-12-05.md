# Intent: player tab and pack tab loop

Author: Francis · Date: 2026-12-05 · Status: done (pull request 651); accepted (from the grill-me scope sitting with the driver, 5 Dec 2026; compiled by the designer)

## Problem
The rebuilt setting, its supplement and the adventures carry rules for the Player tab and the Pack tab that the app does not read yet, and one of them leaks. An item that starts unidentified sends its value to players' devices. Conditions whose option is off are still offered. A torch or a flask of oil is refused as a weapon. An energy blade does not follow its ordinary twin's rules. Two weapons with no damage figure show a damage die. A class's armour class by level is not read, a table named in a spell's notes draws nothing, and link marks in an item's notes show raw. A class weapon rule can let a weapon in but never bar one, an option cannot let a class wear an armour its list forbids, and minor spells given to extra classes stay words. The kindred's and class's bonuses are not counted on the sheet, a save tile cannot say a long condition short, a light has no words for its rule, a condition's length is not read or counted down, and nothing ends the oldest effect when a cap is passed.

## Outcome
What players' devices receive is only what they may see. The Player tab and the Pack tab follow the setting's own rules for gear, armour class, spells, conditions and bonuses, so the table stops checking the book for them. Timed conditions count down and end on their own, and a capped effect ends the oldest without the GM keeping count.

## What Francis said (word for word)
- Start: "Let's plan the loop for the player and pack tabs".
- One loop or two (player tab, pack tab): "One loop".
- Magic: 28 and 72 in, 39 and 48 to the parking lot: "Yes".
- 40, a form that changes the sheet: "Parking lot 40".
- 46, a condition's length read and counted down: "In".
- 47, a cap on effects at once, the oldest ending: "In".
- 54, a condition's short word for a save tile and a light rule's words: "Both".
- 5, conditions whose option is off: "Q7 in".
- 34, the traits box and the kindred bonuses counted: "In".
- 37, 38, 41, 44, 45 wait for the phased plan after all packs are in (47 stays in): "Yes: these five wait for the phased plan".
- A small fixes loop after these two (3, 6, 7, 71, 59), and 2 into this loop: "And yes fixes loop".
- AC by level, parked here from the creation loop: "In".
- 42 and 43: "42-43 parking lot".
- 2, an unidentified item's value on players' devices, first in the order: "In".
- 12, 15, 18 and 26: "All in".
- 13 and 14 (format ruling first): "Both in".
- 16, 17, 19, 21, 22 to a later gear loop; 20 to the Pack Creator: "Yes".
- The order (2; then 5, 12, 15, 18, AC by level, 72; then 26; then 13, 14, 28; then 34, 54, 46, 47): "Yes".
- One mockup page, four drawings, the rest approved from pictures of the real screen at sitting C: "Yes".
- The driver's summary of the scope: "scope is correct".

## Scope, in order
1. **Item 2.** An item that starts unidentified sends its `value` to the GM only, never to players' devices (hard rule 5; #596, 4 Dec item 1).
2. **Item 5.** A condition whose option is off is not offered in + Status, the status list or carried items (#596 items 27 and 27 wider).
   **Item 12.** Gear with a weapon block (a torch, oil, holy water) is not refused by a class's weapon list (#596 item 32).
   **Item 15.** An item with a `baseId` follows its base's weapon rules (#596, 4 Dec item 9).
   **Item 18.** A weapon with no damage figure shows none while variable damage is off (#596, 4 Dec item 7).
   **AC by level.** `progression[].armourClass` read by the armour class (G-61; #596 item 8).
   **Item 72.** A `tableRef` block in a spell's notes draws its table (#596, 4 Dec item 17; #596 item 8).
3. **Item 26.** Link marks in an item's plain notes draw as links, with the existing link part (#596 item 33); approved from a picture of the real screen.
4. **Item 13.** A class weapon rule can bar a weapon (#596, 4 Dec item 2; #596 item 8). **Item 14.** An option lets some classes wear an armour their list forbids (#596, 4 Dec item 6). **Item 28.** Minor spells known by level for extra classes, and a class with no spell list given them (#596 items 25, 30). Each has its format ruled first.
5. **Item 34.** The kindred's and class's traits on the sheet with their bonuses counted: armour class, XP, retainer loyalty, armour class or a save from a trait-list entry, bonus hit points by level (G-85, G-276, G-278). **Item 54.** A condition's short word for a save tile (G-222) and a light rule's words (G-223). **Item 46.** A condition's length read and counted down: turns, hours, days, rests, the caster's level, the spell's level (G-289; #596 items 16, 35, 36). **Item 47.** A cap on effects running at once, the oldest ending (G-270, ZS-F13), built on 46.

## Touches
05 (Player tab, statuses, gear and the equip check, magic), 06 (Traits section, Save row, Status ring and its sheet, the Light pop-up, Breakdown), 07 (`weaponRules`, `armourAllowed` by option, `spellcasting.known`, `saveBonus`, `lightTypes`, a condition's `duration`, the effects cap), 11 (G-61, G-85, G-222, G-223, G-270, G-276, G-278, G-289 and the parked rows), 08 (parking lot). A migration for item 2 (the builder's). Packs: the rebuilt setting, its supplement, the adventures (private).

## Constraints
Hard rules 2, 3, 5 (item 2 first), 7 and 10. Only the shapes ruled at sitting A are new format; everything else reads what 07 already holds.

## Out of scope (the parking lot)
- 39, three ways to cast (G-259), and 48, a spell and an item changing each other's figures (G-271): their own loops.
- 40, a form that changes the sheet (G-262): its own loop.
- 37, 38, 41, 44, 45 (G-260, G-261, ZS-F9, G-269, G-283): the phased plan after all packs are in.
- 42, XP fields unread (G-244, G-36, G-37): an XP loop. 43, the character file (G-245): its own loop.
- 16, 17, 19, 21, 22 (#596, 4 Dec items 10, 5, 8; G-275, G-279, G-280, G-246, G-264): a later gear loop.
- 20, setting items with no slot figure: the Pack Creator.
- After this loop: a small fixes loop for 3, 6, 7, 71, 59 (#596 items 3, 26, 1, 2; 4 Dec item 15).

## Open questions
See the ruling file's ⚑ and "Left open".

## Links (filled in later)
Ruling: `design/rulings/player-pack-loop-a-2026-12-05.md` · Mockup: `design/mockups/december/64-player-pack-loop-sitting-a.html` · Spec: — · Pull request: —
