---
status: pending
milestone: Loop 8 (the setting rebuilt with the pack creation skill), its intent's open questions ⚑ 2 and ⚑ 3, ruled 2026-12-03 by Francis (7c-13, 7c-14). Both add a step to loop 7c's skill, so they carry 7c ids
absorbed-into: `docs/09-new/7c-rulings-loop8-flags.md` (the 09 line); the spec `docs/specs/pack-creation-skill.md` (Solution, the `SKILL.md` and `answers.md` rows, #493's line). The skill itself waits for #493's build
supersedes: none. 7c-14 narrows 7c-1b (`loop7c-pack-creation-skill-2026-12-03.md`) by one capture step: real conversion is still its own loop after loop 10. 7c-13 adds a fourth count to 7c-12 (h)
---

# Loop 8's intent flags: two steps added to the pack creation skill (ruled 2026-12-03)

Written by the designer as a studio worker from the driver's brief, 3 Dec. The questions are ⚑ 2 and ⚑ 3 of loop 8's intent (`2026-12-03-setting-rebuild.md` under `docs/intents/`, a driver's draft on its own branch on 3 Dec, not yet on this one). The driver put the options to Francis; his words below are exact.

**Mockup:** none: no screen; a skill's procedure and docs.

## Ruled

Francis, 3 Dec 2026, about 17:35 UTC, through the driver: "2. A 3. A".

| Id | Question | Ruled | What holds | Options put |
|---|---|---|---|---|
| 7c-13 | Intent ⚑ 3: the old pack's fixes | A | The skill gains a step, **"compare with the earlier build"**. When a pack replaces an older pack of the same book, the skill compares the two entry by entry and reads the old pack's change list. Entries match by id (entry ids are kept, 7c-7); a neutral rename matches through `replaces` (lb-10). Each difference is a doubt carrying the skill's suggestion. The hand-over counts these differences beside the doubts, the guesses and the guesses overturned (7c-12 h) | A the step above; B leave it to loop 8's retro |
| 7c-14 | Intent ⚑ 2: conversion while the setting is built | A | While it reads a setting, the skill writes **that setting's conversion targets** into the answers file's conversion section: how the setting expresses each rules area (ability scores, saves, armour, XP, money, encumbrance, monster stat lines). And **the pins pack between two settings is rebuilt against a rebuilt setting's new pack id, in the same loop** as that setting (7c-7: packs that need each other move together). Nothing is converted: real conversion stays its own loop after loop 10 (7c-1b B stands), and starts from those targets | A the capture step and the pins pack's rebuild; B build real conversion now |

## What changes in the records

| Where | The change |
|---|---|
| The spec, Solution | "Counted" gains the fourth count; "Room for conversion" says the targets are captured; two new paragraphs, "Compare with the earlier build" and the pins pack's move under "Rebuilt packs" |
| The spec, Files created | `SKILL.md`'s row names both steps; `answers.md`'s row says the conversion section holds the targets |
| The spec, tickets | #493's line names both steps. #492 and #494 unchanged (see the first ⚑ below) |
| 7c-1b | Stands. The answers file's conversion section is no longer "unused until the conversion loop": it holds a setting's targets from that setting's build |

## Assumptions (not said by Francis; each could become a question)

1. A difference found by the compare step follows 7c-3 like any other doubt: one that changes a shape, an id or many entries stops that part and is asked at once; one entry's difference is asked in the section's batch.
2. The compare step runs after intake and before the build, so the old pack's fixes are known before an entry is built; the entry-by-entry compare can only finish as sections are built.
3. The step applies to any pack that replaces an older pack of the same book (settings, supplements, adventures), not to loop 8 alone.
4. The seven rules areas are the list to fill, not a closed list: a setting with another area that conversion would need gets a line for it.
5. The targets are written in neutral words in the private answers file (beside the pack); nothing of them enters the repository.

## Left open (⚑, for Francis or the driver; not decided here)

- ⚑ Which role owns each step. The spec puts both in the procedure (#493). Whether a role file (#494: the reader for the compare, mechanics for the targets) also carries its part is not said.
- ⚑ What "the old pack's change list" is when the old pack has none in `meta.changelog` (7c-9 added that field after the old packs were built): the private build notes, or nothing.
- ⚑ The spec's estimate (6 / 8 / 11 builder turns) was not changed; two more steps in `SKILL.md` may add to #493, and its "roughly 150 lines".

## What I did not check

- The old packs themselves, or how many differences a compare would raise (they are private).
- Whether the pins pack needs anything beyond its `requires` and pins re-pointed at the new id.
- The intent's own text beyond ⚑ 2 and ⚑ 3; its Links line is not filled in here (it is on another branch).

Docs to update: done in this commit: this file; `docs/specs/pack-creation-skill.md` (header, Solution, Files created, #493's line, Out of Scope); `docs/09-new/7c-rulings-loop8-flags.md`. The skill takes both steps at #493.

09 line: 2026-12-03 — [packs] The pack creation skill gains two steps (7c-13, 7c-14): "compare with the earlier build" when a pack replaces an older pack of the same book, each difference a counted doubt; and a setting's conversion targets captured into the answers file while it is read, the pins pack rebuilt against the new setting id in the same loop; real conversion stays after loop 10 — Francis, "2. A 3. A"; the old pack's fixes are not lost in a rebuild, and the later conversion loop starts from what the read already knew.
