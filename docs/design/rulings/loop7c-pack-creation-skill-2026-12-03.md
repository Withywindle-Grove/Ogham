---
status: pending
milestone: Loop 7c, sitting A (intent `docs/intents/2026-12-01-pack-creation-skill.md`): the pack creation skill. Sitting A prepared, awaiting Francis
absorbed-into: nothing yet. Mockup: none: no screen; a skill and docs
supersedes: nothing yet. If 7c-12 (b) is ruled A, sp-20 (`loop7-supplement-packs-2026-11-30.md`) is marked superseded in the same commit
---

# Loop 7c: the pack creation skill (sitting A, prepared)

Prepared by the designer as a studio worker from the driver's brief, 3 Dec. Read on `main` at the branch point of `design-7c-sitting-a`. Sources: the intent (with its 2 Dec addition), the pack-rules project review (`docs/health/project-review-2026-12-02-pack-rules.md` on branch `pack-rules-review`, e8440b5c; "the review" below, its rule, contradiction and gap numbers kept), sp-20, lb-9, 09 and 10 searched for each ⚑, and issues #179, #409, #432. Francis waived the order rule on 3 Dec ("start 7c per advisor"): intent, sitting A, spec and tickets may start now; the build waits for the loop 7 retro.

**Mockup:** none: no screen; a skill and docs. If 7c-7 is ruled C (the app marks old packs), that part leaves 7c for its own loop with a mockup.

## What 7c delivers

1. **One pack-creation skill** (7c-1): the procedure only (intake, the audit, the survey and fit check, how to ask, the build, the checks in order, the review and when it ends, hand-over), naming 07 for every field.
2. **Asking, not guessing** (7c-3, 7c-4): a rule for which doubts stop the work, who answers, the form of a question (always with the skill's suggestion), and a per-pack file of answers so nothing is asked twice.
3. **The document audit** (7c-5, 7c-6): its shape, its words (the closed lists), when it is read, and a short guide on auditing well.
4. **One home per rule** (the review's nine homes): 07 says what a pack is (a new "whose words each field holds" table, the hidden-item section lb-8 asked for, `kindWord`); 11's header says how a gap is written; 09 keeps the why only (its stale Standing ruling on pack notes corrected); `.claude/README.md` gets the Pack Creator's row; a private runbook holds anything naming a folder or a drive.
5. **Deleted:** the converter's `SKILL.md` and `PLAYBOOK.md`, the five specialist skill folders as they stand, `docs/plans/pack-review-method.md`, the version 3 adventure schema (if `pack:check` covers it), and the second `pack-reviewer` (7c-12).
6. **Rebuilt packs sit beside the old ones** (7c-7): one rule the skill follows when naming and versioning a rebuild.
7. **Not delivered:** any pack (they stay private), app code, a screen, a format change (7c-2).

## Questions for the sitting, in order

One at a time. Each has the designer's lean (★) and one line why.

| # | Question | A | B | C | Lean, why |
|---|---|---|---|---|---|
| 7c-1 | **What does the skill look like?** | One skill folder: a main file (the procedure) plus one short file per specialist role (reader, mechanics, places, images, reviewer) inside it. The old converter, playbook, review method and five skill folders are deleted, each rule moved to its one home | One single file holding everything, specialists included | Keep today's files; only remove the duplicates and contradictions | ★ A: one home per rule, and a specialist session still loads only its part (keeps its context small) |
| 7c-2 | **Where does 7c stop?** | Skills and docs, plus the pack tools' own scripts (the old adventure schema retired, the Python tool tests run in a check). No app code, no format change (a gap 7c finds becomes a ⚑ for its own loop), no pack rebuilt; loop 8's rebuild is the proof | A, plus any format gap the clean-up finds, ruled and written into 07 in this loop | Skills and docs only; scripts untouched | ★ A: the intent asks for a skill and one home per rule; a format change pulls in app code and tests |
| 7c-3 | **How does the skill ask?** (intent ⚑ 1) | Two kinds of doubt. A doubt that changes a shape, an id, or many entries stops that part of the work and is asked at once. A doubt about one entry's reading is built with the skill's suggestion, marked, and asked in one batch at the end of the section. Every question comes with the skill's suggestion | One question at a time, as each doubt arises | One batch at the end of each section, for every doubt | ★ A: the costly late finds were shape doubts; reading doubts are cheap to batch, and you rule batches quickly ("all a") |
| 7c-4 | **A doubt about the format itself** (a rule the pack format can't express): ask first or build first? | Ask Design first, one message per gap with options and a lean; nothing new is built for it until ruled; the rest of the book goes on | Draft the field, build with it, list it at the end for a ruling (today's public skill) | Note it as a gap row and leave it out of the pack | ★ A: a drafted shape that is overturned costs a rebuild, the intent's exact problem; it is the Pack Creator's own private rule today |
| 7c-5 | **What shape is the audit?** (intent ⚑ 2, shape) | Notes per section of the book, in a short template: the part's kind, its tags and stat-block kinds from 07's closed lists, then free lines of guidance | Free text | A checklist | ★ A: your 7b audit was notes per section; using the closed lists from the start removes the second pass it needed (six spellings, 28 untagged sections) |
| 7c-6 | **When is the audit read, and with no audit?** (intent ⚑ 2, timing) | Read in full before the build, and again beside each section. Where it and the skill's survey disagree, the audit wins and the skill reports the difference. With no audit, the skill writes its survey in the audit's template and you correct it before the build | Read once before the build; with no audit the skill carries on and asks more | Read beside each section only | ★ A: you pick or correct instead of starting from nothing (the intent's words), and the audit stays the one source of guidance |
| 7c-7 | **How are rebuilt packs told apart from the old ones?** (intent, 2 Dec) | Same pack ids, imported into a second GM account for the new campaign; the old account keeps the old campaign and its packs untouched. The rebuild's version starts a new major number. Nothing changes in the app | New pack ids for every rebuilt pack, imported into the same account beside the old ones; the old ones' names untouched | The app marks an old pack "older" in the library (a screen: its own loop, with a mockup) | ★ A: the library is per account, so the same id in one account would update the old pack and break the old campaign; a second account keeps both whole at no build cost, and the version number marks the newer one quietly. Cost: you sign in to switch |
| 7c-8 | **Whose words, in an adventure pack?** (review ⚑ 3) | Own words for descriptions, the book's words where the wording is the clue (today's skill) | The book's words or your own, the maker's choice (the 3 Nov ruling) | The book's exact words, as in a setting pack, except the few fields that are the app's or the pack's own, listed in one 07 table | ★ C: one rule for every pack kind; the packs are private; no rewording cost, and it settles four other contradictions |
| 7c-9 | **Do the loose ends in 7c's files join 7c?** | `meta.changelog` (off the converter's schema) and #179 (the checker against 07 on a hidden single field) join 7c; #432 (one item-keys list and its database test) stays its own ticket; #409's ⚑ 1 is ruled "Later": loop 8's rebuild moves every old id, and `pack:check --stack` already warns | All four join 7c | None joins; each stays where it is | ★ A: the first two are words and checks the skill relies on; the other two are database and app code, outside 7c (7c-2) |
| 7c-10 | **When does a pack review end?** (review ⚑ 4) | At most two rounds; whatever is still open after round two is handed over as a list with the scorecard; no third round | Repeated until one comes back clean | The scorecard alone, no round limit | ★ A: a fixed end; the list keeps nothing hidden |
| 7c-11 | **Does an update to a pack need the full review?** (review ⚑ 11) | No: `pack:diff`, `pack:check --stack` and a review of the changed entries only. The full method for a new pack or a new format version | Yes, every update | The Pack Creator decides each time | ★ A: one pack went through 70+ patch builds in eight days; a full review each time is unaffordable, and the tools for the light check exist (loop 7) |
| 7c-12 | **All A?** The smaller ones, each with A as the lean: (a) **one reviewer** under one name, reading the pack, the book, 07, the ID plan and the app's code, and the builder's notes only after its own findings (review ⚑ 5); (b) **sp-20 is withdrawn** (the skill comes in 7c, not at the end of loop 8), and its proof carries: loop 8 is built from the skill alone, and what the skill lacked is a retro fix (⚑ 7); (c) **no one pack is the template**: 07 is, with the adventure model up to its third area as lb-6 said (⚑ 8); (d) **a private runbook** holds every step that names a folder, a drive or a source; the public skill names the steps in neutral words; tests read one folder (⚑ 9); (e) **the Pack Creator's row** in `.claude/README.md` writes down the model and effort it runs on today, no change in spend (⚑ 10); (f) the stricter **neutral-words rule** for notes and gap rows (no page numbers, rolls or rules text in the repository) goes public in 11's header (⚑ 12); (g) **your own packs**: unapproved text marked as a draft, tables approved batch by batch, made public in the skill (gap 10); (h) the skill **counts** its doubts, its guesses and the guesses overturned, in each hand-over, so the intent's problem can be measured (gap 1 g) | | | | ★ A for all eight: each settles a contradiction with the option the records already follow |

**Routed, not asked** (the review's ⚑ that are not Francis's): ⚑ 6, read-aloud crops while the app leaves them out: the Pack Creator answers, then Design, and 7c-8 C may make it moot (the text is carried). ⚑ 13, "nothing written for the app" against app text: Design writes it into 07's "whose words" table (7c-8).

## Already ruled (not asked again)

| What | Source |
|---|---|
| The pack specialist is kept and becomes one skill | lp-12, `process-loop-2026-11-27.md` |
| 7c comes after the retros of 7 and 7b; loop 8 the setting, 9 the zine, 10 the adventure. Order waived 3 Dec for intent, sitting A, spec and tickets; the build waits for the loop 7 retro | lb-9; Francis, 3 Dec ("start 7c per advisor") |
| Private packs keep the books' exact wording for rules; the 8-word check is information only | 09, 2026-11-03 `[ip]` |
| Pack changes are the Pack Creator's alone; it builds in its scratch folder, then copies the finished file into `packs/` | 09, 2026-11-24 `[process]` |
| The Pack Creator sees its pack through a test-project account and a "Pack bench" campaign; no trial copy before an Update | sp-17, sp-18 |
| Pack ids kept; renames and neutral hidden-item ids through `replaces` | lb-7, lb-10 |
| Links the book does not draw: marked added, each checked with the GM before the pack is final | lb-5, lb-21 |
| The 19 tags and the 22 stat-block kinds are closed lists in 07 | lb-27; 09, 2026-12-01 |
| A hidden item's old ids stay off players' devices (built, #409) | lb-28 |
| The checker prints exactly today's words; a wording change is a separate ruling | arch2-9, `arch-pass-2-2026-12-02.md` |
| The packs themselves are out of scope; no game IP in the repository | The intent; hard rule 2 |
| Neither campaign has started past character creation; nothing is carried across; the old campaign is retired once all has moved | The intent, 2 Dec |

## Assumptions (not said by Francis; each could become a question)

1. "The human" the skill asks is Francis for a reading of the book, and a `designer` session for a shape; the Pack Creator is the skill's user.
2. The answers to past questions are kept per pack, privately, beside the pack, and the skill reads them before asking.
3. The skill moves to `.claude/skills/pack-creation/`, so a session can load it as a skill (review gap 17). Where it lives is technical (Claude's); the Pack Creator changes its private hand-over to load it.
4. The Pack Creator inventories its own PC notes (the review's empty section) before the spec, and those rules join the same homes.
5. 7c changes no checker message (arch2-9). A rule the checker enforces is named in the skill by a link to `docs/testing.md`, not restated.
6. The version 3 adventure schema is retired in favour of `pack:check`, which already knows the ruled fields (stale 4). Technical, since no player sees it.
7. The Python tool tests run in a check with Python's standard library only. If any test needs a package (a PDF reader), that is a new dependency and a ⚑ (hard rule 9).
8. The skill names 07 as it stands after setting-format and place-words merged (2 Dec); adventure-format's fields join it when that spec is built.
9. Stale lines outside 7c's files are corrected in the same docs update: 09's Standing ruling on pack notes ("three short sentences in your own words"), and 10's line asking to reword the private test pack's notes.
10. 7c-7 A assumes a pack file can be imported into a second account as it is. I did not check the import path for that.

## What I did not check

- The private notes, the Pack Creator's PC notes and the packs (not readable here).
- Which files a pack session really loads today (review gap 17).
- Whether the second-account route in 7c-7 A has a catch in sign-in or in the players' invitations.

Docs to update (after the sitting): this file's rulings; 09 one line per ruling (`YYYY-MM-DD — [packs] or [process] decision — why`); 10, the intent's two ⚑ out; the intent's Links line; sp-20 superseded if 7c-12 (b) is A. The rest (07, 11, `.claude/README.md`, the skill) is the spec's.
