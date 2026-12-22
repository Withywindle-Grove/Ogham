# Intent: the speed batch (fewer waits, nothing a player sees changes)

Author: Francis · Date: 2026-12-09 · Status: done (pull request 906); accepted (his words of 9 December 2026; compiled by the speed-pass thread)

## Problem
The app is still not fast enough at the table. Measured on 9 December, with seven devices on the test project over the real network (grimoire-notes `scratch/performance-2026-12-09/notes.md`):
- Opening the campaign takes 4.3 to 4.6 s on every player's device. Most of it is the setting rules, downloaded in a chain: three pages of `campaign_library` one after another (page 1 alone 2.1 s), then `library_entry_secrets`, then `campaign_calendars`.
- A tab takes 0.27 to 0.86 s, even on a second visit, because the tab is drawn again from nothing.
- After each answer of a read function, more reads follow it in a chain: the Player tab's read waits for the Scene's, then four log reads (`events` three times, `campaigns`). A give sends two writes one after the other.
- Starting the app asks the server who is signed in (`auth/v1/user`, about 0.55 s) before any other read.
- Every change seen from another device waits a fixed 150 ms before it is read.

## What Francis said (word for word)
- "we're still not fast enough"
- "When I say fast I want 10x speed. I want as close to immediate as we can get and I want outside the box thinking"
- On the two tracks of the speed pass (a small technical batch, and a design sitting for the device copy and instant taps): "both at once, start them now"

## Outcome
The same screens, with fewer waits. The first open of a campaign drops from about 4.5 s towards 1 to 1.5 s, a tab answers at once, each change costs fewer round trips, and start-up is about half a second shorter. A player sees nothing new; only less waiting.

## Touches
- The setting rules read (`src/app/campaignSetting.ts`): one read or parallel reads instead of the chain, and no 5 s wait for a running read (`WAIT_FOR_RUNNING`).
- The Player tab's first draw does not wait for the setting rules where it does not need them (`src/app/PlayerScreen.tsx`).
- The three player tabs stay drawn (hidden, not rebuilt) while the campaign is open; every store slice stays live (`src/core/campaignStore.ts`, `src/app/PlayerScreen.tsx`).
- Reads after a store answer: the Player tab's read beside the Scene's; what is new without its own chain of log reads (`src/app/packFinds.ts`).
- One write for a give (`src/modules/inventory/inventory.ts`, its database function).
- Start-up reads the signed-in person from the device and checks with the server beside the first reads (`src/core/currentUser.ts`).
- The first tick of a burst reads at once; later ticks are grouped (`TICK_SETTLE`).
- The kit `perf-feel` (grimoire-notes `scratch/performance-2026-12-09/kit/`) becomes a script in Ogham, so each ticket measures its own step (the performance retro: every screen ticket carries its own speed check).

## Constraints
- Nothing a person can see changes (technical ownership): no mockup. "Open the last campaign straight away" is visible and belongs to the device-copy intent.
- Hard rule 5: hidden means hidden. A combined read sends nothing a person may not read; database tests prove it.
- Hard rule 3: commands only. Hard rule 9: no new dependency.
- Any migration is made in a ticket and pushed to the test project from Francis's PC (Home One), never from a cloud thread.
- Before sitting B: check that every speed target of the spec can be reached, with numbers (round trips times the measured round trip); each ticket carries its own speed check (the performance loop's retro, approved by Francis).

## Out of scope
- The device copy of the store, instant taps for every command and the GM's Scene: the intent `speed-device-copy-2026-12-09.md` and the later GM's Scene loop.
- The database's compute size or region (a spend decision; measured first).

## Links (filled in later)
Measurements: grimoire-notes `scratch/performance-2026-12-09/notes.md` · Spec: `docs/specs/speed-batch.md` · Pull request: —
