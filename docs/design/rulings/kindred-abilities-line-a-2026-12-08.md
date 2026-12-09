---
status: pending
milestone: the kindred abilities line loop (#773), sitting A, held 2026-12-08 in a project thread: Francis answered Q1 to Q8 one at a time; page 73 approved the same day (ka-9, ka-10)
absorbed-into: none yet. To absorb once page 73 is approved: 06 (the rule row, Components), 05 (campaign rules), through the spec
supersedes: none
---

# A rule says which kindred abilities it gives: sitting A, 8 December 2026

**Start:** Ogham issue #773 (Francis's ruling of 7 December: "an option that switches on a kindred's optional abilities says so"; G7 in fixes loop 2, #743). No other intent.

**Mockup:** `docs/design/mockups/december/73-kindred-abilities-line.html` (page 73): tablet frames 73-A1 to 73-A3 for Francis; phone frames 73-P1, 73-P2 for Claude. The PC does not differ.

| Id | Ruling | Francis |
|---|---|---|
| ka-1 | **Where.** The words go on the rule's row, always visible, under its source line. Not only in the ⓘ, not only beside the choice | Q1 "A" |
| ka-2 | **What counts.** Any ability a choice adds to a kindred, by either way a pack writes it: the kindred's `optionalAbilities` behind `whenOption`, and `abilities` in its `byOption` for that choice (both read by `raceInPlay`, `src/modules/library/raceOptions.ts`). Lifted class or level limits and score changes are not on the line | Q2 "B" |
| ka-3 | **Names.** The line names each kindred and each ability it gains. Past two lines it ends "and N more ›", a link; the count is the abilities not shown | Q3 "B" |
| ka-4 | **Allowed only.** The line names only kindreds the campaign allows (its pick lists). With none allowed, the row has no line; it comes back when the GM allows one | Q4 "A" |
| ka-5 | **The line follows the choice.** The choice that gives is current: "Also gives …". An off switch: "Turning it on also gives …". A rule of three or more choices, the giving choice not current: "Choosing <choice> also gives …". Two choices that give different abilities get a line each | Q1, Q5 "A" |
| ka-6 | **Where the row draws.** Both screens that draw the rule row: Rules for this campaign and step 3 of a new campaign, the chapter view included | Q6 "A" |
| ka-7 | **"and N more ›" opens** the card pop-up (a sheet from the foot on the phone): titled "<rule> also gives", each kindred then each ability with its words from the pack. ✕ closes it; it changes nothing | Q7 "A" |
| ka-8 | **A change in play.** A rule that already asks before a change mid-campaign (the "Change <rule>?" pop-up) adds one line: "<Kindred> characters gain …" or "… lose …". No new pop-up anywhere else; the toast is unchanged | Q8 "A" |
| ka-9 | **The line's words** (the impeccable critique's C1 to C3): a colon after the kindred's name, no "the" before it, no ellipsis before "and N more ›". Kindreds are separated by a semicolon: "Also gives Fenfolk: Bog sight and Reed step." C4 to C6 are not applied | "Approve, with C1 to C3 words" |
| ka-10 | **Page 73 approved**: the tablet frames 73-A1 to 73-A3 (the PC does not differ). The phone frames 73-P1, 73-P2 approved by Claude | same tap, 2026-12-08 |

## Open

- Nothing waits for a ruling.

## Notes for the spec

- Data and logic: which option and choice gives which kindred which abilities, read from the attached packs' race entries with the same reader as `raceInPlay`; filtered by the kindreds the campaign allows (`kindsIn`, `RulesForCampaign.tsx`). The pack checker already counts "races with optional abilities behind an option".
- The row is one part (`RuleRow`, `src/ui/ruleRows.tsx`), drawn by `RulesForCampaign.tsx`, `SetupRulesStep.tsx` and `settingGroup.tsx`: one new prop, the lines.
- The words use the pack's own name for the kind (06, Words, principle 3); the drawing uses invented names.

Docs to update: 06 (Components, the rule row: the kindred line; Words), 05 (campaign rules), 10 (nothing open there for this).
