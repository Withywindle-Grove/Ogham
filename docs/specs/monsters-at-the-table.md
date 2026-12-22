---
state: PAUSED until the new Scene (`docs/intents/2026-12-21-scene-build.md`) is live (Francis, 2026-12-22). Then he approves new pictures of it on the new encounter panel. The finished work (MT-1, #577) and the rules here stay; the frames below are on the old encounter card.
status: written 2026-12-04 (Francis typed `/to-spec` in the driver's session). Tickets redone 2026-12-11 after the design check (Francis, card "Approve as drawn", 13:37 UTC): MT-1 #577, MT-2 #578 (Home One), MT-3 #579, MT-4 #580, MT-5 #581, MT-6 #582 (edited in place), MT-7 #1104, MT-8 #1105 (Home One), MT-9 #1106, MT-10 #1107 (new), sub-issues of #576 with native blocked-by links. Sitting B answered 2026-12-04: ⚑ 1, 2, 3 and 5 "Yes"; ⚑ 4 and 6 stand as written. Builds once the design check of 11 Dec is done (Francis, 10 Dec; mdc-8). Design check of 11 Dec CLOSED 13:45 UTC: docs/design/rulings/monsters-design-check-2026-12-11.md (mdc-1 to mdc-26). It adds pieces G (the monster's picture) and H (the players' view of foes) and changes A, D, E and F
loop: design area 1 (page 63), the first of the four areas Francis picked on 4 Dec
rulings: docs/design/rulings/design-63-monsters-at-the-table.md (m63-1 to m63-10); the pack rulings S5-F1 A (hit points: dice and average) and S6-F1 A (a row naming a family: the GM taps one), both 2026-12-04, quoted in the intent
intents: docs/intents/monsters-at-the-table.md
mockups: december/63-monsters-at-the-table.html. Tablet frames 63-2, 63-5 (Q) and 63-6 approved by Francis 2026-12-04 as drawn. 63-1, 63-3 and 63-4 approved 2026-12-04 as first drawn, then redrawn (m63-6, m63-8); 63-1 (B), 63-3, 63-4, 63-10 and the new 63-11 approved by Francis at sitting B, 2026-12-04 (⚑ 1). Phone frames 63-7 to 63-9 approved by Claude 2026-12-04 after the impeccable audit and four fixes (ruled 2026-12-03: phone layouts are Claude's; m63-12). Design check: tablet frames 63-12, 63-13, 63-16, 63-17, 63-18 and 63-20 approved by Francis 2026-12-11 13:29 UTC, 63-15 at 13:07 UTC; phone frames 63-14, 63-19, 63-21 approved by Claude 2026-12-11 after the audit (mdc-26). Where 63-12 to 63-21 differ from 63-1 to 63-11, the newer frames win
order: if time runs short, cut piece E (the foes on the card) last but one, and never cut A without B
---

# Spec: monsters at the table

**App-wide rules (`redraw-17-dec`).** Page 63 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: on the encounter card, Reveal, Message and Done are one group; Add foes and Change are one group; Average and Roll each have icons (Add foes sword-brandish, Change easel, Reveal eye, Again rolling-dice-cup, Message messages, Done check-mark, Average scales, Roll each rolling-dices). "Only you see hit points", "Players see a foe's word once its eye is open", "An empty box takes the average" and the family row's source go behind ⓘ (63 as redrawn). Story 13's "keep their places" holds on a tablet; under 352 px the card's answers stack as a group (09 `la-1130-icon-left`). Waiting for you moves to the Notices button (#1297, page 92, `redraw-17-dec`: built before this loop's screens): where this spec says the GM answers in Waiting for you, the card lands in Notices; the frames move there once Francis answers page 92.

Design area 1 of the four Francis picked on 4 December ("Monsters at the table, Magic items, Travel and options, Character growth"). Francis typed `/to-spec` for it on 4 December, after the redrawn tablet frames of page 63.

This spec changes the database in piece D (the foes on a card, their eyes, the players' reader) and maybe in piece G (where a stat block's picture is stored, if a map's storage cannot hold it); the ticket step decides, each migration on Home One. It runs on the test project first. The push to the main project is Francis's. Every example is invented.

## Problem Statement

**A row that names a family links to nothing.** Some encounter rows name a family ("Reed drake") where the bestiary has several kinds under it ("Reed drake, hatchling", "Reed drake, young", "Reed drake, grown"). The GM must pick one. Today the row shows the printed name and links to no stat block, so the GM searches for the kind by hand.

**Adding foes means paperwork.** A stat block in the new setting pack gives its hit points as dice and an average ("2d8+1 (10)"). The GM who adds three Mudlings from an encounter must work out each one's hit points on paper, and then keep their damage on paper too. Nothing on the encounter's card holds them.

**Some stat lines cover a range of Hit Dice.** One line can stand for a creature with 4, 8 or 12 Hit Dice. The app cannot give dice or an average until the GM picks one, and today nothing asks.

## Solution

**A row that names a family lists its kinds on the card.** Under "One of these, 1d4. Tap the kind that came." each kind is a row the GM taps to pick, with an ⓘ that reads its stat block without picking. After the tap the list folds to that kind's Detail row, a toast says "Picked Reed drake, grown." with Undo, and the picked line says "One of 4 kinds." "Change" opens one pop-up with the table's rows and, under the ticked row, its kinds.

**"Add foes" on the card.** On the picked line, beside Change (mdc-20; no ellipsis), one button opens the Add foes sheet at its step after picking: how many (a stepper starting at the count's average, the dice named), then one Average stepper per foe (mdc-14): it starts at the average ("Average."), and a tap on the number or on − and + sets the rolled number ("Rolled."). The accent button names the result: "Add 3 Mudlings".

**A range of Hit Dice asks first.** For such a line the sheet asks "How many Hit Dice?" with one tap per choice the pack names; the dice and the average follow from the setting's monster hit die.

**The foes stand on the card.** After adding, the foes stand under the kind's Detail row, numbered, each with its hit points as "N of M" beside a bar. Each also has a word for its state: Unhurt, Hurt (more than half left), Badly hurt (half or less), Down (0) (mdc-15). A tap on one opens the Damage pad. Each foe has the standard eye (mdc-22): a foe is added hidden; once the GM opens its eye, the players see that foe and its word on their Scene, never its hit points (63-20, 63-21). The fight screens will take the foes over when they are built.

**The monster's picture and the book's entry.** Where the pack gives a stat block a picture, its Detail row and its pop-up show it small; a tap opens it full size: the picture fills the width, and one bar under it holds the name, zoom out, zoom in, the eye (GM only) and ✕ (mdc-16, mdc-21, mdc-25; 63-17 to 63-19). The eye shows the picture on the players' screens as a place's pictures are shown. The pop-up ends with **From the book**, the stat block's whole entry in the book's words, with its source line (mdc-17).

## User Stories

1. As a GM, I want a rolled row that names a family to list its kinds on the encounter's card, so that I can pick the kind that came without searching.
2. As a GM, I want one tap on a kind to pick it, so that the pick costs no more than one tap.
3. As a GM, I want the ⓘ on a kind to show its stat block without picking it, so that I can compare kinds before I choose.
4. As a GM, I want the row's count dice ("1d4") said with the words above the kinds, so that I know how many came while I pick.
5. As a GM, I want the list to fold to the picked kind's Detail row, so that the card goes back to the look I know.
6. As a GM, I want a toast with Undo after the pick, so that a wrong tap costs one tap to take back.
7. As a GM, I want the picked line to say "One of 4 kinds.", so that I remember the row named a family.
8. As a GM, I want "Change" to show the table's rows and, under the ticked row, its kinds, so that I can fix a wrong row or a wrong kind in one place.
9. As a GM, I want the pop-up from "Change" to open at the ticked row, so that the kinds are in view without scrolling.
10. As a GM, I want a family of 9 kinds listed in full, so that no kind hides behind "more" while I choose.
11. As a GM, I want a kind my packs lack to say "Not in your packs: <id> (<pack>)" in its place, with no tap, so that I know why I cannot pick it.
12. As a GM, I want a row whose kinds are all missing to show only the lines, without "Tap the kind that came.", so that the card does not ask for a tap that cannot work.
12a. As a GM, I want Start encounter to show only once a kind is picked, so that the encounter's steps name the kind that came (mdc-10).
13. As a GM, I want Reveal, Again and Done to keep their places and never wait for a pick, so that the card works as before (mdc-1).
14. As a GM, I want "Add foes" on the picked line beside Change (mdc-20), on a table's card and on a card made at a place (mdc-11), so that I can add the foes from the encounter itself (mdc-11).
15. As a GM, I want the Add foes sheet to open at its step after picking, so that I do not pick the creature twice.
16. As a GM, I want "How many" to start at the average of the row's count dice, or at the fixed count, so that one tap adds the usual number.
17. As a GM, I want the count dice named beside the stepper ("1d6, rolled at the table"), so that I can roll them and set the number.
18. As a GM, I want each foe's hit points as an Average stepper that starts at the average ("Average."), so that one tap adds the foes with their average hit points (mdc-14).
19. As a GM, I want to tap a foe's number and type what I rolled, or step it with − and +, and see "Rolled.", so that I set each roll without another screen (mdc-14).
20. (Gone: the boxes and their focus, m63-4, superseded by mdc-14.)
21. (Gone: an empty box, superseded by mdc-14.)
22. As a GM, I want a line to say what will be added before I tap ("Each Mudling has 10 hit points."), so that I know the result.
23. As a GM, I want the accent button to name the result ("Add 3 Mudlings"), so that the tap says what it does.
24. As a GM, I want a line over a range of Hit Dice to ask "How many Hit Dice?" first, with one tap per choice the pack names, so that I cannot pick a figure the book does not allow.
25. As a GM, I want "Add" tapped before the Hit Dice are picked to say "Pick the Hit Dice first: 4, 8 or 12." in a line by the button, so that the button explains itself and is never greyed.
26. As a GM, I want the dice and the average to follow from the Hit Dice I pick, so that I do no arithmetic.
27. As a GM, I want a stat block with dice and no printed average to have the app work it out, rounded down, and say so, so that Average still works.
28. As a GM, I want a stat block with a fixed number of hit points to need no roll, with "Set by hand" for boxes, so that I can still change one.
29. As a GM, I want a stat block whose page says its hit points vary to show its own words with an ⓘ, and boxes, so that I follow the book.
30. As a GM, I want a foe added with an empty box on such a block to have no hit points set ("Set max"), so that nothing is invented.
31. As a GM, I want a 0 typed in a box to be kept and said, never blocking, so that I can add a foe that is already down.
32. As a GM, I want a row naming two kinds to show one section per kind and one button for all, so that one tap adds the whole encounter.
33. As a GM, I want the pop-up to stay open with what I typed when the save fails or I am offline, and to say "Couldn't add the foes. Nothing was added. Tap Add 3 Mudlings to try again.", so that I lose nothing.
34. As a GM, I want a loading state while the stat block is read, so that I never see a half-drawn step.
35. As a GM, I want the foes to stand on the card under their kind's Detail row, numbered, each with "N of M" and a bar, so that I track their damage without paper.
36. As a GM, I want a tap on a foe to open the Damage pad, so that I change its hit points in the way I already know.
37. As a GM, I want numbering to carry on when I add more foes of a kind, so that "Mudling 4" never repeats "Mudling 1".
38. As a GM, I want unhurt foes past the fourth to fold into "8 more unhurt", so that twelve foes do not fill the card.
39. As a GM, I want a toast "Added 3 Mudlings." with Undo, so that one tap takes the add back.
40. As a GM, I want "Add foes" to stay after adding, so that I can add more.
41. As a GM, I want Done to close the card and the foes with it, with Undo, as Done does today, so that nothing new is asked of me.
42. As a player, I want never to receive a foe's hit points or the picked kind, so that hidden means hidden.
42a. As a GM, I want each foe on the card to show a word for its state (Unhurt, Hurt, Badly hurt, Down) beside its bar and "N of M", so that I read the fight at a glance (mdc-15).
42b. As a GM, I want an eye on each foe, closed when the foe is added, so that I choose which foes the players see (mdc-22).
42c. As a player, I want to see each foe the GM has shown, with its word and never its hit points, on my Scene, so that I know how the fight goes (mdc-15, mdc-22; 63-20, 63-21).
42d. As a GM, I want the monster's picture small on its Detail row and in its pop-up when the pack has one, and full size on a tap, with zoom and ✕, so that I can show the table what came (mdc-16, mdc-25).
42e. As a GM, I want the standard eye on the picture to show it on the players' screens, so that sharing is one tap (mdc-21).
42f. As a player, I want a picture the GM showed to open full size with zoom and ✕, closing on my device only, so that I can look at it (63-19).
42g. As a GM, I want the stat block's pop-up to end with the book's whole entry and its source, so that I read the book's words without the book (mdc-17).
42h. As a GM, I want Foes' XP to count the foes I added on the card and did not undo, per kind, so that I never count them twice (mdc-19, lu-34).
43. As a GM on a phone, I want the same card and sheet at 375 px (the sheet from the foot, each control under its words, the accent full width), so that I can run it on a phone.
44. As a pack maker, I want a row to name a family with `statBlockOneOf`, so that the card can list its kinds.
45. As a pack maker, I want a stat line over a range of Hit Dice to name its choices, and a setting to name a monster's hit die, so that the app gives dice and averages without parsing the book's notation.
45a. As a pack maker, I want a stat block to carry its picture (`imageId`) and its whole entry (`spread`), so that the app shows both.
46. As a pack maker, I want `pack:check` to note a `statBlockOneOf` id the packs lack and a malformed choice, so that I fix them before import.

## Implementation Decisions

**Pieces.** Eight, by what they change (G and H from the design check of 11 Dec). The ticket step sizes and splits them.

- **A. The pack format (07) and its readers.** Data and logic only.
  - A row may carry `statBlockOneOf: [ids]`: one of these kinds came (S6-F1 A). A row carries at most one of `statBlockId`, `statBlockIds` and `statBlockOneOf`; `pack:check` warns on more than one. The row's `count` stays the row's.
  - A stat block may carry `hitDiceChoices`: the Hit Dice a range line allows, each an entry `{ "count": 4, "add": 0 }` (integers, hard rule 8; `add` optional). A rules set may carry `monsterHitDie` (`"d8"`). The names are the spec's; the docs-sync writes them into 07 with invented examples. Where `hitDiceChoices` is present, the app ignores `hp` and `hpAverage` on that block.
  - A stat block may carry `spread: { "blocks": [ … ] }`, its whole entry in the book's words and order, as a class's `spread` is (07, rule text in blocks; mdc-17). The name is Claude's (one shape, already in the format). `imageId` on a stat block is already in the format (07, images).
  - The table reader (the expedition module's row reading) gains the one-of list beside `creatures`. One function works out a block's hit-points plan (below); the sheet and the foes on the card both use it (one shared rule, one function).
  - `pack:check` notes an unknown id in `statBlockOneOf` (as it does for `statBlockIds`), a `hitDiceChoices` entry that is not a positive integer count, and `hitDiceChoices` in a pack whose setting names no `monsterHitDie`.
- **B. The card's One of** (m63-1, m63-2, m63-8; frames 63-1, 63-2, 63-7). The Encounter waiting card's variant **One of**: the heading words, each kind an Option row (pick variant) with one quiet line (level and hit points) and an ⓘ that opens the Detail row's pop-up. The pick folds the list to the kind's Detail row with the count; "One of N kinds." joins the picked line. A missing kind draws as a missing creature does today.
- **C. "Change" with kinds** (m63-8; frames 63-11, 63-10). The table's pop-up as built, with the picked row's kinds under it when that row has `statBlockOneOf`, the picked kind ticked (✓ and the 2 px edge). A tap on another kind picks it and closes the pop-up, with the toast and Undo. A tap on another row picks that row as today and clears the kind; where the new row names a family the card lists its kinds again. No accent button; ✕ closes with nothing changed. What each tap does is drawn, not ruled: ⚑ 2.
- **D. Storage and commands** (m63-3; hard rules 3, 4, 5).
  - The picked kind is stored with the waiting encounter, the GM's alone, never on the check's result (players can read parts of a check's result). It names the row it was picked for; a row changed after the pick hides the old pick (it is not erased).
  - The foes on a card are stored in their own rows, tied to the waiting encounter, readable and writable by the campaign's GM only (row-level security as `waiting_encounters` has it). Each foe: its stat block id (and pack), its kind's name as added, its number within the kind, its maximum hit points (empty for "Set max"), its current hit points, `shown` (false when added; mdc-22), and `undone`. Hit points are integers, 0 allowed.
  - The players read the shown foes through a reader that returns, per shown and not undone foe, its kind's name, its number and its state word, worked out on the server from current and maximum hit points (Unhurt: all; Hurt: more than half; Badly hurt: half or less; Down: 0; no maximum: no word). Hit points never leave the database for a player (hard rule 5; mdc-15).
  - Commands, each with `can(user, command, target)` (the GM of the campaign) and an event: `encounter.pickKind` (the kind, for the row now picked), `encounter.addFoes` (a kind, a count and each foe's maximum; numbering carries on from the highest number of that kind on the card, an undone foe's number included), `encounter.foeHp` (a foe's current or maximum hit points, from the Damage pad or "Set max"), `encounter.showFoe` (a foe's eye, open or shut). Undo of each is a reversing event (an undone add marks its foes `undone`). None is in the campaign's log: the card is the GM's alone. Each adds its allowed and not-allowed cases to the permission cases.
  - One migration on the test project first. Nothing is dropped or renamed.
- **E. The foes on the card** (m63-3; frames 63-5 Q, 63-6, 63-9). The Foe group's variant **on the card**: under the kind's Detail row, numbered foes with the HP bar, the state word (mdc-15) and "N of M" (the continuous bar past 100), and the standard eye (`EyeToggle`, mdc-22) at the row's end (frames 63-13, 63-14 win over 63-5 Q and 63-6), "Set max" for none set, unhurt foes past the fourth folded into "N more unhurt", and "Only you see hit points." A tap on a foe opens `DamagePad` for that foe. Done closes the card as today; the foes stay stored with it.
- **F. Add foes from a card** (m63-4, m63-5, m63-6, m63-10; frames 63-3, 63-4, 63-8). The Add foes sheet's variant **from a card**, a Wide pop-up on a tablet and a Sheet from the foot on a phone, opened at its step after picking: the kind and where it came from; How many (a Stepper from the count dice's average rounded down, or the fixed count); Hit points as one Average stepper per foe (06, Components; `useAverageField`, `AverageStepper`; mdc-14, frame 63-15; Average · Roll each and the boxes go); the quiet line; the accent "Add N <name>". Its states are frame 63-4's F and H to P. A blocked Add says why in a line by the button (the line in a pop-up, m63-10). The sheet's search, Encounters and Bestiary sections, Modifications and More options are M6's and not built here. "Add foes" sits on the picked line beside Change, on the table's card and on the card made at a place (mdc-11, mdc-20; frames 63-12 B, 63-13).
- **G. The monster's picture** (mdc-16, mdc-21, mdc-25; frames 63-17 to 63-19). The importer reads a stat block's `imageId` and stores its picture as it stores a map's (new: today it reads maps' pictures only). The Detail row shows it small at the left (a tap on it opens it full size; a tap on the rest opens the pop-up); the pop-up shows it beside the block with the standard eye. Full size: the picture fills the width, as large as it goes without cropping, pinch zoom; one foot bar: the name, zoom out, zoom in, the eye (GM only, bare, as `EyeToggle`), ✕. The eye shows the picture to the players as a place's pictures are shown today; a player's full size has the same bar without the eye, and ✕ closes it on that device only. No picture in the pack: the row as today. The pop-up ends with **From the book**: the block's `spread` in the book face, then its source line (mdc-17; 63-17 H).
- **H. The players' view of foes** (mdc-15, mdc-22; frames 63-20, 63-21). On the players' Scene, a card per kind with a shown foe: the kind's name, each shown foe's name and number, and its word. Nothing when no foe is shown. It reads piece D's players' reader only.

**The hit-points plan** (one function, piece A; used by F and E). From a stat block and the setting's `monsterHitDie`:

```
type HpPlan =
  | { kind: 'dice'; dice: string; average: number; averageWorkedOut: boolean } // "2d8+1", 10
  | { kind: 'fixed'; value: number }                                           // a fixed number
  | { kind: 'choose'; choices: { count: number; add: number }[]; die: string } // asks "How many Hit Dice?"
  | { kind: 'varies'; words: string }                                          // hpVaries: the entry's words, boxes
  | { kind: 'none' }                                                           // nothing to go on: boxes, "Set max"
```

A picked choice turns `choose` into `dice` (count × die + add, its average rounded down). An average the block does not print is worked out and rounded down, and `averageWorkedOut` makes the sheet say so (state J). The app never rolls.

**The Monster HP setting** (05, M6-4) does not exist in the code. Average is first and chosen; the setting, when M6 builds it, decides the default. Its Roll once option goes with m63-6.

**Foes' XP** (lu-34, the level-up loop): where foes were added on the card, its How many starts at the number added and not undone, per kind (mdc-19). The level-up loop's Foes' XP reads piece D's foes for it.

**Where the foes go later.** When the fight screens are built, a fight started from this card takes these foes as its foe group. That is M6's; nothing here starts a fight.

**Docs.** The docs-sync of this spec writes: 05 (the foes' words and eyes, the players' view, the monster's picture and From the book; Encounter waiting: a row naming a family, Change, Add foes and the foes on the card; Add foes: Average · Roll each, boxes in the pop-up, How many Hit Dice from the pack's choices), 04 (the picked kind and the foes on a card), 03 (the GM alone reads them), 06 (the three variants and the nine words; the Code columns as each piece builds), 07 (the three fields), 08 if M6's order changes, and the 09 lines in `docs/09-new/design-63-monsters-at-table.md`.

**The pack's side.** The Pack Creator's scripted pass writes `statBlockOneOf` on the 18 family rows, `hitDiceChoices` on the 10 range lines (and the four elementals) and `monsterHitDie` on the setting, in the private pack, after piece A merges, in pack pass 2 (mdc-12). It is not a ticket of this spec.

## Testing Decisions

**What makes a good test.** It drives the app as the GM does (taps, typing) and checks what the GM and a player see, or what the database lets each read. It never reaches into a component's state or a module's private function.

**The seams.** Three, all existing:

1. **The app against the stand-in database** (`createFakeDb`, rendering `Root`), as `src/app/encounterWaiting.test.tsx` does today. Most of the spec is tested here: the One of list, the pick and its Undo, Change with kinds, Add foes from a card with each of 63-4's states, the foes on the card, the Damage pad on a foe, Done with foes. One test also checks that a player's device receives no foe and no picked kind; another that a shown foe reaches a player with its word only, and a hidden one not at all.
2. **The database tests** (`supabase/tests/`, `npm run test:db`): a player cannot read or write the foes or the picked kind; the GM can; a foe's hit points are integers and never below 0; an add's Undo marks its foes undone and erases nothing; the players' reader returns shown foes' words and no hit points, and nothing for a hidden or undone foe. The logged-commands check stays green (no new logged command).
3. **The pure functions** (Vitest): the row reader with `statBlockOneOf`, the hit-points plan for each of its five kinds and for a picked choice, the numbering that carries on, and `pack:check`'s three new notes. Invented packs only (hard rule 2).

**Layout checks** (`npm run test:layout`, at most `--workers=2`): the card with 9 kinds and an 87-letter name at 375 px and on a tablet; the sheet with 12 Average steppers of a long name (63-15 F); the foes with all four words, eyes open and shut; the picture full size, tall and wide, with its foot bar at 375 px (63-19); the players' foes card (63-21); the foes on the card with 0 of 58 and 640 of 999; 44 px targets; light and dark. The Damage pad opened from the card is a pop-up inside a card, so it uses `SheetScope.Provider value={false}` where it opens from a sheet, with a layout check (Things Claude gets wrong).

**Prior art.** `src/app/encounterWaiting.test.tsx` (the card); `src/modules/expedition/rowCreatures.test.tsx` (a row's creatures); `src/modules/fight/engine.test.ts` (numbering across Add foes); `supabase/tests/` for `waiting_encounters`; `src/testing/permissionCases.ts`.

## Out of Scope

- Starting a fight, the fight screens and the Foe group's other parts (statuses, notes, triggers, morale): M6.
- Adding a monster ad hoc from any table or bestiary (Francis's comment on 63-12): later, with the combat loop (mdc-18).
- The Add foes sheet's search, Encounters and Bestiary sections, Modifications, More options (leader, hidden, arrives later), and sides: M6.
- The Monster HP campaign setting: M6.
- "Add foes" as a main button of the card (m63-9): with the fight screens' drawing.
- A row naming a band of adventurers (S6-F2 A): built already, unchanged.
- Morale's limits (S4-F8 B): with encounters' fights.
- Writing the new fields, the stat blocks' pictures and their `spread` into the private pack (pack pass 2, mdc-12): the Pack Creator's, after piece A.
- Any other design area (magic items, travel and options, character growth).

## Further Notes

**For sitting B (⚑), answered 2026-12-04:**
1. **The redrawn frames.** 63-1 (B), 63-3, 63-4, 63-10 and 63-11 were sent to Francis on 2026-12-04 at 12:31 UTC, and he typed `/to-spec` after. Ruled: approved ("Yes"; m63-11).
2. **What "Change" does on each tap** (63-11): another kind picks it and closes the pop-up; another row picks that row and clears the kind. Ruled as drawn ("Yes"; m63-11).
3. **The phone frames** (63-7 to 63-9) are Claude's to approve after the impeccable audit, which the designer's session could not run. Ruled "Yes": the audit ran on 2026-12-04; its four findings were fixed on the phone frames only, and Claude approved them (m63-12).
4. **The field names** `statBlockOneOf` (S6-F1's own lean), `hitDiceChoices` and `monsterHitDie` are technical: Claude's, unless Francis wants other words.
5. **The push order.** Piece D's migration comes after the two migrations of #565 and #566, which wait for Francis's push. Ruled "Yes".
6. **Contrast** was not measured again after the redraw (the designer's report). The builder of B and C measures it on the built screen.

**The pause** (4 Dec) is lifted: Francis decided on 10 Dec that the loop builds once its design check is done (mdc-8).

**The design check (11 Dec)** carries page 63 onto the card as built since (mdc-1 to mdc-5: Again and Done, the button fill and groups, the T1 toast, the die glyph, every tap at once) and asks mdc-10 to mdc-13: `docs/design/rulings/monsters-design-check-2026-12-11.md`.

**From the design check (11 Dec 2026, `design/rulings/monsters-design-check-2026-12-11.md`):** mdc-1 to mdc-26 are in force; where they differ from m63-1 to m63-12, they win (mdc-14 supersedes m63-4 and m63-6). The look of the app (fill, button groups, T1 toast, die glyph) is on its own branch: the builders of B, C, E, F and G branch after it is on main. Piece D's migration goes to Home One's queue.
