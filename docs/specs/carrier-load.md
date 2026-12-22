---
status: built, merged 2026-12-03 (PR #408). Sitting B done 2026-12-02 (Francis "yes"; tickets #406, #407). Written by the driver from Francis's `/to-spec` of 2026-12-02. The test seams as Francis gave them, 2026-12-02 ("yes"): seam 1 (one function in the inventory module, one test table), seam 2 (a guard test: no screen works out a load itself), seam 3 (the existing screen tests of the starting gear tally and the creation review)
loop: architecture pass 2, candidate 3 (arch2-1, arch2-2: built first of the three)
rulings: docs/design/rulings/arch-pass-2-2026-12-02.md (arch2-6, corrected by ca-7); docs/design/rulings/arch-carrier-load-2026-12-02.md (ca-1 to ca-7)
intents: docs/intents/2026-12-02-arch-carrier-load.md (accepted 2026-12-02)
mockups: docs/design/mockups/december/59-one-carried-load.html (approved 2026-12-02, ca-6)
order: no file in flight (arch2-2). Shares no file with setting-format, supplement-switches or place-words
estimate: 2 / 3 / 4 builder turns, low / likely / high, before review rounds
---

# Spec: one carried load

## Problem Statement

A carrier's load is worked out in six places. Each place picks the lines that count, the armour worn and the GM's Carrying treasure switch on its own. Three of them (the Pack tab, the character overview, the sheet's speed) pass the GM's switch. Three do not: the starting gear tally, the creation review's Gear card, and travel's speed in slot mode.

So in armour mode, when the GM has set a character's Carrying treasure switch, a player making that character sees a different move on the two creation screens than on the Pack tab. The difference can go either way (ca-7): the switch can be on with no treasure (slower on the Pack tab) or off with much (faster). Worn armour is already counted everywhere (ca-7).

A comment says three places read the module's own sum; only travel does.

## Solution

The inventory module answers one question, "this carrier's load", in one function. It takes the pack's lines, the carrier, the rules, the campaign's mode and the GM's switch. Inside it: the carrier's own lines, approved only, not kept apart (animals, vehicles), the armour worn, and the switch. Every screen asks that function. No screen picks lines or reads the armour itself.

What a player sees (page 59):
- **The starting gear tally:** when the GM has set the switch, the load reads as the Pack tab's does: "Carrying treasure, the GM's call" or "Not carrying treasure, the GM's call", and, when the rules would say otherwise, "The rules suggest …" (ca-1).
- **The creation review's Gear card:** when the GM has set the switch, the line names it: "12 items, Move 3 paces, carrying treasure (the GM's call)" (ca-2). Without the switch, the line is as today.
- No note about the change (ca-3). Without the GM's switch, nothing changes on any screen.

## User Stories

1. As a player making a character in armour mode, I want the starting gear tally to show the same move as my Pack tab, so that I plan my gear on the real number.
2. As a player, I want the tally to say "the GM's call" when the GM has set Carrying treasure for me, so that a move that looks wrong for my pack explains itself.
3. As a player, I want the tally to say what the rules would suggest when the GM's call differs, so that I know the GM chose it.
4. As a player whose GM switched Carrying treasure on while I carry no treasure, I want the tally to show the slower move, so that I am not surprised at the table.
5. As a player whose GM switched Carrying treasure off while I carry 999 coins' weight of treasure, I want the tally to show the faster move, so that the screens agree.
6. As a player reviewing my character, I want the Gear card's move to match the Pack tab, so that what I send to the GM is right.
7. As a player reviewing my character, I want the Gear card to name "carrying treasure (the GM's call)" only when the GM set it, so that the usual line stays short.
8. As a player with no GM switch set, I want every screen to look exactly as it does today, so that nothing moves for no reason.
9. As a player in slot or coin mode, I want my load unchanged, so that the change touches only what the switch touches.
10. As a GM, I want the switch I set on one character to count on every screen that character's player sees, so that I set it once.
11. As a GM travelling in slot mode, I want each traveller's speed to come from the same load as their Pack tab, so that the party's pace is right.
12. As a player, I want a one-off waiting for the GM's approval to count for nothing on every screen, as on the Pack tab, so that the tally does not jump on approval in one place only.
13. As a player, I want animals and vehicles kept out of my load on every screen, so that a mule does not slow me.
14. As a builder, I want one function to call for a carrier's load, so that a new screen cannot forget the armour or the switch.
15. As a reviewer, I want a test that fails when a screen works out a load itself, so that the rule holds without a grep by hand.

## Implementation Decisions

- **C-D1. One function, "this carrier's load", in the inventory module.** It takes the pack's lines (all of the campaign's, or already the carrier's), the carrier's id, the encumbrance rules, the mode and the GM's Carrying treasure switch (`null` follows the pack). It returns the existing `CarriedLoad`. Inside: the carrier's own lines, `approved` only, not kept apart (`isSeparate`), turned into load lines; the armour worn (`wornArmour`); the switch. It replaces `actorLoad`, whose comment ("The Pack tab, the sheet's Movement and travel all read this") is wrong today.
- **C-D2. Every screen asks C-D1:** the Pack tab (its own pack and a taker's room on the stash's screen), the character overview, the sheet's speed hook, the starting gear tally, the creation review's Gear step, and travel's speed. Each keeps loading the switch where it already does; the starting gear tally and the creation review's Gear step load it too, with the pack (`loadTreasureSwitch`, the same read the overview uses).
- **C-D3. `carriedLoad` stays** as the module's inner rule, called only inside the inventory module and by the gallery's two specimen pages (they draw fixed loads, not a carrier's).
- **C-D4. The tally (ca-1)** passes the switch to the load summary as the character overview does (the GM's switch, no Switch button). The summary's existing words do the rest: "the GM's call", and "The rules suggest …" only when the switch differs from what the rules see. No new words.
- **C-D5. The review's Gear card (ca-2):** the Gear summary line gets ", carrying treasure (the GM's call)" or ", not carrying treasure (the GM's call)" after the move, only when the switch is set and the mode is armour. Otherwise the line is as today. The words are the summary's own, lower case after a comma.
- **C-D6. No stored data changes; no migration.** The database's own sum (`private.load_tier_words`) is read, not changed; it already counts the switch.
- **C-D7. Hard rule 8:** the load stays an integer, as today.

## Testing Decisions

A good test asks the function or the screen what a person would see, never which helper ran. Each test states its purpose as a plain sentence first.

- **Seam 1, the module (one test table).** C-D1 in armour mode with the switch on, off and unset, each with and without treasure; worn armour light and heavy; a one-off waiting for approval; an animal kept apart; another carrier's lines left out; slot mode and coin mode unchanged from `carriedLoad`'s own answers. Prior art: the encumbrance tests and `packLoad.test.tsx`.
- **Seam 2, the guard (ca-5).** A test reads the source of `src/` and fails when `carriedLoad` is called outside the inventory module and the gallery's two specimen pages, and when a screen filters lines by `approval` and `isSeparate` to make a load. Prior art: the repo's other source-reading guard tests (`packCache.test.ts`, `noMiddleDot.test.tsx`).
- **Seam 3, the screens.** The existing component tests of the starting gear tally and the creation review gain: with the GM's switch set, "the GM's call" shows (ca-1, ca-2), and the move follows the switch; with no switch, the output is unchanged. Prior art: `loadSummary.test.tsx`, `burdenPopUp.test.tsx`.
- **Pictures.** The gallery pictures do not change (no specimen draws a switch on these two screens). The layout specs of the starting gear and the review run unchanged; a picture that moves is a departure.

## Out of Scope

- The load tiers' words, and the database function.
- Any other count that looks alike (money, slots of a container).
- The GM's approval view: it does not draw the Gear summary (ca-4).
- A note about the change (ca-3).
- Where the switch is set (the Pack tab's Switch, eq-3): unchanged.

## The parts it relies on (scout, 2026-12-02)

Paths are under `src/`.

| Part | Where it lives |
|---|---|
| carriedLoad | encumbrance.ts near :325 |
| wornArmour | encumbrance.ts near :315 |
| toLoadLine | encumbrance.ts near :382 |
| isSeparate | packView.ts near :30 |
| actorLoad | packView.ts near :247 (only caller travelView.ts near :95) |
| loadTreasureSwitch | treasureSwitch.ts near :42 |
| loadTreasureSwitches | treasureSwitch.ts near :35 |
| LoadSummary's treasure prop | LoadSummary.tsx near :50 (TreasureControl, gmSwitch/onSwitch near :17-18) |
| "the GM's call" | LoadSummary.tsx near :26 |
| "The rules suggest" | LoadSummary.tsx near :32 |
| gearGroups | creationReview.ts near :197 (sole caller Characters.tsx near :1156) |
| the tally's load | StartingGear.tsx near :355 |
| the review's Gear step load | Characters.tsx near :1147 |
| useCarriedLoad | useCarriedLoad.ts near :22 |
| the overview's load | CharacterOverview.tsx near :102 |
| the Pack tab's loadOf | PackScreen.tsx near :270 |
| the gallery specimens | PackLoadSpecimens.tsx near :95, PackStandardSpecimens.tsx near :190 |
| tests | loadSummary.test.tsx, burdenPopUp.test.tsx, packLoad.test.tsx, encumbrance.test.ts |
| prior art for the guard test | packCache.test.ts near :147, noMiddleDot.test.tsx near :10 |

## Further Notes

- The latent gap in travel (slot mode only, where the switch has no effect) closes as a side effect; nothing visible changes there.
- Candidate 7's rule (cs-38) applies once its shared keyed read exists; this spec does not wait for it.
