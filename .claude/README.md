# .claude/ — agents, roles, budget

`CLAUDE.md` holds the rules of every session. This file holds who runs what, on which model, how workers are run, and how the budget is watched. Each rule has one home; the other files link to it. The date and the reason of a rule are in `docs/09-decisions-log.md` and its archives, `09a` to `09d` (search `[process]`) and in `docs/design/rulings/process-*.md`.

| For | Read |
|---|---|
| the driver's own rules | `.claude/agents/driver.md`; the rules of one stage (spec, building, merging, review, sitting C, database): `.claude/driver/` |
| a builder's own rules, and its brief | `.claude/agents/builder.md`, `.claude/briefs/builder-brief.md` |
| what a review checks | `REVIEW.md`, `docs/12-coding-standards.md` |
| who starts each skill | `.claude/skills/README.md` |
| specs and tickets | `docs/agents/issue-tracker.md` |

## Terms

Agent-facing files use the terms of the [Dictionary of AI Coding](https://github.com/mattpocock/dictionary-of-ai-coding). The project's own words stay where the dictionary has none.

| Here | Dictionary term |
|---|---|
| worker | a [subagent](https://github.com/mattpocock/dictionary-of-ai-coding#subagent) of the driver's session; in the two exceptions under Seats, a separate [session](https://github.com/mattpocock/dictionary-of-ai-coding#session) |
| handoff, `handover-driver.md` | [handoff](https://github.com/mattpocock/dictionary-of-ai-coding#handoff), [handoff artifact](https://github.com/mattpocock/dictionary-of-ai-coding#handoff-artifact) |
| `/clear` | [clearing](https://github.com/mattpocock/dictionary-of-ai-coding#clearing) |
| spec, ticket | [spec](https://github.com/mattpocock/dictionary-of-ai-coding#spec), [ticket](https://github.com/mattpocock/dictionary-of-ai-coding#ticket) |
| `npm run check`, the layout job, the hooks | [automated check](https://github.com/mattpocock/dictionary-of-ai-coding#automated-check) |
| the `reviewer`'s review | [automated review](https://github.com/mattpocock/dictionary-of-ai-coding#automated-review) |
| driver, brief, row, batch, plan, hook, worktree | no dictionary term: the project's words. A **brief** is the file a worker reads first; a **row** is one ticket, or one row of a plan |

## Roles and models

Claude may change the roles, models and batching below under Technical ownership (`CLAUDE.md`), but not in a way that raises spend or the session or memory limits. Agents live in `.claude/agents/` (`claude --agent driver`). Fable is the advisor of every session (`advisorModel` in `.claude/settings.json`); workers inherit it, and an agent file cannot set it.

| Agent | Model, effort | Does |
|---|---|---|
| `driver` | Opus, medium | The one session Francis talks to. Orders the work, briefs and starts workers, looks at pictures, merges |
| `designer` | Fable, medium | A short design sitting that ends in a ruling file, only for the cases in `designer.md`, Two ways you run. The loop's ordinary sitting (step 1) runs on Opus, medium. As a studio worker started from a brief (Opus), it draws mockups |
| `project-review` | Fable, high | Reviews how we build, the architecture as built, and the pack pipeline; on demand. Reports in `docs/health/project-review-<date>.md` |
| `builder` | Sonnet for a row that meets the test in `builder.md`, Sonnet builders; Opus, medium for every other row | Builds one row, as a worker. Fable only on Francis's yes each time (`builder.md`, Escalating to Fable) |
| `reviewer` | Fable, high (Francis, 7 Dec 2026) | Read-only review against `REVIEW.md`; each review comment names the model it ran on |
| Pack Creator | Fable, medium | Makes and updates packs by the pack creation skill (`.claude/skills/pack-creation/`): runs its procedure, starts its roles and the `pack-reviewer`, and hands over |
| `pack-reviewer` | Opus, high | The one pack reviewer, read-only, in a fresh session: reads the pack, the book, 07, the ID plan and the app's code, and the builder's notes only after its own findings (`.claude/skills/pack-creation/roles/reviewer.md`) |
| `tester`, `docs-sync`, `pack-tools` | Sonnet, medium | Tests, fixtures, docs sync, `09` lines, pack scripts (by the pack creation skill, `.claude/skills/pack-creation/`), changelog, the inventory's Code column |
| `scout` | Haiku, low | Searches, "where is X", log reading |

Mechanical work goes to Sonnet or Haiku workers: merges, conflicts, watching CI, moving pictures, look-ups, small fixes, boards and status pages, filing tickets, retro tooling with no app logic. Building and hard fixes keep the stronger model. A cloud session does not read the models in `settings.json`: whoever starts it names the model. A review session runs on Sonnet and starts the Fable `reviewer` inside it (tu-4: an Opus host cost as much as the Fable review it held).

## Review before a merge

- The driver runs the `reviewer` once on each code pull request before it merges. A spec's pull request is reviewed once, on the whole integration branch, after its last ticket merges (ib-1). **A loop of more than 25 tickets gets one review at its middle too** (`.claude/driver/review.md`, The middle review): the last review then reads only what came after it, and what it did not reach. A plan batch is reviewed once, after its last row (lc-2). Docs-only and scripts-only pull requests are skipped. A pull request with a migration or access rules is always reviewed.
- The findings go in one comment on the pull request. The pull request's text says "Reviewed: local reviewer, N findings, fixed / not". For a pull request that draws a screen, the comment names the mockup or ruling it was compared against.
- The reviewer reports first. A pull request that gets a review merges only after its comment is on it (`CLAUDE.md`, Branches and pull requests: on whose word).
- One fresh worker fixes the findings (Workers, One integration branch per spec).
- The CI review is not automatic (24 Dec 2026). It runs the same file only when a person adds the **review** label, and it costs API credit. It does not replace the local review.

## Seats

- Francis talks to one driver session. It starts short-lived workers from a brief, within the limits below. No board. A PC session's worktree: `claude --worktree <name>`.
- **Account switch.** Two Claude accounts drive Tome in turn, never at the same time, by usage left. Each has the same set-up: a Claude Code project with Ogham and the private notes repository, the same cloud environment, and the PC's Remote Control sessions (switched with `/login` while idle, then restarted). The handover stays in the notes repository, so it carries over; at a switch it names the account that takes over. Both accounts' usage is read at the Thursday reset.

**In a cloud driver session**
- At most three builders at once. Reviewers do not count.
- One heavy job (a full check or a layout run) at a time.
- Playwright runs use at most `--workers=2`.
- Each worker has its own file, branch and task. Before the driver starts one, it checks what is in flight.
- A driver session outside Projects only (not a loop's build thread, not the coordinator): builders are subagents of the driver's own session. A separate cloud session is the exception: extra machine power for one whole batch that shares no file with the work in the driver's session, only when the check queue is long. It works from the driver's brief, reports in its pull request's text and pushes nothing after `ready`.

**In the Projects coordinator** (from 2026-12-07; `.claude/project-instructions.md`)
- The coordinator is the driver of every loop: it opens one cloud thread per ticket and merges finished ticket branches into the loop's integration branch.
- A loop's build thread asks the coordinator for one thread per ticket (its brief and branch named), and builds no ticket in its own session.
- Before it starts a loop's builds, the coordinator runs `npm run loops:overlap -- --branch <integration branch>` and holds a ticket on a file another open loop changes.
- When a loop's checklist shows a CI run in flight for more than an hour, the coordinator asks its thread.
- No cap on threads at once unless Francis sets one. Only tickets that share no file, and whose blockers are merged, run at once (to limit rework).
- The memory and one-slot rules below are for the PC only: each cloud thread has its own container and its own slot.

**On Francis's PC**
- At most four local sessions at once: the driver, two builders on the same screen (rows that share no file), one reviewer on demand. Cloud builders are outside the four.
- **Home One** (the PC session, a Projects thread with Remote Control) takes only the work that needs the PC: the TEST and MAIN databases, a ticket that needs a private pack, and a migration ticket the driver gives it, through its own builder subagent from the driver's brief. A cloud thread may build a migration ticket too (`docs/testing.md`, A database in a cloud thread). WebKit layout runs go to GitHub (`docs/testing.md`, A WebKit run by hand). It reports in its thread, and answers a loop thread that briefed it with `message_thread` (`.claude/agents/driver.md`, Start). The review, code-only fix rounds, the `ready` label and sitting C stay in cloud threads. Its prompt: `.claude/briefs/home-one.md`.
  - Home One posts its builder's `pr-text.md` as a comment on the ticket, and sends the driver only the comment's link and the Output. The driver fetches the comment through REST.
  - Anything posted to GitHub holds no local path and no user name: Ogham is public, and the private-names scan stopped #241 on one.
- A push to the main database: `.claude/driver/database.md`.
- Two checks may run at once while free memory is 12 GB or more; one below 10 GB. The second runs only with three test workers, only with 13 GB free at its start, and is dropped below 9 GB. A layout run counts as a heavy job (ln-1, `docs/design/rulings/dec-pack-town-players-2026-11-14.md`).

**The day before the weekly reset** the driver reads the week's meter with Francis. If usage will be left, it may add seats only for: data-and-logic rows of the next screen; tests and owed look-back reviews; the checks for rvw-6 and rvw-7; clean-up that touches no file a live row holds. Never a second screen's visible rows; never more seats than the PC's memory allows.

## Workers

**One integration branch per spec** (ib-1, `docs/design/rulings/process-integration-branch-2026-11-27.md`). The driver makes the branch `<spec-name>` from `main`. A fresh builder per ticket works on its own branch from the integration branch's tip (a ticket chained after another: from that ticket's pushed tip, `.claude/driver/building.md`), opens no pull request, pushes, and writes its status to `pr-text.md`. The driver merges each finished ticket branch into the integration branch. One draft pull request per spec, `Spec: <name> (Rows: #a, #b, …)`, opens after the first merge and goes to `main`. One review at the end (the local one; no CI review starts by itself), and one more at the middle of a loop of more than 25 tickets (Review before a merge), one fresh fix worker, then the `ready` label, one layout run and sitting C. The driver adds `ready` after the local review and the fixes (Saving CI minutes). A ticket still blocked leaves the branch and follows from `main`. Three or more tickets from one list share one integration branch in the same way (`.claude/driver/building.md`). Other work has its own pull request. A ticket is a row.

- **Brief.** Every worker starts from a brief in a file (`.claude/driver/building.md`, Brief every worker). It keeps its own files in the scratch subfolder its brief names.
- **Context.** A ticket is sized to about 100,000 tokens of its worker's own reading and work, on top of what a thread holds at its start (`docs/agents/issue-tracker.md`). No hook counts a worker. A worker past its ticket's size, or past the session limit (Short conversations), finishes its task and keeps its replies lean.
- **Push.** A branch with no pull request is pushed each time its check passes (a branch push alone starts no CI run); a ticket's builder opens none. Plan work, once its pull request is open: one push per row, and one per round of review fixes. On a spec's pull request the driver's merges and the fix round are the pushes.
- **Builders do not wait for CI.** A builder pushes, reports and stops (except on a ticket branch in the cloud: there it reports only when its GitHub check is green, or "check only" when it owes no database result; `docs/testing.md`, A ticket's check on GitHub). A Sonnet or Haiku worker watches CI and fetches the pictures. If something fails, the driver starts a fresh worker with the findings.
- **The check slot.** In a cloud container a worker runs the full check through `scripts/check-slot.sh <command>`, and only the tests it touches while it works; before it queues for the full check it runs `npm run check:quick` (types, lint and related tests on its changes, a few minutes, outside the slot; `docs/testing.md`, The quick check). One slot; each run's time is logged to `/tmp/ogham-check-times.log`. The second slot (`OGHAM_CHECK_SLOTS=2`) was timed on Home One on 28 Nov and dropped: under the PC's memory rule (Seats) the second check was stopped both times, so it gained no time (#213, `docs/09-decisions-log.md`). Leave `OGHAM_CHECK_SLOTS` unset.
- **Waiting for a check in a cloud thread: keep the turn open.** A background run does not outlive the turn: the cloud environment shuts down a few minutes after the turn ends and takes the run with it. So never end the turn while your commit or merge is queued or running: wait for its `end … rc=` line (`.claude/briefs/builder-brief.md`, "Wait for your commit's end line"). A guard also holds the turn while your run is in the slot (`scripts/guard-stop-slot.mjs`, #2294), but not without end: five times for one run. A Stop-hook "uncommitted changes" during the wait is no reason to end the turn or to commit again. A run that was stopped writes no end line: read its kept output (`.claude/briefs/builder-brief.md`), clear a half-done merge (`git merge --abort`), then start it again.
- **The commit hook is the check.** A worker commits through `scripts/check-slot.sh git commit …` and does not run the full check by hand first. The slot refuses a commit when the hooks are off in its worktree, and says to run `npm run hooks:install`. On a ticket branch in the cloud, named `<loop>-<ticket number>-<words>`, the hook runs the quick check, and the full check is a GitHub run on the pushed commit (`docs/testing.md`, A ticket's check on GitHub). A cloud commit on a branch of another name gets the full check on the spot (the hook says so when the name may be a mistake). How a merge into the integration branch is proved, and what to do when GitHub is slow: The five runs on GitHub there.
- **Docs only.** A change of docs or mockups only runs `npm run docs:check`, not the full check. Committed through the slot as any other commit, it doesn't wait for the slot's lock: the slot lets it straight through (`docs/testing.md`, The docs fast lane).
- **Worktrees.** In a new worktree, cloud ones included, a worker runs `npm run hooks:install` once: it turns the hooks on in that worktree only (`docs/testing.md`, Git hooks). The check slot removes a `node_modules/node_modules` link left by `cp -al` before it runs.

## The build loop

`docs/intents/` (what Francis wants, in his words; a loop starts from one) → a design sitting, `docs/design/rulings/` and mockups → a spec, `docs/specs/<name>.md` → tickets, GitHub issues, each sized for one fresh worker → the spec's one pull request, reviewed against `REVIEW.md` and `docs/12-coding-standards.md` → a retro. Each stage starts from what the last one committed. Ruled: `docs/design/rulings/process-loop-2026-11-27.md`.

- The spec's pull request text gathers each ticket's status and the builder's departures, from its `pr-text.md` (no status file).
- All new and remaining work goes through the loop (2026-11-28). No new plan batch (Work begun from a plan, below).
- No old gate walk is owed (Francis, 2026-12-22).
- A spec is merged to `main` before a builder branches from it.
- The spec line of a ruling: the design agent writes it, in the same commit for its own rulings; for a builder's departure, after the merge (lc-3).
- **After each loop:** its docs-sync adds a `CHANGELOG.md` entry (newest first, plain language a player could read). The security advisor runs with every push to the main database. Every third loop, an architecture pass with a code health check (step 7 of the table in Skills).
- A spec is a file in `docs/specs/`; a ticket is a GitHub issue (`docs/agents/issue-tracker.md`). The domain is in `docs/04-data-model.md`; decisions are lines in `docs/09-decisions-log.md` and `docs/09-new/`, not ADR files (`docs/agents/domain.md`).

## Skills

Where this section differs from the rules above or in `CLAUDE.md`, those rules win. Load the named skill before the work it covers; where two could apply, use the one named here. Say which skill you used in one line. If a named skill is not available in the session, say so and continue without it (several are installed only on Francis's PC).

**The build loop's steps.** The project's skills are in `.claude/skills/`.

| Step | What | Skill | Model |
|---|---|---|---|
| 1 | Design sitting with Francis | `grill-me` at the start of every sitting, until nothing is assumed; then `impeccable` and `hallmark` as below | Opus, medium |
| 2 | Spec, a file in `docs/specs/` | `to-spec` | Opus, medium |
| 3 | Tickets, GitHub issues, each sized for one fresh worker | `to-tickets` | Opus, medium |
| 4 | Build: the driver orchestrates; a fresh `builder` per ticket | `implement-spec`, `tdd` | Opus, medium |
| 5 | Review, once per spec (twice above 25 tickets) | `code-review` (the project's copy) | Fable, high |
| 6 | Retro, per spec | `retro`, `writing-for-agents` | Opus, high |
| 7 | Every third loop: an architecture pass, and with it a code health check by a fresh agent; both report only | `improve-codebase-architecture`, `codebase-design`, `domain-modeling`, `grilling` | Fable, high |

- Francis sits three times per loop: A, after step 1 (the mockup and the rulings); B, after step 3 (the spec's plain-language part and the ticket list); C, after step 5 (the built screen, the review, the retro findings).
- Francis starts steps 2, 3, 4, 6 and 7 himself. An agent does not start those five skills (`.claude/skills/README.md`, Who starts a skill). The driver tells him which command to type, at the moment each step is ready (`driver.md`, The loop). The code health check in step 7 is no skill: the driver starts it.
- `implement-spec` asks for as many workers as possible. The limits under Seats win.
- Step 5 keeps the Bugs and Rules passes of `REVIEW.md`: the project's `code-review` runs them with its standards pass, through the `reviewer` agent.

**Other skills still used**
- `engineering:system-design`: new services, data models, API boundaries.
- `superpowers:verification-before-completion`: before a worker reports "done" or "passed": say what was run and what was not.
- `superpowers:systematic-debugging`: any bug not obvious in one read. Reproduce before proposing a cause. (`engineering:debug` on the PC.)
- On `fix-` branches `tdd` works within the tests-first rule (Fix branches, below).
- `ponytail-audit`: whole-repo review, or "what can I delete", only when Francis asks.
- `engineering:deploy-checklist`: before any release with migrations or feature flags.

**UI** (mockups first and the design tokens still rule)
- `frontend-design`: the default for building new UI; `uiux` if it is not available.
- `design:accessibility-review`: before a UI ships.
- `design:ux-copy`: labels, errors, empty states (within the words and voice guide in 06).
- `impeccable`: only when Francis names it or one of its commands, with one standing use: the designer runs `impeccable critique` on each new mockup page before it goes to him.
- `hallmark`: only when Francis names it.
- `design:design-critique`: only when he asks for a critique without naming `impeccable`.

**When Francis names `impeccable` and `hallmark`**

Used on drawings (mockup pages) and as reports on built screens; never handed to a builder. A report changes nothing until he picks findings by number.

| Francis's question | Name | On |
|---|---|---|
| "Is this drawing good before I approve it?" | `impeccable critique` | a new mockup page |
| "What's wrong across this whole built screen?" | `impeccable audit` | a built screen, before a retest or sitting C |
| "It's nearly right, tidy it" | `impeccable polish` | a drawing |
| "This screen is too busy" | `impeccable quieter` or `distill` | a drawing |
| "Players keep missing this" | `impeccable bolder` (rare) | a drawing |
| "Things don't line up" or "the text hierarchy is off" | `impeccable layout` or `typeset` | a drawing |
| "Long names, 999, offline, errors?" | `impeccable harden` | states, before they're built |
| The first drawing of a whole screen looks like a template | `hallmark` | that drawing |

`impeccable colorize` and `animate` are not used unless a design sitting is changing the tokens.

**The driver's reminders.** One line each; a reminder, never a block, and he may say no.

| When the driver | It offers |
|---|---|
| puts a new mockup page to him for approval | for a whole new screen, `hallmark` (`critique` already ran: the designer's findings sit beside the drawing) |
| tells him a screen is ready to retest, or sitting C is near | `audit` |
| hears him say a screen is busy, misaligned or easy to miss | the matching command from the table above |
| brings a plan or a spec with undrawn states | `harden` |

**Data**
- `data:sql-queries` for SQL; `dataviz` before any chart.

**Rules**
- A review or audit Francis asks for himself reports only: change nothing until he picks findings by number. The local review before a merge is a different thing (Review before a merge).
- `hallmark` and `impeccable` are condensed ports without their tooling. Never claim a linter or detector ran.
- Of the Superpowers plugin (obra/superpowers), only the two skills named above are used. Its brainstorming, plan-writing, subagent and worktree workflows are not.
- Adobe and marketing skills: only when Francis names one.

**Not used in this project**

| Skill set | Why not |
|---|---|
| GIA Chief of Staff | reads the inbox, not the project |
| unslop | about 12,000 tokens, and its own style rules on pull request texts and docs |
| UI/UX Pro Max (`uipro init` is not run in this repo) | chooses colours and fonts, against hard rule 7 and mockups first |
| The rest of Matt Pocock's skills (its setup, triage, wayfinder and router skills, and every skill not in the loop's table) | eleven are the loop; the others would be a second way to do the same step |
| `ponytail`, `ponytail-review`, `engineering:code-review`, `product-management:write-spec`, `superpowers:test-driven-development` | replaced by the loop's skills; "the smallest change that delivers the ticket" is a line of the standards file |

## Short conversations

The retro citations of this file's rules: `.claude/agents/driver-history.md`.

Every reply re-reads the whole conversation, so a session's cost is its length times its replies (token review of 16 Dec 2026, grimoire-notes `scratch/token-usage/report-2026-12-16.md`: sessions past 250,000 tokens held half the spend).

- **The limit is 150,000 tokens** (tu-1). The hook `scripts/context-warn.mjs` warns a session past it. In the cloud `.claude/cloud/setup.sh` (from v2) installs it, but a cloud session keeps no record on its machine to count (seen 29 Dec 2026), so there the driver watches the length.
- **A fresh driver each morning, and at the limit.** At the limit the driver hands over on its own, without asking: a loop's thread through its STATUS file, the coordinator through the handover (both below).
- **One session per loop stage** (tu-2): design sitting, spec and tickets, building and merging, review and fix round, sitting C, retro. A session that runs a stage (a project thread, for example) writes its handover to the loop's STATUS file (grimoire-notes `scratch/<loop>/STATUS.md`) at the stage's end and stops; the next stage starts fresh from that file. Past the limit it hands over at its next stop, even mid-stage; a ticket's thread finishes its ticket (below, A worker started from a brief).
- **Few wakes** (tu-3): a session that waits on Francis or on another loop ends its turn and drops its pull request watch until the blocker clears. The coordinator wakes it with one message when the blocker clears. A session waiting on its own CI run lets the pull request watch, or one `send_later`, wake it at the run's end, and never polls (`.claude/agents/driver.md`, Start).
- **The handoff artifact** is grimoire-notes `memory/handover-driver.md`, on that repository's `main`: a short file of the current state, with the newest lines first and older ones moved to `memory/archive/`. The coordinator decides each line, at each step; its handover thread writes and pushes it, and no other thread does. A driver starts from it, never from history, and never resumes yesterday's conversation.
- **Notes go straight to notes `main`** (Francis, 2026-12-22): a thread commits only files in its own `scratch/<loop>/` folder of grimoire-notes (and `memory/main-db.md`, when it ran the push to the main database), and pushes them to `main` with no pull request (except as step 5 of the notes README says) and never a force push. The commands and the rest of the rule: grimoire-notes `README.md`.
- **The fresh context may come from `/clear`** in the same session, after the handoff is pushed with every running worker's ID, row, brief and branch. `/clear` keeps the session's trust card, pull request subscriptions, workers and container; a new session has none of them. Home Two may `/clear` likewise, restarting from the prompt the driver gives Francis.
- **A worker started from a brief** (builder, reviewer, tester, docs-sync, pack worker) finishes its task past the limit. It does not stop, hand over or start a fresh session for it.

## Budget rules

- Fresh session per topic; `/compact` before a long build step; point to files, never paste whole docs into prompts.
- Read the spec section you need, not the file (specs are large); the scout fetches line ranges.
- Subagents return summaries; never ask them to paste logs or files back.
- A worker's prompt cache lasts five minutes unless its agent file asks for one hour (`experimental`, `cacheTtl: 1h`, in its frontmatter). `builder` and `tester` ask for it, because they wait for checks: with five minutes, each wait longer than that writes the worker's whole conversation to the cache again. An agent that does not wait keeps the default, because a one-hour write costs 1.6 times a five-minute write. A session's own conversation has one hour without any setting. While the account draws on usage credits, every cache lasts five minutes. `npm run usage:report` shows the tokens written at each rate, for the sessions and for their workers (Francis, 23 Dec 2026; measured in grimoire-notes `scratch/opus-5-6-guidance/REPORT.md`).
- Fable only as the advisor, through the `designer`, `project-review` and `reviewer` agents, and in loop step 7. If Fable passes 35% of the week at the Thursday reset, the reviews of small pull requests go back to Opus, high; spec reviews stay on Fable. A Fable session starts with the question and the files, not with history.
- Francis watches Settings → Usage weekly: Fable stays under 35% of the week; past that, the rest of the week's design runs on Opus. **This rule is off until 2026-12-01** (a larger plan for November); design sittings stay on Fable until then.
- If the plan drops to a smaller one: `designer` switches to `model: opus`, effort high; Fable only for one or two approved decisions a month on credits.
- The CI review (on the **review** label only) and CHANGELOG draft run on the repository secret `ANTHROPIC_API_KEY`, with a monthly spend cap set in the Anthropic console. When the cap is reached, a review asked for by label says it did not run.

## Feedback at a sitting

At a sitting or a retest, collect Francis's feedback without acting on it until he says "go" or says to act on an item. Then hand over one grouped list (ruled · needs a ruling · technical) for the designer. There are no milestone gates (`CLAUDE.md`, No milestone gates).

## Shared files

- A pull request's manual checks and its status go in the pull request's own text.
- The board (`docs/status/board.md`), the status files (`docs/status/`) and the per-branch test lists (`docs/testing/`) are not used: read them as history only.
- **Pictures:** what waits for Design before merge and what is reviewed just after is in `docs/testing.md` (The component gallery).

## Saving CI minutes

Pull requests run check, database and layout by day. A merge to `main` runs check and database, and going live waits for those only. The night run (07:00 UTC) checks everything on `main`, pictures included; a red one is fixed first thing next day (`docs/testing.md`, The GitHub check). Previews use the **test** Supabase project. The push rule is under Workers.

- **The layout job runs only on a pull request labelled `ready`.** The driver adds the label after the local review and its fixes, so the layout checks run once per spec at its end (once per batch for plan work; a loop that moves screens also gets one run by hand mid-loop, `.claude/driver/building.md`). After adding it, re-run the labelled run, not the push run. Once it is on, every push runs layout: leave it on, except where `docs/testing.md` (Announced redraws) asks for a fresh labelled run. Taking it off and putting it back starts a second full layout run on the same commit. Before adding it, check the gallery line (`docs/testing.md`, Announced redraws). Docs-only pull requests never get the label.
- **No updating for its own sake.** A pull request merely behind `main` is not updated (except an integration branch before its first ticket and its review, or one that lacks a **stop** tooling change: `.claude/driver/building.md`, `tooling:behind`); one that conflicts merges `main` in (`npm run tip:green -- <branch>` exits 1 and says so: `docs/testing.md`, Git hooks). When that merge stops on conflicts in `docs/05-features.md` or `docs/06-screens-and-design.md`, run `npm run docs:merge`: it keeps both sides' rows, line by line, and stages the file; when it refuses, it names the row both sides changed, which is merged by hand. After a long wait, bring the pull request's text and spec lines up to date in the same push (`.claude/driver/sitting-c.md`).
- **Main's pictures sooner than the night run:** `gh workflow run check.yml --ref main`.
- **Re-run only a machine fault.** A real failure goes to a fresh worker.
- **Trial:** a local layout run before the push, to catch unannounced picture changes without a CI round (local renders differ slightly: a filter, not the final pictures).
- **Dependabot's pull requests** get the `ready` label by hand, from the driver, when they are ready to merge.
- **Design batches its docs:** one docs pull request per sitting of rulings.
- **New `09` lines wait in `docs/09-new/`**: a pull request never adds lines at the end of `docs/09-decisions-log.md`, so a merge to `main` no longer makes every other open pull request conflict. The driver has a `docs-sync` pull request run `npm run docs:fold` at each docs-sync, or once 10 or more files wait, and merges it quickly: it is the one pull request that touches the log's end. Only that branch folds or restamps (`scripts/fold-09.mjs`).
- **Small reviewed fixes may merge as one merge batch** (cq-2, `docs/design/rulings/process-ci-queue-2026-11-13.md`): each keeps its own local review first; a batch branch from `main` merges them in order, with one check and one merge commit; a real fault drops the culprit's merge and re-runs the batch once. A large piece travels alone. A merge batch is not a row batch.

## Fix branches: tests first

On a branch named `fix-…`, the first commit adds the failing test marked `it.fails` / `test.fails` (the check passes because it fails); the fix commit removes `.fails` and changes nothing else in that test, which must now pass. The history proves the test failed first; nothing is bypassed. The test guard hook (`scripts/guard-tests.mjs`, `docs/testing.md`) allows only those two edits to test files on a fix branch and says how when it blocks one. The commit hook (`scripts/guard-fix-commit.mjs`) refuses, on a fix branch, a commit that adds a test without `.fails` and also changes a file under `src/` outside the tests: the test and its fix in one commit. A ticket that fixes a fault is built on a `fix-<n>-…` branch, which its brief names (`.claude/driver/building.md`, Brief every worker).

**Test files change only through the Edit or Write tool** (the tools the test guard watches), never by a shell command (`sed`, a heredoc, a script). Write makes a new test file; that is not a breach. Two shell shapes go through, each alone as the whole command on one line with plain paths: `git mv <test file> <new test file>` (same folder group and ending, not on a fix branch), and `rm [-f] <file> …` of a test file the thread made that no branch holds, while no test file the last commit holds is deleted, staged or not (commit that deletion first; `scripts/guard-test-shell.mjs`, #1568). A folder that holds test files counts as one: `git mv <folder> <new folder>` goes through on the same terms, `rm -r` and a plain `rm` with a wildcard do not (#1580). A third shape takes whole live test files that Francis approved by name: `git rm <file> …`, no option, alone on its line, each file named in `scripts/approved-test-removals.json` on `origin/main`; an approved gallery picture goes the same way (#1887). To put a file on that list: Francis's yes to the exact list of files, then a reviewed pull request to `main` that adds each path with its ticket and the date of his yes (`kept` names any test moved to another file). Then the deleting branch takes `main` in (`docs/testing.md`, the hooks table).

A test-only correction, where the test is wrong and the app is right, goes on a branch NOT named `fix-`, which the driver names (e.g. `tests-chrome-borders`): its pull request states the cause in one sentence, and the local review confirms no file under `src/` changed (Francis, "A", 2026-11-28; `docs/09-decisions-log.md`).

## Measuring

- **Every worker's brief starts with `Row: <id>`** (a plan batch: `Row: <id> + <id>`; for a ticket, its issue number). The same line is in the worker's prompt itself: the usage report reads the prompt, not the brief file. A spec's pull request title names every ticket (`Spec: <name> (Rows: #a, #b, …)`); a plan batch's title names every row.
- The driver runs the usage report (`npm run usage:report`) at each Thursday reset, so a row's cost can be read.
- **⚑ raised** in a step, which only the builder knows, goes in the ticket's `pr-text.md`, then in the spec's pull request text (plan work: the pull request's text).
- **First-pass merge** (did a code pull request merge on its first push?) is counted by Project Review from GitHub's Check runs at each of its reviews and reported in `docs/health/project-review-<date>.md`. Francis reads both; a falling first-pass rate or a rising ⚑ count means the specs need work before the builder does.

## Work begun from a plan

None from 28 November 2026: a plan's unbuilt rows enter a loop (The build loop, above); their approved mockups and rulings carry into sitting A. Work already merged from a plan is unaffected.
