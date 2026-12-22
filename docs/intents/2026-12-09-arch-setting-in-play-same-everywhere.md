# Intent: the setting in play, the same everywhere

Author: Francis · Date: 2026-12-09 · Status: done (pull request 848); accepted (Francis, 9 Dec 2026, 12:09 and 12:14 UTC)
Source: the architecture review of 9 Dec 2026 (grimoire-notes `scratch/architecture-review-2026-12-09/architecture-review.html`, card 1). Ogham `main` at 3d9f886.

Joins `docs/intents/2026-12-02-arch-setting-in-play.md`: the same module (arch2-10). Rulings: `docs/design/rulings/arch-pass-4-2026-12-09.md`. Spec: `docs/specs/setting-in-play.md`.

## Francis's words

- Picked "1. One campaign-rules module" from the review's candidates (decision card, 9 Dec 12:09 UTC).
- "Yes to both" (9 Dec 12:14 UTC) to the two questions below.

## Problem

"What rules apply to this campaign" is worked out in more than one place, and the copies disagree.

- `settingFrom` (`src/app/campaignSetting.ts:217`) is the full answer: part and pick-many gate, the stack, choices with cross-pack keys (`choicesWithPackKeys`), patches, the option gate, race reach, abilities, titles, rule groups, rules sets. It is pure, but it lives in `src/app` beside the loading and caching code. 21 test files reach into `src/app` for it.
- It settles `choices` but does not return them. 10 other app files (not tests) call `choicesInPlay(setting)` again, without the cross-pack keys.
- `campaignEntriesInPlay` (`campaignSetting.ts:202`, used by `GmReference.tsx` and `RulesBrowser.tsx`) skips the part and pick-many gate and the cross-pack keys.
- `RuleSource` is built by hand in five places: `campaignSetting.ts:275-282`, `RulesForCampaign.tsx:430-466`, `SettingRules.tsx:302-311`, `NewCampaign.tsx:139-170`, `modules/library/campaignPacks.ts:349-366`. Only two add `supplement` (and copy `joiningOf`); `ruleGroups.ts` `changesWith` reads `inChapters` from it, so the other three treat a pack in chapters as a plain pack in rule clashes.
- `entriesInPlay(setting.…)` is called 29 times in `src/app` (not tests).

## Outcome

One module in `src/modules/library` answers "what rules apply to this campaign". It returns the entries in play, the settled choices (cross-pack keys included), the book view (entries in play, fields as the pack has them, X3), and complete rule sources. `src/app/campaignSetting.ts` keeps only loading and caching. Every screen reads the answer; none rebuilds it.

## Rulings (Francis, 9 Dec 2026)

1. **Same rules everywhere (ap4-1).** Every screen shows exactly what is in play. The GM reference and the rules browser leave out entries from supplement parts and pick-many members the campaign has switched off, and read another pack's option choice the same way the setting does. They keep the book's own wording (X3 holds). The first ticket writes a test that shows the current disagreement before it is fixed. (A fault seen by reading the code; not yet confirmed by a run.)
2. **When (ap4-2).** A loop of its own, data and logic only: no design sitting, no mockup ("none: data and logic only" on each ticket). It starts as soon as the reader-faults loop (spec PR 784, branch `claude/project-thread-7uqt16`) merges to `main`, because that branch also changes `campaignSetting.ts` and `RulesForCampaign.tsx`. It may run alongside creation entry format and encounter B (neither touches these files, checked 9 Dec) and goes ahead of fixes loop 3. Francis types /to-spec when it is due.

## Technical (Claude's, to log in 09-new with the spec)

- Fold in the review's candidate 4 (ap4-3): one "attached packs" value.
- The seam: the module's one interface, tested with in-memory packs and entries (in-process). `loadRuleSources` keeps its database read and feeds the same builder.
- Tests: the existing `settingFrom` tests move to the module's interface; one test proves the in-play view and the book view agree on which entries exist (a switched-off part, a cross-pack patch that removes an entry); the builder of rule sources gets direct tests (a supplement, an extending option, joined picks).

## Out of scope

- Loading, caching and speed of the setting: the performance thread owns them.
- Any change to what a pack holds, the pack format, or stored data. No migration.
- The other eight candidates of the review.

## Touches

`src/app/campaignSetting.ts`, `src/modules/library/*`, and the screens that call `choicesInPlay`, `entriesInPlay`, `campaignEntriesInPlay` or build a `RuleSource`. Visible only through ruling 1.
