---
status: written 2026-12-29 by Francis's `/to-spec`; waits for `/to-tickets` and sitting B. Nothing is built
loop: the rules a new campaign must pick (one small build; gap G-365)
rulings: docs/design/rulings/book-rules-2026-12-29.md (brl-1 to brl-6)
mockups: docs/design/mockups/december/107-pick-before-you-start.html (107-1 and 107-S1; tablet approved by Francis 2026-12-29, phone by Claude)
migrations: none
order: PB1 can start at any time. PB2 after #2525, and never beside #2493. PB3 after #2509 and #2510, and never beside #2493. PB4 after PB1
---

# Spec: the rules a new campaign must pick

**In plain words, for Francis:**
1. When you make a new campaign, the last step has a group "Pick before you start" at the top. For your setting it holds encumbrance, initiative ties and off-course travel. Nothing is picked.
2. Create campaign makes no campaign until all are picked. A tap before that says which ones are left.
3. **"Create campaign now"** (on steps 1 and 2) opens the last step when such a rule is left, and makes no campaign. You did not see this in the picture: it is Claude's reading (brl-4).
4. **After the start** you change these rules in Rules for this campaign, as today. "Reset to the books' defaults" leaves them as you picked them, because the book has no default for them. This too is Claude's reading (brl-5).
5. The campaigns you have now keep their choices. Nobody is asked again.
6. The pack gets a mark on these three rules, so it needs a new version. The app does not know the rules by name.

## Problem Statement

Some rules have two or three ways, and their book prefers none of them. The pack format has no word for this. The pack builder must write a `default`, or the app takes the first choice. In both cases the campaign starts with a choice that nobody made, and no screen says so (G-365).

The GM finds out in play, or never. On the set-up screen the three rules stand in folded chapters, so the GM can pass them without a look.

## Solution

| Row | What it brings | Sees it |
|---|---|---|
| PB1 | The mark `noDefault` on an option, one reader for it, one answer to "which rules are left to pick", and the pack checker's lines | nobody |
| PB2 | Step 3 of New campaign as page 107, and "Create campaign now" | the GM |
| PB3 | No screen calls a choice of such a rule the book's default, and the reset leaves it | the GM |
| PB4 | Pack work: `fae-woodland-complete` marks its three options | the GM, after the import |

## User Stories

1. As a GM, I want a new campaign to ask me for the rules on which the book is open, so that my table's way is my own choice.
2. As a GM, I want these rules together at the top, so that I do not search the folded chapters.
3. As a GM, I want nothing picked at the start, so that I see at once that a choice is mine.
4. As a GM, I want the ⓘ to tell me what each way means, so that I can choose with the book's words.
5. As a GM, I want to see how many rules are left, so that I know why I cannot start.
6. As a GM, I want a tap on Create campaign to name the rules that are left, so that I can find them.
7. As a GM, I want to change a pick before I start, so that a wrong tap costs nothing.
8. As a GM, I want the red edge to go when all are picked, so that the page is calm again.
9. As a GM, I want "Create campaign now" to take me to these rules, so that a short way never picks for me.
10. As a GM, I want Reset to clear these picks too, with Undo, so that I can start the step again.
11. As a GM, I want my picks to stay when I go back a step and come again, so that I do not pick twice.
12. As a GM who takes a pack out on step 2, I want its rules to stop being asked, so that I pick only what counts.
13. As a GM with two books that both have a rule for one topic, I want one place to pick it, so that I am not asked twice.
14. As a GM whose book has a default for every rule, I want the step to look as it does without this change, so that nothing new is in my way.
15. As a GM who imports a pack on step 2, I want its open rules asked in the same way, so that both ways in are alike.
16. As a GM in play, I want these rules in their chapters in Rules for this campaign, so that I can change my mind there.
17. As a GM in play, I want the reset to the books' defaults to leave these rules, so that the app does not choose where the book does not.
18. As a GM in play, I want no "changed" word on these rules, so that my pick does not look like a departure from the book.
19. As a GM with a campaign from before, I want my choices kept, so that an update asks me nothing.
20. As a GM who reads by ear, I want to hear that nothing is picked in a row, and why Create campaign did not go on, so that I can use the step without sight.
21. As a GM on a phone, I want the three rows and the buttons to fit 375 px, so that I can start a campaign from my phone.
22. As a player, I want no change, so that this stays the GM's matter.
23. As a pack builder, I want one mark for "the book prefers none", so that I do not write a default that the book does not give.
24. As a pack builder, I want the checker to say when the mark is written wrongly, so that a typing fault does not put the silent choice back.
25. As a builder, I want one function that says what is left to pick, so that the screen, the hint, the pop-up and the short way agree.

## Implementation Decisions

**What the packs in use hold today** (read 2026-12-29 in the newest pack files; the list by pack and id is in the private notes). The app must read these shapes:
- an option with a `default` and three choices, each with `short`, and a `ruleKey` that a second pack in use also has;
- an option with a `default`, two choices of which one has no `short` (its name is short enough), `manual: true`, and a `ruleKey` that a second pack also has;
- an option with a `default`, two choices with `short`, `manual: true`, and no `ruleKey`.

No pack in use has a mark for "no choice preferred", and none of these three has `requires` or `presets`.

**PB1, the mark and its reader**
- An option may carry **`noDefault: true`**: the book prefers no choice, and a new campaign must pick one. Only the value `true` counts. Invented example: `{ "id": "ferry-order", "name": "Who boards first", "ruleKey": "boarding", "manual": true, "noDefault": true, "default": "elders", "choices": [ { "id": "elders", "name": "The elders board first", "short": "Elders first" }, { "id": "lots", "name": "Draw lots" } ] }`.
- The option **keeps its `default`**. It is no longer the book's word. It is what every other reader falls back on where no choice is stored: an older app, a campaign from before, a pack added to a running campaign. So no reader of a choice in play changes.
- `readOptions` (`src/modules/library/options.ts`) gives the mark on the rule it returns.
- **The starting choices of a new campaign** leave out every marked option. The three places in `NewCampaign.tsx` that set or reset the choices take them: a pack picked, a pack imported, and the reset. `defaultChoices` stays as it is for `attachPack`, `rulesSetsInForce` and `SettingRules.tsx`.
- **"Picked" means that a choice is stored** (`madeChoice`), never what `choiceOf` gives: that falls back to `default`. Today `changesWith` (`ruleGroups.ts`) compares with `choiceOf`, so a first pick that equals the `default` would store nothing and the row would stay not picked. Such a pick must be stored. The row, and the tick on a shared topic's card, are drawn from the stored choice too.
- **One function in the library module says which rules are left to pick**, from the picked packs, the choices made and the GM's picks for shared topics. It gives the rules in the order of the picked packs, and in each pack's own order. A rule is left when it is marked, is on offer, and has no choice made:
  - An add-on that is not on offer (`requires`) is not asked.
  - **A topic that two picked packs share** (`ruleKey`) has its card at the top today, and the card is the one place to pick it. The rule is then not in the group. The topic is left to pick only while the pack that wins it has the mark and no choice is stored. The card then shows no tick, and the other pack's row says "Decided above: nothing picked yet" (the words of `decidedAbove` for a choice that is not met, #2100). The hint and the pop-up name the topic as the card does.
- **The checker** (`npm run pack:check`) notes a `noDefault` that is not `true` or `false`, and a marked option with no `default`, with fewer than two choices, or with `extends`. It lists the marked options, as it lists those run by hand.
- `docs/07-content-packs.md` (options) gets the field. The pack creation skill gets it in the role file for mechanics, in the reviewer's list and in the list of `SKILL.md`, all three together.

**PB2, step 3 of New campaign**
- As 107-1: the heading "Pick before you start", and one raised tile with a row for each marked rule on offer that no shared topic decides: its name with the ⓘ after it, "The app cannot play it yet. Run by hand ›" where the option has `manual`, and the row of choices with none picked. The group stands above App. A rule stays in the group after it is picked; it does not jump to its chapter.
- These rules are not in their chapters on this step, and the chapters' counts leave them out.
- The tile has the red edge and the glow (std-28) until none is left. With none marked, there is no group.
- The line above the buttons says "3 still to pick" while any is left. With none left it says what it says today. A pick of a marked rule does not count as a rule changed.
- **Create campaign** stays in the main color and can be tapped (hard rule 10). With a rule left it makes no campaign: the pop-up from the button has the title "Pick 2 more rules" ("Pick one more rule") and names them (107-S1).
- **"Create campaign now"** on steps 1 and 2, with a rule left, opens step 3 (brl-4). With none left it works as today. The sentence behind its ⓘ says so too.
- **Reset to the books' defaults** also clears these picks; Undo puts them back. When only these picks were made, the reset has something to do: today's test for "already at the books' defaults" would refuse it.
- Nothing is sent to the database before all are picked. Then the choices go with the pack, as today.
- The words of Help me choose no longer say that every switch starts at the book's default. Nor does the line under the title for a book without chapters ("with its own default on"), when it has a marked rule. The new words are shown to Francis with the built pictures.
- A pack whose marked rule sets how load is counted keeps the app's own Encumbrance row away, as such a pack does today, also while nothing is picked.
- The rows are the shared `RuleRow` and row of choices. A rule with more than three choices, or with long names, takes that part's own form.

**PB3, after the start.** For a marked option:

| Where the default is read or said today | Then |
|---|---|
| The ⓘ and the list of choices of a rule, "the book's default" (`src/ui/ruleRows.tsx`, `RuleRow` and `RuleChoiceSheet`) | the words are not there |
| "changed (the book: …)" on a row (`RuleRow`) and "N changed" on a group (`changedFirst`, `countLine` in `ruleGroups.ts`; `supplementList.ts`) | never counts as changed |
| "as the book suggests" beside a setting's name on set-up (`settingChapters.ts`) | a marked rule neither keeps nor removes the words |
| Reset to the books' defaults in Rules for this campaign, and its question (`RulesForCampaign.tsx`) | the rule stays as picked and is not named |
| Copy the set-up: "Optional rules changed from the book" and "as the book has them" (`setupText.ts`) | the rule stands with its choice in the list of rules, but not as changed from the book. The words are the builder's, shown to Francis with the pictures |
| "changed from default" and "Optional rules, N changed" in a pack's rules under Setting rules (`SettingRulesPack.tsx`) | the words are not there, and the rule is not counted |
| "default" on a choice, Use all defaults and its question, "All defaults" and "N choices changed from the defaults" when a pack is added to a running campaign (`OptionalRules.tsx`) | no choice is marked "default", Use all defaults leaves the rule and does not name it, and it is not counted |

**PB4, pack work** (the Pack Creator, on the PC): `noDefault: true` on the three options of `fae-woodland-complete`, a new version, the checks, the review. No word of the book changes. The import is Francis's to order. The older packs of the same setting stay as they are.

- **No migration.** The mark travels in the option's own data, and the choices are stored as today. The pack and the app can go live in either order: an app without PB1 does not read the mark.

## What goes

Copied from the ruling file (step 3 of New campaign).

| On the screen of today | Then | Francis |
|---|---|---|
| The starting choice of the three rules | goes | brl-1, brl-2 |
| The words "the book's default" for the three, in the ⓘ and in the list of choices | goes | brl-2; named beside the picture |
| The three rules in their folded chapters | moves to the group at the top, on this step only | brl-2; named beside the picture |
| The line "No rules changed", beside Reset | moves to above the buttons; it says how many are left while any is left | brl-2; seen in the picture |
| Reset to the books' defaults, Back, Create campaign | moves: three equal buttons in one row; under each other on a phone | brl-2; seen in the picture |
| The chapters' counts | stay, less the rules that moved | brl-2; seen in the picture |
| The words of Help me choose | stay, but for the sentence that every switch starts at the book's default: it is wrong for the three | Claude; Francis sees the new words with the built pictures |
| "The app cannot play it yet. Run by hand ›" | stays | |
| App, the book's chapters and all their other rules | stays | |
| The sheet layout offer | goes: the campaign takes its packs' fields by itself | Francis, 30 Dec 2026, 03:06 UTC (#2572) |

## Testing Decisions

A good test gives a pack and asks what the GM sees or what is stored. It does not ask which helper ran. Its purpose is written first, as a plain sentence. The packs in tests are invented.

- **Seam 1, the library module:** the function that says what is left to pick, in one table. Marked and not marked; the mark with a value other than `true`; picked and not picked; an add-on on offer and not; two packs that share a topic, with each of them winning; a stored choice that equals the `default`, and one stored under an option's old id; the order of the rules. Prior art: the tests of `ruleGroups.ts` and `options.ts`.
- **Seam 2, New campaign as the GM uses it:** the whole screen on the stand-in database, from the name to the stored choices. Create with rules left makes no campaign and names them; with all picked it stores the picks, also a pick that equals the `default`; "Create campaign now" on step 1 (after Back, with a pack picked) and on step 2, with and without a rule left; back and forward; Reset and Undo; a pack taken out; a pack with no mark gives the step as before. Prior art: `src/app/campaignSetup.test.tsx`, `optionManual.test.tsx`.
- **Seam 3, Rules for this campaign:** the reset leaves a marked rule, and each line of the PB3 table is read on its screen. Prior art: `settingGroup.test.tsx`.
- **The checker:** a fixture for each note. Prior art: `scripts/pack-manual.test.mjs`.
- **Layout and pictures:** 1180 and 375 px, light and dark, Larger text; long names; one marked rule and many; the pop-up; the built pictures beside 107-1 and 107-S1, with a check record.

## Out of Scope

- The app playing initiative ties or off-course travel. They stay run by hand.
- **The app's own setting "Getting lost"** (Secret or Open, `src/app/appRules.tsx`). It goes on deciding what the app shows. The pack's off-course rule stays the GM's note, so the two can differ. The wilderness design joins them.
- A pack added to a running campaign: the GM is not made to pick there, and the rule starts at the option's `default`, as today. Only the words change (PB3).
- A mark for `classic-advanced` or any other pack: their defaults stay.
- A field for the mark in the homebrew editor.
- The other gaps of the sitting (brl-6).

## Further Notes

- **Files shared with other work:** `SetupRulesStep.tsx`, `NewCampaign.tsx` and `CampaignSetupSteps.tsx` with #2525 and #2493; `ruleRows.tsx`, `settingGroup.tsx` and `RulesForCampaign.tsx` with #2509 and #2493; `setupText.ts` with nobody known; `OptionalRules.tsx` and `SettingRulesPack.tsx` with #2510, which is built and not merged. `print-sheets` (PR 2088, waiting) changes `NewCampaign.tsx` too.
- **Fragile:** page 107 was drawn with a style laid over the app of today. #2525 builds that look first; where its spaces differ a little, #2525's shared parts win.
- **Not drawn:** a topic that two packs share, with nothing picked. The card with no tick is built (#2100); its picture goes to Francis with the built pictures.
- **Not tried:** no real pack was run through the drawing. The three options were read in the pack file.
