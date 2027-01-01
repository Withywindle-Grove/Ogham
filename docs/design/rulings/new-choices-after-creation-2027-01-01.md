---
status: absorbed
milestone: new choices of existing characters (#2803)
absorbed-into: `docs/05-features.md` (To finish; a power that the kindred gives), `docs/06-screens-and-design.md` (To finish card; Spell list pop-up; Prepared spells; Level-up preview sheet), `docs/03-roles-permissions.md`
supersedes: the part of #2575, #2577 and #2769 that left these picks to the GM alone after approval
---

# A class or a kindred gains a choice: each existing character is told (2027-01-01)

Francis, 1 January 2027, 17:20 UTC: **"Any feature we've added to a class after creation should send a notification to the existing character to make their new selection"**.

Francis, card, 1 January 2027, 17:51 UTC, on "Let the player pick a new spell, power or spell list, not only the GM?": **"The player picks"**. Neither is a word to merge or to push.

| Id | Ruling | Whose |
|---|---|---|
| nca-1 | When a class or a kindred gains a choice, each existing character that should have it gets one line in Notices, which is the same line as on To finish. It stays until the pick is made. | Francis |
| nca-2 | It does not matter why the choice is new: an app update, a pack update, or a rule that the GM switched on later. The line is worked out from the setting as it stands. Nothing is stored or sent. | Claude |
| nca-3 | The character's own player makes the pick, also after approval. The GM can still make it too. | Francis |
| nca-4 | The player can only add what is owed. They can't change or remove a pick, take more than is owed, take one from another list, or pick for another character. The database checks each of these. | Claude |
| nca-5 | A line that nobody can clear is not shown: no line where a table can't be read, or where the sheet has no field to keep the pick. | Claude |
| nca-6 | A list that is asked once, at creation, is not asked again. Its player may have left it empty on purpose. What a class gives once at creation (gear, coin) is not given later. A freeform character gets no line for creation's steps or for its class's languages, and its player asks the GM for a power or a spell list. A language that a score gave is creation's: where the sheet can't tell it from one that the class teaches, it is not asked. | Claude |
| nca-7 | The log says the pick, and one Undo takes it back. A spell list is undone by its player only while no spell was added since; else the GM undoes it. The GM sees what is still owed on To finish, on the character's sheet. | Claude |
| nca-8 | What the GM takes out of a spell book counts as owed again: the app works out what is missing and keeps no record of why. So the line comes back, and the player may pick again. | Francis, 2027-01-01, 20:10 UTC: "Yes", to "If you as the GM take a power out of a spell book, should the player get the notice again and pick a new one?" |

## Every kind of choice

| Choice | What gives it | Asked of an existing character | Since |
|---|---|---|---|
| Weapon skills | the class, by level; the campaign's rule | yes | before |
| Expertise points | the class, by level; the campaign's rule | yes | before |
| A talent or a trait list with set levels | `atLevels` on the list | yes | before |
| Level-0 spells | `known.byLevel`, a rule switched on | yes | #2769 |
| First spells of a class | `spellcasting.firstSpells`, `learnByLevel` | yes, while the book holds none of them | #2803 |
| Powers of a class | `spellcasting.known` | yes, as many as are missing | #2803 |
| The spell list | a class that offers two lists or more | yes; on the Magic tab since #2575 | #2803 |
| A power of the kindred | `races[].firstSpells` | yes; on the Magic tab since #2577 | #2803 |
| A language at set levels | `languagesAtLevels` on the class | yes | #2803 |
| A roll or a growth of earlier levels | the kindred's or the class's table | yes; in Experience since #2569 | #2803 |
| A patron or a circle | the optional rule | its own line (#2681, pcp-2) | #2681 |
| A list asked once (a background, a look) | a trait list without `atLevels` | no (nca-6) | |
| Gear and coin that a class gives | the class, at creation | no (nca-6) | |
| A figure that the class changes | the class | no pick to make: the sheet follows the class | |

A new kind of choice needs a row here, and a line on To finish (`finishSteps`, `src/app/FinishCreation.tsx`), in the change that adds it.

## What the GM still picks

The database refuses the player ("Only your GM can pick this one.") where it can't read the rule surely:

- a caster from a book whose number of first spells comes from the book table, by a score;
- a spell that the character's patron moves on or off the list (the others on the list are the player's);
- a class or a list that a pack changes in a way the database does not read.
