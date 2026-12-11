# The stand-in database's drift: a count

Ruled 2026-12-11 (ap5-15, `docs/design/rulings/arch-pass-5-2026-12-11.md`). The stand-in database is `src/testing/fakeDb.ts` (7,164 lines and 326 test files on 11 Dec 2026). When a review or a fix finds a fault caused by the stand-in acting differently from the real database, it adds one line below, in the same pull request. The next architecture pass reads the count and decides on arch3-1 (shared scenarios) or a local database.

Format: `- YYYY-MM-DD — #<issue or PR> — what differed (stand-in vs real) — how it was found`

## Lines

(none yet)
