---
status: written 2026-12-08 from the `/to-spec` step (Francis's "go", through the coordinator); the test seams agreed by Francis on 2026-12-08 ("Yes, the four seams"; Further Notes, "Seams"); tickets #798 to #805 made; sitting B rulings written in (EB1, EB4, EB7), 2026-12-08. No interview: everything below was ruled at sitting A or on page 74.
loop: encounter loop B (one spec)
rulings: docs/design/rulings/encounter-loop-b-a-2026-12-06.md (S1, elb-1 to elb-13, G-113 out, "Page 69 approved", "What follows from those"); docs/design/rulings/small-design-questions-2026-12-08.md (sdq-1, sdq-4, and "For the spec"); 09 lines in docs/09-new/encounter-loop-b-sitting-a.md and on `main` (sdq-1 to sdq-4). Earlier rulings read with them: ar-1, ar-1d to ar-1g (`adventure-arrival-return-2026-12-02.md`), lb-19, fxl-4, p2p-2, p2p-5, dp-5, mc-28a, enc-15, enc-23, dg-12, dg-19, ZS-T9, AS-T4
intents: docs/intents/encounter-loop-b-2026-12-06.md (accepted)
mockups: december/69-encounter-loop-b-sitting-a.html, approved 2026-12-07 (Francis the tablet-landscape and PC frames of the chosen options; Claude the phone frames 69-9, 69-15, 69-19; findings 1, 3 and 13 applied). december/74-small-design-questions.html, approved 2026-12-08 (Francis the tablet, Claude the phone), frames 74-C1 to 74-C3 and 74-P7: they replace frame 69-13 C's "after", which is not redrawn
order: EB1 first (the pack fields and readers). Then the migration-free rows (EB2 to EB5) side by side where they share no file. The three rows that need the database (EB6, EB7, EB8) wait: no migration enters this loop while the performance loop (pull request 736) is open, and their database half is built on Home One
migrations: three needed (EB6, EB7, EB8; flagged, see Further Notes, "Migrations")
---

# Spec: encounter loop B (arriving at an Area, the trip back, locks, and what a person carries)

The GM starts an expedition at an Area's arrival place with one tap, and the Area's `mode` fills in the exploration method. The trip back to an arrival place reads "No time" and moves no clock. Crossing into an Area of another mode changes the method by itself; the GM can also change it by hand. A locked way names its key and who carries it, and stays open once the GM says Yes. A way that opens after an event opens by the GM's "Open the way". Coin a person carries is a row on her sheet, sent like a find's coin. An entry of the setting named from a place reads like its same-pack twin. Every example is invented ("Saltwick Island", "The Sunken Mill", "Mother Sedge", "Wren", "herons").

## Problem Statement

**Starting at an Area is a hunt.** At Depart the GM opens the Area in "Where?" and finds "0. Arrival". A search for the Area's name finds nothing (G-254).

**An Area's `mode` does nothing.** A pack marks an Area `dungeon`, `pointToPoint` or `settlement` (lb-19). The app reads none of it: the GM sets the method by hand at Depart, and the method never changes during the trip.

**The trip back costs time it should not.** ar-1 ruled that a trip to an arrival place costs none of its own time. Move on still shows the way's written time, and the database refuses a move of no time (G-251).

**An encounter's distance has the wrong unit indoors.** The app's own Point to point says "feet" everywhere; a moor measures in feet too (enc-15).

**A lock is words.** A locked door is an obstacle's note, asked on every crossing. The app knows no key (G-173).

**A way that opens after an event never opens.** The pack writes a hidden route; the players' list never gains it. Only a visit opens a way by itself today (G-177).

**Coin a person carries is "missing".** A held line in the hoard's shape is counted with things no pack has, and nothing shows the coin (G-290).

**A setting entry named from a place shows nothing.** `statBlockRef` and `itemRef` on a place's contents, a person or a find are in 07 and in the packs; the app reads neither there (G-277).

## Solution

**Depart at an Area** (elb-1; 69-1, 69-3, 69-9). In "Where?", an Area that names an arrival place carries one plain button, **Arrive**, on its heading, folded or open. A tap picks its arrival place and returns to Depart. A search for the Area's name finds one row, "Arrive at 0. Arrival". An Area with no arrival place has no button. The same list opens from Move on's "Somewhere else…", so the button is there too.

**The method from the Area** (elb-2, elb-10, elb-11; 69-1, 69-2 C, 69-16). Depart fills in the method from the Area of the place picked:

| The Area's `mode` | Depart fills in | The quiet line under the switch |
|---|---|---|
| `dungeon` | the setting's way marked for a dungeon Area; with no mark, the way that counts in turns | "Set by The Sunken Mill." |
| `pointToPoint` | the way marked for it; with no mark, the app's Point to point | "Set by <the Area>." |
| `settlement` | Point to point (until the settlement sitting) | "Set by <the Area>." |
| none, or no Area | Point to point, as built (p2p-5) | none |

The GM may still change the method before Start; the quiet line goes once the GM picks another (finding 1).

**A crossing** (elb-2, elb-12; 69-17, 69-18). When a move takes the party into an Area whose method differs, the method changes in the same tap. The step says so before the tap, one line under "Then": "Changes to Wilderness, as The Shingle Beach is played." The toast: "Moved to 0. Arrival. Now exploring by Wilderness." No time passes for the crossing; the lights and the rest count carry as they stand. One Undo puts the party and the method back. Players read the method's name in their band and the line after the move: "You moved to 0. Arrival. Exploring by Wilderness now."

**By hand** (elb-13; 69-18 E, 69-19 D). "Exploration method…" in the band's ⋯ opens the method switch. A pick acts at once; toast "Now exploring by Dungeon." with Undo. It holds until the next crossing.

**The free trip back** (elb-3, elb-4, ar-1, ar-1d to ar-1g; 69-4, 69-5, 69-6). On Move on, a way whose far end is its Area's arrival place reads **No time**, from that Area or another. An obstacle's extra turns still count ("1 turn"). A tap moves, as any way. The clock does not move, no light burns down, the rest count does not move, no reminder comes due; the move's own checks still come up. Toast: "Moved to 0. Arrival. No time passed." with Undo. Players read "No time" on the same way. Leaving the arrival place costs the way's time.

**The distance's unit** (elb-5; 69-7). Where the party is point to point, the Distance sheet's unit and roll follow the Area's `mode`: a `dungeon` Area measures as the setting's turn-by-turn way does, any other as its longer way does. No new control.

**A locked way** (elb-6, finding 3; 69-10, 69-11, 69-15 A and B). On Move on, the row of a locked way carries the lock mark and "Locked: the strongroom door." The step's block reads "Locked: the strongroom door", then "Opens with the Iron key. Wren carries it." (or "No one in the party carries it."), then the pack's note. The question is the built one, "Do they get through?", Yes and No plain. Yes moves the party and leaves the way open for the campaign; toast "Moved to 7. The Strongroom. The strongroom door is open." with Undo, which puts the party back and locks the way again. Once open, the row loses its lock line and the question is never asked again. A lock that names no key shows the lock and the note only. Players read nothing new (dp-5, as built).

**A way that opens after an event** (elb-7; 69-12, 69-15 B). On the GM's Move on, such a way shows the lock mark and "Not open: when three lamps are lit." (the pack's words; with none, "Not open."), and one plain button, **Open the way**, in place of its ways. A tap opens it for the campaign; toast "Opened the way to 5. The Reed Gate." with Undo. It is then a way as any other, and the players' list gains it.

**Coin a person carries** (elb-8, sdq-1, sdq-4; 69-13 B, 69-15 C, 74-C1 to 74-C3, 74-P7). On the GM's person sheet, a held line of coin is a row like any other ("240 herons", "In a purse at her belt"); a priced lump is a row too ("A string of rings", "Worth about 160 herons"). A tap opens the built send (To a character, To the party stash). Once sent, a coin's row **leaves her list**; the built toast says where it went ("Sent to Wren: 240 herons." or "Put in the party stash: 240 herons."), with Undo. The sheet keeps no "Take it back" for coin: Undo from the toast or the log takes it back. A priced lump is not coin (sitting B, Francis, 8 Dec): it is sent as a thing with its words, the built `find.give` with no coins, and its worth stays the GM's, never handed out as coin. Once sent it stays on her list as "Sent to Wren." with "Take it back", like any other thing, as built. Her "Carries" line on the place's card names the coin until it is sent. When nothing is left, the sheet says "Nothing now." under "Carries". Coin is never counted as a thing missing from the packs.

**An entry of the setting named from a place** (elb-9; 69-14, 69-15 D). A place's contents line, a person or a find that names an entry of the setting pack (`statBlockRef`, `itemRef`) reads as its same-pack twin: the creature's Detail row, the person's stat line, the find's item line. A contents line's own `hp` stands in the stat line's hit points. Given out, the find arrives as the setting's own item, with its weight. An entry of a pack not attached shows no row, as built.

## User Stories

**Depart at an Area (elb-1)**
1. As a GM, I want an Arrive button on an Area's heading in "Where?", so that I start at the way in without knowing its number.
2. As a GM, I want Arrive on a folded heading too, so that I need not open the Area first.
3. As a GM, I want a search for an Area's name to find "Arrive at 0. Arrival", so that typing the Area's name works.
4. As a GM, I want no Arrive on an Area that names no arrival place, so that the button never leads nowhere.
5. As a GM, I want Arrive in the list that "Somewhere else…" opens, so that the list reads the same from both doors.
6. As a GM, I want the Area's name under the place picked, as built, so that I see which "0. Arrival" it is.
7. As a GM, I want a long Area name to wrap beside its button and count, so that nothing overflows at 375 px.

**The method from the Area (elb-2, elb-10, elb-11)**
8. As a GM, I want Depart to fill in the method from the Area's `mode`, so that the Area is played the way its pack says.
9. As a GM, I want "Set by <the Area>." under the switch when the Area filled it in, so that I know the app chose it.
10. As a GM, I want that line to go once I pick another method, so that it never says something untrue.
11. As a GM, I want to change the method before Start, as built, so that a wrong `mode` costs me nothing.
12. As a GM, I want a `dungeon` Area to fill in the way my setting marks for dungeons, so that a setting with two turn-based ways gets the right one.
13. As a GM, I want a setting with no mark to fall back to the way that counts in turns, so that older packs still work.
14. As a GM, I want a `settlement` Area to fill in Point to point, so that a dungeon's turns do not run on in a town.
15. As a GM, I want an Area with no `mode`, or a place in no Area, to fill in Point to point as built, so that nothing changes for them.
16. As a pack writer, I want one field on a way that marks it as the way for a `dungeon` (or `pointToPoint`) Area, so that I choose it.
17. As a pack writer, I want `pack:check` to name a mark on two ways for the same mode, and a mark with an unknown value, so that I fix it before play.

**A crossing (elb-2, elb-12)**
18. As a GM, I want the method to change by itself when the party moves into an Area of another mode, so that I do not have to remember.
19. As a GM, I want the step to say "Changes to Wilderness, as The Shingle Beach is played." before I tap Move, so that nothing surprises me.
20. As a GM, I want the toast to say "Now exploring by Wilderness.", so that I see the change happened.
21. As a GM, I want no time to pass at the crossing and the lights to burn on, so that no light burns for nothing.
22. As a GM, I want one Undo to put back both the party and the method, so that a wrong move is one tap to fix.
23. As a GM, I want no change when the next Area plays by the same method, so that nothing is logged for nothing.
24. As a player, I want my band's method and count to change with the GM's, so that my screen agrees.
25. As a player, I want the line after the move to say "Exploring by Wilderness now.", so that I know why my band changed.
26. As a player, I want nothing of the Area's `mode` sent to my device, so that hidden means hidden.

**By hand (elb-13)**
27. As a GM, I want "Exploration method…" in the band's ⋯, so that I can put right a wrong `mode` without ending the expedition.
28. As a GM, I want the pick to act at once with a toast and Undo, so that there is no confirm.
29. As a GM, I want my pick to hold until the next crossing, so that the app does not undo my choice in the same Area.

**The free trip back (elb-3, elb-4, ar-1)**
30. As a GM, I want a way to an arrival place to read "No time", so that I see the trip is free.
31. As a GM, I want it free from any Location, of its Area or another, so that the rule is the same everywhere.
32. As a GM, I want an obstacle's extra turns to still count ("1 turn"), so that a shut sluice still costs time.
33. As a GM, I want the clock, the lights, the rest count and the reminders not to move, so that "no time" is true.
34. As a GM, I want the move's own checks still to come up, so that an encounter on every move still happens.
35. As a GM, I want the toast "Moved to 0. Arrival. No time passed." with Undo, so that the free trip is said once the sheet has closed.
36. As a GM, I want leaving the arrival place to cost the way's time, so that only the trip in is free.
37. As a player, I want "No time" on the same way, so that my screen agrees with the GM's.
38. As a GM, I want two ways to the same arrival place both to read "No time", so that the pack's ways stay as written.

**The distance's unit (elb-5)**
39. As a GM, I want the Distance sheet's unit to follow the Area's `mode` when we play point to point, so that a moor reads yards and a cellar reads feet.
40. As a GM, I want no new control for it, so that the approved sheet stays as it is.

**A locked way (elb-6)**
41. As a GM, I want a locked way's row to say "Locked: the strongroom door.", so that I see it before I tap.
42. As a GM, I want the step to name the key and who in the party carries it, so that I need not search their things.
43. As a GM, I want "No one in the party carries it." when no one does, so that I know to ask how they get through.
44. As a GM, I want the built question "Do they get through?", so that a key, a pick or a shoulder all end in Yes.
45. As a GM, I want Yes to leave the way open for the campaign, so that I am never asked again.
46. As a GM, I want the toast to say "The strongroom door is open.", so that a door forced without its key is not called unlocked.
47. As a GM, I want Undo to put the party back and lock the way again, so that a wrong Yes is one tap to fix.
48. As a GM, I want a lock that names no key to show the lock and its note only, so that a missing key reads plainly.
49. As a player, I want nothing new about a lock on my device, so that I learn of it only as I learn of any obstacle.

**A way that opens after an event (elb-7)**
50. As a GM, I want a way not yet open to show the pack's words for what opens it, so that I know when to open it.
51. As a GM, I want one "Open the way" button on its row, so that every kind of event is one tap.
52. As a GM, I want "Not open." when the pack gives no words, so that the row still makes sense.
53. As a GM, I want the opened way to stay open for the campaign, with Undo, so that it acts like any way after.
54. As a player, I want the way to join my list once it is opened, and never before, so that hidden means hidden.
55. As a player, I want a way that opens after a visit to work as built, so that nothing I already have changes.

**Coin a person carries (elb-8, sdq-1, sdq-4)**
56. As a GM, I want a person's coin to be a row on her sheet, so that I can give it out.
57. As a GM, I want a priced lump to be a row with its worth, so that I see what it is.
58. As a GM, I want the built send for coin, so that it reaches a character or the stash with the app's sums.
59. As a GM, I want the coin's row to leave her list once sent, so that her list shows only what she still carries.
60. As a GM, I want the toast to say where the coin went, with Undo, so that a wrong send is one tap to fix.
61. As a GM, I want things that are not coin still to stay as "Sent to Wren." with "Take it back", so that nothing built changes.
62. As a GM, I want her "Carries" line on the place's card to name the coin until it is sent, so that the card and the sheet agree.
63. As a GM, I want "Nothing now." under "Carries" when her list is empty, so that the sheet is not blank.
64. As a GM, I want coin never counted as missing from my packs, so that the quiet line counts only real gaps.
65. As a GM using a screen reader, I want focus to move to the next row when the coin's row leaves, so that I do not lose my place.
66. As a player, I want nothing of a person's coin on my device before it is given, so that the GM's sheet stays the GM's.

**An entry of the setting named from a place (elb-9)**
67. As a GM, I want a contents line that names a setting creature to show its Detail row, so that the stat line is at hand.
68. As a GM, I want the line's own `hp` in the stat line's hit points, so that this creature's number is shown.
69. As a GM, I want a person named from the setting to show her stat line, so that she reads like the adventure's own people.
70. As a GM, I want a find named from the setting to show its item line, so that I know what it is.
71. As a GM, I want that find given out as the setting's own item, with its weight, so that encumbrance is right.
72. As a GM, I want no row for an entry of a pack not attached, as built, so that nothing breaks.

**Everywhere**
73. As anyone, I want every new line to fit at 375 px with a 44-letter name, 0 and 999, in light and dark, so that the phone reads as the tablet.
74. As anyone, I want every new target 44 px and 8 px from the next (Arrive, Open the way, each method option), so that I tap what I mean.
75. As anyone, I want the lock mark said in words beside it, not by colour, so that greyscale reads.
76. As a GM, I want every new act logged and undone by a reversing event, so that nothing is erased (hard rules 3 and 4).

## Implementation Decisions

**EB1. The pack fields and their readers (first; logic and the checker; no screen, no migration).**

| Field | Where | Shape | Without it |
|---|---|---|---|
| `forArea` | a mode of the rules set's `exploration.modes` | `"dungeon"` or `"pointToPoint"` | `dungeon`: the mode whose step is a turn; `pointToPoint`: the app's Point to point |
| `locked` | a route | `{ keyItemId?: "<item id>", note?: "<words>" }` (G-173's own shape) | not locked |
| `onlyAfter` | a route | `{ note?: "<the pack's words for what opens it>" }` | as built (`hidden`, `opensAfter`) |

- The field names are the spec's (Left open of sitting A); sitting B may change them.
- One function gives the method an Area is played by: an Area's `mode` and the setting's modes in, a mode id out (the rules of the Solution's table). Depart (EB2), a crossing (EB7) and the distance's unit (EB3) all use it.
- `locked` makes the route's obstacle one the GM decides, whatever `barrier.needsApproval` says. A route may have both `barrier` and `locked`; the block reads "Locked:" with the barrier's name.
- A route with `onlyAfter` is closed until opened (EB8), on the GM's and the players' reads. Routes are read by `readRoute` (`src/modules/library/routes.ts`); the GM's open routes by `openRoutes` (`src/modules/expedition/moveOnWays.ts`); the players' by `public.campaign_ways_on` (newest: `supabase/migrations/20261203235500_renamed_route_ends_465.sql`).
- A held line in the hoard's shape (AS-T4: coins, or a value with no item) is read as coin or a priced lump, not as a missing item (today `personHolds`, `src/modules/expedition/personHolds.ts`, counts it missing).
- `statBlockRef` and `itemRef` on a contents line, a person and a find are read through the setting's entries, as a table row's `statBlockRef` (`src/modules/expedition/tables.ts`) and a shop line's `itemRef` (`src/modules/library/packShops.ts`) are today; a contents line's `hp` is read as a whole number from 0.
- `pack:check`: `forArea` on two modes for the same value, or an unknown value; `locked.keyItemId` naming no item of an attached pack; `onlyAfter` and `opensAfter` on the same route; a `statBlockRef` or `itemRef` that names nothing (already checked where 07 says; extend to the new homes).
- 07 (An Area; Exploration; routes; ZS-T9; AS-T4), `pack-checker.md`, 11 (G-173, G-177, G-251, G-254, G-277, G-290) updated.

**EB2. Depart at an Area (69-1, 69-2, 69-3, 69-8, 69-9, 69-16 A to D, 69-19 A). No migration.**
- "Where?" (the Place picker, `src/app/PlacePicker.tsx`, as built): Arrive on each Area heading that has an arrival place; the search's Area row; the same list from "Somewhere else…".
- Depart: the method filled in from EB1's function; the quiet line "Set by <the Area>." while the GM has not changed it. `start_expedition_at` (`supabase/migrations/20261106140000_m8b_0_places_from_packs.sql`) already takes the method: nothing new in the database. Depart's pop-up is in `src/app/SceneTime.tsx`.

**EB3. The distance's unit from the Area (69-7). No migration.**
- Where the expedition plays the app's Point to point, the Distance sheet (`distanceOf`, `src/modules/expedition/encounterSequence.ts`) reads its unit and roll from the mode EB1's function gives for the party's Area; a `dungeon` Area takes the setting's turn-by-turn mode's, any other the longer one's. Where the expedition plays a setting's own mode, as built.

**EB4. Coin a person carries (69-13 B, 69-15 C, 74-C1 to 74-C3, 74-P7). No migration expected.**
- The person sheet (`src/app/PersonSheet.tsx`): a coin row and a priced-lump row; the built send; the row leaves her list once sent (sdq-1), "Nothing now." when the list is empty (sdq-4); focus to the next row, else to "Edit the piece's words" (page 74 finding 11). The place card's "Carries" line (`carriesWords`, `src/modules/expedition/personHolds.ts`) names coin until it is sent. Every screen that reads a person's held lines, found by the callers of `personHolds`, `heldStates` and `carriesWords`: the person sheet, `src/app/PlaceFacts.tsx` and `src/app/GmPlacePage.tsx`; each shows coin the same way. The quiet "isn't in your packs" count leaves coin out.
- What she still holds is read from the log (dg-12), as built; a coin's send is the built `find.give` with coins (`src/modules/expedition/findSend.ts`).
- A priced lump (ruled at sitting B; the scout found the built send gives it as a thing, by its words, with no coin): it stays on her list as "Sent to Wren." with "Take it back". A held key needs an item id (`held:<person>:<item>`) and a coin line or a lump has none, so the builder gives each one from the pack, for example its place in her list; the database's key pattern takes any pack-id word, so no migration. If that fails, the builder stops and writes a scope check.

**EB5. An entry of the setting named from a place (69-14, 69-15 D). No migration expected.**
- The GM's place card: the Detail row under a contents line, the person's stat line, the find's item line, read through EB1. Every screen that shows a piece's lines at hand, found by the callers of `src/app/placeLinesAtHand.ts`: `PlaceCard.tsx`, `GmPlacePage.tsx`, `SceneTime.tsx`, `LinkedNote.tsx` (all in `src/app/`); and the person's line in `src/app/TownPlaceSheet.tsx`. Each reads the setting's entry the same way. A find given out names the setting's library entry in `find.give`, as built for an adventure's own entry.

**EB6. The free trip back (69-4, 69-5, 69-6, 69-9 D). Needs a migration (Home One).**
- Move on's row (`src/ui/MoveOnParts.tsx`, `src/modules/expedition/moveOn.ts`) reads "No time" where `arrivalTrip` (`src/modules/expedition/areas.ts`, built by #372, read by nothing yet) says the route is free; "1 turn" etc. with an obstacle's extra turns.
- The move command takes a move of no time. The database today refuses one (`place_moves.turns` between 1 and 1000, `seconds` at least 1; `supabase/migrations/20261111150000_dec_4c_move_between_places.sql`). The migration accepts 0 turns only when the far end is the arrival place of its Area, read from the stored pack entries, and refuses it otherwise. A move of no time moves no clock, burns no light and starts no reminder; the move's checks still come due.
- The players' read of the ways on (`campaign_ways_on`) says a free way is free, so their row reads "No time"; it sends nothing of `arrivalId` or `mode` (hard rule 5; a database test).
- The toast's words; the log line as for any move.

**EB7. The method at a crossing and by hand (69-17, 69-18, 69-19 B to D). Needs a migration (Home One).**
- A new command changes an expedition's method: nothing changes an expedition's `mode` after Start today. One logged event, undone by a reversing event; the GM's alone (a permission case each way); its row in `logged_commands`.
- A crossing: the move into an Area whose method (EB1's function) differs from the expedition's changes the method in the same command as the move, so one Undo reverses both. No time passes for the change; lights and the rest count carry; only the step changes.
- By hand: "Exploration method…" in the band's ⋯ (a new menu row), the method switch in a pop-up (a sheet from the foot on a phone), the same command. It holds until the next crossing: a crossing compares the new Area's method with the expedition's method, not with the last Area's.
- The step's line "Changes to <method>, as <Area> is played." under "Then"; the toasts; the players' line after the move.
- **The band's step count starts again at 1 after a change of method** (ruled at sitting B, Francis, 8 Dec). Today the count is `elapsedSteps(now, startedAt, stepSeconds)` (`src/modules/expedition/clock.ts`) from the expedition's start, so after a crossing it would read the old time in the new step (7 turns of dungeon, then Wilderness, reads "watch 1"; back to Dungeon, about "turn 49"). The change therefore stores the campaign's clock at the moment of the change, in this row's migration, and the count reads from that moment. The clock itself is one seconds counter and the next step adds one whole step from now (`nextStep`, `procedure.ts`), so a time between two steps is no problem for it. Undo of the change restores the earlier start. A database test and a unit test each cover a count after one change and after two.

**EB8. Locks and ways that open (69-10, 69-11, 69-12, 69-15 A and B). Needs a migration (Home One).**
- A way's state for the campaign: "open" for a locked way after Yes, "opened" for an `onlyAfter` way after "Open the way". A new table of way states, by campaign and route, GM-written through commands, each undone by a reversing event.
- Commands: the move through a locked way with Yes records it open in the same command as the move (one Undo locks it and puts the party back); "Open the way" records it opened. Each logged; permission cases.
- The GM's Move on: the lock line, the step's "Locked:" block naming the key and its carrier (read from the party's inventory lines and the person each belongs to; the GM's read), "Not open: …" and Open the way.
- The players' read of the ways on is widened to an opened `onlyAfter` way, and only that (a database test proves a closed one is never sent, and a lock's key and note never are).
- The toasts' words, finding 3: "The strongroom door is open."

**Shared rules, one function each** (driver: "One shared rule, one function").
- The method an Area is played by: EB1 adds it; EB2, EB3 and EB7 use it.
- Whether a way is free: `arrivalTrip` (`src/modules/expedition/areas.ts`), built; EB6 reads it, and the database's check follows the same rule.

## Testing Decisions

A good test checks what a GM or a player sees and what a tap does: which method Depart fills in, what a row and a toast say, what the log reads, what a player's device receives. Never internal shapes. Each test's purpose is written first as a plain sentence. Every setting, place, person, item and number is invented.

**Seam 1: the pack readers** (prior art: `areas.test.ts`, `routes.test.ts`, `moveOnWays.test.ts`, `personHolds.test.ts`, `encounterSequence.test.ts`, the pack checker's tests).
- The method an Area is played by: each row of the Solution's table, with and without `forArea`; two turn-based modes and no mark.
- `locked` with and without a key; `onlyAfter` with and without words; a route with `barrier` and `locked`.
- A held coin line and a priced lump read as coin, not missing.
- `statBlockRef` and `itemRef` on a contents line, a person and a find; a contents line's `hp` of 0 and 999; a ref to a pack not attached.
- The distance's unit for a `dungeon` Area and a moor while playing Point to point.
- `pack:check`: each new note, on an invented pack that earns it; a pack with none of the fields earns none.

**Seam 2: the commands and the database** (prior art: the place move database tests, the ways-on tests including `sf_311`'s, the encounter answers' tests, the permission cases, the undo tests). The database tests run on Home One.
- A move of no time into an arrival place is taken; one into any other place is refused; Undo reverses it; the clock, lights and rest count do not move.
- The method's change: by hand and at a crossing, logged, undone; at a crossing one Undo reverses both the move and the method; a player is refused.
- A lock's Yes records the way open; Undo locks it again; "Open the way" and its Undo; a player is refused.
- **Hidden means hidden.** A player's ways read "No time" on a free way and gain an opened way, and nothing else: no `arrivalId`, no `mode`, no closed `onlyAfter` way, no lock's key or note.
- The app's command list and `logged_commands` match (the built health test).

**Seam 3: the rendered screens** (prior art: `departList.test.tsx`, `placePicker.test.tsx`, `moveOnParts.test.tsx`, `personSheet.test.tsx`, `placeCard.test.tsx`, `startClock.test.tsx`).
- Depart: Arrive on a folded and an open heading; the search row; the method filled in and "Set by …"; the line gone after a change; no Arrive on an Area with no arrival place.
- Move on: "No time"; "1 turn" with an obstacle; the toast; the players' row.
- A crossing: the step's line, the toast, Undo; by hand from the ⋯.
- A lock: the row's line, the block with and without a carrier, Yes and its toast, Undo, never asked again.
- An `onlyAfter` way: the words, "Not open.", Open the way, the toast, Undo.
- The person sheet: coin and lump rows, the send, the row gone, the toast with Undo, "Nothing now.", focus after the row leaves; a thing still "Sent to Wren."; the card's "Carries" line.
- The place card: the setting entries' rows; `hp` 0 and 999.
- Messy: a 44-letter Area name, 999 places, 999 turns, 999,999 herons, a long condition.

**Seam 4: the real-browser layout suite** (`tests/layout/`; prior art: the Depart, Move on and person sheet checks). At 1180 × 820, the PC (1440) and 375, light and dark, Playwright at most `--workers=2`: the chosen frames of page 69 and 74-C1 to 74-C3, 74-P7. Every new target 44 px and 8 px from the next; nothing overflows. Gallery pictures expected to change are listed per ticket.

## Out of Scope

- Light from a spell (G-113): the magic loop (MG6).
- A settlement played beyond Point to point, and a dungeon's room-by-room navigation (ha-4): their own sittings (elb-11).
- A locked container, and an item that makes a hazard safe (G-173's other half, ZS-F21's extension).
- The app unlocking or opening by itself (elb-6 B, elb-7 B: not chosen).
- Depart opening already filled with the last Area's arrival place (elb-1 B: not chosen).
- A second button for the trip back on the place card (elb-3 B: not chosen).
- A "why" line beside "No time" (finding 6: none proposed).
- The private packs' own pass (`forArea`, `locked`, `onlyAfter`, the refs): the Pack Creator's, after EB1 merges.
- Frame 69-13 C's redraw: page 74 replaces it (sdq-1); the redraw is the designer's, not this loop's build.

## Further Notes

**Seams** (agreed by Francis on 2026-12-08: "Yes, the four seams"). Four, the same four as encounter loop A: seam 1 the pack readers; seam 2 the commands and the database (Home One); seam 3 the rendered screens; seam 4 the real-browser layout suite. No new seam.

**Migrations (flagged).** Three rows need one each: EB6 (a move of no time), EB7 (an expedition's method changed), EB8 (a way's state, and the players' read widened). The project's rule: no migration enters a new loop while Home One holds the performance loop's tickets (pull request 736, open on 8 Dec). So EB6 to EB8 cannot start until the performance loop is merged. EB1 to EB5 need none and may start once fixes loop 2 is merged to `main`. EB6 and EB7 both change the move's database function: one ticket after the other, never side by side. None drops, renames or deletes data; each adds or widens.

**Checked before sitting B.** Both parts found in the code on `main` 25a0973 (a priced lump: EB4; the clock between two methods' steps: EB7), and ruled at sitting B.

**Honest caveats.**
- The field names in EB1 (`forArea`, `locked`, `onlyAfter`) were this spec's choice; Francis kept them at sitting B (8 Dec 2026).
- A cottage on a moor still reads the outdoor unit under elb-5; the GM types the number.
- A key carried by someone outside the party is not found: the step says "No one in the party carries it." (69-11 C).
- The private packs show none of this until the Pack Creator's pass writes the new fields.
