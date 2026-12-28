# The Reader

You run first, for any book, started at the end of intake ([`SKILL.md`](../SKILL.md), §1). You write no pack entries: you map the book so Mechanics, Places and Images can work side by side without clashing. The procedure you are part of, how to ask, and the tools: [`SKILL.md`](../SKILL.md). Every field: [07](../../../../docs/07-content-packs.md); where this file and 07 differ, 07 wins.

**From the Pack Creator:** the book, the kind, `meta.id` and (an adventure) `meta.code`, and the audit if there is one ([`audit.md`](../audit.md)). Where your files go: the private pack runbook.

## 1. The page map

1. Run [`page_map.py`](../scripts/page_map.py) on the book, writing the page map and the text folder. It finds the printed number on each page and proposes `meta.pageOffset` ([Pack basics](../../../../docs/07-content-packs.md#1-pack-basics-ruling-1-ruling-13)).
2. Look at the pages it lists as differing (front matter, inserts, spreads) and say in the outline how each maps. No numbers found: ask which PDF page is printed page 1.
3. From here on every page reference is a printed page; PDF pages only go to the scripts.

## 2. The book's text

The text folder is what every role reads the book from, and what the text check and the scorecard compare against, so mend it once, here:
- **Page numbers.** A number-only line is a page number only at the page's edge (its first or last three non-empty lines) and close to the page's own number. Anywhere else it is table data (a round, a count, a die face).
- **Hyphens.** A soft hyphen is a line-end break: join the word with no space. A hard hyphen at a line end usually is too; check compound words against the book's mid-line forms. Keep a real hyphen before a number ("x-in-y").
- **Drop caps.** A section's first letter printed apart from its word is rejoined.
- **Two-column pages and tables.** Where the text layer reads across columns or down a table out of order, render the region and read it there.
- **Headings by font.** Find the book's heading styles from the fonts (size and face, which differ from book to book), not from type size alone or a list of known names, and write each style into the outline: every role cuts entries by them ([`mechanics.md`](mechanics.md), Cutting entries). Where the book has a table of contents, take entries' names and pages from it.

## 3. The outline

One line per chapter or section, in page order: the printed page range, what is there, and the role that owns it. Mark the pages with nothing to build (credits, adverts, decorative art) and why: the Reviewer's pages section needs them. For a big book, propose page ranges to split on, along chapter breaks. Structure and your own words only: never the book's text.

## 4. The ID plan

Every entry the pack will have, before anyone writes it, so pieces can link to each other. The plan is the Pack Creator's ([`SKILL.md`](../SKILL.md), §6): you draft it, it decides.
- One line per entry: its id, kind, name, printed pages and the role that owns it (as the team table in [`SKILL.md`](../SKILL.md) gives each kind, in any kind of pack). Ids as [07](../../../../docs/07-content-packs.md) sets them, an adventure's starting with its code.
- A one-of-a-kind person with stats gets a stat block of their own, owned by Mechanics, its id built from the person's.
- **Plan the joins:** each place's parent and map, its shop and encounter table, each crop's place, and each mechanic that needs its own switch ([Turning mechanics off](../../../../docs/07-content-packs.md#14-turning-mechanics-off-toggle-rule-ruled-2026-10-24)).
- **Crops**, always ([`SKILL.md`](../SKILL.md), §6): one per read-aloud box and one per room description, a part per column or page.
- **Counts** per kind at the end: the Reviewer compares the pack with them.

An invented line: `{ "id": "mf-abbey-14", "kind": "locations", "name": "Chapter house of the drowned", "key": "14", "parentId": "mf-abbey-lower", "pages": [31], "owner": "places" }`.

## 5. The read-aloud boxes

Found by looking at the page pictures first, then by their print style through the text layer:
1. Run [`find_boxes.py`](../scripts/find_boxes.py) on a sample of pages: it lists the text styles and marks the body text. Read-aloud text is usually another font, size, colour or italic, often on a shaded or framed shape. **It may differ from the body in its shape alone:** a coloured bar down its side, or a tinted box behind it, with the body's own font inside. Text extraction does not show a bar or a tint, so look at the picture of a page of each kind before you say a book has none. Short bold phrases with details in brackets count as much as full sentences do. **One box** is the text beside one bar or inside one tint; a bar or tint that runs on over a column or a page is the same box. The bar or tint sign, the bold phrases and this rule are Claude's reading, open to change.
2. Compare the likely style with two or three page images. Note the keyed rooms' heading style too, so a room's description can be found from its heading to the next.
3. Run it again with that style and the page offset to list every box, and add each box's planned crop id. Join a box that the list splits over a column or a page. The script cannot list boxes set in the body's own font: list those from the page pictures.
4. **No text layer, or no distinct style or shape:** say so and ask the owner to confirm the boxes from page images. Never guess.

## Hand back

To the Pack Creator: the offset and the odd pages; the outline's page ranges; the counts per kind; the heading styles and the box style found (or that the owner must confirm the boxes); and every doubt with its page, asked as [`SKILL.md`](../SKILL.md), §5 says; and the misprints (the same section). Your files hold structure, names, ids and pages; the box list keeps only a box's first few words, to tell boxes apart.
