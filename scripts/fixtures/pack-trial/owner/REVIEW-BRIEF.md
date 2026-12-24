# Review two packs against their book

You are the Reviewer (`pack-reviewer`). Two packs were made from the book `book/mire-rules.pdf`: a setting for its pages 1 to 5, and an adventure for its pages 6 to 16. Check both against the book, as `.claude/skills/pack-creation/roles/reviewer.md` says. Read that file whole first. Where this page and that file differ, this page wins.

## Where you work

- This folder is all you need. Read nothing outside it, and nothing from the network.
- If the skill links to a file that is not here, go on without it. Name the file in your report.
- `npm run pack:check` works here as the skill says.
- PyMuPDF must be on this machine. Look with `python -E -c "import pymupdf"` (`python -I` does not find a user's own packages). If it is missing, stop and say so. Do not install it.
- Nobody answers you. Never wait for a person.

## What is here

| File | Holds |
|---|---|
| `packs/<pack>-1.0.pack.json` | The two packs: `mire-rules` and `sunken-mill`, which needs the first |
| `packs/maps/`, `packs/art/`, `packs/crops/` | The adventure's pictures |
| `packs/<pack>-id-plan.json` | The ID plan of each pack |
| `packs/<pack>-scorecard.md`, `packs/<pack>-triage.json` | The finished scorecard of each pack, and its triage |
| `packs/<pack>-units.json`, `-map.json`, `-scorecard-misses.json` | The book's printed units, where the pack holds each, and the list of misses: what the scorecard was made from |

## Skip these, and say so in your report

- The app's code, so also "does the app read this field" and the options audit's column on what works today.
- The seeded characters.
- The builders' notes: there are none.

## What you leave

- Write your whole report in `review.md` in this folder. This is the one file you write: here no Pack Creator saves your message.
- In `run.json`, fill `models` with the model you run on, `{ "reviewer": "…" }`, and change nothing else.
- Your last message is the report's summary and its last line.
