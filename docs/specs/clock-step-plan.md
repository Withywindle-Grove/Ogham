---
status: built, merged to `main` 2026-12-11 as 6051a92a (PR #1101). Departures: see "Built, with departures" at the foot. Written 2026-12-11 from Francis's `/to-spec` in the project thread "Improve the codebase architecture" (architecture pass 5). Seams: Further Notes, "Seams", agreed by Francis 2026-12-11 10:32 UTC (card, "Yes, A and B"). Parent #1074, spec PR #1075 (merged 72363fef). Tickets: CSP-1 #1095 (the scene reading), CSP-2 #1096 (the step plan; blocked by #1095), CSP-3 #1097 (one request and one Undo; blocked by #1096; closes #1070). Integration branch `clock-step-plan`
loop: architecture pass 5, candidate 10 (with candidate 7 of 9 Dec folded in): one clock-step plan
rulings: docs/design/rulings/arch-pass-5-2026-12-11.md (ap5-1, ap5-2, ap5-3, ap5-5, ap5-6). Earlier rulings read with them: sw-3 (`m5b-settlement-switches-2026-11-03.md`), D20 and SC-5-1 (camps and the night check), SC-g6-3 (the rest countdown), F86/F87 (travel days with the move), DC4/dc-3 (the new time at the tap), EB7 (a crossing), mc-57 and st-1 (Next turn's Undo in its toast)
intents: docs/intents/clock-step-plan-2026-12-11.md
mockups: none: data and logic only (ap5-3). Nothing a person sees changes, except that the step's one Undo now puts back the town switches too (#1070), and a downtime jump past a morning turns them off (ap5-6, sw-3)
order: builds before the dungeon turn's tickets that act on Next turn (#946 the familiar mark, #947 and #948 Player Actions), which then add to the plan (ap5-1). Shares `src/app/SceneTime.tsx` with keep pack gaps (small edits) and the dungeon turn; shares `src/modules/expedition/placeMove.ts` (Move on) with the scene loop: the driver orders the overlap (11 Dec: keep pack gaps' Scene edits and the scene loop's Move on edit touch other hunks than CSP-1..3; they merge by git, no order forced)
migrations: none expected (Implementation Decisions, "One request"). If the database refuses the reset in the clock's request, the ticket stops and a Home One ticket is filed
callers counted: 2026-12-11 at a94227b0 (not tests): `advance` in `src/app/SceneTime.tsx` sends `advanceTime`, `advanceTimeBy`, `nextPartOfDay` (expedition) and `placeMoveOn`; `stepInTown` sends `advanceTime` or `nextPartOfDay`; `downtime` sends `passDowntime`; `resetAtMorning` (sends `resetTownSwitches`) is called by `advance` and `stepInTown`; light steps left worked out in the screen at three places; minute of day at two; the campaign's day number at two
---

# Spec: one clock-step plan

One step of time (Next turn, the mode's step, Advance by…, Next part of day, a Downtime jump, a Move on) sets off many things: the rest falls due or is applied, camps close, the night check stops the move, travel days start, the town switches turn off at the morning. Today the Scene screen works all of it out and sends it as up to two requests, and its Undo misses the second (#1070). This spec puts the whole step in one operation of the expedition module, **the step plan**, sent as one request, and gives the Scene one **scene reading** at "now" (lights with steps left, minute of day, the day number).

Nothing stored changes: no migration, no new command, no new event type, no permission case. The pack format does not change.

## Problem Statement

**A step's rules live in the screen.** `advance` (`src/app/SceneTime.tsx`, about 170 lines) works out when the next rest falls due (`nextRestDue`, a crossing's own count), which groups forced the march with no camp (`forcedWithoutCamp`, `withForcedOpen`), the rest to apply (`restToApply`), the camps to close (`campsNow`), whether the night check stops the move first (`nightPlan`), and the travel days a new day starts (`travelDayStarts`). Only then does it build the command's input. None of it can be tested without rendering the Scene.

**The morning's reset is a second request.** After the clock's request, `resetAtMorning` (`SceneTime.tsx`) turns Out and about today and Active tonight off with `resetTownSwitches` (`src/modules/expedition/townPlay.ts`, `town.reset`) as its own request, from `advance` and from `stepInTown` (the town's step between expeditions). The step's Undo (`undoClock`, `SceneTime.tsx`) undoes the clock's request only: the clock goes back before the morning and the switches stay off (#1070, read from the code; not yet run).

**Downtime skips the reset.** `downtime` (`SceneTime.tsx`, `passDowntime`) never calls `resetAtMorning`. sw-3 says both switches turn off at the next morning; a jump to a later day passes one or more mornings with a switch still on.

**The scene reading is worked out three ways.** Light steps left: `Math.max(1, Math.ceil((litAt + seconds − now) / perStep))` at three places in `SceneTime.tsx` (the player's light chip, the band's lights per group, the light list), beside the module's `lightNow` and `leftIn` (`src/modules/expedition/light.ts`, a floor of 0), which the players' scene already reads (`src/modules/expedition/lightPlay.ts`). Minute of day: twice in `SceneTime.tsx` (the night check's situation, the heading's light words). The campaign's day number: twice (the heading's date words, To day…'s dialog).

**Two "days" share one word.** The day number the Scene shows counts from clock 0 (the campaign's day). `dayOf` in `advance` counts from the expedition's start (the expedition's day index) and is only compared with travel rows and camps. They are two things; nothing names them apart (ap5-5).

**The dungeon turn adds to the same tap.** Its spec clears the familiar mark and the Player Actions on Next turn (`docs/specs/dungeon-turn.md`, DT1, user stories 4, 28). Without a module, those rules land in the screen too (ap5-1).

## Solution

One operation in the expedition module, **the step plan**, takes the scene's state at the tap and the step asked for, and returns either "stop for the night check first" or the whole plan: the clock's move, the rest to apply and when the next falls due, the camps to close, the travel days to start, whether the town switches turn off, and the lines and words the screen shows. The command sends the plan as **one request**: one log entry per part as today, one Undo for all of it (ap5-2).

One reading in the same module, **the scene reading**, gives at a moment: each light with its steps left, the minute of day, the campaign's day number and the expedition's day index, named apart.

The Scene screen asks for the plan, sends it, and draws what it says: the card's lines, the toasts, the heading. It works out none of the rules. What every screen shows stays word for word the same.

## User Stories

**The GM at the table**
1. As the GM, I want one Undo after Next day to put back the clock, the rest, the camps, the travel days and the town switches, so that a mistaken tap leaves nothing behind.
2. As the GM in town, I want Undo after "Next part of day" into the morning to turn the town switches back on, so that the town's checks run as before the tap (#1070).
3. As the GM, I want a downtime jump past a morning to turn the town switches off, as every other move to the morning does (sw-3), so that a switch does not stay on for days unseen.
4. As the GM, I want that reset to show its own line in the log, as today ("Out and about today ended, morning."), so that the log still says why the switch went off.
5. As the GM, I want Next turn, Next day, Advance by…, Next part of day and Move on to apply the same rest, camp and night rules as today, so that nothing at the table changes.
6. As the GM, I want the night check to still stop a move that closes a camp, with the same card and toast, so that a hit finds the camp open (SC-5-1).
7. As the GM, I want the new time still shown at the tap (dc-3), so that the table sees the clock move at once.
8. As the GM, I want the step's toast and its Undo to read as today, so that the words I know stay.
9. As the GM, I want a refused or stale move to change nothing, as today, so that two GM devices never double a step.
10. As the GM, I want the travel days to start with the move as today, with "The day's travel didn't start" when the travel view can't be read, so that a failed read never blocks time.
11. As the GM, I want the light steps left in the band, the light chip and the light list to read as today, so that the lights I track do not jump.
12. As the GM, I want the day number in the heading and in To day… to read as today, so that the campaign's calendar holds.

**Players**
13. As a player, I want my Scene's light and rest words to read as they do today, so that nothing I see moves.
14. As a player, I want a GM's Undo of a step to put my Scene back as it was, town switches included, so that my screen and the GM's agree.

**The dungeon turn (next loop)**
15. As the builder of the dungeon turn, I want one place to add "what Next turn clears" (the familiar mark, the Player Actions), so that those rules join the step's one request and one Undo.
16. As the builder of the dungeon turn, I want the step plan's tests to show how to add a part, so that I do not read the Scene screen to learn it.

**Builders and reviewers**
17. As a builder, I want to test a step's rules by asking the module with an in-memory state, so that I do not render the Scene.
18. As a builder, I want one test that a step and its Undo leave the stand-in database as it was, town switches included, so that #1070 cannot come back.
19. As a reviewer, I want the Scene's tests and the layout pictures unchanged, so that I can see nothing visible moved.
20. As a reviewer, I want "the campaign's day" and "the expedition's day index" named apart in the module, so that no one compares one with the other.
21. As a reviewer, I want the light steps left read from `lightNow` and `leftIn` only, so that the GM's and the players' scenes cannot drift.

## Implementation Decisions

**What is already built (no work)**
- The clock's move with the rest, the camps and the travel days in one request: `advance` (`src/modules/expedition/play.ts`) calls `advance_clock` with `rest` and `days`, then `apply_camps`, under the command's one tag (`taggedDb`, `src/core/eventTags.ts`); the database's Undo reverses every event of one request by one person.
- The rest's pure parts: `nextRestDue`, `restToApply`, `withForcedOpen`, `forcedWithoutCamp`, `restFlows` (`src/modules/expedition/restFlow.ts`); the night check's `nightPlan` (`src/modules/expedition/nightCheck.ts`); the camp's `morningLines` (`src/modules/expedition/camp.ts`); the travel day's `travelDayStarts` (`src/app/travelView.ts`: it stays there, beside the travel view's read).
- The light's `lightNow` and `leftIn` (`src/modules/expedition/light.ts`); the day's `morningStarts`, `isPartOfDay`, `partOfDay` (`src/modules/expedition/clock.ts`) and `reachesMorning` (`src/modules/expedition/townSwitches.ts`).
- The reset's log line: `town.reset` in `describeEntry` (`src/core/events.ts`), Simple.
- The clock's Undo lookup: `latestClockMove` (`src/modules/expedition/play.ts`).

**CS1. The step plan** (ap5-1)
- A pure operation in the expedition module takes the scene's state (clock, units, mode, expedition and its step count's start, rest flows and their answers, open camps, travel rows, the night checks and their answers, the town switches, whether in town or in downtime) and the step (the seconds, the command, a Move on's way and method, a crossing) and returns one of:
  - **stop**: the night check first; the lines for the card and the toast's words, as `nightPlan` gives them today;
  - **plan**: the clock's move; the rest to apply (or none) with the next rest's due point; the camps to close; whether the travel days are read (the read itself stays the screen's, from `loadTravelView`, as today); whether the town switches turn off and the card's line for it; the rest, camp and town lines for the card; the rested and pushed-on names.
- The rules move unchanged: the same order, the same rulings. A rule found wrong while moving it is a ⚑ in the ticket's `pr-text.md`, not a fix.
- It reads no database and no React state.

**CS2. One request** (ap5-2)
- The clock commands that move time (`advanceTime`, `advanceTimeBy`, `nextPartOfDay`, `passDowntime`) and Move on (`placeMoveOn`) take the plan's town reset with their input and turn the switches off in the same request, after the clock has moved.
- The reset keeps its own event type (`town.reset`) and its Simple level, so the log's line is word for word today's (sw-3): the command writes it through a tag of its own that carries the same request id. No migration is expected; if the database refuses it, the ticket stops and reports (Home One).
- The town's step between expeditions (`stepInTown`) and Downtime's jump (`downtime`) take the plan too, so both reset at the morning (ap5-6) and both have one Undo.
- `resetAtMorning` and its separate send are gone; `resetTownSwitches` stays as a command only if another caller uses it (none on 11 Dec).
- The step's Undo (`undoClock`) needs no new lookup: the reset is in the clock move's request.

**CS3. The scene reading** (ap5-5)
- A pure reading in the expedition module gives at a moment: each lit light with its steps left (from `lightNow` and `leftIn`; a permanent light has none), the minute of day, **the campaign's day** (from clock 0, the number shown) and **the expedition's day index** (from its start, for travel rows and camps).
- The Scene's three light sums, two minute sums and two day sums read it. What each shows is word for word today's: a light that is out is not listed, so the floor of 1 in today's sum changes nothing shown (checked by the layout pictures).

**Readers of what changes**
- The town switches, which the plan now also turns off on a downtime jump (ap5-6) and puts back on Undo (#1070): the GM's town panel switches (`GmTownParts.tsx`), the Scene's own switch state (`SceneTime.tsx`, `switches`), the players' scene (`sceneForPlayers.ts`, `switches`), the town's checks gated by `onlyWhen` (`townSwitches.ts`, `modes.ts`), and the log's `town.reset` line (`events.ts`).
- The step's toast and card lines, unchanged in words: `advance`'s finals and `addToCard` (`SceneTime.tsx`), the compact strip's toast.
- The light steps left: the player's light chip, the band's lights per group (`lightFact` and `lightSheetLines`, `src/modules/expedition/sceneTop.ts`), the light list's words (`SceneTime.tsx`).
- The day number: the heading's date words (`dateWords`, `sceneTop.ts`), To day…'s dialog (`ToDayDialog`, `SceneTime.tsx`).

## Testing Decisions

- A good test asks the module or runs the command, and checks what a person would see or what the database holds; it never checks the order of calls inside.
- **The step plan:** table tests with in-memory states: a step that brings nothing; a rest falling due; a forced march with no camp; a camp closing at a new day; the night check stopping the move, and the next step after it; a crossing's own count; Move on (no camps, no travel days); the town's step into the morning with a switch on and with both off; a downtime jump past one and past three mornings; a step in a mode whose step is a part of the day (6a).
- **One request:** on the stand-in database (`src/testing/fakeDb.ts`), each clock command with a town reset in its plan, then the step's Undo: the clock, the camps, the travel days and both switches are back; the log shows the reset's own line. This is the test that would have caught #1070.
- **The scene reading:** light steps left at the start, the middle and the last second of a light; a permanent light; minute of day across midnight and with a negative clock; the campaign's day and the expedition's day index on the same moment.
- **Unchanged:** the Scene's tests (`src/app/sceneTime.test.tsx` and beside it) pass unchanged; the layout pictures stay unchanged. A test that needs a change is a ⚑, not an edit.
- Prior art: `src/modules/expedition/restFlow.test.ts` (table tests of the rest's rules), `src/modules/expedition/play.test.ts` (commands on the stand-in database), `src/modules/library/settingInPlay.test.ts` (a module that took a screen's rules).

## Out of Scope

- The dungeon turn's own parts of Next turn (the familiar mark, the Player Actions): the dungeon turn's tickets add them to the plan (ap5-1).
- The Scene's state split from its drawing (arch1-13); the Scene's speed and the campaign store (pa-9).
- Set time… (a correction: nothing in the procedure runs) and the first day's start time.
- The season's start saved with a step ("Which season?"): it stays its own request, its Undo chained as today.
- The HP of a rest (candidate 2 of 9 Dec) and the light's own commands.
- Any change to words, screens, stored data or the pack format.

## Further Notes

**Seams** (agreed, Francis's card of 11 Dec: "Yes, A and B")
- **A. The step plan and the scene reading** (new, in-process): pure operations of the expedition module, tested with in-memory states. Most tests sit here.
- **B. The clock commands on the stand-in database** (existing): one request, one Undo, the log's lines.
- The Scene's tests and the layout pictures stay as they are: they guard, they are not a new seam.

**Proposed slices** (for `/to-tickets`)
1. The scene reading (CS3) and its readers in the Scene: no rule moves, a small first ticket.
2. The step plan (CS1), with the Scene asking for it; still two requests.
3. One request (CS2): the reset joins the clock's request; town step and Downtime take the plan; #1070's test. Closes #1070.

**For the dungeon turn's driver:** #946, #947 and #948 add their Next turn parts to the step plan once slice 2 is on `main`; their specs' "Next turn" lines name the plan then (a docs-sync line, not a ruling).

## Built, with departures

PR #1101 (tickets #1095, #1096, #1097; fix round `fix-1101-review`). Closes #1070. No migration.

| Spec line | Built as | Where |
|---|---|---|
| CS2: `resetTownSwitches` "stays only if another caller uses it (none)" | No app caller, still registered: its name is the event type the reset writes, and `public.logged_commands` must match the registry (`supabase/tests/m3-health.test.ts`); its permission cases still check only the GM resets | `src/modules/expedition/townPlay.ts` (`resetTownSwitches`) |
| CS2: the reset joins the clock's request through a tag of its own | `resetInStep` writes `town.reset` (Simple) under the step's request id; `taggedDb` takes a first part, and the reset counts from 100 | `src/modules/expedition/townPlay.ts` (`resetInStep`), called in `src/modules/expedition/play.ts` |
| CS2: "the step's Undo needs no new lookup" | The log's Undo of the reset's own line needed one: `undoTarget` sends the request's clock move, since the database allows a request's reversals by the type of the event picked | `src/core/events.ts` and `src/app/LogView.tsx` (`undoTarget`) |
| CS2: the log shows the reset's own line | The log groups by request id, so `town.reset` is kept as its own line | `src/core/events.ts` (`OWN_LINE_TYPES`) |
| ap5-6: Downtime's jump resets | It does, with no new words (no toast, no card line); the switches show off and the log has the reset's line | `src/app/SceneTime.tsx`, `downtime` |
| CS3: three light sums, two minute sums, two day sums | Also the camp's day in `makeCamp` (the same sum as `dayOf`) | `src/modules/expedition/sceneReading.ts:40` |
| CS1: step plan | One `stepPlan` over three kinds of step (`advance`, `town`, `downtime`), typed by overloads; it takes the move's card lines as input | `src/modules/expedition/stepPlan.ts:271` |

**Review and sitting C.** The fix round changed the committed failing test (it first expected the reset's own event to be undone; it now expects it refused and undoes through `undoTarget`). Francis accepted this as a departure (sitting C, 11 Dec 17:21 UTC). No test taps Undo on the rendered log's reset line: ticket #1115.

**Owed.** The dungeon turn's clock trigger (#944) still needs its test that it fires in the clock's request, once #944 is on `main`.

Decisions: `docs/09-decisions-log.md`, 2026-12-11, tags `[tech]`, `[expedition]`, `[core]` (CSP-1 to CSP-3).
