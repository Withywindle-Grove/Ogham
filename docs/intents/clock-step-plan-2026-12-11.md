# Intent: one clock-step plan

Author: Francis · Date: 2026-12-11 · Status: done (pull request 1101); accepted (Francis, 11 Dec 2026, 03:41 to 04:02 UTC)
Source: the architecture review of 11 Dec 2026 (grimoire-notes `scratch/architecture-review-2026-12-11/architecture-review.html`, card 10, with card 7 of 9 Dec folded in). Ogham `main` at a94227b0.

Carried into Ogham with the spec `docs/specs/clock-step-plan.md`; its rulings are ap5-1 and ap5-2 (`docs/design/rulings/arch-pass-5-2026-12-11.md`). The report and this intent's first copy: grimoire-notes `scratch/architecture-review-2026-12-11/` (notes PR 27).

## Francis's words

- "File them. Address candidates one by one" (11 Dec 03:40 UTC): faults #1070 and #1071 filed.
- Candidate 10: "Explore now, build first" (decision card, 11 Dec 03:41 UTC): its intent now; its spec builds just before the dungeon turn's Next turn ticket, so that ticket plugs into the new module.

## Problem

What one step of time sets off is worked out inside the Scene screen, and sent as several requests.

- `advance` (`src/app/SceneTime.tsx:1152-1325`, about 170 lines) decides when the rest falls due, which groups forced the march with no camp, the rest to apply, the camps now, the night check and the travel days, then builds the command's input.
- In town, the morning's reset of the town switches is a second request after the clock move (`stepInTown` 1775-1790, `resetAtMorning` 1823-1833). The step's Undo (`undoClock` 1332-1388) does not put it back: fault #1070.
- The scene reading is worked out in the screen too: light steps left three times (1673, 2428, 3164) with a floor of 1, beside the module's `lightNow`/`leftIn` (floor 0); minute of day twice (1685, 2383); the day number shown from clock 0 (2403, 3308).
- The dungeon turn spec puts its turn procedure on the same Next turn tap (`docs/specs/dungeon-turn.md`, line 113).

## Outcome

One operation in the expedition module (`src/modules/expedition`) works out a whole step of time from the scene's state: the rest, the camps, the travel days, the night check and the morning reset. It returns one plan; the command sends it as one request, so one Undo puts all of it back. The same module gives the scene reading at "now" (lights with steps left, minute of day, day number). The Scene screen draws the plan's lines and toasts and works out none of it.

## Facts found (not questions)

- The two "day" sums are two things, not two answers to one question: the day number shown is the campaign's (clock 0, 2403 and 3308); `dayOf` (1173) is the expedition's day index that travel rows compare against, never shown. No day-origin ruling is needed; the module names the two apart. (Card 7 of 9 Dec asked for one; this closes it.)
- The light floor of 1 in the screen only matters when no time is left, and an out light is not listed. Using `lightNow`/`leftIn` changes nothing shown; the layout pictures prove it.

- Downtime is already ruled: sw-3 (`docs/design/rulings/m5b-settlement-switches-2026-11-03.md`) says both switches turn off "at the next morning" and at Start downtime. A downtime jump past a morning (`downtime`, `passDowntime`) does not reset them today; the plan applies sw-3 to every move of the clock, downtime included. A fault against an existing ruling, not a new question.

## Rulings

1. **One Undo for all of it** (card, 11 Dec 04:01 UTC, "Yes, one Undo for all of it"). A step's rest, camps, travel days and town-switch reset go as one request; one Undo reverses all of it. Fault #1070 is fixed inside this loop, not on its own first. The reset still writes its own Simple log line (sw-3); only its Undo joins the step's.

2. **Its own loop, no drawing** (card, 11 Dec 04:02 UTC, "Yes, own loop, no drawing"). A small loop of its own, data and logic only: no design sitting, no mockup ("none: data and logic only" on each ticket). The layout pictures stay unchanged. It builds just before the dungeon turn's Next turn ticket, which then plugs into the module. Francis types /to-spec.

## Technical (Claude's, to log in 09-new with the spec)

- Whether the morning reset can join the clock's request without a migration (`advance_clock` and `apply_camps` are database functions; `town.reset` is a table write). If a migration is needed it goes to Home One.
- Tests ask the module with in-memory states (in-process seam); the screen's tests stay and must pass unchanged; the layout pictures stay unchanged.

## Out of scope

- The dungeon turn's own procedure (the dungeon turn loop adds it onto this module).
- The Scene's state split from its drawing (arch1-13).
- Speed and the campaign store.

## Touches

`src/app/SceneTime.tsx`, `src/modules/expedition/{play,clock,light,townPlay,travelPlay,restFlow}.ts`. Clashes: keep pack gaps (small SceneTime edits), dungeon turn (Next turn).
