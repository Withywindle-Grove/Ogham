---
status: pending
milestone: encounter loop B, sitting A (elb-1 to elb-5 as ⚑, not yet ruled): arriving at an Area's arrival place, and the free trip back (G-254, G-251)
absorbed-into: nothing yet. `docs/design/mockups/index.md` (page 69, for sitting A, not approved). 03 to 07, 09 and 11 wait for Francis's answers
supersedes: none
---

# Encounter loop B: sitting A, draft of 6 December 2026

Prepared by the designer as a studio worker, from the driver's brief. **Nothing here is ruled.** Each ⚑ is one question for Francis, with options, costs and the designer's lean. The intent: `docs/intents/encounter-loop-b-2026-12-06.md`.

**Mockup:** `docs/design/mockups/december/69-encounter-loop-b-sitting-a.html` (page 69: tablet landscape first, then the PC, then the phone; the critique's seven findings under the drawings). Not approved.

## Already ruled (cited, not reopened)

| What | Where |
|---|---|
| An Area may carry `mode` (`pointToPoint`, `dungeon`, `settlement`) and `arrivalId`; nothing reads them yet | lb-19 (`loop7b-setting-and-adventure-packs-2026-11-30.md`); 07, An Area; 11 G-254 |
| The arrival place reads "0. Arrival", written by the pack, for the GM and the players; no app rule | fxl-4 (`fixes-loop-a-2026-12-05.md`) |
| A trip **to** an arrival place along a route that exists costs none of its own time, from its Area or another; an obstacle's `extraTurns` still count; the move's checks still come up; leaving costs the way's time; no route is added | ar-1, ar-1d to ar-1f (`adventure-arrival-return-2026-12-02.md`); built as a function read by nothing (`arrivalTrip`, #372) |
| Move on's row says "No time", or "1 turn" with an obstacle; its drawing waits for this loop | ar-1g |
| The party stands only at a Location; Depart's "Where?" offers Locations, never an Area | p2p-2, p2p-5 (`scene-point-to-point-2026-11-18.md`); page 24 DP1, page 44 DP3 |
| At Depart a Location fills in Point to point; the GM may change it | p2p-5 |
| A player's device gets each way's time | 03, The ways on (mc-28a) |
| An encounter's distance has its mode's unit and roll; the app's Point to point says "feet" until this loop | enc-15, enc-23 (`encounter-loop-a-2026-12-05.md`); `specs/encounter-loop.md` |
| Loop B's scope: G-254, G-251, the gap list's items 57 and 64, G-113 | enc-9 |
| G-113 (light from a spell) is built by the magic loop (MG6) | `specs/magic-loop.md`, SB-2 "B", SB-8 "A" |

## What follows from those (the designer's reading; say if wrong)

- **G-113 leaves this loop**: the magic loop took it after enc-9 was ruled.
- **Entering an Area by Move on needs no rule.** An entrance is a route to a Location the pack names (07); the party lands where the route says.
- **A free move is a move.** One tap, a log line, Undo by a reversing event (hard rules 3 and 4). The clock, lights, the rest count and reminders do not move. The database refuses a move of no time today: it must accept one into an arrival place and no other (a migration; for the spec).
- **Nothing new reaches a player's device** beyond "No time" on a way (⚑ 4): `mode` and `arrivalId` stay on the GM's entry (hard rule 5).

## ⚑ 1 (elb-1). At Depart, how is the party put at an Area's arrival place?

Today the GM opens the Area in "Where?" and taps "0. Arrival", first by number. A search for the Area's name finds nothing.

| Option | What | Cost |
|---|---|---|
| **A** (lean) | A plain **Arrive** button on the heading of each Area that names an arrival place; a search for the Area's name finds one row, "Arrive at 0. Arrival". The same list serves "Somewhere else…" | About a day |
| B | The Depart pop-up opens already filled with the arrival place of the Area last played | Half a day; guesses wrong for a new Area. Can be added to A |
| C | As built | None |

Frames 69-1, 69-2 B, 69-3, 69-9. The critique's findings 1 and 2 bear on A (the button only on a folded heading; its word).

## ⚑ 2 (elb-2). Does this loop play an Area's `mode`?

| Option | What | Cost |
|---|---|---|
| **A** (lean) | No. Every Location stays Point to point at Depart; the dungeon and settlement sittings decide how those Areas are played (11 G-254 says so) | None |
| B | Depart fills in the setting's dungeon way for a `dungeon` Area | A day, and a rule for which of the setting's ways is the dungeon one: a way carries only its own name and step |
| C | B, and the app asks to change method when the party crosses into an Area of another mode | Days: no command changes an expedition's method today |

Frame 69-2 C.

## ⚑ 3 (elb-3). Where is the free trip back tapped?

| Option | What | Cost |
|---|---|---|
| **A** (lean) | On Move on's own row: the way reads "No time" and a tap moves, as any way. The toast gains "No time passed." | A day or two, most of it the database and the clock |
| B | A, and a second button beside Move on on the place's card where a route back exists | Half a day more; a third control on every such place |

Frames 69-4, 69-5. With two ways to one arrival place, both read "No time" (finding 3: kept, the ways are the pack's).

## ⚑ 4 (elb-4). Do players read "No time" too?

| Option | What | Cost |
|---|---|---|
| **A** (lean) | Yes, as the GM does. It tells them nothing the number 0 has not | None beyond the row |
| B | No: their row keeps the written time | The two screens disagree; a second reading of a way's time in the database |

Frame 69-6.

## ⚑ 5 (elb-5). The unit of an encounter's distance where the party is point to point

Carried from the encounter loop (enc-15; its spec's Out of Scope).

| Option | What | Cost |
|---|---|---|
| **A** (lean) | The Area's `mode` decides: a `dungeon` Area measures as the setting's turn-by-turn way does (its unit and roll), any other as its longer way does | Half a day; no pack work. A cottage on a moor still reads the outdoor unit; the GM types the right number |
| B | A pack's mark on a place, "indoors", covering the places inside it | A new 07 field, the checker, and a pass over every adventure |
| C | The GM picks the unit on the Distance sheet | One more control on a sheet approved on 5 Dec |

Frame 69-7. A is independent of ⚑ 2: it reads `mode` as data and plays nothing.

## Not found: for the driver

- **Items 57 and 64 of the driver's 5 Dec gap list.** The list is not in the notes (`memory/`, its sittings, briefs and handover name the numbers only) or in the driver scratchpads the designer could read. Not guessed, not drawn. If either is visible, it needs its own frame before the sitting.

## Left open

- How a dungeon Area and a settlement Area are played: their own sittings (⚑ 2 A).
- A "why" line beside "No time" (finding 6): none proposed.

## Docs to update (once ruled; none touched now)

05 (Sessions, Depart; Point to point; A move between linked places); 06 (Place picker; Move on (linked spots); Toast words); 07 (An Area: what the app does with `mode` and `arrivalId`); 03 (The ways on, if ⚑ 4 A); 04 and the move's migration (a move of no time); 11 (G-251, G-254, G-292; G-113's row names the magic loop already); 08 (the line of loops). 09 lines go in `docs/09-new/encounter-loop-b-sitting-a.md` at the sitting, one per ⚑ as ruled.
