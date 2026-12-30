---
status: replaced 2026-12-24 by `docs/specs/magic-tab.md`; nothing is built from this file any more (#995 to #997 are taken over, #998 to #1001 rewritten). Before that: written 2026-12-10 from Francis's `/to-spec` ("for each of the next three loops"; no interview: everything below was ruled at sitting A, mt-1 to mt-38, and drawn on page 84). Parts checked against the code on the branch's base. The test seams and sitting B are ruled (Further Notes)
loop: the Magic tab, loop 9c of four (mt-1): spell books
parent: #977
rulings: docs/design/rulings/magic-tab-a-2026-12-10.md (mt-1, mt-3, mt-5, mt-6, mt-37, mt-38). Read with them: cr-13, cr-25 (the spell book written by First spells), fsr-1 to fsr-10 (the first spells), E42 (`scrollCopy`), G-17 (spell books, the copy chance), and the specs of loops 9a and 9b (docs/specs/magic-tab-read-and-cast.md, docs/specs/magic-tab-memorise-and-pray.md)
intents: docs/intents/magic-tab-2026-12-10.md
tickets: SB-1 #995, SB-2 #996, SB-3 #997, SB-4 #998, SB-5 #999, SB-6 #1000, SB-7 #1001 (filed 2026-12-10 after Francis approved the breakdown; native blocked-by links; each a sub-issue of the parent). SB-2 = Home One; SB-1 expand, SB-7 contract.
mockups: december/84-magic-tab-sitting-a.html (page 84), approved 2026-12-10. This loop builds 84-E1, 84-E2 and 84-E3, and fills 84-C2 (the book not at hand, drawn for loop 9b) with the real state of the books. The PC does not differ from the tablet; the phone shows each sheet from the foot, as 84-P2
when: after loop 9b is merged to `main` (Memorise reads "the book at hand", which this loop makes real)
migrations: one (the spell book becomes a list of books). It runs on Home One, never in a cloud thread
---

# Spec: the Magic tab, spell books (loop 9c)

**App-wide rules (`redraw-17-dec`).** Page 84 is redrawn to the app-wide rules (PR 1315, "not yet approved" on the page); Francis approves the redrawn tablet frames before a screen ticket of this loop is briefed, and the redrawn frames win over this spec's older words. The rules: a button's icon stands at the left of its word (D1, 09 `la-1130-icon-left`); two or more buttons in a row are one button group, one height and one width, each with an icon from the app's set (D2, D3; 09 `la-1121a-groups`); no "…" in a button's words (06, Words and voice, rule 20: the words below follow it); "Party", never "Company" (rule 19); a rule's how-to or source line goes behind ⓘ, a count the player can make goes, book text, key mechanics and plain facts stay (D6, Francis's #1133 B picks). For this loop: the Spellbook's foot is Mark lost or captured · Add a spell, one group (icons: drop-weapon and quill-ink; Mark lost drop-weapon, Mark captured grab; "Add a spell" has no "+"). The setting's rule Notice goes behind ⓘ (84-E1 as redrawn), and so does the rule's source line on each sheet.

Today an arcane caster has one spell book: a flat list of spell ids on the character (`actors.spell_book`), written by First spells at creation (`src/modules/characters/spellBook.ts`, `setSpellBook`, command `creation.spellBook.set`). After approval only the GM can change it. The app does not know where the book is, whether it is lost or captured, or that a caster may own a second book. It does not say the setting's rule for spell books (standard or advanced), and it offers no way to add a spell: from a mentor, by copying, or by research. This loop gives each caster several named books, each with its state, the setting's rule on top, a way to add a spell, and one tap to mark a book lost or captured with Undo.

Every example is invented (hard rule 2): Wenna Rook (arcane, INT 14), her Travelling book (with her) and her Home book (at the tower in Saltmere); spells Glimmer, Reed whisper, Ward of the fen, Unmake fear (reversed: Make fear), Phantom lantern; the mentor Old Corve.

## Problem Statement

A magic-user's book is the heart of the class. The player needs to know which spells are in which book, where each book is, and what happens when one is lost or taken. Today the app keeps one list and nothing else. When a book is lost in a river, the player cannot say so, and Memorise still offers every spell. When a magic-user finds a scroll, the player reads the copying rule in the book and asks the GM to type the spell in. A second book at home cannot exist. The setting's choice between standard and advanced spell books changes how many spells a book holds and whether copying can fail, and the app says nothing of it.

## Solution

**Spellbook** (mt-6; 84-E1). Loop 9a's Spell book tile opens the Spellbook sheet (it replaces the built Spell book tab that 9a opens for now). The sheet has one tab a book, each with its name and state: "Travelling book · with you", "Home book · at the tower". Under the tabs, the setting's rule in a Notice (the full box, mt-38 finding 1), from the campaign's choice of the setting's spell-book option: "Standard spell books. A book holds as many spells as you can memorise. New spells come at a new level, by a mentor or by research." (the pack's words, never the app's). Then the book's spells by level, "Level 1 · 3 of 3" where the rule caps a level, each row the spell's name (a reversible spell with "⇄ Make fear") and a chevron to its sheet (loop 9a's 84-F1). The foot: **Mark lost or captured** and **Add a spell**, one height.

**Add a spell** (84-E2). **Add a spell** opens a sheet with three ways, each a row that says what it takes:

- **From a mentor**: "About a week. Your GM picks the spells." The player's tap asks the GM (a request in the GM's queue); the GM picks the spells from the class's list and they go into the book chosen. The time comes from the pack's words.
- **Copy from a scroll or book**: under advanced books, "roll your chance, 65% (INT 14)", the chance read from the setting's table for the caster's INT. The player picks the spell (a scroll in the pack, or a spell typed from another book's list), taps Roll, and the app rolls d100 against the chance and writes the result: on a success the spell goes into the book; on a failure the toast says so and what the rule says next. A scroll is used up where the class's `scrollCopy.consumesScroll` says so. Under standard books, copying has no roll: the spell goes in, within the book's cap.
- **By research**: "Weeks and coin, in downtime. Comes with the downtime loop." The row opens the rule and adds nothing (downtime builds it, mt-1).

A source line at the foot: "From your setting's rules: Spell books." opens the magic chapter at that section (loop 9a's reader).

**Lost or captured** (84-E3). **Mark lost or captured** opens the book's sheet with two rows: **Lost** ("Gone. Replace it in downtime, spell by spell") with **Mark lost**, and **Captured** ("Someone holds it. It can be won back") with **Mark captured**. One tap marks it, with a toast "Travelling book marked lost. You can't memorise from it" and Undo. A lost or captured book's tab says so, and loop 9b's Memorise shows the book-not-at-hand Notice (84-C2) when no book is with the caster. The spells already in memory stay until cast (the rule; loop 9b).

**The cap** (the setting's rule). Under standard books a level holds as many spells as the caster can memorise at that level; + refuses one more with a pop-up saying why (never a disabled button). Under advanced books the cap and the chance come from the setting's table. With no spell-book option in the campaign's packs, no cap and no roll: the GM's word rules.

**First spells and level-up** (unchanged in behaviour). First spells writes the caster's first book, as built. A new level's spells (`learnByLevel`) go into the book with the caster; that step belongs to the level-up loop, which writes through this loop's command.

## User Stories

**The Spellbook sheet**
1. As an arcane caster's player, I want the Spell book tile to open a Spellbook sheet, so that my books have one home.
2. As an arcane caster's player, I want a tab a book with its name and state, so that I see which book is where.
3. As an arcane caster's player with one book, I want a single tab, so that the sheet looks the same with one book or many.
4. As an arcane caster's player, I want the setting's rule for spell books on top in the pack's words, so that I know how my books work.
5. As an arcane caster's player, I want to read whether my setting uses standard or advanced books, so that I know if copying can fail.
6. As an arcane caster's player, I want the book's spells by level, so that I find a spell as I would in the book.
7. As an arcane caster's player, I want a level's count against its cap where the rule caps it, so that I know when a book is full.
8. As an arcane caster's player, I want a reversible spell to show its other name, so that I know both are in the book.
9. As an arcane caster's player, I want a tap on a spell to open its full sheet, so that the spell's rules are one tap away.
10. As an arcane caster's player, I want the two foot buttons one height, so that the sheet looks finished (mt-18).
11. As an arcane caster's player with an empty book, I want the sheet to say the book is empty and offer Add a spell, so that I know what to do.
12. As a divine caster's player, I want no Spellbook sheet, so that I am not shown a rule that is not mine.
13. As a GM, I want to open any caster's Spellbook sheet from their sheet, so that I can check their books.

**Adding a spell**
14. As an arcane caster's player, I want Add a spell to show the three ways, each with what it takes, so that I choose with the rule in view.
15. As an arcane caster's player, I want From a mentor to ask my GM, so that the GM picks the spells as the rule says.
16. As a GM, I want a mentor request in my queue with the caster's name and book, so that I can answer it between scenes.
17. As a GM, I want to pick the spells from the caster's class list for the book chosen, so that the spells go in with one confirm.
18. As a GM, I want to refuse a mentor request with a word, so that the player knows why.
19. As an arcane caster's player, I want Copy to show my chance under advanced books, from my INT, so that I know the odds before I roll.
20. As an arcane caster's player, I want the app to roll my copy chance and write the result, so that the roll is fair and kept.
21. As an arcane caster's player, I want a copied scroll used up where my class says so, so that the scroll leaves my pack.
22. As an arcane caster's player, I want a failed copy to say what the rule says next, so that I know if I may try again.
23. As an arcane caster's player under standard books, I want Copy to add the spell with no roll, within the cap, so that the rule is followed.
24. As an arcane caster's player, I want By research to say it comes with downtime and open the rule, so that I know it exists.
25. As an arcane caster's player, I want a spell already in the book refused with a pop-up, so that I do not copy it twice.
26. As an arcane caster's player, I want a spell above the level I can cast refused or allowed as my setting says, so that the rule is followed.
27. As an arcane caster's player, I want each added spell to come with a toast and Undo, so that a slip costs nothing.
28. As a GM, I want each added spell in the log with how it came (mentor, copy and the roll, GM), so that the table's history is kept.
29. As a GM, I want to add or take out any spell in any book at any time, so that my ruling always wins.

**Several books**
30. As an arcane caster's player, I want a second book to hold spells of its own, so that I can keep a Home book.
31. As an arcane caster's player, I want to name a book, so that I tell my books apart.
32. As an arcane caster's player, I want to say a book is with me or at home, and where, so that Memorise offers only the book at hand.
33. As an arcane caster's player, I want Memorise to offer every spell of every book with me, so that two books carried both count.
34. As an arcane caster's player, I want a spell copied from one of my books into another, so that my Home book can back up my Travelling book.

**Lost or captured**
35. As an arcane caster's player, I want Mark lost or captured to explain both states, so that I pick the right one.
36. As an arcane caster's player, I want to mark a book lost in one tap with Undo, so that a river does not cost me three taps.
37. As an arcane caster's player, I want a captured book to say it can be won back, so that I know there is hope.
38. As an arcane caster's player, I want a lost or captured book's tab to show its state, so that I see it at once.
39. As an arcane caster's player, I want a found book brought back with me, so that its spells return to Memorise.
40. As an arcane caster's player, I want the spells in memory kept when my book is lost, so that I can still cast today.
41. As a GM, I want to mark a caster's book lost or captured from my side, so that I can rule it in the story.
42. As a GM, I want each change of a book's state in the log, so that the table's history is kept.
43. As an arcane caster's player, I want "Rules: Lost spell books ›" beside the states, so that the whole rule is one tap away.

**Spell lists and the sheet**
44. As a player, I want the Spell lists table's "in your book" mark to count every book, so that the mark stays true with two books.
45. As a player, I want the character sheet's spell book section to show my books, so that the sheet and the tab agree.
46. As a GM, I want a character file and the library's "used by" counts to read every book, so that nothing is missed.

**Phone and states**
47. As a player on a phone, I want each sheet from the foot, so that I reach every control with a thumb.
48. As a player on a phone, I want book tabs that scroll sideways when long, so that no book name is cut off at 375 px.
49. As a player, I want every line of these sheets at the larger reading size, so that they are easy to read (mt-35).
50. As a player offline, I want a copy roll to wait for the connection with a clear word, so that a roll is never lost.

## Implementation Decisions

### The data (one migration; Home One)

- **The spell book becomes a list of books.** Stored as `{ id, name, state: 'with' | 'home' | 'lost' | 'captured', where?: words, spells: [spell ids] }[]`. The migration turns each character's old list into one book, "Spell book", `with`, its spells unchanged; an empty list stays empty (no book). Where it is stored (the existing column's new shape, or a new column with the old one dropped after) is the builder's choice; the old flat list is not kept beside the books (one source of truth). The database's limits stay: at most 200 spells a book, an id at most 80 letters; at most 8 books.
- **Who writes.** The GM always. The owner: as built before approval (First spells); after approval the owner may name a book, set its state and where, copy a spell (the roll is the app's), and ask a mentor. The owner may not add a spell without a roll or a mentor (03 gains the lines). The database holds the same rule (the guard that `ownerMayWriteSpellBook` mirrors today).
- **Commands**, each logged with Undo (hard rule 4): add a book, name it, set its state, add a spell (with how: `gm`, `mentor`, `copy` with the roll and chance, `level`), take a spell out (GM only after approval), ask a mentor (a request the GM answers). The migration adds their rows to `public.logged_commands`.
- **A mentor request** rides the GM's existing request queue where one fits (the builder finds it; the queue the GM answers "Ask the GM" from); else a small request row in the same migration.

### Every reader of the spell book (they change with its shape)

From a search of `spell_book`, `spellBookOf` and `spellBook`: `src/app/CharacterSheet.tsx`, `src/app/Characters.tsx`, `src/app/FirstSpellsStep.tsx`, `src/app/PrepareScreen.tsx` (or its loop 9b successor), `src/core/characterSheet.ts`, `src/core/myCharacters.ts`, `src/core/events.ts` (the log's words for `creation.spellBook.set`), `src/modules/characters/magic.ts` (the view's book ids), `src/modules/characters/redo.ts` (a redo empties the book), `src/modules/characters/spellBook.ts`, `src/modules/library/entryUses.ts`, `src/modules/library/keptEntries.ts`, `src/modules/library/pieceUsers.ts`, and the database's `cast_spell` (it checks a cantrip is in the book: `20261205120000_magic_loop_cantrip_cast.sql`, `20261206130000_magic_loop_cast_undo.sql`) and the two read-model functions that pass the column through (`20261207120000_perf_728_player_tab_parts.sql`, `20261207140000_perf_738_host_parts.sql`). Loop 9a's Spell lists "in your book" mark and Spell book tile, and loop 9b's Memorise, read through the new readers.
- **Two pure readers** replace `spellBookOf`: the books (`booksOf`), and the spells of the books with the caster (`spellsAtHand`); a third, every spell of every book (`spellsKnown`), for the marks, counts and "used by". `cast_spell`'s check reads every book in any state (a spell in memory is cast even when its book is lost).

### The readers (pure; seam A)

- **The rule** from the campaign's pick of the setting's spell-book option: standard, advanced, or none. The option is found by `ruleKey: "spell-books"` (07 gains the key; pack pass 2 sets it on the setting's option).
- **The cap** a level: standard, the caster's spells a day at that level; advanced, from the setting's table read by INT; none, no cap.
- **The copy chance**: advanced, from the setting's table by INT (a range table, read by the built table reader); standard and none, no roll.
- **The Add a spell view**: the three ways, each row's words from the pack (the mentor's time, the class's `scrollCopy.note`), what each refuses and why.

### The screens (seam B; page 84)

- **Spellbook**, **Add a spell** and **Lost or captured** are new sheets (`SheetScope.Provider value={false}` for a pop-up opened from a sheet, the CLAUDE.md line). The book tabs are the app's built segmented tabs. A plain ✕ closes each (mt-37).
- The GM's mentor answer is a sheet with the class's list by level and a check a spell (the built pick list look).
- Words follow the voice guide (06): "Spellbook", "Add a spell", "From a mentor", "Copy from a scroll or book", "By research", "Mark lost or captured", "Mark lost", "Mark captured", "with you", "at home".

### Pack format (07)

- An option's `ruleKey: "spell-books"` with choices whose ids say `standard` or `advanced`; the advanced choice names its table (`tableId`) of INT rows with the copy chance and the cap. Read now: `scrollCopy` (07 says shown as text). The 07 lines change.

### 03

- The GM sets anything on a caster's books; the owner names books, sets their state, copies with a roll and asks a mentor; no other player writes them. Players see their own books; the GM sees every caster's.

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes), never how a part is built inside. Each test's purpose is written first as a plain sentence. Invented packs only (hard rule 2).
- **Seam A, the pure readers** (Vitest): the books from the old shape and the new; spells at hand with a lost, a captured, an at-home and two carried books; the rule for standard, advanced and none; the cap a level; the copy chance by INT at the table's edges; the add view's refusals (in the book already, over the cap, over the level). Prior art: `src/modules/characters/spellBook.test.ts`, `magicView.test.ts`.
- **Seam B, the drawn screens** (Testing Library): the Spellbook sheet with one and two books; the rule Notice; the cap pop-up; Add a spell's three rows and their words; a copy roll's success and failure toasts with Undo; Mark lost and Mark captured with Undo; the GM's mentor sheet. Prior art: `src/app/FirstSpellsStep.test.tsx`, `src/app/cantripScreens.test.tsx`.
- **Seam D, the database** (`npm run test:db`, Home One): the migration turns an old list into one book and leaves an empty one empty; the owner after approval may set a state and copy but not add freely; another player writes nothing; `cast_spell` still casts a cantrip from a book that is lost; Undo of each command. Prior art: `supabase/tests/` (the spell book guard's tests).
- **Seam C, the layout suite** (WebKit): 84-E1 to E3 at 1180 and 375 px, light and dark; 44 px targets; eight book tabs with 30-letter names; a 45-letter spell name.

## Out of Scope

- Research, new spells and new magic items (downtime, mt-1): the row says so.
- Replacing a lost book spell by spell (downtime).
- Winning a captured book back as an adventure: the GM marks it with you again.
- A spell book as an item in the Pack tab with weight (loop 10 may join them).
- What a spell does in play (loop 9d).

## Further Notes

**Seams** (agreed by Francis 2026-12-10, card "Yes to both"): A the pure readers, B the drawn screens, C the layout suite, and D the database tests for the one migration. No new kind of seam.

**Sitting B** (ruled by Francis 2026-12-10, card "Take all leans": each lean below is the ruling):

- **B1, a book found again and a new book: no frame.** Page 84 draws Lost and Captured, not their way back, nor + a new book. Lean: the book's state sheet (84-E3) gains two rows in the same look, **With you** and **At home (where?)**, and the tab row gains **+ Book**; the builder draws them on page 84's parts and shows Francis the picture before the ticket closes.
- **B2, what a copy uses.** Lean: a scroll in the caster's pack (an item that names its spell) or a spell from another of the caster's books; "a book found in a dungeon" is the GM's mentor-like add, as words.
- **B3, a failed copy.** The book's rule says what follows a failure (no retry until a new level, or a wait). Lean: the app shows the pack's words after a failure and keeps no lock; the GM rules a retry.
- **B4, who may mark a book lost.** Lean: the owner and the GM (84-E3 is drawn on the player's sheet); the GM sees each change in the log.

**Order** (for `/to-tickets`): the migration and the readers' change across every reader (Home One, then cloud); the commands; the Spellbook sheet; Add a spell and the mentor request; Lost or captured; Memorise's real "book at hand".

**Fragile.** The shape change touches fifteen readers in one step. The ticket that changes it runs the full check and the layout suite's spell pictures (`magic-pin-star`, `player-p2-spells`, `spellListPick`, `gmCardSpellList`).
