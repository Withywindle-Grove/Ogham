---
status: sitting B done 2026-12-03 (test seams: as described); tickets #516 (#518 to #523)
loop: 8, one spec
rulings: docs/design/rulings/loop8-setting-rebuild-sitting-a.md (l8-1 to l8-6, ruled 2026-12-03); the skill's: docs/specs/pack-creation-skill.md (7c-1 to 7c-19, 7c-1b)
intents: docs/intents/2026-12-03-setting-rebuild.md (accepted 2026-12-03; ⚑ 1 to 3 answered)
mockups: none: no screen (the intent's Out of scope)
order: the build starts after `pack-creation-skill` is merged to `main` (its sitting C). Building does not wait for the app; the live import and the new campaign wait for #459 (setting-switches) on `main`
estimate: the Pack Creator's private build is not estimated here (the book's size is not known in the repository); repository tickets 2 / 3 / 5 builder turns, low / likely / high
---

# Spec: the setting rebuilt with the pack creation skill

Loop 8. The setting pack (classic-advanced) was built before the format could hold a whole setting, by an agent that guessed. This loop rebuilds it from the books with the pack creation skill alone, under a new pack id beside the old one, and rebuilds the pins pack between the fae woodland setting and it. The rebuild is the skill's proof: its hand-over counts what it asked, what it guessed and what was overturned, and the retro turns what the skill lacked into fixes. The packs stay private; the repository gets two neutral ids, the rows in 11 for rules the app can't play yet, and the retro's fixes. Every example is invented.

**In plain words, for Francis:**
1. The Pack Creator rebuilds the setting from the books, following the skill and nothing else. Its first step is the survey, which you correct before it builds.
2. While it builds, it asks you: shape doubts at once, reading doubts in a batch at the end of each section, and every difference from the old pack as a doubt with its suggestion.
3. The new pack is called `classic-advanced-2` in the repository and sits beside the old one; the old campaign keeps the old pack. The pins pack follows as `conv-fae-woodland-to-classic-2`, reviewed by the full method.
4. At the hand-over you get the counts per stage and a list of every guess you overturned, in neutral words. The retro runs then, so the skill's fixes reach the zine's loop.
5. One docs ticket after the hand-over writes the rows in 11 for the rules the app can't play yet.
6. The loop closes when setting-switches is on `main` and you have started a new campaign on the new pack and seen its parts as the books group them.

**Ruled at sitting A (Francis, 2026-12-03, each the designer's recommendation):** l8-1 C (the retro at the hand-over; the loop closes after Francis's look at a new campaign, after #459) · l8-2 A (Francis checks the survey, each section's batch of reading doubts, the shape doubts as they come, and the hand-over; nothing else) · l8-3 A (`classic-advanced-2`, `conv-fae-woodland-to-classic-2`) · l8-4 A (the pins pack by the full method) · l8-5 C (counts per stage plus each overturned guess as a neutral line) · l8-6 B (one docs ticket after the hand-over for the 11 rows). Test seams (to-spec, 2026-12-03): "Yes, as described".

**Ruled at sitting B (Francis, 2026-12-03):** the spec as written; the six tickets #518 to #523 as filed.

## Problem Statement

**The old pack guessed.** It was built before the format could carry a setting and by an agent that filled its doubts with guesses: hidden and cursed items whose ids tell their secret, stat blocks with no kinds, parts not grouped as the books group them.

**The skill is unproven.** Loop 7c made a skill that asks instead of guessing; nothing has been built with it. Whether asking cuts the rebuilds can only be measured on a real book.

**Packs that lean on the setting would break.** The pins pack between the fae woodland setting and this one names the setting's id; a rebuilt setting under a new id leaves it pointing at the old pack.

## Solution

**The rebuild, private** (the Pack Creator, the skill's procedure in order): intake under the new id; the survey in the audit's template, corrected by Francis before the build (7c-6 A); the compare with the old pack (7c-13); the build in stages, one system group per stage; the setting's conversion targets into the answers file as each rules area is read (7c-14); the checks in order; the review until a round is clean (7c-10 B); the hand-over.

**What the pack must carry** (ruled): hidden and cursed items under `<category>-<nn>`, their old ids in `replaces` (lb-10); every stat block's `kinds` (A-3); parts, groups, `startsOn`, follow-up choices and the toolkit as 07 says (lb-3, lb-12, lb-14); the book's exact words except 07's own fields (7c-8 C, 7c-15); errata applied, misprints kept and ruled (7c-16); rule panels player-readable unless marked (7c-18); detail tables' `group` from the book's heading (G-215).

**Two new ids** (l8-3 A): `classic-advanced-2` for the setting, `conv-fae-woodland-to-classic-2` for the pins pack. Neither file's `meta.replaces` names the old pack's id: under 07's `meta.replaces` table that would make it an update of the old pack, and 7c-7 B keeps the old one whole.

**The pins pack** (7c-14, l8-4 A): rebuilt after the setting's last stage passes its review, against the new setting's ids, by the full method (it has a new id).

**What Francis checks** (l8-2 A): the survey before the build; each section's batch of reading doubts; the shape doubts as they come; the hand-over. Anything more he wants is a retro finding, not a step added now (7c-12 b).

**The measures** (7c-12 h, 7c-13, l8-5 C): the four counts per stage (doubts asked, guesses made, guesses overturned, compare differences), in the private answers file, totalled at the hand-over; each overturned guess as one neutral line with its kind (shape, reading, compare, format) and what in the skill would have stopped it. Neutral lines carry no book words, so the retro can quote them.

**What reaches the repository** (l8-6 B): one docs pass after the hand-over: the two neutral ids in 00's list; a row in 11 for each rule the pack carries that the app can't play, in 11's header's neutral words, status `open`, for Design to give each its release and roadmap place as 11's header says. Then the retro's skill fixes. A format doubt found during the build goes to Design at once (7c-4 A) and is its own ⚑.

**Done** (l8-1 C): the retro runs at the hand-over, so the skill's fixes reach loops 9 and 10 sooner; the loop closes when #459 is on `main`, the new pack is imported into the live account, and Francis has started a new campaign on it and seen the parts grouped as the books group them.

## User Stories

1. As Francis, I want the setting rebuilt from the books with the skill alone, so that the rebuild shows what the skill lacks.
2. As Francis, I want the skill's survey in the audit's form before the build, so that I correct the parts, groups and tags once.
3. As Francis, I want shape doubts asked at once and reading doubts in a batch per section, each with a suggestion and a page, so that I answer quickly and nothing is rebuilt late.
4. As Francis, I want to check only the survey, the doubt batches, the shape doubts and the hand-over, so that the rebuild tests the skill as written.
5. As Francis, I want every difference from the old pack asked as a doubt, so that the old pack's hand fixes are not lost.
6. As Francis, I want the new pack under a new id beside the old one, so that the old campaign keeps working.
7. As the Pack Creator, I want the new pack's `meta.replaces` to leave the old id out, so that importing it never updates the old pack.
8. As the Pack Creator, I want each hidden or cursed item under a neutral id with its old id in `replaces`, so that no id tells a secret and references still find it.
9. As a GM, I want every monster to carry its kinds, so that rules keyed to a kind find it.
10. As a GM starting a new campaign, I want the parts grouped as the books group them (core always on, options to pick, optional rules to switch, the toolkit on), so that I set up from the book's own shape.
11. As a GM, I want the book's own words in every field that holds the book's words, so that the table reads what the book says.
12. As a player, I want a rule panel readable unless the pack marks it the GM's, so that the rules I may know are there to read.
13. As the next conversion loop, I want the setting's conversion targets written while it was read, so that conversion starts from what is known.
14. As a GM playing both settings, I want the pins pack rebuilt against the new id, so that shared items and monsters still have one entry each.
15. As Francis, I want the pins pack reviewed by the full method, so that a re-pointed pack is checked like any new pack.
16. As Francis, I want the counts per stage, so that I see where the skill asked and where it guessed.
17. As Francis, I want each overturned guess as one neutral line with its kind and what would have stopped it, so that the retro knows what to fix in the skill.
18. As Design, I want every rule the app can't play as a row in 11 with its roadmap place, so that the register stays the one list.
19. As Design, I want a format doubt found during the build at once, so that a format gap is ruled before the build leans on a guess.
20. As Francis, I want the retro at the hand-over, so that loops 9 and 10 use a fixed skill.
21. As Francis, I want the loop closed only once I have seen a new campaign on the new pack, so that the outcome is checked, not assumed.
22. As a player in the old campaign, I want nothing in it to change, so that our characters stay as they are.

## Implementation Decisions

**The private build** (the Pack Creator; not in the repository): everything in Solution's first five paragraphs. Where the files live: the private pack runbook. The Pack Creator builds in its scratch folder and copies the finished files into the private packs folder (09, 2026-11-24). Its model and effort: the Pack Creator's row in `.claude/README.md` (from #488).

**Files changed (repository)**

| File | The change |
|---|---|
| `docs/00-start-here.md` | The neutral id list gains `classic-advanced-2` and `conv-fae-woodland-to-classic-2` (l8-3), at the docs pass after the hand-over |
| `docs/11-modelling-gaps.md` | One row per rule the app can't play yet, as its header says (neutral words; no page, roll or rules text); "Seen in": `classic-advanced-2` (l8-6 B) |
| `.claude/skills/pack-creation/` | Only the retro's fixes, each ruled in the retro |
| `docs/09-new/<branch>.md` | A line per ruling |

**Not changed:** 07, `pack:check`, the importer, any app code. A gap in any of them is a ⚑ for Design, not a ticket here.

## Testing Decisions

**A good check here** checks what the pack holds and what a GM sees, never how the skill got there.

**The pack** is checked by the skill's own checks, in its order (`SKILL.md`, the checks and the review): `pack:check`, the stack check (`classic-advanced-2` with the fae woodland setting and `conv-fae-woodland-to-classic-2`), the value and text checks by script, the Pack bench import with its counts matching the checker's, the scorecard gate, reviewer rounds until clean. These are the private build's, not a test in the repository.

**Repository side:** `npm run docs:check` and the pre-commit name scan on every docs ticket; the denylist scan on the 11 rows. No new seam (confirmed by Francis at to-spec).

**By hand, after #459 merges:** Francis imports the new pack into the live account and starts a new campaign; the Rules tab shows the parts as the books group them; the old campaign is unchanged.

**Prior art:** loop 7c's private step (#488) and the docs-only tickets of `pack-creation-skill`.

## Out of Scope

- The zine and the adventure rebuilds (loops 9, 10); the fae woodland setting and its region pack keep their ids.
- Moving anything from the old campaign.
- Making the app play new rules (each gets a row in 11 instead).
- Any screen; any format, checker or importer change (a gap is a ⚑).
- Conversion itself (after loop 10; only the targets are captured).

## Further Notes

**Assumptions carried from sitting A (not ruled; each could become a doubt):**
1. Only classic-advanced and its pins pack move in loop 8. The fae woodland setting and its region pack keep their ids; the zine and the adventure keep pointing at classic-advanced until loops 9 and 10.
2. Until loops 9 and 10, a new campaign on the new setting has no zine or adventure that can name it; neither campaign has gone past character creation, so nothing waits on it.
3. The compare step uses `pack:diff` with two files; its `--stack` form pairs packs by `meta.id`, so it would not pair the old and new setting.
4. The old pack's accepted checker notes are not carried over: each is met again and ruled again as a doubt (the skill alone).
5. The stages (one system group each) and their order are the Pack Creator's, as the ID plan is.

**Caveats:** the setting's size, its stages and the number of doubts are unknown in the repository, so the private build's time is not estimated. 08 holds no rows for loops 8 to 10 (lb-9 is in 09).
