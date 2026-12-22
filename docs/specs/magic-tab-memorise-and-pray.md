---
status: built, merged to `main` 2026-12-20 as fd3a655e (PR #1320; tickets #989 to #994, and section 84-R). Departures: see "Built, with departures" at the foot. Written 2026-12-10 from Francis's `/to-spec` ("for each of the next three loops"; no interview: everything below was ruled at sitting A, mt-1 to mt-38, and drawn on page 84). Parts checked against the code on the branch's base. The test seams and sitting B are ruled (Further Notes)
loop: the Magic tab, loop 9b of four (mt-1): memorise and pray, with the patron's standing and disfavour
parent: #976
rulings: docs/design/rulings/magic-tab-a-2026-12-10.md (mt-5, mt-18, mt-26, mt-28, mt-29, mt-31 to mt-35, mt-37, mt-38). Read with them: mp-1 to mp-5, mm-4, mm-5 (the built Prepare, Same as yesterday, the GM's rest prompt), fsr-1 to fsr-10 (the first spells), a5-1, a5-3 (`duplicates`, `recover`, the magic chapter), pt-1 to pt-8 (patrons), and loop 9a's spec (docs/specs/magic-tab-read-and-cast.md)
intents: docs/intents/magic-tab-2026-12-10.md
tickets: MP-1 #989, MP-2 #990, MP-3 #991, MP-4 #992, MP-5 #993, MP-6 #994 (filed 2026-12-10 after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). MP-1 = Home One.
mockups: december/84-magic-tab-sitting-a.html (page 84), approved 2026-12-10. This loop builds 84-C1, 84-C2, 84-D1, 84-D2 (its withheld level now comes from the penalty, mt-34), 84-N1, 84-N1b, 84-N2, 84-N2b, 84-N3 and 84-P2; and, from Francis's notes of 17 Dec (F-043, F-044, F-045, F-077, F-078, F-080; card of 18 Dec), the bento, the spell rows and Spell lists of 84-R1, 84-R1d, 84-R2, 84-R2d, 84-R3, 84-R4, 84-R4b, 84-RP1 and 84-RP2 (section 84-R, `magic-bento-18-dec`; approved 2026-12-18 by Francis, tablet, "everything other than my comments approved", the Spell save roll line and the Same as today switch redrawn to his comments; phone by Claude). The PC does not differ from the tablet, but for the tile buttons' width cap
when: after loop 9a is merged to `main` (its tab, tiles and readers are this loop's base)
migrations: one (the patron's standing on the character; and the memorised way of a reversible spell if the stored list's check refuses it). It runs on Home One, never in a cloud thread
---

# Spec: the Magic tab, memorise and pray (loop 9b)

**App-wide rules (`redraw-17-dec`).** Page 84 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: Memorise's and Pray's foot is Same as today · Memorise (or Pray), one group (icons: Memorise night-sleep, Pray sunrise, Spellbook spell-book, Same as today refresh). The rest rule in the sheets' Notice (mt-38 finding 1) and the "withheld by" line go behind ⓘ (84-C1, 84-D1 as redrawn). A level's count reads "Level 1 · 3 a day" in its heading; the steppers show what is chosen. Every foot of two or more buttons is a group.

**The bento after Francis's notes of 17 Dec (`magic-bento-18-dec`; page 84, section 84-R).** Francis's card of 18 Dec put six notes on the built Magic tab into this loop. They change loop 9a's built parts (`MagicTiles`, `src/app/MagicTiles.tsx`; the spell rows in `MagicTab`, `src/app/MagicTab.tsx`; `SpellListsSheet`, `src/app/SpellLists.tsx`; `.magic-*` in `src/app/MagicTab.css`). The frames win over the words below.
- **Spell save** (F-078; 84-R1, 84-R3). The Casting tile is renamed **Spell save**. Its figure is the save's roll line, the die's glyph then "Roll d20: 13+ saves." (Francis, 18 Dec: "put this text in the tile … dont put the spell save seperately"), in the tile's figure type, wrapping on as many lines as it needs; short form (Francis, 18 Dec: "Roll d20: 13+ saves."): the die and the target from the rules as the save's sheet reads them (`saveOwnLine`, `src/modules/library/rolls.ts`), the target written "13+" (the sheet keeps its own longer line), with the counted number where the save has a working. With no roll for saves in the rules, the figure is "Save 13" as built. It has no chevron and is no longer a tap (`TapTile` goes for this tile). An ⓘ stands at its label's right (`InfoButton`, as Next rest's ⓘ is drawn today). The ⓘ opens only this save's sheet: the built save sheet that the save's tile opens on the Player tab (`SaveTiles`' `BreakdownSheet`, `src/app/FigureSheets.tsx`: the save's name, its number, the pack's note, the roll line, the rules, the source behind ⓘ), never Magic rules. With no save against spells (`spellSaveOf` gives null), the tile is not drawn. The tile's `needs` and Magic rules at its casting section leave the tile; Magic rules keeps them.
- **The order of the tiles** (F-080; 84-R1, 84-R2). Spell save is at the top right and Next rest under it, in the right column. In the left column: In memory today, then Spell book (arcane) or Running now (divine). Then the rest as today: Running now (arcane), Serves and Turn the undead across, then Magic rules and Spell lists. With In memory today two rows tall (three levels or more), Spell save and Next rest stand beside it and Spell book (or Serves) and Running now follow. The reading order (and a phone's order, 84-RP1, 84-RP2) is In memory today, Spell save, Next rest, Spell book or Serves, Running now, Turn the undead. ◈ How the grid places them is the builder's (an order in `magicTabView` with the grid's placement, or the order alone).
- **Same as today is a switch** (Francis, 18 Dec, on 84-R1: "on/off toggle"; 84-R1, 84-R2). Next rest's figure becomes the built **Switch** (`Switch`, `src/ui/parts.tsx`) named "Same as today", in the tile's figure type, the track at the row's right. On: the next rest brings back today's spells (the built Same as today, `play.chosen` null). Off: the spells chosen in Memorise or Pray come back; a muted line under it counts them ("2 spells chosen"; "Nothing chosen" for none, as built in `nextRestWords`). Turning it off opens Memorise (or Pray); closing that sheet with no choice leaves it on. Saving a choice in the sheet turns it off; turning it on again drops that choice, logged with Undo (the log's, no toast: an on/off control, 06 Toasts). Memorise or Pray stays under it, across the tile.
- **Next rest has no ⓘ** (F-044). The recovery words leave the tile (`RECOVER_WORDS` there); Magic rules says them, and Memorise's and Pray's Notice (84-C1, 84-D1) keep the rule.
- **A button in a tile fills its row** (F-043, F-077, F-080). Memorise, Pray and Spellbook stretch across their tile: 56 px high (`--tap-hp`), as wide as the tile's inside, never wider than a new token `--tile-button-max` (320 px; it binds only on a PC). Icon at the left of the word, as built.
- **Cast and Turn are bigger** (F-043). Cast on each spell row and Turn on Turn the undead: 56 px high, 128 px wide (a new token `--row-button-width`); on a phone (under 600 px) at least 96 px wide, their words' width where more. At the row's right as built. A long spell name wraps beside it; it never pushes Cast off the row.
- **Spell lists: the character's own lists first** (F-045; 84-R4, 84-R4b). The list row shows only the lists this character casts from: its class's list (`characterListId`, `src/modules/characters/spellListPick.ts`), then each other list it holds a spell from (in its book, in memory, or a cantrip it knows), in the pack's order. After them, **More lists ▾** (the small secondary button, as All packs ▾). A tap shows every other list in the same row, after the character's own, and the button reads **Fewer lists ▴**. A list picked from More keeps its place shown until the sheet closes; the sheet opens with More closed. With no other list, no More. With no own list (a caster whose list the pack does not name), every list shows, as built, with no More. Find a spell searches every list, as built, whatever More shows.

Today a caster chooses tomorrow's spells on the built Prepare screen (`src/app/PrepareScreen.tsx`, `PrepareScreen`): one screen for every class, with the class's list narrowed to the book for a book caster. It does not say the setting's rule for memorising. It does not tell an arcane caster that the book must be at hand. It treats prayer like study. A reversible spell cannot be memorised the other way. A divine caster's patron has no standing: the GM cannot mark disfavour, and nothing withholds or reduces prayer. This loop replaces Prepare with page 84's two sheets, **Memorise** (arcane) and **Pray** (divine), and adds the patron's standing: the mask beside the patron's name, the player's pop-up, and the GM's switch and penalty.

Every example is invented (hard rule 2): Wenna Rook (arcane, her Travelling book and her Home book); Brother Aldo (divine, serves the Lantern Saint); spells Glimmer, Reed whisper, Ward of the fen, Unmake fear (reversed: Make fear), Phantom lantern, Mend wounds (reversed: Open wounds), Lamp of the saint, Sense the wicked, Hold the wicked; the month Thawmonth; Saltmere.

## Problem Statement

A player memorising spells reads the rule from the book: when spells come back, how long it takes, and that an arcane caster needs the book at hand. The app's Prepare screen says none of it. It offers a book caster every spell in the book even when the book is lost. A cleric prays from the same screen as a magic-user, with the same words. A magic-user cannot memorise a reversible spell the other way, so the reversed form is never ready. When a cleric angers the patron, the GM has nowhere to say so: the player keeps every spell, nothing reduces prayer, and nobody remembers why or how to atone.

## Solution

**Memorise** (arcane; mt-5, mt-18, mt-38; 84-C1). Next rest's **Memorise** opens a sheet. At its top, a Notice (the full box, mt-38 finding 1) with the rule: when the spells are ready ("after your next rest: a full night's sleep with no break, then 1 hour of study", the time only from the pack) and "Only spells in the book you have with you." Then each level of the book at hand: "Travelling book · Level 1", its spells a day and how many are chosen, and a row a spell with its facts and a stepper (− count +). A spell can be chosen more than once unless the class says `duplicates: false`. A reversible spell under `reverseAt: "memorise"` has a two-way choice on its row (its name, its reversed name). The foot: "Rules: Memorising spells ›", **Same as today** and **Memorise**, one height (56 px, mt-18).

**The book not at hand** (84-C2). When no book is with the caster (lost, captured, or left at home; the book's state comes with loop 9c, and until then the single book is always at hand), the sheet says why in a warning Notice and what stays: "You keep the spells already in memory until you cast them." Its foot: "Rules: Lost spell books ›" and **Spellbook**. Never a disabled button.

**Pray** (divine; mt-5; 84-D1). Next rest's **Pray** opens a sheet: the rule ("Ready after your next rest: 1 hour of prayer. Any spell of your list, up to your level's count."), then each level of the class's list (with the patron's swaps, as built in `prepareSource`), a row a spell with its stepper. A reversible spell says "⇄ reversible, chosen at the cast" and has no switch. The foot: "Rules: Divine magic ›", **Same as today** and **Pray**.

**Disfavour in Pray** (mt-28, mt-34; 84-D2). While the patron is displeased, the sheet opens with the standing: the frowning mask, "The Lantern Saint is displeased", when the GM set it, the reason in quotes where written, and what the penalty does. A level reduced to fewer spells a day counts its new number. A level reduced to none reads "Level 2 · withheld": its spells are greyed, each says "withheld by the Lantern Saint", and a tap on ⓘ says why. "Rules: Deity disfavour ›" at the foot.

**The patron's standing** (mt-26, mt-29, mt-31 to mt-34; 84-N). A divine caster serves a patron; a deity and a demon are two kinds of patron. The standing is favoured or disfavoured, nothing else.

- **The mask** sits beside the patron's name: in the Serves tile (loop 9a's), in the patron pop-up, and in Pray when disfavoured. Smiling and glowing gold: favoured. Frowning and glowing violet: disfavoured. The two masks are drawn for the app (after Francis's picture, never copied from it) in the icon set's style.
- **The player's pop-up** (84-N1, 84-N1b), opened from the Serves tile, in the book format: the name and mask; "Patron deity · Served by Brother Aldo · Standing disfavoured since 4 Thawmonth"; "Penalty −1 to rolls · level 2 spells withheld"; the sub-headings **Why** and **To atone** with the GM's words, each only when written; "Set by your GM. Full entry › · Rules: Deity disfavour ›". In favour it says only the first line and the links.
- **The GM's pop-up** (84-N2, 84-N2b), the same pop-up on the GM's device: one row "Favoured" with a switch (on: favoured, the switch glows gold; off: disfavoured, no glow). While off: **Penalty**, pick any of three (−X to rolls, with a stepper; **Reduced spellcasting**; Other, with words); **Why (optional)** and **To atone (optional)**, a line each. Each change is saved at once with a toast and Undo. In favour, Penalty, Why and To atone are hidden (their words are kept, so turning the switch off again brings them back).
- **Reduced spellcasting** (84-N3) opens a sheet: a stepper a spell level of the class, "normally 2 a day", the number kept from 0 up to the normal count; 0 withholds the level. **Done** closes it.

**Sizes** (mt-35): every line of these sheets and pop-ups takes the larger reading size; the impeccable audit of the final draft checks it.

## User Stories

**Memorise**
1. As an arcane caster's player, I want Memorise to open a sheet named Memorise, so that it uses my class's word.
2. As an arcane caster's player, I want the setting's rule for memorising at the top, so that I know when my spells come back and how long it takes.
3. As an arcane caster's player, I want the rest's time only where the pack gives it, so that the app never invents a number.
4. As an arcane caster's player, I want only the spells of the book I have with me offered, so that the app follows the rule.
5. As an arcane caster's player, I want each level headed with the book's name, its spells a day and how many I chose, so that I see what is left to choose.
6. As an arcane caster's player, I want a stepper on each spell, so that I can memorise a spell twice.
7. As an arcane caster's player whose class forbids duplicates, I want + to refuse a second copy with a pop-up saying why, so that I learn the rule (never a disabled button).
8. As an arcane caster's player, I want a full level to say so when I press +, as built ("Level 1 is full"), so that I know to take one out first.
9. As an arcane caster's player, I want a reversible spell to offer its two ways on its row, so that I can memorise Make fear instead of Unmake fear.
10. As an arcane caster's player, I want the way I memorised shown on the tab ("⇄ memorised as Make fear"), so that I know what I will cast.
11. As an arcane caster's player, I want Cast to cast the way I memorised, so that I am not asked again.
12. As an arcane caster's player, I want Same as today to choose today's spells again in one tap, with Undo, so that an ordinary day takes one tap.
13. As an arcane caster's player, I want Memorise to save my choice for the next rest with a toast and Undo, so that I can change my mind.
14. As an arcane caster's player, I want my first spells to be ready at once while they are open, as built (fsr-1), so that a new character can play at once.
15. As an arcane caster's player, I want "Rules: Memorising spells ›" to open the magic chapter at that section, so that the whole rule is one tap away.
16. As an arcane caster's player, I want the two foot buttons one height, so that the sheet looks finished (mt-18).
17. As an arcane caster's player with no spells in my book, I want the built empty-book note, so that I know my GM adds spells.

**The book not at hand**
18. As an arcane caster's player whose book is lost or captured, I want Memorise to say my book is not with me and why, so that I am not confused by an empty list.
19. As an arcane caster's player, I want to read that I keep the spells already in memory until I cast them, so that I know what I still have.
20. As an arcane caster's player, I want Spellbook in that sheet, so that I can see my books and their state.
21. As an arcane caster's player with a second book at home, I want the sheet to say which book is where, so that I know what to fetch.
22. As an arcane caster's player, I want "Rules: Lost spell books ›" there, so that I can read what the setting says.

**Pray**
23. As a divine caster's player, I want Pray to open a sheet named Pray, so that it uses my class's word.
24. As a divine caster's player, I want the rule for praying at the top, so that I know it takes prayer, not a book.
25. As a divine caster's player, I want every spell of my list up to my level's count, with my patron's swaps, so that I choose from what my patron grants.
26. As a divine caster's player, I want a reversible spell to say it is chosen at the cast, so that I do not look for a switch.
27. As a divine caster's player, I want Same as today and Pray at the foot, one height, so that it matches Memorise.
28. As a divine caster's player, I want "Rules: Divine magic ›" there, so that the rule is one tap away.

**Disfavour, the player's side**
29. As a divine caster's player, I want a mask beside my patron's name, so that I see my standing at a glance.
30. As a divine caster's player in favour, I want a smiling mask glowing gold, so that all is well at a glance.
31. As a divine caster's player in disfavour, I want a frowning mask glowing violet, so that I notice at once.
32. As a divine caster's player, I want the patron's pop-up in the book format, so that it reads like the book.
33. As a divine caster's player in disfavour, I want to read since when, what the penalty is, why, and how to atone, so that I know how to make it right.
34. As a divine caster's player, I want Why and To atone shown only when my GM wrote them, so that I never see empty headings.
35. As a divine caster's player in favour, I want the pop-up to say only that, so that it stays calm.
36. As a divine caster's player, I want "Full entry ›" in the pop-up, so that my patron's whole entry is one tap away (loop 9a's 84-N4).
37. As a divine caster's player in disfavour, I want Pray to open with my standing and what it withholds, so that I am not surprised by fewer spells.
38. As a divine caster's player, I want a withheld level's spells greyed and marked "withheld by" my patron, with ⓘ saying why, so that the reason is clear.
39. As a divine caster's player with reduced spellcasting, I want the level's count lowered and its line to say so, so that I do not choose more than I may.
40. As a divine caster's player, I want the penalty of −X to rolls written on the pop-up and in Pray, so that I remember it when I roll.
41. As a player of another character, I want no view of someone else's standing, so that it stays between that player and the GM.

**Disfavour, the GM's side**
42. As a GM, I want to open a divine caster's patron and switch Favoured off, so that I set disfavour in one tap.
43. As a GM, I want the switch on one row with the word "Favoured", so that on means favoured and I do not misread it.
44. As a GM, I want the switch to glow gold when on, so that I see the state at a glance.
45. As a GM, I want to pick any of the penalties: −X to rolls, reduced spellcasting, or other words, so that I follow my setting's rule or my own.
46. As a GM, I want a stepper for −X, so that I set the number in two taps.
47. As a GM, I want Reduced spellcasting to open a sheet with each spell level's count, so that I can lower a level or withhold it.
48. As a GM, I want 0 to withhold a level, so that one control does both.
49. As a GM, I want Why and To atone as optional lines, so that I say as much or as little as I like.
50. As a GM, I want every change saved at once with a toast and Undo, so that a slip costs nothing.
51. As a GM, I want switching Favoured back on to hide the penalty and keep my words, so that a second disfavour starts from them.
52. As a GM, I want each change in the log with the character's and patron's names, so that the table's history is kept.
53. As a GM, I want the penalty to take effect at the next prayer, so that spells already in memory stay as the rule says.
54. As a GM, I want only me able to change a standing, so that a player cannot lift their own disfavour.
55. As a GM, I want a demon patron to work the same way, with "demon" for "deity", so that one control serves every kind of patron.

**The rest and the GM's rest prompt**
56. As a GM, I want the built rest prompt (`NightRest`) to give back spells by the class's recovery, so that a divine caster's prayer and an arcane caster's study follow their rules.
57. As a GM, I want a withheld level to come back empty after the rest, so that disfavour bites.
58. As a GM, I want an arcane caster with no book at hand to keep today's memory through a rest rather than lose it, so that the app never erases spells by itself.

**Phone and states**
59. As a player on a phone, I want Memorise and Pray as sheets from the foot (84-P2), so that I reach every control with a thumb.
60. As a player on a phone, I want a long spell name to wrap above its stepper, so that nothing is cut off at 375 px.
61. As a player, I want every line of these sheets at the larger reading size, so that they are easy to read (mt-35).
62. As a player with a screen reader, I want the masks read as "Favoured" or "Disfavoured", so that the standing is heard.

**The bento after Francis's notes (84-R)**
63. As a caster's player, I want the Spell save tile to say what to roll ("Roll d20: 13+ saves."), so that I read it at a glance (F-078).
63a. As a caster's player, I want Same as today as a switch on Next rest, so that I keep or change tomorrow's spells in one tap.
64. As a caster's player, I want Spell save's ⓘ to open only that save's rule, so that I do not wade through the whole chapter (F-078).
65. As a caster's player, I want Spell save at the top right and Next rest under it, so that the tiles sit where Francis put them (F-080).
66. As a caster's player, I want no ⓘ on Next rest, so that two buttons do not open the same rules (F-044).
67. As a caster's player, I want Memorise, Pray and Spellbook to fill their tile's row, and Cast and Turn to be 56 px high, so that they are easy to hit at the table (F-043, F-077, F-080).
68. As a caster's player, I want Spell lists to show only my own lists, with the rest behind More lists, so that I find my spells fast (F-045).

## Implementation Decisions

### The data (one migration; Home One)

- **The patron's standing** is new stored state on the character: `{ favoured: boolean, since: campaign date, penalties: { rolls?: integer, spellsADay?: { level: count }[], other?: words }, why?: words, atone?: words }`. Written only by the GM (03 gains the line), read by the GM and the character's owner (hidden from other players: row-level security, hard rule 5). Each change is one logged command with Undo (hard rule 4: Undo is a reversing event). Where it is stored (a column on `actors` or its own table) is the builder's choice within this rule; the migration also adds the command's row to `public.logged_commands`.
- **The way of a memorised reversible spell**: a prepared or chosen entry gains an optional `reversed: true`. `readSpellList` (`src/modules/characters/playState.ts`) keeps it; its readers are `readySpells`, `nextReady`, `afterRest`, `trimCasts`, `countSpells` (`magicState.ts`, `magicView.ts`), `chooseSpells`, `sameAsYesterday`, `setSpells` and the database's `cast_spell` (which keys casts by level and spell). A spell memorised both ways at one level is two entries. If the database's check on the stored list refuses the key, the same migration widens it.

### The readers (pure; seam A)

- **Memorise's and Pray's view** replace `prepareView`'s use on the new sheets (it stays the source of rows and counts): the rule's parts (the recovery kind and the pack's time, from `spellcasting.recover` and the class's `note`), the book at hand (from loop 9c's book state; until 9c, the one book is at hand), the levels with each level's count after the penalty, withheld levels, each row's way choice.
- **The standing's view**: favoured or not, the penalty in words ("−1 to rolls", "level 2 spells withheld", "level 1: 1 a day"), what each sheet shows.
- **The rest** (`restApply`, `src/modules/characters/nightRest.ts`, and `afterRest`): a withheld or reduced level is cut to its count when the chosen list becomes ready; an arcane caster with no book at hand keeps today's ready list.

### The screens (seam B; page 84)

- **Memorise** and **Pray** are new sheets replacing `PrepareScreen` from the tab. `PrepareScreen`'s other reader (the first spells step, if it opens it; the builder checks every caller of `PrepareScreen` and `prepareSource`) keeps working on the shared parts.
- **The masks** are two new icons with two glow tokens (no raw colour, hard rule 7). Readers: the Serves tile (loop 9a), the patron pop-up, Pray's disfavour Notice.
- **The patron pop-up** (player and GM) and **Reduced spellcasting** are new sheets. The GM's switch is the app's built switch part, its on state with the gold glow token.
- Words follow the voice guide (06): "Memorise", "Pray", "Same as today", "Favoured", "Penalty", "Reduced spellcasting", "Why (optional)", "To atone (optional)", "withheld", "is displeased".

### Pack format (07)

- No new field. Read now: `spellcasting.recover` (07 says nothing reads it), `spellcasting.duplicates`, `reverseAt: "memorise"`. The 07 lines that say "nothing reads it" change.

### 03

- One line: the GM sets a character's patron standing; the owner reads it; no other player does.

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes), never how a part is built inside. Each test's purpose is written first as a plain sentence. Invented packs only (hard rule 2).
- **Seam A, the pure readers** (Vitest): Memorise's view for a book at hand, no book, `duplicates: false`, a reversible spell under `memorise`; Pray's view with swaps, a reduced level, a withheld level; the standing's words; the rest with a withheld level and with no book at hand; `readSpellList` keeping `reversed`. Prior art: `src/modules/characters/magicView.test.ts`, `nightRest.test.ts`, `patrons.test.ts`.
- **Seam B, the drawn screens** (Testing Library): Memorise's and Pray's words, steppers, foot, the no-book Notice and its Spellbook; the mask's words read aloud; the player's pop-up with and without Why and To atone; the GM's switch, penalties, Reduced spellcasting, each toast and Undo. Prior art: `src/app/PrepareScreen.test.ts`, `src/app/cantripScreens.test.tsx`.
- **Seam D, the database** (`npm run test:db`, Home One): only the GM writes a standing; the owner reads it; another player reads nothing; Undo restores the standing before; a `reversed` entry is kept and cast. Prior art: `supabase/tests/`.
- **Seam C, the layout suite** (WebKit): 84-C1, C2, D1, D2, N1 to N3 and P2 at 1180 and 375 px, light and dark; 44 px targets; a 45-letter spell name; the masks' glow visible on both themes. And 84-R1, R2, R3, R4, R4b, RP1 and RP2 (the built Magic tab's layout world, `layout.html?as=player&magic=1&magicTab=1`, arcane and divine, `turning=1`): Spell save top right and Next rest under it; each tile button's height 56 and its width the tile's inside up to 320; Cast and Turn 56 by 128 (at least 96 at 375 px); a 45-letter spell name beside Cast at 375 px with Cast whole; at 1440 px the cap holds. The existing magic tab specs that the swap moves are updated in the same ticket (`tests/layout/turn-undead.spec.ts` and the tab's own).
- **Seam B, the bento** (Testing Library, prior art `src/app/magicTabTiles.test.tsx`): the tiles' reading order; "Spell save" and its roll line (and "Save 13" with no roll in the rules); the Same as today switch, on and off, its count line, off opening Memorise or Pray, on again with Undo; no chevron and no tap on it; its ⓘ opens the save's sheet (its name, number and rule), not Magic rules; no ⓘ on Next rest; Spell lists' own lists, More lists, Fewer lists, a list kept shown after a pick, no More with no other list, every list with no own list.

## Out of Scope

- Several spell books, their state, adding spells (loop 9c). Until then "the book at hand" is the one book.
- Applying −X to the rolls the app makes (⚑ B1).
- What a spell does in play (loop 9d).
- Atonement as a quest or a downtime activity: words only here.

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes to both"): A the pure readers, B the drawn screens, C the layout suite, and D the database tests for the one migration. No new kind of seam.

**Sitting B** (ruled by Francis 2026-12-10, card "Take all leans": each lean below is the ruling):

- **B1, −X to rolls.** Lean: shown in words (the pop-up, Pray, and the Player tab's Notices) and not yet applied to the rolls the app makes; applying it waits for a roll-modifier seam.
- **B2, who sees the standing.** Lean: the GM and the owner only (hard rule 5), as written above.
- **B3, the masks' art.** Lean: the builder draws both masks in the icon set's style and shows them to Francis as a picture before the ticket closes.

**Owed from 9a's sitting C** (Francis, 16 Dec 2026; `magic-tab-read-and-cast.md`, "Built, with departures"):

- **The rest time is a pack field.** 9a's Next rest tile shows the recovery in words and no time, because the pack has no field for it (`spellcasting.recover` is a kind, not a time). **Not built** in this loop: the format still has no field, so Memorise's and Pray's rule names no time (`src/app/MemoriseScreen.tsx:22`), and the Next rest tile no longer shows the recovery words (84-R, F-044). When it is built: an optional rest-time field on `spellcasting` (07), read by the sheets' rule line, with the pack checker and 07 in the same ticket. With no field, no time is shown (the app never invents one).
- **The buttons say "Memorise" and "Pray", with no "…".** Next rest's button reads so (`src/app/MagicTiles.tsx:174`, `label={tile.button === 'pray' ? 'Pray' : 'Memorise'}`), by Francis's app-wide rule of 11 Dec 2026. This spec's words follow it; the sheets keep their names, Memorise and Pray.

**Meets another loop** (the designer's search of open specs, 18 Dec): loop 9c (`magic-tab-spell-books`, PR 1010) changes what the Spell book tile's Spellbook opens and counts every book in Spell lists' "In your book"; 84-R changes the tile's place and button size only, and "a list it holds a spell from" counts every book once 9c lands. No clash in words; the later of the two merges the other's tile.

**Order** (for `/to-tickets`): the migration and the standing's commands first (Home One); the readers; Memorise and Pray; the patron pop-ups and masks; the rest.

## Built, with departures

PR #1320, merged to `main` 2026-12-20 as fd3a655e. One migration, `20261217060000_mp1_989_patron_standing.sql`. Where a row differs from the text above, the row is what the app does.

| Spec line | Built as | Where |
|---|---|---|
| The patron's standing "on the character" | A table of its own, `patron_standings`, one row a character, written by the GM alone and read by the GM and the character's player (B2). One command sets the whole standing, `character.setPatronStanding` | `supabase/migrations/20261217060000_mp1_989_patron_standing.sql:58`, `:141`, `src/modules/characters/patronStanding.ts:71` |
| A reversible spell memorised the other way | `cast_spell` takes `reversed`; the two ways are counted apart, a reversed casting under "~<level>:<spell>" (`castKey`) | `supabase/migrations/20261217060000_mp1_989_patron_standing.sql:223`, `src/modules/characters/magicState.ts:25` |
| The two sheets replace Prepare | A caster whose class names neither arcane nor divine keeps the Prepare screen for now | `src/app/NextRestSheet.tsx:29` |
| "Travelling book · Level 1", a level's heading | "Level 1, 3 a day" ("Level 2, withheld"): the book's name comes with loop 9c; no middle dot (words rule 11) | `src/app/RestSheet.tsx:24` |
| "then 1 hour of study"; "1 hour of prayer" | No time: the pack has no field for it (Further Notes, "Owed from 9a's sitting C") | `src/app/MemoriseScreen.tsx:22` |
| 84-C2: the sheet says why the book is gone | "Your spell book is not with you.", with no "marked lost since": the book's state comes with 9c | `src/app/MemoriseScreen.tsx:40` |
| Saving | Nothing saves until Memorise, Pray or Same as today; ✕ drops the draft | `src/app/restChoice.tsx` |
| 84-D2: what the penalty does | One sentence for every penalty ("You take −1 to rolls, level 1 gives 1 a day and level 2 spells are withheld until you atone."), led by the frowning mask. No rule ⓘ in the head, no Same as today at the foot | `src/app/PrayScreen.tsx:60`, `:127` |
| Story 55: "demon" for "deity" | "Patron deity" for every patron: no pack field says a patron's kind. Francis, 22 Dec: "Yes, the pack says which" (#1738, with the Magic tab redesign) | `src/app/PatronSheet.tsx:35` |
| 84-N1: the facts and the penalty | The facts stand 16 px apart and the penalty is joined with commas (words rule 11) | `src/app/PatronSheet.tsx:41`, `:44` |
| Story 50: "with a toast and Undo" | No toast: the changed control glows once and the log keeps the Undo (06, Toasts with Undo) | `src/app/GmPatronParts.tsx:116` |
| Story 51: "keep my words" | Switching Favoured on clears the penalty, the counts, Why and To atone (Francis, 19 Dec) | `src/app/GmPatronParts.tsx:112` |
| 84-N2: one-line fields | Why, To atone and Other are boxes that grow with their words | `src/app/GmPatronParts.tsx:190` |
| 84-N3: "normally 1 a day · withheld" | A comma for the dot; a step past a limit answers with a pop-up; Done carries the tick | `src/app/GmPatronParts.tsx:40`, `:204`, `:302` |
| Story 52: the log names the patron | It names the character only ("Sam marked Wren disfavoured by their patron.") | `src/modules/characters/patronStanding.ts:76` |
| Story 58: no book at hand at a rest | Today's ready list stays, less the castings spent, and the choice is kept for when the book is back | `src/modules/characters/magicState.ts:137` |
| 84-R: two new tokens | Three: `--row-button-width-phone` (96 px) too | `src/ui/tokens.css:192`, `:194`, `:195` |
| 84-R1: the short roll line | Where low rolls save: "Roll d20: 12 or lower saves." | `src/modules/library/rolls.ts:128` |
| 84-R3: the ⓘ's sheet | The Player tab's own save sheet, unchanged: the number at its head, "13 or higher succeeds.", the source as a line | `src/app/FigureSheets.tsx:103` |
| 84-R4: "Find a spell searches every list, as built" | It searches the chosen list only | `src/modules/characters/spellTable.ts:109` |

Decisions: `docs/09-decisions-log.md`, 2026-12-17 to 2026-12-20 (search MP-1 to MP-6).
