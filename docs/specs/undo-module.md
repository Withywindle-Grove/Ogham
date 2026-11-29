---
status: built and merged 29 Nov 2026 (PR #241 into `main`, cafa1db); approved at sitting B, 29 Nov 2026; tickets #236, #237, #238 (parent #234); rulings ub-1 to ub-5
loop: architecture pass 1, candidate 1
rulings: docs/design/rulings/arch-pass-1-2026-11-28.md (arch1-1 to arch1-4; arch1-8 and arch1-10 only for how candidate 3 later takes over the module's answer); docs/design/rulings/undo-module-b-2026-11-29.md (ub-1 to ub-5)
intents: docs/intents/2026-11-28-arch-undo-module.md
mockups: none: data and logic only (arch1-2: no screen changes)
callers counted: 2026-11-29 at f5b8d7e, 29 files and 37 calls outside the undo file and the tests, as the intent says
---

# Spec: one module for "Undo my last change"

Architecture pass 1, candidate 1. Francis typed `/to-spec` for it on 29 November. A toast's Undo is written out again in each screen that offers one; this spec puts that work in one module in core and leaves each screen its own words and its own refresh.

Nothing a player or GM sees changes. Nothing stored changes: no migration, no new command, no new permission case, no event. The undo still runs through `runCommand` and `undoChange` (hard rule 3).

## Problem Statement

**The same work is written out 37 times.** Each toast's Undo looks up the person's newest change of a kind (`latestChange`), runs `undoChange` on it through `runCommand`, picks its words and refreshes. 29 files do it, each in its own way; a fix to one copy reaches none of the others.

**A failed read says "Nothing to undo."** The look-up answers "none" both when there is no such change and when the read failed. On a network fault the screen tells the person there was nothing to undo, which is false, and no screen can tell the two apart.

**The copies have drifted.** Most say "Nothing to undo.", five answer "There was nothing to undo.", one says "There was nothing to undo." in its own toast, one says "Couldn't undo that. Check your connection and try again.", three say nothing at all, and three look the change up when the change is made rather than when Undo is tapped.

## Solution

One module in core, in the undo file beside the undo rules (arch1-4), does "undo my newest change of this kind". A screen hands it the campaign, the kind of change and the person. The module looks the change up with its own three-way read, runs the undo, and answers one of three endings (arch1-1):

| Ending | When |
|---|---|
| undone | the change was found and the undo ran; it carries the command's own result: done, or refused with its words (ub-3) |
| nothing to undo | the read worked and found no change of that kind by this person |
| could not check | the read failed |

The screen keeps its toast, its words and its refresh. On "could not check" each screen shows what it shows today (arch1-2), so no screen changes; the new words for that ending wait for a design ruling (the ⚑ in `docs/10-open-questions.md`).

## User Stories

**The developer**
1. As a developer, I want one place that does "undo my newest change of this kind", so that a fix to the look-up or the undo reaches every toast at once.
2. As a developer, I want the module to tell a failed read from an empty one, so that a screen can stop saying "Nothing to undo." on a network fault once the words are ruled.
3. As a developer, I want the module to answer with three named endings, so that a screen cannot mistake one for another as it can with a "none".
4. As a developer, I want the module to show no toast and refresh nothing, so that each screen keeps its own words and its own refresh (arch1-4).
5. As a developer, I want the module to run the undo through `runCommand` and `undoChange`, so that the permission check and the event stay where they are (hard rule 3).
6. As a developer, I want the module to take the command registry and the database from its caller, as `runCommand` does, so that core never imports the app (hard rule 6).
7. As a developer, I want the module's three-way answer to be its own, small and local, so that it does not wait for the general read answer (arch1-3).
8. As a developer, I want the general read answer (candidate 3), when it is built, to take the module's answer over without changing the module's tests, so that the three endings stay what the screens rely on (arch1-8, arch1-10).
9. As a developer, I want a refused undo's words (something changed since, already undone, a player who left) to reach the screen as the command gives them today, so that no refusal changes its words.
10. As a developer, I want what came back from a partly used give (`CameBack`) to reach the screen as today, so that "12 of 17 … came back" still shows.
11. As a developer, I want the look-up to read only this person's changes of that kind in this campaign, newest first, as today, so that Undo never reaches someone else's change.

**The builder agent**
12. As the builder of ticket 1, I want to add the module and its tests and move no caller, so that the first merge changes nothing anyone runs.
13. As a builder of ticket 2 or 3, I want the callers listed by file and by shape, so that I move my half and touch no file of the other half.
14. As a builder, I want each shape's today's words on each ending written down, so that I keep them word for word.
15. As a builder, I want a caller that refreshes before its toast to keep refreshing before it, and one that acts only on success to keep acting only on success, so that no screen's order changes.
16. As a builder, I want the callers that say nothing today to keep saying nothing, so that no new toast appears (arch1-2).
17. As a builder, I want the callers that look the change up at another moment (S6, S7) to use the module's look-up alone and keep their own undo step and timing, and the messages command's call (S8) left as it is, so that I don't decide them (ub-4, ub-5).
18. As a builder, I want a stop and a report to the driver if a caller cannot move without a visible change, so that no screen changes by accident.

**The reviewer**
19. As the reviewer, I want each moved caller's words on each ending to read the same as before the move, so that arch1-2 holds.
20. As the reviewer, I want every screen test that taps a toast's Undo to pass unchanged, so that each screen kept its words and refresh (arch1-4).
21. As the reviewer, I want no test deleted and no screen test's expected words changed, so that the proof is the old tests passing as they are.
22. As the reviewer, I want no migration, no new command, no new permission case and no new event, so that the change is technical only.
23. As the reviewer, I want the module's tests to cover all three endings, with a read made to fail, so that "could not check" is proved and not only claimed.

**A player and the GM (who must see no change)**
24. As a player, I want a toast's Undo to undo my newest change of that kind, as today, so that a slip costs nothing.
25. As a player, I want the same words as today when there is nothing to undo, so that nothing I know changes.
26. As a player whose device lost its connection, I want the same words as today when Undo could not check, so that this refactor changes nothing I see (the better words come after a design ruling).
27. As a player, I want a refused Undo to say why in the same words as today, so that I know what happened.
28. As the GM, I want my toasts' Undo to work as today on every card and sheet, so that nothing at the table changes.
29. As the GM, I want an Undo still to reach only my own newest change of that kind, so that I never undo a player's change from a toast.
30. As the GM in the GM's view as the player, I want the player-only pop-ups to behave as today, so that the view stays a view.
31. As a player or the GM, I want a toast's Undo to refresh what it refreshes today, so that the screen never shows a change that was undone.

## Implementation Decisions

**The module (ticket 1).**
- It lives in the undo file in core, beside `latestChange`, `undoChange` and the undo rules (arch1-4). The builder names it.
- It takes the registry, the database, the person, the campaign and the kind of change (a command's name), and answers one ending: undone, nothing to undo, could not check (arch1-1). "Undone" means the undo ran and carries the command's own result: done (with what came back from a partly used give), or refused with its words. A refusal is not a fourth ending (ub-3).
- Its look-up is the same read as `latestChange` (this campaign, this kind, this person, newest first, one row), with the read's error kept: an error is "could not check", no row is "nothing to undo". The answer type is the module's own (arch1-3).
- It also offers that look-up alone, with the same three-way answer (the change found, nothing to undo, could not check), for the S6 and S7 callers, which keep their own undo step and its timing (ub-4).
- `latestChange` stays, for the messages command's own call (S8) and its two module tests (ub-5).
- It runs the undo through `runCommand` with `undoChange`, the person as the change's author, as every caller does today.
- It shows no toast and refreshes nothing (arch1-4).
- No caller moves in ticket 1.

**The callers' shapes today.** Each moved caller keeps its row's words and order exactly (arch1-2). "Could not check" shows what "nothing to undo" shows today.

| Shape | Calls | What the caller does today | On nothing (and today on a failed read) | On a refused undo |
|---|---|---|---|---|
| S1 Find at the tap, "Nothing to undo." | 23 | Looks up at the tap, undoes, refreshes; some act only on success (drop a card, clear a roll, "Put Wren's request back", a follow-on step) | error toast "Nothing to undo." | error toast, the command's words |
| S2 Find at the tap, "There was nothing to undo." | 1 | As S1 (the party stash's move) | error toast "There was nothing to undo." | error toast, the command's words |
| S3 Answers into the shared undo runner | 5 | Hands a result to the item's undo runner, which shows it; one reads what came back from a partly used give | a failed result, "There was nothing to undo." | the command's result |
| S4 "Couldn't undo that." | 1 | A draft's race or class change undone; on success puts the draft back and says "Put back as it was." | toast "Couldn't undo that. Check your connection and try again." | toast, the command's words |
| S5 Silent | 3 | Undoes if found; refreshes or does nothing | nothing shown | nothing shown |
| S6 Found when the change is made | 2 | Looks the change up right after making it; the toast's Undo undoes that change later (one offers no Undo when none is found) | no Undo offered, or "Nothing to undo." at the tap | the command's words |
| S7 Handed to another undo path | 1 | The look-up's answer goes to the added map's own undo, shared with the log's Undo (hides a shown copy first) | "Nothing to undo." or the map's hide-only words | that path's words |
| S8 Inside a command | 1 | A message whose picture failed to upload undoes its own send through the database's undo, then fails | nothing (the send stays) | nothing |

S1 to S5 move to the module (tickets 2 and 3). S6 and S7 move to its look-up alone and keep their own undo step and its timing; their words on each ending stay as the row says (ub-4). S8 stays on `latestChange`, out of scope (ub-5).

**Tickets.** The intent's three, unchanged.
1. The module, its look-up alone (ub-4) and its tests (#236). No caller moves.
2. The first half of the callers (Further Notes, "The callers, for the tickets"), S8 excepted (ub-5) (#237).
3. The second half (#238). With 2, `latestChange` stops being called from a screen; it stays for S8 (ub-5).

Tickets 2 and 3 share no file and run side by side after ticket 1.

**Nothing else moves.** The log's own Undo on a log line is out of scope (arch1-4): a log line already knows its change. No words change. No migration, no command, no permission case, no event.

## Testing Decisions

The two seams Francis approved ("Yes, two seams"). There is no layout seam (nothing visible changes) and no database seam (nothing stored changes; the undo still goes through `runCommand` and `undoChange`, whose database tests stand).

| Seam | What it tests | Prior art |
|---|---|---|
| 1. The Undo module itself, against the stand-in database | One test per ending: undone (the change put back, the event written); nothing to undo (no change of that kind by this person); could not check (the read made to fail) | `src/core/undo.test.ts` (the undo file's own tests); `src/modules/requests/shopStock.test.ts` and `src/modules/characters/redo.test.ts` (look-up and undo against the stand-in database); `src/app/creationReview.test.tsx` (a read made to fail with the stand-in's "Failed to fetch") |
| 2. The screens' existing tests that tap a toast's Undo | Unchanged; they must pass as they are, proving each screen keeps its own words and refresh | `src/app/marchingOrder.test.tsx`, `src/app/lightSection.test.tsx`, `src/app/Messages.test.tsx`, `src/app/chargeUndo.test.tsx`, `src/app/k22Reveal.test.tsx`, `src/app/placeMap.test.tsx`, `src/app/townRequests.test.tsx`, `src/app/travelCard.test.tsx`, `src/app/weatherCard.test.tsx`, `src/app/statuses.test.tsx`, `src/app/partyGroups.test.tsx`, `src/app/placeRules.test.tsx`, `src/app/creationReview.test.tsx` |

- A good test checks what the module answers or what a person sees, never how the module is built inside.
- Each test's purpose is written first, as a plain sentence.
- Seam 1 asks the module through its interface only, so that candidate 3 can take its answer over and leave the tests unchanged (arch1-10: the undo module's tests are kept).
- Seam 1 also holds: a change by another person, or of another kind, is not undone ("nothing to undo"); a refused undo comes back with the command's own words; what came back from a partly used give comes back with it.
- Seam 1 also asks the look-up alone for its three answers: the change found, nothing to undo, could not check (ub-4).
- Seam 2: no screen test is edited or deleted (arch1-4). Each ticket's `pr-text.md` names the screen tests it ran.
- Not covered, honestly: today no screen test checks the words "There was nothing to undo." or "Couldn't undo that. …", and only one checks around "Nothing to undo.". Seam 2 proves the undone ending and the refresh; the words on the other two endings are proved by the reviewer reading each moved caller against today's code. A screen test for them is not in the approved seams.
- The examples are invented ("Wren", "a coil of rope"): no game IP (hard rule 2).

## Out of Scope

- New words for "could not check": the ⚑ in `docs/10-open-questions.md` (arch1-2); its own small ticket after a design ruling.
- The log's own Undo on a log line (arch1-4).
- A general three-way answer for every read: candidate 3 (arch1-8, arch1-10), which runs after this spec merges and takes the module's answer over.
- Any change to the undo rules, `undoChange`, the database's undo, or which changes can be undone.
- Callers that undo through something other than a look-up of the newest change (for example the starting gear's Undo last).
- The messages command's own undo call (S8, `src/modules/messages/messages.ts`): it stays on `latestChange` (ub-5).

## Further Notes

**Ruled at sitting B** (29 Nov 2026, `docs/design/rulings/undo-module-b-2026-11-29.md`). Each was the lean, "A".

| Was | Question | Ruling | ID |
|---|---|---|---|
| U1 | A change found whose undo the database refuses (something changed since, already undone, a player who left) or whose undo fails | Three endings; "undone" means the undo ran and carries the command's own result (done, with what came back; or refused, with its words) | ub-3 |
| U2 | The three calls that look the change up at another moment (S6, S7) | The module also offers its look-up alone, with the same three-way answer; these callers keep their own undo step and its timing | ub-4 |
| U3 | The messages command's own call (S8) | Stays on `latestChange`, out of scope; `latestChange` stays, and its two module tests (`shopStock`, `redo`) stand | ub-5 |

**The callers, for the tickets** (counted 29 November at `f5b8d7e`; `git grep -n "latestChange(" -- src` gives 39 lines: these 37 and two in module tests). The two halves share no file. Shapes as in Implementation Decisions.

| Ticket 2: the pack, the character, messages | Calls | Shape |
|---|---|---|
| `src/app/PackScreen.tsx` | 3 | S1, S1, S2 |
| `src/app/ItemRow.tsx` | 1 | S3 |
| `src/app/ItemSheet.tsx` | 1 | S3 (reads what came back) |
| `src/app/spendCharge.ts` | 1 | S3 |
| `src/app/RevealPopup.tsx` | 1 | S3 |
| `src/app/WhatPlayersSee.tsx` | 1 | S3 |
| `src/app/PurseSheet.tsx` | 1 | S1 |
| `src/app/HoardSheet.tsx` | 1 | S1 |
| `src/app/LightSection.tsx` | 1 | S1 |
| `src/app/Statuses.tsx` | 1 | S1 |
| `src/app/Messages.tsx` | 1 | S1 (one line for none and refused) |
| `src/app/Characters.tsx` | 1 | S4 |
| `src/app/player/PlayerVitals.tsx` | 1 | S5 |
| `src/app/FinishCreation.tsx` | 1 | S6 (look-up alone, ub-4) |
| `src/modules/messages/messages.ts` | 1 | S8 (stays, ub-5) |
| 15 files | 17 | |

| Ticket 3: the scene, places, the town, requests | Calls | Shape |
|---|---|---|
| `src/app/RequestCard.tsx` | 4 | S1, S1, S1, S5 |
| `src/app/SceneTime.tsx` | 2 | S1, S5 |
| `src/app/MarchingOrder.tsx` | 2 | S1, S6 (look-up alone, ub-4) |
| `src/app/TownActions.tsx` | 2 | S1, S1 |
| `src/app/TownScreen.tsx` | 1 | S1 |
| `src/app/CampCard.tsx` | 1 | S1 |
| `src/app/KnowledgeSheet.tsx` | 1 | S1 |
| `src/app/PartyGroups.tsx` | 1 | S1 |
| `src/app/PlaceCard.tsx` | 1 | S1 |
| `src/app/PlaceRules.tsx` | 1 | S1 |
| `src/app/placeActions.ts` | 1 | S1 |
| `src/app/TravelCard.tsx` | 1 | S1 |
| `src/app/WeatherCard.tsx` | 1 | S1 |
| `src/app/PlaceMap.tsx` | 1 | S7 (look-up alone, ub-4) |
| 14 files | 20 | |

Shape totals: S1 23, S2 1, S3 5, S4 1, S5 3, S6 2, S7 1, S8 1 (37). The ruling's "22 show 'Nothing to undo.'" counted files and strings differently; the shapes above are by call.

**To check, not to ask.**
- Ticket 3 holds `SceneTime.tsx`, `PlaceRules.tsx`, `RequestCard.tsx` and `TownActions.tsx`, which other loops' tickets also edit (arch1-11 waits on `SceneTime.tsx`). The driver starts it when no ticket in flight holds them, or merges in first.
- The ruling's "the loop 5a finding": searched in `docs/` on 29 November and not found. Nothing in this spec depends on it.
- Candidate 3 (arch1-8, arch1-10) starts after this spec merges and replaces the module's own answer with the general one; this spec's seam 1 tests stay as they are.
