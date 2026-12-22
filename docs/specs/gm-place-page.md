---
status: built, merged to `main` 2026-12-20 as 37c4d22a (PR #1405; tickets #1385 to #1389, #1410, #1414, #1416, #1451). Departures: see "Built, with departures" at the foot. Written 2026-12-18 from the `/to-spec` step (Francis typed it after page 93's approval, 18 Dec 03:51 UTC). No interview: everything below was ruled at the design sitting, answered by Francis at this step (gpp-1 to gpp-6, Further Notes), or is Claude's technical decision (marked "technical").
loop: the GM place page set (page 93; F-081, F-062, F-051, F-046, F-027, F-052), one spec
parent: #1384
rulings: `pp93-1` and `pp93-2` in `docs/09-new/claude-place-page-set-1797559449.md`; this step's answers gpp-1 to gpp-6 in the same file. Read with them: F-027's ruling of 16 Dec (the GM needs only the "No light" warning; feedback log), la-13 (the ranks across), mc-76 (the caller's banner), hr10-1 (no dead button).
mockups: december/93-gm-place-page-feedback-sitting-a.html, round 2. Approved by Francis 2026-12-18 (02:17 to 03:43 UTC): 93-18C (the band), 93-21 (the Light tile and its pop-up), 93-22 (the whole page), 93-23 (the marching order as columns), 93-16 (book mode, as drawn). Phones 93-P8 and 93-P9 approved by Claude 2026-12-18. Round 1's options (93-15, 93-17, 93-18A/B, 93-19, 93-P7) are history only.
order: builds start after this spec is on `main`, after the notices loop's place-page tickets (#1362 and the #1297 rows that touch the GM place page) and after #1379 (saved orders leave the app) are merged: they change the same files.
migrations: none
tickets: GP1 #1385, GP2 #1386, GP3 #1387, GP4 #1388, GP5 #1389; added in the build: #1410, #1414, #1416 (GP6, sitting C's changes), #1451 (GP6b)
---

# Spec: the GM place page set (page 93)

The GM's place page drops the parts that repeat what shows elsewhere, and the place rows start higher on the screen. The band is one row. The session line and the date go to the Menu bar. The book's text is one button beside Move on. The Caller and a new wordless Light tile head the right column. The marching order reads front to rear as columns. Every example is invented ("Wren of the Lantern Wardens", "1. The jetty", "14 Thawmonth").

## Problem Statement

At the table on 14 to 17 Dec (F-027, F-046, F-051, F-062, F-081) the GM's place page put the place's own rows low on the screen. The band held a session line, a title, a date line, a row of fact tiles and a step strip: much of it repeated what shows elsewhere, and it left dead space. The card's top held the "From the book, for the GM" fold, a Checks here tile and a turn tile, which repeat the Rules pop-up and the band's title. The Caller sat inside the marching order card, the Party tile said little, and the GM had no single place that said whether the party has light. The marching order read top to bottom with numbers, while the players' card reads front to rear across.

## Solution

**The band and the Menu bar** (pp93-1; 93-18C, 93-22; F-046, F-027). The GM's session band is one row: the turn title (for example "Dungeon, turn 1") at the left, and its buttons at the right (Encounter, Next turn, the ⋯ menu). During an expedition the fact tiles (Weather, Light, Rest, Encounter check) and the step strip leave the band, and the fold chevron goes with them, because it has nothing left to fold (gpp-5). The session line ("Session 1. The Drowned Harbour.", its "Session 1." still the link to the number) moves to the Menu bar's left, after the Notices button. The date moves to the Menu bar's right, before "!" and ✉: "Day 1 · 14 Thawmonth", with the season icon, and the daylight left ("2 hours of light left.") or the town's part of the day where they apply now (gpp-3). While the date is unset, the date in the Menu bar is the tap that sets it, as the band's date line is now. "No light" does not show in the Menu bar: the Light tile carries it. In town and in downtime the Weather and Part of the day tiles stay under the band, with the tap that moves the part of the day on (gpp-4). On a phone the session line and the date form one small line at the top of the band (93-P8).

**The place card** (pp93-1; 93-22, 93-16; F-081, F-062). The Checks here tile and the turn tile leave the card (the encounter check's switch is in the Rules pop-up; the turn is in the band's title). In a dungeon the encounter check tile also goes, but the dungeon's turn tile stays, with its distance per turn and the Familiar ground switch (gpp-2). The "From the book, for the GM" fold becomes one book button with the scroll icon, the same height as Move on, at its left. A tap shows the place's book text in place of the place rows only; Knowledge, Rules, Start encounter and Notes stay. A second tap brings the rows back. The pressed button has the Selected look. The place's rule icon beside it goes. The foot row with "+ Piece", "+ Picture" and "Hide all" goes (gpp-1). Knowledge, Rules and Start encounter stand in one row of equal widths at the card's foot, above Notes. Move on keeps its accent while an encounter waits. On a phone the book button sits in the foot beside Move on.

**The Caller tile** (pp93-1; 93-22; F-051). The right column opens with the Caller tile at the left: the banner icon centred, "Caller" under it, then the caller's name. A tap opens the party's circles to change the caller, as the banner does now. The caller leaves the marching order card. The Party tile goes.

**The Light tile** (pp93-1; 93-21, 93-21b, 93-22b). Beside the Caller, the Light tile has no words: a flame centred in a ring. While anyone in the page's party group carries a lit light, it glows amber (`--light-glow`). While no one does, it shows darkness in the band's no-light colours (`--info`, `--info-1`, `--info-2`) with an outline flame. Its spoken name says the state ("Light: the party has 3 lit lights. Show them"; "Light: no light in the party. Show why"). A tap opens a centred pop-up titled "Lights in the party" (or "No light in the party") that lists each light in the group: its name, its carrier, and the turns left in the Pack tab's small ring ("Wren · 22 turns left"), "▲ Last turn" on its last turn, or out or burnt out. On a phone the Caller and Light tiles each take the full width.

**The marching order** (pp93-2; 93-23, 93-P9). The GM's card on the place page reads as the players' card does: "Front → Rear" on the title line, each rank a column with the front at the left, no numbers, and the characters side by side stacked in one column. The column fill is fainter (the rank fill at 40%, its edge at half strength), on the GM's card and the players' card alike (gpp-6). The Saved orders button is gone: saved orders leave the whole app in #1379 (FB-9), not in this spec.

## User Stories

**The band and the Menu bar**
1. As a GM, I want the band to be one row with the turn title and its buttons, so that the place starts higher on the screen.
2. As a GM, I want no fact tiles and no step strip during an expedition, so that I don't read what shows elsewhere.
3. As a GM, I want no fold chevron when nothing folds, so that no button does nothing.
4. As a GM, I want the session line at the Menu bar's left, so that I still see which session this is.
5. As a GM, I want "Session 1." in the Menu bar to stay the link to the session's number, so that I can still change it.
6. As a GM, I want "Day 1 · <date>" at the Menu bar's right, so that the date is always in view.
7. As a GM, I want the season icon beside the date, so that the season shows at a glance.
8. As a GM, I want the daylight left beside the date outside a dungeon, so that I know how long the day lasts.
9. As a GM in town, I want the part of the day beside the date, so that I see it without a tile.
10. As a GM, I want the date in the Menu bar to set the date while it is unset, so that I can set it where I see it.
11. As a GM, I want no "No light" in the Menu bar, so that the warning shows in one place only.
12. As a GM in town or downtime, I want the Weather and Part of the day tiles to stay, so that I can still move the part of the day on.
13. As a GM on a phone, I want the session and the date as one small line at the top of the band, so that they fit at 375 px.
14. As a player, I want my Scene's band unchanged, so that nothing I use moves.

**The place card**
15. As a GM, I want no Checks here tile, so that I read the encounter check in Rules only.
16. As a GM, I want no turn tile outside a dungeon, so that the turn shows once, in the band.
17. As a GM in a dungeon, I want the turn tile with its distance and Familiar ground switch to stay, so that I can still mark a familiar turn.
18. As a GM in a dungeon, I want the encounter check tile gone, so that the check shows in Rules only.
19. As a GM, I want one book button with the scroll icon beside Move on, so that the book's text is one tap away.
20. As a GM, I want the book's text to replace only the place rows, so that Knowledge, Rules, Start encounter and Notes stay in reach.
21. As a GM, I want a second tap on the book button to bring the rows back, so that I can switch fast.
22. As a GM, I want the pressed book button in the Selected look, so that I can see that book mode is on.
23. As a GM on a phone, I want the book button in the foot beside Move on, so that both are under my thumb.
24. As a GM, I want no rule icon beside the book button, so that I don't confuse two icons.
25. As a GM, I want no "+ Piece", "+ Picture" or "Hide all" row, so that the card ends with its buttons and Notes.
26. As a GM, I want Knowledge, Rules and Start encounter in one row of equal widths at the card's foot, so that they read as one group.
27. As a GM, I want Move on to keep its accent while an encounter waits, so that the page's main step stays clear.
28. As a GM at a place with no book text, I want no book button, so that I never press a button that shows nothing.

**The Caller and Light tiles**
29. As a GM, I want the Caller tile at the right column's top left, so that I see who speaks for the party.
30. As a GM, I want a tap on the Caller tile to change the caller as the banner does, so that nothing new is to learn.
31. As a GM with no caller set, I want the Caller tile to say so, so that I know to pick one.
32. As a GM with a long caller name, I want the name to wrap inside the tile, so that it is never cut.
33. As a GM, I want the Light tile beside the Caller, so that I see at a glance whether the party has light.
34. As a GM, I want the Light tile to glow amber when anyone carries a lit light, so that "lit" needs no words.
35. As a GM, I want the Light tile in the no-light colours with an outline flame when no one carries a lit light, so that darkness stands out.
36. As a GM, I want a tap on the Light tile to list each light with its carrier and turns left, so that I see which light runs out first.
37. As a GM, I want "▲ Last turn" on a light's last turn, so that I can warn its carrier.
38. As a GM, I want a burnt-out or put-out light marked so in the list, so that I know why the party is dark.
39. As a GM with no light in the party, I want the pop-up titled "No light in the party", so that the state is said in words.
40. As a GM with a split party, I want the Light tile to show only this page's group, so that each group's light is its own.
41. As a GM using a screen reader, I want the Light tile's spoken name to say its state, so that I hear it without the glow.
42. As a GM on a phone, I want the Caller and Light tiles each the full width, so that they keep 44 px targets.
43. As a GM, I want no Party tile, so that the column holds only what I use.

**The marching order**
44. As a GM, I want "Front → Rear" on the marching order's title line, so that I read the order's way.
45. As a GM, I want each rank as a column with the front at the left, so that the order reads as the party walks.
46. As a GM, I want no rank numbers, so that the position alone carries the order.
47. As a GM, I want characters side by side stacked in one column, so that a rank stays one column.
48. As a GM and a player, I want the column fill faint, so that the circles stand out.
49. As a GM, I want to hold a rank and move it sideways, as the players do, so that one gesture works on both cards.
50. As a GM with six ranks on a phone, I want the columns to fit at 375 px, so that nothing scrolls sideways.

## Implementation Decisions

**The band** (SceneTime's GM band and the SceneBand part)
- The GM's band during an expedition draws the heading, `actions` and `menu` only: no FactsRow, no ProcedureStrip, no fold. The players' band is unchanged (technical: both use SceneBand; the GM's call passes none of these parts).
- In town and downtime the GM's band keeps its FactsRow (gpp-4) and has no fold, as now.
- The session line, its number link, and the date line leave the GM's SceneBand call. SceneTime hands them to the Menu bar through the same path that already carries the Scene's top actions to GmCampaign's TopRow (`onTopActions`; technical: extend what it carries, no new context).
- Readers of the moved words (each prints them now and must print them in the new place or stop): the GM band's `over`/`overLink` (the session line, `sessionLineParts`), the band's DateLine (`dateWords`, `seasonIconOf`, `lightLeftWords`, `partOfDayWords`), the Set the date sheet's trigger (`onSet`), and the weather sheet's `over` (it reads the date words; unchanged). The players' band keeps its own call of `sessionLine` and the date line.
- The fold's remembered state (`useSceneTopOpen('gm')`) has no reader once the GM's fold goes; the GM's call stops reading it. The players' keeps theirs.
- The urgent "!" keeps the light warning (notices-for-the-gm, ⚑ 4); this spec changes nothing there.

**The Menu bar** (TopRow in GmCampaign)
- Left, after Notices: the session line in small capitals, "Session N." the link as now. Right, before "!" and ✉: the season icon, "Day N · <date>", and the light words where the date line has them now. While the date is unset, the date is one button that opens Set the date. Only on the Scene section; other sections draw the bar as now.
- On a phone the bar has no room: the session and the date are one small line at the top of the band, in that order with " · " between, the date's tap kept.

**The place card** (GmPlacePage)
- Goes: the Checks here part (`checksPart` and its tile), the turn tile (`placeTurn`), the card's tiles grid when nothing is left in it, the book-text fold tile (`BookTextFold` in the card), `PlaceRuleButtons` beside the head (and in the phone's bar), and the foot row (`place-page__foot`: "+ Piece", "+ Picture", "Hide all").
- In a dungeon: `EncounterCheckTile` goes; `GmTurnTile` stays where it is (gpp-2). Player Actions, Hidden here and Read aloud stay as built.
- The book button: one StackedButton-height button with the `scroll-unfurled` icon, `aria-pressed` for its state, spoken name "From the book". Pressed, the place rows' list is replaced by the book's text (the words BookTextFold shows open now); the head, the foot row of buttons and Notes stay. No book text at the place: no button. Reading ahead: the read place's book text, as the fold does now.
- The foot row: Knowledge, Rules, Start encounter in one ButtonGroup of equal widths, above Notes. Start encounter keeps its rule of when it shows (FX3-7: out of the way while a piece's edit is open).
- `checkLineWords` and `useStandInCheck` keep their other readers (the Rules pop-up); only the page's calls go.

**The right column** (GmPlacePage's side tiles)
- The Party tile and its words (`hereWords`, `hurtWords` in gmPlaceTiles.ts) go from the page; remove them if no other reader is left.
- The Caller tile: a Tile with the banner icon, "Caller" and the name, opening the same circle picker as CallerBanner (technical: one part for the picker, used by both; CallerBanner leaves the marching order card, the players' tiles keep their caller tile as built).
- The Light tile: a Tile with no words, `role="button"`, its state from the page group's lights. Its state, spoken name and pop-up rows come from one pure function in the expedition module beside `lightFact` (technical: input the group's lights as `lightGroups` builds them; output `lit | dark`, the spoken name, and one row per light with name, carrier, fraction, words). The pop-up is a centred Dialog; its rings are `StatusRingMark`, as the Pack tab draws them.
- Readers of the light's state: the band's Light fact (goes for the GM), the GM's "◑ No light" band lines (`darkGroups` in SceneTime; check each caller), the marching order's circles (unchanged), the urgent "!" (unchanged). The new tile reads the same `darkGroups` rule, not a copy of it.

**The marching order** (MarchingOrder)
- The GM's place page passes `across` everywhere, not only in a dungeon. The GM's card elsewhere (the GM's other screens that draw it) is unchanged.
- The across variant's rank fill and edge become fainter (new tokens if the 40% fill and half-strength edge have none; hard rule 7). Shared with the players' card (gpp-6).
- The Saved orders button and its pop-up go in #1379 (FB-9), not here. A ticket here that lands first must not re-add them.

**Components inventory** (`docs/06`, Components): the band row (no facts, no fold for the GM), the Menu bar's session and date, the book button, the Caller tile, the Light tile and its pop-up, the across marching card's fill. The Code column is kept current in each ticket's pull request.

## Testing Decisions

- A good test checks what the GM sees and taps (words, roles, spoken names, pressed state, what a tap opens), never a class name or an inner variable.
- **Seams** (agreed by Francis, 18 Dec 03:54 UTC, "Yes, these four"): four existing seams, no new one.
  1. The place page: `GmPlacePage` drawn with its given parts. Prior art: `gmPlacePage.test.tsx`, `gmPlacePageDungeon.test.tsx`, `gmPlaceTiles.test.ts`. Covers the card's top, the book button and book mode, the foot row, no "+ Piece" row, the Caller and Light tiles, the dungeon's kept turn tile.
  2. The Scene's band and Menu bar: `SceneTime` inside GmCampaign for the GM. Prior art: `sceneBand.test.tsx`, `sceneTime.test.tsx`, `sceneTopOpen.test.tsx`. Covers the one-row band, no facts or fold during an expedition, the town's facts kept, the session line and date in the Menu bar, Set the date from the bar, the players' band unchanged.
  3. The marching order card: `MarchingOrder`. Prior art: `marchingOrder.test.tsx`, `playersScenePage.test.tsx`. Covers across on the GM's place page, no numbers, no caller banner on the card.
  4. The light words: the new pure function, unit-tested beside `lightFact`'s tests. Covers lit, no light, last turn, burnt out, put out, a split group, the spoken name.
- Layout (real browser): extend `dungeonPlacePage.spec.ts`, `gmPlaceTiles.spec.ts`, `sceneBand.spec.ts`, `marchingCircles.spec.ts`, `playersMarchingRanks.spec.ts`; each visible ticket pictures its frame beside the built screen at 1180 and 375, light and dark, with messy data (a long caller name, six ranks, no lights, ten lights).
- Tests that read the removed parts (Checks here, the turn tile, the Party tile, the facts row and strip for the GM, the fold, "+ Piece", "Hide all") change their names and Purpose lines with their assertions.

## Out of Scope

- Saved orders leaving the app: #1379 (FB-9).
- The players' Scene band, its fact tiles and its fold.
- The waiting encounter tile and its tiers (F-059, notices-for-the-gm, #1362): already specified.
- The urgent "!" and Notices (notices-for-the-gm).
- Adding a piece or a picture by hand by any other way: gone from the page, with no new place (gpp-1).
- The GM's screens other than the place page and the Scene's band.
- Any data, command or migration change.

## Further Notes

**Answers at this step** (Francis, 18 Dec 2026, by card)
- gpp-1 (03:54 UTC): "Hide all" goes with the "+ Piece" row (against the recommendation).
- gpp-2 (03:55 UTC): in a dungeon the turn tile with Familiar ground stays; the encounter check tile goes.
- gpp-3 (03:59 UTC): the season icon and the daylight left (or the town's part of the day) stay beside the date in the Menu bar.
- gpp-4 (03:59 UTC): in town and downtime the Weather and Part of the day tiles stay under the band.
- gpp-5 (03:59 UTC): the band's fold chevron goes during an expedition.
- gpp-6 (04:00 UTC): the fainter column fill is shared by the GM's and the players' marching order.

**Fragile.** The notices loop (#1297, #1362) and #1379 change GmPlacePage and MarchingOrder; their merges come first. The Menu bar is shared by every GM section: only the Scene section gets the session line and the date. At 1180 px a long session line and a long date may crowd the campaign's name: the layout check pictures it.

## Built, with departures

PR #1405, merged to `main` 2026-12-20 as 37c4d22a. No migration. Francis ruled the open questions at sitting C and by card (gpp-7 to gpp-20; `docs/09-decisions-log.md`, 2026-12-19 and 2026-12-20). Where a row differs from the text above, the row is what the app does.

| Spec line | Built as | Where |
|---|---|---|
| "The fact tiles and the step strip leave the band" | During an expedition the band's ⋯ opens Weather, Rest (with its waiting tag) and Procedure; the Light fact and its waiting tag go to the Light tile (gpp-12) | `src/app/SceneTime.tsx:2606`, `:2611`, `:2622` |
| The band has no fold | The folded header comes back as the one-row band, with no fold mark and no "Show the top"; the session line and date leave the slim strip (gpp-16; differs from 94-4 and 94-5) | `src/app/SceneTime.tsx:3269`, `src/app/TopRow.tsx:231` |
| The session line in the Menu bar | None before the first session, on a phone's top line too (gpp-13, gpp-15) | `src/app/SceneBarWords.tsx:107`, `src/modules/expedition/sceneTop.ts:40` |
| "Day 1 · 14 Thawmonth" | "Day 1, 14 Thawmonth": a comma, by words rule 11 (gpp-14) | `src/app/SceneBarWords.tsx:36` |
| The dungeon's turn tile stays | It runs across the card's whole width (gpp-9) | `src/app/GmPlacePage.tsx:846` |
| "The encounter check's switch is in the Rules pop-up" | The pack's own sentence for the check stands under the switch behind an ⓘ (gpp-7), and on the "No encounters here." card too (gpp-15; differs from 48-1) | `src/app/PlaceRules.tsx:252`, `src/app/StandInCheck.tsx:13` |
| The same, for a place typed by hand | It has no Rules button, so the setting's check shows nowhere on its card (gpp-8) | `src/app/GmPlacePage.tsx:689` |
| `checkLineWords` keeps its other readers | It had none, so it is removed | `src/modules/expedition/placeRules.ts` |
| "Reading ahead: the read place's book text" | The head shows the book button alone, no Move on (gpp-10); on a phone it sits beside Back to the party | `src/app/GmPlacePage.tsx:545`, `:957` |
| Knowledge, Rules and Start encounter at the card's foot | The Calls to adventure line stays under the head, so it comes before them (gpp-11) | `src/app/GmPlacePage.tsx:798` |
| The Caller tile's circles | They open under the tile, across the whole right column (gpp-17; 93-22 draws none open) | `src/app/CallerTile.tsx:51` |
| The Light tile is lit or dark | A third state, quiet: nothing lit in daylight, a plain tile with an outline flame, muted (gpp-18; no frame draws it) | `src/modules/expedition/sceneTop.ts:193`, `src/app/LightTile.css:64` |
| "Wren · 22 turns left" | The carrier's whole name and a comma (gpp-19) | `src/app/LightTile.tsx:54` |
| "▲ Last turn" | Led by the warning sign, not a plain ▲ (06 words rule 12) | `src/app/LightTile.tsx:55` |
| A light out or burnt out | "out", with no count of refills (gpp-20; 93-21pb draws "out, 2 refills") | `src/modules/expedition/sceneTop.ts:219` |
| The pop-up's rows | Under them: what the dark means, and each lit light type's rule (gpp-12) | `src/app/LightTile.tsx:8` |
| `gmPlaceTiles.ts`: "remove them if no other reader is left" | Nothing in the app reads the file, but it and its test are still there | `src/app/gmPlaceTiles.ts` |

**Open.** #1478: the review's follow-ups.
