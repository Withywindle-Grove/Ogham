# Intent: the performance loop

Author: Francis · Date: 2026-12-06 · Status: done (pull request 736); his words of 5 and 6 December 2026; compiled by the session that ran the review
## Problem
The app is slow at the table. A tap is followed by a long wait before anything happens. The GM and the players both feel it. It costs attention, which is the one thing the app is meant to save.

## What Francis said (word for word)
- 5 December, item 2 of `docs/intents/fixes-loop-2026-12-05.md`: "performance is poor, there is a long load time between presses and action. we need to review the app and decide how to improve it".
- At the scope check: "Slow taps is its own loop and is a comprehensive review".
- 6 December, during the review: "look for opportunities to increase responsiveness".

## Outcome
A tap answers at once: something on screen changes within a moment of the press, and the result follows without a wait a person notices. Opening the app and opening a campaign are short. The app stays quick as a campaign grows.

## Touches
- Process: one review first (`docs/reviews/performance-2026-12-06.md`), then the loop's sitting A on the changes a person can see.
- Code: how screens read data (`src/core/`, `src/app/`, the modules), the live updates (`src/app/campaignLog.tsx`, `src/core/events.ts`), the command path (`src/core/commands.ts`), the device store (`src/app/packCache.ts`), the build (`vite.config.ts`).
- Docs: `02-architecture.md` (Offline, Realtime), `12-coding-standards.md`, `testing.md` (a speed check), 06 where a loading state or an instant response is drawn.
- Packs: none. The review uses invented packs only.

## Constraints
- Hard rule 3: commands only; a faster path does not let a screen write to the database.
- Hard rule 5: hidden means hidden; a cache or a combined read sends nothing a person may not read.
- Hard rule 9: no new dependency without a yes. A profiler that is not already allowed counts.
- Hard rule 10: undo over confirm, no disabled button. An instant response keeps its toast and Undo.
- Hard rule 2: no pack content in anything committed. Every measured campaign is invented.
- Mockups first: a change a person can see (a loading state, an instant response, a layout change) needs an approved mockup.
- Stage 1 of the loop is read-only: it measures and reports. It holds no fix.

## Out of scope
- New features. Offline editing (M9), except where the review shows that a speed fix and M9 share the same groundwork.
- The creation, encounter and magic loops in flight.
- The database's hosting plan and region (reported if they matter; a change of plan is a spend decision).

## Open questions
- ⚑ The group B questions of the review, asked one at a time. Ruled so far: B1, yes; B2, yes if it helps; B3, yes; B4, yes; B5, no for now; B6, no; B7, yes; B8, logs and device count now, the session later; B9, yes (6 December; `docs/09-new/perf-review.md`).
- ⚑ What "fast enough" is, as numbers a check can hold (the review proposes them).

## Links (filled in later)
Review: `docs/reviews/performance-2026-12-06.md` · Ruling: — · Spec: — · Pull request: — · Status report: —
