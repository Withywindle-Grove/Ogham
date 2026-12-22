# Intent: keep pack gaps (secret conditions, the hoard's bundles, hidden facts only when asked)

Author: Francis · Date: 2026-12-10 · Status: done (pull request 1062); the Pack Creator's report on the keep pack, 10 December, and the unbuilt part of #905; compiled by Claude for sitting A; placed right after fixes loop 3 in his order
## Problem
1. Players read every pack condition (09, [perm], "players read the player-facing kinds … conditions"). Some conditions are secrets: a curse, a hidden blessing, a fear. A player reads them in the rules library and on the status sheet.
2. A hoard row that hands out a bundled item gives single pieces. 07 says a `qty` of a bundled item counts whole bundles. The hoard sends the `qty` as it is, so one bundle of ten arrows arrives as one arrow. A treasure row's `units` is not read.
3. The keep pack needs five shapes the format cannot say yet (docs/11).
4. The shared entry read lays the GM's hidden part over every entry by default (retro of setting in play, finding 1a). Three callers passed hidden facts toward players in that loop. A secret condition needs the read to give the hidden part only when asked.
5. #905 left lines unbuilt: the review's left-over lines and 18 more readers with no rename lookup (#417, #534, #535 among them).

## Outcome
A pack marks which parts of a condition are secret. Players never see that condition in a list. Once it is on a character, players see only the parts not marked secret, and the GM reveals the rest, as with magic items. A hoard hands out what the pack counts. The type check refuses a hidden fact on a road to players.

## What Francis said (his words, on cards in the thread "Plan a quick loop for keep pack gaps", 10 Dec)
1. Scope: "One loop, after fixes loop 3" (the gaps and #905's unbuilt parts together).
2. Secret conditions: "Pack marks secret parts" (players never see it in lists; once on a character, the player sees only the parts not marked secret; the GM can reveal the rest, as with magic items).
3. Order: "Right after fixes loop 3".

## Touches
07 (conditions: secret parts), 03 and 09's [perm] line (conditions become player-facing except their secret parts), 05 (statuses; the hoard's send), 06 (Status sheet, + Status, Reveal popup), 11 (five rows). The database: who reads a condition's secret part (hard rule 5) and a status's told parts: Home One.

## Constraints
- Hard rule 5: the database keeps the secret part from players, not the screen.
- Reuse the item's hidden facts and the built Reveal pop-up; no new component.
- Builds start when fixes loop 3 is on `main`.

## Out of this loop
- The room squares of rooms joined by open arches: dungeon maps (#954).
- #926 (a test fails on a Windows checkout): fixed in fixes loop 3 (#791's `.gitattributes`).
