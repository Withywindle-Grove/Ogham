# Intent: print a character on the setting's own sheet

Author: Francis, compiled by Claude · Date: 2026-12-23 · Status: accepted (the look, the place and the extra page answered on cards, 2026-12-23 15:27 to 15:30 UTC)

## Francis's words

- 15:17 UTC: "we also need one additional piece of functionality - the ability to print created characters on official sheets based upon setting". Two printed sheets came with it, one for each of two settings. They are the publishers' work: they are not kept here, and nothing here shows them or names them.
- 15:28 UTC: "gm should be able to print it too can they access that menu".

## Problem

A player who wants a character on paper copies the sheet by hand. That takes a long time, and the copy is soon wrong. The app holds nearly every value that the printed sheet has a box for.

## Outcome

- A player prints their character on the sheet that belongs to the campaign's setting, with every box filled that the app can fill.
- The GM prints any character of the campaign.
- Paper never tells a secret: it holds only what the character's player may know.

## Touches

- 05 (the Player tab), 06 (the ⋯ menu, a new pop-up), 07 (`fieldTemplates`, `images`, `sheetFields`), 11 (G-321).
- The pack import, the pack checker, the pack creation skill, the private setting packs.
- Mockups: page `december/101-print-sheets.html`. Rulings: `design/rulings/print-sheets-2026-12-23.md`.

## Constraints

- Hard rules 2 (a printed sheet is game IP: its pictures live in a private pack only), 5 (hidden means hidden), 9 (no new dependency).
- One migration.
- The row in ⋯ waits for the new Player tab. The other work does not.

## Out of scope

- A sheet that the app designs itself, for a setting that has none.
- Reading a filled sheet back into the app.
- Printing hirelings, foes, a party list or a log.
