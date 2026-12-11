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
each window and flight of stairs with its room, each room mark, the colours, the page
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
from collections import Counter, deque

SUB = 8                 # parts of a square the picture is sorted into
FLOOR, WALL, DOOR, DARK, OUTSIDE = 0, 1, 2, 3, 4
MIN_SPECK = SUB * SUB // 5  # wall pieces smaller than this (in parts) are specks
MIN_DOOR = SUB * SUB // 6  # door-coloured pieces smaller than this are edges of other marks
MAX_DOOR = 3 * SUB * SUB    # a door-coloured piece larger than this is a passage, not a door
WALL_SHARE = 0.7       # a part is wall when this share of its pixels is wall-coloured
STAIR_WALL_SHARE = 0.92  # on stairs, treads are floor: only solid wall counts
STAIR_LINES = 5.0      # treads a square, about: thin lines crossed per row or column
SIMPLIFY = 0.12         # squares: how far a traced line may move when its steps are smoothed
DARK_LIMIT = 130        # brightness: darker pixels are marks (discs, letters); a wall must be lighter
MAX_PIXELS = 16_000_000  # a larger picture stops: lower --dpi or cut a smaller area
MAX_CUT = 2 * SUB       # parts: a secret door is cut through a wall up to two squares thick


class MapError(Exception):
    """The map cannot be read as asked; the message says what to give instead."""


# ---------- colours ----------

def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def dist(a, b):
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5


def palette(counts):
    """counts: [(n, (r, g, b)), …]. Floor: the commonest light colour; wall: the commonest
    colour much darker than it, and lighter than DARK_LIMIT (black walls are not read: their
    edges' greys would be taken for marks); door: the commonest colour between them, far from both."""
    counts = sorted(counts, reverse=True)
    floor = next((c for n, c in counts if lum(c) > 180), None)
    if floor is None:
        raise MapError("No light floor colour found: the script reads maps drawn on a light floor")
    wall = next((c for n, c in counts if DARK_LIMIT < lum(c) < lum(floor) - 50), None)
    if wall is None:
        raise MapError("No wall colour found: walls must be a fill of one colour, darker than the "
                       "floor and lighter than near-black (black walls are not read)")
    total = sum(n for n, _ in counts)
    door = None
    for n, c in counts:
        if n < total * 0.0008:
            break
        if lum(wall) + 25 < lum(c) < lum(floor) - 25 and dist(c, floor) > 30 and dist(c, wall) > 30:
            door = c
            break
    return {"floor": floor, "wall": wall, "door": door, "dark": (50, 50, 50)}


def classify(rgb, pal):
    """rgb: (r, g, b) a pixel, any iterable. Returns one kind a pixel, as a bytearray."""
    refs = [(FLOOR, pal["floor"]), (WALL, pal["wall"]), (DARK, pal["dark"])]
    if pal.get("door"):
        refs.append((DOOR, pal["door"]))
    cache = {}
    out = bytearray()
    for c in rgb:
        k = cache.get(c)
        if k is None:
            k = DARK if lum(c) < DARK_LIMIT else min(refs, key=lambda r: dist(c, r[1]))[0]
            cache[c] = k
        out.append(k)
    return out


# ---------- the grid ----------

def thin_line_profiles(kind, w, h, reach=3):
    """Per column, how many pixels are wall-coloured with floor `reach` pixels to the left and
    right (a thin vertical line); per row, the same up and down."""
    cols = [0] * w
    rows = [0] * h
    for y in range(h):
        base = y * w
        for x in range(reach, w - reach):
            if kind[base + x] == WALL:
                if kind[base + x - reach] == FLOOR and kind[base + x + reach] == FLOOR:
                    cols[x] += 1
                if reach <= y < h - reach and kind[base - reach * w + x] == FLOOR \
                        and kind[base + reach * w + x] == FLOOR:
                    rows[y] += 1
    return cols, rows


def comb(profile, lo, hi, step=0.02):
    """The pitch and offset whose lines catch most of the profile."""
    n = len(profile)
    best = (0.0, lo, 0.0)
    p = lo
    while p <= hi:
        lines = int(n / p)
        if lines >= 3:
            for o10 in range(int(p * 4)):
                off = o10 / 4
                hit = 0
                k = 0
                while True:
                    x = off + k * p
                    if x >= n - 2:
                        break
                    i = int(round(x))
                    hit += max(profile[i], profile[i - 1] if i else 0, profile[i + 1])
                    k += 1
                score = hit / k
                if score > best[0]:
                    best = (score, p, off)
        p += step
    return best[1], best[2], best[0]


NO_GRID = "No grid found: give --pitch, --offset-x and --offset-y (pixels, read off the picture)"
GRID_FLOOR = 0.03       # a grid's lines must catch this share of the picture's width plus height


def find_grid(kind, w, h, lo=12, hi=160):
    """The grid's pitch and offsets, scored on the columns and rows together. The comb also
    scores whole multiples of the pitch well, so each fraction p/m of the best pitch is tried,
    smallest first, and taken when its added lines score over a third of the best's. Stops
    (MapError) when the lines are too faint to be a grid, when the pitch sits at the search's
    end, or when every other line is missing (the real pitch is past the search)."""
    cols, rows = thin_line_profiles(kind, w, h)

    def both(a, b, step):
        best = (0.0, a)
        p = a
        while p <= b:
            s = comb(cols, p, p, step)[2] + comb(rows, p, p, step)[2]
            if s > best[0]:
                best = (s, p)
            p += step
        return best

    score, p = both(lo, hi, 0.5)
    if score < GRID_FLOOR * (w + h):
        raise MapError(NO_GRID)
    for m in range(int(p / lo), 1, -1):
        s, q = both(p / m - 0.5, p / m + 0.5, 0.1)
        if (m * s - score) / (m - 1) > score / 3:   # the teeth p/m adds, on average
            p = q
            break
    if p < lo + 0.5 or p > hi - 0.5:
        raise MapError(NO_GRID)
    pxx, ox, _ = comb(cols, p - 0.3, p + 0.3, step=0.01)
    pyy, oy, _ = comb(rows, p - 0.3, p + 0.3, step=0.01)
    p = (pxx + pyy) / 2
    if uneven(cols, p, ox) or uneven(rows, p, oy):
        raise MapError(NO_GRID)
    # the comb is loose by a pixel a line; fit a straight line through the lines' own peaks
    fits = [fit_lines(cols, p, ox), fit_lines(rows, p, oy)]
    if not all(fits):     # fewer than three lines on an axis
        raise MapError(NO_GRID)
    p = (fits[0][0] + fits[1][0]) / 2
    return p, fits[0][1] % p, fits[1][1] % p


def uneven(profile, pitch, off):
    """True when every other line of the comb is much fainter than the rest: the pitch is half
    the real one."""
    heights = [[], []]
    k = 0
    while off + k * pitch < len(profile) - 2:
        i = int(round(off + k * pitch))
        heights[k % 2].append(max(profile[max(0, i - 1):i + 2]))
        k += 1
    if not heights[1]:
        return False
    a, b = (sum(v) / len(v) for v in heights)
    return min(a, b) < max(a, b) / 3


def fit_lines(profile, pitch, off):
    """Each grid line's peak near where the comb put it (weighted by its height), then the
    least-squares pitch and offset through them. None with fewer than three lines."""
    pts = []
    k = 0
    while off + k * pitch < len(profile) - 3:
        c = int(round(off + k * pitch))
        window = [(profile[i], i) for i in range(max(0, c - 3), min(len(profile), c + 4))]
        height = max(window)[0]
        if height > 0:
            peak = [i for v, i in window if v == height]
            pts.append((k, sum(peak) / len(peak), height))
        k += 1
    if len(pts) < 3:
        return None
    sw = sum(wt for _, _, wt in pts)
    mk = sum(k * wt for k, _, wt in pts) / sw
    mx = sum(x * wt for _, x, wt in pts) / sw
    var = sum(wt * (k - mk) ** 2 for k, _, wt in pts)
    if not var:
        return None
    slope = sum(wt * (k - mk) * (x - mx) for k, x, wt in pts) / var
    return slope, mx - slope * mk


# ---------- parts of a square ----------

def squares(w, h, pitch, ox, oy):
    """The first grid line at or before the picture's edge, and whole squares to past its far
    edge (a sliver under a twentieth of a square is let go)."""
    x0 = ox - math.ceil(ox / pitch - 0.05) * pitch
    y0 = oy - math.ceil(oy / pitch - 0.05) * pitch
    return x0, y0, math.ceil((w - x0) / pitch - 0.05), math.ceil((h - y0) / pitch - 0.05)


def stair_squares(kind, w, h, pitch, x0, y0, nx, ny):
    """Squares drawn as stairs: many thin parallel lines (treads) one way, few the other.
    Splatter crosses about as often both ways; a plain wall or floor hardly at all."""
    found = set()
    inset = max(1, int(pitch / 15))
    for sy in range(ny):
        ya, yb = int(y0 + sy * pitch) + inset, int(y0 + (sy + 1) * pitch) - inset
        for sx in range(nx):
            xa, xb = int(x0 + sx * pitch) + inset, int(x0 + (sx + 1) * pitch) - inset
            if xa < 0 or ya < 0 or xb > w or yb > h:
                continue
            across = down = 0
            for y in range(ya, yb):
                base = y * w
                prev = kind[base + xa] == WALL
                for x in range(xa + 1, xb):
                    cur = kind[base + x] == WALL
                    across += cur != prev
                    prev = cur
            for x in range(xa, xb):
                prev = kind[ya * w + x] == WALL
                for y in range(ya + 1, yb):
                    cur = kind[y * w + x] == WALL
                    down += cur != prev
                    prev = cur
            a, d = across / (yb - ya), down / (xb - xa)
            if max(a, d) >= STAIR_LINES and max(a, d) >= 2.2 * min(a, d):
                found.add((sx, sy))
    # one square alone is more likely a mark than a flight of stairs
    return {(x, y) for x, y in found
            if any((x + dx, y + dy) in found for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))}


def door_boxes(kind, w, h, pitch):
    """Door-coloured blobs found on the pixels themselves (so where the grid falls does not
    matter): pieces whose boxes touch are one (a letter over a door splits it), kept if the
    size of a door (a fifth of a square across, at most about two squares long) and mostly
    filled."""
    # the core of a door: door-coloured with door-coloured pixels all round (a grid line's
    # one-pixel halo has none, so it no longer joins a door to its neighbours)
    core = bytearray(w * h)
    for y in range(1, h - 1):
        base = y * w
        for x in range(1, w - 1):
            i = base + x
            if kind[i] == DOOR and kind[i - 1] == DOOR and kind[i + 1] == DOOR \
                    and kind[i - w] == DOOR and kind[i + w] == DOOR:
                core[i] = 1
    seen = bytearray(w * h)
    boxes = []
    for start in range(w * h):
        if not core[start] or seen[start]:
            continue
        seen[start] = 1
        q = [start]
        n = 0
        x0 = x1 = start % w
        y0 = y1 = start // w
        while q:
            i = q.pop()
            n += 1
            x, y = i % w, i // w
            x0, x1, y0, y1 = min(x0, x), max(x1, x), min(y0, y), max(y1, y)
            for j in (i - 1 if x else -1, i + 1 if x < w - 1 else -1, i - w, i + w):
                if 0 <= j < w * h and core[j] and not seen[j]:
                    seen[j] = 1
                    q.append(j)
        if n >= max(20, pitch * pitch / 100):   # the halo of a grid dot or a speck is smaller
            boxes.append([x0 - 1, y0 - 1, x1 + 2, y1 + 2, n])
    merged = True
    while merged:      # join boxes that touch
        merged = False
        out = []
        for b in boxes:
            for o in out:
                if b[0] <= o[2] + 2 and o[0] <= b[2] + 2 and b[1] <= o[3] + 2 and o[1] <= b[3] + 2:
                    o[0], o[1], o[2], o[3], o[4] = min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3]), o[4] + b[4]
                    merged = True
                    break
            else:
                out.append(b)
        boxes = out
    keep = []
    for x0, y0, x1, y1, n in boxes:
        short, long_ = sorted((x1 - x0, y1 - y0))
        if short >= 0.2 * pitch and long_ <= 2.2 * pitch and n >= 0.45 * (x1 - x0) * (y1 - y0):
            keep.append((x0, y0, x1, y1))
    return keep


def sort_parts(kind, w, h, pitch, ox, oy, stairs=frozenset(), doors=None):
    """Cut the picture into squares from the grid line at or before its left/top edge, each
    square into SUB×SUB parts, and give each part its commonest kind (dark marks ignored)."""
    x0, y0, nx, ny = squares(w, h, pitch, ox, oy)
    gw, gh = nx * SUB, ny * SUB
    part = pitch / SUB
    grid = [[FLOOR] * gw for _ in range(gh)]
    for gy in range(gh):
        ya = int(y0 + gy * part)
        yb = int(y0 + (gy + 1) * part)
        for gx in range(gw):
            xa = int(x0 + gx * part)
            xb = int(x0 + (gx + 1) * part)
            c = [0, 0, 0, 0]
            for y in range(max(ya, 0), min(yb, h)):
                base = y * w
                for x in range(max(xa, 0), min(xb, w)):
                    c[kind[base + x]] += 1
            known = c[FLOOR] + c[WALL] + c[DOOR]
            if known == 0 and c[DARK] == 0:
                grid[gy][gx] = FLOOR          # off the picture: paper
            elif known < 0.25 * (known + c[DARK]):   # a mark's ink over a wall or door: vote on what shows
                grid[gy][gx] = DARK
            elif c[WALL] >= (STAIR_WALL_SHARE if (gx // SUB, gy // SUB) in stairs else WALL_SHARE) * known:
                grid[gy][gx] = WALL           # splatter on a floor is thinner than this
            elif c[DOOR] >= 0.5 * known:
                grid[gy][gx] = DOOR
            else:
                grid[gy][gx] = FLOOR
    for bx0, by0, bx1, by1 in doors or []:
        # every part whose middle is inside a door's box is door too (where the grid cuts a door
        # thinly, its parts may vote floor)
        for gy in range(max(0, int((by0 - y0) / part)), min(gh, int((by1 - y0) / part) + 1)):
            my = y0 + (gy + 0.5) * part
            if not by0 <= my <= by1:
                continue
            for gx in range(max(0, int((bx0 - x0) / part)), min(gw, int((bx1 - x0) / part) + 1)):
                mx = x0 + (gx + 0.5) * part
                if bx0 <= mx <= bx1:
                    grid[gy][gx] = DOOR
    return grid, (x0, y0, nx, ny)


def neighbours(x, y, w, h):
    if x > 0:
        yield x - 1, y
    if x < w - 1:
        yield x + 1, y
    if y > 0:
        yield x, y - 1
    if y < h - 1:
        yield x, y + 1


def components(grid, test):
    h, w = len(grid), len(grid[0])
    seen = [[False] * w for _ in range(h)]
    out = []
    for y in range(h):
        for x in range(w):
            if seen[y][x] or not test(grid[y][x]):
                continue
            cells = []
            q = deque([(x, y)])
            seen[y][x] = True
            while q:
                cx, cy = q.popleft()
                cells.append((cx, cy))
                for nx, ny in neighbours(cx, cy, w, h):
                    if not seen[ny][nx] and test(grid[ny][nx]):
                        seen[ny][nx] = True
                        q.append((nx, ny))
            out.append(cells)
    return out


def fill_dark(grid):
    """Dark parts (discs, letters) take the commonest kind around them, layer by layer."""
    h, w = len(grid), len(grid[0])
    for _ in range(4 * SUB):
        todo = [(x, y) for y in range(h) for x in range(w) if grid[y][x] == DARK]
        if not todo:
            return
        changes = []
        for x, y in todo:
            c = Counter(grid[ny][nx] for nx, ny in neighbours(x, y, w, h) if grid[ny][nx] != DARK)
            if c:
                changes.append((x, y, c.most_common(1)[0][0]))
        for x, y, k in changes:
            grid[y][x] = k
    for y in range(h):
        for x in range(w):
            if grid[y][x] == DARK:
                grid[y][x] = FLOOR


def clean(grid):
    """Drop wall specks; a door-coloured piece too big for a door is a passage (floor)."""
    for cells in components(grid, lambda k: k == WALL):
        xs = [x for x, _ in cells]
        ys = [y for _, y in cells]
        box = (max(xs) - min(xs) + 1) * (max(ys) - min(ys) + 1)
        if len(cells) < MIN_SPECK or (len(cells) < SUB * SUB and len(cells) < 0.55 * box):
            for x, y in cells:
                grid[y][x] = FLOOR
    doors = []
    for cells in components(grid, lambda k: k == DOOR):
        xs = [x for x, _ in cells]
        ys = [y for _, y in cells]
        long_side = max(max(xs) - min(xs), max(ys) - min(ys)) + 1
        small = len(cells) < MIN_DOOR or long_side < SUB // 2    # under half a square across
        way = None if len(cells) > MAX_DOOR or small else in_wall(grid, cells)
        if way is not None:   # the door's line, along its wall, must be half a square or more
            if (max(ys) - min(ys) if way == "upright" else max(xs) - min(xs)) + 1 < SUB // 2:
                way = None
        if way is None:
            for x, y in cells:
                grid[y][x] = FLOOR
        else:
            doors.append((cells, way == "upright"))
    return doors


def in_wall(grid, cells):
    """A door sits in a wall: past both ends of one of its sides there is wall. Returns which
    way its line runs ("across" or "upright"), or None for a patch of colour on a floor."""
    h, w = len(grid), len(grid[0])
    xs = [x for x, _ in cells]
    ys = [y for _, y in cells]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)

    def wall_share(points):
        points = [(x, y) for x, y in points if 0 <= x < w and 0 <= y < h]
        return sum(1 for x, y in points if grid[y][x] == WALL) / max(1, len(points))

    def end(points_at):    # the wall's share one or two parts past an end (a sliver may sit between)
        return max(wall_share(points_at(1)), wall_share(points_at(2)))

    a = min(end(lambda k: [(x0 - k, y) for y in range(y0, y1 + 1)]),
            end(lambda k: [(x1 + k, y) for y in range(y0, y1 + 1)]))
    d = min(end(lambda k: [(x, y0 - k) for x in range(x0, x1 + 1)]),
            end(lambda k: [(x, y1 + k) for x in range(x0, x1 + 1)]))
    if max(a, d) < 0.25:
        return None
    return "upright" if d > a else "across"   # the door's line runs between its two walls


def mark_outside(grid, reach=6):
    """Floor reached from the picture's edge is outside. The flood passes only where the floor
    is wider than a window (more than `reach` parts from any wall or door: a gap up to 1.5
    squares wide, with the default), then spreads back
    `reach` parts: so a narrow gap in an outer wall (a window, an arrow slit) stays shut, and
    its mouth is traced as wall. A door is never crossed."""
    h, w = len(grid), len(grid[0])
    far = [[0] * w for _ in range(h)]   # distance in parts to the nearest wall or door
    q = deque()
    INF = 10 ** 6
    for y in range(h):
        for x in range(w):
            if grid[y][x] in (WALL, DOOR):
                q.append((x, y))
            else:
                far[y][x] = INF
    while q:
        cx, cy = q.popleft()
        for nx, ny in neighbours(cx, cy, w, h):
            if far[ny][nx] > far[cy][cx] + 1:
                far[ny][nx] = far[cy][cx] + 1
                q.append((nx, ny))
    q = deque()
    for y in range(h):
        for x in range(w):
            if (x in (0, w - 1) or y in (0, h - 1)) and grid[y][x] == FLOOR and far[y][x] > reach:
                grid[y][x] = OUTSIDE
                q.append((x, y))
    while q:
        cx, cy = q.popleft()
        for nx, ny in neighbours(cx, cy, w, h):
            if grid[ny][nx] == FLOOR and far[ny][nx] > reach:
                grid[ny][nx] = OUTSIDE
                q.append((nx, ny))
    edge = [(x, y) for y in range(h) for x in range(w) if grid[y][x] == OUTSIDE]
    for _ in range(reach):
        nxt = []
        for cx, cy in edge:
            for nx, ny in neighbours(cx, cy, w, h):
                if grid[ny][nx] == FLOOR:
                    grid[ny][nx] = OUTSIDE
                    nxt.append((nx, ny))
        edge = nxt


def close_pockets(grid, keep):
    """A floor piece with no room mark in it: wall if smaller than a square and shut in (a hole
    in a wall); outside if it touches the outside and is small (under four squares) with no door
    (a nook the outside's flood could not reach). Any other unmarked piece that touches the
    outside stays floor, walled from it, and is returned as a line for "unread"."""
    h, w = len(grid), len(grid[0])
    unread = []
    for cells in components(grid, lambda k: k == FLOOR):
        if keep.intersection(cells):
            continue
        around = {grid[ny][nx] for x, y in cells for nx, ny in neighbours(x, y, w, h)}
        if OUTSIDE not in around:
            if len(cells) < SUB * SUB:
                for x, y in cells:
                    grid[y][x] = WALL
        elif len(cells) < 4 * SUB * SUB and DOOR not in around:
            for x, y in cells:
                grid[y][x] = OUTSIDE
        else:
            x, y = min(cells)
            unread.append(f"a floor of {len(cells) / SUB / SUB:.0f} squares at ({x / SUB:.1f}, {y / SUB:.1f}) "
                          "squares, with no room mark, touches the outside: kept as a room, walled off")
    return unread


# ---------- walls ----------

def boundary_edges(grid):
    """Unit edges (in parts) between open (floor, door) and closed (wall, outside) parts, and
    between a door and the outside (an outer door's far face stays open: no edge)."""
    h, w = len(grid), len(grid[0])
    is_open = lambda k: k in (FLOOR, DOOR)  # noqa: E731
    edges = set()
    for y in range(h):
        for x in range(w):
            a = grid[y][x]
            for dx, dy in ((1, 0), (0, 1)):
                nx, ny = x + dx, y + dy
                b = grid[ny][nx] if nx < w and ny < h else OUTSIDE
                if is_open(a) == is_open(b):
                    continue
                if DOOR in (a, b) and OUTSIDE in (a, b):
                    continue
                if dx:   # vertical edge at x+1, from y to y+1
                    edges.add(((x + 1, y), (x + 1, y + 1)))
                else:
                    edges.add(((x, y + 1), (x + 1, y + 1)))
            if x == 0 and is_open(a):
                edges.add(((0, y), (0, y + 1)))
            if y == 0 and is_open(a):
                edges.add(((x, 0), (x + 1, 0)))
    return edges


def window_edges(grid):
    """Edges where a room's floor meets the outside: the mouth of a gap in an outer wall too
    narrow for the outside to come in (a window). They are walls in the file too."""
    h, w = len(grid), len(grid[0])
    edges = set()
    for y in range(h):
        for x in range(w):
            for dx, dy in ((1, 0), (0, 1)):
                nx, ny = x + dx, y + dy
                if nx >= w or ny >= h or {grid[y][x], grid[ny][nx]} != {FLOOR, OUTSIDE}:
                    continue
                edges.add(((x + 1, y), (x + 1, y + 1)) if dx else ((x, y + 1), (x + 1, y + 1)))
    return edges


def chain(edges):
    """Join unit edges into polylines, breaking at junctions."""
    adj = {}
    for a, b in edges:
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
    used = set()
    lines = []

    def key(a, b):
        return (a, b) if a < b else (b, a)

    def walk(start, nxt):
        line = [start, nxt]
        used.add(key(start, nxt))
        prev, cur = start, nxt
        while len(adj[cur]) == 2:
            n = adj[cur][0] if adj[cur][1] == prev else adj[cur][1]
            if key(cur, n) in used:
                break
            used.add(key(cur, n))
            line.append(n)
            prev, cur = cur, n
        return line

    for p in sorted(adj):
        if len(adj[p]) != 2:
            for n in adj[p]:
                if key(p, n) not in used:
                    lines.append(walk(p, n))
    for p in sorted(adj):          # closed loops
        for n in adj[p]:
            if key(p, n) not in used:
                lines.append(walk(p, n))
    return lines


def simplify(points, tol):
    """Douglas-Peucker; keeps the ends."""
    if len(points) < 3:
        return points
    (ax, ay), (bx, by) = points[0], points[-1]
    dx, dy = bx - ax, by - ay
    norm = math.hypot(dx, dy)
    best, idx = -1.0, 0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        d = abs(dy * (px - ax) - dx * (py - ay)) / norm if norm else math.hypot(px - ax, py - ay)
        if d > best:
            best, idx = d, i
    if best <= tol:
        return [points[0], points[-1]]
    return simplify(points[:idx + 1], tol)[:-1] + simplify(points[idx:], tol)


def walls(grid):
    out = []
    for line in chain(boundary_edges(grid)):
        pts = [(x / SUB, y / SUB) for x, y in line]
        if pts[0] == pts[-1] and len(pts) > 3:
            # a closed loop: split it at its farthest point so both halves simplify well
            far = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
            a = simplify(pts[:far + 1], SIMPLIFY)
            b = simplify(pts[far:], SIMPLIFY)
            pts = a[:-1] + b
        else:
            pts = simplify(pts, SIMPLIFY)
        out.append([{"x": round(x, 4), "y": round(y, 4)} for x, y in pts])
    return out


# ---------- doors ----------

def portal_from_cells(cells, upright=None):
    """The door's line through the middle of its cells: along the longer side for a drawn
    door (it lies along its wall), or as `upright` says for a cut one."""
    xs = [x for x, _ in cells]
    ys = [y for _, y in cells]
    x0, x1 = min(xs), max(xs) + 1
    y0, y1 = min(ys), max(ys) + 1
    if upright is None:
        upright = x1 - x0 < y1 - y0
    if not upright:             # a door in a wall that runs across; its line runs across
        yc = (y0 + y1) / 2
        a, b, rot = (x0, yc), (x1, yc), 0.0
    else:
        xc = (x0 + x1) / 2
        a, b, rot = (xc, y0), (xc, y1), math.pi / 2
    return {
        "position": {"x": round((a[0] + b[0]) / 2 / SUB, 4), "y": round((a[1] + b[1]) / 2 / SUB, 4)},
        "bounds": [{"x": round(a[0] / SUB, 4), "y": round(a[1] / SUB, 4)},
                   {"x": round(b[0] / SUB, 4), "y": round(b[1] / SUB, 4)}],
        "rotation": round(rot, 6), "closed": True, "freestanding": False,
    }


def cut_secret_door(grid, gx, gy, reach=2 * SUB):
    """No door drawn by an S mark at part (gx, gy): find the shortest straight run of wall
    near it, at most MAX_CUT parts (two squares) thick, that has floor at both ends, and make it
    a door. Returns (its cells, whether its line stands upright), or None."""
    h, w = len(grid), len(grid[0])
    best = None
    for cy in range(max(0, gy - reach), min(h, gy + reach + 1)):
        for cx in range(max(0, gx - reach), min(w, gx + reach + 1)):
            if grid[cy][cx] != WALL:
                continue
            for dx, dy in ((1, 0), (0, 1)):
                # step back to the wall's start, then forward to its end
                sx, sy = cx, cy
                while 0 <= sx - dx < w and 0 <= sy - dy < h and grid[sy - dy][sx - dx] == WALL:
                    sx, sy = sx - dx, sy - dy
                ex, ey = cx, cy
                while 0 <= ex + dx < w and 0 <= ey + dy < h and grid[ey + dy][ex + dx] == WALL:
                    ex, ey = ex + dx, ey + dy
                bx, by = sx - dx, sy - dy
                fx, fy = ex + dx, ey + dy
                if not (0 <= bx < w and 0 <= by < h and 0 <= fx < w and 0 <= fy < h):
                    continue
                if grid[by][bx] != FLOOR or grid[fy][fx] != FLOOR:
                    continue
                length = abs(ex - sx) + abs(ey - sy) + 1
                if length > MAX_CUT:
                    continue
                d = math.hypot(cx - gx, cy - gy)
                score = length + d / 2
                if best is None or score < best[0]:
                    best = (score, sx, sy, ex, ey, dx, dy)
    if not best:
        return None
    _, sx, sy, ex, ey, dx, dy = best
    width = SUB // 2       # half a square wide
    cells = []
    for i in range(-(width // 2), width - width // 2):
        x, y = sx, sy
        while True:
            px, py = (x + i, y) if dy else (x, y + i)
            if 0 <= px < w and 0 <= py < h and grid[py][px] == WALL:
                cells.append((px, py))
            if (x, y) == (ex, ey):
                break
            x, y = x + dx, y + dy
    for x, y in cells:
        grid[y][x] = DOOR
    return cells, bool(dx)      # a cut along a row is crossed sideways: its door line stands upright


# ---------- rooms ----------

def regions(grid):
    """Floor regions with doors as barriers: part -> region index."""
    owner = {}
    for i, cells in enumerate(components(grid, lambda k: k == FLOOR)):
        for c in cells:
            owner[c] = i
    return owner


def door_sides(grid, cells, owner):
    h, w = len(grid), len(grid[0])
    found = set()
    for x, y in cells:
        for nx, ny in neighbours(x, y, w, h):
            if (nx, ny) in owner:
                found.add(owner[(nx, ny)])
            elif grid[ny][nx] == OUTSIDE:
                found.add("outside")
    return found


# ---------- the whole map ----------

def trace(kind, w, h, feet, marks=None, grid_override=None, window=1.5):
    """kind: one kind a pixel (classify()). marks, all in picture pixels, any key left out:
    "rooms": [[label, x, y], …] the room marks; "secret": [[x, y], …] the S marks;
    "ink": [[x0, y0, x1, y1], …] letters printed in the wall's colour (an S over a door),
    ignored when sorting; "cover": [[x0, y0, x1, y1], …] a number's disc, which hides what is
    under it (filled from around). Returns (vtt without image, side, crop box)."""
    marks = marks or {}
    for bx0, by0, bx1, by1 in marks.get("ink", []):
        # a letter printed over a wall or a door (an S on a secret door) in the wall's colour:
        # its pixels vote for nothing, like a dark mark
        for y in range(max(0, int(by0)), min(h, int(by1) + 1)):
            for x in range(max(0, int(bx0)), min(w, int(bx1) + 1)):
                if kind[y * w + x] == WALL:
                    kind[y * w + x] = DARK
    for bx0, by0, bx1, by1 in marks.get("cover", []):
        for y in range(max(0, int(by0)), min(h, int(by1) + 1)):
            for x in range(max(0, int(bx0)), min(w, int(bx1) + 1)):
                kind[y * w + x] = DARK
    pitch, ox, oy = grid_override or find_grid(kind, w, h)
    stairs = stair_squares(kind, w, h, pitch, *squares(w, h, pitch, ox, oy))
    grid, (x0, y0, nx, ny) = sort_parts(kind, w, h, pitch, ox, oy, stairs, door_boxes(kind, w, h, pitch))
    fill_dark(grid)
    found = clean(grid)
    door_cells = [cells for cells, _ in found]

    def to_part(px, py):
        return int((px - x0) / pitch * SUB), int((py - y0) / pitch * SUB)

    unread = []
    secret_of = {}
    cut_of = {}
    upright_of = {i: up for i, (_, up) in enumerate(found)}
    for sx, sy in marks.get("secret", []):
        gx, gy = to_part(sx, sy)
        near = None
        for i, cells in enumerate(door_cells):
            d = min(math.hypot(x - gx, y - gy) for x, y in cells)
            if d <= 0.75 * SUB and (near is None or d < near[0]):
                near = (d, i)
        if near:
            secret_of[near[1]] = True
        else:
            cut = cut_secret_door(grid, gx, gy)
            if cut:
                door_cells.append(cut[0])
                secret_of[len(door_cells) - 1] = True
                cut_of[len(door_cells) - 1] = True
                upright_of[len(door_cells) - 1] = cut[1]
            else:
                unread.append(f"S mark at ({sx:.0f}, {sy:.0f}) px: no door drawn and no wall under "
                              "two squares thick to cut beside it")
    mark_outside(grid, reach=max(1, round(window * SUB / 2)))
    if marks.get("rooms"):
        unread += close_pockets(grid, {to_part(rx, ry) for _, rx, ry in marks["rooms"]})
    else:
        unread.append("no room marks: nooks by the outside were not closed, and the sealed check "
                      "has nothing to fill from (give --marks)")
    owner = regions(grid)

    rooms = []
    room_of_region = {}
    for label, rx, ry in marks.get("rooms", []):
        gx, gy = to_part(rx, ry)
        reg = None
        for r in range(0, SUB):   # a disc may sit on a wall's edge: look a little around it
            for cx in range(gx - r, gx + r + 1):
                for cy in range(gy - r, gy + r + 1):
                    if (cx, cy) in owner:
                        reg = owner[(cx, cy)]
                        break
                if reg is not None:
                    break
            if reg is not None:
                break
        room = {"room": str(label), "x": round(gx / SUB, 2), "y": round(gy / SUB, 2)}
        if reg is not None:   # where the floor was found, if the mark sits off it
            room["x"], room["y"] = round((cx + 0.5) / SUB, 2), round((cy + 0.5) / SUB, 2)
        rooms.append(room)
        if reg is None:
            unread.append(f"room {label}: its mark is not on a floor the script found")
        else:
            room_of_region.setdefault(reg, []).append(str(label))

    portals, doors = [], []
    for i, cells in enumerate(door_cells):
        sides = door_sides(grid, cells, owner)
        names = sorted({"outside" if s == "outside" else "/".join(room_of_region.get(s, ["?"])) for s in sides})
        portals.append(portal_from_cells(cells, upright_of.get(i)))
        doors.append({"door": i, "rooms": names, "secret": bool(secret_of.get(i)), "cut": bool(cut_of.get(i))})

    def room_name(reg):
        return "/".join(room_of_region.get(reg, ["?"]))

    windows = []
    for line in chain(window_edges(grid)):
        a, b = line[0], line[-1]
        x, y = line[len(line) // 2]
        near = [owner[c] for c in ((x, y), (x - 1, y), (x, y - 1), (x - 1, y - 1)) if c in owner]
        windows.append({"window": len(windows), "room": room_name(near[0]) if near else "?",
                        "from": {"x": a[0] / SUB, "y": a[1] / SUB}, "to": {"x": b[0] / SUB, "y": b[1] / SUB}})
    flights = []
    for cells in components([[1 if (x, y) in stairs else 0 for x in range(nx)] for y in range(ny)], lambda k: k == 1):
        regs = {owner[(x * SUB + i, y * SUB + j)] for x, y in cells for i in range(SUB) for j in range(SUB)
                if (x * SUB + i, y * SUB + j) in owner}
        xs = [x for x, _ in cells]
        ys = [y for _, y in cells]
        flights.append({"stairs": len(flights), "rooms": sorted(room_name(r) for r in regs) or ["?"],
                        "squares": [min(xs), min(ys), max(xs) + 1, max(ys) + 1]})

    vtt = {
        "format": 0.3,
        "resolution": {"map_origin": {"x": 0, "y": 0}, "map_size": {"x": nx, "y": ny},
                       "pixels_per_grid": int(round(pitch))},
        "line_of_sight": walls(grid),
        "objects_line_of_sight": [],
        "portals": portals,
        "environment": {"baked_lighting": True, "ambient_light": "ffffffff"},
        "lights": [],
    }
    side = {"feetPerSquare": feet, "squares": [nx, ny], "pitchPx": round(pitch, 3),
            "doors": doors, "windows": windows, "stairs": flights, "rooms": rooms, "unread": unread}
    return vtt, side, (x0, y0, nx, ny, pitch)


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
    for line in side["unread"]:
        print("  could not read:", line)


def read_vtt(path):
    if not os.path.exists(path):
        raise MapError(f"No file {path}")
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def overlay(path, out):
    """Draw the file's grid (thin grey), walls (red), doors (green), secret doors (magenta;
    a cut one, where no door was drawn, in dark purple), and from the side file the windows
    (light blue), stairs (orange boxes) and room marks (blue rings), over its own picture:
    read from the written file, so it shows what a VTT will load."""
    from PIL import Image, ImageDraw
    vtt = read_vtt(path)
    side_path = os.path.splitext(path)[0] + ".doors.json"
    side = read_vtt(side_path) if os.path.exists(side_path) else {"doors": [], "rooms": []}
    ppg = vtt["resolution"]["pixels_per_grid"]
    ox, oy = vtt["resolution"]["map_origin"]["x"], vtt["resolution"]["map_origin"]["y"]
    image = Image.open(io.BytesIO(base64.b64decode(vtt["image"]))).convert("RGB")
    image = Image.blend(image, Image.new("RGB", image.size, (255, 255, 255)), 0.35)
    draw = ImageDraw.Draw(image)
    at = lambda p: ((p["x"] - ox) * ppg, (p["y"] - oy) * ppg)  # noqa: E731
    width = max(2, ppg // 12)
    for i in range(1, image.width // ppg):
        draw.line([(i * ppg, 0), (i * ppg, image.height)], fill=(150, 150, 150), width=1)
    for i in range(1, image.height // ppg):
        draw.line([(0, i * ppg), (image.width, i * ppg)], fill=(150, 150, 150), width=1)
    for line in vtt["line_of_sight"]:
        draw.line([at(p) for p in line], fill=(220, 30, 30), width=width)
    secret = {d["door"] for d in side.get("doors", []) if d.get("secret")}
    cut = {d["door"] for d in side.get("doors", []) if d.get("cut")}
    for i, portal in enumerate(vtt["portals"]):
        colour = (110, 0, 140) if i in cut else (210, 0, 210) if i in secret else (0, 160, 60)
        a, b = at(portal["bounds"][0]), at(portal["bounds"][1])
        draw.line([a, b], fill=colour, width=width * 2)
        cx, cy = at(portal["position"])
        draw.text((cx + 4, cy + 4), ("S" if i in secret else "D") + str(i), fill=colour)
    for win in side.get("windows", []):
        draw.line([at(win["from"]), at(win["to"])], fill=(0, 150, 220), width=width * 2)
    for flight in side.get("stairs", []):
        x0, y0, x1, y1 = flight["squares"]
        draw.rectangle([x0 * ppg, y0 * ppg, x1 * ppg, y1 * ppg], outline=(230, 140, 0), width=width)
    for room in side.get("rooms", []):
        x, y = room["x"] * ppg, room["y"] * ppg
        r = ppg // 5
        draw.ellipse([x - r, y - r, x + r, y + r], outline=(30, 30, 200), width=2)
    image.save(out)
    print(f"Saved {out} ({image.width} x {image.height} px)")


def check(path, scale=16):
    """With every door shut, fill from each room mark over a drawing of the file's walls and
    doors: a room that reaches the map's edge, or another room's mark, has a gap."""
    vtt = read_vtt(path)
    side_path = os.path.splitext(path)[0] + ".doors.json"
    if not os.path.exists(side_path):
        raise MapError(f"No side file {side_path}: the sealed check fills from its room marks")
    side = read_vtt(side_path)
    nx, ny = vtt["resolution"]["map_size"]["x"], vtt["resolution"]["map_size"]["y"]
    return sealed(vtt, side["rooms"], nx, ny, scale)


def sealed(vtt, rooms, nx, ny, scale=16):
    """Problems, as plain lines; none means every room is shut in. At 16 a square, a gap of one
    part (an eighth of a square) is two pixels wide, so the fill finds it."""
    w, h = nx * scale + 1, ny * scale + 1
    block = [[False] * w for _ in range(h)]

    def line(a, b):
        ax, ay = a["x"] * scale, a["y"] * scale
        bx, by = b["x"] * scale, b["y"] * scale
        steps = int(max(abs(bx - ax), abs(by - ay)) * 2) + 1
        for i in range(steps + 1):
            t = i / steps
            x, y = ax + (bx - ax) * t, ay + (by - ay) * t
            for px in (math.floor(x), math.ceil(x)):
                for py in (math.floor(y), math.ceil(y)):
                    if 0 <= px < w and 0 <= py < h:
                        block[py][px] = True

    for poly in vtt["line_of_sight"]:
        for a, b in zip(poly, poly[1:]):
            line(a, b)
    for portal in vtt["portals"]:
        line(*portal["bounds"])
    if not rooms:
        return ["no room marks to fill from"]
    problems = []
    marks = {(min(w - 1, int(r["x"] * scale)), min(h - 1, int(r["y"] * scale))): r["room"] for r in rooms}
    for (sx, sy), label in marks.items():
        if block[sy][sx]:
            problems.append(f"room {label}: its mark is on a wall")
            continue
        seen = {(sx, sy)}
        q = deque([(sx, sy)])
        edge = False
        others = set()
        while q:
            x, y = q.popleft()
            if x in (0, w - 1) or y in (0, h - 1):
                edge = True
            if (x, y) in marks and marks[(x, y)] != label:
                others.add(marks[(x, y)])
            for nx2, ny2 in neighbours(x, y, w, h):
                if (nx2, ny2) not in seen and not block[ny2][nx2]:
                    seen.add((nx2, ny2))
                    q.append((nx2, ny2))
        if edge:
            problems.append(f"room {label} reaches the map's edge with every door shut")
        if others:
            problems.append(f"room {label} shares its floor with {', '.join(sorted(others))} with every door shut")
    return problems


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
    parser.add_argument("--window", type=float, default=1.5,
                        help="the widest gap in an outer wall, in squares, that is a window and stays shut")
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
