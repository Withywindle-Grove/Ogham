---
status: built, merged 2026-12-19 (PR #972); ticket #961, the caller's path, is not built and still open. Written 2026-12-10 from the `/to-spec` step (Francis typed it in the sitting's thread, after page 82's approval at 15:05 UTC). No interview: everything below was ruled at sitting A. Seams: Further Notes, "Seams".
loop: dungeon exploration (loop 11 of Francis's order of 8 Dec), spec 2 of 2: maps from VTT files and the party on the grid (DX-4 with DX-5). Spec 1 is `docs/specs/dungeon-turn.md`.
parent: #943
rulings: docs/design/rulings/dungeon-exploration-a-2026-12-10.md (dxa-1 to dxa-5, dxa-6's map half, dxa-9, dxa-10, dxa-11, dxa-12, dxa-15 items 1, 3, 4, 6 and 7, dxa-16, dxa-19, dxa-21, dxa-22's map half, dxa-23's map half; P-2, P-3, P-5, P-6, P-9, P-10); 09 lines in docs/09-new/claude-project-thread-ryx031.md. Earlier rulings read with them: G-235 (the grid, parked until now), G-05, G-25, pg-1 (the map card), fx3-6 (the GM's map key, page 77-C), sl-1 (a caller's ask), elb-6 (a lock), ds-2 (the eye), the island keep's map rulings of 4 Dec (5 ft squares, levels that go up)
tickets: DM-A #953 VTT reader, DM-B #954 pack fields, DM-C #955 database (Home One; also waits SC1 #909 on `main`), DM-D #956 add a map file (by #953 #955), DM-E #957 the big map (by #954 #956 and dungeon-turn's #946), DM-F #958 fog (by #957), DM-G #959 Reveal and the players' map (by #958), DM-H #960 ways between levels (by #957), DM-I #961 the caller's path (by #959; also waits SC1 #909 on `main`). Filed 2026-12-10 after sitting B (sb-1, sb-2; Further Notes)
intents: docs/intents/dungeon-exploration-2026-12-10.md
mockups: december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10 (Francis, tablet; frames 82-1 (the map tile), 82-2, 82-2 W, 82-2 D, 82-2 P, 82-2 K, 82-4, 82-5, 82-6, 82-7, 82-9, 82-10, 82-12 for this spec). Phone frames are not part of this sitting: see `dungeon-turn`, Further Notes, "Phone". Where a frame and a ruling differ, the ruling wins
order: after `dungeon-turn` (it reads the turn's distance and the door's state)
migrations: yes (a level's grid, the party's square, explored and revealed squares, the caller's path ask), on Home One
tickets: (after sitting B)
---

# Spec: dungeon maps (VTT files, the party on the grid, fog, levels)

**Replaced on the new Scene (2026-12-22).** The marker that walks at once and its warning (DM4), the Reveal list (DM6), "Take the stairs?" (DM7), the caller's path with its Move button (DM8, #961, never built) and the Key pop-up (DM9) are replaced. The file reader, the grid, what a move clears and "put anywhere" stay; on the new Scene the light reads the door's state, not the file's `closed` mark. Today's Scene keeps what is built here until the new Scene goes live. The rows: `docs/specs/scene-build.md`, SB20 to SB23; the rulings: `docs/design/rulings/scene-dungeon-movement-2026-12-22.md` and `scene-last-pictures-2026-12-22.md`.

**App-wide rules (`redraw-17-dec`).** Page 82 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: every row of buttons is one group with icons (Knowledge · Area Rules · Start encounter; the door's answers; the trap's answers; the map file's answers). The marching order is circles (D9). Move on's ways take the button fill (09 `la-1118-way-fill`). Outside a dungeon the GM's place page is tiles; 82-1 keeps the dungeon page (09 `la8-903-gm-place-tiles`). The lines page 82's note lists (the map's how-to, the door's and the level's rules, the caller's rule) go behind ⓘ. Waiting for you moves to the Notices button (#1297, page 92, `redraw-17-dec`: built before this loop's screens): where this spec says the GM answers in Waiting for you, the card lands in Notices; the frames move there once Francis answers page 92.

A dungeon level's map comes as a VTT file: the picture, its grid, its walls and its doors. The GM adds it once. On the big map the GM moves the party's marker by dragging; the feet spent this turn count down and warn past the turn's distance, never blocking; the fog clears as the party sees (as far as its light reaches in corridors, a whole room on entering); the GM reveals more by hand and can put the party anywhere. The caller can drag a path and ask the GM. Players see only what was explored or revealed, on the floors they have visited or been shown. Every example is invented ("The Gull Tower", "gull-ground.uvtt").

## Problem Statement

A map today is a picture with numbered key points (`images[].keys`); `pins` are reserved; there is no grid, no wall, no door and no party on it (G-235). The GM cannot show players what they have explored and nothing more: a map is shown whole or not at all. Book maps and map-tool maps exist as VTT files with a grid, walls and doors, and the app cannot read them. A dungeon's levels go up as well as down, with many ways between them, and a secret door must stay hidden until found. The turn's movement on the map is counted by hand.

## Solution

**Adding a level's map** (dxa-1, P-10; 82-7). The pack names the level's VTT file; the GM adds it once from the device ("Add the map file"). The app reads it and says what it found ("A grid of 24 by 16 squares, 5 ft each", walls, doors, of them secret by the pack's list, the picture's size) before "Use this map". A picture with no grid is used as today's map ("Use it as a picture"). The same reader takes a file made in a map tool.

**The GM's big map** (P-2, dxa-15 item 1, dxa-16, dxa-19, dxa-22, dxa-23; 82-1, 82-2, 82-2 W, 82-2 D, 82-2 P, 82-2 K). The small map on the place page only opens the big one; Move on in a dungeon mode opens it too. Its head: the levels as buttons, then Key (a pop-up of the key) and Reveal, icon buttons at the right, in line with the map's right edge. The map: the picture, its grid, the fog dimmed for the GM, unfound secret doors as a dashed door with "S" in the warning colour, traps dashed in the danger colour, room numbers, the party's marker. Its foot: "Moved 40 ft · 60 of 100 ft left this turn", the Players' view switch, zoom and Fit. The GM drags the marker, or taps a square when zoomed in, and the marker walks the shortest open path; Undo puts it back. Past the turn's distance it warns ("▲ Moved 120 ft · 20 ft past this turn. Tap Next turn when the party stops.") and never blocks. A drag may pass a closed door: the GM settles it in the story. Players' view draws the map exactly as players see it, on the GM's screen only.

**Fog** (dxa-2, dxa-10; 82-2, 82-6, 82-12). In corridors and open ground the party sees as far as its light (or dark sight) reaches, the file's walls blocking sight; with no light, only its own squares. A room clears whole on entering, whatever its size; the pack marks each room's outline. Explored stays explored.

**The marker sets the place** (P-3, dxa-5). A marker that stops in a numbered room makes that room the party's place, as Move on does; in a corridor the level stays the place. One marker per group; a split party has one each, numbered.

**Reveal** (dxa-2, P-5; 82-4). Reveal a room by its number, the whole level (a found map), or another level; Hide again takes it back; logged, with Undo. A revealed room shows its walls and the doors the party knows; secret doors and traps stay hidden until found (`dungeon-turn`, DT3).

**Levels and the ways between them** (dxa-3, P-6; 82-5). A level may be above or below another; several ways may join two levels (stairs, ladders, shafts, ropes). When the marker stops on such a way, "Take the stairs?" offers "↑ Up to <level>" / "↓ Down to <level>" in one tap; the map switches with the marker on the way's other end; Undo.

**The GM puts the party anywhere** (dxa-9; 82-9). Hold the marker and drop it on any square of any level, fog or not; or pick any place of any Area in Move on's Somewhere else; no path, no feet spent, no time passes; Undo.

**The caller's path** (dxa-12, dxa-15 item 6; 82-10). On the players' map the caller drags a path and taps "Ask the GM"; the toast "Asked the GM" with Undo. The GM's Waiting for you card: "Wenna, the caller: this path", its feet and what is left, Not now, Show on map, Move. A path may pass a closed door; the card names it. Nothing moves until the GM taps Move. Another player's drag shows who the caller is.

**The players' map** (dxa-21, P-9; 82-6, 82-10). The fog dark; the explored and revealed parts; the marker; the level buttons only for floors the party has visited or the GM has revealed; no key, no secret door until found, no trap.

## User Stories

**Adding a map**
1. As a pack writer, I want to name each level's VTT file in the pack, so that the GM knows which file to add.
2. As the GM, I want to add a level's VTT file once from my device, so that the map stays with the campaign.
3. As the GM, I want the app to say what the file holds before I use it, so that I catch a wrong file.
4. As the GM, I want a picture with no grid to work as today's map, so that an older map still shows.
5. As the GM, I want a file made in a map tool to read the same way, so that I can draw my own dungeons.
6. As the GM, I want the grid's foot size from the pack or the file, so that 5 ft squares count right.
7. As the GM, I want a file that cannot be read to say so in plain words, with nothing saved, so that nothing breaks.

**Moving the party**
8. As the GM, I want Move on in a dungeon mode to open the big map, so that I move the party by dragging.
9. As the GM, I want the small map only to open the big one, so that a stray touch never moves the party.
10. As the GM, I want to drag the marker along the corridors, so that the party walks where I say.
11. As the GM, I want to tap a square when zoomed in and have the marker walk the shortest open path, so that a long move is one tap.
12. As the GM, I want the feet spent and the feet left this turn under the map, so that I keep the turn's movement.
13. As the GM, I want a warning past the turn's distance and never a block, so that the story can run on (hard rule 10).
14. As the GM, I want Undo after a move, so that a wrong drag costs nothing.
15. As the GM, I want a drag through a closed door to be allowed, so that I settle the door in the story.
16. As the GM, I want the marker stopping in a numbered room to make it the party's place, so that the place page follows.
17. As the GM, I want a corridor to keep the level as the place, so that the page does not flicker.
18. As the GM, I want one marker per group, numbered, so that a split party shows where each group is.
19. As the GM, I want to drop the marker anywhere on any level, so that I can move the party for any story reason.
20. As the GM, I want Somewhere else to list every place of every Area, so that I can jump anywhere in the campaign.
21. As the GM, I want a jump to spend no feet and pass no time unless I add it, so that a story jump is free.

**Fog and what players see**
22. As a player, I want to see only what the party has explored, so that the dungeon keeps its secrets.
23. As a player, I want corridors to clear as far as our light reaches, walls blocking, so that light matters.
24. As a player, I want a room to clear whole when we enter, so that searching a room shows every corner.
25. As a player with no light, I want only our own squares to clear, so that darkness is dangerous.
26. As a player with dark sight in the party, I want the corridors to clear as far as it reaches, so that the ability counts.
27. As a player, I want explored squares to stay clear, so that the map remembers where we have been.
28. As a player, I want to look at other floors we have visited or been shown, so that we can plan.
29. As a player, I want floors we have never seen to stay out of my level buttons, so that their number is not a clue.
30. As a player, I want no key numbers, no unfound secret doors and no traps on my map, so that nothing is given away.
31. As a player, I want no part of an unexplored map to reach my device, so that the secrets hold even in the browser's tools (hard rule 5).
32. As the GM, I want the Players' view switch to show me exactly what players see, so that I am sure before I describe.
33. As the GM, I want the dim over unexplored parts on my own map, so that I see what players do not.

**Reveal and the key**
34. As the GM, I want a Key button that pops up the key, so that the map keeps its width.
35. As the GM, I want Reveal to show a room, a whole level or another level, so that a found map or a tower's view can be played.
36. As the GM, I want Hide again, so that a wrong reveal is taken back.
37. As the GM, I want a revealed room to keep its secret doors and traps hidden, so that revealing a room is not revealing its secrets.

**Levels**
38. As the GM, I want each level as a button above the map, so that I switch levels in one tap.
39. As the GM, I want "level 2 of 4" counted from the pack's order, never from "down", so that a tower that goes up reads right.
40. As the GM, I want "Take the stairs?" when the marker stops on a way between levels, so that changing level is one tap.
41. As the GM, I want several ways between two levels, so that a dungeon with many stairs works.
42. As the GM, I want the map to switch level with the marker on the way's other end, so that I see where they arrive.

**The caller's path**
43. As the caller, I want to drag a path on my map, so that I show the GM where we go.
44. As the caller, I want the path's feet shown, so that I know how far it goes.
45. As the caller, I want "Ask the GM" and a toast with Undo, so that I know the GM was asked and can take it back.
46. As a player who is not the caller, I want my drag to tell me who the caller is, so that I speak to them.
47. As the GM, I want the caller's path as a Waiting for you card with Move, Not now and Show on map, so that I decide.
48. As the GM, I want the card to name a closed door on the path, so that I know a door is in the way.
49. As the GM, I want my own move to clear a waiting path ask, so that a stale ask is not answered later.

## Implementation Decisions

**What is already built (no work)**
- A place's map: a campaign copy of the pack's picture, kind map, the GM's alone until its eye (`place.addMap`, `place.setMap`, `place.shareMap`, `src/modules/expedition/placeMap.ts`); the pack's picture tied on first open (`src/app/packMapTie.ts`); the map tile and the GM's map pop-up with its key (`PlaceMapPart`, `src/app/PlaceMap.tsx`; `MapCard`, `MapPopup`, `src/ui/MapParts.tsx`; fx3-6).
- Pan, zoom, Fit, taps and drags on a picture (`src/modules/expedition/mapView.ts`); `partyView` (open on the party's point) is used nowhere.
- Places as levels: an Area's child places, each with its own map (07, Adventure packs); routes between places with `hidden`, `oneWay`, `type` (`stairs`, `door`, `secret`), `locked`, `onlyAfter` (`src/modules/expedition/moveOnWays.ts`); the GM's Move on and its Somewhere else (`src/app/MoveOn.tsx`, `src/ui/MoveOnParts.tsx`).
- A campaign place made on first reaching it (`private.place_named`): the record of a level the party has visited.
- Light types with `radius` (`src/modules/expedition/lightPlay.ts`); who carries a lit light (the light module).
- The caller (`callerOf`, `src/app/partyCircles.ts`); the caller's ask as a request (the scene loop, SC1, `docs/specs/scene-loop.md`).

**DM1. The VTT reader** (dxa-1, P-10; 82-7)
- A pure reader takes a VTT file's text (`.uvtt`, `.dd2vtt`, `.df2vtt`: one JSON format) and returns: the picture (base64, with its type), the grid (`resolution.map_origin`, `map_size` in squares, `pixels_per_grid`), walls (`line_of_sight` lines, in squares), doors (`portals`: position, bounds, closed), lights; or a plain-words error. No new package (the file is JSON).
- The foot size of a square: from the pack's level entry (DM2), else 5 ft with a line saying so.
- A file of more than the app's picture limit is refused with the limit in words.

**DM2. The pack's level map** (dxa-1, dxa-3, dxa-4, dxa-10, dxa-11)
- 07 gains, on a level (a place with a map inside a `dungeon` Area): the VTT file's name, the square's size in feet, the rooms' outlines (each a numbered key with its squares, as the Pack Creator's side file has them), each secret door tied to a door of the file (a route of `type: "secret"` or `hidden: true` names its door's position), and each way between levels with its square on both levels' maps. The field names are the first ticket's to choose, from the Pack Creator's side files (`<level>.doors.json`: doors, secret doors, windows, stairs, rooms), written into 07 and `docs/pack-checker.md`.
- `pack:check` notes a room outline outside the grid, a secret door tied to no door, a way between levels with a square on one side only.
- Windows and other special ways from the side files: kept in the pack; the app reads none yet (a gap line in 11).

**DM3. Storing a level's grid** (dxa-1; a migration)
- Adding the file: the picture becomes the map's campaign copy as today (`place.addMap`, then `place.setMap`); the rest of the file (grid, walls, doors) is kept beside it, the GM's alone, in a new record tied to the copy (a migration). A command `place.addGrid` (the GM's; logged; Undo as for a map).
- Players never read walls or doors of unexplored squares (rule 5): their read is a database function that returns only the doors and walls touching explored or revealed squares (DM6).

**DM4. The party on the grid** (P-2, P-3, dxa-5, dxa-6, dxa-9, dxa-15 items 1 and 6, dxa-16; 82-2, 82-2 W, 82-9)
- Per group (a migration): the level and the square of its marker. Commands: `party.step` (the GM's: a path of squares; logged with the feet; Undo puts the marker back) and `party.place` (the GM's: any square of any level, no feet, no time; logged; Undo). A move to another level's square sets the place to that level.
- The path: the shortest open path over the grid (walls block; a closed door does not: the GM settles it, dxa-15 item 6), a pure function.
- The feet: spent this turn = the sum of the turn's steps in squares × the square's feet; left = the turn's distance (`dungeon-turn`, DT1) − spent. The foot line reads "Moved <spent> ft · <left> of <distance> ft left this turn", and past it "▲ Moved <spent> ft · <over> ft past this turn. Tap Next turn when the party stops." (warning colour). Next turn resets spent to 0. Readers of the figure line: the big map's foot and the GM's turn tile (DT1's "<left> of <distance> left"); the players' map shows no feet.
- The marker stopping inside a room's outline sets the party's place to that room (`place.set`, as Move on does) with the move's Undo; in a corridor the level stays the place.
- Move on in a dungeon mode with a grid opens the big map; without a grid Move on is as built. The small map tile opens the big map and moves nothing.

**DM5. Fog** (dxa-2, dxa-10; 82-2, 82-6, 82-12)
- Explored squares per group per level (a migration), only ever added to (rule 4: Undo of a move removes what that move added, as a reversing event).
- A pure function returns the squares a move clears: from each square of the path, the squares in sight within the party's light radius (the brightest lit light carried, or dark sight where a character has it), the file's walls and closed doors blocking sight; plus the whole outline of any room the path enters. No light and no dark sight: the path's own squares only.
- Dark sight: the ticket finds the pack's field for it (a kindred ability); with none, the gap goes in 11 and only light counts.

**DM6. Reveal and the players' map** (dxa-2, dxa-21, P-5, P-9, dxa-15 item 3; 82-2 P, 82-4, 82-6)
- Revealed squares per campaign per level (a migration): a room's outline, a whole level, or another level. Commands `map.reveal` and `map.hide` (the GM's; logged; Undo). A revealed level counts as known to players.
- The players' level buttons: the levels with a campaign place (visited) or anything revealed, in the pack's order.
- The players' map: explored ∪ revealed squares of the picture, doors found or not secret, no key, no trap, the marker of their own group. **The picture players receive must not hold unexplored parts** (rule 5): the GM's device uploads a masked copy (sb-1).
- Players' view on the GM's map draws the players' map from the same reader, on the GM's screen only; the switch is not stored.

**DM7. Ways between levels** (dxa-3, P-6; 82-5)
- When the marker stops on a way's square (DM2), "Take the stairs?" offers each way's far level by direction ("↑ Up to <level>", "↓ Down to <level>", from the pack's level order, never assumed below ground). A tap moves the marker to the way's other square on that level (`party.step` with the change of level); the toast with Undo.

**DM8. The caller's path** (dxa-12, dxa-15 item 6; 82-10)
- A new request kind for a path (or the scene loop's `moveOn` kind with a path; the ticket chooses, a migration either way): the caller's path in squares, its feet, the doors on it. The players' map lets only the caller drag; another player's drag shows "<name> is the caller". "Ask the GM" sends; the toast "Asked the GM" / "<name>'s path, <feet> ft", Undo = withdraw.
- The GM's Waiting for you card: "<name>, the caller: this path", "<direction and feet> · <left> of <distance> ft left", Not now, Show on map, Move (the accent). Move runs `party.step` along the path. A GM move clears a waiting path ask.

**DM9. The big map's parts** (dxa-19, dxa-22, dxa-23, dxa-15 items 3 and 4; 82-2, 82-2 K)
- `MapPopup` grows into the dungeon map for a level with a grid: the level row (levels, then Key and Reveal right-aligned with the map's edge, icon buttons: the key icon and the app's eye); the map full width; the legend ("Players don't see", "S Secret, not found", "Pit: a trap, GM only"); the foot (DM4's line, the Players' view switch, zoom, Fit). Key opens the built key list as a pop-up.
- Unfound secret doors are drawn dashed, with "S", in the warning colour; the party's marker keeps the accent.

**Docs** (each ticket for its part): 03 (who moves, reveals, asks), 04 (a level's grid, the party's square, explored and revealed squares, the path ask), 05 (Expeditions: the map in a dungeon, fog, levels, the caller's path), 06 (the big map, the players' map, Add the map file, Components), 07 and `docs/pack-checker.md` (DM2's fields), 11 (G-235 closed, G-05, G-25 as found; windows; dark sight).

## Testing Decisions

- A good test reads what a person sees or what the database allows, never how a part is built inside. Each test's purpose is written first as a plain sentence.
- **Seam 1, the pure rules** (Vitest): the VTT reader on invented files (grid, walls, doors; a picture only; a broken file); the shortest open path (walls block, a closed door does not); the feet spent and left; the fog (light radius, walls blocking, no light, a room cleared whole); the players' level list. Prior art: `src/modules/expedition/mapView.test.ts`.
- **Seam 2, the commands and the database**: `place.addGrid`, `party.step`, `party.place`, `map.reveal`, `map.hide` the GM's alone; the path ask the caller's alone (`src/testing/permissionCases.ts`); a player reads no wall, door or square outside explored ∪ revealed; Undo removes what a move added. Prior art: `supabase/tests/` for maps and ways on.
- **Seam 3, the drawn screens** (Testing Library): the add-file pop-up's summary and errors; the small map opens and never moves; Move on opens the big map; the foot line and its warning; the Key pop-up; Reveal; Players' view; Take the stairs?; the caller's drag, ask and toast; the GM's card.
- **Seam 4, the layout suite** (real browser): 82-2, 82-2 W, 82-2 P, 82-4, 82-5, 82-6, 82-7, 82-9, 82-10, 82-12 at 1180 px, light and dark; a long level name wraps its button; a 40 by 30 grid. Prior art: `tests/layout/` map specs.
- No real book's words, names or numbers in any test (hard rule 2); the VTT fixtures are invented maps.

## Out of Scope

- The turn's actions, doors' state, traps, Hidden here (spec `dungeon-turn`).
- Lights drawn on the map from the file's `lights`; line of sight per character (the party's sight is one).
- Hazards (DX-2), evasion and pursuit (DX-3), combat and morale.
- Hex grids; a grid set by hand on a picture with no file (a later ruling if wanted).
- Phone frames.
- Converting the book maps: the Pack Creator's job (the keep's four levels are done, stages 1-5; Ogham PR #934 holds its script).

## Further Notes

**Seams** (agreed by Francis on 2026-12-10, 15:10 UTC: "Yes, the four seams"): as `dungeon-turn` (four existing seams, no new one).

**For sitting B** (⚑, one at a time)
- sb-1 (⚑ 1, Francis 2026-12-10, card "GM's device sends a masked copy"): the GM's device makes the players' copy of the level's picture with every unexplored square painted dark, and uploads it after each change of explored or revealed squares (a short wait gathers several); players read only that copy, never the original.
- sb-2 (⚑ 2, Francis 2026-12-10, card "Reuse it, add the path"): the caller's dragged path is the scene loop's `moveOn` ask (SC1 #909) carrying an optional path; one ask kind and one GM card for "the caller wants to move".

**Order.** DM1 and DM2 first (pure; no migration). DM3 to DM6's migration (Home One), then DM3 and DM4; DM5 after DM4; DM6 after DM5; DM7 and DM9 after DM4; DM8 after the scene loop's caller's ask is on `main` and after DM4. Builds wait for `dungeon-turn`, fixes loop 3 (`MapParts.tsx`, FX3-6) and the scene loop (Move on's parts) on `main`.

**Fragile.** The fog for a 40 by 30 grid with many walls must run within a tap's budget (the speed rules, `docs/testing.md`); the ticket measures it. A picture from a VTT file can be large: the campaign copy is made smaller as a pack's picture is today, and the grid's pixel numbers are scaled with it. The keep's VTT files and side files exist on the PC only, in the keep pack's folder, never committed.
