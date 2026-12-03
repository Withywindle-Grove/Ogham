# Intent: the pack checker's findings as one shape

Author: architecture pass 2 (loop step 7), from Francis's rulings · Date: 2026-12-02 · Status: accepted (arch2-1, arch2-2, arch2-9, Francis: "yes")

## Problem
The pack checker's rules return bare strings; a finding's level is whichever heading the script prints it under. The exit code joins four sources and runs one rule twice. "Alone or together" is decided by matching printed words. 35 test files run the script 49 times and test printed text. Four small helpers are declared again in 30 `scripts/pack-*.mjs` files.

## Outcome
One finding shape (level, rule, pack, entry, words) and one module that checks packs and returns findings. The script only prints them and sets the exit code. Tests run in-process. Accepted notes match by rule, not by printed words.

**The checker prints exactly today's words (arch2-9).** A snapshot of every message is taken first and stays unchanged. Nothing a player or GM sees changes.

## Touches
- `scripts/check-pack.mjs`, the `scripts/pack-*.mjs` files, `src/modules/library/packFile.ts`.
- The tests that run the script (35 files).
- `checker-accepts.json` and the Pack Creator: unaffected (arch2-9).

## Constraints
- Build order (arch2-2): after the spec `setting-format` is on `main`.
- Mockup: none: data and logic only.
- The first ticket is the snapshot of every message; no later ticket edits it.
- Hard rule 2: invented examples only in tests.

## Out of scope
- Any wording change: a separate ruling.
- New rules for the checker.

## Open questions
- none: arch2-9 is ruled.

## Links (filled in later)
Ruling: `docs/design/rulings/arch-pass-2-2026-12-02.md` (arch2-1, arch2-2, arch2-5, arch2-9) · Plan: — · Pull request: — · Status report: —
