---
status: built, merged 2026-12-04 (PR #459). Written by the designer from Francis's `/to-spec` of 2026-12-01 (loop 7b, all five specs at once; no interview, seams as ruled that day). The test seam, as Francis named it on 2026-12-01: seam 3 (unit tests for the screens, and the real-browser layout suite against page 57 and loop 7 spec C's switch state, Playwright at most `--workers=2`)
loop: 7b, spec C of five (lb-9): A `docs/specs/setting-format.md`; B `docs/specs/adventure-format.md`; C the setting's switches; D `docs/specs/update-at-scale.md`; E `docs/specs/place-words.md`
rulings: docs/design/rulings/loop7b-setting-and-adventure-packs-2026-11-30.md (lb-2, lb-3, lb-11, lb-12, lb-13, lb-14, lb-15, lb-16, lb-25). Loop 7's switches (`docs/specs/supplement-switches.md`: sp-2, sp-10, sp-14, sp-15, C-1 A, C-2 A, C-3), the Optional rules list as built (lr-6, lr-7, tf-1 to tf-5, rc-fold, A1, bq3-13, ex-7, fl-1), the Switch (ds-1c, tg-1)
intents: docs/intents/2026-11-30-setting-and-adventure-packs.md (accepted 2026-11-30)
mockups: december/57-the-settings-switches.html, frames 57-1 to 57-5 (approved 2026-11-30, Francis: "Yes"). Page 56 (approved 2026-11-30) stays the supplement's. For pick lists and adventures in a setting's chapters: december/62-design-sitting-4-december.html, frames 62-1 and 62-3 (tablet; approved 2026-12-04, Francis: "A", approved as drawn), read with the section "Ruled at the design sitting of 4 December 2026"
order: after loop 7 spec C (`supplement-switches`) and 7b-A (`setting-format`) merge to `main`: it extends C's source group and allowed state, and reads A's `startsOn` and its core-and-toolkit split
estimate: 6 / 8 / 12 builder turns, low / likely / high, before review rounds (sitting A's "3 to 5 tickets"; 4 expected)
---

# Spec: the setting's switches

Loop 7b of the build loop, spec C. It puts a setting's rules on the GM's two screens (the Rules tab and set-up step 3, sp-2) the way the book has them: in its chapters, each core rule a row saying "Always on", each optional rule under the core rule it changes, a pick-one as segments, the Core GM Toolkit on from the start with its own switch, and a follow-up choice shown only once its parent is on. Page 57 draws it. Every example is invented.

## Problem Statement

**A setting's rules read as a heap.** A setting has core rules (always on), core rule options (pick one way), optional rules (on or off by themselves) and a Core GM Toolkit (monsters, treasure and tables, on unless the GM says no). Loop 7 shapes a supplement's three kinds; a setting's list would come out as kind folds, its core rules nowhere, its toolkit off when attached, its forty-odd choices in one long run.

**The GM cannot read the book's shape.** Optional rules change a core rule; the GM cannot see which, or find the core rule they change in its chapter.

**A follow-up choice clutters the list.** A choice that matters only while another is on shows (or hides) with no word of why.

**A two-way choice looks like on and off.** "Light or Detailed" carrying is two named ways, neither of them "off".

## Solution

**Chapters first** (lb-13, 57-1, 57-3). Under the setting's head ("The setting. 41 choices, 6 on."), one fold per chapter of the book, in the book's order, two levels at most (a chapter, then a core rule heading several optional rules). Each chapter's line counts its choices and how many are on ("9 choices, 3 on"); it says "GM toolkit off" only when its toolkit is off (lb-25, C5). On set-up every chapter but the first starts folded.

**Core rules** (lb-11, 57-1, 57-4). On the Rules tab each core rule is a row in its chapter, in the book's order: its ⓘ, its name, "Core rule" (with what it holds where it holds something: "Core rule. 10 kindreds"), and "Always on" in words where a switch would be. No control, never a disabled switch. On set-up core rules are not listed; the guide line says where to read them.

**Optional rules** (lb-2, lb-25). A Switch beside its ⓘ (the bare variant). It sits under the core rule it changes, saying "Changes <core rule>"; with nothing to say, it has no second line (C7). Several under one core rule fold under it (57-1, "Other fight matters").

**Pick one** (lb-16, 57-1, 57-3). "Pick one", as segments on a tablet and the ▾ button on a phone (tf-3), two ways or more. The Switch is only for on or off.

**The Core GM Toolkit** (lb-3, lb-12, lb-14, lb-25). A row in its chapter: its ⓘ ("Off, these are offered nowhere; the core rule stays."), its name, what it holds ("GM toolkit, on from the start. 2 articles, 6 tables"), and the bare Switch, on from the start. Off, its entries are offered nowhere (sp-12) and the core rule stays whole.

**Follow-ups** (lb-15, 57-2). A follow-up is not shown while its parent is off; the parent's line says "1 more choice when on". Switched on, it appears under the parent at the same indent, its line "Follows <parent>".

**A setting with no choices** (57-4). "The setting. No choices." and one line: "This setting has no optional rules. Its 38 core rules are always on, and its GM toolkit is on.", then the toolkit's row.

## User Stories

1. As a GM, I want a setting's rules in the book's chapters, so that I find a rule where the book has it (lb-13).
2. As a GM, I want each chapter's line to count its choices and how many are on, so that I know where my changes are without opening it.
3. As a GM, I want a chapter's line to say "GM toolkit off" only when it is off, so that the line stays short on a phone (C5).
4. As a GM at set-up, I want every chapter but the first folded, so that forty choices do not fill the step.
5. As a GM at set-up, I want the setting's head to say how many choices are on "as the book suggests", so that I know Next is safe without opening every chapter (C8).
6. As a GM on the Rules tab, I want each core rule as a row in its chapter, in the book's order, so that the chapter reads like the book (lb-11).
7. As a GM, I want a core rule to say "Always on" in words, with no control, so that I never try to switch it and never see a greyed switch.
8. As a GM, I want a core rule's ⓘ to tell me what it is, so that I can read the base rule where its options are.
9. As a GM, I want a core rule that holds things to say so ("Core rule. 10 kindreds"), so that I know what it brings.
10. As a GM at set-up, I want core rules left out and the guide line to say where to read them, so that the step holds only what I choose.
11. As a GM, I want an optional rule to sit under the core rule it changes and say "Changes <core rule>", so that I see what it alters.
12. As a GM, I want an optional rule with nothing to add to have no second line, so that the list is not the pack's words repeated (C7).
13. As a GM, I want a core rule with several optional rules to be a fold of them, so that a long chapter stays short.
14. As a GM, I want every on/off rule to be the Switch beside its ⓘ, so that the setting reads like the supplement and the rest of the app (sp-14).
15. As a GM, I want a pick-one of two named ways as segments, so that neither way reads as "off" (lb-16).
16. As a GM on a phone, I want a pick-one as the ▾ button under its words, so that its target is 44 px and nothing wraps (tf-3).
17. As a GM, I want the Core GM Toolkit on from the start, so that the setting plays whole as soon as I attach it (lb-3).
18. As a GM, I want the toolkit's row to say what it holds and its ⓘ to say what off does, so that I switch it knowingly (C6).
19. As a GM, I want the toolkit switched off to take its entries out of every offer while its core rule stays, so that I can run with my own tables (lb-14).
20. As a GM, I want switching the toolkit off when a character uses one of its things to name them in the toast with Undo, as for a supplement, so that I notice (sp-15).
21. As a GM, I want a follow-up hidden while its parent is off, with the parent saying "1 more choice when on", so that I know there is more without seeing it (lb-15).
22. As a GM, I want a follow-up shown under its parent at the same indent once the parent is on, saying "Follows <parent>", so that the list keeps one indent.
23. As a GM, I want a follow-up I had switched on to stay stored when its parent goes off, and come back when the parent is on, so that nothing I chose is lost.
24. As a GM, I want a chapter's count to include its follow-ups, shown or not, so that the count does not jump when I switch a parent.
25. As a GM, I want a rule the app cannot play to keep its Switch and "Run by hand ›", so that I can still say my table plays it (C9).
26. As a GM, I want a setting with no optional rules to say so in one line and still show its toolkit, so that an empty list is never a blank.
27. As a GM, I want a long rule name to wrap and counts up to 999 to fit, so that nothing is cut at 375 px.
28. As a GM, I want a supplement's group to look as page 56 drew it, unchanged, so that the two kinds of pack keep their own shapes.
29. As a GM, I want every switch to save at once, with Undo and today's error toast, and to queue offline as the Rules tab does, so that the screen never lies.
30. As a GM using a screen reader, I want "Always on" read with its rule's name, and a bare Switch read with its row's name, so that I hear what each row is.
31. As anyone, I want no state carried by colour alone (a knob that moves with a cross or a tick, a chosen segment with ✓, "Always on" in words), so that greyscale reads (57-5).
32. As a player, I want creation and every offer to follow the setting's choices and its toolkit's switch, so that I only see what the table plays.

## Implementation Decisions

**The setting's rows, as data (C1; logic, the first ticket).**
- A pure function, `settingChapters`, turns a setting pack's parts, groups and options (7b-A's reading of them) and the campaign's choices into the screens' tree: chapters (top groups, in the pack's order), and in each the rows in the book's order: core rules, optional rules, pick-ones, second-level folds, toolkit parts, follow-ups. Each row carries what the screen says: its kind, its line ("Changes …", "Follows …", "1 more choice when on", "Core rule. 10 kindreds", the toolkit's holdings), its state. Both screens use it; set-up drops the core rules.
- How a core rule is known (a `rules` part in a setting pack, lb-2) and how an optional rule names the core rule it changes are 7b-A's format; `settingChapters` reads them through 7b-A's functions and never re-derives them. If 7b-A's spec reads either differently from this spec's words, 7b-A wins and ⚑ C-1 follows.
- How the rows of one chapter are ordered when the pack lists parts, groups and options in separate lists: ⚑ C-2.
- **One shared rule, one function:** the counting words. `choiceCounts` gives a chapter's or the setting's "N choices, M on" (follow-ups counted, shown or not; a toolkit part not a choice; how a pick-one counts toward "on": ⚑ C-3) and the toolkit-off suffix. The setting's head, each chapter line, set-up's "as the book suggests" line and the no-choices line use it.
- **Follow-ups** use the built `requires` (`requiresOf`): a follow-up is any option whose `requires` names an option of the same chapter. It is hidden while its parent is off; its stored choice is kept (story 23), as the built gate keeps a choice it does not offer. The parent's "N more choices when on" counts them.

**The Core GM Toolkit on from the start (C1).**
- A toolkit part with `startsOn: true` (7b-A, lb-12) counts as allowed in a campaign until the campaign's stored state says it is off. It extends loop 7 spec C's allowed state (the pack link's option choices under reserved keys, C-1 A): the gate (`partOff`) reads a `startsOn` part with no stored value as allowed. No migration. Attaching a setting stores nothing new.
- Switching it off and on goes through `rules.setOptions` as every switch (GM only, logged, Undo); the GM's flag on a character using one of its things is loop 7 spec C's, unchanged.

**The screens (C2, C3; page 57).**
- Built from the Optional rules list's parts and loop 7 spec C's source group (`RuleSourceGroup`, `RuleRow`, `GroupToggle`, `RuleChoiceSheet`, `InfoButton`, the bare `Switch`, the manual link "Run by hand ›"), never rebuilt. A setting's source group with parts takes the chapters layout; a supplement keeps page 56's kind folds; a setting without parts reads as today.
- New, named in 06's inventory: the core rule row (a `RuleRow` variant with "Always on" words where the control sits, the row's target its ⓘ alone); the toolkit row on page 57 is the bare Switch beside an ⓘ, not page 56's whole-row allow Switch.
- The words are page 57's, exactly: "Always on", "Core rule", "Pick one", "Changes <core rule>", "Follows <parent>", "1 more choice when on" ("N more choices when on"), "GM toolkit, on from the start. <holdings>", "GM toolkit, switched off. <holdings>", "Off, these are offered nowhere; the core rule stays.", "The setting. N choices, M on.", "N choices, M on as the book suggests", "The setting. No choices.", the no-choices line, set-up's guide line (tablet and phone forms).
- Folding: on set-up, the first chapter open and the rest folded (`startOpen` on the first); on the Rules tab, as the built list folds.
- Two-way pick-one: segments on a tablet, ▾ on a phone, by tf-3's rule as built (C-3 of loop 7). No change to which options get the Switch (C-2 A).
- 57-3's "Run by hand ›": its 44 px target checked at 375 px in the layout suite (C9).

**No new command, no migration, no new permission case.**

**Docs, in the same pull request.** 06: Optional rules list (a setting's chapters, the core rule row, the toolkit row, follow-ups at one indent, two-way pick-one), the inventory's Code column. 05: Optional rules for a setting. 04: a toolkit part's `startsOn` in a campaign's allowed state.

**Scope checks for the builder** (stop and ask):
- Anything not drawn on page 57, or drawn differently; any change to page 56's supplement group.
- A core rule with any control.
- Reading "core" or "changes" in a way 7b-A's functions do not give.
- Anything the player sees.

## Testing Decisions

A good test checks what the GM sees and what a tap does: a row's words, a chapter's count, whether a follow-up shows, what creation offers once the toolkit is off. Never class names or internal state. Each test's purpose is written first as a plain sentence. Every setting, chapter and rule is invented ("Fen Rules", "Lantern Wardens may keep a second lantern lit").

**Seam 3: unit tests** (beside the parts; prior art: the rule rows' tests, Rules for this campaign's tests, loop 7 spec C's source-group tests).
- `settingChapters` on an invented setting: chapters in order, core rules in place with "Always on", an optional rule under its core rule saying "Changes …", a fold of several, a toolkit row on from the start; set-up's tree has no core rules.
- `choiceCounts`: follow-ups counted while hidden; the toolkit-off suffix only when off; 0 choices; 999.
- A follow-up hidden with its parent off ("1 more choice when on"), shown on ("Follows …"), its stored choice back when the parent returns.
- The toolkit switched off: its entries leave Add foe, Add item, the shop and creation; the core rule's entries stay; Undo brings them back.
- A supplement still draws page 56's kind folds.

**Seam 3: the real-browser layout suite** (`tests/layout/`; prior art: loop 7 spec C's set-up and Rules tab checks).
- At 1180 × 820 and 375: 57-1's open chapter, 57-2's follow-up off and on, 57-3's set-up step, 57-4's no-choices and twenty-rule chapter. Every target 44 px, 8 px apart, "Run by hand ›" at 375 included; nothing overflows with the 85-letter name and 999; light and dark.
- Gallery pictures expected to change are listed per ticket (Announced redraws). Playwright at most `--workers=2`.

## Out of Scope

- The setting's format: `startsOn`, the core-and-toolkit split, tags (7b-A).
- The adventure's format (7b-B), Update at scale (7b-D), the place words (7b-E).
- Page 56's supplement group (loop 7 spec C).
- A "Choices only" toggle (lb-11 ruled without it); a reading list of core rules (⚑ 2 B, not ruled).
- Playing the rules the app cannot play yet (the rulings' appendix).

## Further Notes

**Tickets (a guess, 4):** C1 `settingChapters`, `choiceCounts`, follow-ups and `startsOn` in the gate (logic); C2 the Rules tab: chapters, core rule rows, the toolkit row (57-1, 57-4, 57-5); C3 set-up step 3 and follow-ups on screen (57-2, 57-3); C4 06 and 05 (or folded into C2 and C3).

**For sitting B (⚑):**
- ⚑ C-1 · Matching 7b-A. This spec reads a core rule as a `rules` part of a setting pack (lb-2) and an optional rule's core rule as the part it names. If 7b-A's spec reads either another way, which wins? (Lean: 7b-A, the format's home; this spec's words follow at sitting B.)
- ⚑ C-2 · The book's order inside a chapter. Parts, groups and options are separate lists in a pack. **A** each core rule (in the `parts` order) followed by the options and second-level groups that name it, then anything naming no core rule in file order; **B** 7b-A gives a chapter an explicit order of its rows. (No lean: A needs no format; B is exact.)
- ⚑ C-3 · How a pick-one counts in "M on". Page 57 draws "1 choice, Light" for a chapter whose one choice is a pick-one, and counts pick-ones as choices. **A** a pick-one is a choice but never counts as "on"; a chapter whose only choices are pick-ones names the chosen way; **B** a pick-one counts as "on" when its way is not the book's first.

**Noticed:** page 57's own heading still says "not yet approved"; its index row and the rulings say approved 2026-11-30. A one-word fix for the next mockup commit, not this spec.

**The parts it relies on** (checked in the code, 1 Dec, main 14bd58fe):

| Part | Where it lives |
|---|---|
| `RuleSourceGroup`, `RuleRow`, `GroupToggle`, `RuleChoiceSheet` (`startOpen`), `segmentLabels`, the manual link ("Run by hand ›") | the UI's rule rows |
| The bare `Switch`, `InfoButton`, `WarningLine` | the UI's parts |
| Set-up step 3 (`SetupRulesStep`), the Rules tab (`RulesForCampaign`) | the app's campaign set-up steps; the Rules tab |
| Options, `requiresOf`, the option gate | the library module's options and option gate |
| Parts (`SupplementPart`, `partOff`), groups (`SupplementGroup`, `groupTree`, pick one) | the library module's supplement parts and groups |
| `rules.setOptions` (GM only, logged, Undo) | the library module's campaign packs |
| A supplement's source group with kind folds, the allowed state, the GM's flag | not found: loop 7 spec C builds them |
| `startsOn`, the core-and-toolkit split, the reading of a core rule and of the rule an option changes | not found: 7b-A builds them |
| `settingChapters`, `choiceCounts`, the core rule row | not found: new in this spec |

**Ruled at sitting B (Francis, 2026-12-01, "Go with your leans"):** C-1 7b-A (`setting-format`) wins where the two read a core rule differently; this spec's words follow. C-2 A (each core rule in the `parts` order, then the options and second-level groups that name it, then anything naming no core rule in file order). C-3 A (a pick-one is a choice, never counted as on; a chapter whose only choices are pick-ones names the chosen way).

## Ruled at the design sitting of 4 December 2026

`docs/design/rulings/design-sitting-2026-12-04.md` (ds4-1 to ds4-7, ds4-crit, ds4-words). Mockup: `december/62-design-sitting-4-december.html`, frames 62-1 and 62-3 (tablet), approved 2026-12-04 by Francis. Phone: 62-3, 62-4, 62-5's lean and 62-8 approved by Claude the same day; 62-2 is not (the rulings file says what fails), so the phone's Rules tab follows these lines and the built parts' own 8 px. Where a line here and an earlier line of this spec differ, this one holds.

**A pick list in a setting's chapters** (ds4-1, 62-1, 62-3).
- A pick list ("Allowed classes", "Allowed kindreds") is a row in the chapter of the core rule it limits, right under that rule, on the Rules tab and on set-up step 3.
- Its control is the built button, "9 of 12 allowed ▾", opening the built pick-list pop-up (page 56). Nothing new is built for it. On a phone the button is full width under the words.
- On the Rules tab its line says "Changes <core rule>", as an optional rule does. On set-up core rules are not listed, so it has no such line.
- **No line while everything is allowed** (finding 3): set-up does not say "All 12 are allowed until you say otherwise"; the button says it.
- **It has an ⓘ** (finding 2), as every row round it: "Off: nobody new can pick it. A character who has it keeps it, and you are told."
- It is not counted among a chapter's choices (it is never on or off). The chapter's line names it only when something is off: **"3 classes off"**, after the counts ("5 choices, 2 on; 3 classes off"); **on a phone "3 off"** (finding 4, ds4-words).
- A member off and in use says so on the row: the built Warning lines, "Reed-witch is off and used by 2 characters", as on a supplement's pick list.
- Nothing allowed stays possible, with no confirm (Undo over confirm): the row carries the Warning line **"No class is allowed: nobody can make a character."** (ds4-words; finding 5).
- A setting with no optional rules and a pick list: the pick list sits between the one line and the toolkit's row (62-4).

**A setting's own adventures** (ds4-2, 62-1, 62-3).
- One "Adventures" fold after the last chapter, with its count ("Adventures, 2, 1 allowed"), on the Rules tab and on set-up. Each adventure is a whole-row Switch, off until allowed, exactly as a supplement's (page 56, frame 56-3; 60-4).
- An allowed adventure's own rules sit under its row, **one indent in, not two** (finding 6), each saying "From <adventure>".
- On set-up the fold is last and nothing else says it is there (finding 7: as drawn).

**Which packs show in chapters** (ds4-3).
- Any pack split into chapters shows in chapters.
- Only the pack that needs no other pack is headed "The setting.". An add-on reads "Written for <setting>.", and its author adds nothing for that: the app tells an add-on by the pack it needs.
- ⚑ The designer reads "the pack it needs" as the pack's `requires` (the rulings file, Assumption 1). #459 as built tells a setting by its kind, its parts and no `meta.prefers`: the builder lists the difference in its `pr-text.md` if the brief said otherwise.

**A setting with no choices on set-up step 3** (ds4-4, 62-8). As built: the Rules tab's words, "The setting. No choices.", the one line, then its toolkit. "No choices" said twice stays (finding 11).

**The chosen way** (ds4-5, ds4-6, 62-5 row B). A pick-one's segments are 8 px apart, as built, never joined; the chosen one carries ✓ before its name. This holds on every screen that draws a rule row, not only in a setting's chapters: the build outside this spec is its own ticket (`docs/specs/design-sitting-2026-12-04-ticket-drafts.md`). Pages 56 and 57 draw the segments joined: the ruling wins over those pictures.

**The ▾ row on a phone** (ds4-7, 62-5's lean). The ▾ button full width under the words; the description and the page on one line.

**Scope checks for the builder,** added: a pick list or an adventure anywhere but the places above; any new control for a pick list; the pick-list pop-up changed; a confirm before the last class is switched off.

**Testing, added.** Unit: a pick list's row in its chapter under its core rule, on both screens; no line on set-up while all are allowed; "3 classes off" on a chapter's line and nothing while none is off; the nothing-allowed Warning line; the Adventures fold after the last chapter, an adventure off until allowed, its own rule at one indent; an add-on in chapters headed "Written for <setting>.". Layout, at 1180 × 820 and 375, light and dark: 62-1 and 62-3; at 375 the chapter line reads "3 off"; every target 44 px and 8 px from every other (two fold lines stacked excepted), which the phone drawing 62-2 does not show.
