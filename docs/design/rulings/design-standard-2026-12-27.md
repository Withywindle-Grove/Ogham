---
status: pending
milestone: the standard look (no loop yet; it goes with the architecture review)
absorbed-into: `docs/06-screens-and-design.md`, The standard look (2026-12-27); the app is not changed yet
supersedes: ft-1 (a foot button at its own width); R3-6 for buttons and chips (square corners); 96-1B (Not now stacked above the main button, on a tablet); the 2026-10-25 rule "tablet keeps the primary action top right"; 97-G68 for the look of a joined row (the open tab filled in the accent); 97-G27 for the grey fill and the glow of a person row; the "Figures" conformance row (the slashed zero)
---

# The standard look (2026-12-27)

Francis asked for one look, taken from what is built, "as a standard for the next wave". Claude compared the built screens part by part. Francis then chose one version of each part from pictures. The look was then audited on nine real screens.

- **His exact words, the comparison, the audit and the picture tools:** the private notes repository, `scratch/design-standard/` (`ANSWERS.md`, `INVENTORY.md`, `AUDIT.md`).
- **"(Claude)"** marks a small matter that Claude set, or Claude's reading of an answer. Francis can change it.
- An answer here is about the look. It does not approve any page: each changed page still needs its own drawing (std-14).

## What Francis chose

| Id | Ruling | His answer |
|---|---|---|
| std-1 | Every button has round ends | "Round. No hanging dead space like the picture above" |
| std-2 | Only the first row of a pop-up makes room for the ✕. All rows below use the full width | the same message (Claude's reading) |
| std-3 | The older pages (the full sheet, the Log, the Library, Messages, the GM's Players and Rules, the campaign list) take the raised white tiles of the Scene | card, "B. Raised white tiles" |
| std-4 | A section heading is Bitter bold, 20 px, in ink. Small capitals stay for the small name on a tile | "A" |
| std-5 | A pop-up's title is red (`--book-label`), Bitter bold, 24 px. A pop-up that needs no title still has none | card, "A. Red titles" |
| std-6 | Buttons at a pop-up's foot fill the row: one is full width, two are equal halves, one height, the main one at the right | card, "B. They fill the row" |
| std-7 | A row of choices is joined: one pill cut into parts | "Joined, with yes/no on/off modalities represented by a toggle" |
| std-8 | A yes/no or on/off **setting** is a toggle. A question that needs an answer keeps its two buttons (Claude's reading) | the same message |
| std-9 | − and + are joined in one pill | card, "A. Joined" |
| std-10 | Lines between rows are thin and solid | card, "A. Solid lines" |
| std-11 | An error is words in a grey band with a line at the left (the built `form-error`), not the warning sign. A warning that is not an error keeps its sign (Claude) | card, "B. A band" |
| std-15 | A long list for reading, like the Log, is one raised tile with a line between the entries, not a tile for each entry (asked after the audit) | card, "A. One tile, thin lines" |
| std-16 | A row to pick in a pop-up (Give, Where) is a raised white tile, not flat grey (asked after the audit) | card, "A. White raised rows" |
| std-17 | The Log's icon is the scroll with a quill (`scroll-quill`, already in the set). The open book only opens a rule | card, "A. Scroll with a quill" |

## What the audit added (Claude)

| Id | Rule | Why |
|---|---|---|
| std-12 | Three foot buttons are equal thirds. Where a button's words do not fit its share, the foot becomes a list at full width, the main button last (B19). A joined row of three or four parts takes two rows; with more parts it becomes the list | std-6 covered one and two. At 375 px, "Point to point" needs 140 px and its quarter is 85 |
| std-13 | No box inside a tile. A heading has 24 px above it and 8 px below | On the full sheet, Movement is boxes in a box, and each heading touches its tile |

## The step for every redraw

| Id | Rule |
|---|---|
| std-14 | First list what the page of today shows and does. If the drawing drops or moves anything, show that to Francis with the drawing, before the approval. If nothing goes, say so in one line (the coordinator, not a ruling of Francis) |
