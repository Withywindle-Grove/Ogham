---
status: pending
milestone: December first play (a small loop from Francis's Player screen feedback of 29 Nov; before 5 December)
absorbed-into: docs/05-features.md (Skills), docs/06-screens-and-design.md (Details ledger; List row; Skills block; Pinned block, Pinned row), docs/specs/player-sitting.md (the #163 line), docs/07-content-packs.md (classes' `abilities`; best-of skills; trait-list entries; `option`), docs/11-modelling-gaps.md (G-236, G-237), docs/09-decisions-log.md (2026-11-29); the build is pending (`docs/intents/2026-11-29-player-feedback.md`)
supersedes: the look of an entry's name in the Player tab's Details, "Standard tap look, no underline (27 Nov)" (the departure of ticket #163 in `docs/specs/player-sitting.md`, and the "no underline, Francis 2026-11-27" of 06's Details ledger row), from plf-10. Nothing else: pib-3, fl-1, fl-5 and ga-4 stand
---

# Player screen feedback of 29 November (2026-11-29)

A short design sitting with Francis on 29 Nov 2026, one question at a time. He tested the live Player screen and sent eight points. This sitting rules on three: the names in Details, two skills that are one, and abilities that offer a roll. The other five go elsewhere (a code fix in progress; pack data; loop 5b). The ids are `plf-1` to `plf-12`: plf-11 and plf-12 were added the same day, after the driver passed on one more point (an ability that an optional rule replaces) and the frame the first ten left undrawn. The examples are invented.

## What was found first

| Fact | Where |
|---|---|
| The Skills list shows everyone's skills, then every skill of the class. Nothing hides a class skill | `skillsOf`, `src/modules/characters/play.ts` |
| A pack can already say that an everyone's skill takes the better of its own chance and a class skill: `fill: { best: ["base", { classSkill: "<code>" }] }` (ga-4). The app reads it for the number only | 07, "best-of skills"; `bestFill`, `src/modules/library/fills.ts` |
| A class skill written in words the app cannot read as a chance cannot be compared, so the everyone's skill keeps its base | `successChance`, `src/modules/library/skillChance.ts` |
| An ability has no field for a chance. Its row shows uses, "at level N" or nothing. Only skills carry a chance | 07, classes' `abilities`; `traitFigure`, `src/app/CharacterSheet.tsx` |
| `pack:check` has no rule about an ability's text | `scripts/check-pack.mjs` |
| An entry's name in the Player tab's Details is the full sheet's boxed value. Francis chose it on 27 Nov ("no underline") | `PlayerDetails`, `src/app/player/PlayerDetails.tsx`; 06, Details ledger |
| Underlined text only goes somewhere (fl-1). A name that opens its entry, inside a line of words, is "a link inside a sentence" | 06, "Links and buttons" |

## Rulings

| ID | Question | Ruling | Francis said |
|---|---|---|---|
| plf-1 | Two skills that are one: which row shows, and how the app knows | The everyone's skill shows, with the better chance. The class skill it names in `fill.best` (`classSkill`) has no row of its own. That link is how the app knows; no new pack field | "only one should show"; "A" |
| plf-2 | The class value cannot be compared | Both rows show, as today. The hiding needs a class value the app can read as a chance | "B" (the designer leaned hide; told to him as the lean) |
| plf-3 | What the kept row carries | When the class's chance is the one used, the skill's pop-up says where it came from: "From your class: Keen ear, 3-in-6." If the pack says the GM rolls the class skill, the kept row is a GM roll too. The class skill's own paragraph is not shown | "A" |
| plf-4 | Scope check, a roll on an ability | Now: before first play, in one small loop with plf-1 to plf-3 and plf-10 | "A" (Now); "A" at the summary |
| plf-5 | The pack field | An ability may carry `roll`: one fixed chance, in the skill's shape (a die, a target, the roll mode). On the abilities of classes, of kindreds and of trait-list entries. A chance that grows by level stays in the ability's words; the audit lists those, and it is ruled again if there are any | "A" |
| plf-6 | The pack checker and the audit | A malformed `roll` is an error. A note lists each ability or trait whose words name a chance ("N-in-6", "N %", "N+ on dN") and that has no `roll`. That list is the audit; the Pack Creator runs it on the PC over every pack. "Roll", "chance" or "save" alone raise no note. A note never fails a pack | "do an audit"; "A" |
| plf-7 | Words and field disagree (finding 1 of page 53) | A note when an ability's words name one chance and its `roll` gives another | "A: approve with findings 1 and 4" |
| plf-8 | The row | Frame 53-1, approved: the skill row's figure (the die's glyph, then the chance) at the right of the ability's row, before the chevron, on the Player tab's pinned rows and the full sheet's Abilities and Traits rows. It never wraps. On a pinned block (an ability with uses) the figure ends the second line, after the uses (finding 4). An ability not yet gained shows "at level N" and no figure | "should display a 2-in-6 die roll"; "A: approve with findings 1 and 4" |
| plf-9 | The pop-up | Frame 53-2, approved: one labelled line, "Roll", between the ability's words and "From": the figure, then how to read the die in the Skills list's words ("Roll d6: 2 or lower succeeds."). No roll, no line. Nothing rolls a die | "A: approve with findings 1 and 4" |
| plf-10 | The names in Details | Frame 53-3, look B: an entry's name (kindred, class, alignment, background) is underlined accent text, the quiet link's look. On the Player tab's Details only; the full sheet keeps its boxes. It replaces the 27 Nov "no underline" | "i've changed my mind: race/class/alignment can be underlined"; "B"; "A" (Player tab only) |
| plf-11 | An ability that an optional rule replaces (a class whose optional rule turns two of its abilities into skills still shows the old abilities' words) | An ability may carry the format's own `option` ("<option id>[=<choice id>]", 07): it shows only while that choice is the one in force, so `"option": "<id>=off"` hides it while the rule is on. No new field; abilities are one more place that reads it. The app leaves the ability out everywhere it lists abilities. `pack:check` checks it as it does elsewhere. Built now, in the same loop. It only hides a row, so it needs no frame | "A: reuse `option`, Now" |
| plf-12 | plf-3's line in the skill's pop-up | Frame 53-4, approved: a labelled line, "From your class", then the class skill's name and its chance ("Keen ear, 3-in-6."), after the setting's words and before the source, where the pop-up's Expertise line sits. No line when the skill's own chance is used | "A: I draw it now"; "A: approve" |

## The scope check (plf-4)

> **Scope check — a roll on an ability**
> **What:** an ability or trait can carry a roll; its row and pop-up show it, as a skill does.
> **Now:** goes in December first play · cost about 1 day · pushes back loop 5b by that day · chance of redoing work low
> **Later:** goes after 5 December · cost then the same · what we lose by waiting: at first play the roll is read in the ability's words only
> **Signals:** touches the pack format → usually cheaper now
> **Recommendation:** Now, because it is small and the audit, the long part, can start at once.
> **Options:** A Now · B Later · C R2 · D Drop

Ruled A. The hidden skill row (plf-1) and the names in Details (plf-10) are changes to built screens of the same size or smaller; Francis put them in the same loop.

## fl-1 and plf-10

fl-1 stands. A name in a Details line opens its entry and sits inside a sentence ("Kindred Marsh-born. Small, sure-footed folk of the fens."), so it is a link that goes somewhere, in the quiet link's own look. No new exception is made. The designer leaned look A (ink), because the label beside the name is already in an accent colour; Francis saw both and picked B.

## Not ruled here

| Point of his feedback | Where it goes |
|---|---|
| "Attack" in Details; the modifier that should read "+0"; drag to reorder with a mouse | A code fix in progress (the driver) |
| A light's name without its capital; the class skill written in words the app cannot compare (his "it's die roll should be '2-in-6'") | Pack data, the Pack Creator. Until the pack is corrected, plf-2 applies and both rows show |
| A save's own description | Approved on 25 Nov; it enters loop 5b |

## Not drawn

- plf-3's line was not drawn at first (the intent's ⚑ 1). It is frame 53-4 now, approved (plf-12).
- Nothing else. Finding 4's redraw (the figure on a block's second line) and look B at 375 px were drawn after his picks; he saw both pictures after and approved them ("A: yes, both").

## The designer's choice, for Francis to object to (plf-11)

- An ability hidden by its `option` keeps what the character stored for it: its pin, its place in the pinned order and its uses spent. They show again if the rule changes back. Nothing is erased (hard rule 4).

## Not checked

- plf-11's case came from the driver's message, not from a pack read here. The Pack Creator confirms the two abilities and writes the field.

- No private pack was read. How many abilities name a chance, and whether any chance grows by level, is not known; the audit (plf-6) will say.
- No built screen was photographed. Page 53 is drawn from main's code at 329778d and from Francis's pictures of the live app.
- Contrast was not measured again; every colour on page 53 is a token 06 already measures.
- `impeccable critique` is the condensed port: no detector or script ran. Its first five findings were written before the skill was loaded in the session; it was then loaded and run, and gave findings 6 and 7, put to Francis after. He picked 6 (the builder uses the app's focus ring) and not 7 (the pop-up's small line stays): "A: 6 only".

Docs to update: 05 (Skills), `docs/specs/player-sitting.md` (the #163 line), 06 (Details ledger; List row, the Sheet row; Skills block; Pinned block, Pinned row), 07 (classes' `abilities`; best-of skills; trait-list entries), 11 (G-236), 09, the mockup index. 04: no line changes, because nothing stored changes (a pack's entry keeps its fields as given; `roll` is one more). The Code column of 06 is left to the build.

09 lines (2026-11-29):

- [sheet] Scope: one row for two skills that are one: an everyone's skill that takes a class skill through `fill.best` shows alone with the better chance; the class skill has no row; when the class value cannot be compared both rows show; the kept row says "From your class: …" and takes the class skill's GM-roll mark (plf-1 to plf-3) — Francis: "only one should show"; the pack's own link is how the app knows, so no new field.
- [packs] Scope: an ability may carry a roll, built now, before first play: `roll` (a die, a target, the roll mode) on the abilities of classes, kindreds and trait-list entries; one fixed chance; a chance by level stays in the words (plf-4, plf-5; G-236) — Francis: "A" (Now); it touches the pack format, so it is cheaper now.
- [packs] `pack:check`: a malformed `roll` is an error; an ability whose words name a chance with no `roll`, and one whose words and `roll` disagree, are notes; the first note is the audit, run on the PC over every pack (plf-6, plf-7) — Francis: "do an audit"; narrow patterns, so a note means a roll to show.
- [ui] An ability's row shows its roll as a skill's row does (the die's glyph and the chance; on a block with uses, at the end of its second line), and its pop-up gains a "Roll" line; page 53, frames 53-1 and 53-2, approved 2026-11-29 with findings 1 and 4 (plf-8, plf-9) — Francis: "other traits abilities offering dice rolls should show them".
- [packs] Scope: an ability may carry the format's `option`, and shows only while that choice is in force, so an optional rule that turns an ability into a skill hides the old ability; no new field; built now; the pin and the uses of a hidden ability are kept (plf-11; G-237) — Francis: "A: reuse `option`, Now"; a patch cannot take an entry out of a list.
- [ui] The skill's pop-up says "From your class", the class skill's name and its chance, when the class's chance is the one used; page 53, frame 53-4, approved 2026-11-29 (plf-12) — the frame plf-3 lacked; no ticket stops short.
- [ui] Scope: an entry's name in the Player tab's Details is underlined accent text, the quiet link's look (fl-1: it goes to its entry, inside a sentence); the full sheet keeps its boxes; replaces the 27 Nov "no underline" of #163 (plf-10; page 53, frame 53-3 B, approved 2026-11-29) — Francis: "i've changed my mind: race/class/alignment can be underlined".
