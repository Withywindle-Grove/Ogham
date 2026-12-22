# Intent: a lasting fix for speed, seven people at the table

Author: Francis · Date: 2026-12-06 · Status: done (pull requests 736, 908, 1208), except start-up straight into the last campaign (#895); his words of 6 December 2026; compiled by the session that ran the performance review
## Problem
A live play test on 6 December could not be played: the app was too slow to use. The fixes of the same day (`docs/09-new/perf-*.md`) trim the waits of one device. They do not change why the app is slow with a full table: each screen part asks the database for its own rows, and asks again after every change by anyone.

## What Francis said (word for word)
- "In a live play test performance was so terrible it rendered the app unusable performance improvements are now the top priority. We need to assume seven concurrent users at minimum."
- "Next session will be on the 20th we have time to do it properly"
- "I want a lasting and well designed solution, even if it means fundamental and architectural changes to the app"
- To the direction of one campaign store on each device: "Approved, write the intent and prepare sitting A"

## Outcome
Seven people play in one campaign, each on a device, and nobody waits. A tap shows its result at once. A change by one person reaches the others without a burst of reads. The app stays quick as the campaign and its packs grow. The design that gives this is the lasting one: it is not a patch on the present way of reading data.

## What was measured
`docs/reviews/performance-architecture-2026-12-06.md` holds the seven-device measurement and the proposal for sitting A. In short: one "Next turn" with seven devices is 650 requests in one burst, and a request that takes 20 ms alone takes up to 3 s in it.

## Touches
- Process: the build loop. This intent, sitting A on the proposal, a spec, tickets. It reopens ruling B5 of `docs/09-new/perf-review.md` (the device copy, "no for now").
- Code: how every screen reads data (`src/app/`, the modules' loaders), the live updates (`src/app/campaignLog.tsx`, `src/core/events.ts`), the command path (`src/core/commands.ts`), the device store (`src/app/packCache.ts`, Dexie).
- Database: migrations for the sync (which changes are logged, or a change stamp per row) and for the first read of a campaign.
- Docs: `02-architecture.md` (Offline, Realtime, the folder layout's `sync`), `04-data-model.md` if rows get a stamp, `12-coding-standards.md`, `testing.md` (a speed check with seven devices).
- Packs: none. Every measured campaign is invented.

## Constraints
- Hard rule 3: commands only. A store on the device is a copy to read; a screen still changes data through a command.
- Hard rule 4: nothing erased. The sync adds no way to delete.
- Hard rule 5: hidden means hidden. The store holds only what the database sent this person; row-level security decides it, not the app.
- Hard rule 9: no new dependency without a yes. Dexie is allowed already.
- Hard rule 10: undo over confirm. A tap that shows its result at once keeps its toast and Undo.
- Mockups first: what a person sees when the database refuses a tap already shown, and any loading state, needs an approved mockup.
- The next play session is on 20 December 2026. What is not moved to the new design by then keeps working the old way.
