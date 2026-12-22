# Intent: the encounter loop

Author: Francis · Date: 2026-12-05 · Status: done (pull request 647); accepted (from the grill-me scope sitting with the driver, 5 Dec 2026; compiled by the designer)

## Problem
When an encounter check turns up a monster or a person, the GM leaves the app for the book: the order of an encounter (surprise, distance, initiative, what each side does, how the others react) is nowhere on the Scene tab, and the reaction table is a search away. A room that holds someone to meet has no way to start any of it. And "Dismiss" on a due encounter check leaves no trace in the GM's log.

## Outcome
After an encounter is rolled, or in a place that holds someone to meet, the GM taps Start encounter and is walked through the setting's own encounter sequence, one sheet a step, with the book's words on each sheet and the answers as buttons. The app rolls nothing. What was answered is logged and shows as one line on the encounter's card. A dismissed check is in the GM's log.

## What Francis said (word for word; the book’s own text and its page numbers are left out, marked [ ])
- The first pick: "Need to have the reaction table available to the gm at the start of an encounter."
- The sequence: "for reaction table, i want it to happen on scene tab (see images), after i roll for an encounter after and the encounter involves a monster or a person or anything else capable of reaction rolls. the encounter should follow the "encounter sequence" on [a page] of the setting source material. First, roll for suprise [pop up a sheet displaying "suprise checks and effects of suprise" with a three options: party suprised, monsters suprised, both sides suprised. clicking a button logs, closes the sheet, and pops up a sheet forthe next step, encounter distance. Encounter distance displays the text for "encounter distance" an entry option for the distance, as well as x (the other sheet should also have an x at top right - pressing the x closes the sheet without entry and goes to the next step). After the x is pressed or distance entered close the sheet and open a sheet for Initiative (show Initiative on [that page].) which has the rules text and three options (Party Wins, Monsters Win, Tie - log the result). Finally proceed to "Actions" which displays the rules text shown in the final image, including reaction roll, with buttons for the 5 results. Pressing a result or the X on the sheet logs the reaction and closes the sheet bringing us back to the scene tab. When combat is introduced we will add more options to this sequence but for now this is where the enhancement ends."
- What starts it: "the encounter card gets a start encounter button (with icon). Also any location with a person, monster, creature or other encounter-appropriate designation gets the same "start encounter" button and flow".
- No one surprised: "q2 a - but buttons should be "Party, Monsters, Both, Neither" unless there is a slick way to just have a button for each group that is pressed to denote suprise."
- The other side's label, the encounter's name or always "Monsters": "A - but look for short version to preserve screen real estate".
- Distance, a number with the mode's unit or free text: "a". Then: "not for q4 that dungeon distance also applies to "inside" and anything on a gridmap (dungeon adventuring mode)" (read as "note for q4").
- Who sees the log lines: first "q5 b", then changed: "q5 c" (the GM sees all; players see surprise, distance and initiative, not the reaction).
- The speaker's modifier: first "actually, c", then changed: "q6 as A but show the caller's modifier and the highest modifier".
- The card after the sequence, a results line with Again and Done: "q7 a".
- Order and shape: "break this into two loops. 1,2 as loop A, start immediately. 2-6 as loop B, start at end of the line. 8, 77 can move to the fixes loop. complete the ongoing loops and the encounter loop before starting any other work".

## Scope (this loop, loop A)
1. The encounter sequence on the GM's Scene tab: Start encounter on the "An encounter" card and on a place that holds someone to meet; the four sheets (Surprise, Distance, Initiative, Actions with the reaction table); the log lines and who reads them; the results line, Again and Done.
2. G-225: "Dismiss" on a due encounter check is a line in the GM's log.

## Later
- **Loop B** (starts at the end of the line): arriving at an Area and playing it its way (G-254), the free return to an Area's arrival place (G-251), items 57 and 64 of the driver's 5 Dec gap list, and light from a spell (G-113).
- **The fixes loop:** items 8 and 77 of the same list.
- **Combat:** more steps join the sequence when fights are built. Fight · Talk · Avoid stay out until then.
- The older unruled rows of the gap list: excluded ("exclude older unruled rows").

## Touches
05 (Explore, Encounter and Fight: The encounter; the Scene's "An encounter" row), 06 (Encounter; the Encounter panel and Encounter waiting card rows; tap budget 17), 07 (Encounters and fights: where the sheets' words, the reaction table, the distance unit and the short name come from), 03 and 04 (who reads the new log lines), 11 (G-225; three new format rows). Packs: the setting's encounter page (private).

## Constraints
- Hard rule 2: the sheets' words come from the pack, never the app; no book text in anything committed.
- Hard rule 5: the reaction, and anything that names the other side, never reaches a player's device.
- Hard rules 3 and 4: each answer is a command with a log line; Undo reverses, nothing is erased. Rule 10: no confirm, no disabled button.
- The app rolls no dice and decides no outcome.
- Mockups first: the sheets replace the layout of M6-7's approved Encounter panel, so Francis approves page 65 before a spec is written.
- "complete the ongoing loops and the encounter loop before starting any other work".

## Out of scope
Fights, the fight engine, Fight · Talk · Avoid, pursuit, morale, XP for an encounter; the players' own view of an encounter beyond the log lines; any change to the encounter check, its tables or "Reveal…".

## Open questions
See the ruling file's ⚑ 1 to ⚑ 9 and "Left open".

## Links (filled in later)
Ruling: `docs/design/rulings/encounter-loop-a-2026-12-05.md` · Mockup: `docs/design/mockups/december/65-encounter-loop-sitting-a.html` · Spec: — · Pull request: —
