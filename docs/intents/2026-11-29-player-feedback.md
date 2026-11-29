# Intent: Player screen feedback of 29 November

Author: Francis (written by the design agent from his rulings) · Date: 2026-11-29 · Status: ruled (plf-1 to plf-12); waiting for the driver to make a loop of it, before 5 December

## Problem
Francis tested the live Player screen on 29 Nov. Three of his points need a build after a ruling:
- A skill shows twice under two names: the class's own and everyone's. "Only one should show."
- An ability whose words offer a roll shows no roll on its row or in its pop-up. "Other traits abilities offering dice rolls should show them, do an audit."
- The names in Details are boxes. "I've changed my mind: race/class/alignment can be underlined."

## Outcome
A player reads one row for one skill, with the better chance. A player reads an ability's chance on its row, as on a skill's, without opening it. The names in Details read as links in their line.

## Touches
- The Skills list (06 Skills block; `skillsOf`): a class skill that an everyone's skill names in `fill.best` has no row while its value can be compared; the kept row takes its GM-roll mark and says where the chance came from (plf-1 to plf-3). Data and logic, then one line in the skill's pop-up (frame 53-4, plf-12).
- The pack format (07, classes' `abilities`): the reader takes `roll` on the abilities of classes, races and trait-list entries (plf-5; G-236).
- The ability's row and pop-up (06 Pinned block, Pinned row; List row, the Sheet row): the figure and the "Roll" line (plf-8, plf-9).
- An ability's `option` (07; plf-11; G-237): every list of abilities leaves out an ability whose `option` names a choice not in force (the sheet's Abilities and Traits, the Player tab's pinned list, an entry's pop-up, creation). Its pin and uses stay stored. `pack:check` checks the field as elsewhere. No frame: it only hides a row.
- The pack checker: one error and two notes (plf-6, plf-7). Technical, beside them: a note for a class skill named in `fill.best` whose value cannot be compared (plf-2's case), so the Pack Creator finds it.
- The Player tab's Details (06 Details ledger; `PlayerDetails`): the name's look (plf-10).
- The private packs, on the PC: the Pack Creator runs the checker's note over every pack and fills `roll`; they also write the class skill's values so they can be compared.
- Docs at the build: 05 (Skills), 06's Code column.

## Constraints
- Mockups: `docs/design/mockups/december/53-a-roll-on-an-ability-and-details-names.html`, approved 2026-11-29. Frames 53-1 and 53-2 with findings 1, 4 and 6; frame 53-3, look B; frame 53-4. A visible ticket names its frame.
- plf-10 is the Player tab's Details only. The full sheet's boxes stay.
- fl-1 stands: the name is a link that goes to its entry. A 44 px tap, 8 px from the next one.
- Nothing rolls a die. The figure and the line are to read.
- One fixed chance only. No chance by level.
- A note never fails a pack. Examples invented; no private pack in the repo (hard rule 2).
- Integers for the target (hard rule 8). No stored data changes; no migration.

## Out of scope
- His other points of 29 Nov: "Attack" in Details, the "+0" modifier, the mouse drag (a code fix in progress); the light's capital and the class skill's written value (pack data); a save's own description (loop 5b).
- The full sheet's Details. Any change there needs its own drawing.
- A chance that grows by level, and a roll on anything but an ability (an item, a spell).

## Open questions
- None open. ⚑ 1 (the skill pop-up's line had no frame) is closed: frame 53-4, approved (plf-12).
- For the driver to size: one ticket or two for the roll (the reader and the checker; the row and the pop-up); whether plf-11 rides with the reader.

## Links (filled in later)
Ruling: `docs/design/rulings/player-feedback-2026-11-29.md` · Plan: — · Pull request: — · Status report: —
