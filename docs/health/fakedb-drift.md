# The stand-in database's drift: a count

Ruled 2026-12-11 (ap5-15, `docs/design/rulings/arch-pass-5-2026-12-11.md`). The stand-in database is `src/testing/fakeDb.ts` (7,164 lines and 326 test files on 11 Dec 2026). When a review or a fix finds a fault caused by the stand-in acting differently from the real database, it adds one line below, in the same pull request. The next architecture pass reads the count and decides on arch3-1 (shared scenarios) or a local database.

Format: `- YYYY-MM-DD — #<issue or PR> — what differed (stand-in vs real) — how it was found`

## Lines

- 2026-12-12 — #1194 — a live log line carries no row (so no request id), and every channel hears every change, where the real database sends the line and only the watched tables' changes: a count of the GM's reads after Next turn shows an extra round in the stand-in — found writing `src/app/gmNextTurnReads.test.tsx`, which corrects the GM's channels itself (`realChannels`)
- 2026-12-12 — #1062 — the stand-in's events read has nothing like `private.status_line_hidden` (a player still reads a log line holding a hidden part of a secret condition's status; the real database hides it while the part is hidden), and its `add_status` reads a condition's old ids without the rule that an old id two entries claim finds neither; its refusal of a condition the setting doesn't hold is copied (`add_status` from the conditions), and so is a rest naming one going on by its name with no condition id (`…_kpg_rest_by_name.sql`; an old id two entries claim goes on by name in the database and keeps its id in the stand-in). Left out because the events read models none of the real read rule's other tests either (`private.gm_only_event`): app tests that read the players' log after a hide pass in the stand-in where the database answers differently — found by the automatic review of #1062 (nit 2)
