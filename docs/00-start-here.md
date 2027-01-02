# 00 — Start here: the map

Claude Code starts from `CLAUDE.md`; this page is the map of every folder. It is also the first page for anyone else who picks up the project.

## Who does what

- Roles and models: `.claude/README.md` (Roles and models).
- The loop, from an intent to a merged pull request: `.claude/README.md` (The build loop; Skills, for its steps).
- Francis is the owner, GM and product designer: he makes every ruling and writes no code.

## Where things are

- **Names:** the app is **Tome** (2026-11-07). This repository is Ogham. The earlier repository, also called Tome, is frozen and read-only: "Tome" in a task means the app unless it names the old repository.
- **Current rules:** the specs, `docs/01`–`08`, `10`, `11`, `12`. **Why:** `docs/09` (by `[topic]`), then `docs/design/rulings/`. **Pictures:** `docs/design/r1/` and `docs/design/mockups/index.md`.
- **Plan:** `docs/08`. There's also a readable roadmap in Claude Docs ("Nemeton roadmap"), kept in step with 08. Milestone dates are on Google Calendar.
- **Private:** `packs/` on the PC (packs, build scripts, design notes, the name map and denylist) and Drive `Grimoire/` (Design, Test Files, build zips). Nothing private ever goes into the repo. The repo names packs only by neutral ID: `classic-advanced`, `fae-woodland`, `fae-woodland-region`, `conv-fae-woodland-to-classic`, `valley-town-adventure`, `monster-overlay`, `slot-test-homebrew`, `zine-compendium` (a compendium of optional rules, spells and town material that leans on a base setting), `zine-collection` (the same compendium rebuilt from all its issues on the rebuilt setting, beside the old one), `raiding-keep` (an island keep adventure rebuilt from its whole book on the rebuilt setting, beside the old `island-keep-adventure`), `byzantine-dungeon` (a dungeon adventure in several volumes), `deathcaster-class` (a supplement adding a single class); private folders and files carry the source's slug (the pack creation skill, [Intake](../.claude/skills/pack-creation/SKILL.md#1-intake)), and the private map from ID to folder is `packs/README.md`.
- **Design agent working files:** `docs/design/notes/` (dry runs, session records) and `docs/design/mockups/`. Private drafts that hold pack content stay in `packs/_design/`.

## The map

A name with no folder in front is in `docs/`. Live: what is true now, kept current. History: read only, never a rule.

| Folder or file | Holds | Live or history |
|---|---|---|
| `01` to `08`, `10`, `11`, `12` | The specs (the index is in the root `CLAUDE.md`) | Live |
| `09-decisions-log.md` | Standing rulings, and the log from 2026-12-28, newest first | Live |
| `09-new/` | New `09` lines that wait for the fold | Live |
| `09a-decisions-archive.md`, `09b-…`, `09c-…`, `09d-…` | The log before 2026-10-22; from then to 2026-11-26; to 2026-12-12; to 2026-12-27 | History |
| `testing.md`, `pack-checker.md` | Testing rules; the pack checker's checks | Live |
| `agents/` | Where tickets and the domain live | Live |
| `generated/` | Command and visibility references, made by `npm run docs:gen`, never edited by hand | Live |
| `intents/` | What Francis wants, in his words: the start of a loop; its status line says whether it is done | Live |
| `specs/` | One spec per loop | Live until built, then the loop's record (`05` says how a feature behaves) |
| `design/r1/` | The R1 design of record (its `README.md`); where it and the written docs differ, the docs win | Live |
| `design/mockups/`, `design/built/` | Approved mockups, one row per picture in `index.md`; pictures of built screens | Live |
| `design/look.md`, `design/look-checklist.md` | The look on one page, the newest rule for every screen; the twelve questions for a picture | Live |
| `design/rulings/` | One file per sitting of rulings; `process-loop-2026-11-27.md` made the build loop | Live (a ruling is never rewritten) |
| `design/notes/` | The design agent's working notes | History (the rulings and specs win) |
| `reviews/`, `health/` | Review reports; project review reports | Live |
| `diagrams/` | The command flow and the fight flow | Live |
| `gates/` | Closed gate lists | History |
| `plans/` | Plans of the work before the build loop (none new from 2026-11-28); `plans/app-sweep.md` is still the running list of the app sweep | History, that list apart |
| `testing/` | Per-branch test lists (not used from 2026-11-17) | History |
| `archive/` | Old pieces, among them the closed gate checklists (its `README.md`); cited only as history | History |
| `REVIEW.md` (the root) | What a review checks, and what counts as Important | Live |
| `CHANGELOG.md` (the root) | What changed, in words a player can read | Live |
| `.claude/README.md`, `.claude/agents/`, `.claude/driver/`, `.claude/skills/README.md` (the root) | The build loop, roles, models, seats and budget; one file per agent; one file per stage of a loop; the skills and who starts each | Live |
| `.claude/skills/pack-creation/` (the root) | How a pack is made from a book (private packs stay in `packs/`, never committed) | Live |

## How the docs stay healthy

- A rule an agent must obey is in `CLAUDE.md` (universal rules), a folder's `CLAUDE.md` (local rules, `docs/CLAUDE.md` among them), `.claude/` or `testing.md`, or a hook or CI check enforces it.
- The decisions most likely to be re-proposed are in `docs/09-decisions-log.md` (Standing rulings), and the code carries comments pointing to their `09` line.
- After a major restructure of the docs, a private docs exam is run: a fresh agent has to answer from the docs alone. If it misses, the doc that caused the miss gets fixed.
