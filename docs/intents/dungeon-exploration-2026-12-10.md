# Intent: dungeon exploration (the dungeon turn and the maps)

Author: Francis · Date: 2026-12-10 · Status: done (pull requests 972, 973), except the caller's path (#961); his words to the coordinator, 10 Dec 2026, 03:28 to 03:43 UTC; compiled by Claude for sitting A; loop 11 in his order of 8 December
## Problem
Play in a dungeon runs on the turn clock, lights, rest and wandering checks (M5), but the map is a picture with numbered points. Nobody can see where the party stands, how far it may move this turn, or what it has explored. Doors, listening, searching and traps are reference text only. Hazards (climbing, falling, darkness, swimming) are words in the pack. Evasion has a ruling and no screen.

## Outcome
The setting's dungeon section, with its sequence of play as the anchor, is played in the app: the party moves on a grid at its movement rate, players see what they have explored, the GM reveals the rest, and doors, searching and traps are prompts with the pack's chances. Maps come from the book as virtual-tabletop map files.

## What Francis said (his words)
1. "Tee up the dungeon exploration loop. This may be a big one or multiple loops. It should cover converting maps to .vtt, and tracking movement of the party on a grid at a set movement rate. We'll lean on the adventuring chapter of the setting source material heavily for inspiration. Hazards and challenges (pg 220) need modeling - specifically climbing falling darkness swimming wandering monsters to start. The Dungeon adventuring section needs to be modeled and sequence of play used as an anchor. We continue to use encounters as built as well as evasion and pursuit in the dungeon mode. Combat is out of scope as is morale- each need their own loop."
2. "Be sure to read our existing documents comprehensively for mention of topics relating to dungeon exploration and adventuring."
3. Cards, 10 Dec: ".vtt" means book maps made into VTT files (the Pack Creator converts each book map into a file with its picture, grid, walls and doors; the app imports it). One marker per group. The map shows the feet left this turn; time moves only on the GM's Next turn. Doors, listening, searching and traps join the dungeon turn loop. One sitting designs the dungeon turn and the maps together.
4. On what players see: "Only what party explored plus option for gm to reveal additional areas (party finds a map, other areas are visible, tons of narrative reasons). We need to model different dungeon levels and the connections between them. Dungeon is a catch all term - the [raiding-keep adventure]'s levels go up not down and there are many ways between them. We need to consider how to reveal secret doors and passages as well."
5. 10 Dec 12:16 UTC: "gm needs to be able move the party to any location from any location"

## The loops (from the proposal of 10 Dec; this sitting covers the first two)
- DX-1 The dungeon turn: the sequence of play, movement per turn, wandering checks with noise and light, doors, listening, searching, traps.
- DX-4 Maps to VTT: the map file, levels and the ways between them, the party's marker, fog and the GM's reveal, secret doors and passages.
- Later loops: DX-2 hazards (climbing, falling, darkness, swimming, wandering monsters' tables), DX-3 evasion and pursuit, DX-5 if the marker's play does not fit DX-4.

## Touches
05 (Expeditions: the dungeon turn, maps, Activities), 06 (the GM's place page, the map pop-up, the players' map, Components), 07 (a map's VTT file, levels, ways on a map, secret ways, a mode's door, listen, search and trap rules, a place's traps), 04 (the party's square, what is explored, what the GM revealed), 03 (who moves the marker, who reveals). G-235, G-05, G-25, G-31, DG12, DG13, ha-4; R2's fog and pins (brought forward).

## Constraints
Hard rule 2 (invented maps, chances and rates only). Hard rule 3 (a move and a reveal are commands). Hard rule 5 (a player's device gets no unexplored square, unrevealed room, secret door or trap: the database enforces it). Hard rule 9 (reading the file must need no new package; ask first if it does). Hard rule 10 (a move past the turn's feet warns, never blocks). Mockups first. Builds wait for the loop's place in Francis's order; migrations go to Home One.

## Out of scope
Combat, morale (their own loops). Hazards and evasion (DX-2, DX-3, later sittings). Grid combat positions.

## Open questions
- ⚑ Listed in the rulings file, one at a time.

## Links (filled in later)
Ruling: `docs/design/rulings/dungeon-exploration-a-2026-12-10.md` · Mockup: `docs/design/mockups/december/82-dungeon-exploration-sitting-a.html` · Spec: — · Pull request: —
