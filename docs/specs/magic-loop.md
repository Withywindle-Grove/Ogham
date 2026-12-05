---
status: written 2026-12-05, waits for sitting B. Written by the driver's worker from Francis's `/to-spec` of 2026-12-05 (the magic loop, step 2; no interview, everything ruled at sitting A). The test seams, as the driver set them under technical ownership: seam 1 the pure readers and views (an invented class with `spellcasting.known` and each `memorise` form; `magicTabLevels`, `prepareView`, `refillUses`); seam 2 the rendered Magic tab, Prepare and the trait pick step on the stand-in database, with the real commands and Undo; seam 3 the pack checker's notes; seam 4 the real-browser layout suite against page 68's frames, at 1180 × 820, the PC and 375, light and dark, Playwright at most `--workers=2`
loop: the magic loop (one spec)
rulings: docs/design/rulings/magic-loop-a-2026-12-05.md (mg-1 to mg-14, its Assumptions, Left open); 09 lines in docs/09-new/magic-loop-a.md. Earlier rulings read with them: G-49 and G-63 (09 2026-11-01: `spellcasting.known`), sp-1 (the Spell book's count line), mm-1 (a dot per casting, a spent row crossed out), ic-2 (Cast's `magic-palm` icon), stk-1 (the stacked button), fsr-1 (a new caster's first choice ready at once), lv-1 (a list level's word), G-213 (a trait entry's `abilities`), G-62 and G-204 (patrons replace a trait's spell swap)
intents: docs/intents/magic-loop-2026-12-05.md (accepted 2026-12-05)
mockups: december/68-magic-loop-sitting-a.html, frames 68-A1 to 68-E2; approved 2026-12-05: Francis the tablet and PC frames ("Approve but cast needs an icon-button"; the Cast picture confirmed), Claude the phone frames with the hit-points fix (mg-14). Frames 68-C1 to 68-C3 and 68-D4 (the level-up pick) are approved but not built here (mg-11)
order: after the three loops in flight (creation, encounter, player and pack); before the fixes loop. Builds on `main` as it stands. The pack move of mg-13 (the Pack Creator's) goes before 07 drops `add` and `replace`
estimate: 7 / 10 / 15 builder turns, low / likely / high, before review rounds (5 tickets expected)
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

**With uses a day** (mg-10; 68-A4). Where the pack sets `usesPerDay`, the row shows that many dots after the name. Cast hollows one. The last use crosses the row out ("Cast" under the name, as a spent spell is today) until the day returns. Undo fills the dot again.

**Prepared each day** (mg-2; 68-B1 to 68-B4). On the Magic tab the chosen glimmers show as a spell level does: "Glimmers, 3 a day", a glimmer chosen twice shown "×2", a cast one crossed out. In Prepare their group comes first: "Glimmers, 3 a day. 2 chosen", a stepper a glimmer, as a level is. "Same as yesterday" includes the group. The foot's count of empty slots counts its empty places too.

**Many glimmers on a phone** (critique 3; 68-D1). Past 8 rows the group folds behind "4 more", the sheet's fold.

**None at all** (68-D2, 68-D3). An always-ready class with no glimmer in its book shows no group. A prepared group with none in the book says "No glimmers to choose: none in your book."

**A trait's powers at the pick step** (mg-12; 68-E1, 68-E2). The entry the pick row opens gains a **Powers** heading after Rules: one line a power, "Frost breath, once a day", "Glimmer of ice, once a day. Casts Spark of the Fen", the spell's name a tap to its entry. The pick row is unchanged.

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
16. As that player, I want the row crossed out at its last use until the day returns, so that I do not cast one I no longer have.
17. As that player, I want the dots full again with the new day, as a power's uses come back, so that I do nothing by hand.
18. As a screen-reader user, I want the dots read as "2 of 3 left today" and Cast read as "Cast <spell>", so that I hear what a sighted player sees.

**Prepared each day (mg-2)**
19. As a player of a prepared caster, I want a glimmer group first in Prepare, "Glimmers, 3 a day. 2 chosen", so that I choose them as I choose my spells.
20. As that player, I want a stepper on each glimmer, so that I can choose one twice.
21. As that player, I want "Same as yesterday" to include my glimmers, so that one tap prepares everything.
22. As that player, I want the foot to count the glimmer places still empty, so that I know when I am done.
23. As that player, I want the chosen glimmers on my Magic tab as a level is shown, "×2" for one chosen twice, so that I see what is ready today.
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

## Implementation Decisions

**One reader for the rule (one shared rule, one function).** The first ticket adds one function, in the characters module beside the `known` count reader that creation's cantrip pick already uses. Given a class's `spellcasting` and a level, it returns: whether the class has a cantrip group; whether the group is always ready or prepared; its size at that level (from `memorise`: `"all"`, the block's number, a `byLevel` row's number, or the known count); `usesPerDay` if set; and the list level. Every later ticket reads only this function. The pack format has no TypeScript type for `known` today; the function owns its parsing and its defaults (mg-8: missing = always ready).

**The views.**
- `magicTabLevels` gains the cantrip group. Always ready: every book spell at the list level, from the book, not from the ready list. Prepared: the chosen ones, from the ready list, at the list level.
- The `Spell level` part draws the group. Its heading for an always-ready group is the level's word and "at will". It reuses the sheet's fold after 8.
- `prepareView` gains the group first, with the size from the shared reader. Its candidates are the book's spells at the list level. Today it builds groups from the slot counts from level 1, which is why level 0 is left out.
- `sameAsYesterday` and the foot's empty-slot count include the group.
- `magicOf`'s `perDay` stays slot-based. The cantrip group is not a slot.

**The commands.**
- **Choosing.** `chooseSpells` stores a chosen glimmer with its list level, as it stores a spell with its level. The ready list (`prepared`) then holds level-0 entries. `afterRest` moves them into `prepared` as it does today.
- **Casting a prepared glimmer.** `castSpell` as today: the server's `cast_spell` already accepts level 0 and counts against the ready list.
- **Casting an always-ready glimmer.** `cast_spell` refuses a spell that is not in the ready list ("That spell isn't ready."), and an always-ready glimmer is never in it. So the server needs one change, in a new migration: a cast of a book spell at the class's cantrip level, for a class whose group is always ready, is allowed and logged. With no `usesPerDay` it keeps no count. With `usesPerDay` it counts in `spells_cast` under the same `"<level>:<spell>"` key, with that many as the limit. The server cannot read the pack, so the client passes the limit, or the stored play row holds it; the ticket decides which and states it. This is ⚑ SB-1.
- **Undo** is `uncastSpell`, as today, a reversing event (hard rule 4).
- **The day returns.** The `usesPerDay` count clears at the new day as a power's `per: day` uses do (`refillUses`), through the night rest's existing path. No new command.
- **Logged.** An always-ready cast writes the same log line as a spell cast. If the migration adds a command, its row goes in `public.logged_commands` and its allowed and not-allowed cases in the permission cases.

**The trait pick step.** `traitHeadings` gains a **Powers** heading after Rules, from the entry's `abilities` (as `traitAbilitiesOf` already parses them): one line a power, its name, its uses in words (the sheet's `usesWords`), and "Casts <spell>" as a link to the spell's entry where `spellId` is set. The `EntryPanel` headings carry it; no new component. The pick row is unchanged.

**The pack checker.** In the checker's additions script: `knownNotes` warns on a `known` block at list level 0 without `memorise`, and checks a `byLevel` row's `memorise` as it checks the block's (`"all"` or a whole number of 1 or more). `gearAndSpellNotes` warns on a trait entry's `spells.add` and `spells.replace` with "not read: write a patron". Notes never change the exit code.

**Docs this spec carries** (the rulings defer them here).
- 05, Spells: Prepare and Cast (the cantrip group; Cast on an always-ready glimmer; uses a day).
- 06: the Magic tab and the Spell level part (the always-ready group, the dots, the fold); Prepare (its group first); the Trait pick step's entry (Powers); the Code columns.
- 07: `spellcasting.known` (the meaning of `memorise`, the `byLevel` row's `memorise`, the default). Trait-list entries: `add` and `replace` dropped, `spells.roll` kept, **after** the Pack Creator's move.
- 08: the magic loop's place; the level-up loop carries mg-3 (mg-11).
- `docs/pack-checker.md`: the two warnings.
- 11: G-49 and G-213 closed by this loop; G-62 after the pack move.

**Tickets expected (5).**
- MG1: the shared reader, the views and Prepare's group, with the pure tests (data and logic; no screen change until MG2).
- MG2: the Magic tab and Prepare on screen, always ready and prepared, with the rendered and layout tests (68-A1 to 68-B4, 68-D1 to 68-D3).
- MG3: the always-ready cast and uses a day: the migration, the commands, the dots, the day's refill (68-A4). Built on Home One (a cloud builder has no Postgres).
- MG4: the trait pick step's Powers (68-E1, 68-E2).
- MG5: the pack checker's two warnings and `docs/pack-checker.md`; 07's lines. Data and logic only.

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
- **The database test** (Home One): an always-ready cast is allowed and logged; with uses a day it stops at the limit; a player cannot cast for another's character; Undo reverses it.
- **Seam 3, the pack checker.** The two warnings and the `byLevel` `memorise` check in `scripts/pack-additions.test.mjs`, with invented packs.
- **Seam 4, the layout suite** (real browser, Chromium; WebKit on Home One). Page 68's built frames at 1180 × 820, 1440 × 900 and 375 × 812, light and dark: every target 44 px; Cast 88 × 55 and one size; no sideways scroll; axe clean; each frame saved to `layout-screens`. Prior art: `tests/layout/prepare.spec.ts`, `player-p2-spells.spec.ts`, `magic-pin-star.spec.ts`, `fullSheet.spec.ts`.
- Not tested here: the level-up pick (not built), the private packs (the Pack Creator's checker run).

## Out of Scope

- **The level-up's cantrip pick** (mg-3, mg-11; frames 68-C1 to 68-C3, 68-D4). Drawn and approved; built in the level-up loop beside Learn a spell. Until then a new cantrip has no way into the app.
- **The pack move** (mg-13): the supplement's cults to `patrons`, the zine's trait copies dropped. Pack work for the Pack Creator. It goes before 07 drops `add` and `replace`.
- **A cast that starts a light or a timer.** mg-10 says Cast "starts what the spell brings". No spell or power starts a light today; the light is lit from the Player screen's light block. See Further Notes.
- Patron spell swaps (built, G-204). Runes and learned lists beyond `known` with `usesPerDay` (G-63, G-87). A cantrip's reversed form. Give a spell… (mp-19).
- The full sheet's Magic section stays as it is (critique 8).

## Sitting B

⚑ for Francis, one at a time. Each has a lean (A Builder, B Critic, Synthesis) and the tickets whose criteria it would change. No ticket is edited until he rules.

**⚑ SB-1, the always-ready cast on the server.** `cast_spell` refuses a spell not in `prepared` at that level (`20261113140000_dec_8a_magic_state.sql:38`); an always-ready glimmer is never there. Level 0 is in range; `prepared` has no level check; `chosen` has no SQL check.
- A: one new migration lets a level-0 book spell of an always-ready class be cast and logged, `usesPerDay` counted in `spells_cast` under `"0:<spell>"`.
- B: putting every always-ready glimmer into `prepared` at each rest needs no migration, but makes them look prepared and breaks "never crossed out".
- Synthesis: the migration, on Home One with its database test. Changes: MG3 (as written).

**⚑ SB-2, a cast that starts a light.** No spell or power starts a light; the pack format has no shape for it.
- Lean: out of this loop; a gap line in 11 ("a spell or power that brings a light or a timer"). Changes: MG3 (its 11 line, as written).

**SB-3, does Prepare's save take a level-0 choice? Answered: no, in the app.** `preparedProblem` (`playState.ts:153`) refuses any level under 1 ("There are no level 0 slots yet."); `chooseSpells` calls it (`magicState.ts:101`), and so do `prepareView`'s Same as yesterday and `chooseOneMore` (`magicView.ts:244`, `:256`). The database does not refuse it. No migration needed.
- A: MG1 lets `preparedProblem` (or a cantrip-aware twin) take level 0 up to the shared reader's group size.
- B: MG3's migration was named for it; that would wait two tickets and leave Prepare's group unsaveable in MG2.
- Synthesis: MG1 fixes it. Changes: MG1 (a criterion: a level-0 choice up to the group size saves; one over is refused with a reason), MG3 (drop "If MG1 found… the same migration fixes it"); the SB-3 criterion in MG1's pr-text is met here.

**⚑ SB-4, the once-a-day refill.** `refillUses` (`magicView.ts:292`) has no caller. Powers are not broken: their uses sit in `character_play.uses_spent`; `restApply` (`nightRest.ts:60`) lists the names that come back (`per: rest` on ✓, `per: day` with a new day), and `full_rest` and `start_downtime` remove them on the server. `refillUses` is a pure mirror only. A cantrip's count in `spells_cast` is cleared by `afterRest`, at the caster's rest on ✓, not at the new day.
- A: count a glimmer's uses in `spells_cast`; they come back when the caster's spells do (the rest on ✓). No new path.
- B: mg-10 says "until the day returns"; a rest with no new day would refill them early. Counting in `uses_spent` and adding the glimmer to `restApply`'s `per: day` list matches the words, but mixes spell names with ability names in one key space.
- Synthesis: lean A; the Implementation line "through `refillUses`" becomes "with the caster's spells, at the rest". Changes: MG3 ("the new day refills" becomes "the rest refills"; no new ticket).

**⚑ SB-5, the usesPerDay limit's route and the stand-in database.** The server cannot read the pack. MG3 does not name the stand-in database (`src/testing/fakeDb.ts`, `castSpellRpc`, :5058).
- A: the client passes the limit with the cast; the server bounds it (a whole number, 1 up to the spell-level limit) and takes it only at level 0.
- B: a client could pass any limit; the play row holding it needs a writer at each rest. The risk is a player overspending their own glimmer: low stakes, logged.
- Synthesis: the client passes it. Changes: MG3 (a criterion: the stand-in's `cast_spell` gains the same rule; a database test for a limit out of bounds).

**⚑ SB-6, docs lines no ticket names.** 08 (the loop's place; the level-up loop carries mg-3) and 11 (G-49 and G-213 closed; G-62 after the pack move).
- Lean: MG5 takes them (it already holds 07 and the pack move's wait). Changes: MG5 (criteria: 08's line; 11's G-49 and G-213 closed; G-62 closed or listed Not done with the 07 drop).

**⚑ SB-7, other Implementation lines no ticket checks.**
- "`magicOf`'s `perDay` stays slot-based": lean MG1 (a test that the glimmer group adds nothing to `perDay`).
- "`cast_spell` already accepts level 0 for a prepared glimmer": lean MG3 (a database test: a prepared glimmer casts and crosses out).
- "The stand-in database gains what the migration adds": lean MG3 (SB-5).
- `knownNotes`' `byLevel` row check: lean MG5 (a test: a row's `memorise` of 0 or "some" is noted).
- Logged: `castSpell` and `uncastSpell` already have their `logged_commands` rows (`:131`); a new command only if MG3 adds one. No change.

## Further Notes

**Sitting B**: the ⚑ are in their own section, below.

**Assumptions carried from the rulings.** A cantrip picked at creation is already in the book. "Same as yesterday" includes a prepared group. No stored data changes for an existing character.

**The order inside the loop.** MG1 first. MG2 and MG4 after MG1, side by side (they share no file). MG3 after MG2, on Home One. MG5 any time; its 07 line on `add` and `replace` waits for the Pack Creator's move.
