---
status: pending
milestone: December visual reworks (#1133 B picks P3, P4, P5, P7)
absorbed-into: none yet
supersedes: the light tile of #1279 (#1132) and the tile part of #1303 (two lines, buttons behind a tap); the Refill and Light another pair on a burnt-out light's tile (#1132, frames 35E2, 68-F2); the ember's "none" kind (mt-23) for uses
---

# The light tile, the speed tile and the charged mark (2026-12-17)

Asked: Francis's #1133 B picks, 2026-12-17 (grimoire-notes `scratch/visual-reworks/1133-explainers/picks-processed.md`, branch `claude/project-thread-062i5t`). Mockup: page 91, [`december/91-light-speed-charge-sitting-a.html`](../mockups/december/91-light-speed-charge-sitting-a.html), drawn on the real Player tab. Francis picked in comments on the pictures, then said "go" (2026-12-17, 14:23 UTC).

## Rulings
| id | Ruling | Francis's words | Frames |
|---|---|---|---|
| lsc-1 | The light tile is option L2, changed: the ring is the tile's figure, with the turns left inside it; beside it the light's name. No "Lit", "Out" or refills lines. A warning line shows only for the last turn ("▲ Last turn") and a burnt-out light ("▲ Burnt out"). | "We'll use this version as a baseline … no 'lit, refills' lines, that wastes space that we don't need." | 91-P, 91-L2b |
| lsc-2 | A lit light's ring glows: the light-glow colour as a soft halo round the ring and a faint wash inside it. An unlit ring does not glow. | "make the ring 'glow' when lit" | 91-P, 91-L2b |
| lsc-3 | The ring is the light's only control, with no verb under it. A tap opens a pop-up: lit, "Put out ‹light›?" with one Put out row; out, with one way to light it, "Light ‹light›?" with one Light row; a way that takes a refill says so ("Light (uses one refill)", and the line "It uses one refill (3 left)."); several ways (another light carried, a refill, a light spell), "Light which?" with a row each ("Light Storm lantern (uses one refill)", "Light Rushlight", "Cast Glimmer"); no way at all, "‹light› is burnt out" and "No refills, and nothing else to light." with no row. | "simply tapping the circle should be the trigger … The goal here is to remove the 'Refill' and 'Light another' buttons" | 91-R1 to 91-R4, 91-R6 |
| lsc-4 | A burnt-out light's tile has no buttons: Refill and Light another leave it (lsc-3 does their work). | as lsc-3 | 91-L2b burnt |
| lsc-5 | The speed tile is option S2: two halves, "In a fight" and "Out of a fight", each a figure of the same size with "paces" under it, in white boxes as the scores are. On a phone, Movement takes the whole row and Encumbrance goes under it. | "I like S2" | 91-P (1180, 1024, 375) |
| lsc-6 | The ember is the app's one mark for uses left and used, everywhere a count of uses shows (an ability or trait, an item's charges, a light's charges): a glowing ember a use left, the cold dashed ring a use spent, past five one of each and "×N". Arcane stays blue, divine stays gold; every other thing takes the new plain colour, verdigris green (`--ember-plain`, with its heart and glow; core #2f7a5a light, #62c296 dark). The words "1 of 1 left, back each day" go from the row; the row's screen-reader label keeps them. | "I like the green." (P7: "add our glowing circle from magic tab as standard 'charged/uncharged' indicator") | 91-E1, 91-E2 (A) |
| lsc-7 | The status row's rings line up at the top: every ring's top on one line, the names hanging under them. | "These icons should be aligned top (i dont like the staggered look here)" | 91-P |
| lsc-8 | The light tile's ring and name are centred in the tile's height. | "Center this vertically in the tile." | 91-P |

## Approval
Francis, 2026-12-17, 15:00 UTC, on 91-P: "Center this vertically in the tile." then "other than that comment, approved". The light's ring and name sit in the middle of the tile's height (lsc-8). The three questions below were put to him with the pictures and the approval covers the frames as drawn, so each is read as answered as drawn.

## Questions (answered as drawn by the approval)
- lsc-3 departs from your words in one place: you described "Light?" first, then a sheet of choices. The drawing puts the question and the choices in one pop-up ("Light which?"), one tap fewer. As drawn: one pop-up.
- Refilling a lit light before it burns out, and Use a charge, have no place on the tile now. The drawing puts them in the light's own pop-up (a tap on its name), first, above Give to and Drop (91-R5), as #1303 planned. As drawn: there.
- An item's kind of magic (arcane or divine) is not stored today, so every item's ember is green until a pack says its kind. As drawn: green for all items until then.

## Notes for the spec
- Hard rule 10 (undo over confirm): Put out now opens a pop-up before it acts. Francis ruled it (lsc-3); the pop-up is a choice of what to do, and Put out keeps its Undo after.
- Readers of the ember (lsc-6): `src/ui/Embers.tsx` gains the plain kind; `UsePips` and `UseDots` readers move to it: `src/ui/parts.tsx` (trait chips), `src/app/player/PlayerTraits.tsx`, `src/ui/MagicBlock.tsx`, and the light's charges. The builder lists every reader it finds.
- The phone and 1024 frames were checked by Claude at 375 (Francis, 2026-12-03): the light tile, S2 stacked and the ember fit with no sideways scroll; the ring keeps a 96 px target.

Docs to update: 06 (Light section, Tile grid's Movement, Embers, Status ring row, the components' Code column when built), 05 (the light's actions), 09 (lines in `docs/09-new/project-thread-sidnkd.md`).
