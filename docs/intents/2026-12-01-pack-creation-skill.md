# Intent: the pack creation skill (loop 7c)

Author: Francis · Date: 2026-12-01 · Status: draft

## Problem
Packs are built from books by an agent session with the converter skill (`skills/content-pack-converter`). When the agent meets information it doesn't know how to process, it guesses. A wrong guess costs a rebuild, and the rebuild is found late.

## Outcome
When the skill is unsure how to process a piece of information, it asks the human for guidance. It still offers its suggestions, so the human picks or corrects instead of starting from nothing.

When creating a pack, a human can optionally add a document audit: their own guidance on the source material's content. An audit is preferred. The skill offers guidance on how to audit well.

## Touches
`skills/content-pack-converter` (SKILL.md, PLAYBOOK); the pack format (07) only where a question shows a gap; the rebuilds that follow (loop 8 the setting, 9 the zine, 10 the adventure).

## Constraints
- Hard rule 2: no game IP in the repo; examples invented.
- Order: loop 7c starts only after the complete retros of loops 7 and 7b, the architecture pass and the code audit.

## Out of scope
The packs themselves (they stay private, built by the Pack Creator).

## Open questions
- ⚑ How the skill asks: one question at a time as it goes, or a batch at the end of each section?
- ⚑ The document audit: what shape it takes (a free text, a checklist, notes per section), and when the skill reads it (before the build, or beside each section).

## Links (filled in later)
Ruling: — · Plan: — · Pull request: — · Status report: —
