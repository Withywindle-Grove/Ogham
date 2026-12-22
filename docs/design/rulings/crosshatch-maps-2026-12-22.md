---
status: absorbed
milestone: maps the app draws; a loop of its own after the Scene build's dungeon map (SB20 to SB23)
absorbed-into: docs/specs/crosshatch-maps.md (CM1 to CM6), 2026-12-22
supersedes: (none)
---

# Maps the app draws: crosshatch (2026-12-22)

Francis ruled this on pictures and cards, 20:05 to 20:28 UTC. The frames: `docs/design/mockups/december/98-crosshatch-maps.html`. The drawing tool, a throwaway: the private notes repository, `scratch/crosshatch-maps/`. His nine example pictures are other people's work: they are not kept, and nothing is copied from them.

## Rulings

- **chm-1** (20:05) "by default i'd like to use the source map style, but if it's not present or not useable, i want maps the app generates in this 'crosshatch' style".
- **chm-2** (20:18, card) The hatch is soft grey ink, not black.
- **chm-3** (20:20, on a picture) No torn paper edge on the players' map: "keep the same solid background with the hatch contrasting the background".
- **chm-4** (20:21) The players' map on the solid dark ground is approved, on a tablet and a phone: "This batch approved, but i like the light background too. when do we use each one?" The answer is reading 1.
- **chm-5** (20:25, card "The app and the pack") The app draws the level if the picture is missing, blurry or does not fit the squares, or if the pack marks it, for example for a printed secret. The GM has no control for it.
- **chm-6** (20:28, card) The map tile on the GM's Scene and on a player's Scene is approved.

## When the app draws a level

| The level has | The app shows |
|---|---|
| A picture that is sharp enough and fits the pack's squares, and no mark | The source map |
| A picture that is blurry or does not fit, or the pack's mark | The drawn map |
| No picture, and the pack's squares | The drawn map |
| A picture and no squares in the pack | The picture as a plain picture for the GM, as today |

## How it is drawn

- The app draws from the level's data alone, with no picture and no outside service (hard rule 1).
- **The hatch is one fixed field** over the whole level. A patch shows when it is near a floor that the viewer knows. A new room adds patches and moves none.
- **A hidden room leaves no trace** (hard rule 5). The players' map is drawn only from the floor they know, so the rock over a hidden room is the rock of everywhere else. The dots of an open end never stand at a way behind a secret door.
- **One rule for both kinds of map:** a square that was not sent to players looks like rock. No data names a square "hidden" or "blank", because that names the room.
- Doors, numbers, the marker, the plan, the key and the eyes are those of page 97. Only what lies under them changes.
- A cave keeps whole squares, so the marker, the light and the feet work as they do. Only its wall is drawn wavy.
- A pit, a well, water or a pillar is the GM's alone unless the pack says that players see it. A pit can be a trap.

## Readings (Claude's, Francis can overrule each)

1. **The ground.** Light theme: the GM's map is light; the players' map and Players' view are dark. Dark theme: both are dark. The tile follows. Told to him at 20:24 UTC.
2. **Sharp enough** means 40 picture points a square. This is a guess. A ticket tests it on real map files before it is built in.
3. The two floors on the GM's map (explored, not explored) differ more than in 97-G60: the first greys looked too much alike on the hatch.

## Not settled (technical, for the spec)

- How a player's device learns that a level is drawn. Today it darkens every square that was not sent; on a drawn map it must not. This may need a small migration.
- Players get a picture painted on the GM's device today. A drawn map in two themes needs two pictures, or a drawing on the player's own device.
- The pack's missing data: gap G-319 in `docs/11-modelling-gaps.md`.
- The colours become tokens (hard rule 7).

## Not drawn or not checked

Traps on a drawn map, a level too large to read at Fit, 1024 px, the PC, long names, WebKit, a real phone. No real map file was tried.
