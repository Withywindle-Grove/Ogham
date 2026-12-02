---
status: pending
milestone: Architecture pass 2, intent arch-carrier-load (sitting A)
absorbed-into: none yet
supersedes: nothing
---

# One carried load everywhere, the two screens: rulings (sitting A, 2026-12-02)

The intent: `../../intents/2026-12-02-arch-carrier-load.md`. Built on arch2-6 (`arch-pass-2-2026-12-02.md`), which stands. Mockup: `../mockups/december/59-one-carried-load.html`, **approved by Francis 2026-12-02** (frames 59-1 and 59-2 "after, with the why"; 59-3 "after, with words", "no switch" and "nothing yet"; the "today" frames are references only). Francis's words are in quotes.

## What the code says (read at `e513a085`)

| Screen | Load today | Worn armour | GM's Carrying treasure switch |
|---|---|---|---|
| Pack tab (`PackScreen.tsx` ~276), `CharacterOverview`, `useCarriedLoad` (full sheet, Player tab), the database | `carriedLoad(…, { armour, carryingTreasure })` | counted | counted |
| Gear step tally (`StartingGear.tsx` 355) | `carriedLoad(lines, rules, mode)` | counted (the default reads `wornArmour(lines)`) | **left out** (follows the pack) |
| Review's Gear card (`Characters.tsx` 1147) | the same | counted | **left out** |
| `actorLoad` (`packView.ts` 247), travel only, slot mode | the same | counted | left out (latent: slot mode has no switch) |

The two screens differ from the Pack tab only when the GM has set the switch for this character, and only in the move and the "Carrying treasure" line. The treasure's weight is the same either way. If the switch can't be read, both screens follow the pack (null), as the Pack tab does; no new error state. No stored data changes.

## Rulings

| # | Ruling | Who · frame |
|---|---|---|
| ca-1 | The Gear step's starting-gear tally, when the GM has set the character's Carrying treasure switch, shows the Pack tab's words under the move: "Carrying treasure, the GM's call" / "Not carrying treasure, the GM's call", and below it "The rules suggest …". The move follows the switch (slower with the switch on and no treasure; faster with it off and treasure). Layout and the Burden pop-up unchanged | Francis, "yes" · 59-1, 59-2 "after, with the why" |
| ca-2 | The review's Gear card names the treasure state, "…, carrying treasure (the GM's call)", only when the GM has set the switch; otherwise the line is as today. The move on the line comes from the same load | Francis, "yes" · 59-3 |
| ca-3 | No note about the change on either screen; the why in ca-1 covers it | Francis, "yes" |
| ca-4 | The Gear summary is built only in the player's creation review (`Characters.tsx` ~1156; `gearGroups` has one caller). The GM's approval does not draw it, so the GM sees no change there | Claude (Technical ownership), checked by the driver |
| ca-5 | The spec names a test that fails if any screen works out a carrier's load outside the inventory module (not a grep list). The module is the one place that sums a load | Claude (Technical ownership) |
| ca-6 | Page 59 approved 2026-12-02 with one fix, done: only the chosen frames kept, the "today" frames labelled as references, the unchosen frames and the greyscale copy dropped | Francis |
| ca-7 | **Correction of fact.** Both screens already count worn armour; only the GM's Carrying treasure switch is left out, and the load can differ either way (heavier or lighter). arch2-6's ruling stands (one load, as the Pack tab counts it); its description of today's gap ("leave out both", "the heavier load") was wrong | correction |

## Not checked

The tablet's two-column Gear step (creation/16, same tally, not drawn); the app's loaded fonts (the page uses token stacks). The `impeccable` skill was not installed in the cloud session: the page carries the uiux self-review instead. The "no switch" frame of 59-3 was drawn from the existing line without the words.

Docs updated: `docs/09-decisions-log.md` (one line each, ca-1 to ca-7); the intent and arch2-6 (ca-7 note). `docs/05` (encumbrance in creation) is updated when the spec is built.
