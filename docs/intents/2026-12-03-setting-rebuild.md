# Intent: the setting rebuilt with the pack creation skill (loop 8)

Author: Francis · Date: 2026-12-03 · Status: accepted (drafted by the driver, corrected by Francis)

## Problem
The setting pack (classic-advanced) was built before the format could carry a whole setting, and by an agent that guessed where it was unsure. Its hidden and cursed items have ids that tell their secret, its monsters carry no kinds, and its parts are not grouped as the books group them. Loop 7b made the format able to carry a setting; loop 7c made a skill that asks instead of guessing. Neither has been proven on a real book.

## Outcome
A new setting pack, built from the books with the pack creation skill alone, imported beside the old one under a new pack id. A GM who starts a new campaign on it sees the setting's parts as the books group them: core rules always on, rule options to pick from, optional rules to switch, the GM toolkit on by default. Nothing in it needed a fix by hand.

The rebuild measures the skill: its hand-over counts the doubts it asked, the guesses it made and the guesses I overturned. What the skill lacked becomes a fix in the skill, in this loop's retro.

## Touches
- **The pack itself** (private, never in the repository): built by the Pack Creator from the books, the skill's survey as I correct it, and my answers file.
- **What the pack must carry, as already ruled:**
  - every hidden or cursed item under a neutral id (`<category>-<nn>`), its old id in `replaces` (lb-10);
  - every stat block's `kinds` from 07's closed list of 22 words (A-3);
  - the setting's parts, groups, follow-up choices and toolkit as 07 describes them (7b);
  - the book's exact words, except the fields 07's "whose words" table names as the app's or the pack's own (7c-8).
- **The skill** (`.claude/skills/pack-creation/`): two steps added before the build (⚑ 2 and ⚑ 3); otherwise only where the rebuild shows it lacking, through the retro.
- **The pins pack** between the fae woodland setting and this one, rebuilt against the new setting id (⚑ 2).
- **The format (07), the checker, the importer:** only through a ⚑ when the rebuild finds a gap; no format change is planned.

## Constraints
- **The skill alone** (7c-12 b): the rebuild follows the skill, not old notes or habits. A step the skill does not say is a doubt, asked.
- **A new pack id** (7c-7 B): the rebuilt setting sits beside the old one in the same account. The old campaign and its packs stay as they are until it is retired. Entry ids inside the pack are kept and renamed through `replaces`.
- **Packs that need each other move together** (7c-7 B): the pins pack moves with the setting. The zine (loop 9) and the adventure (loop 10) follow later and will point at the new setting's id.
- **The survey first:** the skill writes its survey in the audit's template, and I correct it before the build starts (7c-6 A; ⚑ 1 answered: survey).
- **Order:** loop 8 starts after the pack creation skill is merged to `main` (spec pack-creation-skill, sitting C).
- **Building does not wait for the app.** Importing it into the live app for the new campaign waits for the GM's setting switches (#459, setting-switches) to be on `main`.
- **No game IP in the repository** (hard rule 2): the repository holds only aliases, invented examples and neutral words.

## Out of scope
- The zine and the adventure rebuilds (loops 9 and 10).
- Moving anything from the old campaign to the new one (neither has gone past character creation).
- Making the app play rules it cannot play yet (the 7b roadmap list). The rules themselves are still captured: the pack carries them in the book's words, and each gets a row in 11 and a place on the roadmap.
- Any new screen (the GM's setting switches come from #459, setting-switches).

## Open questions
- ⚑ 1 · Audit or survey? **Answered 2026-12-03: survey.**
- ⚑ 2 · Conversion while the setting is built. **Answered 2026-12-03: A.** While it reads the setting, the skill writes the setting's conversion targets (how it expresses each rules area: ability scores, saves, armour, XP, money, encumbrance, monster stat lines) into the answers file's conversion section, and the pins pack between the fae woodland setting and this one is rebuilt against the new setting id. Real conversion stays its own loop after loop 10 (7c-1b B), starting from those targets.
- ⚑ 3 · The old pack's fixes. **Answered 2026-12-03: A.** The skill gains a step, "compare with the earlier build": when a pack replaces an older pack of the same book, the skill compares them entry by entry (entry ids are kept; neutral renames match through `replaces`) and reads the old pack's change list; each difference is a doubt with the skill's suggestion, counted in the hand-over. Added to the skill's procedure (#493) before that ticket starts.

Francis, 3 Dec 2026, on the draft and its answers: "yes to the loop 8 intent".

## Links (filled in later)
Ruling: docs/design/rulings/loop8-setting-rebuild-sitting-a.md · Spec: — · Pull request: — · Status report: —
