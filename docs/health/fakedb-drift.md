# The stand-in database's drift: a count

Ruled 2026-12-11 (ap5-15, `docs/design/rulings/arch-pass-5-2026-12-11.md`). The stand-in database is `src/testing/fakeDb.ts` (7,164 lines and 326 test files on 11 Dec 2026). When a review or a fix finds a fault caused by the stand-in acting differently from the real database, it adds one line below, in the same pull request. The next architecture pass reads the count and decides on arch3-1 (shared scenarios) or a local database.

Format: `- YYYY-MM-DD — #<issue or PR> — what differed (stand-in vs real) — how it was found`

## Lines

- 2026-12-12 — #1194 — a live log line carries no row (so no request id), and every channel hears every change, where the real database sends the line and only the watched tables' changes: a count of the GM's reads after Next turn shows an extra round in the stand-in — found writing `src/app/gmNextTurnReads.test.tsx`, which corrects the GM's channels itself (`realChannels`)
- 2026-12-13 — #915 (PR 1056) — the stand-in passed a place's activity entries that are not objects, kept an entry with none of the reader's fields, and sent an emptied list as a list, where the real `place_card_for_players` (20261213060000 as fixed at fca09cb2) drops both and sends none — found in the review's fix round (05f719b5) once the SQL fix merged; c34eb642 aligned the stand-in
