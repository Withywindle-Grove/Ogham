---
status: built and merged 2026-12-01 (#333; sitting C, Francis, 2026-12-01). Ruled at sitting B, Francis 2026-11-30 ("yes"): the spec and tickets #295, #296 (blocked by #295), #297 (sub-issues of #293). The two test seams approved by Francis, 2026-11-30 ("match")
loop: 6
rulings: docs/design/rulings/loop6-popups-wide-2026-11-30.md (pw-1 to pw-8); docs/design/rulings/dec-player-popups-centred-2026-11-20.md (fb7-1 to fb7-6, the rule as built on the Player tab; fb7-7, the sweep row this loop closes); docs/design/rulings/loop5b-wide-book-popup-2026-11-30.md (wbp-1 to wbp-3, book entries, built)
intents: docs/intents/2026-11-30-popups-wide-enough-to-read.md (accepted)
plans left: docs/plans/app-sweep.md, row S-24 (this loop builds it); S-23 and S-25 stay on the sweep (pw-4, pw-6)
mockups: december/55-pop-ups-wide-enough-to-read.html, frames 55-1 B, 55-2 A, 55-3 B and D, 55-4 B, 55-5 B and C, 55-6 A, 55-7 A, 55-8 A, 55-9 (approved 2026-11-30); december/31-fb7-player-tab-pop-ups-centred-and-wider.html (the rule as drawn for the Player tab, approved 2026-11-20)
estimate: 4 / 5 / 7 builder turns, low / likely / high, before review rounds (sitting A's 3 to 5 tickets, plus the link)
---

# Spec: pop-ups wide enough to read

Loop 6 of the build loop. Francis typed `/to-spec` for it on 30 November, after sitting A (pw-1 to pw-8, page 55 approved). It builds sweep row S-24: every pop-up that is a card opens centred on a tablet and a desktop and fits its content, as the Player tab's already do. It also builds the Link in text, cut from loop 5b (sc5b-1). Layout only: no data, no command, no permission and no migration change. Every example is invented.

## Problem Statement

**Reading text runs down a thin column.** On a tablet and on a desktop, a pop-up that holds reading text (a rule's ⓘ on the Rules tab, a call to adventure on the GM's place card, the mode's procedure, the rest rule) is a card 440 px wide. Its text column is 416 px, about 60 characters, while most of the screen stays empty. Francis, 30 November: "it's too narrow on a tablet and a desktop".

**Pop-ups open in three ways.** On the Player tab and for book entries, a pop-up opens in the middle and fits its content (440 to 720 px). On the Pack tab, in creation, on the full sheet and on some of the Scene's sheets, it opens beside the button that opened it, at 440 px. Elsewhere it opens in the middle at 440 px. The same kind of thing moves about the screen depending on where it was opened.

**Writing a call to adventure is cramped.** The hook's edit box (Edit before sending) and What players will see (Reveal…) are text boxes in a 440 px card.

**A fact that names a book entry cannot open it.** On the GM's place page, a fact like "at night a Bog lurker hunts the reeds" names an entry, but the name is plain text. The GM searches the book by hand.

## Solution

**One rule for every pop-up, off the phone** (pw-1 to pw-4). On a tablet, either way up, and on a desktop, every pop-up that is a card opens in the middle of the screen and fits its content: 440 px at least, 720 px at most, never wider than the screen less its margins. Short choices and small forms stay near 440 by themselves; reading text widens to 720, which is the app's reading width. Wide, Full screen, Side, Table, Picture, the drawer and Hit points keep their own forms. On a phone (under 700 px), nothing changes: the sheet comes up from the bottom.

**The two edit boxes are Wide** (pw-1): the hook's edit box and What players will see open at 720 px.

**As built, on a phone** (sitting C, 2026-12-01; 55-9):
- A rule's ⓘ and the calls sheet come up from the foot: `SheetScope.Provider value` at `src/app/RulesForCampaign.tsx:476` and `src/app/CallsToAdventure.tsx:184`. #296 had left them centred cards; that departure is withdrawn.
- The hook's edit box stays the whole screen (Wide's own phone form): `SheetScope.Provider value={false}`, `src/app/CallsToAdventure.tsx:609`. Ruled by Francis, "A": it is for typing several lines. This replaces story 16's "nothing changes" for this one box.
- What players will see stays the sheet from the foot.

**A name in a fact is a link** (pw-5). A name the pack marks as a link is underlined in the accent colour. Its tap area is 44 px tall, grown by an invisible box above and below the words, so the line keeps its height; it is at least 44 px wide. A tap opens the entry it names. Two names in one fact are two links.

## User Stories

1. As a GM on a tablet, I want a rule's ⓘ on the Rules tab to open wide, so that I read the rule and its choices in a few lines instead of a long thin column (55-1 B).
2. As a GM on an upright tablet, I want the same wide ⓘ, capped at 720 px, so that the rule reads the same whichever way I hold the tablet (55-2 A).
3. As a GM, I want a call to adventure on my place card to open wide, so that I read the hook at a glance before I send it (55-3 B).
4. As a GM, I want the hook's edit box to be wide, so that I write and change a call to adventure without a cramped box (55-3 D).
5. As a GM, I want What players will see to be wide, so that I read and edit what I reveal comfortably (pw-1).
6. As a GM, I want the mode's procedure and the rest rule to open wide, so that I follow them at the table without scrolling a thin column (55-4 B).
7. As a GM, I want the Rules tab's Change…? and Reset…? pop-ups to open in the middle and fit their content, so that they read the same as every other pop-up (pw-1).
8. As a player on the Pack tab, I want an item's pop-up to open in the middle of the screen, so that every pop-up I open appears in the same place (55-5 B and C; critique finding 7 accepted).
9. As a player, I want closing a pop-up to return me to the row I tapped, so that I keep my place on the list (as built).
10. As a player in creation, I want a step's pop-up to open in the middle and fit its content, so that creation reads like the Player tab.
11. As a player on the full sheet, I want its pop-ups centred and fitted, so that the full sheet matches the Player tab beside it.
12. As a GM on the Scene, I want the Scene's sheets (weather, reminders, night rest, time) to open centred and fitted, so that the GM's screens behave as the players' do.
13. As a GM, I want the place card's own pop-ups (the hoard, a person, the stock table, a town place) centred and fitted, so that one rule holds on the place page.
14. As anyone, I want a short choice or a small form to stay narrow, so that a two-button question does not fill the screen (fit to content).
15. As anyone, I want a pop-up never wider than 720 px, even on a desktop, so that a line of text stays readable (55-7 A; pw-4).
16. As anyone on a phone, I want pop-ups to come up from the bottom as today, so that nothing changes on the small screen (55-9).
17. As anyone, I want Wide, Full screen, Side, Table and Picture pop-ups, the drawer and Hit points to keep their own sizes, so that what already fits stays as it is.
18. As anyone, I want ✕, Escape and a tap outside to close a pop-up, and focus to go back to what opened it, so that closing works as before everywhere.
19. As anyone, I want a pop-up opened from inside another to follow the same rule, so that a stacked pop-up is centred and fitted too.
20. As a GM on my place page, I want a name in a fact that names a book entry to be a link, so that I open the thing it names in one tap (55-8 A; sc5b-1).
21. As a GM, I want each named entry in a fact to have its own link, so that a fact naming two entries opens either.
22. As a GM, I want the link's tap area to be 44 px tall without making the line taller, so that the fact stays one calm line and is easy to tap.
23. As a GM, I want a link whose entry cannot be found to show its name as plain text, so that I never tap into nothing (07, Links).
24. As a GM using a screen reader, I want a link to be read as a link with its name, so that I know where it goes.
25. As a GM, I want a link to look the same in light and dark mode and in greyscale (underlined, not only coloured), so that I find it without relying on colour.
26. As Francis, I want the design doc's words to describe the rule as built (rule 12, "Pop-up widths", "Link in text"), so that the docs and the app agree (pw-7, pw-8).

## Implementation Decisions

**The pop-up part (`Dialog`).**
- The centred-and-fitted placement becomes the part's default for a card on a tablet and a desktop (from 700 px), on every screen. The part no longer reads a scope to decide it.
- The beside-the-button placement (the anchored sheet) is retired from 700 px. Under 700 px the sheet from the bottom is unchanged.
- The two scopes that switch placement today (the centred scope and the sheet scope's placement role) stop deciding placement. **As built:** `CentredPopUpScope` and its providers in ten screen files are removed (review fixes); `SheetScope` stays for the phone's sheet; any other job a scope does (the sheet scope's "keeps its own form" rule for a pop-up opened inside a sheet, the book scope's "Got it") is kept, and its tests stay green.
- Wide is no longer excluded from centring: a Wide pop-up opens centred at 720 (it never fitted, and still does not). Full, Side, Table, Picture, the drawer, the preview and Hit points keep their own forms.
- The widths stay the two tokens of fb7-3 (`--popup-width-min` 440, `--popup-width-max` 720). No new token (pw-4).

**The two edit boxes.** The hook's edit box (Edit before sending, on the GM's place card) and What players will see (Reveal…) are opened as Wide.

**Link in text, a new atom** (pw-5, 55-8 A).
- It renders one link from the pack's link marks (07, Links; the parser that already cuts text into plain runs and links). A resolved link is a button-like inline control: the label underlined in the accent, a tap area 44 px tall and at least 44 px wide made by an invisible box above and below the words, the line's height unchanged.
- First use: the facts on the GM's place page (the place facts and the town watch's leads, pf-5). A tap opens the named entry in the book entry pop-up already used elsewhere (`BookDetail`).
- An unresolved link, or a kind the app cannot open, shows its label as plain text.
- The 8 px gap between targets has a named exception for links in running text (pw-5; 06, Component patterns 5): two links on lines straight above each other may share a 10 px strip.
- It reads as a link to assistive technology, with its label as its name.
- Only the GM's place facts in this loop; players' pieces keep today's rule (a tap only to what that player can see), and other text keeps plain labels until asked.

**Docs, in the same pull requests.** 06's Components inventory: the Dialog and Sheet rows and their Code column; a "Link in text" row (Code column filled). 06's "Pop-up widths", rule 12 and Component patterns 5 already say the ruled form (sitting A); the builder corrects them only if the code differs. The sweep's S-24 row is marked built at the merge.

**Scope checks for the builder** (stop and ask):
- A pop-up that changes size other than by fitting (a form that grows, a table that shrinks).
- Any change to Wide, Full, Side, Table, Picture, the drawer or Hit points beyond centring a Wide card.
- A `SheetScope.Provider value={false}` inside a scope: listed in `pr-text.md`, not changed.
- A link anywhere other than the GM's place facts.

**Order.** The part first (it changes every screen's pictures), then the screens' layout checks, then the edit boxes and the link, which share no file with each other.

## Testing Decisions

A good test checks what a person sees: where a pop-up opens, how wide it is, what a tap does. It does not check class names or internal state.

**Seam 1: the pop-up part, unit tests** (beside the part, like its current tests: the dialog, sheet, focus-back and book pop-up tests).
- A card pop-up on a tablet-sized screen is centred and fitted, without any scope around it.
- A card pop-up inside what was a sheet scope is centred too, not placed beside its button.
- Wide, Full, Side, Table, Picture, the drawer and Hit points keep their own forms; a Wide card is centred at its width.
- Under 700 px a pop-up still comes up from the bottom.
- A pop-up opened from inside another follows the same rule; focus goes back to what opened it on close.
- Link in text: a resolved link renders as one control named by its label; a tap calls open with its kind and id; an unresolved link renders plain text; two links in one text are two controls.

**Seam 2: the real-browser layout checks** (the existing layout suite; prior art: the Player tab's centred pop-ups check and the wide book pop-ups check, which already measure this rule).
- At 1180 × 820 and 820 × 1180: a long rule ⓘ on the Rules tab is 720 wide and centred; a short form stays at 440; the hook's edit box and What players will see are 720.
- At 375: a pop-up is the sheet from the bottom, full width.
- The link's tap area measures at least 44 × 44 px on the GM's place page, and the fact's line height is unchanged.
- Every committed layout check that today expects a pop-up beside its button (the Pack tab's take and stash checks, the place card's sheets, the town place sheet, the players' town, the steady sheet, the edit piece) is updated to the centred rule. A check is updated, never skipped.
- Gallery pictures change on every screen family that opens a card pop-up; each ticket lists the pictures it expects to change (Announced redraws, `docs/testing.md`).

Playwright runs use at most `--workers=2`.

## Out of Scope

- The Player tab's pop-ups (fb-7, built), beyond the part's default now matching them.
- A long pop-up's head and foot staying in view while it scrolls (S-25, pw-6).
- A wider cap on a wide window (S-23, Later; pw-4).
- New content in any pop-up; only width and placement.
- Links anywhere other than the GM's place facts.
- Any data, command, permission or migration change.

## Further Notes

- **What players will see** is ruled Wide (pw-1) but not drawn Wide on page 55 (55-3 D draws only the hook's edit box). It takes the same Wide card as the drawn one; its built picture goes beside 55-3 D at sitting C.
- **The reading width:** `--reading-width` (65ch) is about 674 px in the app's body font, so a 720 card is the reading width (sitting A, "What the app does today").
- **Seams:** two, both existing, approved by Francis on 30 November ("match").
- The sweep (sitting A's appendix A) lists all 178 places that open a pop-up, with a verdict for each; 11 hold pack or player text, unread on a device. Sitting C checks them in pictures.

## The parts it relies on (checked in the code, 30 Nov, main 29ca792)

Every part, field and word the spec names exists; none is a ⚑ for sitting B.

| Part | Where it lives |
|---|---|
| The pop-up part (`Dialog`) and its scopes (`SheetScope`, `BookPopUpScope`; `CentredPopUpScope` removed) | `src/ui/Dialog.tsx` |
| The two widths `--popup-width-min`, `--popup-width-max` | `src/ui/tokens.css` |
| The book entry pop-up a link opens (`BookDetailPopUp`) | `src/app/BookDetail.tsx` |
| The pack's link marks, cut into plain runs and links (`linkParts`) | `src/modules/library/linkMarks.ts` |
| The place facts and the watch's leads (`readPlaceFacts`) | `src/modules/expedition/placeFacts.ts` |
| The hook's edit box (Edit before sending) | `src/app/CallsToAdventure.tsx` and its CSS |
| What players will see | `src/app/PlaceCard.tsx` |
| Layout checks named in Testing Decisions | `tests/layout/` (player-popups-centred, wide-book-popups, stashTake, stashCoin, sheetSteady, townPlaceSheet, playersTown, sf16-edit-piece) |

Tickets (merged into `popups-wide`, then #333 to `main`, 2026-12-01): #295 (the part's default), #296 (every screen's checks; the edit boxes Wide; blocked by #295), #297 (Link in text).
