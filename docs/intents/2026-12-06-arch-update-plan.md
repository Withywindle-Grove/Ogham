# Intent: an Update's plan worked out once, and who uses an entry

Author: architecture pass 3 (loop step 7), from Francis's rulings · Date: 2026-12-06 · Status: accepted (arch3-3, arch3-4, Francis: "A" and "yes"; one intent: driver)

## Problem
What an Update of a pack will do is worked out for the preview, then worked out again by other code for the save. The two can drift: the preview can promise one thing and the save do another (#476, the places). Time also passes between the preview and the save.

Separately, two functions named `loadUsesWorld` (`src/modules/library/keptEntries.ts`, by pack; `src/modules/library/pieceUsers.ts`, by campaign) read the same character rows and shape them by hand. They differ on archived characters, and nothing says whether that is meant. Both Update paths touch the same code, so one intent.

## Outcome
**The plan.** The Update's plan (renames, entries kept, places refreshed, characters named) is worked out once. The preview shows it; the save carries out that same plan. "Update all" asks for one plan per file.

**Stale plan (arch3-3, "A").** The save re-checks the plan. If it changed since the preview, the GM sees the new preview with the changes marked, and saves again. **Visible:** needs a mockup at sitting A before a builder starts.

**Who uses an entry (arch3-4).** One reader of what the characters and campaigns hold, asked by pack or by campaign. An Update counts archived characters (nothing erased, hard rule 4). The GM's flag ignores them. The reader carries this as a named choice, said once.

## Touches
- `src/app/packImport.ts` (`updatePreview`), `src/modules/library/library.ts` (`updatePack`).
- `src/modules/library/{keptEntries,updateNames,updateAll,changelogBetween,pieceUsers,entryUses}.ts`.
- `src/modules/expedition/{refreshPlaces,placeRefresh,updatePlaces}.ts`.
- `src/app/LibraryScreen.tsx`, `src/app/SettingRules.tsx`, `src/app/UpdateChanges.tsx`, `src/app/RulesForCampaign.tsx`, `src/app/SwitchedOffFlag.tsx`.

## Constraints
- Mockup: needed for the stale-plan preview (changes marked). The designer draws it before a builder starts.
- The library module stops importing expedition's files.
- No stored data changes.

## Out of scope
- The Update all screen itself (written, not on a screen).
- Any other count that looks like the character reader.

## Open questions
- none: arch3-3 and arch3-4 are ruled. The look of the marked changes is for the mockup.

## Links (filled in later)
Ruling: `docs/design/rulings/arch-pass-3-2026-12-06.md` (arch3-3, arch3-4) · Plan: — · Pull request: — · Status report: —
