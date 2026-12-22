# Intent: the pack creation skill (loop 7c)

Author: Francis · Date: 2026-12-01 · Status: done (pull request 500); accepted, ruled at sitting A 2026-12-03

## Problem
Packs are built from books by an agent session with the converter skill (`skills/content-pack-converter`). When the agent meets information it doesn't know how to process, it guesses. A wrong guess costs a rebuild, and the rebuild is found late.

## Outcome
When the skill is unsure how to process a piece of information, it asks the human for guidance. It still offers its suggestions, so the human picks or corrects instead of starting from nothing.

When creating a pack, a human can optionally add a document audit: their own guidance on the source material's content. An audit is preferred. The skill offers guidance on how to audit well.

One output is a consolidation and refinement of the existing pack creation rules, procedures and guidelines: one home for each rule, nothing stale, nothing said twice.

## Touches
The existing pack creation rules, procedures and guidelines (the consolidation's input):
- **Skills:** `skills/CLAUDE.md`; `skills/content-pack-converter/` (SKILL.md, PLAYBOOK.md, the adventure schema, its checker scripts); `skills/pack-reader`, `pack-mechanics`, `pack-places`, `pack-images`, `pack-reviewer`.
- **Format and IP:** `docs/07-content-packs.md`; `docs/11-modelling-gaps.md`; the `[packs]` and `[ip]` lines of `docs/09-decisions-log.md`; `docs/testing/ip-invented-figures.md`.
- **Review and checking:** `docs/plans/pack-review-method.md`; `.claude/agents/pack-reviewer.md` and `pack-tools.md`; `npm run pack:check` (`scripts/check-pack.mjs`, `scripts/pack-*.mjs`) and `pack:diff`.
- **Rulings:** the pack rulings in `docs/design/rulings/` (loop 7 and 7b, the December pack formats and rework, the earlier M5b pack reviews).
- **Private:** the notes repository's pack notes and runbook, and the Pack Creator's notes on the PC (inventoried by the Pack Creator, since only it can read them).

Then: the pack format (07) where a question shows a gap; the rebuilds that follow (loop 8 the setting, 9 the zine, 10 the adventure).

## Constraints
- Hard rule 2: no game IP in the repo; examples invented.
- Order: loop 7c starts only after the complete retros of loops 7 and 7b, the architecture pass and the code audit.
- Before the design sitting: a project review of the pack rules (the `project-review` agent, reports only) lists every rule in the places above, marks duplicates, contradictions, stale lines and gaps, and proposes one home for each. It may run beside the code reviews, after the weekly reset.

## Added 2026-12-02: the rebuilt packs sit beside the old ones
- The packs the skill builds after loop 7c are told apart from the existing packs, so the existing campaign and its packs stay as they are, and a new campaign on the new packs can be compared with it. Both on the live app.
- Think long-term: the old packs are in effect deprecated, and the new packs will not always be "new". Mark which packs are the better, up-to-date ones in the least obtrusive way possible.
- The existing campaign is retired once everything has moved to the new campaign. Neither campaign has started past character creation, so nothing is carried from one to the other.

## Out of scope
The packs themselves (they stay private, built by the Pack Creator).

## Open questions
- How the skill asks: ruled 2026-12-03 (7c-3 A): a doubt that changes a shape, an id or many entries is asked at once; a reading doubt is built with the suggestion and asked in a batch at the section's end; every question carries the skill's suggestion.
- The document audit: ruled 2026-12-03 (7c-5 A, 7c-6 A): notes per section using 07's closed lists; read before the build and beside each section; with no audit, the skill's survey in the audit's template, corrected by the human.

## Links (filled in later)
Ruling: `docs/design/rulings/loop7c-pack-creation-skill-2026-12-03.md` · Spec: `docs/specs/pack-creation-skill.md` · Pull request: — · Status report: —
