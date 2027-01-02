# supabase/ — database

Loads when you work in `supabase/`. The root `CLAUDE.md` rules still apply.

- The order for a migration (`docs/testing.md`, The test database):
  1. Test it on a local database of its own, in a cloud thread or on Francis's PC: `npm run db:local -- start --slot <n>`, then `npm run test:db`. After a change to the migration: `npm run db:local -- reset --slot <n>`.
  2. Once per loop, before sitting C, Home One (never a builder) puts the loop's migrations on the test project: `npm run db:push:test` lists them, `npm run db:push:test -- --yes` applies them from an agent's shell (without `-- --yes` it applies nothing there; at a terminal it asks). Before `-- --yes`, check that the list holds only this branch's migrations. Then `npm run test:db` there: one test file at a time, except Home One's whole run before sitting C.
  3. The main project, on Francis's PC: `npm run db:backup`, then `npm run db:push:main -- <migration file> … [--include-all] [--accept-overlap=<file>:<later file> …]`. It runs the checks, the push, `db:types` and the security advisor, lists MAIN's migrations and prints one report. Claude may run it only in manual mode, with Francis approving the prompt, after `npm run db:backup` in the last 30 minutes; a hook blocks any other mode (`docs/testing.md`, Backups). Never type `npm run db:push`: it skips those checks.
- Never edit an applied migration (anything in `migrations/` that's on `main`, or applied to either project); fix forward with a new one. A Claude Code hook blocks edits to migrations already on `main`. One that reached only a local database may be edited: `npm run db:local -- reset --slot <n>` rebuilds it.
- A migration that drops, renames or deletes data needs Francis's explicit OK first, with what it removes said in plain words.
- Hidden data is enforced here, with row-level security: other players' purses, monster HP and GM notes never reach a client that can't see them. After any change to policies, regenerate `docs/generated/visibility-matrix.md` with `npm run docs:gen` (`npm test` fails until you do).
- Never put a secret key (`sb_secret_…`) in code, docs or chat. `docs/testing.md` ("Which keys live where") says where the keys live.
- Security advisor: `npx supabase db advisors --remote`.
- A migration that redefines `private.undo_body`, `private.log_change`, `public.import_pack` or `public.undo_request` starts from that function's newest definition and carries `-- builds on: <function> from <previous migration file>` for each; `npm run check` fails without it (rvw-7, `docs/testing.md`).

## Things Claude gets wrong

- SQL that compares ids or names with app input trims with `private.stock_trim`. The check refuses only one-argument `btrim`, so no trim at all, `trim(x)`, `ltrim(x)` and `rtrim(x)` pass it (flagged twice: #481, #1062).
