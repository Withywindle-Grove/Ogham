---
status: pending
milestone: December first play (the scene loop, loop 7: F-001 players' half, F-002, F-003, F-013)
absorbed-into: —
supersedes: —
---

# The scene loop, sitting A (2026-12-09)

Intent: `docs/intents/scene-loop-2026-12-09.md`. Mockup: `docs/design/mockups/december/81-scene-loop-sitting-a.html` (frames 81-1 to 81-6, 81-P1 to 81-P3). Read with: la-1, la-2, la-6, la-7, la-13, la-14, la-15 (page 79, the players' Scene and the toast); fx3-1 (no way back to an arrival place, F-015), fx3-5 (no empty place card), fx3-7 (centred pop-ups); elb-6 (a locked way's question) and elb-12 (the crossing line), encounter loop B; pw-1 and mc-28b (what a player's way list holds today); p4s-2 and sf-10 ("What everyone knows").

## Approvals

- **Page 81 APPROVED 9 Dec 2026**: tablet by Francis (card "Approve", 18:54 UTC); phone (81-P1 to 81-P3) approved by Claude after the audit (on the page). Sitting A is closed; next, Francis types /to-spec.
- 81-5, the common activities' pop-up: "good" (Francis, 9 Dec 18:46 UTC).
- 81-2, the players' Move on sheet (tablet): APPROVED by Francis, 9 Dec 2026 18:37 UTC ("approved", pinned on 81-2).

## Facts checked (9 Dec)

- A player's tap on a way moves nothing today: its pop-up says the GM moves the party (`src/app/PlayersWhereTo.tsx`, pw-1).
- The players' Activities box shows the setting's common player actions only (`exploration.playerActions`, 07; `src/app/PartyGroups.tsx`, `PlayersActivities`). No pack field gives a place its own activities.
- Players' "What everyone knows" shows only once a section is shared (`src/app/PlayersPlaceCard.tsx`, `usePlayersKnowledge`): with nothing shared there is no button (F-001).
- Encounter loop B puts the crossing line and the lock question on Move on's second step (elb-12, elb-6; not on `main` yet).

## Ruled

| # | Ruling | Francis | Frame |
|---|---|---|---|
| sl-1 | **A player's Move on moves nothing: the caller's tap tells the GM.** The caller's tap on a way sends the GM an ask (05 Requests: a card in Waiting for you, "Wenna, the caller: move on", the place, the way and its time) and the GM's toast says so; the party moves only when the GM taps Move on that card, which runs the GM's move as built (a locked way still asks, elb-6). The caller's toast reads "Asked the GM", with Undo taking the ask back. Another player's tap opens a pop-up naming the caller (Claude's reading of "when the caller taps"). New: today a player's tap writes nothing and tells nobody (pw-1, `src/app/PlayersWhereTo.tsx`). | "when the caller taps a move it notifies the gm. no movement is triggered currently by the party." (9 Dec, 18:34 UTC, on ⚑ 1) | 81-3 |
| sl-2 | **Amends la-7 on the players' Scene: the Marching tile goes.** No Saved orders on the players' Scene (it stays on the marching order's own card, as built). The caller tile takes the row. Rest shows on the turn tile only while the rules say rest is due ("▲ Rest due now" and Rest, with the tent icon and no "…"; Francis, 18:39 UTC, on 81-1 R), opening the built shared rest flow (B5). | "this whole section feels a bit strange, the buttons dont occupy the full space "saved orders" is unnecessary, and players may not be able to rest at all times." (9 Dec, 18:37 UTC, pinned on 81-1) | 81-1, 81-1 R |
| sl-3 | **The place's own rule icon buttons and Move on's footprints stand beside the name**, as built on the GM's page (mc-49; ⚑ 2 of the GM's place page). | "for area-specific rules like "somone fell in" we have a button. Move on button is missing it's icon" (9 Dec, 18:36 UTC, pinned on 81-1) | 81-1, 81-P1 |
| sl-4 | **Amends sl-2: the second tile returns beside the caller as "The adventure"**, its name and one Rules button that opens the adventure's rules loaded into the campaign (the adventure pack's rules, read in play as every pack's own, setting-in-play). | "return the second box - but a "rules" button which brings up the adventure rules loaded into the campaign." (9 Dec, 18:39 UTC, pinned on 81-1) | 81-1 |
| sl-5 | **Common sits at the head of the Activities tile**, not on the place tile: it opens the setting's common activities as one pop-up, grouped as the pack groups them (81-5). The place tile keeps Knowledge and Rules. | "still looking for the "common activities" pop up sheet linked from "activities"" (9 Dec, 18:40 UTC, pinned on 81-1) | 81-1, 81-5 |
| sl-6 | **Amends sl-5: no Common button.** An open book icon button stands beside the "Activities" heading; a tap opens the common activities' pop-up (81-5, its look kept). | "Common pop up is good but there shouldn't be a "common" button - but an open book icon next to "activities" tapping it opens the common sheet" (9 Dec, 18:46 UTC) | 81-1, 81-5 |
| sl-7 | **Amends sl-6 and, for this one icon, la-3: the open book beside "Activities" is a bare icon**, no fill, no edge; its tap target stays 44 px. | "Just the book icon, no box around it. The box crowds the tile." (9 Dec, 18:48 UTC) | 81-1, 81-P1 |
| sl-8 | **A place lists its own activities** under the Activities heading (81-1): a new pack field on a place, in the shape of the common activities' entries (07, `exploration.playerActions`: id, name, group, text, source), each opening its words as the common ones do. With none, the tile shows only the heading and the book. The Pack Creator fills it in each adventure pack (a pack-format change: 07, `docs/pack-checker.md`, 11). The field's name is the spec's. | "A place should list its own activities yes" (9 Dec, 18:48 UTC, on ⚑ 2; card option B) | 81-1 |
| sl-9 | **Move on has no second step (F-013): the GM's tap on a way moves at once, with Undo** (la-6's toast). The way button keeps its time; the place's row carries "Then a roll on …" where the move puts a check, and the crossing line where the step changes (elb-12), one muted line each, only when they apply; the toast repeats them. A locked way still asks "Do they get through?" in its own pop-up (elb-6). Replaces the "Takes / Then" step with Back and Move. | Card, 9 Dec 18:52 UTC: "A. On the row, as drawn" | 81-4, 81-4 L, 81-4 T, 81-P3 |
| sl-10 | **Amends sl-4: the second tile holds only the Rules button**, no title and no adventure name; more buttons may join it later. | "just the rules button for now. we may add other buttons later. i dont need the filler headers" (9 Dec, 18:52 UTC, pinned on 81-1) | 81-1 |
| sl-11 | **Players always see Knowledge on the place tile**, named "Knowledge" (the GM's word; replaces "What everyone knows", p4s-2, sf-10). With nothing shared it opens "Nothing shared with you here yet. The GM shares what you learn."; with sections shared it lists them as built. | Card, 9 Dec 18:53 UTC: "A. Always, as drawn" | 81-1, 81-6 A, 81-6 B |
| sl-12 | **The two Rules buttons are named apart:** the place tile's is "Area Rules" (the place's and its Area's rules, as built); the second tile's is "Campaign Rules" (the adventure's rules loaded into the campaign, sl-10). Applied to the approved page after the approval, at Francis's word. | "we have two rules buttons. the top left rules is "Area Rules" the right button is "Campaign Rules" they need to be distinguishable" (9 Dec, 18:55 UTC) | 81-1, 81-P1 |

## ⚑ To rule, one at a time

| # | Question | Recommended |
|---|---|---|
| — | All ruled. The critique's findings 1 to 6: 1 settled by sl-1, 2 moot (sl-6), 3 the GM's toast "Wenna asks to move on" (drawn in words, no Undo on the GM's), 4 ruled by sl-9, 5 and 6 as built | — |

Docs to update (after the rulings): 03 (who may move the party), 05 (Move on, "Where to?", the players' Scene, Activities, Knowledge), 06 (the players' Scene, Move on's sheet, Components), 07 (if ⚑ 2 adds a field), 09 (lines in `docs/09-new/claude-project-thread-bbnkxq.md`).
