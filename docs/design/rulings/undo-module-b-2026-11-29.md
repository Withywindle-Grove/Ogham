---
status: absorbed
milestone: December first play (architecture pass 1, candidate 1: sitting B of the Undo module)
absorbed-into: docs/specs/undo-module.md (Implementation Decisions, Further Notes)
supersedes: nothing. ub-3 to ub-5 settle the three ⚑ left open in `docs/specs/undo-module.md` (Further Notes); sitting A's rulings (arch1-1 to arch1-4, `arch-pass-1-2026-11-28.md`) stand
---

# The Undo module: sitting B rulings (2026-11-29)

Sitting B of architecture pass 1, candidate 1 (`process-loop-2026-11-27.md`), held with Francis on 29 Nov 2026 on `docs/specs/undo-module.md`, one question at a time. The ids are `ub-1` to `ub-5`: one for the spec, one for the tickets, and one each for ⚑ U1 to U3. Each ⚑ was the spec's lean. Each 09 line is at the end of `docs/09-decisions-log.md`, dated 2026-11-29.

## Tickets

The spec's three tickets, #236 to #238, under parent #234 (draft pull request #235), were approved.

| Ticket | What | Issue |
|---|---|---|
| 1 | The module and its tests; no caller moves | #236 |
| 2 | The first half of the callers: the pack, the character, messages | #237 |
| 3 | The second half: the scene, places, the town, requests | #238 |

## Rulings

| ID | Question | Ruling | Francis said |
|---|---|---|---|
| ub-1 | Does the spec say what he wants? | Yes: `docs/specs/undo-module.md` is approved as written, with ub-3 to ub-5 applied | "It says what I want" |
| ub-2 | Three tickets, as the intent has them? | Yes: #236, #237, #238 | "Yes, three tickets" |
| ub-3 | U1: a change found whose undo the database refuses or fails | A: three endings. "Undone" means the undo ran and carries the command's own result: done (with what came back from a partly used give), or refused with its words | "A" |
| ub-4 | U2: the three calls that look the change up at another moment (S6, S7) | A: the module also offers its look-up alone, with the same three-way answer; these callers keep their own undo step and its timing | "A" |
| ub-5 | U3: the messages command's own call (S8) | A: it stays on `latestChange`, out of scope; `latestChange` stays for it and for its two module tests (`shopStock`, `redo`) | "A" |

## What they mean

- **ub-3.** The module's answer stays the three ruled endings (arch1-1). A refusal is not a fourth ending: it rides inside "undone" as the command's result, so each caller reads it as it reads it today (S1's error toast with the command's words, S3's result to the item's undo runner, S4's toast).
- **ub-4.** S6 (`FinishCreation.tsx`, `MarchingOrder.tsx`'s second call) and S7 (`PlaceMap.tsx`) move to the module's look-up alone, in tickets 2 and 3. A failed read is then told apart there too; when each looks the change up and how it undoes it stay as built.
- **ub-5.** `src/modules/messages/messages.ts` is not touched. It is not a screen and offers no Undo. Ticket 2 moves 16 of its 17 calls; with ticket 3, `latestChange` stops being called from a screen.
