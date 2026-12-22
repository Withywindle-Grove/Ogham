# Intent: one carried load everywhere

Author: architecture pass 2 (loop step 7), from Francis's rulings · Date: 2026-12-02 · Status: done (pull request 408); accepted (arch2-1, arch2-2, arch2-6, Francis: "yes")

## Problem
"This carrier's load" is worked out in five screens and once more in the inventory module. Three of them leave out the worn armour and the Carrying treasure switch. In armour mode the Gear step summary and the starting-gear screen show a lighter load than the Pack tab and the database do. (Corrected by ca-7: armour is already counted; only the GM's switch is left out, and the load can differ either way.) A comment says three places read the module's sum; only travel does.

## Outcome
The inventory module answers "this carrier's load": which lines count, the armour worn and the Carrying treasure switch go inside it. Every screen counts it as the Pack tab does, and the database's own sum agrees.

**Visible, ruled (arch2-6):** in armour mode the Gear step summary and the starting-gear screen show the heavier load (corrected by ca-7: as the Pack tab shows it, heavier or lighter). No stored data changes.

## Touches
- `src/modules/inventory/encumbrance.ts` and `src/modules/inventory/packView.ts` (`actorLoad`, near line 247; latent gap, only travel calls it, in slot mode).
- `src/app/PackScreen.tsx` (~270), `src/app/CharacterOverview.tsx`, `src/app/useCarriedLoad.ts`, `src/app/travelView.ts`.
- The two screens that change: `src/app/Characters.tsx` (Gear step summary, near line 1147) and `src/app/StartingGear.tsx` (near line 355).
- The database's sum: `private.load_tier_words`, migration `20261104220500` (read, not changed).

## Constraints
- Build order (arch2-2): first of the three; no file in flight.
- Mockup: needed for the two screens that change (arch2-5): the Gear step summary and StartingGear in armour mode. The designer draws them before a builder starts.
- One ticket for the module; the two screens in the same ticket or a second one after their mockup.
- Hard rule 8 (integers); one test table for the load rule.

## Out of scope
- The words of the load tiers; the database function.
- Any other count (money, slots) that happens to look alike.

## Open questions
- none: arch2-6 is ruled.

## Links (filled in later)
Ruling: `docs/design/rulings/arch-pass-2-2026-12-02.md` (arch2-1, arch2-2, arch2-5, arch2-6) · Plan: — · Pull request: — · Status report: —
