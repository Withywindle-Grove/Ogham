---
status: pending
milestone: Loop 7c, sitting A (intent `docs/intents/2026-12-01-pack-creation-skill.md`): the pack creation skill. Ruled 2026-12-03 by Francis (7c-1 to 7c-12, and 7c-1b added at the sitting)
absorbed-into: `docs/09-new/design-7c-sitting-a.md` (the 09 lines); the spec `docs/specs/pack-creation-skill.md`. 07, 11, `.claude/README.md` and the skill wait for the spec's build. Mockup: none: no screen; a skill and docs
supersedes: sp-20 (`loop7-supplement-packs-2026-11-30.md`), by 7c-12 (b). lb-7's "each pack keeps its pack id" (`loop7b-setting-and-adventure-packs-2026-11-30.md`), for packs rebuilt after 7c, by 7c-7
---

# Loop 7c: the pack creation skill (sitting A, ruled 2026-12-03)

Prepared by the designer as a studio worker from the driver's brief, 3 Dec. Read on `main` at the branch point of `design-7c-sitting-a`. Sources: the intent (with its 2 Dec addition), the pack-rules project review (`docs/health/project-review-2026-12-02-pack-rules.md`; "the review" below, its rule, contradiction and gap numbers kept), sp-20, lb-9, 09 and 10 searched for each ⚑, and issues #179, #409, #432. Francis waived the order rule on 3 Dec ("start 7c per advisor"): intent, sitting A, spec and tickets may start now; the build waits for the loop 7 retro.

Ruled by Francis on 3 December, one question at a time, through the driver; his words below are exact.

**Mockup:** none: no screen; a skill and docs (7c-7 B needs no app change).

## What 7c delivers

1. **One pack-creation skill** (7c-1 A): one skill folder, a main file for the procedure (intake, the audit, the survey and fit check, how to ask, the build, the checks in order, the review and when it ends, hand-over) and one short file per specialist role, naming 07 for every field. It leaves room for a conversion specialist after loop 10 (7c-1b B).
2. **Asking, not guessing** (7c-3 A, 7c-4 A): two kinds of doubt (a shape doubt stops that part and is asked at once; a reading doubt is built with the suggestion, marked, and asked in one batch at the section's end); a format doubt goes to Design first; every question carries the skill's suggestion; a per-pack file of answers so nothing is asked twice.
3. **The document audit** (7c-5 A, 7c-6 A): notes per section in a short template using 07's closed lists; read in full before the build and beside each section; the audit wins over the survey; with no audit, the skill writes its survey in the audit's template for the human to correct. A short guide on auditing well.
4. **One home per rule** (the review's nine homes): 07 says what a pack is (a new "whose words each field holds" table: the book's exact words in every pack kind except the app's and the pack's own fields, 7c-8 C; the hidden-item section lb-8 asked for; `kindWord`); 11's header says how a gap is written (with the stricter neutral-words rule, 7c-12 f); 09 keeps the why only (its stale Standing ruling on pack notes corrected); `.claude/README.md` gets the Pack Creator's row (7c-12 e) and one reviewer (7c-12 a); a private runbook holds anything naming a folder or a drive (7c-12 d).
5. **The review and its end** (7c-10 B, 7c-11 A): the scorecard as a gate (100% carried, 0 unexplained misses), then independent reviewer rounds repeated until one comes back clean. An update: `pack:diff`, `pack:check --stack`, the scorecard on the changed chapters, reviewer rounds on the changed entries only, until clean.
6. **Deleted:** the converter's `SKILL.md` and `PLAYBOOK.md`, the five specialist skill folders as they stand, `docs/plans/pack-review-method.md`, the converter's adventure schema (7c-2 A; `pack:check` covers the ruled fields; on `main` it is now a version 4 file, the review read version 3), and the second `pack-reviewer` (7c-12 a).
7. **Rebuilt packs sit beside the old ones** (7c-7 B): a rebuilt pack takes a new pack id and is imported into the same account beside the old one; the old ones' names untouched; no app change.
8. **Loose ends joined** (7c-9 A): `meta.changelog` and #179 (the checker against 07 on a hidden single field).
9. **Not delivered:** any pack (they stay private), app code, a screen, a format change (7c-2 A); a conversion mode (7c-1b B: its own small loop after loop 10).

## Ruled at sitting A (Francis, 3 Dec, through the driver)

The questions below this section are kept as offered; this table is what holds.

| # | Ruled | His words | What holds |
|---|---|---|---|
| 7c-1 | A | "a." | One skill folder: a main procedure file plus one short file per specialist role. The old converter, playbook, review method and five skill folders are deleted, each rule moved to its one home |
| 7c-1b | B | "do we need a dedicated converter (for coverting packs that prefer one rules setting into another? …)"; then "7c-1b - b." | Added at the sitting by Francis. Converting a pack written for one setting's rules into another rules set is **its own small loop after loop 10**. 7c leaves room: a place for a "conversion" specialist file in the skill folder, and a per-pack answers file able to hold conversion answers. The first use: a players' handbook written for one setting's rules, converted to another rules set, after loop 10. Options put: A a mode of the one skill in 7c; B later, its own small loop; C never |
| 7c-2 | A | "a" | Skills and docs, plus the pack tools' own scripts (the old adventure schema retired, the Python tool tests run in a check). No app code, no format change (a gap 7c finds becomes a ⚑ for its own loop), no pack rebuilt; loop 8's rebuild is the proof |
| 7c-3 | A | "a" | Two kinds of doubt. A doubt that changes a shape, an id or many entries stops that part and is asked at once. A doubt about one entry's reading is built with the skill's suggestion, marked, and asked in one batch at the section's end. Every question comes with the skill's suggestion (the intent's ⚑ 1) |
| 7c-4 | A | "a" | A format doubt goes to Design first, one message per gap with options and a lean; nothing is built for it until ruled; the rest of the book goes on |
| 7c-5 | A | "a" | The audit is notes per section of the book, in a short template: the part's kind, its tags and stat-block kinds from 07's closed lists, then free lines of guidance (the intent's ⚑ 2, shape) |
| 7c-6 | A | "a" | The audit is read in full before the build and again beside each section; where it and the survey disagree, the audit wins and the skill reports the difference; with no audit, the skill writes its survey in the audit's template and the human corrects it before the build (the intent's ⚑ 2, timing) |
| 7c-7 | B | "b"; then "yes" to its reach | **New pack ids for every rebuilt pack**, imported into the same account beside the old ones; the old ones' names untouched; no app change. It narrows lb-7's "each pack keeps its pack id" to an update of a pack: a pack rebuilt after 7c takes a new id. Packs that need each other move together (a rebuilt supplement points at the rebuilt setting's new id). Inside a pack, entry ids are kept and renamed through `replaces`; lb-10's neutral ids still apply |
| 7c-8 | C | "c" | **The book's exact words in every pack kind** (setting, supplement, adventure), except the fields that are the app's or the pack's own, listed in one 07 table ("whose words each field holds"). Settles the review's contradictions 1 to 5; the routed ⚑ 13 is answered by the same table |
| 7c-9 | A | "a" | `meta.changelog` and #179 join 7c; #432 stays its own ticket; #409's ⚑ 1 is ruled "Later" (loop 8's rebuild moves every old id, and `pack:check --stack` already warns) |
| 7c-10 | B | "b"; after the scorecard was explained, "keep b" | **The scorecard is a gate** (100% carried, 0 unexplained misses); then independent reviewer rounds are **repeated until one comes back clean** (today's method). No round limit |
| 7c-11 | A | "a" | An update gets `pack:diff`, `pack:check --stack`, the scorecard on the changed chapters, and reviewer rounds on the changed entries only, until clean (7c-10 B). The full method for a new pack or a new format version |
| 7c-12 | A ×8 | "yes, all a" | (a) one reviewer under one name, reading the pack, the book, 07, the ID plan and the app's code, and the builder's notes only after its own findings; (b) sp-20 withdrawn, its proof carried (loop 8 built from the skill alone; what the skill lacked is a retro fix); (c) no one pack is the template: 07 is, with the adventure model up to its third area (lb-6); (d) a private runbook holds every step naming a folder, a drive or a source; the public skill names the steps in neutral words; tests read one folder; (e) the Pack Creator's row in `.claude/README.md` writes down today's model and effort, no change in spend; (f) the stricter neutral-words rule goes public in 11's header; (g) Francis's own packs: unapproved text marked as a draft, tables approved batch by batch, public in the skill; (h) the skill counts its doubts, its guesses and the guesses overturned in each hand-over |
| Order | waived | "start 7c per advisor" | Intent, sitting A, spec and tickets now; the build waits for the loop 7 retro |

**Routed, now answered:** ⚑ 6 (read-aloud crops): 7c-8 C carries the text, so whether crops are still made is the Pack Creator's call, written in the skill. ⚑ 13: answered by 07's "whose words" table.

## Questions for the sitting, as offered

One at a time. Each has the designer's lean (★) and one line why. Ruled above.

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
| Entry ids kept; renames and neutral hidden-item ids through `replaces`. Pack ids kept on an update; a pack rebuilt after 7c takes a new pack id (7c-7 B narrows lb-7) | lb-7, lb-10, 7c-7 |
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
4. The Pack Creator inventories its own PC notes (the review's empty section) before the build, and those rules join the same homes.
5. 7c changes no checker message (arch2-9). A rule the checker enforces is named in the skill by a link to `docs/testing.md`, not restated.
6. The converter's adventure schema is retired in favour of `pack:check`, which already knows the ruled fields (stale 4). Technical, since no player sees it.
7. The Python tool tests run in a check with Python's standard library only. If any test needs a package (a PDF reader), that is a new dependency and a ⚑ (hard rule 9).
8. The skill names 07 as it stands after setting-format and place-words merged (2 Dec); adventure-format's fields join it when that spec is built.
9. Stale lines outside 7c's files are corrected: 09's Standing ruling on pack notes ("three short sentences in your own words") by the spec's build; 10's line asking to reword the private test pack's notes in this commit.
10. (Moot: 7c-7 went B, so no second account is needed.)

## What I did not check

- The private notes, the Pack Creator's PC notes and the packs (not readable here).
- Which files a pack session really loads today (review gap 17).
- Whether a rebuilt pack under a new id beside the old one (7c-7 B) reads clearly in the library when both carry the same name. The old ones' names stay untouched by ruling; the version and date tell them apart.

Docs to update: done in this commit: this file; `docs/09-new/design-7c-sitting-a.md` (one line per ruling); the intent's status and Links; 10's stale line on rewording the private test pack's notes (moot under the 3 Nov ruling and 7c-8 C); sp-20 and lb-7 noted in their files. 09's Standing ruling on pack notes is corrected with the spec's commit. The rest (07, 11, `.claude/README.md`, the skill, the scripts) is the spec's: `docs/specs/pack-creation-skill.md`.

## Sitting B (Francis, 3 Dec 2026, through the driver)

Added after sitting A; nothing above is changed. His words are exact.

| What | Ruled | His words | What holds |
|---|---|---|---|
| ⚑ The test seam (A = the existing checks only, no new seam, the designer's lean; B = a new skill-folder check) | A | Francis, 3 Dec 16:44 UTC: "a" | The spec's tests use `npm run check` and `npm run docs:check`; no new seam is built |
| The ticket breakdown | approved | Francis, 3 Dec 16:40 UTC: "1. yes 2. yes 3. no" | Parent #487; tickets #488 (the Pack Creator's private step; blocks #491), #489, #490, #179, then #491 → #492 → #493 → #494 → #495 (#495 also after #489) |

Docs to update: done in this commit: this file; `docs/specs/pack-creation-skill.md` (status, the seam, the filed tickets, "Ruled at sitting B"); `docs/09-new/design-7c-sitting-a.md` (one line).

## After sitting B (Francis, 3 Dec 2026, through the driver)

Added after sitting B; nothing above is changed. His words are exact.

| What | Ruled | His words | What holds |
|---|---|---|---|
| The home of the owner's-own-packs rules (the R106 family; new rules R115, R116, R117, R132, R133 from the Pack Creator's inventory, #488): A = all in the public skill; B = all in the private runbook; C = split: the steps go in the skill in neutral words, the runbook keeps only the voice guide itself and the folders | C | Francis, 3 Dec 16:59 UTC: "c" | The skill holds the steps of the owner's own packs in neutral words (R106's steps, R115, R116, R117, R132, R133); the private runbook keeps the voice guide itself and R106's folders. This narrows 7c-12's runbook line for R106 only; the `SKILL.md` row and user story 35 already agree |

Docs to update: done in this commit: this file; `docs/specs/pack-creation-skill.md` (the single-home table, "Ruled after sitting B"); `docs/09-new/design-7c-r106-home.md` (one line).
