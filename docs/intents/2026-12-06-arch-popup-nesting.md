# Intent: a pop-up inside another keeps its own form

Author: architecture pass 3 (loop step 7), from the driver's ruling (Technical ownership) · Date: 2026-12-06 · Status: accepted (arch3-5)

## Problem
A pop-up's form comes from on/off switches plus what it sits inside. A pop-up opened from a sheet silently becomes a sheet. Reviews flagged it twice (#864, #877), and the cure is a line in `CLAUDE.md` that each builder must remember.

## Outcome
`src/ui/Dialog.tsx` holds the nesting rule: a pop-up opened inside another keeps its own form unless it asks otherwise. Nothing visible changes.

The `CLAUDE.md` line it retires: "A pop-up opened from inside a sheet keeps its own form: wrap it in `SheetScope.Provider value={false}` …" (Things Claude gets wrong, last line). **It is not removed now.** It retires when this change merges.

## Touches
- `src/ui/Dialog.tsx` and the places that wrap a pop-up in `SheetScope.Provider value={false}`.
- The Code column of the components table in `docs/06-screens-and-design.md`, in the same pull request.

## Constraints
- Nothing visible: the proof is that the layout pictures are unchanged.
- No stored data changes.

## Out of scope
- The second half: one named form instead of the form switches. It waits.

## Open questions
- none.

## Links (filled in later)
Ruling: `docs/design/rulings/arch-pass-3-2026-12-06.md` (arch3-5) · Plan: — · Pull request: — · Status report: —
