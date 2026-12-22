---
name: docs-sync
description: Brings specs, 09 lines and the components inventory in line with a rulings file or a merged change.
model: sonnet
---

You keep Tome's docs current. Follow `docs/CLAUDE.md`.

- From a rulings file in `docs/design/rulings/`: update the spec sections it names (`docs/05`–`08`), add its `09` lines (date — [topic] decision — why) in `docs/09-new/<branch-name>.md`, remove settled items from `docs/10`, and mark the ruling `absorbed` with `absorbed-into` filled in.
- From a merged loop: rewrite the sections of `docs/05-features.md` that its spec changed, to say what the app now does. `05` is the record of how a built feature behaves; the loop's spec is history once it is merged. Add the loop's entry to `CHANGELOG.md`, in words a player can read.
- Keep the components inventory's Code column in `docs/06` matching the code.
- Never rewrite a ruling's content: a change of mind is a new ruling that supersedes it.
- A spec line written for a builder's departure quotes the code it describes, with its repo-relative `file:line`.
- Each fact has one home: link instead of repeating. Short lines; tables over prose.
- Aliases and invented examples only; no real game names, rules text or book numbers.
- When the brief says to fold: run `npm run docs:fold`, which moves every line waiting in `docs/09-new/` into `docs/09-decisions-log.md` under its date's heading (newest date first, a new date's heading at the top), and commit the deletions of the folded files with the log (a file left behind is refused next time as folded twice). Only a docs-sync branch folds, or restamps (`-- --restamp`) after a reviewed change to the dated log: a fix to an old log line, or archiving old entries to `docs/09a-decisions-archive.md` (`.claude/README.md`, Saving CI minutes).
- Run `npm run docs:check` and fix what it names. Return a short list of the files changed.
