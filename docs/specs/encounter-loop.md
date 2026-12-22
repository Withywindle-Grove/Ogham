---
status: built, merged 2026-12-06 (PR #647). Sitting B done 2026-12-05 (Francis: the plain part and the seven tickets "Yes"; SB-1 changed, SB-2 to SB-5 as written, SB-6 ruled: Further Notes, "Sitting B"); tickets #634 (#638 to #644). Written by the designer from Francis's `/to-spec` of 2026-12-05 (the encounter loop, step 2; no interview, everything ruled at sitting A). The test seams, as Francis agreed them on 2026-12-05 ("Yes"): seam 1 the pack reader (an invented pack with `encounterSequence`, the distance roll and `distanceUnit` per mode, `shortName` on a stat block and a person, a reaction table, and each fallback); seam 2 the encounter commands (Start encounter from a card and from a place, the four steps, `check.dismiss`, Undo; a database test proves a player reads no reaction and does read the three named lines); seam 3 the rendered Scene; seam 4 the real-browser layout suite against page 65's frames, at 1180 × 820, the PC and 375, light and dark, Playwright at most `--workers=2`
loop: the encounter loop, loop A (one spec)
rulings: docs/design/rulings/encounter-loop-a-2026-12-05.md (enc-1 to enc-23, its Assumptions 1 to 12, Left open, and "Phone frames (Claude's approval)"); 09 lines in docs/09-new/encounter-loop-a.md. Earlier rulings read with them: M6-7 (`m6-rulings.md`; its Encounter panel's layout is replaced, enc-11), sf-4, sf-7a and sf-20 (`scene-feedback-2026-11-25.md`; sf-20 is replaced for three log lines only, enc-21), p2p-18 (a check never shows a machine name), mc-76 (the caller), pw-1 (the Wide pop-up), fl-2 (the card's accent), ov-1 (lists merged by `id` across the stack), pf-14 and pf-18 (a procedure list; rule text's blocks), fm-1 (a travel group's log lines)
intents: docs/intents/encounter-loop-2026-12-05.md (accepted 2026-12-05)
mockups: december/65-encounter-loop-sitting-a.html, frames 65-1 to 65-14; approved 2026-12-05: Francis the tablet frames 65-1 to 65-9 and the PC frame 65-10 ("Yes approved"), Claude the phone frames 65-11 to 65-13 with one fix (on a phone too short for the Actions sheet, the two Modifier lines scroll with the pack's words and only the reaction rows stay pinned)
order: EN1 and EN2 first, side by side; then EN3, EN4, EN5; EN6 any time after EN2. Builds on `main` as it stands; no other spec must merge first. EN2 holds the one migration and the database test and is built on Home One (the PC): a cloud builder has no Postgres
estimate: 9 / 13 / 19 builder turns, low / likely / high, before review rounds (6 tickets expected)
---

# Spec: the encounter loop

When an encounter is rolled, or the party walks into a place that holds someone, the GM taps **Start encounter** and is walked through the setting's own encounter sequence: four sheets, one a step (Surprise, Distance, Initiative, Actions with the reaction table), the book's words on each and the answers as buttons. The app rolls nothing. Each answer is logged; the card then shows one line of what was answered, with Again and Done. Players read the surprise, distance and initiative lines, never the reaction. And "Dismiss" on a due encounter check now leaves a line in the GM's log. No fights: combat adds steps later. Every example is invented ("Fen Rules" the setting, "Bog lurker" with the short name "Lurkers", "Old Harl" a person).

## Problem Statement

**The GM leaves the app when an encounter starts.** The order of an encounter (surprise, distance, initiative, what each side does, how the others react) is nowhere on the Scene tab, and the reaction table is a search away. Francis: "Need to have the reaction table available to the gm at the start of an encounter."

**A room with someone in it starts nothing.** The "An encounter" card comes only from an encounter check's hit. A place that holds a person or a creature has no way to begin the same sequence.

**The approved Encounter panel was never built.** M6-7 drew one panel with every step top to bottom and Fight · Talk · Avoid. Francis's own design, a run of sheets, replaces its layout (enc-11).

**The packs cannot say it.** No pack field gives the steps in order with a heading and words each; a mode has no distance unit and no distance roll; a stat block and a person have no short name (11: G-291, G-292, G-293).

**A dismissed check leaves no trace.** "Dismiss" on a due encounter check happens on the GM's device alone and writes nothing (11, G-225).

## Solution

**Start encounter** (enc-1, enc-17, enc-18; 65-1, 65-2). A button with a hunting horn on the GM's "An encounter" card, on a row of its own, where the row names a creature or a person. It has the card's accent until an answer stands; then Done has it. The same button, plain, on the foot of a place card beside "+ Piece", where the place holds someone to meet. Nothing opens by itself.

**From a place** (enc-19; 65-2). The tap makes the same "An encounter" card in "Waiting for you", with the piece's Detail row and no table line, and opens the first sheet over it. With two or more who can be met, the tap first asks "Who do they meet?": one row a piece, and "All of them".

**Four sheets** (enc-2, enc-3, enc-5, enc-7, enc-12 to enc-16, enc-20, enc-22, enc-23; 65-3 to 65-6). Each is the Wide pop-up: the counter ("An encounter · 1 of 4"), the pack's heading, the pack's words with their source line, then the app's question and the answers.

| Sheet | The question | The answers | A tap |
|---|---|---|---|
| Surprise | Who is surprised? | Party · Lurkers · Both · Neither | logs, opens Distance |
| Distance | How far apart? | a number with a minus and a plus, the mode's unit, **Next** | Next logs the number shown, opens Initiative |
| Initiative | Who won? | Party · Lurkers · Tie | logs, opens Actions |
| Actions | The reaction | the caller's modifier and the party's highest, shown only (the GM chooses which to apply, if any, and applies it to the roll by hand; SB-6); then the pack's reaction table, one button a row | logs the reaction, back to the Scene |

- The other side is called by the pack's short name ("Lurkers"); without one, its name as written; two or more kinds, or none named, "The others". The app never cuts, abbreviates or pluralises a name.
- Distance opens with the average of the pack's roll for the mode ("45 feet"), under it the quiet line "The average of the roll. Set it to what was rolled." until the number changes.
- **X** skips the step: nothing logged, the next sheet opens (on Actions, the Scene). **Back**, at the head's left on sheets 2 to 4, returns to the step before and undoes its line. **Escape, a swipe down or a tap outside** closes the whole run: what was answered stays logged.
- No toast and no mark between sheets. A pack with no words for the sequence still gets the four sheets, with the app's plain headings and no rule words.

**The card after** (enc-8; 65-7). One results line where Start encounter stood: "Lurkers surprised · 40 ft · Party first · Neutral", a skipped step left out. **Again** at the line's end is a complete do-over (SB-1): all the sheets show again from the first, none skipped beforehand; the old line stays until the new run's first answer, then the new run's replaces it whole. **Done** closes the card, as built.

**The log** (enc-6, enc-21; 65-8). "The other side was surprised (Lurkers)." · "They met at 40 feet." · "The party won initiative." are read by the GM and the players. "The reaction was Neutral (Lurkers)." is the GM's alone, marked "Only you".

**Dismiss on a due check** (enc-10; 65-9). The screen is as built. New: the GM's log reads "You dismissed an encounter check (Encounters in the harbour).", the GM's alone; Undo from the toast or the line brings the check back.

## User Stories

**Start encounter on the card (enc-1, enc-17, enc-18)**
1. As a GM, I want a Start encounter button on the "An encounter" card, so that the sequence is one tap from the roll.
2. As a GM, I want the button to carry the hunting horn, so that I find it at a glance and never mistake it for the encounter check's crossed swords.
3. As a GM, I want the button only where the row names a creature or a person, so that a row of weather offers no encounter.
4. As a GM, I want Start encounter to have the card's accent until I have answered a step, so that the next act is plain.
5. As a GM, I want Done to have the accent once an answer stands, so that closing the card is then the next act.
6. As a GM, I want Change…, Reveal…, Message… and Done to keep their places, so that the card I know is unchanged.
7. As a GM, I want nothing to open by itself after a roll, so that I decide when an encounter begins.

**Start encounter at a place (enc-19)**
8. As a GM, I want the same button on a place that holds a person or a creature, so that a keyed room starts the same sequence.
9. As a GM, I want one button on the place card's foot, not one a piece, so that the card stays calm.
10. As a GM, I want the button plain there, so that Move on keeps the screen's accent.
11. As a GM, I want no button on a place that holds only treasure, a hazard or a description, so that it shows only where someone can be met.
12. As a GM, I want the tap to make an "An encounter" card in "Waiting for you", so that the results line, Again and Done have one home, rolled or met.
13. As a GM, I want the card to show the piece's Detail row and no table line, so that I see who it is.
14. As a GM in a place with two or more who can be met, I want to be asked "Who do they meet?", so that the other side is named rightly.
15. As a GM, I want "All of them" in that list, so that a mixed group is one encounter, called "The others".
16. As a GM, I want Done to close a place's encounter card and keep nothing on the place, so that nothing lingers after the party leaves.
17. As a GM, I want Undo to take a place's encounter card away, so that a mis-tap costs nothing.

**The sheets, all four (enc-2, enc-12, enc-13, enc-22)**
18. As a GM, I want each step on its own sheet with the book's heading and words, so that I never leave the app for the rule.
19. As a GM, I want the counter "1 of 4", so that I know where I am.
20. As a GM, I want one tap on an answer to log it and open the next sheet, so that a step is one glance and one tap.
21. As a GM, I want the X to skip a step with nothing logged, so that I answer only what the table rolled.
22. As a GM, I want Back on sheets 2 to 4 to return to the step before and undo its line, so that a wrong tap is mended at once.
23. As a GM, I want Escape, a swipe down or a tap outside to close the whole run, so that I leave in one move and keep what I answered.
24. As a GM, I want no toast between sheets, so that nothing flickers under the next sheet.
25. As a GM, I want the steps in my pack's order, so that the app follows my book.
26. As a GM whose pack leaves a step out, I want that sheet not shown and the counter to read "of 3", so that I'm not asked a rule my setting lacks.
27. As a GM whose pack has a fifth step the app doesn't know, I want it shown as words with a plain Next, so that it is read and not lost.
28. As a GM whose pack has no sequence, I want the four sheets with plain headings and no rule words, so that the tool works with any setting.
29. As a GM, I want the app to roll nothing and decide nothing, so that the dice stay on the table.
30. As a GM, I want a long heading to wrap, so that a book's own title is never cut.
31. As a GM, I want a refused or failed answer to leave its sheet open with the reason, so that I can tap again.

**Surprise (enc-3, enc-4, enc-16)**
32. As a GM, I want four answers, Party · the other side · Both · Neither, so that surprise is one tap.
33. As a GM, I want the other side's button to carry its short name, so that the button says who the party met.
34. As a GM with a pack that has no short name, I want the full name, wrapped, the answers one under another, so that nothing is cut.
35. As a GM meeting two kinds at once, I want the other side called "The others", so that the app never invents a name.

**Distance (enc-5, enc-15, enc-23)**
36. As a GM, I want the distance as a whole number with the mode's unit after it, so that I enter what the dice said.
37. As a GM, I want the field to open with the average of the pack's roll, so that one tap on Next is enough when I don't roll.
38. As a GM, I want a minus and a plus either side of the field, so that I set the number by taps with no keyboard.
39. As a GM, I want each tap to move by the roll's multiplier, so that six taps reach any roll.
40. As a GM, I want a tap in the field to let me type, so that an odd number is quick.
41. As a GM, I want a quiet line saying the number is the average until I change it, so that I know it wasn't rolled.
42. As a GM, I want feet in a dungeon and yards outdoors, as my pack says, so that the unit is right without a switch.
43. As a GM whose pack measures in paces, I want "paces" shown as written, so that the app doesn't decide my setting's measure.
44. As a GM whose pack gives no roll for the mode, I want the field empty and the unit still shown, so that I type the number.
45. As a GM, I want the minus at 0 to stay tappable and say why, so that I never meet a dead button.
46. As a GM, I want Next on an emptied field to skip as the X does, so that I never meet an error for an empty field.

**Initiative (enc-20)**
47. As a GM, I want Party · the other side · Tie under "Who won?", so that initiative is one tap.
48. As a GM, I want names without a verb on the buttons, so that "win" and "wins" never read wrong.

**Actions and the reaction (enc-7, enc-14)**
49. As a GM, I want the reaction table's rows as buttons on the sheet, so that the table is at hand when the encounter starts.
50. As a GM, I want each row to show its range, its result and its meaning, so that I tap the row the dice gave and read what it means.
51. As a GM, I want as many buttons as my table has rows, so that a three-row table and a twelve-row table both work.
52. As a GM, I want the caller's reaction modifier and the party's highest above the rows, as information only, so that I choose which to apply, if any, and add it to my roll myself without opening a sheet (SB-6).
53. As a GM, I want one line when the caller has the highest, so that nothing is said twice.
54. As a GM with no caller set, I want the line to say "No caller", so that I know why there is no number.
55. As a GM, I want two characters who share the highest both named, so that either may speak.
56. As a GM, I want the quiet line "Only you see the reaction.", so that I know the players won't read it.
57. As a GM whose pack has no reaction table, I want the Actions sheet with its words and one plain Done, so that the step is still read.
58. As a GM, I want a result to be a starting attitude and never a limit, so that the app decides nothing.

**The card after (enc-8)**
59. As a GM, I want one results line on the card in the steps' order, so that I see the whole encounter at a glance.
60. As a GM, I want a skipped step left out of the line, so that it says only what was logged.
61. As a GM, I want Start encounter to become Again at the line's end, and Again to show every sheet again from the first with none skipped beforehand, so that it is a complete do-over (SB-1).
62. As a GM, I want the old line to stay until Again's first answer, then the new run's line to replace it whole, and the earlier log lines to stay, so that nothing is erased and the line never mixes two runs (SB-1).
63. As a GM, I want the card as it was when every step was skipped, so that an opened-by-mistake run leaves no mark.
64. As a GM, I want a toast with Undo when the run ends, so that the last answer is one tap from undone.

**The log (enc-6, enc-21)**
65. As a GM, I want four log lines, one a step, so that the session's record has the encounter.
66. As a player, I want to read the surprise, distance and initiative lines, so that I know what the table knows.
67. As a player, I want those lines to name the other side in brackets, so that the log matches what the GM said aloud.
68. As a GM, I want the reaction's line to be mine alone, marked "Only you", so that the players can't read how the others feel.
69. As a GM, I want the reaction kept from players by the database, not by the screen, so that hidden means hidden.
70. As a GM, I want each line to carry the clock, so that the log says when.
71. As a GM, I want each line to have Undo, so that a wrong answer is reversed, never erased.
72. As a player in a split party, I want only my group's encounter lines, so that I don't read what the other group met.
73. As a GM, I want "Reveal…" to work as it does today, so that a reveal's own line is unchanged.

**Dismiss on a due check (enc-10)**
74. As a GM, I want "Dismiss" on a due encounter check to write a line in my log, so that a skipped check leaves a trace.
75. As a GM, I want the line to name the check by its own name, else its table's, else "Encounter check", so that I never read a machine name.
76. As a GM, I want the screen unchanged, so that Dismiss is still one tap and a toast.
77. As a GM, I want Undo from the toast and from the log line, so that the check comes back either way.
78. As a player, I want nothing of a dismissed check in my log, so that I learn nothing of the GM's checks.

**The pack (enc-13 to enc-16)**
79. As a pack writer, I want `encounterSequence` on the rules set, so that the book's steps, headings and words reach the sheets.
80. As a pack writer, I want a supplement to change one step by its `id`, so that a house rule replaces one sheet's words.
81. As a pack writer, I want `distanceUnit` and `distanceRoll` on a mode, so that the sheet opens with my book's measure and average.
82. As a pack writer, I want `shortName` on a stat block and a person, so that I choose the word on the button.
83. As a pack writer, I want `pack:check` to name an unknown step kind, a reaction row that points to another table, a roll it can't read, and reference sections with no sequence, so that I fix the pack before play.

**Everywhere**
84. As anyone, I want every new line to fit at 375 px with a 44-letter name, 0 and 999, in light and dark, so that the phone reads as the tablet.
85. As anyone, I want every new target 44 px and 8 px from the next, so that I tap what I mean.
86. As a GM on a phone, I want the answers pinned at the sheet's foot and the words scrolling above, so that a long rule never pushes the buttons off the screen.
87. As a GM on a short phone, I want the Modifier lines to scroll with the words and the reaction rows to stay pinned, so that the rows are always in reach.
88. As a GM using a screen reader, I want Back read as "Back to Surprise" and the stepper as "10 feet less" and "10 feet more", so that I hear what each does.
89. As anyone, I want "Only you" said by the closed eye and its words, not colour, so that greyscale reads.

## Implementation Decisions

**EN1. The pack format and its reader (first; logic and the checker).**

| Field | Where | Shape | Whose words | Without it |
|---|---|---|---|---|
| `encounterSequence` | a rules set | `[{ id, kind, name, text, tableId?, source? }]`; `kind` is `surprise`, `distance`, `initiative` or `actions` | the book's (`name`, `text`) | the four sheets, the app's plain headings (Surprise, Distance, Initiative, Reaction), no rule words |
| `distanceUnit` | a mode | any short word ("feet", "yards", "paces") | the pack's | "feet" where the mode's `step` is a turn or shorter, "yards" where it is longer; the app's point-to-point mode: "feet" (until G-254, loop B) |
| `distanceRoll` | a mode | a dice formula in 07's formula language, read only as `<n>d<sides>` or `<n>d<sides> * <multiplier>` (invented: `"1d8 * 10"`) | data | the field opens empty; the steps are 1 |
| `shortName` | a stat block; a person (`npcs`) | a short word, singular or plural as the pack chooses ("Lurkers") | the pack's own (a new row in 07's table) | the `name` as written |

- **One reader, the encounter sequence of a campaign.** Given the campaign's stack and the mode in play, it returns the steps to show, in order, each with its kind, heading, words and source; for `actions`, the reaction rows; for `distance`, the unit, the opening number and the size of a step. The sheets read this and nothing else. The free-form `surprise`, `encounter` and `encounters` sections stay reference text for the GM reference screen; nothing here reads them, and `wildEncounters` is untouched.
- **Merge.** `encounterSequence` merges by `id` across the stack, the campaign's pack order deciding (ov-1), as other rules-set lists do. The order shown is the merged list's.
- **Kinds.** A step left out is not shown; the counter counts what is shown. A `kind` the app doesn't know is returned as a step of words with one plain "Next" in its place; it logs nothing.
- **The reaction table.** The `actions` step's `tableId`; else the first table whose `uses` include `encounters.reaction`, in the campaign's pack order (07 names a table's `uses`; no code reads them for a table today: EN1 adds that reader). One row a button: its range, its `result`, its `meaning` under it. A row with `next` is a button like the others and opens nothing. The table's `note` is not shown. With no table: the step's words and one plain "Done"; with neither words nor a table, the step is left out.
- **The distance's numbers.** The average is `n × (sides + 1) ÷ 2 × multiplier`, rounded down (hard rule 8); a step is the multiplier, else 1. The app rolls nothing with the formula. A formula in another form opens the field empty, steps of 1.
- **The other side's name.** One function, from the pieces of an encounter (the card's Detail rows): one kind, its `shortName`, else its `name`; two or more kinds, or none the packs name, "The others". Read by the buttons, the results line and the log.
- **The importer** keeps the four fields as written: it passes each entry whole and the database stores it whole (checked 5 Dec), so EN1 has no migration. `shortName` is read on a stat block and on a person, never on other kinds in this loop.
- **The reaction modifier's column (SB-6, ruled at sitting B).** The `actions` step may carry `modifier: { "column": "<a column of the rules set's abilityModifiers>" }`. The reader returns the column's name with the step; EN3b reads it from each character's score row, as the score pop-up reads a column. With none named, the reader returns none and no Modifier lines show. 07 gains the field's row, and `pack:check` one note more: a column the rules set's `abilityModifiers` rows don't carry. The column is read to be shown and for nothing else: no command, record, event or log line carries a modifier.
- **`pack:check` notes** (each one line in `pack-checker.md`): a rules set with the free-form `surprise` or `encounter` sections and no `encounterSequence`; a step whose `kind` the app doesn't know, named; an `actions` step whose `tableId` names no table; an `actions` step whose `modifier` names a column the rules set's `abilityModifiers` rows don't carry; a reaction row with `next`; a `distanceRoll` the app can't read; a `distanceUnit` or `shortName` that isn't a short word. Notes, never refusals: every field is optional.

**EN2. The commands, the one migration, the database test (Home One).**

| Command | Who | Logged | Read by | Its line |
|---|---|---|---|---|
| `encounter.meet` (new) | GM | verbose | the GM | the GM's line for a card made at a place, in the built `encounter.queue` line's voice |
| `encounter.surprise` | GM | simple | every member (a split party: the encounter's group) | "The other side was surprised (Lurkers)." · "The party was surprised." · "Both sides were surprised." · "No one was surprised." |
| `encounter.distance` | GM | simple | the same | "They met at 40 feet." |
| `encounter.initiative` | GM | simple | the same | "The party won initiative." · "The other side won initiative (Lurkers)." · "Initiative was tied." |
| `encounter.reaction` | GM | simple | the GM alone | "The reaction was Neutral (Lurkers)." |
| `check.dismiss` | GM | simple | the GM alone | "You dismissed an encounter check (Encounters in the harbour)." |

- **A waiting encounter without a check: a new command, `encounter.meet`; `encounter.queue` is not widened** (technical, the designer's). Why: `encounter.queue` takes a check's result, keeps "one card per hit" and refuses a miss in its own words; a place's encounter has another input (the place and the pieces picked), another line and its own allowed and not-allowed cases. Two small commands keep each one's rule plain; one widened command would carry both rules behind an either-or input. The waiting encounter itself is one record for both: its check result becomes optional, and it gains the place and the pieces it was made from; exactly one of the two sources is set. Undo of `encounter.meet` takes the card away, as Undo of a queue does.
- **Start encounter on a card writes nothing.** It opens the first sheet. The built `encounter.start` (what Done runs today, "Encounter closed.") and `encounter.dismiss` (a waiting encounter's) do not change.
- **Each answer is a record of its own, never a field on the waiting encounter** (hard rule 5). An event carries its record's before and after; the waiting encounter holds the check, the table row and, after this loop, would hold the reaction. So an answer's record holds only what its line says: the encounter, the run's number, the step's kind, the answer, and for the three open steps the other side's short name; for distance the whole number (0 or more) and the unit as shown. The records are the GM's to read; players read the three events, never the records. The reaction's record and event are the GM's alone.
- **The name travels in the open** in the three lines (enc-21: Francis, "A", "Yes"). This replaces sf-20 for these three lines only, and the intent's line "anything that names the other side never reaches a player's device". Nothing else of the encounter travels: not the check, the table, the row, the count or the reaction.
- **A split party.** The three lines go to the group whose encounter it is (the check's group; for a place, the group at that place), with the built group audience (fm-1): the group's number on the event itself, which each of the three commands sets, as a reveal's line does; with one group, to every member.
- **Runs and the results line.** Again starts the next run, a complete do-over (SB-1): every step the reader returns shows again from the first, each sheet opening as on a first run, none skipped beforehand. The results line reads the newest run that has a standing (not undone) answer, whole, in the steps' order: the old run's line stays until the new run's first answer, then the new run's replaces it whole, and a step skipped in the new run is left out even if the old run answered it. The earlier answers stay in the log. An undone answer leaves the line; with none standing in any run the card is as before (Start encounter, the accent).
- **Undo.** Each answer is undoable as every logged making is (a reversing event, the record marked undone; hard rule 4): from its log line, from the run's closing toast, and by Back. **Back uses the built Undo on the line of the step it returns to; no new command.** Back to a step that was skipped undoes nothing.
- **`check.dismiss`** (G-225). GM only. It records that a due check was dismissed: the check's shown name (its own, else its table's, else "Encounter check"; p2p-18), the expedition and the clock. Its line and its record are the GM's alone. Undo marks it undone with a reversing event; the toast's Undo and the log line's Undo are the same Undo. The card line itself stays what it is today, the GM's device's: Undo on the device that dismissed puts the line back on the card; on another device, or after that card was cleared, the dismissal reads as undone in the log and no card is rebuilt (SB-2). Where the record lives (a third outcome beside a check's hit and miss, or a small record of its own) is the builder's, said in its `pr-text.md`; no count, reveal or queue may read a dismissal as a result.
- **The migration, one file.** The answers' record and its read rules; the waiting encounter's optional check and its place and pieces; the dismissal's record; six rows in `logged_commands` (`encounter.meet` verbose and GM-only; the three open steps simple; `encounter.reaction` and `check.dismiss` simple and GM-only); the Undo lists. **No data is dropped, renamed or deleted:** it adds tables and columns and loosens one "must be filled" rule. That rule is the waiting encounter's check result (`check_result_id`), which also carries the unique index `one_per_hit`: the migration lets the check result be empty and reshapes the index to the cards that have a check, so "one card per hit" holds as before and a card from a place has none. Test project first, then `npm run test:db`; Francis pushes it to main.
- **Permission cases** for all six commands (the GM allowed; a player and a non-member not). The built database test that says players receive no `encounter.` log line narrows to: none but the three named.
- **The log's words** are the table's, built by the log's own wording module from the event alone (the answer, the name, the number, the unit); an undone line reads as every undo does. The generated command reference is regenerated (`npm run docs:gen`).

**EN3. The run of sheets (65-3 to 65-6, 65-10, 65-12, 65-13 A).**
- One part, **the encounter run**: given a waiting encounter, the sequence reader's steps and the other side's name, it shows one sheet at a time and calls the step commands. It keeps where it is; nothing about the run is stored but the answers.
- **Built parts only:** the Wide pop-up with its X (centred on a tablet and the PC, a sheet from the foot on a phone); the Button row (one row where the answers fit, a vertical list where they don't, 65-5 B; the row is built, the list under it is new with EN3a); the book format for the pack's words and their source line; the Modifier line; the **Average stepper** for Distance, in a new use: opening at the roll's average, stepping by its multiplier, with the unit after it and the quiet line "The average of the roll. Set it to what was rolled." until touched. 06's inventory gains two uses, the results line (the picked line's shape) and the reaction row (a Button row's vertical list with two lines of words), and one named variant:
- **Back in a pop-up's head: new, a named variant** in 06's Components inventory, on the Close row ("**step back**": a quiet "‹ Back" at the head's left of a pop-up that is one step of a run; it goes back a step inside the run and never closes it; spoken "Back to <step>"). This ticket adds the variant, its row and its Code column. The X keeps its place and its 44 px.
- **Closing.** The X: skip (nothing logged, next sheet; on the last, the Scene). Escape, a swipe down, a tap outside: the run ends. An answer: its command, then the next sheet; a refusal or a failure leaves the sheet open with the error toast. Distance: Next is the sheet's one accent and logs the number shown; Enter does the same; Next on an emptied field is the X. The minus at 0 says why in the Stepper's built way.
- **The Modifier lines** (enc-7; SB-6, ruled at sitting B). Shown only: both lines are information, shown together as drawn (65-6, 65-12 D). The GM chooses which one to apply, if any, and applies it to the roll by hand; the app picks none, adds none to anything, and has no control for the choice (neither line is a button). The column is the one the pack's `actions` step names (EN1); with none named, no Modifier lines show, and the words and the rows still do. The caller's reaction modifier (the caller is the campaign's `caller` setting) and the party's highest, each "value · source"; one line when they are the same character ("+2 · Ash (the caller, and the party's highest)"); "— · No caller" with none; every character sharing the highest named. A modifier not yet read: its line waits, the rows do not. In a split party "the party" is the encounter's group.
- **The phone.** The answers are pinned at the sheet's foot and the words scroll above them. Up to six reaction rows are pinned (52 px each); more scroll with the words. On a phone too short for the Actions sheet, the Modifier lines scroll with the words and only the rows stay pinned (Claude's fix).
- **The end of a run.** One toast for the last answer logged in the run, in its line's words less the brackets ("The reaction was Neutral."), with Undo; none when nothing was logged (SB-3).
- **No accent** on any answer; inside a sheet only Distance's Next has one, while the card behind is dimmed.

**EN4. The card (65-1, 65-7, 65-8, 65-11 A and B, 65-13 B, 65-14).**
- **The icon.** The hunting horn (game-icons.net, Lorc, `hunting-horn`, CC BY 3.0) is added to the icon set with its credit, as the set's others, by this ticket. The crossed swords stay the encounter check's. Again has no icon.
- **Start encounter** is the Stacked button's wide variant on a row of its own, between the picked line and the card's three buttons. Shown where the card has a Detail row for a creature or a named character.
- **One rule for the accent:** no answer standing, Start encounter has it and Done is plain; an answer standing, the results line shows with Again (the small secondary, at the line's end, 44 px), and Done has the accent.
- **The results line's words** (the app's): "Lurkers surprised" / "Party surprised" / "Both surprised" / "No surprise" · "40 ft" · "Party first" / "Lurkers first" / "Tie" · the reaction row's `result`. "feet" and "yards" shorten to "ft" and "yd"; any other unit is written as the pack wrote it. In ink; it wraps.
- **The log lines** are drawn by the built Log line; the reaction's and the dismissal's carry the "Only you" mark. No log line has one today: it is a new use of the built GM's line part (the closed eye and its words, never colour alone), which EN4 adds and names in 06's Code column.

**EN5. The place (65-2, 65-11 C).**
- **Which pieces count** (the piece-kind rule): a piece that is a person (one of the packs' people at the place), or a contents entry with a stat block. A treasure, a hazard, a description, a picture or a piece the GM typed with no stat block does not. One reader says it for a place; the button and the pick both use it.
- **Start encounter** joins the place card's foot beside "+ Piece", plain, where at least one piece counts. On a phone the foot's three stacked buttons share one row and the "2 of 2 shown" count has its own line under them.
- **One piece that counts:** the tap runs `encounter.meet` for it and opens the run over the new card. **Two or more: "Who do they meet?"**, the find sheet's rows, one a piece by its name and count, then "All of them"; a row's tap runs `encounter.meet` for that piece, "All of them" for every piece that counts. The pick writes nothing by itself.
- The card made is the built waiting card with the pieces' Detail rows and no table line, no Change… and no Roll… (there is no table behind it); Reveal…, Message… and Done as built.

**EN6. Dismiss, wired (65-9).**
- "Dismiss" on a due encounter check runs `check.dismiss`; the card line goes and the toast "Encounter check dismissed." shows as today, its Undo now the command's Undo as well as the line's return. A due check that is not an encounter check is unchanged in this loop (its Dismiss stays as built).

**No new dependency. One migration, six commands, their permission cases:** all named above; any other is a scope check.

**Docs, in the same pull request** (the rulings left them to the spec; each ticket carries its own lines):

| Doc | What changes | Ticket |
|---|---|---|
| 07 | Encounters and fights: `encounterSequence`, the `actions` step's `tableId` and its `modifier` column (SB-6); modes: `distanceUnit`, `distanceRoll`; stat blocks and `npcs`: `shortName`; Whose words each field holds: the `shortName` row; the sentence that the free-form sections stay reference text | EN1 |
| `pack-checker.md` | the notes above | EN1 |
| 11 | G-291, G-292, G-293 built; G-225 built; G-243 unchanged | EN1, EN6 |
| 03, 04 | the six commands; who reads an encounter's lines; the answers' record, the waiting encounter's two sources, the dismissal | EN2 |
| 05 | Explore, Encounter and Fight (the sequence, each step, Back, closing the run; "Start encounter skips the check" becomes the button; "Players see nothing…" narrowed to the three lines): EN3a, with Distance and Actions EN3b's; the Scene's "An encounter" row (Start encounter, the results line, Again; sf-20's line built): EN4; the GM's place page: EN5; the Scene's due checks (Dismiss, logged): EN6 | EN3a, EN3b, EN4, EN5, EN6 |
| 06 | EN3a: Encounter; the Encounter panel row (layout replaced by page 65); Close (step back); the Button row's vertical list; the words ("The others", the questions). EN3b: the Average stepper's and Modifier line's uses; the reaction row. EN4: the Encounter waiting card; Icon (the horn); the results line; the GM's line's use on a log line; the words (the results line, the log lines); tap budget 17: 5 taps and a number from Start encounter to the Scene, 4 taps to skip every step. EN5: the GM's place card. Each: the Code column | EN3a, EN3b, EN4, EN5 |
| `design/mockups/index.md` | the row of `m6/m6-fight-screens.html` gains "its Encounter panel's layout replaced by page 65" | EN3a |
| `testing.md` | the gate list's lines for this loop (the designer writes them at sitting C) | — |

**Scope checks for the builder** (stop and ask):
- Anything on page 65 built differently, or anything visible not drawn there and not named here.
- A command, a migration, a permission case or a dependency beyond those named; any migration that drops, renames or deletes data.
- Anything of the reaction, the check, the table or the row reaching a player's device; the other side's name reaching one anywhere but the three lines.
- The app rolling a die, working out a result, or cutting, abbreviating or pluralising a name.
- A rule word written by the app (a heading's fallback is a plain name, never a rule).
- Fight · Talk · Avoid, the Explore / Encounter mode switch, the fight engine, time passing for an encounter.
- A switch for the unit on the Distance sheet; a fold for the rule's words.
- Any change to the encounter check, its tables, "Reveal…", `encounter.queue`, `encounter.start` or `encounter.dismiss`.

## Testing Decisions

A good test checks what a GM or a player sees and what a tap does: which sheets show, what a button says, what the results line and the log read, what a player's device receives. Never internal shapes. Each test's purpose is written first as a plain sentence. Every setting, creature, person, table, place and number is invented.

**Seam 1: the pack reader** (prior art: the setting reader's tests, the procedure list's tests, the table uses tests, the pack checker's tests).
- An invented pack with all four steps, a reaction table of five rows with meanings, a mode with `"distanceUnit": "feet"` and `"distanceRoll": "1d8 * 10"`, a stat block and a person with `shortName`: the reader returns four steps in the pack's order with their headings and words, the five rows, "feet", 45 and steps of 10, and "Lurkers".
- Each fallback, one test a field: no `encounterSequence` (four plain headings, no words); a step left out ("of 3"); an unknown `kind` (words and Next, in place); no `tableId` (the first `encounters.reaction` table in pack order); no `modifier` on the `actions` step (no column returned; with one, its name); no table (words and Done; neither, the step left out); no `distanceUnit` (feet for a turn, yards for a day, feet for the app's point-to-point mode); no `distanceRoll` or an unreadable one (empty, steps of 1); an average that isn't whole rounds down; no `shortName` (the name as written); two kinds or none ("The others").
- A supplement that changes one step by `id`: that step's words change, the order holds.
- `pack:check`: each note above, on an invented pack that earns it; a pack with none of the fields earns none.

**Seam 2: the encounter commands** (prior art: the waiting encounters database test, the reveal-hidden and scene-hidden database tests, the party groups' log audience test, the permission cases, the undo tests). The database tests run on Home One.
- `encounter.meet` makes a waiting encounter with no check behind it, for one piece and for all; a player and a non-member are refused; Undo takes it away; `encounter.queue` still refuses a miss and still makes one card a hit.
- The four steps on a card from a hit and on one from a place: each writes its line with the words of the table above; distance refuses a number that isn't whole or is below 0.
- **Hidden means hidden.** A player reads the three lines, the name in brackets, and nothing else: no reaction event, no answer record, no waiting encounter, and nothing of the check, the row or the reaction inside the three events they do read. Proved after a full run **and after Again**, when an earlier reaction already stands. In a split party the other group's players read none of the lines.
- Undo of each step is a reversing event and the record is marked undone; an Again's answers leave the first run's lines in the log.
- `check.dismiss`: the GM's line with the check's shown name (own, table's, "Encounter check"); a player reads nothing; Undo reverses it; a player is refused.
- The app's command list and `logged_commands` match (the built health test).

**Seam 3: the rendered Scene** (prior art: the scene reminders rendered tests, the start clock rendered tests; there is no encounter card test today, this adds one).
- The card: Start encounter with the accent and Done plain; a row of weather shows no Start encounter.
- A full run by taps: Surprise's four answers, Distance opening at the average with its quiet line, two taps on the plus, Next; "Who won?"; a reaction row. Then the results line "Lurkers surprised · 65 ft · Party first · Neutral", Again, Done with the accent, the toast with Undo, and four log lines for the GM.
- The X on Distance and on Actions: the line reads "Both surprised · Tie". Every step skipped: the card as before.
- Back from Distance undoes the surprise line and shows Surprise; Back to a skipped step undoes nothing.
- Escape on the second sheet ends the run with the first answer kept.
- Again: every sheet shows again from Surprise, Distance at the average again; the old line stays until the new run's first answer, then the new run's replaces it whole (a step skipped in the new run is left out); the earlier lines stay in the log (SB-1).
- The Modifier lines are words only: neither is a button, and a tap on one logs nothing (SB-6).
- Messy: a 44-letter name with no short name (answers one under another); "The others"; no caller; two sharing the highest; a pack that names no modifier column (no Modifier lines, the rows still show); a three-row table; no table (Done); no sequence (plain headings); a distance of 0 and of 999; the minus at 0 says why; Next on an emptied field logs nothing.
- A refused step leaves its sheet open with the reason.
- The place: no button with only a treasure; one piece, the card and the first sheet; two pieces, "Who do they meet?" and "All of them" giving "The others"; Done closes the card.
- Dismiss: the toast, the GM's log line, Undo from each.
- A player's log: the three lines, no reaction, no dismissal.

**Seam 4: the real-browser layout suite** (`tests/layout/`; prior art: the ask card, find card, detail row and full sheet checks; a new encounter file).
- At 1180 × 820, the PC (1440) and 375, light and dark, Playwright at most `--workers=2`: 65-1, 65-2 (with the pick), 65-3, 65-4 A and B, 65-5 A and B, 65-6 A and B, 65-7 A to C, 65-8, 65-9, 65-10; the phone's 65-11 A to C, 65-12 A to D, 65-13 A and B.
- Every target 44 px and 8 px from the next (Back, the X, the stepper's two buttons, Again, each reaction row, the foot's three buttons); nothing overflows with the long name, a long heading and 999; the phone's answers stay pinned while the words scroll; on a 667 px phone the Modifier lines scroll and the rows stay pinned; a sheet opened over the card is the Wide pop-up's width on a tablet and the PC.
- Gallery pictures expected to change are listed per ticket (the Scene's waiting card, the GM's place card).

## Out of Scope

- Fights, the fight engine (11, G-243: who won initiative is a logged tap and feeds nothing), Fight · Talk · Avoid and their chips, pursuit, morale, XP for an encounter, the foes' nudges.
- The Explore / Encounter mode switch of M6-7: decided when fights are designed (Left open).
- The players' own view of an encounter beyond the three log lines.
- Any change to the encounter check, its tables or "Reveal…".
- Time passing for an encounter (Assumption 6).
- The unit for an indoor place in an outdoor mode, and the app's point-to-point mode following its Area: loop B (G-254).
- A pack flag for a piece that can be met and is neither a creature nor a person (a talking door): Left open.
- A fold for the rule's words that the device remembers: later (critique 6).
- Dismiss on a due check that is not an encounter check.
- The private pack's own pass (its `encounterSequence`, units, rolls and short names): the Pack Creator's, after this loop's EN1 merges; it looks first in the pack's free-form surprise and encounter sections (enc-13).
- Loop B and the fixes loop (enc-9).

## Further Notes

**Tickets (seven, filed 2026-12-05 under #634), in order.** Each fits one fresh worker (about 150,000 tokens, under 15 files). EN3 is two tickets, EN3a and EN3b.

| Ticket | Issue | What | Mockup | Seams | Blocked by |
|---|---|---|---|---|---|
| **EN1** | #638 | The pack format and its reader: the four fields, the sequence reader with every fallback, the reader of a table's `uses`, the other side's name, the checker's notes; 07, `pack-checker.md`, 11 | none: data and logic only | 1 | none |
| **EN2** | #639 | The commands: `encounter.meet`, the four steps, `check.dismiss`, the log's words, Undo, the one migration, the permission cases, the database tests; 03, 04. **Home One.** | none: data and logic only (the lines' words are 65-8's and 65-9's) | 2 | none |
| **EN3a** | #640 | The run of sheets: the encounter run, Surprise, Initiative, the unknown-kind sheet, the step back variant, closing the run | 65-3, 65-5, 65-10, 65-12 A and C, 65-13 A | 3, 4 | EN1 (#638), EN2 (#639) |
| **EN3b** | #641 | The run of sheets: Distance and its stepper, Actions with the Modifier lines and the reaction rows, the phone's pinned answers, the closing toast | 65-4, 65-6, 65-12 B and D | 3, 4 | EN3a (#640) |
| **EN4** | #642 | The card: the horn in the icon set, Start encounter, the accent's rule, the results line, Again, the log lines as drawn with the "Only you" mark | 65-1, 65-7, 65-8, 65-11 A and B, 65-13 B, 65-14 | 3, 4 | EN3b (#641) |
| **EN5** | #643 | The place: the piece-kind rule, Start encounter on the foot, "Who do they meet?", the card from a place | 65-2, 65-11 C | 3, 4 | EN4 (#642) |
| **EN6** | #644 | Dismiss wired to `check.dismiss`, its line and both Undos | 65-9 | 3, 4 | EN2 (#639) |

EN1 and EN2 share no file and run side by side. Every visible ticket names page 65, approved 2026-12-05.

**Sitting B, 2026-12-05: ruled** (Francis, with the driver; his words are quoted from the sitting's record). The plain part and the seven tickets: "Yes".
- **SB-1. Again is a complete do-over. Ruled at sitting B, 2026-12-05, changed.** Francis, first "Yes" to the reading as written, then: "Actually upon again distance is not skipped. Treat again as a complete do-over"; asked whether the old line clears at Again (A) or stays until the new run's first answer and is then replaced whole (B): "B". So: Again shows every step again from the first, none skipped beforehand; the old results line stays until the new run's first answer, then the new run's replaces it whole (a step skipped in the new run is left out even if the old run answered it); the earlier answers stay in the log.
- **SB-2. Undo of a dismissal from the log on another device. Ruled at sitting B, 2026-12-05: "Yes".** The log says it is undone; the due check's card line returns only on the device that dismissed it, since that card lives on the device today. Rebuilding the card everywhere would move the card's state to the server: not this loop.
- **SB-3. The closing toast. Ruled at sitting B, 2026-12-05: "Yes".** One toast when the run ends, for the last answer logged ("The reaction was Neutral."), with Undo; none when nothing was logged.
- **SB-4. A place's card. Ruled at sitting B, 2026-12-05: "Yes".** It has no Change… and no Roll…: there is no table behind it.
- **SB-5. `encounter.meet`'s own line. Ruled at sitting B, 2026-12-05: "Yes".** It is the GM's, at the verbose level, as a queued hit's is: the simple log shows the four steps, not the card's making.
- **SB-6. The reaction modifier: the pack names the column, the app shows it, the GM applies it. Ruled at sitting B, 2026-12-05.** The question was which of a score's modifier columns is the reaction's: the columns are the pack's own (`abilityModifiers`) and nothing marks one. Francis, first: "Gm chooses to apply the modifier manually" (read then as dropping the lines, "Yes"); then: "Wait no. look for the modifiers and list them as we ruled but gm manually applies to the roll"; and: "And chooses which to apply". So:
  - The `actions` step may carry `modifier: { "column": "<the abilityModifiers column>" }`; EN1 reads it (its 07 row, one checker note, one fallback test); the private pack names its column in the Pack Creator's pass.
  - EN3b shows the two Modifier lines as ruled at sitting A (enc-7: the caller's and the party's highest), as drawn on 65-6 and 65-12 D, with the phone's fix kept. With no column named, no Modifier lines; the rows and the pack's words still show.
  - Both lines are information. The GM chooses which one to apply, if any, and applies it to the roll by hand. The app picks none, adds none to anything, and has no control for the choice.

**Carried from the rulings as written** (Assumptions 1 to 12, the phone approval): the X on Actions logs nothing; a step's line carries the clock and moves no time; "Approve all" took each finding's first course; the stepper moves by the roll's multiplier, the average rounds down, no roll opens the field empty, Next on an emptied field is the X.

**Honest caveats.**
- The other side's name reaches players in three lines whether or not "Reveal…" has run: ruled (enc-21), and the one place this loop loosens sf-20.
- The unit can be wrong for a cottage on the moor until loop B; the GM types the right number and may annotate the line.
- The critique on page 65 was the drawer's own, by hand: not an independent read.
- Split-party addressing and the place card's foot were read in the code on 5 Dec, after this spec was written (the table below). A difference a builder still finds is a departure in `pr-text.md`.
- The reaction modifier's column is the pack's to name (SB-6): until the private pack names it in the Pack Creator's pass, that campaign's Actions sheet shows no Modifier lines.
- The database tests need Home One; a cloud builder cannot run them.

**The parts it relies on** (from the code map and the scout's read of 5 Dec, on `main`; in words, a builder finds the file):

| Part | Where it lives | Found? |
|---|---|---|
| The "An encounter" waiting card, its Detail rows, its buttons and Done's accent | the app's encounter waiting card | found |
| `encounter.queue`, `encounter.start`, `encounter.dismiss`, the waiting encounter | the expedition module's encounter play | found |
| The waiting encounter's check result | the database: "must be filled" today, with the unique index that keeps one card per hit | found; EN2's migration loosens the first and reshapes the second |
| The due check's card line and its local Dismiss | the app's Scene; the reminder card | found; the dismissal stays the device's (SB-2) |
| The GM's place card's foot ("+ Piece", the count), its pieces and people | the app's GM place page and place card; the person sheet | found |
| The rules set, the modes and a mode's step, stat blocks and people | the library module's readers; the step in its GM reference reader | found |
| A table's `uses` (`encounters.reaction`) | 07 only: no code reads a table's `uses` | new: EN1 adds the reader |
| The importer | the client's importer and the database's import: an entry is passed and stored whole | found; the new fields need no migration |
| The caller | the campaign's `caller` setting, read in core's log reading | found (stored) |
| The party's highest | nowhere stored | new: worked out by EN3b |
| The reaction modifier | not in the app: a score's modifier columns are the pack's own, read by the characters module for the score pop-up; none is marked the reaction's | new: the `actions` step names the column (EN1), EN3b shows it and nothing else reads it (SB-6) |
| The Wide pop-up | the UI's dialog | found |
| The Button row | the UI's shared parts: one row | found; the vertical list under it is new: EN3a |
| The Stepper, the Stacked button, the toast | the UI's shared parts | found |
| The Average stepper | the UI's creation parts, under that name | found; its use on Distance is new: EN3b |
| The Modifier line's words | the expedition module's card | found |
| The Log line | the UI's parts | found |
| The "Only you" mark on a log line | not on a log line; the GM's line part ("Only you see this: …") is in the UI | new use: EN4 |
| The icon set and its credits | the UI's icon set | found; the horn is new: EN4 |
| The command definer, the permission cases, `logged_commands`, the Undo lists, the log's wording | core, the testing cases, the database | found |
| The group audience of a log line | a group number on each event (the party groups' migration) and the log | found; EN2's three commands set it |
| `encounterSequence`, `distanceUnit`, `distanceRoll`, an entry's `shortName`, the sequence reader, the other side's name | not found | new: EN1 |
| `encounter.meet`, the four step commands, `check.dismiss`, the answers' record | not found | new: EN2 |
| The encounter run, the step back variant | not found | new: EN3a |
| The reaction row, the Distance sheet | not found | new: EN3b |
| The results line, Start encounter on the card | not found | new: EN4 |
| Start encounter on a place, the piece-kind rule, "Who do they meet?" | not found | new: EN5 |
