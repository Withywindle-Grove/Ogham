---
status: built, merged 2026-12-03 (PR #400). Ruled at sitting B, 2026-11-30 ("yes"); tickets #302–#313 (A), #314–#321 (B), #322–#329 (C). Written by the designer from Francis's `/to-spec` of 2026-11-30. The test seam approved by Francis, 2026-11-30 ("yes"): seam 3 (unit tests for the screens, and the real-browser layout suite, Playwright at most `--workers=2`)
loop: 7, spec C of three (sp-19): A `docs/specs/supplement-format.md`; B `docs/specs/supplement-import.md`; C the GM's switches
rulings: docs/design/rulings/loop7-supplement-packs-2026-11-30.md (sp-1 to sp-5, sp-10 to sp-15, sp-22, sp-23; ⚑ 4 A, ⚑ 5 A, ⚑ 6 A, ⚑ 7 A). The Optional rules list as built (lr-6, lr-7, tf-1 to tf-5, rc-fold, A1, A8, ex-7), the Switch (ds-1c, tg-1), toasts (tr-1, tr-2), pt-13 (a switched-off patron hidden from the player, kept)
intents: docs/intents/2026-11-30-supplement-packs.md (accepted 2026-11-30)
mockups: december/56-a-supplement-in-a-campaign.html, frames 56-1, 56-2, 56-3, 56-4, 56-6 and 56-7 (approved 2026-11-30 with sp-22 and sp-23; 56-5 is spec B's). sp-22's token is not drawn: measured and applied here
order: after spec A merges to `main` (it reads A's parts and groups). Side by side with spec B; B's reader ticket lands first, then C rebases on it. Loop 8 does not wait for C
estimate: 8 / 11 / 16 builder turns, low / likely / high, before review rounds (sitting A's "5 to 7 tickets"; 6 expected)
---

# Spec: supplement packs, the GM's switches

Loop 7 of the build loop, spec C. It puts a supplement's three kinds on the GM's screens, in both places (sp-2): the campaign's Rules tab and set-up step 3. Optional rules grouped by topic, with pick-one rows and pick lists; a GM toolkit and Adventures, one allow Switch per article; an adventure's own rules under it; and a flag when a character uses something the GM has switched off. It also brings the Switch to every two-state choice of the built Optional rules list (sp-14), raises the dark pop-up's control edge to 3:1 (sp-22), and gives a group of pick-list buttons one width (sp-23). Every example is invented.

## Problem Statement

**A supplement reads as one long list.** The GM attaching the zine sees its options in one folded group: rules, toolkit articles and modules mixed, a list of sixteen kin-classes as sixteen rows or one switch, and no way to tell what an article holds before turning it on.

**A toolkit article cannot be left out.** Its creatures and things are in the campaign as soon as the pack is attached, unless the Pack Creator invented an option for them.

**Switching something off hides a problem.** A GM who switches off a kindred two characters use gets no word; the characters keep it, and nothing reminds anyone.

**Two-state rules look like three-way choices.** The built list draws an on/off rule as two segments, not the Switch the rest of the app uses.

**A dark pop-up's control edge is too faint.** A secondary button's edge on a dark pop-up measures 2.97:1, under the 3:1 a control edge needs.

## Solution

**The supplement's group** (56-1, 56-3, 56-6). Under its name, one line of what it holds ("31 rules, 30 toolkit, 6 adventures, none on") and "Written for <setting>" (on another setting, "Written for <setting>; some rules may not fit."). Three kind folds: Optional rules, GM toolkit, Adventures. On set-up they start open; one indent at most. A kind with three topics or more shows them as folds, two or fewer as plain headings. The timing ("Can change any time", "Until the campaign starts") is said once, on the topic's line; a row that differs says its own.

**Rules** (sp-10, sp-13, sp-14). Every on/off rule is a Switch (the bare one, beside its ⓘ). A pick-one rule is one row, "Pick one." before its source, its first choice the setting's name, as segments when they fit, else the ▾ button (tf-3). Everything starts off (sp-3).

**Pick lists** (sp-11, sp-23; 56-2). New classes, new kindreds and kin-classes are each one row, "0 of 16 allowed ▾". It opens the choices' pop-up in its pick-many variant: "3 of 16 allowed" at its head with "Allow all 16" and "Allow none", a Switch row per entry, two columns in the Wide pop-up on a tablet, one in the sheet on a phone. A switch saves at once; closing shows one toast, "Allowed 3 kin-classes." (both ways: "Allowed 3 kin-classes, removed 1.") with Undo. The pick buttons of one group share one width, the widest one's. Creation offers only allowed entries.

**GM toolkit and Adventures** (sp-12, sp-4, sp-13; 56-3). One row per article, the whole row a Switch, saying what it holds ("Reed Zine 2. 8 creatures, 1 table"). Allowed articles always show; the rest fold, "28 more, none allowed". An adventure allowed has all its content on, its own rules listed under it, each a Switch on by default saying "From <adventure>". Not allowed, an article's things are offered nowhere and stay readable in the library, "Not in this campaign".

**The GM's flag** (sp-5, sp-15; 56-3, 56-4). Switching off something a character uses is a toast with Undo, "Switched off Ash-kin. Wren and Pell use it." (three or more: "Wren, Pell and 3 more use it."), no confirm. The piece's own row says "Used by 2 characters"; a topic row "Ash-kin is off and used by 2 characters". On the GM's Characters list, the card gets a Warning line, its own 44 px row, "Uses Ash-kin, off in this campaign", opening a pop-up: "Ash-kin is off in this campaign", "Switched off on 2 December, in New kindreds. Wren keeps it on her sheet.", one button, "Turn Ash-kin back on" (Undo after). The same line tops the GM's view of the sheet. The player sees nothing new; pt-13 stands.

**The Switch app-wide, the token, the widths** (sp-14, sp-22, sp-23). The built Optional rules list's on/off rows become the Switch; segments stay for three choices or more. The dark `--control` (or a pop-up's own control edge) moves so a control edge is at least 3:1 on every dark surface it sits on, light mode untouched. A group of pick buttons is one column whose width is the widest label's.

## User Stories

1. As a GM attaching a supplement, I want its switches on set-up step 3, so that I choose what the table uses as I make the campaign (sp-2).
2. As a GM in play, I want the same switches on the Rules tab, so that I change them later in the same shape (sp-2).
3. As a GM, I want a supplement's rules, toolkit and adventures off when attached, so that nothing joins my campaign until I choose it (sp-3).
4. As a GM, I want the supplement's head to say what it holds and how much is on, so that I read it at a glance.
5. As a GM, I want "Written for <setting>", and a quiet warning when my setting is another, so that I know rules may not fit, with nothing blocked (sp-9).
6. As a GM, I want the three kinds as three folds, open on set-up, so that I see the shape before the details.
7. As a GM, I want rules of one topic together under one heading, at most one indent, so that I never fold three times to reach a switch.
8. As a GM, I want a topic's timing said once on its line, and a differing row to say its own, so that the list is not repeated words.
9. As a GM, I want every on/off rule to be a Switch, so that two-state choices look the same everywhere (sp-14).
10. As a GM, I want a pick-one rule to show the setting's own way by the setting's name, first, so that I know which choice is the book I already use (C10).
11. As a GM, I want a pick-one that rivals the setting's rule to show today's rule card, so that two packs offering one topic read as one choice (tf-1).
12. As a GM, I want a pick list's row to say "0 of 16 allowed ▾", so that I know how many are on without opening it.
13. As a GM, I want the pick list's pop-up to give a Switch per entry with its ⓘ, so that I read what a kin-class is before allowing it.
14. As a GM, I want Allow all and Allow none at the pop-up's head, so that a whole list costs one tap.
15. As a GM, I want each switch to save at once and one toast on closing, with Undo, so that a visit to the list is one change to undo (C4).
16. As a GM on a tablet, I want the pick list in two columns in the Wide pop-up, so that sixteen entries fit without scrolling far.
17. As a GM on a phone, I want the pick list in the sheet, one column, so that every row is 44 px and readable.
18. As a GM, I want the pick buttons in one group to be one width, so that they read as the same control (sp-23).
19. As a player, I want creation to offer only allowed classes and kindreds, so that I never pick what the table does not use.
20. As a player, I want nothing said when a list has nothing allowed, so that creation is not cluttered by what the GM left out.
21. As a GM, I want one allow Switch per toolkit article, saying what it holds, so that I take the zine's creatures without its herbs (sp-12).
22. As a GM, I want allowed articles always shown and the rest folded with a count, so that what I use is never hidden (C9).
23. As a GM, I want an article not allowed to stay readable in the library, marked "Not in this campaign", so that I can read before allowing.
24. As a GM, I want an article not allowed to be offered nowhere (Add foe, Add item, the shop, encounter tables, creation), so that it truly is out.
25. As a GM, I want an adventure allowed to have all its content on, its own rules included, so that a module plays as written (sp-4).
26. As a GM, I want an adventure's own rules under its row, each saying "From <adventure>", each its own Switch, so that I can drop one I dislike (sp-13).
27. As a GM, I want an adventure's rules to hide when the adventure is switched off, so that its rules go with it.
28. As a GM, I want a long adventure name to wrap, so that nothing is cut.
29. As a GM, I want switching off a piece in use to name who uses it in the toast, with Undo, so that I notice without a confirm (sp-15).
30. As a GM, I want the piece's own row to say "Used by 2 characters", so that I see it again in the list.
31. As a GM, I want a Warning line on each affected character's card, its own row, so that I am reminded before the next session.
32. As a GM, I want that line to open a pop-up saying what is off, since when, and where, with one button to turn it back on, so that fixing it is one tap.
33. As a GM, I want the same line at the top of my view of the character's sheet, so that I see it there too.
34. As a player, I want my sheet unchanged when the GM switches something off, so that I am not shown a problem I cannot fix (pt-13 stands).
35. As a GM, I want a character to keep the piece on their sheet when it is off, so that nothing is lost and turning it back on restores it.
36. As a GM, I want a switch that fails to save to go back with today's error toast, so that the screen never lies.
37. As a GM offline, I want switches to queue as the Rules tab's do today, with the offline line, so that I keep working.
38. As a GM, I want a supplement with no toolkit or no adventures to show no empty fold, and one without parts to read as today, so that nothing empty is drawn.
39. As a GM with the setting's built rules, I want their on/off rows to become Switches too, so that the whole list is one language (sp-14).
40. As a GM in dark mode, I want a pop-up's buttons edged at 3:1 or more, so that I see what I can tap (sp-22).
41. As a GM using a screen reader, I want a bare Switch read with its row's name, and a pick list's state read, so that I hear what I turn.
42. As anyone, I want colour never to carry a distinction alone (the knob moves and carries a cross or a tick; a warning has its sign and words), so that greyscale reads (56-7).

## Implementation Decisions

**The campaign's allowed state (C1; data and logic).**
- A campaign keeps, per attached pack, its allowed toolkit and adventure parts and its allowed pick-many entries. It keeps them inside the pack link's existing option choices, under reserved keys, so `rules.setOptions` saves them, logs them and undoes them as today, with no migration (C-1 A, ruled at sitting B).
- Spec A's part gate and pick-many gate read that state; with it, every reader behind the option gate (creation, Add foe, Add item, the shop, encounter tables, the hand-out) follows. The library marks an entry of an unallowed part "Not in this campaign".
- Attaching a supplement stores nothing for it: everything is off (sp-3). Allowing an adventure part turns its own options on in the same change (sp-4); switching it off leaves their choices stored, hidden.
- Who uses a piece: a function over the GM's characters of the campaign (stored ids for kindred, class, spell, background, patron, held item) gives, per switched-off piece, the characters using it. "Switched off on <date>, in <list>" reads the change's own logged event.

**The supplement's group on the list (C2; 56-1, 56-3, 56-6).**
- Built from the Optional rules list's parts (`RuleSourceGroup`, `RuleRow`, `GroupToggle`, `RuleKeyCard`, `InfoButton`), never rebuilt. A supplement's source group gains the head lines (holds, "Written for"), the kind folds and topic folds (open on set-up through `startOpen`), at most one indent.
- On/off rules use the bare Switch beside the ⓘ (tg-1); allow rows are the whole-row Switch (ds-1c). Pick-one uses `RuleRow`'s segments or ▾ button as built.
- The words are page 56's words table, exactly.

**The pick list (C3; 56-2).**
- A pick-many variant of the choices' pop-up (`RuleChoiceSheet`): head count, Allow all N, Allow none (plain buttons, 8 px apart), a Switch row per entry; the Wide pop-up on a tablet with two columns, the sheet on a phone.
- Each switch saves at once; closing gathers the visit's changes into one toast (tr-1's dress) whose Undo reverses them all.
- The pick buttons of one group share one width: one column, the widest label's (sp-23); on a phone, under their words. A new rule line in 06's Optional rules list row.

**The GM's flag (C4; 56-3, 56-4).**
- The switch-off toast names who (its words per 56's table). The row's "Used by N characters" and the topic row's warning use `WarningLine`.
- The GM's Characters list (`GmCampaign`) card gets the Warning line as its own 44 px row below a dotted rule; it opens a pop-up (440 px on a tablet, the sheet on a phone) whose one button turns the piece back on, Undo after.
- The GM's view of the sheet gets the same line at its top. The player's views are untouched; a switched-off patron stays hidden from the player (pt-13).

**The Switch app-wide (C5; sp-14).** The built Optional rules list's two-state rows draw the Switch instead of two segments. The two-state ones are those whose choices read as off and on (their ids or names yes/no, on/off); a two-choice option of two named ways keeps its segments, as do three choices or more (C-2 A, ruled at sitting B).

**The dark pop-up's control edge (C6; sp-22).** Measure `--control` against every dark surface it sits on (`--sheet`, `--popup`, the page, the Selected wash where it applies) and move one token so each is at least 3:1, light mode untouched; whether the dark `--control` lightens or a pop-up gets its own control-edge token is the builder's, by measurement, written in the pull request with the numbers. 06's tokens table follows. Every dark pop-up's pictures change (Announced redraws).

**No new command.** Switches go through `rules.setOptions` (GM only, logged, Undo as built). No new permission case and no migration (C-1 A).

**Docs, in the same pull requests.** 06: Optional rules list (the supplement's group, the allow row, the pick list variant of the choices' pop-up, one width for a group of pick buttons), the Character card's Warning line, the tokens table (sp-22), each Code column. 05: Optional rules grouped; a character using a switched-off piece. 04: a campaign's allowed parts and ids.

**Scope checks for the builder** (stop and ask):
- Anything not drawn on page 56, or drawn differently.
- A two-choice option whose choices do not plainly read as off and on (C-2 A): it keeps segments; ask before giving it a Switch.
- A token change that moves any light-mode value.
- Anything the player sees.

## Testing Decisions

A good test checks what the GM or a player sees and what a tap does: a row's words, a switch's state after a tap, a toast's words, what creation offers. It never checks class names or internal state. Each test's purpose is written first as a plain sentence. Every name is invented.

**Seam 3: unit tests for the screens** (beside the parts, prior art: the rule rows' and Rules-for-this-campaign tests, the toast host's).
- A supplement with parts draws the head, three kind folds, topics at one indent, timing once; one without parts draws as today.
- A pick list counts, Allow all and Allow none work, a visit's switches give one toast whose Undo reverses all; creation offers only allowed entries.
- An allow row off removes its things from Add foe, Add item and the shop; an adventure allowed turns its own rules on and lists them "From <adventure>".
- Switching off a piece in use: the toast names one, two and five characters as 56's words say; the card's line and the sheet's top line show for the GM only; the pop-up's button turns it back on.
- The built list's on/off rows render the Switch; three-choice rows keep segments.

**Seam 3: the real-browser layout suite** (`tests/layout/`; prior art: the campaign rules and set-up checks).
- At 1180 × 820 and 375: the set-up step's group, the pick list pop-up (two columns Wide on a tablet, the sheet on a phone), the Rules tab with an adventure on, the Characters list with the flag. Every target 44 px, 8 px apart; the pick buttons of a group one width; nothing overflows with long names and 999.
- In dark mode, a secondary button's edge on a pop-up measures at least 3:1.
- Gallery pictures expected to change are listed per ticket (Announced redraws). Playwright at most `--workers=2`.

## Out of Scope

- The format (spec A) and import and update (spec B), the Update preview included.
- Limiting an adventure's rules to its own places (waits for M8b, sp-13).
- What a toolkit part does beyond being allowed (the GM toolkit expansion; spec A's Out of Scope points to it).
- A player seeing the flag (⚑ 7 B, not ruled).
- The magic loop's rules (sp-6).

## Further Notes

**Pain-list items this spec closes:** none of the 36 directly; it builds the intent's switches (sp-1 to sp-5) on spec A's format. sp-14, sp-22 and sp-23 come from the page's approval.

**Tickets (a guess, 6):** C1 the campaign's allowed state and who uses a piece (logic); C2 the supplement's group on both places; C3 the pick list, its toast and one width; C4 the GM's flag; C5 the Switch for the built list's two-state rows; C6 the dark control edge token.

**Sitting B (2026-11-30):**
- C-1 · Where a campaign keeps its allowed parts and pick-many ids. Ruled at sitting B: A, in the pack link's option choices under reserved keys (no migration; saved, logged and undone by `rules.setOptions` as built) (driver, technical).
- C-2 · Which two-choice options become the Switch. Ruled at sitting B: A, those whose choices read as off and on (their ids or names yes/no, on/off); two named ways (such as two ways to count armour) keep segments ("a").
- C-3 · A pick-one whose three choices do not fit as segments on a phone shows the ▾ button (56-6's note); on a tablet, segments. Ruled at sitting B: tf-3's rule as built, no new rule (driver, technical).

**Sitting C (Francis, 2026-12-03, "as recommended", all 27 ⚑ of #400):** kept as built: a topic of mostly ask-first rules reads "Can change, asks first" (5); the ▾ button on a tablet for a pick-one whose first choice is the setting's full name (6); a pick list's row has no source line and no ⓘ (8); the toast words and member words not on page 56 (9, 13, 16, 22, 23, 26); the ⓘ after the member's name (10); the first two articles show and the rest fold (12); an adventure's own rules count as on by default (14); the "in use" toast is plain, not the Warning variant (15); who counts as using, archived left out and unsent drafts not counted (18); the pick-list pop-up width follows pw-1 (21); two pieces on one character are one Warning row each (25); a class naming another pack's pick-many group is not gated (20, with a pack-checker warning to follow). Follow-ups, after the merge (visible ones draw first): the App section's Yes/No rules as Switch (1); the old `OptionalRules` list as `RuleRow` (2); the "Run by hand" line at 375 px redrawn (3); an adventure allowed again brings back the GM's earlier choices, not all rules on (4); "Not in this campaign" drawn (11); a switched-off article in use stays out of the fold (17); at most two "in use" lines, then "and N more off and in use" (19); the pack checker's not-gated warning (20); the Warning line also on the full sheet of a sent-back or draft character (24); auto-review nits (27, technical).

**Later, 3 Dec, about 23:25 UTC (Francis; #527 and #530 merged):** the GM's list shows the allowed copy of an entry two packs hold as the one used (sp-8), kept as built though 60-5 does not draw it; a left-out entry's name stays as plain text inside another entry (#527). The card's Warning line for a character waiting for approval: yes, follow-up #537, drawing first (#530 ⚑ 1).

**The parts it relies on** (checked in the code, 30 Nov, main e0b5cd75):

| Part | Where it lives |
|---|---|
| `RuleSourceGroup`, `RuleRow`, `RuleKeyCard`, `GroupToggle`, `RuleChoiceSheet` (`startOpen`) | `src/ui/ruleRows.tsx` |
| `RulesForThisCampaign` | `src/ui/organisms.tsx` |
| Set-up step 3 (`SetupRulesStep`) | `src/app/CampaignSetupSteps.tsx` |
| The Rules tab (`RulesForCampaign`) | `src/app/RulesForCampaign.tsx` |
| `Switch` (bare variant), `WarningLine`, `WarningSign`, `InfoButton`, `ButtonRow` | `src/ui/parts.tsx` |
| The pop-up (`Dialog`, Wide variant) | `src/ui/Dialog.tsx` |
| Toasts with Undo | `src/ui/ToastHost.tsx` |
| `rules.setOptions` (GM only, logged) and the pack link's option choices | `src/modules/library/campaignPacks.ts`; logged in `public.logged_commands` |
| The option gate (`optionOff`, `entriesInPlay`) | `src/modules/library/optionGate.ts` |
| The GM's Characters list (`loadGmCharacters`) | `src/app/GmCampaign.tsx` |
| A switched-off patron hidden and kept (pt-9, pt-13) | `src/modules/characters/patrons.ts` |
| The tokens `--control`, `--popup`, `--sheet` | `src/ui/tokens.css` |
| Parts, groups, pick lists and the part gate | not found: spec A builds them |
| A pick-many variant of the choices' pop-up; "Used by N characters"; the card's Warning line row | not found: new in this spec (drawn on page 56) |
