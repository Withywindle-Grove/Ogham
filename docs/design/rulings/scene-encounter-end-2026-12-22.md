---
status: absorbed
milestone: the Scene build (what follows an encounter's reaction on the new Scene)
absorbed-into: docs/specs/scene-build.md (SB7), 2026-12-22
supersedes: on the new Scene, until the combat loop, the pack's time that passes when an encounter ends (05, Outcomes, 2026-10-29) and fe-2 (docs/design/rulings/m6-engine-initiative-and-time-2026-11-05.md)
---

# After an encounter's reaction, on the new Scene (2026-12-22)

Francis ruled this at 17:00 UTC, on pictures and a card. The rules read before it, the flow and the drawing script: the private notes repository, `scratch/scene-build/after-the-reaction/`. The frames: page 97, 97-G81 to G83, and on the phone 97-H36 and 97-H37. How it works: `docs/specs/scene-build.md`, SB7.

## Rulings

- **atr-1** (17:00) Where the book icon goes: "top right, next to the X as standard". It is the rule for the whole app (`docs/06-screens-and-design.md`, Components, Rule book). On the encounter panel it opens the encounter rules.
- **atr-2** (17:00, card) How the turn that an encounter takes is counted: "A: you, with Next turn". The app adds no time when an encounter ends, and offers none.

What he had said before, and this follows: players say what they do aloud, and the app asks them nothing (pts-1); what the app models, it logs (pts-3); both in `scene-dungeon-movement-2026-12-22.md`.

## Not ruled

He was told four readings and has not answered. They stand in the spec, "Readings on encounters", with Claude's own. A reading is not a ruling: Francis can change each at sitting C.

## What this replaces, on the new Scene

| Before | Now |
|---|---|
| 29 October (05, Outcomes): the encounter ends and "the pack's time passes" | The GM taps Next turn or Advance time (atr-2) |
| fe-2: a fight adds one turn at its end | No turn is added; the GM taps Next turn or Advance time (atr-2). The combat loop looks at it again |
| 29 October: the buttons Fight · Talk · Avoid, each with its log line (never built) | None: said aloud (pts-1, pts-3), until the combat loop |
| es-3: the word "Encounter" opens the encounter rules | The book icon on the panel (atr-1) |

Docs updated with this file: `docs/specs/scene-build.md`, and notes in `05`, `06` and `07`.
