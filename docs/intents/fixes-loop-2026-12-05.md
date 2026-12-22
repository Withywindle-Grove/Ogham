# Intent: the fixes loop

Author: Francis · Date: 2026-12-05 · Status: done (pull request 671); accepted (his feedback of 5 Dec 2026 and his scope answers to the driver; compiled by the designer)

## Problem
Playing with the newest packs on 5 December, Francis hit ten things. Three are faults: a place page lists one being twice, some equipment shows no figures, and a pack's map did not show. Five are things on screen he wants changed. One is the app's speed. He wants the faults fixed first, the five visible changes ruled and drawn at one sitting, and the speed looked at whole, not patched.

## Outcome
A place page lists each being and each thing once, with the figures a GM needs. Loot says how to hand it out. The GM's screens stop saying what is obvious. An Area's knowledge is at hand at every place inside it, and its arrival place is easy to find in any list. An item's details read as words, never as machine ids.

## What Francis said (word for word; items 4, 6 and 7 are described without their packs' names)
1. "the new pack is not displaying the map". Settled the same day: he had imported the pack's `.pack.json`, not its `.zip` ("json"), so its pictures were never stored; the pack was right. What is left is that nothing told him.
2. "performance is poor, there is a long load time between presses and action. we need to review the app and decide how to improve it". At the scope check: "Slow taps is its own loop and is a comprehensive review", "Before loop b".
3. "loot should have a button to give to players/party stash. right now you have to click the row which is ambiguos."
4. A place page lists a creature twice, once as its stat-line row and again as a "×1 … Same stat line as …" row; a GM-only sentence also shows twice.
5. "Remove "only you see this" it's obvious." Asked which of three: "A" (the words go everywhere; the crossed eye stays as the mark).
6. Some equipment shows no figures (an invented example: a thrown flask of marsh-fire).
7. On another place, a GM-only sentence repeats before each of two people's rows; an item shows as a stash row and again as "<item> ×12"; a creature shows as a GM-only sentence and again as "<creature> ×6" with its figures.
8. "knowledge of the area needs to be in each of it's locations"
9. "arrival locations should be numbered "0. Arrival""
10. "hide "part" and "replaces" capitalize slot "Hand" and category "Weapon"" (with a picture, not committed: an item's pop-up listing raw ids for Part and Replaces, and lower-case values for Slot and Category).

## Scope and order
These ten items are the whole loop; nothing older is folded in (his scope answers, as relayed by the driver).

1. **The faults first:** items 1, 4 with 7, and 6. Investigated by the driver, apart from the sitting.
2. **The visible items, through sitting A:** 3, 5, 8, 9 and 10, with the four questions the faults raised (a name printed twice, which words an item's row reads, one being listed twice, a pack imported without its pictures).
3. **Then the slow-taps review loop** (item 2): its own loop, a comprehensive review.
4. **Then loop B** (the encounter loop's second half: `docs/intents/encounter-loop-2026-12-05.md`, Later).

Added item (5 Dec, after sitting A): Basic-only classes hidden from Advanced creation, a ticket in this loop (`docs/design/rulings/fixes-loop-basic-only-2026-12-05.md`).

## Parking lot (after this loop)
The older fixes list: the gap list's items 3, 6, 7, 71 and 59 (pp-19) and 8 and 77 (enc-9). They were named as "the fixes loop" on 5 December before this feedback; they now wait until this loop is done.

## Touches
05 (the room's GM layer, a find, Knowledge, importing a pack), 06 (Room GM layer, Hoard sheet, Detail row, Knowledge sheet, the entry's details, the Imported panel), 07 (an Area's arrival place; `part` and `replaces`; item categories; an item's `description` and `notes`; a place's people and contents), `docs/pack-checker.md`. Packs: the newest adventure and the setting it needs (private).

## Constraints
- Hard rule 5: removing a label changes nothing that is sent; hidden stays hidden by row-level security.
- Hard rule 2: no pack's names, text or numbers in anything committed; every example is invented.
- Hard rule 10: no confirm and no disabled button; a send keeps its toast and Undo.
- Mockups first: page 67 is approved before a spec is written. Phone layouts are Claude's to approve.
- One accent a screen: Move on keeps it on the place page.

## Out of scope
The speed review (its own loop). Playing an Area's arrival and the free trip back (loop B: G-251, G-254). Any change to what a player's device receives. The older fixes list.

## Open questions
⚑ A and ⚑ 1 to ⚑ 15 were ruled at sitting A on 5 December 2026 (the ruling file). Two small ones were not asked and are in `docs/10-open-questions.md`: 07's fallback line (fxl-8) and the arrival place's name for players (fxl-4).

## Links (filled in later)
Ruling: `docs/design/rulings/fixes-loop-a-2026-12-05.md` · Mockup: `docs/design/mockups/december/67-fixes-loop-sitting-a.html` · Spec: `docs/specs/fixes-loop.md` · Pull request: #654
