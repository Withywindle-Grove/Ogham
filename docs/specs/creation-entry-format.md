---
status: built, merged 2026-12-09 (PR #713). Written 2026-12-06 from Francis's `/to-spec` (the creation entry format loop, step 2; no interview: everything was ruled at sitting A). The test seams, as Francis set them (yes, 6 Dec): seam 1 the pure content functions; seam 2 component tests on the entry pop-up and the rows; seam 3 the real-browser layout suite against page 70's frames and the new harness scene, at 1180 × 820, the PC and 375, light and dark, Playwright at most `--workers=2`. No new seam. No migration.
loop: the creation entry format loop (one spec)
rulings: docs/design/rulings/creation-entry-format-a-2026-12-06.md (cef-1 to cef-11, the findings picked in both passes, its Caveats); 09 lines in docs/09-decisions-log.md (2026-12-06, "Creation entry format"). Earlier rulings it changes or reads with: cs-4 and cs-41 (the name as the brick heading), dec-10 S3 (the sub-headings), mg-12 (Powers' label), tfb-1 and tfb-2 (the Player tab's pop-ups, Got it), pw-1 and pw-5 (the 720 px cap; the Link in text), cr-c1 and cr-c2 (the book label), cs-32 (a class's and kindred's opening line), fxb-1 to fxb-5 and FX7 (`creationMethodsOnly`, docs/specs/fixes-loop.md)
intents: none filed; Francis's words at the magic loop's sitting C (6 Dec), "The approved looks much better than what's built", recorded in the rulings file; the fixes retro's item 4 added by Francis (6 Dec)
mockups: december/70-creation-entry-format-sitting-a.html (page 70). Approved 2026-12-06: tablet and PC (A1, D1 to D4, E1) by Francis, with the second pass's picks drawn; the phone (F1 to F5) by Claude. A0 is today's build, for comparison. G2 (the Player tab) is drawn. cef-10's screens have no frame: approved from pictures of the real screens at sitting C. CEF5 (the harness scene): none: data and tests only
order: CEF1 (shared CSS and tokens) first; then CEF2 (the rows' ⓘ, cef-9) and CEF3 (the entry's content: no "In short", Powers as a list) one after the other, as both touch creation's rows and entries; then CEF4 (the Player tab, cef-10's screens and the gallery pictures redrawn once, after the look settles). CEF5 (the harness scene for a marked class) shares no app file with the others, only the layout harness, and runs beside CEF4 (or any time after CEF1). Builds on `main` as it stands
estimate: 5 / 7 / 10 builder turns, low / likely / high, before review rounds (5 tickets: CEF1 to CEF5)
---

# Spec: creation's entry format

Every entry from the book reads one way, on every screen: the name in the book's red, in its own case, not shouting capitals; calm sub-headings in ink under it; labelled lines with room between them; no line that repeats the row; Powers set out as the Advantages are; and a foot with no rule over it, unless the words scroll under it. A row whose entry has nothing more to say shows no ⓘ. Every example is invented ("Fen Rules" the setting, "Wren" a player, "Frost breath" a power, "Marsh Chaplain" a class).

## Problem Statement

**The built entry looks worse than its drawing.** At the magic loop's sitting C, Francis compared approved frame 68-E1 with the built trait entry: "The approved looks much better than what's built." The built name is Bitter 900 in capitals, so it shouts; its sub-headings are near the name's weight and in a brick tint, so they compete with it; the labelled lines sit 4 px apart, so a long entry reads as one block; a rule over the foot cuts Pick off from what it picks.

**The entry repeats its row.** A trait's, a background's and a rolled row's entry opens with "In short", the same line the row already shows under the name.

**Powers read differently from the Advantages beside them.** A trait that grants a power lists it under a Powers label as indented lines, while the class's Advantages are a sub-heading over bold lead-ins.

**An ⓘ can open nothing.** A row whose entry has only its short line carries an ⓘ; the tap opens "Your setting says nothing more about …", a tap for nothing.

**In dark mode the name looks like a button.** The name, its labels, the link and Pick's fill are all one copper, so nothing tells the eye which is the heading and which can be tapped.

**One look is spread over many screens.** The book's sub-headings and labelled lines are shared parts: the Player tab's pop-ups, the Scene's fact pop-ups, the knowledge sheet, the GM's stock table, the Details lines and creation's own step headings all read them. Fixing creation's entry alone would leave two looks.

**A marked class has no real-browser check.** FX7 hides a class the pack marks `creationMethodsOnly` under a method that leaves it out, and clears it with a toast and Undo when a picked method hides it; the layout harness's pack carries no mark, so neither the absence nor the toast is checked in a real browser (the fixes retro's item 4).

## Solution

**One look, every entry, every screen** (cef-1, cef-10). The book format's heading, sub-headings, labelled lines and foot change in their shared parts, so every screen that reads them changes together: creation, the Player tab, the Magic tab, Prepare, Add item, the full sheet, and the screens cef-10 lists.

**The name** (cef-2, finding 4). Bitter 700, its own case, in the book label's red, 24 px. 8 px under the head row, so a two-line name keeps its distance from what follows. ✕ at the top right, level with the name's first line, as built.

**Sub-headings** (finding 1, second pass 3). Bitter 700, 20 px, in ink in light mode and in the muted colour in dark. The red name is the only red heading.

**Labelled lines** (finding 2). 8 px apart.

**The words** stay in Bitter (cef-3). **The source** keeps "From your setting's rules: <book>, p. N." (cef-6). **The link** stays the Link in text, in the accent, underlined, and never breaks inside itself (cef-5, finding 15).

**No "In short"** (cef-4). A trait's, a background's and a rolled row's entry has no blurb line: the row keeps it. A class's and a kindred's unlabelled opening line is unchanged.

**Powers as the Advantages are** (finding 6). A sub-heading "Powers" over bullets, each power a bold lead-in closed by a full stop: "**Frost breath.** Once a day." A power's spell stays a link.

**No rule over the foot, unless the words scroll under it** (cef-7, as Francis ruled it on 9 Dec 2026). Pick alone at the right; a read-only pop-up's Got it alone at the right. A short entry or pop-up, whose words fit, has no rule over its foot. A long one, whose words scroll under its foot, takes the hair rule over it, as FX2-7 and frame 72-B3 give every other pop-up's foot, so the reader sees that the words go on under the button (Francis: "Add the line").

**The card** (cef-8, second pass 4). Off the phone, centred and capped at 720 px, as built. On a phone, the sheet from the foot; a long entry scrolls inside it (90% cap), as built.

**No ⓘ for nothing** (cef-9). A row whose entry has nothing beyond its short line shows no ⓘ. Its 44 px ⓘ column stays empty so the names line up; its name, short line and Pick read and work as on any other row. The rule holds on the Method and Patron rows too. A closed row keeps its ⓘ, since its entry always says why it is closed (Francis, 9 Dec 2026, "yes" to the review's question: keep both as built).

**The stock table's item name stays in the book's red** (Francis, 9 Dec 2026, "back to red"). The GM's stock table names each thing in `--book-label`, as frame TW8 draws it. It is a name that opens the thing's entry, not a sub-heading, so cef-10's ink sub-heading does not reach it.

**Dark mode parts the name from the taps** (cef-11). The book label's dark value becomes a rose brick, #E9877C (6.10:1 on the pop-up); the link and Pick's fill keep the copper accent. Light mode is unchanged. Every book label in dark takes it.

**A real-browser check for a marked class** (the fixes retro's item 4). The layout harness gains a scene whose pack marks one class `creationMethodsOnly`, so the class's absence under a method that leaves it out, and FX7's clear-with-Undo toast, are checked at 1180 and 375.

## User Stories

1. As a new player at creation, I want an entry's name to read as a calm heading in its own case, so that I can read it at a glance without it shouting.
2. As a new player, I want the name in the book's red, so that I know at once which line is the entry's name.
3. As a player, I want the name to be the only red heading in the pop-up, so that the eye lands on it first.
4. As a player, I want sub-headings (Advantages, Disadvantages, Powers, Rules) in ink and lighter than the name, so that they guide me without competing with it.
5. As a player in dark mode, I want the sub-headings in a muted colour, so that they do not outshine the name.
6. As a player reading a long entry, I want 8 px between labelled lines, so that each line reads on its own.
7. As a player looking at a class with a two-line name, I want room under the name, so that it does not crowd the first line beneath.
8. As a player picking a trait, I want the entry not to repeat the short line the row already shows, so that the pop-up gives me only what is new.
9. As a player picking a background, I want the same, so that every list entry reads alike.
10. As a player picking from a rolled list, I want the same, so that a rolled row's entry reads as a trait's does.
11. As a player picking a class or a kindred, I want its opening line kept, so that I still read what the class or kindred is before its parts.
12. As a player picking a trait that grants a power, I want its Powers set out as the Advantages are, a bold name and its uses, so that every list in the entry reads one way.
13. As a player, I want a power's spell to stay a link I can tap, so that I can read the spell before I pick.
14. As a player on a phone, I want a link never to break across two lines, so that its tap area stays whole and easy to hit.
15. As a player, I want Pick alone at the foot with no rule over it, so that the button reads as part of the entry it picks.
16. As a player reading a figure on my Player tab, I want Got it alone at the foot with no rule over it when the words fit, and a thin line over it when the words scroll under it, so that I can see when there is more to read.
17. As a player, I want the source line kept as "From your setting's rules: <book>, p. N.", so that I can find the page in my book.
18. As a player on a tablet, I want the entry as a centred card no wider than 720 px, so that its lines stay readable.
19. As a player on a phone, I want a long entry to scroll inside its sheet, as today, so that nothing is cut off.
20. As a player looking down a list, I want no ⓘ on a row whose entry says nothing more, so that I do not tap for nothing.
21. As a player, I want a row without an ⓘ to keep its name in line with its neighbours, so that the list stays easy to scan.
22. As a player, I want a row without an ⓘ to pick exactly as any row does, so that nothing about picking changes.
23. As a player using a screen reader, I want a row without an ⓘ not to announce a button that opens nothing, so that what I hear matches what I can do.
24. As a player in dark mode, I want the name and labels in a rose red and the link and Pick in copper, so that I can tell headings from things I can tap.
25. As a player in dark mode, I want every book label (stat blocks, place lines, Details lines) in the same rose red, so that the book reads as one book.
26. As a player in light mode, I want nothing about the colours to change, so that what I know stays put.
27. As a player on the Player tab, I want my class's, kindred's and traits' entries to look as they did at creation, so that the book reads the same after I finish.
28. As a player on the Magic tab and in Prepare, I want a spell's entry in the same look, so that every entry from the book is one part.
29. As a player in Add item, I want a thing's entry in the same look, so that the shop's book reads as creation's.
30. As a player on the full sheet, I want its entries in the same look, so that the printout-like page matches the tab.
31. As a player at the Scene, I want a fact's pop-up ("The rule") to use the same sub-headings and lines, so that a rule reads as the book does everywhere.
32. As a player opening the knowledge sheet, I want its place names in the same sub-heading style, so that the sheet matches the entries.
33. As a GM using the stock table, I want its headings and lines in the same look, and its title bar's spacing unchanged, so that my shop reads as the book.
34. As a player reading my Details lines, I want them in the same labelled-line look, so that my sheet is calm and even.
35. As a new player at creation, I want the step headings ("Hit points", "Pick 2") and field legends in the same sub-heading style, so that each step reads as a page of the book.
36. As a player at Where to?, I want its headings and lines in the same look, so that it matches the rest.
37. As a player reading a patron's entry, I want its small-capitals line and its ladder of tiers kept, so that the new look does not lose a patron's parts.
38. As a player reading a class's entry, I want its level table kept, so that I still see what each level brings.
39. As a player reading a class from a kindred's chip, I want its "Back to <kindred>" at the top, as today, so that I can go back.
40. As a player who has already picked an entry, I want "Picked ✓" where Pick was, in the new foot, so that I see it is mine.
41. As a player with Larger text, I want the name, sub-headings and lines to keep their order and spacing as they grow, so that the entry still reads.
42. As a player with a long entry name (say "Warden of the Drowned Lantern Fen"), I want it to wrap with room under it, so that it never runs into the lines below.
43. As a player picking a trait with no rules beyond its short line, I want its row to show no ⓘ, so that I pick it straight from the list.
44. As a GM, I want a class my pack marks for certain methods to be absent under a method that leaves it out, checked in a real browser, so that a layout change does not bring it back unseen.
45. As a player who picks a method that hides my class, I want the toast that says my class was cleared, with Undo, checked on a tablet and a phone, so that its words fit and Undo is reachable.
46. As Francis, I want the screens cef-10 reaches shown to me as pictures of the real screens at sitting C, so that I approve what was never drawn.

## Implementation Decisions

**The shared look (CSS and tokens; cef-1, cef-2, cef-7, cef-10, cef-11, the findings).**
- The entry's name (`.book-heading`) is a requirement, not built: Bitter at `--weight-book-name` (700), its own case (no uppercase transform, no letter-spacing), in `--book-label`, 24 px; 8 px (`--space-2`) under the head row. Built today: Bitter 900 capitals (`.book-heading`, `src/ui/creation.css`; the dialog's book heading in `src/ui/Dialog.css`).
- Sub-headings (`.book-subhead`): Bitter 700, 20 px, `--ink` in light and `--muted` in dark. Built today: `--weight-book-subhead` (800) in `--book-subhead` (`src/ui/bookFaces.css`). Every reader of `.book-subhead` and `--book-subhead` takes the new look (cef-10), including `src/ui/MoveOnParts.css`.
- Labelled lines (`.book-line`) 8 px apart (`--space-2`); built today 4 px (`src/ui/bookFaces.css`). `.book-line--sub` (a patron's ladder) keeps its indent.
- The foot: `.entry-panel__foot` (`src/ui/creation.css`) and `.dialog__got-it` (`src/ui/Dialog.css`) lose their top rule; their padding stays, so reading and acting stay apart. A card whose words scroll under its foot (`.dialog--overflows`, FX2-7) keeps the hair rule over the foot, Got it included (cef-7 as ruled 9 Dec; `src/ui/Dialog.css`).
- The stock table's item name (`.stock-table__name`, `src/app/StockTable.css`) reads `--book-label`, not `--book-subhead` (frame TW8; Francis, 9 Dec). Its contrast on the table's band is checked in light and dark.
- The link in text never breaks inside itself (`white-space: nowrap`); its 44 px invisible tap box is pw-5's, unchanged.
- `--book-label`'s dark value becomes #E9877C in both places tokens.css sets dark values (the media query and the explicit dark theme). Light stays #B5482C. `--accent` is untouched.
- The book table's title bar's letter-spacing becomes a token, not a raw value (hard rule 7). Claude's technical call (no visible change): a token holding the bar's present value, unless the bar's value already equals `--tracking-label`, in which case the bar reads that. The name's .02em leaves with its capitals. Other raw letter-spacings in these files are not in this spec.
- A token no reader uses after the change (`--weight-book-heading`, `--weight-book-subhead`, `--book-subhead`) is removed with its 06 row marked by the designer after the merge; the builder lists the removal as a departure in `pr-text.md`. Claude's technical call: an unread token is dead weight, and `designSystem.test.ts` must agree.

**The rows' ⓘ (cef-9).**
- A pure function says whether an entry has anything beyond its short line: true when it has a heading, a list, a lead, a description, or a part (a table, a chip, a ladder); false exactly when the entry pop-up would today show "Your setting says nothing more about …" (`EntryPanel`, `src/ui/creation.tsx`, its two empty-case lines). The entry pop-up and the row both read this one function, so the two can never disagree.
- An Option row (`PickRow`, `src/ui/creation.tsx`) whose entry has nothing beyond shows no ⓘ, keeps the ⓘ's 44 px column empty, and its name and short line are not a button that opens nothing: they read as text, Pick picks. A screen reader hears the name and Pick, no "open" action.
- The rows that carry an ⓘ today, by `PickRow`'s callers: creation's Class and Kindred steps (`GuidedCreation.tsx`), the trait and rolled-list steps (`TraitListStep.tsx`), Languages (`LanguagesStep.tsx`), first spells (`FirstSpellsStep.tsx`), weapon skills (`WeaponSkillsStep.tsx`), gear (`StartingGear.tsx`), the review (`Characters.tsx`), At hand's mode sheets (`AtHandSheets.tsx`), and the gallery's specimens. The builder checks each caller passes the entry the function reads. The Method and Patron rows (`GuidedCreation.tsx`) take the rule as well. A closed row (`PickRow`'s `closed`) keeps its ⓘ: its entry always shows the closed sign and why (Francis, 9 Dec 2026, as built).
- After cef-4, an entry whose only content was "In short" becomes an empty entry, so its row loses its ⓘ. That is the rule working, not a side effect.
- "Your setting says nothing more about …" is no longer reached from a row. The line stays in `EntryPanel` for any other way in (none is known); the score's pop-up (`AbilityExplained`, `GuidedCreation.tsx`) and the weapon skills pop-up (`FinishCreation.tsx`) are not rows and keep their own line.

**The entry's content (cef-4, finding 6).**
- `traitHeadings` (`src/modules/characters/traitLists.ts`) returns no "In short" heading. Its callers, the screens that show a trait, a background or a rolled row's entry: creation's trait pick step (`TraitListStep.tsx`), and the Player tab, the full sheet and the review through `fieldEntries` (`src/modules/characters/listEntries.ts`, read by `CharacterSheet.tsx` and `Characters.tsx`). `fieldEntries` already filters "In short" out; that filter becomes dead and goes.
- Powers: the Powers heading becomes a list in the Advantages' style: an `EntrySection` sub-headed "Powers" whose lines are bullets, each the power's name in bold closed by a full stop, then its uses in words, then its spell as the Link in text when it casts one ("**Frost breath.** Once a day. Casts Rime veil."). Built today: indented lines under a Powers label (`withPowers`, `TraitListStep.tsx`; `TraitHeading.powers`, `traitLists.ts`). Powers stay at the pick step only; on the sheet each power is its own Abilities row (G-213), unchanged.
- A class's and a kindred's opening line (their blurb, cs-32) is unchanged.

**The Player tab and cef-10's screens.** No component changes beyond the shared CSS: they read `.book-subhead`, `.book-line` and `--book-label`. The readers, found by searching the classes: `AtHandSheets.tsx`, `FigureSheets.tsx`, `KnowledgeSheet.tsx`, `LoadSummary.tsx`, `PurseSheet.tsx`, `SceneBand.tsx`, `Statuses.tsx`, `StockTable.tsx`, `WeatherSheet.tsx`, `player/PlayerDetails.tsx`, `ui/AbilityRoll.tsx`, and the CSS of the call card, find card, GM's place page, keeper box, marching order, pack screen, players' Scene page, stock table, waiting panel, Player Details and ability roll. Any that sets its own sub-heading colour or weight over the shared class is listed by the builder; it takes the shared look unless the ruling names it otherwise.

**The harness scene (the fixes retro's item 4).** A layout-harness switch (as "&alignments=1" today) gives the harness pack one class marked `creationMethodsOnly: true` with a `creationMethods` list that leaves out one method the harness offers. The shared creation fixture (`scripts/fixtures/`) and the default harness pack stay unmarked, so no built test or picture moves. The scene's words are invented ("Marsh Chaplain", "Point buy"). No app code changes.

**No migration, no command, no stored data.** Every change is CSS, a pure content function or a row's rendering.

**A `tableRef` in a creation entry** (Francis's ruling C on ⚑ #623, 6 Dec): it is drawn as the table, as in the other entry readers (a spell's notes, a class ability: pp-9 of `specs/player-pack-loop.md`), not as nothing; a table the viewer may not see still draws nothing. Built in #706 (CEF3).

## Testing Decisions

- A good test checks what a player sees or hears, through the highest seam that shows it, not how a function is built. Each test's purpose is written first as a plain sentence.
- **Seam 1, the pure content functions.** `traitHeadings` on an invented trait whose blurb differs from its notes returns no "In short"; Powers come back as one list section with each power's bold lead-in and uses; the has-more function returns false exactly for the build's empty case (no heading, list, lead, description or part) and true for each one of those alone. Prior art: `traitLists` tests, `src/ui/entryDescription.test.tsx`.
- **Seam 2, component tests on the entry pop-up and the rows.** The name is in its own case with the `book-heading` class, no uppercase; the foot (`.entry-panel__foot`, `.dialog__got-it`) has no top border while the words fit, and the hair rule when they scroll under it (cef-7 as ruled 9 Dec); Got it is alone at the right; a row with an empty entry has no ⓘ, its name is not a button, and Pick picks; a row with content keeps its ⓘ and opens its entry; a trait entry shows Powers as bold lead-ins with the spell link. Prior art: `src/ui/entryBookFormat.test.tsx`, `src/ui/bookPopUps.test.tsx`, `src/ui/traitNoteBlocks.test.tsx`, `src/app/basicOnlyClasses.test.tsx`.
- **cef-9's open check** (the rulings' Caveat): CEF2's first test is written against today's build to learn whether any row already drops its ⓘ for an empty entry; the builder records the answer in `pr-text.md`.
- **Seam 3, the real-browser layout suite** (Chromium; at 1180 × 820, 1440 × 900 and 375 × 812, light and dark; Playwright at most `--workers=2`). Page 70's built frames: the name's computed weight 700, no uppercase transform and `--book-label`'s colour; sub-headings 700, 20 px, ink in light and the muted colour in dark; labelled lines 8 px apart; 8 px under the head row with a two-line name; no rule over the foot of a short pop-up, the hair rule over a long one's; the stock table's item name in `--book-label`; a link on one line; every target 44 px with 8 px between; no sideways scroll; axe clean. The marked-class scene at 1180 and 375: the marked class absent from the Class step and its fold under the method that leaves it out, and the clear toast's words and Undo reachable and inside the screen. Prior art: `tests/layout/wide-book-popups.spec.ts`, `book-popups-tf.spec.ts`, `traitPickPowers.spec.ts`, `linkInText.spec.ts`, `layout.spec.ts` ("guided-unmet-requirement"), `wrap.spec.ts`.
- **Gallery pictures expected to change**, announced: every picture of an entry or pop-up in the book format (creation, the Player tab, the Magic tab, Prepare, Add item, the full sheet), every picture in dark mode with a book label (cef-11), and every picture of a screen cef-10 reaches (the Scene's fact pop-ups, the knowledge sheet, the stock table, the Details lines, creation's step headings, Where to?). CEF4 redraws them once; Francis approves them from pictures of the real screens at sitting C.
- Not tested here: a screen reader beyond the role and name checks, WebKit (Home One's run), the private packs.

## Out of Scope

- A wider card for book entries (cef-8: the 720 px cap stays).
- Keeping a phone entry's head and Pick in view while it scrolls (sweep row S-25).
- The "In short" line on the row itself (it stays: "In short is meant for times when an abbreviated line is necessary").
- The entry kinds not drawn (a patron, a spell, a weapon, a kit, a class from a kindred's chip, "Picked ✓") get no new frame: they take the shared look, and are seen at sitting C.
- Raw letter-spacing values other than the book table's title bar.
- The private packs' `creationMethodsOnly` marks (the Pack Creator's, fxb-5).
- The ability score's and weapon skills' "says nothing more" pop-ups.

## Parts this spec relies on

For sitting B's scout: each one line, by name.

- `EntryPanel` and `BookBody`, the book-format entry (`creation.tsx`). `src/ui/creation.tsx:959` (empty case :1100, :1135); `BookBody` :777.
- `PickRow`, `PickButton`, `PickGroup` and their `onOpen`, the Option row. `src/ui/creation.tsx:595` (`onOpen` :605, :646); `PickButton` :566; `PickGroup` :1574.
- `Icon name="info"`, the row's ⓘ. `src/ui/creation.tsx:704` (only when `onOpen` is passed).
- `Dialog`, its `bookHeading`, `reading` variant, `GotItFoot`, `.dialog--book`, `.dialog--centred`, `.dialog__head`. `src/ui/Dialog.tsx:209`; `bookHeading` :548; `reading` :228, :298; `GotItFoot` :535; `.dialog--book` :339; `.dialog--centred` :468 and `src/ui/Dialog.css:153`; `.dialog__head` `Dialog.css:29`.
- `BookPopUpScope`, `BookTypeScope`, `BookType` and its `popUps`. `src/ui/Dialog.tsx:59`, `:43`; `BookType` `src/ui/creation.tsx:74`.
- `EntrySection` and its `lines`; `EntryLead`. `src/ui/creation.tsx:746` (`lines` :756); `EntryLead` :765.
- `BookTable`, its title bar, `titleStart`, `stack`. `src/ui/creation.tsx:849` (`titleStart` :856, :869; `stack` :886–890); title bar's letter-spacing `src/ui/creation.css:2061`.
- `LinkInText` (pw-5). `src/ui/LinkInText.tsx:13`; `src/ui/LinkInText.css:7` (no nowrap today).
- `traitHeadings`, `TraitHeading`, its `powers` (`traitLists.ts`). `src/modules/characters/traitLists.ts:397`; `TraitHeading` :379; `powers` :382.
- `withPowers` (`TraitListStep.tsx`). `src/app/TraitListStep.tsx:163`.
- `fieldEntries`, `traitEntry` (`listEntries.ts`). `src/modules/characters/listEntries.ts:119`; `traitEntry` :170.
- `classEntry`, `raceEntry`, `patronEntry`, `spellBookEntry`, `classLevelTable`. `src/modules/characters/listEntries.ts:86`, `:78`; `src/modules/characters/patrons.ts:469`; `src/modules/characters/firstSpells.ts:338`; `src/modules/characters/startingXp.ts:65`.
- `methodHides`, `methodLeavesOut`, `pickMethod` (FX7). `src/modules/characters/creation.ts:236`; `src/modules/characters/creationSteps.ts:224`; `src/app/GuidedCreation.tsx:469`.
- `creationMethodsOnly`, `creationMethods` (07, classes). `src/modules/characters/creation.ts:237`; `src/app/GuidedCreation.tsx:106`.
- `.book-heading`, `.book-subhead`, `.book-line`, `.book-line--sub`, `.book-line--part`, `.book-label`, `.book-tagline`, `.book-paragraph`. `src/ui/creation.css:1979`; `src/ui/bookFaces.css:53`, `:35`, `:39`, `:45`, `:27`; `src/ui/creation.css:1989`, `:1998`.
- `.entry-panel__foot`, `.entry-panel__empty`, `.dialog__got-it`. `src/ui/creation.css:678`, `:673`; `src/ui/Dialog.css:131`.
- `.pick-row`, `.pick-row--lines`, `.pick-row__top`, `.pick-row__lines`. `src/ui/creation.css:275`, `:328`, `:335`, `:351`.
- `--book-label`, `--book-subhead`, `--ink`, `--muted`, `--accent`, `--rule`. `src/ui/tokens.css:32` (dark :206, :269), `:33` (dark :207, :270), `:14`, `:15`, `:19`, `:16`.
- `--weight-book-name`, `--weight-book-heading`, `--weight-book-subhead`. `src/ui/tokens.css:103`, `:106`, `:107`.
- `--tracking-label`, `--space-2`, `--space-3`, `--text-24`, `--line-hair`. `src/ui/tokens.css:119`, `:71`, `:72`, `:113`, `:80`.
- `--popup-width-max`, `--popup-width-min`. `src/ui/tokens.css:140`, `:139`.
- `--font-book-text`, `--font-book-descriptor`. `src/ui/tokens.css:99`, `:101`.
- `--weight-book-subhead` and `--book-subhead`: read today by 12 CSS files (CEF1 lists them); cef-10 moves each to the new look, so none reads them after CEF1.
- The words "In short", "Powers", "From your setting's rules: <book>, p. N.", "Your setting says nothing more about …", "Pick", "Picked ✓", "Got it", "Back to <entry>". "In short", "Powers" `src/modules/characters/traitLists.ts:403`, `:405`; source line `src/ui/creation.tsx:1103` (curly apostrophe); "Your setting says nothing more about …" `src/ui/creation.tsx:1100`, `:1135`; "Pick", "Picked ✓" `src/ui/creation.tsx:586`; "Got it" `GotItFoot`, `src/ui/Dialog.tsx:535`; "Back to <…>" `src/app/GuidedCreation.tsx:1296`.
- FX7's toast "<Class> isn't offered with <method>. Your class was cleared." with Undo. `src/app/GuidedCreation.tsx:476`.
- The layout harness (`layout.html`, its switches) and `guidedToClass` (`tests/layout/layout.spec.ts`). `src/testing/layoutHarness.tsx` (`&alignments=1` at :629); `tests/layout/layout.spec.ts:88`.
- The shared creation fixture (`scripts/fixtures/m5b-creation.fixture.json`). Found there.
- `designSystem.test.ts` (the tokens' guard). `src/ui/designSystem.test.ts`.

## Further Notes

- **Caveats carried from the rulings.** In greyscale the red name reads lighter than the ink sub-headings: size and place carry the lead there, not contrast (for Francis to judge at sitting C). cef-11 changes every book label in dark, and the rose sits 1.16:1 from the copper link: they part by hue, underline and fill, not by grey. cef-10 reaches screens with no frame: their look is worked out, not drawn. Not checked at sitting A: a screen reader, Larger text, WebKit.
- **Build cost** (from the rulings): CSS on five shared classes; the ⓘ's test on every list row; `traitHeadings` loses "In short"; Powers become a list; the Player tab's layout baselines and every book-format gallery picture are redrawn.
- **The cef-4 and cef-9 meeting.** Dropping "In short" empties some entries (a trait with only a blurb), and cef-9 then drops their ⓘ. The rule reads "nothing beyond its short line": the source line alone does not count as beyond, since the build's empty case already shows it. If sitting C finds a list where many rows lose their ⓘ this way, that is a new question for a sitting, not a builder's fix.
- **Page 68 loaded no fonts.** Part of what looked better in 68-E1 was the fallback faces; this spec keeps Bitter (cef-3). The comparison at sitting C is built screen against page 70, which loads the app's fonts.
- **Words.** No new words for players; the FX7 toast's words remain the designer's for sitting C (fixes loop).
- **Ticket sizes.** CEF1 is CSS and tokens with component and layout checks (about 8 files); CEF2 touches `PickRow` and its callers (about 12); CEF3 touches `traitLists.ts`, `listEntries.ts`, `TraitListStep.tsx` and their tests (about 6); CEF4 the layout specs and gallery baselines (pictures are many files but one kind of change); CEF5 the harness and one layout spec (about 3).
