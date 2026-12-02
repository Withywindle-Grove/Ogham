---
status: pending
milestone: Loop 7b, spec B (`docs/specs/adventure-format.md`): a small enhancement to an Area's arrival place (lb-19)
absorbed-into: nothing yet. Spec line written into `docs/specs/adventure-format.md` the same day; ticket #372 carries the rule's one function (the driver edits the issue)
supersedes: nothing. Builds on lb-19 (`loop7b-setting-and-adventure-packs-2026-11-30.md`), which it does not re-rule
---

# An Area's arrival place: the trip back is free (ar-1)

Ruled by Francis, 2 Dec 2026; written by the designer from the driver's brief. Read on `main` at b0492423. Every example is invented.

**Francis's words:** "Small enhancement to adventure module packs with '0. arrival' locations — time from arrival to arrival from any location is zero." Asked which trips: "Only the trip to the arrival place: going back to it is free, but leaving it costs the usual time."

## How a trip's time is set today

| Part | Today |
|---|---|
| A trip | One route, `from` → `to`, with its `travel` (one amount, or ways each with a `value` and `unit`); an obstacle adds its `extraTurns` (07 §3) |
| Move on's time | `moveTime` turns the way's time into whole turns of the campaign; a time of 0 is refused ("This way takes no time: a move takes at least 1 turn. Use Somewhere else… instead.") |
| The database | The move between places refuses fewer than 1 turn (`20261111150000_dec_4c_move_between_places.sql`) |
| `arrivalId` | Read and checked (spec B, #372); nothing in the app plays it (07, Out of Scope) |

## The ruling

| # | Rule |
|---|---|
| ar-1 | Inside an Area with an `arrivalId`, a trip **to** the arrival place costs no time from any Location in the Area. Leaving the arrival place costs its way's own time, as today. |
| ar-1a | It is an app rule, not pack data. Pack data alone cannot say it: a way of time 0 is refused by Move on and by the database, and writing a link from every Location would put the rule in hundreds of routes. |
| ar-1b | Only within the Area (`areaOf`): a trip from another Area into the arrival place (an entrance) costs its way's time. |
| ar-1c | No new field. `arrivalId` already says which Location it is; 07 gains no format field. |

Invented example: the Area "Mirefen" has `arrivalId` "0. The Landing". From "4. The Drowned Chapel", going back to The Landing takes no time; from The Landing to "1. The Reed Causeway" takes the causeway's 2 turns, as written.

## Where it goes

- **Spec B, ticket #372** carries the rule as one pure function beside `areaOf` (logic only, no screen, read by nothing yet).
- **Playing it** (Move on offering the trip, the database accepting a move of no time, the clock and the checks on it) is not in spec B: it waits with "arriving at its arrival place" (spec B, Out of Scope) and is G-251.

## Left open (⚑, for Francis)

- ⚑ AR-1 · From a Location with **no** route to the arrival place, is the free trip back offered at all (a new destination on Move on), or does the rule only make an existing route into it free?
- ⚑ AR-2 · An obstacle on a way into the arrival place: are its extra turns free too?
- ⚑ AR-3 · A move of no time: do the checks a move asks for (a place's check, `alsoWhen`) still come up?
- ⚑ AR-4 · A mockup: Move on's row for the trip back ("No time", a new row from every Location). Nothing visible is specced.

Docs to update: `docs/specs/adventure-format.md` (story 36, B1's decision, seam 1's test line, Out of Scope); `docs/11-modelling-gaps.md` (G-251); `docs/09-decisions-log.md` (one [adventure] line). 07 waits for #372's own "What the app does with it" line.
