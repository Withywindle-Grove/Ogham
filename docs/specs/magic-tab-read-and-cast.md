---
status: built, merged to `main` 2026-12-16 as 5dfba6f6 (PR #1009; sitting C held 16 Dec). Departures: see "Built, with departures" at the foot. Written 2026-12-10 from Francis's `/to-spec` in the sitting's thread (the first of four, mt-1; no interview: everything below was ruled at sitting A, mt-1 to mt-38, and drawn on page 84). Parts checked against the code on the branch's base. The test seams and sitting B are ruled (Further Notes)
loop: the Magic tab, loop 9a of four (mt-1): read and cast. Then 9b memorise and pray (the patron's standing and disfavour with it), 9c spell books, 9d spell effects
parent: #975
rulings: docs/design/rulings/magic-tab-a-2026-12-10.md (mt-1 to mt-38; the proposals mt-2 to mt-10 stand as ruled with page 84's approval, mt-27). 09 lines in docs/09-new/claude-project-thread-8yvzx5.md. Read with them: la-10 (the Magic tab's bento, 79-9 D), la-1 to la-6 (the button fill, groups, the toast), la-12 (a die glyph before every roll), mm-1, mm-12, mp-6, mp-20 (the built tab, rows, sheet and one-tap cast), psb-4 to psb-6 (pinned spells), mg-2, mg-10 (cantrips), MG6 (a spell that brings light), a5-1, a5-3 (reversible by list; the magic chapter as reference), mp-11 to mp-13 (turning as data), pt-3, pt-4 (the patron's entry)
intents: docs/intents/magic-tab-2026-12-10.md
tickets: RC-1 #979, RC-2 #980, RC-3 #981, RC-4 #982, RC-5 #983, RC-6 #984, RC-7 #985, RC-8 #986, RC-9 #987, RC-10 #988 (filed 2026-12-10 after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent).
mockups: december/84-magic-tab-sitting-a.html (page 84), approved 2026-12-10: the tablet frames by Francis (84-B1 mt-24; the page mt-27; 84-N mt-37), the phone frames 84-P1 and 84-P2 by Claude after the audit. This loop builds 84-A1, 84-B1, 84-F1 (its "What it does in play" part waits for 9d), 84-G1, 84-H1, 84-I1, 84-M (the ember colours), 84-N4 and 84-P1. The PC does not differ from the tablet
when: written now; **no ticket thread starts until the level-up loop is merged to `main`** (Francis's order of 8 Dec: 8 level-up, then 9 the Magic tab)
migrations: none (Turn the undead spends a use through the built `character.useAbility`)
---

# Spec: the Magic tab, read and cast (loop 9a)

The Magic tab today is a Prepare row and a list of the spells ready, by level, each with Cast (`src/app/MagicTab.tsx`, `MagicTab`). It does not say whether the caster is arcane or divine. It does not show what is left today at a glance. A player cannot read the setting's magic chapter or browse a spell list from it. A cleric's Turn the undead lives in the class's words. This loop rebuilds the tab as page 84 draws it: a head that names the kind of caster, a bento of what matters today, the spells in memory with embers for their castings, the spell's sheet in the book format, the magic chapter word for word, every spell list as a book table, and Turn the undead as a tile and a pin. Memorising, praying, spell books and spell effects are the next three loops.

Every example is invented (hard rule 2): Wenna Rook, an arcane caster (magic-user, level 5); Brother Aldo, a divine caster (cleric, level 4) who serves the Lantern Saint; spells Glimmer, Reed whisper, Ward of the fen, Unmake fear (reversed: Make fear), Phantom lantern, The long lantern, Mend wounds (reversed: Open wounds), Hold the wicked; Saltmere Fen.

## Problem Statement

At the table, a caster's player cannot see at a glance how much magic is left today: the tab is a plain list, and a spell prepared once shows no mark at all. Nothing says whether the character is an arcane or a divine caster, though the setting treats the two differently. The setting's magic chapter (memorising, casting, effects, arcane and divine magic, turning the undead) is in the pack and nobody reads it in the app (G-139): players open the book. A player who wants to browse a spell list, or check a spell that is not in their memory, has no way in from the tab. A spell's sheet does not say what casting needs. A reversible spell does not show its other name on the tab. A cleric turns the undead from memory of the book's table, and cannot keep it At hand. The divine caster's patron is only a name.

## Solution

**The head** (mt-2, mt-16, mt-17, mt-21; 84-A1, 84-B1). No screen title. The top bar holds, centred, the character's name, a chip, and the class and level ("Magic-user, level 5"). The chip reads "Arcane caster" (the info colour, a wand) or "Divine caster" (the warning colour, a sun), from the class's `spellcasting.castingType`. On a phone the chip reads "Arcane" or "Divine" and wraps under the name if it must (84-P1).

**The bento** (mt-3, mt-13 to mt-15, la-10; 84-A1, 84-B1). The left column is tiles on the bento grid of 79-9 D. Each tile's value is in the heading type at 24 px. A tile that opens a rule carries a chevron, and the whole tile is the tap (mt-14). The top of the bento is level with the first spell level on the right.

- **In memory today** (the big tile): a line a spell level, "Level 1" then an ember for each casting left and a cold dashed ring for each one cast, at that level, for every spell ready. No "x of y" (mt-15): the marks say it. The tile is as tall as its levels.
- **Next rest**: what the caster gets back at the next rest ("Same as today" when nothing new is chosen), the kind of recovery in words under it ("After a full night's sleep, then study" for an arcane caster, "After rest, then prayer" for a divine one, with the time only where the pack gives it), and one button: **Memorise…** (arcane) or **Pray…** (divine). In this loop the button opens the built Prepare screen (`src/app/PrepareScreen.tsx`); loop 9b replaces it with page 84's Memorise and Pray sheets.
- **Spell book** (arcane): the number of spells in the book. **Spellbook…** opens the built Spell book tab of the sheet's Magic section (`src/ui/MagicBlock.tsx`) in this loop; loop 9c replaces it with the Spellbook sheet (84-E).
- **Serves** (divine, with a patron): the patron's name. The tap opens the patron's whole entry (84-N4, below). The mask and the standing come with loop 9b.
- **Casting**: the caster's save against spells as its value (from the built saves), and what casting needs under it, in the pack's words where the pack gives them (⚑ B3). The tap opens the magic chapter at its casting section.
- **Running now**: see ⚑ B1.
- **Turn the undead** (a class with a turning ability, mt-30; 84-B1): the range of Hit Dice the turner affects by a roll ("1 to 4 Hit Dice by a roll") as its value, the targets for the turner's level under it ("2 HD: 5+ · 3 HD: 9+ · 4 HD: 13+ on d20", with the die glyph, la-12), and **Turn** (an icon button). The tap anywhere else opens the full rules of turning.
- **Magic rules** and **Spell lists**: one button group across the column (la-4).

**The spells in memory** (mt-4, mt-11, mt-23, mt-25, mt-38; 84-A1, 84-B1). The right column lists the spells ready today by spell level, under the level line ("Level 1 · 3 a day"), as today (`magicTabLevels`). Each row: the pin star (the built star icon, filled when pinned, mt-38 finding 5), the name, an ember for each casting when it is ready more than once, its facts under it (duration, range), and **Cast**. A reversible spell shows its other way on the line under its name ("⇄ or Open wounds, chosen at the cast"). A spell with no casting left is crossed out and its line says "cast", as built. A tap on the row opens the spell's sheet.

**Embers** (mt-23, mt-25; 84-L, 84-M). A casting left is a glowing ember: blue for an arcane caster, gold for a divine one, the chip's colour. A casting spent is a cold dashed ring in the muted colour, the same for both. Embers replace the use pips on the Magic tab's rows, in the In memory today tile, and on a pinned spell's block At hand. The trait chips and the sheet's spells-a-day line keep their pips.

**Cast** stays one tap with the toast and Undo (mp-6, as built: `useCast`). A reversible spell whose rules choose the way at the cast (`spellcasting.reverseAt: "cast"`, the default; G-250) asks which way first, on its sheet: two buttons, the spell's name and its reversed name (84-F1). A reversible spell under `reverseAt: "memorise"` casts as memorised (loop 9b stores the way; until then, the normal way).

**The spell's sheet** (mt-7, mt-11, mt-19; 84-F1). In the book format of the day (mt-19: the content is approved, the format follows the latest standards): the name; a line of labelled facts (Level, Range, Duration, Save); the description as the pack gives it; for a reversible spell a sub-heading with the reversed name and its words; a Notice "To cast:" with what casting needs (⚑ B3) and "Once cast, it leaves your memory"; the source line; the pin star and ✕ at the head (a plain ✕, mt-37); **Cast** at the foot while a casting is left. The part "What it does in play" (targets, the condition, cumulative) waits for loop 9d.

**Magic rules** (mt-9, mt-30; 84-G1). A sheet with the setting's magic chapter word for word (`rulesSets[].magic`), its headings as the contents at the left, the chosen section at the right in the book format. Other attached packs' magic rules follow under their own names, in the packs' order. The tiles' chevrons open it at their section (Casting at its casting section, Turn the undead at turning).

**Spell lists** (mt-9; 84-H1). A sheet with one book table of every spell on every spell list of the attached packs. Filters, one button group a row: the list, the level, the pack. Each row: the name, the level, the list, and two marks: "in your book" and "in memory". A row opens the spell's sheet (without Cast unless it is ready).

**The patron's entry** (mt-36, mt-37; 84-N4). The Serves tile opens the patron's whole entry from its pack, word for word, in the book format: the built `patronEntry` (`src/modules/characters/patrons.ts`), with its source line. Its ✕ is plain.

**At hand on the Player tab** (mt-10; 84-I1). Beside pinned spells (built: `src/app/player/PinnedSpells.tsx`), a player can pin Turn the undead: its block in the Weapon in hand block's look, its targets line and **Turn**. A pinned spell's block shows embers. An item's spell-like power waits for ⚑ B2.

**The phone** (84-P1). The bento two tiles across (In memory today across the full width), the rule buttons as one group, then the spells. The head as above.

## User Stories

**The head**
1. As a player, I want the Magic tab to say whether my character is an arcane or a divine caster, so that I know which rules apply to me.
2. As a player, I want the chip in my caster kind's colour with its icon, so that I can tell the kind without reading.
3. As a player, I want my character's name, chip, class and level centred in the top bar, so that the tab starts with what matters and wastes no line on a title.
4. As a player on a phone, I want the chip short ("Arcane") and wrapping under the name if it must, so that nothing is cut off at 375 px.
5. As a player of a class with two casting kinds in its pack, I want the chip to follow the class's own `castingType`, so that it never guesses.
6. As a player of a class with no `castingType`, I want no chip, so that the app never says something the pack does not.

**In memory today**
7. As a player, I want one tile that shows every level's castings left as embers, so that I see what is left today at a glance.
8. As a player, I want a spent casting shown as a cold dashed ring, so that I see what I have used without reading numbers.
9. As an arcane caster's player, I want blue embers, so that they match my chip.
10. As a divine caster's player, I want gold embers, so that they match my chip.
11. As a player, I want the tile as tall as its levels and no "x of y", so that the tile has no empty space and no extra words.
12. As a player with nothing ready, I want the tile to say so in the built words ("Nothing ready", and why), so that I know what to do next.
13. As a player whose cantrips are always ready, I want them left out of the embers (they are never spent), so that the tile counts only what runs out.
14. As a player whose glimmers have uses a day, I want those uses as embers too, so that every limited casting reads the same.
15. As a player who reads with a screen reader, I want each level read as "Level 1: 2 of 3 left", so that I hear what the marks show.
16. As a player who does not see colour well, I want the left and spent marks to differ by shape (a filled ember, a dashed ring), so that colour is never the only cue.

**Next rest, Spell book, Serves, Casting**
17. As a player, I want a Next rest tile that says what I get back at my next rest, so that I know whether to change my choice.
18. As an arcane caster's player, I want the button to read Memorise…, so that it uses my class's word.
19. As a divine caster's player, I want the button to read Pray…, so that it uses my class's word.
20. As a player, I want the tile to say how the class recovers, with the time only where the pack gives it, so that I never read an invented number.
21. As an arcane caster's player, I want a Spell book tile with how many spells my book holds and a Spellbook… button, so that my book is one tap away.
22. As a divine caster's player with a patron, I want a Serves tile with my patron's name, so that my patron is on the tab.
23. As a divine caster's player, I want to tap my patron's name and read the patron's whole entry, word for word, so that I can check my strictures and prayer at the table.
24. As a divine caster's player with no patron, I want no Serves tile, so that the tab shows no empty box.
25. As a player, I want a Casting tile with my save against spells and what casting needs, so that I can answer the GM at once.
26. As a player, I want to tap the Casting tile and land on the chapter's casting section, so that the full rule is one tap away.
27. As a player, I want every tile that opens a rule to carry a chevron, so that I know it opens.
28. As a player, I want each tile's value in the heading type at 24 px, so that the bold words stand out (mt-13).

**Turn the undead**
29. As a cleric's player, I want a Turn the undead tile, so that turning is as clear as casting.
30. As a cleric's player, I want the tile to show the Hit Dice I affect and the roll I need against each kind at my level, so that I do not open the book's table.
31. As a cleric's player, I want Turn to roll the die and show the result, so that I can tell the GM what I rolled.
32. As a GM, I want the player only to roll and read, and to decide myself what is turned, so that turning stays mine until the combat loop (mt-30).
33. As a cleric's player whose turning has limited uses, I want Turn to spend one with Undo, so that the count stays right.
34. As a player, I want the turning's full rules one tap away from the tile, so that I can check excess and order.
35. As a player whose class turns only from a later level, I want no tile before then, so that the tab shows only what I can do.
36. As a player of a class with a turning ability but no spells yet, I want the Magic tab all the same, with the Turn tile, so that turning is not lost.

**The spells**
37. As a player, I want the spells in memory grouped by level with the level's spells a day, so that I read them as the book lists them.
38. As a player, I want each spell's pin star on its row, so that I can pin it without opening it.
39. As a player, I want the pin as the built star icon, filled when pinned, so that it looks like every other pin in the app.
40. As a player, I want a spell ready twice to show two embers on its row, so that I see each casting.
41. As a player, I want a reversible spell to show its other way on the line under its name, so that a long name does not wrap.
42. As a player, I want a spell with no casting left crossed out and marked "cast", so that I do not try it again.
43. As a player, I want a tap on a row to open the spell's full sheet, so that the rules are one tap away (mt-11).
44. As a player, I want Cast to stay one tap with a toast and Undo, so that casting is quick and safe.
45. As a divine caster's player, I want a reversible spell to ask which way at the cast, so that I can choose Mend wounds or Open wounds then.
46. As an arcane caster's player, I want a reversible spell to cast the way I memorised it, so that I am not asked twice.
47. As a player whose spell's pack is gone, I want the row kept by its id, as built, so that nothing I prepared disappears.

**The spell's sheet**
48. As a player, I want the spell's sheet in the book format, so that it reads like the book.
49. As a player, I want its level, range, duration and save on one labelled line, so that I find them at once.
50. As a player, I want a reversible spell's reversed form under its own sub-heading, so that I read both ways.
51. As a player, I want a Notice saying what casting needs, so that I know before I cast.
52. As a player, I want to see where the spell comes from (the source line), so that I can find it in the book.
53. As a player, I want Cast at the foot while a casting is left, and only then, so that I never cast what I do not have.
54. As a player, I want the pin star at the sheet's head, so that I can pin from the sheet as today.

**Magic rules**
55. As a player, I want a Magic rules button that opens the setting's magic chapter word for word, so that I never need the book for magic.
56. As a player, I want the chapter's headings as contents, so that I can jump to memorising, casting, turning or lost spell books.
57. As a player, I want other packs' magic rules under their own names after the setting's, so that I know which book a rule comes from.
58. As a player, I want a rule tile to open the chapter at its section, so that I land where I need to be.
59. As a GM, I want the same reader for every player, so that we read the same words.
60. As a player whose setting has no magic chapter, I want the button to say so in a pop-up instead of opening an empty sheet, so that it never looks broken (never a disabled button).

**Spell lists**
61. As a player, I want a Spell lists button that opens every spell of every list in one book table, so that I can browse what exists.
62. As a player, I want to filter by list, by level and by pack, so that I find a spell in a long table.
63. As a player, I want each row to say whether the spell is in my book and in my memory, so that I see what I have.
64. As a player, I want a row to open the spell's sheet, so that I can read any spell.
65. As a player, I want Cast on that sheet only when the spell is ready, so that browsing never spends a casting.
66. As a GM, I want the same table on my device, so that I can check a spell a player names.

**At hand**
67. As a cleric's player, I want to pin Turn the undead to the Player tab, so that I turn without leaving it.
68. As a cleric's player, I want the pinned Turn block in the Weapon in hand look with its targets and Turn, so that it reads like my other actions.
69. As a player, I want a pinned spell's block to show embers, so that it matches the Magic tab.
70. As a player, I want a pin whose thing is gone kept and ignored, as built (`livePins`), so that nothing breaks.

**The phone and every state**
71. As a player on a phone, I want the tiles two across and In memory today across the full width, so that I read it in one look.
72. As a player on a phone, I want every target at least 44 px, so that I can tap with a thumb.
73. As a player, I want long spell names and a level with nine spells to wrap and stay readable, so that messy data never breaks the tab.
74. As a player in dark mode, I want the embers to glow on the dark tile, so that they stay visible.
75. As a player, I want the pop-up lines of this loop at the larger reading size (mt-35), so that the words are easy to read at the table.

## Implementation Decisions

### The readers (pure; seam A; none: data and logic only)

- **The tab's view model.** One pure function beside `magicTabLevels` in `src/modules/characters/magicView.ts` gives the whole tab as data: the head (the casting kind from `spellcasting.castingType`, or none), the tiles in order with their values (In memory today's levels, each with castings left and spent; Next rest; Spell book or Serves; Casting; Turn the undead), and the levels of rows (each row adds its pin state, its embers and its other way for a reversible spell). It composes the built readers (`magicTabLevels`, `slotsOf`, `livePins`, `patronOf`, the saves) and never repeats them. No words: the screens hold the words.
- **The casting kind** comes only from the class's `spellcasting.castingType`; a class without one gets no chip and the arcane embers' look is not used (the embers take the muted ink).
- **Who has the tab** (`hasSpells`, `src/app/MagicTab.tsx`): today a caster with slots, or anything ready. It widens to a class with a turning ability at the character's level. Its readers: `PlayerScreen` (the tab's presence, `playerTabs` and `phoneTabs`, the restored tab) and nothing else.
- **Turning.** A new pure reader of the class's turning ability: `abilities[].turning` with its `turningTableId` (07, mp-11 to mp-13; G-138), the table a `matrix` by the turner's level and the undead's Hit Dice. It gives the tile's value (the Hit Dice affected by a roll), the targets at the character's level (a number or an automatic result per Hit Dice), the die, and the uses (`uses`, `uses.per` including `turn`). A turning ability with no table (the result-band shape of G-138) shows its words and its die only. This closes part of G-138's "nothing reads it".
- **`reverseAt`** (07, G-250): read now. `cast` (the default) asks at the cast; `memorise` casts as memorised. G-250's line loses `reverseAt`.
- **The rest line** comes from `spellcasting.recover` (`restAndStudy`, `prayer`) as words for the kind; a time appears only where the pack gives one.
- **The magic chapter.** A pure reader of each attached pack's `rulesSets[].magic` (its `text.blocks`, through the built `readRuleText`): sections by heading, in the pack's order, the setting's first, then other packs under their own names. A section id lets a tile open it at its place (casting, turning).
- **The spell table.** A pure reader of every attached pack's spell lists and spells: one row a spell on a list (a spell on two lists is two rows), its level on that list, its pack; the filters' choices from the rows; "in your book" from the built `spellBookOf`, "in memory" from the ready spells.

### The screens (seam B; page 84)

- **`MagicTab`** (`src/app/MagicTab.tsx`) is rebuilt as the head, the bento (la-10's grid, the built tile parts of the look of the app loop) and the levels of rows. The Prepare row goes: Next rest's button takes its place.
- **Embers** are one new part in `src/ui/parts.tsx`, beside `UsePips`, with tokens for the two glows (no raw colour, hard rule 7). Its readers: `SpellLevel`'s rows (the Magic tab), the In memory today tile, `PinnedSpells` (At hand). `UsePips` stays for trait chips (`parts.tsx`), `PlayerTraits` and `MagicBlock`.
- **`SpellLevel`** (`src/ui/parts.tsx`) gains the pin star at the row's start (the built `EntryPinStar` look), embers in place of pips, and the line for the other way. Its readers: `MagicTab` and the gallery (`src/gallery/Gallery.tsx`).
- **`SpellSheet`** (`src/app/MagicTab.tsx`) gains the labelled facts line, the reversed sub-heading, the "To cast" Notice (the Notice look, mt-38 finding 1), the two-way Cast for `reverseAt: "cast"`, a plain ✕ (mt-37). Its readers: `MagicTab`, `PinnedSpells` (At hand), and the new Spell lists sheet.
- **New sheets:** Magic rules (contents and section, 84-G1); Spell lists (filters and the book table, 84-H1); the patron's entry (the built `patronEntry` in the book format, 84-N4). Each a sheet from the tab, closed by a plain ✕.
- **Turn** rolls the turning die on the device, shows the result in the toast with the targets it meets ("Rolled 11: turns 2 HD and 3 HD"), and spends a use through the built `character.useAbility` where the ability has uses; the toast's Undo gives the use back. The GM decides what is turned (mt-30). No new command, no migration.
- **At hand** (`src/app/player/PinnedSpells.tsx` and the Player tab's At hand list): a pinned turning ability (a `trait` pin, keyed by the ability's name, as built) shows as a block in the Weapon in hand look with its targets and Turn. A pinned spell's block shows embers.
- **Words** follow the voice guide (06): "Memorise…", "Pray…", "Spellbook…", "Turn", "Magic rules", "Spell lists", "In memory today", "Next rest", "Same as today", "Serves", "Casting", "Turn the undead", "in your book", "in memory". The pack's words stay the pack's.
- **Sizes** (mt-35): the pop-up and sheet lines of this loop take the larger reading size; the final draft's impeccable audit checks them.

### Pack format (07) and the pack checker (none: data and logic only)

- No new field unless sitting B rules ⚑ B3 (what casting needs) or ⚑ B2 (an item's power). `pack:check` gains no check in this loop otherwise.

### Not changed

- Cast's command and the database (`character.castSpell`, `cast_spell`), Prepare's command, the cantrip group's rules, the sheet's Magic section (`MagicBlock`, `magicOf`), pins' storage (`readPins`, `livePins`).

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes in a real browser), never how a part is built inside. Each test's purpose is written first as a plain sentence. No real book's words, names or numbers (hard rule 2): invented packs only.
- **Seam A, the pure readers** (Vitest, beside `src/modules/characters/magicView.test.ts`): the tab's view model for an arcane caster, a divine one, a caster with no `castingType`, a turning-only class, nothing ready, an always-ready cantrip group, a glimmer with uses a day; turning's targets by level from an invented matrix, the no-table shape, uses per turn; `reverseAt` both ways; the chapter's sections in order with another pack's after; the spell table's rows, filters and marks. Prior art: `magicView.test.ts`, `cantripGroup.test.ts`, `src/modules/library/gmReference.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the head's words and chip; the tiles in order and each tile's tap; the embers' read-aloud words; the pin star on a row; a reversible spell's line and its two-way Cast; the spell sheet's facts line, Notice and source; the Magic rules contents and a tile opening its section; the Spell lists filters and marks; the patron's entry; Turn's toast and Undo; a pinned Turn block At hand. Prior art: `src/app/magicTabPin.test.tsx`, `src/app/cantripScreens.test.tsx`, `src/app/minorSpells.test.tsx`.
- **Seam C, the layout suite** (real browser, WebKit): page 84's built frames at 1180 and 375 px, light and dark, with a 45-letter spell name, a level of nine spells and 999; the bento's top level with the first spell level; 44 px targets; the embers' glow visible on both tiles. Prior art: `tests/layout/magic-pin-star.spec.ts`, `tests/layout/player-p2-spells.spec.ts`, `tests/layout/gallery.spec.ts`.
- No database seam: no command, event or stored row is added (Turn reuses `character.useAbility`).

## Out of Scope

- Memorise and Pray as page 84 draws them (84-C, 84-D, 84-P2), the patron's standing, the mask, disfavour and its penalty (84-N1 to 84-N3): loop 9b.
- The Spellbook sheet, several books, adding a spell, a book lost or captured (84-E): loop 9c.
- What a spell does in play: targets, "on whom?", conditions, concentration, cumulative effects (84-F1's last part, 84-F2): loop 9d.
- Research, new spells, magic items: the downtime loop (mt-1).
- Deciding what is turned or destroyed: the GM, until the combat loop (mt-30).
- The other two ways to cast (G-259) and the sheet's Magic section (`MagicBlock`).

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes, the three seams"): three existing seams, no new one: A the pure readers, B the drawn screens, C the real-browser layout suite.

**Sitting B** (ruled by Francis 2026-12-10, card "Yes to both": each lean below is the ruling):

- **B1, Running now.** Page 84 draws a Running now tile (a spell under concentration or with time left). The app times only one kind of spell today: one that brings light (MG6). Lean: this loop shows Running now for the spells the app already times (a lit light), and "Nothing running" otherwise; loop 9d widens it to every duration and concentration.
- **B2, an item's spell-like power At hand** (mt-10, F-023). The pack format has no ability with uses on an item. Lean: rule a small shape at sitting B (an item's `abilities`, as a class's: `{ name, note, uses }`, read by the built uses machinery) and build the pin in this loop; else the item's power moves to loop 9d.
- **B3, what casting needs** (the Casting tile and the sheet's "To cast" Notice). The pack holds it only as the chapter's words. Lean: a new optional `spellcasting.castingNeeds` (the pack's words), filled by pack pass 2; without it the tile shows the save alone and the Notice is left out.

**Order** (for `/to-tickets`): the readers first (the view model, turning, the chapter, the spell table), then embers and `SpellLevel`, then the tab, then the sheets, then At hand. The Magic tab's bento uses the look of the app loop's tile parts, so it waits for that loop on `main`.

**Fragile.** `SpellLevel` and `PinnedSpells` are read on two tabs: their pictures move together. The ticket that changes them lists every moved picture.

## Built, with departures

PR #1009 (tickets #979 to #988; review fix rounds A to D). One migration, `20261213090000_rc10a_988_item_abilities_hidden.sql` (RC-10a: an item's abilities kept hidden on an unidentified item). Sitting C, 16 Dec 2026: every flag ruled; what it left for later is tickets #1286 to #1294, all open. Loop 9b (`magic-tab-memorise-and-pray.md`, 84-R) changed some of these rows since; each says so.

| Spec line | Built as | Where |
|---|---|---|
| RC-1: the view model sits "beside `magicTabLevels` in `magicView.ts`" | Its own file: `magicView.ts` was at the 400-line limit (cs-10) | `src/modules/characters/magicTabView.ts:166` |
| RC-1: the Casting tile's save | The first save whose key, name or short word says "spell"; none if none does. Sitting C: keep; a pack field is #1290, open. The tile is Spell save since 9b (84-R1) | `src/modules/characters/magicTabView.ts:106` |
| RC-2: `hasSpells` is read by `PlayerScreen` only | `GmCampaign`'s Players row reads it too (tfg-2), with the character's level | `src/app/GmCampaign.tsx:263` |
| RC-2: the turning die is read | From the table's own `die`, else the one die its words name; no field. Sitting C: a pack field, #1291, open | `src/modules/characters/turning.ts:91` |
| RC-3: other packs' rules "under their own names" (84-G1 draws one "Your other packs" group) | Each other pack is its own group | `src/app/MagicRulesSheet.tsx:50` |
| RC-3: sub-headings in a section (84-G1) | Every heading is a section; the data has one heading level. Sitting C: nested, #1292, open | `src/modules/characters/magicChapter.ts:53` |
| RC-3: the phone (84-G1 draws the tablet only) | Under 700 px the contents come first and a section opens over them with "‹ Back". Claude's to approve; sitting C named no change | `src/app/MagicRulesSheet.tsx:79` |
| RC-4: filters "the list, the level, the pack" as button groups | The pack is a pick ("All packs ▾") beside a "Find a spell" field; a filter with one choice is not drawn | `src/app/SpellLists.tsx:148` |
| RC-4: each row has "two marks" | One mark: in memory (with its count) wins over in your book | `src/app/SpellLists.tsx:41` |
| RC-4: each row has the level | One table a level; the level is in the caption ("Arcane spells, level 1") | `src/app/SpellLists.tsx:47` |
| RC-5: the divine ember (84-M1 draws #c9872a) | #b97f1c in light, for 3:1 on the page; dark keeps #e0a445 | `src/ui/tokens.css:89` |
| RC-5: a reversible spell's other way on its row (84-B1 draws a middle dot) | Joined by a comma (words rule 11). A spell memorised reversed reads "⇄ memorised as …" (9b) | `src/ui/parts.tsx:1957`, `src/app/MagicTab.tsx:280` |
| RC-5: embers on pinned spells (84-I1 draws none) | The pinned block At hand shows embers, as the spec says | `src/app/player/PinnedSpells.tsx:90` |
| RC-6: "the full sheet beside" the tab; the head in the bar (mt-2) | The tab takes the whole width on a tablet and PC. The chip and the class line are a row at the top of the tab, at the left; the name is not repeated (84-Q1 to 84-Q4; Francis, 13 Dec). Sitting C: approved | `src/app/PlayerScreen.tsx:856`, `src/app/MagicTiles.tsx:285` |
| RC-6: "Memorise…", "Pray…", "Spellbook…" | "Memorise", "Pray", "Spellbook", each with its icon left of its word (Francis, 11 Dec). Spell lists uses `scroll-quill`: `secret-book` is not in the app's set | `src/app/MagicTiles.tsx:174`, `src/app/MagicTiles.tsx:269` |
| RC-6: Next rest's value; Spell book's value | While Same as today is off, "3 spells chosen" (9b, 84-R2); while the first spells are open, "Ready at once. N slots empty". Spell book shows the count ("7 spells"), not a book's name | `src/app/MagicTiles.tsx:25`, `src/app/MagicTab.tsx:60`, `src/app/MagicTiles.tsx:182` |
| RC-6: Casting's value "the caster's save against spells" | Spell save since 9b (84-R1): "Roll d20: 13+ saves.", or "Save 13" where the rules give no roll. With no save against spells the tile is not drawn | `src/app/MagicTiles.tsx:32`, `src/modules/characters/magicTabView.ts:192` |
| RC-6: In memory today with nothing ready | Reads "None" (the column says "Nothing ready") | `src/app/MagicTiles.tsx:136` |
| RC-6: tile values "at 24 px" (mt-13) | 24 px is a named variant of the Tile grid, not its 30 px. Under 600 px the half-width values are 20 px (84-P1, 84-Q4; review fix B; Claude approved at sitting C) | `src/app/MagicTab.css:48`, `src/app/MagicTab.css:52` |
| RC-6: the head's space | The head sits 8 px under the bar and the bento 16 px under it (84-Q1 to 84-Q4), by negative token margins (review fix B) | `src/app/MagicTab.css:238` |
| RC-6: two columns | From 900 px; a tablet held upright gets one column | `src/app/MagicTab.css:28` |
| RC-6/RC-2: a turner with no spells | Only Turn the undead and the rule buttons | `src/app/MagicTab.tsx:207` |
| RC-6: Running now reads the lit light | "Nothing running" otherwise; the time is the light's words ("3 turns left"), not "Concentrating. 3 turns left"; widened by 9d | `src/app/MagicTiles.tsx:227` |
| RC-7: the sheet's facts line (84-F1 draws dots) | Joined by commas. "Save" shows the spell's save keys as the pack writes them | `src/app/SpellSheet.tsx:67`, `src/app/SpellSheet.tsx:135` |
| RC-7: a reversed form with "its words" | Its name, range and duration only; no words field. Sitting C: optional `reversed.text`, #1293, open | `src/modules/characters/magicTabView.ts:149` |
| RC-7: two buttons "the spell's name and its reversed name" | "Cast <name>" and "Cast <reversed name>", the Button row's answers variant | `src/app/SpellSheet.tsx:101` |
| RC-7: the Notice says "Once cast, it leaves your memory" | Behind an ⓘ since #1133 C-75; left out for an always-ready spell (a cantrip group; mg-2, mg-10) | `src/app/SpellSheet.tsx:91` |
| RC-8: the patron's entry as 84-N4 (one line for Followers and Holy symbol, garb last, "From Homebrew: ..., p. 3") | `patronEntry`'s order and words, each heading on its own line; the source reads "From your setting’s rules: Fen Rules." | `src/app/PatronEntrySheet.tsx:19` |
| RC-8: the Serves tile (84-B1 draws no chevron) | A tap tile with the chevron (mt-14); since 9b the patron's mask stands after the name | `src/app/MagicTiles.tsx:205` |
| RC-9: "The app never rolls in R1" (2026-10-18) | Turn rolls the die on the device, the one roll the app makes | `src/app/turnWords.ts:50` |
| RC-9: targets "2 HD: 5+ · 3 HD: 9+" and the toast | Commas for dots (words rule 11); the toast names an automatic result with the pack's word and says "turns nothing" when none is met | `src/app/turnWords.ts:24` |
| RC-9: Turn with a matrix | With no matrix the value is "By a roll"; with no target at the level, "None at your level" | `src/app/turnWords.ts:15` |
| RC-9: Turn with no die or no use | Opens a pop-up that says why; spends nothing (hard rule 10) | `src/app/turnUndead.tsx:86` |
| RC-9: the chevron at the tile's top right (84-B1) | At the right of the tap area, left of Turn: two buttons side by side | `src/app/MagicTiles.tsx:246` |
| RC-9: a turning table reaches a player | Only where the pack marks it `"gmOnly": false`; else "By a roll". Sitting C: through the pack, no code | `src/app/turnWords.ts:15` |
| RC-9: a pinned Turn At hand | Also stays in Abilities and traits, so it shows twice. Sitting C: show once, #1288, open | `src/app/player/PinnedTurn.tsx:2` |
| RC-10: an item's power At hand (B2) | Pinned from its row in Abilities and traits (where every ability with uses is pinned), keyed "<item>: <power>"; it shows in both places, with Use | `src/app/player/PinnedItemPowers.tsx:21` |
| RC-10: a pin's key | A key past 80 letters is refused ("That name is too long to pin."). Sitting C: `pack:check` warns, #1289, open | `src/modules/characters/pins.ts:35` |
| RC-10: a power told before its item's name | Its key changes when the name is told; the old pin is ignored. Sitting C: leave it | `src/app/player/PinnedItemPowers.tsx:21` |
| Fix A: Spell lists as 84-H1 draws it | Title in ink, captions centred, the pick a small button. The list and level groups are the joined round switch (no part draws 84-H1's square groups); the sheet is the 720 px Wide card (84-H1 draws about 1000 px). Sitting C: ship as built; match 84-H1, #1286, open. Since 9b the caster's own lists come first, the rest behind "More lists ▾" | `src/app/SpellLists.tsx:119`, `src/app/SpellLists.tsx:106` |
| Fix A: a spell opened from Spell lists | Says the caster's kind after its level on the caster's own list only; no pack list carries a kind. Sitting C: ship as built; pack lists name their kind, #1287, open | `src/app/SpellLists.tsx:236` |
| Fix B: one read of what a character carries | `loadCarriedLines` gives the ids and the held lines in one read; a failed read shows the error line before the screen opens, a toast after. No mockup draws it. Sitting C: keep as built | `src/modules/characters/restLoad.ts:91`, `src/app/PlayerScreen.tsx:471` |
| Fix B: the GM's line for a hidden ability | `FACT_KEYS` gains `abilities`: the line names each ability once | `src/app/ItemSheet.tsx:138` |
| Fix C: the title of Spell lists and Magic rules | A Dialog variant, Large title: ink, sentence case, 24 px | `src/ui/Dialog.tsx:272` |

**Review and sitting C.** Review of 13 Dec (4 Important, 13 nits) and three delta reviews (to `0ee8ee56`) found no leak on hard rule 5. Fix D drops the gallery's wrap of Spell lists in book type (the app does not wrap it; no row, no code line). Sitting C approved the Magic tab as built (84-A1, 84-B1) and the phone figures at 20 px (Claude, 84-P1, 84-Q4); the rule buttons' place is #1294, open.

**Owed.**
- The pack's rest-time field and the rest's time on the sheets and the Next rest tile: not built in 9b either (`magic-tab-memorise-and-pray.md`, "Owed from 9a's sitting C").
- 9c and 9d: the book's name on the Spell book tile (9c); Running now for every duration and concentration (9d).

Decisions: `docs/09-decisions-log.md`, 2026-12-10 to 2026-12-13, tag `[ui]`.
