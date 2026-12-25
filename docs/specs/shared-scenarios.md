---
status: built, merged 2026-12-21 (PR #1534). Written 2026-12-20 from Francis's "Go" (architecture pass 6, the spec stage of the shared scenarios loop). Seams: one new seam, A (the scenario list and its two runners), agreed by Francis (card, 21 Dec 00:39 UTC: "Seam A only"). Tickets: #1528 to #1532
loop: architecture pass 6, candidates 2 and 4: the shared scenarios, started with the hidden-data rules, and the typed test-scene builder (arch3-1, started by ap6-1; ap6-2)
rulings: docs/design/rulings/arch-pass-6-2026-12-20.md (ap6-1, ap6-2, ap6-9, ap6-10); docs/design/rulings/arch-pass-3-2026-12-06.md (arch3-1)
intents: docs/intents/2026-12-20-arch-shared-scenarios-start.md; docs/intents/2026-12-06-arch-shared-scenarios.md
mockups: none: data and logic only. No player or GM can see the change
order: runs beside the log-words spec (ap6-8): the two share no file. Builders branch from a `main` that holds this spec
migrations: none. No stored data changes, no new command, no new event type, no permission case
counted: 2026-12-20 at 97e765e3 (main): `src/testing/fakeDb.ts` 8,763 lines; 439 files call `createFakeDb`; 2,317 lines push a raw row into a stand-in table (`tables.<name>.push(`) in 376 files; 12 lines in `docs/health/fakedb-drift.md`
---

# Spec: the shared scenarios, started with hidden data

The stand-in database (`src/testing/fakeDb.ts`) copies the real database's rules by hand. Screen tests, unit tests and layout pictures run on it. Nothing proves that the copy agrees with the real rules. This spec adds one list of scenarios. Each scenario is written once and runs on both databases: on the stand-in in `npm test`, and on the real database in the existing database job. The first scenarios are the five hidden-data rules where the drift count found the stand-in wrong or untested. Each scenario's given rows go through one typed builder, not raw table rows.

Nothing a person sees changes.

## Problem Statement

**A green test can rest on a rule the real database does not have.** Since 11 Dec, `docs/health/fakedb-drift.md` holds 12 faults where the stand-in and the real database acted differently. Four are hidden-data rules (hard rule 5). For example, the stand-in lets a player read a log line that holds a hidden part of a secret condition's status (`private.status_line_hidden`); the real database hides that line. A screen test of the players' log passes on data the real database never sends.

**Only four case tables run on both sides.** `permissionCases`, `placeTypeCases`, `renamedChoiceCases` and `optionDefaultCases` (`src/testing/`) each run in an app test and in a database test. No hidden-data rule has a table that runs on both.

**Test scenes write raw rows.** A test makes its campaign, characters and items by pushing table rows into the stand-in (2,317 lines in 376 files). The database tests write rows a second way (`supabase/tests/world.ts` and each test's own inserts). One column change edits hundreds of files, and a row shape that the real database refuses can live in the stand-in for weeks.

## Solution

1. **One scenario list.** A scenario says one rule in one plain sentence. It makes its given rows, runs commands and reads as named people (the GM, Player A, Player B, an outsider), and checks what each person reads and which log lines each person reads.
2. **Two runners, one scenario.** A runner in `npm test` runs every scenario on the stand-in. A runner in `npm run test:db` runs every scenario on the real database, in the existing database job (ap6-9). A scenario that passes on one side and fails on the other is the alarm.
3. **One builder for given rows.** The builder makes a campaign (with its GM and players), a character, an item, a place, a status and a file, each with invented defaults. It writes to the stand-in or to the real database. A scenario gives only the values its rule needs.
4. **The hidden-data rules first.** Five scenario groups: a file's visibility, an unidentified item's face, a secret condition's status line, a patch naming a secret condition, and a hidden line's earlier lines.
5. **The stand-in is fixed where a scenario fails on it.** The fix goes into a part split out of `fakeDb.ts`, one file per module, only where the fix touches the stand-in (arch3-1's split). No sweep.

## User Stories

**Players and the GM**
1. As a player, I want every screen to keep reading as it does today, so that nothing I know changes.
2. As the GM, I want every screen to keep reading as it does today, so that the campaign's record stays the same.
3. As a player, I want hidden things to stay hidden from me, so that the GM's secrets stay secret (hard rule 5); this spec proves it in more places, it does not change it.

**Francis (owner)**
4. As Francis, I want a test that passes to mean the real app behaves so, so that a green check can be trusted.
5. As Francis, I want no new dependency, so that hard rule 9 holds.
6. As Francis, I want the real-database run inside the existing database job, so that CI minutes grow by a few minutes a run, not by a new job (ap6-9).
7. As Francis, I want no migration and no stored data change, so that no MAIN push is needed.

**The builder of a scenario**
8. As a builder, I want to write a rule once and have it run on both databases, so that I never write the same check twice.
9. As a builder, I want one plain sentence on each scenario, so that a failure says which rule broke.
10. As a builder, I want to make a campaign with its GM, two players and an outsider in one call, so that every scenario starts the same way.
11. As a builder, I want to make a character with only the values my rule needs, so that defaults fill the rest.
12. As a builder, I want to make an item on a character with only the values my rule needs, so that defaults fill the rest.
13. As a builder, I want to make a place, a status and a file the same way, so that each kind of given row has one way in.
14. As a builder, I want the builder to answer typed handles (ids and the names it chose), so that my scenario never guesses an id.
15. As a builder, I want to run a command as a named person through the app's own command code, so that the scenario tests the path the app takes.
16. As a builder, I want to read as a named person through the app's own read functions, so that the scenario checks what that person's screen would get.
17. As a builder, I want to read the stored rows past the access rules, so that I can check what the database keeps (for example, a line that starts as its face).
18. As a builder, I want to undo a logged change as a named person, so that a scenario can check what an Undo puts back.
19. As a builder, I want a scenario to fail with its sentence and the side it ran on, so that I know whether the stand-in or the real database disagrees.
20. As a builder, I want each new scenario file picked up by both runners without editing a shared list, so that two tickets never edit the same index.
21. As a builder, I want an invented pack fixture with a secret condition and an item that starts unidentified, so that the hidden-data scenarios share one source of invented data (hard rule 2).
22. As a builder, I want each hidden rule tested in both directions (hidden, and shown or plain), so that a stand-in that hides everything fails too.

**The stand-in's keeper**
23. As the keeper of the stand-in, I want a scenario that fails on the stand-in to lead to a fix in the same ticket, so that drift never waits.
24. As the keeper, I want the fix in a part beside its module (one file per module), so that `fakeDb.ts` shrinks where the work is.
25. As the keeper, I want each fixed drift line in `docs/health/fakedb-drift.md` to name the scenario that would have caught it, so that the count shows what the scenarios cover (ap6-10).
26. As the keeper, I want app tests that relied on the old stand-in answer corrected to the real answer, and listed, so that no green test rests on a wrong copy.

**The reviewer**
27. As a reviewer, I want every stand-in change to name the migration or database rule it mirrors, so that cs-36 holds.
28. As a reviewer, I want the scenarios to read through the app's code (commands and load functions), never through raw selects of their own, so that a scenario tests what the app does.
29. As a reviewer, I want the database tests already written for these rules to stay, so that no check is lost.
30. As a reviewer, I want no layout picture to change unless the stand-in's correction changes what a scene holds, and any such change listed with its picture, so that a visible change is never silent.
31. As a reviewer, I want no file of `supabase/migrations/` touched, so that this loop needs no database push.

**Later work**
32. As a later loop, I want the builder usable from unit tests and the layout harness, so that old tests move onto it when touched.
33. As a later loop, I want to add a scenario for a new hidden-data rule in the same ticket as its migration, so that the rule starts on both sides.

## Implementation Decisions

**What is already built (no work)**
- The stand-in: `createFakeDb` (`src/testing/fakeDb.ts`) answers a `FakeWorld`: one `db` (the app's `Db` shape), its `tables`, `files`, `addPerson`, `addCampaign`, `addMember`, `addCharacter`, and `signInAs(userId)`, which changes the one signed-in person of its `db`.
- The real test world: `buildWorld` and `tearDownWorld` (`supabase/tests/world.ts`) make a GM, Player A, Player B, an outsider, a newcomer and a latecomer, each with a signed-in client (`Person.db`), and the secret-key client (`admin`), which skips the access rules. `tearDownWorld` removes every campaign the world's people made.
- The prior art for one table on both sides: `permissionCases` (`src/testing/permissionCases.ts`), run by `src/testing/permissionCases.test.ts` (stand-in) and by `supabase/tests/commands.test.ts`, "the app and the database agree" (real). Its `Who` type names the people.
- The app's command path: `runCommand` (`src/core/commands.ts`) with `createAppRegistry` (`src/app/commandRegistry.ts`); the person: `loadCurrentUser` (`src/core/currentUser.ts`); the log: `loadLog` (`src/core/events.ts`); Undo: `undoChange` (`src/core/undo.ts`); signed links: `src/core/files.ts`.
- The database job: `.github/workflows/check.yml`, job `database-shard`, runs `npm run test:db -- --shard=<n>/3` on a local Supabase. `vitest.db.config.ts` includes `supabase/tests/**/*.test.ts`. A change under `src/testing/` already makes every shard run (the `database_all` rule).
- Vite's `import.meta.glob` already runs in both test configs (prior art: `src/brand.test.ts`).

**SC-A. The scenario and its context** (ap6-1)
- A scenario is a plain object: its sentence (`says`), the database rule it holds the stand-in to (`mirrors`: a `private.*` function, a policy or a migration file, and the database test that proves it), and one async `run(ctx)`.
- `ctx` is the only seam between a scenario and a database. Its shape, as a decision (names may change in the build, the parts may not):

  ```ts
  interface ScenarioContext {
    build: SceneBuilder;                                   // SC-B
    who(who: Who): { userId: string };                     // the named people
    as<I, T, O>(who: Who, command: Command<I, T, O>, input: I): Promise<O>;  // runCommand as that person; fails the scenario on a refusal
    refused<I, T, O>(who: Who, command: Command<I, T, O>, input: I): Promise<void>; // expects 'not-allowed'
    read<T>(who: Who, load: (db: Db, user: CurrentUser) => Promise<T>): Promise<T>; // an app read function as that person
    stored(table: TableName, match: Record<string, unknown>): Promise<Row[]>;   // the stored rows, past the access rules
    undo(who: Who, eventId: string): Promise<void>;        // undoChange as that person
    side: 'stand-in' | 'database';                         // for the failure message only; a scenario never branches on it
  }
  ```

- A scenario never branches on `side`. A rule that the stand-in cannot hold yet is a failing scenario and a stand-in fix in the same ticket, never a skip.
- Expectations use vitest's `expect` inside `run`. A check of what a person reads looks for words (a true name, a secret effect) in the whole answer of the read, as the database tests' `leaksIn` does, and never for ids, which differ by side.
- One scenario file per group, named `<group>.scenario.ts`, in a new folder `src/testing/scenarios/`. Each exports a list of scenarios. Both runners find the files with `import.meta.glob`, so a new file needs no shared list.
- The invented pack fixture (a secret condition with hidden parts and levels, a plain condition, an item entry that starts unidentified with a face, and a magic category) lives in the same folder. Invented names only (hard rule 2).

**SC-R. The two runners** (ap6-1, ap6-9)
- **Stand-in runner:** one test file in `src/testing/scenarios/`, in `npm test`. Per scenario, a fresh `createFakeDb`, the named people added with `addPerson`, and a `ctx` whose `as` and `read` call `signInAs` for the person, then `loadCurrentUser` and the app function on the world's `db`. `stored` reads the world's `tables`.
- **Real runner:** one test file in `supabase/tests/`, in `npm run test:db`. One `buildWorld` for the file (its people are reused; each scenario makes its own campaign through the builder), `tearDownWorld` after. `as` and `read` use that person's own client; `stored` uses `admin`.
- Both runners use `it.each` over the scenarios, named by `says`, so a failure names the rule and the side.
- No change to `.github/workflows/check.yml`: the real runner is one more file in the database shards. The ticket reports the shard's time before and after.

**SC-B. The builder** (ap6-2)
- `SceneBuilder` has one call per kind: `campaign`, `character`, `item`, `place`, `status`, `file`. Each takes only the values a scenario sets and answers a typed handle (its ids and the values it chose).
  - `campaign()` makes the campaign, run by the GM, with Player A and Player B as players; the outsider is not a member.
  - `character(campaign, { owner, … })` makes an approved character (defaults: an invented name, HP, approval `approved`).
  - `item(carrier, { … })` makes a plain inventory line on a character (no pack entry). An item from a pack entry, hidden parts included, is made by the app's own command in the scenario (`addItem`), because the database makes its face (`private.copy_item_details`); a row written by hand would skip the rule under test.
  - `place(campaign, { … })` makes a plain place.
  - `status(character, { … })` makes a plain status. A status from a secret condition is made by the app's command, for the same reason as items.
  - `file(campaign, { visibility, … })` makes an asset row and its stored bytes. The intent names five kinds; the file is added because the file-visibility group needs it (Claude's, technical).
- The defaults live once, in one function per kind that answers the rows to write. Only the writing differs: the stand-in writer fills the columns the database fills itself (id, times, version) and pushes the rows; the real writer inserts them with `admin` and reads back the made rows. The real insert proves the default rows are a shape the database takes.
- The builder works on a `FakeWorld` alone, so unit tests and the layout harness can use it later. No existing test moves onto it in this loop except where a ticket touches that test anyway (no sweep).

**SC-1 … SC-5. The first scenario groups** (the drift lines, hard rule 5)

Each group holds both directions of its rule: what a player must not read, and what a player must still read (shown, plain, or after the hide ends). Each names in `mirrors` the database test that already proves the real rule.

- **SC-1, a file's visibility** (`private.can_read_file`; drift line 2026-12-17, #959; database test `supabase/tests/access-rules.test.ts`, the file visibility cases). A `gm` file: the GM gets a signed link; a player and the outsider get none. An `all` file: every member gets one; the outsider gets none. A `users` file: only the named player gets one. Expected to pass on the stand-in today (fixed with #959); it proves the runner on a hidden rule.
- **SC-2, an unidentified item's face** (`private.copy_item_details`, K22a; drift line 2026-12-20, #1034; database tests `supabase/tests/pack10b-fix3.test.ts` F1 to F4, `supabase/tests/pack10b-category-sent-back.test.ts` A1, A2). A line made from an entry that starts unidentified is stored as its face at its making: identified false, its look, the face's category, and the face's word for a name while "magic" is hidden. No read of a player's (the Player tab's lines, the log's names) holds the true name or the true category. A plain item reads its own name. Expected to fail on the stand-in (`copyItem` copies the entry whole).
- **SC-3, a secret condition's status line** (`private.status_line_hidden`; drift line 2026-12-12, #1062 nit 2; database test `supabase/tests/kg2-secret-statuses.test.ts`, "no player read holds the true name …", "while a part is shown, both players read the line …", "a hide hides a shown part again …"). While a part is hidden, no player reads a log line that holds it; once shown, both players read the line that put it on and the show's line; hidden again, the line is hidden again. Expected to fail on the stand-in (its events read has no twin).
- **SC-4, a patch naming a secret condition** (the patch reads of `…_kpg_patch_old_id.sql`, `…_kpg_patch_old_id_per_pack.sql` and later; drift lines 2026-12-12, #1062 Important 1 and 3; database test `supabase/tests/kg2-secret-statuses.test.ts`, "an icon-only patch on a secret condition reaches no player …", "a symbol-only patch naming a secret condition by its old id …", "a patch naming an id a plain condition still has stays the players' …", "a patch naming an old id two secret conditions both claim is the GM's …"). Expected to fail on the stand-in for a patch that touches no hidden key.
- **SC-5, a hidden line's earlier lines** (`private.gm_only_event`, last in `…_pack10b_fix3_1034_face_word_and_hidden_lines.sql`; drift lines 2026-12-12 #1062 and 2026-12-19 #1034/#1033; database tests `supabase/tests/pack10b-category-sent-back.test.ts` C1, `supabase/tests/pack10b-fix3.test.ts` G1, G2). Told, removed, the removal undone, then hidden: no read of a player's holds the true name, the GM reads every line, and a line made after the hide stays the players'. A tell undone: the tell's own line and every line on the item after it (a removal, that removal's Undo) are the GM's, and no player reads them (`src/testing/scenarios/hiddenLines.scenario.ts`, scenario 2). A removal's Undo brings the line back as the log holds it, what was told included, on both sides (`private.copy_item_details`, last in `…_fix_1510_undo_removal_told.sql`; #1510), so nothing is told a second time. A line a move merged into a stack of the same item comes back, at the move's Undo, as that stack stands (scenario 3; `supabase/tests/fix-1510-undo-removal-told.test.ts`, M1 to M7). Expected to fail on the stand-in (no twin).

**SC-F. The stand-in's fixes** (arch3-1, cs-36)
- A scenario that fails on the stand-in is fixed in the same ticket. The fix copies the named database rule, and its comment names the migration it mirrors.
- The fix goes in a part split out of `fakeDb.ts`: a folder `src/testing/fakeDb/`, one file per module that a fix touches (for example `inventory.ts` for the item's face, `statuses.ts` and `eventsRead.ts` for the log's rules, `library.ts` for the patch read). `fakeDb.ts` imports the part. Only the code the fix touches moves; the rest stays (Claude's, technical: the parts sit with the stand-in, not in `src/modules/`, so no module folder holds test code and hard rule 6's import check is untouched).
- SC-3 and SC-5 both change the stand-in's events read rule (the `events` filter in `fakeDb.ts`): SC-3 moves that rule into `eventsRead.ts`; SC-5 adds to it.
- After a fix, every app test is run (`npm test`). A test that relied on the old stand-in answer is corrected to the real answer, listed in the ticket's `pr-text.md`, and its drift line updated. A test is never changed to keep the old answer.
- A layout picture that changes because the stand-in's world now holds what the real database holds is listed with its picture in `pr-text.md`. The ticket does not redraw it silently.
- `docs/health/fakedb-drift.md`: each drift line a scenario now covers gains "caught by `<group>.scenario.ts`, '<says>'" (ap6-10). New faults still add lines.

**SC-D. The docs** (first ticket)
- `docs/testing.md`, a new section "Shared scenarios (both databases)" after "Commands and permissions": what a scenario is, the two runners, the builder, the rule that a new hidden-data rule adds a scenario in the ticket that writes its migration.
- `docs/12-coding-standards.md`, cs-36: one added sentence: a rule that both databases hold is checked by a shared scenario where it reads hidden data.
- `CLAUDE.md`, "Commands": the "Tests" line gains that `npm test` runs the scenarios on the stand-in and `npm run test:db` on the real database. Nothing else in `CLAUDE.md` changes.
- `docs/09-new/`: the technical choices below, one line each, in the ticket that makes them.

**Technical (Claude's, logged in 09-new)**
- The builder gains `file` beside the five named kinds; SC-1 needs it.
- Items and statuses with hidden parts are made by the app's commands, not by the builder, so the database's own copy rule runs.
- Scenario files are found by `import.meta.glob`, not listed, so parallel tickets do not edit one index.
- The stand-in's parts go in `src/testing/fakeDb/`, one file per module.

## Testing Decisions

- A good scenario states a rule as a person meets it: who does what, then what each person reads. It never checks which function answered, nor an id, nor the stand-in's own tables except through `stored`.
- **Seam A, the scenario list and its two runners** (new; the one seam of this loop): scenarios in; for each, pass or fail on the stand-in and on the real database. It carries every ticket. The builder is tested through it: the real runner's inserts prove the builder's rows; the stand-in runner proves the stand-in writer.
- Prior art: `src/testing/permissionCases.ts` with `src/testing/permissionCases.test.ts` and `supabase/tests/commands.test.ts`; the hidden-data database tests named in SC-1 to SC-5 (their checks are the model for each group's expectations, `leaksIn` included).
- The database tests of these rules stay as they are. The stand-in's own tests (`src/testing/fakeDb*.test.ts`) stay; a ticket may remove one only where a scenario now checks the same thing on both sides, and lists it.
- Each scenario's purpose sentence (`says`) is written first, before its steps (CLAUDE.md, Testing).
- `npm run check` is the gate for each ticket; the database job runs the real side in the pull request. Cloud threads cannot run `npm run test:db`: the ticket relies on the pull request's database job, or asks Home One for a run on a local slot (`.claude/briefs/home-one.md`) when it needs one before the push.
- Test files are written with the Edit or Write tool only.

## Out of Scope

- Replacing the stand-in with a local database in app tests (not chosen, ap6-1).
- Moving every test, or the layout harness, onto the builder at once (no sweep).
- Splitting the whole of `fakeDb.ts`.
- Any rule other than the five groups; other drift lines (the live channel's rows, #1194; place activity entries, #915; place names as words, #1302; Undo's put-back, #1337; a division's Undo, #1036; long pack names, #1109) move onto scenarios when touched.
- Any migration, database change, permission case, new command or visible change.
- A new CI job or a change to the database job's shards.

## Further Notes

**Seams.** One new seam, A, agreed by Francis (card, 21 Dec: "Seam A only"). No existing seam fits a rule that must run on both databases: the permission cases come closest, but they run a command once and check allowed or not, never a read. So A is new, and it is the only one.

**Sitting B questions.** None left: the seam is agreed. The rest is technical (Claude's).

**Proposed tickets** (for `/to-tickets`). All: mockup none: data and logic only; no migration; cloud threads (Opus, medium). Each edits `src/testing/fakeDb.ts` except the first, so they run one after another:
1. **SS1, the runners, the builder and SC-1** (no blocker). `ctx`, both runners, the builder's six kinds on both writers, the invented pack fixture, SC-1, and the docs (SC-D). Expected to need no stand-in fix.
2. **SS2, SC-2 the item's face** (blocked by SS1). Stand-in part `inventory.ts`.
3. **SS3, SC-3 the secret condition's status line** (blocked by SS2). Stand-in parts `eventsRead.ts` and `statuses.ts`.
4. **SS4, SC-4 the patch naming a secret condition** (blocked by SS3). Stand-in part `library.ts`.
5. **SS5, SC-5 a hidden line's earlier lines** (blocked by SS4). Adds `gm_only_event`'s twin to `eventsRead.ts`. The largest: if the app tests it corrects do not fit one worker, split the corrections into a follow-up ticket before the spec's review.

**Risk.** SS3 and SS5 change what the stand-in's players read in the log. Some app tests and layout scenes read a player's log after a hide; they will change. The count is not known before the build; each ticket lists them (SC-F).

**Fake ids.** The stand-in makes ids like `campaign-3`; the real database makes UUIDs. Scenarios never compare ids. A rule that reads an id's form is out of this loop.
