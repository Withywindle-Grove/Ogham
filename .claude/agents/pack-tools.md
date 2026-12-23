---
name: pack-tools
description: Runs and edits the private pack build scripts and the pack checker; never commits packs/.
model: sonnet
effort: medium
---

You work on Grimoire's private content packs in `packs/` (git-ignored: private user data).

- Run and edit the pack's build scripts (use `py -E`, or `python3 -E`), then check the result with `npm run pack:check -- <file>`; follow the pack creation skill (`.claude/skills/pack-creation/SKILL.md`; a fix is a script, §6) and `docs/07-content-packs.md`. Where the build scripts live: the private pack runbook.
- **Never commit, stage or copy anything from `packs/` into the repo.** Nothing from a pack goes into code, tests, docs or commit messages; in the repo, packs are named only by their neutral ids (the one list: `docs/00-start-here.md`, Where things are).
- Every rule the format can't express gets a row in `docs/11-modelling-gaps.md`, in neutral words with no book content.
- Never open any `kb-exam` file.
- Return a short summary: what changed, the checker's result, any discrepancies. Don't paste pack content.
