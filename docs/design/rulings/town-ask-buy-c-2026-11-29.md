---
status: pending
milestone: December first play (loop 5a, asking and buying in town: `docs/specs/town-ask-buy.md`; pull request #226, merged at 5c49e77)
absorbed-into: 09 lines, the spec, 05 and 06 written 2026-11-29 in the pull request "Loop 5a sitting C: rulings"; tac-6 and tac-9 move to loop 5b (tac-12; tac-9's sitting is `town-shop-numbers-2026-11-29.md`, tsn-1 to tsn-6, pull request #239); tac-10's six changes wait for a builder's pull request
supersedes: none. Settles the ⚑ of tickets #222 to #225 and the fix round's ⚑, as listed in #226's text; sitting B's rulings (sb5-1 to sb5-7, `town-ask-buy-b-2026-11-28.md`) stand
---

# Loop 5a (town-ask-buy): sitting C (2026-11-29)

Francis's answers at sitting C, in the driver's chat, after the review of pull request #226 and its fix round. His words are quoted. The screens are the built ones, shown in pictures. Ids `tac-1` to `tac-12` follow his answers C1 to C12. The examples are invented.

## Ruled before sitting C

During the fix round (28 Nov), one ⚑ was ruled on its own. It is recorded here because the spec cites it.

| Id | Ticket and ⚑ | Ruled | His words | What follows |
|---|---|---|---|---|
| F1 | #224 ⚑ 2 (review spec 2): once the player taps Spend on the Buy toast, the purchase's Undo has gone | B: story 35 is ruled out for now. The spend is undone on its own toast; the GM removes the thing | "B" | Nothing to build; the test at `townRequests.test.tsx` was renamed as command-only in the fix round |

## Rulings

| Id | Ticket and ⚑ | Ruled | His words | What follows |
|---|---|---|---|---|
| tac-1 | Screen 1: #223, the GM's ask card, beside TW8g | Approved with one fix: "Price…" moves beside "Stocked?" and the toggle, right-justified, as TW8g draws | "Approved" | Built in the sitting C fix round, before the merge (tac-11) |
| tac-2 | Screen 2: #224, the player's "For you" card, beside TW4a step 3 | Approved with one fix: the card gets a plain grey border, as TW4a draws. "For you" inside the card and the Scene's sans faces are kept | "Approved" | Built in the sitting C fix round (tac-11) |
| tac-3 | Screen 3: #224, the Buy toast, beside TW4a step 4 | Approved as built. The toast's dress (Spend as a button with the coin icon, page 43) waits for plan dec-17 | "Approved" | Nothing to build in loop 5a |
| tac-4 | Screen 4: #225, the map's failed line, beside page 52's words | Approved as built | "Approved" | Piece D as built |
| tac-5 | #222 ⚑ 1: the dialog's button says "Send to the GM" even when the ask is answered at once | A: keep as built | "A" | Nothing to build |
| tac-6 | #222 ⚑ 2: a pack that gives a thing's availability as plain words (for example "towns only") | B: plain words count as "?", so the ask waits for the GM. This changes w12-2's default ("in") for that case | "B" | To build; it needs a migration (`private.stock_default`), so it moves to loop 5b (tac-12) |
| tac-7 | #224 ⚑ 1: an answer priced by the GM's own Price… also reads "In stock: <thing>" | A: one card for both | "A" | Nothing to build |
| tac-8 | #224 ⚑ 3: two "In stock" answers waiting show two accent "Buy it" buttons (hard rule 7) | A: the first card's Buy it keeps the accent; the others are plain | "A" | Built in the sitting C fix round (tac-11) |
| tac-9 | The fix round's ⚑: shops have no map number, so the cards show the plain name | B: give shops map numbers now. It touches the data model and the pack format, so a short design sitting comes first | "B" | Sitting held 29 Nov: `town-shop-numbers-2026-11-29.md` (tsn-1 to tsn-6, pull request #239); built in loop 5b |
| tac-10 | The retro (`[process]`) | All six findings taken: (1) a change to a shared test helper runs every layout spec that uses it; (2) a new lint rule runs on every open integration branch before it merges; (3) Home One posts its builder's `pr-text.md` as a comment on the ticket; (4) a coding standard: a layout harness fixture holds the data, not the words; (5) workers stop their watches before they report; (6) one combined gallery line on a spec's pull request | "All" | A builder makes the six changes in another pull request |
| tac-11 | Merge timing | A: one fresh worker builds C1, C2, C6 and C8 on `town-ask-buy` now; one picture run; then merge on green | "A" | C6 left out by tac-12; C1, C2 and C8 built; #226 merged at 5c49e77 |
| tac-12 | C6 needs a migration (`private.stock_default`) | A: C6 moves to loop 5b with the shop-number migration, as one database push. Loop 5a merges with C1, C2 and C8 | "A" | tac-6 is a loop 5b row |

## Recorded, not ruled

- **tac-1's gap, the driver's call inside the approved drawing** (for Francis to see afterwards). The gap from "Stocked?" to the toggle's pill is about 30 px, against TW8g's 13. The toggle's two 44 px targets (TW8g's own note) leave its pill 22 px in. Closing the gap would put the focus ring over the word. The gap was kept. Francis has not ruled on it.
