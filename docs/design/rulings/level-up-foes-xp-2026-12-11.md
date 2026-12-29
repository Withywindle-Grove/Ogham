---
status: absorbed
milestone: level-up loop (spec `docs/specs/level-up-loop.md`, parent #817), two pieces ruled during the build, 2026-12-11: foes' XP when an encounter card closes (LU3's ⚑ 1), and the player's way into where-from (LU5's ⚑ 1)
absorbed-into: `docs/specs/level-up-loop.md` (Solution, user stories 6, 7 and 28a, the commands, the screens, ticket LU13, #1090); `docs/09-new/claude-project-thread-8orjs8.md` (the 09 lines); `docs/design/mockups/index.md` (page 86, `december/86-foes-xp-and-last-share-out.html`)
supersedes: lu-2's "when the fight or encounter ends" as the moment foes' XP is added, until a fight end is built (it adds its own); the spec's "`xp.addToParty` (the system at an encounter's or fight's end)"
---

# Foes' XP at an encounter card's close, and Last share-out, 11 December 2026

Francis ruled two ⚑ of the level-up loop's build on cards in the level-up driver's thread at 10:42 UTC, against the lean on the first. A design thread drew page 86 and asked one question on a card; Francis answered "Approved" at 10:50 UTC, read as option A and the page as drawn. Every example here and on page 86 is invented.

## What was found before drawing

- No command ends a fight or an encounter (LU3, #826, ⚑ 1: callers of an end command, 0). An encounter card is closed by Done (`encounter.dismiss`, logged, Undo brings the card back).
- `foesXpOf(statBlock, count)` (LU3, `src/modules/characters/partyXpRead.ts`) reads a stat block's XP times a count, null where it can't. `xp.addToParty` (LU2, LU3) adds one line, logged, undoable.
- A card's count may be a fixed number or dice ("1d4"; `MEET_DICE_COUNT`).
- 05's M6 outcomes (Fight · Talk · Avoid, and "XP for foes outwitted") are not built; no pack carries a field that says whether foes got past pay.

## The rulings

| Id | Ruling | Francis |
|---|---|---|
| lu-33 | Foes' XP goes into party XP **when an encounter card closes**, on either card (a hit's, or one made at a place). A fight's own end, when it is built, adds its own | card, 10:42 UTC ("when an encounter card closes") |
| lu-34 | **Done asks, once an answer stands.** On a card whose run has an answer and at least one foe whose XP the pack gives, Done opens **Foes' XP** (86-A2): one row a kind of foe, its XP each, **How many** (the card's fixed count; a dice count at its average, rounded down, with the quiet line "Average of 1d4. Set it to how many."; dice entry A), the row's XP; the pack's own words on which endings pay (the `note` of the `foes` entry in `xp.sources`, LU1) and the source line as the Party XP pop-up has it (LU3); with no words, neither; **No XP** and the accent **Add N XP**. ✕ keeps the card open. The GM decides from the pack's words; the app never decides how it ended (option A; B, Beaten · Got past · Neither, not chosen) | card, option A; "Approved" |
| lu-35 | **Add N XP** closes the card as Done does and adds one line to party XP, source foes, its words the foes and counts ("Bog lurker ×2", kinds joined by commas), from the card. The toast "Added 70 XP to party XP." with Undo takes the line out; the card's own log line brings the card back, as built. **No XP** closes the card and adds nothing | "Approved" (86-A3) |
| lu-36 | **Done closes as today** when the card has no answer yet, or no foe on it has XP the pack gives. A foe with no XP in the pack is listed with "No XP in the pack" and counts 0 (86-A4); the GM gives it by hand (Give XP or a level…) | "Approved" (86-A4) |
| lu-37 | **Last share-out**: under the Party XP row in the Player tab's level block, the row "Last share-out, +77", its day and place under it ("Day 14, in Brindle"), opening the where-from pop-up (LU5, 75-B3) for this character's last share. It shows after the character's first share-out and stays until the next one replaces it; with the share-out undone, the one before, or none. It shows while Party XP is 0 (86-C2). The GM sees it on any character they open | card, 10:42 UTC (the row); "Approved" (86-C1 to C4) |

The phone frames (86-P1 to P3) were approved by Claude after the audit: no overflow at 375 px, every target 44 px or more and 8 px apart, Foes' XP as a sheet from the foot with No XP and Add on one row. (86-P1: since #2477, 29 December, a row takes two lines on a phone.)

## Open

- Nothing waits for a ruling. Critique findings 1 to 5 on page 86 stand as their leans: one more tap on a played card is worth it; a foe's name in a party XP line reaches the players (they met them); a card closed without a run asks nothing; partly beaten foes are set with − and +; Last share-out stays.
