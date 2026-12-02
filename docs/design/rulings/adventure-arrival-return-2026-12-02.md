---
status: absorbed
milestone: Loop 7b, spec B (`docs/specs/adventure-format.md`): a small enhancement to an Area's arrival place (lb-19)
absorbed-into: every ⚑ ruled 2 Dec (AR-1 to AR-4). Spec lines written into `docs/specs/adventure-format.md` the same day; ticket #372 carries the rule's one function (the driver edits the issue)
supersedes: nothing outside this file. Inside it, ar-1d (2 Dec, ⚑ AR-1) supersedes ar-1b. Builds on lb-19 (`loop7b-setting-and-adventure-packs-2026-11-30.md`), which it does not re-rule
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
| ar-1 | Inside an Area with an `arrivalId`, a trip **to** the arrival place costs no time from any Location in the Area. Leaving the arrival place costs its way's own time, as today. (Widened by ar-1d: from another Area too.) |
| ar-1a | It is an app rule, not pack data. Pack data alone cannot say it: a way of time 0 is refused by Move on and by the database, and writing a link from every Location would put the rule in hundreds of routes. |
| ar-1b | ~~Only within the Area (`areaOf`): a trip from another Area into the arrival place (an entrance) costs its way's time.~~ **Superseded by ar-1d** (2 Dec). |
| ar-1c | No new field. `arrivalId` already says which Location it is; 07 gains no format field. |
| ar-1d | (⚑ AR-1) The trip is free along a route that **exists** to the arrival place, from any Location, in its Area or another (an entrance too). No new destination: where no route reaches it, nothing is offered. The rule no longer needs `areaOf` to gate the trip; it only asks whether the route's `to` is some Area's `arrivalId`. |
| ar-1e | (⚑ AR-2) Only the route's own time is free. An obstacle on it still adds its `extraTurns`. |
| ar-1f | (⚑ AR-3) The checks a move asks for (a place's check, `alsoWhen`) still come up; only the time is free. |
| ar-1g | (⚑ AR-4) No mockup now: #372 builds the rule's pure function, no screen. Move on's row ("No time", or "1 turn" with an obstacle) gets its mockup in the loop that plays arrival on screen (G-251). |

Invented example: the Area "Mirefen" has `arrivalId` "0. The Landing". From "4. The Drowned Chapel", going back to The Landing takes no time; from The Landing to "1. The Reed Causeway" takes the causeway's 2 turns, as written. From "The Ferry Stair" in the Area "Saltmarsh Reach", the route into The Landing is free too (ar-1d). A route into The Landing with an obstacle of 1 extra turn costs that 1 turn (ar-1e).

## Where it goes

- **Spec B, ticket #372** carries the rule as one pure function beside `areaOf` (logic only, no screen, read by nothing yet): given a route and the places, whether its own time is free, and the obstacle's `extraTurns` that still count.
- **Playing it** (Move on's row, the database accepting a move of no time, the clock, the checks that still come up) is not in spec B: it waits with "arriving at its arrival place" (spec B, Out of Scope) and is G-251.

## Ruled 2 Dec (was ⚑ AR-1 to AR-4)

- AR-1 · B: only a route that exists to the arrival place is free, from any Location, same Area or another. Francis: "Duration is zero to any arrival location from 'connecting' locations"; from another Area, "B". → ar-1d, superseding ar-1b.
- AR-2 · B: an obstacle's `extraTurns` still count. → ar-1e.
- AR-3 · A: the move's checks still come up. → ar-1f.
- AR-4 · B: no mockup now; #372 is the pure function alone. → ar-1g.

Docs to update: `docs/specs/adventure-format.md` (story 36, B1's decision, seam 1's test line, Out of Scope); `docs/11-modelling-gaps.md` (G-251); `docs/09-decisions-log.md` (one [adventure] line for ar-1, one for ar-1d to ar-1g). 07 waits for #372's own "What the app does with it" line.
