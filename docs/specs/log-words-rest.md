---
status: built, merged 2026-12-21 (PR #1540). Written 2026-12-20 from Francis's "Go" (architecture pass 6, ap6-3) in the project thread "Write spec for remaining log wording". Seams: A, B and C agreed by Francis (card, 21 Dec 00:39 UTC). Parent issue #1513; draft pull request #1514. Tickets (Francis's `/to-tickets`, 21 Dec): LW4 #1519, LW5 #1520, LW6 #1521 (blocked by #1519, #1520), LW7 #1522, LW8 #1523, LW9 #1524, LW10 #1525, LW11 #1526, LW12 #1527, each blocked by the one before
loop: architecture pass 6, candidate 1: the second log-words spec (arch1-6) and the undo kind (ap5-14)
rulings: docs/design/rulings/arch-pass-6-2026-12-20.md (ap6-3, ap6-8, ap6-11); docs/design/rulings/arch-pass-5-2026-12-11.md (ap5-14); docs/design/rulings/arch-pass-1-2026-11-28.md (arch1-5, arch1-6, arch1-7). Technical changes to ap6-11 and ap6-3: 09-new, this branch
intents: docs/intents/2026-12-20-arch-log-words-rest.md
mockups: none: data and logic only. Every log line reads word for word as today
order: runs beside the shared-scenarios loop (ap6-8). The Scene advance loop (ap6-4) starts only after LW7 merges into `main` (see "Proposed tickets")
migrations: none. No stored data changes, no new command, no new event type, no permission case. The database's undo lists (`public.undoable_makings`, `public.undoable_deletions`) do not change
callers counted: 2026-12-20 at 97e765e3 (not tests). `describeEntry` (`src/core/events.ts`): `src/app/LogView.tsx` (two calls, with `registry`), `src/app/Statuses.tsx` (a status's own line, no registry), `src/app/stashWords.ts` (`stashToastWords`, a `find.give` line, no registry). 42 test files call it. The undo lists (`UNDOABLE_DELETIONS`, `UNDOABLE_MAKINGS`, `UNDOABLE_SPLIT`, `src/core/undo.ts`): `mayUndo` and `isJoin` in the same file; `mayUndo` is called by `src/app/LogView.tsx` and `src/modules/inventory/stashHistory.ts` (`stashHistory`); `src/testing/fakeDb.ts` reads the three lists; six database tests compare or read them (`supabase/tests/m5-clock`, `m8b-0-places-from-packs`, `dec-4c-move-between-places`, `m4b-undo-drop`, `dt-a-944-dungeon-turn`, `eb8-way-states`)
---

# Spec: log words with their module, the rest, and the undo kind

The log-words trial (`docs/specs/log-words-trial.md`, merged) gave a command a place for its own log sentence (`describe`) and moved the messages module's three sentences there. Since then the level-up, party XP, dungeon map and check commands also give their own. Every other module sentence is still in core's `describeEntry` (`src/core/events.ts`): about 200 case labels of 218. This spec moves the rest, module by module, word for word. It also puts each command's undo kind on its definition (ap5-14), so that core's hand-written undo lists go.

Nothing a person sees changes: every sentence reads word for word as today, and every Undo works as today.

## Problem Statement

**Core still holds the modules' words.** `describeEntry` is about 1,530 lines of a 2,302-line core file. Its main switch has 218 case labels. Only 21 are core's own (`campaign.*`, `company.*`, `invite.*`, `member.*`, `note.*`, `event.undo`). The rest word the inventory, characters, expedition, library and requests modules' lines. So each loop that adds a command to those modules can still meet a conflict in this one file, and core knows each module's rows (against the spirit of hard rule 6).

**Core names about 90 module commands for Undo.** `UNDOABLE_DELETIONS`, `UNDOABLE_MAKINGS` and `UNDOABLE_SPLIT` (`src/core/undo.ts`) list module command names by hand. A new command that makes a row must be added there, in the database's lists, and in the stand-in database; nothing on the command says so.

**So one command's parts sit in up to eight places:** its definition, its permission case, its log level, its sentence in core, the undo list in core, the database's list, the generated docs and the stand-in.

**Two app callers read the log with no registry.** `Statuses.tsx` and `stashWords.ts` call `describeEntry` with two parts. Today that works, because their kinds (`status.*`, `find.give`) are still in core's switch. Once those sentences move, these two callers would read "Someone changed something." This must be fixed before those sentences move.

## Solution

1. **Shared helpers first.** Core's helpers that the cases of more than one module use (a character's name, an item's words, a status's name, and the like) join `LogWords`, the set a command's sentence gets. A helper only one module uses moves with that module. No helper is copied.
2. **Every app caller passes the registry.** `Statuses.tsx` and `stashWords.ts` pass `registry`, as `LogView.tsx` does. At the end, a test fails when an app caller leaves it out.
3. **Each module moves its cases.** One module per ticket (ap6-11); the expedition module, the largest, in two tickets. A command's case goes to its `describe`; a kind no command is named for goes to `registerKind`. Before a case moves, every sentence it can read has a test, written at the base.
4. **Each command names its undo kind.** The command definition gains an optional undo kind: it makes a record Undo marks undone, it deletes a thing Undo puts back, or it splits a stack Undo merges back. The registry builds the lists from the commands. Core's hand lists go. One database test checks the registry's lists against the database's.
5. **Core keeps only its own kinds.** At the end, `describeEntry`'s switch holds only the kinds of commands defined in core, and `event.undo`.

## User Stories

**Players and the GM**
1. As a player, I want every line of my log to read as it does today, so that nothing I know changes.
2. As the GM, I want every line of my log, my GM-only lines included, to read as it does today, so that the record of the campaign stays the same.
3. As a player, I want an old line (written months ago) to read as before, so that the change does not reach into the past.
4. As a player, I want a status's "set by" line on its pop-up to read as today, so that I still see who put it on me and how.
5. As a player, I want the stash toast ("Your GM put Lamp oil ×8 in the party stash.") to read as today, so that the toast still names what arrived.
6. As the GM, I want my travel, clock, light, rest and place lines to read as today, so that a session's record reads the same.
7. As a player, I want my pack lines (adds, drops, gives, purses, charges, reveals) to read as today, so that I can still follow where my things went.
8. As a player, I want my character lines (HP, spells, sheet changes, portrait) to read as today.
9. As the GM, I want my setting rules and homebrew lines to read as today.
10. As a player, I want my requests and the GM's answers to read as today.
11. As a player, I want Undo on every line that offers it today to still be offered, and no Undo on a line that offers none today, so that I can trust the button.
12. As the GM, I want an Undo of a drop, a give, a split stack, a clock move or a made record to work exactly as today, so that a mistake at the table is still one tap to fix.
13. As a player, I want the stash's history to offer Undo on the same lines as today.

**Builders**
14. As a builder adding a command, I want its sentence and its undo kind on its own definition, so that I edit only my module.
15. As a builder, I want core's shared word helpers in `LogWords`, so that my sentence reads in the app's voice without a copy.
16. As a builder, I want a helper that only my module uses to live in my module, so that core does not grow.
17. As a builder moving a case, I want a test for each sentence the case can read, written before the move, so that a word that changes in the move fails a test.
18. As a builder moving a case, I want the record (`logRecordTable*.ts`) to stay unchanged and passing, so that I know the move kept each kind's sentence.
19. As a builder, I want the record's label check to accept a moved kind without a hand-edited list, so that tickets do not all edit one line.
20. As a builder, I want the registry to refuse a second undo kind or sentence for one kind, so that two modules cannot claim one line.
21. As a builder, I want the registry to give the undo lists, so that the app, the stand-in database and the database tests read one source.
22. As a builder, I want one database test that compares the registry's lists with the database's, so that a command added to one and not the other fails.
23. As a builder in a loop in flight, I want my own new case in `describeEntry` to keep working until it is moved, so that I do not have to move it now.
24. As a builder of the Scene advance loop, I want the expedition module's sentences out of core before I start, so that we do not both edit its command files.

**Reviewers**
25. As a reviewer, I want each ticket's tests for its sentences committed before its move commit, so that "word for word" is proved, not claimed.
26. As a reviewer, I want core to import no module for words or undo kinds, so that hard rule 6 holds.
27. As a reviewer, I want no layout picture and no database row to change, so that I can see that nothing visible or stored moved.
28. As a reviewer, I want each moved case's old tests to move with it, so that no check is lost.
29. As a reviewer, I want at the end a test that fails if a module's kind is put back in core's switch, so that the work stays done.

## Implementation Decisions

**What is already built (no work)**
- The sentence slot: `Command.describe`, `Command.describeUndo`, `registerKind(kind, { describe })`, `sentenceOf`, `undoSentences` (`src/core/commands.ts`, `createRegistry`); `LogWords`, `LogSentence`, `LogSentences` and the registry asked first in `describeEntry` (`src/core/events.ts`).
- The record: `src/testing/logRecordTableA.ts`, `logRecordTableB.ts`, `logRecordTableLevelUp.ts`, read by `src/testing/logRecordReads.test.ts` through `describeEntry` with `createAppRegistry()`. Its label test reads the main switch's labels from the source and today lists the 16 kinds a module gives by hand (`givenByModule`).
- Kinds already given by a module (not in the switch): `check.record`, `message.*`, `place.addGrid`, `map.*`, `party.step`, `party.place`, `xp.*`, `level.give` and the other level-up kinds (`src/modules/characters/levelLogWords.ts`, `partyXp.ts`, `src/modules/expedition/dungeonMaps.ts`, `reminderPlay.ts`, `src/modules/inventory/stashDivide.ts`, `inventory.ts`).
- The database's lists: `public.undoable_makings`, `public.undoable_deletions`; `inventory.move` is named in `private.undo_body`. They do not change.

**Which kinds stay in core (a technical change to ap6-11)**
- A kind stays in `describeEntry` when its command is defined in core: `campaign.*`, `company.*`, `invite.*`, `member.*` (`src/core/campaignCommands.ts`), `note.*` (`src/core/notes.ts`), and `event.undo` (`src/core/undo.ts`).
- `session.start`, `session.end` and `session.setNumber` move with the expedition module (LW6): their commands are defined there (`src/modules/expedition/play.ts`). ap6-11 named `session.*` as core's; the test is where the command lives, so they move. Logged in 09-new.

**LW4. Shared helpers and the callers** (no blocker)
- Count which of `describeEntry`'s inner helpers (`character`, `item`, `counted`, `pieces`, `carrier`, `packOf`, `backWith`, `lightName`, `statusName`, `company`, `field`, `thing`, the purse helpers, and the others above the main switch) and which top-level helpers (`newPowers`, `factPhrase`, `hiddenAgainPhrase`, `withThe`, `possessive`, `listWords` and the like) the cases of more than one module use. Modules: by where each label's command is defined. List the count in `pr-text.md`.
- Each helper used by more than one module's cases, or by core's own cases and a module's, joins `LogWords`, made once per entry by `describeEntry`, with the same behaviour. Core's own cases read it from the same place. A helper only one module's cases use stays where it is until that module's ticket moves it.
- `Statuses.tsx` and `stashWords.ts` pass `registry` (from `src/app/services.ts`) to `describeEntry`.
- The record's label test stops listing the moved kinds by hand: it keeps `missing: []`, `unknown: []`, `inBoth: []`, `fallbacks: 1` and the floor of 215, and checks that every kind the registry gives has a row. So no later ticket edits that test.
- The record tables do not change.

**LW5. The undo kind, expanded** (no blocker; may run beside LW4: no shared file). Expand and contract: the commands' undo kinds come in beside core's lists; each module ticket moves its own names; LW12 removes the lists.
- `Command` gains `undo?: readonly UndoKind[]`, with `UndoKind = 'making' | 'deletion' | 'split'`. Left out: none. A command may give more than one (`time.advance`, `time.advanceBy`, `camp.fuel`, `camp.cook`, `camp.eat` and `place.moveOn` are both a making and a deletion today).
- `registerKind(kind, parts)` gains the same `undo` part, for a kind no command is named for (`light.burnOut`, and any list entry whose command has a built name, such as the piece shows; the ticket checks each).
- The registry answers `undoKinds()`: `{ makings, deletions, split }`, each sorted. More than one `split` throws (Undo's merge-back names one command). A kind given twice throws, as a sentence does.
- The registry's `undoKinds()` answers, while core's lists still hold names, the commands' own kinds together with the names still in core's lists. The messages module's one name (`message.send`) moves here. The other names move in the module tickets (LW6 to LW11), each to its own definition, with its comment (which ruling made it undoable), and each leaves core's list in the same ticket.
- `src/core/undo.ts`: `mayUndo(type, events, kinds)` and `isJoin(type, event, kinds)` take the lists as a part; core imports no module. Until LW12 the part defaults to core's lists, so the tests that call `mayUndo` with two parts are untouched until then. `isJoin`'s own `inventory.add` name stays in core (◈ out of scope here).
- Callers: `LogView.tsx` passes `registry.undoKinds()`; `stashHistory` gets the lists in its context from `StashScreen.tsx` (`loadStashHistory`'s caller); `src/testing/fakeDb.ts` reads them from `createAppRegistry().undoKinds()`. 15 files in all, counted 21 Dec.
- The database tests: one test compares `undoKinds().makings` with `public.undoable_makings` and `undoKinds().deletions` with `public.undoable_deletions`. The other tests' copies of that comparison fold into it; their own checks that a named command is undoable read the registry (6 files, as core's lists shrink from LW6 on). It runs in CI's database job (a cloud thread runs no database command).
- `docs/02-architecture.md` (the registry's parts) and `CLAUDE.md` ("New command") gain "its undo kind on its definition, and its row in the database's list in a new migration".

**LW6 to LW11. Each module moves its cases** (one module per ticket; the shape is the same for each)
- Before the move: each `return` in the ticket's cases that no test reads today gets a test, the sentence written as it reads at the ticket's base, in its own commit before the move commit. The record's one row per kind does not prove a case with several sentences. The count of returns and of new tests goes in `pr-text.md`.
- The move: each case goes to its command's `describe`, word for word; a kind no command is named for goes to `registerKind(kind, { describe })` in the module's registration. A helper only this module uses moves into the module. The case leaves the switch.
- The tests for those cases in `src/core/events*.test.ts` move beside the module's commands, unchanged in what they check.
- The module's names in core's undo lists move to its definitions (`undo`), with their comments, and leave core's lists (LW5).
- The record does not change and still passes.
- The ticket's kinds, by area (each label's command decides; a label found in the wrong group is moved by the ticket that owns its command, and said in `pr-text.md`):
  - **LW6, expedition, part 1, the clock and the party:** `time.*`, `light.*` (with `light.burnOut`), `status.*` (with `status.timerEnd`), `rest.*` (with `rest.applied`, `rest.taken`), `marching.*`, `session.*`, `calendar.*`, `expedition.*`, `downtime.*`, `town.outDay`, `town.activeNight`, `town.reset`, `reminder.*`, `check.*`, `tables.*`, `encounter.*` (with `encounterAnswerLine`), `party.chooseGroup`, `party.joinUp`, `turn.*`, `turnAction.*`. About 270 lines.
  - **LW7, expedition, part 2, places and travel:** `place.*`, `placeRule.*`, `placeKnowledge.*`, `town.showPlace`, `town.openPlace`, `town.showPiece`, `town.hidePiece`, `travel.*`, `activity.*`, `way.*`, `door.*`, `find.give`, `find.undo`. About 300 lines. **The Scene advance loop (ap6-4) starts only after LW7 merges into `main`.**
  - **LW8, inventory:** `inventory.*`, `item.*`, `purse.*`, `rule.skipped`, `load.tier`. About 240 lines.
  - **LW9, characters:** `character.*`, `sheet.*`, `field.*`, `creation.*`. About 210 lines.
  - **LW10, library:** `library.*`, `rules.*`, `homebrew.*`, `hook.seen` (with `packUpdateLists`, which `LogView.tsx` also reads: it moves to the library module and `LogView.tsx` imports it from there).
  - **LW11, requests:** `request.*`, `town.stay`, `town.askFor`.
- A ticket that finds a word that cannot move without changing stops and writes it in `pr-text.md`; it never changes the word.

**LW12. Core keeps its own, and the lists go** (blocked by LW11)
- A test fails when an app file (not a test) calls `describeEntry` without the registry. The registry stays an optional part, so the 37 test files that call it with two parts are untouched (a required part would touch them all).
- Core's undo lists go: `undoKinds()` answers only the commands' kinds, and `mayUndo` and `isJoin` take the lists as a required part. The tests that call them with two parts (6 files and `src/testing/logUndo.ts`, counted 21 Dec) pass the app registry's lists.
- A test reads the switch's labels and fails when one is not a kind of a command defined in core (or `event.undo`).
- Core's helpers no longer used go.
- `docs/02-architecture.md`: the log's words and the undo kinds are each command's; core words only its own kinds and the Undo line.

**Technical (Claude's, logged in 09-new)**
- The kinds that stay in core are those whose command is defined in core; `session.*` moves with expedition (above).
- The expedition module moves in two tickets, not one (ap6-11 says one module per ticket): it holds about 570 lines of cases, past what one fresh worker can move and test-first in one go. Both touch only the expedition module.
- `event.undo` stays in core whole, though some of its branches word module rows. Its branches are rules tried in order; moving them to the commands' `describeUndo` changes the order they are tried in. That is its own piece of work, not word for word (Out of Scope).
- The module tickets run one after another, not at once: they all take cases out of `src/core/events.ts` and tests out of `src/core/events.test.ts` (the project's rule: run at once only tickets that share no file).
- The undo kind is a list, not one value: six commands are both a making and a deletion today.

## Testing Decisions

- A good test here reads a log entry and checks the sentence a person would read, or reads a line's events and checks whether Undo is offered. Never which function wrote the sentence, nor how the registry stores it.
- **Seam A, the record and the sentences** (LW4, LW6 to LW12): log entries in, sentences out, through `describeEntry` with the app's registry. The record (`logRecordReads.test.ts`) is unchanged and passes after every ticket. Each module ticket first adds a test for each untested sentence of its cases, at the base; then moves; the tests pass unchanged. Prior art: `src/core/events.travel.test.ts`, `events.k28.test.ts`, `src/modules/messages/messages.test.ts`.
- **Seam B, the registry** (LW5, LW12): `createRegistry` with made-up commands in `src/core/commands.test.ts` (prior art: its tests of `describe` and `registerKind`): a command's undo kinds land in `undoKinds()`; `registerKind`'s too; a command with two kinds is in both lists; a second split throws; a kind given twice throws. `mayUndo`'s own tests (`src/core/undo.test.ts`) pass the lists in and keep every case they check today.
- **Seam C, the database's lists** (LW5): one database test, the registry's lists against `public.undoable_makings` and `public.undoable_deletions`. Prior art: the comparison in `supabase/tests/dec-4c-move-between-places.test.ts`.
- Rules tried in order: `describeEntry` asks the registry first, then the switch. A ticket that moves a kind whose old case sat before a fall-through or a shared body keeps a test where the two would give different answers.
- No layout spec, smoke test or database row changes: nothing visible or stored moves. `npm run check` is the gate; the layout run is not needed for these tickets.
- Test files are written with the Edit or Write tool only.

## Out of Scope

- Changing any sentence's words, the log's grouping, which lines a reader may read, or the log's look.
- Core's own kinds (`campaign.*`, `company.*`, `invite.*`, `member.*`, `note.*`) and the `event.undo` line, whole.
- `isJoin`'s `inventory.add` name (◈).
- Any migration, database change or permission case. The database's undo lists stay as they are.
- The library module's own `describeEntry` (`src/modules/library/describe.ts`): another function of the same name, which describes a pack entry.
- The Scene advance (ap6-4), its own loop after LW7.

## Further Notes

**Seams** (agreed by Francis, card, 21 Dec): A, the record and a test for each untested sentence before it moves; B, the registry's own tests; C, one database test for the undo lists. A carries every module ticket; B and C only LW5.

**Sitting B questions:** none expected. The words do not change and nothing is drawn. Claude's technical choices are in Implementation Decisions.

**Proposed tickets** (for `/to-tickets`). All: mockup none: data and logic only; no migration; cloud threads (LW5's database test runs in CI's database job).
1. LW4, shared helpers and the callers (no blocker).
2. LW5, the undo kind, expanded (no blocker; beside LW4).
3. LW6, expedition part 1 (blocked by LW4, LW5).
4. LW7, expedition part 2 (blocked by LW6). **The Scene advance loop starts only after this ticket's work is on `main`.**
5. LW8, inventory (blocked by LW7).
6. LW9, characters (blocked by LW8).
7. LW10, library (blocked by LW9).
8. LW11, requests (blocked by LW10).
9. LW12, core keeps its own, and the lists go (blocked by LW11).

Because the Scene advance waits for LW7 on `main`, the driver may open the spec's pull request to `main` after LW7, merge it on Francis's word, and run LW8 to LW12 as a second pull request from `main`. That is the driver's call at the time.

**Clashes:** every loop that adds a command to a module edits `src/core/events.ts` only if it writes a new case; from the trial on, a new command uses `describe`. LW5 edits `src/testing/fakeDb.ts` at its three reads of the lists; the shared-scenarios loop also edits that file (a small conflict at most, at the import and those three lines). Each module ticket adds an `undo` line to its commands named in core's lists. A loop in flight that edits those command files meets a one-line conflict.
