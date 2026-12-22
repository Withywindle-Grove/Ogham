---
status: built, merged to `main` 2026-12-22 as 812989b7 (PR #1724; parent #1581). Departures: see "Built, with departures" at the foot. Written 2026-12-21 by `/to-spec`
loop: the Scene advance in the expedition module (architecture pass 6, candidate 3)
rulings: ap6-4, ap6-5, ap6-8 (`docs/design/rulings/arch-pass-6-2026-12-20.md`); arch1-14 (the first ticket maps the effects and changes no code); ap5-1 (the step plan, built)
intent: docs/intents/2026-12-20-arch-scene-advance.md
mockups: none: data and logic only. The Scene's layout pictures stay identical; that is the proof.
migrations: none
order: its blocker is met (the log-words loop, PR 1540, is on `main` since 2026-12-21 20:40 UTC). It merges before the Scene build's tickets that change `src/app/SceneTime.tsx`.
tickets: #1637, #1638, #1639, #1640, #1641 (filed 2026-12-22 after Francis approved the breakdown on a card; native blocked-by links)
---

# Spec: the Scene advance in the expedition module

When the GM taps Next turn, Advance by or Move on, one long function inside the Scene's screen works out everything that happens. This spec moves that work into the expedition module, where tests can reach it without drawing a screen. Nothing a person can see changes. No migration, no stored data change, no new command. Every example is invented (hard rule 2).

**In plain words, for Francis:**
1. Nothing you or the players see changes. Words, toasts, Undo and pictures stay the same.
2. The rules for "time moves on" leave the screen's 4,213-line file and get their own files and their own tests.
3. The rule "treasure counts for XP when the party reaches a settlement" is called from four places today. It gets one shared step, so a new way to move cannot forget it.
4. The first ticket only writes down what happens now, in order. No code changes until that list is right.
5. The Scene build changes this same file. Doing this first makes those tickets smaller and safer.

## Problem Statement

**One function holds the rules.** `advance` in `src/app/SceneTime.tsx` builds the step, reads the night checks, asks the step plan, reads the travel morning, sends the clock or move command, counts treasure on arrival, puts lines on the card, decides "nothing due", and builds the toasts and the chained Undo. `undoClock` and `withSeason` beside it hold the rest. Only tests that draw the whole Scene reach these rules. Such tests are slow, and a fault in one rule shows as a failure in many screens.

**The arrival step is called in four places.** `countTreasureOnArrival` is called after a Move on (`SceneTime.tsx`), after Where now? (`placeActions.ts`), after a walk on the dungeon map (`DungeonMap.tsx`) and after a way on the map (`DungeonMapWays.tsx`). Each caller must remember it, and must call it at the right moment (#1417 item 2 was such a fault).

**The Scene build needs the same file.** Its Move on, Travel, Advance time and roll back all go through this code.

## Solution

| # | Row | What changes |
|---|---|---|
| SA1 | The map of effects | A test-backed list of what one advance does, in order, for each kind of step. No change to the app's code. |
| SA2 | The advance | One module function takes the database and the step and gives back what happened: refused, stopped for the night check, or moved, with the card's lines, the toasts' words and the Undo chain. |
| SA3 | The Undo chain | Putting the clock back, with the travel days that started after it, is a module function too. |
| SA4 | The arrival step | One module step "the party has arrived" runs after every move to a place. The four callers use it. |
| SA5 | The screen | `SceneTime.tsx` calls SA2 and SA3 and draws what they give back. The old code goes, and the cases that tested rules through the screen move to the module. |

## User Stories

1. As a GM, I want Next turn to show the new time at my tap, so that the table never waits for the app.
2. As a GM, I want Undo on that first toast to work while the step is still being sent, so that a wrong tap costs nothing.
3. As a GM, I want one Undo to take back a step and the season I set for it, so that I do not undo twice.
4. As a GM, I want a step refused with its reason when the clock or the schedule is not read yet, so that time never moves on a guess.
5. As a GM, I want a step across the night to stop for the night check first, so that the check is not skipped.
6. As a GM, I want a night check already answered on another device to count, so that I am not asked twice.
7. As a GM, I want a new day to start each group's travel day with the clock, so that the day's record never waits for a card.
8. As a GM, I want to read that the day's travel did not start when it could not be read, so that I can fix it.
9. As a GM, I want what came due on the card, and nothing twice, so that I can trust the card.
10. As a GM, I want "nothing due" only when nothing is due, so that I do not miss a light that is going out.
11. As a GM, I want a Move on to name the place, the way, the door it opened and the new way of exploring, as today.
12. As a GM, I want one Undo of a Move on to put back the place, the clock, the door and the way of exploring, as today.
13. As a GM in a split party, I want each group's lines and each group's morning toast, as today.
14. As a GM in a town, I want the town switches turned off by the next morning to be said on the card, as today.
15. As a GM, I want Undo to say which travel day it could not take back, so that nothing goes wrong in silence.
16. As a player, I want the treasure I carry to count for XP when we reach a settlement, by any way of moving, so that no path forgets it.
17. As a player, I want each piece of treasure to count once, so that walking in and out gives nothing more.
18. As Francis, I want the Scene to look and read the same after this loop, so that the Scene build starts from a known screen.
19. As a builder, I want the advance's rules in a module function, so that I can test a rule without drawing the Scene.
20. As a builder, I want a list of the advance's effects in order, so that I can see what a change moves.
21. As a builder, I want one arrival step, so that a new way of moving gets the treasure count without my remembering it.
22. As a builder of the Scene build, I want to call the advance from a new tile, so that I do not copy its rules.

## Implementation Decisions

**What is already built, and stays**
- The step plan (`src/modules/expedition/stepPlan.ts`, ap5-1) works out the rest, the camps, the night check, the travel days and the morning's reset. It is pure. The new function calls it; it does not repeat it.
- The commands: `time.advance`, `time.advanceBy`, `time.partOfDay`, `place.moveOn`, `event.undo`. No new command and no change to one.
- The treasure count (`src/modules/characters/partyXpFeed.ts`) and its app wrapper that reads the campaign's setting and never throws (`src/app/partyXpFeed.ts`).
- The time shown at the tap (dc-3), the season asked first (`withSeason`), and the toast that takes the first toast's place.

**SA1: the map of effects**
- One test file runs the whole Scene for each kind of step and records the effects in order: reads, commands sent, card lines, toasts, Undo. The kinds: Next turn; Advance by; the next part of the day in a town; Move on; a Move on that crosses into another way of exploring; a Move on through a locked door; a step into a new day with travel; a step that stops for the night check; a step with "Which season?"; the compact strip; a split party; a refusal; an Undo tapped before the answer.
- The list also goes into the ticket's `pr-text.md` as a table for the review.
- Two effects have an order that must be kept and is easy to lose: the command is **sent before** the travel morning has been read (it waits for the days only at its send), and an Undo tapped early runs only **after** the advance has finished, also when a read throws.

**SA2: the advance**
- A new file in the expedition module, not more lines in `play.ts` (files stay at 400 lines or fewer, cs-10).
- It takes: the database; a way to run a command; the read Scene state the step plan needs; the step; the season saved for this step, if any; and three things handed in because the module may not reach for them (below). It gives back one of: `refused`, `stopped` (the lines and the toast's words), `moved` (the lines to add, the notes, whether the town's or the rest's switches change, the toasts in order, and the Undo chain).
- It never draws, holds no React state and shows no toast. The time shown at the tap must come before the answer, so the function gives the screen the words of the first toast before it sends the command, through a callback. That is the one callback.
- **Handed in, not imported:** the travel morning's read and its words (`travelView.ts` is in the app and reads the library and the inventory), the arrival step's count (SA4), and the list of refusal words.
- The core files a module may import are a closed list in `eslint.config.js`. The command queue, the early Undo and the own-writes files are not on it. The screen keeps those three; the function gets "run this command" and does not know how it is queued. No entry is added to the list.

**SA3: the Undo chain**
- A module function takes back the newest clock move of this GM, then the travel days that started after it, newest first, and gives back what it took back, or which day it could not and why. The clock goes back first, so no card sees its day behind the clock.
- The season's Undo runs after it, only when the clock did go back.
- The Scene build's roll back (its row SB10) calls this function once for each move. This loop does not build roll back.

**SA4: the arrival step**
- One step in the expedition module: "a group has arrived at a place". Every move to a place calls it once, after the move succeeded and before the caller's own next step (#1417 item 2).
- **It cannot hold the count itself.** The characters module already imports the expedition module, so an import the other way would be a circle. The intent's words "the arrival step lives in that module once" are read as: the step and its moment live in the expedition module, and the app hands it the count. Technical decision (Claude); nothing visible.
- It is not waited for, as today: a slow count never holds a move.
- The other three callers (Where now?, the dungeon map's walk, the dungeon map's ways) call the step and drop their own call. A test fails if a file outside the step calls the count.

**SA5: the screen**
- `SceneTime.tsx` keeps: its state, the season sheet, what is drawn, the queue, the early Undo, and showing toasts. `advance`, the rules in `undoClock`, and the "nothing due" rule leave it.
- Cases in the `sceneTime*` tests that test a rule move to the module's tests. Cases that test what is drawn stay. No case is dropped without its rule named in the module's tests; the ticket lists each moved case.

**Every reader of what changes:** the four callers of the advance in `SceneTime.tsx` (Next turn, the compact strip, Advance by, Move on), the four callers of the count named above, and `sceneReadsPerTap.test.tsx`, which counts the reads of one tap: its number must not go up.

## Testing Decisions

- **Seam** (Francis, 2026-12-21 23:32 UTC: "Database rules plus whole screens"; scn-1): the new module functions with the stand-in database, in the same way the shared scenarios set up a world. A test names a step and checks what came back and what the database holds. It never checks which inner function ran.
- **The proof that nothing visible changed:** the SA1 file, every `sceneTime*`, `sceneReminders`, `sceneTools`, `placeActionsArrival` and `dungeonMapArrivals` test, and the Scene's layout pictures, all green with no picture updated. A changed picture stops the ticket.
- **Order rules get a pair of cases** where the wrong order gives a different answer (CLAUDE.md, "Rules tried in order"): the early Undo, the travel day's read against the send, the clock before the days in Undo.
- Prior art: `src/modules/expedition/stepPlan.test.ts`, `src/app/placeActionsArrival.test.tsx`, `src/app/sceneTimeStore.test.tsx`.

## Out of Scope

- Anything the Scene shows, and any new word.
- Roll back, Advance time below zero, and the new Move on (the Scene build).
- The Scene's other slices, and the Scene read for each viewer (candidate 6, ap6-5): it waits for this loop.
- Making `SceneTime.tsx` small. It loses these rules only.

## Further Notes

- **Order:** SA1 → SA2 → SA3 → SA5, with SA4 beside SA2 once SA1 is merged. SA4 touches `SceneTime.tsx` in one line, so it merges before SA5.
- **Tickets, estimate:** 4 low, 5 likely, 6 high. All cloud work: no ticket needs the PC, except the WebKit run at review.
- **Risk:** the toasts' order at the tap. SA1 exists for it.

## Built, with departures

PR #1724, merged to `main` 2026-12-22 as 812989b7. No migration, and nothing a person can see changed. Where a row differs from the text above, the row is what the code does.

| Spec line | Built as | Where |
|---|---|---|
| SA1: "One test file runs the whole Scene" | Four test files, split by kind of step, with shared helpers | `src/app/sceneAdvance*.test.tsx`; `src/testing/stepRecorder.ts`, `stepScene.tsx`, `stepWorlds.ts` |
| SA2: the callback gives the first toast's words | It gives the Undo beside them, and runs with no words for a step that shows nothing at the tap: the early Undo needs the chain before the step ends | `src/modules/expedition/stepAdvance.ts:173`, `a.sending(shownHeading === null ? null : firstWords(a.season, shownHeading), undo)` |
| SA2: "the list of refusal words" is handed in | One text is handed in, for a clock, an expedition or a step that is not read. A command's own refusal comes back with no words: the Scene's command runner says why | `src/modules/expedition/stepAdvance.ts:69`, `stepUnread: string`; `:174`, `return { result: 'refused', words: null }` |
| SA2: three things are handed in | The screen also hands in `checkEngine` and `heading`. The night rule for a Move on's own check stays in the screen, inside `checkEngine`, so a new caller of the step brings both | `src/modules/expedition/stepAdvance.ts:106`, `:114` |
| SA5: "Cases that test what is drawn stay" | The case "An advance from an old copy of the clock…" tested a rule and a drawing. Its drawing part is not kept: the map of effects checks the same words and the same band | `src/app/sceneAdvance*.test.tsx` |
| Order: SA2, then SA3 | SA3 (#1639) was built before SA2 (#1640) | |

**Open after this loop:** #1736, one check and not two after the party changes its way of exploring (Francis, 2026-12-22); it needs a picture first and is built with the new Scene. Two older faults, unchanged here: #1706 and #1707.
