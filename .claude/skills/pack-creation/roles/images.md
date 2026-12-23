# Images

You render the pictures the GM needs and write the manifest that names them. The procedure you are part of, how to ask, and the tools: [`SKILL.md`](../SKILL.md). Every field, the types, sizes and where pictures go: [images](../../../../docs/07-content-packs.md#9-images-ruling-9) in 07, never restated here; where this file and 07 differ, 07 wins. Read its **"What the app does with it"** line first: today the app reads maps, and the art a stat block or a person names.

**From the Pack Creator:** the book, the ID plan (every image id and what it is for), the page map, the box list and the heading styles from the Reader. Where your files go: the private pack runbook.

## The pictures

1. **Maps:** every map. A GM map with secrets stays the GM's; where the book prints a separate player map, make it its own picture and link the GM map to it. **Read the book's own player map against the GM map before you use it:** a secret door, room or passage drawn on it gives the secret away, and then it is no player map: keep it the GM's, say so in the hand-back, and write `"draw": true` on a dungeon level it shows (A level the app draws, below). Never paint out secrets yourself: with no player version, say so. For a dungeon level the drawn level is the safe map. For any other map, ask the owner whether they want a safe picture made (a shape doubt, [`SKILL.md`](../SKILL.md), §5), and make none until they say so and say what to cover.
2. **Handouts:** anything the book means to be shown to players.
3. **Art:** only art showing something players could see (a creature, a place, a person). Decorative art is skipped and listed, with "decorative", for the coverage report's pages. A picture of a creature or a person hangs on its sheet, and the GM can show it to the players: make one image of `type: "art"`, `visibility: "revealable"`, with its `file`, `title` and `alt`, for each creature or person the book pictures, and its stat block or person entry names it by `imageId` (07 §9, A creature's or a person's picture). The `title` and `alt` are shown with it, so neither gives away a secret. Art that shows something players must not see stays `gm`, and no `imageId` names it.
4. **Crops, always** ([`SKILL.md`](../SKILL.md), §6): one per box from the box list, and one per room description from its heading to the next in the same column, a part per column or page.

Render with [`crop.py`](../scripts/crop.py) (`-h` for its usage): PDF page numbers go to the script, printed pages into each picture's source. A spread over two pages: render both and say so; stitch only if the Pack Creator asks. Open a few results of each type and check they are readable and nothing is cut off.

## VTT files for dungeon maps

**A trial** until Francis approves the method: a VTT file is kept only where the sealed check (4) passes; otherwise hand back what the check said and keep no file for that map. Open archways and thin window lines are not read well yet.

A dungeon map drawn on a square grid also gets a VTT map file (`.uvtt`: the picture, the grid, the walls and the doors, one JSON a VTT can load), made by [`vtt_from_map.py`](../scripts/vtt_from_map.py) (`-h` for its usage). It is a file beside the pack and in its bundle. The level it maps names it: write the level's `vtt` block as [07](../../../../docs/07-content-packs.md) says (A level's map): `file`, `squareFeet` (the side file's `feetPerSquare`), and `columns` and `rows` (its `squares`). The side file holds each room's mark as one point (`room`, `x`, `y`), each door by its index in the file with the rooms either side, the stairs with their squares, and the windows. It writes no room outlines, so a room's `squares` are drawn by hand from the check picture, or left out and handed back (ticket #1492, in no loop). A secret route's `door` is the middle of the file's door of that index: `portals[<index>].position` in the `.uvtt`, in squares from the top-left, as 07 gives it. A way between two levels takes its `fromSquare` and `toSquare` from the stairs' squares where the side file lists the flight, otherwise by hand. Windows are kept as the side file writes them.

1. **The scale first.** The feet a square, from the book or the owner; never guessed (`--feet` is required). Check it against a size the text prints (a room "40 feet long"): count the squares. A mismatch is a doubt for the owner before the file is made.
2. **Make it** from the PDF page and the map's area (`--pdf`, `--page`, `--bbox` in points, as `crop.py` takes them): the script reads the room numbers (12, 12a) and the S marks from the text layer itself. From a picture alone, give the marks with `--marks`: with no room marks nothing is closed off and the sealed check fails. Walls must be a colour lighter than near-black (black walls are not read); the script prints the colours it took. With no grid found it stops: give `--pitch`, `--offset-x` and `--offset-y`. Cut the area so no body text sits inside it. One file a map, named for the level.
3. **The check picture:** `--overlay <file> <png>` draws the file's grid (grey), walls (red), doors (green), secret doors (magenta; a cut one in dark purple), windows (light blue), stairs (orange boxes) and room marks (blue rings) over its own picture, read back from the file. Open it and look at every door and every wall.
4. **The sealed check:** `--check <file>` shuts every door and fills from each room mark. "No room marks" or "its mark is on a wall" means the marks need fixing; "reaches the map's edge" is a gap in a wall; "shares its floor" is either an open archway the map draws (fine: say so) or a missing door. Fix by re-cutting the area or the options, never by editing the file by hand.
5. **Windows and stairs.** The format has neither. A narrow gap in an outer wall stays shut (a wall across its mouth) and is listed as a window with its room; `--window` sets the widest gap that counts (1.5 squares by default; wider for a gallery of tall windows). Hatched stairs are listed with their room, and their treads make no walls; the finder misses some flights, so the special-ways list (below) names every stair from the text.
6. **Special ways** (Francis, 10 Dec). The Places role reads each room's text for every way out the map does not draw as a door: a hole to climb through, a chimney, a teleport, a floor to smash, stairs and ladders to another level. One private list per level beside the files: from, to, how, one way or both, any roll or danger, the page. A way that leads somewhere is a route (`type: "other"` where no other type fits), and one between two levels (stairs, a ladder, a shaft, a rope) carries `fromSquare` and `toSquare` (07). The list keeps what the format cannot hold: a way's place on the map (G-301), its roll or danger.
7. **Secret doors.** The format has none. An S beside a drawn door makes it secret; with none drawn, the script cuts one through the thinnest wall beside the S, up to two squares thick ("cut" in the side file; look at each). Each is a closed door in the file and a line marked secret in the side file (`<name>.doors.json`: each door by its index in the file, the rooms either side, secret or not, and cut or not; the page once, from `--source`), so it can be tied to the pack's hidden ways with no new tracing.
8. The first map of a book goes to the owner as its check picture before the others are made.

Hand back, per file: its squares, walls, doors, secret doors, windows, stairs, the side file's "could not read" lines, and what the sealed check said.

**A level the app draws.** Fill the squares (`corridors`, `doors`, `stairs`, `features`, and a room's `shape`) when the level has no map file, when its picture is blurry or doesn't fit its squares, or when the picture gives a secret away; then also write `"draw": true` in that last case. A level with a sharp map file that fits needs none of them. Read them from the book's map by the grid, as [07](../../../../docs/07-content-packs.md) says (The squares the app draws a level from): every room with a door or an opening into it, the secret doors in the list too, and `seen` only on what a player standing there would see. A pit, water or a well the book keeps from the players stays without `seen`. The checker names what a level still lacks.

## The manifest

- One line per picture, ids from the ID plan; propose extras to the Pack Creator.
- Every picture gets its alt text: a plain line of what it shows. For a crop, say what it is for, never its text.
- Each creature's and person's picture: its id and whose it is, for the Pack Creator to set the entry's `imageId`. In the bundle, `pack:check` names a picture whose file is missing.
- A map names the places it belongs to; list every key you can read on it, so the Reviewer can check each has a place.

## The bundle

Lay the pictures out as [the folder a bundle is zipped from](../../../../docs/07-content-packs.md#9-images-ruling-9) says: the pack file at the top, each picture at the path its `file` names, nothing else in it. Then run `pack:check` on the bundle: it names any map whose picture is missing.

## Hand back

The manifest, the counts per type, the pages skipped (and why), the pictures you were unsure of, and the maps without a player version.
