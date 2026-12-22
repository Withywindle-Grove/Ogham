---
status: pending
milestone: the Scene redesign (from the game of 20 Dec 2026)
absorbed-into: —
supersedes: —
---

# The Scene redesign, sitting A: what comes from a pack (2026-12-21)

The design sitting of 21 Dec 2026 redrew the GM's Scene page (header, tiles, place card, encounter run, sheets). Its full record, item by item, is in the private notes repository: grimoire-notes `scratch/scene-sitting/STATUS.md` (branch `claude/project-thread-qocs4l`), with its drawings. The spec of the loop carries the whole sitting. **This file records only what the packs must hold**, because Francis asked that it be written down before the packs are rebuilt (2026-12-21, 17:30 UTC): "We'll update the packs when usage resets. For now make sure it's clearly recorded in documentation and that the pack creator skill is updated."

The field names are not set here. The loop's spec sets them in 07; until then a pack builder records what this file asks for in the pack's runbook and audit, and builds the fields when 07 names them. Each change has its row in `docs/11-modelling-gaps.md` (G-304 to G-312).

## Approvals

- The table "Where each piece of the GM Scene comes from": approved by Francis, 2026-12-21 17:30 UTC.
- The single item sheet, the magic item states, the magic spark: approved 2026-12-21 17:22 UTC (spark ruling 17:16 UTC).
- The creature sheet (stat line tap) with Fight: approved 2026-12-21 17:24 UTC. The creature picture that the GM shares with the players: approved 2026-12-21 17:30 UTC, with no circle around the eye (17:27 UTC).
- The NPC sheet: approved 2026-12-21 17:10 UTC.

## Rulings

- **srp-1** The place card shows **only the book's own words** ("From the book"), with the app's actions laid on top: rows and boxes the GM can show with the eye, box taps, table rows. There is no book-mode switch, and the app's rewritten pieces go (sitting, 05:28 UTC). Bold or underlined words in place text are emphasis only, never tappable (12:41 UTC).
- **srp-2** Each box has **one action** on tap. A Danger box starts its encounter. A creature's stat line, in an inner box at the foot of the Danger box, opens the full **creature sheet**: the pack's creature box word for word, and one Fight button.
- **srp-3** An **NPC sheet** shows the pack's NPC box word for word, then what the NPC carries as item rows (each with Give), then Fight and Hire.
- **srp-4** An **item sheet** shows the pack's item box word for word, then Destroy (Undo, no confirm) and Give.
- **srp-5** A **magic item** is split into rows: its true name and each property. The GM sees every row and shows each one to the players with the eye. Until its name row is shown, the players see the item's plain face name (example: "green glass dagger").
- **srp-6** Once at least one row of a magic item is shown, the app's magic spark (MG-4) stands before the item's name. The pack gives nothing for this.
- **srp-7** A creature (or an NPC) may have a **picture**. It sits at the top of its sheet, with the eye on its corner (no circle). When the GM shows it, it pops up on the players' Scene as a tile above the place card, picture only, no words; one tap puts it away.
- **srp-8** A **treasure hoard** is every item and coin at a place. The pack splits stacks by kind (4 swords, 4 daggers, 1 cutlass), and each stack splits per unit when given.
- **srp-9** **Knowledge** and **Rules** of the area and region the party is in are the book's own words. The encounter rule is also given in a form the app can count (how often, what die), with its modifier tables. Rules are set at each level: setting, region, area, location; the narrowest wins.
- **srp-10** **Ways on** between places carry their travel times per exploration mode (Dungeon, Wilderness, Waterborne).
- **srp-11** The GM's **notes** are the GM's own words only. A pack never fills them. A quote or source the import used to put in a place's notes moves out: the source citation goes to the foot of "From the book", and a quote the book text already holds is dropped.

## Where each piece of the GM Scene comes from

Key: **Adventure pack** = the adventure's pack (places, book text, maps, tables). **Setting pack** = the rules pack (calendar, light, weather, encounter procedure). **App** = worked out or stored by Tome. **GM** = typed, chosen or tapped by the GM (players where said).

### Header

| Piece | Source | Notes |
|---|---|---|
| Session X, turn Y | App | Counts sessions and turns. |
| Time diagram (sun or moon on the arc) | App + setting pack | The app keeps the clock; the setting pack gives day and night hours. |
| Day N, D Month | App + setting pack | The setting pack names the months. |
| ! notices | App | Things waiting for the GM. |
| ⋯ menu (expedition, session, Rest, Grant XP) | App | Rest rules from the setting pack; off where the Rules sheet switches Resting off. |

### Right column tiles

| Piece | Source | Notes |
|---|---|---|
| Caller tile, Elect a caller | GM | The app lists the party. |
| Notes | GM | Never filled by a pack (srp-11). |
| Weather tile | Setting pack (an adventure pack may replace it) | The GM rolls off the app and taps the row. Rolled at the start of each day and each session. |
| Light tile (underground only) | App + setting pack | Lights carried and burn times. |
| Encounter tile glow | App | When a check is due, by the narrowest encounter rule. |
| Encounter sheet: Table, Location | Adventure pack | The table for the place; the creatures and NPCs at the place. Ad-hoc later. |
| Run sheets (Surprise, Distance, Initiative, Reaction) | Setting pack + App + GM | Rule text from the setting pack; the app picks the exploration mode and the best modifier; the GM taps the result. |
| Encounter panel (creatures, treasure) | Adventure pack | Start encounter and Done are the app's. |
| Resolve encounter: XP | Adventure pack + GM + App | Creature XP from the pack; additional XP by the GM; shares by the campaign's rules. |
| Resolve encounter: treasure | Adventure pack | Items on the foes not yet given. |
| Map | Adventure pack + App | The map file from the pack; where the party stands from the app. |
| Marching order | App | The GM or players drag; lights from the app. |
| Region: Knowledge | Adventure pack | The book's words for the area and region the party is in; the eye shows them to players. |
| Region: Rules | Adventure pack + GM | The book's rules for the area and region; the Encounters and Resting switches are the GM's. |
| Move on: Next turn | App + setting pack | Turn length by exploration mode. |
| Move on: Travel | Adventure pack + App + players | Ways on and their times from the pack; the mode from the app; the caller's ask from the caller's player. |
| Resume tile (between sessions) | App | |

### Left: the place card and its sheets

| Piece | Source | Notes |
|---|---|---|
| Breadcrumb, Areas and Locations sheets | Adventure pack | Map-key numbers and letters from the pack; "Party here" from the app. |
| Title | Adventure pack | |
| Read-aloud, ➽ rows, ▸ sub-lists, boxes | Adventure pack | The book's words, with anchors for rows, boxes and tables (srp-1). |
| Eye (shown to players) | GM | The app stores what is shown. |
| Danger box tap: start the encounter | Adventure pack + App | |
| Rule box tap: its effect (e.g. Who slipped?) | Adventure pack + App + GM | The GM picks who. |
| Table tap: its rows; row tap: its effect | Adventure pack | The GM rolls off the app. |
| Treasure hoard and Give | Adventure pack + App + GM | The pack splits stacks; the app tracks what is left; the GM gives (party, hirelings, animals, stash). |
| NPC sheet (box tap): box, Carries, Fight, Hire | Adventure pack + App + GM | The pack gives the NPC's gear as item stacks; Fight starts the encounter; Hire is the GM's. |
| Item sheet (box tap): Destroy, Give | Adventure pack + App + GM | Destroy has Undo, no confirm. |
| Magic item rows and their eyes | Adventure pack + GM | The pack splits the item into rows (name, each property) and gives the plain face name. The GM shows each row. |
| Magic spark before the item's name | App | Shown once any row is shown to players. |
| Creature sheet (stat line tap) and Fight | Adventure pack + App | The full creature box, word for word. |
| Creature picture and its eye | Adventure pack + GM | The picture file from the pack; the GM shows it; the app puts the picture tile on the players' Scene. |
| Source citation (foot of the book text) | Adventure pack | |
| Reading ahead, Relocate | App + GM | |

## What the pack format must add

| # | Change | Ruling | Gap |
|---|---|---|---|
| 1 | Rows, boxes and tables anchored inside the book's own words of a place (`gm.text`), so the app lays its actions on them | srp-1, srp-2 | G-304 |
| 2 | Knowledge of an area and a region kept word for word | srp-9 | G-305 |
| 3 | Rules of an area and a region kept word for word, with the encounter rule also in a form the app can count (how often, what die) and its modifier tables | srp-9 | G-306 |
| 4 | Encounter rules at each level (setting, region, area, location), the narrowest winning | srp-9 | G-307 |
| 5 | Ways on between places, with a time for each exploration mode | srp-10 | G-308 |
| 6 | Treasure stacks split by kind | srp-8 | G-309 |
| 7 | An NPC's gear as item stacks | srp-3 | G-310 |
| 8 | A magic item as rows that can be shown one by one (name, each property), with its plain face name | srp-5 | G-311 |
| 9 | A picture for a creature or an NPC (optional) | srp-7 | G-312 |

And one import change: the import stops writing a quote or source into a place's notes (srp-11); the clean-up of notes already stored changes stored data and needs Francis's OK in the spec.

## What waits

- The field names and the checker's checks: the loop's spec, then 07 and `docs/pack-checker.md`.
- The packs themselves: rebuilt after the spec, when Francis's usage resets (his words above).
