---
status: pending
milestone: December first play (loop 5b: the town, the rest, through the build loop; and the rows that joined it on 28 and 29 November)
absorbed-into: — (nothing yet: prepared for sitting A; the spec `docs/specs/<name>.md` comes from `/to-spec` after it)
supersedes: none. `loop5-town-2026-11-28.md` stands (l5-1 to l5-6); its technical note on #179 ("the pack checker is what is wrong") is corrected below, not rewritten there
---

# Loop 5b, sitting A: the town, the rest (prepared 2026-11-29; rulings pending)

Loop 5's sitting A split the town in two (l5-1). Loop 5a, asking and buying (TC13), is merged (#226). Loop 4 (the Scene's and the Pack's rows; #219, #258) is merged too, so the players' Scene has its final top and l5-2's page can be drawn. This file is the designer's preparation for loop 5b's sitting A, which Francis holds with the driver, one question at a time. **Nothing below is ruled yet.** Each ⚑ carries options and the designer's lean; the lean is not a ruling.

Read on `origin/main` at d9ec99a (29 Nov). The examples are invented.

## The rows of 5b

Sizes are the plan's (`docs/plans/dec-16-town-carry.md`), in builder turns low / likely / high. "Frame current?" is read against what loop 3, loop 4 and loop 5a built since 28 November.

| Row | What | Approved frame | Size | Frame current? |
|---|---|---|---|---|
| TC1 | The town on the GM's place page: the card, the facts with "Overview", "About the town" folded, "Tables", the watch's box | TW1, TW1b (ap-8, 2026-11-14); page 23 LA1 (2026-11-18) wins where they differ | 2.5 / 4 / 6 | **In part.** See "Frames that no longer fit", 1 and 2 |
| TC2 | Places in town and Things to do | TW1b (ap-8), TW12 (ap-12), TW1d (ap-21) | 2 / 3 / 4.5 | Yes. The number takes its stop, "1. The Lantern Chapel" (p2p-3, tsn-2), as the plan already says |
| TC3 | A place opened: the wide sheet | TW2, TW2 at 375, TW3 (ap-8) | 2 / 3 / 4.5 | Yes |
| TC4 | The keeper's box, the pack's own order | TW2, TW3 (ap-8); ap-15; ap-22 | 1 / 1.5 / 2.5 | In part, as on 28 Nov: no "Carries" line and no send until TC15 (l5-3). Nothing new since |
| TC5 | The eyes on a place's sheet | TW2, TW2 at 375 (ap-8) | 2 / 3 / 5 | Yes. The crossed eye says "Only you see this." (l4-2), not TW2's "Only for you: never sent" |
| TC14 | A place as a player sees it; "Places you know" | TW5, TW5 at 375, TW5b (ap-8) | 2.5 / 4 / 6 | **No: replaced by page 54**, drawn for this sitting (l5-2). See "Frames that no longer fit", 3 to 7 |
| TC8 | A picture that fails to load | Page 52, approved 2026-11-28 (l5-4, l5-5) | 0.5 / 1 / 1.5 | Yes. Its finding 1, the map's line, is already built (#225, approved as built: tac-4) |
| TC10 | The GM's stock as the book's table | TW8j (B), TW8k (B), TW8, TW3 (ap-13) | 2.5 / 4 / 6 | Yes. TW8j already draws a thing whose availability is words: an empty cell and "?" (its caption, "a note in words is not on the row either"), which is what C6 makes the database say |

**In all, as ruled on 28 Nov:** 15 / 23.5 / 36 builder turns, before review rounds.

## Frames that no longer fit, and why

| # | Frame | What no longer fits | Why | What this file does with it |
|---|---|---|---|---|
| 1 | TW1 (TC1) | The town's facts, "About the town" and the watch's box drawn on the card | They are already in the built Knowledge sheet (the place page's own note: "they are in Knowledge"; `placeFacts.ts` reads the facts, the sections and the watch). Since loop 4 each Knowledge section carries its own eye (sf-13, built #206). TW1's "About the town" would be a second home for the same words, with no eyes (the plan's departure; eyes there are TC22, after 5 December) | ⚑ B2 |
| 2 | TW1 (TC1) | The band has no fold mark | Loop 4 built the chevron on the band (sf-18) | None: the built band stands; it is not TC1's |
| 3 | TW5 (TC14) | "Knowledge" as one button, and the rule's button, at the card's head | Loop 4 built "What everyone knows" and "Rules" as a pair under the name (sf-10, #209) | Page 54 draws the pair |
| 4 | TW5 (TC14) | "1 The Lantern Chapel", no stop | p2p-3 and tsn-2: "1. The Lantern Chapel" | Page 54 draws the stop |
| 5 | TW5 (TC14) | "In town" as three tiles, with no "Where you stay" | Built today: a stay line and four plain buttons, "Where you stay" among them (`TownActions.tsx`). The tiles are the rest of W16, not TC14 | ⚑ B4 |
| 6 | TW5b (TC14) | The keeper's box, with the lines revealed, on a player's sheet | The eyes on a keeper's lines are TC6, after 5 December (2026-11-25, ⚑ 6; l5-3). Until then a player is sent no person (TC4's and TC14's tests) | Page 54 draws the sheet without it; approving the page takes it |
| 7 | TW5, TW5 at 375 (TC14) | No fold mark on the players' top; the town's line under its name | Loop 4 built the fold (sf-11); the built players' card shows the shown description under the pair, and no line under the name | Page 54 draws both as built |

Checked and still fitting: TW1b, TW12, TW1d, TW2, TW2 at 375, TW3, TW8, TW8j, TW8k, page 52; for the joined rows TW8g, TW4a, TW4c (with the stop, tsn-2) and page 42's frames.

## The new page

`design/mockups/december/54-the-players-town-and-a-place.html` (frames 54-1 to 54-6; pictures `december/png/54-*`, light and dark). **To approve: Francis has not seen it.** Page 53 was taken by the player feedback page, so l5-2's "page 53" is page 54.

| Frame | Shows |
|---|---|
| 54-1 | The players' Scene in a town, whole, on a tablet: the built top with the fold, the town's card with the pair, "Places you know" in the card (A) |
| 54-2 | The other answer, B: "Places you know" as a card at the right, under the map |
| 54-3, 54-3b | A place as a player sees it, the wide sheet: with a picture (two columns), without (one column) |
| 54-4 | At 375 px: unfolded, folded, a place opened, long names and a closed place |
| 54-5 | The list's states: nothing shown yet, one place, loading, twelve places, a failed read |
| 54-6 | The sheet's states at 375 px: a picture only, everything hidden again, opening, a failed read, a long name |

The `impeccable critique` is on the page: **31 of 40**, seven findings. The designer's lean: pick 1 (a closed place's sheet says "Closed today.") and 2 (drop the bare count beside "Places you know"). Findings 3 to 7: none to act on now.

## The rows that join 5b

| Row | From | Approved frame | Ruled | Open | Size (the designer's guess, not the plan's) |
|---|---|---|---|---|---|
| The map numbers | Loop 5a's sitting C, C9; `town-shop-numbers-2026-11-29.md`; intent `docs/intents/2026-11-29-town-shop-numbers.md` | TW8g (ap-14), TW4a (ap-8), TW4c (ap-12) of page 19; the words carry the stop (tsn-2). The pack checker and the read: none: data and logic only | tsn-1 to tsn-6: one home for the number (the place's `packKey`); "At 3. The Reed Market."; the plain name where there is none; no editor in the app; one error and two notes in `pack:check`; a player reads the number of a shown place. The player's Ask for… offers a pack's shops (recorded as a build gap) | Nothing for Francis. For the driver: one ticket or two. For the spec: see "Technical", 1 and 2 | 1.5 / 2.5 / 4 |
| C6: availability in plain words counts as "?" | Loop 5a's sitting C (tac-6, tac-12); 09, 2026-11-29 | none: data and logic only (TW8j already draws the cell empty with "?") | tac-6: the ask waits for the GM, not w12-2's "in". tac-12: built in 5b with the map-number migration, one database push | Nothing for Francis. The migration replaces one function (`private.stock_default`); it drops, renames and deletes nothing | 0.5 / 1 / 1.5 |
| The save notes: rows 6 and 7 of `docs/plans/dec-15-save-bonus.md` | Francis's test of 29 Nov ("a save's own description"; `player-feedback-2026-11-29.md`, Not ruled here) | Page 42, approved 2026-11-25: 42-29 and 42-28's third picture (the ⓘ's place), 42-19's fourth drawing (the pop-up), 42-26, 42-25, 42-19, 42-20 (the sheet) | Everything: 09, 2026-11-25 (the plan's twelve rulings). Row 6: the general rule said once, behind an ⓘ at the end of the Saves roll line. Row 7: a save's sheet opens with that save's own line in the pack's words, then its working | **⚑ B6.** Only rows 1 and 2 are on `main` (#98). Rows 3, 4 and 5 (the tile, its guards, the heading's line) are not built, and the plan says rows 3 to 7 reach `main` together, in order. Row 7 whole cannot come before row 3: its working rows would show a number the tile does not | Rows 6 and 7 as written: 3 / 4.5 / 7, and they need rows 3 to 5 first (3.7 / 5 / 8.5 more) |
| #179: hiding one field of an item | Issue #179; G-70 (ruled A, 2026-11-02) | none: data and logic only | G-70: `gmOnly` may name one field, `"fields.<label>"`, and the importer honours it. Francis, 28 Nov (on the issue): decide the fix at this sitting; no work before 5 December | **⚑ B7.** See the correction below | 0 before 5 December |

**A correction to `loop5-town-2026-11-28.md`'s technical note on #179.** That note said 07 and the app agree and the checker is wrong. They do not agree: the database hides only an entry's top-level keys (`private.hidden_keys`), so `"fields.<label>"` hides nothing on a plain item; the K22 path (`private.hidden_labels`) runs only for a masked item (cursed, a negative bonus, unidentified). The checker's "nothing is hidden" is true. G-70 was ruled and never built for plain items. Nothing leaks today: the private pack hides the whole `fields` block. (Found by Home One, twice; written on the issue, 28 Nov.)

## The ⚑ for sitting A, in the order to ask

One at a time. Each is one question.

### ⚑ B1. If time runs short, what goes first?

- 5b was 23.5 likely turns. With the new rows it is about 29.5 (see "The size check").
- Five days are left. The town's own rows must be built one after another.
- l5-1 cuts TC8 first, then TC4. Neither is on that chain, so cutting them frees a seat, not a day.
- **A:** the new rows go first: the save notes, then TC8, then TC4. Never TC5, TC10, or the map numbers with C6 (they are one database push). A cut reaching TC14 comes back to you.
- **B:** l5-1 as it stands (TC8, then TC4). The new rows are never cut.
- **C:** the new rows wait until after 5 December now. 5b stays as ruled.
- **Lean: A.** The save notes are the only joined row with nothing depending on them.

### ⚑ B2. In a town, what goes on the GM's card?

- TW1 draws the town's facts, "About the town" and the watch's box on the card.
- All three are already in Knowledge, one tap away, as built. Since loop 4 each section there has its own eye.
- **A:** both, as TW1 drew it. "About the town" on the card has no eyes until after 5 December.
- **B:** for 5 December, Knowledge as built. The card adds only what Knowledge lacks: "Overview" (Safe or Hostile, the cost of living) and the Tables. The rest of TW1 after 5 December.
- **Lean: B.** It takes about one and a half turns off the chain (a guess) and nothing off the table. Caveat: read from the code and the gallery, not from a running town.

### ⚑ B3. Where does "Places you know" stand for a player in town? (page 54: 54-1, 54-2)

- **A:** in the town's card, at the left, as TW5 drew it.
- **B:** a card at the right, where the built Scene keeps an Area's other places.
- **Lean: A.** It is what the party does next. On a phone it comes before "In town". TW5 is the approved frame. No difference in build time.

### ⚑ B4. "In town" for a player: as built, or TW5's tiles? (54-1)

- Built today: a line saying where the character stays, and four plain buttons ("Ask for…", "Sell…", "Where you stay", "Things to do").
- TW5 drew three tiles and no lodging.
- **A:** as built, for 5 December. The tiles after.
- **B:** the tiles now: about one more turn, and "Where you stay" leaves a screen that has it today.
- **Lean: A.**

### ⚑ B5. Approve page 54 as TC14's frame?

- Approve; approve with findings, by number; or redraw.
- **Lean: approve with findings 1 and 2.**
- Approving also takes: the sheet with no keeper's box until TC6 (already ruled); "Your GM hasn't shown any places here yet."; eight rows before "Show all" on a phone too; Try again on a sheet that failed to open.

### ⚑ B6. The save notes: how much joins 5b?

- You asked for each save's own description on its sheet.
- The approved plan builds that last, after the tile's counted number (rows 3 to 5), which is not built.
- **A:** a slice that needs none of that: the save's own line at the top of its sheet, and the general rule said once behind the ⓘ (row 6). The counted numbers and "Only at times" stay for after 5 December. About 1.5 / 2.5 / 4 turns.
- **B:** the save's own line alone. The general rule stays on every save's sheet, under it. About 0.5 / 1 / 1.5.
- **C:** all of rows 3 to 7 now: about 6.7 / 9.5 / 15.5. It does not fit before 5 December.
- **D:** nothing before 5 December.
- **Lean: A.** B makes each sheet longer: the save's line, then the same general rule on all five. A departs from the plan's order (rows 3 to 7 together), so it needs your yes.

### ⚑ B7. #179: hiding one field of an item

- The pack format says a pack may hide one field of an item. The app hides only the whole block. Nothing leaks today.
- **A:** build it after 5 December, as its own row with a database change (hidden data, so tested as a player). Now, 07 says plainly "not built yet: hide the whole block", and the checker's message says the same.
- **B:** build it in 5b: about 1.5 to 2.5 turns and a third migration, against "no work before 5 December".
- **C:** drop it: 07 says the whole block only, and G-70 is closed.
- **Lean: A.** G-70 was ruled on 2 November and its reason stands (a book's catalogue shown, its hiding place kept).

## The size check

| | Low | Likely | High |
|---|---|---|---|
| 5b as ruled on 28 Nov (TC1 to TC5, TC14, TC8, TC10) | 15 | 23.5 | 36 |
| The map numbers | 1.5 | 2.5 | 4 |
| C6 | 0.5 | 1 | 1.5 |
| The save notes, slice A (⚑ B6) | 1.5 | 2.5 | 4 |
| #179 (⚑ B7, lean A) | 0 | 0 | 0 |
| **5b with the new rows** | **18.5** | **29.5** | **45.5** |
| With the lean on ⚑ B2 (TC1 lighter, a guess) | 17.5 | 28 | 43.5 |

Builder turns, before review rounds. The plan's sizes are a designer's guess of 25 Nov; the joined rows' sizes are this file's guess.

- **Against 5 December:** five days (30 Nov to 4 Dec). Inside them: sitting A, the spec, the tickets and sitting B; the build; one review and its fixes; sitting C; two migrations Francis pushes to the main database.
- **The chain sets the calendar, not the seats.** TC1, TC2, TC3, TC5 and TC14 share files and run one after another: 11 / 17 / 26 turns in a row. TC4, TC10, TC8, the map numbers, C6 and the save notes can run beside it.
- **It fits at "likely" with nothing slipping; it does not fit at "high".**
- **l5-1's cuts** (TC8 first, then TC4; never TC5, TC10, TC13; TC14 back to Francis) save 2.5 likely turns and no day, since neither is on the chain. ⚑ B1 and ⚑ B2 are the two questions that buy time.
- **Not measured:** how long a builder turn takes on the clock. Loop 4 and loop 5a were built in about a day on 28 Nov, with rows that ran side by side; 5b's cannot.

## Challenged while preparing

| The first reading | The challenge | What changed |
|---|---|---|
| "Rows 6 and 7 of the save plan join 5b" | Rows 3 to 5 are not on `main`, and the plan forbids 6 and 7 before them | ⚑ B6, with a slice that stands alone |
| "#179 is a checker fix, scripts only" (28 Nov) | The app hides whole blocks only; the checker is right | ⚑ B7 and the correction above |
| "Cut TC8, then TC4, and the date holds" | Neither is on the chain | ⚑ B1 and ⚑ B2 |
| "TC14 reads what is already sent" | The players' town list sends no map number today (tsn's finding) | "Technical", 1: the map-number read comes before TC14's screen |
| "Page 54 is TW5 on the new Scene" | TW5b's keeper is not for 5 December; "In town" was built differently; the town's map for players is TC19 | Page 54 says each; ⚑ B4 |

## To check, not to ask

- Whether TC12's migration is on the main database (carried from 28 Nov): the driver confirms.
- The two migrations of 5b (the players' town list with the map number; `private.stock_default`) add or replace functions only. The driver says each in plain words when it asks Francis to push; one push (tac-12).
- TW1b's "Encounters" line is TC16, after 5 December; until then the "Safety and encounters" fact stays (the plan).
- In a town "Depart" carries the screen's one accent and Move on is plain (TW1's note; built in the band). TC1's test "one accent" holds it.
- sf-6b's detail rows are not drawn on a place in town's sheet (TW2): none are built there.
- The town's map for players is TC19, after 5 December. Page 54 draws it only to show its place.
- Page 54's finding 4 ("The Lantern Chapel (Chapel)") is the GM's sheet's heading too (TC3): one answer for both, after 5 December.
- A place made by hand has no number (tsn-4): a known gap, no ⚑.
- dec-3's ⚑ 2 (a player and the log line of a thing coming in) stays open; not for the night.

## Technical, for the spec (not Francis's)

1. **TC14 needs the map-number read.** `scene_town` sends no map number today; "Places you know" draws one (tn-2, tsn-6). The map numbers' migration lands before TC14's screen.
2. **Ask for… and a pack's shop.** A pack's shop answers at once only from the GM's stored answers (TC12's `stock_answer_for`: `place:` reads no default), so C6 changes a setting's shop only. The items offered stay the setting's list, as TW4c draws.
3. **C6 is two places kept in step:** `stockDefault` (`src/modules/requests/shopStock.ts`) and `private.stock_default`; `supabase/tests/dec-3-w12-shop-stock.test.ts` compares them.
4. **The chain:** TC1 and TC2 (`GmPlacePage.tsx`, `PartyGroups.tsx`, `town.ts`), then TC3 to TC5 (`TownPlaceSheet.tsx`, `TownPlaces.tsx`, `Dialog.css`), then TC14 (`PlayersTown.tsx`, with `TownScreen.tsx` and `PartyGroups.tsx`); TC10 after TC3. The harness and `fakeDb.ts` are shared by every ticket.
5. **A player in town leaves the old one column:** `showsPlayersPage` returns false in a town today; TC14 moves the town onto the players' page.
6. **A pop-up opened from the wide sheet keeps its own form** (`SheetScope.Provider value={false}`, and a layout check): the root rule file's line, flagged twice.
7. **The save slice (⚑ B6, A)** touches `RuleHeading.tsx`, `FigureSheets.tsx`, `CharacterSheet.tsx` and `BreakdownSheet.tsx`, none of them the town's: it runs beside the chain. Its own line reads `saveCategories[].notes`, which no screen reads today.
8. Every carried screen is a port by hand, never a merge (the plan's "How it is built").

## Not checked

- No built screen was run. "As built" is read from the code on `main`, the gallery's pictures and the approved frames.
- Whether the players' top in a town is built as TW5 draws it (three tiles, the sun-and-moon tile).
- No private pack was read: how many shops sit at a numbered place, and how many things give availability in words, are the Pack Creator's to say.
- The joined rows' sizes, and the turn ⚑ B2 saves, are guesses.
- The critique is the condensed port: no detector or script ran.

Docs to update after sitting A: this file (the rulings, his words, the page's approval; `status` stays `pending` until the spec absorbs it); `09` (one line a ruling); `10` (nothing there waits on these); the mockup index (page 54's rows: approved, with the findings picked); `07` (#179, if ⚑ B7 is A or C); `11` (G-70's row, the same); the plan `dec-15-save-bonus.md` is not edited (a ruling on ⚑ B6 goes in `09` and the spec); then the spec from `/to-spec`. 05 and 06 with the spec.

09 lines: none yet. Nothing here is ruled.
