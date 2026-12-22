# Intent: the magic loop

Author: Francis · Date: 2026-12-05 · Status: done (pull request 670); accepted (from the driver's scope talk with Francis, 5 Dec 2026; compiled by the designer)

## Problem
A caster picks cantrips at creation, and then they sit in the book: the Magic tab has no cantrip to cast and Prepare has none to choose. A level that gives more cantrips asks for none. A trait that grants a power shows it on the sheet but, as far as the pick step goes, not while the player is choosing. And an older way for a trait to change a class's spells is still in three private packs but read by nothing, so one supplement's cult spells reach no player.

## Outcome
After creation a caster's cantrips are on the Magic tab, ready the way the pack says: always ready, cast at will, or chosen each day in their own group in Prepare. When a level gives more, the level-up asks for them as creation does. A trait's powers can be read before it is picked.

## What Francis said (word for word)
- The loop: "Before the fixes loop. Tell driver to talk to me about it." (three magic gaps: cantrips G-49, patrons and cults G-62 and G-204, traits that grant a power G-213).
- Q1, what is wrong today: "Build cantrips, what do you mean by cult spell swap, recheck the app". The driver's recheck on `main`: patron swaps built; the old trait-entry `spells: { add, replace }` read nowhere; trait powers built on the sheet, the pick step not checked; cantrips partly built (creation picks them, nothing shows them after).
- Q2, cantrips in play (A always ready, B prepared each day in their own group, C the pack says which): "C".
- Q3, new cantrips at level-up (A level-up asks to pick them, as creation; B the sheet shows "1 cantrip to pick"; C out of this loop): "A".
- Q4, start the design now or wait: "A" (start now; only the build waits).

## Scope (this loop)
1. Cantrips after creation (G-49): the pack says, per class, whether its cantrips are always ready or prepared each day in their own group; the Magic tab and Prepare show them that way.
2. New cantrips at level-up: the level-up asks for them, as creation does, when the pack's known count rises.
3. Two checks: whether creation's trait pick step shows a picked entry's power (G-213); whether 07 still describes the old trait-entry spell form (G-62), and what to do with the packs that still use it.

## Order
After the three loops in flight (creation, encounter, player and pack); before the fixes loop. The design starts now (Q4); the build waits its turn.

## Touches
05 (Spells: Prepare, Cast, Level up), 06 (Magic section, the Magic tab, Prepare, Level-up preview, Trait pick step), 07 (`spellcasting.known`; trait entries' `spells`), 11 (G-49, G-62, G-213). Packs: the classes' `known` blocks, and the trait entries that still carry `spells: { add, replace }` (private).

## Constraints
- Hard rule 2: invented examples only; the cantrips' words come from the pack.
- Hard rules 3 and 4: a cast and a choice are commands with Undo.
- Rule 10: no confirm, no disabled button.
- Mockups first: page 68 before a spec.

## Out of scope
Patron spell swaps (built, G-204). Runes and other learned powers beyond what `known` already does (G-63, G-87). The level-up flow as a whole (a level-up loop is parked, cl-8).

## Open questions
See the ruling file's ⚑ 1 to ⚑ 7.

## Links (filled in later)
Ruling: `docs/design/rulings/magic-loop-a-2026-12-05.md` · Mockup: `docs/design/mockups/december/68-magic-loop-sitting-a.html` · Spec: `docs/specs/magic-loop.md` · Pull request: —
