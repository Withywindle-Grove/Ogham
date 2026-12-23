---
status: pending
milestone: the Scene build (the place card, and the map of a dungeon level)
absorbed-into: (none yet; docs/specs/scene-build.md SB3, SB5, SB20 and SB23 are to take it)
supersedes: pts-26 in docs/design/rulings/scene-dungeon-movement-2026-12-22.md (a room's number on the players' map)
---

# Folding sections on the place card, and the labels on a map (2026-12-23)

Francis ruled this 16:03 to 17:01 UTC, on pictures of one long room of a private adventure pack, drawn in the real tile. Those pictures hold the book's art and stay in the private project. The committed page draws the same design with an invented house: `docs/design/mockups/december/102-scene-folds-and-map-labels.html`.

## Rulings

- **sfm-1** (16:03) "text is right but it's long. Let's see what it looks like if we can collapse each section". Approved 17:01, "That's right". On the place card each heading of the book's text folds its section (102-G1). A picture or a diagram of the book that belongs to a section stands inside it (102-G2). A folded section shows a small copy of its picture at the right of its heading.
- **sfm-2** (16:12) "Map shows labels in all the rooms and no hidden key"; (17:01) "That's right", to the question "you keep the labels and the key, and players get neither". The GM's map has the name of every room on the map itself, and the key beside it with an eye for each room (102-G3). The tile on the Scene shows the same labelled map.
- **sfm-3** (16:16) "for the players they should not be able to see the labels or the key. They should see a blank map. This is a dungeon crawl exploration mode." The players' map has no name, no number and no key. It opens as the group explores (102-P1).

## What this changes

| Before | Now |
|---|---|
| pts-26, SB23, 97-P31: a room gets its number on the players' map once the party has entered it | No number on the players' map, ever (sfm-3) |
| 97-G60: a number in a circle in each room of the GM's map | On a pack's own picture, the picture's labels: number and name (sfm-2). The key stays as 97-G60 draws it (pts-25, pts-27, pts-28) |
| SB3: the place card shows all of the book's text at once | Its sections fold (sfm-1). The words, their order and their eyes do not change (srp-1) |

Unchanged: a secret door and what lies behind it show by the GM's hand only; a hidden room must not show as a dark box (#1816).

## Readings (Claude's, Francis can overrule each)

1. **Every section starts folded.** The text above the first heading never folds.
2. **"1 shown", "2 shown"** stands at the right of a folded heading when players see rows inside it, so that nothing is shown to players without the GM seeing that it is.
3. **A picture has an eye; a diagram with the GM's letters on it has none.**
4. **A map that the app draws itself** keeps the numbers in circles on the GM's side. Whether it takes the names too is not ruled.
5. **An eye never sends the labelled picture.** A map without a blank copy is not offered to players as a picture.

## Not ruled

- The phone frame (102-H1): Claude's to approve; its `impeccable audit` is owed.
- How a pack says which section a picture belongs to, and how a map holds two pictures. `playerVersionId` is in the format (`docs/07-content-packs.md`, images), and nothing reads it. Technical, Claude's: the ticket.
- What players see in a hidden room once they are in it, when the blank picture leaves that room out.
