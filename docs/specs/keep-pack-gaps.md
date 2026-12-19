# Spec: keep pack gaps

**Status:** built, merged to `main` 2026-12-13 as 299893dd (PR #1062; tickets #964 to #971 and #535, with five review rounds and sitting C). Departures: see "Built, with departures" at the foot. Three rulings wait for tickets after the 20th (kpgc-1 to kpgc-3, below).

**Intent:** `docs/intents/keep-pack-gaps-2026-12-10.md`. **Rulings:** `docs/design/rulings/keep-pack-gaps-a-2026-12-10.md` (kpg-1 to kpg-7; P-1 to P-10). **Mockup:** `docs/design/mockups/december/83-keep-pack-gaps-sitting-a.html` (page 83), approved 2026-12-10 (tablet by Francis, phone by Claude).
**Order:** right after fixes loop 3 (kpg-3). Builds branch from a `main` that holds fixes loop 3 (#905 and #812 are there).
**Every example is invented:** the condition "Fen lure", shown to players as "Restless"; the character Wren; arrows sold ten to a bundle.

## Problem Statement

Players read every condition a pack gives (09, [perm], 2026-10-21). A pack for a ruined keep has about ten conditions that are secrets: a curse, a hidden blessing, a fear. Today a player reads them in the rules library and, once one is on a character, on its status sheet, by name, effect and length. The GM cannot keep a curse a surprise.

A hoard row that hands out a bundled item gives single pieces. One bundle of ten arrows arrives as one arrow.

The keep pack needs shapes the format cannot say (docs/11).

The shared entry read lays the GM's hidden part over every entry unless the caller says otherwise; three callers passed hidden facts toward players in the setting in play loop (retro, finding 1a). #905 left lines unbuilt: the review's left-over lines and 18 more readers that find an entry by its id with no rename lookup.

## Solution

A pack marks which parts of a condition are secret (kpg-2). Players never see that condition in a list. Once the GM puts it on a character, every player who sees that character's statuses sees only the parts not marked secret (kpg-6). The GM's status sheet lists each secret part as a row with its eye; one tap shows that part to the whole table, with Undo (P-5, P-6). A secret name shows the name the pack gives for players; the ring keeps the condition's own colour and symbol (kpg-5); a secret length shows no time words (P-3); a secret effect changes no player's number until shown (kpg-7).

A hoard hands out what the pack counts: a bundled item's `qty` is whole bundles (P-7).

The shared read gives the hidden part only when a caller asks for it, under its own type, so the type check refuses a leak. The 18 readers find a renamed entry by its old id.

## User Stories

1. As a pack maker, I want to mark a condition's name, effect, length or levels as secret, so that the GM can keep a curse a surprise.
2. As a pack maker, I want to give the name players see for a condition whose name is secret, so that the status has a word on the table.
3. As a pack maker, I want `pack:check` to warn when a secret name has no name for players, so that no status shows blank.
4. As a pack maker, I want `pack:check` to warn when `gmOnly` names a part a condition does not have, so that a typo does not leave a secret open.
5. As a player, I want a secret condition to be in no list I read, so that the rules library does not spoil it.
6. As a player, I want to see the name the pack gives me when a secret-named status is put on my character, so that I know something is on me.
7. As a player, I want to see the condition's own ring colour and symbol, so that the status looks like any other (kpg-5).
8. As a player, I want no effect line when the effect is secret, so that I learn it at the table.
9. As a player, I want no time words when the length is secret, so that I ask the GM (P-3).
10. As a player, I want my saves and rolls unchanged by a secret effect until the GM shows it, so that the numbers do not give the secret away (kpg-7).
11. As another player, I want to see the same readable parts of a friend's secret status in the marching order and on the card, so that the table shares one picture (kpg-6).
12. As a player, I want the log to name the status by the name I see, so that the log does not spoil it.
13. As a player, I want the toast when a status ends on its own to use the name I see, so that the end does not spoil it.
14. As the GM, I want + Status to show "Players see “Restless”." under a secret condition, so that I know what the player will read (P-4, 83-1).
15. As the GM, I want my status sheet to show the truth, then one row per secret part with its eye, so that I can show each part when the story calls for it (P-5, 83-3).
16. As the GM, I want one tap on a part's eye to show it to the whole table at once, with a toast and Undo, so that showing is quick and safe (P-6, 83-4).
17. As the GM, I want a second tap on an open eye to hide that part again, so that a mistaken tap is easy to take back, as on a location's pieces.
18. As the GM, I want the same condition put on again to start with its secret parts hidden, so that a new curse is a new surprise.
19. As the GM, I want each show and hide to be logged, so that I can see what the table was told.
20. As the GM, I want my own view, and my view as the player, to show the true numbers or the player's numbers as each view should, so that I can run the effect by hand.
21. As the GM, I want a condition with no secret part to behave exactly as today, so that nothing else changes.
22. As the GM, I want a hoard row of one bundle of ten arrows to hand out ten arrows, so that the party gets what the book gives (P-7).
23. As the GM, I want a hoard row's `units` to hand out that many single pieces, so that a row written in pieces works too.
24. As the GM, I want a person's held thing of a bundled item to count the same way, so that a hoard and a person agree.
25. As a player, I want the find card to name what arrived in pieces ("Arrow ×10"), so that I know my count.
26. As a builder, I want the shared read to return the hidden part only when I ask for it, under its own type, so that the type check refuses a road that gives it to players (1a).
27. As a builder, I want the paths that store a place or fill words a player gets to take only the readable type, so that a leak is a type error.
28. As the GM, I want every screen that finds an entry by id to find a renamed entry by its old id, so that an updated pack does not lose a place's book text, a held thing or an Area's places (#417, #534, #535).
29. As the GM, I want "could not read" to say so on the place page, never to show as "nothing", so that a slow link is not mistaken for an empty place (#905's left-over lines).
30. As the Pack Creator, I want docs/11 to name the keep pack's five shapes, so that the next loop that needs one finds it (P-8).

## Implementation Decisions

### Secret conditions: the format (P-1)
- A condition may carry `gmOnly`: a list of any of `name`, `notes`, `duration`, `levels`. With `name` in it, `appearsAs` is required (the name players see). `icon`, `tone`, `stacks` and `family` are never secret (kpg-5).
- 07 gains the fields under `conditions`; `docs/pack-checker.md` and `pack:check` gain: a secret `name` with no `appearsAs`; a `gmOnly` entry that names no part the condition has; a `gmOnly` that is not a list.
- The importer keeps the condition as written. The database's split of an entry's hidden part (the item rule, `library_entry_secrets`) holds for a condition too.

### Who reads what (P-2, kpg-6; hard rule 5; Home One)
- A condition with a `gmOnly` list is the GM's: no player reads its library entry, on any road (the rules library, a players' pop-up, a search, a players' setting read). 09's [perm] line gains this exception; 03 says it.
- A status made from a secret condition keeps, on the status row players read, only its readable parts: the name players see (`appearsAs` while the name is secret), the effect only when it is not secret, the levels' names only when not secret. The secret parts and the condition's id go to a table only the GM reads, beside the secret timer's (`status_secrets`). The condition's id is never on a players' row while any part is secret (as #175 for an item).
- A secret length is a secret timer (the built "Hide time left"), with no time words for players (P-3): the ring has no arc and the sheet no time line.
- Showing a part (P-6) is a command: it copies the part to the status row and writes an event; Undo is the reversing event. Hiding a shown part is its own command, the same way. The toast reads "Shown to the party: Restless is Fen lure." for a name, "Shown to the party: what Restless does." for an effect, "Shown to the party: how long Restless lasts." for a length; a hide reads "Hidden from the party: …". Both are new commands: each registers in its module, has its allowed and not-allowed cases in `permissionCases`, and its row in `public.logged_commands`.
- A log line or event that players read names the status by the name they see; the GM's line names the truth.
- `add_status` takes the condition's secret parts from the GM's own read, never from the device's words for players.

### Secret conditions: the screens (page 83)
- **+ Status** (83-1; GM only): a secret condition's row adds a line with the closed eye, "Players see “Restless”." (or "Players see its name." when only other parts are secret).
- **The player's status sheet** (83-2): the readable parts only; nothing says something is hidden.
- **The GM's status sheet** (83-3, 83-4): the truth as today, then the group "What players see", one row per secret part ("Name", "What it does", "How long it lasts", a level's name), its words, and the eye toggle (06, Eye toggle) at the right. No Reveal… row; items keep theirs (k22-8).
- **Every reader of a status's name, effect or length** follows the player's readable parts for players (rule from the retro of encounter loop B, finding 4). Found by searching the callers of `shownName`, `statusEffect`, `ringView`, `statusTime`, `lengthWords`, `conditionLengthWords`, `statusWordsOf`, `StatusMarks` and the status row's `name`:
  - `src/app/Statuses.tsx`: the status sheet, the symbols and list rows, `StatusMarks`, `statusWordsOf`, the end toast (`useStatusEndToast`), the status log line.
  - `src/app/statusRings.ts` (`ringView`): the ring's letter (kpg-5: `appearsAs`'s first letter when there is no symbol).
  - `src/app/MarchingOrder.tsx`: the marks and the spoken label.
  - `src/app/PartyCircle.tsx`, `src/app/Characters.tsx`: the marks.
  - `src/app/SceneTime.tsx`: the rest flow's statuses in words; the engine's statuses (the GM's, the truth).
  - `src/app/PlayerScreen.tsx`: the end toast and the urgent strip.
  - `src/app/CampCard.tsx`: the camp's status toast.
  - `src/modules/expedition/statusPlay.ts`: `loadStatuses`, `statusEffect`, `statusTime`, `lengthWords`, `conditionRows` (+ Status, GM).
  - `src/modules/expedition/sceneForPlayers.ts`: the players' statuses.
  - `src/modules/requests/townRequests.ts`: a status's name in a town request.
  - The log's lines for `status.add`, `status.end`, `status.step` and the new show and hide commands.
- **Numbers** (kpg-7): a secret effect that a rule reads (a save's modifier, a roll) changes no player's number until shown; the GM's view shows the truth, the GM's view as the player the player's numbers.

### The hoard counts bundles (P-7)
- A thing row's `qty` of a bundled item (07: `bundle` over 1) sends `qty × bundle` single pieces; a row's `units` sends that many pieces. The same for a person's held thing. The app multiplies before the send, so the database's `give_find` and held send are unchanged: no migration.
- The hoard row's words stay the pack's (`thingWords`, `heldThingWords`); the send's toast stays the pack's words (`sendListWords`, `takenBackWords`). The find card names the line that arrived, in pieces ("Arrow ×10"): its count changes. `soloThing` reads a bundled row as a count. Readers of the count: `src/modules/expedition/hoard.ts` (`thingRow`, `thingWorth`, `thingWords`, `soloThing`), `src/modules/expedition/findSend.ts` (`sendOf`), `src/modules/expedition/personHolds.ts`, `src/app/HoardSheet.tsx`, `src/app/FindCardHost.tsx`.
- Messy data (designer.md): a coin key the setting does not list ("7 zz"), a holding with nothing to carry, a bundle of 1, a `qty` of 0, a `units` and a `qty` on one row (`pack:check` notes it; `units` wins).

### The hidden part only when asked (1a)
- The shared read (`readEntries`, `src/modules/library/entryRead.ts`) lays the hidden part over only when the caller asks. That answer has its own type. The paths that store a place or fill words a player gets take only the readable type. The guard `oneEntryRead.test.ts` keeps one read.
- Attach's default choices read the readable part.
- No player or GM sees a change; no stored data changes.

### #905's left-over lines and the 18 readers
- The setting's optional answers kept for hand-built fixtures (`choices`, `attached`, `ruleSources`) become required; fixtures go through `settingInPlay`; the `settledChoices` fallback goes.
- `loadPlaceLines`, `loadPackTables`, `loadStatBlockName` (`src/modules/expedition/placePlay.ts`) say "could not read" in place of "nothing", and the place page shows the built warning line.
- The shared read skips the second request where the reader cannot hold a hidden part (a player).
- The readers that search by `packEntryId ===` with no rename lookup (the guard's allowed list; 18 files in #905's report, section 4) move to the lookup (`ofKindByRef`, `entryByRef`) where a rename can reach them; one that compares a screen's own open item keeps its search, with a line in the guard saying why. #417 (`personHolds.ts`), #534 (the place page's pack entry), #535 (an Area's places across a rename) close with it.

### docs/11 (P-8)
- Done at sitting A: G-296, G-297, G-298 new; G-25 and G-289 extended.

### Seams (existing seams only; agreed by Francis, card 10 Dec 16:45 UTC)
1. The status rules and sheet: `statusPlay.ts`'s pure functions and the component tests of `Statuses.tsx`.
2. The database's privacy tests (`supabase/tests/`): who reads a secret condition and a secret status's parts; show and hide; Undo.
3. The hoard's send: `hoard.ts`, `findSend.ts`, `personHolds.ts`.
4. The shared read's guard: `entryRead.ts`, `oneEntryRead.test.ts`, and the rename guard.

## Testing Decisions

- A good test checks what a person or the database sees, not how a function gets there. Each test's purpose is a plain sentence first.
- **Hard rule 5:** the database tests prove a player never reads a secret condition's entry, its id on a status, a secret part before it is shown, or the true name in a players' log line; and that a shown part is read by every party member and an Undo takes it back. Prior art: `supabase/tests/k22-reveal-hidden.test.ts`, `m5b-status-time.test.ts`, `check-175-hidden-entry-id.test.ts`, `g70-one-hidden-field.test.ts`.
- **The status screens:** a player's sheet shows the name players see, no effect line and no time words; the ring keeps its colour and symbol, its letter from `appearsAs`; the GM's sheet lists one row and eye per secret part; a tap shows with a toast and Undo. Prior art: `src/app/statuses.test.tsx`.
- **Layout** (each visible ticket): a layout spec saves the GM's sheet (83-3, 83-4), the player's sheet (83-2) and + Status (83-1) at 1180 and 375 px, light and dark, messy data (a long name, 999 stacks). Its pictures go beside the approved frames in `pr-text.md`.
- **The hoard:** one bundle of ten sends ten; `units` sends that many; a bundle of 1 sends `qty`; the find card's count. Prior art: `hoard.test.ts`, `findSend.test.ts`, `personHolds.test.ts`, `FindCard.test.tsx`.
- **The read:** the type check refuses the hidden type on a players' path (a test that a planted call fails to compile, as `oneEntryRead.test.ts` plants); a renamed entry is found by its old id in each moved reader. Prior art: #905's tests.
- `pack:check`: one invented pack per new note. Prior art: the checker's tests.

## Out of Scope

- Items: they keep the Reveal… pop-up (k22-8). Moving items to eyes is not this loop.
- A player putting a status on their own character (pp-25 stands: only the GM).
- A condition hidden from the wearer entirely (Francis did not pick it, 16:13 card).
- The room squares of rooms joined by open arches (dungeon maps, #954).
- #926 (closes with fixes loop 3).
- G-296 to G-298 and the G-25, G-289 extensions: rows only, no build.

## Further Notes

- Home One (the PC) builds the migration and the database tests; the cloud threads build the rest.
- The 18 readers' count is taken on `fixes-loop-3` before its merge; recount on `main` when the loop starts.

## Tickets (filed 2026-12-10; Francis, card "File them"; sitting B approved 2026-12-10 16:52 UTC: "sitting b, merge 962")

| Row | Issue | Blocked by | Mockup frames |
|---|---|---|---|
| KG-1 secret conditions in the format and the checker | #964 | none | none |
| KG-3 the hidden part only when asked | #965 | none | none |
| KG-6 a hoard hands out whole bundles | #966 | none | none (the find card's count) |
| KG-8 the remaining readers find a renamed entry | #967 | none | none |
| KG-2 the database (migration, Home One) | #968 | #964 | none |
| KG-7 #905's left-over lines | #969 | #965 | none (the warning line) |
| KG-4 the player's side | #970 | #968, #965 | 83-2, 83-P1 |
| KG-5 the GM's side | #971 | #968, #970 | 83-1, 83-3, 83-4, 83-P2 |

Every frame of page 83 has its ticket. #964, #965, #966 and #967 share no file and can run at once.

## Built, with departures

PR #1062 (tickets #964 to #971, #535; review rounds `kpg-review-fixes`, `kpg-review-migration-fixes`, `kpg-patch-old-id-2` to `-5`, `kpg-rest-by-name`, `kpg-source-line`, `kpg-too-many`). Migrations: twelve, pushed to the main project by Francis 13 Dec 2026 (backup `main-20261213-1305`).

| Spec line | Built as | Where |
|---|---|---|
| Format: "a `gmOnly` entry that names no part the condition has" | Two wordings of one check: an entry outside the four (a misspelling, or `icon`, `tone`, `stacks`, `family`: kpg-5) says only name, notes, duration or levels can be secret; one of the four the condition lacks says "it has no <part>" | `src/modules/library/packFile.ts:281`, `:283` |
| Hoard: "`pack:check` notes" a row with both `units` and `qty` | Not built (the checker's files were #964's in this loop). The app reads it: `units` wins. A ticket owes the note and a check that `units` is a whole number of 1 or more | `src/modules/expedition/hoard.ts:141` |
| Hoard: the app multiplies before the send | A person's held thing counts the same way; the setting tells the hoard each item's `bundle` (`bundles`, by the same keys as `items`) | `src/modules/expedition/hoard.ts:103`, `src/modules/expedition/personHolds.ts:31` |
| Hoard: no migration | Over 100,000 pieces in one send is now said plainly and sends nothing (sitting C, 12 Dec; `docs/09-new/kpg-too-many.md`). The cap is the database's own, written twice | `src/modules/expedition/findSend.ts:99`, `:102`, `:111` |
| Hoard: Seams, "the hoard's send" | The layout spec of a single bundled row (the count sheet, not "One thing") was added by the review | `tests/layout/kg6-bundle-hoard.spec.ts` |
| 1a: "The shared read gives the hidden part only when asked" | The GM's own reads keep the whole type. A place maker's readable entry is cut from the whole read (`readablePart`), not read readable, so a place stores what it stored before | `src/modules/library/entryRead.ts:166`, `src/modules/expedition/placePlay.ts:302` |
| 1a: a type check refuses a leak | The mark is a type only: a value rebuilt field by field into a plain record is no longer typed whole. `composePackPlace` still cuts `readablePart` itself | `src/modules/library/hiddenOnAsk.test.ts` |
| #905: "the shared read skips the second request for a player" | Built for the setting download only: the sign-in keeps each person's role (`rememberRoles`), the download passes `asPlayer`; a campaign whose role is not known still asks. Other `hidden: true` reads (GM and owner screens) still ask | `src/app/rolesKept.ts:10`, `src/app/campaignSetting.ts:243`, `:276` |
| #905: "say could not read" | The GM's place page shows the warning line in four places (Locations, the panel, Tables, the watch's box; the watch's box is an addition). The words are the builder's. The GM's place card and the town's parts keep the old fallback | `src/modules/expedition/placePlay.ts:311`, `:321`; `src/app/GmPlacePage.tsx:223`, `:611`, `:620`, `:892` |
| #905: fixtures go through `settingInPlay` | Done; the nine test files that import nothing from `src/app` were not moved to the pack library | `src/testing/settingFixture.ts:26` |
| #905: the seed script | `scripts/seed-test-campaigns.mjs` imported a name the app no longer exports; fixed, with a test that Node itself loads it | `scripts/seed-test-campaigns.test.mjs` |
| The 18 readers move to the lookup | 8 files (14 searches) moved; 10 files (20 searches) keep theirs, each with its reason. A weapon approval keeps the id picked, where it gave the weapon's current id | `src/modules/library/oneLookupById.test.ts:21`, `src/modules/characters/weaponSkills.ts:250` |
| #417: a person found by an old id | `personHolds` resolves over one copy of each id, in the packs' order (`firstOfEach`), so two packs carrying one item and one `replaces` no longer refuse each other's claim | `src/modules/expedition/personHolds.ts:124`, `:164` |
| #534: the place page's pack entry | When the pack has no entry with the stored id, the loader asks the old-id read and reads the entry that replaced it; the stored place keeps the old id | `src/modules/expedition/placePlay.ts:290` |
| #535: an Area's places across a rename | Needed a migration, which the spec did not expect: `place_card_for_players` reads each stored parent id through the rename lookup | `supabase/migrations/20261212010000_fix_535_area_places_rename.sql` |
| P-2: a secret condition is the GM's on every road | The check sits in `split_hidden_fields`, not `visible_of` (another branch replaced it), so a pack update's GM line counts a secret condition as changed each time. Players' lines are unaffected | `supabase/migrations/20261211080000_kg2_968_secret_statuses.sql:18` |
| P-2: a patch on a secret condition | A patch naming one by its id, or by an old id its `replaces` lists (read from the whole entry, trimmed of every blank `.trim()` takes), is the GM's on every road, whatever it changes. Tested pack by pack | `supabase/migrations/20261212050000_kpg_review_secret_fixes.sql`, `20261212130000_kpg_patch_old_id.sql`, `20261212220000_kpg_patch_old_id_per_pack.sql`, `20261212234500_kpg_old_id_whole_entry.sql`, `20261213030000_kpg_old_id_blanks.sql` |
| P-2: the status row keeps only readable parts | New column `character_statuses.tone` (kpg-5: players can no longer look the condition up). A hidden level is stored as `{}`; the count and current level stay. The row's note takes 2,000 characters (was 500), so a whole effect fits | `supabase/migrations/20261211080000_kg2_968_secret_statuses.sql:33`, `20261211100000_kg2_968_status_note_length.sql:10`, `src/modules/expedition/statusPlay.ts:107` |
| P-6: the show and hide commands | The part is `name`, `notes`, `duration` or `level:<n>` (place from 0). Both carry `wrote`, so the toast's Undo finds the change | `src/modules/expedition/statusPlay.ts:973`, `:984` |
| Log: "a log line players read names the status by the name they see" | Added at review: a players' line on a status whose before or after holds a hidden part is not read by players (a read-time rule on events; nothing erased), so a hide writes no players' line (kpgc-5) and an Undo of a show leaves none that names the truth | `supabase/migrations/20261212050000_kpg_review_secret_fixes.sql` |
| Log words for show and hide | Written by the builder (no frame draws a log line), from the toast's words: a name, an effect, a length or a level, each shown or hidden. A length with no timer reads as a timed one (review fix) | `src/core/events.ts:858`, `:1451` |
| `add_status`: from the GM's own read | An id no entry has also finds the entry whose `replaces` lists it. From a condition, an id that finds nothing is refused. From a rest (Push on, Next turn), an id the setting lacks goes on by name with no id (sitting C, 12 Dec); an old id two conditions claim is refused | `supabase/migrations/20261212210000_kpg_rest_by_name.sql`, `20261212235500_kpg_rest_claim_whole_entry.sql` |
| P-3: a secret length shows no time words | Also for a secret timer the GM ticked ("Hide time left") on a secret condition's status: the row cannot tell the two apart | `src/modules/expedition/statusPlay.ts:642`, `src/app/statusRings.ts:54` |
| kpg-7: "a secret effect changes no player's number" | Met by construction: no rule reads a status's effect into a number today. A guard test fails when a sheet, save, roll, gear or fight file starts reading statuses or a condition's `effects` | `src/modules/expedition/secretEffectNumbers.test.ts:1` |
| Test data: "999 stacks" | 99: the database stacks a status to 99 at most | `src/testing/layoutHeadStatuses.ts` |
| 83-2: the player's sheet | A hidden level's name is left out of the level list (the count line stays). On the player screen the sheet keeps the book's form (labelled lines, frame M2k), not the frame's rows. Source reads "The GM" with no "Set by" (sitting C, `kpg-source-line`); the Log row is built but no picture shows it, the layout page's status has no events | `src/app/Statuses.tsx:744`, `src/modules/expedition/statusPlay.ts:125` |
| 83-2: Remove | The built sheet keeps Remove for the character's own player; the frame draws none. Ruled kpgc-2: the GM's alone, ticket #1273 after the 20th (with a rule in `remove_status`) | `src/app/Statuses.tsx:474` |
| 83-2: the ring in the condition's tone | The player's sheet keeps the built grey ring with a serif letter. Ruled kpgc-1: ticket #1272 after the 20th draws it in the tone | `src/app/statusRings.ts:42` |
| P-3 and "Until rest" | A secret length with no timer still tells players "until you rest": nothing in the database to hide. Ruled kpgc-3: hidden too, ticket #1274 after the 20th (a migration) | `src/modules/expedition/statusPlay.ts:642` |
| 83-3 and 83-4: the GM's sheet | Keeps the lines the frames leave out (the effect under the head, "Ends in 3 days.", Set by, the time-left stepper). The Name row reads "Fen lure, players see “Restless”" with a comma, where the frame draws a middle dot (06 words rule 11). A level's row is titled by its own name; its toast reads "Shown to the party: level 2 of Restless is Drawn to the water." | `src/modules/expedition/statusTruth.ts:55` |
| 83-3: the eye | Both eyes in ink, not the accent (the built `EyeToggle`); no failed state is drawn, so a refused tap shows the database's words in the error toast. The group's label is a class of the sheet (`status-sheet__group`), not a new part | `src/app/StatusSecretParts.tsx:39`, `:47` |
| kpg-6: every GM reader names the truth | `loadLastFigures` (+ Status's "Last time") finds earlier statuses by `condition_id`, which a secret status's row lacks while a part is hidden, so it finds none for one: a pre-fill only | `src/modules/expedition/statusPlay.ts:552` |
| A secret name with no name for players | Refused when put on (kpgc-4); `pack:check` warns | `supabase/migrations/20261211080000_kg2_968_secret_statuses.sql` |
| A capped secret status | Source reads "The GM" even when a caster's cap would name the caster (kpgc-6) | `src/app/Statuses.tsx:744` |

**Not built, owed.** Tickets #1272, #1273 and #1274 (kpgc-1 to kpgc-3), after the 20th. The `pack:check` note for `units` with `qty` (row above). A status already running from a now-secret condition: not counted on the main project (review nit 3). Follow-ups filed: #1232, #1233, #1234, #1267.

Decisions: `docs/09-decisions-log.md` and `docs/09-new/` (`kg-2-*`, `kg-3-*`, `kg-7-*`, `kpg-*`), tags `[perm]`, `[data]`, `[status]`, `[design]` (kpgc-1 to kpgc-6).
