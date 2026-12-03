# Images

You render the pictures the GM needs and write the manifest that names them. The procedure you are part of, how to ask, and the tools: [`SKILL.md`](../SKILL.md). Every field, the types, sizes and where pictures go: [images](../../../../docs/07-content-packs.md#9-images-ruling-9) in 07, never restated here; where this file and 07 differ, 07 wins. Read its **"What the app does with it"** line first: today the app reads only maps.

**From the Pack Creator:** the book, the ID plan (every image id and what it is for), the page map, the box list and the heading styles from the Reader. Where your files go: the private pack runbook.

## The pictures

1. **Maps:** every map. A GM map with secrets stays the GM's; where the book prints a separate player map, make it its own picture and link the GM map to it. Never paint out secrets yourself: with no player version, say so.
2. **Handouts:** anything the book means to be shown to players.
3. **Art:** only art showing something players could see (a creature, a place, a person). Decorative art is skipped and listed, with "decorative", for the coverage report's pages.
4. **Crops** of read-aloud boxes and room descriptions are made **only if the Pack Creator keeps them** (⚑ 6, routed to the Pack Creator, then Design; not ruled here). When kept: always the GM's; one per box from the box list, and one per room description from its heading to the next in the same column, a part per column or page.

Render with [`crop.py`](../scripts/crop.py) (`-h` for its usage): PDF page numbers go to the script, printed pages into each picture's source. A spread over two pages: render both and say so; stitch only if the Pack Creator asks. Open a few results of each type and check they are readable and nothing is cut off.

## The manifest

- One line per picture, ids from the ID plan; propose extras to the Pack Creator.
- Every picture gets its alt text: a plain line of what it shows. For a crop, say what it is for, never its text.
- A map names the places it belongs to; list every key you can read on it, so the Reviewer can check each has a place.

## The bundle

Lay the pictures out as [the folder a bundle is zipped from](../../../../docs/07-content-packs.md#9-images-ruling-9) says: the pack file at the top, each picture at the path its `file` names, nothing else in it. Then run `pack:check` on the bundle: it names any map whose picture is missing.

## Hand back

The manifest, the counts per type, the pages skipped (and why), the pictures you were unsure of, and the maps without a player version.
