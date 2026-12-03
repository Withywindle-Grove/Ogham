# New decision lines, waiting to be folded

A pull request writes its new `09` lines here, in its own file named after its branch (`/` becomes `-`): for example `docs/09-new/m5b-weather.md`. One line each, in 09's format: `- YYYY-MM-DD — [topic] Decision — Why`. Never add them at the end of `docs/09-decisions-log.md`: `npm run docs:check` fails when the log changes outside the fold.

A docs-sync pull request runs `npm run docs:fold`: it appends every waiting line to `docs/09-decisions-log.md` in date order and deletes the files here (this note stays). When: `.claude/README.md`, Saving CI minutes.

To find a decision, search `docs/09-decisions-log.md` and this folder.
