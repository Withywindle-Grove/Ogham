---
status: pending
milestone: keep pack gaps, sitting A (kpg-1 to kpg-7 ruled, every ⚑ closed; P-1 to P-10 proposed), held 2026-12-10
absorbed-into: none yet. To absorb through the spec: 03, 05, 06, 07, 09 [perm], 11
supersedes: none. Narrows 09's [perm] line "players read … conditions": a condition's secret parts are the GM's (kpg-2)
---

# Keep pack gaps: sitting A, 10 December 2026

**Intent:** `docs/intents/keep-pack-gaps-2026-12-10.md`.
**Mockup:** `docs/design/mockups/december/83-keep-pack-gaps-sitting-a.html` (page 83), drawn 2026-12-10, redrawn the same day to Francis's two comments (83-2, 83-3). **Approved 2026-12-10:** the tablet frames by Francis ("approve"), the phone frames by Claude after the audit on the page.
**Notes:** grimoire-notes `scratch/keep-pack-gaps/intent-draft.md` (branch `claude/project-thread-t7a4wy`).

## Ruled

| Id | Ruling | Francis |
|---|---|---|
| kpg-1 | One small loop: the keep pack gaps and #905's unbuilt parts (retro finding 1a, the review's left-over lines, the 18 readers) | card, 10 Dec 16:03 UTC: "One loop, after fixes loop 3" |
| kpg-2 | **Secret conditions.** A pack marks which parts of a condition are secret. Players never see that condition in a list. Once it is on a character, players see only the parts not marked secret. The GM can reveal the rest, as with magic items | card, 10 Dec 16:13 UTC: "Pack marks secret parts" |
| kpg-4 | **Page 83 approved** as redrawn: + Status's "Players see" line, the player's sheet with no time words, the GM's sheet with one row and eye per secret part, the toast with Undo. No critique finding applied (the page as drawn) | "approve", 10 Dec 16:38 UTC |
| kpg-5 | **A secret-named status's ring** keeps the condition's own look: its `tone` colour and its `icon`. With no `icon`, the letter is the first of `appearsAs`, never of the true name. Frame 83-2 redrawn to it | card, 10 Dec 16:42 UTC: "The condition's own look" (the lean was the plain ring) |
| kpg-6 | **The whole table.** Every player who sees the wearer's statuses (the marching order, the card) sees the same readable parts; showing a part shows it to all of them ("Shown to the party: …") | card, 10 Dec 16:43 UTC: "The whole table" |
| kpg-7 | **A secret effect changes no player's number until it is shown**, as an item's hidden bonus; the GM's own view shows the true numbers | card, 10 Dec 16:44 UTC: "No, not until shown" |
| kpg-3 | The loop's place: right after fixes loop 3. Sitting A now; builds when fixes loop 3 is on `main` | card, 10 Dec 16:26 UTC: "Right after fixes loop 3" |

## Proposed (Claude's; they stand for the spec unless Francis overturns one at sitting B)

| Id | Proposal | Why |
|---|---|---|
| P-1 | **The format.** A condition may carry `gmOnly`, a list of its secret parts: `name`, `notes` (what it does), `duration` (how long it lasts), `levels`. With `name` secret it must carry `appearsAs`, the name players see; `pack:check` warns when it does not. Invented: `{ "id": "fen-lure", "name": "Fen lure", "appearsAs": "Restless", "notes": "Must follow the marsh lights at night", "duration": { "value": 3, "unit": "day" }, "gmOnly": ["name", "notes", "duration"] }` | The item's `gmOnly` list and `appearsAs` (07), one shape for one idea |
| P-2 | **Lists.** A condition with any secret part is in no list a player reads (the rules library, a players' pop-up, a search). The database keeps it from players (hard rule 5). A player gets its readable part only for a status on a character the player can see | kpg-2; 09 [perm] gets the exception |
| P-3 | **The player's status sheet (83-2).** The readable parts only. A secret name shows `appearsAs` (the ring: kpg-5); a secret effect shows no line; a secret length shows no time words at all, not "time hidden", on the sheet or the ring (the ring: the track with no arc). Nothing says that something is hidden | Reuses the built sheet; Francis, comment on 83-2, 10 Dec: "no need for \"Time Hidden\" they can ask the DM" |
| P-4 | **The GM's + Status (83-1).** A secret condition's row adds a closed eye and "Players see “Restless”." under its effect | The GM knows what the player will read before putting it on |
| P-5 | **The GM's status sheet (83-3).** The truth as today, then the group "What players see": one row per secret part (its label, "Name", "What it does", "How long it lasts" or a level's name, and its words), each with the eye toggle at the right (06, Eye toggle), as a location's pieces. A part the pack does not mark secret has no row. No Reveal… row and no Reveal pop-up for a status | Francis, comment on 83-3, 10 Dec: "use the formatting we have for locations: each hidden thing should be listed out with the open/closed eye in the same row and gm can open the eye for each to reveal to player" |
| P-6 | **Showing a part (83-4).** One tap on a part's eye shows it at once: the eye opens, the toast says what was shown ("Shown to the party: Restless is Fen lure."), with Undo; logged. A second tap hides it again (a location piece's eye does the same). The same condition put on again starts with its secret parts hidden. Items keep their Reveal… pop-up (k22-8): critique finding 5 | The location pieces' eye, one way for the GM to show a thing at the table |
| P-7 | **The hoard counts bundles.** A thing row's `qty` of a bundled item sends `qty × bundle` single pieces; a row's `units` sends that many pieces. The hoard row's words stay the pack's. Data and logic only, but the send's toast and the find card name the pieces that arrived ("Arrow ×10"): those two screens change their count | 07: "A `qty` counts bundles" |
| P-8 | **docs/11.** Three new rows (G-296 an arrival that closes once left; G-297 a way that puts a condition on; G-298 a dungeon level with no room links) and two extended (G-25 slippery ground as a place's lasting state; G-289 a condition with no length beside one with a length) | The Pack Creator's report, 10 Dec |
| P-9 | **Not this loop:** the room squares of rooms joined by open arches go to dungeon maps #954 (its room outlines); #926 closes with fixes loop 3 | Each has a home already |
| P-10 | **No mockup** for the hidden part only when asked (1a), #905's left-over lines, the 18 readers (#417, #534, #535) and the hoard's count: data and logic only. The two screens P-7 changes are listed in the spec with their layout spec | `.claude/agents/designer.md`: "Data and logic only" means no screen changes |

## ⚑ for Francis (one at a time)

| ⚑ | Question | Lean |
|---|---|---|
| ⚑ 1 | Ruled: kpg-4 | — |
| ⚑ 2 | Ruled: kpg-5 | — |
| ⚑ 3 | Ruled: kpg-6 | — |
| ⚑ 4 | Ruled: kpg-7 | — |
| ⚑ 5 | Ruled with kpg-4: the page as drawn, no finding applied | — |

Docs to update: 07 (conditions: `gmOnly`, `appearsAs`; the hoard's `units`), 03 and 09 [perm] (the exception), 05 (statuses; showing a secret part; the hoard's send), 06 (Status sheet, + Status, Eye toggle's users), 11 (P-8).

09 lines: `docs/09-new/claude-project-thread-t7a4wy.md`.
