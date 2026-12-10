---
status: pending
milestone: Dungeon exploration (loop 11; DX-1 the dungeon turn and DX-4 maps to VTT, one sitting)
absorbed-into: —
supersedes: —
---

# Dungeon exploration, sitting A (2026-12-10)

Intent: `docs/intents/dungeon-exploration-2026-12-10.md`. Mockup: `docs/design/mockups/december/82-dungeon-exploration-sitting-a.html`. Notes of the sweep and the proposed loops: the private notes repository, `scratch/dungeon-exploration/loop-proposal.md`. Read with: s17 (dungeon movement as information), DG4, DG12, DG13 (`m5-dungeon-2026-10-30.md`), pg-1 (the map card, page 11), fx3-6 (the GM's map key, page 77-C), la-7 and la-13 (page 79, the Scene's tiles), sl-1 (a player's Move on asks the GM), elb-6 and the encounter loop B ways (`locked`, `onlyAfter`, hidden ways), G-235, G-05, G-25, G-31, ha-4.

## Facts checked (10 Dec)

- A map is the pack's picture with numbered key points (`images[].keys`); `pins` are reserved; no grid, walls or doors (G-235; `src/modules/expedition/placeMap.ts`, `src/ui/MapParts.tsx`). `partyView` in `src/modules/expedition/mapView.ts` (open on the party's point) is used nowhere.
- An Area's levels are child places, each with its own map (07, Adventure packs); ways between places carry `locked`, `onlyAfter` and hidden states (encounter loop B; `src/modules/expedition/moveOnWays.ts`).
- The setting's dungeon mode in `classic-advanced-2` 0.7.2 has the four steps of the turn, its wandering check, and `movement` per turn with a familiar formula. Nothing in `src/` reads `movement.perStep` or `familiarFormula` (only `src/modules/expedition/fixtures.ts`).
- Doors, listening, searching and traps are reference text (the GM reference's Dungeons panel; the players' Activities card). Turn activities ("Act…") are parked (DG12).
- A virtual-tabletop map file (`.uvtt`, `.dd2vtt`, `.df2vtt`: one format, named for the tool) is JSON: the picture as base64, the grid's size in pixels, the map's size in squares, walls (lines that block sight), doors (portals, open or closed) and lights. It has no field for a secret door. Reading it needs no new package.
- Francis, 4 Dec, on the raiding-keep adventure: its maps are to scale, 5 ft a square; its levels go up; inside it "switches from point crawl to dungeon crawl".

## Ruled

| # | Ruling | Francis | Frame |
|---|---|---|---|
| dxa-1 | **A dungeon map comes as a VTT file.** The Pack Creator turns each book map into one (picture, grid, walls, doors); the pack names the file per level, as it names a map's picture today; the GM adds it once from the device; the same reader takes a file made in a map tool. | Card, 10 Dec 03:37 UTC: "Book maps made into VTT files" | 82-7 |
| dxa-2 | **Players see only what the party has explored**, plus what the GM reveals (a found map, a view from a tower, any story reason). | "Only what party explored plus option for gm to reveal additional areas (party finds a map, other areas are visible, tons of narrative reasons)." (10 Dec 03:41 UTC) | 82-2, 82-4, 82-6 |
| dxa-3 | **Levels and the ways between them are modelled; "dungeon" is any such place.** A level may be above or below another; several ways may join two levels. | "We need to model different dungeon levels and the connections between them. Dungeon is a catch all term - the [raiding-keep adventure]'s levels go up not down and there are many ways between them." (10 Dec 03:41 UTC) | 82-2, 82-5 |
| dxa-4 | **Secret doors and passages are hidden until found or revealed.** | "We need to consider how to reveal secret doors and passages as well." (10 Dec 03:41 UTC) | 82-3 |
| dxa-5 | **One marker per group** on the map; a split party has one per group; marching order stays a list. | Card, 10 Dec 03:41 UTC | 82-1, 82-2 |
| dxa-6 | **The map shows the feet left this turn and warns past them; time moves only on the GM's Next turn.** A move past the turn's feet is never blocked (hard rule 10). | Card, 10 Dec 03:42 UTC | 82-1, 82-2 |
| dxa-7 | **Doors, listening, searching and traps join the dungeon turn** as GM prompts with the pack's chances. Unparks DG12 for these four. | Card, 10 Dec 03:42 UTC | 82-3, 82-8 |
| dxa-8 | **One sitting for the dungeon turn and the maps**; two specs follow. | Card, 10 Dec 03:43 UTC | — |
| dxa-9 | **The GM can move the party to any place from any place**: any square of any level, any room, any place of any Area, explored or not. Drawn (proposal for the sitting): hold the marker and drop it anywhere, or pick a place in Move on's Somewhere else…; it moves at once with Undo, spends no feet and passes no time unless the GM adds it. | "gm needs to be able move the party to any location from any location" (10 Dec 12:16 UTC) | 82-9 |
| dxa-10 | **How the fog clears (⚑ 1):** in corridors and open ground the party sees only as far as its light or dark sight reaches, and the file's walls block sight; a room clears whole as soon as the party enters it, whatever its size (they search it and see every corner at once). So the pack marks each room's outline on its level's map (the Pack Creator's side file until the format is ruled). | "in hallways they see only as far as light/darkvision allows. in a room, they can see the room no matter the size (assume they are searching the room and quickly see every corner" (10 Dec 13:16 UTC, on the card) | 82-2, 82-6 |
| dxa-11 | **The raiding-keep adventure is the test dungeon:** the Pack Creator turns its level maps into VTT files with side files (doors, secret doors, windows, stairs, rooms) and finishes the pack; no new pack field until this sitting rules. The method was approved on level 3's overlay. | "adjust the pack creator skill to make vtt from dungeon maps (square grids) and to complete the [raiding-keep adventure] pack to use it as our test" (10 Dec 03:45 UTC); "It can start now" (03:48 UTC) | — |
| dxa-12 | **Who moves the party:** the GM can always move the party marker. The caller may drag a path on the players' map and tap "Ask the GM"; the GM's card offers Move, Not now and Show on map; nothing moves until the GM taps Move (as sl-1). Frame 82-10. | "gm can always move the party, caller can drag the path and prompt gm for approval" (10 Dec, sitting A) | — |
| dxa-13 | **A search takes a turn, and everyone acts at once (⚑ 3).** In one turn each character does one thing at the same time (search, listen at a door, find traps, a door, talk and plan, anything else); a search uses that character's turn, not the party's. The GM sets the method and the consequences of each; the GM and players roll where there is a chance. | "searching takes a turn, but importantly all players can work concurrently. ex player a searches, player b listens at door, players c+d chat and plan, player e checks for traps." (10 Dec 13:36 UTC) | 82-1, 82-3, 82-11 |
| dxa-14 | **The book's dungeon turn is the anchor, and the story comes first.** Each turn: the wandering check at the top when due (the pack's procedure on Next turn, built); the players choose how to go on (the next room, or on down the corridor); the GM describes what they see as they go, reading a room's words, and a room's encounter cuts to the encounter; the players take a few minutes to choose their actions at once (dxa-13); the rolls and what follows; the GM taps Next turn, also at any moment when the talk runs long, for the flow of time and urgency. The app models the mechanics but never forces a step or its order, and leaves room for the story. | "general sequence of play follows pg 222 in source file … gm clicks next turn (occasionaly clicking it ad-hoc when players are taking too long to discuss, representing the flow of time and urgency) … the game flows in a mechanical/narrative hybrid, with narrative play taking primacy. this means that the mechanics need to be modeled but should leave room for narrative inspiration" (10 Dec 13:36 UTC) | 82-1, 82-11 |
| dxa-15 | **The critique picks (⚑ 5):** (1) the party moves only on the big map, for GM and players; the small map on the place page only opens it; (2) the GM tells a find in the story: no Found / Nothing buttons for now; each action's line keeps its mechanics, with a die icon for a roll; (3) a "Players' view" switch on the GM's map; (4) the unfound S in the warning colour; (5) no phone frames in this sitting; (6) a door action starts from the action picker or the door on the map, and a drag may pass a closed door, which the GM settles in the story (for the caller, with the GM's approval); (7) the undrawn states in a second round. | "1. movement should happen from the full screen map … no movement from the "mini" map; 2. gm will reveal what's found narratively. the list is a good idea but the buttons don't need to exist just yet. the mechanics of the actions (when available) displayed in row, should stay. (show die icons for rolls); 3. let's try it; 4. agree; 5. i'm not concerned with phone view for this; 6. keep both, allow dragging through doors as well (with gm approval) so that it can be resolved narratively; 7. draw in second round." (10 Dec 13:45 UTC) | 82-1, 82-2, 82-2 P, 82-3, 82-10, 82-11 |
| dxa-16 | **Move on, in a dungeon mode, opens the big map** for drag-and-drop movement. | Comment on 82-1 (10 Dec 13:47 UTC) | 82-1, 82-2 |
| dxa-17 | **Players choose their own action for the turn; This turn pops up for the GM when all are ready**, and a This turn button lets the GM watch the lines fill in. The left column keeps the place's words and "from the book" text, as in the point crawl. | "This turn should A) be a pop-up sheet when all player submit and B) be accessible via a button so that gm can see actions as they fill in. Keep the left column for room descriptions and "from the book" text, etc, as it exists for point-to-point crawling" (10 Dec 13:48 UTC) | 82-1, 82-3, 82-11 |
| dxa-18 | **The place page shows the marching order.** | "show marching order" (comment on 82-1, 10 Dec 13:47 UTC) | 82-1 |
| dxa-19 | **A Key button on the big map pops the key up**, in place of the key list always beside the map. | "I think a "key" button should pop it up" (comment on 82-2, 10 Dec 13:49 UTC) | 82-2, 82-2 K |

## Proposed (each waits for Francis)

| # | Proposal | Frame |
|---|---|---|
| P-1 | **The turn tile reads the movement:** "Turn 14 · 60 of 100 ft left", from the group's slowest member at the pack's rate; the "Familiar" switch on the tile uses the pack's familiar rate for this turn. With no map the line still shows (the GM counts). | 82-1 |
| P-2 | **The GM moves the marker on the big map only** (77-C grown; dxa-15, dxa-16): drag, or tap a square when zoomed in to walk there by the shortest open path; the path's feet show as it goes; Undo puts the marker back. The small map on the place page shows the marker; a tap, or Move on, opens the big map. | 82-1, 82-2 |
| P-3 | **The marker sets the place:** a marker that stops inside a numbered room's square of the key makes that room the party's place (the left column follows), as Move on does today; corridors keep the level as the place. | 82-2 |
| P-4 | **A secret door is a hidden way in the pack**, tied to a door of the VTT file; the GM sees it in "Hidden here" and on the map (S); the GM tells the find in the story and taps the S to show the door on every map and the way on Move on, with Undo. | 82-3 |
| P-5 | **The GM's Reveal…** in the map pop-up: reveal a room (by its number), a whole level, or what a found map shows; Hide again takes it back. Logged, with Undo. | 82-4 |
| P-6 | **Stairs, ladders, shafts and lifts are ways on both maps:** the marker on one offers "Up to <level>" or "Down to <level>" in one tap; the map switches level with the marker. | 82-5 |
| P-7 | **Listen, Search, Find traps, a door, Talk and plan, Something else…** are the turn's actions (dxa-13, dxa-17): each player picks one and taps Ready; the line shows the pack's chance with a die icon; the app remembers each character's one try at each door or spot. No Found / Nothing buttons for now (dxa-15). | 82-3, 82-8, 82-11 |
| P-8 | **A trapped room asks when the party enters:** "The pit in 4 · springs on 1–3 on d8" with Sprung / Not sprung; the trap's words open from the line. | 82-8 |
| P-9 | **Players' map:** the fog dark, the explored part and the marker; no key (fx3-6); no doors not found; their tile on the Scene opens it. | 82-6 |
| P-10 | **Adding the file:** the GM picks the level's file; the app reads it and says what it found ("Grid 5 ft · 40 by 30 squares · 14 doors · 2 hidden by the pack") before it is saved. | 82-7 |
| P-11 | **This turn:** players fill in their own line and tap Ready; the GM's This turn button on the place page shows "3 of 4 ready" and opens the lines as they fill in; when all are ready the sheet opens for the GM; the GM may set a line for a player; Next turn clears it and logs it. | 82-1, 82-3, 82-11 |
| P-12 | **A room's words come first on entering:** when the marker makes a numbered room the party's place (P-3), its place page opens on the room's words to read out, and a room's encounter shows as "Start encounter: <name>" there (the encounter as built). | — |

## ⚑ To rule, one at a time

| # | Question | Recommended |
|---|---|---|
| ⚑ 1 | Ruled: dxa-10 | — |
| ⚑ 2 | Ruled: dxa-12 | — |
| ⚑ 3 | Ruled: dxa-13 | — |
| ⚑ 4 | Ruled: dxa-11 | — |
| ⚑ 5 | Ruled: dxa-15 | — |

Docs to update (after the rulings): 03 (who moves, who reveals), 04 (the party's square, explored squares, revealed areas, tries per door), 05 (Expeditions: the dungeon turn, maps, Activities), 06 (the GM's place page, the map pop-up, the players' map, Components), 07 (a map's VTT file, levels, ways on a map, secret ways, a mode's door, listen, search and trap rules, a place's traps), 11 (G-235, G-31), 09 (lines in `docs/09-new/claude-project-thread-ryx031.md`).
