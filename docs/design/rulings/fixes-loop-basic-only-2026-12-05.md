---
status: pending
milestone: the fixes loop, an added item (fxb-1 to fxb-4), ruled 2026-12-05 from the Pack Creator's scope check: a class the pack marks as offered only by its own methods is hidden from every other method's creation; fxb-5 (the field, ⚑ 4) ruled
absorbed-into: `docs/09-new/fixes-loop-basic-only.md` (the 09 lines); 05 (Guided creation), 06 (Option row, Fit line), 07 (classes; Creation methods) and `docs/pack-checker.md` (each written as ruled and not built, 2026-12-05); the loop's spec, `docs/specs/fixes-loop.md`, ticket FX7, which adds four readings the ruling does not name (its Further Notes, FX7 a to d; a, b and d wait in `docs/10-open-questions.md`) and `docs/09-new/fixes-loop-spec.md`. Not yet absorbed: the fold of the 09 lines into `docs/09-decisions-log.md`
supersedes: none whole. fxb-1 (narrowed by fxb-2) replaces ca-3 (`m5b-0c-creation-amendments-2026-11-02.md`; 09, 2026-11-02 `[characters]`, "Needs the GM's special approval") for a class so marked, at a new pick only (fxb-4), and the correction of 2026-11-12 that brought those classes under it (cs-6, `dec-creation-sweep-2026-11-12.md`). ca-3 still holds for every other case it covers: an unmet requirement, a class a race's soft limit allows, a class a method leaves out that the pack does not so mark, and a draft that already holds a marked class (fxb-4)
---

# The fixes loop: Basic-only classes hidden from Advanced creation, 5 December 2026

Written by the designer as a studio worker, from the driver's brief. **fxb-1 to fxb-4 are ruled** (⚑ 1 to ⚑ 3 answered by Francis, 5 December 2026, through the driver). **fxb-5 rules ⚑ 4, the new field's shape.** Nothing here is built yet.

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

*Written before fxb-2. fxb-2 narrows the reach, so the pack format now needs a new field (⚑ 4). The table still describes today's format and code.*

The pack format has the field. No new field is needed.

| Where | What it says |
|---|---|
| 07, Creation methods | Each choice of the `creation-method` option has an `id`. A choice may list `methods` (the player picks one per character). |
| 07, classes | `creationMethods`: the ids of the methods that allow the class. Missing or empty: every method allows it. |
| Code | `classesFor` (`src/modules/characters/creation.ts`) already drops such a class from the open list. `GuidedCreation.tsx` (the Class step) puts it back in the fold. `whyNotOpen` gives "Not with <method>", and `methodLeavesOut` writes the method row's line. |

"Basic-only", in the reported pack, is a class whose `creationMethods` holds the Basic method's id alone. The app never reads a method's name. So fxb-1 covers any method a class leaves out, in any pack (⚑ 1).

## Collected before the answers (kept as written)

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

## fxb-2. The reach: classes the pack marks, not every class a method leaves out · RULED

The driver told Francis first that the app reads no method name, only `creationMethods`, so this answer needs a new pack field. He confirmed.

| Option | What it does |
|---|---|
| A | Every class a method leaves out, in any pack, is hidden (the lean) |
| **B** | Only the classes asked about: Basic-only classes in Advanced creation |

Francis: **"B"**.

**Ruled.**

- Hidden: a class the pack marks (the field in ⚑ 4), under a method its `creationMethods` leaves out.
- Not hidden: a class a method leaves out that the pack does not mark. It stays as today: in the fold, picked with the GM's special approval (ca-3, cs-6).
- fxb-1's bullets read with "a class whose `creationMethods` leaves out the method" narrowed to "a class so marked, whose `creationMethods` leaves out the method".

**Not chosen.** A: every left-out class hidden, in any pack.

## fxb-3. The method row's line: dropped · RULED

| Option | What it does |
|---|---|
| A | Reword it: "<Class> isn't offered this way" (the lean) |
| **B** | Drop the line |

Francis: **"B"**.

**Ruled.**

- A hidden class gets no line on the method row. The player sees the class list without it.
- A class left out but not marked keeps today's line: "<Class> then needs the GM's special approval" (cs-6), counted as today when more than two.
- Matches the approved method frame (`creation/final/01-method-scores-adjust.html`), which draws no line.

**Not chosen.** A: "isn't offered this way".

## fxb-4. A draft already holding such a class: kept, flagged · RULED

| Option | What it does |
|---|---|
| A | The pick is cleared when the Class step opens, with a toast (the lean) |
| **B** | The draft keeps the class, flagged for the GM's approval, as today |

Francis: **"B"**.

**Ruled.**

- A draft kept on the device (cw-13) that holds a marked class keeps it. ca-3 holds for that draft: "Needs the GM's special approval", the flag on the GM's card, Ask the GM.
- The Class step shows the kept pick as picked, with the approval note. It does not list the class for a new pick: once the player picks another class, the marked one is gone from that draft's list.
- A character already made keeps its class and its flag (nothing erased).

**Not chosen.** A: the pick cleared, with a toast.

## ⚑ 4. The new field's shape · RULED as fxb-5

**A — Builder.** Three shapes, each enough for fxb-2.

| | Shape | Invented example | Reads |
|---|---|---|---|
| 1 | A flag on the class | `"creationMethods": ["short"], "creationMethodsOnly": true` | Offered only by the methods its `creationMethods` names; any other method does not list it |
| 2 | A flag on the method choice | `{ "id": "full", "hidesLeftOutClasses": true }` | This method lists no class it leaves out |
| 3 | A named kind on the method | `{ "id": "short", "kind": "short" }`, and a class counts as marked when its `creationMethods` holds that kind's method alone | Two fields, and a rule that ties them |

Builder's pick: 1. It sits beside `creationMethods`, on the class the author is already writing. It marks exactly the classes asked about, and no others.

**B — Critic.**

- Shape 1 repeats on each marked class. In the reported pack that is a handful of lines, against one line for shape 2. Acceptable: a pack is written once.
- Shape 2 hides every class the flagged method leaves out. If that method leaves out a class for another reason (a third method, say), it is hidden too: wider than fxb-2. It is right only while "left out by Advanced" and "Basic-only" are the same set, which nothing checks.
- Shape 3 gives a method a meaning the app reads by kind. That edges toward a game's own word in the format, and it is two fields for one fact.
- Shape 1's name must not say "basic". `creationMethodsOnly` reads with the field it qualifies. A flag with no `creationMethods`, or an empty list, does nothing: the checker must say so.

**Synthesis.** Lean: **shape 1**, a flag on the class, `creationMethodsOnly: true` (the name is Francis's to change).

- **`pack:check`:** a warning when `creationMethodsOnly` is set and `creationMethods` is missing or empty (the flag does nothing), and an error when it is not `true` or `false`. One line in `docs/pack-checker.md`.
- **The Pack Creator:** adds `"creationMethodsOnly": true` to each Basic-only class in the private pack, and runs the checker. Nothing else changes in the pack.
- **fxb-4's kept draft:** creation reads the flag and the method; when a draft's class is marked and its method is left out, it keeps the pick and gives the approval note (ca-3), as for an unmarked left-out class. The flag only removes the class from the list.
- **07:** one line in the classes list, and one sentence under Creation methods: "A class with `creationMethodsOnly` is not offered at all by a method its `creationMethods` leaves out; without it, it is offered with the GM's special approval."

Not checked: the private pack itself (whether every Basic-only class has `creationMethods` holding the one method). The Pack Creator's checker run will show it.

## fxb-5. The field: `creationMethodsOnly` on the class · RULED

Francis: "A" (5 December 2026, through the driver).

- A class may carry `creationMethodsOnly: true` beside `creationMethods`. A marked class is not offered under any method its `creationMethods` leaves out (fxb-1, fxb-2).
- A class without the flag, which a method leaves out, stays as today: in the fold, picked with the GM's special approval, with the method row's line (ca-3, cs-6). fxb-3 drops the line only for a marked class.
- `pack:check` warns when the flag is set and `creationMethods` is missing or empty, and errors when the value is not `true` or `false`.
- The Pack Creator adds the flag to each Basic-only class of the private pack and runs the checker.

**Docs to update:** 07 (classes: `creationMethodsOnly`); `docs/pack-checker.md`; 05 and 06, through the fixes loop's spec. 09: the fxb-5 line.

## The mockups

No mockup is needed. No approved creation frame draws a class left out by a method. `creation/final/02-race-and-class.html` draws a class closed by a race ("Not open to Stone kin"), which stays. `creation/final/01-method-scores-adjust.html` draws the method rows with no line. ⚑ 2's words are built words with no drawn frame. Francis sees them as a picture of the built screen.

## Costs and caveats

- Small build: a filter at the Class step, the method row's words, and their tests. The GM's card loses one source of flags, and nothing else.
- Not checked: the pack itself (private), or whether other packs carry `creationMethods` that this now hides. The Pack Creator's checker run would show that.

**Docs to update:** 05 (Guided creation: a marked class the method leaves out is not offered; a draft that holds one keeps it under ca-3); 06 (Option row and Fit line: the special-approval note no longer covers a marked class; the method row's line drops for a marked class); 07 (the new class field and its sentence, (fxb-5)); `docs/pack-checker.md` (its check, after ⚑ 4); 09 (the line below, in `docs/09-new/fixes-loop-basic-only.md`).

- 2026-12-05 — [characters] Fixes loop, an added item (fxb-1 to fxb-4): at creation, a class the pack marks (a new field, ⚑ 4) is not offered at all, not even in the fold, by a method its `creationMethods` leaves out, and the method row gives it no line; an unmarked left-out class, an unmet requirement and a race's soft limit stay under ca-3, and so does a draft already holding a marked class — Francis, "A" then "B", "B", "B", on the Pack Creator's scope check (a Basic-only class offered in Advanced creation): only the classes asked about, with no line to read — `design/rulings/fixes-loop-basic-only-2026-12-05.md`
