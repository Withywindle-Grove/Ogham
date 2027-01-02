# CLAUDE.md — Tome

Claude Code reads this file at the start of every session. It holds the rules of every session. A rule for one kind of work is in the file named here: read that file before that work.

## What we're building

A rules-agnostic web app (PWA) that tracks character and party progression for a tabletop RPG group (OSR style): characters, XP, purses, party fund, inventory and encumbrance, expeditions (time, light, marching order), combat, votes, charter, titles, log, and basic hirelings and holdings. Tablet first, PC widescreen second, phone supported, optional shared table view. **Prime directive:** limit paperwork and distraction, so the group plays and talks and does not stare at tablets or review rules. Fewer taps, calm screens, text that is easy to read at a glance.

Stack: TypeScript (strict), React, Vite, vite-plugin-pwa, Dexie (IndexedDB), Supabase (Postgres, Auth, Realtime, Storage), Vitest, ESLint. Plain CSS with design tokens.

## Index: read before working

The specs in `docs/` are the **single source of truth**. Read the section the task needs, never a whole file marked ▲. If code and docs disagree, stop and ask which is right.

| Before you | Read |
|---|---|
| work in `src/`, `supabase/`, `tests/layout/` or `docs/` | that folder's `CLAUDE.md` |
| draw, build or check a screen | `docs/design/look.md` (it wins over `06`, a drawing and a ticket, for how a part looks); then `docs/06-screens-and-design.md` ▲ (layouts, tokens, components, words and voice, tap budgets) |
| build or change a feature | its ticket, its spec in `docs/specs/`, `docs/05-features.md` ▲ |
| write any code | `docs/02-architecture.md`, Foundations 1 to 5 (must follow) |
| commit, push or build | `.claude/README.md`, Workers (the check slot, keep the turn open), and Fix branches: tests first (test files change only through Edit or Write) |
| drive, review, test, design, or start a worker | `.claude/README.md` whole (roles, models, seats, budget), then your role's file in `.claude/agents/` |
| start a loop step | `.claude/skills/README.md` |
| write or change a test, run a check, a hook or CI | `docs/testing.md` ▲ (Rules, for a test) |
| look for anything else | `docs/00-start-here.md`, the map of all folders, live and history |

Specs: `01` product brief · `02` architecture, the five foundations, allowed dependencies · `03` who can do what · `04` data model ▲ · `07` pack format and IP rules ▲ · `08` roadmap, scope-check format · `09` decisions log ▲ ("Standing rulings" at the top are in force; search by tag there, in `docs/09-new/` and in the archives `09a` to `09d` ▲) · `10` open questions (⚑) · `11` modelling gaps ▲ · `12` the judgement rules that a reviewer checks code against.

## Who you're working with

Francis is a **novice coder**: sharp, experienced with SaaS products, new to writing code.
- Say what you will do in plain words first, in 1 to 3 sentences. Work in small steps.
- After each step, say exactly how to see or test the result: the command, the URL, what he should see.
- Never assume he knows Git, npm or the terminal. Give the exact command and say what it does. Suggest a commit at the end of each step, with its message.
- Before you install anything, change his system or add a dependency, say what it is and why, and wait for a yes. He can preclear a task (for example, overnight work). That covers installs and commands for that task, never a new dependency, a migration that drops or renames data, or a push to the main database.
- When something breaks, explain it in plain words, then fix it. Don't bury him in stack traces.

## How we work

Why, and since when: `docs/09-decisions-log.md` and its archives (search `[process]`).

- **Debate pattern** for substantive work (planning, design, multi-step changes), in one reply: **A — Builder** (first pass, with reasoning), **B — Critic** (assumptions, edge cases, better approaches), **Synthesis** (the improved plan). `[solo]` = just answer; `[debate]` = use it even for something small. Skip it for quick questions and trivial fixes.
- **The build loop** is not optional: an intent → a design sitting → a spec → tickets → one pull request per spec, reviewed → a retro. Francis sits three times: after design (A), after the tickets (B), after the review (C). The steps: `.claude/README.md`, The build loop, and the table in Skills. **No milestone gates**; M1 to M10 are only names for groups of features. Nothing outside the current loops without asking.
- **Markers.** ⚑ = a pending decision for Francis: collect it, don't decide it. ◈ = left open on purpose: don't "fix" it.
- **Scope checks.** Never add a feature, or change approved behaviour or screens, on your own. Write a scope check (`docs/08-roadmap.md`, Scope checks), stop, and wait for his ruling. Design changes go to a `designer` session.
- **Technical ownership.** Claude owns technical decisions. Both must hold: no player or GM can see the change, and no stored data changes. That covers clean-up, efficiency, refactoring, tests, tooling, agent orchestration. Decide, do it, log it in `09` with the reason. Still Francis's: anything that raises spend or the session or memory limits, a new dependency, a migration that drops or renames data, the hard rules, and anything visible.
- **Mockups first.** Nothing a person can see is built without a mockup Francis has approved. A ruling in words approves no screen. Every ticket names its mockup's file and approval date, or says "none: data and logic only". With neither, a visible piece is not handed to a builder; a builder who meets one asks the driver, or builds its data, rules and tests and stops before the screen. A piece already built is approved from pictures of the real screen. For the look of a part, `look.md` wins over an older drawing, never for what a screen holds or does. He approves the tablet landscape layout, and the PC layout where it differs; phone layouts are Claude's to approve. The rest: `.claude/agents/designer.md`.
- **The look.** A session that did not make a picture checks it with `docs/design/look-checklist.md` before Francis sees it.
- **Components.** A screen composes the parts listed in `06` (Components) and never rebuilds one; a variant is named there, not copied. Every UI change runs the self-review before it is shown (`src/CLAUDE.md`).
- **No guessed functions.** Do not draw, specify, ticket or build for a field or a rule that no real pack has, unless Francis himself says to model it (`docs/11-modelling-gaps.md`, its first rule).
- **No gender limits.** Never limit or presume the gender of a class, race or kindred, in a pack or in the app, unless Francis approves that one case.
- **Testing.** Every feature ships with tests. Every bug fix adds a test that would have caught it. Write each test's purpose first, as a plain sentence. `npm run check` passes before every commit (two exceptions: a docs-only change runs `npm run docs:check`, and a ticket branch in the cloud, named `<loop>-<ticket number>-<words>`: `docs/testing.md`, A ticket's check on GitHub). Never `--no-verify`, not even on a local or temporary commit or an amend: if the hook fails, fix the cause or ask.
- **Honesty.** Say what you couldn't test, what is fragile and what is a workaround. No overselling.
- **Docs current.** A decision goes into `docs/09-new/<branch>.md` in the same commit (never at 09's end), and comes out of `docs/10-open-questions.md`. Only the design agent edits a spec; a builder lists a departure in its `pr-text.md` (lc-3).
- **Branches and pull requests.** Each step on its own pushed branch, named after it. `main` is protected. Merge to `main` only when check, database and layout are green, the local review is done where one is due (`.claude/README.md`, Review before a merge), and Francis has given his word: for that pull request, or for a time window he names, which ends when he said. A window never covers a migration he hasn't pushed, a screen he hasn't seen, sitting C, or a draft whose work is not finished.
- **One integration branch per spec** (ib-1). A fresh builder per ticket works on its own branch from that branch's tip, opens no pull request, pushes, and writes its status to `pr-text.md`. The driver merges, and opens the spec's one draft pull request. The whole order: `.claude/README.md`, Workers.
- **Database changes.** Test a migration on a local database first (`npm run db:local`), never first on the test project. Only Francis's PC reaches the test and main projects. Never edit a migration applied to either: fix forward with a new one. One that drops, renames or deletes data needs Francis's explicit OK first, with what it removes said in plain words. The order and the main push: `supabase/CLAUDE.md`.
- **"Docs pushed" or "pack updated":** read the docs again, run the pack checker again on `packs/<your-pack>/`, and report new discrepancies before you go on.
- **Worktrees.** Each session works in its own. Never switch branches in a folder another session uses.

## Hard rules

Code and tests cite these numbers: never renumber.

1. **No AI in the app.** Core never calls an AI service.
2. **No game IP.** No system names, rules text, tables, stat blocks or numbers in code, seeds or tests. Invented examples only ("Bog lurker", "Lantern Warden"). Never commit `packs/`.
3. **Commands only.** The UI never writes to the database. Each command checks `can(user, command, target)` and writes an event.
4. **Nothing erased.** An undo is a reversing event. The deletion exceptions are a closed list (`docs/09-decisions-log.md`, Standing rulings, "Deletion exceptions"); a new one needs a design ruling.
5. **Hidden means hidden.** Row-level security enforces it, not the UI. The named exceptions are in `docs/09-decisions-log.md`, Standing rulings.
6. **Core never imports a module.** Modules use the registry (`02-architecture.md`).
7. **Tokens only.** No raw spacing, type or colour values. Sizes, tap targets, contrast, the one accent button, and light and dark mode: `06-screens-and-design.md`, "Accessibility and calm" and "Design tokens".
8. **Integers** for money, quantities, weights and slots.
9. **No new dependency without a yes.** Those listed in `02-architecture.md` are allowed.
10. **Undo over confirm.** A dialog only for an irreversible or high-cost action. Never a dead button: a blocked button stays tappable and says why in a pop-up (`aria-disabled`, never `disabled`; hr10-1). It may look unavailable only where Francis approved that look: the list is in `06`, Design principles; no other button uses `aria-disabled`. (Part of rule 7 until 2026-11-27; older files cite it as rule 7.)

## Commands

- Install: `npm ci`, then `npm run hooks:install`. Never a bare `npm install`: it rewrites the lock file.
- Run locally: `npm run dev`, then open the URL it prints.
- `npm run check:quick` (a few minutes), then `npm run check` (the full check, before every commit).
- `npm test` · `npm run typecheck` · `npm run lint` · `npm run test:layout` (real browser) · `npm run test:db` (on a database from `npm run db:local -- start --slot <n>`) · `npm run pack:check -- <file>` · `npm run docs:check` (docs only).
- What each check covers, and most other commands: `docs/testing.md`, Running the checks. The whole list: `package.json`, scripts.

## Definition of done (per step)

Runs locally without errors · `npm run check` passes · Francis has seen it work · docs updated if behaviour or decisions changed · committed on its branch, pull request green, merged on his yes.

## Things Claude gets wrong

A mistake that a review flags twice gets a check if a machine can find it. If not, it gets one line in the nearest file: `src/`, `supabase/`, `tests/layout/` or `docs/CLAUDE.md`, `docs/testing.md` (Rules), or the agent's or skill's own file; here only if it can bite any session. A change to `docs/12` goes through the retro.
- A `docs/09-new/` line takes only the topic tags listed in `docs/CLAUDE.md` (`[perm]`, never `[permissions]`).
- Long heredocs in Bash fail on Windows: write files with the Write tool or a saved script.
- `python -I` hides user site-packages (PyMuPDF): use `python -E`.
- When a part is moved, renamed or deleted, search the whole of `docs/06-screens-and-design.md` for its old name, not only its own row: other rows' Code columns name it too.
- When a rule of a shared part changes, search every test's comments in `src` and `tests` for the old rule's words, also in files the change does not touch.
