# Intent: a setting and an adventure, shaped and taken in well

Author: Francis · Date: 2026-11-30 · Status: done (pull requests 385, 387, 412, 459, 476); accepted

## Problem
Loop 7 shapes a supplement. A setting pack (classic-advanced) and an adventure pack (island-keep-adventure) carry shapes that loop 7 does not cover. Both will be rebuilt later (loops 8 and 10), so the gaps must be found and closed first. Two sources, 30 Nov:
- **Francis's audit** of the setting's two books and of the adventure, section by section. The full lists stay in the private notes; this file keeps their structure only.
- **The Pack Creator's two surveys**, grouped Format, Tooling, Import, Review, and "the app can't model it". Its summary is in the private notes.

## Outcome
The pack format, the checker and the importer carry a whole setting and a whole adventure in one known shape. A GM attaches either one and sees its parts grouped as the books group them. The Pack Creator can rebuild both packs without hand fixes. Rules the app cannot play yet are on the roadmap, each with a recommendation.

## A setting (Francis's model)
- **Core Rules:** the base rules. Always on; only a setting has them. Optional rules change them.
- **Core Rule Option:** pick one way among several (a creation method; light or detailed encumbrance).
- **Optional Rule:** a switch on or off by itself.
- **Core GM Toolkit:** a GM toolkit that is **on by default** and can be switched off.
- **A follow-up choice** is offered only while its parent is on.
- **Groups follow the book's chapters.** Optional rules sit under the core rule they change (the combat options under one heading).
- **"Core Rules + Core GM Toolkit":** the rule is core; its tables and descriptions are in the toolkit.

## An adventure (Francis's model)
An adventure module is its own category; its parts are its subcategories.
- Advice, background, ending and appendices: GM toolkit. Hooks and rumours: player-facing, given out in a settlement.
- **Areas.** Each has a mode of play (point-to-point, or dungeon), its own knowledge and rules, an arrival location, a map and its key, an encounter table and its rule, stat blocks, and locations. A location has a description, knowledge, people, magic items, treasure, and possible companions (hirelings, pets).
- **A dungeon area** has level maps to scale, and rules for some levels.
- **Areas connect.** An area's entrance can lead to another area's location.
- **When adjacency is not in the book**, the Pack Creator draws one link sketch per area from the maps; Francis approves each; the pack marks those links "added, not in the book".
- The current adventure pack is the model up to the third area. After that it was not finished and needs work and tests.

## Tags in the audit
Bracketed tags are guides for the app, not names: [Downtime], [Settlement], [Expedition Mode], [Sequence of Play], [Charter], [Generator], [Encounter Tables], [Advice], [Knowledge], [Rumours]. The sitting says which the app already has, which the pack format should carry now, and which go to the roadmap (the Charter and companies; generators).

## Touches
- The pack format (07): the setting's part kinds and the adventure's areas, as above. Loop 7's parts, groups and pick-one are the base.
- The checker, the importer and Update: the Pack Creator's items, as ruled.
- The GM's switches for a setting: visible, so mockups first.
- **One home for hidden and unidentified items** in 07: the rules now spread over several sections, restated in one place, the others linking to it. It says outright that every item shows players a readable name and that an id is for the machine only. Written by docs-sync after loop 7 merges; it moves and restates, and changes no behaviour; a gap it finds is a ⚑.

## Constraints
- **Ids.** Each pack keeps its pack id and drops nothing. A rename goes through loop 7's `replaces`.
- **The setting's ~255 hidden or cursed items take neutral ids** (the rule of 22 Nov: an id hints at nothing), renamed through `replaces`. The six other packs that use those ids (48 uses) move to the new ids in the same rebuild.
- **No game IP in the repository:** the two aliases and invented examples only.
- **Order:** 7b's design may start now. Its specs wait for loop 7 to merge. Loop 7c (the skill) comes only after complete retros of 7 and 7b. Then the rebuilds: loop 8 the setting, 9 the zine, 10 the adventure.
- **The prime directive:** calm screens. A setting's long list of switches is grouped and folded.

## Out of scope
- Playing the rules the app cannot model yet. The sitting lists each for the roadmap, with when and how. The surveys name: more than one class at a time, individual initiative, morale, spell books, a combat options list, non-lethal damage, training, wind, strongholds, a calendar of events, starting from premade characters, and maps for a virtual table (G-235).
- The rebuilds themselves (loops 8 to 10).

## Open questions
- None. ⚑1 (the hidden items' ids) is answered by the rule of 22 Nov (an id hints at nothing): see Constraints.

Francis, 30 Nov, on the draft and its answers: "yes".
