---
status: built, merged 2026-12-11 (PR #908) and 2026-12-13 (DC2, PR #1210); ticket #895 (DC3, start-up straight into the last campaign) is not built and still open. Written 2026-12-09 from the `/to-spec` step (Francis typed it in the sitting's thread). No interview: everything below was ruled at sitting A (dc-1 to dc-5) or is technical (Claude's). Test seams agreed by Francis on 2026-12-09 ("Yes, the three seams"; Further Notes, "Seams"). Tickets #884, #886, #887, #889, #891, #892, #894, #895 made 2026-12-09 from `/to-tickets` (Francis, "File them"). Sitting B approved 2026-12-09 18:13 UTC ("Approve and merge"). DC2 #886 built and merged 2026-12-13 as cadaa2ae (PR #1210); departures: see "Built, with departures" at the foot; its 0.3 s open moved to #1264.
loop: device copy and every tap at once (the speed loop of 9 Dec 2026; one spec)
parent: #875
rulings: docs/design/rulings/device-copy-a-2026-12-09.md (dc-1 to dc-5); 09 lines in docs/09-new/claude-project-thread-z454sg.md. Earlier rulings read with them: pa-1 to pa-4 and pa-9 (docs/design/rulings/performance-architecture-2026-12-06.md); pst-1 to pst-14 (docs/design/rulings/perf-states-a-2026-12-06.md)
intents: docs/intents/speed-device-copy-2026-12-09.md (PR 872); measurements in grimoire-notes scratch/performance-2026-12-09/notes.md
mockups: december/80-device-copy-sitting-a.html, approved 2026-12-09 (Francis the tablet, "Approve as drawn"; Claude the phone); december/71-perf-states-sitting-a.html, approved 2026-12-06 (every slow, refused, waiting and emptied state)
depends on: the speed batch (`docs/intents/speed-batch-2026-12-09.md`, PR 872), item 8 (the signed-in person read from the device), for start-up under 1 s only; everything else stands alone
order: DC1 #884 now; DC2 #886 after the speed batch's SB-4 #882 and SB-5 #883 (same store file); DC4 #887, DC5 #889, DC6 #891, DC7 #892, DC8 #894 at once after #884; DC3 #895 after #886 (its 1 s target after SB-7 #890). Builds start after fixes loop 2 is on `main`
migrations: none intended. A ticket that finds it needs one stops and reports (no migration in a cloud thread; Home One runs any)
---

# Spec: the device copy and every tap at once

Opening a campaign shows its screens at once, from what this device saw last time, and refreshes them behind. Start-up goes straight into the last campaign. The taps used most in play, the GM's Next day and Next turn among them, show their result at the tap. Every example is invented (Wren, Tam Siltwater, the Reed Marches, the Drowned Steps, herons).

## Problem Statement

Measured on 9 December with seven devices over the real network (the PC, WebKit, the test project): a player's campaign takes 4.3 to 4.6 s to open the first time and 1.3 to 1.7 s every time after. The GM's Next day shows after 1.4 to 1.9 s. Starting the app takes 1.4 to 2.5 s, then a tap on the campaign. One round trip to the database already costs about 0.13 s, so trimming requests cannot reach the 10x Francis asked for ("as close to immediate as we can get"). Only three taps (hit points, move an item, spend coin) show at once today, in 0.05 s: that is the 10x, and every other tap waits for the database.

## Solution

**Open from the device** (dc-1; 80-A1 to A4, 80-P1, P2). The campaign store keeps a copy of each screen's last answer on the device's disk. Opening a campaign shows that copy at once, at full strength and tappable, and reads again behind it; values that changed change in place. After 1 s still reading, the "Catching up…" pill shows (pst-3, pst-12); tapped, it says "Showing what this device saw last time. Fresh values are on the way." (dc-4). Something hidden since the copy was made shows until the first refresh answers, then goes silently: no fade, no toast (a named exception to hard rule 5). The first open on a device, with no copy, shows "Opening…" as built.

**Straight into the last campaign** (dc-5; 80-B1). Start-up opens the campaign and tab the person was on last, from the copy, with no stop on Your campaigns. The way back to the list stays where it is built. A campaign gone since opens its copy and then empties as page 71 draws it (pst-5, 71-E2). Signed out, or another person signed in, opens Your campaigns.

**The table's taps at once** (dc-2). About 30 taps used in play show their result at the tap, with their toast and Undo, as hit points do today: the list is under Implementation Decisions, "The taps". A refused tap goes back with the error toast (pst-1, pst-8), an unanswered one with "Not saved: the server didn't answer." (pst-9). Every other command keeps today's wait.

**Next day and Next turn at once** (dc-3; 80-C1 to C4, 80-P3). The GM's tap on the mode's main advance (Next turn, Next hour, Next day, Next 4 hours) shows the new time at once in the Scene's heading, with the toast and Undo. The lines the database works out (light, camp, rations, rests) keep their values until it answers; after 1 s each still waiting gets the dashed waiting tag (pst-2). No answer or a refusal puts the time back with the fade and the error toast. Undo of the advance shows at once the same way.

## User Stories

**Open from the device**
1. As a player, I want my campaign to open at once from what my device saw last time, so that I am at the table, not waiting.
2. As a GM, I want my campaign to open at once the same way, so that my screen is ready when the players are.
3. As a player, I want every tab of the store (Player, Scene, Pack) to open at once from the copy, so that moving between tabs never waits.
4. As a player, I want the screen at full strength and tappable while it refreshes, so that I can act on it straight away.
5. As a player, I want values that changed since to change in place when the refresh answers, so that nothing jumps or flashes.
6. As a player, I want nothing extra to show for the first second, so that a quick refresh is invisible.
7. As a player, I want the "Catching up…" pill after 1 s of refreshing, so that I know fresher values are coming.
8. As a player, I want the pill, tapped, to say "Showing what this device saw last time. Fresh values are on the way.", so that I know the values may be old.
9. As a player on a phone, I want the pill in the bar's title place, so that the page does not move when it comes or goes (pst-12).
10. As a player, I want a tap I make before the refresh answers to show at once and be checked against the fresh values before it is saved, so that I never save over a change I had not seen.
11. As a player, I want a tap that the fresh values make wrong to go back with the error toast that says where things stand, so that I know what happened (pst-1).
12. As a player opening a campaign for the first time on this device, I want "Opening…" as today, so that I know it is loading.
13. As a player whose device has no answer from the server, I want the copy kept under the Error line with Try again (pst-4), so that I can still read my sheet.

**Hidden means hidden**
14. As a GM, I want the copy to hold only what the database sent this person, so that a device never holds more than its person may see.
15. As a GM, I want something I hid since the copy was made to vanish silently at the first refresh, so that its going hints at nothing (pst-5, pst-8).
16. As a GM, I want sign-out to delete the copy, so that the next person on the tablet sees nothing of mine.
17. As a GM, I want another person signing in on the device to delete the copy before anything shows, so that a GM's copy is never shown to a player.
18. As a player removed from a campaign, I want the copy of it to show at most until the first refresh and then empty with "You can no longer see this." (pst-5), so that the rule is the same as for anything else taken away.
19. As a player, I want the copy of a campaign that is no longer mine deleted, so that old campaigns do not stay on my device.
20. As a person with many campaigns, I want only the most recent few kept on the device, so that the copy does not grow without end.

**Straight into the last campaign**
21. As a player, I want the app to open straight into the campaign and tab I was on last, so that I save a tap and a second at every start.
22. As a GM, I want the same, so that my Scene is in front of me when I sit down.
23. As a player, I want the way to Your campaigns where it is today (the campaign's name at the top left, ≡ on a phone), so that I can still change campaign.
24. As a player whose last campaign is gone, I want its copy to empty with "See your campaigns", so that I land somewhere useful.
25. As a person who signed out, I want Your campaigns first at the next sign-in, so that nothing of the last person opens.
26. As a person whose device cannot store (private browsing, storage refused), I want Your campaigns and the network read as today, so that the app still works.

**The table's taps at once**
27. As a player, I want each tap in the list to show its result at once with its toast and Undo, so that the table keeps its pace.
28. As a player, I want a refused tap to go back with the fade and the error toast, so that I know it did not count (pst-1, pst-8).
29. As a player, I want a tap with no answer to go back with "Not saved: the server didn't answer.", so that I know to tap again (pst-9).
30. As a player, I want a second tap while the first waits to show at once too, with the waiting tag after 1 s (pst-2), so that I can keep going.
31. As a player, I want Undo of a tap shown at once to show at once too, so that undoing is as quick as doing.
32. As a player, I want every other tap to work as it does today, so that nothing I rely on breaks.

**Next day and Next turn**
33. As a GM, I want Next day to show the new day at once, so that I can tell the table straight away.
34. As a GM, I want Next turn, Next hour and Next 4 hours the same, so that every advance is instant.
35. As a GM, I want the toast to read the new time ("Day 15 of Thaw, morning.") with Undo, so that I see what happened and can take it back.
36. As a GM, I want the lines the database works out (light, camp, rations, rests) to keep their values until it answers, so that I never see a guessed consequence.
37. As a GM, I want those lines to get the waiting tag after 1 s, so that I know they are still coming.
38. As a GM, I want the time back with the fade and the error toast when the advance gets no answer or is refused, so that I know to tap again.
39. As a GM, I want Undo of the advance to put the time back at once and the rest to follow, so that it matches the advance.
40. As a player, I want the new time on my screen when the GM's change reaches me (as today), so that we share one clock.

**Speed**
41. As anyone at the table, I want any open after the first to show in under 0.3 s, so that it feels immediate.
42. As anyone, I want each listed tap to show in under 0.1 s, so that it feels immediate.
43. As a GM, I want Next day to show in under 0.1 s, so that the night keeps its pace.
44. As anyone, I want start-up to reach the last campaign in under 1 s once the speed batch's item 8 is in, so that the app is ready when I am.
45. As Francis, I want each screen ticket to carry its own timed step, so that a slow screen is caught before it merges.

## Implementation Decisions

### What is already built (each with its file)
- The campaign store: one per open campaign and person, in memory, slices read by read functions, ticks, the catching-up signal after `CATCHING_UP_AFTER`, refusal empties, sign-out clears (`src/core/campaignStore.ts`; hook `src/app/useCampaignStore.ts`). Its head says a disk copy can be added under `answer` with no change to a screen (pa-3).
- Taps shown at once: the command queue with held predictions, `TAP_LIMIT`, `NO_ANSWER`, went-back signals (`src/core/commandQueue.ts`, `src/core/storeHeld.ts`); the three predictions and their mapping (`src/app/storePredictions.ts`: `hpOnScene`, `hpOnPlayerTab`, `moveOnScene`, `spendOnPack`, `storeMapping`).
- The store's slices: `scene_for_players`, `player_tab_for_players`, `pack_for_players` (`src/app/storePredictions.ts`, `SCENE_SLICE`, `PLAYER_TAB_SLICE`, `PACK_SLICE`).
- The setting rules' device copy: Dexie store `grimoire-packs`, one owner per device (`claimDevice`, `releaseDevice`), `CACHE_FORMAT`, `CAMPAIGNS_KEPT` = 5, failures ignored, `keepOnlyCampaigns` (`src/app/packCache.ts`, `src/app/packCacheDexie.ts`; unit tests use `memoryPackStore` in `src/testing`).
- The place kept across a reload into a new version, for an hour, in session storage (`src/app/placeOnReload.ts`: `notePlace`, `noteTab`, `keptPlace`; used in `src/app/SignedIn.tsx`).
- The signed-in person and roles, read from the server at start (`src/core/currentUser.ts`, `loadCurrentUser`, `db.auth.getUser()` first).
- The mode's main advance (`src/modules/expedition/play.ts`, `time.advance`; the GM's Scene in `src/app/SceneTime.tsx`, not on the store).
- The states' parts: the info pill (`OfflinePill`, catching-up), the waiting tag (`SyncTag`), the toast and error toast, the fade, the Error line, "You can no longer see this." (page 71's states; components in `docs/06-screens-and-design.md`, Components).

### The device copy (dc-1)
- The campaign store gets a port for its copy: read a slice's stored answer, write one, delete a campaign's, delete all. Core defines the port; the app gives it a Dexie implementation; tests give it a memory one, as the pack cache does. Only the app's Dexie file imports Dexie.
- Its own Dexie database beside `grimoire-packs`, under the same owner rule: the pack cache's `claimDevice` and `releaseDevice` clear it too, so one owner check covers both copies. Its format number, as `CACHE_FORMAT`: a new slice shape bumps it and clears the copy.
- A record per person, campaign and slice: the answer's value, its tick, when it was saved. Written only from a read's answer (the database's truth), never from a prediction. Written after the screen shows the answer, coalesced (not on every tick), so writing never delays a frame.
- At a store's start, each slice with a stored record starts with that value as its content (status `read`), marked as from the copy, and reads at once. The first answer replaces it. The catching-up signal runs as built (after 1 s), whether the content came from the copy or from this session.
- A refused first read deletes that campaign's copy and empties the screen (pst-5, silent). A campaign no longer in the person's list is deleted from the copy where `keepOnlyCampaigns` runs. The most recent `CAMPAIGNS_KEPT` campaigns are kept.
- Any failure to read or write the copy is ignored: the store reads the network as today.
- **A tap before the first refresh** (critique finding 1): a tap on a slice still showing the copy shows its prediction at once, and is sent only after that slice's first answer, with its version (if versioned) taken from that answer. If the fresh value makes the tap wrong, the database refuses it and pst-1's error toast says where things stand.

### Straight into the last campaign (dc-5)
- The last place (campaign and tab) is kept per person on the device (local storage, not session storage), with no hour limit, beside `placeOnReload.ts`'s reload place. The person's roles are kept in the device copy with it.
- At start, with a signed-in person read from the device (speed batch item 8) and a kept place whose campaign is in the kept roles, the app opens that campaign and tab from the copy, and checks the person and roles with the server behind it. A campaign the server no longer lists empties as pst-5 draws it (71-E2). With no kept place, no stored person, or storage refused: Your campaigns, as today.
- Until the speed batch's item 8 is on `main`, the same applies after `getUser()` answers (about 0.55 s later).

### The taps (dc-2)
The table's taps, each predicted in its command once (hard rule 3, pa-4), mapped onto every store slice that shows its value. A ticket that finds no slice shows a tap's value says so in its `pr-text.md` and leaves that tap as today.

| Group | Commands |
|---|---|
| Built (kept) | `character.setHp`, `inventory.move`, `purse.spend` |
| The clock | `time.advance` (dc-3, below), `event.undo` of a predicted tap |
| Magic and abilities | `character.castSpell`, `character.uncastSpell`, `character.useAbility`, `character.grantBonusHp`, `inventory.useCharge` |
| Items | `inventory.equip`, `inventory.atHand`, `inventory.setQty`, `inventory.giveAway`, `item.use` |
| Light | `light.light`, `light.douse`, `light.refill`, `light.keepLit` |
| Coin | `purse.give`, `purse.take`, `purse.add` |
| Camp and rest | `camp.eat`, `camp.fuel`, `camp.sleep`, `camp.watches`, `rest.choose`, `rest.answer` |
| Status | `status.add`, `status.remove`, `status.step` |
| Other | `marching.set`, `message.read` |

- A prediction only changes values the tap itself sets, never a value the database works out from it (a roll, a cap, a merge). Those show with the read that follows, as `moveOnScene` does today.
- `event.undo` is predicted only for a tap that was itself predicted: it reverses that tap's prediction.

### Next day and Next turn (dc-3)
- A new store slice for the GM's clock: the campaign's time and part of day, and the advance's step, read under the GM's own rights. The GM's Scene's heading reads it; the rest of the GM's Scene stays on its own reads (its loop comes later).
- `time.advance` declares its change (the new time); the mapping makes it on the GM's clock slice and on any players' slice that shows the time. The new time is the device's own sum of the step, the same sum the command sends.
- While the advance waits, the GM's Scene's lines that the advance changes (light, camp, rations, rests) keep their values; after 1 s each gets the waiting tag (pst-2) until the Scene's own read after the advance answers.
- The toast reads the new time ("Day 15 of Thaw, morning.") with Undo. No answer or a refusal: the time goes back with the fade and the error toast (pst-1, pst-8, pst-9).
- The advance that stops at a night check (`src/modules/expedition/nightCheck.ts`) is predicted only where the device already knows the stop; otherwise the time waits for the database as today, and the ticket says which.
- This supersedes pa-4's and the performance-store spec's story 36 ("Next turn and Undo wait for the database") for the advance and its Undo.

### Speed targets and checks (the performance retro's rule)
| Target | Path | Check |
|---|---|---|
| Open after the first under 0.3 s | IndexedDB read of the slices, then the tab's draw (about 0.25 s measured); no network. Not met by DC2: 0.90 s, see the foot; #1264 | A timed step in the kit: reload, open the campaign, time to the Player tab's content |
| Each listed tap under 0.1 s | The prediction (0.05 s measured for a give) | A timed step per group of taps |
| Next day under 0.1 s | The GM clock slice's prediction | A timed step: the GM's tap to the new heading |
| Start-up to the last campaign under 1 s | App from cache 0.46 s plus the open; needs the speed batch's item 8 | A timed step: cold start to the Player tab |

Each screen ticket adds its line to `scripts/perf-count.mjs` and its timed step to the kit; the kit runs in WebKit on the PC (Home One). (Built: one tap of each group, #916, `scripts/perf-taps.mjs`; DC4's is the GM's Next turn.) No tablet is measured yet: the first kit run after the copy lands includes a real tablet if one is to hand, and says so if not.

## Testing Decisions

- A good test checks what a person sees or what the database is sent, never a private field: the slice's content and status, the toast's words, what is stored and deleted, which request goes when.
- **The campaign store with its copy** (unit, memory port): a store with a stored record shows it before any read; the first answer replaces it; a refused first read deletes the campaign's copy and empties; a failure of the port leaves the network path as today; a prediction is never written; a tap before the first answer is held and sent after it with the fresh version. Prior art: `src/core/campaignStore.test.ts`, `src/core/commandQueue.test.ts`, `src/app/packCache.test.ts` (owner rule, sign-out, another person).
- **Each prediction** (unit, pure functions on slice values): every listed command's mapping, its Undo, and a value the database works out left alone. Prior art: `src/app/storePredictions.test.ts`.
- **Real browser** (layout checks, `tests/layout`): 80-A1 (content before any answer), 80-A2 (the pill after 1 s with dc-4's words), 80-A3 (a row gone silently), 80-B1 (start in the last campaign), 80-C1 to C4 (the new time, the waiting tags, no answer), at 375 px too. Prior art: the store screens' layout specs of the performance loop. Each screen ticket adds its timed step (Speed, above).
- Permission cases: no command changes who may do what; `src/testing/permissionCases.ts` is unchanged unless a ticket finds otherwise.

## Out of Scope

- The GM's Scene on the store (its own loop; 80 to 94 requests a tap). Only the clock slice is in this loop.
- The other commands (about 196): today's wait, a later loop.
- Sending the change instead of a tick (a spike first).
- Offline taps (M9): a tap with no network goes back as pst-9 says.
- The first open on a device (A4): the speed batch's item 3 brings it to about 1.5 s; not a target here.
- Someone else's change on my screen (2.6 to 5 s): not changed by this loop.
- The speed batch itself (`docs/intents/speed-batch-2026-12-09.md`).

## Further Notes

- **Seams.** Three, all existing: the campaign store with its copy port (unit), each prediction (unit), the layout and speed kit (real browser). Agreed by Francis, 9 Dec ("Yes, the three seams").
- **Hard rule 5's new exception** (dc-1) goes into `docs/09-decisions-log.md`, Standing rulings, at the docs-sync fold: "the device copy shows what this person was last sent, until the first refresh".
- **Critique findings** of page 80: 1 is "A tap before the first refresh" above; 3 is the rule that only values the tap sets are predicted (light and rations wait for the database).
- **Order (for `/to-tickets`).** The copy port and its Dexie store first; then straight into the last campaign, and the GM clock slice with Next day, at once; then the tap groups, as many at once as share no file. Builds start after fixes loop 2 is on `main` (project instructions).

## Built, with departures

DC2 (#886): PR #1210, merged to `main` 2026-12-13 as cadaa2ae. No migration. Sitting C: Francis approved the five tablet frames and the departures in rows 1 and 2 (13 Dec); the other rows are the builder's own, listed in PR #1210's text. Model of the build: Claude Opus 5.5, medium.

| Spec line | Built as | Where |
|---|---|---|
| dc-1: "the database refuses it" (a tap held before the first answer, made wrong by the fresh value) | A versioned tap is refused by the database as the spec says. Any tap shown at once that sends no version (for example hit points, a use marked, a spend, a give, a camp entry, a rest, a message read, the GM's clock, a spell cast, an ability used) is checked on the device: it is sent after the first refresh only if no value it changes moved since the copy; otherwise it goes back with the stale error toast. A − or + burst begun on the copy goes back if the figure, or the bonus it took, moved. A spend made on the copy goes back when that coin moved, though a spend is relative (the check does not tell a relative tap from an absolute one). Rows of a list are matched by their id; any other list whose length changed counts as moved as a whole. Ruled by Francis, 12 Dec, ⚑ 1 of #886: "Send it back if it changed" | `src/core/commandQueue.ts`, `src/core/storeCopy.ts` (`movedUnder`), `src/app/hpBurstCopy.ts`, `src/app/HpInPlace.tsx` |
| dc-1: "sent only after that slice's first answer" | A tap whose first read gets no answer, or none within the tap's 10 s limit, is not sent: it goes back with "Not saved: the server didn't answer." (pst-9). The spec named no case for this. Since #2713 the limit counts again from the send, so a slow first read does not use up the save's own 10 s | `src/core/commandQueue.ts` |
| dc-1: the copy keeps "the answer's value" | The players' Scene and Player tab hold functions, which IndexedDB cannot keep. Their read functions also return the database's answer (`kept`) and make the value again from it (`fromKept`). The answer is what the database sent this person, so hard rule 5 holds. Any other slice is kept as its value | `src/modules/expedition/sceneForPlayers.ts`, `src/app/playerTabForPlayers.ts` |
| dc-1: the catching-up signal "runs as built (after 1 s)" | Where a read is already out when the copy arrives, the second counts from when the copy shows, not from the read's start | `src/core/campaignStore.ts` |
| dc-1: "the most recent `CAMPAIGNS_KEPT` campaigns are kept" | Counted by the copy's own save times, not the pack cache's open times. One owner and one queue of storage work are shared with the pack cache (`deviceCopy` in `packCache.ts`) | `src/app/packCache.ts`, `src/app/storeCopyDexie.ts` |
| dc-1: content from the copy is shown, then replaced | `CampaignStore.fromBefore` says no for content from the copy: without it the Player tab waited on "Opening…" when its screen was shown twice in its first moment | `src/core/campaignStore.ts` |
| Page 80's messy data | Not drawn: P1 shows the harness's 11 hit points, not 0; P2 shows its coin and names, not 999 herons and a 46-letter name. The checks hold each frame's state, not its data. The pill at 375 px and the Pack's long names and 999 stay held by their own specs | `tests/layout/deviceCopy.spec.ts` |

**Files outside the brief's list:** `src/core/storeTicks.ts` and `src/core/tapVersions.ts` (the tick listening and a tap's seen version, moved unchanged to keep `campaignStore.ts` and `commandQueue.ts` under 400 lines, cs-10), `src/testing/layoutHarness.tsx` (`&gone=<line id>`, `window.harnessRelease()`), `docs/02-architecture.md`, `docs/06-screens-and-design.md` (Code column), `docs/testing.md` (the kit's eleven steps). The 09 lines are in `docs/09-new/dc2-886-open-from-device.md`.

**The 0.3 s open is not met.** Home Two's WebKit run (13 Dec) timed kit step 11 (open from the copy, Player tab content) at 0.90 s. The Player tab still waits for the setting rules from the network (`PlayerScreen.tsx`, `loadCampaignSetting` in `src/app/campaignSetting.ts`). The speed target "Open after the first under 0.3 s" (story 41, Speed targets) moved to #1264 (DC9: the setting rules from the device copy at open). Francis, 13 Dec: DC2 merges now; DC9 follows as its own ticket.

**Review.** Local review of #1210 (reviewer agent, Fable, high), four passes, no Important finding in the last. The tablet A3a/A3b layout checks were fixed after the menu put-away moved the tablet tabs into the drawer (PR 1182).
