---
status: pending
milestone: Architecture pass 2, intent arch-carrier-load (sitting A, draft)
absorbed-into: none yet
supersedes: nothing
---

# Draft: one carried load everywhere, the two screens (sitting A prep, 2026-12-02)

The intent: `../../intents/2026-12-02-arch-carrier-load.md`. Ruled already: arch2-6 (`arch-pass-2-2026-12-02.md`). Mockup: `../mockups/december/59-one-carried-load.html` (proposal, not approved). Nothing here is ruled: the draft rulings are proposals for Francis, the ⚑ are his to rule, one at a time.

## What the code says (read at `e513a085`)

| Screen | Load today | Worn armour | GM's Carrying treasure switch |
|---|---|---|---|
| Pack tab (`PackScreen.tsx` ~276), `CharacterOverview`, `useCarriedLoad` (full sheet, Player tab), the database | `carriedLoad(…, { armour, carryingTreasure })` | counted | counted |
| Gear step tally (`StartingGear.tsx` 355) | `carriedLoad(lines, rules, mode)` | counted (the default reads `wornArmour(lines)`) | **left out** (follows the pack) |
| Review's Gear card (`Characters.tsx` 1147) | the same | counted | **left out** |
| `actorLoad` (`packView.ts` 247), travel only, slot mode | the same | counted | left out (latent: slot mode has no switch) |

So the intent's "leave out the worn armour" is not what the code does: only the GM's switch is missing. The two screens differ from the Pack tab only when the GM has set the switch for this character, and only in the move and the "Carrying treasure" line. The treasure's weight is the same either way.

## Draft rulings

| # | Draft | Frame |
|---|---|---|
| D1 | The Gear step tally shows the load as the Pack tab counts it: the move and "Carrying treasure" / "Not carrying treasure" follow the GM's switch when set. Words, layout and the Burden pop-up unchanged. | 59-1, 59-2 |
| D2 | The review's Gear card's summary line ("12 items, Move 3 paces") takes its move from the same load. Words unchanged. | 59-3 |
| D3 | If the switch can't be read, both screens follow the pack (null), as the Pack tab does; no new error state. | critique 4 |
| D4 | No stored data changes; no new words unless ⚑ 2 or ⚑ 3 is taken. | — |

## ⚑ for Francis

| ⚑ | Question | Options (drawn) |
|---|---|---|
| ⚑ 1 | arch2-6 says "the heavier load". The change goes both ways: switch on with no treasure is slower (59-1); switch off with treasure is faster (59-2). Restate arch2-6's visible part as "as the Pack tab shows it", or keep "heavier"? Also: can the GM set the switch while a character is still in creation, or only after approval (a character sent back)? If never, the change is seen almost never. | A: restate · B: keep |
| ⚑ 2 | The Gear step tally after the change can say "Carrying treasure" over "Treasure 0 of 999 coins' weight". Add the why (", the GM's call" and "The rules suggest …"), as the full sheet's Pack load does (`LoadSummary` `treasure` with no button)? | A: as drawn, no why · B: with the why (59-1, 59-2 "after, with the why") |
| ⚑ 3 | The review's summary line: add the treasure state in words ("12 items, Move 3 paces, carrying treasure (the GM's call)")? It lengthens the line; 999 items wraps at 375 px. | A: move only (59-3) · B: with words (59-3 ⚑ 3) |
| ⚑ 4 | Does either screen need to say why its move differs from what a player saw before the change? The draft says no: no note; ⚑ 2 B covers the why if taken. | A: no note · B: a one-off note (not drawn; a new piece) |
| ⚑ 5 | Does the GM read this same review card when approving a character (the approval card)? Not checked in the code. If so, the GM sees the change there too; the drawing doesn't change. Also not drawn: the tablet's two-column Gear step (creation/16), same tally. | to check before the spec |
| ⚑ 6 | Screens that show the module's sum and that the intent missed: none found that show a load. `travelView.ts` calls `actorLoad` in slot mode only (named in the intent). The Pack tab's stash "room" for a taker (`PackScreen.tsx` 836) uses `loadOf`, already with the switch. The gallery's `PackStandardSpecimens.tsx` calls `carriedLoad` without the switch in coin mode (a specimen, not a screen). Francis: is a grep-based list enough, or does the spec name a test that every caller goes through the module? | for the spec |

## Not checked

The tablet layout, the GM's approval view, the app's loaded fonts (the page uses token stacks). The `impeccable` skill was not installed in this cloud session: the page carries the uiux self-review instead (8 findings).

Docs to update once ruled: arch2-6's visible line (if ⚑ 1 A), `docs/05` (encumbrance in creation), `docs/09`; e.g. "2026-12-02 — [items] decision — the Gear step and the review count the GM's Carrying treasure switch, as the Pack tab does — one load everywhere (arch2-6)".
