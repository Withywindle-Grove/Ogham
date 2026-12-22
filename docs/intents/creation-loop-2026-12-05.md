# Intent: character creation loop

Author: Francis · Date: 2026-12-05 · Status: done (pull request 615); accepted (from the grill-me scope sitting with the driver, 5 Dec 2026; compiled by the designer)

## Problem
The rebuilt setting and its supplement carry creation rules the app does not read yet. A setting option that lifts the kindreds' class and level limits leaves the supplement's kindreds limited; a supplement's classes and kindreds sit in lists of their own instead of the setting's; a supplement's changes to the setting's lists stay words; a class that offers a choice of two spell lists gets no class spells at all; a kit's notes show only in the rules browser; a plain class in the "class is the race" method is offered lists meant only for some kindreds; and a kindred's score changes can carry a score past the setting's range.

## Outcome
A player builds a character from the setting and its supplements as one set of rules: one list of classes, one of kindreds, the lifted limits applied to every kindred, the spell list picked where the spells are, the kit's notes where the kit is taken, and scores that never leave the setting's range, saying so when they are held.

## What Francis said (word for word)
- Order of work: a character creation loop first, "starting with a grill me session for what functionality is included and what goes to the parking lot".
- Creation only, or level-up too: "Level up comes after the reset" (the reset: 10 Dec, 11:00 UTC).
- Supplement classes and kindreds in the setting's pick lists, and a patch into another pack's list: "In".
- The race limits lifted by the setting option, supplement kindreds following it: "First priority including the human racial adjustment follow up rule". On #596 (4 Dec), of the follow-up option: "follow-up option only if first rule is "on" by default follow up is "on"".
- The spell list picked at creation: "In". Where it sits (A, top of the first spells step): "A".
- Kit notes on the Gear step, and a kit row field marking it the pack's own: "In". What the mark does (B, data only, the checker and reviewers read it): "B".
- A plain class offered kindred-only rolled lists in the "class is the race" method: "In".
- Scores held to the range after the kindred's changes at creation (AC by level to the player tab loop): "In". How the hold shows (A, the score stops at the limit and its "i" says the change was held): "A".
- A kindred at the classless starting level: "Parking lot".
- The shape for the lift and the follow-up (07's existing shapes, no new format): "Yes".
- A creation-only walk on the TEST bench before the spec: "No".
- One mockup page, three drawings, the rest approved from pictures of the real screen at sitting C: "A" (no option A was offered; the driver read it as yes and said so to him).
- The driver's summary of the scope: "Yes".

## Scope, in order
1. The setting option that lifts the kindreds' class and level limits, read by creation's class offer and the level cap; a supplement's kindreds following it through the cross-pack option key; the Human's optional abilities as a follow-up option shown only when the lift is on, and on by default when shown (G-94; #596 item 7).
2. A supplement's class, kindred and kindred class listed in the setting's own pick list of its kind (G-257, ZS-S4).
3. A patch into a list of another pack (G-258, ZS-T1).
4. The spell list picked at the top of the first spells step, changeable until the character is made, then fixed (G-142, a5-6; #596 item 22).
5. A kit's notes on the Gear step; a field on a kit's row marking it as the pack's own, read by the checker and reviewers only (#596 item 34).
6. A plain class in the "class is the race" method no longer offered kindred-only rolled lists (#596, 4 Dec comment, item 3).
7. Scores held to the setting's range after the kindred's changes; the score's "i" says the change was held.

## Touches
05 (Characters, creation), 06 (the first spells step, the Gear step's kit row, the scores strip and the score's pop-up), 07 (races, options, kits, the zine-rebuild format lines), 11 (G-94, G-142, G-257, G-258, G-263, G-50, G-61), 08 (parking lot). Packs: the rebuilt setting and its supplement (private).

## Constraints
Hard rules 2 (no game names or rules text in anything committed), 3, 5, 7 and 10. No new pack format: the existing shapes only. Creation only: nothing at level-up.

## Out of scope (the parking lot)
- Trait picks at later levels (G-263) and a patron's garb tiers at level-up (#596 item 24): a level-up loop after the 10 Dec reset.
- A kindred at the classless starting level (ZS-F16, G-50): its own loop.
- AC by level (`progression[].armourClass`, G-61): a player tab loop.
- A walk on the TEST bench before the spec (not wanted).

## Open questions
See the ruling file's "Left open".

## Links (filled in later)
Ruling: `design/rulings/creation-loop-a-2026-12-05.md` · Mockup: `design/mockups/december/63-creation-loop-sitting-a.html` · Spec: — · Pull request: —
