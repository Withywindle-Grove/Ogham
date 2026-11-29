# Intent: map numbers on the places in town

Author: Francis (written by the design agent from his rulings) · Date: 2026-11-29 · Status: ruled (tsn-1 to tsn-6); in the spec `docs/specs/town-rest.md` (loop 5b, pieces A, C and D)

## Problem
The GM's ask card and the player's answer card name a shop without its map number: "At The Reed Market." Frames TW8g and TW4a draw the number. The GM and the players find a shop on the town's map by its number, so the card makes them search by name. At loop 5a's sitting C, Francis ruled "B" on C9: give the places in town their numbers.

## Outcome
A card names a pack's shop as the map does: "At 3. The Reed Market." A shop with no number reads by its plain name. A player can ask at a pack's shop.

## Touches
- Data and reads (04 Place): the players' town list (`scene_town`) also sends the map number (`packKey`) of each shown `place:` entry. A new migration; nothing dropped or renamed. Hidden places send nothing (tsn-6, hard rule 5).
- The player's Ask for… (05 Buying; TW4c, approved): it offers the town's shown pack shops beside the setting's shops, each by its numbered name. Today it lists `service:` keys only.
- The card's words: `townPlaceName` already takes a map number; give it the place's (tsn-1). The GM's ask card (TW8g) and the player's answer card (TW4a step 3) then read "At 3. The Reed Market." (tsn-2).
- The pack checker (07 §6): one error and two notes (tsn-5).
- Docs at the build: 05 (Buying), 06 (the "Buy request" row). 04 and 07 are written with the rulings.

## Constraints
- One home for the number: the pack location's `key`. No new pack field, no number stored in the town's list, no editor in the app (tsn-1, tsn-4).
- One helper for a numbered name, `keyedName` (p2p-3, tsn-2).
- An ask keeps the words it had when it was sent.
- Mockups: TW8g, TW4a and TW4c of `docs/design/mockups/december/19-the-town-whole.html`, approved; the words carry the stop from tsn-2. Nothing else visible is added.
- Examples invented; no private pack in the repo (hard rule 2).

## Out of scope
- A number for a place the GM made by hand, and a number for a setting's shop (tsn-3, tsn-4).
- The town's map and its pins: unchanged; they already match by `key` (pf-8).
- Asks already sent: not rewritten.

## Open questions
- None from the sitting. For the driver to size: whether offering pack shops in Ask for… is one ticket with the number or its own. The stock side already knows `place:` keys (sh-1; TC12's migrations).

## Links (filled in later)
Ruling: `docs/design/rulings/town-shop-numbers-2026-11-29.md` · Plan: — · Pull request: — · Status report: —
