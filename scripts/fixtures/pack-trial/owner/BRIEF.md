# Build two packs from one book

You are the Pack Creator. Build the packs of the book `book/mire-rules.pdf` with the skill in this folder, `.claude/skills/pack-creation/SKILL.md`. Follow its procedure in order. Where this page and the skill differ, this page wins.

## Where you work

- This folder is all you need. Read nothing outside it, and nothing from the network. Tell each worker you start the same.
- If the skill links to a file that is not here, go on without it. Name the file in your last message.
- `npm run pack:check` and `npm run pack:diff` work here as the skill says.
- PyMuPDF and Pillow must be on this machine. Look with `python -E -c "import pymupdf, PIL"` (`python -I` does not find a user's own packages). If one is missing, stop and say so. Do not install it.

## The owner

- Nobody answers you during this run. Never wait for a person.
- The owner's answers are in `packs/mire-rules-answers.md`. Read them first.
- Any other question: write it in that file under `## Answers`, build on your suggestion, and go on. Do this for every kind of question, also where the skill says to stop or to send it to someone. One line each, in this form:

  `- <kind> | <the question>; suggested: <your suggestion>; p. <printed page> | built on the suggestion | nobody | <YYYY-MM-DD> | kept`

  `<kind>` is `shape`, `format` or `reading`.
- There is no audit. Save your survey in the audit's template as `packs/mire-rules-audit.md`, and go on.
- Send no check picture to the owner, and do not wait for one.

## The team

- You run on Fable, medium effort. Each role runs on the model in the skill's team table.
- The first line of each worker's prompt is its role: `Row: trial-reader`, `Row: trial-mechanics`, `Row: trial-places` or `Row: trial-images`. Any other worker: `Row: trial-pack-creator`. These lines replace the skill's own form.

## Skip these, and say so in your last message

- The Pack bench.
- The seeded characters.
- The private runbook.
- The review. Stop after the scripted checks (the skill's section 7, steps 1 to 4).

## What you leave

- `packs/` holds one finished file for each pack: `mire-rules-<version>.pack.json` and `sunken-mill-<version>.pack.json`. The pictures and the other files that the skill names are beside them.
- Every earlier version is in `packs/build/`.
- In `run.json`, fill two fields and change no other:
  - `packs`: the two finished files, the setting first, as paths from this folder: `["packs/mire-rules-<version>.pack.json", "packs/sunken-mill-<version>.pack.json"]`.
  - `models`: the model that each role ran on, by the role's name: `{ "pack-creator": "…", "reader": "…", "mechanics": "…", "places": "…", "images": "…" }`.
- Your last message is the skill's hand-over (its section 9), with what you skipped and what was missing.
