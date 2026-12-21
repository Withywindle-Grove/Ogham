# Intent: update the packs for the new Scene

Author: Francis, compiled by Claude · Date: 2026-12-21 · Status: accepted ("We'll update the packs when usage resets", 2026-12-21 17:30 UTC; "Intents now", 20:54 UTC)
Loop 3 of 3 in Francis's order of 21 Dec (21:00 UTC: "Pack format then scene build then pack updates"): (1) the pack format for the Scene, (2) the Scene build, (3) the pack updates.

## Francis's words

- 17:30 UTC: "We'll update the packs when usage resets."
- 20:17 UTC: three loops, the third being the pack updates.
- The sitting (item 10, 03:44 UTC): the source citation moves to the foot of "From the book"; the imported quote is a duplicate, drop it.

## Problem

The packs in use were built before the new Scene. They hold none of the new fields, so the new place card would show the book's words with nothing to tap. Places already stored in campaigns hold quotes and sources in the GM's notes, which the new Scene keeps for the GM's own words only (srp-11).

## Outcome

- Each pack in use is rebuilt with the pack creator of loop 1, passes the checker with the new fields, and is imported again.
- The notes that the old import wrote (a quote or a source) are taken out of stored places; the GM's own words stay.
- The table plays its next session on the new Scene with rebuilt packs. The new Scene goes live with the rebuilt packs, not before (Francis, 2026-12-21 21:02 UTC).

## Touches

- The private packs (never committed; the Pack Creator's session, `.claude/skills/pack-creation/`). The coverage report and the pack review for each.
- A data migration for the stored notes, and the import's re-import path. `docs/11-modelling-gaps.md` where a pack still cannot hold something.

## Constraints

- **Order.** Starts after the Scene build (loop 2) is on `main`; the pack format (loop 1) is on `main` before it. The notes clean-up runs only after the import has stopped writing notes (loop 1), or it is refilled at the next import.
- **Migration (Home One).** The notes clean-up changes stored data. CLAUDE.md asks for Francis's explicit OK, with what it removes said in plain words: the spec says which notes it removes and how it tells a pack's text from the GM's own words; Francis confirms at the spec's sitting. Then TEST first, then his MAIN push.
- **Usage.** A rebuild is a large job; it starts when Francis's usage allows (his words above). One pack at a time; the first one's result goes to him before the next.
- Hard rule 2: nothing from a book enters Ogham. Hard rule 4: the clean-up is a recorded change, not a silent erase; the spec says how (a reversing event, or a named deletion exception ruled by the design agent).

## Out of scope

- The pack format, the checker and the import (loop 1). The Scene's screens (loop 2).
- New packs from new books.

## Open questions

- ⚑ Which packs are "in use" and their order: the spec lists them for Francis.

## Links (filled in later)

Ruling: `docs/design/rulings/scene-redesign-pack-2026-12-21.md` (srp-11, "What waits") · Mockup: none (data and logic only) · Spec: — · Pull request: —
