---
status: built, merged 2026-12-12 (PR #906). Written 2026-12-09 from the `/to-spec` step (Francis typed it, 17:20 UTC: "/to-spec for the speed batch"). No interview: the scope is the intent `docs/intents/speed-batch-2026-12-09.md` (accepted, Francis: "both at once, start them now"). Nothing a person can see changes, so every decision below is technical (CLAUDE.md, Technical ownership) and is logged in `docs/09-new/claude-project-thread-tqcbeu.md`. The test seams are four, all existing ones (Testing Decisions); seam 3 gets one new count, the chain depth. Sitting B approved 2026-12-09 (Francis, 18:01 UTC: "let's go", read as approval of the spec as written, with its recommendations: the four seams, the 2 s first-open target, a hidden slice read when shown, not on every tick).
loop: the speed batch (one of the two speed loops of 9 Dec; the other is the device copy, `docs/intents/speed-device-copy-2026-12-09.md`)
parent: #874
intents: docs/intents/speed-batch-2026-12-09.md
measurements: grimoire-notes `scratch/performance-2026-12-09/notes.md` (branch `claude/project-thread-5cpfxd`): seven devices, the test project, WebKit, Francis's PC, 9 Dec
mockups: none: data and logic only (every row). A row that finds it would change what a person sees stops and writes a scope check.
migrations: two rows hold one each (SB-2 with SB-3, SB-6). They are built and pushed on Home One (Francis's PC) only, never in a cloud thread. Every other row: none; a row that finds it needs one stops and reports.
---

# Spec: the speed batch (fewer waits, the same screens)

The app is still slow at the table. On 9 December, seven devices on the test project measured these waits: a player's campaign opens in 4.3 to 4.6 s; a tab takes 0.27 to 0.86 s; another device sees a change 2.6 to 5 s after the tap; the app starts in 1.4 to 2.5 s. Most of this time is requests that wait for other requests, and database time. This loop removes the waits that need no design: the screens stay the same, and a person only waits less. Every example below is invented ("Wren", "Ash", "The Sunken Mill").

## Problem Statement

Francis: "we're still not fast enough", and "When I say fast I want 10x speed. I want as close to immediate as we can get."

At the table, a player who opens the campaign waits four to five seconds on "Opening…". The GM waits too, and every other player opens at the same moment. When a player taps from the Player tab to the Pack tab and back, each tab takes a quarter to nearly a second to show, even on a second visit. When Wren gives a lamp to Ash, Ash's screen shows it two to five seconds later. When anyone starts the app, it asks the server who they are before it does anything else.

The measured causes (the notes, "Where the time goes"):

- **The setting rules come in a chain.** On a player's first open: the packs list and stamps; then `campaign_library` page 1 (2.1 s), page 2 (0.9 s), page 3 (0.25 s); then `library_entry_secrets`; then `campaign_calendars`. Each waits for the one before (`loadCampaignEntries` in `src/modules/library/campaignPacks.ts`, `readThroughStore` and `loadCampaignSetting` in `src/app/campaignSetting.ts`). The Player tab shows nothing until the setting rules are in (`src/app/PlayerScreen.tsx`, the screen's one loading state, C11).
- **A read can wait 5 s for an older read.** A read asked while another read of the same campaign runs waits for it, up to `WAIT_FOR_RUNNING` (5 s, `src/app/campaignSetting.ts`).
- **The database is slow in a burst.** `campaign_library` and `scene_for_players` take 3 to 5 times longer while seven devices read at the same moment.
- **Reads wait for reads.** On open, `player_tab_for_players` starts only when `scene_for_players` has answered (measured, all three runs). After an answer, four log reads follow, one after the other (`events` three times, `campaigns`).
- **A give is two writes.** `move_into_stack`, then a `PATCH` of the line when nothing joined a stack (the `move` command, `src/modules/inventory/inventory.ts`).
- **A tab is drawn again from nothing.** A second visit sends 2 requests in one round trip, but about 0.25 s is the device drawing the tab again.
- **A tab not on screen goes stale.** The store hears ticks only while a screen of it is shown (`src/core/campaignStore.ts`); each tab's first visit waits for its own read.
- **Every change waits a fixed 150 ms** before another device reads it (`TICK_SETTLE`, `src/core/campaignStore.ts`).
- **Start-up asks the server first.** `db.auth.getUser()` is a request of about 0.55 s (`loadCurrentUser`, `src/core/currentUser.ts`), and the members read waits for it.
- **No ticket can see its own gain.** The request counter (`scripts/perf-count.mjs`) counts requests per tap. It does not count how many requests wait for each other, and the timing kit lives only in the notes repository.

## Solution

The same screens, with fewer waits. In order of what a person feels:

**A campaign opens in about a third of the time** (SB-2, SB-3, SB-4). The setting rules come in one read: the packs, their stamps, the entries of each pack the device does not hold yet, the hidden fields this person may read, and the calendars. The device sends the stamps of the copy it holds, so a device that has the rules gets a small answer. The database's own time for this read is measured and cut. The Scene, the Player tab and the Pack tab read together at open, not one after another. Target: a player's first open on the seven-device run in 2 s or less (now 4.3 to 4.6 s); a warm reopen in 1.1 s or less (now 1.3 to 1.7 s).

**A tab answers at once** (SB-4, SB-5). The Player, Scene, Pack and Magic tabs stay drawn while the campaign is open; a tab change shows a drawn tab. All three slices are read at open, so a tab's first visit has its content. Target: a tab shows in 0.05 s or less, first visit or not, once the campaign has opened.

**A change reaches the other devices sooner** (SB-6, SB-8). A give is one write. The log reads after an answer go in one round trip. The first tick of a burst reads at once, if the counter shows that this sends no more reads a tap. Target: at least 0.6 s less, on the median of the seven-device run (now 2.6 to 5 s).

**The app starts about half a second sooner** (SB-7). The device knows who is signed in; the server checks it beside the first reads. Target: 0.4 s less from the app's load to Your campaigns.

**Each ticket measures its own gain** (SB-1). The timing kit becomes an Ogham script, and the request counter also counts the chain depth: the longest line of requests that each wait for the one before. A pull request that makes a chain deeper fails.

### What does not change

- Every screen, its words, its one "Opening…" (C11: no part arrives alone), its error with Try again, and the order of its parts.
- Who may read what. The one read sends a person nothing that the chain did not send them (hard rule 5).
- What each command writes and logs (hard rules 3 and 4).

## User Stories

### A player opening the campaign
1. As a player, I want the campaign to open in under two seconds on a device that has never opened it, so that I am at the table and not on "Opening…".
2. As a player, I want a campaign I opened before to open in about a second, so that a reload or a return costs me almost nothing.
3. As a player, I want the Player tab to show all its parts together, as today, so that nothing moves under my finger while it opens.
4. As a player, I want my device to download only the packs that changed since my last open, so that a reveal by the GM costs a small read, not the whole library.
5. As a player, I want the setting rules to come in one read, so that my open does not depend on five requests in a row.
6. As a player, I want the rules read to start at once, not after an older read that may hang, so that a forgotten read never holds my screen for 5 s.
7. As a player, I want a read the screen no longer needs to stop, so that it does not use my network or the database.
8. As a player, I want the same "Setting rules as of <date>, offline" words when I am offline on a stored copy, so that the faster read keeps the offline behaviour (ruled 2026-11-07, ⚑ 4 B).
9. As a player, I want my Player tab's read and my Scene's read to go together, so that the slower of the two sets my wait, not their sum.
10. As a player on a phone, I want the same gains, so that the smallest device is not the slowest.

### A player changing tabs
11. As a player, I want the Pack tab to show at once when I tap it, so that I can find my rope while the GM talks.
12. As a player, I want the Player tab to show at once when I come back to it, so that a check of my pack costs me nothing.
13. As a player, I want a tab's first visit to show its content at once, because it was read when the campaign opened.
14. As a player, I want a tab I come back to to open at its top, as today, so that the screen I see is the one I know.
15. As a player, I want a pop-up or sheet that I opened on one tab to close when I change tabs, as today, so that it does not stay over another tab.
16. As a player, I want a tab I do not see to show its last content at once when I come back, and catch up behind (as built: `src/core/campaignStore.ts`, "a screen shown again shows its last content at once and reads again").
17. As a player using a screen reader or a keyboard, I want the tabs I do not see to be out of reach, so that focus never lands on a hidden tab.
18. As a player on a phone, I want the kept tabs to use little enough memory that the browser does not reload the app.

### Everyone at the table seeing changes
19. As a player, I want a thing Wren gives me to show on my screen sooner, so that the table does not wait for my device.
20. As a player giving a thing, I want my give to be one write, so that it reaches the database in one round trip.
21. As a player giving part of a stack, I want the rest to stay as it is and the log to read as today, so that a faster give changes nothing else.
22. As a player, I want "what is new" after an answer to come in one round trip, not four in a row.
23. As a player, I want the first change of a burst to be read at once, so that I do not wait 150 ms for nothing, as long as it does not make my device read more often.
24. As the GM, I want the players' devices to send no more reads a tap than today, so that the database stays quick in a burst.

### Starting the app
25. As a player, I want the app to know me from my device at start, so that Your campaigns shows without waiting for the server's answer first.
26. As a player whose sign-in has ended on the server, I want to be signed out as today, as soon as the server says so, so that the faster start gives no one access they lost.
27. As a player, I want the members read to start beside the server's check, so that both cost one round trip.

### Hidden means hidden
28. As the GM, I want the one rules read to send each player exactly the entries, fields and calendars that the chain sends them today, so that a faster read reveals nothing early.
29. As the GM, I want an item that starts unidentified to keep its face only, for a player, in the one read, as in `campaign_library` today.
30. As the GM, I want a removed member, a role change and a reveal taken back to change the next read at once, as with the chain.
31. As the GM, I want an entry kept but marked removed (#316) to come with its mark, as today.

### Francis and the builders
32. As Francis, I want each ticket to show its own gain in numbers, so that I see what each step bought.
33. As Francis, I want a pull request that adds a wait to fail its check, so that speed does not slip back.
34. As Francis, I want every target of this spec checked with numbers before sitting B, so that no target is set that the work cannot reach (the performance loop's retro).
35. As Francis, I want each migration built and pushed on Home One, so that no cloud thread touches a database.
36. As a builder, I want the timing kit in Ogham with a fixed list of steps, so that the before and the after are measured the same way.
37. As a builder, I want the chain depth counted in CI, so that I can prove a read went beside another without a real network.
38. As a builder, I want the request-count targets to hold, so that a gain in time is not bought with more requests.
39. As the reviewer, I want each ticket's `pr-text.md` to carry its step's before and after, from the kit, so that the review can check the claimed gain.

## Implementation Decisions

The rows below are the loop's pieces. `/to-tickets` sizes them; two may share a ticket.

### SB-1: the measures (first)
- The timing kit `perf-feel` and its timeline reader move from the notes repository into Ogham's scripts, with its invented pack maker (`--pack`: about 2,000 invented entries; hard rule 2). It runs seven browsers (a GM, six players) in WebKit against the test project, as on 9 Dec, and prints one table of "shown" and "settled" times for the ten steps of the notes. It runs on Francis's PC (Home One), never in CI: it needs the real network.
- The request counter gains a **chain depth** per step: the longest line of requests in which each starts after the one before has answered. It is worked out from the records the counter already keeps (`start`, `end`). It is held like the counts: a step's depth may go down, never up. Its first run on `main` is the baseline.
- Each later row names its kit step and its counter step. Its `pr-text.md` gives the before and the after of both.

### SB-2: the setting rules in one read (migration)
- A new read function returns, in one answer: the campaign's packs with their content stamps, the seen stamp, the entries of each pack whose stamps differ from the ones the device sends, the hidden fields of those entries that this person may read, and the calendar rows this person may see. It runs under the caller's own rights, like `campaign_library` and `campaign_calendars` (hard rule 5). The device sends the stamps of its stored copy, or none.
- The answer is stored as received, under the stamps in the same answer (as `readThroughStore` does today), so a stored copy can never mix two moments.
- The client sends one request for the setting rules, in place of the packs read, the stamp read, the library pages, the secrets read and the calendars read. The offline path (a stored copy marked `asOf`) is unchanged.
- **No wait for an older read.** A new read starts at once; the read it replaces is aborted (the database library's abort signal) and its answer dropped. At most one rules read is out per person and campaign. `WAIT_FOR_RUNNING` goes.
- The size of one answer for a whole live-size pack is measured (about 600 kB on the device today). If the database or the network refuses one answer of that size, the function pages by pack, and the pages go together, not in a chain.
- The old functions stay while other screens read them (the Rules library, the GM's reference). A caller that moves to the new read is listed in the ticket.

### SB-3: the database time of the rules read (migration, with SB-2)
- On the test project, from Home One: time the new function with seven callers at once, read its query plan, and cut what the plan shows (an index, a cheaper reveal check). The target: the whole answer for the invented pack of 2,071 entries in 0.8 s or less with seven callers at once.
- If the target is not reached without a bigger database, the row stops and reports the numbers. The compute size is a spend decision (Francis's).

### SB-4: the store reads at open
- At a player's campaign open, the Scene's, the Player tab's and the Pack tab's slices start their reads together, and beside the setting rules. None waits for another's answer.
- After the open, ticks refresh the shown slice, as today. A slice not shown is marked stale, as built (`stale` in `src/core/campaignStore.ts`), and reads again when shown, showing its last content at once. So the per-tap counts of `MEASURED_PER_TAP` do not rise. (The intent's "every slice live" is not taken: it would add up to two reads a tap on each of six devices, the burst that slows the database 3 to 5 times.)
- The Player tab keeps its one "Opening…" until its reads are in (C11). It does not draw parts before the setting rules: that is a visible change, for the device-copy loop's design sitting.

### SB-5: the tabs stay drawn
- After a tab's first draw, it stays mounted while the campaign is open, hidden when not shown (the `hidden` attribute, so it is out of the tab order and the reading order). A tab change shows it; nothing is drawn again.
- What a person sees is the same as today: a tab shown again opens at its top; a sheet or pop-up open on a tab closes when the tab changes; the effects tied to "this tab is shown" (for example the stash toast and the stash's own screen on the Pack tab) run as today.
- The kit measures the device's memory with all tabs drawn, on the 375 px phone frame. If it grows by more than a third against today, the row reports it before it merges.

### SB-6: fewer round trips after each answer (one migration)
- **A give is one write.** The database function that moves a line into a stack also moves a whole line, or a part of one, when nothing joins it, in the same call: the same rights check, the same version check, the same event and log words. The command keeps its `can()` check and its prediction (hard rule 3).
- **"What is new" in one round trip.** The log reads after an answer (`events` three times and `campaigns` on the open measured) go together, where none needs another's answer. Where one needs another's answer, the row may fold them into one read function only if the measurement shows a gain of at least one round trip, and says so in its `pr-text.md`.

### SB-7: start-up
- The signed-in person comes from the device's own session (no request). The server's check of that session goes beside the first reads (members and profile). If the server says the session has ended, the app signs out, as it does today. Row-level security still decides every read (hard rule 5): the device's word is only where to start.

### SB-8: the first tick reads at once (after SB-6)
- The first tick of a burst reads at once; ticks during that read make one more read after it, as built (`again` in `src/core/campaignStore.ts`).
- This row merges only if the counter shows no rise in reads a tap on the moved screens. If it does rise, the row keeps the settle, records the numbers, and ends.

## Testing Decisions

A good test checks what a person or a caller gets, not how the code gets it: the rows a player receives, the requests a tap sends and in what order, what the screen shows. Each test's purpose is written first as a plain sentence (CLAUDE.md, Testing). The seams are the four the performance loop used; only seam 3 gets something new (the chain depth).

### Seam 1: the database (`supabase/tests/`; CI and `npm run test:db` on the test project)
- The one rules read: for the GM and for a player, its answer equals what the chain gives them today, entry by entry, field by field, calendar by calendar. Cases: an item that starts unidentified (face only for a player); an entry kept and marked removed; a player of another campaign on the same pack gets nothing of this campaign's reveals; a removed member gets nothing; a reveal taken back is gone from the next answer.
- With the device's stamps: a pack whose stamps match sends no entries; one whose content stamp or seen stamp moved sends all of its entries.
- The one-write give: a whole line, part of a stack, and a join into a stack each make the same rows and the same event as today; a stale version is refused; a player who may not move the line is refused.
- Prior art: `supabase/tests/library.test.ts`, `m5-calendar-followups.test.ts`, `c15f-reads-as-player.test.ts`, `perf-729-pack-for-players.test.ts`.

### Seam 2: the store, the reads and the start (Vitest, a fake database)
- The setting rules: one request for the rules; a second read while one is out aborts the first and starts at once (no 5 s wait); the offline stored copy still serves with `asOf`. Prior art: `src/app/packCache.test.ts`, `src/app/keptSettingRows.test.tsx`.
- The store at open: the three slices' reads start before any answers; after the open, a tick reads the shown slice only; a hidden slice reads when shown. Prior art: `src/core/campaignStore.test.ts`, `src/app/playerTabStore.test.tsx`, `src/app/packTabStore.test.tsx`.
- The tabs: a tab change does not mount a tab again (a part counts its mounts); a hidden tab's controls are not focusable; a sheet closes on a tab change. Prior art: `src/app/playerCallsMount.test.tsx`.
- The first tick: read at once; ticks during the read make one more read, not one each. Prior art: `src/core/campaignStore.test.ts` (the `TICK_SETTLE` cases change).
- Start-up: the members read starts before the server's check answers; a server "signed out" signs out. Prior art: none for `loadCurrentUser` today; a new test beside `src/core/currentUser.ts`, with the fake database of `src/testing/`.

### Seam 3: the real browser (the layout job; the request counter in database shard 1/3)
- The request counter adds the chain depth per step (SB-1), held like the counts. Prior art: `scripts/perf-count.mjs`, `scripts/perf-count.test.mjs` (a pure test of the sums from invented records).
- The layout specs of the three player tabs pass unchanged: `tests/layout/player-whole.spec.ts`, `playersPage.spec.ts`, `k29-pack-rows.spec.ts`, `packCount.spec.ts`. One new check: with all tabs drawn, a tab change moves focus to the shown tab only, and the axe check finds nothing in the hidden ones.

### Seam 4: the timing kit (Home One only; reported, not gated)
- Each row's step, before and after, on the seven-device run: in its `pr-text.md`. The kit's times vary with the network; the counter's counts and depths are the gate.

## Speed targets checked (before sitting B)

The performance loop's retro asks that every target be checked with numbers. One round trip from the PC to the test project: 0.11 to 0.16 s (about 0.13 s).

| Moment | Now | What the rows remove | Target | Reachable? |
|---|---|---|---|---|
| Player's first open, seven at once | 4.3-4.6 s | 4 round trips of the rules chain (about 0.5 s); the Player tab's wait for the Scene (up to 1.3 s); the rules' database time from about 3.2 s to 0.8 s (SB-3) | 2 s or less | Yes, if SB-3 meets 0.8 s. Without SB-3 about 3 s: the rest is database time, and a bigger database is spend. |
| Warm reopen | 1.3-1.7 s | the Player tab's wait for the Scene; the rules read is one small answer (1 round trip) | 1.1 s or less | Yes: `scene_for_players` alone is 0.9-1.1 s; the GM's Scene loop takes the rest. |
| A tab, second visit | 0.27 s | the draw (about 0.25 s) | 0.05 s or less | Yes: no request, no draw. |
| A tab, first visit | 0.39-0.86 s | the read (done at open) and the draw (done at open) | 0.05 s or less after the open | Yes; a tab tapped before the open ends shows its "Opening…" as today. |
| Another device sees a give | 2.6-5 s | one write (0.26-0.6 s); three log reads in a row (about 0.4 s); the settle (0.15 s, if SB-8 merges) | 0.6 s less on the median | Yes on the numbers. The rest is `scene_for_players` slowed by the GM's burst: the GM's Scene loop. |
| Start-up to Your campaigns | 1.4-2.5 s | the server's user check (0.54-0.59 s) | 0.4 s less | Yes. |

The intent's "towards 1 to 1.5 s" for a first open is not reached by this loop alone: it needs SB-3 below 0.8 s and the GM's burst gone (the GM's Scene loop).

## Out of Scope

- The device copy of the store, every tap shown at once, the Next day shown at once, a "refreshing" look, and opening the last campaign straight away: `docs/intents/speed-device-copy-2026-12-09.md`.
- The GM's Scene on the store (80 to 94 requests a GM tap): the later GM's Scene loop.
- A bigger database or another region (spend; Francis's).
- Sending the change itself instead of a tick (item 9's push in the notes: needs a ruling on hidden means hidden).
- Steadier app file names across releases (item 10 in the notes): not in the intent.
- Drawing the Player tab's parts before the setting rules arrive: visible; for the device-copy loop's design sitting.

## Further Notes

### Order and overlaps
- SB-1 first: it gives every later row its baseline.
- SB-2 and SB-3 on Home One (one migration; SB-3 tunes SB-2's function). SB-6's migration also on Home One. No migration starts while Home One holds another loop's migration (fixes loop 3's FX3-17).
- SB-4 and SB-5 both change `src/app/PlayerScreen.tsx`: one after the other.
- SB-4 and SB-8 both change `src/core/campaignStore.ts`: one after the other. SB-8 after SB-6.
- SB-7 shares no file with the others.
- **Other loops.** Fixes loop 3's FX3-1 (#815, the Pack tab's 10 s "Opening…") reads the same chain and may find `WAIT_FOR_RUNNING` as its cause: SB-2 starts after FX3-1 is on `main`, or takes its fix in. The device-copy loop puts a disk copy under the store's answer (`src/core/campaignStore.ts`): whichever loop builds second merges `main` in first.

### Found while writing
- The stored copy of a pack is kept only while the campaign's seen stamp is the same (`readThroughStore`, `src/app/campaignSetting.ts`): any reveal by the GM makes every player's device download every pack again on its next open. SB-2's stamps keep this rule; whether a reveal can send only what it revealed is a question for later, after SB-3's numbers.

### Models
Ticket threads: Opus, medium. The review: the `reviewer` agent, Fable, high. The Home One rows run on Francis's PC.
