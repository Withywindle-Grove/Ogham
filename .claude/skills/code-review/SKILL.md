---
name: code-review
description: "Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). Runs both reviews in parallel sub-agents and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to \"review since X\"."
---

Two-axis review of the diff between `HEAD` and a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating issue / spec?

Both axes run as **parallel sub-agents** so they don't pollute each other's context, then this skill aggregates their findings. Start every sub-agent with a fresh context window.

The issue tracker should have been provided to you. If not, read `docs/agents/issue-tracker.md` (this repo configures the tracker there by hand; the setup skill is not installed).

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

Capture the diff command once: `git diff <fixed-point>...HEAD` (three-dot, so the comparison is against the merge-base). Also note the list of commits via `git log <fixed-point>..HEAD --oneline`.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff is non-empty. A bad ref or empty diff should fail here, not inside two parallel sub-agents.

**In this repo, a green tip first:** for a pushed branch (a loop's integration branch, a pull request's head), run `npm run tip:green -- <branch> --review-start` (unfinished `layout shard` jobs alone do not hold it; it names them, and they are read before `ready`: `.claude/agents/driver.md`, After each merge is pushed). Exit 1 (red, or its pull request conflicts with `main`) or 2 (`check` or `database` still running): stop, and report it to the driver; no review starts on a tip CI has not passed, since a red one goes to a fresh worker first. Exit 3: report that the checks could not be read (retro of fixes loop 3, finding 2: the review ran on a tip whose `database` check had been red for 3 hours, and spent an Important finding on it).

**In this repo, the related tests 5 times:** run `npm run test:repeat -- --related <fixed-point>`. A test that fails in any run is an Important finding (a race), with its name and how many runs failed (retro of the device copy loop, finding 3: a race CI passed by luck failed 5 of 15 runs on the reviewed tip).

**In this repo, the comment names its tip:** the review's comment ends with the line `Reviewed: <the full sha of the head reviewed>`, so `npm run review:covers` can tell what came after it (retro of the device copy loop, finding 1a).

### 2. Identify the spec source

Look for the originating spec, in this order:

1. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.), fetched via the workflow in the tracker doc.
2. A path the user passed as an argument.
3. A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

### 3. Identify the standards sources

Search the repo for every file that documents how code should be written. In this repo the standards file is `docs/12-coding-standards.md`; it must be on the list, with `REVIEW.md` and the hard rules in `CLAUDE.md`.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name**: a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code**: the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Feature Envy**: a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps**: the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession**: a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches**: the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery**: one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change**: one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality**: abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains**: long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man**: a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest**: a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

### 4. Spawn both sub-agents in parallel

**In this repo (local change):** spawn each sub-agent as the `reviewer` agent, never as a general agent (a general agent runs on a smaller model here). The Standards sub-agent also runs passes 1 (Bugs) and 2 (Rules) of `REVIEW.md`, and reports them under `## Bugs and rules` before `## Standards`; the word limit below does not apply to that part. The Spec sub-agent is pass 3 of `REVIEW.md`, with the spec in place of the plan.

Issue both sub-agent calls together, in the foreground, and aggregate the reports they return.

**Every sub-agent prompt in this repo also carries two lines** (retro of the reader faults loop, finding 5: a pass cut off by the usage limit handed back nothing, and the review waited about 10 hours for a full re-run):
- "You have a budget of about 100 tool calls. Near it, stop and hand back what you have, with a list of what you did not reach."
- "Before you call a database test or a layout check 'not run', read the tip's check runs (`gh api repos/<owner>/<repo>/commits/<sha>/check-runs`) or the files the brief names: CI runs them." Where the reviewer has no `gh`, give it the check runs as a file.

**Standards sub-agent prompt** should include:

- The full diff command and commit list.
- The list of standards-source files you found in step 3, **plus the smell baseline from step 3** pasted in full (the sub-agent has no other access to it).
- The brief: "Report, per file/hunk where relevant, (a) every place the diff violates a documented standard: cite the standard (file + the rule); and (b) any baseline smell you spot: name it and quote the hunk. Distinguish hard violations from judgement calls: documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Skip anything tooling enforces. Under 400 words."

**Spec sub-agent prompt** should include:

- The diff command and commit list.
- The path or fetched contents of the spec.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep); (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Under 400 words."
- **In this repo, the frames and the built pictures**, one pair per frame a ticket names, from `npm run pictures:tip -- <branch> <mockup.html> <ids>`: the frame and the tip's built screens side by side in `test-results/pictures-tip/<tip>/`, with `pairs.md` (retro of Pack tab 10a, finding 3). Add to the brief: "Open each pair with Read. List each difference in colour, typeface, size, place and button form. A difference that is not a listed departure is Important. For each listed departure: does it break an approved frame or a ruling? Yes is Important (`REVIEW.md`, What Important means). End with one line: `Pictures: <n> pairs opened`, or `Pictures: none, no frame named` when no ticket names a frame." (Retro of the encounter steps loop, finding 1b; dungeon turn retro, finding 2.)

If the spec is missing, skip the Spec sub-agent and note this in the final report.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Don't pick a single winner across axes: that's the reranking the separation exists to prevent.

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.
