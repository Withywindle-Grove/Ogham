---
status: absorbed
milestone: December first play (loop 5b, spec `docs/specs/town-rest.md`; Francis's iPad feedback of 2026-11-29 on creation's Patron step)
absorbed-into: docs/09-decisions-log.md (2026-11-30, wbp-1 to wbp-3); docs/06-screens-and-design.md (Design tokens, "Pop-up widths"; Components, "Entry, book format"); docs/specs/town-rest.md (piece N); docs/plans/app-sweep.md (S-24 narrowed); docs/design/mockups/index.md (the page, approved). Still to absorb, with piece N's build: 06's Code column
supersedes: nothing as a file. Inside it: wbp-1 brings forward, for the book's entries only, part of sweep row S-24 (fb7-7, `dec-player-popups-centred-2026-11-20.md`), which kept "beside its button" off the Player tab until the sweep; and so replaces final drafts A7's "beside the button that opened it" for those entries
---

# Loop 5b: the book's pop-ups wider on a tablet (ruled 2026-11-30)

A short sitting. The designer prepared this file as a draft from the driver's brief; **Francis ruled ⚑1 to ⚑3 on 2026-11-30 in the driver's chat**, after seeing the mockup page with its critique: "Yes" (the picks, A, A, A; relayed by the driver). ⚑4 was not put to a ruling: it stays on sweep row S-25 as it stands. The sections after "Ruled" are kept as the draft asked them. Read on `main` at f8c5156. Every example is invented.

## Ruled

| # | Ruling | His words | Replaces |
|---|---|---|---|
| wbp-1 | ⚑1 A. **Every book entry opened as a pop-up (`EntryPanel` as a sheet) on every screen outside the Player tab** (creation's steps, the Magic tab and Prepare, the Pack tab's Add item, the full sheet on its own) follows the Player tab's rule. Every other pop-up keeps "beside its button" until sweep row S-24 | "Yes" | For those entries, "opens beside the button that opened it" (final drafts A7), which fb7-7 had kept off the Player tab until S-24 |
| wbp-2 | ⚑2 A. **It fits its content, 440 px at least, 720 px at most** (`--popup-width-min`, `--popup-width-max`, as fb7-4), never wider than the screen less its margins. No new token | "Yes" | The fixed 440 px card for those entries |
| wbp-3 | ⚑3 A. **It opens centred on the screen** on a tablet, either way up. The phone keeps the sheet from the foot | "Yes" | Its place beside its button |
| — | ⚑4: not ruled here. A long entry's head and Pick staying in view stays on sweep row S-25 (fb7-8), unchanged | (the driver) | — |

**The mockup page is approved, 2026-11-30**: frames WB2, WB3 A, WB5 and WB6 draw the ruled form; WB1 is today's, and WB3 B and C, WB4 and WB7 drew the options. Built as spec `town-rest.md`'s piece N.

**Mockup:** `docs/design/mockups/creation/wide-book-popup.html` (frames WB1 to WB7, light and dark; its critique findings 1 to 7 are on the page). Approved 2026-11-30.

## His words

> "These boxes should be wider. They are text heavy and there is plenty of screen real estate."

Said of two iPad pictures (portrait and landscape) of character creation's Patron step with a patron's entry open: a title, a small-capitals line, a description, then labelled rows (who follows, symbol, garb with sub-rows, vows, prayer, gifts by rank, marks). He wants it in the loop now building (5b).

## What the app does today

Read in the code on `main`; not measured in a browser except as drawn on the mockup page.

- **Which pop-up it is.** The Patron step's ⓘ opens `EntryPanel` with `asSheet` (`src/app/GuidedCreation.tsx`, the patron's entry; `src/ui/creation.tsx`, `EntryPanel`). As a sheet it is a `Dialog` inside creation's `SheetScope` (`CreationLeave`), so on a tablet it is **placed beside its button** (`sheetPlace`, `src/ui/Dialog.tsx`) and is **440 px** (`.dialog`, `--popup-width-min`). On his pictures the card's left edge is at the ⓘ, about 440 px wide, the rest of the screen dimmed (portrait 820 px, landscape 1180 px).
- **It is not `BookDetailPopUp`.** That one (`src/app/BookDetail.tsx`, the GM's detail rows: a stat line, an item) already sets `CentredPopUpScope` and is centred and fitted, 440 to 720 (sf-6a ⚑ 2, 2026-11-26). So are the GM's Reveal, What players see, the encounter tables and the place card's pop-ups.
- **The Player tab** has the rule he wants already (fb7-1 to fb7-6, page 31): centred, fitted to content between `--popup-width-min` (440) and `--popup-width-max` (720), the phone's sheet from the foot unchanged (`CentredPopUpScope`, `TabPopUps` in `PlayerScreen.tsx`; `.dialog--centred`).
- **Everything else waits for the sweep**: fb7-7 put the other screens on sweep row S-24 (`docs/plans/app-sweep.md`), "Until then they open beside their button".

### Every other screen that opens the same book entry (`EntryPanel` as a pop-up) outside the Player tab

| Where | File | Today on a tablet |
|---|---|---|
| Creation: Method's "What it means" | `GuidedCreation.tsx` | beside its button, 440 |
| Creation: Patron (his pictures) | `GuidedCreation.tsx` | beside its button, 440 |
| Creation: Kindred and Class | `GuidedCreation.tsx` | a panel beside the list from 700 px (not a pop-up; unchanged); a sheet on a phone |
| Creation: Expertise | `ExpertiseStep.tsx` | a panel beside the list from 700 px; a sheet on a phone |
| Creation: Traits, First spells, Languages | `TraitListStep.tsx`, `FirstSpellsStep.tsx`, `LanguagesStep.tsx` | beside its button, 440 |
| Creation: Weapon skills (an item's entry) | `WeaponSkillsStep.tsx` via `ItemEntry.tsx` | beside its button, 440 |
| Creation: Gear (a kit's entry) | `StartingGear.tsx` | beside its button, 440 |
| Creation: Who they are (a table row's entry; a closed alignment) | `Characters.tsx` | beside its button, 440 |
| Creation: the review (an entry to read) | `CreationReview.tsx` | beside its button, 440 |
| The Magic tab: a spell's entry; Prepare | `MagicTab.tsx`, `PrepareScreen.tsx` | beside its button, 440 (the Magic tab is outside `TabPopUps`) |
| The Pack tab: Add item's entry | `AddItem.tsx` via `ItemEntry.tsx` | beside its button, 440 |
| The full sheet on its own (the GM's view of a character, a player's from Your characters) | `CharacterSheet.tsx` | beside its button, 440; inside the Player tab's right column it is already centred |

Not checked one by one in a browser: which of these a player meets on the iPad in loop 5b's play. The Patron step is the one he saw.

## The ⚑, as they were asked

### ⚑1 Where it applies

| Option | What | Cost |
|---|---|---|
| **A (pick)** | **Every book entry (`EntryPanel` as a pop-up) on every screen outside the Player tab**: creation, the Magic and Pack tabs, the full sheet. Other pop-ups (tables, Roll sequence, menus, forms) keep "beside its button" until S-24 | One small ticket (below) |
| B | **Every pop-up on a tablet**, on every screen: all of S-24 now | Several tickets: every screen family, its pictures and its committed layout checks; too big for 5b |
| C | **Only creation's** entries | Same size as A, but a spell's entry on the Magic tab would then differ from the same spell's entry on First spells |

Why A: his complaint is about text-heavy entries, and A makes every such entry the same wherever it opens, with one change in one part. B is what fb7-7 sent to the sweep, for good reason.

### ⚑2 The width

| Option | What | Frame |
|---|---|---|
| **A (pick)** | **Fit to content, 440 to 720 px**, as the Player tab (fb7-4): a text-heavy entry comes to 720, a short one (a closed patron) stays near 440 | WB2, WB3 A |
| B | Always 720 | WB3 B: a short entry is a wide, mostly empty card; fb7-4 turned this down on the Player tab |
| C | A new, wider token for the book's entries (drawn at 880) | WB3 C: about 115 characters a line against the 65-character reading measure; a new token |

Why A: no new size, the same as the Player tab. At 720 a line holds about 90 characters, already past the measure (finding 2); wider reads worse. "Plenty of screen real estate" may still mean he wants more than 720 sideways (finding 3): if so, C is the option to rule, not a builder's call.

### ⚑3 Where it sits

| Option | What | Frame |
|---|---|---|
| **A (pick)** | **Centred** on the screen, as the Player tab and the GM's pop-ups | WB2 |
| B | Beside its button, as today, but wider | WB4 B: hugs the left sideways and still moves with the button tapped (what fb7-1 ended on the Player tab); upright, a 720 card is in the middle anyway |
| C | Centred across, held to the top of the screen | WB4 C: a short and a long entry start level, but it differs from the Player tab |

### ⚑4 The head and Pick staying in view (noticed, not asked)

A long entry's Pick is at its very end; sideways it is still out of view at 720 (WB2, WB6; finding 4). Keeping the head and foot in view is sweep row S-25 (fb7-8).

| Option | What |
|---|---|
| **A (pick)** | Leave it on the sweep (S-25); this ticket only widens and centres |
| B | Bring S-25 forward for the book's entries now (needs its own mockup first; more than one ticket's work) |

## Unchanged with any pick

- The phone: under 700 px the entry is the sheet from the foot, the full width (WB5).
- Kindred, Class and Expertise from 700 px: the entry is a panel beside the list, not a pop-up.
- ✕, Escape and a tap outside close it; focus goes back to the row; the Pick in the entry is its one accent.

## Size (if ⚑1 A, ⚑2 A, ⚑3 A, ⚑4 A)

**One small ticket: 0.5 / 1 / 1.5 builder turns** (low / likely / high), a new piece of `docs/specs/town-rest.md`. It is visible, so its ticket names this page's frames and their approval date; until he approves them it is not handed to a builder.

| File | Change |
|---|---|
| `src/ui/creation.tsx` | `EntryPanel`'s `asSheet` branch sets `CentredPopUpScope` around its `Dialog` (as `BookDetailPopUp` does). No CSS: `.dialog--centred` already does it |
| `src/ui/Dialog.tsx` | The `CentredPopUpScope` comment names its new user (comment only) |
| `tests/layout/` | A new check: a long entry is 720 and centred at 1180 x 820 and 820 x 1180; a short one between 440 and 720; at 375 the sheet from the foot. Light and dark |
| Committed layout checks and gallery pictures | Any that measure an entry's place beside its button change; not listed here (not run). The builder runs `npm run test:layout` and lists them in `pr-text.md` |
| `docs/06-screens-and-design.md` | Code column of the entry's row (with the build) |

**Scope checks for the builder:**
- A pop-up opened from inside an entry (a kit's Roll sequence, a table sheet, a class from a chip) inherits the scope through the portal. Table and Wide are excluded from centring in `Dialog.tsx`, so they keep their place; anything else that changes place is a stop-and-ask, not a fix.
- A `SheetScope.Provider value={false}` inside an entry (none found) would not undo the centring; if one exists, stop and ask.
- An entry whose words run under a `--reading-width` cap (`RuleText`) will leave a gap at the card's right at 720: report it with a picture, don't change the cap.

If ⚑1 B: several tickets (S-24 whole), not in 5b. If ⚑1 C: the same size as A, the scope set on creation's entries only.

## Honest notes

- Not measured on a device: only the drawing and the code. The proposed card is the Player tab's built card, so its behaviour on his iPad is known from fb-7.
- Not checked: the committed layout checks that will change, and Larger text inside a 720 card (it reflows; not drawn).
- The page draws the Patron step from his pictures, not from the built screen; the rows behind the scrim are a likeness.

## Docs to update (done 2026-11-30, but the Code column, with the build)

- `docs/09-decisions-log.md`: the line below.
- `docs/06-screens-and-design.md`: Design tokens, "Pop-up widths" (the rule reaches the book's entries on every screen); Components, the "Entry, book format" row (centred and fitted on a tablet as a pop-up; Code column with the build).
- `docs/plans/app-sweep.md`: S-24 narrowed (the book's entries done in loop 5b).
- `docs/specs/town-rest.md`: piece N, with this page's approved frames.
- `docs/design/mockups/index.md`: the page's row, approved.
- `docs/10-open-questions.md`: nothing (the ⚑ live here).

## 09 line

- 2026-11-30 — [ui] On a tablet every book entry opened as a pop-up (`EntryPanel`) on every screen outside the Player tab (creation's steps, the Magic tab and Prepare, the Pack tab's Add item, the full sheet on its own) opens centred and fits its content, 440 to 720 px, as the Player tab's pop-ups do (fb7-1, fb7-4); the phone keeps its sheet from the foot; other pop-ups wait for sweep row S-24, and a long entry's head and Pick staying in view stays on S-25; built as town-rest's piece N (wbp-1 to wbp-3) — Francis: "These boxes should be wider. They are text heavy and there is plenty of screen real estate."; "Yes" (relayed by the driver) — `design/rulings/loop5b-wide-book-popup-2026-11-30.md`
