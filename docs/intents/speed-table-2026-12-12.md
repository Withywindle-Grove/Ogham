# Intent: fast at the table, with every device in play

Author: Francis · Date: 2026-12-12 · Status: done (pull request 1208); accepted (his words of 12 December 2026; compiled by the speed thread)

## Problem
After the performance loop, the speed batch and the device copy loop, the app is still slow at the table. On 12 December's speed check (grimoire-notes `scratch/speed-check/report-2026-12-12.md`, branch `claude/project-thread-0fihhc`), a player's first open still takes about 5 s with seven devices. One GM Next turn costs about 180 requests across seven devices, 133 of them from the GM's device. The cause is the design: each change sends a small signal, and each device then reads its whole screen again from the database. So each added device makes every tap slower for every device. The plan of 12 December (grimoire-notes `scratch/speed-next/plan-2026-12-12.md`, branch `claude/project-thread-x9ic8a`) gives the findings and the stages.

## What Francis said (word for word)
- "After all of our speed improvements the app of still slow. I need big picture ideas to reduce latency and increase tactile and visual responsiveness especially with many concurrent users. I'm noticing the greatest spend on the scene tab and when revealing hidden information to players, as well as during encounters. Slowness in this app renders it useless at the table and undermines faith in the solution by its users. I need bold ideas with big improvements even to the point of substantial rework"
- On the plan: "I like the plan but we hold the db spend item till the other changes are made. We can measure during the game next Sunday the 20th"

## Outcome
The device holds the campaign. Screens draw from the device's copy and never wait for the network to draw. Each tap shows at once and the database confirms behind it. A change by one person reaches the others with its content, so no device reads its whole screen again. The GM's Scene opens from one read. The Scene tab, a reveal to players and an encounter tap feel immediate with every device of the table in play.

## Touches
- The GM's Scene (`src/app/SceneTime.tsx`, about 25 read effects): one read, then live on changes (stage 1).
- How a change reaches the other devices: today a tick on `campaign_ticks` and a full read (`src/core/campaignStore.ts`, `src/app/campaignLog.tsx`); to be the changed rows pushed by the database (stage 2).
- A reveal of an item drops each player's kept setting rules (`RULES_TABLES` in `src/app/campaignLog.tsx`) (stage 0d).
- The taps that show at once (`src/app/predictions/`), to grow towards all taps (stage 3), with the device copy (#886, #895).
- The request counter and the timing kit (`scripts/perf-count.mjs`, `docs/testing.md`), to become time budgets that fail a build.

## Constraints
- Hard rule 5: hidden means hidden. The database decides what reaches the GM, each player and the party; a pushed change obeys the same rights as a read.
- Hard rules 3 (commands only), 4 (nothing erased), 9 (no new dependency without a yes), 10 (undo over confirm).
- Mockups first for anything a person can see (a reveal arriving, a refused tap where page 71 does not draw it).
- Stages that each merge alone, so the open loops that change the same files are not blocked.
- The bigger database (spend) is held until the other changes are made (Francis, 12 December).

## Out of scope
- A bigger database plan, for now (held, above).
- Offline play as a feature: the device copy here is for speed; offline queueing stays as `docs/02-architecture.md` says.

## Open questions
- ⚑ Hard rule 5 for pushed changes: is a private channel per person, authorised by database policies, "the database enforces it"?
- ⚑ The speed budgets that fail a build (a tap, another person's change, an open).
- ⚑ Which taps show at once first: encounter taps, reveals, or all.
- ⚑ What players see when a reveal arrives.
- ⚑ What must be on `main` for the game of 20 December.

## Links (filled in later)
Plan: grimoire-notes `scratch/speed-next/plan-2026-12-12.md` · Ruling: [`speed-table-a-2026-12-12.md`](../design/rulings/speed-table-a-2026-12-12.md) · Spec: — · Pull request: —
