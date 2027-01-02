# New decision lines, waiting to be folded

A pull request writes its new `09` lines here, in its own file named after its branch (`/` becomes `-`): for example `docs/09-new/m5b-weather.md`. A ticket's builder names it after the ticket instead (`ka-3-change-paragraph.md`), whatever its branch is called (retro of the kindred abilities line, finding 9). One line each, in 09's format: `- YYYY-MM-DD — [topic] Decision — Why`. Never add them at the end of `docs/09-decisions-log.md`: `npm run docs:check` fails when the log changes outside the fold.

A docs-sync pull request runs `npm run docs:fold`: it puts every waiting line into `docs/09-decisions-log.md` under its date's heading (the log reads newest first; a new date's heading is made at the top) and deletes the files here (this note stays). When: `.claude/README.md`, Saving CI minutes.

To find a decision, search this folder, `docs/09-decisions-log.md` and its archives (`docs/09a` to `docs/09d`).
