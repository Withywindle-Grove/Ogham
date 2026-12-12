## #1215: the log-Undo check no longer counts a shared word

Model: Sonnet 5.5 (claude-sonnet-5-5).

- The check (`scripts/log-undo-coverage.mjs`) no longer counts an export name used as a field or property (`{ recharge: 1 }`, `line.recharge`) as naming the command.
- `inventory.recharge` is back on the waiting list (`scripts/log-undo-waiting.mjs`); no real test undoes a recharge from the log.
- New test of the #1200 case, committed first as `it.fails`, then made to pass. No other test changed.
- `docs/testing.md`: one line says what counts as covered.
- Not tested: the database run of the same check (`supabase/tests/m3-health.test.ts`); no database in a cloud thread. It reads the same list and function, so it should agree.
- Fragile: still a text match. A bare word used as a plain argument would still count.
- No migration, no database command.
