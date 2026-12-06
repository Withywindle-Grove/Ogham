---
status: pending
milestone: speed for seven people (the performance architecture loop; next play session 20 December 2026)
absorbed-into: nothing yet (the spec of this loop, `docs/specs/`, is written from this file)
supersedes: nothing as a file. pa-4 narrows ruling B1 of `docs/09-new/perf-review.md` (Next turn and Undo wait for the database); pa-11 puts ruling B2 on hold until a measurement
---

# Performance architecture, sitting A (2026-12-06)

Francis ruled in chat with the session that ran the performance review, on 6 December 2026, one question at a time. His words are in quotes. The intent is `docs/intents/performance-architecture-2026-12-06.md`. The proposal and its nine questions are `docs/reviews/performance-architecture-2026-12-06.md`. The architecture pass that came before the sitting is `docs/reviews/performance-architecture-pass-2026-12-06.md`; questions 10 and 11 come from it.

Nothing here is built. Nothing visible is built before its mockup is approved.

## The rulings

| Id | Question | Ruling | Francis |
|---|---|---|---|
| pa-1 | How a device learns that something changed | Option (d) of the pass. The database sends a tick with no content to every member's device of the campaign. Each device then asks one read function for its screen, under its own rights. No log line and no row stamp carries the change. A stamp is added later only for a table that a measurement shows is too large to read again. A player's device may learn that something changed, and nothing more. | "1d" |
| pa-2 | What makes the tick, and how fast lost access takes effect | Every change to any stored table of a campaign sends one tick for that campaign: the tables that are not logged, a group change, a role change and a member removed included. One tap sends one tick. A device runs one read at a time per screen. A connected device drops data it may no longer read within one read (about 1 s locally). A device that was asleep or offline reads again before a person can tap, and a refused read empties that screen. The migration adds one tick table and its triggers: new stored data, nothing dropped or renamed. | "Yes" |
| pa-3 | The store on the device's disk (ruling B5), and offline (question 8) | Memory only in this loop. B5 stands. No offline work in this loop. The store is built so that a disk copy is added under it later with no change to a screen. After this loop the start of the app is measured; a slow start gets its own intent. | "B" |
| pa-4 | Taps shown before the database agrees (ruling B1) | First: HP, move an item, spend coin. Next turn and Undo wait for the database, as today. After the store is built, Next turn and Undo are measured with seven devices; one that is over 100 ms comes back as its own question, with a design for the queue. The prediction lives in the command, once (hard rule 3). A refused tap takes its toast back. Built after the store, and only when its mockup is approved; not promised for 20 December. | "Yes" |
| pa-5 | The order of screens | The players' Scene, the Player tab, the Pack tab, then the GM's Scene, then the rest. The first slice is the players' Scene only: one read function, the tick, the store in memory, the database tests of hard rule 5, the seven-device pass before and after. The stop rule: if the read function takes more than about 200 ms with seven callers, or a player's Scene stays above about 10 requests per device, the build stops and the design comes back to Francis. | "Yes" |
| pa-6 | The numbers for seven devices | The table below. The check on a pull request gates the request counts only (ruling B7). | "Yes" |
| pa-7 | 20 December, and the fallback | By the 20th: the players' Scene, the Player tab and the Pack tab on the store. The GM's Scene moves after the 20th. By 16 December: a pass on the test project with seven browsers and Francis's iPad. On 17 December Francis decides what goes live, from the measured numbers. A screen not proven by the 17th stays on the old path, with a limit on how many reads one device sends at the same time (a technical guard, not measured yet). The tick migration goes to the test project first; Francis pushes it to main before the 17th. | "Yes" |
| pa-8 | Pull request 695 (reload by table) | Closed without a merge; the branch is kept. Under pa-1 a device does not need to know which tables a change touched. | "Yes" |
| pa-9 | What stays outside the store | The setting rules (their own device copy and stamps), the log view (its own live channel) and pictures (files in storage) keep their present paths. The store holds the campaign's play data: what the Scene, the Player tab and the Pack tab show and change. The spec lists each table as "store" or "outside". | "Yes" |
| pa-10 | What the designer session draws | One session, one page, every state this loop makes visible: a tap the database refused; a tap that waits behind another; a screen that shows its last content while fresh data arrives (B3); the server did not answer, with its words and "Try again" (B9); a screen emptied because access was taken away. The first slice does not wait for it: it shows the same pictures as today. Francis starts the session after these rulings are on main. | "Yes" |
| pa-11 | Ruling B2 (a place opens in two steps) | On hold. After the players' Scene is on the store, the open of a place is measured; if it meets the 400 ms target, B2 is dropped by a new ruling. | "Yes" |

## The numbers (pa-6)

| Measure | Target |
|---|---|
| Requests per tap, per device, on a moved screen | 2 or fewer |
| Requests in all, seven devices, when the players' Scene, the Player tab, the Pack tab and the GM's Scene are moved | under 30 |
| Each read function, seven callers, local database | under 200 ms |
| Every device quiet, local database | within 1 s |
| The taps measured | the GM's Next turn and one player's "move an item" |
| Size of each answer | reported in the first slice; Francis sets the limit after it |
| The test project, seven browsers and the iPad | times reported, not gated, before 20 December (ruling B8) |

## Settled by these rulings (the pass's other questions)

| The pass asked | Settled by |
|---|---|
| May another device learn that something changed, with no content? | pa-1: yes |
| How long may a device show data after access is taken away? | pa-2 |
| Does a later start show stored rows before the access check? | pa-3: no disk copy, so no stored rows |
| May new sync lines appear in the Verbose log and count for Undo? | pa-1: the tick adds no log line |
| What is the fallback for the 20th? | pa-7 |

## What the spec must carry

- Hard rule 5: a database test per read function, that a player's answer equals what the access rules give that player today, and loses a row the moment the rules take it away. The cases of pa-2, each with a test: a member removed, a role change, a group change, a reveal taken back.
- The seven-device pass before and after each slice, in its `pr-text.md`.
- A moved screen shows the same pictures as before (the layout checks).
- The border of pa-9, as one table.
- Mockups: none for the first slice (data and logic only); the states of pa-10 name their mockup's file and approval date.

## Not known when ruled

- No number of this design is measured. The first slice is the first measurement.
- The architecture pass ran nothing; its counts come from a reading of the migrations.
- Whether the three screens of pa-7 fit before 17 December.
