# Intent: the setting in play, one module

Author: architecture pass 2 (loop step 7), from Francis's rulings · Date: 2026-12-02 · Status: done (pull request 848); accepted (arch2-1, arch2-2, arch2-7, arch2-8, arch2-10, Francis: "yes")

## Problem
The campaign's stacked, gated, patched setting is built in the app and handed out as raw arrays, and each reader searches it itself: "class by id" is written 22 times, "the pack on top wins" 37 times, the choices in play worked out 13 times. About 105 call sites. The rename fallback is called after each reader's own lookup (12 sites in 9 files). Separately, 17 raw `library_entries` reads in 8 files each cast the data and pick their own failed answer; only two lay the GM's hidden part over.

## Outcome
One module in the pack library, **the setting in play** (arch2-10; it matches `choicesInPlay`), answers: an entry by kind and id, a kind's entries in play, the stack's section for a rule key, the choices in play. A renamed entry is found by every lookup by id, not only the four readers of A-D10 (arch2-7). The device's stored copy stays an adapter (the Dexie store and the test store).

Beside it, one shared read of library entries lays the GM's hidden part (`withHiddenFields`) over for whoever row-level security lets see it (arch2-8). Players see nothing new. Some GM screens may show GM-only facts that are missing today.

## Touches
- `src/app/campaignSetting.ts`, `src/app/fromSetting.ts`, `src/modules/library/{stack,replaces,patches,optionGate,options}.ts`; 63 importing files.
- The 17 raw reads: `src/modules/expedition/{placePlay,moveOnWays,placeRules,placeMap,dungeonWayOut,townPlaces,townPlacePeople}.ts`, `src/modules/requests/stockTable.ts`, `src/modules/library/library.ts`.
- `docs/04-data-model.md`: the module's name (open: no glossary there).

## Constraints
- Build order (arch2-2): after the specs `setting-format` and `supplement-switches` are both on `main`.
- Mockup: needed only where a GM screen changes (arch2-5). **The list of changed GM screens goes to Francis before that ticket merges** (arch2-8).
- Row-level security still decides who sees the hidden part (hard rule 5).
- The shared read answers with pass 1's three-way read answer, if it has merged.
- Candidate 5 (a weapon at hand) waits for this to be built (arch2-3).

## Out of scope
- Candidate 6 (a place as the GM reads it): waits for the Scene trial (arch2-3).
- A change to the pack format or to stored data.

## Open questions
- ⚑ Where "the setting in play" is written in `docs/04` (it has no glossary of domain words).

## Links (filled in later)
Ruling: `docs/design/rulings/arch-pass-2-2026-12-02.md` (arch2-1 to arch2-3, arch2-5, arch2-7, arch2-8, arch2-10) · Spec: `docs/specs/setting-in-play.md` (with `docs/intents/2026-12-09-arch-setting-in-play-same-everywhere.md`) · Pull request: — · Status report: —
