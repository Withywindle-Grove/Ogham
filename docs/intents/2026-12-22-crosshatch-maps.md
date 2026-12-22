# Intent: maps the app draws (crosshatch)

Author: Francis, compiled by Claude · Date: 2026-12-22 · Status: accepted (every drawing approved 2026-12-22 20:18 to 20:28 UTC; he typed `/to-spec` after that)

## Francis's words

- 20:05 UTC: "on the topic of maps - by default i'd like to use the source map style, but if it's not present or not useable, i want maps the app generates in this "crosshatch" style". Nine example pictures came with it. They are other people's work and are not kept.
- 20:20 UTC, on a picture of the players' map: "No. keep the same solid background with the hatch contrasting the background".
- 20:21 UTC: "This batch approved, but i like the light background too. when do we use each one?"

## Problem

A dungeon level with no map file has no map in the app: no marker, no plan, no dark. A blurry picture, or one that does not fit the squares, is hard to use at the table. A picture with a printed secret shows it to the players.

## Outcome

- A level with no usable source map gets a map that the app draws. It has the same marker, plan, doors, eyes and dark as any other level.
- The GM does nothing to get it.
- Players find no trace of a hidden room on it.

## Touches

- 04 (a level's grid with no picture, the players' drawing), 05 (Levels), 06 (Components: the dungeon map; tokens), 07 (`vtt`), 11 (G-319).
- `src/modules/expedition/`, the dungeon map of the new Scene, the pack checker.
- Mockups: page `december/98-crosshatch-maps.html`. Rulings: `design/rulings/crosshatch-maps-2026-12-22.md`.

## Constraints

- Hard rules 1 (no AI service draws it), 2 (invented examples only; none of the nine pictures is copied), 5 (hidden means hidden), 7 (tokens only), 9 (no new dependency).
- One migration (Home One).
- After the dungeon map of the new Scene (#1790 to #1794).

## Out of scope

- A rock cover over a hidden room on a source map (#1816).
- A map editor, a control for the GM, today's Scene.
- Work on the private packs.
