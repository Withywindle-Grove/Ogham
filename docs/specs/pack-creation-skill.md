---
status: built, merged 2026-12-03 (PR #500). Sitting B done 2026-12-03 (test seam A); tickets #487 (#488 to #495, #179)
loop: 7c, one spec
rulings: docs/design/rulings/loop7c-pack-creation-skill-2026-12-03.md (7c-1 to 7c-12, 7c-1b); docs/design/rulings/loop8-intent-flags-2026-12-03.md (7c-13, 7c-14)
intents: docs/intents/2026-12-01-pack-creation-skill.md (accepted, ruled 2026-12-03)
review: docs/health/project-review-2026-12-02-pack-rules.md (the 108 rules, their marks and proposed homes: the consolidation's input; its rule numbers are cited as R-n below)
mockups: none: no screen; a skill, docs and the pack tools' own scripts
rulings-491: docs/design/rulings/491-flags-2026-12-03.md (7c-15 to 7c-19: ticket #491's flags, for #492)
order: the build waits for the loop 7 retro (Francis waived the order rule for intent, sitting A, spec and tickets only, 3 Dec: "start 7c per advisor"). Loop 8 (the setting's rebuild) is built from this skill and is its proof
estimate: 6 / 8 / 11 builder turns, low / likely / high, before review rounds; plus the Pack Creator's private step
---

# Spec: the pack creation skill

Loop 7c. Today a pack is made from a book by following eight skill files, a review method and some private notes, which disagree with each other and with 07 in 20 places. When the agent is unsure, it guesses, and a wrong guess costs a rebuild found late. This spec turns them into **one pack-creation skill** that asks instead of guessing, reads an optional audit written by the book's owner, and gives every rule **one home**. Rebuilt packs take new pack ids and sit beside the old ones. No app code, no screen, no pack, no format change. Every example is invented.

**In plain words, for Francis:**
1. One skill folder replaces the converter, its playbook, five specialist skills and the review method; each specialist keeps a short file of its own.
2. A doubt about a shape or an id stops that part and is asked at once; a doubt about one entry is built with the skill's suggestion and asked in a batch at the end of the section. Your answers are kept per pack, so nothing is asked twice.
3. You may write an audit of the book (notes per section, with 07's tags and kinds); the skill reads it before and during the build, and without one it hands you its own survey in the same form to correct.
4. Packs carry the book's exact words, in every kind; 07 gets one table of the fields that are the app's or the pack's own. A review ends only when the scorecard passes and a reviewer round comes back clean; an update is checked on what changed.
5. Rebuilt packs get new ids beside the old ones in your account; loop 8 is built from the skill alone, and its hand-over counts the doubts, the guesses and the guesses you overturned.

## Problem Statement

**The agent guesses.** Eight places say "write a note, never guess, carry on"; none says when to stop and ask, whom, in what form, or where the answer is kept (review gap 1). A shape guessed wrong costs a rebuild, found late.

**The rules disagree.** 108 rules sit in 19 public places and 14 private notes; 84 are said more than once, 20 contradict each other, 19 are stale (the review's summary). A session that follows the converter's own files breaks rulings in force: "reword what the copy check flags" against the 3 November ruling; "at most two review rounds" against "until one comes back clean"; two reviewers under one name with opposite reading rules.

**The book's owner has no way in.** The one audit so far (loop 7b) was useful and needed a second pass to fix its words; nothing says what an audit looks like, when it is read, or what wins when it and the survey disagree (gap 2).

**The working procedure is private, and the tests read two folders.** Where packs live, what runs before a pack is shared, and who the Pack Creator is are in private notes and one 09 line; the repository's tests read the newest-pack folder in three files and the build folders in four (contradiction 11).

**The tools are untested in any check.** The Python tools have 104 tests that no check runs (gap 12), and the converter's adventure schema has lagged 07 since October (stale 4).

## Solution

**One skill folder** (7c-1 A): `.claude/skills/pack-creation/`. `SKILL.md` holds the procedure only, in order: intake, the audit, the survey and fit check, asking, the build, the checks in order, the review and when it ends, the hand-over. One short file per specialist role holds that role's steps only. Every field, shape and closed list is named by a link to 07, never restated. Where the skill and 07 differ, 07 wins.

**Asking, not guessing** (7c-3 A, 7c-4 A):

| The doubt | What the skill does | Who answers |
|---|---|---|
| It changes a shape, an id, or many entries | Stops that part at once and asks; the rest of the book goes on | The book's owner (Francis); a shape the format can't hold goes to Design |
| A rule the format can't express | One message per gap to Design, with options and a lean; nothing is built for it until ruled; a register row in 11 | Design, then Francis |
| One entry's reading | Builds it with the skill's suggestion, marks it, asks in one batch at the section's end | The book's owner |

Every question carries the skill's suggestion and the page. The answers go into **the pack's answers file** (private, beside the pack), read before any question is asked; it has a conversion section, which holds a setting's conversion targets from that setting's build (7c-14) and conversion answers from the conversion loop on (7c-1b). `meta.proposedExtensions` is no longer used: a format doubt is asked first (gap 6 closes).

**The document audit** (7c-5 A, 7c-6 A): optional, preferred. Notes per section of the book, in a short template: the part's kind, its tags and stat-block kinds from 07's closed lists, then free lines of guidance. Read in full before the build and again beside each section. Where it and the skill's survey disagree, the audit wins and the hand-over lists the difference. With no audit, the skill writes its survey in the audit's template and the owner corrects it before the build. The skill carries a short guide on auditing well (the template, the closed lists, what helps a builder most, an invented example).

**Whose words** (7c-8 C): every pack kind carries the book's exact words, except the fields that are the app's or the pack's own, listed in one 07 table. The 8-word copy check stays information only.

**Ruled after #491** (7c-15 to 7c-19, `docs/design/rulings/491-flags-2026-12-03.md`): a field no ruling gave an owner holds the book's words where the book prints them, else a short line in the pack's own words; `title` and a trait list's `help` are the pack's own (7c-15). Published errata are applied; a misprint with no errata stays as printed, with a note, and the owner rules each one (7c-16). Rule panels carry the book's whole rules text and are player-readable unless the book marks them GM-only; the format's default turns over to match, so a panel is GM-only only with `"gmOnly": true` (7c-18). A real person's name appears only in `meta.author`, `meta.credits` and `provenance` (7c-19). The in-app converter text gains one sentence (7c-17), its words approved by Francis on 2026-12-03.

**The review and its end** (7c-10 B, 7c-11 A, 7c-12 a):

| A pack is | Its checks, in order | It ends when |
|---|---|---|
| New, or on a new format version | `pack:check`; the stack check; the scorecard (a gate: 100% carried, 0 unexplained misses); then independent reviewer rounds | A reviewer round comes back clean; no round limit |
| An update | `pack:diff`; `pack:check --stack`; the scorecard on the changed chapters; reviewer rounds on the changed entries only | The same |

One reviewer under one name, `pack-reviewer`: it reads the pack, the book, 07, the ID plan and the app's code, and the builder's notes only after its own findings. It fixes nothing; fixes go to the role that owns the entry.

**Rebuilt packs sit beside the old ones** (7c-7 B): a pack rebuilt after 7c takes a new pack id and is imported into the same account beside the old one; the old ones' names are untouched. Packs that need each other move together: a rebuilt supplement's `requires` names the rebuilt setting's new id. Inside a pack, entry ids are kept, renamed through `replaces`; lb-10's neutral hidden-item ids apply. An update of a pack keeps its pack id (lb-7). The pins pack between two settings is rebuilt against a rebuilt setting's new id in the same loop as that setting (7c-14).

**Compare with the earlier build** (7c-13, `docs/design/rulings/loop8-intent-flags-2026-12-03.md`): a step for a pack that replaces an older pack of the same book. The skill compares the two entry by entry (by id; a neutral rename matches through `replaces`) and reads the old pack's change list. Each difference is a doubt with the skill's suggestion, asked as the table above says.

**One home per rule** (the review's homes, as ruled): the table in Implementation Decisions. A private runbook holds every step that names a folder, a drive or a source (7c-12 d).

**Counted** (7c-12 h): each hand-over says how many doubts were asked, how many entries were built on a suggestion, and how many of those the owner overturned; and, for a pack that replaces an older one, how many differences the compare step raised (7c-13).

**Room for conversion** (7c-1b B): converting a pack written for one setting's rules into another rules set (first, a players' handbook) is its own small loop after loop 10. 7c reserves the name `roles/conversion.md` in the skill's team table, marked "after loop 10, not written", and the answers file's conversion section. **Targets captured only** (7c-14): while it reads a setting, the skill writes into that section how the setting expresses each rules area (ability scores, saves, armour, XP, money, encumbrance, monster stat lines). Nothing is converted; the conversion loop starts from those targets.

## User Stories

1. As the Pack Creator, I want one skill folder to load at the start of a pack job, so that I follow one procedure, not eight files that disagree.
2. As the Pack Creator, I want each specialist role in its own short file, so that a specialist session loads only its part and keeps its context small.
3. As the Pack Creator, I want the skill to name 07 for every field, so that a field's shape has one home and never drifts in a copy.
4. As the Pack Creator, I want a rule for which doubts stop the work, so that a shape is never guessed and found wrong late.
5. As the Pack Creator, I want a reading doubt built with my suggestion and marked, so that the build keeps moving while it waits for an answer.
6. As Francis, I want every question to come with the skill's suggestion and its page, so that I pick or correct instead of starting from nothing.
7. As Francis, I want reading doubts in one batch at the end of a section, so that I can rule them together ("all a").
8. As Francis, I want shape doubts asked at once, so that no rebuild hangs on a late answer.
9. As Francis, I want my answers kept per pack and read before any question, so that I am never asked the same thing twice.
10. As Design, I want a format doubt sent to me one gap per message with options and a lean, so that I can rule it before anything is built on it.
11. As the Pack Creator, I want a format gap to stop only its own part, so that the rest of the book goes on.
12. As Francis, I want an audit template using 07's closed lists, so that my audit needs no second pass to fix its words.
13. As Francis, I want a short guide on auditing well, so that my time goes where it helps the build most.
14. As Francis, I want the skill to read my audit before the build and beside each section, so that my guidance is followed where it applies.
15. As Francis, I want the audit to win over the skill's survey and the difference reported, so that I see where the skill read the book otherwise.
16. As Francis, with no audit, I want the skill's survey handed to me in the audit's form, so that I correct it before the build instead of writing one.
17. As the Pack Creator, I want one table in 07 of the fields that are the app's or the pack's own, so that I know where the book's exact words go and where they don't.
18. As the Pack Creator, I want the copy check to stay information only, so that no skill file tells me to reword the book.
19. As the Pack Creator, I want the scorecard as a gate before review, so that a reviewer never spends a round on missing text.
20. As Francis, I want reviewer rounds repeated until one comes back clean, so that a pack reaches the table with no known fault.
21. As the Pack Creator, I want an update checked with `pack:diff`, `pack:check --stack`, the scorecard on the changed chapters and a review of the changed entries, so that a small fix does not cost a full review.
22. As the Pack Creator, I want one reviewer under one name with one reading rule, so that I know what a review saw.
23. As the reviewer, I want to read the app's code, so that I can say whether the app reads a field before calling it unread.
24. As the reviewer, I want the builder's notes only after my own findings, so that my findings are my own.
25. As Francis, I want a rebuilt pack under a new id beside the old one, so that the old campaign keeps working while the new one is built.
26. As Francis, I want the old packs' names untouched, so that nothing changes in the campaign we have.
27. As the Pack Creator, I want packs that need each other to move together, so that a rebuilt supplement points at the rebuilt setting.
28. As the Pack Creator, I want entry ids kept inside a rebuilt pack, renamed through `replaces`, so that a rename is still one rule.
29. As the Pack Creator, I want every step that names a folder, a drive or a source in one private runbook, so that the public skill holds neutral words only.
30. As a builder, I want the tests that read real packs to read one folder, so that a broken candidate in a build folder fails no other session's tests.
31. As the Pack Creator, I want the Python tools' tests to run in a check, so that the scorecard and the text check never break unseen.
32. As the Pack Creator, I want the old adventure schema gone, so that no checker calls a ruled field "not in the spec".
33. As the Pack Creator, I want the checker to read a hidden single field as 07 says (#179), so that I never hide a whole block to quiet it.
34. As the Pack Creator, I want 11's header to say how a gap row is written, in neutral words (no page numbers, rolls or rules text), so that the register stays clean in public.
35. As Francis, for my own packs, I want unapproved text marked as a draft and tables approved batch by batch, so that nothing of mine reaches a table unseen.
36. As Francis, I want each hand-over to count doubts, guesses and guesses I overturned, so that I can see whether asking cut the rebuilds.
37. As Francis, I want the Pack Creator's row in `.claude/README.md` with the model and effort it runs on today, so that its cost is written where every other role's is.
38. As a session, I want 07 to be the template, with the adventure model up to its third area, so that no one pack is copied as if it were the format.
39. As Francis, I want room left for converting a pack to another rules set after loop 10, so that it needs no rework of this skill.
40. As the next loop, I want loop 8 built from this skill alone, so that what the skill lacked shows in its retro.

## Implementation Decisions

**Where the skill lives** (technical, Claude's; review gap 17): `.claude/skills/pack-creation/`, so a session loads it as a project skill. The Pack Creator changes its private hand-over to load it (the private step).

**Files created**

| File | Holds |
|---|---|
| `.claude/skills/pack-creation/SKILL.md` | The procedure: intake (rights, source name and slug, kind, `meta.id`), the audit, the survey and fit check, compare with the earlier build (7c-13), asking (the table above), the build (stages, build by script, a fix is a script; a setting's conversion targets written as it is read, 7c-14), the checks in order, the review and when it ends, the hand-over (open items, the counts, the changelog, register ids). Who the team is and when each role runs. Francis's own packs (drafts, tables approved by batch). Roughly 150 lines |
| `.claude/skills/pack-creation/roles/reader.md` | The outline, the ID plan, the page map, the read-aloud boxes |
| `.claude/skills/pack-creation/roles/mechanics.md` | Setting kinds, tables, stat blocks, items, treasure, shops, hooks: steps only, the fields by link to 07 |
| `.claude/skills/pack-creation/roles/places.md` | Places, routes and added links, people, factions, rumours, tracks, timeline, pre-mades, an adventure's hooks (gap 8 gets its owner here) |
| `.claude/skills/pack-creation/roles/images.md` | Images, crops always (Francis, 3 Dec), the manifest, the bundle |
| `.claude/skills/pack-creation/roles/reviewer.md` | The review: the full read, values by script, book × pack × app, the options audit, the scorecard gate, the coverage report, what it reads and when |
| `.claude/skills/pack-creation/audit.md` | The audit template and the short guide on auditing well, with an invented example |
| `.claude/skills/pack-creation/answers.md` | The per-pack answers file's template (one line per answer: the question, the answer, who, the date; a conversion section with one line per rules area for a setting's targets, 7c-14) |
| `.claude/skills/pack-creation/scripts/` | The Python tools, moved from `skills/content-pack-converter/scripts/` with their tests |
| A test runner for the Python tools (a small Node script, the name the builder's) | Runs the tools' tests with the standard library only; finds `py -E` on Windows and `python3 -E` elsewhere |

**Files deleted:** `skills/content-pack-converter/SKILL.md`, `PLAYBOOK.md` and `schema/` (the adventure schema; `pack:check` knows the ruled fields); `skills/pack-reader/`, `skills/pack-mechanics/`, `skills/pack-places/`, `skills/pack-images/`, `skills/pack-reviewer/`; `skills/CLAUDE.md` and the then-empty `skills/` folder; `docs/plans/pack-review-method.md`. The schema check leaves `check_adventure.py` (its leak, copy and link checks stay, or the script goes if nothing is left: the builder says which).

**Files changed**

| File | The change |
|---|---|
| `docs/07-content-packs.md` | New table "Whose words each field holds" (7c-8 C; R6–R10; answers routed ⚑ 13); the IP rules and "Adventure packs: content rules" rewritten to it; the hidden-item section lb-8 asked for, in one place (R14, stale 14); `kindWord` on a place (gap 7); the field rules from the playbook's lessons and the method's conventions (R51, R55, R57–R66, R69, R70, R73–R75), where 07 lacks them; the intro's converter line, §18 and §19 cut to one line and a link to the skill; the appendix's "converter skill" line to the new name; and, at #492, the rulings on #491's flags (7c-15 to 7c-19; 7c-17's sentence approved 2026-12-03; 7c-18's new default for a rule panel): see "#492 also applies" under the tickets |
| `docs/11-modelling-gaps.md` | Its header: how a gap row is written, who rules it, and the stricter neutral-words rule (no page numbers, rolls or rules text) (7c-12 f; R3, R25); the pointer to the playbook replaced |
| `docs/09-decisions-log.md`, Standing rulings | The pack-notes line corrected to 7c-8 (done in this spec's commit) |
| `.claude/README.md` | The Pack Creator's row (model and effort as it runs today; 7c-12 e; R16, R17); `pack-reviewer`'s row: one reviewer, its reading rule, linking the skill's reviewer file; `pack-tools` pointing at the skill |
| `.claude/agents/pack-reviewer.md` | A thin launcher: model, tools, read-only; its rules come from `roles/reviewer.md` (one home) |
| `.claude/agents/pack-tools.md` | Its pointers moved from `skills/CLAUDE.md` to the skill |
| `.claude/skills/README.md` | A row for `pack-creation`: who starts it (the Pack Creator) |
| Root `CLAUDE.md` | The index row for `skills/` becomes the skill's row; hard rule 2 keeps "never commit `packs/`" (R1, R4) |
| `docs/02-architecture.md`, `docs/05-features.md`, `docs/08-roadmap.md` | Their pointers to the converter's files moved to the skill (02's folder tree; 05's Export rulings line; 08's homebrew-from-a-request line); 08's done M3 row stays as history |
| `docs/00-start-here.md` | The one list of aliases (R2); the other copies link to it |
| `docs/testing.md` | The checks table: the Python tools' tests named; the pack-review line points at the skill |
| `scripts/docs-only.test.mjs` | Its example paths moved to the new folder |
| `package.json` and the check | The Python tools' tests run in `npm run check` and in CI's check job (gap 12, R99) |
| `src/testing/realPacks.ts` and its four callers; `scripts/seed-test-campaigns.mjs`, `scripts/pack-sheet-fields.test.mjs`, `src/modules/library/rolls.realPacks.test.ts` | Tests read one folder, the newest-pack folder (7c-12 d; contradiction 11). Test code only; no app behaviour |
| The pack checker (#179) | A `gmOnly` naming one field is read as 07 says, after first finding which of 07, the app's hidden-data path and the checker is right; if the app disagrees with 07, stop: a hidden-data ruling (hard rule 5) |

**The single home of each rule family**

| Family (review rule numbers) | Its one home |
|---|---|
| What a pack is: fields, shapes, closed lists, content rules, whose words (R2 aliases' format, R6–R12, R14, R27 dropped, R31, R32, R42–R47, R50–R55, R57–R66, R68–R70, R73–R88) | `docs/07-content-packs.md` |
| How a pack is made: intake, audit, survey, asking, build, checks in order, review and its end, hand-over (R5, R13, R15, R18, R20–R24, R26, R30, R33, R35–R40, R48, R49, R56, R71, R92–R97, R100, R103, R104); and the steps of the owner's own packs, in neutral words (R106's steps, R115, R116, R117, R132, R133) | `.claude/skills/pack-creation/` |
| How a gap is written and who rules it (R3, R25) | `docs/11-modelling-gaps.md`, its header |
| The why and the date (R77 and R107 closed by 7c-12) | `docs/09-decisions-log.md` |
| Never commit packs; skills hold invented examples (R1, R4) | Root `CLAUDE.md`, hard rule 2 |
| Who does what: the Pack Creator, the one reviewer (R16, R17, R19) | `.claude/README.md` and `roles/reviewer.md` |
| What each check does (R28 retired, R89–R91, R98, R99, R108) | `docs/testing.md`, the checks table, and the checker's own messages (unchanged, arch2-9) |
| Every step naming a folder, a drive or a source (R29, R34's folders, R41, R67's routine, R72, R101, R102, R105, R106's folders); and, for the owner's own packs, the voice guide itself | The private runbook |
| The neutral aliases (R2) | `docs/00-start-here.md` |

A rule the checker enforces is named in the skill by a link to `docs/testing.md`, not restated (arch2-9: no checker message changes).

**The private step** (the Pack Creator, not in the repository): it writes **the private pack runbook** in the notes repository (where packs live, the newest-pack folder, the sync, the back-up, what must pass before a pack is shared, holding a build until the app reads it), with the memory notes keeping a pointer; inventories its own PC notes into the review's empty section in neutral words, each rule into one of the homes above; changes its hand-over to load `.claude/skills/pack-creation/`; and gives the model and effort for its `.claude/README.md` row. The skill names these steps in neutral words and points to the runbook. This step comes before the skill's ticket closes, so the skill's procedure matches what the runbook says.

**Proof** (7c-2 A, 7c-12 b): loop 8 rebuilds the setting from this skill alone, under new pack ids (7c-7). Its hand-over gives the three counts (7c-12 h). What the skill lacked is a retro fix in loop 8's retro, written into the skill's one home.

**Tickets (filed 2026-12-03, approved by Francis at sitting B; parent #487):**
- #488 the private runbook and the Pack Creator's notes inventoried (the private step; blocks #491).
- #489 the Python tools move into the skill and run in the check (scripts).
- #490 tests that read real packs read one folder (test code).
- #179 the checker against 07 on a hidden single field.
- #491 07's table of whose words each field holds (docs; after #488).
- #492 07 takes the playbook's and the method's field rules; 11's gap-row rule (docs; after #491).
- #493 the skill's procedure, audit template and answers template (docs; after #492). It includes the two steps ruled after filing: "compare with the earlier build" (7c-13) and a setting's conversion targets captured into the answers file, the pins pack moving with its setting (7c-14); `docs/design/rulings/loop8-intent-flags-2026-12-03.md`.
- #494 the skill's five role files and the one reviewer (docs; after #493).
- #495 the old pack files go, every pointer moves to the skill (docs; after #494 and #489).

#488, #489, #490 and #179 share no file and can run side by side; #491 to #495 run in that order.

**#492 also applies** (ruled after filing, 3 Dec; `docs/design/rulings/491-flags-2026-12-03.md`), in `docs/07-content-packs.md`, and for 7c-18's default wherever that default is read:
- **7c-15, the table "Whose words each field holds".** One new row for the fields with the middle way: an item's `appearsAs`, `noticed` and `looks`, a stat block's `description`, a `contents` or `hazards` entry's `appearance`, `group`: "the book's words where the book prints them; else a short line in the pack's own words". The row for a faction's `relations` changes from "The pack's own, as ruled (G-33)" to the same words (what the app does with the word is unchanged). One new row, "The pack's own": `title` (a title the pack gives; a reference panel's `title` and an entry's `heading` follow the book's headings, 7c-10 B) and a trait list's `help`. Each field's own line elsewhere in 07 says the same or links to the table.
- **7c-16, "Around the table".** One bullet: published errata are applied (ex-5); a misprint with no errata stays as printed, with a note in the entry's or table's `notes`, and the owner rules each one (as pk-11). R114 is not written; this bullet replaces it.
- **7c-19, "Around the table".** The bullet on who wrote a line gains the clause: a real person's name appears only in `meta.author`, `meta.credits` and `provenance`. This is R119's first half as F14 A ruled it.
- **7c-18, "Around the table".** The bullet "The whole rules prose is carried" cites 7c-18 and its 09 line of 2026-12-03, and gets back the clause #491 left out: a rule panel is player-readable unless the book marks it GM-only. It says in the same place that the app does not yet open a panel to players (11, G-247): nothing visible changes now.
- **7c-18, the format's default (Francis, "Now", 3 Dec).** The default for a rule panel turns over: player-readable unless the panel carries an explicit `"gmOnly": true`. #492 (1) changes 07's format text wherever it gives the old default (GM-only unless `"gmOnly": false`, 2026-11-07); (2) finds where code or `pack:check` reads a panel's default (search `gmOnly` in `src/` and `scripts/`) and changes it, with a test whose purpose is written first. **If that change touches stored data or anything a player can see, #492 stops and raises a scope check** (hard rule 5; format in `docs/08-roadmap.md`). This is the one exception to "no app code, no format change" under Out of scope.
- **7c-17, the appendix "Convert with an AI": approved by Francis, 2026-12-03.** One sentence after "…and every number as printed.", word for word: "Where the content comes from a book, keep the book's own wording for everything else it prints too (descriptions, names, lists), and write a short plain line only where the book prints nothing; content of your own stays in your own words."
- **#491's departure is accepted**: its nine reworded field lines stand; #492 does not turn them back.

## Testing Decisions

A good test here checks what a Pack Creator or a check run would see: a command's result, a link that resolves, a test file that runs. Each test's purpose is written first as a plain sentence. Every example is invented.

**The seam: the existing checks** (`npm run check` and `npm run docs:check`); no new seam (ruled at sitting B, A).
- `npm run docs:check` passes after every docs ticket: every link into the skill folder resolves, no ruling header breaks. If it does not yet read links under `.claude/skills/`, #493 extends it to (technical).
- The Python tools' 104 tests run in `npm run check` and in CI's check job, with the standard library only (they pass so on 3 Dec); a test that needs a package is a new dependency and stops for Francis (hard rule 9).
- `scripts/docs-only.test.mjs` keeps its cases with the new paths: a `.md` in the skill folder is docs-only, a `.py` is code.
- #179: a pack test with an invented item whose `gmOnly` names one field (prior art: the `scripts/pack-*.test.mjs` files).
- One folder: the real-pack tests still skip where the folder is missing (GitHub) and still read it on the PC.
- The name scan (pre-commit) passes over the new folder: neutral aliases and invented examples only.

**By hand, before the spec's pull request is ready:** the Pack Creator runs a paper dry run of `SKILL.md` on an invented two-section book (intake, an audit, one shape doubt, one batch of reading doubts, the checks, the hand-over with its counts) and lists what was unclear.

**The real proof is loop 8** (above): not a test of this spec, and named so.

## Out of Scope

- Any pack, rebuild or import (they stay private; loop 8 onward).
- App code, a screen, a format change (7c-2 A); a format gap found here becomes a ⚑ for its own loop. One exception, ruled 2026-12-03: 7c-18's default for a rule panel, at #492.
- A conversion mode (7c-1b B: its own small loop after loop 10). A setting's conversion targets are captured only (7c-14); nothing is converted.
- #432 (one item-keys list and its database test) and #409's ⚑ 1 ("Later") (7c-9 A).
- Any checker message's wording (arch2-9).
- The Library screen's line "made with the converter skill" (app text; it stays true as words).

## Further Notes

**Ruled at sitting B:** the test seam is A, the existing checks only, no new seam (B was a new skill-folder check). Francis, 3 Dec 2026, 16:44 UTC: "a". The ticket breakdown was approved at 16:40 UTC (`docs/design/rulings/loop7c-pack-creation-skill-2026-12-03.md`, Sitting B).

**Ruled after sitting B:** the rules of the owner's own packs (the R106 family; R115, R116, R117, R132 and R133, new from the Pack Creator's inventory, #488) are split, C: the steps go in the skill in neutral words, and the private runbook keeps only the voice guide itself and the folders (A was all in the public skill, B all in the private runbook). Francis, 3 Dec 2026, 16:59 UTC: "c" (`docs/design/rulings/loop7c-pack-creation-skill-2026-12-03.md`, After sitting B).

**Ruled at sitting C of #500** (Francis, 3 Dec 2026, 22:26 UTC, "all a, merge 500"): the six ⚑ of the Pack Creator's paper dry run, each (a), in `SKILL.md` and its role files:

| ⚑ | Ruling | Where |
|---|---|---|
| F4 | The new `meta.id` goes to the driver with the hand-over; the pack's one docs ticket writes it into `00-start-here.md`'s list, with the 11 rows | `SKILL.md` §1 step 5, §9 |
| F12 | A stage is a group of chapters from the Reader's outline, split along chapter breaks; each stage a minor version (0.1.0, 0.2.0, …) | `SKILL.md` §6 |
| F15 | An update runs the §7 checks inside each stage, on the changed entries only | `SKILL.md` §8 |
| F16 | A pack with no book has no scorecard: the gate is an independent read and every count added up by script | `SKILL.md`, The owner's own packs |
| F19 | The reviewer writes the options audit's rows in its report in neutral words; the Pack Creator adds them to the neutral list the docs ticket writes | `roles/reviewer.md` step 5 |
| F21 | A read-aloud box's text goes in `playerView.text`; 07 says so (one line) | `SKILL.md` §6, `roles/places.md`, 07 "Whose words each field holds" |

Also ruled: route type `track` joins 07 §3 Routes' list and the checker's (`scripts/pack-additions.mjs`).

**Caveats:**
- The Pack Creator's PC notes and the private notes were not read; their inventory may add rules to the homes above (the private step).
- Whether a pack session loads `.claude/skills/` on the PC was not checked (gap 17); the private step's hand-over change is what makes it so.
- With old and new packs side by side (7c-7 B), the newest-pack folder may hold two packs of one setting under different ids; a real-pack test that picks a pack by its old id keeps passing, one that picks by name may see two. T5 checks.
- The Python runner on the PC uses `py -E`, never `python -I` (root `CLAUDE.md`).
- 07's §18 is cited by name in old rulings and 09 lines; those stay as history.
- The review read the adventure schema at version 3; `main` holds a version 4 file. 7c-2 retires it either way.
