---
status: pending
milestone: the Pack's item rows, ruled 2026-12-09 (pir-1 to pir-3): the weight at the right of the name's line, a short description under the name; built in fixes loop 3
absorbed-into: `docs/09-new/claude-project-thread-fuws4x.md` (the 09 lines); `docs/06-screens-and-design.md` (Pack groups, the row's line); `docs/design/mockups/index.md` (page 76, `december/76-pack-item-rows.html`, with its critique and phone audit; frames 76-B1, 76-B2 approved 2026-12-09 by Francis, the phone 76-P1, 76-P2 by Claude). Not yet in a spec: fixes loop 3's spec takes it as one ticket
supersedes: the Pack row's "one quiet line (what it is, its charges, its weight)" of 06 Pack groups (plan m5b-players-screens-standard C), for the Pack tab's rows that end in a chevron
---

# The Pack's item rows, 9 December 2026

Francis wrote on PR 820's picture 71-A4: "I want the weight right justified on row with the name. A short description of [if] available should show underneath." The designer drew page 76 over the built Pack tab; Francis picked on three decision cards.

| Id | Question | Francis | Ruling |
|---|---|---|---|
| pir-1 | Which layout? (76-B one quiet line, 76-A the description on its own line) | B (card) | 76-B |
| pir-2 | What does small gear show where the weight goes? | "small" (card) | "small" |
| pir-3 | Now, in fixes loop 3, or later, in the Pack tab loop (loop 10)? | Now (card) | Fixes loop 3, one ticket |

## pir-1: the row

- The weight sits at the right of the name's line, before the chevron: 16 px, the quiet colour, tabular figures, never wrapping (the **List row**'s value place). It is the stack's weight, as `amountText` gives it today ("100 coins", "1 slot").
- Under the name, **one quiet line**: the state words first, as today (Off, the weapon's figures, Waiting for the GM, Worn or In hand, Magic or Treasure, charges), then the item's description (its `description`, else its `notes`, as the GM's item rows read it, fxl-7), joined with ". ". The line stops at one line with "…" on screen only; a screen reader hears it whole; the item's pop-up shows it whole.
- The weight leaves the quiet line. A bag whose weight changes as it fills shows what it weighs now at the right and "Holds 40 of 600, half full" first in its quiet line.
- No state words and no description: the name alone, centred, as today.
- The row stays one target; the weight is no target of its own. A screen reader hears the name, the weight, then the line.
- Out of it: At hand rows (they carry an action and no weight); column heads and sort (F-021, the Pack tab loop); the item sheet's new format (#707).

## pir-2: small gear

A line counted in the small-gear lump (no weight of its own) shows "small" at the right, the word the load line already uses ("Small gear counts as 40"). A weightless tiny thing keeps "—".

## pir-3: when

A small ticket in fixes loop 3. Sorting and column heads stay in the Pack tab loop.

## For the builder

- Treasure's weight in coin mode: the stand-in data's River pearls show "—" (critique finding 2). Check what a treasure line weighs and show it; if the rules give it no weight, say so in `pr-text.md` as a departure.
- Mockup: `december/76-pack-item-rows.html`, frames 76-B1, 76-B2 (tablet, approved by Francis 2026-12-09), 76-P1, 76-P2 (phone, approved by Claude 2026-12-09). The descriptions in the pictures are invented.

Docs to update: 06 Pack groups (done in this pull request); fixes loop 3's spec (one ticket, by `/to-spec`).
