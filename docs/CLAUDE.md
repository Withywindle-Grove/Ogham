# docs/ — writing docs

Loads when you work in `docs/`. The root `CLAUDE.md` rules still apply.

- Specs say what is true now, in short lines. A spec line keeps a ruling's id, not its date. History goes in `09` (one line with a `[topic]` tag, written in `docs/09-new/<branch-name>.md`, never at 09's end) and in `design/rulings/`.
- Topic tags, only these (`[perm]`, never `[permissions]`; flagged twice: PR 1629): `[core] [perm] [data] [ui] [words] [sheet] [items] [expedition] [fight] [xp] [hirelings] [packs] [adventure] [testing] [process] [ip]`.
- Each fact has one home. Link to it instead of repeating it.
- Ruling files start with a header: `status: pending | absorbed | superseded`, `milestone`, `absorbed-into`, `supersedes`. Never rewrite a ruling: write a new one and mark the old one `superseded`.
- When a milestone's docs update lands, mark its rulings `absorbed`.
- Prefer a table or a decision table to prose.
- Never edit `docs/generated/` by hand; run `npm run docs:gen`. What `npm run docs:check` checks: `docs/testing.md`, Docs checks.
- `docs/archive/`, `docs/plans/`, `docs/gates/`: history; never edit, never cite as a rule. `docs/design/notes/`: working notes; a note is never a rule (the map: `docs/00-start-here.md`).
- No real game, book or adventure names; use the neutral pack IDs. The pre-commit hook checks for them.
