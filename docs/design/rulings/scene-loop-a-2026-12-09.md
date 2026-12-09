---
status: pending
milestone: December first play (the scene loop, loop 7: F-001 players' half, F-002, F-003, F-013)
absorbed-into: —
supersedes: —
---

# The scene loop, sitting A (2026-12-09)

Intent: `docs/intents/scene-loop-2026-12-09.md`. Mockup: `docs/design/mockups/december/81-scene-loop-sitting-a.html` (frames 81-1 to 81-6, 81-P1 to 81-P3). Read with: la-1, la-2, la-6, la-7, la-13, la-14, la-15 (page 79, the players' Scene and the toast); fx3-1 (no way back to an arrival place, F-015), fx3-5 (no empty place card), fx3-7 (centred pop-ups); elb-6 (a locked way's question) and elb-12 (the crossing line), encounter loop B; pw-1 and mc-28b (what a player's way list holds today); p4s-2 and sf-10 ("What everyone knows").

## Facts checked (9 Dec)

- A player's tap on a way moves nothing today: its pop-up says the GM moves the party (`src/app/PlayersWhereTo.tsx`, pw-1).
- The players' Activities box shows the setting's common player actions only (`exploration.playerActions`, 07; `src/app/PartyGroups.tsx`, `PlayersActivities`). No pack field gives a place its own activities.
- Players' "What everyone knows" shows only once a section is shared (`src/app/PlayersPlaceCard.tsx`, `usePlayersKnowledge`): with nothing shared there is no button (F-001).
- Encounter loop B puts the crossing line and the lock question on Move on's second step (elb-12, elb-6; not on `main` yet).

## Ruled

| # | Ruling | Francis | Frame |
|---|---|---|---|

## ⚑ To rule, one at a time

| # | Question | Recommended |
|---|---|---|
| ⚑ 1 | When a player taps a way on their Move on: A the party moves at once; B only the caller's tap moves it; C it asks the GM | B |
| ⚑ 2 | F-003: what goes under "Activities" when the setting's common ones move to Common? | to ask after ⚑ 1 |
| ⚑ 3 | F-013: where the second step's words go (Takes, Then, the crossing line); the lock keeps its question | as drawn on 81-4 |
| ⚑ 4 | Players' Knowledge: always on the place tile, named "Knowledge", saying so when nothing is shared | as drawn on 81-6 |
| ⚑ 5 | The critique's findings 1 to 6 (page 81) | leans on the page |

Docs to update (after the rulings): 03 (who may move the party), 05 (Move on, "Where to?", the players' Scene, Activities, Knowledge), 06 (the players' Scene, Move on's sheet, Components), 07 (if ⚑ 2 adds a field), 09 (lines in `docs/09-new/claude-project-thread-bbnkxq.md`).
