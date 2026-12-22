---
status: built, merged to `main` 2026-12-16 as 76ac2c95 (PR #1056). Departures: see "Built, with departures" at the foot; sitting C ruled the flags on 2026-12-16 (sc-1 to sc-8, below). Written 2026-12-09 from the `/to-spec` step (Francis typed it in the sitting's thread, after page 81's approval at 18:54 UTC). No interview: everything below was ruled at sitting A. The test seams agreed by Francis on 2026-12-09 ("Yes, the four seams"; Further Notes, "Seams").
loop: the scene loop (loop 7 of Francis's order of 8 Dec: after the encounter steps loop, before level-up; one spec)
parent: #907
rulings: docs/design/rulings/scene-loop-a-2026-12-09.md (sl-1 to sl-12); 09 lines in docs/09-new/claude-project-thread-bbnkxq.md. Earlier rulings read with them: la-4, la-6, la-7, la-13 (page 79, the players' Scene, the toast); mc-42, mc-42a, dp-4 (a proposed way's sheet and its queue, page 12); pw-1 (first play: a player's tap moves nothing; replaced by sl-1); mc-28b (what a player's ways hold); mc-49 (a place rule's icon button); mc-76 (the caller); p4s-2, sf-10, fxl-3 (shared knowledge); elb-6, elb-12 (encounter loop B: the lock's question, the crossing line); fx3-1 (no way back to an arrival place); B5 (rest as a shared flow); DG10 (the common player actions)
intents: docs/intents/scene-loop-2026-12-09.md (F-001 players' half, F-002, F-003, F-013)
mockups: december/81-scene-loop-sitting-a.html, approved 2026-12-09 (Francis the tablet; Claude the phone, after the audit). Where a frame and a ruling differ, the ruling wins (sl-12 renamed the two Rules buttons after the approval, at Francis's word)
order: builds start after encounter loop B, fixes loop 3 and the look of the app are on `main` (they change the same files: Move on's parts, the players' Scene, its tiles)
migrations: three, all on Home One: the caller's ask, a new request kind (20261210230000, #909; fix forward 20261210233000, the ask's group), and the place card's own activities for players (20261213060000, #915)
tickets: #909, #910, #911, #912, #913, #914, #915 (sitting B answered 2026-12-09: sb-1 to sb-3); added after: #1055 (the move toast's second line), #1128 (the marching order as circles only). Follow-ups, open: #1275, #1268, #1283, #1284
---

# Spec: the scene loop (the players' Move on, Activities, Knowledge, Move on in one tap)

Players stop reading a "Where to?" list that does nothing. The caller taps Move on, as the GM does, and the GM is asked. The GM's own Move on moves in one tap, with Undo. The players' Scene shows only what is particular to the place: its own activities, with the common ones one tap away; Knowledge is always there. Every example is invented ("Wenna Rook", "Saltmere Fen", "3. The Sunken Mill").

## Problem Statement

At the table on 8 Dec (F-001, F-002, F-003, F-013) the players' Scene showed a "Where to?" list of cards whose way buttons only said that the GM moves the party. The Activities box listed every common door and search action as large buttons and filled the column. Players had no Knowledge button until the GM shared something, so they did not know where shared things would appear. The GM's Move on asked a second time (a "Takes … Then …" step with Back and Move) before the party moved, an extra tap on the most frequent action. The players' Scene also carried a Marching tile with Rest and Saved orders that the players did not need, and players cannot always rest.

## Solution

**The players' Move on** (sl-1, sl-3; 81-1, 81-2, 81-3). The place tile carries the place's own rule icon buttons and Move on (the accent, with its footprints) beside the place's name, as the GM's page does. "Where to?" leaves the players' Scene. Move on opens the GM's sheet less its two GM rows ("Somewhere else…", "End expedition"): each way on, its place as players read it ("4. Unexplored", or its name once explored), its way buttons with their time. A tap moves nothing:
- The **caller's** tap asks the GM. The caller's toast reads "Asked the GM: 4. Unexplored" with "Climbing, 2 turns · the GM moves the party", and Undo takes the ask back.
- **Another player's** tap opens a short pop-up: "Wenna Rook moves the party. Wenna is the caller. Her tap tells the GM where the party wants to go."
- The **GM** gets the ask as a proposed way: the proposal's sheet and its waiting card ("Wenna, the caller: move on", the place, the way and its time). The GM's Move on that card makes the GM's move as built; a locked way asks "Do they get through?" first.

**The GM's Move on in one tap** (sl-9; 81-4, 81-4 L, 81-4 T). The GM's tap on a way moves the party at once. The toast says where, the way and its time, and what follows, with Undo. The place's row in the sheet carries "Then a roll on Encounters in the fen" where the move puts a check, and the crossing line ("Changes to Wilderness, as Saltmere Fen is played") where the step changes; each is one muted line, shown only when it applies. A locked way keeps its own pop-up and question.

**Activities** (sl-5 to sl-8; 81-1, 81-5). The Activities tile has the heading "Activities" with a bare open-book icon beside it; a tap on the book opens the setting's common activities as one pop-up, grouped as the pack groups them, each opening its words. Under the heading stand only the place's own activities, a button each, each opening its words. A place with none shows the heading and the book only. A place's own activities are a new pack field, filled by the Pack Creator.

**Knowledge** (sl-11; 81-6). Players always see Knowledge on the place tile, beside Area Rules. With nothing shared it opens "Nothing shared with you here yet. The GM shares what you learn."; with sections shared it opens them as built.

**The right column** (sl-2, sl-4, sl-10, sl-12; 81-1, 81-1 R). The Marching tile goes. The caller's tile (its banner mark) sits beside a tile that holds only a "Campaign Rules" button, which opens the rules loaded into the campaign. The place tile's Rules becomes "Area Rules". Rest shows on the turn tile, with the tent icon, only while rest is due ("▲ Rest due now"), and opens the built shared rest flow. Saved orders stays on the marching order's own card.

## User Stories

**The caller moves on**
1. As the caller, I want a Move on button beside the place's name, so that I find it where the GM finds it.
2. As the caller, I want Move on to list each way on from here with its time, so that I can say where we go.
3. As the caller, I want unexplored places to read "4. Unexplored", so that I see the map number and nothing the GM has not shown.
4. As the caller, I want a place we have explored to read by its name, so that I know where it leads.
5. As the caller, I want no "Somewhere else…" and no "End expedition" in my sheet, so that I see only real ways.
6. As the caller, I want the arrival place left out once we have left it (fx3-1), so that I am not offered a way back that does not exist.
7. As the caller, I want my tap on a way to tell the GM at once, so that nobody has to call across the table.
8. As the caller, I want a toast that says the GM was asked, so that I know the party has not moved yet.
9. As the caller, I want Undo on that toast, so that a wrong tap is taken back before the GM answers.
10. As the caller, I want to ask again with another way, so that a change of plan replaces the first ask.
11. As the caller, I want my ask to disappear once the GM moves the party, so that nothing old waits.
12. As the caller, I want my ask to disappear when the GM moves the party somewhere else, so that a stale ask is not answered later.
13. As the caller, I want a locked way to be asked like any other, so that I never learn of a lock the GM has not shown.

**Other players**
14. As a player who is not the caller, I want Move on too, so that I can see the ways on.
15. As a player who is not the caller, I want a tap on a way to tell me who moves the party, so that I know to speak to the caller.
16. As a player with no caller in the campaign, I want a tap on a way to say that the GM chooses a caller, so that I am not stuck.
17. As a player, I want the caller's ask to show on my screen too, so that everyone sees where the party is going.

**The GM**
18. As the GM, I want the caller's ask to open its proposal sheet by itself, so that I see it at once.
19. As the GM, I want a waiting card for an ask I closed without answering, so that I can come back to it.
20. As the GM, I want Move on that card to make my move as built (time, checks, lights, encounter check), so that the rules are kept.
21. As the GM, I want "Not now" to leave the ask waiting, so that I can finish something first.
22. As the GM, I want a toast when the caller asks, so that I notice it even with another sheet open.
23. As the GM, I want my own tap on a way to move the party at once, so that a move is one tap.
24. As the GM, I want the toast to say where, how long and what follows, with Undo, so that a wrong tap costs nothing.
25. As the GM, I want "Then a roll on Encounters…" on the row before I tap, so that I know a roll follows.
26. As the GM, I want the crossing line on the row, so that I know the step changes before I tap.
27. As the GM, I want a locked way to still ask "Do they get through?", so that a real choice is never skipped.
28. As the GM, I want rows with no check and no crossing to stay one line, so that the sheet stays short.
29. As the GM, I want "Somewhere else…" and "End expedition" kept in my sheet, so that I keep my free jump and my way out.

**Activities**
30. As a player, I want the common activities behind one book icon, so that they do not fill my screen.
31. As a player, I want the common activities grouped as the pack groups them ("Doors", "Searching"), so that I find one fast.
32. As a player, I want each common activity to open its words, so that I read the rule without the book.
33. As a player, I want the place's own activities as buttons under the heading, so that I see what is particular to this place.
34. As a player, I want each of the place's own activities to open its words, so that I know what it does.
35. As a player at a place with no activities of its own, I want only the heading and the book, so that nothing empty takes room.
36. As a pack writer, I want a field on a place for its own activities, in the shape of the common ones, so that I write them once.
37. As a Pack Creator, I want the pack checker to name a malformed place activity, so that I fix it before import.

**Knowledge, rules, rest**
38. As a player, I want Knowledge always on the place tile, so that I know where shared things will appear.
39. As a player, I want Knowledge with nothing shared to say so, so that I know nothing is missing.
40. As a player, I want Knowledge with sections shared to list them as today, so that nothing I read changes.
41. As a player, I want "Area Rules" and "Campaign Rules" named apart, so that I open the right one.
42. As a player, I want Campaign Rules to open the rules loaded into the campaign, so that I read them at the table.
43. As a player, I want the place's rule icon buttons beside its name, so that "someone fell in" is one tap away.
44. As a player, I want Rest on the turn tile only while rest is due, so that I am not offered what the rules do not allow.
45. As a player, I want Rest to open the shared rest flow I know, so that resting works as before.
46. As a player, I want no Saved orders on my Scene, so that the screen stays calm.

## Implementation Decisions

**What is already built (no work)**
- The players' ways on, read through the database's narrow answer (`loadWaysOn`, `src/modules/library/waysOn.ts`; `playersDestinationsOf`, `src/modules/expedition/playersWays.ts`), which sends no hidden way, unshown name or obstacle (mc-28b).
- The players' "Where to?" list and the pop-up a tap opens: the list left the Scene with #914; the pop-up (`TravelPopUp`, `wayTapWords`, `WhereToLine`) was removed with its tests by `tests-1056-cleanup`. `PlayersWhereTo.tsx` now holds the players' Move on (`PlayersMoveOn`); `WhereTo` stays for the gallery.
- The GM's Move on sheet, its second step and its wiring (`MoveOnSheet`, `WayBody`, `MoveSummary`, `src/ui/MoveOnParts.tsx`; `MoveOnWiring`, `src/app/MoveOn.tsx`); encounter loop B adds the lock block and the crossing line to that step (elb-6, elb-12; on `encounter-loop-b`, not yet on `main`).
- A proposed way's sheet, its waiting card and its queue, drawn and tested but never fed (`ProposalSheet`, `ProposalsWaiting`, `src/ui/MoveOnParts.tsx`; `MoveQueue`, `proposalArrives` and the rest, `src/modules/expedition/moveOn.ts`); pw-1 left proposing off for first play.
- Requests: one record and one card per "a player asks, the GM answers", with withdraw and Undo (`request.send`, `request.withdraw`, `request.answer`, `src/modules/requests/requests.ts`; the `requests` table and `send_request`, `supabase/migrations/20261101090000_m5_requests.sql`). Its kinds are a closed list checked by the table.
- The caller, a campaign setting (`caller`, 04; `callerOf`, `src/app/partyCircles.ts`; `CallerBanner`, `src/app/CallerBanner.tsx`).
- The setting's common player actions and their reader (`readPlayerActions`, `activitiesWithRules`, `src/modules/expedition/playerActions.ts`) and the players' Activities box (`PlayersActivities`, `src/app/PlayersScenePage.tsx`, mounted by `PartyGroups`, `src/app/PartyGroups.tsx`).
- "What everyone knows" and the place's rules on the players' place card (`PlayersPair`, `usePlayersKnowledge`, `src/app/PlayersPlaceCard.tsx`); the place rule icon buttons (`PlaceRuleButtons`, `src/app/PlaceRules.tsx`).
- The shared rest flow (`RestPrompt`, `src/app/RestPrompt.tsx`; 05 Rest, B5).
- Browsing the campaign's rules read-only (05 "Browsing setting rules": players' ⋯ → Setting rules).

**SC1. The caller's ask (a proposal)** (sl-1; 81-2, 81-3)
- A new request kind, `moveOn`, joins the closed list (a migration: the table's check, and `send_request` refusing it unless the asking character is the campaign's caller). Its prompt holds what the player's own ways list holds: the far end's id as the player reads it, the way's index or `by`, the way's words and time. Nothing the player cannot read goes in it.
- The ask is a party request: the GM and every player of the group read it (as the party's requests are read today).
- One ask at a time: a new ask from the caller withdraws the one waiting. A GM move (from the ask or not) answers or withdraws every waiting `moveOn` ask for that group, so nothing stale waits.
- `request.send` with kind `moveOn` is allowed only to the owner of the caller character; `permissionCases` gains its allowed and refused cases.
- The GM's side shows waiting `moveOn` requests as a card in Waiting for you (frame 81-3 C, as built: `CallerAsks`), "Not now" leaves it waiting; the built proposal sheet opens only for a way whose lock the GM decides. (The first draft fed the built `MoveQueue` and `ProposalsWaiting`; see "Built, with departures".) The GM's Move (or Yes on a locked way) runs the GM's move as built, then answers the request. No (on a lock) answers it with No.
- The caller's toast (la-6): "Asked the GM: <place as read>" / "<way>, <time> · the GM moves the party", Undo = withdraw. The GM's toast: "Wenna asks to move on", no Undo.

**SC2. The players' Move on** (sl-1, sl-3; 81-1, 81-2, 81-3 B, 81-P1, 81-P2)
- The players' place tile carries the place's rule icon buttons and Move on (the accent, the footprints) beside the name, as the GM's head does; on a phone Move on goes full width under the name.
- Move on opens the players' sheet: the built `MoveOnSheet` fed with the players' destinations (`playersDestinationsOf`), without "Somewhere else…" and "End expedition"; the arrival place stays out once left (fx3-1).
- The caller's tap sends SC1's ask. Another player's tap opens a pop-up naming the caller; with no caller, the pop-up says "The GM chooses a caller" and sends nothing (sb-1). A tap from the GM's "view as a player" (⚑ 17 of the GM's view) sends nothing.
- `PlayersWhereTo`'s list leaves the players' Scene (the file keeps the players' Move on); its tap pop-up (`TravelPopUp`) is replaced by the caller pop-up and removed.
- Before anything of the place is shown (mc-50), Move on still opens, with the ways the player may read (none: "No way on from here that you know of.").

**SC3. Move on in one tap** (sl-9; 81-4, 81-4 L, 81-4 T, 81-P3)
- A tap on a way button in the GM's sheet makes the move at once (the body of today's Move). The second step (`WayBody`, `MoveSummary`) stays only for a way with an obstacle the GM decides (the lock, elb-6) and for a proposal's sheet.
- The GM's destination row gains, under its built lines, "Then <what the move puts on the card>" where the move puts a check, and the crossing line where the step changes (elb-12's words); each only when it applies.
- The move's toast (la-6): "Moved to <place>" / "<way>, <time> · then <what follows>", Undo as built for a move.

**SC4. A place's own activities** (sl-8; 81-1)
- 07 gains a field on a place (a `locations` entry) and on an Area (sb-2): a list of activities in the shape of `exploration.playerActions` entries (`id`, `name`, `group`, `text`, `source`). The field's name is chosen by the ticket and written into 07 and `docs/pack-checker.md`. Player-readable: the importer keeps it as written; the players' read of a shown place carries it.
- A reader returns a shown place's own activities, then its Area's own activities (sb-2), for the players' Scene. A hidden place's activities never reach a player.
- `npm run pack:check` notes an activity with no `name`, no `text` or a duplicate `id` within its place.
- `11` gets the gap closed or opened as the ticket finds (F-003).

**SC5. The Activities tile** (sl-5, sl-6, sl-7; 81-1, 81-5)
- `PlayersActivities` becomes the Activities tile: the heading "Activities" and a bare open-book icon button beside it (44 px target, no fill, no edge; its label "Common activities"); under them the place's own activities (SC4) as buttons in the pack's order, each opening its words in the built rule sheet, then the Area's own (sb-2), with no extra header.
- The book opens one pop-up of the setting's common activities, grouped by `group` as `groupActions` groups them, each a row that opens its words.
- No common activities and no own activities: no tile. Own activities only: no book. Common only: the heading and the book.

**SC6. Knowledge, the two Rules, Rest** (sl-2, sl-4, sl-10, sl-11, sl-12; 81-1, 81-1 R, 81-6)
- The players' place tile's buttons are Knowledge and Area Rules, one group (la-4). Knowledge always shows; with nothing shared its pop-up says "Nothing shared with you here yet. The GM shares what you learn." The words "What everyone knows" are replaced by "Knowledge" everywhere players see them (the button, the list's title, a section's fallback heading).
- The right column: the caller tile beside a tile holding only "Campaign Rules" (the scales icon), which opens the players' read-only rules browser for the whole campaign, as built (05 "Browsing setting rules"; sb-3); the marching order across, as la-13. The Marching tile (Rest, Saved orders) is not drawn on the players' Scene.
- The turn tile shows "▲ Rest due now" and Rest (the tent icon, no "…") only while the rules say rest is due; Rest opens the built rest prompt. Otherwise the tile is as la-7 draws it.

**Docs** (each ticket for its part): 03 (Requests: the caller's ask), 04 (the `moveOn` request kind), 05 (Move on, "Where to?", the players' Scene, Activities, Knowledge, Rest), 06 (the players' Scene, Move on's sheet, the Activities tile, Components: Proposal sheet now used), 07 and `docs/pack-checker.md` (SC4's field), 11 (F-003's gap).

## Testing Decisions

- A good test reads what a person sees or what the database allows, never how a part is built inside. Each test's purpose is written first as a plain sentence.
- **Seam 1, the pack reader** (Vitest): an invented pack with a place's own activities; the reader returns them in order; a place without them returns none; the checker's three notes. Prior art: `src/modules/expedition/playerActions.test.ts`.
- **Seam 2, the commands and the database**: `request.send` with `moveOn` allowed for the caller's owner, refused for another player and for the GM (`src/testing/permissionCases.ts`); a database test that `send_request` refuses `moveOn` from a non-caller, that every player of the group reads the ask, and that its prompt holds nothing hidden; a new ask withdraws the old one; a GM move clears waiting asks. Prior art: `supabase/tests/` request tests, `src/modules/requests/requests.test.ts`. The database test runs on Home One.
- **Seam 3, the drawn screens** (Testing Library): the players' place tile (Move on, rule icons, Knowledge always, Area Rules); the players' sheet without the GM rows; the caller's tap sends, another player's tap names the caller, no caller says so; the GM's tap on a way moves with no second step; a locked way still asks; the row's "Then …" and crossing lines only when they apply; the Activities tile's three states; Rest only while due. Prior art: `src/app/playersWhereTo.test.tsx`, `src/app/moveOnWiring.test.tsx`, `src/app/playersActivities.test.tsx`, `src/app/gmPlacePage.test.tsx`.
- **Seam 4, the layout suite** (real browser, WebKit, `--workers=2`): page 81's frames at 1180 and 375 px, light and dark, with a 45-letter place name and 999 turns; the bare book's 44 px target; the toast with Undo. Prior art: `tests/layout/` place and Move on specs.
- No real book's words, names or numbers in any test (hard rule 2).

## Out of Scope

- The fault half of #816 (an Area's empty knowledge): fixes loop 3.
- The GM's place page beyond Move on's sheet (la-8, fixes loop 3).
- The encounter steps (loop 6).
- Filling the new field in the packs: the Pack Creator's job, after this spec merges.
- Proposals from any player but the caller; a vote on where to go.
- Saved orders anywhere but the marching order's own card.

## Further Notes

**Seams** (agreed by Francis on 2026-12-09, 18:58 UTC: "Yes, the four seams"): four existing seams, no new one: 1 the pack reader, 2 the commands and the database, 3 the drawn screens, 4 the real-browser layout suite.

**Sitting B** (answered by Francis on 2026-12-09, by card)
- sb-1 (⚑ 1, 19:09 UTC): with no caller set, a player's Move on tap opens a pop-up "The GM chooses a caller" and sends nothing.
- sb-2 (⚑ 2, 19:10 UTC, against the recommendation): a place shows its Area's own activities too, after the place's own. The field goes on an Area as well as a place.
- sb-3 (⚑ 3, 19:15 UTC): Campaign Rules opens the whole campaign's read-only rules browser, as built.

**Sitting C** (Francis, 2026-12-16; 09, 2026-12-16, `sc-1` to `sc-8`; each flag ruled)

| Ruling | Says | Touches this spec |
|---|---|---|
| sc-1 | With only a caller's ask waiting, the GM's Notices opens Scene | SC1 (the GM's side) |
| sc-2 | The place's words come above Knowledge and Area Rules (81-1, 81-P1); a town's card keeps the pair above its words (54-1) | SC6 |
| sc-3 | Move on the ask card stays the accent; 81-3 C is superseded on that point | SC1 (the GM's side) |
| sc-4 | The line under an explored place on the players' sheet (81-2, 81-P2): not built, #1275 | SC2 |
| sc-5 | A split player's Scene stays as built; a redrawn one is not built, #1283 | SC2, SC5, SC6 |
| sc-6 | Story 17 (the ask on the other players' screens): yes; not built, #1268 | SC1, story 17 |
| sc-7 | #1128's circles and their tap pop-up approved as built | Right column |
| sc-8 | A wounded or downed mark on the circles: yes; not built, #1284 | Right column |

**Tickets** (filed 2026-12-09 after Francis approved the breakdown at 19:08 UTC; sub-issues of #907, native blocked-by links): SL1 #909 the caller's ask, data and rules; SL2 #910 the GM's Move on in one tap; SL3 #912 a place's own activities in the pack; SL4 #913 Knowledge, Area Rules, Campaign Rules, Rest; SL5 #914 the players' Move on and the caller's ask (blocked by #909, #913); SL6 #911 the GM gets the caller's ask (blocked by #909, #910); SL7 #915 the Activities tile (blocked by #912, #914). #913, #914 and #915 share the players' Scene and go in that order; #910 and #911 share Move on's wiring.

**Order.** SC4 (pack field, reader, checker) and SC1's migration (Home One) go first and share no file. SC1's commands and the GM's queue follow the migration. SC3 (the GM's one tap) touches only Move on's parts and can go beside them. SC2 needs SC1 and SC3 (the same sheet). SC5 needs SC4. SC6 is independent of the rest but shares the players' Scene with SC2 and SC5: it goes after look of the app's LA-T6 and before or after them, never at once.

**Fragile.** The proposal parts were built for mc-42 and never fed: their words ("Wren proposes") may need sl-1's ("Wenna, the caller: move on"); the ticket checks them against 81-3 C. Encounter loop B's changes to the second step must be on `main` before SC3 starts.

## Built, with departures

PR #1056 (tickets #909, #910, #911, #912, #913, #914, #915, #1055, #1128; review fix rounds `fix-1056-review`, `tests-1056-cleanup`, `fix-1056-delta`). Three migrations. Departures that a later round or sitting C reversed are left out: the plain-way step's removal covers #910's toast (built by #1055), the pair's place (sc-2) and the ask's accent (sc-3). Still open: #1275 (sc-4), #1268 (sc-6, story 17), #1283 (sc-5), #1284 (sc-8).

| Spec line | Built as | Where |
|---|---|---|
| SC1: "`send_request` refusing it" | The caller-only rule is a before-insert trigger on `requests`, so a direct insert cannot walk round it; it also sets the group to the caller's own and keeps the six prompt fields (fix forward 20261210233000) | `supabase/migrations/20261210230000_sl1_909_caller_ask.sql:60` |
| SC1: "the GM and every player of the group read it" | The read policy on `requests` widens for `moveOn`, for a player with a character in play in the caller's group | `supabase/migrations/20261210230000_sl1_909_caller_ask.sql` |
| SC1: "`request.send` allowed only to the owner of the caller character" | Allowed reads the kind, the actor and a new `callerId` input; the GM is refused | `src/modules/requests/requests.ts:296` |
| SC1: "answers or withdraws every waiting ask" | Answers only (Yes for the ask moved by, No for the rest), as the database lets a GM answer a player's request but not withdraw it; Move on does it inside the move's request, so its Undo reopens them | `src/modules/expedition/placeMove.ts:121`, `src/modules/expedition/moveOnAsks.ts:19` |
| SC1: same | Where now? answers in a request of its own (inside the move it gave the caller a log line naming no place), so its Undo does not reopen the ask; travel's Move… closes none | `src/modules/expedition/placePlay.ts:704` |
| SC1: "runs the GM's move as built, then answers the request" | The move carries the ask's id (`MoveRequest.ask`, `place.moveOn`'s `ask`), so that ask is answered Yes and the others No (review fix lines 1, 2) | `src/app/CallerAsks.tsx:92`, `src/app/sceneMove.tsx:57` |
| SC1: the GM's side "feeds the built `MoveQueue`", the proposal sheet "opens by itself" | An item of Waiting for you (kind `way`, frame 81-3 C): Not now and Move; `ProposalSheet` opens only for a lock the GM decides; `MoveQueue` is not used. It comes last in the panel's order, so it opens by itself only when nothing else waits | `src/app/CallerAsks.tsx:140`, `src/modules/expedition/waitingModel.ts:15` |
| SC1: Not now "leaves it waiting" | Kept on this device while the page is open; a reload brings the card back | `src/app/CallerAsks.tsx:67` |
| SC1: the GM's toast | No toast when an ask comes: it waits in Notices. Its card names the caller by the first word of the character's name ("Wren" of "Wren of the Lantern Wardens") | `src/app/CallerAsks.tsx:7`, `src/modules/expedition/callerAsk.ts:39` |
| SC1 / frame 81-3 C: Not now and Move both plain | Move is the accent while the ask holds the page's (st-2); settled by sc-3 | `src/ui/MoveOnParts.tsx:665` |
| SC1: the GM's Notices | With only an ask waiting it opens Scene, once every read of what waits is in (sc-1; a review's Important fix) | `src/app/WaitingPopUps.tsx:74` |
| SC1, story 17: the ask on the other players' screens | Not built: `mine()` keeps the requester's own and party requests and no player screen draws a waiting `moveOn`; ruled yes (sc-6), #1268 is open | `src/modules/requests/requests.ts:204` |
| SC1: the caller's toast "<way>, <time> · the GM moves the party" | No toast when the ask is sent, since page 92 (nfg-7h): the player's "Sent to the GM" card shows it, with Cancel; only a refusal is a toast | `src/app/PlayersWhereTo.tsx:166` |
| SC2: the pop-up for another player's tap (81-3 B "Her tap") | Names the caller twice ("Wenna is the caller. Wenna's tap tells the GM…"): the app knows no pronouns. The no-caller and GM's-view pop-ups' words are the build's own (sb-1, ⚑ 17 name the rule only) | `src/app/PlayersWhereTo.tsx:81`, `:83`, `:86` |
| SC2: Move on beside the name (81-1) | Move on stands last, after the rule's icons and the picture button; at 1024 px the three go on one line under the name | `src/app/PlayersWhereTo.tsx:182` |
| SC2: Move on is the accent | Plain while the prompt slot holds the accent (rest due) and on every card but the first of a split player (one accent a screen, hard rule 7) | `src/app/PartyGroups.tsx:744`, `src/app/PromptSlot.tsx:106` |
| SC2: the players' sheet "the GM's sheet less its two GM rows" (81-2) | The GM's way buttons as built (their widths, 20 px words), not the old list's fixed 96 px buttons | `src/ui/MoveOnParts.tsx` (`MoveOnSheet`) |
| SC2: a line under an explored place (81-2, 81-P2) | Not built: the players' ways read sends no words for it; ruled yes (sc-4), #1275 is open | `src/modules/library/waysOn.ts` |
| SC2: a split player's Scene | One Activities tile and one turn tile for the page, from the first group's place; Move on is the accent on the first card only; kept as built (sc-5); #1283 is open | `src/app/PartyGroups.tsx:767`, `:835` |
| SC3: the row's "Then …" and crossing lines | Read from the row's first way; where two ways to one place differ (one passes a place with its own check) the row says the first way's, the toast and the move the tapped way's | `src/ui/MoveOnParts.tsx:477` |
| SC3: a locked way "keeps its own pop-up" (81-4 L) | The step encounter loop B built (the "Locked: …" block, Takes and Then, "Do they get through?"), not 81-4 L's words; the way button carries no lock mark, the lock says itself on the row | `src/ui/MoveOnParts.tsx:375` |
| SC3: the toast's second line (81-4 T) | "<way>, <time>. Then <check>." (a full stop for the dot, a capital Then); an obstacle's extra turns join the time ("3 hours and 1 turn" where the way's unit is not the turn); the first line stays "Moved to <place>." | `src/app/sceneMove.tsx:66` |
| SC4: the field's name | `playerActions`, the common actions' own; the reader returns the place's, then its Area's | `src/modules/expedition/playerActions.ts:67` |
| SC4: "a hidden place's activities never reach a player" | The players' read sends the nearest Area above (any depth; none for an Area or a Region), each list only when non-empty, each entry holding `id`, `name`, `group`, `text`, `source`, `chance` with link marks as words (hard rule 5; review finding 1) | `supabase/migrations/20261213060000_sl7_915_place_activities_for_players.sql:95` |
| SC5: the own activities as small buttons (81-1) | One `ButtonGroup`, each button with the open-book mark (the app-wide button rules of 2026-12-11) | `src/app/PlayersScenePage.tsx:274` |
| SC5: the book's pop-up | Lists only the common actions that carry rule text; the book also shows before anything of the place is shown | `src/modules/expedition/playerActions.ts:78` |
| SC6: Knowledge "beside" Area Rules (81-1: no icon) | Knowledge keeps the open-book icon beside its word: the pair is a Button group whose buttons carry an icon (la-4). Not ruled at sitting C | `src/app/PlayersPlaceCard.tsx:128` |
| SC6: the pair's place | Under the place's words; a town's card keeps it above (sc-2) | `src/app/PlayersPlaceCard.tsx:146` |
| SC6: Knowledge with nothing shared (81-6 A) | The standard pop-up, one line in ink; with sections the Wide pop-up (81-6 B) | `src/app/PlayersPlaceCard.tsx:209` |
| SC6: "▲ Rest due now" (81-1 R) | Led by the warning sign, not a plain ▲ (06 rule 12); due includes "you pushed on" | `src/app/PlayersScenePage.tsx:183`, `src/app/SceneTime.tsx:3335` |
| SC6: Saved orders | Gone from the players' Scene tiles in this loop; FB-9 (#1379) then took Saved orders out of the whole app | `src/app/MarchingOrder.tsx:28` |
| SC6: Campaign Rules in the GM's view as a player | Opens nothing and says why ("Yours are in the Rules tab.") | `src/app/PlayersScenePage.tsx:338` |
| SC6: the words guide | "Rules" joins its capitalised words, for "Area Rules" and "Campaign Rules" | `src/ui/words.ts:15` |
| The right column: the marching order (#1128, no drawing; approved as built by sc-7) | Circles only, 64 px (56 px in a phone's column, three a line on a phone), on the GM's card too; the circle keeps its ring, halo and flame; the name, figures and statuses are in its label and the tap's pop-up (`CharacterOverview`, its order unchanged); no wounded or downed mark yet (#1284, sc-8) | `src/app/PartyCircle.tsx:59`, `src/app/PartyCircle.css:1` |
