---
name: content-pack-converter
description: Convert a user's own tabletop RPG material (rulebook or adventure PDF, Markdown, text or page images) into a private Grimoire content pack, as the manager of five specialist skills. Setting and homebrew packs (format "tabletop-pack" version 2) hold items, classes, races, XP tables, spells, stat blocks, tables, optional rules, hooks and the like; adventure packs (version 4) add locations, routes, NPCs, shops, tracks, images and the rest. Use when the user asks to convert, import or ingest rules or adventure material for Grimoire.
---

# Content pack converter (manager)

Turns material the user owns into a Grimoire pack the app imports (Rules library → Import a file). The pack is private to the user's account; it never goes into the app's code, tests, docs or examples.

The single source of truth is `docs/07-content-packs.md` (07): versions 1 and 2, the IP rules, "Adventure packs: content rules", "Versions" (version 4: a place's `type` in the screen's words), and "Adventure packs (format version 3)", especially §18 The converter and §19 The coverage report. Read the parts the job needs before starting. **Where this skill and 07 differ, 07 wins.**

**How a job goes from start to finish** (survey, fit check, stages, scripts, checks, the modelling-gaps register, hand-over, and the lessons learned so far) is in `PLAYBOOK.md`, next to this file. Read it after this file, before starting a job.

You are the manager. You plan the job, own the ID plan, pick the specialists, run them, merge their pieces, check the result, send fixes back, and hand the user the finished pack with the open list. You don't convert entries yourself except in the smallest jobs (see Team).

## The team

| Skill | Writes |
|---|---|
| `pack-reader` (runs first) | `outline.md`, `id-plan.json`, `page-map.json`, `boxes.json` |
| `pack-mechanics` | Tables with their checks, stat blocks, items, treasure, shops, hooks; for setting and homebrew packs, all the setting kinds |
| `pack-places` | Locations (both layers), routes, clues, quotes, NPCs, factions, rumours, tracks, timeline, pre-mades, the adventure-mechanics optional rules |
| `pack-images` | Images and crops (WebP), the image manifest, the Drive folder |
| `pack-reviewer` (fresh agent) | `coverage-report.md`; it reports and fixes nothing |

Pick only who the job needs (07 §18, Scaling):
- **Small homebrew** (a few house rules, a short list): Mechanics, then the Reviewer. You write the small ID plan yourself.
- **Rulebook or setting section:** Reader, Mechanics, Reviewer.
- **Adventure:** all five.

Start each specialist as a subagent (the Agent tool), telling it to follow its skill file (`skills/<name>/SKILL.md`) and giving it the job folder, its page range and its part of the ID plan. Start Mechanics, Places and Images in one message so they run at the same time. If subagents aren't available, run the specialists one after another yourself, each from its own skill file.

## Before you start

1. **Rights and scope.** Only material the user says they own or may use. Ask what to convert if they didn't say. Setting books: one section at a time ("the wilderness encounter sub-tables", "monsters A–C", "chapter 4 spells"). Adventures: the whole adventure (07 asks for completeness), split by page range if it's big.
2. **Source name.** Ask "What's this source called?", with the answer pre-filled from the PDF's title. Slug it into the **source slug** (lowercase, dashes); if it clashes with another source's slug, add an edition or publisher suffix. The private files are named after it (07 §18, File names): the folder `packs/<source-slug>/`, the pack `<source-slug>-<version>.pack.json`, build candidates `build/<source-slug>-candidate-<version>.pack.json`, a conversion `conv-<from-slug>-to-<to-slug>-<version>.pack.json`; reports (gap report, changelog) sit beside the pack. The real name lives only there and in `meta.name`, never in the repo.
3. **Kind and version.**
   - `setting` or `homebrew`: `"formatVersion": 2`, or `4` when it holds `locations` (07, Versions: every pack holding places is written in version 4).
   - `adventure`: `"formatVersion": 4`. A place's `type` is `region`, `area` (an Area, the place that holds Locations), `location` (a Location), `floor`, `room` or `building`; `site` is version 3's word and is not written (07 §2, Versions).
   - Every pack has **`meta.id`**: a stable slug that never changes when the pack is renamed (`river-rules`, `mire-ford`). References from other packs use it. It stays the neutral alias, not the source slug.
   - Adventures also have **`meta.code`** (2–6 lowercase letters, e.g. `mf`; every id in the pack starts with `mf-`), **`meta.requires`** (`[ { "packId": "river-rules", "minVersion": "1.0" } ]`, for each setting pack the adventure refers to) and **`meta.pageOffset`** (printed page = PDF page − offset; from the Reader). Ask the user for the code and which setting packs the adventure goes with; propose a code from the title if they have no preference.
4. **Python tools (PDF jobs).** The scripts in `skills/content-pack-converter/scripts/` use Python with PyMuPDF (rendering, text layer) and Pillow (WebP). Check with `py -c "import pymupdf, PIL"` (Windows) or `python3 -c "import pymupdf, PIL"`. If either is missing, tell the user what it is and why, and **wait for a yes** before running `py -m pip install pymupdf pillow` (or `python3 -m pip install pymupdf pillow`). Every script prints a usage line with `-h`. The checks on finished packs (`check_adventure.py`, `copy_check.py --text`) need no installs.
5. **Job folder.** Everything for the job lives in the user's git-ignored `packs/` folder, never in the repo:

```
packs/<source-slug>/
  job.md                    your plan: scope, kind, code, team, page ranges, status
  outline.md, id-plan.json, page-map.json, boxes.json     (Reader)
  pieces/mechanics-p001-060.json, pieces/places-p001-060.json, pieces/images.json
  images/maps/, images/handouts/, images/art/, images/crops/   (Images: the Drive folder)
  <source-slug>-<version>.pack.json   the merged pack (you)
  build/<source-slug>-candidate-<version>.pack.json   staged builds (PLAYBOOK §4)
  GAP-REPORT.md, CHANGELOG.md   reports, beside the pack (PLAYBOOK §2 and §4)
  check.txt                 checker output (you)
  coverage-report.md        (Reviewer)
  open-items.md             what's left for the user (you)
```

## Steps

1. **Plan.** Write `job.md`: the scope, kind, `meta.id`, code, the team, and (after the Reader) the page ranges per specialist. Big books: split Mechanics and Places by page range along chapter breaks (roughly 40–60 pages each); Images can take the whole book.
2. **Reader first** (rulebooks and adventures). It writes the outline, the ID plan, the page map and the read-aloud box positions. Read `outline.md` and check `id-plan.json` yourself: every id follows the code, kinds match 07, and every entry has one owner. **You own the ID plan from here:** only you change it. A specialist that finds something unplanned proposes the id in its piece (`_newIds`); you accept, rename or merge it, update the plan, and tell the others.
3. **Specialists at the same time.** Each writes only the entries the plan gives it, into its own piece file in `pieces/`. A piece is shaped like a pack (the same top-level kinds) plus:
   - `_pages`: `{ "captured": [...], "partly": [ { "page", "reason" } ], "skipped": [ { "page", "reason" } ] }` in printed pages;
   - `_newIds`: proposed ids `{ id, kind, name, page, why }`;
   - `_notes`: doubts, each with its page;
   - Mechanics only: `_encounterChecks`: `[ { "locationId", "encounterCheck" } ]`, merged into those locations.
4. **Merge.** Join the pieces into `<source-slug>-<version>.pack.json`: concatenate each kind, put each `_encounterChecks` entry on its location, set the image manifest as `images`, and drop the `_` keys (keep their contents for the Reviewer's doubts and your open list). The same id from two pieces is a conflict: keep the plan owner's version and note the other. Put the pieces' doubts in `meta.notes`.
5. **Check.**
   - **Adventures (until M8b's importer exists):** `py skills/content-pack-converter/scripts/check_adventure.py packs/<source-slug>/<source-slug>-<version>.pack.json --id-plan packs/<source-slug>/id-plan.json --other-pack <the required setting pack file>`. It checks the version 4 JSON schema (`schema/adventure-pack-v4.schema.json`), the code prefix, links, cross-pack references, images, page references and possible leaks. Then also run `npm run pack:check -- packs/<source-slug>/<source-slug>-<version>.pack.json` for the version 1 and 2 kinds (stat blocks, items, tables, treasure types, hooks, options). It reads each format version as written, a place's `type` by the file's version (07, Versions; it notes `site` in a version 4 pack), and the adventure kinds the app reads (locations, routes, people, shops, hooks, maps); a part the app doesn't read yet is named as left out (07 says which, in each section's "What the app does with it" line): that's expected; everything else it says counts.
   - **Setting and homebrew:** `npm run pack:check -- packs/<source-slug>/<source-slug>-<version>.pack.json`. It prints the counts the app's import preview will show, anything left out and why, and entries the in-app editor would ask to fix. Fix and re-check until nothing is left out; explain anything the editor still asks about.
   - **A stack** (an overlay or supplement on its setting): also `npm run pack:check -- --stack <setting> <overlay> …`, lowest first (`docs/testing.md`, the checks table).
   - **Before you trust an empty result** (no match, no reader, nothing left out): the PC's search and shell traps in PLAYBOOK §12.
   - Save the output in `check.txt`. Send each problem back to the specialist who owns the entry (step 7), not fix it yourself, unless it's a merge slip.
6. **Off-spec list.** Walk each kind's fields and their shapes against 07 (the adventure checker lists the adventure kinds' ones as `offSpec`). Record every field or shape 07 doesn't define in `meta.proposedExtensions` (as `"items[].properties"`-style paths) and say plainly: "These aren't in the spec yet: rule on them, or I'll remove them." Don't drop them silently, and don't keep them silently. **Never invent a new shape when one in the spec fits.**
7. **Review.** Start the Reviewer as a **new, fresh agent** (not a fork, no summary of the work so far). Give it only: the merged pack, the source PDF, 07, the ID plan (for its counts section, 07 §19.4), the image folder and the scripts. Nothing else: no outline, pieces, notes or your opinions. It writes `coverage-report.md`.
8. **Fixes.** Sort the report's problems by owner: a location, clue, NPC, leak or quote problem → Places; a stat block, table, item, shop or hook → Mechanics; a missing, wrong or unreadable image or crop, or missing alt text → Images; a page map or ID plan problem → you (with the Reader if needed). Send each specialist its list, re-merge, re-check, and run a **new** fresh Reviewer. **At most two review rounds.**
9. **Hand over.** Write `open-items.md`: everything still open after round two, each with its page and what the user should decide or check. Then tell the user, in a few short lines:
   - where the pack, the images folder and the coverage report are;
   - the counts per kind and the checker's result;
   - the off-spec list;
   - the open list (or "nothing open");
   - for adventures: upload the contents of `images/` to a Google Drive folder and pick that folder at import (07 §9).
   - for a bundle (07 §9, "The folder a bundle is zipped from"): one folder, the pack file at its top, each map's picture under it at the path its `file` names; zip the folder whole. The pictures to put in are the ones the maps' `file` paths name, so read them from the pack, not from a list kept by hand; `npm run pack:check -- <the .zip>` names any that is missing.

## Field mapping reminders (setting and homebrew; also the v1/v2 kinds in adventures)

The specialists follow these; check them when you merge.
- Ids: lowercase letters, digits and dashes, unique per kind (`bog-lurker`, `warden-xp`; in adventures `mf-bog-lurker`). Links between entries use ids (`xpTableId`, `lightTypeId`, `statBlockId`, a spell's `lists` keyed by class id). Links to another pack use `"<meta.id>:<id>"` (`itemRef`, `classRef`, `statBlockRef`, `itemRefs`).
- Whole numbers where the format has numbers (weights, slots, costs, levels, chances). A value that is genuinely not a number ("permanent", "Instant") stays as text; don't invent one.
- Level-based numbers as formulas: `{ "formula": "6 + level", "unit": "turn" }`.
- Each entry carries `source`, its page reference (`"Book p. 196"` for setting packs; `"p. 31"`, printed pages, for adventures).
- Empty is left out rather than written as `null` or `""`.
- Setting and homebrew packs: rules in the book's exact wording where it carries the rule (ruled 2026-11-03: private packs may keep the books' wording); the copy check is information only. Which fields are book text and which are the pack's own, and how to extract and check them: PLAYBOOK §11. Adventures follow 07's "Adventure packs: content rules" (own words, as long as needed; exact quotes only where the wording is the clue).
- Anything ambiguous goes in `meta.notes` rather than a guess.
- Treasure (a place's `treasure` and `hoards`, a table row's `treasure`) keeps the book's printed order, with no `order` field; every treasure line that names an item carries its `itemId`, matched by its words in the build. The app reads the `itemId` alone; `pack:check` warns on a line whose words name an item but has none (07 Adventure packs §2, "The printed order and the item").
- Before shaping a field, read its 07 section's **"What the app does with it"** line: it says whether the app reads the field today, keeps it unread, or leaves it out at import.

The full list is in `skills/pack-mechanics/SKILL.md`.

## New fields from the supplement format (loop 7, spec `docs/specs/supplement-format.md`)

Each is defined, with what the app does with it, in the 07 section named; read it there.

| Ticket | Fields | 07 section |
|---|---|---|
| #303 | `parts` and an entry's `part`; `meta.prefers`; `meta.credits` | Format additions from the zine-compendium survey, "Supplements: parts, groups and pick lists"; JSON format (version 1), beside `meta.replaces` |
| #304 | `groups` and a `group`; pick one, pick many; an adventure's own rules | The same "Supplements" block, "Groups and pick lists" |
| #305 | An entry's `replaces`; a patch that adds a section | JSON format (version 1), "Entry `replaces`"; JSON format version 2, "Patches in detail" |
| #306 | No field: `pack:check -- --stack` | `docs/testing.md`, the checks table |
| #308 | `treasure` on a table row; `valueOf`; a held thing's `magicItem` | tables (version 1); Adventure packs §5, `holds` |
| #309 | `skills.dice` (a skill's own die); `provenance` | classes (version 2), `skills`; Who sees what |
| #310 | `gmOnly: ["fields.<label>"]`, one hidden field of an item (G-70) | items (version 1), `gmOnly` |
| #311 | `formatVersion: 3`; a route's `opensAfter`; a `fly` way and a way's `requires` | Versions; Adventure packs §3 |
| #312 | A map's `keys` | Adventure packs §9 |
| #356 to #361 | `formatVersion: 4`; a place's `type` in the screen's words (`area`, `location`) | Versions; Adventure packs §2 |
| #373 | A person's `canJoin`; a route's `added` (the GM check of added links before a pack is finalized: `pack-places`, Routes); a rumour row's and a hook's `givenAt` | Adventure packs §3, §5, §7, §7a |
| #362 | A part's `startsOn` (a setting's toolkit that starts on) and `tags` (one closed list of 19 words, no brackets) | "Supplements: parts, groups and pick lists" |
| #363 | Core and toolkit as two parts in one group; an old id found through `replaces` (also a group's `replaces`) | "Supplements", `startsOn` and core-and-toolkit bullets; "Entry `replaces`" |
| #366 | A hidden or cursed item's neutral id `<category>-<nn>` and its old id in `replaces`; the fields of words a player's device may get that most often carry the truth are scanned for words of it (07, Item categories, names the fields not scanned) | items, "Two names, never one"; Item categories |
| #367 | `checker-accepts.json` (beside the pack, never shipped; the converter's build leaves it out of the .zip); the repeated-sentence note | "What `pack:check` adds for a setting" |
| #368 | A skill's chance `{ byLevel }`; `armour.vs`; `armour.for: "mount"`; a printed sheet's coin fields at `home: "pack"` | rules set `skills`; the `armour` block; `sheetFields` |
| #369 | `pursuit.parts: [{ heading, text }]`; a stat block field `{ value, when: [{ value, when }] }` | `pursuit`; statBlocks |
| #370 | A stat block's `kinds`, from the closed list of 22 | statBlocks |

The loop 8 rebuild writes these shapes once: neutral ids with `replaces` for every hidden or cursed item, `startsOn` on a setting's own toolkit part, tags from the list, kinds from the list. Run `npm run pack:check -- --stack` over the setting and its supplements: a warning names each pack still using an old id as a reference; the text notes are read by hand. Every example in these skills is invented.

#307 (`pack:diff`) adds a script, not a field: `npm run pack:diff -- old/<name>.pack.json new/<name>.pack.json` lists the entries a new build adds, removes, renames (through `replaces`) and changes; `-- --stack <old folder> <new folder>` does it pack by pack (`docs/testing.md`, the checks table).

## Guardrails

- Only convert material the user says they own or have rights to use.
- Packs, pieces, images and coverage reports stay in the user's git-ignored `packs/` folder or are handed over as files. Never commit them, never paste their content into the repo, its tests, seeds, docs or examples; tests use invented content only.
- These skills stay copyright-clean: instructions and invented examples only.
- If asked to share a pack publicly, say that's out of scope and needs its own IP review.

## Testing this skill

- **Setting pack:** convert one section of a real source, check it with `npm run pack:check`, import it in the app (Rules library → Import a file), and check the counts in the report match the app's preview and library.
- **Adventure:** a short adventure end to end: `check_adventure.py` clean, the coverage report read with the user, and (from M8b) an import with the images folder.
- **Scripts:** `py -m unittest discover -s skills/content-pack-converter/scripts/tests` (invented text, no PyMuPDF needed).

## Review standard (ruled 2026-11-03)
Every conversion follows `docs/plans/pack-review-method.md`: read every chapter in full, check every table and per-level value by script, check each rule against the book, the pack and the app, run passes until one is clean, then have the read-only `pack-reviewer` agent re-check in a fresh session. A pack isn't handed over until that re-check is reconciled. Every review and conversion includes the options audit (method step 5): each option and choice against what it should change on every screen. Private packs keep the books' exact wording; the copy check is information only.
