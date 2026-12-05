---
status: pending
milestone: the fixes loop, an added item (fxb-1), ruled 2026-12-05 from the Pack Creator's scope check: a class the creation method leaves out is hidden from that method's creation
absorbed-into: pending: `docs/09-new/fixes-loop-basic-only.md` (the 09 line); 05 and 06 (creation's class list and the method row) once ⚑ 1 to ⚑ 3 are ruled; the fixes loop's spec carries the ticket
supersedes: none whole. fxb-1 replaces ca-3 (`m5b-0c-creation-amendments-2026-11-02.md`; 09, 2026-11-02 `[characters]`, "Needs the GM's special approval") for a class the method leaves out, and the correction of 2026-11-12 that brought those classes under it (cs-6, `dec-creation-sweep-2026-11-12.md`). ca-3 still holds for every other case it covers: an unmet requirement, and a class a race's soft limit allows
---

# The fixes loop: Basic-only classes hidden from Advanced creation, 5 December 2026

Written by the designer as a studio worker, from the driver's brief. **fxb-1 is ruled**; ⚑ 1 to ⚑ 3 below are its smaller questions, collected and not decided. Nothing here is built yet.

**Where it goes:** a ticket in the fixes loop (Francis, "A", 5 December 2026, about 22:30 UTC). An added item to `docs/intents/fixes-loop-2026-12-05.md` and to sitting A (`fixes-loop-a-2026-12-05.md`).

## fxb-1. A class the method leaves out is not offered · RULED

**The question** (the Pack Creator's scope check, 5 December): a class the pack marks as Basic-only is offered in Advanced creation.

| Option | What it does |
|---|---|
| **A** | Hide such classes from Advanced creation completely |
| B | Show them in the fold, and refuse the pick with a pop-up |
| C | Keep ca-3 (picked with the GM's approval), and fix only the missing approval words |

Francis: **"A"**.

**Ruled.**

- At the Class step, a class whose `creationMethods` leaves out the method being played is not listed: not open, not in the fold, not in the entry panel.
- For these classes this replaces ca-3: no "Needs the GM's special approval", no flag on the GM's card, no Ask the GM.
- ca-3 still holds for everything else it covers: an unmet requirement, and a class a race's soft limit allows. The folded "Not open to <race>" group stays for a race's hard limit (cr-7).
- 07 already says it ("Classes are offered when their `creationMethods` include the method"). The app departed from it on 2026-11-12 (cs-6's correction, `methodLeavesOut` and `whyNotOpen` in `src/modules/characters/creationSteps.ts`). fxb-1 brings the app back to 07.

**Not chosen.** B: the fold kept, the pick refused by a pop-up. C: ca-3 kept, the approval words fixed.

## How the app knows a class is Basic-only

The pack format has the field. No new field is needed.

| Where | What it says |
|---|---|
| 07, Creation methods | Each choice of the `creation-method` option has an `id`. A choice may list `methods` (the player picks one per character). |
| 07, classes | `creationMethods`: the ids of the methods that allow the class. Missing or empty: every method allows it. |
| Code | `classesFor` (`src/modules/characters/creation.ts`) already drops such a class from the open list. `GuidedCreation.tsx` (the Class step) puts it back in the fold. `whyNotOpen` gives "Not with <method>", and `methodLeavesOut` writes the method row's line. |

"Basic-only", in the reported pack, is a class whose `creationMethods` holds the Basic method's id alone. The app never reads a method's name. So fxb-1 covers any method a class leaves out, in any pack (⚑ 1).

## Collected, not decided

**A — Builder.** Three things the ruling touches that Francis did not name.

1. **Its reach.** The app can only read `creationMethods`. "Basic-only" becomes "a class this method leaves out", for every pack and method. Lean: yes. A rules-agnostic app has no other reading.
2. **The method row's line** (cs-6). Today, before a method is picked, its row says "The Marsh Chaplain then needs the GM's special approval". Under A that is false. Lean: reword it to "The Marsh Chaplain isn't offered this way". The player still learns before they pick a method that a class goes.
3. **A pick made before the change.** A draft kept on the device (cw-13) may hold such a class, and so may a character already made and awaiting or past approval. Lean: a character already made keeps its class and its flag (nothing erased). A draft's pick is cleared when the Class step opens, with a toast: "The Marsh Chaplain isn't offered this way. Pick again."

**B — Critic.**

- On 1: a pack might use one method only for a variant (a quick-start kit, say) and want every class open under it. Its author would write `creationMethods` to say so. The field already lets them, so the reach is safe.
- On 2: dropping the line is cheaper, and the class list says it all. But the player then picks Advanced and finds a class gone, with no reason given. The approved method frame (`creation/final/01-method-scores-adjust.html`) draws no line at all. So either wording is a change to built words, not to a drawn screen.
- On 3: clearing a draft's pick looks like the app lost work. Keeping it, flagged, would be C again for that one draft. The case is rare: the changed pack and the draft must meet.

**Synthesis.**

| ⚑ | Question | Lean |
|---|---|---|
| 1 | Does A cover every class a method leaves out, in any pack? | Yes |
| 2 | The method row's line | "<Class> isn't offered this way"; two named, more counted ("3 classes aren't offered this way"), as today |
| 3 | A draft holding such a class | Cleared when the Class step opens, said in a toast; a character already made keeps its class and flag |

Ask one at a time, 1 first.

## The mockups

No mockup is needed. No approved creation frame draws a class left out by a method. `creation/final/02-race-and-class.html` draws a class closed by a race ("Not open to Stone kin"), which stays. `creation/final/01-method-scores-adjust.html` draws the method rows with no line. ⚑ 2's words are built words with no drawn frame. Francis sees them as a picture of the built screen.

## Costs and caveats

- Small build: a filter at the Class step, the method row's words, and their tests. The GM's card loses one source of flags, and nothing else.
- Not checked: the pack itself (private), or whether other packs carry `creationMethods` that this now hides. The Pack Creator's checker run would show that.

**Docs to update:** 05 (Guided creation: a class the method leaves out is not offered); 06 (Option row and Fit line: the special-approval note no longer covers a method's left-out classes; the method row's line, after ⚑ 2); 07 needs no change; 09 (the line below, in `docs/09-new/fixes-loop-basic-only.md`).

- 2026-12-05 — [characters] Fixes loop, an added item (fxb-1): at creation, a class whose `creationMethods` leaves out the method being played is not offered at all, not even in the fold; this replaces ca-3 for those classes only — Francis, "A", on the Pack Creator's scope check (a Basic-only class offered in Advanced creation) — `design/rulings/fixes-loop-basic-only-2026-12-05.md`
