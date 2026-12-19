---
status: built and merged (PR 1208, merge commit cfdee759, 16 Dec 2026), with the departures in "Built, with departures" below; ST6 (#1205) not built, moved to after 20 Dec (Francis, 13 Dec, "Ship without it"). Written 2026-12-12 from the `/to-spec` step (Francis typed it in the sitting's thread). No interview: everything below was ruled at sitting A (spd-0 to spd-5) or is technical (Claude's). Test seams agreed by Francis on 2026-12-12 ("Yes, the three seams"; Further Notes, "Seams"). Tickets #1198 to #1205 made 2026-12-12 from `/to-tickets` (Francis, "File them").
loop: fast at the table (the speed loop of 12 Dec 2026; one spec)
parent: #1196
rulings: docs/design/rulings/speed-table-a-2026-12-12.md (spd-0 to spd-5). Earlier rulings read with them: dc-1 to dc-5 (docs/design/rulings/device-copy-a-2026-12-09.md); pst-1 to pst-14 (docs/design/rulings/perf-states-a-2026-12-06.md); pa-1 to pa-4 and pa-9 (docs/design/rulings/performance-architecture-2026-12-06.md)
intents: docs/intents/speed-table-2026-12-12.md; findings and measures in grimoire-notes scratch/speed-next/plan-2026-12-12.md and scratch/speed-check/report-2026-12-12.md
mockups: december/90-speed-table-sitting-a.html, approved 2026-12-12 (Francis the tablet and PC, "Approved"; Claude the phone); december/71-perf-states-sitting-a.html, approved 2026-12-06 (every slow, refused, waiting and emptied state)
depends on: the GM's doubled reads fix (stage 0a, its own thread and ticket, outside this spec) before ST3's counts are set; #886 (device copy DC2) stands alone
order: ST1 #1198 after #1194 (the doubled reads fix); ST2 #1199 now (migration, Home One); ST3a #1200 now (migration, Home One); ST3b #1202 after #1200; ST3c #1203 after #1202 (same file); ST4 #1204 after #1202; ST5 #1201 now; ST6 #1205 after #1203 (spd-5; migration, Home One)
migrations: ST2 #1199 (the rules read and the seen stamp), ST3a #1200 (the GM's Scene read function) and ST6 #1205 (the push trigger and the channel policies). Each runs on Home One, never in a cloud thread
---

# Spec: fast at the table

## Problem Statement

After three speed loops, the app is still slow at the table. With seven devices on the test project, a player's first open takes about 5 s. One GM Next turn costs about 180 requests across the seven devices; the GM's device alone sends 78 (133 since the device copy merge, a fault fixed outside this spec). Francis feels it most on the Scene tab, when he reveals something to the players, and during encounters. The cause is the design: each change sends a small signal, and every device then reads its whole screen again. The GM's Scene alone runs about 25 reads after each change by anyone, and that burst makes every player's read 3 to 5 times slower. Each added device makes every tap slower for everyone. At the table, a slow app is a useless app, and it costs the group's trust.

## Solution

The device holds the campaign (spd-0), built in stages that each merge alone:

- **The GM's Scene opens from one read** (ST3) and reads one snapshot after a change, not about 25 parts. The burst that slows the players goes.
- **Encounter taps and reveals show at once** on the GM's screen (ST4, spd-3), as HP, items, coin and Next turn already do. A refused tap goes back with page 71's states.
- **A reveal arrives in place with a soft glow** on the players' screens (ST5, spd-4, page 90): the Selected fill and ring fade over 450 ms, once. No toast.
- **A found item no longer makes every device download every pack** (ST2, spd-6), and it shows in players' item lists at once.
- **A change is pushed with its content** (ST6, spd-1, spd-5): first as a trial on one reveal. The database sends each person's device, on its own private channel, the changed rows that person may see. No device reads its screen again for it.
- **Speed budgets fail a build** (ST1, spd-2): a tap in 0.1 s, another person's change in 0.5 s, an open after the first in 0.3 s.

The bigger database is held until the other changes are made. The game of Sunday 20 December is the live measure, with what is on `main` by then.

## User Stories

**At the table**
1. As a GM, I want my Scene to answer each tap at once, so that the table never waits on me.
2. As a GM, I want an encounter card's taps (the check's result, a reveal, a dismissal, surprise, distance, initiative, reaction, meet, watch) to show at once, so that an encounter keeps its pace.
3. As a GM, I want "Show players" to show "Revealed" at once, so that I can go on talking.
4. As a GM, I want a taken-back reveal to show at once, so that a slip of the finger costs nothing.
5. As a GM, I want a refused encounter tap to go back with its words, as page 71 draws, so that I know it did not happen.
6. As a GM, I want my device to stop slowing the players' devices, so that the whole table is fast.
7. As a player, I want a revealed encounter's words to reach my screen within half a second of the GM's tap, so that we hear and see it together.
8. As a player, I want a revealed thing to glow softly where it lands, so that I notice it without hunting.
9. As a player, I want no toast for a reveal, so that my eyes go back to the table.
10. As a player with reduced motion set, I want the reveal marked without motion, so that it does not bother me.
11. As a player, I want a card that was there when I opened the screen not to glow, so that only news draws my eye.
12. As a player, I want an item the party finds to show in my item lists at once, without every pack being downloaded again, so that my screen does not stall.
13. As a GM, I want my own screen not to glow for my own reveal, so that my screen stays calm.
14. As anyone at the table, I want every device to stay fast when all seven are in play, so that more players do not mean a slower game.

**Hidden means hidden**
15. As a GM, I want a pushed change to reach only the people allowed to read it, so that a secret stays secret.
16. As a player, I want never to receive a row I may not read, even on my own channel, so that the app is fair.
17. As Francis, I want the database's policies to decide who receives a pushed change, as they decide reads, so that hard rule 5 holds.
18. As Francis, I want a security review of the push before it merges, so that a leak is caught before play.
19. As a player who leaves a campaign, I want my channel to stop receiving its changes, so that my access ends when it should.

**Speed budgets**
20. As Francis, I want a build to fail when a tap takes more than 0.1 s to show, so that slowness cannot merge.
21. As Francis, I want a build to fail when another person's change takes more than 0.5 s to show, so that the table stays in step.
22. As Francis, I want a build to fail when an open after the first takes more than 0.3 s, so that a reopen feels immediate.
23. As Francis, I want the CI run to add a fixed delay to each request, so that a chain of waits shows as time.
24. As Francis, I want the GM's device under the request count gate, so that its requests cannot rise unseen again.
25. As Francis, I want each number reported on every build, so that I can see the trend.

**The GM's Scene from one read**
26. As a GM, I want my Scene to open from one read, so that it shows in a fraction of a second.
27. As a GM, I want a change by anyone to bring one read of my Scene, not about 25, so that my device is quiet.
28. As a GM, I want everything on my Scene as it is today, so that nothing I rely on moves.
29. As a GM, I want my Scene's hidden facts (foes, checks, secrets) still mine alone, so that players never see them.
30. As a GM, I want the Catching up pill when my Scene's read is slow, as players have, so that I know it is refreshing.

**The trial of a pushed change**
31. As Francis, I want one reveal pushed with its words to seven devices and timed, so that the push is proved before it spreads.
32. As Francis, I want the trial to fall back to today's tick and read if the push fails, so that nothing breaks at the table.
33. As a player who was offline, I want my screen to read afresh when I come back, so that I miss nothing the push sent meanwhile.

**The game of 20 December**
34. As Francis, I want timed "before" runs of a reveal and an encounter tap, so that the game's numbers mean something.
35. As Francis, I want each piece that merges by 20 December to be safe to play on, so that the game is a fair test.

## Implementation Decisions

### What is already built (each with its file)
- The campaign store: one per campaign and person, slices filled by read functions, ticks on `campaign_ticks`, a 150 ms settle (`TICK_SETTLE`), the catching-up signal, refusal empties (`src/core/campaignStore.ts`; hook `src/app/useCampaignStore.ts`).
- Taps shown at once: the command queue with held predictions, `TAP_LIMIT`, went-back signals, Undo shown at once (`src/core/commandQueue.ts`, `src/core/storeHeld.ts`, `src/core/tapUndo.ts`); prediction groups, one file each (`src/app/predictions/`, gathered by `src/app/storePredictions.ts`; slice names in `src/app/storeSlices.ts`).
- The GM's clock slice: the main advance shows at the tap (`GM_CLOCK_SLICE`, `readGmClock` in `src/modules/expedition/play.ts`, `src/app/predictions/clock.ts`).
- The GM's Scene: `src/app/SceneTime.tsx` (about 3,800 lines, 29 effects), its reads keyed on the campaign's reload count (`useLogVersion`, `src/app/campaignLog.tsx`) and its own `version`.
- The reload count: a log line from another device, or this device's command answered (`onOwnWrite`, `src/core/ownWrites.ts`), raises it; `RULES_TABLES` in `src/app/campaignLog.tsx` forgets the kept setting rules on a change to `known_items` among others.
- The players' Scene's read function, with `revealed_words` (`scene_for_players`; newest form in the migrations of 2026-12-07, `perf_738_host_parts`).
- The revealed card on the players' Scene (`RevealedCard`, `src/app/CallCard.tsx`; `src/app/useRevealedWords.ts`).
- The encounter and check commands: `check.record`, `check.again`, `check.now`, `check.setRoll`, `check.reveal`, `check.showWords`, `check.takeBackWords`, `check.dismiss` (`src/modules/expedition/reminderPlay.ts`); `encounter.queue`, `encounter.start`, `encounter.dismiss`, `encounter.watch`, `encounter.meet` (`src/modules/expedition/encounterPlay.ts`); `encounter.surprise`, `encounter.distance`, `encounter.initiative`, `encounter.reaction` (`src/modules/expedition/encounterSteps.ts`); `place.showItemTruth`.
- The request counter and its gate (`scripts/perf-count.mjs`: `MOVED_SCREENS`, `MEASURED_PER_TAP`, `MEASURED_DEPTH`); the timing kit (`npm run perf:feel`, PC only; `docs/testing.md`, The request counter, The timing kit).
- The connection's shared reads and its cap (`src/core/readFetch.ts`).

### ST1: speed budgets that fail a build (spd-2)
- The request counter's run adds a fixed delay to each request to the database (150 ms, about the measured round trip of 0.13 s plus the database's time), so a chain of round trips shows as time.
- It times, for each step it runs, the moment the result is on screen: a tap on the tapper's device; another person's change on each other device; an open after the first.
- Budgets: tap 0.1 s, another person's change 0.5 s, open after the first 0.3 s. A step over its budget fails the gate, with the step, the device and the time in the report.
- A step not yet built to meet its budget is listed by name as owed, with the ticket that will meet it; the gate fails on a step that is neither met nor listed. The list only shrinks. (Built: it grew by two, the GM's encounter taps under #1270, ruled by Francis on 13 Dec; see the departures.)
- The GM's device joins the request count gate at its measured figure (after stage 0a).
- Technical; no visible change; no migration.

### ST2: a found item no longer makes every device download every pack (spd-6)
- Each change to `known_items` (an item the party first holds) bumps the campaign's seen stamp today (`private.bump_seen_rev`, migration `20261107120000_perf_pack_stamps.sql`), so every device's next rules read downloads every pack again. It stops bumping the seen stamp.
- Settled (spd-6; the ⚑ of #1199's stop report, Francis, "Yes: fix the re-download (PC)"): the second option, one function changed. The campaign's rules read sends, beside the packs, the item entries the person may read that became known since the device's held known-items stamp, with the player's face (an item that starts unidentified stays hidden). One read, one database function changed (migration, Home One).
- The device patches its kept copy and its stored pack copies with them, so a found item is in each player's item lists at once, without a reload.
- Not the cause first named (corrected 2026-12-12 by #1199's stop report): no player's device forgets its kept rules on an item told or found; `known_items` has no log line a player receives.
- Readers of the setting rules' item lists: 29 lines in 18 files, found by `grep -rnE "setting\??\.items\b|\.setting\??\.items\b|\{ *items *\} *= *setting|setting\.items\." src --include=*.ts --include=*.tsx | grep -v "\.test\."` on 505eafb1. Each list that offers found items gets a test that it shows one after a find.

### ST3: the GM's Scene from one read
- A read function for the GM's Scene returns, in one request, everything its effects read today, under the GM's own rights, with the campaign's tick (as the players' read functions do).
- It becomes a store slice of the GM's (beside the GM's clock slice). The GM's Scene reads it through the store, so a change brings one read after the settle, not about 25.
- The parts of the GM's Scene that today read on the reload count read from the slice. Commands still answer as today; the slice's read follows.
- Nothing the GM sees changes. The catching-up pill and the error line follow page 71, as on the players' screens. Sitting C (Francis, 16 Dec): the GM's pill left of his top-row icons, its sentence in a pop-up under it on a tablet, is approved as built; a refused read on his Scene keeps the Scene's own error line, for good.
- The players' view of the GM (the GM's view as a player, ⚑ 17 of the performance store) stays as built.
- The read function is a migration (Home One). The parts move in tickets that share no file where possible; the ticket list splits the GM's Scene by area (the band and clock, the card and checks, the encounter, the place and travel, the rest and camp).
- Request count after: about 5 per change on the GM's device, set in the gate from its measured figure.

### ST4: encounter taps and reveals show at once (spd-3)
- A prediction group for the encounter and check commands listed above, on the GM's Scene slice (ST3): each tap's change shows on the slice at once; its Undo shows at once where the command has an Undo today.
- A refused tap goes back with page 71's states: the fade, the error toast with its words. (Built for the taps whose card stays; see the departures for Done, Hit and Miss.)
- `check.showWords` shows "Revealed" at once; `check.takeBackWords` shows "Reveal…" at once.
- Each command in the group gets a timed step in ST1's gate (budget 0.1 s).

### ST5: a reveal arrives with a soft glow (spd-4, page 90)
- On a player's device, a reveal that first reaches the device while its screen shows draws with the Selected fill and the Selected-edge ring and halo, fading to the part's own look over 450 ms, easing out, once.
- Applies to each place a reveal lands for a player: the revealed card (`RevealedCard`), a place or piece of a place shown (What we know), a map or handout, an item told.
- A part present when the screen opened does not glow. The GM's own screen never glows for a reveal.
- Reduced motion: the fill and ring show for 1 s, then go at once; no fade.
- Tokens only; one shared way to glow, named in the components inventory (06) and used by each part; no copy per part.
- The content is readable from the first frame; the glow never delays it.

### ST6: the trial of a pushed change (spd-1, spd-5)
- One change is pushed in the trial: an encounter's revealed words (`check.showWords`, `check.takeBackWords`).
- The database sends the change to each person's private channel. The channel is authorised by database policies: a device can listen only on its own person's channel, and a row goes to a person only when that person may read it, by the same rules as the read.
- The player's device applies the pushed words to its Scene slice at once, with no read. The tick is still sent, and the device's next read confirms the slice.
- If the channel fails or drops, the device falls back to today's tick and read; coming back (visible, focused, online) reads afresh, as today.
- A security review of the policies and the trigger before the merge (spd-1).
- Timed on seven devices on the test project (Home One): the reveal on the other devices, against ST1's 0.5 s budget, and the requests it saves.
- A migration (Home One): the push on the reveal's table and the channel policies.
- The trial's result decides, in a later loop, which other changes are pushed.

## Testing Decisions

- A good test checks what a person or another device sees, or what the database sends, never how the code is built. Each test's purpose is written first as a plain sentence.
- **Seam 1, the request counter and timer in CI** (`scripts/perf-count.mjs`, its test `scripts/perf-count.test.mjs`): ST1's budgets and the GM's device count; ST3's per-change count; ST4's timed taps; ST6's saved requests.
- **Seam 2, app tests on the stand-in database** (jsdom, `src/testing/fakeDb.ts`; prior art `src/app/sceneReadsPerTap.test.tsx`, `src/app/itemTapsAtOnce.test.tsx`, `src/app/campTapsAtOnce.test.tsx`): ST3 one read per change on the GM's Scene; ST4 each tap at once and its refusal; ST5 the glow once, not for a part present at open, not on the GM's screen, reduced motion; ST2 a found item in the lists with no full download; ST6 a pushed reveal shown with no read, and the fallback.
- **Seam 3, database tests** (`supabase/tests`; CI only from a cloud thread): ST3's read function returns the GM's Scene and nothing to a player; ST6's channel policies refuse another person's channel and a row the person may not read.
- **Layout checks** (`tests/layout`): ST5's glow at 0 ms and after 500 ms, at 1180, 1024 and 375, light and dark (page 90's frames).
- **The timing kit** (PC): before runs of a reveal and an encounter tap before the game of 20 December; after runs per ticket that changes a timed step.

## Out of Scope

- The GM's doubled reads after the device copy merge (stage 0a): its own ticket and thread.
- #886 and #895 (open from the device copy, start-up into the last campaign): the device copy spec.
- A bigger database (held, spd-0).
- Pushing any change other than the trial's revealed words; that comes after the trial.
- Taps outside the encounter card and the reveals (the next stage, spd-3).
- Offline play as a feature.

## Further Notes

**Seams.** Three, all existing: the CI request counter and timer, the app tests on the stand-in database, the database tests. No new seam.

**The cause, for the builders.** Since the device copy merge, the GM's clock slice's draw comes between the reload of `ownWriteDone` and `actOn`'s own raise of the counts, so the GM's Scene reads twice (stage 0a fixes it). ST3 removes the many reads; it does not depend on that fix, but its counts are set after it.

**Clashes.** `src/app/SceneTime.tsx` is changed by the keep pack gaps, scene, level-up and dungeon turn loops. ST3 and ST4 move many of its parts: each of their tickets runs `npm run loops:overlap` and the driver holds a ticket on a file another open loop changes (`.claude/README.md`, Seats). ST5 touches the players' parts only.

**The game of 20 December.** What can be on `main`: stage 0a, #886, ST1, ST2, ST5, and ST3 if its migration and parts land. ST4 and ST6 follow ST3.

## Built, with departures

Merged to `main` as PR 1208 (cfdee759, 16 Dec 2026): ST1 #1198, ST2 #1199, ST3 #1200, #1202, #1203, ST4 #1204, #1237, #1238, ST5 #1201. ST6 #1205 is not built (after 20 Dec). Line numbers are those of `main` at cfdee759.

| Ticket | Spec said | Built (code) | Settled by |
|---|---|---|---|
| ST1 #1198 | Budgets fail a build | Fail on a local database only; on the test project times are reported (`const result = { ...resultOf(browsers.records, times), read, timeGated: project.local };`, `scripts/perf-run.mjs:358`) | Ruling B8 |
| ST1 #1198 | A step not built is owed; the list only shrinks | `'reveal.tap.gm-scene': '#1270', 'take-back.tap.gm-scene': '#1270',` beside `'next-turn.change.players-scene': '#1209'` (`scripts/perf-count.mjs:245-246`): the list grew by two, the run never sees the encounter card on the GM's Scene | Francis, 13 Dec 11:54 UTC, "Merge 1270" (ruled) |
| ST1 #1198 | Every step is timed | An untimed step fails unless owed, except a reopen whose mark showed early: `if (m.untimed && m.kind !== 'reopen' && steps.includes(stepId(m)))` (`scripts/perf-count.mjs:266`) | Review fix round (finding 4) |
| ST1 #1198 | GM's device joins the count gate | `'gm-scene': { turn: 47, move: 44 }` (`scripts/perf-count.mjs:40`); players' Scene 9 / 10, Player tab 6 / 7, Pack tab 6 / 9 (`:41-43`). The GM's figure fell from 80 / 78 with ST3; the players' move rose by one for ST2's stamps read | 09 lines st1, st2-move-reads, st3 |
| ST1 #1198 | Players' Next turn in 0.5 s | Owed under #1209, after the push trial (`scripts/perf-count.mjs:245`) | #1209 |
| ST2 #1199 | The device patches its kept copy | The kept copy is forgotten and rebuilt from the patched stored copies, one path for every forget; a line that may make an item known checks two stamps in one read and forgets only if one moved: `else if (player && mayMakeItemKnown(event)) void checkKnownItems(…)` (`src/app/campaignLog.tsx:57`) | Review fix round (findings 2, 3: `useRulesEpoch`, `src/app/campaignSetting.ts:351`; a find undone also checks, `:307`) |
| ST2 #1199 | Migration before the device part | The migration `20261213010000_st2_1199_known_items_read.sql` reaches main first, then the device part, back to back; reversed from the brief's order | Speed thread, 13 Dec (`st2-1199-device.md`) |
| ST2 #1199 | (not named) | `watchLog` hands on a line's `before` and `after` (`src/core/events.ts:386`; the type `LoggedChange`, `:27-28`), a file the brief did not name | Technical |
| ST3 #1200 | Everything the GM's Scene reads is in the function | The setting rules and the pack entries are not (pa-9); `requests` is the players' part, newest 200, not the GM's old 50 with every column (`'requests', private.scene_part_requests(campaign),`, `supabase/migrations/20261212120000_st3a_1200_scene_for_gm.sql:265`) | pa-9 |
| ST3 #1200 | The Scene reads the slice | The compact strip keeps its own reads: `const clockOnStore = gm && !compact;` (`src/app/SceneTime.tsx:291`) | Technical |
| ST3 #1200 | Slice replaces the clock read | The clock slice is read again when the Scene's clock is newer than the slice's: `if (sliceBehind !== null) retryClock();` (`src/app/SceneTime.tsx:948`) | Technical (a tap shown at once keeps its version) |
| ST3 #1200 | Pill and error line follow page 71 | The pill sits left of the GM's top-row icons (`const pill = catchingUp && <OfflinePill kind="catching-up" … />;`, `src/app/TopRow.tsx:207`); a refused read keeps the Scene's own error, "Couldn't load the time…" (`src/app/SceneTime.tsx:977`), not page 71's emptied screen | Sitting C, 16 Dec: both kept (11:51 and 11:53 UTC). Follow-ups #1281 (pill shrinks the campaign name on a phone), #1282 (log-Undo test for `inventory.recharge`) |
| ST3 #1202 | The GM's card and checks read the slice | Make camp's "what waits couldn't be read" can no longer happen (it comes in the band's read); the place's chain is read on a change of place, a new read of the rules or Make camp's ask, not every change | Technical |
| ST3 #1203 | The place, travel, rest and camp read the slice | The slice reads at once after any command of this device, not only the Scene's own: `onOwnWrite(() => setOwnWrites((n) => n + 1))` (`src/app/SceneTime.tsx:896`); the status book and the weather no longer read at the tap itself, only with the slice's answer | Technical |
| ST3 (merge of keep pack gaps) | (not named) | The marching order's status book reads the same slice as the time strip's: `const fromGm = useGmScene(db, gmOnStore ? user.id : null, campaign.id);` (`src/app/MarchingOrder.tsx:165`), a file outside every ticket | `speed-table-main-merge-kpg.md` |
| ST4 #1204 | Every encounter command shows at once | Seven of 20 do (`src/app/predictions/encounters.ts`); the rest are listed with why in `UNTIMED_TAPS` (`scripts/perf-encounter.mjs:17`); Hit, Miss and the reminders came in #1237 | #1237, #1238 |
| ST4 #1204 | Refused tap: fade and error toast | The words are page 71's (`wentBackWords`) for the taps in `AT_ONCE_ON_SCENE` only (`src/app/SceneTime.tsx:236`, `:1061`); a tap that words its own refusal keeps its words. No fade for a refused Done, Hit or Miss: the card or line comes back drawn anew and `ValueReturn` does not fade it (`src/app/EncounterCardReturn.tsx:21`) | #1237, departures 1 and 3 |
| ST4 #1237 | (not named) | A reminder's sheet closes at the tap; refused, the typed words are not kept. `reminder.add` is timed; `check.record`, `check.again`, `check.now` and `reminder.edit` are not (`scripts/perf-encounter.mjs:17`) | #1237 |
| ST4 #1238 | (⚑ of #1204) The run's steps wait for each answer | Surprise, Distance, Initiative and the reaction move on at the tap; a run ended while an answer saves hides its sheet at once and calls `onEnd` once the answers are saved: `void chain.current.then(() => {` (`src/app/EncounterRun.tsx:177`) | Francis, 12 Dec 22:06 UTC, "Yes, move on at the tap" |
| ST4 #1204 | Timed step for each command | Two timed steps ("Show players", "Take a reveal back"), now owed under #1270 (`scripts/perf-count.mjs:246`); the reminder step is timed too (`timeGmReminder`, `scripts/perf-encounter.mjs:79`) | Francis, 13 Dec (ruled) |
| ST5 #1201 | Each place a reveal lands glows | The map tile, the place's picture button and a told bonus (`revealedFields`) do not glow; a part that mounts with a reveal already in it takes it as present at open (`useRevealGlow`, `src/app/revealGlow.ts:25`; `REVEAL_GLOW_MS = 1000`, `:16`) | Technical; 09 line st5 |
| ST5 #1201 | Page 90 draws the revealed card only | The other places use the same class on their own box; a piece shown glows on the Location's card too (`<ShownPiecesText pieces={pieces} />`, `src/app/PlayersPlaceCard.tsx:147`) | The brief names the place card |
| ST6 #1205 | The push trial | Not built; moved to after 20 Dec | Francis, 13 Dec 03:27 UTC, "Ship without it" |

Rows left out: the first-run departures a later round undid (the toast's own words for a refused encounter tap, #1204 departure 1; "Make camp couldn't be read", #1202 round 2's test).
