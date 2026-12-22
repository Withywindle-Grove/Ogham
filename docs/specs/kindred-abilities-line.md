---
status: built, merged 2026-12-08 (PR #793). Written 2026-12-08 from Francis's "go" for `/to-spec` (no interview, everything ruled at sitting A). Sitting B held 2026-12-08: the seams approved as proposed, B1 ruled (Further Notes). Corrected 2026-12-08 by Francis's three rulings on the review of #793 (lines on the kindreds' order, an own ability behind its own option, a row "Decided above"; `docs/09-decisions-log.md`, 2026-12-08). Parts checked against the code 2026-12-08 at `kindred-abilities-line` ff4ae9f
loop: kindred-abilities-line (one spec)
rulings: docs/design/rulings/kindred-abilities-line-a-2026-12-08.md (ka-1 to ka-10, Notes for the spec); 09 lines in docs/09-new/kindred-abilities-line.md (the sitting's and this spec's own choices). Read with them: cl-1 (the cross-pack key "<pack>:<option>=<choice>"), of-12 (a key naming several choices), cs-5 and bq2-1 (a kindred's `byOption`), pw-1 to pw-4 (the card pop-up's width), fl-1 (underlined text goes somewhere)
intents: Ogham issue #773 (Francis's ruling of 7 December, G7 in fixes loop 2, #743)
mockups: december/73-kindred-abilities-line.html (page 73), approved 2026-12-08: the tablet frames 73-A1, 73-A2, 73-A3 by Francis ("Approve, with C1 to C3 words"); the phone frames 73-P1, 73-P2 by Claude. The PC does not differ. The reader (seam 1) has no frame: none, data and logic only
order: the reader first (seam 1), alone. Then the row's line and its pop-up (73-A1, 73-A2, 73-P1, 73-P2) and the line in the "Change <rule>?" pop-up (73-A3), which share `src/app/RulesForCampaign.tsx`: one after the other, or one ticket. No migration. Nothing touches `fixes-loop-2`, `performance-store` or `creation-entry-format`
estimate: 3 / 4 / 6 builder turns, low / likely / high, before review rounds (2 or 3 tickets)
---

# Spec: a rule says which kindred abilities it gives

A rule can switch on abilities for a kindred. Today nothing on the screen says so, and the GM reads those abilities as missing (G7 in fixes loop 2, #743; Francis's ruling of 7 December, #773). Sitting A, on 8 December, ruled ka-1 to ka-10 and approved page 73. This spec builds them: a line on the rule's row that names each kindred and the abilities the rule gives it, a pop-up for a long list, and one line in the existing "Change <rule>?" pop-up. No data is stored, no command, no permission and no migration changes.

Every example is invented: "Fen Rules" a setting pack, "The Reed Zine" a supplement, "Open lineages", "Hill blood", "Old pacts", "The drowned compact" rules, "Fenfolk", "Hillfolk", "Marsh-kin" kindreds, "Bog sight", "Reed step", "Lantern eye", "Stone sense" abilities.

## Problem Statement

**A rule switches on abilities in silence.** A pack can write that a choice of a rule gives a kindred more abilities: in the kindred's `optionalAbilities` behind `whenOption`, or in the `abilities` of its `byOption` for that choice. The app applies them (`raceInPlay`, `src/modules/library/raceOptions.ts`). But the rule's row on Rules for this campaign and on set-up step 3 says nothing about them. Example: the rule that lifts a kindred's class and level limits also gives another kindred its optional abilities. The GM sees the limits lifted, does not see the abilities, and reads them as missing.

**A change in play takes abilities away without a word.** When the GM turns such a rule off mid-campaign, characters of that kindred lose abilities. The "Change <rule>?" pop-up, where the rule asks first, does not say so.

## Solution

**A line on the rule's row** (ka-1, ka-2, ka-5, ka-9; 73-A1). Under the row's source line, always visible, the row names each kindred the rule gives abilities to and each ability:
- The choice that gives is the current one: "Also gives Fenfolk: Bog sight and Reed step."
- A switch that is off, whose on choice gives: "Turning it on also gives Hillfolk: Stone sense."
- Any other choice that gives, not current: "Choosing Open also gives Marsh-kin: Reed step and Lantern eye."
- Two choices that give different abilities get a line each.
- Several kindreds on one line are separated by a semicolon: "Also gives Fenfolk: Bog sight and Reed step; Hillfolk: Stone sense."
- A rule that gives nothing has no line. Lifted class or level limits and score changes are never on the line.

**Only allowed kindreds** (ka-4). The line names only kindreds the campaign allows. When the rule gives abilities only to kindreds that are not allowed, the row has no line. The line comes back when the GM allows one.

**A long list ends "and N more ›"** (ka-3, ka-7; 73-A1 row 4, 73-A2, 73-P2). A line that does not fit names the abilities it can and ends "and 4 more ›". N counts the abilities not named. A tap opens a card pop-up (a sheet from the foot on a phone) titled "<rule> also gives": each kindred, then each of its abilities with the pack's words. ✕ closes it. It changes nothing.

**Both screens** (ka-6). The line is on every row that draws a rule: Rules for this campaign, and step 3 of a new campaign, the chapter view of a setting included.

**The "Change <rule>?" pop-up** (ka-8; 73-A3). A rule that already asks before a change mid-campaign adds one paragraph to that pop-up: "Fenfolk characters gain Bog sight and Reed step." or "Fenfolk characters lose Bog sight and Reed step." No pop-up is added anywhere else. The toast after the change is unchanged.

## User Stories

1. As a GM, I want a rule's row to say which kindred abilities its current choice gives, so that I do not read those abilities as missing (ka-1, 73-A1 row 1).
2. As a GM, I want the line always visible on the row, not only behind ⓘ, so that I see it while I scan the rules (ka-1).
3. As a GM, I want the line under the rule's source line, so that the row reads name, source, then what it gives (73-A1).
4. As a GM, I want an off switch to say what turning it on gives, so that I know what I switch on before I tap (ka-5, 73-A1 row 2).
5. As a GM, I want a rule of three or more choices to say which choice gives what, so that I choose with the result in view (ka-5, 73-A1 row 3).
6. As a GM, I want two choices that give different abilities to have a line each, so that I can compare them (ka-5).
7. As a GM, I want the line to change its first words when I change the choice, so that it always says what the rule does now (ka-5).
8. As a GM, I want the line to name each kindred and each ability, so that I know exactly what players get (ka-3).
9. As a GM, I want a colon after each kindred's name, so that the kindred and its first ability do not run together (ka-9, C1).
10. As a GM, I want no "the" before a kindred's name, so that the line reads well for any pack's names (ka-9, C2).
11. As a GM, I want kindreds on one line separated by a semicolon, so that I see where one kindred's list ends (ka-9).
12. As a GM, I want the line to count abilities written either way a pack writes them, so that no ability is left out (ka-2).
13. As a GM, I want lifted class or level limits and score changes left off the line, so that the line stays about abilities (ka-2).
14. As a GM, I want a rule that gives no ability to have no line, so that the list stays calm (73-A1 row 5).
15. As a GM, I want the line to name only kindreds my campaign allows, so that I am not told about kindreds nobody can play (ka-4).
16. As a GM, I want the line to come back when I allow a kindred, so that the row always matches my pick lists (ka-4).
17. As a GM, I want a long line to stop and end "and N more ›", so that the row does not grow into a paragraph (ka-3, 73-A1 row 4).
18. As a GM, I want N to count the abilities not shown, so that I know how much more there is (ka-3).
19. As a GM, I want "and N more ›" to open the whole list in a pop-up, so that I read every ability with its words (ka-7, 73-A2).
20. As a GM, I want the pop-up to show each kindred, then each ability and its words from the pack, so that I know what each ability does (ka-7).
21. As a GM, I want the pop-up to change nothing, and ✕ to close it, so that reading it is safe (ka-7).
22. As a GM on a phone, I want the list to come up as a sheet from the foot, as every phone pop-up does (73-P2).
23. As a GM on a phone, I want the line to wrap under the rule's name and the link to drop to its own line when it does not fit, so that nothing is cut off (73-P1).
24. As a GM setting up a campaign, I want the same line on set-up step 3, so that I see what a rule gives before the campaign starts (ka-6).
25. As a GM setting up a campaign from a setting, I want the line in the chapter view too, so that a setting's rules say it the same way (ka-6).
26. As a GM, I want a rule that a pack's add-on brings to show the line too, so that an add-on's rule is no different (ka-6).
27. As a GM, I want an ability another pack gives through a cross-pack key named on the rule that switches it, so that the line is right when a supplement follows the setting's rule (cl-1).
28. As a GM changing a rule mid-campaign that asks first, I want the pop-up to say which kindreds gain or lose which abilities, so that a player losing an ability does not surprise me (ka-8, 73-A3).
29. As a GM, I want no new pop-up for a rule that does not already ask first, so that changing rules stays one tap with Undo (ka-8).
30. As a GM, I want the toast after a change unchanged, so that nothing else moves (ka-8).
31. As a GM using a screen reader, I want the line read as words with the kindred and its abilities separated, so that I hear it as clearly as I see it (C1).
32. As a GM using a screen reader, I want "and N more ›" read as a button that opens a pop-up, so that I know what it does.
33. As a GM, I want "and N more ›" to have a 44 px tap area, so that it is easy to tap.
34. As a GM, I want the line readable in light and dark mode, so that it works at any table.
35. As a GM with a pack whose kindred's name is very long, I want the line to wrap and still end in "and N more ›" when it is long, so that messy data does not break the row (73-A1 row 4).
36. As a GM offline, I want the line drawn from the pack entries already on the screen, so that it has no loading or error state of its own.
37. As Francis, I want 06 and 05 to describe the line as built, so that the docs and the app agree (Further Notes).

## Implementation Decisions

**The reader: what a rule gives** (seam 1; Notes for the spec; none: data and logic only).
- Required: a pure function beside `raceInPlay` in the library module that reads kindreds' options (`raceOptions.ts`). Given the kindreds' entries as the pack wrote them, the campaign's choices, and one rule (its id, its pack, its choices), it returns the rule's lines: for each choice that gives, the kindreds and the abilities it gives. Kindreds in alphabetical order by name, as creation's Kindred step lists them (cs-38, `alphabetical`; the stack between two of one name), on the row's line, the pop-up's headings and the "Change <rule>?" sentences; a kindred's abilities in the pack's order (Francis 2026-12-08, review of #793: a campaign's entries come by database row id, so the pack's order of kindreds is not kept there).
- Required: "gives" is read with `raceInPlay` itself, not with a second parser of the keys. A choice C of rule R gives kindred K ability A when A is among K's abilities read by `raceInPlay` with R at C, and is not among them with R at some other choice of R. The other rules stay at the campaign's choices. So both ways a pack writes it count (ka-2), a key naming several choices counts for each (of-12), a key with no choice reads the rule's `on` choice, and a cross-pack key counts on the rule of the pack it names (cl-1). The choices passed to `raceInPlay` carry the pack keys too, as `withPackChoices` (`src/app/campaignSetting.ts`) adds them.
- Required: an ability is named by its `name`, as `raceInPlay` adds it (by name). The kindred's abilities are read as the app reads them, `raceInPlay` then `withAbilitiesInPlay` (an ability whose own `option` is not in force is not in play; plf-11). A plain own ability (in the kindred's own `abilities`, with no `option`) is never "given". An own ability behind its own `option` is a third way a rule gives, after ka-2's two: the rule its option names gives it (Francis 2026-12-08, review of #793).
- Required: the reader reads each kindred's fields as the pack wrote them. The setting's `all` already carries the current choice's abilities and is not the input. One entry per kindred id: the copy the campaign's stack keeps.
- Required: "allowed" is the reading the screens already use for the pick lists, per kindred. On Rules for this campaign: the kindreds among `entriesInPlay` of the campaign's setting (`src/modules/library/optionGate.ts`; `kindsIn` reads the same, `RulesForCampaign.tsx` line 447). On set-up step 3: a kindred whose `optionGate(entry, choices, gate).inPlay` holds with its pack's gate, as `kindsAllowed` reads it (`src/modules/library/settingChapters.ts`, line 189). A kindred not allowed is left out before the lines are made (ka-4).
- Required: choices that give the same abilities to the same kindreds make one line. When the current choice is among them, the line is the current choice's.
- Required: the line's words, built by one function so the three screens say the same:
  - Its opening: "Also gives" (the current choice); "Turning it on also gives" (a two-state switch, `switchChoices` in `src/ui/ruleRows.tsx`, whose on choice is not current); "Choosing <choice> also gives" (any other choice); for one line of several choices, "Choosing <choice> or <choice> also gives".
  - Then each kindred: its name, a colon, its abilities. Kindreds are separated by "; ". A kindred's abilities: one name; "A and B"; "A, B and C". The line ends with a full stop.
  - The current choice's line first, then the others in the rule's order of choices.
- Required: the cut (ka-3; spec choice, 09-new). A line whose words would pass **140 characters** (the opening, names and separators, before the link) is cut. The cut line names whole abilities, in order, while the words stay at most 140 characters, and always names at least one. Every name of a cut line is joined by ", " (no "and"), and the line ends ", and N more ›" with no full stop: N is the abilities not named. The same cut on every screen width, as 73-P1 draws it. On page 73, row 4 is cut after "Eel grip" (130 characters; "Still breath" would make 144).
- Required: the row's rule is the one the line is read for even when a clash callout decides it ("Decided above"). Such a row says what is in play now: "Also gives" for that pack's own choice in force (`choiceInPlay` with the pack's id; set-up step 3, the pack's draft choice), "Choosing <choice> also gives" for any other giving choice (Francis 2026-12-08, review of #793).

**The rule row** (`RuleRow`, `src/ui/ruleRows.tsx`; 73-A1, 73-P1).
- Required: one new prop, the lines (as the reader gives them). With none, the row is as today.
- Required: each line is its own block under the source line, before the "Run by hand ›" line. Text 16 px in ink on the sheet (06, the body pair); the kindreds' names bold. On a phone it wraps under the name (73-P1).
- Required: "and N more ›" is a quiet button, as "Run by hand ›" is (fl-1; the accent on the sheet), at least 44 px tall, `aria-haspopup="dialog"`. On a phone it drops to its own line when it does not fit.
- Required: the pop-up is the `Dialog` card (pw-1 to pw-4: centred, fit to its content, 440 to 720 px; a sheet from the foot under 700 px), titled "<rule> also gives" (B1 for a line whose choice is not current). Each kindred as a small heading, then each ability: its name bold and a full stop, then its words, as the kindred's entry pop-up shows them. ✕ and Escape close it. It writes nothing.
- Required: the pop-up is drawn under `SheetScope.Provider value` (true), so it is a sheet from the foot on a phone on both screens (73-P2, ka-7) and a centred card from 700 px; set-up step 3 is a page, not a sheet, so `value={false}` (for a pop-up opened from inside another sheet) does not apply. A layout check covers set-up step 3 on a phone (corrected after #781's build, lc-3; `docs/09-new/ka-2-line.md`).

**The three places that draw the row** (ka-6; Notes for the spec). Found by the callers of `RuleRow`:
- `RulesForCampaign.tsx`, `rowOf` (line 498): every source's rows, a setting's chapter rows and an add-on's.
- `SetupRulesStep.tsx`, `row` (line 140) and its second `RuleRow` (line 270).
- `src/ui/settingGroup.tsx`: a chapter's optional rule and pick-one, drawn through `RuleRow` ("as `RuleRow` draws it in a chapter", line 113). Its `CoreRuleRow` (an always-on core rule) has no choice and no line.
- Required: each passes the lines for its rule. On Rules for this campaign from the campaign's entries; on set-up step 3 from the picked packs' entries and their draft choices (`NewCampaign.tsx` holds both).

**The "Change <rule>?" pop-up** (`RulesForCampaign.tsx`, line 707; 73-A3).
- Required: a second reader function: for the allowed kindreds, each one's abilities read by `raceInPlay` before the change and after it (the whole plan: the rule chosen and every add-on it moves). It returns, per kindred, the abilities gained and lost.
- Required: one paragraph after the pop-up's existing words and `alsoLines`, before the buttons: per kindred, "<Kindred> characters gain A and B." then "<Kindred> characters lose C." (gains first; the names joined as on the row, never cut). Nothing gained or lost: no paragraph.
- Required: no other pop-up changes. The preset preview (`RulePresetPreview`), the toast and a rule that does not ask first are as today (ka-8).

**Not changed.** The pack format, the pack checker (it already counts "races with optional abilities behind an option"), `raceInPlay`'s results, creation, the sheet, any command, any table, any permission.

## Testing Decisions

A good test checks what a GM sees or what the reader returns, never how it is built. Each test's purpose is written first as a plain sentence. Invented packs only (hard rule 2).

Seams approved at sitting B (2026-12-08). No new seam.
- **Seam 1, the app's rules without a screen** (the reader). Prior art: `src/app/kindredLift.test.ts` (a setting and a supplement read through `settingInPlay`, once `settingFrom`, with the cross-pack key), `src/modules/library/optionGate.test.ts` (`fieldsAddedBy`, the nearest kind of question). Cases: a switch on and off; `optionalAbilities` behind `whenOption`; `byOption` abilities; a key naming two choices; a cross-pack key from a supplement; a rule of three choices; two choices giving different abilities (two lines) and the same abilities (one line); an ability the kindred already has (not given); an own ability behind its own `option` (given by that rule); a given ability whose own `option` is off (not on the line); kindreds in alphabetical order; limits and score changes only (no line); a kindred not allowed by its pick list (left out; back when allowed); the words of each opening; the semicolon and colon; the 140-character cut and N, with page 73's row 4 as the case; the gain and lose lists for a plan that moves an add-on.
- **Seam 2, rendered screens.** Prior art: `src/ui/ruleRows.test.tsx` (the row), `src/app/rulesCopySetup.test.tsx` (set-up step 3), `src/app/smoke.test.tsx` near line 3940 (the "Change Slow healing?" pop-up). Cases: the line under the source line on each of the three places; no line when nothing is given; "and N more ›" opens the pop-up with each kindred and ability; ✕ closes it and nothing is written; the "Change <rule>?" pop-up's gain and lose paragraph; a row "Decided above" whose pack's own choice gives ("Also gives").
- **Seam 3, the real-browser layout suite** against page 73: 1180 × 820, the PC and 375, light and dark. Prior art: `tests/layout/ruleSwitch.spec.ts` (the Rules tab and set-up step 3). The line wraps inside the row; "and N more ›" is 44 px tall; the pop-up fits the screen with the page scrolled; on a phone, the sheet from the foot, opened from set-up step 3's sheet too. Playwright at most `--workers=2`.

## Out of Scope

- A new pop-up for a rule that does not ask first; any change to the toast (ka-8).
- The preset preview's words (ka-8 names only the "Change <rule>?" pop-up).
- Lifted class or level limits and score changes on the line (ka-2).
- Abilities a patch adds (only `optionalAbilities` and `byOption` count, ka-2).
- The critique's C4 to C6 (ka-9). C4 is looked at again on the built screen at sitting C.
- Any change to the pack format, the pack checker, creation or the sheet.
- Any migration, database or Home One run.

## Further Notes

**B1, ruled at sitting B (Francis, 2026-12-08, as proposed).** The pop-up's title for a line whose choice is not current. ka-7 rules "<rule> also gives", drawn for a current choice (73-A2). For "Turning it on also gives" or "Choosing Open also gives", that title says the rule gives it now, which is not true. Ruled: the title takes the line's opening, "Old pacts: choosing Open also gives" and "Hill blood: turning it on also gives"; the current choice's stays "<rule> also gives".

**Spec choices** (09-new): the 140-character cut, and the "or" line for several choices that give the same. Both draw what page 73 shows; neither changes an approved frame.

**Docs to update in the tickets** (rulings, "Docs to update"): 06, Components, the rule row's row (its new line and the pop-up; the Code column); 06, Words (the line's openings); 05, the campaign rules (the line and the pop-up's paragraph). 10 holds nothing open for this.
