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
| sl-1 | **A player's Move on moves nothing: the caller's tap tells the GM.** The caller's tap on a way sends the GM an ask (05 Requests: a card in Waiting for you, "Wenna, the caller: move on", the place, the way and its time) and the GM's toast says so; the party moves only when the GM taps Move on that card, which runs the GM's move as built (a locked way still asks, elb-6). The caller's toast reads "Asked the GM", with Undo taking the ask back. Another player's tap opens a pop-up naming the caller (Claude's reading of "when the caller taps"). New: today a player's tap writes nothing and tells nobody (pw-1, `src/app/PlayersWhereTo.tsx`). | "when the caller taps a move it notifies the gm. no movement is triggered currently by the party." (9 Dec, 18:34 UTC, on ⚑ 1) | 81-3 |

## ⚑ To rule, one at a time

| # | Question | Recommended |
|---|---|---|
| ⚑ 2 | F-003: what goes under "Activities" when the setting's common ones move to Common? | to ask after ⚑ 1 |
| ⚑ 3 | F-013: where the second step's words go (Takes, Then, the crossing line); the lock keeps its question | as drawn on 81-4 |
| ⚑ 4 | Players' Knowledge: always on the place tile, named "Knowledge", saying so when nothing is shared | as drawn on 81-6 |
| ⚑ 5 | The critique's findings 1 to 6 (page 81) | leans on the page |

Docs to update (after the rulings): 03 (who may move the party), 05 (Move on, "Where to?", the players' Scene, Activities, Knowledge), 06 (the players' Scene, Move on's sheet, Components), 07 (if ⚑ 2 adds a field), 09 (lines in `docs/09-new/claude-project-thread-bbnkxq.md`).
