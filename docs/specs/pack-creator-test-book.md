---
status: tickets filed, nothing built (written 2026-12-23 by /to-spec, which Francis typed)
loop: the pack creator, stage 1 of 6
rulings: Francis's card answer "Measure first" (2026-12-23), in the intent. No ruling file: stage 1 has no screen and no design sitting
intent: docs/intents/robust-pack-creator-2026-12-23.md
plan: grimoire-notes scratch/pack-creator/PLAN.md (the stages; "The faults we really met", cited below as fault 1 to fault 15)
gaps: none (the gap mark and the gap counts are stage 1b)
mockups: none: data and logic only
migrations: none
order: free of the Scene, the Player tab and the Pack tab. Only TB6 edits a file of the pack-creation skill
parent: #1919
tickets: #1929 to #1941, sub-issues of #1919 (approved by Francis on a card, 2026-12-23 12:02 UTC). By row: TB1 #1929, #1930; TB2 #1931, #1932, #1933, #1937; TB3 #1934; TB4 #1935, #1936; TB5 #1938; TB6 #1939, #1940, #1941 (its stored printed units: #1931); TB7 #1941
---

# Spec: the pack creator's test book and its score

Nothing measures the pack-creation skill today. A change to it is never tried on a known book. This spec makes an invented book, its right packs, and a command that scores what the skill builds from that book. Every example is invented (hard rule 2).

**In plain words, for Francis:**
1. We write a small invented book of 16 pages. It holds, on purpose, the things that went wrong in our real packs.
2. We make its right packs once and check them. They are the answer sheet.
3. A fresh Claude session gets only the book and the skill, and builds the packs. A command then compares its work with the answer sheet and prints a score.
4. We also give the reviewer a pack with 12 hidden faults, and count how many it finds.
5. No screen changes. No real pack changes. The waiting pack work does not wait for this.
6. The score measures this book only. A good score does not prove that a real book will go well.

## Problem Statement

Francis meets the faults of a pack at the table or in a review. When the skill changes, nobody can say if it got better or worse. When a review comes back clean, nobody knows how many faults that reviewer would have missed. So each pack needs a slow read of every room, and the next pack can have the same faults.

## Solution

Three numbers that can be read again after each change:

| Number | What it says |
|---|---|
| The build score | How many fields the skill built right, wrong, not at all, or without need |
| The trap list | Which of the book's planted difficulties the skill handled, each one named |
| The reviewer's share | How many of 12 planted faults a reviewer found, and how many false findings it made on a clean pack |

A leak (a secret in a place that players can read) is reported on its own line, first. It is never averaged into a percentage.

## User Stories

**The book**
1. As the maintainer of the skill, I want an invented book with known contents, so that I can test the skill without a real book.
2. As the maintainer, I want the book to be a real PDF with a text layer, columns, boxes and drawn maps, so that the skill's own tools run on it as on a real book.
3. As the maintainer, I want each fault from our real packs planted in the book, so that a repeated fault shows in the score.
4. As the maintainer, I want the book to hold both rules and places, so that the skill must make two packs that lean on each other.
5. As the maintainer, I want to change the book from its source and make the PDF again, so that a new format field gets a case in the book.
6. As Francis, I want no real name and no real text in the book, so that it can be public.

**The answer sheet**
7. As the maintainer, I want the right packs beside the book, so that a script can compare and no person has to.
8. As the maintainer, I want the answer sheet to say which fields have more than one right answer, so that a good build is not marked wrong.
9. As the maintainer, I want the answer sheet to pass every check that a real pack passes, so that it is a fair example.
10. As a later user of the public kit, I want the book and its packs as a worked example, so that I can see what a right pack looks like.

**A run**
11. As the driver, I want one command that prepares a clean folder for a run, so that every run starts the same way.
12. As the driver, I want that folder to hold no answer, so that the score is honest.
13. As the driver, I want the folder to work with no Ogham checkout and no private notes, so that we know the skill can be published.
14. As the session that builds, I want the owner's answers in a file from the start, so that the run never waits for a person.
15. As the session that builds, I want a question that has no answer in the file to be written down and built on my suggestion, so that the run goes on.
16. As the driver, I want a run that read the answer sheet to be void, so that nobody trusts a false score.

**The score**
17. As the driver, I want one command that scores a finished run, so that the score needs no judgement.
18. As the driver, I want the score to accept other ids than ours, so that the skill's own id plan is not marked wrong.
19. As the maintainer, I want the score by role and by kind of entry, so that I know which role file to correct.
20. As the maintainer, I want each wrong field with its entry, its page, the right value and the built value, so that I can find the cause.
21. As Francis, I want a leak on its own line at the top, so that a high percentage never hides one.
22. As the maintainer, I want to see which planted questions the skill asked, so that I know if it guessed.
23. As Francis, I want the cost of each run beside its score, so that I can decide how often to run it.
24. As the driver, I want the version of the skill and the model in each result, so that two results can be compared.
25. As Francis, I want a result to say when it rests on one run only, so that I do not trust a small difference.

**The reviewer**
26. As the driver, I want a pack with known faults, so that I can measure the reviewer.
27. As the driver, I want only faults that no script finds today, so that I measure the reviewer and not the checker.
28. As the driver, I want the reviewer to see the clean pack too, so that I can count false findings.
29. As the Pack Creator, I want the reviewer's findings as one line each with page and entry, so that I can sort them by role in a real job too.

**Keeping it alive**
30. As a builder, I want the score's own tests in the normal check, with no AI and no cost, so that the tool stays correct.
31. As a builder who adds a format field, I want to be told where to add its case, so that the book does not fall behind the format.

## Implementation Decisions

All of these are technical and Claude's, except where a line says "Francis". Names of files and commands may change in the build; what they hold may not.

### Where things live

| Thing | Place | In the run's folder? |
|---|---|---|
| The book's source, and the PDF made from it | `scripts/fixtures/pack-trial/book/` | the PDF only |
| The right packs, their pictures, the answer sheet, the planted faults | `scripts/fixtures/pack-trial/key/` | **never** |
| The owner's answers for the run | `scripts/fixtures/pack-trial/owner/` | yes |
| The results, one row a run | `scripts/fixtures/pack-trial/results.md` | never |
| The commands | `scripts/`, as `npm run pack:trial -- <step>` | never |
| A copy of each run's output, made after `score` | grimoire-notes `scratch/pack-creator/runs/<date>/` | never |

The key does not go into the skill's folder. A session that builds a real pack loads that folder, and could copy from the key.

### TB1: the book

- Written as HTML and CSS and printed to PDF with the browser that Playwright already uses. Maps are vector drawings in the page. **No new dependency.** A trial on 23 December gave a PDF with a text layer, two columns and readable map letters; the skill's own tools were not run on it.
- Both the source and the PDF are committed. A test fails when the source changed and the PDF did not (a stamp of the source kept beside the PDF, and beside the scorecard's stored units).
- 16 printed pages, after a cover and a contents page, so that `meta.pageOffset` is not 0.
- The invented names come from the repository's own examples ("Bog lurker", "Lantern Warden", "the Sunken Mill"). The real-names scan passes.

| Pages | What is there | Planted there |
|---|---|---|
| 1 to 2 | Rules: coins, gear, a price table | A coin's metal; a printed bundle; misprint 1 (a word) |
| 3 to 4 | Rules: exploring, doors, light, the encounter's steps, a reaction table | The fields that no role named until PR 1914: `forArea`, the four door ids, `chance`, `encounterSequence` (fault 1). The reaction `modifier` is left out: it names a column of an ability score table, and this book has none. One section that runs over the page break under three sub-headings (fault 3). A table title and a sub-heading that the contents page does not list (fault 2) |
| 5 | Four creatures: stat lines and a two-column table | Misprint 2 (a number that disagrees with the text); a list whose lines start with a dash (fault 5) |
| 6 | The adventure: background, two hooks, a rumours table with its roll line | A hook with a "may suit" line; a giver with no entry of their own |
| 7 | The land round the mill: two ways with times, an encounter check | A time for each way of exploring; a distance the text prints and the map shows (fault 12) |
| 8 | The GM's map of the ground floor, rooms 1 to 8 | One secret door marked S (fault 8) |
| 9 to 11 | Rooms 1 to 8 | Read-aloud boxes; a danger box; a trap with its own paragraph; two traps in one paragraph (fault 6); a sentence that holds a plain thing and a hidden thing (fault 13); a hoard of several kinds; a creature from the rules part (fault 11) |
| 12 | The GM's map of the cellar, rooms 9 to 15 | A hidden room with two ways to it, both secret, one described only in the text of another room (fault 9); a cave; a pit |
| 13 to 15 | Rooms 9 to 15, two people, one magic item | A magic item with a plain face; misprint 3 (a room number in a cross-reference); a passage that can be read in two ways |
| 16 | The players' map of the mill, and a portrait | A secret passage drawn on the players' map (fault 10); a caption that tells who the person really is (fault 7) |

- Not planted: fault 14 (try the pack in the app) and fault 15 (the PC's folder). No stage of the plan names fault 14's check.
- Fault 4 (corrections with no list) is tested by the three misprints: each stays as printed, with a note.

### TB2: the right packs and the answer sheet

- **Two packs:** `mire-rules`, a small setting with the rules pages, and `sunken-mill`, an adventure that `requires` it. The split tests the links between packs. It does not test the skill's question "which kind of book": the answers file gives the shape, because a run that made one pack could not be scored. The plan spoke of "its right pack"; two is this spec's reading.
- `mire-rules` holds only what the book prints. It has no classes, no spells and no character rules. What the checker notes because of that is listed with a reason. Classes, kindreds and patrons come with stage 2's part on settings.
- The packs are written by hand from the book's source, not by the skill. Otherwise the skill would mark its own work.
- They pass `pack:check` with no error, alone and as a stack, `check_adventure.py`, the text check, and the scorecard's gate (100% carried, 0 unexplained misses, with its triage file). Each note that stays has a written reason. Without the gate, a reviewer stops at its first step.
- **The levels' maps.** The book's maps are drawn from one small list of squares, and the key's squares come from the same list by script. So nobody draws them by hand. Because the players' map gives a secret away, the skill must keep it the GM's, write `"draw": true` and fill the level's squares; the key holds that. Judged: `columns`, `rows`, `squareFeet`, `draw`, the doors, the stairs and the features. Rooms and corridors are compared as the squares that they cover, because there is more than one right way to cut them. Not judged: the VTT file and its name (a trial of the skill).
- Then a fresh `reviewer`-class session (Fable, high) compares them with the book, field by field, once. Its findings are fixed before any run. Francis need not check the packs. He can look at the PDF at sitting C.
- **The answer sheet** (one JSON file) says, beside the packs:
  - **how to judge a field** that is not simply "equal": one of several right answers; the pack's own words (`07`, Whose words each field holds), where only presence and leaks are judged; or not judged, with the reason;
  - **the traps:** a name, the fault number, the page, the entry, and the test in data form (for example "the hazard's `row` is this block", "this word stands in no field that players read");
  - **the secrets:** the words and the entries that players must never get;
  - **the fields that players can read,** as a list of field paths, made from `07` (Adventure packs §16, Who sees what), the whose-words table and the leak check of `roles/reviewer.md`. The leak count reads this list. It includes ids, exits, and a picture's `title` and `alt`;
  - **the questions** that a careful builder must ask: the three misprints, the passage with two readings, and the two traps in one paragraph.

### TB3: preparing a run

`npm run pack:trial -- prepare <folder>` makes a folder outside both repositories. It holds:

- the book's PDF and the owner's answers file. The file holds only: the right to use the book, the packs' ids and code, the shape (a setting and an adventure), and the feet a square. It holds nothing that a trap or a planted question tests. There is no audit: the skill's own guide tells an owner to write the errata, the double traps and a magic item's plain name there, and that would give the answers away. The survey that the skill then hands to the owner is saved, and the run goes on;
- the skill's folder, at the same relative path, without its tests;
- the documents that the skill's steps need, at the same relative paths: `docs/07-content-packs.md`, `docs/pack-checker.md` and `docs/testing.md`;
- a `package.json` whose `pack:check` and `pack:diff` run the same commands from **one file each**, so that the skill's words work unchanged. A trial on 23 December bundled `scripts/check-pack.mjs` into one file with a downloaded bundler, and it ran outside the checkout. The build uses the bundler that Vite already brings, not a new package. That one was not tried, and neither was `pack:diff`;
- `BRIEF.md`, the run's instructions (next section);
- `run.json`: the skill's commit, the book's stamp, the date.

`prepare` also prints each document that the skill links to and the folder does not hold (ruling files, `00-start-here.md`, the private runbook and so on). That list is a result: it is what still ties the skill to our repository. It is not repaired in this loop.

A test proves that nothing from the key is in the folder, by file name and by content, and that the owner's answers name no trap and no planted question. The folder that `prepare --review` makes has the same test, for the list of planted faults.

### The run itself

- **A person or the driver starts a session in the folder; the command does not.** The plan spoke of one command that runs the skill and scores it. This spec splits it: `prepare`, the session, `score`. A command that starts a paid session by itself could spend with nobody looking, and it would tie the kit to one AI tool.
- **It is a session of its own, with that folder as its working directory.** A worker started by the driver's session does not count: it carries Ogham's `CLAUDE.md` and the checkout's copy of the skill. `run.json` says how the session was started. On a machine that also holds the checkout, the result says so.
- `BRIEF.md` says: build the packs from this book with the skill in this folder; read nothing outside the folder; the owner's answers are in the answers file; write any other question there, build on the suggestion and go on; send no check picture to the owner and do not wait for one; skip the Pack bench, the seeded characters and the private runbook, and say so; stop after the scripted checks, before the review.
- The models are those of the skill's team table, and Fable, medium for the Pack Creator (`.claude/README.md`, which the folder does not hold: the brief names it). Each role's worker has its role in its `Row:` line, so that `usage:report` can sum by role; the records are read on the machine of the run. `run.json` gets the models used.
- **The run is void** when a session's record shows that it opened the key: any tool call, the workers' included, that names the key's folder or the repository's address. `score` reads the records of Claude Code when it gets their folder. Without them the result says "not checked for reading the key".
- **PyMuPDF.** The skill's PDF tools need it (its picture tools also need Pillow, which is on the cloud machine: version 13.0, seen 23 December), and it is not on the cloud machine. It installs from the usual package index (the download was tried). The skill says to wait for a yes before an install, so Francis was asked first, and said yes for this loop's cloud threads (Further Notes, question 1). It is not a dependency of the app or of any test.

### TB4: the score

`npm run pack:trial -- score <folder> [--records <folder>]` compares the built packs with the right packs. It uses no AI and gives the same result each time.

1. **Match the entries.** The run makes its own ids, so ids are never compared as words. Entries match by kind and then: a place by its level and map key; a way by its two ends; a block of book text by its words; a picture by its type, page and place; a table by its title; anything else by its printed name and page. Two candidates: the nearer page wins, and the report says so.
2. **Translate the links.** Each id in the built pack is changed to the id of the entry it matched. Then a link is right when it points at the right thing.
3. **Compare field by field.** One field is one value: a number, a word, a link, a mark, or one block of text. Text is compared after quotes, dashes, spaces and line-end hyphens are evened out, with the rules that the text check already has.
4. **Count.** Right, wrong, missing, extra. The build score is right ÷ (right + wrong + missing + extra). An entry that is missing counts all its fields as missing.
5. **Judge the traps, the secrets and the questions** from the answer sheet.

A pack that is not there or cannot be read gives "no score" and an error, never 0%.

The report, in this order: void or valid; leaks, each with its place; the build score; the traps, handled or not; the questions asked, not asked, and not planned; the score by role (the answer sheet names the role that owns each kind, as the skill's team table does) and by kind; every wrong field with page, right value and built value; the notes of `pack:check` on the built packs; model tokens by role, from `usage:report` when it gets the records.

**`results.md`** gets one row a run: date, skill commit, book stamp, models, leaks, build score, traps handled, tokens. Rows with different book stamps are not comparable, and the file says so.

### TB5: the first run

- One run with today's skill, scored, with its row in `results.md`. The loop does not try to raise the score: a low score is a valid end.
- The result says "one run". Two runs of the same skill can differ, and we do not know by how much. No change to the skill may be called better or worse on this number until a second run of the same skill has shown the spread.
- The run's cost goes to Francis with the score. He then decides about the second run and about how often to run it (Further Notes, question 2).
- The faults that the run shows are listed for stages 2 to 4. They are not fixed here, except a fault in the book, the key or the score itself. After such a fix the same built packs are scored again; there is no new run.

### TB6: measuring the reviewer

- **The planted faults** are a list of small changes to the right packs, in data form. A script applies them. So they follow each change of the right packs.
- 12 faults, chosen so that no script finds them today. The faulty packs pass `pack:check`, `check_adventure.py`, the text check and the scorecard as the clean ones do. The candidates (a fault that a script does find is replaced): a trap's `row` on a wrong row that no other trap has; a secret in a picture's title; the GM's map marked as one that players can be shown; an open way to the hidden room; the players' map kept with its secret passage; a danger box without its creature's true count; an item that a person `holds` given to another person; a trap's chance that differs from the book; an encounter chance that differs from the book; a way's time given to the wrong way of exploring; a person placed in the wrong room; a hook's "may suit" line inside its text.
- A test runs the scripted checks on each fault alone. When a later check finds one (stage 4 will do this), the test fails and says to move that fault out of the reviewer's list and put another in.
- The book's printed units (the scorecard's first step, which needs PyMuPDF) are kept with the key. So the scorecard's later steps run in a test with no package.
- `prepare --review` makes a folder with the packs, the book, the pictures, the id plan, a finished scorecard with its triage file, and the skill, documents and checker of TB3. The reviewer cannot tell from the folder which packs it has. Two sessions run: one on the faulty packs, one on the clean ones.
- The folder does not hold the app's code. So the reviewer's step "does the app read this field" and the seeded characters are skipped and said, and no planted fault needs them.
- **One change to the skill:** `roles/reviewer.md` asks for a last section, one line a finding: page, entry, field, what is wrong. The Pack Creator needs the same lines to send findings to the roles.
- `score --review` counts a fault as found when a line names its entry and its field, or its entry and its page with the same field group. Lines it cannot place are listed for a person. On the clean packs each line is a false finding, or a fault of the key: a person decides which, and a true one is fixed in the key.
- The result is the share found, and the count of false findings, in `results.md`. Like the build score, it says "one run".

### TB7: the documents

- `docs/testing.md`: the command, what the score means and what it does not mean.
- The skill's `SKILL.md` gets no step: a pack job does not run the trial.
- `docs/testing.md` also gets one rule: a ticket that adds a field to the pack format adds its case to the test book and the key, or says why not. `docs/07-content-packs.md` links to it from its head. Stage 3 makes this rule complete.
- `docs/09-new/`: the decisions of the build.

### What can be built at once

TB1 is first. TB2 needs TB1. TB3 and TB4 can be built together, beside TB2, on a small invented pair of packs in their own tests. TB2's answer sheet (#1937) waits for TB3 and TB4. TB5 and TB6 need TB1 to TB4. TB7 is last. All of it is cloud work, and nothing needs the PC.

## Testing Decisions

A good test here gives the command two packs and reads its report. It does not test how the entries were matched inside. No test starts an AI, opens the network or costs anything. A run (TB5, TB6) is a measurement and never a part of `npm run check` or GitHub's checks.

**The seam: the trial command** (`npm run pack:trial`), on files in a folder. One seam for the whole loop, the same kind as `pack:check` and `pack:diff` have. Francis chose it on a card ("The score command only", 23 December 2026): no check runs the AI.

Each test's purpose, first as a plain sentence:

1. The right packs, scored against themselves, give 100%, every trap handled and no leak.
2. The right packs with every id renamed, and all links with them, still give 100%.
3. One changed number gives exactly one wrong field, with its page and both values.
4. One entry taken out gives its fields as missing, and nothing else changes but the links to it.
5. One invented entry added gives extra fields, so that a skill cannot gain by adding things.
6. A field with two right answers passes with each of them and fails with a third.
7. A secret written in a field that players read gives a leak, once for each path on the list, also when the build score stays above 99%.
8. For each trap, a pack that falls into it shows that trap as not handled, and no other.
9. A missing or broken pack gives an error and no score.
10. The prepared folder holds no file and no secret line of the key.
11. In the prepared folder, `pack:check` gives the same report on a fixture as in the checkout.
12. The right packs pass `pack:check` alone and as a stack, `check_adventure.py`, the text check and the scorecard's gate on the stored units; each note is on the list of reasons.
13. The PDF was made from the source as it is now.
14. Each planted fault changes the packs, and no scripted check finds it.
15. A run whose records show the key being opened is void.

**What tests cannot run in the normal check.** The Python tools that need PyMuPDF (the page map, the boxes, the scorecard's first step, the map reader) run on the book by hand in TB2, once, and their results go in the ticket's status. The Python tests stay on the standard library (`docs/testing.md`).

**Prior art:** `scripts/pack-diff.test.mjs` and its fixtures (two builds compared); `scripts/pack-creation-fixture.test.mjs` (an invented pack against the checker); the skill's `scripts/tests/test_scorecard.py`; `scripts/usage-report.test.mjs` (records read from a folder).

## Out of Scope

- Making the skill better. This loop measures.
- The book survey, the gap mark and the gap counts (stage 1b); the one list of fields (stage 2); upgrade steps (stage 3); the review page and new checks (stage 4); the public kit (stage 6).
- Any real pack, any real book, any private folder.
- Classes, kindreds, patrons, spells, towns, shops, hexes and generators in the test book.
- A scanned book with no text layer.
- An import into the app and pictures of its screens (fault 14).
- A run on a schedule or on GitHub.
- Repairing the links from the skill to our own documents. `prepare` only lists them.

## Further Notes

**Questions for Francis, one at a time**

| # | Question | Blocks | Recommendation |
|---|---|---|---|
| 1 | May the cloud session that does the run install PyMuPDF? It is a free tool that reads PDFs. It is installed on that temporary machine only | Nothing on the cloud machines: answered. A run on the PC needs its own yes, if the tool is not there | **Yes**, for this loop's cloud threads (Francis, card, 2026-12-23) |
| 2 | How often may the trial run? | Nothing: asked with the first run's cost | Once before and once after each change to the skill, if the cost allows. Each new case in the book also needs a new first run, because results with another book stamp are not compared |
| 3 | May stage 1 end while the skill still leans on our own documents? The plan says that each stage meets the whole standard below | The end of TB5 | Yes: stage 1 ends with the list of what it leans on, and the repair is a ticket after the first run |

**The standard "publishable" (the plan), as far as this loop meets it**

| Rule | Here |
|---|---|
| No real name, no book text | Met: all invented. The scan reads names only; the numbers and tables are invented by the writer and read by the reviewer |
| No step needs Francis's PC | Met for the trial, not for the skill. The skill still names a private runbook; `prepare` lists it |
| Runs from a clean folder | Tried by TB5; what is missing is listed |
| A step can be followed without our history | Not met yet; the list of links shows the size of it |
| The rights question before release | Open, Francis. One fact for that day: PyMuPDF's licence is AGPL or paid, so the kit should let each user install it and not contain it |

**What is fragile**
- The skill's authors and the book's authors are the same. The book holds the faults we know. The survey of real books (stage 1b) is the other half.
- The key can be wrong. The first run and the reviewer's run on the clean packs will find some of its faults, and each correction changes the score. Results with different book stamps are not compared.
- The key is in a public repository. A later model could have seen it. If a score rises with no change to the skill, change the names and the numbers in the book.
- The book is printed by a browser. A real book's PDF can be worse: joined letters, scanned pages, odd columns.

**Departures from the plan:** two right packs in place of one; `prepare` and `score` in place of one command that also starts the AI; 7 rows, filed as 13 tickets, in place of "about 6 tickets"; stage 1 ends without the whole "publishable" standard (question 3); TB7's rule on format tickets is stage 3's, begun early.
