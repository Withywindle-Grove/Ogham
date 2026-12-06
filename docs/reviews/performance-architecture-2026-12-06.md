# Performance, stage 2: a proposal for the architecture (2026-12-06)

For sitting A of the loop that `docs/intents/performance-architecture-2026-12-06.md` starts. Stage 1 is `docs/reviews/performance-2026-12-06.md`. Nothing here is built. Each question below is Francis's to rule (⚑); each has a recommendation.

## The finding in five lines

- One tap by anyone makes every device in the campaign reload every screen part it shows.
- With seven devices, one "Next turn" is 650 requests in one burst. A request that takes 20 ms alone takes up to 3 s in the burst.
- The fixes of 6 December cut what one device does twice. They do not cut what seven devices do together.
- Reload by table (pull request 695) gains 2 %: only 21 of the 60 logged tables log every change, so most parts cannot use it.
- The architecture document already says "All campaign data the user can see is cached locally" (`02-architecture.md`, Offline). The app reads the database from each screen part instead. That gap is the cause.

## How it was measured

The kit of stage 1, with one more script (seven browsers in one invented campaign: the GM, three players on the Scene, two on the Player tab, one on the Pack tab). The local database of the review at live size (2,714 entries). No network limit. The GM taps "Next turn" three times; the table gives the middle pass. Requests are counted without the browser's permission requests.

| | main (ff91b9f) | pull request 695 |
|---|---|---|
| Requests in all, one tap | 650 | 637 |
| The GM's device | 134 | 134 |
| Each player on the Scene | 130 | 126 |
| Each player on the Player tab | 44 | 43 |
| The player on the Pack tab | 39 | 38 |
| Every device quiet after | 3.6 s | 3.4 s |
| The slowest single request | 3.1 s | 3.1 s |

One device alone ends the same tap in about 0.25 s. In one reload a player's Scene asks the same tables many times: `actors` 13 times, `campaigns` 10, `events` 9, `expeditions` 9, `sessions` 8, `campaign_clocks` 7.

### What this does not show
- The live project, a real network and real tablets. There the burst meets the 8-second limit of a database statement, which stopped reads on 5 December.
- A player's tap. Only the GM's "Next turn" was measured with seven devices.
- The cost of the first load with a store.

## The proposal: one campaign store on each device

1. **The store.** One store per open campaign and person: in memory for the screens, and on the device (IndexedDB through Dexie) so a later start is short. It holds rows by table, exactly as the database sent them to this person. Sign-out, or another person signing in, deletes it, as the pack cache does today.
2. **The first read.** One database function gives the campaign's rows this person may read, a page at a time. It runs with the reader's own rights, so row-level security filters it as it filters every read today.
3. **Keeping it fresh.** A log line names the table and the row that changed. The device asks for that row only. After a gap (the tablet slept, the connection dropped) it asks for what changed since the last line it has.
4. **Screens read the store.** A screen part asks the store through one shared hook and redraws when its rows change. It does not ask the database. The 41 reload points (`useLogVersion`) go away table by table; a screen not yet moved keeps the old path.
5. **A tap answers at once.** A command changes the store first, shows the result with its toast and Undo, and sends the write. The database confirms or refuses; on a refusal the store goes back and the screen says why.
6. **Reads that hide data stay database functions.** What a player sees of a place, a town, the ways on and a map is worked out in the database (`*_for_players`, `scene_*`). The store keeps each answer and asks again when the group's signal row ticks (`group_place_signals`), which exists for this.

Expected for one "Next turn" with seven devices: 10 to 20 requests in all. This is an estimate until a first slice is measured.

## What stands in the way (found on 6 December)

- **Not every change is logged.** 21 tables log every insert, update and delete of every column. 23 log no delete, 8 log updates only, 1 logs no insert, 7 log some columns only, and 16 stored tables are not logged. Point 3 needs every change of a stored table to reach the device.
- **What a person may read of a row can depend on another table** (access rules). When that other table changes, rows appear or disappear for a person with no change of their own.
- **The setting rules** (2,615 entries on the live project) already have their own device copy and stamps. The store must use that, not copy it.
- **`SceneTime.tsx`** is 3,300 lines with 25 reads, and other loops edit it.

## Questions for the sitting (⚑)

1. **How does the device learn of every change?** (a) The log trigger on every stored table, for insert, update and delete of every column: more log lines, no new column. (b) A change stamp on every row, set by the database, and a "what changed since" read: a new column on about 60 tables, stored data changes. (c) Both: lines for the live path, stamps for the gap. Recommended: (c). Lines alone cannot fill a gap safely; stamps alone need polling.
2. **Rows that appear or disappear through an access rule.** (a) The first read runs again for the tables an access rule names, when the table it depends on changes. (b) The database writes a signal row per person or group when what they may read changes, as `group_place_signals` does today. Recommended: (b) where a signal exists, (a) elsewhere, each case listed in the spec with a database test.
3. **Is ruling B5 reversed?** (`docs/09-new/perf-review.md`: the device copy "stays in M9 for now".) Recommended: yes; the intent asks for it.
4. **A tap shown before the database agrees** (ruling B1, yes): which taps first, and what a refusal looks like. Needs a mockup from a designer session. Recommended first taps: Next turn, HP, move an item, spend coin, Undo.
5. **The order of screens.** Recommended: the Scene (GM and players), the Player tab, the Pack tab; then the rest. These three are what seven people have open during play.
6. **The target.** Recommended: one tap with seven devices is under 30 requests in all, every device quiet within 1 s on the local database, and the tapped result on screen within 100 ms. The check on a pull request gates the request counts (ruling B7).
7. **The 20th of December.** Recommended: questions 1 to 3 and 5 built and measured for the three screens by then; question 4 as far as its mockups allow. A real pass on the test project with seven browsers and the iPad some days before (ruling B8).
8. **Offline.** The store gives offline reading with no more work. Queued edits (`02-architecture.md`, Offline) are not part of this loop. Recommended: reading only.
9. **Pull request 695.** Its list of fully logged tables and its "a command tells its tables" are inputs to the design. Recommended: close it without a merge once the spec exists.

## What a builder must prove, per slice

- Hard rule 5: a database test per read function and per signal, that a player's store holds exactly what the access rules give that player today, and loses a row the moment the rules take it away.
- The seven-device pass before and after, in the pull request's text.
- A screen moved to the store shows the same pictures as before (the layout checks).

## Honesty

- The 10 to 20 requests are an estimate.
- The design is a proposal from one session. The loop's architecture pass (step 7, `.claude/README.md`) has not read it.
- How long the move of `SceneTime.tsx` takes is not known.
