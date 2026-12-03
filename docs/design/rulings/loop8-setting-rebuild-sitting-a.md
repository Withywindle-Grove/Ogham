---
status: pending
milestone: Loop 8, sitting A (intent `docs/intents/2026-12-03-setting-rebuild.md`): the setting rebuilt with the pack creation skill. Ruled at sitting A, 2026-12-03
absorbed-into: nothing yet. After the sitting: a `docs/09-new/` line per ruling; the spec `docs/specs/setting-rebuild.md` (from `/to-spec`)
supersedes: none
---

# Loop 8: the setting rebuilt with the pack creation skill (sitting A)

**Ruled at sitting A, 2026-12-03.** The questions below are kept as drafted; the answers are in the Ruled table.

Prepared by the designer as a studio worker from the driver's brief, 3 Dec ("draft loop 8's rulings and tickets while the skill is in review"). Read on `main` at the branch point of `design-8-sitting-a`, and the pack creation skill as built on the integration branch `pack-creation-skill` (its tip on 3 Dec: #495), not yet on `main`. The packs, the private runbook and the notes repository were not read.

**Mockup:** none: loop 8 adds no screen (the intent's Out of scope). No question below needs one.

## What loop 8 delivers (from the intent, fixed)

1. A new setting pack, built from the books with the pack creation skill alone, under a **new pack id**, beside the old classic-advanced pack in the same account.
2. The **pins pack** between the fae woodland setting and the new one (today conv-fae-woodland-to-classic), rebuilt against the new setting's id, under a new id of its own.
3. The hand-over's **counts**: doubts asked, entries built on a suggestion, guesses overturned, and the differences the compare with the old pack raised.
4. The setting's **conversion targets** in the pack's private answers file (nothing converted).
5. In the repository, only: the two new aliases, a row in 11 for each rule the app can't play yet, and the retro's skill fixes. A format gap only through a ⚑.

## Already ruled (not asked again)

| What | Source |
|---|---|
| The survey, not an audit: the skill writes its survey in the audit's template; Francis corrects it before the build | The intent's ⚑ 1 ("survey"); 7c-6 A |
| The setting's conversion targets go into the answers file while it is read; the pins pack is rebuilt against the new setting id in the same loop; real conversion stays after loop 10 | The intent's ⚑ 2 (A); 7c-14; 7c-1b B |
| "Compare with the earlier build": entry by entry, by id, renames through `replaces`; the old change list read; each difference a counted doubt | The intent's ⚑ 3 (A); 7c-13 |
| **Both steps are already in the skill as built** (`SKILL.md` §4 and §6, `answers.md`'s Conversion section, `roles/mechanics.md`): no loop 8 ticket for them | Checked on the integration branch, 3 Dec |
| A new pack id beside the old pack; the old pack's name untouched; entry ids kept, renamed through `replaces`; packs that need each other move together | 7c-7 B |
| The rebuild follows the skill alone; a step the skill doesn't say is a doubt, asked; what it lacked is a retro fix | 7c-12 b |
| Every hidden or cursed item under a neutral id `<category>-<nn>`, its old id in `replaces` | lb-10 |
| Every stat block's `kinds` from 07's closed list | A-3 |
| The book's exact words, except the fields 07's "Whose words each field holds" table names | 7c-8 C |
| A field with no owner: the book's words where printed, else a short line of the pack's own; errata applied, a misprint kept with a note and ruled by Francis; a rule panel player-readable unless `"gmOnly": true` (the app doesn't open it to players yet, G-247); a real person's name only in `meta.author`, `meta.credits`, `provenance` | 7c-15, 7c-16, 7c-18, 7c-19 (`491-flags-2026-12-03.md`) |
| A table's `group` is the book's heading over it; none where the book prints none | G-215 |
| Parts, groups, `startsOn`, core and toolkit as two parts of one group | lb-3, lb-12, lb-14 (07, "Supplements: parts, groups and pick lists") |
| Doubts: a shape doubt stops its part; a reading doubt is built on a suggestion and batched; a format doubt goes to Design first | 7c-3 A, 7c-4 A |
| The review: scorecard gate, then reviewer rounds until one is clean | 7c-10 B, 7c-11 A |
| Loop 8 starts after the skill is merged to `main`; building does not wait for the app; importing into the live app waits for #459 (setting-switches) on `main` | The intent, Constraints |
| Out: the zine and adventure rebuilds (loops 9, 10); moving anything from the old campaign; making the app play new rules; any screen | The intent, Out of scope |

**Follows from 7c-7 B (not a new ruling):** the new pack's `meta.replaces` must **not** list classic-advanced. 07's `meta.replaces` table makes such a file an update of the old pack, which would change the old campaign. The new pins pack likewise does not replace the old one.

## Questions for the sitting

One at a time. Each has the designer's lean (★) and one line why.

| # | Question | A | B | C | Lean, why |
|---|---|---|---|---|---|
| ⚑ l8-1 | **When is loop 8 done?** The intent's outcome needs a new campaign, which waits for #459 | Done at the pack's hand-over (checks clean, review clean, counts given); the live import and new campaign are a later step, outside the loop | Not done until #459 is on `main` and you have seen a new campaign on the new pack; the retro waits too | Split: the retro runs at the hand-over (skill fixes don't wait); the loop closes when you have seen a new campaign on it after #459 | ★ C: the skill's fixes reach loops 9 and 10 sooner, and the intent's outcome is still checked by you, not assumed |
| ⚑ l8-2 | **What do you check, and when?** | The survey before the build; each section's batch of reading doubts; the shape doubts as they come; the hand-over. Nothing else (the skill as written) | A, plus a look at each stage on the Pack bench | A, plus a sign-off of the parts and groups list before the first stage | ★ A: 7c-12 b says the skill alone; your survey correction already fixes the parts and groups; anything more is a retro finding, not a step we add now |
| ⚑ l8-3 | **The two new ids** (the repository's aliases; `meta.id` is the alias) | `classic-advanced-2` and `conv-fae-woodland-to-classic-2` | A year: `classic-advanced-2026` and `conv-fae-woodland-to-classic-2026` | Names you choose | ★ A: short, says "the second build", and every old alias stays valid as history. The old names are untouched (7c-7 B) |
| ⚑ l8-4 | **How deep is the pins pack's review?** The skill's §8 reads a pack with a new id as new (full method); its content is a re-point | Full method: checker, stack check, scorecard, reviewer rounds until clean | The update method: `pack:diff` against the old pins pack, the stack check, reviewer rounds on what changed | Ask it as a doubt when the Pack Creator gets there | ★ A: it is what the skill says (7c-12 b), and the pins pack is small, so the cost is low. B would be a skill change, made through the retro if A proves wasteful |
| ⚑ l8-5 | **How are the measures kept for the retro?** | The hand-over's four counts only | The counts per stage, in the private answers file, totalled at the hand-over | B, plus each overturned guess as one neutral line with its kind (shape, reading, compare, format) and what in the skill would have stopped it | ★ C: counts say how much, not what to fix; neutral lines carry no book words, so the retro can quote them |
| ⚑ l8-6 | **How do the 11 rows reach the repository?** The intent: every rule the app can't play gets a row and a place on the roadmap; the Pack Creator works in private | Design writes each row as the gap comes in | One docs ticket after the hand-over writes every row from the Pack Creator's neutral list, status open, and Design gives each its release and roadmap place (11's header); a format doubt still goes to Design at once (7c-4 A) | The Pack Creator commits the rows itself on a docs branch | ★ B: one pass, one name scan, one review; the build is not held for paperwork. A rule the app can't play is not a format doubt, so 7c-4 A is unchanged |

## Ruled (Francis, 2026-12-03)

| Id | Ruling | Francis's words |
|---|---|---|
| l8-1 | C: split. The retro runs at the hand-over; the loop closes when Francis has seen a new campaign on the new pack after #459 | "C: split (Recommended)" |
| l8-2 | A: the skill as written. He checks the survey, each section's batch of reading doubts, shape doubts as they come, and the hand-over; nothing else | "A: the skill as written (Recommended)" |
| l8-3 | A: the new ids are `classic-advanced-2` and `conv-fae-woodland-to-classic-2` | "A: -2 (Recommended)" |
| l8-4 | A: the pins pack gets the full method (checker, stack check, scorecard, reviewer rounds until clean) | "A: full method (Recommended)" |
| l8-5 | C: counts per stage in the answers file, totalled at the hand-over, plus one neutral line per overturned guess with its kind and what in the skill would have stopped it | "C: counts + lines (Recommended)" |
| l8-6 | B: one docs ticket after the hand-over writes every 11 row from the Pack Creator's neutral list; a format doubt still goes to Design at once | "B: one docs ticket (Recommended)" |

## Assumptions (not said by Francis; not ruled; carried to the spec)

1. Only classic-advanced and its pins pack move in loop 8. The fae woodland setting and its region pack keep their ids; the zine and the adventure keep pointing at classic-advanced until loops 9 and 10.
2. Until loops 9 and 10, a new campaign on the new setting has no zine or adventure that can name it; neither campaign has gone past character creation, so nothing waits on it.
3. The compare step uses `pack:diff` with two files (it compares any two builds); its `--stack` form pairs packs by `meta.id`, so it would not pair the old and new setting.
4. The old pack's `checker-accepts.json` notes are not carried over: each accepted note is met again and ruled again as a doubt (the skill alone).
5. The stages (one system group each) and their order are the Pack Creator's, as the ID plan is (`SKILL.md` §6).
6. Today's model and effort for the Pack Creator: the `.claude/README.md` row was not seen on the integration branch; #488 gave them to the driver.

## What I did not check

- The packs, the runbook, the notes repository and the old pack's change list (private).
- How many sections, stages or doubts the setting will raise; no estimate of the Pack Creator's time is made here.
- Whether the Pack bench on the test project already shows parts and groups as page 57 draws them (that is #459's screen).
- 08 holds no rows for loops 8 to 10; their order is lb-9's (09, 2026-11-30).

Docs to update (after the sitting): this file's status and a "Ruled" table; `docs/09-new/design-8-sitting-a.md` (one line per ruling); the intent's Links; `docs/00-start-here.md`'s alias list (l8-3) at the build; the spec, from `/to-spec`.

09 line (draft, for after the sitting): 2026-12-0x — [packs] Loop 8 sitting A (l8-1 to l8-6): <the rulings> — Francis, "<his words>"; <why>.
