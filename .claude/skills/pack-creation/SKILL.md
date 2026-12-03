---
name: pack-creation
description: Make or update a private content pack from a book the owner has, or from the owner's own material, as the Pack Creator. The procedure in order (intake, the audit, the survey and fit check, compare with the earlier build, asking, the build, the checks, the review and its end, the hand-over), who the team is, and the owner's own packs. Use at the start of every pack job.
---

# Pack creation

The procedure for making a pack, in order. **What a pack is** (every field, shape, closed list and content rule) is [07](../../../docs/07-content-packs.md): this skill names it by link and never restates it. **Where this skill and 07 differ, 07 wins.** Every step that names a folder, a drive or a source is in **the private pack runbook** (the notes repository); this file says the step in neutral words and points there. Rulings: [loop 7c](../../../docs/design/rulings/loop7c-pack-creation-skill-2026-12-03.md), [7c-13 and 7c-14](../../../docs/design/rulings/loop8-intent-flags-2026-12-03.md), [7c-15 to 7c-19](../../../docs/design/rulings/491-flags-2026-12-03.md).

Packs are private and never committed; this skill and its tests hold invented examples only ([`CLAUDE.md`](../../../CLAUDE.md), hard rule 2). The repository names a pack only by its neutral alias ([`00-start-here.md`](../../../docs/00-start-here.md), Where things are).

## The team

You are the Pack Creator: you run this procedure, own the ID plan, start the roles, merge their pieces, run the checks and hand over. Each role keeps a short file of its own steps.

| Role | Its file | Writes | Runs |
|---|---|---|---|
| Reader | [`roles/reader.md`](roles/reader.md) | The outline, the ID plan, the page map, the read-aloud boxes | First, for a rulebook or an adventure |
| Mechanics | [`roles/mechanics.md`](roles/mechanics.md) | Setting kinds, tables, stat blocks, items, treasure, shops, hooks | After the Reader, beside Places and Images |
| Places | [`roles/places.md`](roles/places.md) | Places, routes and added links, people, factions, rumours, tracks, timeline, pre-mades, an adventure's hooks | After the Reader, beside Mechanics and Images |
| Images | [`roles/images.md`](roles/images.md) | Images, the manifest, the bundle | After the Reader, beside Mechanics and Places |
| Reviewer (`pack-reviewer`) | [`roles/reviewer.md`](roles/reviewer.md) | The coverage report, handed back as its message for you to save; it fixes nothing | Last, in a fresh session, each round |
| Conversion | `roles/conversion.md` | After loop 10, not written (7c-1b) | — |

Who a job needs: a small homebrew, Mechanics and the Reviewer (you write its small ID plan); a rulebook or a setting's section, the Reader, Mechanics and the Reviewer; an adventure, all five. Start each role as a subagent told to follow its file, with its page range and its part of the ID plan; start Mechanics, Places and Images in one message so they run together. Without subagents, run them one after another yourself, each from its file.

## 1. Intake

1. **Rights.** Only material the owner says they own or may use. A request to share a pack publicly is out of scope: it needs its own IP review.
2. **The source's name.** Ask "What's this source called?", pre-filled from the PDF's title, and slug it (lowercase, dashes; an edition or publisher suffix when two sources clash). The private files carry the slug; the real name lives only in them and in `meta.name`. Where the files live: the runbook.

   | File | Name |
   |---|---|
   | The pack | `<source-slug>-<version>.pack.json` |
   | A build candidate | `build/<source-slug>-candidate-<version>.pack.json` |
   | A conversion pack | `conv-<from-slug>-to-<to-slug>-<version>.pack.json` |
   | The pack's answers, its audit, its gap report | Beside the pack: the copies of [`answers.md`](answers.md) and [`audit.md`](audit.md), the gap report |

3. **Kind, format version and `meta`** as 07 sets them: [Pack basics](../../../docs/07-content-packs.md#1-pack-basics-ruling-1-ruling-13) (`meta.id`, `meta.code`, `meta.requires`, `meta.pageOffset`, `meta.changelog`) and [Versions](../../../docs/07-content-packs.md#versions). `meta.id` is the neutral alias, never the slug. Ask the owner for an adventure's code and the setting packs it goes with; propose a code from the title.
4. **A rebuild or an update** (7c-7 B). A pack rebuilt after 7c takes a **new** `meta.id` and sits beside the old pack in the same account; the old pack's name is untouched. An update keeps its pack id (lb-7). Inside a rebuilt pack entry ids are kept, a rename going through `replaces` (lb-10's neutral hidden-item ids apply). Packs that need each other move together: a rebuilt supplement's `requires` names the rebuilt setting's new id, and the pins pack between two settings is rebuilt against that new id in the same loop (7c-14; pins: [References between packs](../../../docs/07-content-packs.md#13-references-between-packs-ruling-13)).
5. **Tools.** The Python tools are in [`scripts/`](scripts/) (each prints its usage with `-h`); rendering and cropping use PyMuPDF, pictures Pillow. If either is missing, say what it is and why and **wait for a yes** before installing. Run Python with `py -E` (Windows) or `python3 -E`, never `-I`.
6. **Other sources.** A rulings export from the app: fit-check each ruling, update the homebrew pack its header names, bump its version, list the ruling ids applied in the hand-over. A GM's plain request ("a two-headed goat as a pet"): ask only what matters (the kind of entry, its numbers and rules in the GM's words, the setting it extends, an option gating it, who sees it), write a small homebrew pack named after the request's subject, and check it like any pack.
7. **Read the answers file** beside the pack before anything else: nothing already answered is asked again.

## 2. The audit

The owner's audit of the book is optional and preferred (7c-5 A, 7c-6 A); its template and the guide to writing one are [`audit.md`](audit.md). Read it **in full before the build**, and again **beside each section** as you build it. Where it and your survey disagree, **the audit wins**: build to it and list the difference in the hand-over. With no audit, write your survey in the audit's template and hand it to the owner to correct **before the build**.

## 3. The survey and the fit check

The survey (before any conversion): what the source is, by three questions (rules or places; stand alone or lean on another pack; add, change or decorate); who sees what, entry by entry; a chapter map with page ranges and a count per kind; the rules that touch the app's systems; anything unusual. Give a section a tag or a stat-block kind only after reading the section, never from its heading alone.

The fit check: each rule and data shape against 07 and the app. Before shaping a field, read its 07 section's **"What the app does with it"** line. It fits (build it); it needs a format extension or an app change (a format doubt: §5, and a row in [11](../../../docs/11-modelling-gaps.md) as its header says); or it is out of scope (leave it out with the reason). Never invent a shape when one in 07 fits. The result goes in the pack's private gap report. `meta.proposedExtensions` is no longer used (7c-3).

## 4. Compare with the earlier build (7c-13)

For a pack that replaces an older pack of the same book. After intake, before the build: read the old pack's change list (`meta.changelog`). As each section is built, compare the two packs entry by entry, by id, a neutral rename matching through `replaces`: `npm run pack:diff -- <old> <new>` ([`docs/testing.md`](../../../docs/testing.md#running-the-checks)). Each difference is a doubt carrying your suggestion, asked as §5 says, and counted (§9). An old pack with no `meta.changelog`: the comparison is the whole input, and the hand-over says the old pack had no change list.

## 5. Asking, not guessing (7c-3 A, 7c-4 A)

| The doubt | What the skill does | Who answers |
|---|---|---|
| It changes a shape, an id, or many entries | Stops that part at once and asks; the rest of the book goes on | The book's owner (Francis); a shape the format can't hold goes to Design |
| A rule the format can't express | One message per gap to Design, with options and a lean; nothing is built for it until ruled; a register row in 11 | Design, then Francis |
| One entry's reading | Builds it with the skill's suggestion, marks it, asks in one batch at the section's end | The book's owner |

- Every question carries your suggestion and the page. Each answer goes into the pack's answers file at once.
- A gap message to Design has six parts: what the book does (in neutral words), an invented example, what the pack and the app do today, the options with a lean, the timing, and what the lean would **not** cover, counted. How its register row is written: 11's header.
- **How to read a book.** The book's words in every field but the pack's own ([Whose words each field holds](../../../docs/07-content-packs.md#whose-words-each-field-holds)). Where the book gives nothing, the pack gives nothing. Two volumes disagree: errata first, then the subject's home volume; a summary page loses to the full entry; a line in the entry's `notes`. Errata and misprints: 07's "Around the table". A pack that draws on another book keeps to that book's spirit: its own terms, and its silences left silent.

## 6. The build

- **Stages:** a setting is built in stages, one system group per stage, a version per stage, each ending with the checks (§7); an adventure is built whole, split by page range along chapter breaks.
- **The ID plan is yours:** only you change it. A role proposes an unplanned id in its piece; you accept, rename or merge it and tell the others. Merge the pieces into the pack; the same id from two pieces is a conflict: keep the plan owner's and note the other.
- **Build by script.** Every extraction and every fix is a script; re-running the chain rebuilds the pack. A fix script is named by its topic and date, and a second run gives the same bytes. A data-only fix edits the pack file as bytes and proves that only the intended keys differ (`pack:diff`). A build script that no longer makes the shipped pack says so at its top. A hand edit that can't be avoided goes in `meta.changelog`, so the next rebuild folds it into a script. Paths are constants at a script's top. Never force-delete a folder tree: make a new folder.
- **After a ruling**, re-shape in one scripted pass that the merge calls last, so later stages come out right.
- **A verify step** compares a unit only with entries from its own printed page or the one beside it, never with a match anywhere in the pack.
- **A setting's conversion targets** (7c-14): while you read a setting, write into the answers file's conversion section how it expresses each rules area (one line per area; the list is in [`answers.md`](answers.md)). Nothing is converted: conversion is its own loop after loop 10.
- **A fault seen in passing**, outside the job, is reported, not fixed.
- Book text dumps stay private with the pack (the runbook), never in the repository.

## 7. The checks, in order

What each check does is [`docs/testing.md`](../../../docs/testing.md#running-the-checks) and [`docs/pack-checker.md`](../../../docs/pack-checker.md); a rule a checker enforces is not restated here.

1. `npm run pack:check -- <pack>`: nothing left out; explain anything the editor still asks about. A note you and the owner have ruled goes in `checker-accepts.json` (07, "What `pack:check` adds for a setting").
2. The stack check: `npm run pack:check -- --stack <setting> <pack> …`, lowest first.
3. Inside each stage, before the scorecard: every table and per-level value compared with the book **by script, over the whole population**; the text check ([`text_fidelity.py`](scripts/text_fidelity.py)), each miss fixed or kept with a reason; kits and stacks, then a level 1 character of every class levelled up once; the import on the Pack bench ([`docs/testing.md`](../../../docs/testing.md#the-pack-bench-npm-run-benchsetup-npm-run-benchrun)), its preview's counts matching the checker's. The copy check ([`copy_check.py`](scripts/copy_check.py)) is information only.
4. **The scorecard** ([`book_units.py`](scripts/book_units.py) → [`map_units.py`](scripts/map_units.py) → [`score.py`](scripts/score.py), with [`triage_list.py`](scripts/triage_list.py)): a gate, 100% carried and 0 unexplained misses.
5. The review (§8).

Before you trust an empty result, see "Empty results" below. Before a pack is shared, run the checker from `main`, never the working copy's own commit; what else must pass, and the sharing itself: the runbook.

## 8. The review and when it ends (7c-10 B, 7c-11 A, 7c-12 a)

| A pack is | Its checks, in order | It ends when |
|---|---|---|
| New, or on a new format version | `pack:check`; the stack check; the scorecard (a gate: 100% carried, 0 unexplained misses); then independent reviewer rounds | A reviewer round comes back clean; no round limit |
| An update | `pack:diff`; `pack:check --stack`; the scorecard on the changed chapters; reviewer rounds on the changed entries only | The same |

Start each round as a new, fresh `pack-reviewer` session; what it reads, and when, is [`roles/reviewer.md`](roles/reviewer.md). It writes no file and hands its coverage report back as its message: save it, private, beside the pack (the runbook). Sort its findings by the role that owns the entry and send each role its list; a page-map or ID-plan problem is yours. Fix the root cause too (usually a tool), re-merge, re-check, and start a new round.

## 9. The hand-over

Tell the owner, in a few short lines:
- where the pack, its pictures and the coverage report are (the runbook);
- the counts per kind and the checker's result;
- the open items, each with its page and what to decide (or "nothing open");
- **the counts** (7c-12 h, 7c-13): doubts asked; entries built on a suggestion; those the owner overturned; and, for a pack that replaces an older one, the differences the compare raised (or that the old pack had no change list);
- where the audit and your survey differed;
- the version's lines added to `meta.changelog`; the register rows added, by G-id; the ruling ids applied, for a rulings export;
- for a bundle: [07 §9](../../../docs/07-content-packs.md#9-images-ruling-9), the folder a bundle is zipped from.

The private pack index and the back-up: the runbook.

## The owner's own packs

For packs the owner writes (7c-12 g; R115 to R117, R132, R133, ruled "c" on 3 Dec):
- Unapproved text is marked as a draft; tables are approved batch by batch.
- One sample before the batches. Every approval is kept in the owner's words with its date. Drafts stay outside the pack's folder until the owner says to put them in. A short or unclear yes is read narrowly, and the reading told back.
- The owner's own files are the owner's to edit; a later mark-up by the owner wins over the built pack.
- The owner's own characters are never adapted, trimmed or renamed into another place: write a new one, and ask before reusing one.
- The packs follow the owner's voice guide; where it is: the runbook.
- After the last batch: an independent read before the build, and every count added up by script.

## Empty results

A check that comes back empty is evidence only when it could have found something: try it once against a thing you know is there. Traps on the Windows PC that return nothing, or the wrong thing, with no error (and those in [`CLAUDE.md`](../../../CLAUDE.md), Things Claude gets wrong: `python -I`, long heredocs):
- The Grep tool, or plain `rg`, from the repository's root finds nothing in a git-ignored folder: use `rg -uu "<text>" <folder>`, or give the folder itself as the path.
- `npm` in PowerShell is refused under the default policy: `npm.cmd`, `npx.cmd`, or Git Bash.
- `>` or `Out-File` in Windows PowerShell 5.1 writes UTF-16, which `grep` then misses: redirect from Bash.
- `2>&1` in Windows PowerShell 5.1 makes a command that worked read as failed: read `$LASTEXITCODE`.
- `git rev-parse --short A B` fails: one revision per call.
- A Windows path in a `sed` pattern, or a doubled backslash typed into an agent's Bash, matches nothing: replace in Python or Node, or run a saved script.
- A list cut short (`head`, a tool's default limit) is not complete: count first.
