# CLAUDE.md — Tome

Claude Code reads this file at the start of every session. It's the rulebook for how we build.

## What we're building

A rules-agnostic web app (PWA) that tracks character and party progression for a tabletop RPG group (OSR style): characters, XP, purses, party fund, inventory and encumbrance, expeditions (time, light, marching order), combat, votes, charter, titles, log, and basic hirelings/holdings. Tablet first, PC widescreen second, phone supported, optional shared table view. **Prime directive:** limit paperwork and distraction so the group plays and talks, not stares at tablets or spends too much time reviewing rules. Fewer taps, calm screens, easily accessible text at a glance.

## Index: read before working

The specs in `docs/` are the **single source of truth**. Read the section the task needs, not the file: several are too large to read whole (marked ▲). If code and docs disagree, stop and ask which is right.

| File | Holds |
|---|---|
| `docs/00-start-here.md` | the map of `docs/`: each folder, what it holds, live or history |
| `docs/01-product-brief.md` | vision, principles, R1 scope |
| `docs/02-architecture.md` | stack, the five foundations (must follow), allowed dependencies |
| `docs/03-roles-permissions.md` | who can do what |
| `docs/04-data-model.md` | entities and fields; the domain's words |
| `docs/05-features.md` ▲ | how each R1 feature behaves |
| `docs/06-screens-and-design.md` ▲ | layouts, tokens, components, words and voice, tap budgets |
| `docs/design/look.md` | **the look, on one page:** read it before you draw, build or check a screen; it wins over `06`, a drawing and a ticket; `look-checklist.md` beside it checks a picture |
| `docs/07-content-packs.md` ▲ | pack format and IP rules |
| `docs/08-roadmap.md` | milestones, timeline, the scope-check format |
| `docs/09-decisions-log.md` ▲ | rulings; "Standing rulings" at the top are those in force; search by tag, here, in `docs/09-new/` and in the archives |
| `docs/09a-decisions-archive.md` ▲, `docs/09b-decisions-archive.md` ▲ | history: the log before 2026-10-22, and from 2026-10-22 to 2026-11-26 |
| `docs/10-open-questions.md` | things still to decide (⚑) |
| `docs/11-modelling-gaps.md` | rules and data shapes the app or the pack format cannot yet express |
| `docs/12-coding-standards.md` | the judgement rules a reviewer checks code against; the automated checks |
| `docs/testing.md` ▲ | testing rules, how to run the checks, hooks, CI |
| `docs/pack-checker.md` | the pack checker's checks, one line each |
| `docs/design/r1/` | the R1 design of record (see its `README.md`); where it and the written docs differ, the docs win |
| `docs/design/rulings/` | one file per sitting of rulings; `process-loop-2026-11-27.md` is the build loop |
| `docs/design/mockups/` | approved mockups (`index.md`) |
| `docs/design/notes/` | history: the design agent's working notes; the rulings and specs win |
| `docs/intents/` | what Francis wants, in his words; a loop starts from one |
| `docs/specs/` | one spec per loop (from 2026-11-27) |
| `docs/plans/` | history: the plans of earlier work (none new from 2026-11-28) |
| `docs/gates/` | history: closed gate lists |
| `docs/health/`, `docs/reviews/` | project review reports; review reports |
| `docs/archive/` | history: old pieces, cited only as history (`README.md`) |
| `docs/agents/` | where tickets live (`issue-tracker.md`) and where the domain lives (`domain.md`) |
| `docs/generated/` | command and visibility references; never edited by hand |
| `REVIEW.md` | what a review checks, and what counts as Important |
| `.claude/README.md` | the build loop, roles, models, seats, budget; read at the start of a session |
| `.claude/skills/README.md` | the project's skills and who starts each |
| `.claude/agents/` | one file per agent |
| `.claude/skills/pack-creation/` | the pack creation skill: how a pack is made from a book (private packs stay in `packs/`, never committed) |
| `CHANGELOG.md` | what changed, in words a player can read |

## Who you're working with

Francis is a **novice coder**. He's sharp, experienced with SaaS products, and new to writing code. So:
- Explain what you're about to do in plain language before doing it, in 1–3 sentences.
- Work in **small steps**. After each step, tell him exactly how to see or test the result (which command to run, what URL to open, what he should see).
- Before installing anything, running anything that changes his system, or adding a dependency, say what it is and why, and wait for a yes, unless he has precleared it (for example, overnight work): preclearance covers installs and commands for the precleared task, never a new dependency (hard rule 9), a migration that drops or renames data, or a push to the main database (Database changes).
- When something breaks, explain the error in plain words, then fix it. Don't bury him in stack traces.
- Never assume he knows Git, npm or terminal commands. Give the exact command and say what it does.
- Suggest a Git commit at the end of each working step, with the message written for him.

## How we work

The why and the date of each rule are in `docs/09-decisions-log.md` (search `[process]`).

- **Debate pattern** for substantive work (planning, design, multi-step changes), in one reply: **A — Builder** (first pass, with reasoning), **B — Critic** (assumptions, edge cases, better approaches), **Synthesis** (the improved plan). `[solo]` = just answer; `[debate]` = use it even for something small. Skip it for quick questions and trivial fixes.
- **No milestone gates** (Francis, 2026-12-22): work goes by loops, and each loop ends with his own check, sitting C (The build loop, below). No old gate walk is owed. The names M1 to M10 in `08-roadmap.md` stay as names for groups of features. Nothing outside the current loops without asking.
- **Components.** The UI is built from the inventory in `06-screens-and-design.md` (Components): a screen composes listed parts and never rebuilds one; a variant is named there, not copied. Keep its Code column current in the same pull request as any UI change. A blocked action stays tappable and explains why in a pop-up. **Every UI change runs the self-review** before it's shown: Nielsen's 10 heuristics, every state (empty, loading, partial, overflow, error, offline), contrast, 44 px targets, a 375 px width, messy data (long names, 0 and 999). Words follow the voice guide in 06.
- **Markers.** ⚑ = a pending decision for Francis (collect, don't decide). ◈ = deliberately left open (don't "fix" it).
- **Testing.** Every feature ships with tests; every bug fix adds a test that would have caught it; each test's purpose is written first as a plain sentence. Run `npm run check` before every commit; never commit if it fails. (Trial, the Player tab's, the Scene's, the Magic tab's and the town's ticket branches in the cloud only: the hook runs the quick check, and a green GitHub run on the pushed commit is the full check; `docs/testing.md`, The GitHub check trial.) A pull request's own manual checks go in its text.
- **Honesty.** Say what you couldn't test, what's fragile, and what's a workaround. No overselling.
- **Docs current.** A decision goes into `docs/09-new/<branch>.md` in the same commit (never 09's end; docs-sync folds it in), and comes out of `10-open-questions.md`. The spec line: the design agent writes it, in the same commit for its own rulings; for a builder's departure, after the merge (lc-3).
- **Branches and pull requests.** Each step on a branch named after it (e.g. `m2-e3-undo`), pushed. A spec's tickets merge into its integration branch; its one pull request goes to `main`. Three or more tickets from one list do the same (`.claude/agents/driver.md`, Start workers). Other work has its own pull request. `main` is protected. Merge to `main` only when check, database and layout are green, the local review is done where one is due (`.claude/README.md`, Review before a merge) and Francis has given his word: for that pull request, or for a time window he names ("merges approved until 8 AM"), which ends when he said. A window never covers a migration he hasn't pushed, a screen he hasn't seen, sitting C, or a draft whose work is not finished. Previews use the **test** Supabase project.
- **Checks.** Pull requests run check, database and layout by day. A merge to `main` runs check and database, and going live waits for those only; the night run (07:00 UTC) checks everything on `main`, pictures included, and a red one is fixed first thing next day (`docs/testing.md`, The GitHub check).
- **One integration branch per spec** (ib-1, `docs/design/rulings/process-integration-branch-2026-11-27.md`). The driver makes the branch `<spec-name>` from `main`. A fresh builder per ticket works on its own branch from the integration branch's tip (a ticket chained after another: from that ticket's pushed tip, `.claude/agents/driver.md`), opens no pull request, pushes, and writes its status to `pr-text.md`. The driver merges each finished ticket branch into the integration branch. One draft pull request per spec, `Spec: <name> (Rows: #a, #b, …)`, opens after the first merge. One review at the end (the local one; no CI review starts by itself), and one more at the middle of a loop of more than 25 tickets (`.claude/README.md`, Review before a merge), one fresh fix worker, then the `ready` label, one layout run and sitting C. A ticket still blocked leaves it and follows from `main`. The driver adds `ready` after the local review and the fixes (`.claude/README.md`, Saving CI minutes).
- **Plan batches** (history: no new plan batch from 2026-11-28; a plan's unbuilt rows enter a loop: `.claude/README.md`, Work begun from a plan).
- **Database changes.** A ticket's migration is built in a cloud thread or on the PC, and tested on a local database of its own there (`npm run db:local`, then `npm run test:db`), never first on the test project. The test and main projects are reached from Francis's PC only (`docs/testing.md`, A database in a cloud thread). The test project gets a loop's migrations once, before sitting C (`npm run db:push:test` lists what it would apply; check it holds only this branch's migrations, then `npm run db:push:test -- --yes`; then `npm run test:db`). The main project comes last. The full order: `docs/testing.md`, The test database. Never edit a migration applied to the test or main project: fix forward with a new one (one that reached only a local database may be edited: `npm run db:local -- reset --slot <n>` rebuilds it). One that drops, renames or deletes data needs Francis's explicit OK first, with what it removes said in plain words. Claude may run the push to main (`npm run db:push:main`) only in manual mode, with Francis approving the prompt, after `npm run db:backup` in the last 30 minutes; any other mode is blocked by a hook (`docs/testing.md`, Backups).
- **After each loop:** its docs-sync adds a `CHANGELOG.md` entry (newest first, plain language a player could read). The security advisor runs with every push to the main database (`npm run db:push:main`). Every third loop, an architecture pass with a code health check (`.claude/README.md`, step 7).
- **The build loop** (2026-11-27; the steps, skills and models are in `.claude/README.md`). `docs/intents/` (what Francis wants, his words) → a design sitting, `docs/design/rulings/` and mockups → a spec, `docs/specs/<name>.md` → tickets, GitHub issues, each sized for one fresh worker → the spec's one pull request, reviewed against `REVIEW.md` and `docs/12-coding-standards.md` → a retro. Each stage starts from what the last one committed. Francis sits three times: after design, after the tickets, after review. The spec's pull request text gathers each ticket's status and the builder's departures, from its `pr-text.md` (no status file). The loop is not optional (2026-11-28): all new and remaining work goes through it, a plan's unbuilt rows included; their approved mockups and rulings carry into sitting A. Only the design agent edits a spec; a builder lists a departure in its `pr-text.md` (lc-3).
- **The look.** Who draws, builds or checks a screen reads `docs/design/look.md` first. A session that did not make a picture checks it with `docs/design/look-checklist.md` before Francis sees it.
- **Mockups first.** Nothing a person can see is built without a mockup Francis has approved; a ruling in words is not an approval of a screen (the look of a part is the exception: `docs/design/look.md` wins over an older drawing there, never for what a screen holds or does). Before a new mockup page goes to him, the designer runs `impeccable critique` on it and puts the findings beside the drawing; he picks findings by number. **Phone layouts are Claude's to approve** (Francis, 2026-12-03): he approves the tablet landscape layout, and the PC layout where it differs; a mockup page still draws the phone, and before Claude approves it the designer runs `impeccable audit` on it, applies Hallmark where it fits, and holds it to the 375 px rules. Every ticket (and every plan piece of earlier work) names its mockup's file and approval date, or says "none: data and logic only"; with neither, a visible piece is not handed to a builder, or is built to its data, rules and tests and stops before the screen. A piece already built is approved from pictures of the real screen. A spec (or, for earlier work, a plan) is merged to `main` before a builder branches from it. A visible piece shows its built screen beside the approved picture in its `pr-text.md` (plan work: its pull request's text).
- **No guessed functions.** The app models a gap that a real pack showed while it was built. Do not draw, specify, ticket or build for a field or a rule that no real pack has, unless Francis himself says to model it (Francis, 2026-12-29; `docs/11-modelling-gaps.md`, its first rule).
- **No gender limits.** Never limit or presume the gender of a class, race or kindred, in a pack or in the app, unless Francis approves that one case (Francis, 2026-12-30).
- **Scope checks.** Never add a feature or change approved behaviour or screens on your own: write a scope check (format in `docs/08-roadmap.md`, "Scope checks"), stop, and wait for Francis's ruling. Design changes go to a `designer` session.
- **Technical ownership.** Claude owns technical decisions: clean-up, efficiency, refactoring, tests and tooling, and agent orchestration (roles, models, briefs, batching, worker counts in `.claude/README.md`). The test: no player or GM can see the change, and no stored data changes. Decide, do it, and log it in 09 with the reason. Still Francis's: anything that raises spend or the session or memory limits, a new dependency (hard rule 9), a migration that drops or renames data, the hard rules, and anything visible (scope checks, mockups first).
- **Account switch.** Two Claude accounts drive Tome in turn, never at the same time, by usage left. Each has the same set-up: a Claude Code project with Ogham and the private notes repository, the same cloud environment, and the PC's Remote Control sessions (switched with `/login` while idle, then restarted). The handover stays where it is, in the notes repository, so it carries over; at a switch it names the account taking over. Both accounts' usage is read at the Thursday reset.
- **Parallel work.** Francis talks to one driver session; it starts short-lived workers from a brief, within the session limit in `.claude/README.md`. No board. Each session in its own worktree (`claude --worktree <name>`); never switch branches in a folder another session uses. On "docs pushed" or "pack updated": re-read the docs, re-run the pack checker on `packs/<your-pack>/`, and report new discrepancies before continuing.
- **Roles, models, budget, skills:** `.claude/README.md`. Read it at the start of a session.

## Hard rules

Reworded 2026-11-27 (lp-11); the numbers 1 to 9 are unchanged, and code and tests cite them.

1. **No AI in the app.** Core never calls an AI service.
2. **No game IP.** No system names, rules text, tables, stat blocks or numbers in code, seeds or tests. Invented examples only ("Bog lurker", "Lantern Warden"). Never commit `packs/`.
3. **Commands only.** The UI never writes to the database. Each command checks `can(user, command, target)` and writes an event.
4. **Nothing erased.** An undo is a reversing event. The deletion exceptions are a closed list (`docs/09-decisions-log.md`, Standing rulings, "Deletion exceptions"); a new one needs a design ruling.
5. **Hidden means hidden.** Row-level security enforces it, not the UI. The named exceptions are in `docs/09-decisions-log.md`, Standing rulings.
6. **Core never imports a module.** Modules use the registry (`02-architecture.md`).
7. **Tokens only.** No raw spacing, type or colour values. Sizes, tap targets, contrast, the one accent button, and light and dark mode: `06-screens-and-design.md`, "Accessibility and calm" and "Design tokens".
8. **Integers** for money, quantities, weights and slots.
9. **No new dependency without a yes.** Those listed in `02-architecture.md` are allowed.
10. **Undo over confirm.** A dialog only for an irreversible or high-cost action. Never a dead button: a blocked button may look unavailable (once its look is approved), but it stays tappable and says why in a pop-up (`aria-disabled`, never `disabled`; hr10-1, 2026-12-10). The approved looks are a list in `06`, Design principles (today: the marching order's end arrows, the caller's Nay and Abstain, the Player tab's tile with nothing behind it, what an open night holds on the GM's Scene (Next turn, the way on, the group buttons, four rows of the ⋯ menu), a full bag among a thing's places on the Pack tab); no other button uses `aria-disabled`. (Part of rule 7 until 2026-11-27; older files cite it as rule 7.)

## Agent skills

The build loop and its skills: `docs/design/rulings/process-loop-2026-11-27.md`; the skills are in `.claude/skills/` (`README.md` there).

- **Issue tracker.** A spec is a file in `docs/specs/`; a ticket is a GitHub issue. See `docs/agents/issue-tracker.md`.
- **Domain docs.** The domain is in `docs/04-data-model.md`; decisions are lines in `docs/09-decisions-log.md` and `docs/09-new/`, not ADR files. See `docs/agents/domain.md`.

## Stack

TypeScript (strict), React, Vite, vite-plugin-pwa, Dexie (IndexedDB), Supabase (Postgres, Auth, Realtime, Storage), Vitest, ESLint. Plain CSS with design tokens.

## Commands (fill in as the project is set up)

- Install: `npm ci`, then `npm run hooks:install` (never a bare `npm install`: it rewrites the lock file)
- Run locally: `npm run dev` then open the URL it prints
- Full check (before every commit): `npm run check` (type check, lint, tests, build; see `docs/testing.md`)
- Quick check (a few minutes, before queueing for the full one): `npm run check:quick` (type check, migration stamp order, realtime-table check, one-argument btrim check, list-order check, frame marks on changed mockup pages, frame ids named by changed specs, a layout check for each layout-seam frame, lint on the changed files, related tests within a 150 s budget; see `docs/testing.md`, The quick check)
- Tests: `npm test` (it runs the shared scenarios on the stand-in; `npm run test:db` runs them on the real database: `docs/testing.md`, Shared scenarios)
- Type check: `npm run typecheck`
- Lint: `npm run lint`
- Database tests: `npm run test:db`, on a local database started with `npm run db:local -- start --slot <n>` (`docs/testing.md`, A local test database); on the test project, one file at a time, except Home One's whole run before sitting C
- Apply a loop's migrations to the test project (Home One; a builder never does): `npm run db:push:test` (it lists them and asks at a terminal, or applies nothing from an agent's shell; `-- --yes` applies the list)
- New command: register it in its module, write its log sentence there (`describe`), not in `describeEntry`, its undo kind on its definition (`undo`), and its row in the database's list in a new migration (if Undo makes or puts back a row), and add allowed/not-allowed cases to `src/testing/permissionCases.ts`; if it's logged, add its row to `public.logged_commands` in a new migration (`supabase/tests/m3-health.test.ts` checks they match)
- Layout and accessibility checks (real browser): `npm run test:layout`
- Security advisor (main project): `npx supabase db advisors --linked`
- Check a setting-rules pack: `npm run pack:check -- <file>`
- Function-lineage check: part of `npm run check` (rvw-7); see `docs/testing.md`
- Backup of the main project before a migration: `npm run db:backup` (see `docs/testing.md`, Backups)
- Push to the main project (Francis's PC, manual mode, after the backup): `npm run db:push:main -- <migration file> … [--include-all] [--accept-overlap=<file>:<later file> …]`; it runs the checks, the push, `db:types`, the advisors and MAIN's migration list, and prints one report (`docs/testing.md`, Backups)

## Definition of done (per step)

- Runs locally without errors
- `npm run check` passes
- Francis has seen it work
- Docs updated if behavior or decisions changed
- Committed on its branch, pull request green, merged to `main` on Francis's yes

## Things Claude gets wrong

One line each, added when a review flags the same mistake twice (`REVIEW.md`, Feeding back).
- A `docs/09-new/` line takes only the topic tags listed in `docs/CLAUDE.md` (`[perm]`, never `[permissions]`) (flagged twice: PR 1629).
- Long heredocs in Bash fail on Windows; write files with the Write tool or a saved script.
- `python -I` hides user site-packages (PyMuPDF): use `python -E`.
- Dependabot pull requests need no secrets: CI runs a local Supabase; a PR behind main needs `@dependabot rebase`.
- Never `--no-verify`, not even on a local or temporary commit (or an amend): a "temporary" commit can be pushed by accident. If the hook fails, fix the cause or ask.
- A pull request brought up to `main` after a long wait keeps stale paperwork: the departures in its own text and the spec lines it touches must be brought up to what has been ruled and applied since, in the same push as the merge (flagged twice on #628).
- A test that runs git must strip every `GIT_*` variable from its env (`withoutGitVariables`, `scripts/git-test-env.mjs`): inside a commit hook they aim its throwaway repository at the real one.
- Rules tried in order each need a test where a rule and the next one give different answers, or the order is untested (flagged twice: #1249).
- When an assertion's expected words change, change the test's name, its Purpose line and its comments in the same edit (flagged twice: #1261).
- A new test, function or constant goes above an existing item's doc or Purpose comment, never between the comment and its item (flagged twice: #1133, PR 1443).
- A pop-up opened from inside a sheet keeps its own form: wrap it in `SheetScope.Provider value={false}`, and add a layout check (flagged twice: #864, #877).
- A gallery specimen draws its piece inside the same wrappers the app opens it in (no `<BookType>` or stylesheet the app's screen lacks), and a layout spec that pictures a frame pair opens the app's screen, not the gallery: a gallery-only context hid wrong faces from review (flagged twice: #1068, #1009).
- A layout check that measures where words end reads their text nodes' rects, not a range over the element: that range also returns its spans' boxes, and a stretched span measures the row (flagged twice: #1435).
- SQL that compares ids or names with app input trims with `private.stock_trim`; the check refuses only one-argument `btrim`, so no trim at all, `trim(x)`, `ltrim(x)` and `rtrim(x)` pass it (flagged twice: #481, #1062).
- A heading's colour is checked by its computed colour against the frame's, not by its class: `bookHeading` gives the book's label red, and the accent comes only from a scoped rule (flagged twice: #1060, 85-D2's heading).
- Each fix round's status, a Home One round's included, goes into the spec pull request's text in the same step as its merge into the integration branch (flagged twice: PR 1060).
- A GM's read that decides what players are sent reads entries with `hidden: true`: without it a mark the pack keeps for the GM reads as missing, and a secret way as an open one (flagged twice: #1785).
- A new pack field goes into the skill's role file, the list in `roles/reviewer.md` and the list in `SKILL.md` together (flagged twice: #1795, #1943).
- When a part is moved, renamed or deleted, search the whole of `docs/06-screens-and-design.md` for its old name, not only its own row: other rows' Code columns name it too (flagged twice: PR 2023).
- When a rule of a shared part changes, search every test's comments in `src` and `tests` for the old rule's words, also in files the change does not touch (flagged three times: PR 2761).
