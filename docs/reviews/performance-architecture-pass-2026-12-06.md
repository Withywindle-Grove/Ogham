# Performance, stage 2: the architecture pass on the proposal (2026-12-06)

A read-only pass by the `project-review` agent on `docs/reviews/performance-architecture-2026-12-06.md`, before sitting A. Nothing was run: counts come from a parse of the migrations, not from a database. `mig/` is `supabase/migrations/`.

**Verdict.** The store is sound. The way the proposal keeps it fresh is not, so questions 1 and 2 should not be ruled as framed. The plan for 20 December depends on work the proposal itself calls unknown.

## Beside the nine questions

| Q | The proposal recommends | The pass says |
|---|---|---|
| 1 | (c) log lines and row stamps | Wrongly framed. A log line does not reach everyone who may read the row (F1), and a gap cannot be filled from lines or stamps (F4). Add option (d): a tick with no values, then each device asks one read function under its own rights. |
| 2 | Signals where they exist, a re-read elsewhere | Under-scoped (F2). With (d) most cases go away, because a re-read replaces the whole set. |
| 3 | Reverse B5 | Split it: a store in memory now, the device copy later (F5). B5 need not be reversed for 20 December. |
| 4 | Next turn, HP, move an item, spend coin, Undo | Take Undo out of the first set. Taps must queue. The mockup needs a "consequences pending" state (F3). |
| 5 | Scene, Player tab, Pack tab | Reorder: the players' Scene, then the Player and Pack tabs, then the GM's Scene (F6). |
| 6 | Under 30 requests, quiet in 1 s, 100 ms | A bad design can meet it. Add database time or bytes per tap, a hosted figure, a player's tap and the first load (F7). |
| 7 | Questions 1 to 3 and 5 built for three screens by 20 December | Too much. See "Not possible by 20 December". |
| 8 | Offline reading "with no more work" | Wrong. It needs words for stale data and a state for an offline tap, so a mockup. |
| 9 | Close pull request 695 once the spec exists | Sound. The pass did not read pull request 695. |

## Findings, worst first

**F1. A log line does not reach everyone who may read the row (Q1, Q2).**
- A line has four audiences. 29 of 78 read rules depend on more than membership.
- 19 logged tables have no audience function, so their lines go to the GM only (`mig/20261029160000_m5_intents.sql:272-277`). Players read two of them, `group_places` and `places` (`mig/20261031180000_m5_places_review.sql:51`, `src/app/campaignLog.tsx:25-28`).
- Other holes: a forced march (`campaignLog.tsx:103-106`); a look edit and an undone tell (`mig/20261122110000_k22_tell.sql:9-22`); lines held for downtime (`mig/20261029180000_m5_reminders.sql:550-556`).
- Today any line reloads everything, which hides these holes. The store removes that cover.
- A wider audience leaks: a line carries the row's values (`mig/20261114093000_dec_6b_keep_fm1_in_core.sql:108-115`).
- Option (a) also adds lines to the Verbose log (visible) and to Undo's "changed since" check (`docs/02-architecture.md:71`).
- Option (d): a tick with no values, then each device asks one read function under its own rights. About 7 requests per tap, no change to the log. It leaks only "something changed".

**F2. The signal does not cover what the player functions read (Q2, point 6).**
- 10 of 11 functions read tables that never tick it: `expeditions`, `party_groups`, `campaign_packs`, `library_entries` (for example `mig/20261122150000_c15f_reads_as_player.sql:105`).
- Group membership does not tick it (`mig/20261031180000_m5_places_review.sql:26-34`, `:83-100`). A player moved to another group would keep the old group's place card.

**F3. Undo and Next turn break when shown before the database confirms (Q4).**
- A toast's Undo looks up "my newest change of this kind" (`src/core/undo.ts:177-182`). Tapped before the write lands, it reverses the action before. Undo's result is the database's (`undo.ts:241-248`).
- Next turn sends the clock's version (`src/modules/expedition/play.ts:566`). A second fast tap is refused unless taps queue.
- Lights, rest, statuses and travel days are worked out in the database (`mig/20261112100000_fix_travel_day_with_clock.sql:112-115`). The turn would show before its consequences.
- Lines drop `version` (`dec_6b_keep_fm1_in_core.sql:21-22`), so the store must fetch the row.
- A repeat is safe only for inventory and charges commands (`02-architecture.md:69`).
- Hard rule 3: the prediction belongs in the command (`src/core/commands.ts:36-56`), not in each screen.
- A refused tap must withdraw its toast. An incoming row must not undo a pending change on screen.

**F4. Filling a gap is not designed (Q1).**
- Realtime does not replay. Cover today is visible, focus and online only (`campaignLog.tsx:70-79`). Channel errors are ignored (`src/core/events.ts:357-359`, `:378`).
- A player cannot spot a missed line from `seq`: lines they may not read leave holes.
- `seq` is set at insert, not at commit (`mig/20261020140000_m2_events.sql:10`), so "since my last line" can skip one. A stamp has the same fault.
- A stamp cannot show a delete, or a row that left through an access rule.

**F5. The device copy is not needed for the measured problem (Q3, Q8).** A store in memory fixes the burst. The device copy fixes start time, which was not measured, and carries most of the hard rule 5 risk.

**F6. The order bundles the unknown with the largest gain (Q5, Q7).** `SceneTime.tsx` is the GM's only (`src/app/GmCampaign.tsx:84`, `:376`, `:543`) and is 3,554 lines. Three players on the Scene are 390 of the 650 requests and do not touch it.

**F7. The target can be met by a bad design (Q6).** One 1 MB function per device passes "under 30 requests".

**F8. The first read is the likeliest to hit the 8-second limit (new).** `campaign_library` is already a suspect (`docs/reviews/performance-2026-12-06.md:135`). Paging needs "listen first, then read", or changes between pages are lost.

## The proposal's claims of fact

| Claim | Result |
|---|---|
| 41 reload points | True: 41 calls in 36 files |
| 21 fully logged; 8 update only; 1 no insert; 16 not logged | True |
| 60 logged tables; 7 log some columns | The pass counts 62 and 10 |
| Signals exist | True; 9 triggers tick them |
| Pack cache deleted on sign-out | True (`src/app/App.tsx:105`, `src/app/packCache.ts:129-144`) |
| Stamps need "a new column on about 60 tables" | Doubtful: 64 `updated_at` columns exist; no trigger was found that keeps them |
| 650 requests; 2,615 entries | Not checkable in the pass |

## Hard rule 5: rows the store could wrongly keep

| Case | Covered by the proposal? |
|---|---|
| A rule that depends on another table (29 rules) | Named, not listed |
| A member removed: their line never reaches them | No; only `keepOnlyCampaigns` at the campaign list (`src/app/Campaigns.tsx:48`) |
| A role change: roles are read at sign-in (`src/core/currentUser.ts:9-19`) | No |
| A group change | No (F2) |
| A reveal taken back: the tell's line turns GM-only, and so does its Undo | No |
| Stored log lines held for downtime | No |
| Function answers (definer rights) | Partly (F2); the key must include `as_player` |
| Hidden columns | Covered: they sit in `*_secrets` tables with their own rules |
| A later start that shows stored rows before the access check | No |

## Realtime as built

- Postgres Changes, three channels per device (`campaignLog.tsx:47`, `:56`; `src/app/LogView.tsx:101`).
- Supabase runs one access check per subscriber per line, on one thread: 14 to 21 checks per line with seven devices. Not a limit today; option (a) raises it.
- No table sets replica identity full, so a delete cannot be filtered by campaign and is not access-checked.
- "Fetch by id" is right for a delete and for an unreadable row (an empty answer drops it). It is wrong for a row that becomes readable.

## Alternatives the proposal does not weigh

| Option | Gain | Cost and risk | Lasting? |
|---|---|---|---|
| Store in memory, a tick, one read per device (d) | About 7 requests per tap; no audience logic | The answer grows with the campaign; large tables need stamps later | Yes |
| A function per screen (B4, already ruled) | About 21 per tap; no sync | Whole screens re-read; one failure blanks a screen | Partly; it becomes the store's loader |
| Broadcast of row values | Near 0 requests | A second copy of the access rules; high hard rule 5 risk | No |
| A query cache library | Joins equal reads | Needs a dependency yes; fixes neither freshness nor the burst | No |
| Queue and spread: a cap on reads in flight per device, other devices' reloads spread | Same count, no burst | Small (`src/core/readFetch.ts`, `campaignLog.tsx:44`); not measured | A guard for the 20th only |

## The first slice the pass advises

The players' Scene only, in memory only, option (d): one read function under the reader's rights, refreshed on today's triggers; a database test that the answer equals today's reads for a player, a moved player and a removed player; the seven-device pass before and after. Stop the design if the function takes more than about 200 ms with seven callers, or if a player's Scene stays above about 10 requests per device.

## Not possible by 20 December (the pass's view)

Stamps on about 60 tables pushed to main; the GM's Scene; Undo shown at once; the device copy and offline; a hosted pass on the iPad without the PC seat.

## Questions missing from the nine (⚑)

10. May another device learn that something changed, with no content?
11. How long may a device show data after access is taken away, online and offline?
12. Does a later start show stored rows before the access check, or after?
13. What is outside the store: the log, the library, pictures?
14. May new sync lines appear in the Verbose log and count for Undo?
15. What is the fallback for the 20th if the store is not ready?

## Not verified

- Nothing was run.
- The helper functions inside the player functions were not followed.
- The live project's Realtime settings, pull request 695 and the measuring scripts were not read.
