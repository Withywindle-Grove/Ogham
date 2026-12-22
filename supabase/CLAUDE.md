# supabase/ — database

Loads when you work in `supabase/`. The root `CLAUDE.md` rules still apply.

- The order for a migration (`docs/testing.md`, The test database):
  1. Test it on a local database of its own, on Francis's PC (a cloud thread runs no database command): `npm run db:local -- start --slot <n>`, then `npm run test:db`. After a change to the migration: `npm run db:local -- reset --slot <n>`.
  2. Once per loop, before sitting C, Home One (never a builder) puts the loop's migrations on the test project: `npm run db:push:test` lists them, `npm run db:push:test -- --yes` applies them from an agent's shell. Then `npm run test:db` there.
  3. The main project, on Francis's PC: `npm run db:backup`, then `npm run db:push:main -- <migration file> …`. It runs the push, `db:types` and the security advisor itself. Never type `npm run db:push`: it skips those checks.
- Never edit an applied migration (anything in `migrations/` that's on `main`, or applied to either project); fix forward with a new one. A Claude Code hook blocks edits to migrations already on `main`.
- A migration that drops, renames or deletes data needs Francis's explicit OK first, with what it removes said in plain words.
- Hidden data is enforced here, with row-level security: other players' purses, monster HP and GM notes never reach a client that can't see them. After any change to policies, regenerate `docs/generated/visibility-matrix.md` with `npm run docs:gen` (`npm test` fails until you do).
- Never put a secret key (`sb_secret_…`) in code, docs or chat. `docs/testing.md` ("Which keys live where") says where the keys live.
- Security advisor: `npx supabase db advisors --linked`.
- A migration that redefines `private.undo_body`, `private.log_change`, `public.import_pack` or `public.undo_request` starts from that function's newest definition and carries `-- builds on: <function> from <previous migration file>` for each; `npm run check` fails without it (rvw-7, `docs/testing.md`).
