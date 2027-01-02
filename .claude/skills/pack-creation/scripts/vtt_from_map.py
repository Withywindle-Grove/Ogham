"""Make a VTT map file (.uvtt) from a dungeon map drawn on a square grid.

Usage:
  py -E vtt_from_map.py --pdf BOOK.pdf --page N --bbox x0,y0,x1,y1 --feet 5 --out level.uvtt
  py -E vtt_from_map.py --image map.png --feet 5 --out level.uvtt [--marks marks.json]
  py -E vtt_from_map.py --overlay level.uvtt OUT.png      (the check picture, read from the file)
  py -E vtt_from_map.py --check level.uvtt                (every room sealed, from the file)

What it reads. A map whose walls are a solid fill of one colour on a light floor,
with doors a third, lighter fill across the wall, and a square grid of thin lines
(the usual printed dungeon style). It finds the grid's pitch, cuts the picture to
whole squares, sorts each eighth of a square into floor, wall or door, and traces
the line between floor and wall. Small specks of wall colour (splatter, the grid's
dots) are dropped; dark marks (number discs, letters) take their neighbours' kind.

Secret doors. The format has no secret door. A mark "S" (from the PDF's text layer,
or --marks) beside a drawn door makes that door secret; with no door drawn near it,
the script cuts one across the thinnest wall beside the mark. Either way it is a
closed portal in the file and a "secret" line in the side file.

Black walls are not read: a wall must be lighter than near-black (DARK_LIMIT), since
anything darker is taken for a mark. The colours chosen are printed.

Out: OUT (the .uvtt, one JSON: format, resolution, line_of_sight, portals, lights,
environment, image as base64 PNG), and OUT's name with ".doors.json": the scale, each
door (index as in the file's portals, the rooms either side, secret or not, cut or not),
each window (a slit, or a gap with a thin line across it), each way out left open and each
flight of stairs with its room, each room mark, the colours, the page
(--source), and anything the script could not read.

The format: field names and units checked against the published sample file
Imagix/uvtt2fgu, exampleMaps/sampleMap.dd2vtt (format 0.3): points in squares,
absolute (they include map_origin, written here as 0,0); a portal's rotation in
radians along its bounds. .dd2vtt and .df2vtt are the same format.

The scale is never guessed: --feet is required.
The tracing core is plain Python (no package); Pillow reads and writes pictures,
PyMuPDF reads a PDF.
"""
import argparse
import base64
import io
import json
import math
import os
import re
import sys

from vtt_base import DARK, DOOR, FLOOR, MAX_PIXELS, OUTSIDE, SIMPLIFY, SUB, WALL, MapError  # noqa: F401
from vtt_check import check, overlay, read_vtt, sealed  # noqa: F401
from vtt_grid import classify, find_grid, palette  # noqa: F401
from vtt_parts import squares  # noqa: F401
from vtt_trace import trace
from vtt_walls import cut_secret_door, simplify  # noqa: F401


# ---------- the edges: pictures, the PDF, the file ----------

ROOM_LABEL = re.compile(r"\d+[A-Za-z]?|[A-Z]\d+")   # 12, 12a, B3; a lone letter is not a room


def read_marks(words, discs, clip, zoom):
    """The PDF's text layer to marks. words: (x0, y0, x1, y1, text, …) in points; discs: the
    boxes (x0, y0, x1, y1) of small filled shapes; clip: the map's area in points; zoom:
    pixels a point. An S is a secret mark (its box is ink); a room label on a disc is a room
    (the disc hides what is under it); a bare label is a room only on a map with no discs."""
    cx0, cy0, cx1, cy1 = clip
    marks = {"rooms": [], "secret": [], "ink": [], "cover": []}

    def px_box(r):
        return [round((r[0] - cx0) * zoom, 1), round((r[1] - cy0) * zoom, 1),
                round((r[2] - cx0) * zoom, 1), round((r[3] - cy0) * zoom, 1)]

    for x0, y0, x1, y1, word, *_ in words:
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        if not (cx0 <= mx <= cx1 and cy0 <= my <= cy1):
            continue
        at = [(mx - cx0) * zoom, (my - cy0) * zoom]
        if word == "S":
            marks["secret"].append(at)
            marks["ink"].append(px_box((x0, y0, x1, y1)))
        elif ROOM_LABEL.fullmatch(word):
            under = [r for r in discs if r[0] <= mx <= r[2] and r[1] <= my <= r[3]]
            if under:   # the number's disc, light figures and all: it hides what is under it
                marks["cover"].append(px_box(min(under, key=lambda r: (r[2] - r[0]) * (r[3] - r[1]))))
            if under or not discs:   # where the map puts numbers on discs, a bare number is text
                marks["rooms"].append([word] + at)
    return marks


def load_pdf(path, page, bbox, dpi):
    from _pdf import load_fitz, open_pdf  # noqa: E402
    fitz = load_fitz()
    doc = open_pdf(path)
    if not 1 <= page <= len(doc):
        raise MapError(f"{path} has pages 1 to {len(doc)}; --page {page} is not one of them")
    p = doc[page - 1]
    clip = fitz.Rect(*bbox) & p.rect
    if clip.is_empty:
        raise MapError(f"--bbox {bbox} is off page {page} ({p.rect.width:.0f} x {p.rect.height:.0f} points)")
    zoom = dpi / 72
    check_size(clip.width * zoom, clip.height * zoom)
    pix = p.get_pixmap(matrix=fitz.Matrix(zoom, zoom), clip=clip, alpha=False)
    discs = [tuple(g["rect"]) for g in p.get_drawings()
             if g.get("fill") and g["rect"].width < 40 and g["rect"].height < 40]
    return pix, read_marks(p.get_text("words"), discs, tuple(clip), zoom)


def check_size(w, h):
    if w * h > MAX_PIXELS:
        raise MapError(f"The picture would be {w:.0f} x {h:.0f} px, over {MAX_PIXELS:,} pixels: "
                       "lower --dpi or cut a smaller area")


def run(args):
    try:
        from PIL import Image
    except ImportError:
        from _pdf import INSTALL_PILLOW
        sys.exit(INSTALL_PILLOW)
    if args.pdf:
        pix, marks = load_pdf(args.pdf, args.page, [float(v) for v in args.bbox.split(",")], args.dpi)
        image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    else:
        image = Image.open(args.image).convert("RGB")
        check_size(*image.size)
        marks = {}
    if args.marks:   # the file's keys replace the PDF's; keys it leaves out are kept
        with open(args.marks, encoding="utf-8") as f:
            marks.update(json.load(f))
    w, h = image.size
    counts = image.getcolors(maxcolors=1 << 24)
    pal = palette(counts)
    print("Colours: " + ", ".join(f"{k} {'#%02x%02x%02x' % v if v else 'none'}" for k, v in pal.items()
                                  if k != "dark"))
    data = image.tobytes()
    kind = classify(zip(data[0::3], data[1::3], data[2::3]), pal)
    override = None
    if args.pitch:
        override = (args.pitch, args.offset_x, args.offset_y)
    vtt, side, (x0, y0, nx, ny, pitch) = trace(kind, w, h, args.feet, marks, override, args.window)
    ppg = vtt["resolution"]["pixels_per_grid"]
    # cut to whole squares (paper beyond the picture), then scale so each square is ppg pixels
    canvas = Image.new("RGB", (int(math.ceil(nx * pitch)), int(math.ceil(ny * pitch))), pal["floor"])
    canvas.paste(image, (int(round(-x0)), int(round(-y0))))
    canvas = canvas.resize((nx * ppg, ny * ppg), Image.LANCZOS)
    assert canvas.size == (nx * ppg, ny * ppg)
    buf = io.BytesIO()
    canvas.save(buf, "PNG", optimize=True)
    vtt["image"] = base64.b64encode(buf.getvalue()).decode("ascii")
    side["palette"] = {k: list(v) if v else None for k, v in pal.items()}
    if args.source:
        side["source"] = args.source
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(vtt, f)
    side_path = os.path.splitext(args.out)[0] + ".doors.json"
    with open(side_path, "w", encoding="utf-8") as f:
        json.dump(side, f, indent=1)
    secret = sum(1 for d in side["doors"] if d["secret"])
    print(f"Saved {args.out}: {nx} x {ny} squares of {args.feet} ft, {ppg} px a square; "
          f"{len(vtt['line_of_sight'])} walls, {len(vtt['portals'])} doors ({secret} secret)")
    print(f"Saved {side_path}")
    for d in side["doors"]:
        if d["cut"]:
            print(f"  door {d['door']} ({' / '.join(d['rooms'])}): secret, cut through the wall (no door drawn)")
    for gap in side["openings"]:
        print(f"  opening {gap['opening']} (room {gap['room']}): a way out, left open (no line across it)")
    for line in side["unread"]:
        print("  could not read:", line)


def main():
    parser = argparse.ArgumentParser(description="Make a .uvtt map file from a square-grid dungeon map.")
    parser.add_argument("--pdf")
    parser.add_argument("--page", type=int, help="PDF page number (1 = first page of the file)")
    parser.add_argument("--bbox", help="the map's area, x0,y0,x1,y1 in PDF points")
    parser.add_argument("--dpi", type=int, default=320)
    parser.add_argument("--image")
    parser.add_argument("--marks", help="JSON {rooms: [[label, x, y]], secret: [[x, y]]} in picture pixels; "
                        "with --pdf, its keys replace the text layer's")
    parser.add_argument("--feet", type=int, help="feet a square, as the book gives it (never guessed)")
    parser.add_argument("--pitch", type=float, help="pixels a square, if the grid is not found "
                        "(with --offset-x and --offset-y)")
    parser.add_argument("--offset-x", type=float, help="pixels from the left edge to a grid line")
    parser.add_argument("--offset-y", type=float, help="pixels from the top edge to a grid line")
    parser.add_argument("--window", type=float,
                        help="the widest bare gap in an outer wall, in squares, that is a window and stays "
                        "shut; left out, only a slit or a gap with a thin line across it is")
    parser.add_argument("--source", help="the printed page, for the side file (e.g. 'p. 17')")
    parser.add_argument("--out")
    parser.add_argument("--overlay", nargs=2, metavar=("VTT", "PNG"))
    parser.add_argument("--check", metavar="VTT")
    args = parser.parse_args()
    try:
        act(parser, args)
    except MapError as error:
        sys.exit(str(error))


def act(parser, args):
    if args.overlay:
        overlay(*args.overlay)
        return
    if args.check:
        problems = check(args.check)
        for p in problems:
            print(p)
        print("sealed: every room shut in" if not problems else f"{len(problems)} problem(s)")
        sys.exit(1 if problems else 0)
    if not args.out or not args.feet or not (args.image or (args.pdf and args.page and args.bbox)):
        parser.error("give --out, --feet, and --image or --pdf with --page and --bbox")
    if args.pitch and (args.offset_x is None or args.offset_y is None):
        parser.error("--pitch needs --offset-x and --offset-y too")
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    run(args)


if __name__ == "__main__":
    main()
