# Intent: the level-up loop

Author: Francis · Date: 2026-12-08 · Status: accepted (from his planning talk with the coordinator, 8 Dec 2026; written down by the designer)

## Problem
At the table, levelling up goes wrong. Characters miss new abilities, stat changes and modifier changes. Players struggle to find the rules, which sit across sections and sources. The players have never levelled up in the app: this is what happens at tabletop sessions. In the app, nothing of the chain is built yet: 05 "XP and levels" describes Award XP, the XP waiting pot, the "▲ Ready to level" badge and the preview, but they are spec only (`src/core/urgent.ts` lists "Ready to level" as not built).

## Outcome
Levelling up is one designed process flow, from XP given to the sheet updated. The trigger is clear, the gate the setting puts on it is applied, and the player sees every change the new level brings (abilities, stats, modifiers, picks, spells) with its rule one tap away. Nothing is missed and no book is opened.

## What Francis said (word for word)
- "characters miss new abilities, stat and modifier changes, and struggle finding rules across sections and sources"
- "my players have never used the app to level up. this is experience from tabletop sessions. I want the level up functionality in the app to be a fully designed process flow: off the top of my head, level ups are triggered by gm providing experience to the party/players, party gaining experience via setting rules, but can be restricted (via a training requirement, or via downtime, or not restricted at all - exp threshold is met and leveling up is instantaneous). The flow has to be designed, then screens mocked up and packs checked for gaps, before build can start"
- "One hole is certain: a training requirement does not exist. - this is an optional rule in the [fae-woodland] source material and setting pack, and other settings may have similar mechanics." (the source's name replaced by its alias)
- "This flow is only for gaining a level."

## Scope (this loop)
1. **The triggers:** the GM gives XP to the party or to players; the party gains XP by the setting's rules.
2. **The gate on levelling:** a pack option with three kinds: none (the threshold is met and the level is gained at once), downtime, and training. Training is an optional rule in a setting pack; other settings may have a like rule, so the app reads it from the pack and does not hard-code one setting's rule.
3. **The level-up itself:** every change the level brings, shown and applied, each with its rule one tap away.
4. **Items earlier rulings put here:** trait picks at set later levels (G-263, cl-8); a patron's garb tiers at level-up (#596 item 24, cl-8); new cantrips at level-up (mg-3, mg-11; page 68 frames C1 to C3 and D4, approved); minors-only class picks from `known` (#688).

## Order
After the performance loop, the kindred abilities line, reader faults, and creation entry format with encounter B (Francis, 8 Dec: fifth in the order). The steps before any build: this intent; a paper dry run of the whole flow with Francis, beside a read-only check of the private packs for gaps; the design sitting's rulings; mockups; then the spec and tickets.

## Touches
05 (XP and levels; Downtime), 06 (Award XP, XP and level up, the level-up preview), 07 (`levelUp.when`; a training shape; `progression`, `traitLists[].atLevels`, `holyGarb`, `spellcasting.known` and `learnByLevel` at level-up), 08 (the level-up loop row), 11 (G-32 training to level up; G-263; G-250 fixed HP gains). Packs (private): what each grants by level, fields no part of the app reads, and the gates on levelling.

## Constraints
- Hard rule 2: invented examples only; a setting's own rules and numbers stay in its pack.
- Hard rules 3 and 4: an award and a level-up are commands with events; Undo is a reversing event.
- Rule 10: no confirm, never a disabled button.
- Mockups first: no screen is built without an approved mockup.
- No migration enters this loop while the performance loop holds its tickets.

## Out of scope
Losing a level (R2). A kindred at the classless starting level (its own loop, cl-8).

## Open questions
- ⚑ The three kinds of gate as one pack option, and what a training rule needs (cost, time, a trainer, a place) — G-32.
- ⚑ Which setting rules give XP besides the GM's award and the ones 05 already names.
- ⚑ What the player and the GM see between "Ready to level" and the level gained, under each gate.

## Links (filled in later)
Ruling: — · Mockup: — · Spec: — · Pull request: —
