# Intent: one set of scenarios for both databases

Author: architecture pass 3 (loop step 7), from Francis's rulings · Date: 2026-12-06 · Status: done (pull request 1534); accepted (arch3-1, Francis: "A")

## Problem
Every rule the real database enforces is written a second time, by hand, in the stand-in database (`src/testing/fakeDb.ts`, 6,676 lines). Screen tests and layout pictures run on the stand-in. Nothing proves the two agree, and "hidden means hidden" (hard rule 5) is among the copied rules. A screen test can be green on a rule the real database does not have. The campaign store loop (pa-5) adds one read function per screen to the database; each needs a twin in the stand-in.

## Outcome
Each rule's scenario is written once ("a player reads this item: these words, never that one") and runs against both databases. A scenario that passes on one and fails on the other is the alarm. The stand-in stays; it stops being trusted on its own word.

- Starts with the campaign store loop (pa-5): its new reads are shared scenarios from the start, the hidden-data rules included.
- Older rules move onto the shared list when touched.
- The stand-in is split per module, a part beside that module, only where the campaign store touches it. No one big move (technical ruling, driver).

## Touches
- `src/testing/fakeDb.ts` and `src/testing/fakeDb*.test.ts`.
- `supabase/tests/` (`world.ts`), `supabase/migrations/`.
- The campaign store's read functions (pa-5).

## Constraints
- No player or GM can see the change; no stored data changes.
- Hard rule 5: row-level security enforces hidden data; the scenarios prove the stand-in agrees.
- No new dependency (hard rule 9).

## Out of scope
- A one-time split of the whole stand-in file.
- Moving every old rule onto the shared list at once.

## Open questions
- none: arch3-1 is ruled. arch1-15 (the stand-in waits) is answered by it; the merge-conflict count it asked for was never kept.

## Links (filled in later)
Ruling: `docs/design/rulings/arch-pass-3-2026-12-06.md` (arch3-1) · Plan: — · Pull request: — · Status report: —
