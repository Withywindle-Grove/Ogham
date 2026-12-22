---
status: built, merged 2026-12-06 (PR #670). Written 2026-12-05; sitting B held 2026-12-05 (SB-1 to SB-9 ruled; SB-8 and SB-9, the cast that starts a light, ruled by Francis 2026-12-05, its frame 68-F drawn and approved 2026-12-06). Written by the driver's worker from Francis's `/to-spec` of 2026-12-05 (the magic loop, step 2; no interview, everything ruled at sitting A). The test seams, as the driver set them under technical ownership: seam 1 the pure readers and views (an invented class with `spellcasting.known` and each `memorise` form; `magicTabLevels`, `prepareView`, `refillUses`); seam 2 the rendered Magic tab, Prepare and the trait pick step on the stand-in database, with the real commands and Undo; seam 3 the pack checker's notes; seam 4 the real-browser layout suite against page 68's frames, at 1180 × 820, the PC and 375, light and dark, Playwright at most `--workers=2`
loop: the magic loop (one spec)
rulings: docs/design/rulings/magic-loop-a-2026-12-05.md (mg-1 to mg-14, its Assumptions, Left open); 09 lines in docs/09-new/magic-loop-a.md. Earlier rulings read with them: G-49 and G-63 (09 2026-11-01: `spellcasting.known`), sp-1 (the Spell book's count line), mm-1 (a dot per casting, a spent row crossed out), ic-2 (Cast's `magic-palm` icon), stk-1 (the stacked button), fsr-1 (a new caster's first choice ready at once), lv-1 (a list level's word), G-213 (a trait entry's `abilities`), G-62 and G-204 (patrons replace a trait's spell swap)
intents: docs/intents/magic-loop-2026-12-05.md (accepted 2026-12-05)
mockups: december/68-magic-loop-sitting-a.html, frames 68-A1 to 68-E2; approved 2026-12-05 (frame 68-F, a cast that starts a light, 68-F1 to 68-F3: approved 2026-12-06: F1 and F2 by Francis (“A”, after F-2 “B”; F-3 to F-5 accepted), F3 by Claude): Francis the tablet and PC frames ("Approve but cast needs an icon-button"; the Cast picture confirmed), Claude the phone frames with the hit-points fix (mg-14). Frames 68-C1 to 68-C3 and 68-D4 (the level-up pick) are approved but not built here (mg-11)
order: after the three loops in flight (creation, encounter, player and pack); before the fixes loop. Builds on `main` as it stands. The pack move of mg-13 (the Pack Creator's) goes before 07 drops `add` and `replace`
estimate: 7 / 10 / 15 builder turns, low / likely / high, before review rounds (6 tickets: MG1 to MG5, and MG6, the cast that starts a light)
---

# Spec: the magic loop

A caster's cantrips leave the book and come into play. The pack says, per class, whether its cantrips are always ready (cast at will) or chosen each day in their own group in Prepare. The Magic tab shows them that way, with Cast. A pack that sets uses a day gives each cantrip that many dots. At creation, a trait entry that grants a power shows it under **Powers** before the player picks it. The pack checker warns where a pack does not say how its cantrips are ready, and where a trait entry still uses the old spell form. Every example is invented ("Fen Rules" the setting, "Glimmers" its word for level 0, "Wren" a caster, "Spark of the Fen" a glimmer).

The app never writes the word "cantrip": it writes the list's word for that level ("Glimmers"), else "Level 0" (lv-1).

## Problem Statement

**Cantrips stop at the book.** A caster picks cantrips at creation, and the full sheet's Spell book counts them ("Spell book: 2 spells, 3 glimmers"). But the Magic tab shows only spells made ready in Prepare, and Prepare chooses by spell level from 1. So a cantrip can never be ready, and can never be cast (mg-2).

**The pack cannot say how cantrips are ready.** Some games let a caster use them at will. Others have the caster choose a few each day. The pack format has a field for it (`spellcasting.known.memorise`), but nothing reads it, and its meaning was never written (G-49).

**A trait's power is hidden until it is picked.** At creation, the trait pick step opens an entry with its Roll, In short and Rules. A power the entry grants (its name, its uses, the spell it casts) is shown on the sheet only after the pick (G-213, mg-4).

**An old spell form still sits in 07.** A trait entry's `spells: { add, replace }` is described in 07 and accepted by the checker, but the app reads nothing in it. Patrons replaced it (G-204). One private supplement keeps its cult spells only there, so they reach no player (G-62, mg-5).

## Solution

**The pack says it** (mg-7, mg-8, mg-9).

| `known.memorise` | Means | Group size at a level |
|---|---|---|
| `"all"` | Always ready: every known cantrip, cast at will | every known cantrip |
| a number | Prepared each day, in their own group in Prepare | the number |
| a `byLevel` row's own `memorise` | as the number, for that level and up | the highest row at or under the level |
| missing | Always ready (and `pack:check` warns) | every known cantrip |

With a prepared group and no number anywhere, the group holds the known count.

**Always ready, on the Magic tab** (mg-2, mg-10; 68-A1 to 68-A4). A group first, before the spell levels: its heading is the list's word and "at will" ("Glimmers, at will"). One row a known cantrip, each with **Cast** (the `magic-palm` stacked button, read aloud "Cast <spell>"). A cast logs, shows the toast "<Spell> cast" with Undo, and never crosses the row out. Prepare shows no glimmer group.

**With uses a day** (mg-10; 68-A4). Where the pack sets `usesPerDay`, the group is headed as a level is, "Glimmers, <n> a day", and every glimmer shows that many dots after the name (sitting C, M4); an at-will glimmer shows no dots. A pinned glimmer with no uses a day reads "At will" at hand, with no count (M6: `src/app/player/PinnedSpells.tsx:35`). Cast hollows one. The last use crosses the row out ("Cast" under the name, as a spent spell is today) until the caster's rest, when their spells come back (SB-4). Undo fills the dot again.

**Prepared each day** (mg-2; 68-B1 to 68-B4). On the Magic tab the chosen glimmers show as a spell level does: "Glimmers, 3 a day", a glimmer chosen twice shown with a dot a casting after its name, not "×2" (sitting C, M2: `ReadySpellRow`, `src/ui/parts.tsx:1628`), a cast one crossed out. In Prepare their group comes first: "Glimmers, 3 a day. 2 chosen", a stepper a glimmer, as a level is. "Same as yesterday" includes the group. The foot's count of empty slots counts its empty places too.

**A cast that starts a light** (SB-2 "B", SB-8 "A", SB-9 "A"; MG6; 68-F1 to 68-F3, approved 2026-12-06). A spell whose `lightTypeId` names a light type (a string, or keyed by class) lights the caster's light when cast. It lasts the spell's `duration` at the caster's level where that is a value or a formula, else the light type's, else until put out. The reversed form lights nothing. A torch lit before is put out with its time kept. In At hand the light block as built shows it, with three differences: the name opens the spell's entry; no Keep lit row; when it runs out, "Ended" under the name in place of "Burnt out" (Light another where the pack has a light), and the ending's toast says "<Spell> ended" with its Light another action (F-2 "B"). The toast "<Spell> cast" with Undo stays; Undo puts the cast light out and relights the torch as it was. `pack:check` notes a `lightTypeId` naming no light type, and a light spell whose duration cannot time the light.

**Many glimmers on a phone** (critique 3; 68-D1). Past 8 rows the group folds behind "4 more", the sheet's fold.

**None at all** (68-D2, 68-D3). An always-ready class with no glimmer in its book shows no group. A prepared group with none in the book says "No glimmers to choose: none in your book."

**A trait's powers at the pick step** (mg-12; 68-E1, 68-E2). The entry the pick row opens gains a **Powers** heading after Rules: one line a power, "Frost breath, 1 use a day", "Glimmer of ice, 1 use a day. Casts Spark of the Fen" (the sheet's `usesWords`, `src/modules/characters/traitChips.ts:35`; 68-E1's drawn "once a day" yields to it), the spell's name a tap to its entry. The pick row is unchanged.

**The pack checker** (mg-8, mg-13). Two new warnings, which never change the exit code:
- a `known` block at list level 0 without `memorise`: "say whether these are always ready or prepared";
- a trait entry's `spells.add` or `spells.replace`: "not read: write a patron". `spells.roll` stays.

**Nothing stored changes for a character.** The cantrips picked at creation are in the book already. An always-ready class shows them at once. A prepared one chooses them at its next Prepare (a new caster's first choice is ready at once, fsr-1).

## User Stories

**The pack says how cantrips are ready (mg-7 to mg-9)**
1. As a pack author, I want `memorise: "all"` to mean my class's cantrips are always ready, so that my players cast them at will.
2. As a pack author, I want `memorise: <n>` to mean my class prepares that many cantrips a day, so that the app follows my game's daily choice.
3. As a pack author, I want a `byLevel` row to carry its own `memorise`, so that a caster readies more cantrips as they rise.
4. As a pack author, I want the block's `memorise` number to be the default for every row without one, so that I write it once.
5. As a pack author, I want a pack that says nothing to work as always ready, so that an old pack still plays.
6. As a pack author, I want the checker to warn me when I leave `memorise` out at list level 0, so that I say which once.
7. As a pack author, I want 07 to say in one line what `memorise` means, so that I need not guess.

**Always ready on the Magic tab (mg-2, mg-10)**
8. As a player of an always-ready caster, I want every known cantrip on my Magic tab, so that I can use them in play.
9. As that player, I want them in their own group before the spell levels, under "Glimmers, at will", so that I see they never run out.
10. As that player, I want a Cast button on each, so that the cast is logged and the table knows.
11. As that player, I want the toast with Undo after a cast, so that a wrong tap costs nothing.
12. As that player, I want the row never crossed out after a cast, so that I can cast it again.
13. As that player, I want no glimmer group in Prepare, so that I have nothing to choose for them.
14. As a player whose pack sets uses a day, I want that many dots on each cantrip, so that I see what is left today.
15. As that player, I want Cast to hollow one dot, and Undo to fill it again, so that the count is always true.
16. As that player, I want the row crossed out at its last use until my caster's rest, so that I do not cast one I no longer have.
17. As that player, I want the dots full again at the rest, when my spells come back, so that I do nothing by hand.
18. As a screen-reader user, I want the dots read as "2 of 3 left today" and Cast read as "Cast <spell>", so that I hear what a sighted player sees.

**Prepared each day (mg-2)**
19. As a player of a prepared caster, I want a glimmer group first in Prepare, "Glimmers, 3 a day. 2 chosen", so that I choose them as I choose my spells.
20. As that player, I want a stepper on each glimmer, so that I can choose one twice.
21. As that player, I want "Same as yesterday" to include my glimmers, so that one tap prepares everything.
22. As that player, I want the foot to count the glimmer places still empty, so that I know when I am done.
23. As that player, I want the chosen glimmers on my Magic tab as a level is shown, a dot a casting for one chosen twice, so that I see what is ready today.
24. As that player, I want a cast glimmer crossed out, as a cast spell is, so that I do not cast one I have spent.
25. As that player, I want the group's size to follow my level, so that rising in level gives me the extra places.
26. As a new caster, I want my first glimmers ready at once after creation, as my first spells are, so that I can play at once.

**Messy data**
27. As a player with twelve glimmers on a phone, I want the group folded after 8, so that my spell levels stay in view.
28. As a player with a long glimmer name, I want it to wrap and never pass the edge, so that I can read it.
29. As a player of an always-ready caster with no glimmers, I want no empty group, so that the tab stays calm.
30. As a player of a prepared caster with no glimmers in the book, I want "No glimmers to choose: none in your book.", so that I know why the group is empty.
31. As a player whose character has a long name, I want the bar cut with dots, as built, so that nothing overflows.

**A trait's powers at the pick step (mg-12)**
32. As a player making a character, I want the opened entry to list the powers it grants under **Powers**, so that I know what I get before I pick.
33. As that player, I want each power's uses in words ("once a day"), so that I know how often.
34. As that player, I want "Casts <spell>" to open the spell's entry, so that I can read what it does.
35. As that player, I want the pick row unchanged, so that the list stays short to scan.
36. As that player, I want a power listed even when the Rules text says it, so that its uses and spell link are not lost.

**The old spell form (mg-13)**
37. As a pack author, I want the checker to warn on `spells.add` and `spells.replace` with "not read: write a patron", so that I move them to patrons.
38. As a pack author, I want `spells.roll` to stay, so that my rolled spells still work.
39. As a player of the supplement's cults, I want its cult spells to reach me through patrons, so that I can use them (the Pack Creator's move, before 07 drops the form).

**The GM**
40. As a GM, I want a player's cantrip casts in the log, as spell casts are, so that I can follow the table.
41. As a GM, I want nothing new to approve or set, so that cantrips cost me no time.

**A cast that starts a light (SB-2, SB-8, SB-9)**
42. As a caster, I want a spell that brings light to light my light when I cast it, so that I do not tap Light as well.
43. As that caster, I want Undo to put that light out and give back the light I had lit before, so that a wrong tap costs nothing.
44. As that caster, I want the torch I had lit to keep its time when the spell's light replaces it, so that I lose nothing by casting.
45. As that caster, I want to see the spell's light in At hand, its name opening the spell, and to read "Ended" under it when it runs out, so that I know where my light came from.
46. As a pack author, I want `pack:check` to tell me when a spell's `lightTypeId` names no light type, or its duration cannot time the light, so that a light spell works at the table.

## Implementation Decisions

**One reader for the rule (one shared rule, one function).** The first ticket adds one function, in the characters module beside the `known` count reader that creation's cantrip pick already uses. Given a class's `spellcasting` and a level, it returns: whether the class has a cantrip group; whether the group is always ready or prepared; its size at that level (from `memorise`: `"all"`, the block's number, a `byLevel` row's number, or the known count); `usesPerDay` if set; and the list level. Every later ticket reads only this function. The pack format has no TypeScript type for `known` today; the function owns its parsing and its defaults (mg-8: missing = always ready).

**The views.**
- `magicTabLevels` gains the cantrip group. Always ready: every book spell at the list level, from the book, not from the ready list. Prepared: the chosen ones, from the ready list, at the list level.
- The `Spell level` part draws the group. Its heading for an always-ready group is the level's word and "at will". It reuses the sheet's fold after 8.
- `prepareView` gains the group first, with the size from the shared reader. Its candidates are the book's spells at the list level. Today it builds groups from the slot counts from level 1, which is why level 0 is left out.
- `sameAsYesterday` and the foot's empty-slot count include the group.
- `magicOf`'s `perDay` stays slot-based. The cantrip group is not a slot.

**The commands.**
- **Choosing.** `preparedProblem` takes a level-0 choice up to the shared reader's group size; one over is refused with a reason (SB-3; MG1, no migration). `chooseSpells` stores a chosen glimmer with its list level, as it stores a spell with its level. The ready list (`prepared`) then holds level-0 entries. `afterRest` moves them into `prepared` as it does today.
- **Casting a prepared glimmer.** `castSpell` as today: the server's `cast_spell` already accepts level 0 and counts against the ready list.
- **Casting an always-ready glimmer.** `cast_spell` refuses a spell that is not in the ready list ("That spell isn't ready."), and an always-ready glimmer is never in it. So the server needs one change, in a new migration: a cast of a book spell at the class's cantrip level, for a class whose group is always ready, is allowed and logged. With no `usesPerDay` it keeps no count. With `usesPerDay` it counts in `spells_cast` under the same `"<level>:<spell>"` key, with that many as the limit. The server cannot read the pack, so the client passes the limit with the cast; the server takes it only at level 0 and bounds it (a whole number, 1 up to the spell-level limit). The stand-in database's `cast_spell` gets the same rule (SB-1, SB-5).
- **Undo** is `uncastSpell`, as today, a reversing event (hard rule 4).
- **The rest returns them.** The `usesPerDay` count, kept in `spells_cast`, clears with the caster's spells, at the rest (`afterRest`, on ✓), as a cast spell's does (SB-4). No new path, no new command; `refillUses` stays the powers' pure mirror.
- **A cast that starts a light** (SB-2, SB-8, SB-9; MG6). The client reads the spell's existing `lightTypeId` (a string, or keyed by class id) and works out the length: the spell's `duration` at the caster's level where it is a value or a formula, else the light type's (`readLightType`), else none (burns until put out); the reversed form lights nothing. A character has one light row (`character_lights`), and `light_light` lights only from an item line, so MG6 needs a migration: the caster's light lit from a cast, with no line, the light type and length passed with the cast. A light lit before is put out with its time kept. Undo is a reversing event that puts the cast light out and relights the light lit before, as it was. At hand's block (`LightInAtHand`, `lightBlock`) learns a light with no line: the name opens the spell's entry, no Keep lit row, "Ended" under the name in place of "Burnt out"; the ending's toast says "<Spell> ended", with Light another (F-2 "B").
- **Logged.** An always-ready cast writes the same log line as a spell cast. If the migration adds a command, its row goes in `public.logged_commands` and its allowed and not-allowed cases in the permission cases.

**The trait pick step.** `traitHeadings` gains a **Powers** heading after Rules, from the entry's `abilities` (as `traitAbilitiesOf` already parses them): one line a power, its name, its uses in words (the sheet's `usesWords`), and "Casts <spell>" as a link to the spell's entry where `spellId` is set. The `EntryPanel` headings carry it; no new component. The pick row is unchanged.

**The pack checker.** In the checker's additions script: `knownNotes` warns on a `known` block at list level 0 without `memorise`, and checks a `byLevel` row's `memorise` as it checks the block's (`"all"` or a whole number of 1 or more). `gearAndSpellNotes` warns on a trait entry's `spells.add` and `spells.replace` with "not read: write a patron". Notes never change the exit code.

**Docs this spec carries** (the rulings defer them here).
- 05, Spells: Prepare and Cast (the cantrip group; Cast on an always-ready glimmer; uses a day).
- 06: the Magic tab and the Spell level part (the always-ready group, the dots, the fold); Prepare (its group first); the Trait pick step's entry (Powers); the Code columns.
- 07: `spellcasting.known` (the meaning of `memorise`, the `byLevel` row's `memorise`, the default). Trait-list entries: `add` and `replace` dropped, `spells.roll` kept, **after** the Pack Creator's move.
- 08: the magic loop's place; the level-up loop carries mg-3 (mg-11). In MG5 (SB-6).
- `docs/pack-checker.md`: the two warnings.
- 11: G-49 and G-213 closed by this loop; G-62 after the pack move (all in MG5, SB-6). G-113 closed by MG6.
- 07, spells: the line SB-8 rules: `lightTypeId` lights the caster's light, timed by the spell's `duration`, else the light type's (MG6).
- `docs/pack-checker.md`: the two light notes (MG6).
- 05, Spells (Cast: the light) and Expeditions (a light from a spell); 06, the Light section row (the spell's light) and its Code column (MG6).

**Tickets (6 filed).**
- MG1: the shared reader, the views and Prepare's group, with the pure tests (data and logic; no screen change until MG2).
- MG2: the Magic tab and Prepare on screen, always ready and prepared, with the rendered and layout tests (68-A1 to 68-B4, 68-D1 to 68-D3).
- MG3: the always-ready cast and uses a day: the migration, the commands, the dots, the rest's refill (68-A4). Built on Home One (a cloud builder has no Postgres).
- MG4: the trait pick step's Powers (68-E1, 68-E2).
- MG5: the pack checker's two warnings and the `byLevel` `memorise` check, `docs/pack-checker.md`; 07's lines; 08's and 11's lines (SB-6). Data and logic only.
- MG6: a cast that starts a light (SB-8, SB-9): the reader of `lightTypeId` and the length, the migration, At hand's light from a cast, Undo, the pack checker's two notes (frame 68-F, not yet approved: a builder stops before the screen until it is). After MG3, on Home One.

**Where it lives** (the sitting-B scout, 2026-12-05, on `main`; paths under `src/modules/characters/` unless named).
- `magicOf`: `magic.ts:72`. The `known` count reader: `knownCount`, `firstSpells.ts:326`.
- `magicTabLevels`: `magicView.ts:55` (from `readySpells`, levels 1 up). `prepareView`: `magicView.ts:203` (slots above 0 only). `refillUses`: `magicView.ts:292` (no caller; see SB-4). Restore rows: `restRows`, `magicView.ts:336`.
- `chooseSpells`: `magicState.ts:94` (a direct upsert, not an RPC; checks `preparedProblem` at :101). `sameAsYesterday`: `magicState.ts:123`. `castSpell` and `uncastSpell`: `magicState.ts:158` and `:168` (the `cast_spell` RPC). `afterRest`: `magicState.ts:67`. `castKey`: `magicState.ts:20`.
- `preparedProblem`: `playState.ts:153` (refuses level 0; SB-3). `useAbility`: `playState.ts:273` (the `use_ability` RPC, `20261028090000_m4b_review_fixes.sql:69`).
- The night rest: `restApply`, `nightRest.ts:60` (the `refills` list, `per: rest` and `per: day`); applied by `full_rest` (`20261029170000_m5_clock.sql:392`) and `start_downtime` (`20261104120000_m5b_6a_time_in_town.sql:53`).
- The parts: `UseDots` `src/app/parts.tsx:1501` (read aloud "<name>: N of M left"); `SpellLevel` `parts.tsx:1543` (Cast's `magic-palm` at :1588); `ListRow`'s action icon `parts.tsx:543`, `:602`, `:655`; the fold `MagicBlock.tsx:8` (`MAGIC_FOLD = 8`) and `:88`.
- Uses in words: `usesWords`, `traitChips.ts:35` (a copy in `nightRest.ts:22`, "a rest" wording).
- The trait pick step: `traitHeadings` `traitLists.ts:374`; `traitAbilitiesOf` `traitLists.ts:66`; `EntryPanel` `src/app/creation.tsx:947`.
- The pack checker: `knownNotes` `scripts/pack-additions.mjs:302` (`memorise` checked at block level only; no row check; no level-0 warning); `gearAndSpellNotes` `scripts/pack-additions.mjs:211`.
- The database: `cast_spell` `20261113140000_dec_8a_magic_state.sql:38` (refuses a spell not in `prepared` at that level; level 0 is in range); its `logged_commands` rows, `character.castSpell` and `uncastSpell`, at `:131`. `set_spells` (the GM's) `20261126120000_dec_first_spells_ready.sql:39`. `character_play.uses_spent` `20261026180000_m4b_player_spells.sql:14`. `prepared`: a JSON array under 4000 bytes, no level check; `chosen`: no SQL check. No "choose spells" RPC.
- Not found: a reader of `known.memorise` anywhere in `src`; a setter for an always-ready glimmer's day count (MG3's migration makes it).

## Testing Decisions

- A good test checks what a player or a pack author sees or gets, through the highest seam that shows it. It does not check how a function is built. Each test's purpose is written first as a plain sentence.
- **Seam 1, the pure readers and views.** The shared reader on an invented class for each `memorise` form, each default and the `byLevel` rule; `magicTabLevels`, `prepareView` and `refillUses` on invented play rows. Prior art: `magic.test.ts`, `magicView.test.ts`, `magicState.test.ts`, `firstSpells.test.ts`, `PrepareScreen.test.ts`.
- **Seam 2, rendered screens on the stand-in database with the real commands.** The Magic tab (a cast, its toast, Undo; the dots; the last use crossed out; the fold), Prepare (the group, the steppers, Same as yesterday, the foot), and the trait pick step's Powers and its link. Prior art: `PrepareSheet.test.tsx`, `magicTabPin.test.tsx`, `firstSpells.test.tsx`, `sheetTraitPowers.test.tsx`, `TraitListStep.test.tsx`, `traitLists.test.tsx`, `SpellLevel.test.tsx`, `PlayerTraits.test.tsx`. The stand-in database gains whatever the migration adds, as the real one has it.
- **The database test** (Home One): an always-ready cast is allowed and logged; with uses a day it stops at the limit; a limit out of bounds, or passed above level 0, is refused; a prepared glimmer casts and crosses out; a player cannot cast for another's character; Undo reverses it. MG6: a cast lights the caster's light with no item line, timed as SB-8 rules; a torch lit before is put out with its time kept; Undo puts the cast light out and relights the torch; the reversed form lights nothing.
- **Seam 3, the pack checker.** The two warnings and the `byLevel` `memorise` check in `scripts/pack-additions.test.mjs`, with invented packs.
- **Seam 4, the layout suite** (real browser, Chromium; WebKit on Home One). Page 68's built frames at 1180 × 820, 1440 × 900 and 375 × 812, light and dark: every target 44 px; Cast 88 × 55 and one size; no sideways scroll; axe clean; each frame saved to `layout-screens`. Prior art: `tests/layout/prepare.spec.ts`, `player-p2-spells.spec.ts`, `magic-pin-star.spec.ts`, `fullSheet.spec.ts`.
- Not tested here: the level-up pick (not built), the private packs (the Pack Creator's checker run).

## Out of Scope

- **The level-up's cantrip pick** (mg-3, mg-11; frames 68-C1 to 68-C3, 68-D4). Drawn and approved; built in the level-up loop beside Learn a spell. Until then a new cantrip has no way into the app.
- **The pack move** (mg-13): the supplement's cults to `patrons`, the zine's trait copies dropped. Pack work for the Pack Creator. It goes before 07 drops `add` and `replace`.
- **A cast that starts a timer or a condition.** mg-10 says Cast "starts what the spell brings"; this loop builds the light only (SB-2).
- Patron spell swaps (built, G-204). Runes and learned lists beyond `known` with `usesPerDay` (G-63, G-87). A cantrip's reversed form. Give a spell… (mp-19).
- The full sheet's Magic section stays as it is (critique 8).

## Sitting B

Held 2026-12-05. Francis: "Spec is good"; SB-2 "B"; SB-4 "A"; SB-8 "A"; SB-9 "A". The driver settled SB-1, SB-3, SB-5, SB-6 and SB-7 as technical (no player or GM sees a difference, no stored data changes). SB-8 and SB-9 came from SB-2, ruled one at a time.

**SB-1, the always-ready cast on the server. Ruled: one migration in MG3 (driver, technical).** `cast_spell` refuses a spell not in `prepared` at that level (`20261113140000_dec_8a_magic_state.sql:38`); an always-ready glimmer is never there. One new migration lets a level-0 book spell of an always-ready class be cast and logged, `usesPerDay` counted in `spells_cast` under `"0:<spell>"`. Putting every glimmer into `prepared` was turned down: it makes them look prepared and breaks "never crossed out". On Home One, with its database test. Changes: MG3.

**SB-2, a cast that starts a light. Ruled: "B", built in this loop (Francis).** Not a gap line. A spell's pack entry already names a light type (`lightTypeId`, 07's spell example; G-113), and nothing reads it; the app's lights come from items only, and `light_light` takes an item line. The field is SB-8 and the screen SB-9 (both ruled "A"). A sixth ticket, MG6, after MG3. A cast that starts a timer or a condition stays out.

**SB-3, Prepare's save and a level-0 choice. Ruled: MG1 fixes the app's check (driver, technical).** `preparedProblem` (`playState.ts:153`) refuses any level under 1 ("There are no level 0 slots yet."); `chooseSpells` (`magicState.ts:101`), Same as yesterday and `chooseOneMore` (`magicView.ts:244`, `:256`) call it. The database does not refuse it: no migration. MG1 lets it take level 0 up to the shared reader's group size; one over is refused with a reason. Changes: MG1 (that criterion); MG3 loses its SB-3 clause.

**SB-4, the once-a-day refill. Ruled: "A", the caster's rest (Francis).** A glimmer's uses are counted in `spells_cast` and come back with the caster's spells, at the rest (`afterRest`, on ✓), not at a new day. No new path; `refillUses` (no caller) stays a pure mirror for powers. This reads mg-10's "until the day returns" as "until the caster's rest". Changes: MG3 ("the rest refills").

**SB-5, the usesPerDay limit's route and the stand-in database. Ruled: the client passes it (driver, technical).** The server cannot read the pack. The client passes the limit with the cast; the server bounds it (a whole number, 1 up to the spell-level limit) and takes it only at level 0. A client could pass any limit: the risk is a player overspending their own glimmer, low stakes and logged. The stand-in database (`src/testing/fakeDb.ts`, `castSpellRpc`, :5058) gets the same rule. Changes: MG3 (the stand-in's rule; a database test for a limit out of bounds).

**SB-6, docs lines no ticket named. Ruled: MG5 (driver, technical).** 08 (the loop's place; the level-up loop carries mg-3) and 11 (G-49 and G-213 closed; G-62 closed, or listed Not done with the 07 drop until the pack move). Changes: MG5. G-113 closes with MG6.

**SB-7, Implementation lines no ticket checked. Ruled: each to the ticket named (driver, technical).**
- "`magicOf`'s `perDay` stays slot-based": MG1 (a test that the glimmer group adds nothing to `perDay`).
- "`cast_spell` already accepts level 0 for a prepared glimmer": MG3 (a database test: a prepared glimmer casts and crosses out).
- "The stand-in database gains what the migration adds": MG3 (SB-5).
- `knownNotes`' `byLevel` row check: MG5 (a test: a row's `memorise` of 0 or "some" is noted).
- Logged: `castSpell` and `uncastSpell` already have their `logged_commands` rows (`:131`); a new command only if MG3 or MG6 adds one.

**SB-8, the pack field that says a spell starts a light. Ruled: "A" (Francis, 2026-12-05).** What there is: a spell may carry `lightTypeId` (07, spells, the example `"lightTypeId": "glimmer-light"`); 11's G-113 says "Spells name a `lightTypeId`, but the app's lights come from items only"; nothing in `src` or the checker reads it on a spell. A light type has `duration` (a number, a level formula or `"permanent"`), `unit`, `radius`, `warnAt` (07, lightTypes), read by `readLightType` at a level.
- A, Builder: no new field. A spell's `lightTypeId` names the light type the cast lights: its name, radius and warning from the light type. Its length: the spell's own `duration` at the caster's level where it is a value or a formula (G-113: "with the spell's duration"), else the light type's `duration`. `pack:check` notes a spell `lightTypeId` that names no light type in the pack (a note, the exit code unchanged).
- B, Critic: a self-contained `light: { turns, radius? }` on the spell reads like an item's light, but repeats `lightTypes` and makes every pack that already writes `lightTypeId` rewrite. Two durations can disagree (the spell's and the light type's): one must win, and a dice or text duration (`{roll, unit}`, plain words) cannot time a light. Any spell field may be keyed by class id, so `lightTypeId` may be too. A reversed form (darkness) must not light. The encounter loop's sitting A put G-113 at the end of the line (group B, `encounter-loop-a-2026-12-05.md`); this ruling pulls it here.
- Synthesis, the lean: A. Read the existing `lightTypeId` (a string, or keyed by class); the length is the spell's `duration` at the caster's level when it is a value or a formula, else the light type's, else it burns until put out; the reversed form lights nothing. `pack:check` notes a `lightTypeId` naming no light type, and a light spell whose duration is dice or words with no light-type duration. 07 gains one line under spells. Changes: MG6; MG5 untouched (MG6 carries its own check).
- Ruled: "A", the lean as written: the spell's existing `lightTypeId`; the light lasts the spell's `duration` at the caster's level, else the light type's, else until put out; the reversed form lights nothing; `pack:check` notes an unknown light type and a duration that cannot time the light.

**SB-9, what the player sees when a cast starts a light. Ruled: "A" (Francis, 2026-12-05).** What there is: one light row per character (`character_lights`, `actor_id` unique), lit only from an item line (`light_light` refuses without one). At hand's light block (`LightInAtHand`, `src/app/LightSection.tsx`; page 35's frames 35A to 35F, and 47-3) draws an item's light: the ring, the name opening the item's sheet, the time left, Put out, Keep lit with a holder's Refill under it; burnt out, "Burnt out" with Light another or "No <light>s left". No approved frame draws a light from a spell: page 35 and 47-3 are item lights, and page 68 shows none.
- A, Builder: the light block as built shows it, lit, with its time left; the cast's toast stays "<Spell> cast · Undo", and Undo un-casts and puts the light out.
- B, Critic: the built block assumes an item. The name opens an item's sheet (here there is none: the spell's entry instead). Keep lit lights another of the same type from the pack (none for a spell: the row would promise nothing). "Burnt out" and "No glimmer lights left" read wrong for a spell that ends. A torch already lit is replaced, since a character has one light: today lighting another line keeps a holder's fuel left on its line but drops a torch's time left. Undo must give the torch back as it was, not leave the character dark.
- Synthesis, the lean: the built block, with three differences: the name opens the spell's entry; no Keep lit row; when it runs out, "<Spell> ended" in place of "Burnt out", with Light another where the pack has a light. A lit torch is put out with its time kept; Undo puts the cast light out and relights the torch as it was. The toast is unchanged. New on screen, so a frame is needed: page 68 gains frame F (F1 tablet landscape, the Player tab's At hand with a cast light lit; F2 the same, ended; F3 the phone at 375; light and dark; the PC only if it differs), drawn after Francis rules SB-8 and SB-9. Changes: MG6.
- Ruled: "A": At hand's light block as built, with three differences: the name opens the spell's entry; no Keep lit row; "<Spell> ended" in place of "Burnt out". The toast "<Spell> cast" with Undo stays. A torch lit before is put out with its time kept, and Undo relights it. Frame F drawn 2026-12-05 (68-F1, F2 tablet; F3 the phone), not yet approved; its critique, F-1 to F-5, is on page 68.
- Amended by F-2 "B" (Francis, 2026-12-05, frame F's critique): the line under the bold name says "Ended", not "<Spell> ended"; the ending's toast keeps "<Spell> ended" with its Light another action. 68-F2 and 68-F3 redrawn so; frame F still not approved.

## Sitting C and the build's departures

Held 2026-12-06 (Francis, M1 to M7); each departure below is as the code has it.

- **M1.** Screens 68-A, 68-B, 68-E and 68-F approved as built, except M2 to M7.
- **M2.** The prepared count is dots after the name (`src/ui/parts.tsx:1628`), not the frame's "×2".
- **M3.** An always-ready glimmer's cast does not close a new caster's first spells, and its toast says nothing of them (`src/modules/characters/magicState.ts:60`; `src/app/MagicTab.tsx:74`).
- **M4.** At-will glimmers show no dots; a pack with uses a day heads the group "Glimmers, <n> a day" and every glimmer shows its dots.
- **M5.** A spell's light in the party's light lines keeps the spell's capitals, "Wren's Spark of the Fen"; an item's stays in lower case (`src/modules/expedition/lightPlay.ts:83`).
- **M6.** A pinned glimmer with no uses a day reads "At will" (`src/app/player/PinnedSpells.tsx:35`).
- **M7.** 68-E stands as built (serif title, no "In short", link colour); creation's shared entry format is a separate loop (`docs/09-new/creation-entry-format-sitting-a.md`, cef-2).
- **A cast light keeps the light it replaced** (MG6, #668; technical). The light row gains `spell_id` and `before_cast` (two casts deep) and the item line keeps `fuel_left_seconds`, a torch's too; the toast's Undo gives the light back, relit from now with the time it had left (`supabase/migrations/20261206120000_magic_loop_cast_light.sql:32`, `:33`, `:149`; `light_light` `:193`). SB-9's "the torch keeps its time" is this.
- **The cast's Undo, both doors** (review fixes 1, 7, 8; technical). A character with no play row gets one at its first cast, on its own log line (`character_play.insert`, `supabase/migrations/20261206130000_magic_loop_cast_undo.sql:176`), so the log's Undo of that first cast is no longer refused. The light is given back only while the character still carries its line; otherwise they are left unlit and the line keeps the time. The log's Undo does the same through a trigger on `character_lights` (`:240`, `:252`).

## Further Notes

**Sitting B**: its rulings are in their own section, above.

**Assumptions carried from the rulings.** A cantrip picked at creation is already in the book. "Same as yesterday" includes a prepared group. No stored data changes for an existing character.

**The order inside the loop.** MG1 first. MG2 and MG4 after MG1, side by side (they share no file). MG3 after MG2, on Home One. MG6 after MG3, on Home One; its screen once frame 68-F is approved (done 2026-12-06). MG5 any time; its 07 line on `add` and `replace` waits for the Pack Creator's move.
