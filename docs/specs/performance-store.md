---
status: built, merged 2026-12-08 (PR #736). Written 2026-12-06 from Francis's `/to-spec` (the performance loop, step 2; no interview: everything was ruled at the two sittings A). The test seams and the technical decisions below were taken by the Fable advisor, for Francis (his rule of 6 December: every decision in this loop may be taken by a Fable advisor serving as a performance expert). Seam 1 the database (read functions and the tick); seam 2 the store and the command path in Vitest; seam 3 the real browser (the layout job, with the request counter in database shard 1/3). Sitting B ruled 6 December: ⚑ 1 to ⚑ 18 below (Francis; ⚑ 3 and ⚑ 8 by the Fable advisor, technical).
loop: the performance loop (one spec: the store, its first three screens, and the states of pa-10)
rulings: docs/design/rulings/performance-architecture-2026-12-06.md (pa-1 to pa-11, the numbers of pa-6); docs/design/rulings/perf-states-a-2026-12-06.md (pst-1 to pst-14); 09 lines of 6 December ([process] speed for seven people; [ui]/[words]/[perm] pst lines); the advisor's lines in docs/09-new/spec-performance-store.md
intents: docs/intents/performance-loop-2026-12-06.md; docs/intents/performance-architecture-2026-12-06.md
reviews: docs/reviews/performance-2026-12-06.md (stage 1); docs/reviews/performance-architecture-2026-12-06.md (the proposal); docs/reviews/performance-architecture-pass-2026-12-06.md (the pass, F1 to F8)
mockups: december/71-perf-states-sitting-a.html (page 71), approved 2026-12-06 (the tablet by Francis, the phone by Claude after Home Two's re-audit): the states only (pst). The store's slices: none: data and logic only (pa-10: a moved screen shows the same pictures as today)
order: P0 the request counter (the baseline before any change); P1 the tick and `scene_for_players`; P6 the reads-in-flight cap, built early (⚑ 1: as soon as P0's baseline gives its number); P2 the store and `PartyGroups`; P3a `SceneTime`'s player path; P3b the five shared readers (the 200 ms limit of the stop rule is measured here); P3c the other player-tab readers (⚑ 7; the "about 10 requests per device" limit is measured after it); P4 the Player tab; P5 the Pack tab; P7 predictions and the queue; P8 page 71's states. Dates: pa-7 (the test-project pass by 16 December; Francis decides on 17 December what goes live)
estimate: 14 / 20 / 30 builder turns, low / likely / high, before review rounds (11 tickets: P0 to P8, P3 in three: P3a, P3b, P3c). Not measured: `SceneTime.tsx` is 3,564 lines and its player path is the largest unknown
---

# Spec: the campaign store (performance loop)

## Problem Statement

At the table the app is slow. A tap is followed by a wait before anything changes, and with seven people in one campaign it gets worse: one "Next turn" made 650 requests in one burst across seven devices, and a request that takes 20 ms alone took up to 3 s inside that burst (`docs/reviews/performance-architecture-2026-12-06.md`). The cause is that every screen part asks the database for itself, and one tap by anyone makes every device reload every part it shows. People stare at screens that are catching up instead of playing.

## Solution

Each device keeps one store of the campaign's play data in memory. The screens read the store, not the database. When anything in the campaign changes, the database sends every member's device a tick with no content; each device then asks one read function for its screen, under its own rights, and the screen changes in place. A player's device learns that something changed, and nothing more (pa-1).

Three taps (HP, move an item, spend coin) show their result at once, before the database agrees; a refusal puts the value back and turns the toast into the error toast (pa-4, pst-1). A tap that waits behind another, a tab catching up, a server that does not answer and a screen emptied because access was taken away each have one calm, drawn state (page 71).

The screens move in this order: the players' Scene, the Player tab, the Pack tab (pa-5). The GM's Scene and the rest follow in a later loop. A screen not proven by 17 December stays on today's path, with a cap on the reads one device sends at once (pa-7).

## User Stories

1. As a player, I want my tap on HP to change the number at once, so that I can keep talking instead of watching the screen.
2. As a player, I want moving an item to show in its new place at once, so that packing during play is quick.
3. As a player, I want spending coin to show the new purse at once, so that buying in town does not stall the table.
4. As a player, I want a refused tap to put the value back at once, so that what I see is always what is true.
5. As a player, I want the toast of a refused tap to turn into an error toast in place, so that I see in the same spot why it did not count.
6. As a player, I want a refusal to say what happened and where things stand in about 20 words, so that I know what to do next without reading rules.
7. As a player, I want a refusal's toast to carry no Try again, so that I retry with the control I already know.
8. As a player whose toast has already gone, I want a fresh error toast if a refusal comes late, so that I still learn the tap did not count.
9. As a player, I want a short fade on a value that went back, so that my eye finds the number that changed.
10. As a player who prefers reduced motion, I want no fade, so that the screen stays still and the toast alone tells me.
11. As a player tapping twice quickly, I want the second tap to wait its turn in order, so that the result is the one I meant.
12. As a player, I want nothing to show for a wait under a second, so that a normal night has no flicker.
13. As a player, I want a dashed "waiting" tag beside each value not yet saved after a second, so that I know the app has my tap.
14. As a player, I want the toast to be my newest tap's, and the log to keep each tap's Undo, so that I can undo either.
15. As a player, I want Undo to stay tappable while a tap waits, and to run once the waiting tap is saved, so that I never meet a disabled button.
16. As a player switching tabs, I want the tab's last content at full strength and tappable, so that I can act without a grey flash.
17. As a player, I want "Catching up…" to appear only after a second of waiting, so that it means something when it shows.
18. As a player, I want to tap "Catching up…" and read "Showing the last values read. Fresh ones are on the way.", so that I know the values may change.
19. As a player on a phone, I want the pill to take the top bar's title place, so that the list does not jump when it comes and goes.
20. As a player, I want values to change in place when fresh data arrives, so that I do not lose my place.
21. As a player, I want "The server didn't answer." with Try again at the top of the screen when the server is silent, so that I know it is not my tablet.
22. As a player, I want the last content kept under that line and still working, so that the table can carry on.
23. As a player, I want a tap that got no answer to go back with "Not saved: the server didn't answer.", so that I know it did not count.
24. As a player, I want a tap that got no answer never to land later unseen, so that my coin is never spent twice.
25. As a player whose device is offline, I want "Check your connection" as today, so that the two causes stay apart.
26. As a player whose access to something is taken away, I want "You can no longer see this." with one button to a place I can still see, so that I am never stuck.
27. As a player, I want the emptied screen to name nothing, so that what was hidden stays hidden (hard rule 5).
28. As a player using a screen reader, I want focus to move to "You can no longer see this." as the one announcement, so that I hear what happened once.
29. As a player, I want a tap in flight on something taken away to go back silently, so that no toast hints at what was hidden.
30. As a player removed from a campaign, I want my device to drop its data within one read, so that I keep nothing I may no longer read.
31. As a player whose role changes, I want my device to read again under my new role, so that I see what the new role allows, no more, no less.
32. As a player moved to another group, I want my Scene to show my new group's place, so that I never keep the old group's place card.
33. As a player, I want a reveal the GM takes back to leave my screen within one read, so that the GM can correct a mistake.
34. As a player whose tablet slept, I want it to read again before I can tap, so that I never act on stale data.
35. As a GM, I want "Next turn" to reach seven devices without a burst, so that the night keeps its pace.
36. As a GM, I want "Next turn" and Undo to wait for the database as today, so that the turn's consequences are never shown before they exist.
37. As a GM viewing a player's Scene, I want it read as that player, so that I see exactly what they see.
38. As a GM, I want my own Scene unchanged in this loop, so that nothing I rely on moves before it is proven.
39. As Francis, I want the requests counted with seven browsers before and after each slice, so that I decide on 17 December from numbers.
40. As Francis, I want each pull request gated on its request counts, so that a later change cannot bring the burst back.
41. As Francis, I want the build to stop and come back to me if a read function takes more than about 200 ms with seven callers or a player's Scene stays above about 10 requests, so that a wrong design is not finished.
42. As Francis, I want each answer's size reported, so that I can set a limit after the first slice.
43. As Francis, I want a screen not proven by the 17th to keep today's path with a cap on reads in flight, so that the 20th is playable either way.
44. As a developer, I want one hook that a screen reads the store through, so that moving a screen is the same each time.
45. As a developer, I want the prediction of a tap to live in its command, once, so that no screen writes to the database (hard rule 3).
46. As a developer, I want each read function to call the existing player functions, so that there is one copy of each access rule.
47. As a developer, I want every table each moved screen reads listed as "store" or "outside", so that no read falls between the two.
48. As a developer, I want the setting rules, the log view and pictures to keep their own paths, so that the store does not copy them (pa-9).
49. As a developer, I want the store built so a disk copy can be added under it later with no screen change, so that offline work can follow (pa-3).
50. As a developer, I want sign-out, or another person signing in, to clear the store, so that one person's data never shows to another.

## Implementation Decisions

### The tick (pa-1, pa-2; advisor D1)
- One new table, `campaign_ticks`, with two kinds of row: the campaign's row, which every member reads, and one row per person, which that person reads (member or not), ticked only when their membership or role in that campaign changes. A removed member still hears their own row; without it, Realtime's read check after commit would hide the campaign's tick from them and pa-2's "within one read" would fail.
- One generic row-level trigger on every stored table of a campaign, `deferrable initially deferred`, guarded by a transaction-local setting so that one transaction makes one tick per campaign. Deferred means the tick row is locked last, so two commands cannot deadlock on it. The precedent is `group_place_signals` (`supabase/migrations/20261031180000_m5_places_review.sql:55-104`).
- One request is one transaction, so one tap of one request is one tick. A command of several requests makes several ticks; the device folds them (one read at a time, the settle).
- The tick carries no values. It adds no log line and no row stamp (pa-1). The trigger skips a campaign being deleted.
- The table is added to `supabase_realtime`; a device listens on it (Postgres Changes).
- The migration adds the table, its read rules and its triggers: new stored data, nothing dropped or renamed. It goes to the test project first; Francis pushes it to main before the 17th (pa-7).

### The read functions (pa-1, pa-5; advisor D2, D10b)
- One read function per screen, built from shared private part functions; the store keys by part, so a part the Scene reads serves the Player tab too.
- The first: `public.scene_for_players(campaign uuid, as_player uuid)`. It runs with the reader's rights and returns the Scene's parts, the caller's role and the tick number it read at. `as_player` is in the key, so the GM's view of a player's Scene is read as that player.
- It calls the existing player functions (`scene_pieces`, `place_card_for_players`, `map_for_players`, `campaign_ways_on` and the rest the facts list); it never holds a second copy of their rules.
- Where they live (scout, 6 December): `scene_pieces(campaign, as_player)` and `place_card_for_players(campaign, as_player)` in `supabase/migrations/20261122150000_c15f_reads_as_player.sql:40`, `:105`; `map_for_players(campaign)` in `20261122140000_p5_players_map.sql:44`; `campaign_ways_on(campaign)` in `20261203235500_renamed_route_ends_465.sql:14`. `map_for_players` and `campaign_ways_on` have no `as_player` version today: P1's migration adds one of each (new functions; the one-argument versions stay), so that the GM's view of a player's Scene reads as that player.
- The answer carries the caller's role, because roles are read only at sign-in today (`src/core/currentUser.ts:5-19`).
- A refused read (no right) empties that screen (pst-5). No answer keeps the last content (pst-4). The two are told apart. Nothing sets it today; P1 defines it and tests it (⚑ 6, ruled 6 Dec): on a refusal the read function returns a plain "refused" marker and no data, and the store shows the emptied state; a timeout or a network error is no answer, and the store keeps the last content. The precedent in the code: commands refuse with errcode `42501` ("You don't have permission to do that."; for example `purse_spend`, `dec_6b_purse_commands.sql:363`). P4's and P5's read functions use the same marker.
- Then `player_tab_for_players` (P4) and `pack_for_players` (P5), built the same way. Each needs its own migration: P4's adds `public.player_tab_for_players` and the part functions it needs; P5's adds `public.pack_for_players` and its parts. New functions only, nothing dropped or renamed; each goes to the test project first.

### The store (pa-3, pa-9; advisor D9, D10a, D10h)
- In memory only in this loop. One store per open campaign and person. No disk copy; built so one can be added under it later with no screen change.
- A screen reads the store through one hook built on React's `useSyncExternalStore` (already used in `src/app/AppUpdate.tsx:54`). No new dependency (hard rule 9).
- One read at a time per screen. A tick during a read queues one more read, not one per tick.
- A device that was asleep or offline reads again before a person can tap.
- Sign-out, or another person signing in, clears the store, as the pack cache is cleared today (`src/app/App.tsx:105`).
- The precedent inside the app is the `Messaging` context (`src/app/Messages.tsx:76-92`).
- **The border (pa-9).** Outside the store, each keeping its present path: the setting rules and library (`campaign_packs`, `campaign_library`, `campaign_exceptions`, `campaign_calendars`, `library_entries`, the setting columns of `campaigns`, the pack places cache); the log view (`events`, `notes`, the log names read); pictures (`assets`, `scene_pictures`, `scene_town_pictures`, storage files, signed links). The texts of place cards, knowledge and maps are in the store; their pictures are outside. `campaigns` is split by use: its clock and expedition columns are in the store; P1 does the split (⚑ 15, ruled 6 Dec). Every other table the three screens read is in the store: `campaign_clocks`, `sessions`, `expeditions`, `actors`, `character_play`, `character_alignments`, `character_lights`, `character_statuses`, `status_secrets`, `party_group_members`, `marching_orders`, `travel_groups`, `travel_group_secrets`, `group_lost`, `carrier_loads`, `weather_rolls`, `camps`, `camp_entries`, `requests`, `inventory_lines`, `inventory_line_secrets`, `locations`, `purses`, `messages`, and the answers of `item_truths` and the player functions.
- **Who checks the border (⚑ 10 and ⚑ 14, ruled 6 Dec).** P2 checks this list table by table against the code and names each table store or outside in its `pr-text.md`. P2 holds the rule "texts in the store, pictures outside"; P1 and P5 follow it.
- **The five readers shared by all three tabs** (`useLogVersion` in `Messages.tsx:82`, `TopRow.tsx:258`, `PlayerScreen.tsx:178`, `packFinds.ts:135`, `stashToast.ts:27`): each moves to the store with the first screen that reads it, or the spec's ticket names it "outside" with its reason. Left on the old path, "2 requests per tap" is out of reach.
- **How many readers (scout, 6 December, `grep` on the base).** `useLogVersion` is defined in `src/app/campaignLog.tsx:94` and used in 38 files under `src/` (39 with `campaignLog.test.tsx`). Following imports from `src/app/PlayerScreen.tsx`, 29 of them can mount on a player's three tabs (an upper bound: the graph also counts GM-only branches and sheets). Beyond the five above and the files P2 and P3a move, they are `ActivityButtons`, `CallsToAdventure`, `CompanyPage`, `KnowledgeSheet`, `LinkedNote`, `MarchingOrder`, `PersonSheet`, `PlaceCard`, `PlayersTown`, `RequestCard`, `SceneFinds`, `StockTable`, `TownActions`, `WaitingForYou`, `WeatherCard`, `WhatWeKnow`, `placeLinesAtHand` (17 files, all `src/app/`). "2 per tap" needs each one that mounts on a moved tab to read the store or be named outside. With the five, one ticket would reach about 22 files, over the 15-file limit, so it is split (⚑ 7, ruled 6 Dec): P3b keeps the five shared readers; P3c takes these 17 files, each to the store or named outside with its reason.

### Moving the screens (pa-5; advisor D3, D8)
- The players' Scene first. It mounts `SceneTime` (`src/app/PlayerScreen.tsx:560`); `SceneTime` decides `gm = isGm && player === undefined` (`src/app/SceneTime.tsx:238`) and makes about 15 reads that run for a player as well (`SceneTime.tsx:427-453`, `:584-680`, `:738-771`). The pass's F6 ("GM only") was wrong: slice 1 moves `PartyGroups` (P2) and then `SceneTime`'s player path (P3). The GM's path in `SceneTime` does not move in this loop.
- P2's three player hooks are not in `PartyGroups.tsx`; `PartyGroups` calls them: `usePlayersWaysOn` (`src/app/PlayersWhereTo.tsx:36`), `usePlayersPlaceCards` (`src/app/PlayersPlaceCard.tsx:278`), `usePlayersMaps` (`src/app/PlaceMap.tsx:358`). Each reads again on `useLogVersion`. P2 moves those three and the part of `PartyGroups` that reads; about 10 files with the new store, its hook, the sign-out clear in `App.tsx` and the tests.
- P3a needs a migration: `SceneTime`'s player-path reads (loaders such as `loadScene`, `loadCampaignSettings`, `loadTownSwitches`, `loadReminders`, `loadPartyLights`, `loadGroupMembers`, `loadMarchers`, `loadRests`, `loadOpenCamps`, `loadTravelGroups`, `loadCheckReveals`, `SceneTime.tsx:513-770`) are not parts of P1's `scene_for_players`. P3a's migration adds a private part function for each one it moves and a new version of `scene_for_players` that calls them (`create or replace`, nothing dropped). The player-path count is still not done; P3a recounts first.
- A moved screen keeps its pictures: the layout specs of the screen pass unchanged.
- The stop rule (pa-5) is measured in two places (Francis, 6 Dec, after the P3 split). At P3b (#727): if `scene_for_players` takes more than about 200 ms as the slowest of seven callers at once on a local database, the build stops and the design goes back to Francis. After P3c (#733): if a player's Scene stays above about 10 requests per device, the build stops and the design goes back to Francis.

### Taps shown at once (pa-4, pst-1, pst-2, pst-9; advisor D4, D6, D7)
- The three taps: `character.setHp` (`src/modules/characters/hp.ts:41-56`), `inventory.move` (`src/modules/inventory/inventory.ts:501-536`), `purse.spend` (`src/modules/inventory/purse.ts:157-171`). Next turn and Undo wait for the database, as today.
- The prediction lives in the command, once (hard rule 3): a command may declare what it changes in the store; `runCommand` (`src/core/commands.ts:106`) applies it, sends the write and, on the answer, keeps or takes it back.
- One queue per device and campaign, in order. Every command joins it while a predicted tap waits, Undo included; Undo stays tappable and runs when the queue is empty. A read's answer never overwrites a waiting prediction.
- No answer: at 10 s the request is aborted and never sent again by itself (the database stops a signed-in request at 8 s, so by 10 s it has landed or died). One read follows; the value's control waits for that read.
- A late landing must be harmless. `character.setHp` sets an absolute value and `inventory.move` is repeat-safe by request id (`docs/02-architecture.md`, Offline), so both are safe. The spec said `purse.spend` sends no request id and that P7 adds one (a new version of `purse_spend`). The code (scout and designer, 6 December) shows otherwise: every logged command's rpc carries its request id and part in the `x-grimoire-command` header (`taggedDb`, `src/core/eventTags.ts:58-65`, from `runCommand`, `src/core/commands.ts:122-128`), and `purse_spend` already skips a repeat through `private.repeated_request('purses', …)` (`supabase/migrations/20261114090000_dec_6b_purse_commands.sql:370`; the check in `20261029160000_m5_intents.sql:51`). Its own comment names one gap: a retry whose transaction began before the original's can still apply twice (`dec_6b_purse_commands.sql:366-369`). Neither `grimoire.request_id` (set only for a coin Undo's own lines, `:562`) nor `public.logged_commands` (`purse.spend` is already a logged type) needs a change. P7 has no migration (⚑ 3 and ⚑ 8, ruled 6 Dec by the Fable advisor, technical): the overlap gap in `private.repeated_request` is real (a read, then a write behind a row lock; `e.created_at < now()` against a `clock_timestamp` default), but P7 never resends a spend under its first id: `runCommand` mints a fresh id for each command, `spendCoin` passes none, a tap is aborted at 10 s and never resent, and the per-device queue runs in order. The database test "the same id twice spends once" stays. If P7 ever resends under its first id, reopen: fix `repeated_request` or add a unique index.
- Today `purse.spend` shows a refusal as an inline alert in the purse sheet (`src/app/PurseSheet.tsx:227`). Under pst-1 the predicted spend's refusal is the error toast; the sheet's inline alert stays for the typed amount (⚑ 16, ruled 6 Dec), and P7 adds a test that it does.
- A refused tap in flight on something taken away goes back silently (pst-5).

### The states (page 71; pst-1 to pst-14; advisor D5)
- The parts are built: `Toast` with `error` (`src/ui/parts.tsx:1081`), `SyncTag` (`parts.tsx:1068`), `OfflinePill` with its catching-up kind (`parts.tsx:1040`, `:1053`), the Error line `.form-error` (`src/app/SignIn.css:68-73`). `SyncTag` and `OfflinePill` are shown today only in the gallery; P8 puts them on screens as page 71 draws.
- pst-1: the value goes back; the same toast turns in place into the error toast (no Undo, no Try again); a fresh error toast if it has gone. Words: what happened and where things stand, at most about 20 words, balanced wrap: `text-wrap: balance`, as the repo's other balanced wraps (`src/ui/parts.css:621`, `src/ui/creation.css:30`); pst-13's `pretty` is corrected (⚑ 9, ruled 6 Dec).
- pst-2: after 1 s, the dashed `SyncTag` beside each value not yet saved; gone when saved.
- pst-3, pst-6, pst-12: after 1 s, the "Catching up…" pill in the header before its icons; tapped, "Showing the last values read. Fresh ones are on the way."; on the phone, the pill takes the top bar's title place and its sentence opens under the bar in the page's flow.
- pst-4, pst-7, pst-10: "The server didn't answer." on the Error line at the top with Try again (secondary) beside it, under it on a phone; no warning sign; it moves the content down, as built.
- pst-8: one fade on a value that went back after a refusal or no answer: a new token `--value-return: 600ms`, `ease-out`, background from `--tint` (`src/ui/tokens.css:24`, `:202`, `:265`) to none; no movement, no layout change. Under reduced motion, none. Never on pst-5's silent go-back.
- pst-9: the tap's no-answer toast says "Not saved: the server didn't answer."
- pst-5, pst-11: "You can no longer see this." with one secondary button that starts with a verb and names where it goes ("Go to the Scene", "See your campaigns"); everything that named the thing goes in the same read (header title, avatar, the browser tab's title, rows that led there); focus moves to the line as the one announcement.
- pst-14: on the phone's Pack, Add item stays where `PackFoot` puts it (`src/app/PackParts.tsx:114`); P5 checks it does not move (⚑ 13, ruled 6 Dec).
- The 1 s thresholds are a design choice. P0's pass reports how they fare; any move goes to Francis (⚑ 12, ruled 6 Dec).

### The reads-in-flight cap (pa-7; advisor D8)
- A cap on how many reads one device sends at the same time, in `src/core/readFetch.ts` only, for any screen still on today's path. Built early, beside P1, so it exists before the 17th whatever else slips (⚑ 1, ruled 6 Dec). Its number is set from the P0 baseline.

### What counts (pa-6; advisor D10c to e)
- A request is a database REST call or rpc. Storage, auth and the Realtime socket do not count.
- Targets (pa-6's aims): 2 or fewer per tap per device on a moved screen; about 10 for a player's Scene's first open; under 30 in all for seven devices once the four screens of pa-6 are moved; each read function under 200 ms as the slowest of seven callers at once on a local database; every device quiet within 1 s locally.
  In this loop the gate holds each moved screen to its count per tap measured after the main merge (`MEASURED_PER_TAP`, `scripts/perf-count.mjs`): the players' Scene 9 on a turn and 9 on a move, the Player tab 6 and 6, the Pack tab 6 and 9 (11 until #809 read the finds once a tap); any other screen keeps 2. A rise fails the gate. Reaching 2 per tap (the pa-9 redraw) moves to the later loop with the GM's Scene (Francis, 8 Dec 2026, ruling C).
- Each answer's size is reported by P0's counter (a note at 200 KB), not gated; Francis sets the limit after P3 (⚑ 11, ruled 6 Dec).

## Testing Decisions

A good test checks what a person or the database sees, not how the code gets there. Each test's purpose is written first as a plain sentence. No game content: invented campaigns only (hard rule 2).

### Seam 1: the database (`supabase/tests/`)
- Per read function: a player's answer equals what today's reads give that player, part by part. Prior art: `supabase/tests/p4-players-place-card.test.ts`, `c15f-reads-as-player.test.ts`, `dec-9-scene-hidden.test.ts`.
- The pa-2 cases, one test each: a member removed, a role change, a group change, a reveal taken back. After each, the next read drops what the rules take away.
- The tick: one transaction makes one tick per campaign; a removed member hears their own row; a non-member hears nothing; the tick carries no values; a campaign being deleted makes no tick.
- `as_player`: the GM reading as a player gets that player's answer, not the GM's (P1 tests it, though the GM's view stays off the store in this loop: ⚑ 17).
- `purse_spend` with a request id: the same id twice spends once.

### Seam 2: the store and the command path (Vitest, a fake database)
- The store: one read at a time per screen; ticks during a read make one more read; a refused read empties; no answer keeps the last content; a wake reads before a tap; sign-out clears.
- `runCommand` with a prediction: shown at once; a refusal takes it back and turns the toast; at 10 s the request is aborted and one read follows; a second tap waits in order; Undo waits for the queue; a read's answer never overwrites a waiting prediction.
- Prior art: the fake database of `src/testing/` and the command tests of the three modules.

### Seam 3: the real browser (the layout job; the request counter in database shard 1/3)
- The layout specs of each moved screen pass unchanged: Scene `tests/layout/playersPage.spec.ts`, `playersPlaceCard`, `playersMarching`, `playersTop`; Player `player-whole.spec.ts`; Pack `k29-pack-rows.spec.ts`, `packCount.spec.ts`, `packCoin.spec.ts`.
- Page 71's frames, each as a named screenshot for sitting C, at 1180 and 375, light and dark; reduced motion on and off for the fade.
- The request counter (P0): one Playwright script that opens seven browsers in an invented campaign (the GM, three players on the Scene, two on the Player tab, one on the Pack tab), taps the GM's Next turn and one player's move an item, and counts requests per device and in all. It runs as one step in database shard 1/3, after that shard's database tests, and shard 1 also runs on pull requests that change only screen files (ruled 6 Dec; `docs/09-new/perf-722-gate.md`); no new job, no new dependency: `@playwright/test` is already a dev dependency) and fails a pull request whose counts pass the targets above. Its first run on `main` is the baseline in the ticket's `pr-text.md`.

## Out of Scope

- The GM's Scene, the GM's path in `SceneTime`, the GM's view of a player's Scene on the store (⚑ 17: the GM path, a later loop), and every screen after the Pack tab (a later loop, pa-5).
- A disk copy of the store, offline reading and offline taps (pa-3; M9).
- Next turn and Undo shown before the database agrees (pa-4: measured after the store; a later question if over 100 ms).
- Row stamps and "what changed since" reads (pa-1: only for a table a measurement shows is too large).
- Ruling B2, a place opening in two steps (pa-11: on hold until measured).
- Pull request 695, closed (pa-8).
- A hairline edge on dark pop-ups (page 71, finding 7) and a floating Error line (pst-10).
- The database's hosting plan and region (a spend decision).

## Further Notes

- **⚑ 1, ruled 6 Dec:** slice 1 is about twice the size the pass said, because the players' Scene runs through `SceneTime`. Francis keeps the order and the fallback (pa-7), and P6 is built early.
- **⚑ 2, ruled 6 Dec:** allowed. A removed member's own tick row tells them, with no content, that their access changed (pa-1).
- **⚑ 3, ruled 6 Dec (Fable advisor, technical):** P7 has no migration; see Taps shown at once and ⚑ 8.
- The seven-device pass, before and after each slice, goes in that ticket's `pr-text.md` (pa-5).
- No number in this spec is measured yet. P0 is the first measurement.
- **Push order (migrations:pending, 6 December):** `npm run migrations:pending -- --before 20261207000000` lists no migration on a remote branch that `origin/main` lacks, so nothing waits ahead of this spec: the push order is P1, P3a, P4, P5 (P7 has no migration, ⚑ 8).

### ⚑ ruled at sitting B (6 December)

The scout's parts and the lines no ticket named, each with Francis's ruling (⚑ 3 and ⚑ 8 by the Fable advisor). The plain part says what Francis wants; no ticket is missing or too much, once P3b is split.
- **⚑ 4, ruled 6 Dec:** new by design. `campaign_ticks`: new, built by P1. `scene_for_players`: new, built by P1. `player_tab_for_players`: new, built by P4. `pack_for_players`: new, built by P5.
- **⚑ 5, ruled 6 Dec:** new by design. The store and its hook: new, built by P2. The prediction in a command: new, built by P7. The token `--value-return`: new, built by P7. The four new sentences of page 71: new, built by P7 and P8.
- **⚑ 6, ruled 6 Dec:** on a refusal the read function returns a plain "refused" marker and no data: the emptied state. A timeout or network error: the no-answer state. P1 defines it (The read functions).
- **⚑ 7, ruled 6 Dec:** split. P3b keeps the five shared readers; a new P3c (#733) takes the other 17 `useLogVersion` files on a player's tabs.
- **⚑ 8, ruled 6 Dec (Fable advisor, technical):** P7 has no migration. If P7 ever resends a spend under its first id, reopen (Taps shown at once).
- **⚑ 9, ruled 6 Dec:** `text-wrap: balance` (pst-13 corrected).
- **⚑ 10, ruled 6 Dec:** P2 checks pa-9's border table by table (The store).
- **⚑ 11, ruled 6 Dec:** P0 reports each answer's size, with the note at 200 KB.
- **⚑ 12, ruled 6 Dec:** P0's pass reports how the 1 s thresholds fare; any move goes to Francis.
- **⚑ 13, ruled 6 Dec:** P5 checks that Add item does not move on the phone's Pack (pst-14).
- **⚑ 14, ruled 6 Dec:** P2 holds "texts in the store, pictures outside"; P1 and P5 follow it.
- **⚑ 15, ruled 6 Dec:** P1 splits `campaigns` by use (its clock and expedition columns in the store).
- **⚑ 16, ruled 6 Dec:** P7 keeps the purse sheet's inline refusal alert (`PurseSheet.tsx:227`), with a test.
- **⚑ 17, ruled 6 Dec:** cut from this loop: the GM's view of a player's Scene stays off the store (the GM path, a later loop). P1 still tests the `as_player` read.
- **⚑ 18, ruled 6 Dec:** P8 names pst-5's list (header title, avatar, the browser tab's title, rows that led there) in its acceptance criteria.

P8 depends on P2's store only through #729 (scout); no change proposed.
