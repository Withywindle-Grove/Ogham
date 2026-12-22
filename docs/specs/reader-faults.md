---
status: built, merged 2026-12-09 (PR #784). Written 2026-12-08 from Francis's "go" (the reader-faults loop, step 2; to-spec followed in a Projects thread, no interview). No design sitting: each issue was ruled before (S2-F1, S4-F1, M1, D2 on 4 December; lb-12 for #574) or is technical, and none changes how a screen looks (each issue says "none: data and logic only"). The test seams, agreed by Francis 2026-12-08 ("Yes, fast tests only"): seam 1 the app's rules without a screen, seam 2 rendered screens in Vitest; no layout run, no database test.
loop: the reader-faults loop (one spec: eight faults in how the app reads a pack, a setting's lists and the undo log)
rulings: Francis on the issues, 4 December 2026: S2-F1 and S4-F1 (#561), M1 (#562), D2 (#563); lb-12 and A-D1 (a setting's toolkit part marked `startsOn` is allowed until "off" is stored; `src/modules/library/campaignAllowed.ts`, header); pp-5, pp-7 and pp-22 (`docs/09-decisions-log.md`, 2026-12-05). This spec's own choices: docs/09-new/claude-project-thread-7uqt16.md
intents: the eight issues, #555, #560, #561, #562, #563, #573, #574, #711 (Ogham); no intent file
mockups: none: data and logic only, for every row. No picture changes. A row whose fix would change a screen's look stops and writes a scope check
order: after fixes loop 2 (PR 764) is merged to `main`. The undo rows (#711) also wait for `performance-store`, which changes `src/core/undo.ts` and fourteen of the callers. No migration in this loop; a row that finds it needs one stops and reports (Home One holds the performance loop's migrations)
---

# Spec: the reader faults

Eight faults wait in the issue list. Each one is a place where the app reads something and gets it wrong: a pack's words, a setting's list, a class's rows, or the undo log. None changes how a screen looks. Each fix makes a screen say or count the right thing.

Every example is invented: "Wren" a character, "Lantern Warden" a class whose prime is STR, "Fen Rules" a setting pack, "Bog bestiary" a toolkit part, "Bog lamp" gear that can be thrown, "Reed sling" a weapon, "the breakwater" a place.

## Problem Statement

**A renamed place loses its encounter chance** (#555). An obstacle's crossing (`through`) that names a place by its id before a rename finds no place. The move's Then line then leaves out that place's chance.

**A setting's own class can drop out of its own list** (#560). When two attached packs each have "Lantern Warden" and the GM switches the setting's copy off, the other pack's copy wins and the setting's copy leaves its list. The count reads "of 11" instead of "of 12". The pop-up cannot switch it back on. The chapter line undercounts. "No class is allowed" can show while a class is still pickable.

**The rule die replaces gear's own die** (#561, S4-F1). When the rules set gives every weapon one die, a thrown "Bog lamp" with its own combat row takes that die too. Francis ruled: "true weapons only". (The class weapon list already reads the category, pp-5.)

**A class row that stops the CON modifier is ignored** (#562, M1). From the level where a pack's row says `conModifierApplies: false`, the hit point caption and the hit point pop-up still name the CON modifier.

**A prime can be lowered** (#563, D2). A pack that names the scores a player may lower, and names a prime among them, lets a Lantern Warden lower STR. Francis ruled: "app bars primes".

**"6 Turns" starts no timer** (#573). A duration written with a capital letter starts no timer; "6 turns" does.

**A new part arrives switched off** (#574). After an Update adds "Bog bestiary", marked `startsOn`, the Rules tab shows it as not allowed in a campaign already using the pack.

**A toast's Undo can undo the wrong row** (#711). Two look-ups (`latestChange`, `undoLatest`) find the newest change of a kind in the campaign, with no target. Where two rows on one screen can each make that change, Undo on one may reverse the other.

## Solution

**The crossing reads through the rename** (#555). A `through` that names a place's old id finds the place it names now, as ways and `opensAfter` do. The Then line says "Encounter check, with the breakwater's chance: 2 in 6."

**A list holds its own pack's members** (#560). A pick list is built from its own pack's entries, before packs stack. The setting's Lantern Warden stays in its list when off. The count stays "of 12". The pop-up switches it back on. The chapter line and the "No class is allowed" line count right.

**The rule die is for weapons only** (#561). The every-weapon die replaces an item's die only when the item's category is a weapon category (pp-22). Gear keeps its printed die on every screen that shows it.

**No CON modifier where the row says so** (#562). At a level whose row has `conModifierApplies: false`, the hit point caption shows the hit dice alone ("9d8"), and the hit point pop-up has no line for the modifier. The hit point prompt in creation, at that level, leaves it out too (Francis, sitting B). A row without the flag is as today. The book's footnote words show where the pack's class spread shows them (fixes loop 2); this spec adds no field and no text slot.

**A prime is never lowered** (#563). A score that is the class's prime cannot be lowered, whatever the pack's list says. The tap stays a button and explains with today's words: "STR is a prime: it can only be raised."

**Duration words are read without regard to case** (#573). "6 Turns", "6 TURNS" and "6 turns" start the same timer.

**A new part follows its `startsOn`** (#574). A setting's toolkit part that is new in an Update and marked `startsOn` is allowed, as at set-up (lb-12). One the GM switched off stays off. A part not marked `startsOn` arrives off.

**Undo finds the change on its own row** (#711). Each toast's Undo names the row its change was on. Undo on Wren's row leaves Ash's. Where a caller truly means "any row", it says so in one line.

## User Stories

The crossing (#555)
1. As the GM, I want a way past an obstacle to show the passed place's encounter chance after the pack renamed that place, so that the Then line is right.
2. As the GM, I want the chance to be the place's current one, so that a switch on the renamed place still counts.
3. As the GM, I want a `through` naming a place that is gone to show no chance, as today, so that nothing is guessed.
4. As the GM, I want the same answer before and after an Update that renamed the place, so that my running campaign does not change under me.

The list (#560)
5. As the GM, I want the setting's own class to stay in its own list when I switch it off, so that I can switch it back on.
6. As the GM, I want the count to stay "of 12" when one of twelve is off, so that the count is the list's size.
7. As the GM, I want the pop-up to switch the member back on, not only the toast's Undo, so that I can change my mind later.
8. As the GM, I want the chapter line to count what is off correctly, so that the summary is true.
9. As the GM, I want "No class is allowed: nobody can make a character." only when no class is pickable, so that a warning is never false.
10. As the GM, I want the other pack's copy to keep its own state in its own list, so that the two never mix.
11. As the GM, I want set-up step 3's rows to behave the same, so that set-up and the Rules tab agree.
12. As a player, I want creation to offer the classes the GM allowed, from either pack, so that my choices are right.

The rule die (#561)
13. As a player, I want a thrown Bog lamp to show its own die when the rule sets one die for every weapon, so that gear is not a weapon.
14. As a player, I want a Reed sling to show the rule's die, so that the rule still works for weapons.
15. As a player, I want the item's pop-up, the At hand row and the Attack sheet to agree on the die, so that I roll one number.
16. As a player, I want a weapon with no die of its own (a net) to keep none, as pp-7 ruled, so that nothing is invented.
17. As the GM, I want the class weapon list to keep reading the category, as today (pp-5), so that gear is never refused.

The CON rows (#562)
18. As a player at level 10, I want the hit point caption to leave out the CON modifier when my class's row says it stops, so that I add nothing wrong.
19. As a player, I want the hit point pop-up to leave out the modifier line at that level, so that the pop-up agrees with the caption.
20. As a player at level 9, I want the modifier still shown when the row has no flag, so that lower levels are as today.
21. As a player in a pack with no `conModifierApplies` at all, I want today's caption, so that nothing changes for me.
22. As a pack author, I want the flag read per row, so that a class can stop the modifier at any level.
22a. As a player making a character at a level whose row has the flag, I want the hit point prompt to leave out the CON modifier, so that the prompt agrees with the sheet (sitting B, 2026-12-08).

The prime (#563)
23. As a player making a Lantern Warden, I want STR refused for lowering even if the pack's list names STR, so that I follow the rule.
24. As a player, I want the refused tap to explain why, so that I am not left guessing.
25. As a player, I want WIS in the list to lower as today, so that other trades still work.
26. As a player, I want STR to show only as a score I can raise, so that the step's tiles make sense.
27. As a player who changes class, I want the refusal to follow the new class's prime, so that the rule tracks my choice.
28. As a pack author, I want `docs/07-content-packs.md` to say that a prime is never lowered, even when listed, so that I write the pack right.

The duration (#573)
29. As the GM, I want "Duration: 6 Turns" to start a 6-turn timer, so that the capital letter does not matter.
30. As the GM, I want "6 TURNS" to do the same, so that a pack in capitals works.
31. As the GM, I want words that are not a duration ("Until dawn") to stay words, as today, so that nothing is guessed.
32. As a player, I want a spell light's timer to read the same way, so that a light's length does not depend on case.

The new part (#574)
33. As the GM, I want a toolkit part new in an Update and marked `startsOn` to arrive allowed, so that it works as at set-up.
34. As the GM, I want a new part not marked `startsOn` to arrive off, so that a supplement's parts stay off (sp-3).
35. As the GM, I want a part I switched off before to stay off after an Update, so that my choice holds.
36. As the GM, I want Undo of the Update to leave the part's state as it was before, so that Undo is whole.
37. As a player, I want what the new part allows to show for me as soon as it is allowed, so that the GM and I agree.

Undo (#711)
38. As the GM, I want a toast's Undo on one character to leave another character's change of the same kind, so that I undo what I meant.
39. As the GM, I want the same for two places, two items, two requests and two town parts, so that every screen is safe.
40. As a player, I want my HP box's Undo to undo my own character's change, so that I never undo a friend's.
41. As anyone, I want the log's Undo and the toast's Undo to undo the same change, so that the two doors agree.
42. As anyone, I want Undo to say "Nothing to undo" when the row has no change, so that it never reaches another row instead.
43. As the GM, I want a screen that changes one thing for the whole campaign (the weather, the light) to keep undoing the newest change, so that it works as today.

## Implementation Decisions

- **Eight rows, one per issue; #711 in three.** The rows: #555, #560, #561, #562, #563, #573, #574, #711a, #711b, #711c. Each is data and logic only. No screen's look changes. No migration. No new command. No new field in the pack format.

- **#555, the crossing.** `throughCheckOf` (`src/modules/expedition/moveOn.ts`) matches `throughId` by the stored id only. Requirement: read `through` through the rename, with the same old-id reader that ways and `opensAfter` use (`oldIdsByEntry`, `src/modules/library/renamedChoices.ts`; `src/modules/expedition/renamedPlaces.ts`). Its one caller is the Then line of the move sheet (`src/modules/expedition/moveOnRows.ts`).

- **#560, the list.** A pick list's members come from `setting.all`, which is stacked: one entry per id, the top pack's (`src/app/RulesForCampaign.tsx`, `joiningOf` and the link's `entries`). Requirement: build a pack's members from that pack's own entries before stacking. The allowed state is stored per pack already (`picksByPack`, `picksBackByPack`), so no stored data changes. Screens that build pick lists from the same data, found by search at the spec: the Rules tab (`RulesForCampaign.tsx`) and set-up step 3, which shares its rows. The builder greps `setting.all` / `setting!.all` for any other pick-list reader and lists them in `pr-text.md`.

- **#561, the rule die (S4-F1).** `ruleDieFor` (`src/modules/characters/weaponDamage.ts`) gives the rule's die to any item whose `weapon.damage` is words. Requirement: it also needs the item's category to be a weapon category (`isWeaponCategory`, `src/modules/inventory/equipWarnings.ts`, pp-22), read through the item's base as `isListedWeapon` does. `ruleDieFor` stays the one reader of the die; its signature takes the item (or its category) as well as its `weapon` block. Its callers at the spec: `src/modules/characters/play.ts` (`ruleDamage`, `weaponFigures`, `weaponBreakdown`, `weaponRolls`), read by the Attack sheet, the At hand sheets (`src/app/AtHandSheets.tsx`), the item row and its pop-up (`src/app/ItemRow.tsx`), the carrier's items (`src/app/CarrierItems.tsx`), and the weapon modes' blurb (`src/modules/inventory/weaponModes.ts`). The class weapon list (S2-F1) is built (`isListedWeapon`, `equipWarnings.ts`, pp-5): no change; a test pins it. The pack's hook line in `docs/07-content-packs.md` (`warn-weapon-not-allowed`, and `attack.weaponDamage`) says the category is what counts.

- **#562, the CON rows (M1).** No code reads `conModifierApplies`. The modifier is shown by `hpCaption` (`src/modules/characters/sheetCombat.ts`) and by the hit point explanation (`src/modules/characters/explain.ts`), both through `hpModifierOf` (`src/modules/characters/guidance.ts`); a third reader, found at sitting B, is the hit point prompt in creation (`src/app/Characters.tsx`, two `hpModifierOf` calls). Requirement: one function answers "does the CON modifier apply at this level" from the class's progression row at the character's level (true when there is no row or no flag), and all three readers use it (Francis, sitting B, 2026-12-08). The app has no level-up hit point roll that adds the modifier (`docs/11-modelling-gaps.md`, G-250); so the change is in what these three say. The footnote words: the class spread of fixes loop 2 shows the class's words where the pack holds them. This row adds no field. If the builder finds the footnote has no place to show, it writes that in `pr-text.md` as a ⚑, and builds no text slot.

- **#563, the prime (D2).** `canLower` (`src/modules/characters/creationSteps.ts`) refuses a prime only under `lowerable: "nonPrime"`. Requirement: it refuses a prime under a list too, with today's words ("STR is a prime: it can only be raised."), and `never: true`. `AdjustmentRule.raise` is always `"prime"` (`src/modules/characters/creationRules.ts`), so the refusal holds for every rule. `tradeableScores` then puts the prime under raisable only. A line in `docs/07-content-packs.md` beside `lowerable`.

- **#573, the duration.** The cause was not found at the spec. The unit readers lower-case the unit already (`unitName`, `src/modules/expedition/clock.ts`), and `readDuration` (`src/modules/expedition/effects.ts`) keeps a bare string as words. The builder reproduces it first, with an invented pack, in a failing test, then fixes it at the reader that drops it. Readers of a duration found by search at the spec: `readDuration` (callers: `src/modules/expedition/statusPlay.ts`), `spellSeconds` (`src/modules/expedition/spellLight.ts`), the light types (`src/modules/expedition/light.ts`), `durationWords` (`src/modules/characters/firstSpells.ts`; words only). Each one reads a unit without regard to case after the fix.

- **#574, the new part.** The stored state is per pack link, under `$part:<id>` (`src/modules/library/campaignAllowed.ts`). A setting's toolkit part marked `startsOn` is allowed until "off" is stored (lb-12). Requirement: after an Update, a part new in the pack and marked `startsOn` reads as allowed; a part with "off" stored stays off. The Update's own path (`src/modules/library/updateAll.ts`, `library.ts`) is where the builder looks first. This is technical and needs no ruling: lb-12 already says how a `startsOn` part starts, and the Update adds no new case. If the cause is in a database function, the builder stops and reports (no migration in this loop).

- **#711, Undo's target.** `latestChange` and `undoLatest` (`src/core/undo.ts`) pass `on: null` to `findLatestChange`. Requirement: both take a required target, `{ table, id }`, or an explicit `null` with a one-line reason at the call. `undoChangeOn` does the same work with a target; it becomes `undoLatest` with a target and is removed (one function). Callers at the spec (grep on `main` fa81256): 35 calls in 29 files (and two calls of `undoChangeOn`), all in `src/app/` but `src/modules/expedition/townPartShow.ts`. That is over the 15-file size of one ticket, so three rows, one after the other:
  - **#711a** adds the `on` argument to both, optional for now, with its default `null` and the same behaviour as today; removes `undoChangeOn` and moves its two callers; and passes targets in the Player tab and Pack tab callers (`ItemRow`, `ItemSheet`, `HoardSheet`, `PurseSheet`, `KnowledgeSheet`, `PackScreen`, `player/PlayerVitals`, `spendCharge`, `Characters`).
  - **#711b** passes targets in the Scene's callers (`SceneTime`, `PartyGroups`, `MarchingOrder`, `LightSection`, `Statuses`, `CampCard`, `TravelCard`, `WeatherCard`, `PlaceCard`, `PlaceRules`, `placeActions`, `RevealPopup`, `WhatPlayersSee`, `RequestCard`).
  - **#711c** passes targets in the town's callers (`GmTownParts`, `TownActions`, `TownScreen`, `StockTable`, `useTownPartEyes`, `townPartShow`), then makes `on` required. The type check finds any caller left.
  Each row recounts its callers with `grep` on its base and writes the counts in `pr-text.md`. The test helper of #651 (`src/testing/changeBeforeLook.ts`) is reused.

- **One shared rule, one function.** #561's "is this a weapon for the rule" is the category test that pp-22 set (`isWeaponCategory`); #562's "does the CON modifier apply" is one new function; #711's look-up is `findLatestChange`. No row writes a second copy.

## Testing Decisions

- **A good test** checks what a player or the GM would see or get: the words, the count, the die, the timer, the row Undo reverses. It does not check how a function is built. Each test's purpose is a plain sentence written first. Each bug fix has a test that fails before the fix.
- **Seam 1, the app's rules without a screen (Vitest).** `throughCheckOf` with an invented renamed place; the pick-list member builder with two packs sharing an id; `ruleDieFor` with a Reed sling, a thrown Bog lamp and a net; the CON-applies function and the two readers at level 9 and level 10; `canLower` and `tradeableScores` with a list that names the prime; `readDuration` and the other duration readers with "6 Turns"; the allowed state after an Update with a new `startsOn` part, a new plain part and a part stored "off"; `latestChange` and `undoLatest` with two rows' changes of one kind. Prior art: `src/modules/expedition/moveOn.test.ts`, `src/modules/characters/creationSteps.test.ts`, `src/modules/characters/weaponDamage.test.ts`, `src/core/undoLatest.test.ts`.
- **Seam 2, rendered screens (Vitest with the DOM).** The Rules tab's pick list: switch the setting's member off, the count stays, the pop-up switches it back on. Undo per screen where two rows can make the same change: Undo on the first leaves the second, by the toast and, where a caller has one, by the log. Prior art: the screen tests beside each screen in `src/app/`, and `src/testing/changeBeforeLook.ts`.
- **No layout run and no database test.** No row changes a picture or a database function. If a row finds it does, it stops and reports.
- **The modules tested:** expedition (move on, durations), library (pick lists, allowed state after an Update), characters (rule die, hit points, creation), core (undo).

## Out of Scope

- Any new screen, look or words beyond today's text slots. The class's footnote words show only where the class spread of fixes loop 2 shows them.
- A level-up hit point roll, or reading `hpGain` (G-250).
- Any migration or database function.
- The class weapon list (S2-F1): built (pp-5).
- Anything in `fixes-loop-2`, `performance-store` or `creation-entry-format`.

## Further Notes

- **For sitting B (⚑ none known yet).** The seams are agreed (front matter). The scout of the driver's list (`.claude/agents/driver.md`, The spec's parts) runs after the tickets.
- **The issues become the tickets.** `to-tickets` may reuse each issue as its ticket (a sub-issue of this spec's parent) rather than file it again; #711 gets three.
- **Size.** Every row but #711 touches one to three app files and their tests. #711b is the widest: 14 files.
- **Estimate:** 8 / 11 / 16 builder turns, low / likely / high, before review rounds (10 rows). The unknowns: #573 and #574, whose causes are not found yet.
