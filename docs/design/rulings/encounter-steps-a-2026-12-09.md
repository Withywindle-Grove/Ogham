---
status: pending
milestone: encounter steps loop (loop 6 of Francis's order, 8 Dec), sitting A, 2026-12-09: the encounter run's counter and its rules link, the distance when someone is surprised, the card's results and buttons (feedback F-007, F-009, F-010, F-011, F-012)
absorbed-into: `docs/09-new/claude-project-thread-wmp66n.md` (the 09 lines); `docs/design/mockups/index.md` (page 78, `december/78-encounter-steps-sitting-a.html`, and its pictures). Not yet in 05, 06, 07 or a spec: `/to-spec` writes the spec from this file
supersedes: the Spread pages' 44 by 88 chevron box (fx2-21, page 72); the head's "‹ Back" on the encounter run's sheets (65-12, Close's step back variant); the counter words "An encounter, 1 of 4" (EN3a's ⚑ 1, 2026-12-05; `src/app/EncounterRun.tsx`, `counterWords`); the run-on results line (enc-8, 65-7; `src/modules/expedition/encounterResults.ts`, `resultsLine`) as the card shows it; Message… on the encounter cards (65-2, 65-7, sf-6a)
---

# Encounter steps, sitting A, 9 December 2026

A design sitting in a project thread, Francis with Claude (Opus, as the loop's step 1). One question at a time, each on a decision card. The feedback is in the notes repository (`scratch/feedback/feedback-log.md`, F-007 and F-009 to F-012). Every example here and on page 78 is invented.

## What was found before asking

- **The rule words on each step are pack work.** The sheets already show a step's `text` and `source` from the rules set's `encounterSequence` (enc-13, enc-14; built, `src/app/EncounterRun.tsx`). A count of the packs on Francis's PC (9 Dec, counts only): no rules set in any pack fills `encounterSequence`, and none gives a mode a `distanceRoll`. So F-007 part 1, F-009 part 3 and F-010 need the Pack Creator, not the app.
- **The average and the step of 10 are built.** A mode's `distanceRoll` opens the Distance field at the roll's average and steps by its multiplier (enc-23, G-292; `distanceOf`, `src/modules/expedition/encounterSequence.ts`). Encounter loop B picks the mode by the party's Area while playing point to point (elb-5, EB3). Francis's ruling of 12:03 ("A": a step size and an average per Area kind) is met by those fields; es-1 below adds the one case they miss.
- **The stat line on the card is built.** The Detail row shows a stat line when the packs give the person or creature a stat block (`BookDetailRow`, `src/app/BookDetail.tsx`). The person in F-011's picture has no stat block in either build of the adventure (its `statBlockId` is empty). Pack work: give a stat block where the book prints one.
- **F-007 part 4 (livelier answer buttons)** belongs to the button-look sitting (F-008), which Francis placed before this loop. Page 78 draws the buttons as built.

## Rulings

| Id | Question | Francis | Ruling |
|---|---|---|---|
| es-1 | Encounter distance: use the existing roll field and add an "if surprised" roll? | "Existing roll + surprised roll" (card, 15:49 UTC) | The distance opens from the mode's `distanceRoll` (built). A mode may also carry a second roll, used when anyone is surprised |
| es-2 | Encounter card: drop the Message… button? | "Drop it" (card, 15:50 UTC) | Message… leaves the encounter card. Again joins Done on one row |
| es-3 | (ruled 12:03 UTC in the feedback thread, option A) | "A" | The word "Encounter" in the step's counter opens the setting's encounter rules |
| es-4 | (a comment on picture 78-2, 15:57 UTC) | "move back to somewhere else"; the counter "should be left justified" | ‹ Back leaves the head of the run's sheets for the foot's left; the counter starts the head |
| es-5 | (a comment on picture 78-3, 15:59 UTC, with a picture of a round button) | "i dont want the rectangular outline pagination using something like what i have attached" | The Spread pages' chevrons are round 44 px buttons, everywhere the pages show |

## es-1: the distance when someone is surprised

- **The field** (07, `distanceRollSurprised`, Claude's name for it): a mode may carry `distanceRollSurprised`, in the same form as `distanceRoll` (`<n>d<sides>` or `<n>d<sides> * <multiplier>`). When this run's Surprise answer is Party, the other side or Both, the Distance field opens at its average and steps by its multiplier; the quiet line reads "The average of the roll when someone is surprised. Set it to what was rolled." With Neither, with no Surprise answer in this run (skipped, or the step comes after Distance), or with no `distanceRollSurprised`, the field opens from `distanceRoll` as built, with the built line.
- **Back** (critique finding 2): if the GM goes back and changes the Surprise answer, the field opens again at the other roll's average, unless the GM has typed a number.
- `pack:check` notes a `distanceRollSurprised` it can't read, and one on a mode with no `distanceRoll`. The app rolls nothing with it.
- Picture: 78-2 (tablet), 78-P2 (phone).

## es-2: the card

- **Message… leaves the encounter cards**: the card made at a place (`MetEncounterCard`, `src/app/EncounterMetCard.tsx`) and the check's card (`src/app/EncounterWaiting.tsx`), since both are the one "An encounter" card. To tell the players something, the GM uses the page's own Message. Confirmed by Francis at sitting B (card, 16:32 UTC, "Yes, same as the other card"): on the check's card Reveal… stays, and the row reads Reveal…, Again, Done (not drawn).
- **Again** moves from the end of the results line to the buttons' row, beside Done (F-012). Done keeps the accent once the run has an answer, as built.
- **The results** (F-011): one result a line, in the steps' order, the app's plain name of the step at the left (Surprise, Distance, Initiative, Reaction; critique finding 3: the same on every setting) and the result at the right, in the built words. The distance reads its unit in full ("30 yards"): the list has room. A step skipped in the run is left out (78-5 D). A long result wraps under its own column (78-5 C). Picture: 78-4, 78-P4.

## es-3: the counter and the encounter rules

- **The counter** reads "Encounter, stage 1 of 4" (F-007; Francis's words, sentence case after the comma; shown in capitals as built). Y is the number of steps the run shows (the merged `encounterSequence`, or the four plain steps).
- **"Encounter" is a link** (the Link in text, a 44 px tall target, named "Encounter: read the encounter rules"). It opens the setting's encounter rules over the step, in the built Spread pages pop-up (page 72; "Page 1 of 2", the chevrons, the phone's foot), titled "Encounters", with its source line. It reads the sections the GM reference's Combat panel shows as "Encounters": the rules set's `procedures.encounter`, then its free-form `encounter` (`COMBAT_SECTIONS`, `src/modules/library/gmReference.ts`), top pack first. ✕ or Escape returns to the same step, its answer untouched, focus back on the link (critique finding 5). The pop-up writes nothing.
- **With neither section** in the stack, "Encounter" is plain words, not a link (78-5 A).
- Picture: 78-1, 78-3 (tablet), 78-P1, 78-P3 (phone).

## es-4: Back in the foot

- On the encounter run's sheets, ‹ Back is a plain button at the foot's left (Next, where there is one, at the right); the head holds the counter alone at its left, the heading and ✕ under it. The first sheet has no Back. It does what the built Back does (undoes that step's answer, as built). Only the encounter run changes: Close's step back variant stays where 06 has it on other pop-ups.
- Picture: 78-2, 78-P2.

## es-5: round page chevrons

- The Spread pages' chevrons (06, Spread pages; `src/ui/SpreadPages.tsx`) are a round 44 px button (`--radius-pill`, the control's outline, the chevron centred), in place of the 44 by 88 box, at the sides on a tablet and the PC and in the foot on a phone. Francis's words are about the pagination itself, so this reads as every Spread pages pop-up (the Player tab's class and kindred, creation's panels), not only the encounter rules. Their place past either end stays empty, as built.
- Picture: 78-3, 78-P3.

## F-013 against encounter B's step words (checked for the scene loop, not ruled here)

F-013 (Move on without its second step) goes to the scene loop (7). Encounter B puts two things on that second step: the crossing line "Changes to Wilderness, as The Shingle Beach is played." under "Then" (elb-12, EB7, built on `encounter-loop-b`), and the lock block with "Do they get through?" (elb-6). Without the step, the scene loop's sitting must give both a home: the crossing line can move to the destination's row and stays in the toast (built: "Now exploring by Wilderness."); the lock question is a real choice, so a tap on a locked row still needs its own pop-up. Encounter B is built as specced.

## Page 78

`docs/design/mockups/december/78-encounter-steps-sitting-a.html`: frames 78-1 to 78-5 on the tablet, 78-P1 to 78-P4 on the phone, light and dark; the critique (34 of 40, five findings) and the phone audit are on the page. **Tablet approved by Francis, 2026-12-09 16:01 UTC ("Approve as drawn", card), after his four comments (es-4, es-5, the counter left, the book format); the critique's leans stand. Phone approved by Claude the same day**, with findings 2 and 5 as build rules.

Docs to update (by the spec and docs-sync): 05 (the encounter run, the card), 06 (the encounter run's counter; the card's results list; the Components rows for the Wide pop-up and Spread pages' new user), 07 (`distanceRollSurprised`), `docs/pack-checker.md` (its two notes), 09 (the lines in `docs/09-new/claude-project-thread-wmp66n.md`).
