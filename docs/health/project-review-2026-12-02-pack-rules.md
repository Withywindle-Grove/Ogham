# Project review: the pack creation rules (2 December 2026)

For loop 7c's design sitting (`docs/intents/2026-12-01-pack-creation-skill.md`, Constraints). A report only: no rule, skill or script was changed. Read on `main` at 8deaa4c3.

## Summary

1. **The answer:** the rules for making a pack sit in 19 public places and 14 private notes, and they do not agree. A converter that follows its own skill file today would break rulings that are in force.
2. **Counts:** 108 rules listed. 84 are said in more than one place (duplicates). 20 contradictions, over 18 rules. 19 stale lines. 17 gaps. 13 choices marked ⚑.
3. **Worst 1, whose words.** "Own words" or "the book's exact words" is answered four ways in 13 places. Two specialist skills still say "reword what the copy check flags"; the ruling of 3 November says the opposite.
4. **Worst 2, doubt.** Seven places say "write a note, never guess, carry on". No rule says when to stop and ask, whom, in what form, or where the answer is kept. The intent's first ⚑ has only a private rule to build on.
5. **Worst 3, the adventure checker is frozen in October.** 13 of 13 ruled adventure fields I sampled are unknown to its schema, so it would report each as "not in the spec", and the skill then tells the converter to ask for a ruling or remove it.
6. **Worst 4, review has no end rule.** "At most two rounds", "until one comes back clean" and "the scorecard replaces open-ended re-checks" all stand. Two different reviewers share one name, with opposite rules on what they may read.
7. **Worst 5, the working procedure is private.** Where the current packs live, what is run before a pack is shared, holding a build until the app reads it, and who the Pack Creator is: private notes and one `[process]` line. The repository's own tests read that folder.
8. **A step to take away:** the pipeline makes a picture crop of every read-aloud box and room description; the app leaves crops out at import (07 §9). ⚑ 6.
9. **The two ⚑ of the intent** are weighed first in the gaps table (gaps 1 and 2), with what exists today and what each choice would cost.
10. **Proposed homes:** nine, listed at the end. In short: 07 says what a pack is; one skill says how a pack is made; the register says how a gap is written; 09 keeps only the why.
11. **The two specs in flight** change nine of these rules, and a third spec (on `main`, not built) three more; each is marked "changing in".
12. **Not checked:** the Pack Creator's own notes on the PC (a section is left for them), the private packs themselves, and which of these files a pack session really loads at its start.

## How this was measured

- **Places read (public, 19):** `skills/CLAUDE.md`; the converter's `SKILL.md` and `PLAYBOOK.md`; the five specialist skills; the version 3 schema and the eleven Python scripts beside it; `docs/07-content-packs.md`; `docs/11-modelling-gaps.md` (its rules, not its 250 rows); `docs/09-decisions-log.md` by tag; `docs/testing/ip-invented-figures.md`; `docs/plans/pack-review-method.md`; `.claude/agents/pack-reviewer.md` and `pack-tools.md`; `scripts/check-pack.mjs` with its 34 `pack-*.mjs` modules and `pack:diff`; `docs/testing.md` (the checks table); the pack rulings in `docs/design/rulings/`.
- **Places read (private, 14):** the notes repository's eight pack notes, the Pack Creator's hand-over of 14 November and the bundle-check runbook, plus four notes they point to. They are described here in neutral words and cited by file name only.
- **Two places hold no rule about making a pack.** `docs/testing/ip-invented-figures.md` is a two-step manual check of test data (hard rule 2 applied to fixtures). `docs/design/rulings/pack-rework-rulings-2026-11-11.md` is about the character's Pack tab, not content packs: "pack" names two things in this project.
- **09 by tag:** `grep -c "\[packs\]" docs/09-decisions-log.md` gives 267 lines; `[ip]` gives 12 rulings. Most `[packs]` lines rule a field's shape and are already in 07; about 40 say how a pack is made. **Eight more pack rulings sit under `[process]` and `[adventure]`** (the review method, its order, the options audit, who may change a pack, the skill's timing), so a search by the two tags the intent names misses them: `grep -n "\[process\]" docs/09-decisions-log.md | grep -iE "pack-reviewer|pack creator|pack review|pack specialist"`.
- **Repeats:** counted with `grep -ciE` per rule over the eight skill files, 07, the method, the two agents and the tagged 09 lines.
- **The schema:** each field name searched in 07 and in `skills/content-pack-converter/schema/adventure-pack-v3.schema.json` (`grep -o <name> <file> | wc -l`). The schema refuses unknown keys at its top level and the checker lists every unknown key as off-spec (`check_adventure.py`, the `offSpec` list).
- **Age of the files:** Git cannot say. Every skill file shows one commit (25 November, when the repository was brought over). The newest ruling any of the five specialist skills cites is dated 1 November; 07 cites rulings up to 29 November and was last changed on 1 December.
- **Abbreviations in the tables:** SC `skills/CLAUDE.md`; SK the converter's `SKILL.md`; PB its `PLAYBOOK.md`; RD, ME, PL, IM, RV the reader, mechanics, places, images and reviewer skills; AR and AT the two agent files; M the review method; T `docs/testing.md`; 07, 09, 11 the docs; RU a rulings file; CK the checker's code; PN private notes.

## Duplicates

Rules said in two or more places. "Agrees" means the wording gives the same instruction. Where it does not, the row is also in Contradictions or Stale. Only the rules said in four or more places, or whose copies differ, are set out here; every duplicate is marked D in the full list at the end.

| # | Rule | Said in | Wording |
|---|---|---|---|
| 1 | Packs are private and never committed | Root `CLAUDE.md` (hard rule 2), SC, SK (three times), RD, ME, PL, IM, RV, AR, AT, 07 (IP rules, §19), `docs/00-start-here.md`, PN: 15 places | Agrees |
| 2 | The repository names packs by neutral alias | 09 (five lines), 07 §18, SK, PB §0, `00-start-here`, AT, PN | Agrees; the alias lists differ (seven names in one, two in another, six in a third) |
| 6 | Rules text in the book's exact words; the copy check is information only | 09, 07 (four places), SK (twice), PB (three times), M, RV, PN: 13 places | The 13 agree with each other; five other places say the opposite (Contradictions 1 to 4) |
| 22 | The review method: full read, values by script, book × pack × app, options audit, passes, an independent re-check | M, SK, PB (twice), AR, 09 `[process]` (three lines), `.claude/README.md`, PN: 10 places | Agrees on the steps; differs on when it ends and who starts the re-check |
| 25 | Every rule the format cannot express gets a register row | 11, PB §2, §7 and §9, SC, AT, M, PN: 8 places | Agrees |
| 48 | In doubt: a note, never a guess | SK, ME, PL, RD (twice), PB, 07 appendix, PN: 8 places | Agrees; the intent changes it (gap 1) |
| 46 | A page reference on every entry | SK, ME, PL (three times), IM, RD, 07 (three times), 09 | Agrees |
| 30 | Ask the source's name, slug it, name the files after it | 09 (two lines), 07 §18, SK (twice), PB §0, PN | Agrees; the same four-row table is printed in 07 and in PB |
| 15 | The team of six and who a job needs | 07 (intro and §18), SK, 09 | Agrees; the same table is printed in 07 and in SK |
| 4 | Skills hold instructions and invented examples only | 07 §18, SK, PB, RD, ME, PL, IM | Agrees |
| 45 | Level-based numbers as formulas | SK, ME, PB §8, 07, 09 | Agrees; ME has the fullest list |
| 42 | Ids: lower case, dashes, unique per kind | SK, ME, RD, 07, 07 appendix | Agrees |
| 60 | Quantities count bundles | PB, M, AR, 07, PN | Agrees |
| 59 | A soft limit is not written as a hard one | 09, AR, M, 07, PN | Agrees |
| 55 | Optional rules start off unless the book recommends them | M, 09, 07, RU (two files) | Agrees; in no skill file |
| 18 | The manager owns the ID plan; a specialist proposes new ids | SK, RD, ME, PL, IM | Agrees |
| 35 | Python tools: say what and why, wait for a yes | SK, RD, IM, RV, root `CLAUDE.md` | Agrees |
| 89 | Run `pack:check`; the goal is nothing left out | SK, PB §5, SC, AT, 07, T, root `CLAUDE.md` | Agrees |
| 97 | The coverage report's nine sections | 07 §19, RV, 09 | Agrees but for section 6 (Contradiction 2) |
| 40 | Build by script; a fix is a script | PB §4, PB §8, PN | Differs: PB names fix scripts by version number; the private notes name them by topic and date and ask that they be safe to run twice |
| 108 | The loop 7 fields, ticket by ticket | SK (a nine-row table) and 07 | Agrees today; a second copy of 07 that will age |
| 36 | `py -E`, never `python -I`; the Grep tool skips ignored folders | Root `CLAUDE.md`, PB §12, AR, PN | Agrees |

## Contradictions

| # | Rules | One place says | Another says |
|---|---|---|---|
| 1 | 6 | ME: "names, numbers and short notes in your own words, up to three sentences. Never copy flavour text, descriptive paragraphs or long book text." 09, Standing rulings: "Pack notes are up to three short sentences in your own words" | 07, IP rules: "Private packs may keep the books' exact wording … rules must be exact". PB §11: "rules text is the book's exact words" |
| 2 | 6 | ME: "reword anything it flags". PL: "Reword what it flags." RV §6 lists every run of 8 words as a problem | 07, IP rules: "The 8-word copying check is information only." 07 §19.6: "listed for information" |
| 3 | 7 | 07, adventure content rules: "Descriptions as long as needed, in the book's wording or your own (ruled 2026-11-03)". 07 §7a, an adventure's hooks: "the text in the book's own words" | The same list in 07: "Nothing else copied word for word." SK: "own words, as long as needed; exact quotes only where the wording is the clue". PL: "Nothing else is copied word for word." |
| 4 | 8 | PB §11 lists `note` and `notes` as rules text, "word for word" | 07, pursuit: "`note` is the pursuit rule in the pack author's own words". 07, a class's `description`: "the book's descriptive paragraph in the pack's own words" |
| 5 | 10 | 07, IP rules: "A pack carries nothing written for the app that isn't in its book" | PB §11: "App text (our words, short, true to what it describes): `blurb`, a table's `description`, the creation steps' `why` and `help`" |
| 6 | 20 | 07 §18 and SK step 8: "At most two review rounds" | PB §11, gate 4: "repeated until one comes back clean". PB §11 again: the scorecard "replaces open-ended re-checks" |
| 7 | 20 | SK step 9: hand over with "everything still open after round two" | SK, Review standard (same file): "A pack isn't handed over until that re-check is reconciled." |
| 8 | 19 | RV: "You see only the pack, the PDF, [07], the ID plan and the images folder … never read the builders' notes". 07 §18 says the same | AR (also named `pack-reviewer`): "Only then read the pack session's note and compare", and it greps the app's code. SK's Review standard sends the work to this agent; SK step 7 sends it to the skill |
| 9 | 24 | PB §2: "Draft it in `meta.proposedExtensions`, add a register row, and get a ruling before keeping it". SK step 6: "rule on them, or I'll remove them" (at the end of the job) | Private notes (`gaps-to-design-first.md`): a gap goes to Design first, one message each; no new shape and no workaround is built before the ruling |
| 10 | 33 | SK: "Setting books: one section at a time" | PB §3: "one system group per stage and a version bump per stage". M: seven review areas, "area by area, before its first candidate is handed over" |
| 11 | 34 | SK and 07 §18: the pack is `packs/<source-slug>/<source-slug>-<version>.pack.json`, with candidates in `build/` | AR, M and T: `packs/_current/<pack>-<version>.pack.json`. The code reads both: `src/testing/realPacks.ts` globs the candidate folders (4 test files), three other files read `packs/_current` |
| 12 | 41 | PB §4: "put a zip of `build/` on Drive" | M step 6: "the sync to `_current` and Drive". The private notes describe a third routine (a mirror of whole pack folders and an import folder) |
| 13 | 47 | SK and ME: "Empty is left out rather than written as `null` or `""`" | 07: "Empty values may be left out or written as `null`". ME's and IM's own examples write `null` |
| 14 | 56 | M (ex-5): "errata, then the subject's home volume; a summary page loses to the full entry" | 09, 2026-11-03: "the pack follows the volume it sources that table from … and the table's notes record the other value". They differ when a table is sourced from a volume that is not its subject's home |
| 15 | 68 | PB §6: "overlay pack, `meta.kind: "overlay"`" | 07: "A pack's `meta.kind` is `setting` … or `adventure`", or `homebrew`. No `overlay` kind is read in `src/modules/library` |
| 16 | 77 | 09, 2026-11-09: one named setting pack "is the standard … the template every other pack follows" | RU loop 7b, lb-6: "The adventure pack is the model up to its third area"; lb-2 gives a setting its shape from the audit of the other setting pack |
| 17 | 80 | PL: "Never retype boxed text; the crop is the GM's copy." | RU `dec-pack-formats-2026-11-11.md`, pf-12a: an area's `gm.text` carries "the read-aloud as a paragraph". 07 §9: "handouts, art and crops are left out" |
| 18 | 82 | 07 §18: "each link's note records its origin ("our reading", "accepted by", "added by") and the date"; "one picture of the proposal for the GM to confirm" | RU loop 7b, lb-21: "`routes[].added: true`"; "The Pack Creator checks each added link with the GM before the pack is finalized" |
| 19 | 88 | SK step 9: "upload the contents of `images/` to a Google Drive folder and pick that folder at import". 07 §9, Storage: "the files sit in a Google Drive folder the GM picks at import" | 07 §9, six lines lower: "one bundled file holds the pack and its pictures". 09, 2026-11-18: "a web app cannot read the folder beside a picked file" |
| 20 | 107 | RU loop 7, sp-20: the skill is "written at the **end** of loop 8 from what the zine's rebuild actually did … Not before loop 8" (09 has the line) | RU loop 7b, lb-9, the same day: "Loop 7c (the skill) only after full retros of 7 and 7b; then loop 8 rebuilds the setting, 9 the zine". The intent follows lb-9 |

## Stale

| # | Rules | The line | Superseded by |
|---|---|---|---|
| 1 | 6 | 09, Standing rulings: pack notes "up to three short sentences in your own words". This is the list sessions are told is "in force" | 09, 2026-11-03 `[ip]` |
| 2 | 6 | ME "Writing rules" and the copy-check steps of ME and PL | The same ruling |
| 3 | 65 | PB §10 tells the converter to gate with `onlyWithOption` | 09, 2026-11-01: `option` is the one name; the old word is only read as an alias |
| 4 | 28 | The version 3 schema and `check_adventure.py`: `adventureHooks`, `hoards`, `aspects`, `opensAfter`, `barrier`, `patrons`, `parts`, `groups`, `keys`, `alignment`, `holds`, `magicItem` and `replaces` are in 07 and absent from the schema (13 of 13 sampled) | Rulings of 12 November to 1 December, all in 07 and all known to `pack:check` |
| 5 | 90 | SK step 5 "(until M8b's importer exists)"; 07 §18: "against a JSON schema of this spec until M8b, then with `pack:check`" | Format 3 is imported as itself since loop 7 (`src/modules/library/formatThree.test.ts`); SK says so two lines further on |
| 6 | 88 | SK step 9, IM "The Drive folder", 07 §9 "Storage" | The bundle (09, 2026-11-18 and 2026-11-22; `scripts/pack-bundle.mjs`) |
| 7 | 93 | PB §5: build every class "in the app (or the pack:check simulation, once it exists)" | `npm run seed:test` makes one character per class through the app's own commands (T; M names it for the sheet review) |
| 8 | 23 | M step 8: "A fresh session runs the `pack-reviewer` agent" | Private notes (`pack-specialist-role.md`, 5 November): the pack session may start the re-check itself as a helper |
| 9 | 22 | M, "The areas, in order": area 1 "re-check pending", areas 5 to 7 still to come, milestones M7 and M8b | The area notes in `docs/design/notes/` (areas 2 to 6); the build loop of 27 November replaced milestone plans |
| 10 | 22 | M step 9: the report ends in "a paste-ready prompt for the designer" | The build loop: an intent, then a sitting (`process-loop-2026-11-27.md`) |
| 11 | 16 | "Pack session" (M, AR, `.claude/README.md`), "manager" (SK), "pack converters" (11), "pack worker", "pack specialist" (private) | "Pack Creator" in every ruling and spec since 12 November |
| 12 | 16 | "Grimoire" as the app's name: 8 lines over SK, the five specialist skills and both agents | 09, 2026-11-09: "Tome stays the product name" (the format ids keep the old word on purpose) |
| 13 | 81, 85 | PL's treasure has no `coins`; ME's encounter check has no `none`, `tableRef` or `atNight`; RD's list of kinds and owners has none of the kinds ruled since 24 October | 07 as it stands |
| 14 | 14 | The hidden-item rules, still in four separate sections of 07 | RU loop 7b, lb-8: one home in 07, "written by docs-sync after loop 7 merges". Loop 7 has merged; the section is not written. Changing in setting-format |
| 15 | 13 | PB §4: "Raw book text never goes into `build/`" | Probably the 3 November ruling: PB §11's first gate needs "book text dump(s)" and RD writes a text folder in the job. Not certain; a ⚑ for the Pack Creator |
| 16 | 107 | RU loop 7, sp-20, and its 09 line (see Contradiction 20) | lb-9 and the 7c intent |
| 17 | 2 | 09, 2026-10-26: "private map and denylist in packs/"; `00-start-here` says the same | The name scan also reads the notes repository's list (`scripts/check-names.mjs`); two homes for one list |
| 18 | 94 | PB §5: the import test is done by hand "on the test site" | RU loop 7, sp-18: a standing bench campaign and a script that imports and takes a picture per screen. Ruled and in `docs/specs/supplement-import.md`; no such script is under `scripts/` on `main` |
| 19 | 29, 67 | Private notes: a status board that no longer exists, a lesson to reword copy-check hits, a line that the checker still asks for the old gate word, a hold on one kind of re-conversion "until" a ruling since made | The rulings above. About six of the 35 paragraphs in `pack-specialist-role.md` state a rule; the rest is a dated log |

## Gaps

| # | What a pack maker must decide | What exists today | What is missing |
|---|---|---|---|
| 1 | **⚑ of the intent: how the skill asks the human** | Eight places say "note it, don't guess" (rule 48). Five fixed questions at intake (the name, the code and its settings, which page is page 1, where the boxes are, an install). Two confirm steps (the link picture; each added link). Two lists at the end (the off-spec list; `open-items.md` after round two). One private rule: a format gap goes to Design as one message in six parts, with options and a recommendation | (a) Which doubts stop the work and which may wait. (b) Who "the human" is for each: the book's owner for a reading, Design for a shape. (c) A form for a reading doubt; the six-part form is private and covers shapes only. (d) That a suggestion comes with every question. (e) Where an answer is kept so the next build does not ask again; `checker-accepts.json` (setting-format) covers checker notes only. (f) What the build does while a question is open. (g) Any count of doubts, guesses and guesses overturned |
| 2 | **⚑ of the intent: the document audit** | The survey (PB §1) and the reader's outline, both written by the agent. One audit by Francis, for loop 7b: section by section, with bracketed tags and four kinds of part. It gave lb-1 and lb-2, and needed a second pass (lb-27: six spellings corrected, 28 sections left untagged) | (a) Its shape. (b) Its words: three closed lists exist or are coming (the part kinds, the 19 tags, the 22 kinds of stat block) and nothing says an audit uses them. (c) When it is read. (d) Which wins when the audit and the survey disagree. (e) Where it lives; the job folder has no place for it. (f) What the skill does with no audit. (g) How the skill reports against it, line by line. (h) Any text on "how to audit well" |
| 3 | Who the Pack Creator is: its model, what it may write, whom it asks | One 09 line (`[process]`, 2026-11-24); mentions in two agent files | No row in `.claude/README.md`, no agent file. Rule 16 |
| 4 | What must pass before a pack is shared with every session | Private notes only (`packs-current-folder.md`, `current-needs-table-test.md`): an old-against-new checker run, a table test on the whole set, then the sync | Nothing public, though seven repository files read that folder or the candidate folders, and a broken pack there fails other sessions' tests |
| 5 | When a build ships: now, or when the app reads its fields | Private notes only: builds are held; small changes ride the next build; a plain-words list and an import order go with each release | No public rule. SK only says to read "What the app does with it" |
| 6 | Where off-spec fields are recorded | SK, PB and ME all require `meta.proposedExtensions` | 07 does not define the field (0 mentions), and every skill says "07 wins" |
| 7 | A ruled field missing from 07 | `kindWord` on a place (09, 2026-11-15; read by six source files) | Not in 07. One of 26 fields sampled; a full sweep was not done |
| 8 | Which specialist writes the newer adventure kinds | RD's owner list stops at the kinds of 24 October | No owner for an adventure's hooks, hoards, regions with their rules and barriers, map keys, parts and groups |
| 9 | What an update to a pack needs | M: "every new pack and every update" follows the whole method. Loop 7 built `replaces`, `pack:diff` and the Update preview | No step uses them. Nothing says when a small update needs the full review. One setting pack went from its 2nd to its 75th patch build in eight days (09, 2026-10-29; RU cw-10, 2026-11-06) |
| 10 | Francis's own packs: drafts and approval | Private notes only: unapproved text is marked as a draft, tables are approved batch by batch, a voice guide, a people template (np-1, in 09 and a ruling, not in 07) | No public rule, and the skill treats every pack as a book's |
| 11 | How to read a book | Scattered: which volume wins (two rules), soft against hard limits, options off by default, a misprint (asked), no invented kit, "roll or choose", newer-edition lines | No one list in any skill; five of these are in no skill file at all |
| 12 | Are the skill's own tools tested | SC names the command | The Python tests run in no check: no `unittest` in `package.json`, `scripts/ci-jobs.mjs` or the workflows. The scorecard and the text check gate a pack and can break unseen |
| 13 | Where to look for a pack ruling | The intent says `[packs]` and `[ip]` | Eight pack process rulings are tagged `[process]` or `[adventure]` |
| 14 | How the neutral-words rule applies to notes | 11: "no game, book or rule names" | The stricter working rule (no page numbers, no roll numbers, no rules text in repository notes or register rows) is private only (`pack-specialist-role.md`) |
| 15 | The whole rules prose is carried | PB §11, which calls it "ruled 2026-11-05"; the private notes say the same | No 09 line under any tag I searched |
| 16 | Do the skill files learn setting-format's new maker rules | The spec's doc list names 07 only (`startsOn`, the tags, `checker-accepts.json`, neutral ids) | No skill file is named, unlike place-words, which names four |
| 17 | Does a pack session load these files | The skills are in `skills/`, not in `.claude/skills/`, and `.claude/skills/README.md` does not list them. SC loads only when a session works in `skills/`; packs are made in `packs/` | Not checkable from here. If the session starts from its private hand-over, the eight skill files may not be what it follows |

## Proposed homes

Each home, and what moves into it. Numbers are the rules in the full list below. Nothing here is decided: the Pack Creator makes the call on the pipeline, Design on the format's wording, Francis on each ⚑.

1. **`docs/07-content-packs.md`: what a pack is.** Every field, shape and closed list, and the content rules. One reason: all eight skill files already say "07 wins", and since 1 December 07 says what the code reads. Moves in: a new table "whose words each field holds" (rules 6, 7, 8, 10); the hidden-item section lb-8 asked for (14); `meta.proposedExtensions` (27); `kindWord` and the people template (gaps 7, 10); the field rules that today sit in the playbook's "Lessons learned" and the method's "Conventions" (51, 55, 57 to 66, 69, 70, 73 to 75). Moves out: the converter's team table and the coverage report (§18 and §19 keep one line and a link).
2. **One pack-creation skill: how a pack is made** (loop 7c's output; today SK, PB, the five specialist skills and M). Procedure only, naming 07 for every field. Moves in: intake, the audit, the survey and the fit check, how to ask, the build, the checks in order, the review and when it ends, hand-over (5, 13, 15, 18, 20 to 24, 26, 30, 33 to 40, 48, 49, 56, 71, 92 to 97, 100, 103, 104). The specialist skills keep their steps and lose their copies of 07's field lists.
3. **`docs/11-modelling-gaps.md`, its header: how a gap is written and who rules it** (3, 25, and the stricter neutral-words rule of gap 14).
4. **`docs/09-decisions-log.md`: the why and the date only.** The Standing rulings line on pack notes is corrected (stale 1); sp-20's line is closed (107); the whole-prose ruling gets its line (9).
5. **Root `CLAUDE.md` hard rule 2, with `skills/CLAUDE.md` as one screen:** never commit, where the skill is, 07 wins (1, 4). The other 13 copies become one link each.
6. **`.claude/README.md` and one agent file: who does what.** The Pack Creator's row (16, 17) and one reviewer under one name with one rule on what it reads (19).
7. **`docs/testing.md`, the checks table, and the checker's own messages: what each check does.** A rule the checker enforces is stated in its message and nowhere else (28, 89 to 91, 98, 99, 108). The version 3 schema either follows 07 or is retired in favour of `pack:check`.
8. **A private runbook in the notes repository: everything that names a folder, a drive or a source** (29, 41, 67's rebuild routine, 72, 101, 102, 105, 106). Memory notes keep a pointer. The public skill names the steps in neutral words and points there.
9. **`docs/00-start-here.md`: the one list of aliases** (2).

`docs/design/rulings/` stays history: a rule is not read from a rulings file once it is absorbed.

## Changing in the two specs in flight

| Rule | Changing in | What changes |
|---|---|---|
| 14 Hidden and cursed item ids | setting-format | The checker warns on an id outside the neutral pattern and names each pack still using an old id |
| 32 Kind and format version | place-words | Format version 4; SK's "adventure: version 3" and the schema's version list go stale |
| 79 Place type words | place-words | `region`, `area`, `location`; PL's nesting line, RD's kinds and the schema's list change. The spec names these four files; the branch has not touched them yet (`git diff origin/main...origin/place-words --stat -- docs skills scripts` is empty) |
| 89 `pack:check` | setting-format, place-words | New notes (tags, `startsOn`, kinds, repeated sentences); the type words read by version |
| 91 The stack check | setting-format | The reference walk widens (patches, held things, spell lists); `docs/testing.md` row rewritten |
| 52 Stat blocks | setting-format | `kinds` from a closed list of 22 words, with the book words that fold into them (already in 07 on the branch) |
| 15, 54 Parts and options | setting-format | `parts[].startsOn`; `parts[].tags` from 19 words; "core and toolkit" as two parts in one group |
| 49 "Explain anything the editor still asks about" | setting-format | A side file beside the pack folds notes already ruled |
| 82 Links the book does not draw | adventure-format (on `main` as a spec, not built) | `routes[].added` |
| 78, 83 Places and people | adventure-format | An Area's `mode`, `arrivalId`, `knowledge`; `canJoin`; `givenAt` |

## The ⚑ list

| ⚑ | Question | Who rules |
|---|---|---|
| 1 | How the skill asks (gap 1). What the records show: Francis rules batches quickly ("all a" on twelve items; "Go with your leans"), and a doubt that changes a shape has cost follow-up rulings. One at a time costs his attention per doubt; a batch per section costs a wait, during which the build either stops or goes on with a suggestion that may be overturned | Francis |
| 2 | The audit's shape and when it is read (gap 2). The one audit so far was notes per section with tags; its cost was a second pass to fix the vocabulary. A closed vocabulary before the audit starts would remove that pass | Francis |
| 3 | Adventure packs: the book's words or the pack's own (Contradiction 3)? | Francis (an IP rule) |
| 4 | When a review ends: two rounds, a clean pass, or the scorecard (Contradictions 6 and 7)? | Francis, on the Pack Creator's advice |
| 5 | One reviewer or two, and may it read the builder's notes and the app's code (Contradiction 8)? | Francis, on the Pack Creator's advice |
| 6 | Read-aloud crops: keep making them while the app leaves them out (Contradiction 17)? | The Pack Creator, then Design |
| 7 | Is sp-20 withdrawn, and does its proof ("the next supplement is built from the skill alone") carry into 7c (Contradiction 20)? | Francis |
| 8 | Is one setting pack still the template for every other pack, after loop 7b (Contradiction 16)? | Francis |
| 9 | Procedure that names private folders: a private runbook (home 8), or neutral folder names in the public skill? And one folder for tests to read, or two (Contradiction 11)? | Francis (process), the Pack Creator |
| 10 | The Pack Creator's row in `.claude/README.md`: model and effort (gap 3). It touches spend | Francis |
| 11 | Does a pack update need the full method, or a lighter check with `pack:diff` (gap 9)? | Francis, on the Pack Creator's advice |
| 12 | Make the stricter neutral-words rule public (gap 14)? | Francis |
| 13 | "Nothing written for the app" against app text (Contradiction 5): which words say what is meant? | Design |

## From the Pack Creator's inventory: to be added

The Pack Creator's own notes on the PC (its notes folder, its per-pack rulings files, its review tools and its ship scripts) were not read: only it can read them. Its inventory goes here, in the same four kinds, with rule numbers continuing from 109.

| # | Rule | Where | Marks | Home |
|---|---|---|---|---|
| | | | | |

## What I could not check, and what this would not fix

- **The private packs** were not opened; no question here needed them.
- **Which files a pack session loads** at its start, on the PC (gap 17). Until that is known, cleaning the public skill may change nothing in practice.
- **Why packs were rebuilt.** The build count is public for one pack (gap 9); no public record says how many builds came from a wrong guess, so the intent's problem is not measured here. The private changelogs would show it.
- **The age of each rule.** Git holds one commit per skill file.
- **A full sweep of 09 against 07.** 26 field names were sampled; one was missing from 07.
- **The 34 checker modules** were counted and searched, not read line by line; a checker message that contradicts 07 would not show here.
- **One home per rule removes the copies; it does not make a session read the home.** That is gap 17's question.

## Every rule, with its marks and its home

D duplicate · C contradiction · S stale · G gap · → changing in a spec. Home numbers are the list above. "–" means said once and consistent.

| # | Rule | Said in | Marks | Home |
|---|---|---|---|---|
| | **Privacy and words** | | | |
| 1 | Packs are private and never committed | 15 places | D | 5 |
| 2 | The repository names packs by neutral alias | 09 ×5, 07, SK, PB, `00`, AT, PN | D, S | 1, 9 |
| 3 | Register rows and notes use neutral words | 11, PB, SC, AT, 09, PN | D, G | 3 |
| 4 | Skills hold invented examples only | 07, SK, PB, RD, ME, PL, IM | D | 5 |
| 5 | Convert only what the user owns | SK ×2, IM | D | 2 |
| 6 | Setting packs: the book's exact words; the copy check informs only | 13 places, against 5 | D, C, S | 1 |
| 7 | Adventure packs: whose words | 07 ×2, SK, ME, PL, RV | C ⚑ | 1 |
| 8 | Which fields are rules text and which are the pack's own | PB §11, 07 | C | 1 |
| 9 | The whole rules prose is carried | PB §11, PN | G | 1, 4 |
| 10 | Nothing written for the app that isn't in the book | 07, 09, RU, PN | D, C | 1 |
| 11 | Pictures for homebrew packs: free sources, Francis picks | 07, 09, PN | D | 1 |
| 12 | Dark material stays as printed, with one content note | 07, 09, RU, PN | D | 1 |
| 13 | No raw book text in the build folder | PB §4 | S | 2 |
| 14 | A hidden item's id hints at nothing | 09 ×2, 07 ×4, CK, RU | D, S, → | 1 |
| | **Roles and who decides** | | | |
| 15 | The team of six; who a job needs | 07 ×2, SK, 09 | D, → | 2 |
| 16 | The role's name and standing | six names | S, G | 6 |
| 17 | Pack changes are the Pack Creator's alone | 09 `[process]`, PN | D, G | 6 |
| 18 | The manager owns the ID plan | SK, RD, ME, PL, IM | D | 2 |
| 19 | What the reviewer may read | 07, SK, RV, 09 ×2; AR, M | D, C ⚑ | 6, 2 |
| 20 | How many review rounds | 07, SK, 09; PB, M, PN | D, C ⚑ | 2 |
| 21 | The reviewer fixes nothing; fixes go to the owner | 07, SK, RV, AR | D | 2 |
| 22 | The review method | 10 places | D, S | 2 |
| 23 | Who starts the re-check | M, PN | S | 2 |
| 24 | A format gap: draft and ask later, or ask first | PB, SK; PN | C | 2 |
| 25 | A register row for every rule the format cannot express | 8 places | D | 3 |
| 26 | Never invent a shape when one fits | SK, PB, ME, 07 | D | 2 |
| 27 | Off-spec fields go in `meta.proposedExtensions` | SK, PB ×3, ME | D, G | 1 |
| 28 | The off-spec check uses the version 3 schema | SK, 07, RV | D, S | 7 |
| 29 | A build waits until the app reads it | PN | G | 8 |
| | **Intake and the job** | | | |
| 30 | The source's name, slug and file names | 09 ×2, 07, SK ×2, PB, PN | D | 2 |
| 31 | `meta.id`, the code, `requires`, the page offset | 07, SK, RD, 09 | D | 1 |
| 32 | Kind and format version | 07, SK, PB ×2 | D, → | 1 |
| 33 | How a job is sliced | SK, PB, M | C | 2 |
| 34 | The job folder; where the finished pack lives | SK, PB, AR, M, T, code, PN | C, G | 2, 8 |
| 35 | Python tools; ask before installing | SK, RD, IM, RV | D | 2 |
| 36 | The PC's search and shell traps | PB §12, root, AR, PN | D | 2 |
| 37 | The survey | PB §1 | – | 2 |
| 38 | The fit check and the private gap report | PB §2, §9 | D | 2 |
| 39 | Stages, a version per stage | PB §3, PN | D | 2 |
| 40 | Build by script; log a hand edit | PB ×2, PN | D | 2 |
| 41 | The back-up to Drive | PB, M, PN | C | 8 |
| | **Writing entries** | | | |
| 42 | Ids | SK, ME, RD, 07 ×2 | D | 1 |
| 43 | Links to another pack | SK, ME, PL, 07 | D | 1 |
| 44 | Whole numbers | root, SK, ME, 07 | D | 1 |
| 45 | Formulas | SK, ME, PB, 07, 09 | D | 1 |
| 46 | A page reference on every entry | 11 places | D | 1 |
| 47 | Empty values | SK, ME; 07 | C | 1 |
| 48 | In doubt: a note, never a guess | 8 places | D, G ⚑ | 2 |
| 49 | Read "What the app does with it" first | SK, 07, 09 | D, → | 2 |
| 50 | Tables: die, rows, a line of description, notes, uses | ME, PB ×3, 07 | D | 1 |
| 51 | A rolled table keeps its ranges | PB §11 | – | 1 |
| 52 | Stat blocks | ME, 07 | D, → | 1 |
| 53 | Rule hooks follow 07 exactly | ME, 07, 09 | D | 1 |
| 54 | Optional rules: choices, a default, a note on each | ME, 07, 09 | D, → | 1 |
| 55 | Optional rules start off unless the book recommends | M, 09, 07, RU ×2 | D | 1 |
| 56 | Two volumes disagree | M, 09 ×2, RU | D, C | 2 |
| 57 | Budgets named honestly | M, 09, RU | D | 1 |
| 58 | An option the app does not apply is marked run by hand | M, 09, 07, T, CK | D | 1 |
| 59 | A soft limit is not written as a hard one | 09, AR, M, 07, PN | D | 1 |
| 60 | Quantities count bundles | PB, M, AR, 07, PN | D | 1 |
| 61 | A roll the book says must differ is marked so | PB, 09, 07, T | D | 1 |
| 62 | Starting-spell tables are open to players | PB, 07, 09, CK | D | 1 |
| 63 | Hidden properties go in the GM-only list | PB, 07, 09 | D | 1 |
| 64 | Four lessons: stack names, default race, structured death and morale, route names | PB §8, 07, 09 | D | 1 |
| 65 | `option` is the one gate word | 09, 07; PB §10 | D, S | 1 |
| 66 | A look line on contents and hazards | PB, PL, ME, 07, 09 | D | 1 |
| 67 | Conversion packs: carry shared ids, pin, rebuild after each base | PB §6, 09 ×3, PN | D, S | 1, 8 |
| 68 | An overlay's `meta.kind` | PB §6; 07 | C | 1 |
| 69 | Rules overlays | PB §6, 07, 09 ×2 | D | 1 |
| 70 | Same-named entries across packs | 09, 07, CK, PN | D | 1 |
| 71 | Where the book gives nothing, the pack gives nothing | 09, 07, PN | D | 2 |
| 72 | Readings of one book (four rulings) | 09 ×4 | – | 8 |
| 73 | Shops are only for things a character buys | 09 | – | 1 |
| 74 | A held thing has one home | 09, 07 | D | 1 |
| 75 | A place's people in the pack's order, keeper first | 09, 07 | D | 1 |
| 76 | The people template for homebrew packs | 09, RU, PN | D, G | 1 |
| 77 | Which pack is the template | 09 ×2; RU | C ⚑ | 4 |
| 78 | A place has two layers; the player view holds no secret | PL, 07 ×2, RV | D, → | 1 |
| 79 | Place type words | PL, RD, 07, schema | D, → | 1 |
| 80 | Read-aloud text is a crop, never retyped | PL, IM, RD, 07; RU | D, C ⚑ | 1 |
| 81 | Treasure: coin and worth | PL, 07, 09 ×2 | D, S | 1 |
| 82 | Routes, and links the book does not draw | PL, 07 ×2, RU ×3, spec | D, C, → | 1 |
| 83 | People, factions, tracks, timeline, pre-mades, rumours | PL, 07 | D, → | 1 |
| 84 | One switch per adventure mechanic | PL, RD, 07 | D | 1 |
| 85 | Encounter checks | ME, 07, 09 | D, S | 1 |
| 86 | An adventure's hooks have their own kind; who writes them | 09, 07 | D, G | 1, 2 |
| 87 | Images: types, sizes, alt text, the manifest | IM, 07 | D | 1 |
| 88 | How pictures reach the app | SK, IM, 07 ×2, 09 | C, S | 1 |
| | **Checks and review** | | | |
| 89 | Run `pack:check`; nothing left out | 7 places | D, → | 7 |
| 90 | Adventures also run the adventure checker | SK, PB, RV, 07 | D, S | 7 |
| 91 | The stack check and the diff between builds | SK, T, RU | D, G, → | 7 |
| 92 | Before trusting an empty result | SK, PB §12, PN | D | 2 |
| 93 | Build every class | PB ×2, M, T | D, S | 2 |
| 94 | The import test | SK, PB, T; RU | D, S | 2 |
| 95 | The text check and the scorecard | PB §11, RV, PN | D | 2 |
| 96 | Values compared by script, every row | PB, M, AR, PN | D | 2 |
| 97 | The coverage report | 07, RV, 09 | D | 2 |
| 98 | The rules the checker enforces (34 modules) | CK, T | – | 7 |
| 99 | Test the skill's own scripts | SC, SK | D, G | 7 |
| | **Shipping and after** | | | |
| 100 | Hand-over: open items, counts, the index, the changelog, register ids | SK, PB §7 | D | 2 |
| 101 | What must pass before a pack is shared | PN | G | 8 |
| 102 | One folder holds the newest version of each pack | M, AR, T, PN | D, G | 8 |
| 103 | A rulings export and a GM's plain request as sources | PB §9, §10, 09 ×2 | D | 2 |
| 104 | The Pack Creator sees its pack through a test account | 09, RU, spec | D, S | 2 |
| 105 | One private place for notes and hand-overs | PN | – | 8 |
| 106 | Francis's own packs: drafts and approval by batch | PN | G | 8 |
| 107 | When the skill itself is written | RU, 09; RU, intent | C, S ⚑ | 4 |
| 108 | The loop 7 fields, listed by ticket | SK, 07 | D | 7 |
