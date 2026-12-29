---
status: absorbed
milestone: the Scene build (the first hole of page 97: what players do in a turn; dungeon movement)
absorbed-into: docs/specs/scene-build.md (SB5, SB8, SB10, SB14, SB16, SB17, SB20 to SB23, M10, M11), 2026-12-22
supersedes: parts of docs/design/rulings/dungeon-exploration-a-2026-12-10.md, for the new Scene only (the table below)
---

# What players do in a turn, and dungeon movement (2026-12-22)

Francis ruled this step by step, 13:36 to 16:26 UTC, on pictures and cards. His words and the pictures in their order: the private notes repository, `scratch/scene-build/players-turn/` (`FLOW.md`, `MOVEMENT.md`). The frames: page 97, 97-G60 to G69 and 97-P31 to P35. How each thing works: `docs/specs/scene-build.md`.

## Rulings

- **pts-1** (13:48) Players say their action aloud and the GM runs it. The app asks them nothing. "What do you do?" and "Player Actions" get no place in the new Scene.
- **pts-2** (13:51) The project has three phases, and we are in phase 1, full narrative play (`docs/01-product-brief.md`, Vision). The app rolls nothing and resolves nothing here.
- **pts-3** (13:53) What the app models, it logs. An action said aloud has no record. Logging has its own session later.
- **pts-4** (13:57) A player sees their own figures beside the rule. The book's text and layout are whole; the app only adds. No player's screen compares characters ("what i do not want is quarterbacking at the table").
- **pts-5** (14:02) The GM's d20 tile is named Rules. It opens a placeholder, Region (map icon; one sheet, tabs Knowledge and Rules) and Adventure (the rule reader with the party's figures, for the GM only).
- **pts-6** (14:05) The placeholder is the wizard hat with no word. The Region sheet has no title; its close button stands on the tabs' line.
- **pts-7** (14:08; one exception since 29 December, Notes: std-34, `design-standard-2026-12-27.md`) No title that repeats what was just tapped ("trust that the users know what they are looking at"). On the map: the levels are one button group, the eye is bare, the close button stands on the buttons' line, the key is a list beside the map.
- **pts-8** (14:18) A path and a stair are suggestions: a player to the caller, the caller to the GM. A path may enter the unrevealed part and stops at any door. Secret is a door state that the GM reveals. Travel and the map tile follow the way of moving.
- **pts-9** (14:30) A drag and a move request are queued; the move happens on Next turn, with the durations and the checks. The marker stops at the turn's distance; the warning past it goes. "Spiked" becomes "blocked". In a dungeon Travel opens the map.
- **pts-10** (14:34, "looks good") One plan a group; the GM's drag waits too; the accent to the turn's feet, grey past it and kept; Clear; Next turn on the map; one Undo; "put anywhere" stays at once; nothing is queued outside a dungeon.
- **pts-11** (14:44) "the players describe their intent (moving is only a suggestion) and the gm finishes the move." The app follows no corridor; the GM's map shows where the party would stop. The button reads "Suggest to Caller".
- **pts-12** (14:47) Suggestions are optional. The GM sees one and drags the marker to form a new line; a suggestion never becomes the plan. A split party moves on Next turn, each group by its plan.
- **pts-13** (14:52) The GM's map closes after Next turn.
- **pts-14** (14:52) "i dont need the toast - we can undo from log or roll back time."
- **pts-15** (14:55) Players read a dungeon room's name on arrival (SB14 as it was).
- **pts-16** (15:06) "Forcing/breaking should permanently alter the door so it can't be closed other than by blocking it." A sixth state: broken.
- **pts-17** (15:07) "Open can be locked only with a key."
- **pts-18** (15:08) "Secrets once revealed is an open door unless it explicitly says otherwise in the source."
- **pts-19** (15:08) A door is open when the source says nothing.
- **pts-20** (15:23) The stair choice is a small group at the stair that points at it.
- **pts-21** (15:25) Relocate party is the fast way out. The Leave the dungeon prompt has no place in the new Scene.
- **pts-22** (15:27) Showing the whole level shows no secret door, and no room that can be reached only through one. The GM shows those by hand.
- **pts-23** (15:41) An open door is a leaf with a swing arc, on both maps.
- **pts-24** (15:48) On the players' map a door is open (open or broken) or shut (locked, stuck, blocked). A secret door shows only after Reveal.
- **pts-25** (15:49) The GM shows a room with the eye on its row in the key, and the level with the eye at the top. The Reveal list goes.
- **pts-26** (15:59) A room gets its number on the players' map when the party has entered it.
- **pts-27** (16:11) Players' view and Familiar ground stand in the right column, under the key.
- **pts-28** (16:15) The GM's dungeon map is approved as 97-G60 draws it: both switches fixed at the foot of the right column, a long key scrolling above them.

- **Rule book** (16:26, on the trap's pop-up, for the whole app) "Just the book icon, no box or words. Make this our standard (display rules pop up) icon." The door pop-up's Doors button becomes that icon. The rule: `docs/06-screens-and-design.md`, Components, Rule book.

**On hold** (16:16): "Hold on wilderness and water for now we won't use them for several sessions". Point-to-point movement was not walked.

## Not ruled

Nine readings of Claude's were told to Francis, and he has not answered them. Eight more come from writing the spec. All stand, with the pictures that wait for his yes, in the spec: `docs/specs/scene-build.md`, "Readings on dungeon movement". A reading is not a ruling: Francis can change each at sitting C.

## What this replaces, on the new Scene

Today's Scene keeps its built parts until the new one goes live.

| Before | Now |
|---|---|
| dxa-6, P-2: the marker walks at once; a warning past the turn's feet (82-2 W) | A plan; Next turn moves; the marker stops (pts-9, pts-10) |
| dxa-7, 82-8: four door states, four actions with their chances | Six states, the state first, then what fits it (pts-9, pts-16 to pts-19) |
| dxa-12, dxa-15 item 6, 82-10: only the caller drags, past a closed door; the GM taps Move | Every player may suggest; a line stops at a door; the GM drags (pts-8, pts-12) |
| dxa-13, 82-3, 82-11: "What do you do?", Player Actions | No place (pts-1) |
| dxa-22's map half, 82-2 K, 82-4: the Key pop-up, the Reveal list | The key beside the map, with eyes (pts-7, pts-25) |
| P-6, 82-5: "Take the stairs?" | The group at the stair (pts-20) |
| P-9, 82-6: no number on the players' map | The number of an entered room (pts-26) |
| DG17 to DG19: Leave the dungeon, its escape rolls | Relocate party; the rule as words (pts-21) |

Docs to update: `docs/specs/scene-build.md` (done with this file); 03, 04, 05 and 06 by each ticket for its part, because they say what is built; 07 and 11 (the pack's marks, done as "not built yet").
