---
status: pending
milestone: the magic loop, sitting A (mg-1 to mg-6, ⚑ 1 to ⚑ 7): cantrips after creation and at level-up (G-49), a trait's powers at the pick step (G-213), the old trait-entry spell form (G-62)
absorbed-into: `docs/09-new/magic-loop-a.md` (the 09 lines); `docs/11-modelling-gaps.md` (G-49, G-62, G-213 statuses); `docs/design/mockups/index.md` (page 68, drawn, not approved). Not yet absorbed: 05, 06 and 07, which wait for Francis's rulings on ⚑ 1 to ⚑ 7 and his approval of page 68, then the loop's spec
supersedes: none. mg-2 adds to 09 2026-11-01 (G-49, G-63: `spellcasting.known`, list level 0) and keeps it; sp-1 (09 2026-11-10, "Spell book: 1 spell, 3 cantrips") and sr-4 (06, Magic section) stand
---

# The magic loop: sitting A, 5 December 2026

Compiled by the designer as a studio worker from the driver's scope talk with Francis (5 Dec 2026). His answers are quoted exactly; the intent is `docs/intents/magic-loop-2026-12-05.md`. Where he did not say, it is a ⚑ with a lean (A — Builder, B — Critic, Synthesis), never a decision.

**Mockup:** `docs/design/mockups/december/68-magic-loop-sitting-a.html` (page 68: the Magic tab and the full sheet with cantrips always ready; the same prepared, with Prepare; the level-up step; messy data; the trait pick step with a power). Tablet landscape first, then the PC, then the phone. Not approved.

**Words in this file.** "Cantrip" here means a spell at the list level `known.listLevel` names (0 by default). On screen the app never writes "cantrip": it writes the list's word for that level, else "Level 0" (lv-1). The drawings use an invented list whose level 0 is "Glimmer" / "Glimmers".

## mg-1. The loop and its order (Q1, Q4)

Francis: "Before the fixes loop. Tell driver to talk to me about it."; Q1: "Build cantrips, what do you mean by cult spell swap, recheck the app"; Q4: "A".

- This loop: cantrips after creation (mg-2), new cantrips at level-up (mg-3), and two checks (mg-4, mg-5).
- Patron spell swaps are built (G-204, #636) and are out.
- Order: after the three loops in flight, before the fixes loop. The design starts now; the build waits its turn.

**Docs to update:** 08 (the loop's place in the line). 09: the mg-1 line.

## mg-2. Cantrips in play: the pack says which (Q2)

Francis: "C".

| The pack says | On the Magic tab | In Prepare |
|---|---|---|
| Always ready | Every known cantrip, under the list's word for the level ("Glimmers, at will"), each with Cast; nothing to prepare | Nothing: the group is not shown |
| Prepared each day | The chosen ones, under "Glimmers, 3 a day", as a spell level is shown | Its own group first, "Glimmers, 3 a day. 2 chosen", a stepper a cantrip, as a level is |

- The full sheet's Magic section is as today: the Spell book counts them apart (sp-1, "Spell book: 1 spell, 3 glimmers").
- What the driver's recheck called "nothing shows them" is the Magic tab and Prepare: `magicOf` puts them in the book, but Prepare chooses by slot level from 1, so a level-0 spell can never be ready or cast. The full sheet does show them.
- Where the pack says it: ⚑ 1. What the app does when it says nothing: ⚑ 2. How a prepared group's size grows: ⚑ 3. Cast for an always-ready cantrip: ⚑ 4.

**Docs to update:** 05 (Spells: Prepare, Cast); 06 (the Magic tab; Prepare); 07 (`spellcasting.known`, after ⚑ 1 to ⚑ 3). 09: the mg-2 line.

## mg-3. New cantrips at level-up (Q3)

Francis: "A".

- When the pack's known count at the new level is higher than at the old one, the level-up asks the player to pick the difference, from the same list and with the same picker as creation's ("Glimmers: pick 1"), beside **Learn a spell** (05, Level up, E43).
- The picks join the book, as creation's do. In a prepared group the new ones can be chosen at the next Prepare.
- **The finding:** no level-up flow is built (06, Level-up preview: Code "—"; a level changes today by editing it). Where this step is built is ⚑ 5.

**Docs to update:** 05 (Level up: Additions); 06 (Level-up preview). 09: the mg-3 line.

## mg-4. Check: does the trait pick step show a power? (G-213)

**No.** The sheet shows a picked entry's powers with their uses and Casts link (`CharacterSheet.tsx`). Creation's trait pick step (`TraitListStep.tsx`) opens the entry with `traitHeadings` (`traitLists.ts`): Roll, In short, Rules, Starts with, Money, Spell. Nothing reads `entries[].abilities` there. The pack puts the whole rule in the entry's notes (G-213), so the words are there under Rules, but not the power's name, its uses, or the spell it casts. Proposal: ⚑ 6, frame 68-E.

**Docs to update:** 06 (Trait pick step's entry), after ⚑ 6. 11 G-213: "pick step not showing the power" noted. 09: the mg-4 line.

## mg-5. Check: the old trait-entry spell form (G-62)

**07 still describes it** (Trait-list entries that grant gear or spells: `spells: { add?, replace? }`, "M7's spell step applies it"), and `pack:check` still accepts it. Nothing in the app reads `add` or `replace`; `spells.roll` (G-96) is read and stays.

**The Pack Creator's answer, through the driver (5 Dec):** three private packs still use it. One supplement's cults keep their spells only there (it has no `patrons`), so today **those cult spells reach no player**. The zine has both forms, the same gods also as `patrons`. What to do: ⚑ 7.

**Docs to update:** 07 and 11 G-62, after ⚑ 7. 09: the mg-5 line.

## mg-6. Page 68

Drawn for the loop's sitting A, with the critique's findings beside it (by hand: the `impeccable` skills are not installed in this worktree). Its tablet and PC frames are Francis's to approve; the phone frames are Claude's, from the audit beside them.

**Docs to update:** `design/mockups/index.md` (done). 09: the mg-6 line.

## ⚑ 1. Where the pack says "always ready" or "prepared"

**A — Builder.** The format already has the field: `spellcasting.known.memorise?: "all" | <n>` (07, G-49, 2026-11-01), accepted by `pack:check` and read by nothing. Give it the meaning: `"all"` = every known cantrip is always ready; a number = prepared each day, that many.

**B — Critic.** "memorise: all" could be read as "all of them are memorised each morning", which is a prepare, not at will. A word that says what the table sees is clearer (`ready: "always" | "daily"`). And a fixed number cannot grow with level (⚑ 3).

**Synthesis (lean).** Keep `memorise`, since packs and the checker already have it, and say its meaning in 07 in one line: `"all"` = always ready, cast at will (with `usesPerDay`, each has that many a day); a number = prepared each day in its own group, that many a day. No new field. The Pack Creator checks which packs set it and how.

## ⚑ 2. When the pack says nothing

**A — Builder.** Always ready: no Prepare step, fewest taps (the prime directive).

**B — Critic.** 07's sentence "memorised beside the slotted spells" was written with packs that meant prepared. A silent default may be the wrong one for them.

**Synthesis (lean).** Always ready, and `pack:check` warns on a `known` block at list level 0 without `memorise` ("say whether these are always ready or prepared"), so each pack author says it once.

## ⚑ 3. A prepared group that grows with level

**A — Builder.** `memorise: <n>`, one number for every level.

**B — Critic.** A caster who knows more cantrips at higher levels usually readies more too. One number cannot say that.

**Synthesis (lean).** A `byLevel` row may carry its own `memorise` (`{ level, count, memorise }`), read like `count` (the highest row at or under the level); the block's `memorise` number is the default. Without a number at all a prepared group's size is the known count.

## ⚑ 4. Cast on an always-ready cantrip

**A — Builder.** No Cast: the list is for reading only.

**B — Critic.** A cantrip can bring a light or a timer, and Cast is what starts them and logs it (mp-6). Without it the player tracks the light by hand.

**Synthesis (lean).** Cast stays on each row. It logs, starts what the spell brings and shows the toast with Undo, and the row is never crossed out. With `usesPerDay`, the row shows that many dots and Cast hollows one, as a power's uses do; the last one crosses it out until the day returns.

## ⚑ 5. Where the level-up step is built

**A — Builder.** This loop builds it, since Francis put it in this loop.

**B — Critic.** No level-up flow exists (no preview, no HP tiles, no Learn a spell). Building one step means building the preview's shell here (several days), which the parked level-up loop (cl-8) would then design again.

**Synthesis (lean).** Page 68 draws the step now, as a row of the level-up preview (R1 board, M7-2), for approval. It is built in the level-up loop, beside Learn a spell. Until then a new cantrip has no way into the app: Give a spell… (mp-19) is not built either. The other choice: this loop builds a small preview with only the spell rows (Learn a spell and the new cantrips). That gives Q3 sooner but costs about two to three days more.

## ⚑ 6. A trait's power at the pick step (from mg-4)

**A — Builder.** A **Powers** heading in the entry the pick row opens, after Rules: one line a power, "Frost breath, once a day. Casts Spark of the Fen". It is the sheet's words, read from `abilities`.

**B — Critic.** Rules already holds the whole text, so a second line repeats it. And the pick row's blurb is what the player scans, not the opened entry.

**Synthesis (lean).** Powers in the opened entry only (one line a power: its name, its uses in words, "Casts <spell>" as a tap to the spell's entry). The pick row is unchanged. A name the Rules text already starts with is still listed, because uses and the spell link are not in Rules. Words only, on a listed part (`EntryPanel` headings), with no new component.

## ⚑ 7. The old trait-entry form `spells: { add, replace }` (from mg-5)

**A — Builder.** The app reads it: a picked trait entry adds or replaces spells on the class's list, through the same `withSwaps` as a patron's swap.

**B — Critic.** Two shapes for one idea, two readers, and the zine would apply both forms twice for the same gods. Patrons (G-204) were built to replace it: their own step, their garb, their swaps in Prepare.

**Synthesis (lean): B, retire it.** The Pack Creator moves the supplement's cults to `patrons` and drops the zine's trait copies. 07 drops `add` and `replace` (keeping `spells.roll`), and `pack:check` warns on them ("not read: write a patron"). This costs pack work, not app work. Until the supplement is moved, its cult spells still reach no one, so the move goes first.

## Assumptions
- A cantrip picked at creation is already in the book (the step writes it last; `bookOf`, `firstSpells.ts`). No stored data changes for existing characters: an always-ready class shows them at once, and a prepared one chooses them at its next Prepare. Under fsr-1 a new caster's first choice is ready at once.
- "Same as yesterday" includes a prepared group.

## Left open (◈)
- Runes and learned lists (G-63, G-87 level bands) beyond what `known` with `usesPerDay` gives.
- A cantrip's reversed form.
