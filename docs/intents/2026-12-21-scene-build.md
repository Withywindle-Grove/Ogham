# Intent: build the new Scene (GM, player, phone)

Author: Francis, compiled by Claude · Date: 2026-12-21 · Status: accepted (Francis approved the whole wireframe, 2026-12-21 20:52 UTC; "Intents now", 20:54 UTC)
Loop 2 of 3 in Francis's order of 21 Dec (21:00 UTC: "Pack format then scene build then pack updates"): (1) the pack format for the Scene, (2) the Scene build, (3) the pack updates.

## Francis's words

- After the game of 20 Dec he redrew the GM Scene and the player Scene, item by item, in one sitting on 21 Dec (GM items 1-113, player items P1-P62).
- 20:17 UTC: once the full wireframe is approved, three loops: the Scene build, the pack creator changes, the pack updates.
- 20:52 UTC: he approved the whole wireframe (GM, player and phone). 20:54 UTC: "Intents now".

## Problem

At the table the Scene asked too much reading and too many taps. The GM read a rewritten version of the book instead of the book. Encounters, light, weather, moving on and resting sat in different places with different patterns. Players had a long page with little to do on it, and no way to vote, suggest a move or follow their quests.

## Outcome

- The GM reads the book's own words on the place card and taps the book's rows, boxes and tables to act. The right column holds a few large tiles (Caller, Weather or Light, Encounter, map, marching order, Region, Move on) that open their own small tiles or sheets.
- An encounter runs from one tile through short sheets to one Resolve step (XP, then treasure). One Give sheet serves the whole app.
- Players see only what the GM has shown, vote, suggest a rest, a wait or a way on to the caller, and follow their hooks and rumours. The phone holds the same Scene in one column.

## Touches

- 05 (the Scene, encounters, rest, advance time, votes, quests, notifications), 06 (the Scene's layouts at tablet, upright, PC and phone; Components: tiles, sheets, the one Give sheet, the plain ✕), 03 (votes, suggestions, who sees what), 04 (shown state, votes, notifications, hooks and rumours heard).
- `src/app/SceneTime.tsx` and the Scene's other screens; `src/modules/expedition/` (exploration mode, darkness, roll back).
- Mockup of record: the artifact "Scene wireframe", version 1797886178-006c, approved 2026-12-21 20:52 UTC. The full write-up: grimoire-notes `scratch/scene-sitting/DESIGN.md` (branch `claude/project-thread-vlf6pm`, notes PR 184). The spec copies its pictures into `docs/design/mockups/`.

## Constraints

- Hard rules 3 (every tap is a command with `can()`), 4 (Destroy and roll back are reversing events), 5 (row-level security hides every unshown row, picture and true/false mark), 7 (tokens only), 10 (undo over confirm; no disabled button).
- **Migrations (Home One).** Likely new stored state: what the GM has shown (book rows, magic item rows, pictures), votes, notifications and their put-away state, suggestions to the caller, hooks archived and rumours heard, the Region's Encounters and Resting switches. Removing travelling in darkness (S2-7) needs a check of stored values first. The spec lists each migration; each goes to Home One.
- **Order.** This loop starts after loop 1 (the pack format) is on `main`, so every piece reads the new fields (the anchored book text, Region Knowledge and Rules, encounter rules by level, ways on with times, stacks, NPC gear, magic item rows, pictures). **Going live** waits for the rebuilt packs (loop 3): the new Scene and the rebuilt packs go live together, so the app needs no fallback for an old pack (Francis, 2026-12-21 21:02 UTC). The Scene advance loop (`2026-12-20-arch-scene-advance.md`) also rewrites `SceneTime.tsx`: the Scene build's tickets on that file start after it merges.
- **Known build fixes from the phone audit** (true at all sizes): breadcrumb links 44 px tall; creature stat labels 4.37:1 in light mode; "Party here" 2.89:1 in light mode; the selected "Hooks · N" pill 2.96:1 in dark mode; the Move on tile's words use `--on-accent` in dark mode. The tile row "Roll for weather" must shrink before it wraps.

## Out of scope

- The pack format and the pack checker (loop 1). Rebuilding the packs and cleaning stored place notes (loop 3).
- Ad-hoc encounters ("Under construction" in the wireframe). The Messages button (hidden until Francis says).

## Open questions

- The write-up's "Readings stated, not confirmed" (sunrise side, P45 suggestions, hoard leftovers, several adventuring chapters) are confirmed at the spec.

## Links (filled in later)

Ruling: `docs/design/rulings/scene-redesign-pack-2026-12-21.md` (srp-1 to srp-11) and the notes write-up above · Mockup: "Scene wireframe" 1797886178-006c, copied to `docs/design/mockups/december/97-scene-wireframe.html` (pictures: `97-scene-sitting-a.html`) · Spec: `docs/specs/scene-build.md` · Pull request: #1583 (spec)
