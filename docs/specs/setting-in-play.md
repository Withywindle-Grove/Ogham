---
status: built and merged to `main` 2026-12-09 (PR #848, 3a9c316; sitting C approved, Francis 23:08 UTC); lines below are as built. Sitting B done 2026-12-09 (Francis "yes", 12:54 UTC: the seven tickets and the three test seams as written below); tickets SP1 #839, SP2 #840, SP3 #841, SP4 #842, SP5 #843, SP6 #844, SP7 #845 (parent #837). Written from Francis's `/to-spec` of 2026-12-09 (architecture pass 4)
loop: architecture pass 2, candidate 1 (with candidate 4 folded in), joined by architecture pass 4, candidate 1 (9 Dec 2026): one module, "the setting in play"
rulings: docs/design/rulings/arch-pass-2-2026-12-02.md (arch2-1, arch2-2, arch2-5, arch2-7, arch2-8, arch2-10); docs/design/rulings/arch-pass-4-2026-12-09.md (ap4-1 to ap4-4)
intents: docs/intents/2026-12-02-arch-setting-in-play.md; docs/intents/2026-12-09-arch-setting-in-play-same-everywhere.md
mockups: none: data and logic only (ap4-2). Two places a person can see a change: ap4-1 (the GM reference and the rules browser stop listing what is not in play) and arch2-8 (some GM screens may show GM-only facts missing today). arch2-8's list of changed GM screens goes to Francis before that ticket merges; a GM screen that needs a new drawing stops before the screen (mockups first)
order: arch2-2's prerequisites are on `main` (`setting-format` #385, `supplement-switches` #400). The first ticket waits for the reader-faults loop (spec PR #784) to merge to `main`, since it changes `src/app/campaignSetting.ts` and `src/app/RulesForCampaign.tsx` (ap4-2). Side by side with creation entry format and encounter B (neither touches these files, checked 9 Dec); ahead of fixes loop 3
callers counted: 2026-12-09 at 3d9f886 (not tests): 62 files import `src/app/campaignSetting.ts`; 14 import `src/app/fromSetting.ts`; `entryByRef` 53 calls, `idsOfRef` 14; `entriesInPlay` 29 calls in `src/app`; `choicesInPlay` in 10 app files besides its own; `RuleSource` built in 5 places; raw `library_entries` reads 31 in 15 files, the GM's hidden part laid over in 5 of them
---

# Spec: the setting in play, one module

The campaign's rules are worked out in the app and handed out as raw arrays. Each screen then searches them, settles the choices again, or builds its own rule sources, and the copies disagree. This spec puts the whole answer in one module in the pack library, **the setting in play** (arch2-10), and leaves `src/app/campaignSetting.ts` only the loading and the cache.

Nothing stored changes: no migration, no new command, no event, no permission case. The pack format does not change.

## Problem Statement

**The answer to "what rules apply to this campaign" lives in the app, not in a module.** `settingFrom` (`src/app/campaignSetting.ts`) is pure and complete: the part and pick-many gate, the stack, the choices with cross-pack keys (`choicesWithPackKeys`), the patches, the option gate, the race's reach, abilities, titles, rule groups and rules sets. It sits beside the loading and cache code, and 21 test files reach into `src/app` to test it.

**The choices are settled, then thrown away.** `settingFrom` settles the choices with cross-pack keys but does not return them. Ten other app files call `choicesInPlay(setting)` again, without the cross-pack keys (`travelView.ts`, `WeatherCard.tsx`, `SceneTime.tsx`, `PrepareScreen.tsx`, `PartyGroups.tsx`, `weaponSetup.ts`, `WaitingForYou.tsx`, `townTrade.ts`, `secretActivity.ts`, `PlayerScreen.tsx`). A choice named under another pack's key can read one way in the setting and another way on those screens.

**The book view works out "in play" its own way.** `campaignEntriesInPlay` (`src/app/campaignSetting.ts`), the only reader of the GM reference (`GmReference.tsx`) and the rules browser in a campaign (`RulesBrowser.tsx`), skips the part and pick-many gate and the cross-pack keys. Those two screens may list entries from supplement parts the campaign has switched off, and may apply or miss a patch that names another pack's option. (Seen by reading the code on 9 Dec; not yet shown by a test.)

**Rule sources are built by hand, three ways.** Five places map attached packs to `RuleSource`: `settingFrom`, `RulesForCampaign.tsx`, `SettingRules.tsx`, `NewCampaign.tsx` and `loadRuleSources` (`src/modules/library/campaignPacks.ts`). Only `RulesForCampaign.tsx` and `NewCampaign.tsx` add `supplement` and the joined picks (each with its own copy of `joiningOf`). `changesWith` (`src/modules/library/ruleGroups.ts`) reads `inChapters` from `supplement`, so the other three treat a pack in chapters as a plain pack when rules clash.

**Each reader searches the arrays itself.** "An entry by kind and id" (`entryByRef`) is called 53 times, the rename lookup (`idsOfRef`) 14 times after each reader's own search, `entriesInPlay(setting.…)` 29 times in the app. "Which pack does this id name" is answered by `metaId`, `refId` or `packId` in at least five ways, and the gate's inputs are rebuilt by about ten callers, some with the required packs' groups and some without.

**The GM's hidden part is laid over in some reads only.** 31 raw reads of library entries in 15 files each cast the data and pick their own failed answer. Five lay the GM's hidden part over, each its own way; `packMaps.ts` says the GM's read must (arch2-8).

## Solution

One module in the pack library, **the setting in play**, answers every question about the campaign's rules. It is built once from the attached packs, their entries and the campaign's settings (`settingInPlay`, `src/modules/library/settingInPlay.ts`), and it answers:

- an entry by kind and id, found also by an id it replaced (arch2-7);
- a kind's entries in play;
- the settled choices, cross-pack keys included;
- the book view: the entries in play with their fields as the pack wrote them (X3), from the same gate and the same choices (ap4-1). As built, `bookView(packs, entries)` is a separate function that builds the setting a second time from the entries it is given; `campaignEntriesInPlay` is gone;
- the rule sources (`ruleSourcesOf`, `src/modules/library/attachedPacks.ts`), complete (supplement and joined picks included), and the rule groups;
- the attached packs (`attachedPacksOf`, `attachedPacks.ts`): lookup by any of a pack's ids, and each pack's gate with its required packs' groups.

`src/app/campaignSetting.ts` keeps loading, the device's copy and the cache (the performance loop's, pa-9). The device's stored copy stays an adapter: the Dexie store in the app, the test store in tests.

Beside it, one shared read of library entries lays the GM's hidden part over for whoever row-level security lets see it (arch2-8). Players see nothing new.

What a person sees: the GM reference and the rules browser in a campaign list exactly what is in play, worded as the book has it (ap4-1). A choice reads the same on every screen. Some GM screens may show GM-only facts missing today (arch2-8); that list goes to Francis before the ticket merges.

## User Stories

**The GM**
1. As a GM, I want the GM reference to leave out entries from supplement parts I switched off, so that I never read a rule that is not in my campaign.
2. As a GM, I want the rules browser in a campaign to leave out entries from pick-many members I did not pick, so that the browser matches my campaign.
3. As a GM, I want the GM reference to keep the book's own wording, so that I can check the text against the book (X3).
4. As a GM, I want a patch that removes an entry under another pack's option to remove it in the GM reference too, so that every screen agrees on what exists.
5. As a GM, I want an option I set under another pack's key to read the same on the Scene, the weather card, travel, Prepare and the town's trade, so that the app never plays two versions of one rule.
6. As a GM, I want rule clashes between a pack in chapters and a plain pack to read the same on the setting rules, the new-campaign steps and the campaign's rules list, so that I decide a clash once.
7. As a GM, I want the GM-only facts of an entry to show on every GM screen that reads it, so that I don't miss a hidden note because one screen read the entry another way (arch2-8).
8. As a GM, I want to see the list of GM screens that will start showing GM-only facts before that change merges, so that nothing surprises me at the table (arch2-8).
9. As a GM, I want an entry that a pack update renamed to be found everywhere by its old id, so that a character who has it still reads it (arch2-7).

**The player**
10. As a player, I want my screens to show only what is in play in my campaign, so that I never pick something the GM switched off.
11. As a player, I want to see nothing of the GM's hidden part, whatever screen reads an entry, so that secrets stay secret (hard rule 5).
12. As a player, I want a choice to read the same on my Player screen as on the GM's Scene, so that the table agrees.
13. As a player, I want nothing else I see to change, so that the app stays as I know it.

**The developer**
14. As a developer, I want one module that answers "what rules apply to this campaign", so that a fix to the gate or the choices reaches every screen at once.
15. As a developer, I want the module to return the settled choices, so that no screen settles them again.
16. As a developer, I want the book view and the in-play view built from the same gate and the same choices, so that they cannot drift.
17. As a developer, I want one builder of rule sources, so that a new field on a source reaches every caller.
18. As a developer, I want one value for the attached packs, so that "which pack does this id name" has one answer.
19. As a developer, I want the module tested with packs and entries held in memory, so that its tests need no database and no screen.
20. As a developer, I want the module's tests in the pack library, not in `src/app`, so that a module's behaviour is tested at its own interface.
21. As a developer, I want one shared read of library entries, so that every read casts the data and fails the same way and lays the hidden part over.
22. As a developer, I want a guard test that fails when a screen settles choices or builds a rule source itself, so that the copies do not come back.
23. As a developer, I want loading and the cache left where they are, so that this loop and the performance work never edit the same lines.
24. As a developer, I want every screen's existing tests to pass unchanged, except those for the GM reference and the rules browser that ap4-1 changes, so that the pictures and tests prove nothing else moved.

## Implementation Decisions

- **One module, the setting in play** (arch2-10), in the pack library. Its input: the attached packs, their entries (the calendars already added) and the campaign's settings. Its output: one value that answers the questions in Solution. It is pure: no database, no device store, no clock.
- **The pure part of `settingFrom` moves into it** unchanged in behaviour, then grows the answers it lacks. The setting type keeps its present fields and gains optional `choices`, `attached` and `ruleSources`, so the 62 importing files change only where they settled choices, built sources or searched by id themselves.
- **The settled choices are part of the answer**, with cross-pack keys. `choicesInPlay`, `withPackChoices`, `choicesWithPackKeys` and `choiceInPlay` stay inside the pack library (`settingChoices.ts`); screens read `settledChoices`, `packChoiceOf` and `choicesIfStored`. The guard is `src/modules/library/oneSettingInPlay.test.ts`.
- **The book view comes from the same gate and choices** (ap4-1). `campaignEntriesInPlay` goes. The book view keeps fields as the pack wrote them (X3): no option's `byOption` and no patch's figures are applied, but an entry kept out by a part, a pick-many group, an option or a removing patch is not listed.
- **One builder of rule sources.** It adds `supplement` and the joined picks for every source. `loadRuleSources` keeps its database read and feeds the same builder (its read is an adapter). The copies of `joiningOf` go. As built, `ruleSourcesOf` is in `attachedPacks.ts` and `loadRuleSources` (`campaignPacks.ts`) feeds it. Francis ruled each pack's own rules as written, everywhere (#842): Rules for this campaign lists a losing rules set's presets, and set-up step 3 names a rule's book by title (`docs/09-new/sp4-one-rule-builder.md`).
- **The attached packs are one value** (ap4-3): lookup by `metaId`, `refId` or `packId`; each pack's gate with its required packs' groups; the inputs of `pickAllowed`. As built the value is `attachedPacksOf`. Not built: the library helpers that take reshaped links taking this value instead (ap4-3); a follow-up ticket holds it (#905), or the line is cut.
- **Lookup by id finds a renamed entry** (arch2-7): the module's "entry by kind and id" tries the id, then the ids the entry replaced. The module's lookup is `entryByRef` / `ofKindByRef` from `stack.ts`, given out by `settingInPlay.ts`. The app's readers that called `idsOfRef` after their own search use it; the readers under `src/modules/` do not yet (follow-up #905).
- **One shared read of library entries** (arch2-8): it casts the data, answers a failed read the same way everywhere (pass 1's three-way read answer, as built: `EntriesRead` in `src/modules/library/entryRead.ts`, which most callers fold with `rowsOf`; the reads are `readEntries`, `readEntry` and `withHiddenParts`), and lays the GM's hidden part over for whoever row-level security lets read it. Row-level security still decides who sees it (hard rule 5). The 15 files with raw reads move onto it.
- **Loading and the cache stay in the app** (ap4-4): `loadCampaignSetting`, `loadCampaignPacksAndEntries`, `forgetCampaignSetting`, the device's copy and its stamps. The performance work owns them (pa-9).
- **No change to stored data, commands, events, permissions or the pack format.**
- **Screens** keep their words and layout. Only the GM reference and the rules browser change what they list (ap4-1), and GM screens may gain GM-only facts (arch2-8). Also changed, as built: #842's two changes (above) and creation's add-on default (an add-on whose parent lacks the choice it needs reads its default, #845). A carried line as the choices make it moved to `src/app/lineInPlay.ts`.

## Testing Decisions

A good test here asks the module a question through its interface and checks the answer: given these packs, entries and settings, this entry is in play, this choice reads so, these sources hold this. It never checks how the answer is built inside.

The seams (Francis approved them at sitting B, 2026-12-09):

1. **The setting in play's interface** (the main seam). Packs, entries and settings held in memory in; the answer out. The existing `settingFrom` tests (21 files) changed their import and name only; 18 test files still sit in `src/app/`. New cases:
   - the in-play view and the book view agree on which entries exist: a switched-off part, an unpicked pick-many member, a cross-pack patch that removes an entry, an option that switches an entry off (ap4-1). **Written first and run against today's code, to show the disagreement before it is fixed** (ap4-1);
   - a choice under another pack's key reads the same through the settled choices as through the setting;
   - the rule sources: a supplement in chapters, an option that extends another pack's, joined picks; `ruleClashes` gives one answer whichever screen asks;
   - the attached packs: lookup by each kind of id; a gate with and without required packs;
   - a renamed entry found by its old id (arch2-7).
2. **The shared read of library entries**, against the test database stand-in (`src/testing/fakeDb.ts`): the hidden part laid over for the GM, never for a player; a failed read answers the three-way answer. The database's row-level security stays tested by the database suite (`supabase/tests/`).
3. **A guard test**: no file outside `src/modules/library/` settles choices on raw arrays, calls the removed book-view helper, or builds a `RuleSource` by hand. Prior art: the carrier-load spec's guard (`docs/specs/carrier-load.md`, seam 2).

The screens' existing tests and the layout pictures stay and must pass unchanged, except the GM reference's and the rules browser's tests that ap4-1 changes. Under the 6 Dec rule ("one test per screen when a kind's words change", 09), each of those two screens gets one test that an entry from a switched-off part is not listed.

Prior art: the `settingFrom` tests (for example `src/modules/library/campaignAllowed.test.ts` and the creation tests that call `settingFrom`); `docs/specs/carrier-load.md` for a guard test; `docs/specs/undo-module.md` for a refactor whose screens' tests stay unchanged.

## Out of Scope

- Loading, the device's copy, the cache and speed of the setting (ap4-4; the performance work).
- Any change to the pack format, stored data, commands, events or permissions.
- New words or layout on any screen. A GM screen that would need a new drawing for arch2-8 stops before the screen and is listed for a design sitting.
- Architecture pass 2's candidate 5 (a weapon at hand) and candidate 6 (a place as the GM reads it); architecture pass 3's candidate 2 (the rules list while the GM edits it). They wait for this spec to be built (arch2-3, arch3-2).
- The other eight candidates of the 9 Dec review (grimoire-notes `scratch/architecture-review-2026-12-09/`). The camp-rest heal fault it found is #835, for fixes loop 3.

## Further Notes

- The 9 Dec review found this candidate again without knowing the 2 Dec intent. The two are one module; this spec carries both, and the 2 Dec name stands (arch2-10).
- ⚑ still open from arch pass 2: where "the setting in play" is written in `docs/04` (it has no glossary of domain words).
- Size, as built: seven tickets, #839 to #845 (parent #837).
- Nothing stored changes holds as built after the review's fix of a place made from a pack (it is made from the entry's readable part: `docs/09-new/fix-setting-in-play-review.md`).
