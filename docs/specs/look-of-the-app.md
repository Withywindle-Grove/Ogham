---
status: built, merged to `main` 2026-12-11 as 4e75ba8d (PR #1051; tickets #896 to #902 and #1068; #903 left for its own follow-up). Departures: see "As built" at the foot. Written 2026-12-09 from the `/to-spec` step (Francis typed it in the sitting's thread, after page 79's approval at 17:56 UTC). No interview: everything below was ruled at sitting A. The test seams agreed by Francis on 2026-12-09 ("Yes, the three seams"; Further Notes, "Seams"). Sitting B, 2026-12-09: ⚑ 1 ruled la-15, the GM's band drops the place's name too (Francis, "Yes, both drop it"). Tickets #896 to #903 made 2026-12-09 (Francis, "File them"). Sitting B approved, 2026-12-09 18:14 UTC ("Approve and merge PR 871").
loop: the look of the app (the button-look design sitting of Francis's order, 8 Dec: after fixes loop 3, before the encounter steps loop; one spec)
parent: #878
rulings: docs/design/rulings/look-of-the-app-a-2026-12-09.md (la-1 to la-15); 09 lines in docs/09-new/claude-project-thread-6og24c.md. Earlier rulings read with them: tr-2 to tr-23 (the toast, `design/rulings/toast-restyle-2026-11-25.md`; tr-1 superseded by la-6), tf-4 (the Selected wash), p2p-16 (one height in a row), B19 (Button row), fx3-4 and fx3-5 (fixes loop 3), es-5 (round page chevrons), ps-2a (the Player tab on a phone), M5-6 (the marching order)
plan carried in: `docs/plans/dec-17-toast-restyle.md`, rows T1, T2 and T3, never built (its dress D is replaced by la-6; its timing, hold, error stay and tests stand)
intents: docs/intents/look-of-the-app-2026-12-09.md (F-008, F-007 part 4, Francis's note of 9 Dec 17:06 UTC)
mockups: december/79-look-of-the-app-sitting-a.html, approved 2026-12-09 (Francis the tablet, light and dark; Claude the phone, after the audit). Where frames differ, the later frame (79-10 C, 79-11, 79-12) and the rulings win
order: LA-T1 #896, LA-T2 #897 and LA-T3 #898 at once; LA-T7 #899 after #896; LA-T4 #900 after #896 and #897; LA-T5 #901, LA-T6 #902 and LA-T8 #903 after #900. Builds start after fixes loop 3 and the encounter steps loop are on `main`
migrations: none
---

# Spec: the look of the app (the button fill, button groups, the toast, tiles)

Buttons get a fill of their own, so they never melt into the page: Linen in light, Vellum in dark. A row of buttons reads as one group. The toast becomes a light card with Undo as a button. The Player tab, the players' Scene and the GM's place page are laid out as tiles. Every example is invented ("Wenna Rook", "Saltmere Fen", "The Sunken Mill").

## Problem Statement

At the table (feedback of 8 Dec, F-008), an ordinary button was white on a white sheet in light mode and black on black in dark mode. Players could not tell a button from a box of words; the encounter's Surprise answers (F-007 part 4) looked flat and hard to find. Rows of buttons mixed heights and shapes (an icon over the word beside one with the icon at its side). The toast was a dark slab with a thin underlined Undo, at 6 seconds with no pause, though a lighter, held toast was ruled on 25 Nov (page 43) and never built. The Player tab, the players' Scene and the GM's place page are long stacked lists: the facts a player glances at (hit points, armour class, the light, the time, the weather) sit far apart, and the two columns of the Player tab do not start level.

## Solution

**The button fill** (la-1, la-2, la-3; 79-1 D, 79-3, 79-5, 79-6 L2). An ordinary button has its own fill, lighter than the pop-up and the sheet in dark mode and darker than the sheet in light mode: Linen (#EEE8DC, pressed #E1D9C9) in light, Vellum (#3F3423, pressed #504129) in dark. The fill goes on every button that is not the one accent (the secondary, the small one, the danger word) and on the button-like controls: icon buttons, the stepper's − and +, and the round page chevrons. Rows, chips, fold rows and the bare ✕ keep their look. A chosen button keeps the Selected wash, its 2 px accent edge and ✓.

**Button groups** (la-4; 79-4 G2). Buttons side by side are one group: one height, one shape (the icon beside the word, never over it), equal widths across the row. A count or a note in the row ("4 of 4 shown") sits outside the group. Four or more that do not fit one row still become a list. Joined buttons with no gap stay the look of a choice (the segmented control), never a row of actions.

**The toast** (la-6 with tr-2 to tr-23; 79-8 T1; plan dec-17). A light card: the pop-up's back with a hair edge and the pop-up's shadow, the 8 px card corner. A mark in a small disc at its left (an error's ✕ on a danger disc, a warning's ▲, otherwise an ink mark, never a success colour). Two lines: what happened in bold, then a muted line saying where or to whom. Undo, or the toast's one action, is a small Linen button. The draining bar stays, in the control colour. No close ✕. It lasts 5 seconds and holds while a finger, a pointer or focus is on it; an error may stay 6 when its words take more than two lines, never more.

**Tiles** (la-5, la-7 to la-11; 79-7, 79-9). On the screens below, the facts sit in tiles on a four-column grid inside each column: 12 px gaps, the 8 px card corner. A tile that only shows a fact is tinted with no edge; a tile that holds a button is outlined. Lists stay lists. On a phone the tiles fall into two columns, in reading order.

**The Player tab** (la-5, la-11, la-12; 79-11, 79-10 phone). The head band holds the name and the statuses at the left and Notices opposite them ("No notices" when nothing waits, so the line never moves). Under it, the two columns start on one line: Hit points, Armour class and Scores. The left column: hit points a 2×2 tile (the figure, − and + beside it, the bar at its foot), Armour class and Attack stacked beside it, the weapon in hand across the full width (its outlined card holding Attack), the light and the level side by side; At hand and everything after stay lists. The right column: Scores as one wide tile, Saves as one wide tile, then Movement and Load side by side. A die glyph stands before every roll. On a phone the head stacks: name and statuses, Notices, then the tiles.

**The players' Scene** (la-7, la-13, la-14; 79-12). Left column: the place across the top (its area, name, words and buttons), the time and the weather side by side, the player's own light across. Right column: the map as the big tile, the caller (with its banner mark) and the marching buttons side by side, then the marching order across: "Marching order" and "Front → Rear" on its title line, one column per rank from left to right, and the characters who walk side by side stacked in their rank's column, each with the built party circle (its lit ring) and the name and hit points beside it (under it on a phone). The band above the page no longer repeats the place's name (the GM's too, la-15).

**The GM's place page** (la-8; 79-9 B, 79-10 C). Left column: the name with Move on; "From the book, for the GM" across; the encounter check (with its switch) and the turn (with the party's light) side by side; the buttons as one group (Knowledge and Rules; Start encounter on its own row, fx3-4); the pieces as a list. Right column: the GM's map with its key as the big tile; "Waiting for you" and the party (how many are here, who is hurt) side by side.

**The Pack and Magic tabs** (la-9, la-10). Only the fill and the toast change here. Their tiles (79-9 C and D) are the starting position for the Pack tab loop and the Magic tab loop, which build them.

## User Stories

**The button fill**
1. As a player, I want every button to have a fill that differs from the page, so that I can tell what I can press at a glance.
2. As a player in dark mode, I want buttons a warm Vellum, lighter than the sheet and the pop-up, so that they stand forward and not sink in.
3. As a player in light mode, I want buttons a warm Linen, darker than the white sheet, so that they no longer melt into it.
4. As a player, I want a pressed button to darken one step, so that I feel the press.
5. As a GM, I want the encounter's Surprise answers in the same fill, so that the answers look like something to tap (F-007 part 4).
6. As a player, I want icon buttons, the stepper's − and +, and the round page chevrons in the same fill, so that every pressable thing looks alike.
7. As a player, I want rows, chips, fold rows and the ✕ to keep their look, so that a list never looks like a wall of buttons.
8. As a player, I want a chosen button to keep the Selected wash, its 2 px edge and ✓, so that "chosen" never depends on the fill.
9. As a player, I want the one accent button unchanged, so that the screen's main action still stands out.
10. As a player who reads small text, I want ink on the fill to keep its contrast (14.7:1 on Linen), so that labels stay easy to read.
11. As a player, I want a danger word ("Delete") to keep its danger colour on the fill, so that it still warns.
12. As a player, I want a busy button to look as it does today on the fill, so that I know it is working.

**Button groups**
13. As a player, I want buttons side by side to share one height, so that a row reads as one group.
14. As a player, I want every button in a row to put its icon beside its word, so that the row has one shape.
15. As a player, I want the buttons in a row to share one width, so that none looks more important by accident.
16. As a GM, I want a count or a note in a row ("4 of 4 shown") to sit outside the group, so that it does not look like a button.
17. As a player on a phone, I want four or more buttons that don't fit one row to become a list, so that nothing is squeezed.
18. As a player, I want the segmented choice to stay joined, so that I can still tell a choice from a row of actions.
19. As a player, I want a row whose words are long to wrap into a list rather than overflow, so that nothing is cut off at 375 px.

**The toast**
20. As a player, I want the toast as a light card with a hair edge and a soft shadow, so that it is calm and reads like the app's pop-ups.
21. As a player, I want what happened in bold and a muted second line saying where or to whom, so that I know what moved at a glance.
22. As a player, I want Undo as a real button in the Linen fill, so that I can find it and hit it.
23. As a player, I want no ✕ on the toast, so that my thumb cannot close it by accident when I meant Undo.
24. As a player, I want a mark in a disc at the toast's left (✕ on a danger disc for an error, ▲ for a warning, an ink mark otherwise), so that I know its kind before I read.
25. As a player, I want the bar to drain in the control colour, so that I see how long Undo stays.
26. As a player, I want a toast to last 5 seconds and to wait while my finger, pointer or focus is on it, so that I have time to decide.
27. As a player, I want an error that takes more than two lines to stay 6 seconds and never more, so that I can read it.
28. As a player, I want a new toast to replace the one showing, so that they never stack.
29. As a player on a phone, I want the toast across the full width with the page colour under it, so that it never floats over a list's words.
30. As a player who prefers less motion, I want the bar not to move, so that nothing animates.
31. As a screen-reader user, I want an error read as "Problem" first and the mark hidden, so that I hear what matters.
32. As a player, I want the patron garb swap's error in the ruled words, so that it fits the word limit (T3).

**Tiles**
33. As a player, I want the facts I glance at in tiles next to each other, so that I read them in one look.
34. As a player, I want a tile that only shows a fact tinted with no edge, so that it never looks pressable.
35. As a player, I want a tile that holds a button outlined, so that I see where its action is.
36. As a player on a phone, I want the tiles in two columns in reading order, so that nothing is cramped.
37. As a player with a long name or a big number (999), I want a tile to wrap or grow, never to cut words, so that nothing hides.

**The Player tab**
38. As a player, I want Notices in the head band opposite my name and statuses, so that the columns below start level.
39. As a player, I want "No notices" when nothing waits, so that the head never jumps.
40. As a player, I want Hit points, Armour class and Scores to start on one line, so that the two columns read as one page.
41. As a player, I want hit points as a big tile with − and + beside the figure and the bar under it, so that damage is one tap.
42. As a player, I want Armour class and Attack beside the hit points, so that my defence and my attack sit together.
43. As a player, I want the weapon in hand across the column, its card outlined and holding Attack, so that I see what I swing.
44. As a player, I want my light and my level side by side, so that both sit in reach without a scroll.
45. As a player, I want Scores and Saves as wide tiles and Movement and Load side by side, so that the right column is as tidy as the left.
46. As a player, I want a die glyph before every roll (the attack, each save, an ability roll), so that I know which die to pick up.
47. As a player, I want At hand and everything after to stay lists, so that long content still reads in rows.
48. As a player on a phone, I want name and statuses, then Notices, then the tiles, so that the phone keeps its order (ps-2a).

**The players' Scene**
49. As a player, I want the place across the top of the left column with its words and buttons, so that I know where we are first.
50. As a player, I want the time and the weather side by side and my own light under them, so that the clock and the dark are in one look.
51. As a player, I want the map as the big tile at the right, so that it has room.
52. As a player, I want the caller with its banner mark beside the marching buttons, so that I see who calls and can act on the order.
53. As a player at a table of six, I want the marching order as ranks from left to right, front first, so that it takes little room.
54. As a player, I want characters who walk side by side stacked in their rank's column, so that a rank of three still fits.
55. As a player, I want each character's party circle, its lit ring, the name and the hit points, so that I know who carries light and who is hurt.
56. As a player, I want "Front → Rear" on the marching order's title line, so that the direction costs no extra line.
57. As a player, I want the band above the page not to repeat the place's name, so that the screen says it once.
57a. As a GM, I want my band not to repeat the place's name either, so that both pages follow one rule.
58. As a player on a phone, I want the names under the circles, so that three still fit side by side at 375 px.

**The GM's place page**
59. As a GM, I want the name with Move on at the top, so that leaving is where it was.
60. As a GM, I want "From the book, for the GM" across, so that the book's words read first.
61. As a GM, I want the encounter check and the turn (with the party's light) side by side, so that I see what is due in one look.
62. As a GM, I want Knowledge, Rules and Start encounter as one group, Start encounter on its own row, so that the buttons read as one set.
63. As a GM, I want the pieces as a list under them, so that long text reads in rows.
64. As a GM, I want my map with its key as the big tile at the right, so that I have room to read it.
65. As a GM, I want "Waiting for you" and the party (how many here, who is hurt) beside each other under the map, so that I see who needs me.

**Pack and Magic, and the rest**
66. As a player, I want the Pack and Magic tabs to take the new fill and toast now, so that the app looks like one thing.
67. As a player, I want their layout to wait for their own loops, so that nothing is built twice.
68. As a player, I want every other screen to take the fill and the groups through the shared parts, so that no screen is left white on white.

## Implementation Decisions

**What is already built (no work)**
- The secondary button and its small and danger variants, pressed and busy looks (`.button-secondary`, `src/ui/buttons.css`); today its fill is `--sheet`, the cause of F-008.
- The colour tokens, light and both dark blocks (the system choice and the chosen dark theme; `src/ui/tokens.css`), checked for contrast by `src/ui/designSystem.test.ts`.
- The Selected wash on pressed buttons (`--selected`, `--selected-edge`, `--line-selected`, tf-4).
- The Button row for choices, with its `answers` variant the encounter's Surprise answers use (`ButtonRow`, `src/ui/parts.tsx`; `.button-row` in `parts.css`).
- The Stepper (`Stepper`, `src/ui/parts.tsx`); the Spread pages and their chevrons (`SpreadPages`, `src/ui/SpreadPages.tsx`; round 44 px chevrons by the encounter steps loop's ET2, #855).
- The toast and its host (`Toast`, `TOAST_SECONDS` = 6, `src/ui/parts.tsx`; `.toast` in `parts.css`, an ink back; `ToastHost`, `src/ui/ToastHost.tsx`). No hold, no disc mark, no card dress.
- The die glyph and dice in words (`DieGlyph`, `DiceWords`, `RollRow`, `src/ui/dice.tsx`, `dice.css`).
- The Player tab (`PlayerScreen`, `src/app/PlayerScreen.tsx`; its head `PlayerHead`, `src/app/player/PlayerHead.tsx`; hit points, armour class and attack `PlayerVitals`, `src/app/player/PlayerVitals.tsx`; the notices box's slot, the right column's top on a tablet, `player__notices`; the HP box `HpBox`, `src/ui/HpBox.tsx`; Scores `ScoreRow`, Saves `SaveRow`, `src/ui/parts.tsx`).
- The players' Scene's two columns (`PlayersScenePage`, `src/app/PlayersScenePage.tsx`), filled by `PartyGroups` (`src/app/PartyGroups.tsx`); the caller's banner (`CallerBanner`, `src/app/CallerBanner.tsx`); the marching order (`MarchingOrder`, `src/app/MarchingOrder.tsx`, ranks top to bottom today); the players' band and its heading with the place's name (`SceneBand` in `SceneTime`, `src/app/SceneTime.tsx`, its `bandHeading` given the shown place).
- The GM's place page (`GmPlacePage`, `src/app/GmPlacePage.tsx`), as fixes loop 3 leaves it (fx3-4 Start encounter's own row, fx3-5 the map's key).

**LA1. The button fill** (la-1, la-2, la-3; mockup 79-1 D, 79-3, 79-5, 79-6 L2)
- Two new colour tokens, `--button-fill` and `--button-press`, in the light block and in both dark blocks: light #EEE8DC and #E1D9C9; dark #3F3423 and #504129.
- The secondary button (and so its small and danger variants) takes `--button-fill`; pressed takes `--button-press`. Edge, shadow, label, busy and the one accent are unchanged. The chosen state keeps the Selected wash over the fill.
- The button-like controls take the same two tokens: icon buttons, the Stepper's − and +, the Spread pages' round chevrons. Their own files, found by searching the stylesheets for a control background of `--sheet` or `--page` on a `button`; the ticket lists them.
- Rows (`ListRow`, option rows, pick rows, destination rows), chips, fold rows and the bare ✕ (`CloseButton`) keep their own look.
- Segments and the Surprise answers are built as secondary buttons, so they take the fill with no change of their own (the sitting's note on 79-3).
- `designSystem.test.ts` gains the pairs: ink on `--button-fill` and on `--button-press`, each theme, at least 4.5:1; `--button-fill` against `--sheet` and `--dialog`'s back, each theme, a step apart (the measured ratios on page 79's table).
- 06: Colour tokens (the two tokens), Buttons (the fill), the Button row and the stepper rows of Components.

**LA2. Button groups** (la-4; mockup 79-4 G2)
- One shared part for a row of action buttons (a group): its buttons share one height (the tallest), an equal width across the row, and the icon beside the word. Anything in the row that is not a button (a count, a note) stands outside the group.
- When the buttons do not fit one row at the Standard text size, the group becomes a list, as B19 does for choices.
- The segmented choice (`ButtonRow`, joined, `aria-pressed`) is not a group and is unchanged.
- Every row of two or more action buttons on the screens of page 79 uses it: the Player tab, the players' Scene, the GM's place page, the encounter card's foot, a pop-up's foot. Other rows across the app are found by searching for adjacent secondary buttons in one container; the ticket lists them and moves each to the part (a class swap, no screen of its own).
- 06: a Button group row in Components, beside the Button row.

**LA3. The toast** (la-6; plan dec-17 rows T1, T2 and T3; mockup 79-8 T1, page 43 for what la-6 leaves standing)
- T1 as the plan writes it: 5 seconds (`TOAST_SECONDS` and `--toast-time`); the hold by a pointer, a finger or focus, going on with the time left; an error's 5 or 6 by its lines, counted once; replaced by a new toast, held or not; the three docs that still say 6 seconds.
- T2 with la-6's dress in place of dress D: the pop-up's back, a hair edge, the pop-up's shadow, `--radius-card`; ink words; the mark in a small disc at the left (the error's ✕ on a danger disc, tr-9; a warning's ▲; otherwise an ink mark, never a success colour); the words as two lines (the bold line, then a muted line saying where or to whom where the caller gives one: the built `detail`); Undo and the action as small secondary buttons (so Linen in light, Vellum in dark); the bar in the control colour. No ✕. Unchanged: at least 60 px tall (tr-11), the widths (tr-12, tr-17), the phone's band under it (tr-18), reduced motion (the bar still), the error read as "Problem" first.
- The `undoIcon` variant becomes the same small Undo button (one shape for Undo, la-4).
- T3: the garb swap's error in the ruled words (tr-20, tr-23).
- The callers of the toast are not changed except to pass a second line where one is already worded; the plan's "not changed" list stands.
- 06: the Toast row and the Toasts with Undo paragraph (5 seconds, the hold, the dress).

**LA4. Tiles** (la-5, la-7 to la-11; mockup 79-7, 79-9)
- One shared layout part for a column's tiles: a grid of four columns (two under 600 px), 12 px gaps (`--space-3`), the card corner (`--radius-card`); a tile spans one to four columns and one or two rows.
- Two looks: a static tile (the surface tint, no edge) and an outlined tile (the control's edge) for a tile that holds a button.
- A tile's parts: a small label (the tile caption's size), the figure (the figure sizes 06 already has) and an optional muted line; long words wrap inside the tile; nothing is cut.
- Lists never go in tiles: a list under tiles stays a `RowList`.
- 06: a Tile grid row in Components, with the two looks.

**LA5. The Player tab** (la-5, la-11, la-12; mockup 79-11, 79-10 phone, 79-7 P)
- The head band: the name, kindred and title, and the statuses (today's head) at the left; the notices box at the right, with "No notices" when nothing waits. The notices box leaves the right column's top.
- Below the band, two columns whose first tiles share one top line: Hit points (left) and Scores (right).
- Left column, as tiles: hit points 2×2 (the HP box's figure, − and +, its bar at the foot); Armour class and Attack stacked beside it; the weapon in hand across, an outlined tile holding its Attack; the light and the level side by side. At hand and everything after are unchanged lists.
- Right column, as tiles: Scores across; Saves across; Movement and Load side by side. Traits, Skills, Languages and the rest are unchanged.
- A die glyph before every roll shown in these tiles: the attack's d20, each save's, an ability roll's; by `DieGlyph` and the dice-in-words rules (06, Die glyph, Dice in words), never a new glyph.
- On a phone: name and statuses, Notices, then the tiles in two columns, hit points across the top (ps-2a); the rest in today's order.
- Every state: no weapon in hand (the weapon tile says so, as today's words do), no light, Down (today's Down ring and words), a character with 999 hit points and a 45-letter name.

**LA6. The players' Scene** (la-7, la-13, la-14; mockup 79-12, 79-9 A)
- `PlayersScenePage`'s columns take the tile grid. Left: the place's card across (its area, name, words, and its buttons as a group), the time and the weather side by side, the player's own light across. Right: the map tile (two rows), the caller tile (the built banner mark) and the marching tile (Rest, Saved orders as a group) side by side, then the marching order across.
- The marching order on this page: "Marching order" and "Front → Rear" on one title line; one column per rank from left to right, front first; the characters of a rank stacked in its column; each the built party circle with its lit ring (`LightSymbol`), the name and the hit points beside it; under 600 px the name and hit points go under the circle. A split party, a group in darkness and the player's own group alone keep their built words (`split`, `dark`, `ownGroup`). The GM's marching order is unchanged.
- The players' band heading leaves out the place's name: `bandHeading` is no longer given the shown place for the players' band; it reads what it reads without one (the mode and step, or the fallback).
- Before anything of the place is shown (mc-50, PL2), the built "somewhere new" card and the empty right column stand, in tiles.
- A town keeps its built cards ("Places you know", "In town"), in the left column's tiles.

**LA7. The GM's place page** (la-8; mockup 79-9 B, 79-10 C, 79-10 phone)
- Left column, as tiles: the name with Move on across; "From the book, for the GM" across; the encounter check (its switch) and the turn (the party's light) side by side; the buttons as one group (Knowledge and Rules; Start encounter on its own row, fx3-4); the pieces as today's list.
- Right column: the GM's map with its key (fx3-5) as the big tile; "Waiting for you" and the party (how many are here, who is hurt) side by side. These read what the GM's Scene already reads elsewhere (the waiting calls, the party's hit points); no new reader of the database.
- The GM's band heading (`bandHeadingNow` in `SceneTime`) leaves out the place's name in the same way (la-15).
- Every state: no map, no pieces, nobody waiting ("Nobody is waiting"), nobody hurt, a split party (the party tile counts this group).

**Docs** (each ticket for its part): 06 (Colour tokens, Buttons, Button row, Button group, Tile grid, Toast, the Player screen, the players' Scene, the place page), 05 (the toast's 5 seconds and hold), 03, 04 and `docs/testing.md` (6 → 5 seconds, plan dec-17).

## Testing Decisions

- A good test reads what a person sees (words, roles, order, measured boxes in a real browser), never how a part is built inside. Each test's purpose is written first as a plain sentence.
- **Seam A, the design-system check** (Vitest, `src/ui/designSystem.test.ts`): the two new tokens' contrast in each theme; no raw colour enters a stylesheet (the fill is only ever the token).
- **Seam B, the drawn screens** (Testing Library): the toast's 5 seconds, its hold, the error's 6, its mark and "Problem" (the plan's rows, in `src/ui/ToastHost.test.tsx`); the button group's equal widths are left to seam C, its list fallback's order here; the Player tab's head band ("No notices"), its tiles' order, a die glyph before each roll; the players' marching order's ranks as columns, front first, a rank's characters in order; the band heading without the place's name; the GM's place page's tiles in order, "Waiting for you" and the party tile. Prior art: `src/ui/ToastHost.test.tsx`, `src/app/player/PlayerP1Fixes.test.tsx`, `src/app/marchingOrder.test.tsx`, `src/app/playersScenePage.test.tsx`, `src/app/sceneBand.test.tsx`, `src/app/gmPlacePage.test.tsx`.
- **Seam C, the layout suite** (real browser, WebKit): the fill's colour read from a button in each theme; a button row's equal heights and widths; the toast's dress, mark, Undo button and band at 375 and 1180 px, light and dark (the plan's layout rows); the Player tab's two first tiles on one top line at 1180 px; the marching order's height with six characters in three ranks; every screen of page 79 at 1180 and 375 px, light and dark, with a 45-letter name and 999. Prior art: `tests/layout/toastWrap.spec.ts`, `tests/layout/player-column-edges.spec.ts`, `tests/layout/playersMarching.spec.ts`, `tests/layout/playersPage.spec.ts`, `tests/layout/gm-view-scene.spec.ts`, `tests/layout/gallery.spec.ts`.
- **The pictures.** LA1 and LA3 change every gallery and screen picture that shows a button or a toast. Each ticket redraws the pictures its change moves and lists them; each changed picture is checked by eye before it is accepted. LA1 goes first so the later tickets redraw only their own screens.
- No database seam: no command, event or stored row changes.
- No real book's words, names or numbers in any test (hard rule 2).

## Out of Scope

- The Pack tab's and the Magic tab's tiles (la-9, la-10): their own loops build them from 79-9 C and D.
- The Pack list's weight column and sorting (F-021): the Pack tab loop.
- Speed ("additional performance" in Francis's note): the speed pass.
- Any other toast's words (the owed rewrites wait on their ⚑), and the callers' toast texts.
- New colours for anything but the two button tokens; the accent button; rows, chips and the ✕.
- Pack data of any kind; any migration or command.

## Further Notes

**Seams** (agreed by Francis on 2026-12-09: "Yes, the three seams"): three existing seams, no new one: A the design-system check, B the drawn screens, C the real-browser layout suite. The toast's tests are the plan dec-17 list, re-pointed to la-6's dress.

**⚑ 1, ruled at sitting B** (la-15, 2026-12-09, "Yes, both drop it"): the GM's band drops the place's name too.

**Order.** LA1 (tokens, `buttons.css`, the button-like controls), LA2 (the group part and its sweep) and LA3 (the toast) share no file and go at once; LA2's sweep may touch a screen LA1 touches only through its stylesheet: the ticket checks before it starts. LA4 needs LA1's tokens and LA2's group. LA5, LA6 and LA7 need LA4 and share no file with each other (`PlayerScreen` and `player/`; `PlayersScenePage`, `PartyGroups`, `MarchingOrder`, `SceneTime`; `GmPlacePage`). Builds start after fixes loop 3 (it changes `GmPlacePage`, `Dialog` and the Pack rows) and the encounter steps loop (it changes `SpreadPages` and the encounter cards) are on `main`, so their pictures are redrawn once.

**Fragile.** The fill changes the look of almost every screen at once: the gallery's baselines and many layout pictures move together. The LA1 ticket lists every moved picture and checks each by eye; nothing else may move on them. Both bands' headings without the place are the one change to a shared reader (`bandHeading`).

**Tickets** (sub-issues of #878, native blocked-by, made 2026-12-09):

| Ticket | Builds | Blocked by | Frames |
|---|---|---|---|
| LA-T1 #896 | LA1, the button fill | none | 79-1 B and D, 79-2, 79-3, 79-P, 79-5, 79-6 L2 |
| LA-T2 #897 | LA2, button groups | none | 79-4 G2 |
| LA-T3 #898 | LA3, the toast | none | 79-8 T1 |
| LA-T4 #900 | LA4 tiles; LA5 head band and left column | #896, #897 | 79-7 B1 and phone, 79-11 |
| LA-T5 #901 | LA5 right column, aligned tops, die glyphs | #900 | 79-9 E, 79-11 |
| LA-T6 #902 | LA6 placement; both bands without the place (la-14, la-15) | #900 | 79-9 A, 79-12 |
| LA-T7 #899 | LA6 the marching order as ranks | #896 | 79-12 |
| LA-T8 #903 | LA7 the GM's place page | #900 | 79-9 B, 79-10 C |

Frames not built here: 79-1 Today, A, C and 79-6 L1, L3 to L5, 79-4 G1, 79-7 B2, 79-8 T0 and T2 (options not chosen); 79-7 Today (as built); 79-9 C and D (the Pack and Magic tab loops); 79-10 A, B and their phones (replaced by 79-11 and 79-12). The full list: grimoire-notes `scratch/look-of-the-app/tickets-draft.md`.

## As built

PR #1051 (tickets #896, #897 parts A and B, #898, #899, #900, #901, #902 and #1068; two rounds of review fixes: `la-review-round-1`, `la-review-round-2`). No migration. Closes #878. **Not built here:** LA7, the GM's place page (#903), a follow-up of its own; today's layout stays, with the new fill and toast.

### Departures, by ticket

| Spec line | Built as | Where |
|---|---|---|
| LA1: buttons take the fill | Also the stepper's and the damage pad's steps, the HP box's − and +, the GM row's ⋯ and a table's pin; the pressed fill for all of them is one rule | `src/ui/buttons.css:72` |
| LA1: Move on's ways | `.way-button` is not yet on the fill (#1118) | `src/ui/MoveOnParts.css:19` |
| LA1: the sp-22 edge check | Measures a button's edge against its ground only: against Vellum the dark edge is 2.7:1, which page 79's table accepts | `tests/layout/controlEdge.spec.ts` |
| LA1: the encounter card's styles | #1068: the card's rules moved to their own file, imported by every part that names them | `src/app/EncounterCard.css` |
| LA2: "every row of two or more action buttons" | 33 rows in 20 files; rows in files other loops held are owed (#1121); a row with words before it (Allow all, Presets) and rows at a list row's end are not groups | `src/ui/ButtonGroup.tsx:72` |
| LA2: icon beside the word | An icon keeps its drawn size; when words and icon do not fit their share the group is the list | `src/ui/ButtonGroup.css:27` |
| LA2: a group is two or more | One button left standing keeps its own width and may wrap | `src/ui/ButtonGroup.css:74` |
| LA2: the stacked button | Inside a group it takes the beside shape and the 8 px gap | `src/ui/ButtonGroup.css:66` |
| LA2: the list fallback "at the Standard size" | Measured at the text size in use | `src/ui/ButtonGroup.tsx:14` |
| LA2: the note | Stands after the group, never before it | `src/ui/ButtonGroup.tsx:75` |
| LA2: the scene card's −1, +1 and + Modifier | Stays outside the group (three equal shares do not fit the card); raised again with #1130 | `src/app/ReminderCard.tsx:208` |
| LA2: the players' place card's pair | At 1024 px and on a phone the pair is the list (one under the other); 79-4 G2 and 79-12 draw a row | `src/app/PlayersPlaceCard.tsx:162` |
| LA3: the toast's mark by kind | One ink tick for every ordinary toast (callers pass no kind); the error's ✕ disc and the warning's sign as drawn | `src/ui/parts.css:895` |
| LA3: Undo's label | The app's small secondary button (heading face), not the body face 79-8 draws; `undoIcon` is gone | `src/ui/parts.tsx:1193` |
| LA3: the phone's band under the toast | Drawn by the tab bar, rising behind the toast (the bar is taller than its room) | `src/ui/parts.css:869` |
| LA3: the mark's disc | 24 px (la-6's frame), not the 20 px tr-9 says | `src/ui/parts.css:895` |
| LA3: the hold's tests | W4: a release is awaited, since React draws `pointerout` a task later than `pointerup` | `tests/layout/toastDress.spec.ts` |
| LA4: the Player tab's tiles | The light tile is static though it holds buttons; only the weapon is outlined; the head keeps today's content | `src/app/player/PlayerTiles.tsx:11` |
| LA4: At hand | Leaves out the lit light and the weapon; with nothing else, no At hand; the Pack tab's view takes an optional `apart` | `src/app/PackScreen.tsx:181` |
| LA4: hit points − and + | Stand under the figure when the tile is narrow (1180 px, rail open); ruled at sitting C to stand beside it (below) | `src/ui/HpBox.css:54` |
| LA5: "the weapon tile says so" | `main` has no such words: with no weapon in hand there is no weapon tile and no words | `src/app/player/PlayerTiles.tsx:14` |
| LA5: the right column | The sheet's own sections take the tile look by CSS (the hosted sheet draws them); the load's tile is headed by the pack's burden word, else "Encumbrance"; the die glyph stands before the roll's words | `src/app/player/PlayerTiles.tsx:28` |
| LA5: the GM's flag (review round 2) | On a landscape tablet the flag is the band's first row, across both columns | `src/app/player/PlayerTiles.css:14` |
| LA6: the facts as tiles | The page claims the band's facts: time (with Rest and the Encounter check as its lines) and weather side by side, then the light; on that page the band shows no Facts row | `src/app/PlayersScenePage.tsx:121` |
| LA6: static tiles | On the Scene's tinted panel a static tile takes the sheet's ground and a hairline edge | `src/app/PlayersScenePage.css:42` |
| LA6: the caller and Marching tiles | Outlined (each holds only buttons); the place card keeps its words after its buttons | `src/app/PlayersScenePage.tsx:57` |
| LA6: the band's heading | Never names the place, on the players' band and the GM's; toasts and the sheets' over-lines keep it | `src/app/SceneTime.tsx:2098` |
| LA6: the marching order | `SortableList` has an opt-in `across` variant; the ranks wrap on a phone; each name reads at 16 px beside the circle; the ⓘ line reads "Front to rear, from left to right." | `src/ui/SortableList.tsx:37`, `src/app/MarchingOrder.tsx:486` |
| LA6: the across look (review round 1) | Stacked circles 8 px apart; a status reads from the start beside the circle, centred under it below 600 px | `src/app/MarchingOrder.css:248` |
| Review round 2: the no-encounters test | Reads the built line (`.players-facts__line`); the app holds every point | `src/app/PlayersScenePage.tsx:147` |

### Sitting C (11 Dec 2026)

Francis saw the built screens beside the approved frames, from Chromium.

| Answer | Where it stands |
|---|---|
| Approved: the button group (79-4 G2), the notices (79-8 T1), the encounter pop-up (79-1 B) | Built as above |
| The find card stays first in the right column, under the band (#900 ⚑ 1; 10:27 UTC, "Approved" 10:54) | Built |
| Hit points − and + on the figure's row; the icon at the left of the word on Attack and Refill | Ruled; built in a later pull request of its own, by his choice |
| The column of tab icons collapses fully | Ticket #1127 (drawing first) |
| The marching order is circles only, a tap opens the character's details | Ticket #1128 |
| The weather as a large icon, in a dungeon too | Ticket #1129 |
| The icon at the left of the word across the app (the scene card's −1, +1, + Modifier row rides with it) | Ticket #1130 |
| Keep lit goes for everyone | Ticket #1132 (a migration) |
| The place card's pair: "Knowledge" always shown and so named, "Area Rules"; Saved orders gone from the players' Scene; the Activities tile | The scene loop (sl-11) |
| The Load tile's new bar | The Pack tab loop (pt-51) |
| #1133 | Not described in the pull request text: not recorded here |

His word for the merge: "Merge when green, changes follow" (decision card, 20:15 UTC).

**Owed.** #1118 (Move on's ways take the fill), #1119 (code and CSS nothing reads), #1121 (button groups for the rows other loops held), #1122 (the Scene's loading jump; a landing mark for a lifted rank), #1123 (the second review's four nits), #903 (the GM's place page, first, high priority).

Decisions: `docs/09-decisions-log.md`, 2026-12-11, tags `[ui]`, `[testing]` (la-1 to la-15's builds, LA-T1 to LA-T7).
