# Intent: the pack format for the new Scene (pack creator changes)

Author: Francis, compiled by Claude · Date: 2026-12-21 · Status: accepted (Francis approved the pack needs, 2026-12-21 17:30 UTC, and the whole wireframe, 20:52 UTC; "Intents now", 20:54 UTC)
Loop 1 of 3 in Francis's order of 21 Dec (21:00 UTC: "Pack format then scene build then pack updates"): (1) the pack format for the Scene, (2) the Scene build, (3) the pack updates.

## Francis's words

- 17:30 UTC: "We'll update the packs when usage resets. For now make sure it's clearly recorded in documentation and that the pack creator skill is updated." (Done: PR 1553, `scene-redesign-pack-2026-12-21.md`, gaps G-304 to G-312.)
- 20:17 UTC: three loops, the second being the pack creator changes.

## Problem

The new Scene shows the book's own words and acts on its rows, boxes and tables. Today's packs cannot say where those rows, boxes and tables sit in a place's book text. They hold no area or region Knowledge or Rules in the book's words, no countable encounter rule per level, no travel time per exploration mode, no NPC gear as items, no magic item split into rows, and no creature picture. Hoards can name several kinds in one line. The import also writes quotes and sources into the GM's own notes.

## Outcome

- 07 names a field for each of the nine changes in `scene-redesign-pack-2026-12-21.md` (G-304 to G-312), and for the player sitting's four additions: a hook's book words with its "may suit" line GM-only; a rumour table's roll line, modifier, reroll rule and true/false mark; a `rulesFor` mark on the adventuring chapter; a hook's giver (name, role, place).
- The pack checker checks each new field (`docs/pack-checker.md`), and the import carries each one to where the Scene reads it.
- The import stops writing a quote or source into a place's notes; the source goes to the foot of "From the book".
- The pack-creation skill and its roles build the new fields instead of listing them in the hand-back.

## Touches

- `docs/07-content-packs.md`, `docs/pack-checker.md`, `docs/11-modelling-gaps.md` (G-304 to G-312 closed), the pack checker, the import (`src/modules/expedition/placeFromPack.ts` and its neighbours), `.claude/skills/pack-creation/` and its roles.
- No screen: the Scene build (loop 2) draws these fields.

## Constraints

- Hard rule 2: examples and test fixtures are invented; nothing from a book. Never commit `packs/`.
- Hard rule 5: a hidden row, a magic item's true name, a rumour's true/false mark and the "may suit" line never reach a player.
- Old packs still pass the checker and still import: each new field is optional, and its absence is a warning where the Scene needs it.
- **Migrations (Home One).** If the import keeps a new field in its own column or table (for example area and region Knowledge and Rules, or the shown state of anchored rows), the spec lists the migration and it goes to Home One. The spec states which.
- **Order.** This loop comes first: it sets the field names that loop 2 reads and loop 3 builds. Mockup: none (data and logic only).

## Out of scope

- Rebuilding any pack, and cleaning the place notes already stored (loop 3).
- Any screen (loop 2).

## Open questions

- ⚑ G-308 (ways on with a time per exploration mode) is not yet checked against 07's routes (§3); the spec checks it.

## Links (filled in later)

Ruling: `docs/design/rulings/scene-redesign-pack-2026-12-21.md` (srp-1 to srp-11) · Mockup: none (data and logic only) · Spec: `docs/specs/pack-format-for-the-scene.md` (parent #1556) · Pull request: #1557
