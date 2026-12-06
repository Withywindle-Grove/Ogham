# Performance review, stage 1: measure (2026-12-06)

Intent: `docs/intents/performance-loop-2026-12-06.md`. This report holds measurements and proposals only. It holds no fix.

## The finding in five lines

1. **A tap that changes something makes hundreds of database requests.** One GM move to a place: about 310 reads (and about 230 preflight requests beside them). One "Next turn": about 280. One item move by a player: about 94. Each of these taps needs one write.
2. **The cause is one design decision, not many small faults.** Every log line raises one counter (`src/app/campaignLog.tsx:38-52`). About 40 screen parts watch that counter and each reads all its data again, with its own requests, whichever table changed. There is no shared copy of the campaign's data and no check for the same read already in flight.
3. **The reads run one after another.** "Move on" needs 17 round trips in a row before its list shows. Each round trip costs one network delay, so the wait grows with the network delay and not with the amount of data.
4. **The device's own processor is not the main cost.** Taps that need no network answer in 40 to 125 ms on a slowed processor. React work is the second cause for the GM's Scene (about 150 ms without slowing, 30 commits per tap).
5. **Only hit points answer at once.** The hit-point buttons show the new value before the database answers (`src/app/HpInPlace.tsx:85-135`). Every other write waits for the write and then for the reload.

## How it was measured

| What | How |
|---|---|
| Build | `npm run build` (production), served with `vite preview`. Never the dev server. |
| Browser | Playwright with Chromium, 1180 × 820 (tablet landscape), touch on, service worker blocked. |
| Slowing | Chrome's own controls: processor 4× slower; network "Wi-Fi" (40 ms per request, 10 Mbit) and "slow" (150 ms per request, 1.6 Mbit down, 750 kbit up). A third run has no slowing. |
| Database | A local Supabase in Docker with all 281 migrations (as the database job of CI starts it), behind an HTTP/2 proxy that sends the hosted project's preflight cache header (`access-control-max-age: 3600`, read from the hosted project's answer). |
| Campaign | Invented data only (hard rule 2). A setting pack with 905 entries (400 items, 150 spells, 250 creatures, 42 tables) and an adventure pack with 1,204 entries (461 places, 549 routes, 167 people), both generated. Two campaigns, 11 characters, 70 pack lines, 873 log lines. A GM and two players. |
| Tap to paint | A capture listener stamps the tap. A mutation observer checks the result's condition, then stamps the first frame after it. "First" is the first frame with any change after the tap. |
| Where the time goes | Chrome's network events (every Supabase request, with start and length), WebSocket frames (Realtime), wrapped IndexedDB calls (Dexie), long tasks, script and layout time, and React's commit hook (commits and components rendered). Component names come from a second, unminified profiling build; no timing in the tables comes from it. |
| Repeats | Three runs for each slowed profile; the tables give the median. One run without slowing. |

No package was added. The React commit hook and Chrome's tracing are part of React and Chromium.

### What this does not show (read before the numbers)

| Limit | Effect |
|---|---|
| **Not the TEST project.** This cloud session has no TEST credentials (they are on the PC only). | The request counts, the order of requests and the processor work are the app's own and carry over. The time of each request does not: a local Postgres answers a read in 5 to 50 ms. The hosted free-tier project is slower by an amount this review did not measure. |
| **Not an iPad, not Safari.** | Chromium only. A 4× slower cloud processor is slower than a recent iPad, so the processor figures are likely too high for his tablet. |
| **Realtime frames are not slowed** by Chrome's network control. | The second reload wave starts a little earlier here than on a real slow network. |
| **One device at a time.** No second device was open. | The cost of another person's writes on your screen is the same reload, but was not timed. |
| **"Add XP" has no command yet** (the seed script says so). | "Take 1 damage" stands in for it: the same kind of single-value write. |
| **The encounter card had no result.** The invented setting gives no wandering check for the mode. | Only the pop-up's opening was timed. |
| **No service worker.** | A repeat visit used the browser cache instead; the real app is a little faster on a repeat visit. |
| **Preflights.** A browser caches a preflight for each exact address for one hour. | Early in a session about two reads in three bring a preflight; later fewer. The tables count reads and preflights apart. |

## Tap to paint

Times in ms from the tap. "First" = first visible change. "Done" = the result is on screen. "Quiet" = the last request answered (the screen keeps loading until then). Median of three runs.

| # | Tap | Who | No slowing: done | Wi-Fi: first / done / quiet | Slow: first / done / quiet | Reads + writes (preflights) | Tables | Data |
|---|---|---|---|---|---|---|---|---|
| 1 | Open a place (Move on, pick, Move) | GM | 493 | 419 / **1,127** / 2,902 | 444 / **12,655** / 18,874 | 310 (230); 644 (412) on slow | 50 | 1.2 MB |
| 2 | Open a place (move back) | GM | 439 | 231 / **2,017** / 2,791 | 377 / **5,614** / 10,449 | 301 (243) | 50 | 1.2 MB |
| 3 | Undo an item move | player | 212 | 37 / 563 / 1,487 | 43 / **3,951** / 4,554 | 94 (36) | 21 | 569 kB |
| 4 | Move on (the "where to?" list) | GM | 148 | 44 / **1,043** / 986 | 58 / **3,728** / 3,665 | 25 (9) | 10 | 230 kB |
| 5 | Open the campaign (Scene) | GM | 458 | 545 / 889 / 4,316 | 75 / **3,237** / 18,890 | 180 (150) | 53 | 2.5 MB |
| 6 | Move an item (give to a character) | player | 216 | 57 / 532 / 1,427 | 43 / **2,992** / 4,289 | 94 (28) | 21 | 568 kB |
| 7 | Open the campaign (own character) | player | 139 | 178 / 556 / 2,079 | 92 / **2,865** / 8,552 | 103 (68) | 30 | 769 kB |
| 8 | Scene tab | player | 671 | 334 / **1,360** / 1,253 | 290 / **2,562** / 2,504 | 134 (90) | 49 | 275 kB |
| 9 | Next turn | GM | 348 | 240 / 686 / 2,390 | 389 / **1,886** / 9,449 | 277 (209) | 50 | 1.1 MB |
| 10 | Open a pack screen (from Players) | GM | 141 | 38 / 402 / 573 | 40 / **1,538** / 1,900 | 40 (23) | 15 | 200 kB |
| 11 | Pack tab | player | 115 | 56 / 451 / 560 | 64 / **1,312** / 1,692 | 21 (5) | 12 | 178 kB |
| 12 | Player tab (back) | player | 155 | 177 / 616 / 831 | 122 / 970 / 1,737 | 53 (25) | 19 | 208 kB |
| 13 | Scene tab (back) | GM | 219 | 330 / 604 / 2,097 | 170 / 778 / 5,999 | 169 (134) | 51 | 590 kB |
| 14 | Open a character (View sheet) | GM | 87 | 48 / 405 / 1,526 | 52 / 576 / 2,625 | 71 (37) | 20 | 306 kB |
| 15 | Players tab | GM | 51 | 347 / 347 / 1,069 | 278 / 278 / 1,774 | 53 (38) | 30 | 151 kB |
| 16 | Rules tab | GM | 74 | 73 / 195 / 546 | 107 / 296 / 2,312 | 24 (15) | 17 | 357 kB |
| 17 | Spend from a purse (submit) | player | 37 | 59 / 162 / 1,469 | 36 / 268 / 3,783 | 79 (30) | 21 | 480 kB |
| 18 | Reference | GM | 58 | 265 / 265 / n/a | 207 / 207 / n/a | 0 | 0 | 0 |
| 19 | Log | player | 16 | 143 / 143 / 210 | 89 / 89 / 633 | 26 (22) | 21 | 57 kB |
| 20 | Take 1 damage (stands for add XP) | player | 25 | 125 / 125 | 95 / 95 | 0 at the tap; the write goes 2 s later and brings about 130 requests | n/a | n/a |
| 21 | Magic (open) | player | 15 | 73 / 73 | 53 / 53 | 0 | 0 | 0 |
| 22 | Open a spell | player | 14 | 79 / 79 | 59 / 59 | 0 | 0 | 0 |
| 23 | Encounter (the pop-up) | GM | 14 | 80 / 80 | 55 / 55 | 0 | 0 | 0 |
| 24 | Open an item | player | 15 | 67 / 67 | 70 / 70 | 0 | 0 | 0 |
| 25 | Open the purse; the Spend form | player | 14; 10 | 43; 33 | 40; 44 | 0 | 0 | 0 |
| 26 | Knowledge (on a place) | GM | 17 | 82 / 82 | 59 / 60 | 1 (1) | 1 | under 1 kB |

Reading the table:

- Rows 18 to 26 need no reload and answer in under 150 ms on a 4× slower processor. The app's drawing is not slow.
- Rows 1 to 13 wait for the network. Their "done" grows about in step with the delay per request, because the reads wait for each other.
- "Quiet" is far later than "done" on rows 1, 5, 7 and 9: the screen is drawn but keeps reading for 2 to 19 seconds. A tap made in that time queues behind those reads.
- Row 1 on the slow network made 644 reads against 310 on Wi-Fi: a reload that is overtaken by the next one is not stopped, so a slower network makes more work.

### Where the time goes, per tap (Wi-Fi profile)

| Tap | Round trips in a row before "done" | Realtime frames | Script / layout (ms, 4× slower) | Long tasks: count of ms / longest | React commits / components rendered | Dexie requests |
|---|---|---|---|---|---|---|
| Open a place (move) | 10 or more | 8 (15.8 kB) | 332 / 30 | 304 / 189 | 29 / 4,306 | 0 |
| Next turn | 4, then two more waves | 2 (3.5 kB) | 286 / 10 | 157 / 122 | 21 / 3,073 | 0 |
| Open the campaign, GM | 6 or more | 3 | 336 / 60 | 576 / 430 | 24 / 2,142 | 15 (about 300 ms in all) |
| Open the campaign, player | 5 | 2 | 277 / 20 | 360 / 216 | 27 / 1,630 | 15 (about 250 to 320 ms) |
| Move an item | 2 writes, then 5 | 1 (1.8 kB) | 81 / 10 | 52 / 52 | 22 / 1,461 | 0 |
| Move on (the list) | 17 | 0 | 45 / 10 | 0 | 2 / 315 | 0 |
| Pack tab | 5 | 0 | 90 / 15 | 66 / 66 | 7 / 271 | 0 |
| Scene tab, player | 8 or more | 1 | 365 / 40 | 414 / 299 | 16 / 853 | 0 |

The write path itself is short: one request for most commands, two for an item given to another character (`rpc/move_into_stack`, then a `PATCH`). `runCommand` adds no request of its own (`src/core/commands.ts:104-131`). Dexie is used only when a campaign opens (the pack cache); it is not a cause.

### Cold load and the bundle

| Load, to "Your campaigns" | No slowing | Wi-Fi | Slow |
|---|---|---|---|
| First visit (empty cache): first paint / ready | 136 / 487 ms | 592 / 1,286 ms | 1,756 / **4,338 ms** |
| Repeat visit (browser cache): first paint / ready | 72 / 421 ms | 340 / 858 ms | 508 / 1,206 ms |
| Supabase requests | 14 (player), 12 (GM) | same | same |

A first visit moves 1,154 kB in 32 files, 957 kB of it script. `vite preview` compresses with gzip; Vercel also offers Brotli, so the live figure is a little lower.

| Chunk | Size | Gzip | Loads when | Holds (by source size) |
|---|---|---|---|---|
| `reviewSections` | 948 kB | 289 kB | on the first campaign screen | `src/app` screens (74 %), characters, expedition |
| `main` | 719 kB | 229 kB | at once, sign-in included | React, supabase-js (auth, storage, postgrest, realtime), `src/ui`, and 180 kB of `modules/library` and `modules/expedition` |
| `SignedIn` | 672 kB | 198 kB | after sign-in | expedition, library, characters, `src/app`, core |
| `LibraryScreen` | 367 kB | 130 kB | Rules library | |
| `Characters` | 138 kB | 46 kB | Your campaigns | |
| `packCache` (Dexie) | 101 kB | 32 kB | after sign-in | |
| `GmCampaign` | 97 kB | 27 kB | the GM's campaign | |
| 7 smaller chunks | 92 kB | 25 kB | | |
| CSS: `reviewSections`, `SignedIn`, `main`, 7 more | 157, 73, 60, 29 kB | 23, 12, 11, 7 kB | | |
| Fonts | 878 kB in 36 files | | 6 files (141 kB) at start | each face is shipped as `.woff2` and as `.woff` |

The service worker precaches 55 files, 3.8 MB. Every release changes every chunk's name, so every release is a first visit for the three large chunks. The build prints one warning: `src/app/GmReference.tsx` is imported both lazily (`SignedIn.tsx`) and directly (`TopRow.tsx`), so its lazy import does nothing.

## Causes, ranked

Rank is by seconds a person waits, from the measurements above.

### C0. A read that fails stops the whole screen (reported with a picture, 6 December)

Francis sent a picture from the live app on his tablet (5 December, 9:25 PM his time, Wi-Fi on): a character's screen reads "Couldn't open this character. Check your connection and try again." with Try again.

- Where it comes from: `src/app/player/PlayerStates.tsx:20-27`. The Player screen shows it when one of two reads fails at the first open (`src/app/PlayerScreen.tsx:216-244`): the setting rules (`loadCampaignSetting`, which holds the large `rpc/campaign_library` read: 318 kB for a player and 0.8 MB twice for the GM in the invented campaign) or the play state (`loadCharacterPlay`, `src/modules/characters/playState.ts:129-132`, one small row). Any error counts, tried once, with no second try.
- The words blame the connection for every kind of failure. The picture shows the connection was up.
- Not reproduced: 34,056 local requests in this review all answered. So the cause on the live project is not proven. What the measurements do show:
  - The player's opening sends about 100 reads at once, and the two reads that gate the screen are among them.
  - The reads queue on the server even with no network delay: a one-row read that takes about 15 ms alone took a median of 61 ms and up to 362 ms inside a burst, on a local machine doing nothing else. The hosted database (Pro plan; its compute size is not known to this review) likely has less processor than this machine and a limited connection pool.
  - A database request by a signed-in person is stopped after 8 seconds (`statement_timeout=8s` on the `authenticated` role, the hosted default as well). A read stopped that way, or refused by the pool or a rate limit, is an error, and one error is enough for this screen.
- The likely chain, in order of likelihood: (1) a gating read waited behind the burst on the hosted database and was stopped or refused; (2) `campaign_library` itself ran past 8 seconds with the real packs; (3) a real, short network fault. The live project's API log for 6 December about 02:25 UTC names which (a line with status 429, 500, 503 or 504, or Postgres error 57014).
- A second picture, three minutes later (9:28 PM): "Your campaigns" stands on "Opening…". That screen is light: 7 small reads in 4 steps (`src/core/currentUser.ts:6-9`, `src/core/myCampaigns.ts:25-50`), 0.4 s here without slowing and 0.9 to 1.3 s on the Wi-Fi profile. A long wait there cannot come from that screen's own requests. It means the live project itself answered slowly at that time. Two things in the app can load it: reads of the screen just left are not stopped (A5), and every log line makes every open device reload (C1), so five devices at a table multiply each write by five. Whether the live database was busy at 9:25 to 9:28 PM is in its dashboard (Reports, Database: processor and connections), not in this review.
- So the request burst is likely a cause of failures, not only of waits. Fixes A1 to A6 reduce it. Two more fixes follow from this picture: A10 below, and the words (B9).

### C1. One counter reloads everything (the main cause)

- `src/app/campaignLog.tsx:38-52`: any new `events` row seen over Realtime calls `bump`, which raises `version` after 400 ms (`SETTLE`, line 28). It does not use which table changed, except to forget the setting rules.
- `useLogVersion()` (line 83) is read in 41 places in 37 files, among them `SceneTime.tsx:238` and `:3325`, `GmCampaign.tsx:120` and `:778`, `PlayerScreen.tsx:178`, `PackScreen.tsx:219`, `CharacterSheet.tsx:502`, `PlaceCard.tsx:699`, `MarchingOrder.tsx:106`, `PartyGroups.tsx:196`, `TopRow.tsx:258`. Each has its own effect that reads its data again.
- Evidence: after one item move the reads come in waves: at 0 to 200 ms (the screen's own reload after the command), 400 to 600 ms, and the largest at 800 to 1,000 ms (43 reads) after the Realtime echo of the person's own write. "Next turn" shows the same pattern three times (65 reads at once, 64 more at 800 ms, then 100 more to 2,200 ms). An action that writes several log lines over more than 400 ms gets one wave for each.
- `LogView.tsx:95` opens a second Realtime channel on the same table for the same campaign whenever a log is on screen; the GM's Scene always shows one ("Recently", `GmCampaign.tsx:548`).

### C2. No shared copy of the campaign's data, and no joined reads

- The database is read from 581 places in `src/` (tests left out). The `campaigns` row has 22 read sites, `actors` 48, `expeditions` 9. Each screen part asks for its own columns of the same row: one "Next turn" reads `campaigns` 26 times, `actors` 22 times, `expeditions` 15, `places` 15, `campaign_clocks` 12, `sessions` 12.
- `src/core/supabase.ts:8-10` makes the client with no `fetch` of its own, so there is one place where equal reads in flight could be joined.
- A few private caches exist (`packPlacesCache` in `src/modules/expedition/placePlay.ts:250`, the kept setting in `src/app/campaignSetting.ts`); they show the need and do not share a rule for when they empty.

### C3. Reads wait for each other

- "Move on" (`src/app/MoveOn.tsx`, with `placePlay.ts`): `group_places` → `places` → three `library_entries` reads (one 183 kB) → `library_entry_secrets` → `places` → `library_entries` → `places` → `group_places` → `expeditions`, `piece_shows`, `place_pieces` → `campaign_ways_on` → `packs` → nine more `library_entries` reads, one at a time. 17 steps, 1,043 ms at 40 ms a step, 3,728 ms at 150 ms.
- Pack tab: five steps (`inventory_lines` and 9 more → `finds_seen` → `members`, `purses` → two `events` reads → `actors`, `character_play`, `purses`).
- Single entries are read one at a time in a place's page: `placePlay.ts:280`, `:295`, `:311`, `:323`. One move to a place reads `library_entries` 73 times (791 kB) in the run without slowing.

### C4. A write shows nothing until the reload ends

- An item move: the sheet closes at 57 ms; the row leaves the list at 532 ms (Wi-Fi) or 2,992 ms (slow). Undo: 563 ms or 3,951 ms. A move to a place: the first change comes at about 420 ms and the place at 1.1 to 12.7 s.
- The hit-point buttons are the one write that answers at once, with a 2 s wait that joins several taps into one write (`HP_BURST_MS`, `src/modules/characters/hp.ts:51`). That later write still sets off about 130 requests.

### C5. Reads bring more than the screen needs

- `loadInventory` (`src/modules/inventory/inventory.ts:793-795`) reads every pack line of the whole campaign, each with its full `item_data`, to draw one character's pack: 46 kB compressed for 70 lines, read 2 to 8 times per tap. It grows with every item anyone picks up.
- The Pack tab reads the log twice (44 kB and 35 kB) for the stash history and the finds.
- A player's campaign opening brings `rpc/campaign_library` (318 kB) and the GM's 2.5 MB in all.
- `select('*')` is used in 23 places, among them `src/modules/expedition/reminderPlay.ts:169` (all pack lines of the campaign).

### C6. React work on the GM's Scene

- From the profiling build, without slowing: `SceneTime` (a file of 3,478 lines) renders 26 to 30 times per tap and takes about 80 of 150 ms; `PartyGroups` 9 to 11 times (12 to 20 ms); `GmPlacePage` 13 to 23 times. Each answered read sets state on its own, so one reload wave is 20 to 50 commits.
- On the 4× slower processor this is 300 to 500 ms of script per tap and long tasks of 120 to 430 ms. It is second to the network, and it is what stays when the network is fixed.

### C7. The first load

- Three chunks of 672 to 948 kB, loaded by everyone whatever their role or screen. A player downloads the GM's screens. 4.3 s to "Your campaigns" on the slow network at a first visit, and again after each release.
- Each font face is shipped twice (`.woff2` and `.woff`); every browser the app supports reads `.woff2`.

### Not a cause

- The command layer and the permission check (`can`): no request, under 1 ms.
- Dexie: 15 requests when a campaign opens, none after.
- Layout and style work: 10 to 60 ms per tap.
- Realtime traffic: 1 to 8 small frames per tap. The cost is what the app does on each frame (C1).

## Fixes

Estimates are from the measured counts; none is built or tested. Order within a group is by gain.

### Group A: technical, invisible, no stored-data change (Claude owns)

| # | Fix | Removes | Risk |
|---|---|---|---|
| A1 | **Reload by table.** The log watcher passes on which tables changed; each screen part names the tables it reads and reloads only for those. | Most of C1: a pack change stops reloading the clock, the weather, the place and the party. Estimated 60 to 80 % of the reads after a write. | A part that names too few tables shows old data. Needs a test per part. |
| A2 | **Do not reload twice for the device's own write.** The command already reloads; the echo of the same request id is skipped. | The second wave (about half the reads of rows 3, 6, 9). | The database writes some lines itself (a new tier, a light running out); those must still reload. |
| A3 | **Join equal reads in flight**, in one place (`createDb`'s `fetch`), then a small store for the rows many parts share (`campaigns`, `campaign_clocks`, `sessions`, `expeditions`, `actors`, `members`). | C2: 26 reads of one row become 1. | A store is new core code; it must empty on sign-out and on a campaign change. |
| A4 | **Read side by side, not in a row**, and read entries in one request (`in (…)`), in Move on, the place page, the Pack tab and the campaign's opening. | C3: 17 steps become 3 or 4. Move on: about 1,040 ms → about 250 ms on Wi-Fi. | Low. |
| A5 | **Stop a reload that the next one overtakes.** | The extra work on a slow network (644 reads against 310). | Low. |
| A6 | **Narrow the reads**: one character's pack lines for a pack screen; no `item_data` where only a count is needed; named columns in place of `*`. | C5: the 46 kB read, several times per tap. | The whole-campaign read is used for "who holds what"; each user must be checked. |
| A7 | **One commit per reload**, and split `SceneTime` so a change redraws its own part only. | C6: 20 to 50 commits become a few. | `SceneTime` is large; the split is a refactor with the layout checks as its net. |
| A8 | **Split the bundle by role and screen**; fix the `GmReference` import; ship `.woff2` only; fetch the next chunks when idle. | C7: a player's first load loses the GM's screens; the precache loses about 440 kB of fonts. | A lazy screen shows its loading state for a moment on first use; where that state is new on a screen, it is a group B matter. |
| A9 | **A speed check that counts requests.** The measuring script of this review, kept as a test: each tap has a budget of reads; a pull request that raises one fails. It runs on the local Supabase the database job already starts. | The slow return of C1 to C3. | A few CI minutes per run; the amount is in question 7. |
| A10 | **Try a failed read again** (twice, with a short wait) before a screen says it could not open; and let the two reads that gate a screen go before the rest of the burst. | C0: a single slow or refused read no longer stops the screen. | A real outage shows its message a few seconds later. |

A1, A2 and A4 come first: they are small, they need no new idea in the code, and they should cut the wait of rows 1 to 13 by more than half. A3 and A7 are the lasting repair.

### Group B: visible changes, migrations, stored data (Francis rules; a visible change needs a mockup first)

| # | Change | Why it is his | Gain |
|---|---|---|---|
| B1 (ruled yes, 6 December; mockup of the refused case owed) | **Answer at once on a write.** The row moves, the coin changes, the turn advances the moment of the tap, with the toast and Undo. If the database refuses, the screen goes back and says why. | Visible: the refused case is a new state on screen. | Rows 3, 6, 9, 17 drop from 0.5 to 4 s to under 100 ms. The largest gain a person feels. |
| B2 | **A place opens in two steps.** The name and the way there show at once; the pieces, people and checks fill in as they arrive. | Visible: a loading state on the place page. | Row 1 and 2: something true on screen in under 200 ms. |
| B3 | **Tabs show what they last held**, at once, and refresh behind; a mark shows while it refreshes. | Visible: old data for a moment, and the mark. | Rows 8, 10 to 13. |
| B4 | **One database function per screen** that answers the whole Scene, the whole pack, the whole place in one request. | Migrations (they add functions only; no data is dropped, renamed or changed). Each function must give exactly what row-level security gives today, proven by database tests. | The lasting repair for C2 and C3: 100 to 300 reads become 1 to 3. |
| B5 | **Keep the campaign's data on the device** (Dexie, already allowed), so screens open from the device and refresh behind. | It changes what is stored on a device, and it is the first half of M9 (offline). Pulling it forward is a roadmap decision. | Opening the app and a campaign: near instant on a repeat visit. |
| B6 | **Reach Supabase through the app's own address** (a Vercel rewrite), so the browser sends no preflight. | It may raise spend or meet limits of the free Vercel plan; Realtime cannot go that way. | Removes up to two requests in three early in a session. Worth it only if a TEST measurement says preflights cost real time. |
| B7 | **The numbers that mean "fast enough"**, held by the check in A9. | They become a gate on every pull request. | Keeps the gain. |
| B8 | **A measurement on the TEST project and on the iPad**, from the PC, with the same script; and a look at the live project's own reports for 5 December. To do first: the two pictures of 5 December say the live project answers far more slowly than the local one. | It needs the PC seat, his tablet and his Supabase dashboard. | Replaces this report's local request times with real ones before any fix is judged. |
| B9 | **The words of a failed open.** "Check your connection" is said for every failure; say what is known (the server did not answer; try again) and keep the connection words for a device that is offline. | Visible: words on screen (the voice guide in 06). | A person is not sent to check a connection that works. |

## Responsiveness: where a tap can answer at once

Asked for on 6 December ("look for opportunities to increase responsiveness"). A tap feels instant under about 100 ms. Today's first visible change, on the Wi-Fi profile:

| Tap | First change today | What could show at once | Group |
|---|---|---|---|
| Give, put in, drop, wear an item | 57 ms (the sheet closes), then nothing until 0.5 to 3 s | The row in its new place, with the toast and Undo | B1 |
| Undo | 37 ms, result at 0.6 to 4 s | The thing back where it was | B1 |
| Spend, give or take coin | 59 ms, result at 0.16 to 0.27 s, reload to 1 s and more | The new amount | B1 |
| Next turn | 240 ms, result at 0.7 to 1.9 s | The turn number and the clock (the app can work both out) | B1 |
| Move to a place | 419 ms, result at 1.1 to 12.7 s | The place's name and the crumb line; the body as it arrives | B2 |
| Move on (the list) | 44 ms (an empty sheet), list at 1.0 to 3.7 s | The list from what the place page already holds; or read it when the place opens, before the tap | A4 |
| Tab changes | 56 to 334 ms, content at 0.4 to 2.6 s | What the tab last held | B3 |
| Open the campaign | 75 to 545 ms, content at 0.6 to 3.2 s | The last known sheet or scene from the device | B5 |
| Any row or tile | A pressed style exists for the buttons (`src/ui/buttons.css:56-66`) and in 11 more style files; rows and tiles were not checked one by one | A pressed style on every row and tile a person taps, so the tap is seen even when the result waits | B (visible; needs an audit first) |
| A lazy screen's first opening | 265 to 390 ms on the slowed processor (Reference, Players) | Fetch the chunk when idle, before the tap | A8 |
| Hit points | at once already | The pattern to copy; but stop its later write from reloading the whole screen | A1, A2 |

## Proposed targets (for question B7)

| Measure, on the Wi-Fi profile of this review | Today (worst common tap) | Target |
|---|---|---|
| A screen that fails to open while the device is online | seen on 5 December | never from one failed read |
| First visible change after a tap | 545 ms | 100 ms |
| Result on screen, a tap that opens something | 2,017 ms | 400 ms |
| Result on screen, a tap that changes something | 686 to 2,017 ms | 100 ms (with B1), else 400 ms |
| Reads for a tap that changes something | 94 to 310 | 10 |
| Writes for a tap | 1 or 2 | 1 or 2 |
| Screen quiet after a tap | 2.9 s | 1 s |
| First load to "Your campaigns", slow network | 4.3 s | 2.5 s |

## Honesty

- Every time in this report comes from a local database. The counts and the order of requests are exact; the seconds on the hosted project are not known until B8 is done. The real waits are likely longer than the Wi-Fi column, because each hosted read is slower than a local one and there are hundreds of them.
- The invented campaign is young: 873 log lines and 70 pack lines. A campaign after ten sessions holds more of both, and C5 grows with them.
- Three runs give a median, not a distribution. Row 2 ranged from 1,016 to 2,366 ms on Wi-Fi.
- The estimates beside the fixes are reasoned from the counts. None is measured.
- The measuring scripts, the pack generator and the raw results are not in this repository. They are kept in the private notes repository under `scratch/perf-review-2026-12-06/`; A9 would bring the script in as a test.
