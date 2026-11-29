---
status: absorbed
milestone: December first play (the Player screen feedback of 29 Nov: sitting B of its spec; before 5 December)
absorbed-into: docs/specs/player-feedback.md (Piece A, Piece C, Further Notes), docs/05-features.md (Player screen, Pinned abilities and traits, Details), docs/06-screens-and-design.md (List row; Skills block; Pinned block, Pinned row), docs/09-decisions-log.md (2026-11-29)
supersedes: pfb-4's first ruling here ("A"), by its revision the same day ("B"); nothing else. pfb-1 to pfb-4 settle the four ⚑ left open in `docs/specs/player-feedback.md` (Further Notes, B1 to B4); sitting A's rulings (plf-1 to plf-12, `player-feedback-2026-11-29.md`) stand
---

# The Player screen feedback: sitting B rulings (2026-11-29)

Sitting B of the Player screen feedback loop (`process-loop-2026-11-27.md`), held with Francis on 29 Nov 2026 on `docs/specs/player-feedback.md`. The ids are `pfb-1` to `pfb-4`, one each for ⚑ B1 to B4. Each was the spec's lean, "A"; pfb-4 was revised to "B" the same day, after the Pack Creator's answer (below). Each 09 line is at the end of `docs/09-decisions-log.md`, dated 2026-11-29.

## Tickets

The spec's five tickets, #250 to #254, under parent #249.

| Ticket | What | Issue | Rulings here |
|---|---|---|---|
| Piece A | One row for a skill that is two | #250 | pfb-1, pfb-4 |
| Piece B | The pack's roll on an ability, and the checker | #251 | none |
| Piece E | The names in Details as links | #252 | none |
| Piece C | The roll on an ability's row and in its pop-up | #253 | pfb-2, pfb-3 |
| Piece D | An ability that an optional rule replaces | #254 | none |

## Rulings

| ID | Question | Ruling | Francis said |
|---|---|---|---|
| pfb-1 | B1: the chance in "From your class: Keen ear, 3-in-6." when the class writes its skill in another style than everyone's | A: the class's own style, as its row read before it was hidden | "A" |
| pfb-2 | B2: an ability with uses that is not pinned (the Player tab's plain row with Use) and carries a roll | A: the figure at the end of its second line, as the pinned block | "A" |
| pfb-3 | B3: on the full sheet's row, an ability that has uses, or is a drawback, and a roll | A: the place shows the roll alone; the uses and "drawback" are in its pop-up and in what a screen reader hears | "A" |
| pfb-4, first ruling (superseded the same day by the row below) | B4: Expertise points on a class skill whose row is hidden | A: unchanged where the points are spent (the Expertise step lists the class's skills); the hidden row's Expertise line is shown nowhere for now | "A" |
| pfb-4, revised | B4, again, once the Pack Creator had found the case | B: the kept row's pop-up also carries the hidden class skill's Expertise line, and for the GM its Move points; the built pop-up's Expertise line, in its built place. Unchanged where the points are spent | "B" |

## What they mean

- **pfb-1.** The line says whose the chance is, in the book's words for it. So the figure on the kept row and the chance in the line can read in two styles ("3-in-6" above, "35 %" in the line). Which chance counts is not changed (ga-4).
- **pfb-2.** The plain row with Use is the block's row without its box, so it takes the block's place for the figure: after "N of M left, back each <refill>". The figure never wraps.
- **pfb-3.** The full sheet's place holds one thing and never wraps. With a roll, "1 use a day" and "drawback" leave the place; nothing is lost, since the pop-up and the spoken label keep them. An ability with no roll keeps the place as built.
- **pfb-4, first ruling (superseded).** Nothing in the Expertise step changes: it still lists the class's skills, the hidden one included, and the points count as they do. The hidden row's pop-up is the one way in to its Expertise line today, and to the GM's Move points for that skill; while the row is hidden neither has a way in. That is the "for now".
- **pfb-4, revised.** Why: the case is real. The Pack Creator found a class in a private pack whose optional rule gives it Expertise points, and one of its skills is the one an everyone's skill names in `fill.best`. So plf-1 hides that row, and with it the one way in to its Expertise line and to the GM's Move points. In the invented example: Keen ear takes points, and Listening hides it.
  - **When.** The kept row's pop-up shows the Expertise line whenever the hidden row's own pop-up would have: the class's points are in force and the hidden skill is one they are spent on. With no points on it, "No points. …", as built.
  - **Where.** The built place: the last labelled line, straight before the source (page 29, frame X6, approved 2026-11-20). "From your class" (53-4) comes before it, so the pop-up reads: the setting's words, "From your class", Expertise, the source. The line that says whose the chance is comes first; the points behind that chance follow it. With no "From your class" line (the skill's own chance counted, or a tie) the Expertise line stands there alone.
  - **The words and the part** are the built ones, unchanged: "2 points. Every skill starts at 1-in-6; at best 4-in-6", about the class skill, in the class's style.
  - **Move points** is the built button: plain, beside Got it, in the GM's view only, never in his view as the player (pg32-3). It opens the same Expertise step, which lists the hidden skill by its own name.
  - **Unchanged:** where the points are spent, how they count, the To finish line, Review. When both rows show (plf-2), each pop-up is as today. Nothing stored, no new command, no new permission case.

## To check

- **pfb-4, with the Pack Creator** (the driver has asked): does any class have both Expertise points (`skills.points`) and a class skill that an everyone's skill names in `fill.best`? If none does, pfb-4 costs nothing at the table. If one does, the answer is brought to Francis before it matters; pfb-4 stands until then.
  - **Answered the same day: one does.** It was brought to Francis, who ruled "B" (pfb-4, revised).

## Not checked

- No frame draws pfb-1's two styles side by side (53-4 draws them alike) or pfb-2's plain row with a figure (53-1 draws the block only). Francis ruled each knowing that. Each is shown as built, beside its frame, in the ticket's `pr-text.md`, and is seen at sitting C.
- No frame draws pfb-4's two lines together, or Move points on a kept row. 53-4 draws "From your class"; page 29's X6 draws the Expertise line as the last of three labelled lines before the source, with Move points beside Got it. pfb-4 puts the built line in its built place and draws nothing new, so no new page was made. It is shown as built, beside 53-4 and X6, in #250's `pr-text.md`, and is seen at sitting C.
- pfb-4 on a tie, or with no points: the Expertise line stands without a "From your class" line, so the pop-up does not name the class skill the points sit on (the Expertise step does). No new words were ruled; seen at sitting C.
- An everyone's skill that hides two class skills with points: not covered. None is known; one found is a scope check.
- No private pack was read at this sitting, nor for the revision: the case is the Pack Creator's finding, passed on by the driver.

## Docs to update

- Now, in this commit: `docs/specs/player-feedback.md` (Piece A, Piece C, Further Notes), `docs/09-decisions-log.md`.
- At the build, with the "not built" marks: 06's Skills block (pfb-1; pfb-4, the Expertise line and Move points on the kept row), List row and Pinned block, Pinned row (pfb-2, pfb-3); 05's Expertise points, the skill's pop-up (pfb-4).
- With the revision of pfb-4, in its own commit: `docs/specs/player-feedback.md` (the header, Solution, User Stories 12a and 12b, Piece A, Testing Decisions, Further Notes), `docs/09-decisions-log.md` (one line, superseding B4's "A" line), a comment on #250.
