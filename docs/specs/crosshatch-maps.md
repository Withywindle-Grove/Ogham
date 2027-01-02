---
status: tickets filed; CM1 built (#1859, PR 1898); CM2's step 1 and CM4's walls and doors built (#1860, PR 1908); CM2's step 2, the picture, being built (#1861); the rest open (written 2026-12-22 by /to-spec, which Francis typed in the design's thread)
loop: maps the app draws (crosshatch), a loop of its own
rulings: docs/design/rulings/crosshatch-maps-2026-12-22.md (chm-1 to chm-6). Read with them: pts-7 to pts-35 (the dungeon map of the new Scene), dxa-10 (what a move clears)
intent: docs/intents/2026-12-22-crosshatch-maps.md
gaps: G-319 (docs/11-modelling-gaps.md)
mockups: december/98-crosshatch-maps.html, frames 98-1 to 98-5, approved 2026-12-22 (Francis); december/146-when-the-app-draws-a-map.html, 146-1 and 146-2, approved 2027-01-02 (Francis); 98-P1 and 98-P2, approved 2026-12-22 (Claude, phone). The sheet round the map is page 97's (97-G60, 97-P31, 97-H21, 97-Q14)
migrations: two, both CM3 (#1862, #1863), on Home One
order: after the new Scene's dungeon map (#1790 to #1794) and PR 1809 (#1785). CM1 and CM2 can start before them
parent: #1820
tickets: #1859 to #1867, sub-issues of #1820
---

# Spec: maps the app draws (crosshatch)

A dungeon level shows its source map. When there is no usable source map, the app draws the level itself: a heavy wall line, a thin grid on the floor, and patches of short strokes in the rock. Every example is invented (hard rule 2).

**In plain words, for Francis:**
1. The source map stays the default. The app draws a level only when the picture is missing, blurry or does not fit the squares, or when the pack marks it.
2. You do nothing to get a drawn map. There is no button and no setting for it.
3. Everything on the map works the same: the marker, the plan, Next turn, the doors, the eyes and the dark.
4. A hidden room leaves no trace on the players' map. A player's device gets only the drawing of what the players know.
5. **A pack must hold more data before the app can draw a level with no map file:** the corridors, the doors and the stairs. No pack holds this today. Filling the packs is separate work, after this loop.
6. One database change, on your PC.

## Problem Statement

A level with no map file has no map: the GM cannot place the party on it, draw a plan or clear the dark. Some map pictures are blurry, or their squares do not match the pack's. Some have a secret printed on them, and the players see it. The GM then has to draw the level on paper or do without it.

## Solution

The app draws the level from the data it already keeps or that the pack holds: the squares, the walls, the doors, and a short list of what stands in the rooms.

- **The GM** opens the dungeon map as always. A level that the app draws is light in the light theme and dark in the dark theme (98-1). The map tile on the Scene shows the part round the party (98-4).
- **The players** see their part on a solid dark ground with a light hatch, in both themes (98-2, 98-5). The part that they do not know is plain ground. When the GM shows the whole level, a secret way and the room behind it look like the rock of everywhere else (98-3).
- **On a phone** the hatch has larger patches, so that it does not turn into a grey field (98-P1, 98-P2).

## User Stories

**Which map**
1. As the GM, I want a level to show its source map by default, so that the table sees the book's own map.
2. As the GM, I want the app to draw a level that has no map file, so that every level has a map.
3. As the GM, I want the app to draw a level whose picture is blurry, so that I can read it at the table.
4. As the GM, I want the app to draw a level whose picture does not fit the pack's squares, so that the marker stands where the party is.
5. As a pack writer, I want to mark a level "draw this", so that a secret printed on its picture never reaches the players.
6. As the GM, I want no setting for this, so that I have one thing less to decide.
7. As the GM, I want a map file that I add later to take over, so that the source map stays the default.

**The GM's map**
8. As the GM, I want the marker, the plan, Next turn, the doors and the eyes to work the same on a drawn map, so that I learn one map only.
9. As the GM, I want the floor that the party has not explored to look different from the floor it has, so that I see where they were.
10. As the GM, I want pillars, water, pits and wells on the map, so that I can describe a room without the book.
11. As the GM, I want caves to look like caves and round rooms to look round, so that the map matches the book's words.
12. As the GM, I want a stair to show which way it goes down, so that I pick the right level.
13. As the GM, I want Players' view to show exactly what the players see, so that I can trust it.
14. As the GM, I want the map tile to show the part round the party, so that I see the room without opening the map.

**The players' map**
15. As a player, I want to see the rooms and corridors that we explored, so that we can decide where to go.
16. As a player, I want small dots where a corridor goes on, so that I see a way that we did not take.
17. As a player, I want a new part to appear and the rest to stay the same, so that I recognize the map each turn.
18. As the GM, I want no trace of a hidden room in the picture or in the data, so that nobody finds it from the map.
19. As the GM, I want no sign of an unfound secret door on the players' map, so that the wall looks like any wall.
20. As the GM, I want a pit, water, a well or a pillar to stay mine unless the pack says that players see it, so that a trap does not show.
21. As the GM, I want an Undo or a Hide to take the part off the players' map at once, so that a wrong tap does no harm.
22. As a player in a split party, I want the map of my own group only, so that I do not see what the others found.

**Every device**
23. As a player with a phone, I want the hatch to stay readable at a small size, so that I see rooms and not a grey field.
24. As a player, I want the map to follow my light or dark theme, so that it fits the rest of the screen.
25. As a user of a slow tablet, I want the map to open and move without a stop, so that the game does not wait.
26. As a user of a screen reader, I want the map to have the same spoken name as a source map, so that I know what it is.

**Packs**
27. As a pack writer, I want to write corridors, doors, stairs and features as squares, so that a level needs no picture.
28. As a pack writer, I want the checker to say what is missing, so that I know before the game that the app can draw the level.
29. As a pack writer, I want an old pack to stay valid, so that I add levels one at a time.

## Implementation Decisions

"Claude's" marks a technical choice. "Reading N" points to the table in Further Notes: Francis can overrule each.

### CM1: the pack's fields

New optional fields in a level's `vtt` block (07, Adventure packs §2). Every position is in squares from the grid's top-left corner.

```json
"vtt": {
  "columns": 24, "rows": 16, "squareFeet": 5,
  "rooms": [ { "key": "1", "squares": [[1, 8, 6, 13]] },
             { "key": "4", "squares": [[17, 9, 23, 12]], "shape": "cave" },
             { "key": "6", "squares": [[7, 12, 11, 16]], "shape": "round" } ],
  "corridors": [[6, 10, 17, 11], [11, 6, 12, 10], [8, 11, 9, 12]],
  "doors": [ { "x": 6, "y": 10.5 }, { "x": 17, "y": 10.5, "opening": true },
             { "x": 8.5, "y": 12, "opening": true } ],
  "stairs": [ { "squares": [1, 13, 2, 15], "down": "south" } ],
  "features": [ { "kind": "pillar", "at": [3, 10], "seen": true },
                { "kind": "pit", "squares": [19, 9.5, 21, 11] } ],
  "draw": true
}
```

- **`file` becomes optional.** A level with no `file` counts as a level when it has `columns`, `rows` and at least one room. Every reader of a level's `vtt` is checked for this: the level reader, the level's file on the place page, the levels' order, the export, the routes' levels, and the checker.
- **`corridors`:** rectangles of whole squares. **`shape`:** `cave` or `round`; a round room is one rectangle. A cave and a round room keep whole squares for the marker, the light and the feet.
- **`doors`:** the middle of each place where a room's edge can be passed. A door is the middle of one square's edge: one number is whole, the line of the grid that it stands on, and the other ends in .5. Any other point names no one edge, and is left out with a note. **`opening: true`** is a gap with no door. A door may also stand between two squares of a corridor. A secret door is in this list too; its route names it, as today (`door`, 07 §3).
- **`stairs`:** the rectangle of the steps and the side where they go down (`north`, `east`, `south`, `west`). A way with a square on this level and no `stairs` entry gets steps on that one square, with no direction. Steps lie in a room or a corridor, or stand against one as floor of their own (98-1). Steps on no part that stand between a room and another part lead nowhere until a door or an opening in `doors` says where: open to both, they would lead round the wall (`stepsOpenTo`, `src/modules/expedition/levelSquares.ts`).
- **`features`:** `pillar`, `water`, `pit` or `well`, with `at` or `squares`; halves are allowed. **`seen: true`** lets players see it; without it the feature is the GM's alone (the ruling file, "How it is drawn").
- **`draw: true`** is the mark of chm-5. It needs the pack's own squares.
- **Complete** means: `columns`, `rows`, `rooms` and `doors` are there, and each room can be reached from another part: through a door or an opening; through a hidden way's `door`, in the list or not; or by a way from off the level whose steps lie in the room, stand against it alone or have a door to it. A door to the outside does not count. A level of one part needs no way in. Only a complete level is drawn from the pack (`lackingToDraw`, `levelSquares.ts`).
- **The checker** notes: a level with neither `file` nor complete squares; `draw` on a level that is not complete; a door that is not on a line of the grid, or that touches no floor; a room or a corridor that nothing reaches; two parts that lie on each other; a round room of two rectangles; a feature outside every room and corridor; a stair that no way uses; an unknown `kind` or `shape`; a hidden way with no door. Also: an entry that the app can't read; a room with no squares; an entry outside the grid; a yes that is not written `true`; a hidden way's door that can't be placed; steps between a room and another part, or against none, with no door onto them; a `seen` feature that touches a square with no floor. "Nothing reaches it" is noted only once `doors` or `corridors` is written, so a pack with rooms only gets no new note. Notes only, as today. Nothing stops an import (`scripts/pack-drawn-maps.mjs`; each note: `docs/pack-checker.md`).
- `docs/07-content-packs.md` gets the fields, and the pack-creation skill gets a line on when to fill them.

### CM2: the drawing

One new module in expedition, with two steps. Both are pure. No network, no new dependency.

- **Step 1, the known part.** In: the level's stored grid (its walls and doors), the rooms with their shapes, the stairs, the features, the squares that the viewer knows (all of them for the GM), and the doors and ways that are hidden from the viewer. Out: a **drawing**, a small plain object that holds only what the viewer may know:
  - the known floor, in runs of squares;
  - the wall lines that touch it. A hidden door or a hidden opening is a wall like the others;
  - no door: where the viewer knows a door, the wall has a gap, and the map draws the door there (CM5);
  - which known rooms are caves or round;
  - the open ends, where the floor goes on into a part that the viewer does not know. A way behind a hidden door never gives one;
  - the stairs and the features on the known floor that the viewer may see. For players: `seen` features only, and steps only where a way that they may know uses them.
- **Known whole.** Players get a feature, a flight of steps or a round room only when they know every square that it touches: half of one tells how far the unknown part goes. So a feature on a room's wall line never shows to them, and a round room known in part has straight walls. The GM gets a feature or steps wherever some of it lies on the floor.
- **A wall inside a square** (a map file's). Players get the parts of it in a straight line of sight from the middle of a known square, the wall's own square or one beside it (`src/modules/expedition/wallsInSight.ts`). A hidden room's wall that starts in a known square, behind its wall, is not sent. A part behind an inner wall can be missing, up to most of a square.
- Step 1 is built: `levelDrawing` gives a `LevelDrawing` (`src/modules/expedition/levelDrawing.ts`).
- **Step 2, the picture.** In: a drawing, the theme, the ground (GM or players) and the scale. Out: the map on the screen, under the doors, numbers, marker, plan and lights that the dungeon map draws today.
- **The floor** is the squares that can be reached from the rooms, the corridors and the ways' own squares without crossing a wall, through every door. It comes from the stored grid and not from the pack, so the drawing and the marker always agree (Claude's).
- **The hatch** is one fixed field of patches over the whole level. A patch depends on its place alone. It shows when it is near a known floor. So a new room adds patches and moves none, and the same drawing gives the same hatch on every device. No random number.
- **The strokes:** three to five to a patch, each patch turned another way, about one square deep with a ragged edge. Under 22 pixels a square, the patches are larger and have three strokes (98-P1, 98-P2).
- **The dots** stand at each open end (98-2).
- **A cave's wall** is wavy. Its wobble depends on the place alone. Where a corridor or a door meets a cave, the way stays open.
- **The look** is page 98's. The colours are new tokens for the map, in both themes:

| Part | GM, light | Players, light | Both, dark |
|---|---|---|---|
| Ground | `#f3ecdf` | `#3c342b` | `#1f1b16` |
| Hatch | `#8b8172` | `#a89c88` | `#83796a` |
| Wall | `#28231d` | `#28231d` | `#e3d9c6` |
| Floor | `#fffdf8` | `#fffdf8` | `#4d4438` |
| Floor not explored | `#cdc4b3` | none | `#29241e` (GM only) |
| Dots at an open end | none | `#d9ceba` | `#a39d92` |

  The remaining colours (the grid, water, a pit) are in the frames. Where a token of `06` already has the value, it is used.
- **Contrast,** measured on the frames: the hatch 3.3:1 or more, the edge of the floor on its ground 12:1 (light, players), the two floors of the GM 1.6:1 or more. It is a difference in brightness, not in hue, as on 97-G60.
- **Words on the map** keep SB20's rule: 14 px or more at any zoom.
- **Speed.** The ticket measures the largest level that the grid allows in practice (100 by 100 squares) on the layout suite, and writes the numbers in its status. When a drag or a zoom drops frames, the hatch is drawn once to a canvas for each scale and moved as a picture.

### CM3: the database (two migrations, Home One)

It starts from the functions as #1790 and #1791 (M10 and M11) leave them.

- **A grid with no picture.** `level_grids` accepts a row with no asset. A new function makes one from the pack's squares: the place, the size, the feet a square, the walls and the doors, with the checks that `add_level_grid` has today. If the place has a live grid already, it gives that one back and changes nothing. So two devices of the GM make one grid.
- **The command** is `place.drawGrid`, the GM's alone. It writes an event for the GM. It has no log line and no Undo, because it changes nothing in the game (Claude's). A map file that the GM adds later replaces the grid, as a newer file does today.
- **Every reader of a grid's asset** accepts none: the big map, the players' copy, the rule that a level's map stays the GM's, the sandbox copy and account deletion.
- **The players' drawing.** One new table holds one drawing for each level and group: the plain object of CM2's step 1, with a limit on its size. Players do not read the table. They get their own group's drawing through the players' read of the level (`level_for_players`) and in no other way.
  - It is not a file: the campaign's files accept pictures only, for safety, and that stays (Claude's).
  - It is not a picture: one drawing serves both themes and every size.
- **A take-back** (an Undo, Hide again, a door hidden again) empties the drawing of each group that it touches, in the same transaction, wherever the picture copy is held back today. The player's map then waits, as built, until the GM's device sends the new drawing.
- **One or the other.** A group has a picture copy or a drawing of a level, never both. Sending one takes the other off, in one call.
- **The read says "drawn" for the whole level.** No square, room or door gets a mark that says "hidden" or "blank" (hard rule 5).
- **On a drawn level the read leaves out `squares` and `whole`.** The drawing holds the known floor. Today `whole` is true only when nothing hidden is left in the dungeon (PR 1809 sends a list of squares in the other case), so it would tell a player that there is something to find.
- The drawing is a copy made from stored data, as the picture copy is, and is replaced in place. It is not written to the log or to an event. An event that held it would keep a room after a take-back.
- The canary gets a hidden room's squares, a hidden door's place, a feature that is not `seen`, and the stair of a hidden way.

### CM4: the GM's map

- When the GM's device reads a dungeon and one of its levels is complete in the pack and has no grid, it calls `place.drawGrid` for that level. It does this for every level of the dungeon, so that the level buttons and the stairs work.
- The walls and doors are made from the pack's squares. A wall stands along each edge between a floor and what is not floor, and between a room and any other part, but not at a door or an opening. Two corridor squares side by side are open. A hidden way whose door is not in the list adds a hidden door there. A hidden way that names an opening makes it a hidden door (hide too much, never too little). Built: `packGrid` (`src/modules/expedition/packGrid.ts`); it gives nothing for a level that is not complete.
  - **To the outside,** where the level has no floor: a door keeps the wall behind it, so nobody walks into the rock; an opening is a wall.
  - **Steps on no part.** Those that no way uses are rock. Those whose every way is hidden stand behind secret doors. Open steps that would lead round a secret door are walled off there, until the pack writes an opening onto them.
- The dungeon map of the new Scene shows the drawing in the place of the picture (98-1, 98-P1). Page 97's sheet, key, eyes, doors, plan and foot do not change.
- **Players' view** draws from the same known part that is sent to the players, on the players' ground.
- **The map tile** (98-4) shows the part round the group's marker at about 24 pixels a square.
- "Add the map file" does not show on a level with no `file`. On a level that names a file, it stays, and the app draws the level until the GM adds the file.
- **A pack Update** that changes a level's squares changes nothing on a level that has a grid: the party's explored part belongs to that grid (reading 3).

### CM5: the players' map

- After each move, reveal, hide, Undo and found door, the GM's device sends the drawing of each group that knows the level, at the moments when it sends the picture copy today. A drawing that shows less is sent at once. An unchanged one is not sent.
- A player's device draws it (98-2, 98-3, 98-P2) and **does not darken** the squares that were not sent. On a source map it darkens them as today.
- **The tile** on a player's Scene (98-5) shows the part round their marker, on the players' ground.
- Before the first drawing arrives, and after a take-back, the frame waits, as built.
- Doors and markers come from the players' read, as SB21 and SB23 have it. No room has a number on the players' map (sfm-3): the numbers that 98-2, 98-3, 98-5 and 98-P2 draw are not built. Where the read gives no door, the drawing has a wall.

### CM6: when a level is drawn

Each side has its own answer. The rows are tried in this order (`levelGrounds` and `levelSources`, `src/modules/expedition/levelPictures.ts`). "Complete" is CM1's word. "A map file kept" is one that the GM picked and the campaign holds.

| # | The level has | The GM sees | The players see |
|---|---|---|---|
| 1 | `draw: true`, complete squares, no map file kept | The drawn map | The drawn map |
| 2 | `draw: true`, and squares that are not complete or a map file kept | What rows 3 to 9 give | No picture: their map waits. The checker has noted squares that are not complete |
| 3 | `gmPicture` and `playersPicture` | `gmPicture` | `playersPicture` |
| 4 | `gmPicture` only | `gmPicture` | The drawn map when the squares are complete and no map file is kept; else no picture |
| 5 | `playersPicture` and a map file kept | The file's picture | `playersPicture` |
| 6 | `playersPicture` only | `playersPicture` | `playersPicture` |
| 7 | A map file kept | The file's picture | The file's picture, darkened where they do not know it |
| 8 | Complete squares only | The drawn map | The drawn map |
| 9 | None of these | No map | No map |

The table is what `main` does today. CM6 builds what follows:

- **A file is judged when the GM picks it,** before anything is kept (dam-1). On a level with complete squares, a file that is blurry or does not fit is not kept: the pop-up says why, and the level stays drawn, with its grid and its explored part (146-1, 146-2). So no file replaces a drawn grid by mistake, and `place.addGrid` does not change.
- **Blurry:** fewer than **30** picture points a square (`pixelsPerSquare`) in the file as picked, before the app makes its smaller copy. So a picture that the app made smaller is never blurry. (Francis, 2 January 2027, 19:25 UTC, a card: "30 points a square, page as drawn"; dam-4.)
- **Does not fit:** the file's columns or rows are not the pack's, or its grid does not start at the picture's corner. On a level whose squares are not complete, a grid off the corner is refused with today's words (`GRID_OFF_CORNER`).
- **A level whose squares are not complete keeps its source map,** blurry or not. The pop-up is as today.
- **`draw: true` with complete squares:** the tile "This level's map file" does not show, because no file would be used (dam-3).
- **A pack's own pictures** (`gmPicture`, `playersPicture`) are never judged by the app: the pack's writer chose them (dam-2). The same number tells the writer when to leave a picture out and write the squares; the writer measures it on the picture that goes in the pack.
- **A file kept before CM6 stays,** whatever its size. The four map files of today have 45 points a square and fit. A level that keeps a file when an Update of its pack writes `draw: true` is row 2: nothing leaks, and the players' map waits. No pack does this today, so no way back is built (`docs/11-modelling-gaps.md`, its first rule).
- **From a map file's walls: left out** (Francis, 2026-12-22 23:29 UTC, a card; #1866): no map file of today is blurry. It gets a ticket when one is.

## Testing Decisions

A good test does what a person does and reads what a person reads. It never checks a stroke, a colour value or which inner function ran.

**Seams** (reading 4: the coordinator's choice after scn-1, "Database rules plus whole screens"):

1. **Commands and players' reads, through the shared scenarios,** on the stand-in and on the real database.
2. **The whole GM Scene and the whole player Scene,** from one invented test pack, with the stand-in behind them.

The checker's notes are tested as today, from an invented pack file.

- **The leak comes first.** Two invented levels: one with a secret way and a room behind it, and the same level without them. After the same moves and the same "whole level", the players' read of the first equals the read of the second, but for ids. The drawing is compared whole. This is the first test of CM3 and again of CM5. It runs for: a corridor walked past the secret door; the whole level shown; a hidden opening; a hidden way whose door is not in the list; a pit that is not `seen`; the stair of a hidden way.
- **Take-back:** after an Undo and after Hide again, a player's read holds no drawing until the new one is sent, and never the old one. Also when the GM's device goes offline right after the tap.
- **Groups:** a player of the other group gets nothing of this group's drawing. An outsider gets nothing.
- **One or the other:** a level that changes from a picture to a drawing and back never has both.
- **One grid:** two devices that open the level at once, and one that opens it twice.
- **The order of CM6's table:** for each row and the next one, a level that fits both. And a picked file: blurry, off the pack's size and off the corner, each on a level with complete squares (nothing is kept, the explored part stays) and on one without (the source map, or today's refusal).
- **The same map works:** a plan, a stop at a wall, at a shut door and at an opening; Next turn; the light; an eye on a room; Players' view. The tests of SB20 to SB23 run on a drawn level too, where they do not depend on a picture.
- **A new room moves nothing:** the drawing of two rooms holds the drawing of the first one unchanged, but for the wall at the way between them.
- **Layout checks,** with pictures, in light and dark: each frame of page 98 at 1180 and 375 px, and at 1024 px and on a PC. Also: a level of 100 by 100 squares at Fit and zoomed in, a long room name, room number 999, a level of one room, and a cave with three ways in.
- Prior art: `src/app/dungeonMapReveal.test.tsx`, `src/app/playersDungeonMap.test.tsx`, `src/testing/scenarios/`, `supabase/tests/ho-1-dm-copy-take-back.test.ts`, `ho-2-dm-copy-per-group.test.ts`, `tests/layout/bigMap.spec.ts`, `tests/layout/revealPlayersMap.spec.ts`, `scripts/pack-dungeon-maps.test.mjs`.

## Out of Scope

- **A rock cover on a source map** (#1816). This spec settles one part of it: no square is marked "blank" or "hidden".
- **Work on the private packs:** filling in corridors, doors and stairs. It starts when CM1 is on `main`, one level at a time.
- The script that writes room outlines from a map file (#1492).
- A map editor, a button or a setting for the GM (chm-5).
- Today's Scene, which goes when the new one is live.
- Traps on the map, windows, height, furniture, a door wider than one square, outdoor maps and settlements.
- The renamed level that loses its map (#1811).

## Further Notes

### Readings

Francis can overrule each. The last column says what he was told.

| # | Reading | Told |
|---|---|---|
| 1 | Light theme: the GM's map is light; the players' map and Players' view are dark. Dark theme: both dark | 2026-12-22 20:24 UTC; no objection |
| 2 | "Blurry" is under 30 picture points a square (dam-4, 2027-01-02). It was 40, a guess. Measured since on five printed maps: 33, 38, 40, 47 and 59. The one of 33 is easy to read, so Francis chose 30 (CM6) | 2026-12-22 20:34 UTC |
| 3 | A pack Update does not redraw a level that has a grid, and a usable map file added later starts the level's explored part again, as a newer file does today | With this spec |
| 4 | The tests sit where the new Scene's tests sit | With this spec |

### Owed

- **The pop-up "What the file holds"** (82-7) for a file that is not used: drawn as 146-1 and 146-2 (page 146), approved 2027-01-02 (Francis). Not owed any more.
- **Not drawn yet:** 1024 px and the PC. The layout is page 97's, so the first built picture goes to him at sitting C.

### Order

- **CM1 and CM2** can start now; they share no file with the new Scene's tickets but the level reader, which #1811 may touch.
- **CM3** after #1791 is merged. **CM4** after CM1, CM2, CM3 and #1793. **CM5** after CM4 and #1794. **CM6** after CM5.
- PR 1809 (the rooms behind secret doors) comes first: "the whole level" uses its rule.
- **Tickets, estimate:** 5 low, 7 likely, 9 high. The two CM3 tickets are on the PC for their migrations.

### Risks

- **The packs.** Until a pack holds the new fields, no level is drawn. A level takes hand work.
- **A second way to show a level to players.** The picture copy had two leaks after it was built (its take-back and its groups). The drawing goes through the same moments, and the take-back empties it inside the database, so a lost connection cannot leave an old one.
