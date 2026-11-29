---
status: built and merged 29 Nov 2026 (PR #257 into `main`, ab86e82); ruled at sitting B, sitting C approved the built screens (C1 to C4, F2 to F4); tickets #250–#254
loop: Player screen feedback of 29 November (a small loop before first play, 5 December)
rulings: docs/design/rulings/player-feedback-2026-11-29.md (plf-1 to plf-12); docs/design/rulings/player-feedback-b-2026-11-29.md (pfb-1 to pfb-4, sitting B; pfb-4 revised the same day, "B"). Standing and unchanged: ga-4 (best-of skills, 2026-11-03), fl-1 and fl-5 (links, 2026-11-03 and 2026-11-04), pib-3 (Details, frame P3), tc-1 (traits by source), G-40 (`option`, 2026-11-01), pg28-1 to pg28-8 (pinned abilities and traits)
intents: docs/intents/2026-11-29-player-feedback.md
mockups: december/53-a-roll-on-an-ability-and-details-names.html, approved 2026-11-29: frames 53-1 and 53-2 with findings 1, 4 and 6 (plf-7 to plf-9); frame 53-3, look B, on the Player tab only (plf-10); frame 53-4 (plf-12). Pictures under december/png/, `53-1` to `53-4`, light and dark. The Expertise line and Move points on the kept row (pfb-4): page 29, frame X6, approved 2026-11-20 (`december/png/29-X6-sheet-and-gm-light.png`, `-dark.png`), the built part in its built place
estimate (plf-4's scope check): about 1 day of building; it pushes loop 5b back by that day
---

# Spec: the Player screen feedback of 29 November

Francis typed `/to-spec` for it on 29 November. He tested the live Player screen that day and a short design sitting ruled on three of his points, then on two more the same day (plf-1 to plf-12). This spec is their build: one row for a skill that is one skill, a roll on an ability, an ability an optional rule replaces, and the names in Details.

Nothing stored changes: no migration, no new command, no new permission case, no event (Implementation Decisions). The pack format gains one field on an ability (`roll`) and reads one it already has in one more place (`option`). Every example is invented.

## Problem Statement

**One skill shows twice.** A class that is better at a skill everyone has shows it under two names: everyone's row and the class's own. The pack already says they are one skill (`fill.best` names the class skill, ga-4), but the app reads that for the number only. Francis: "only one should show."

**An ability that offers a roll shows none.** A kindred that hears water behind a wall on a d6 chance has the chance in its words only. Its row shows uses, "at level 3" or nothing, so the player opens the ability to find the chance. Only skills carry one. Francis: "other traits abilities offering dice rolls should show them, do an audit."

**An optional rule that turns an ability into a skill leaves the old ability showing.** The format's `option` hides the ability on the full sheet's lists, but the Player tab's rows with uses, a trait-list entry's powers and creation's lists do not read it, and no pack carries it on an ability yet. A patch cannot take an entry out of a list (G-237).

**The names in Details are boxes.** On the Player tab's Details a kindred's, class's, alignment's or background's name wears the full sheet's boxed value, inside a sentence. Francis chose that on 27 November and changed his mind on the 29th: "race/class/alignment can be underlined."

## Solution

**One row.** An everyone's skill that takes a class skill through `fill.best` shows alone, with the better chance. The class skill it names has no row while its value can be compared. When the class's chance is the one used, the skill's pop-up says so on one labelled line, "From your class": "Keen ear, 3-in-6." (frame 53-4). If the pack says the GM rolls the class skill, the kept row is a GM roll too. If the hidden class skill takes Expertise points, the kept row's pop-up also carries its Expertise line, and for the GM its Move points (pfb-4). When the class value cannot be compared, both rows show, as today.

**A roll on an ability.** An ability of a class, a kindred or a trait-list entry may carry `roll`: one fixed chance, in a skill's shape. Its row shows the skill row's own figure, the die's glyph then the chance ("2-in-6", "35%", "5+ on d6"), at the right before the chevron; on a pinned block, at the end of its second line (frame 53-1). Its pop-up gains one labelled line, "Roll": the figure, then how to read the die in the Skills list's words, "Roll d6: 2 or lower succeeds." (frame 53-2). Nothing rolls a die. The pack checker fails a malformed `roll`, and notes an ability whose words name a chance with no `roll` (that list is the audit) or a different one.

**An ability an optional rule replaces.** An ability may carry `option`, the format's own field. It shows only while that choice is in force, everywhere the app lists abilities. Its pin and its uses spent stay stored and show again if the rule changes back.

**The names in Details.** On the Player tab's Details an entry's name is underlined accent text, the quiet link's look, and opens its entry (frame 53-3, look B). The full sheet keeps its boxes.

## User Stories

**One row for a skill (plf-1 to plf-3, plf-12)**
1. As a player, I want one row for a skill my class and everyone share, so that I read one chance, not two.
2. As a player, I want that row to be everyone's skill, by its own name and in its own place, so that the list reads as the book's list does.
3. As a player, I want that row to show the better of the two chances, so that I never roll the worse one.
4. As a player, I want the skill's pop-up to say "From your class", the class skill's name and its chance, when the class's chance is the one used, so that I know why my number is not the book's general one (53-4).
5. As a player, I want no "From your class" line when the skill's own chance is the one used, so that the pop-up says only what is true.
6. As a player, I want the kept row marked as a GM roll when the pack says the GM rolls the class skill, so that I don't roll what the GM rolls in secret.
7. As a player, I want both rows to show when the class's value cannot be compared, as today, so that no chance of mine is hidden (plf-2).
8. As a player of a class with other skills of its own, I want those rows unchanged, so that only the doubled skill goes.
9. As a player of a class with no such skill, I want everyone's skill to show its own chance, as today.
10. As a player, I want a class skill with a very long name to wrap in the "From your class" line at 375 px, so that the line is never cut.
11. As the GM opening a player's sheet, I want the same one row and the same line, so that we read the same thing.
12. As a player, I want the class skill's own paragraph left out, so that the pop-up has one text (plf-3).
12a. As a player whose hidden class skill takes Expertise points, I want its Expertise line in the kept skill's pop-up, so that I still read my points and the skill's best (pfb-4).
12b. As the GM, I want Move points in that pop-up, so that I can still move a player's points on a skill that has no row (pfb-4).

**A roll on an ability (plf-5, plf-8, plf-9)**
13. As a player, I want an ability's chance on its row, as a skill's, so that I don't open the ability to find it.
14. As a player, I want the figure to be the skill row's own (the die's glyph, then the chance), so that every chance on the sheet reads one way.
15. As a player, I want the figure on a pinned row, at the right before the chevron, so that I read it on the Player tab (53-1).
16. As a player, I want the figure on a pinned block (an ability with uses) at the end of its second line, after the uses, so that the name, Use and the pips keep their room (finding 4).
17. As a player, I want the figure on the full sheet's Abilities and Traits rows, so that the full sheet says it too.
18. As a player, I want an ability I have not gained yet to show "at level 3" and no figure, so that I am not shown a roll I can't make.
19. As a player, I want an ability with no roll to keep its row as built, so that nothing else changes.
20. As a player, I want the figure never to wrap, and a long name to wrap instead, so that "35%" stays whole at 375 px.
21. As a player, I want the three ways a chance reads ("2-in-6", "35%", "5+ on d6") to be the ones skills use today, so that I learn one notation.
22. As a player, I want the ability's pop-up to carry a "Roll" line between its words and "From": the figure, then "Roll d6: 2 or lower succeeds.", so that I know how to read the die (53-2).
23. As a player, I want the ability's own words whole, as the pack writes them, so that the line adds and never replaces.
24. As a player, I want no line and no gap in the pop-up of an ability with no roll, so that it is as built.
25. As a player, I want nothing on the row or in the pop-up to roll a die, so that the table's dice stay the table's.
26. As a player, I want the power of a background or other trait-list entry I picked to show its roll the same way, so that where an ability comes from doesn't matter.
27. As a player using a screen reader, I want the row to say the name and then the chance in words ("5 or more on d6"), so that I hear what others see.
28. As a player using a keyboard, I want the app's own focus ring on a row with a figure, so that I see where I am (finding 6).
29. As the GM, I want the same figure and line when I open a player's sheet, so that I can answer "what do I roll?".

**The pack and its checker (plf-5 to plf-7)**
30. As a pack author, I want to write `roll` on an ability of a class, a kindred or a trait-list entry, in the shape a skill uses, so that the app can show the chance.
31. As a pack author, I want a chance that grows by level left in the ability's words, so that the field never says a wrong number.
32. As a pack author, I want a malformed `roll` to be an error, so that I fix it before the pack is used.
33. As the Pack Creator, I want a note for each ability whose words name a chance and that has no `roll`, so that the list is my audit.
34. As the Pack Creator, I want "roll", "chance" or "save" alone to raise no note, so that a note means a roll to show.
35. As a pack author, I want a note when an ability's words name one chance and its `roll` another, so that the row and the words agree (finding 1).
36. As a pack author, I want a note for a class skill named in `fill.best` whose value cannot be compared, so that I know why both rows still show.
37. As a pack author, I want a note never to fail a pack, so that the audit does not block an import.
38. As a pack author, I want `option` on an ability checked as it is everywhere else, so that a typo in an option's id is named.

**An ability an optional rule replaces (plf-11)**
39. As the GM, I want an ability gone from every list while the choice it names is not in force, so that the old ability's words don't sit beside the new skills.
40. As a player, I want it gone from the full sheet's Abilities and Traits, the Player tab's list, an entry's pop-up and creation alike, so that no screen disagrees with another.
41. As a player, I want my pin and my uses spent for a hidden ability kept, and back as they were if the rule changes back, so that nothing of mine is lost (hard rule 4).
42. As a player, I want a hidden pinned ability to leave no gap and no empty box in my pinned list, so that the list reads whole.
43. As a player, I want an ability with no `option` to show as today.

**The names in Details (plf-10)**
44. As a player, I want the kindred's, class's, alignment's and background's names in the Player tab's Details as underlined accent text, so that they read as links in their line (53-3, look B).
45. As a player, I want a tap on a name to open its entry, as today, so that only the look changes (fl-1, pib-3).
46. As a player, I want the name's tap 44 px high and 8 px from the next, with nothing else on the line a tap, so that my thumb finds it.
47. As a player, I want a very long name to wrap, underlined on each line, so that it is never cut at 375 px.
48. As a player, I want a value with no entry to stay plain words, so that an underline always goes somewhere.
49. As a player using a keyboard, I want the app's own focus ring on the name (finding 6).
50. As a player, I want the full sheet's Details and backstory unchanged, boxes and all, so that only the Player tab changes.
51. As the GM, I want my hidden fields under Details as built.

**The builder and the reviewer**
52. As a builder, I want each piece to name its frame and its approval date, or say "none: data and logic only", so that I build no screen Francis has not seen.
53. As a builder, I want the figure and the labelled line built from 06's listed parts, so that I rebuild none.
54. As the reviewer, I want no migration, no new command, no permission case and no event, so that nothing stored changes.
55. As the reviewer, I want every example in code, fixtures and tests invented, so that hard rule 2 holds.

## Implementation Decisions

**Pieces, for the tickets.** The driver sizes them (the intent: one ticket or two for the roll; whether D rides with B).

| Piece | Rulings | What | Frame | Order |
|---|---|---|---|---|
| A | plf-1 to plf-3, plf-12, pfb-4 | One row for two skills that are one; the kept row's GM-roll mark; "From your class" in the skill's pop-up; the hidden skill's Expertise line and Move points there | 53-4, approved 2026-11-29. The Expertise line and Move points: page 29, frame X6, approved 2026-11-20, as built. The hidden row itself: none, it only takes a row away | beside any |
| B | plf-5 to plf-7 | The reader takes `roll`; the checker's error and its notes | none: data and logic only | first of B, C, D |
| C | plf-8, plf-9 | The figure on an ability's row; the "Roll" line in its pop-up | 53-1 and 53-2, approved 2026-11-29 with findings 1, 4 and 6 | after B |
| D | plf-11 | `option` on an ability, read everywhere abilities are listed | none: it only hides a row (plf-11) | after B (the same readers) |
| E | plf-10 | The names in the Player tab's Details | 53-3, look B, approved 2026-11-29; finding 6 | beside any |

**Nothing stored changes.** `roll` and `option` are fields of a pack's entry, kept as given (04 has no line to change). A pin and the uses spent stay as stored. If a builder finds a piece cannot be built without a database change, that is a stop and a report to the driver.

**Piece A: one row (plf-1 to plf-3, plf-12, pfb-4)**
- The link is the pack's own: an everyone's skill whose `fill.best` names `{ classSkill: "<code>" }`. No new pack field.
- The class skill's row is left out when all three hold: the character's class has that skill at this level; the everyone's skill has a row; and the class's value can be compared, which means the best-of rule could count it (it reads as a chance and lands on the everyone's skill's own scale). Otherwise both rows show (plf-2).
- The one list of skills (the characters module's skills reader) decides it, so the Player tab, the full sheet and anything else that reads the list agree. No screen filters rows by itself.
- The kept row shows what it shows today: the better chance on its own scale, on a tie its own (ga-4).
- The kept row is a GM roll when the pack says so for either skill.
- The list tells the pop-up which class skill counted: its name as the class names it, and its chance. The pop-up shows "From your class" and "<name>, <chance>." after the setting's words and before the source, where the built pop-up puts its Expertise line (53-4). No line when the skill's own chance counted, or on a tie.
- The chance in that line is in the class's own style, as its row read before it was hidden, even when the kept row's figure is in another ("3-in-6" on the row, "Keen ear, 35%." in the line) (pfb-1).
- The class skill's own words (`skills.notes`) are shown nowhere for a hidden row (plf-3).
- Expertise points on a hidden class skill (pfb-4, revised 29 Nov, "B"): the kept row's pop-up carries the hidden class skill's Expertise line, and for the GM its Move points, whenever the hidden row's own pop-up would have: the class's points are in force and the hidden skill is one of the skills they are spent on. With no points on it the line still shows ("No points. …"), as built.
  - The line is the built pop-up's Expertise line, its part and its words unchanged ("2 points. Every skill starts at 1-in-6; at best 4-in-6"), about the class skill and in the class's style. No new part and no new words.
  - Its place is the built one: the last labelled line, straight before the source (page 29, frame X6). So the order is the setting's words, "From your class" when there is one, Expertise, the source. With no "From your class" line (the skill's own chance counted, or a tie) the Expertise line stands there alone.
  - Move points is the built button: plain, beside Got it, in the GM's view only, never in his view as the player (pg32-3); it opens the same Expertise step.
  - Nothing changes where the points are spent: the Expertise step lists the class's skills, the hidden one too, by their own names.
  - When both rows show (plf-2), each pop-up is as today: the class skill's carries its own Expertise line and the everyone's skill's carries none.
  - The list tells the pop-up which class skill is hidden under the row, as it tells it which counted; the pop-up reads the points as the built one does. Nothing stored, no new command and no new permission case.

**Piece B: `roll` on an ability, and the checker (plf-5 to plf-7)**
- The shape is 07's (classes' `abilities`): `roll: { die, target, rollMode? }`, a die of `d6` or `%`, a whole-number target (hard rule 8), the skill's two roll modes. One fixed chance.
- The app reads it on the abilities of classes, of kindreds (races) and of trait-list entries, and hands it on with the ability wherever the ability goes: the sheet's rows, the Player tab's rows and blocks, the pinned rows, the pop-ups.
- A `roll` the app cannot read is passed over: the row shows no figure, never a guess. The checker is what names it.
- The checker, `npm run pack:check`: a `roll` that is not that shape is an **error** (a die other than the two; a target that is not a whole number from 1 to the die's faces, or to 100 for `%`; an unknown roll mode) and fails the check, as the format's other errors do.
- Three **notes**, which never change the exit code: (1) an ability or trait whose `note` or `blurb` names a chance ("N-in-6", "N %", "N+ on dN") and has no `roll`; (2) one whose words name one chance and whose `roll` gives another; (3) a class skill named in an everyone's skill's `fill.best` whose value cannot be compared (technical, the intent's Touches). "Roll", "chance" or "save" alone raise none.
- Each note names the pack's entry and the ability, so the Pack Creator can find it.
- A chance by level is not modelled; the audit lists the abilities, and it is ruled again if there are any (plf-5).

**Piece C: the row and the pop-up (plf-8, plf-9)**
- The figure is the Sheet row's built figure for a skill (06, List row: the value's mark, the die's glyph, the chance in the pack's style), composed, never copied. What a screen reader hears follows the skill row ("5 or more on d6").
- A **Pinned row** (Player tab): the figure at the right, before the chevron; it never wraps, the name does.
- A **Pinned block** (an ability with uses): the figure at the end of its second line, after "N of M left, back each <refill>" (finding 4, the redraw Francis approved).
- An ability with uses that is **not pinned** (the Player tab's plain row with Use): the figure at the end of its second line, as the block; it is the same row without the box (pfb-2).
- The **full sheet's Abilities and Traits rows** (the Player tab's own full-sheet section too): the figure in the place where "at level N" sits. An ability not yet gained shows "at level N" and no figure.
- On that row, an ability with a roll that also has uses, or is a drawback, shows the roll alone, as frame 53-1 draws Lantern oath: "1 use a day" and "drawback" leave the place, and stay in its pop-up and in what a screen reader hears. With no roll the place is as built (pfb-3).
- A trait-list entry's power is drawn by the same row.
- The **pop-up**: one labelled line, "Roll", between the ability's words and "From": the figure, then "Roll <die>: <target> or lower succeeds." or "… or higher succeeds.", the Skills list's own words, from the same function that writes them for a skill. No roll: no line, no gap. The pop-up of an ability with uses (the block's own, with its dots) gets the same line after the ability's words.
- The line passes the Roll row guard (06, Roll row): the words about a roll sit in a part the guard allows. If frame 53-2 and the guard cannot both hold, stop and report.
- Focus: the app's own focus ring, nothing drawn anew (finding 6).
- 06's Code column for List row and for Pinned block, Pinned row is brought up to the build in the same pull request.

**Piece D: `option` on an ability (plf-11)**
- The field is the format's own, read by the built option reader: `"<option id>[=<choice id>]"`, with `onlyWithOption` as its alias.
- Built today: the full sheet's Abilities and Traits rows already leave out an ability whose `option` is not in force. Not yet: the Player tab's rows with uses and pinned list, a trait-list entry's powers, creation's lists of a class's or kindred's abilities, and an entry's pop-up.
- One rule for all of them: an ability whose `option` names a choice not in force is not in the list. The builder puts it at the highest place those lists share and uses the built reader; no list keeps a rule of its own.
- The rules browser and the GM reference show the book as the pack has it, as built (they read the entries themselves).
- A hidden ability's pin and uses spent stay stored. The pinned list draws no box for it, as it does today for a pin whose thing is gone, and Move up and Move down step over it. When the choice is in force again, the pin, its place and the uses are as they were.
- A rest gives back the uses of the abilities in the character's list only (as built: the rest names them from that list). So a hidden ability's uses spent stay as stored through a rest, and show as they were if the rule changes back (the ruling's "The designer's choice"). Nothing is erased.
- `pack:check` checks the field on an ability as it does elsewhere (an unknown option or choice is a note).
- Left as built: a shown ability that carries an `option` is listed with the class's abilities (tc-1). Nothing here moves a row.

**Piece E: the names in Details (plf-10)**
- On the Player tab's Details, an entry's name (kindred, class, alignment, background: any line whose value has an entry) is the quiet link: underlined accent text (06, Buttons, quiet; fl-1: it goes to its entry, inside a sentence). The underline is solid, in the accent.
- The tap is the name's own line, 44 px high, 8 px from the next tap; nothing else on the line is a tap. A long name wraps, underlined on each line.
- What a screen reader hears stays "<name>: open its entry".
- A line with no entry stays plain words. A figure's own tap inside a line stays as built.
- The full sheet's Details and backstory keep the boxed value. The boxed value part is not changed; the Player tab stops using it for these names.
- 06's Details ledger row (Code column) and `docs/specs/player-sitting.md`'s #163 line are brought up to the build in the same pull request.

**Docs at the build.** 05 (Skills), 06 (Skills block; List row; Pinned block, Pinned row; Details ledger) and 07 (classes' `abilities`; `option`; best-of skills) lose their "not built" and "not read yet"; 11's G-236 and G-237 are marked built. The same lines take sitting B's rulings: 06's Skills block (pfb-1; pfb-4, the Expertise line and Move points on the kept row), List row and Pinned block, Pinned row (pfb-2, pfb-3), and 05's Expertise points, the skill's pop-up (pfb-4).

## Testing Decisions

The three seams Francis approved (29 Nov, "Yes").

| Seam | What it tests | Prior art |
|---|---|---|
| 1. The whole app on the stand-in database (Testing Library), with an invented pack | The Skills list and a skill's pop-up; an ability's rows and pop-ups, with a roll and without; an ability hidden by its `option` on every list, its pin and uses kept; a name in Details opening its entry | `src/app/skillsLine.test.tsx` (the invented fixture pack on a campaign, the Player tab and the full sheet); `src/app/sheetTraitPowers.test.tsx` (a trait-list entry's powers); `src/app/player/PlayerTraits.test.tsx` (pinned rows and blocks, pop-ups); `src/app/player/PlayerDetails.test.tsx` (an entry's name as its tap); `src/app/pinnedSource.test.tsx` |
| 2. The pack checker run on invented packs | The error for a malformed `roll`; each of the three notes; no note for "roll", "chance" or "save" alone; a note leaves the exit code as it was; `option` on an ability checked | `scripts/pack-option-gates.test.mjs` (the notes, and `npm run pack:check` run on fixture packs); `scripts/pack-format.test.mjs`; the fixtures under `scripts/fixtures/` |
| 3. The real screen in a browser (layout checks) | Frames 53-1 to 53-4 at 375 px and at a tablet's width, light and dark, with long names | `tests/layout/player-p3-pins.spec.ts` (pinned rows and blocks); `tests/layout/player-p3-details.spec.ts`; `tests/layout/player-skills-line.spec.ts`; `tests/layout/player-popups.spec.ts`; `tests/layout/fullSheet.spec.ts` |

- A good test checks what a person sees or hears, or what the checker prints and returns; never how a part is built inside.
- Each test's purpose is written first, as a plain sentence.
- There is no database seam: nothing stored changes and no command is added.
- Seam 1 holds the one row: Wren's class has Keen ear at 3-in-6 and everyone's Listening is 1-in-6, linked by `fill.best`. The Skills list shows Listening at 3-in-6 and no Keen ear row, on the Player tab and the full sheet; the pop-up reads "From your class" and "Keen ear, 3-in-6."; with the class's value worse or equal, Listening shows its own chance and no line, and Keen ear still has no row; with the class's value written in words that cannot be compared, both rows show; a class skill the GM rolls makes Listening a GM roll; the class's other skills keep their rows; a class skill written in another style than Listening's reads in its own style in the line (pfb-1).
- Seam 1 holds the hidden skill's Expertise (pfb-4): with the class's points in force and 2 points on Keen ear, Listening's pop-up reads "From your class", then "Expertise" and "2 points. Every skill starts at 1-in-6; at best 4-in-6", then the source, in that order; with no points on Keen ear (a tie) it has no "From your class" line and reads "Expertise" and "No points. …"; the GM sees Move points beside Got it and it opens the Expertise step, which lists Keen ear; the player, and the GM in his view as the player, see no Move points; with the points not in force the pop-up has no Expertise line; a class skill that keeps its row keeps its own line, as built.
- Seam 1 holds the roll: Water sense (`roll` d6, 2) reads "2-in-6" with the d6's glyph on its pinned row and on the full sheet's row; Lantern oath (uses, `roll` 35 on `%`) reads "35%" at the end of its block's second line; Bog footing (equal or over, 5 on d6) reads "5+ on d6" and is heard as "5 or more on d6"; Marsh sight (no roll) is as built; Ward of light (gained at level 3) reads "at level 3" and no figure; a picked trait-list entry's power shows its roll. Each pop-up carries "Roll", the figure and "Roll d6: 2 or lower succeeds." (or "d100 … 35 or lower", "5 or higher"), between the words and "From"; Marsh sight's pop-up has no such line. Lantern oath not pinned reads "35%" at the end of its plain row's second line (pfb-2); on the full sheet's row it reads "35%" alone, its uses heard and in its pop-up (pfb-3). No "Roll" words sit outside a Roll row (the built guard).
- Seam 1 holds the hidden ability: with the optional rule on, an ability carrying `"option": "<id>=off"` is on no list (the full sheet's Abilities and Traits, the Player tab's list, its pinned list, creation's class step, the class's entry pop-up); pinned and with a use spent beforehand, it leaves no box; with the rule off again it is back, pinned in its place, the use still spent.
- Seam 1 holds Details: the kindred's name is a tap named "<name>: open its entry" and opens the entry; it no longer wears the boxed value's look; a value with no entry is plain words; the full sheet's Details still wears the box.
- Seam 2 runs the checker as the command does, on fixture packs written for it: one with a good `roll` (clean), one with each malformed `roll` (exit 1, the entry named), one with words naming a chance and no `roll` (a note, exit 0), one with words and `roll` disagreeing (a note, exit 0), one with "save" and "chance" alone (no note), one with a `fill.best` class skill written in words (a note), one with an unknown option on an ability (the built note).
- Seam 3 holds what a picture holds: the figure never wraps and never overlaps the name or the chevron with a 57-character name at 375 px; the block's figure sits at the end of its second line; each tap is 44 px with 8 px between; the "Roll" line and the "From your class" line wrap whole in a 343 px pop-up; the "From your class" and Expertise lines together, with Move points beside Got it, fit a 343 px pop-up with a long class skill name (pfb-4); the name in Details is underlined in the accent, wraps with a 64-character name, and shows the app's focus ring when focused; nothing spills sideways; the page's own layout checks find nothing.
- New layout fixtures go in the layout harness as a flag, as its other Player fixtures do: a character with the abilities above pinned, and one whose class skill is the one counted.
- Gallery pictures expected to change: those of the Player tab's Details open with an entry's name (piece E). Pieces A to D change a picture only where a fixture gains a `roll` or a `fill.best` link; each pull request says which.
- Not covered, honestly: no private pack is read by any test, so how many abilities name a chance is known only from the Pack Creator's run of the checker on the PC. Contrast is not measured again: every colour is a token 06 already measures.
- The examples are invented ("Wren", "Water sense", "Marsh sight", "Lantern oath", "Bog footing", "Ward of light", "Keen ear", "Listening", "Marsh-born", "Lantern Warden", "Fen Rules"): no game IP (hard rule 2).

## Out of Scope

- The pack data: writing `roll` and `option` into the private packs, the class skill's values written so they can be compared, a light's name with its capital. The Pack Creator's, on the PC.
- A save's own description: loop 5b.
- His other points of 29 November that were code fixes: merged in #245.
- The full sheet's Details. Any change there needs its own drawing.
- A chance that grows by level, and a roll on anything but an ability (an item, a spell).
- A tap that rolls a die. The table rolls its own.
- The block's short line (06's ⚑ 28) and a roll line under a section's heading (E7): as they were.
- Any change to how the best-of chance is worked out (ga-4), to pins or to uses.

## Further Notes

**Ruled at sitting B** (29 Nov 2026, `docs/design/rulings/player-feedback-b-2026-11-29.md`). B1 to B3 were the lean, "A". B4 was ruled "A" and revised to "B" the same day, when the Pack Creator found the case in a private pack.

| Was | Piece | Question | Ruling | ID |
|---|---|---|---|---|
| B1 | A | The chance in "From your class: Keen ear, 3-in-6." when the class writes its skill in another style than everyone's (a class skill at "35%", everyone's on a d6) | The class's own style, as its row read before it was hidden. Frame 53-4 draws the two alike | pfb-1 |
| B2 | C | An ability with uses that is **not** pinned (the Player tab's plain row with Use) and carries a roll | The figure at the end of its second line, as the pinned block. Frame 53-1 draws the block only | pfb-2 |
| B3 | C | On the full sheet's row, an ability that has uses, or is a drawback, **and** a roll: the place holds "1 use a day" or "drawback" today | The roll alone, as frame 53-1 draws Lantern oath; the uses and "drawback" are in its pop-up and in what a screen reader hears | pfb-3 |
| B4 | A | Expertise points on a class skill whose row is hidden: its Expertise line and the GM's Move points are reached from that row today | B: the kept row's pop-up carries the hidden class skill's Expertise line, after "From your class" and before the source, and for the GM its Move points. Unchanged where the points are spent. No frame draws the two lines together: 53-4 draws one, page 29's X6 the other | pfb-4 (revised) |

**To check, not to ask.**
- pfb-4, answered: the Pack Creator found a class with both Expertise points and a class skill named in an everyone's skill's `fill.best`, in a private pack with its optional rule on. It was brought to Francis, who ruled "B" (Piece A).
- pfb-4, seen at sitting C: on a tie or with no points, the Expertise line stands without a "From your class" line, so the pop-up does not name the class skill the points sit on (the Expertise step does). An everyone's skill that hides two class skills with points is not covered: none is known, and one found is a scope check.
- The full sheet already hides an ability by its `option`; piece D's work is the other lists. The builder confirms each list against seam 1's test before changing it.
- A shown ability that carries an `option` is listed with the class's abilities even when it is a kindred's (tc-1, as built). A kindred's ability gated "=off" would so sit under Abilities while shown. Left as built; told here so it is not a surprise.
- plf-11's case came from the driver's message, not from a pack read at the sitting. The Pack Creator confirms the two abilities and writes the field.
- `impeccable critique` on page 53 was the condensed port; no detector or script ran (the ruling's "Not checked").
- Page 53 is drawn from main's code and from Francis's pictures of the live app, not photographed. Each visible piece shows its built screen beside the frame in its `pr-text.md`.
