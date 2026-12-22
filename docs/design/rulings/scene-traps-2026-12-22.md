---
status: absorbed
milestone: the Scene build (traps on the new Scene)
absorbed-into: docs/specs/scene-build.md (SB3, SB14, SB24, M12), 2026-12-22
supersedes: P-8 and frame 82-8's second pop-up (docs/design/rulings/dungeon-exploration-a-2026-12-10.md), for the new Scene only
---

# Traps on the new Scene (2026-12-22)

Francis ruled this 16:17 to 16:37 UTC, on pictures and cards. It follows scn-14 (03:47 UTC): "Springing traps is manual by gm, not automatic." The rules read before it, the flow and the drawing script: the private notes repository, `scratch/traps/`. The frames: page 97, 97-G70 to G75, 97-P36, and on the phone 97-H26 to H31 and 97-Q17. How each thing works: `docs/specs/scene-build.md`, SB24.

## Rulings

- **trp-1** (16:21) "Room traps vs treasure traps need to be distinguishable."
- **trp-2** (16:21) "Traps need three states - armed, disarmed, sprung (by default, once cannot be triggered again before being re-armed)."
- **trp-3** (16:24) "Don't show state on location tile, show it only on the pop up."
- **trp-4** (16:25) "Make armed glow red, disarmed glow green and sprung glow blue."
- **trp-5** (16:26) The trap's rules open from the open book icon alone. It is the rule for the whole app (`docs/06-screens-and-design.md`, Components, Rule book).
- **trp-6** (16:28, card) After Spring: "Pick who is caught, set the damage."
- **trp-7** (16:32) "Let's use the eye": players read a trap's words only when the GM opens its eye.
- **trp-8** (16:32) "I also want an alert tile on player top left of scene telling them what happened and what damage they took. Tap to dismiss."
- **trp-9** (16:35) The alert's words: "You fell for a trap! Be more careful.", then "X damage taken (plus status or effects if any, ex: Save vs poison, on fire for three turns, etc)".
- **trp-10** (16:36, card) "Approve both": the player's alert (97-P36) and "Who is caught?" (97-G75). The card's words: "I write all the trap rulings into the spec, and the builders can start on them."

## Not ruled

Claude's readings stand in the spec, "Readings on traps". A reading is not a ruling: Francis can change each at sitting C.

The other GM pictures (97-G70 to G74) are drawn from his words and his marks on earlier drawings. He had no separate card for them, so their screens wait for his yes.

## What this replaces, on the new Scene

Today's Scene keeps its trap card until the new one goes live.

| Before | Now |
|---|---|
| P-8, 82-8: a card opens on entering and asks Sprung / Not sprung | Nothing opens; a tap on the trap's name (scn-14, trp-2) |
| "Not sprung" | No tap: the trap stays armed (told to him 16:22) |
| A trap that was shown asks no more | The eye and the state are two things (trp-3, trp-7) |

Docs to update: `docs/specs/scene-build.md`, `07`, `10`, `11` and the notes in `05`, `06` and `docs/specs/dungeon-turn.md` (done with this file); 03 and 04, and the built words of 05 and 06, by each ticket for its part.
