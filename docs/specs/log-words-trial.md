---
status: built, merged 2026-12-11 (PR #1102). Written 2026-12-11 from Francis's `/to-spec` in the project thread "/to-spec" (architecture pass 5, candidate 4). Seams: A and B agreed by Francis (card, 11 Dec 10:33 UTC). Tickets: parent #1081; LW1a #1085, LW1b #1086 (blocked by #1085), LW2 #1087 (blocked by #1086), LW3 #1088 (blocked by #1087)
loop: architecture pass 5, candidate 4: log words with their module, the trial (arch1-5, arch1-6, arch1-7 of 28 Nov, never specced until now)
rulings: docs/design/rulings/arch-pass-1-2026-11-28.md (arch1-5, arch1-6, arch1-7). Technical change to arch1-7: the trial module is messages, not requests (09-new, this branch)
intents: docs/intents/log-words-trial-2026-12-11.md
mockups: none: data and logic only. Every log line reads word for word as today
order: no blocker; any time. Shares `src/core/events.ts` and `src/core/commands.ts` with every loop that adds a command: the tickets add lines and take out only the three message cases, so a loop branch that merges main meets at most a small conflict at those lines
migrations: none. No stored data changes, no new command, no new event type, no permission case
callers counted: 2026-12-11 at f24709e2 (not tests): `describeEntry` (`src/core/events.ts`) is called by `LogView` and `LogLine` (`src/app/LogView.tsx`, two calls: the log list and the log page), `Statuses` (`src/app/Statuses.tsx`, a status's own line) and `stashWords` (`src/app/stashWords.ts`, a stash send's words). Only the two `LogView.tsx` calls ever print a message line. About 40 test files call it
---

# Spec: log words with their module, the trial

Every line of the log is written by one function in core, `describeEntry` (`src/core/events.ts`, from line 650 to the end of the file: 215 `case` labels in its switch). It knows every module's row shapes and words. So every new command edits this one shared file, and every loop in flight touches it. This spec gives a command a place for its own log sentence, in its own module, and moves one small module's sentences there as a trial. The other modules follow in a second spec, on Francis's word (arch1-6).

Nothing a person sees changes: every sentence reads word for word as today.

## Problem Statement

**One shared file holds every module's words.** `describeEntry` is about 1,460 lines in a 2,114-line core file. Each loop that adds a command adds a case there. Two loops in flight edit the same switch, and a merge of main into a loop branch often meets a conflict in it.

**Core knows the modules' rows.** The case for `message.send` reads the `messages`, `gm_messages` and `message_recipients` rows of the messages module (`src/core/events.ts`, the `message.send` case). Core is meant not to know a module's insides (hard rule 6); the log is the one place where it still does.

**A command has no place for its sentence.** The command definition (`Command`, `src/core/commands.ts`) holds a command's name, permission rule, run, log level and other parts, but not its sentence.

**"Word for word" cannot be proved today.** Tests read some sentences (`src/core/events.test.ts`, `events.travel.test.ts`, `events.encounter.test.ts`, `events.k28.test.ts`, `events.reassign.test.ts`, and some module tests), but no record lists one sentence for every case. A sentence that moved and changed would not be seen (arch1-7).

## Solution

1. **A record of every case.** One table holds, for each of the 215 case labels of `describeEntry` and for its last fallback ("Sam changed something."), one real log entry and the sentence it reads today. A test reads each entry and compares the sentence. A second test fails when a case label has no row. This record is written first, before any sentence moves, and every later ticket leaves it unchanged.
2. **A sentence slot on the command.** A command may give its own sentence. The registry keeps each command's sentence. Core asks the registry first; when the registry has no sentence for the entry's kind, or the sentence answers "not mine", core uses `describeEntry`'s own cases, as today.
3. **One module moved.** The messages module gives the sentences of `message.send`, `message.read` and the older kind `message.close`, word for word. Their three cases leave `describeEntry`.

From the merge, a new command writes its sentence in its own module. Old cases stay in core until the second spec moves them.

## User Stories

**Players and the GM**
1. As a player, I want every line of my log to read as it does today, so that nothing I know changes.
2. As the GM, I want every line of my log, my GM-only lines included, to read as it does today, so that the record of the campaign stays the same.
3. As the GM, I want my "sent everyone (burn after reading)" and "wrote to Wren (disappears once read)" lines to read as today, so that I still see who I wrote to and how.
4. As a player, I want "The GM sent you a message: …" to read as today, so that my own line keeps the message's words.
5. As a player, I want "Sam read a message" and "Sam read a message from the GM" to read as today, so that old lines in a long campaign still make sense.
6. As a player or the GM, I want an old log line (written before this change) to read as before, so that the change does not reach into the past.
7. As the GM, I want an Undo of a sent message to read as today, so that its line does not move.

**Builders**
8. As a builder adding a command, I want to write its log sentence beside the command, in its own module, so that I do not edit core's shared file.
9. As a builder in a loop that is still in flight, I want my new case in `describeEntry` to keep working after this merges, so that I do not have to move it now.
10. As a builder, I want the sentence to get the same helpers core uses today (who did it as "You" or a name, a name from an id, "the GM" words), so that my sentence reads in the app's voice without copying code.
11. As a builder, I want the sentence slot to say "not mine" for an entry its command wrote but core still words (an Undo line), so that I move only what I mean to move.
12. As a builder, I want one table that proves every sentence is unchanged, so that I can move a case and know at once if a word changed.
13. As a builder, I want the record to fail when someone adds a case without a row, so that the record stays whole until the second spec.
14. As a builder, I want the registry to refuse two sentences for the same kind of entry, so that two modules cannot both claim one line.
15. As a builder of the second spec, I want the trial's slot to fit a module with many cases, so that the rest move the same way.
16. As a builder, I want the rule "a new command writes its sentence in its module" in the docs a builder reads, so that I follow it without being told.

**Reviewers**
17. As a reviewer, I want the record unchanged by tickets 2 and 3, so that "word for word" is proved, not claimed.
18. As a reviewer, I want core to import no module for the sentences, so that hard rule 6 holds.
19. As a reviewer, I want no layout picture to change, so that I can see that nothing visible moved.
20. As a reviewer, I want each moved case's old tests to move with it, so that no check is lost.

## Implementation Decisions

**What is already built (no work)**
- The log's read and grouping: `loadLog` and `groupEntries` (`src/core/events.ts`), and the names a reader may read: `LogNames`, built by `loadLogNames` (`src/core/events.ts`). They do not change.
- The registry every module registers its commands with: `createRegistry` (`src/core/commands.ts`), and the app's one registry: `createAppRegistry` (`src/app/commandRegistry.ts`), shared as `registry` (`src/app/services.ts`). `LogView.tsx` already imports `registry`.
- The messages module's registration: `registerMessages` (`src/modules/messages/index.ts`) registers `MESSAGE_COMMANDS` (`sendMessages` = `message.send`, `readMessages` = `message.read`, `src/modules/messages/messages.ts`). `message.close` is an older kind: no command writes it now, but old lines carry it.
- Modules may import `src/core/events.ts` and `src/core/commands.ts` (`ALLOWED_CORE_FILES`, `eslint.config.js`).

**LW1. The record of every case** (arch1-7; ticket 1)
- A table in `src/testing/` (beside `permissionCases.ts`, the prior art for one table read by a test): one row per case label of `describeEntry`'s main switch, and one row for the last fallback. A row holds the case label, one log entry (its events, as `groupEntries` makes them), the reader's names, and the sentence as `describeEntry` reads it at the ticket's base.
- Labels that share one body (falling through) have a row each.
- Where a case has several branches, one row is enough (arch1-7: "one real sentence for each case"); a case that tests already cover in more branches keeps those tests where they are.
- A test reads each row through `describeEntry` and compares the sentence exactly. It runs with the app's registry (`createAppRegistry`), so that after tickets 2 and 3 the same rows read through the registry's sentences.
- A second test reads the case labels of `describeEntry`'s main switch from the source of `src/core/events.ts` and fails when a label has no row, or a row names a label that is not there. The second spec's last ticket removes it with the switch.
- Entries use invented names only (hard rule 2): "Wren", "Priya", "Bog lurker", "Lantern Warden".
- The sentences are written into the table as they read at the base, never edited to pass. A row that cannot be built (a case no entry can reach) is reported in the ticket's `pr-text.md` as a departure, not skipped silently.

**LW2. The sentence slot** (arch1-5, arch1-6; ticket 2)
- `Command` gains an optional `describe(entry, words)`: it answers the sentence, or null for "not mine, ask core".
- `words` is a small set of core's helpers, made once per entry by core and typed in `src/core/events.ts` (named `LogWords`): the names (`LogNames`), `who` ("You", a name, "Someone", or none), `by(sentence)` ("Priya sent …."), `gm` ("You" or "Your GM"), and `named(map, id, fallback)`. Only what the messages sentences use is added now; the second spec adds the rest as modules need them, never a copy of a helper.
- The registry keeps one sentence per kind of entry. `register` takes a command's `describe` under its name. A module may also give a sentence for an older kind that no command writes now (`message.close`), with one new registry call for that. A second sentence for one kind throws, as a second command of one name does today.
- The registry answers `sentenceOf(kind)`: the sentence function, or none.
- `describeEntry(entry, names, sentences?)`: a new optional third part, the registry (or anything with `sentenceOf`). Core asks it first for `entry.main.type`; a string ends there; none or null goes on to the switch as today. Core never imports a module (hard rule 6): the registry comes in from the caller.
- The two calls in `src/app/LogView.tsx` pass `registry`. `Statuses.tsx` and `stashWords.ts` pass nothing: they never print a message line (callers counted, above). A test that calls `describeEntry` with two parts keeps working.
- An Undo's line stays in core: its entry's kind is the Undo's, not the message's, so the slot is never asked for it.
- The generated command list (`docs/generated/commands.md`) does not change.
- Docs: `docs/02-architecture.md` (the registry's parts) gains "a command's log sentence"; `CLAUDE.md` "Commands", the "New command" line, gains "write its log sentence in its own module (`describe`), not in `describeEntry`"; `docs/12-coding-standards.md` gains the same rule as one judgement line for review. The record (LW1) is unchanged by this ticket.

**LW3. The messages module moves its sentences** (arch1-6, the trial; ticket 3)
- `message.send`, `message.read` and `message.close` get their sentences in the messages module, word for word as the three cases in `src/core/events.ts` read them at the base, branch by branch: a player's line to the GM, the GM's line to named characters ("wrote to …", "(disappears once read)", a picture's name), the GM's send to everyone or a count ("(burn after reading)", "(kept in Handouts)"), and the reader's own line ("The GM sent you a message: “…”." from `names.messages`).
- `sendMessages` and `readMessages` give them through `describe`; `registerMessages` gives `message.close`'s through the registry's older-kind call.
- The three cases leave `describeEntry`'s switch, and their three rows in LW1's label test move to "given by a module" (the record's rows stay and still pass, through the registry).
- The `message.send` test in `src/core/events.test.ts` ("the GM's Send line keeps the text …") moves to the messages module's tests, unchanged in what it checks.
- The record (LW1) is unchanged by this ticket.

**Technical (Claude's, logged in 09-new)**
- The trial module is messages, not requests (arch1-7 named requests): the scene loop edits `src/modules/requests` now; no open branch edits `src/modules/messages` or the message cases (checked 11 Dec at f24709e2 against every remote branch). Messages has three cases, and `message.send` reads a row's shape, so it tries the slot's shape.
- The registry is passed to `describeEntry`, not held by core: core keeps no module state, and the about 40 test files that call `describeEntry` with two parts are untouched.

## Testing Decisions

- A good test here reads a log entry and checks the sentence a person would read: never which function wrote it, nor how the registry stores it.
- **Seam A, the record** (LW1): log entries in, sentences out, through `describeEntry` with the app's registry. One seam for all three tickets: ticket 1 writes it, tickets 2 and 3 must leave it passing unchanged. Prior art: `src/testing/permissionCases.ts` and its tests (one table, run by a test, against the app's registry).
- **Seam B, the registry** (LW2): `createRegistry` with a made-up command in `src/core/commands.test.ts` (prior art: its tests of `register`, `can` and `logLevel`): a command's sentence is used first; null falls back to core; a kind with no sentence falls back; a second sentence for one kind throws; an older kind's sentence is used.
- The moved `message.send` test and the module's own tests read the sentence through the messages module's registration (prior art: `src/modules/messages/messages.test.ts`).
- No layout spec, smoke test or database test changes: nothing visible or stored moves. `npm run check` is the gate; the layout run is not needed for these tickets.
- Test files are written with the Edit or Write tool only.

## Out of Scope

- Moving any other module's sentences (the second spec, on Francis's word; arch1-6).
- Changing any sentence's words, the log's grouping, which lines a reader may read, or the log's look.
- The other log helpers in core (`encounterAnswerLine`, `packUpdateLists`, the purse and find words): they move with their modules in the second spec.
- Old lines' kinds other than `message.close`.
- The library module's own `describeEntry` (`src/modules/library/describe.ts`): a different function of the same name, which describes a pack entry, not a log line. It is not touched.
- Any migration, database change or permission case.

## Further Notes

**Seams** (agreed by Francis, card, 11 Dec): A, the record of every case through `describeEntry` with the app's registry (new table, beside the permission cases); B, the registry's own tests (existing, `src/core/commands.test.ts`). The fewer the better: A carries all three tickets; B only checks the registry's new parts.

**Sitting B questions:** none expected. The words do not change and nothing is drawn. Claude's technical choices are in Implementation Decisions.

**Proposed tickets** (for `/to-tickets`):
1. LW1, the record (no blocker). Large: 216 rows. If it does not fit one worker, split by the label's first word (character, inventory, place … / the rest), each half its own ticket, both before LW2.
2. LW2, the slot (blocked by LW1).
3. LW3, the messages module (blocked by LW2).
All three: mockup none: data and logic only; no migration; cloud threads.

**Clashes:** every loop that adds a command edits `src/core/events.ts` and `src/core/commands.ts`. LW1 adds files only. LW2 adds lines to both. LW3 takes out the three message cases (about 25 lines). A loop branch that merges main after LW2 meets a small conflict at most; its own new cases keep working through the fallback. After LW2 merges to main, a loop's new command should use the slot; a case already written on a loop branch may stay until the second spec.
