---
status: pending
milestone: the encounter loop, sitting A (enc-1 to enc-23): the encounter sequence on the GM's Scene tab, and G-225
absorbed-into: `docs/09-new/encounter-loop-a.md` (the 09 lines); `docs/11-modelling-gaps.md` (G-225, G-243, and the new rows G-291 to G-293); `docs/design/mockups/index.md` (page 65, redrawn to his answers, not yet approved). Not yet absorbed: 03, 04, 05, 06 and 07, which wait for his approval of the redrawn page 65 and are then carried by the loop's spec
supersedes: none whole. enc-11 replaces the **layout** of M6-7's Encounter panel (`m6-rulings.md` M6-7; `m6-fight-screens-review-2026-11-01.md`; mockup `docs/design/mockups/m6/m6-fight-screens.html`, approved 2026-11-01) and the parts of it listed there; the rest of M6-7 stands. enc-10 ends G-225's "not logged, for now" (09, 2026-11-27, #126 ⚑ 2). enc-21 replaces sf-20's rule (09, 2026-11-26; `scene-feedback-2026-11-25.md`) for the surprise, distance and initiative log lines only; the rest of sf-20 stands
---

# The encounter loop: sitting A, 5 December 2026

Compiled by the designer as a studio worker from the driver's grill-me sitting with Francis (5 Dec 2026). His answers are quoted exactly from the sitting's record, less the book's own text; the intent is `docs/intents/encounter-loop-2026-12-05.md`. Nothing here is decided by the designer: where Francis did not say, it is a ⚑ with a lean, an Assumption, or Left open.

**Mockup:** `docs/design/mockups/december/65-encounter-loop-sitting-a.html` (page 65: Start encounter on the card and on a place; the four sheets; the card after; the log lines; G-225; tablet landscape first, then the PC, then the phone), with the critique's findings beside it. **Redrawn on 5 Dec to his answers at sitting A (enc-13 to enc-23); the redrawn tablet frames are not approved yet** and go back to him. The phone frames are the driver's to approve, from the audit beside them.

**What is ruled.** enc-1 to enc-10 are Francis's answers at the grill-me sitting. enc-11 and enc-12 say what follows from them for the docs. ⚑ 1 to ⚑ 9 were the designer's proposals for what he did not say; **he ruled all nine at sitting A the same day** (enc-13 to enc-21: the leans, but ⚑ 5 and ⚑ 9), approved the critique's eight findings (enc-22) and asked for the distance pre-filled with a stepper (enc-23). His words are quoted from the sitting's record.

## enc-1. What starts the sequence (Q1)

Francis: "the encounter card gets a start encounter button (with icon). Also any location with a person, monster, creature or other encounter-appropriate designation gets the same "start encounter" button and flow".

- **Start encounter**, with an icon, on the GM's "An encounter" card (the encounter check's result), where the row names something that can meet the party.
- The same button and the same flow on a place page that holds a person, a monster, a creature or another piece that can meet the party.
- Nothing opens by itself: the GM taps.

**Docs to update:** 05 (Explore, Encounter and Fight: "Start encounter skips the check" becomes this button; the Scene's "An encounter" row: "No Start until fights are built" is replaced); 06 (Encounter waiting card; the GM's place card). 09: the enc-1 line.

## enc-2. The sequence (his design)

Francis: the sequence in his own words is in the intent ("First, roll for suprise … When combat is introduced we will add more options to this sequence but for now this is where the enhancement ends.").

| Step | The sheet shows | The answers | A tap |
|---|---|---|---|
| 1. Surprise | The pack's words for surprise and its effects | One button a case (enc-3) | Logs, closes, opens Distance |
| 2. Distance | The pack's words for encounter distance | A number field with the mode's unit (enc-5) | A number entered: logs, closes, opens Initiative |
| 3. Initiative | The pack's words for initiative | The party wins, the other side wins, a tie | Logs, closes, opens Actions |
| 4. Actions | The pack's words for actions, with its reaction roll | The pack's reaction table, one button a result; the modifier line (enc-7) | Logs the reaction, closes, back to the Scene tab |

- Every sheet has an **X** at the top right: it closes the sheet with nothing entered and opens the next step; on Actions it returns to the Scene tab.
- The app rolls no dice.
- Combat is out: it adds steps to this sequence later.

**Docs to update:** 05 (The encounter: the sequence); 06 (Encounter; tap budget 17). 09: the enc-2 line.

## enc-3. Surprise's buttons (Q2)

Francis: "q2 a - but buttons should be "Party, Monsters, Both, Neither" unless there is a slick way to just have a button for each group that is pressed to denote suprise."

Four buttons: **Party · the other side · Both · Neither**. The driver's finding, said to him: M6-7 drew one on/off toggle a side, which needs a second tap to move on; four buttons are one tap, so four are kept unless he says otherwise.

**Docs to update:** 05 (The encounter, Surprise: the on/off button per side is replaced); 06 (Encounter). 09: the enc-3 line.

## enc-4. The other side's name (Q3)

Francis: "A - but look for short version to preserve screen real estate".

The other side is called by the encounter's own name, kept short, not always "Monsters". Where the short form comes from is enc-16.

**Docs to update:** 05 (The encounter); 06 (words). 09: the enc-4 line.

## enc-5. Distance is a number, its unit set by the mode (Q4)

Francis: "a"; and: "not for q4 that dungeon distance also applies to "inside" and anything on a gridmap (dungeon adventuring mode)" (read as "note for q4").

- A number field, not free text. Whole numbers (hard rule 8).
- **Feet** in a dungeon, indoors, and on any grid map (the dungeon adventuring mode). **Yards** outdoors and on water.
- This replaces M6-7's "a reminder line only; nothing to enter" and the 1 Nov review's "defaulting to the average of the pack's dice": the field starts empty. Where the unit is read from is enc-15.
- **Changed at sitting A (enc-23):** the field does not start empty. It opens with the average of the pack's roll and has a minus and a plus either side.

**Docs to update:** 05 (The encounter, Distance); 06 (Encounter). 09: the enc-5 line.

## enc-6. Who reads the log lines (Q5, changed to C)

Francis: first "q5 b", then "q5 c".

- The GM reads all four lines.
- Players read surprise, distance and initiative. **Players never read the reaction.**
- Hidden means hidden (hard rule 5): the reaction's line is kept from players by row-level security and proved by a database test, not by the screen.
- What the three lines say to a player is enc-21: the GM's own lines, the other side's short name in brackets.

**Docs to update:** 03 (who reads an encounter's lines); 04 (the events and their audience); 05 (The encounter: "Players see nothing until the GM shows something" is narrowed: they read these three lines). 09: the enc-6 line.

## enc-7. The modifier line (Q6, changed)

Francis: first "actually, c", then "q6 as A but show the caller's modifier and the highest modifier".

On the Actions sheet, one line with **the caller's reaction modifier** and **the party's highest**. The caller is `settings.caller` (04, mc-76); a character's reaction modifier is the one its Charisma pop-up shows (05, "Only where used"). This replaces M6-7's "the speaker's modifier": nobody picks a speaker.

**Docs to update:** 05 (The encounter, Reaction); 06 (Encounter; the Modifier line's uses). 09: the enc-7 line.

## enc-8. The card after the sequence (Q7)

Francis: "q7 a".

- One **results line** on the card, in the steps' order ("Lurkers surprised · 40 ft · Party first · Neutral").
- **Start encounter** becomes **Again**.
- **Done** stays.

**Docs to update:** 05 (the Scene's "An encounter" row); 06 (Encounter waiting card). 09: the enc-8 line.

## enc-9. Two loops (Q8)

Francis: "break this into two loops. 1,2 as loop A, start immediately. 2-6 as loop B, start at end of the line. 8, 77 can move to the fixes loop. complete the ongoing loops and the encounter loop before starting any other work". Earlier, of the scope: "include g254 and g251, exclude older unruled rows."

| Loop | Holds | When |
|---|---|---|
| A (this one) | The encounter sequence; G-225 | Now |
| B | G-254, G-251, items 57 and 64 of the driver's 5 Dec gap list, G-113 | At the end of the line |
| The fixes loop | Items 8 and 77 of the same list | With the fixes |

The driver's reading, said to him: "2-6" overlaps on 2 (G-225), which stays in A. The ongoing loops and this one finish before any other work starts.

**Docs to update:** 08 (the line of loops, when the driver next edits it). 09: the enc-9 line.

## enc-10. G-225: "Dismiss" on a due encounter check is in the GM's log

Francis put G-225 in loop A (enc-9). What it does was ruled on 26 Nov (sf-20, "as the designer chose"): "Dismiss" on a due check is a GM-only line. On 27 Nov he accepted "not logged, as built, for now; build after 5 Dec". This loop builds it.

- "Dismiss" on a due encounter check writes one log line, **the GM's alone**, naming the check by its own name, else its table's, else "Encounter check" (p2p-18: never a machine name).
- The screen does not change: the card goes, the toast "Encounter check dismissed." brings it back. Undo from the toast or from the log line reverses the dismissal with a reversing event (hard rule 4).
- For the spec, not built here: a new command, named `check.dismiss` as a proposal, GM only, with its row in `logged_commands` (a migration) and its allowed and not-allowed cases; its event's audience is the GM. The built `encounter.dismiss` (a waiting encounter's) is another command and does not change.

**Docs to update:** 05 (the Scene's "An encounter" row: sf-20's line is built); 03 and 04 (the line's audience); 11 G-225 (this loop). 09: the enc-10 line.

## enc-11. What this replaces of M6-7, and what stands

The driver's finding at the sitting: M6-7's Encounter panel (one panel, the steps top to bottom) is approved (`m6/m6-fight-screens.html`, 1 Nov) and was never built. Francis's sequence of sheets replaces its **layout**.

| M6-7, or its 1 Nov review | After this sitting |
|---|---|
| One Encounter panel, the steps top to bottom | **Replaced:** a run of sheets, one a step (enc-2) |
| Explore and Encounter as two modes of the GM console | **Not used by this loop:** the sequence runs over the Scene tab. The mode switch is decided when fights are built |
| Surprise: an on/off button a side, off by default | **Replaced:** four buttons, one tap (enc-3) |
| Distance: a reminder line; then (1 Nov) a number field defaulting to the dice's average | **Replaced:** a number field with the mode's unit (enc-5), opening with the average of the pack's roll, a minus and a plus either side (enc-23). The 1 Nov review's "defaults to the average … the GM changes it by tapping" is so kept |
| Reaction: "Roll reaction ›" opening the table full screen, the tapped row filling the line | **Replaced:** the table's rows as buttons on the Actions sheet (enc-2) |
| The speaker's modifier | **Replaced:** the caller's and the party's highest (enc-7) |
| The steps come from the pack's encounter order; a pack decides the rules in its own words, with generic fallbacks | **Stands**, and is made exact by enc-13 |
| A reaction row's `meaning`, shown with the result (07) | **Stands:** under each button (enc-14) |
| A result is a starting attitude, never a limit (2026-10-29) | **Stands** |
| Fight · Talk · Avoid, their detail chips, "No fight · back to Explore", + Objective, the foes' nudges, XP for foes outwitted | **Stand, out of this loop:** they join when fights are built |
| "Players see nothing until the GM shows something or the fight starts" | **Narrowed:** they read three log lines (enc-6), with the other side's short name in them (enc-21) |
| The app never rolls or decides an outcome; hidden means hidden; short and calm | **Stand** |
| Tap budget 17: about 4 taps, 1 straight to Fight | **Replaced for this loop:** 5 taps and a number from Start encounter to the Scene tab; 4 taps to skip every step. To write into 06 once page 65 is approved |

**Docs to update:** 05 (Explore, Encounter and Fight); 06 (Encounter; the Encounter panel row; tap budget 17); the index row of `m6/m6-fight-screens.html` gains "its Encounter panel's layout replaced by page 65" once page 65 is approved (not before). 09: the enc-11 line.

## enc-12. The sheets' words are the pack's

The driver's finding at the sitting, from hard rule 2: Francis pointed at his setting's encounter page for each sheet's text. That text is the book's: it lives in the private pack, in the book's exact words (07, Whose words each field holds), and never in the app, its tests, its seeds, a mockup or a doc.

- The app's own words on a sheet are few: the counter, the question over the answers, the answers that name a side, the unit, and the quiet line that the reaction is the GM's alone (page 65, The words).
- A pack that carries no words for a step still works (07: every field optional, generic fallbacks): enc-13.

**Docs to update:** 07 (Encounters and fights; Whose words each field holds), with enc-13 to enc-16. 09: the enc-12 line.

---

# The proposals ⚑ 1 to ⚑ 9, as Francis ruled them at sitting A (enc-13 to enc-21)

Each keeps the debate it was put to him with, then his words. Seven are the lean; ⚑ 5 and ⚑ 9 are not.

| ⚑ | Ruling | Francis |
|---|---|---|
| 1 | enc-13 | "Lean. It might already be in the pack." |
| 2 | enc-14 | "Lean" |
| 3 | enc-15 | "Lean" |
| 4 | enc-16 | "Lean" |
| 5 | enc-17 | "Hunting horn" |
| 6 | enc-18 | "Lean" |
| 7 | enc-19 | "Lean" |
| 8 | enc-20 | "Lean" |
| 9 | enc-21 | "Gm lines"; then "A"; then "Yes" |

## ⚑ 1 (enc-13). Where each step's heading and words come from

**A — Builder.** A new optional list on the setting's rules set, `encounterSequence`, in the shape the exploration `procedure` list already has (07, pf-14): `[{ id, kind, name, text, tableId? }]`. `kind` is one of four the app knows: `surprise`, `distance`, `initiative`, `actions`. `name` is the book's heading for the step, `text` the book's words (plain words or pf-18's blocks, as rule text everywhere), with `source` for its page. Invented example: `{ "id": "fen-surprise", "kind": "surprise", "name": "Surprise", "text": "Each side rolls a die…", "source": "Fen Rules, p. 41" }`. The app shows the steps in the list's order.

**B — Critic.**
1. 07 already lists `surprise`, `encounter` and `encounters` as free-form reference sections of a rules set, and `wildEncounters` carries `surprise` and `distance`. A fifth home for the same rule is one too many unless it says how it relates to them.
2. A list in the pack's order lets a pack put the steps in another order, or leave one out, or add a fifth. The app has four sheets with fixed answers: an unknown `kind` has no buttons.
3. A supplement may change one step's words: the list must merge by `id` as other rules-set lists do (ov-1).
4. With no list at all the sheets have no words. An app-written summary of a rule would be the app writing rules (hard rule 2).
5. The procedure step's `name` on the Scene strip is short; a book's heading may be long ("Surprise checks and the effects of surprise"). The sheet's title must wrap.

**Synthesis (the lean).**
- `encounterSequence` on the rules set, as A, read by the sheets and by nothing else; the free-form `surprise` and `encounter` sections stay reference text for the GM reference screen. One sentence in 07 says so. `pack:check` notes a rules set that has the reference sections and no `encounterSequence`.
- The four `kind`s only. A step whose `kind` the app does not know is shown as a sheet of words with one plain "Next", in its place in the list, so a pack's fifth step is read and not lost; `pack:check` names it. The order is the pack's.
- A step the list leaves out is not shown, and the counter counts what is shown ("1 of 3").
- Merged by `id` across the stack, the campaign's pack order deciding (ov-1).
- **The fallback, with no `encounterSequence` in the stack:** the four sheets with the app's plain headings (Surprise, Distance, Initiative, Reaction) and **no rule words**, the same answers. The app never writes a rule.
- Whose words: `name` and `text` are the book's; nothing is added to 07's table of exceptions.

**Cost:** format and checker work in the spec's first ticket; one pack pass for the setting (private). Register row G-291.

**Ruled, enc-13.** Francis: "Lean. It might already be in the pack." The synthesis stands as written. The driver's note at the sitting: the Pack Creator looks in the private setting pack's free-form surprise and encounter sections for these words before the pack pass.

**Docs to update:** 07 (Encounters and fights: `encounterSequence`; Whose words each field holds); `pack-checker.md` (the two notes); 11 G-291. 09: the enc-13 line.

## ⚑ 2 (enc-14). Which table gives the reaction buttons

**A — Builder.** The `actions` step names its table in `tableId`. Each row is one button: the row's `result` as its word, its range before it, its `meaning` (07, Reaction tables) as the line under it.

**B — Critic.**
1. A pack that has a reaction table and no `encounterSequence` (the fallback of ⚑ 1) names no table.
2. Two packs in the stack may each carry a reaction table.
3. Francis said "buttons for the 5 results": the count is his book's. Another setting's table may have three rows or twelve.
4. A row that points to another table (`next`) cannot be a one-tap answer.
5. The table's own `note` (07) has no place on the sheet if the step's words already say it.

**Synthesis (the lean).**
- The step's `tableId`; else the first table whose `uses` include `encounters.reaction`, in the campaign's pack order (07, the table uses registry, already in the format).
- As many buttons as the table has rows, one under another (06, Button row: a vertical list when they do not fit a row). Up to six are pinned at the foot of a phone's sheet; more scroll with the words.
- A row with `next` is a button like the others; its tap logs the row's own `result` and opens nothing. `pack:check` notes it.
- The table's `note` is not shown on the sheet; the step's `text` is the rule.
- **The fallback, with no reaction table:** the Actions sheet shows its words and one plain "Done"; with neither words nor a table the step is left out.

**Cost:** none beyond ⚑ 1; the use and `meaning` exist.

**Ruled, enc-14.** Francis: "Lean". The synthesis stands as written.

**Docs to update:** 05 (The encounter, Reaction); 06 (Encounter: the reaction rows); 07 (the `actions` step's `tableId`); `pack-checker.md` (the `next` note); 11 G-291. 09: the enc-14 line.

## ⚑ 3 (enc-15). Where the distance unit comes from

**A — Builder.** Francis ruled the rule (enc-5): feet in a dungeon, indoors and on any grid map; yards outdoors and on water. The pack says which a mode is: a new optional field on a mode, `distanceUnit: "feet" | "yards"`.

**B — Critic.**
1. The app's own modes (`app:point-to-point`, 04) are written by no pack and need an answer.
2. "Indoors" inside an outdoor mode (a cottage on the moor) is a place, not a mode. The mode alone gets it wrong there.
3. A pack without the field must still give a unit.
4. A setting may measure in other units (paces, metres). Two fixed words would be the app deciding a setting's measure.
5. A switch on the sheet (feet · yards) would fix critic 2 at the cost of a control on every Distance sheet.

**Synthesis (the lean).**
- `distanceUnit` on a mode, **any short word the pack gives** ("feet", "yards", "paces"), shown after the field and in the log as written; the results line shortens only the two it knows ("ft", "yd").
- **The fallback, with no `distanceUnit`:** feet in a mode whose `step` is a turn or shorter, yards in a mode whose step is longer (an hour, a watch, a day). The app's point-to-point mode follows the Area's `mode` when G-254 is built (loop B); until then, feet.
- **No switch on the sheet** in this loop. Critic 2 is real and is left to loop B, where an Area played "as a dungeon" (G-254) gives indoor places their mode. Until then the GM types the number the table rolled; the unit beside it may be wrong for a cottage on the moor, and the log line can be annotated.

**Cost:** one field in the format and the checker. Register row G-292. **Honest caveat:** critic 2 stays open until loop B.

**Ruled, enc-15.** Francis: "Lean". As it was put to him: `distanceUnit` **and the distance roll, as data on the mode**, the roll's average opening the field (enc-23); the fallback for the unit by the step's length; the indoor place in an outdoor mode left to loop B.

- The roll is a second optional field on a mode beside `distanceUnit`, named `distanceRoll` as a proposal: a dice formula in the format's own notation (invented: a d8 times 10). The spec fixes the name and the shape.
- The app rolls nothing with it (enc-2): it reads the formula only to work out the average.
- With no roll for the mode: the unit still shows, and the field opens empty (Assumption 9).

**Docs to update:** 05 (The encounter, Distance); 07 (a mode's `distanceUnit` and its distance roll); 11 G-292. 09: the enc-15 line.

## ⚑ 4 (enc-16). Where the short name comes from

**A — Builder.** Francis: "look for short version to preserve screen real estate". An optional `shortName` on a stat block and on a person (`npcs`), the pack's own word ("Lurkers" for "Bog lurker"); without it, the entry's `name` as written.

**B — Critic.**
1. The app cannot shorten a name itself: cutting "The Old Ferrywarden of the Nine Drowned Tides" at 12 letters gives nonsense, and pluralising "Bog lurker" for a count of two is guesswork in English and wrong in other languages.
2. An encounter row may name two kinds (lurkers and a ferryman), or none the packs have.
3. `meta.shortName` already exists for a pack; the same word for an entry reads consistently.
4. A new pack-written field belongs in 07's table of whose words each field holds.
5. Until the pack has short names, every button shows the full name: the Button row must take it.

**Synthesis (the lean).**
- `shortName` on a stat block and a person: **the pack's own word** (a new row in 07's table), singular or plural as the pack chooses; the app shows it as written and never changes it.
- Without it: the `name` as written, in full, wrapping; the answers stand one under another when they do not fit a row (page 65, 65-5 B).
- One kind in the encounter: its name. Two or more kinds, or none named: **"The others"** (the app's word).
- The app never cuts, abbreviates or pluralises.

**Cost:** one field, the checker, one pack pass. Register row G-293.

**Ruled, enc-16.** Francis: "Lean". The synthesis stands as written.

**Docs to update:** 06 (words: "The others"); 07 (`shortName` on a stat block and a person; Whose words each field holds); 11 G-293. 09: the enc-16 line.

## ⚑ 5 (enc-17). The mark on Start encounter

**A — Builder.** Francis: "(with icon)". The crossed swords are the encounter check's mark (the band, the tile, the card's head; sf-3 ⚑ 1).

**B — Critic.** The same mark on the card's head and on a button inside the card says two things. A fight's own mark will be wanted when fights are built.

**Synthesis (the lean, not taken).** The icon set's "play" mark (game-icons.net, already in the set). The crossed swords stay the check's. Again carries no icon (it is the small secondary, as "Change…").

**Ruled, enc-17: not the lean.** Francis, shown four candidates on the button in light and dark: "Hunting horn".

- Start encounter's mark is **the hunting horn**: game-icons.net, `lorc/hunting-horn` (CC BY 3.0, as the set).
- The crossed swords stay the encounter check's. **Again keeps no icon.**
- Drawn on page 65 (65-1, 65-2, 65-11).

**Docs to update:** 06 (Icon: the horn's use; the Encounter waiting card; the GM's place card). 09: the enc-17 line.

## ⚑ 6 (enc-18). Which button has the card's accent

**A — Builder.** Done has the accent on the card today (fl-2: when no other shows). After a row is rolled the GM's next act is to start the encounter.

**B — Critic.** One accent a screen. If Start encounter takes it, a GM who does not want the sequence (the lurkers are already known) sees Done as plain; if Done keeps it, the new button reads as an extra. After the sequence, the next act is Done.

**Synthesis (the lean).** Start encounter has the accent until the sequence has run at least one step; then Done has it. On a place page Start encounter is plain: Move on keeps its rule. Inside the sheets no answer has an accent (they weigh the same); Distance's "Next" is that sheet's one accent.

**Ruled, enc-18.** Francis: "Lean". The synthesis stands as written.

**Docs to update:** 06 (Encounter waiting card: the accent's rule; Encounter). 09: the enc-18 line.

## ⚑ 7 (enc-19). An encounter started at a place

**A — Builder.** Francis: the place "gets the same "start encounter" button and flow". The button goes on the place card. A place has no "An encounter" card, so the results line, Again and Done need a home.

**B — Critic.**
1. A place may hold three such pieces (ferrymen under a sail, crabs in the hold, a warden). One button a piece is three more buttons on a card that already has an eye and an arrow on every piece.
2. One button a place must know who the other side is.
3. Results kept on the place would stay there after the party leaves.
4. Which pieces count: Francis said "person, monster, creature or other encounter-appropriate designation".

**Synthesis (the lean).**
- **One button** on the place card's foot, beside "+ Piece", shown where the place holds at least one piece that can meet the party.
- A tap makes the same **"An encounter" card in "Waiting for you"**, with the piece's Detail row and no table line, and opens the first sheet over it. The results line, Again and Done are then the card's, as for a rolled encounter; Done closes it. Nothing is kept on the place.
- **Two or more such pieces:** the tap first asks "Who do they meet?", one row a piece and "All of them" (the other side is then "The others").
- **Which pieces count:** a piece with a Detail row for a creature or a named character (a person, a monster, a creature: the packs' `people` and a contents entry with a stat block). A treasure, a hazard or a description does not. A pack flag for "another piece that can meet the party" (a talking door) is Left open.
- For the spec: the card for a place's encounter needs a waiting encounter made without a check's hit; whether the built `encounter.queue` can carry it or a new command is needed is technical.

**Cost:** about a day more than a button that only opens the sheets, for the card without a check behind it.

**Ruled, enc-19.** Francis: "Lean". The synthesis stands as written; the flag for a piece that is neither a creature nor a person (a talking door) stays Left open.

**Docs to update:** 05 (the GM's place page; the Scene's "An encounter" row); 06 (the GM's place card; Encounter waiting card). 09: the enc-19 line.

## ⚑ 8 (enc-20). Initiative's buttons

**A — Builder.** Francis: "three options (Party Wins, Monsters Win, Tie - log the result)". With enc-4 the middle one carries the other side's name.

**B — Critic.** The app cannot tell "win" from "wins": "Lurkers win", "Old Harl wins", "Bog lurker wins" (a singular name for two of them). A wrong verb on a button reads as a bug at every encounter.

**Synthesis (the lean).** The names alone under the app's question: **"Who won?" Party · Lurkers · Tie**, as Surprise's are names under "Who is surprised?". The other choice, his words kept: "Party wins · Other side wins · Tie", which gives up the name on this one sheet.

**Ruled, enc-20.** Francis: "Lean": the names alone under "Who won?".

**Docs to update:** 05 (The encounter, Initiative); 06 (Encounter; words). 09: the enc-20 line.

## ⚑ 9 (enc-21). Do the players' log lines name the other side?

**A — Builder.** enc-6: players read surprise, distance and initiative. The GM's lines name the other side by its short name.

**B — Critic.** The other side's name is hidden from players until the GM sends words with "Reveal…" (sf-7a: players get the words the GM confirmed and nothing of the check). "Lurkers were surprised." in a player's log tells the table what is in the weed before the GM has said a word. A log line must not be a second way to read a hidden thing (sf-20).

**The lean put to him, not taken:** a player's lines never name the other side ("The other side was surprised."); the GM's are the same sentences with the short name in brackets; the name does not travel in the event a player's device receives.

**Ruled, enc-21: not the lean.** Francis: "Gm lines". Asked which he meant (A: players see the GM's lines, the name in brackets, and the name reaches player devices; B: the lean with a change): "A". Asked whether A replaces sf-20 for the surprise, distance and initiative lines only, the reaction's line staying the GM's alone (enc-6, Q5 c): "Yes".

**Synthesis, as ruled.**
- **Players read the GM's lines** for surprise, distance and initiative, **with the other side's short name in brackets**: "The other side was surprised (Lurkers)." · "The party was surprised." · "Both sides were surprised." · "No one was surprised." · "They met at 40 feet." · "The party won initiative." · "The other side won initiative (Lurkers)." · "Initiative was tied."
- One line for both readers. One sentence shape, so the verb never meets a plural name.
- **The name reaches the players' devices** with these three lines, whether or not "Reveal…" has sent words. It is the short name of enc-16: the pack's `shortName`, else the name as written, else "The others".
- **The reaction's line stays the GM's alone** (enc-6): "The reaction was Neutral (Lurkers)."
- **What this replaces:** sf-20's rule that a players' line carries nothing of the check, **for these three lines only**. A reveal's own line, and "Dismiss" on a due check (enc-10), are as sf-20 left them.
- For the spec: `encounter.surprise`, `encounter.distance` and `encounter.initiative` are read by every member, and their events need no GM-only part. `encounter.reaction` is the GM's alone. Each has its `logged_commands` row and its cases; a database test proves a player reads no reaction. The names are proposals; the spec fixes them.

**Docs to update:** 03 (who reads an encounter's lines); 04 (the events and their audience); 05 (The encounter: the lines); 06 (words: the log lines); 09 Standing rulings if sf-20 is cited there (docs-sync). 09: the enc-21 line.

---

## enc-22. The critique's eight findings: all approved

Francis: "Approve all and for distance pre-fill with the average and add a stepper to either side so the value can be entered from taps".

| Finding | What the approval does | On page 65 |
|---|---|---|
| 1. No way back | Sheets 2 to 4 carry a quiet **Back** at the head's left. It goes back one step inside the run and undoes that step's line with a reversing event (hard rule 4) | Drawn: 65-4 to 65-6, 65-12 B to D |
| 2. Start encounter stands apart | Stays as drawn: a row of its own, the wide variant | 65-1 |
| 3. "Again" is not where Start encounter was | Stays as drawn: the small secondary at the results line's end | 65-7 |
| 4. Nothing confirms a step between sheets | None: no toast and no mark between sheets | Nothing drawn |
| 5. Four X taps to leave | **Escape, a swipe down or a tap outside closes the whole run;** the X alone means "skip this step". What was answered stays logged and shows on the results line | Words on 65-3; a gesture, nothing to draw |
| 6. The rule's words every time | None now; a fold the device remembers, later | Nothing drawn |
| 7. The players' lines say "the other side" | Replaced by enc-21 | 65-8 B, 65-13 B redrawn |
| 8. "Who won?" drops "initiative" | None: the pack's heading says it | 65-5 |

Findings 2, 3, 4 and 8 each named two courses; the first is taken (Assumption 8).

**Docs to update:** 05 (The encounter: Back; closing the run); 06 (Encounter; Close: the X inside the run, and what closes the run). 09: the enc-22 line.

## enc-23. Distance opens with the average and has a stepper either side

Francis, in the same answer: "for distance pre-fill with the average and add a stepper to either side so the value can be entered from taps".

- The field **opens with the average** of the pack's roll for the mode (enc-15).
- **A minus and a plus either side of the field** (06, Stepper), 44 px each and 8 px from it: the number can be set by taps alone. A tap in the field still types.
- A quiet line under the row says the number is the average, until it is changed.
- **Next** logs the number shown. The X logs nothing.
- This changes enc-5's "the field starts empty", and keeps the 1 Nov review's "defaults to the average … the GM changes it by tapping".
- Not said by him, and drawn as the designer's reading: the size of a step, the rounding, and a pack with no roll (Assumptions 9 to 11).

**Docs to update:** 05 (The encounter, Distance); 06 (Encounter; the Stepper's uses). 09: the enc-23 line.

---

## Assumptions (the designer's reading; say if any is wrong)

1. **The X on Actions logs nothing.** Francis: "Pressing a result or the X on the sheet logs the reaction and closes the sheet". Read as: a result logs it and closes; the X closes. A step closed by its X has no line and is left out of the results line.
2. **Again** runs the four sheets again; the new answers replace the results line; the earlier log lines stay (hard rule 4).
3. **Start encounter shows only where there is someone to meet:** a row or a place with a creature or a person. A row of weather has none.
4. **Each answer has Undo** as every logged change: from its log line, and from the toast after the last sheet. No toast shows between sheets (critique 4).
5. **A split party:** the three lines go to the group whose encounter it is, as a reveal does.
6. **A step's log line carries the clock** as every line does; the sequence moves no time. The pack's time for an encounter passes when fights are built (M6-7's Talk and Avoid).
7. **The sheet is the Wide pop-up** (pw-1): centred on a tablet and a PC, a sheet from the foot on a phone, with the answers pinned at its foot there.
8. **"Approve all" on a finding with two courses takes the first** (enc-22): 2 and 3 as drawn, 4 and 8 "none". The second courses (the word "Start"; a wide "Again"; the counter naming the last answer; "Who won initiative?") are not drawn.
9. **A pack with no distance roll for the mode:** the field opens empty, and the minus and plus count from 0.
10. **A step of the minus and plus** is the roll's multiplier (10 for a roll of a die times 10); a roll with no multiplier, or no roll, steps by 1. The minus at 0 stays tappable and says why (06, Stepper).
11. **An average that is not a whole number** is rounded down (hard rule 8).
12. **Back** on a sheet whose earlier step was closed by its X goes to that step and undoes nothing; where the pack leaves a step out, Back goes to the last step shown.

## Left open

- A pack flag for a piece that can meet the party and is neither a creature nor a person.
- A fold for the rule's words that a device remembers (critique 6, approved as "none now"): later.
- The distance unit for an indoor place in an outdoor mode (⚑ 3, critic 2): loop B.
- The phone's Actions sheet on a short screen (667 high): five pinned rows leave about 40 px for the pack's words (page 65, the second phone audit, finding 5). The driver's, with the phone frames.
- Whether the Explore / Encounter mode switch of M6-7 returns with fights: when fights are designed.

## Phone frames (Claude's approval, 2026-12-05)

Approved 65-11 to 65-13 with one fix: on a phone shorter than the Actions sheet needs (a 667 px phone), the two Modifier lines scroll with the pack's words; only the reaction rows stay pinned. The driver settled the designer's readings: the Distance stepper moves by the roll's multiplier (else 1), the average rounds down, a pack with no roll opens the field empty, and Next on an emptied field is the X (nothing logged), as drawn on 65-4.

## For the spec (technical, not Francis's)

- The commands and their `logged_commands` rows: `check.dismiss` (enc-10); `encounter.surprise`, `encounter.distance`, `encounter.initiative`, `encounter.reaction` (enc-21). The first three are read by every member and carry the other side's short name in the open: **no GM-only part is needed for them**. `encounter.reaction` stays GM-only, and the database test proves a player reads no reaction. One migration for the rows; no data dropped or renamed.
- Back (enc-22) undoes the step it leaves with that step's reversing event; no new command is foreseen for it.
- **The icon:** Start encounter's hunting horn is game-icons.net `lorc/hunting-horn`; it is not in the app's set yet and is added to `src/ui/iconSet.ts` (with its credit, as the set's others) by the ticket that builds the button.
- The dark Control border is 06's present token (#807564 since sp-22); page 65 draws it so, and a builder uses `--control` as it stands.
- The fight engine is not run by this loop (11, G-243): who won initiative is a logged tap and feeds nothing.
- Each ticket names page 65 and its approval date, once approved.
