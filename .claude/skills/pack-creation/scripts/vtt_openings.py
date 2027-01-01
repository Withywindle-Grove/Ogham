"""The gaps in outer walls: which are windows and which are ways out. See vtt_from_map.py."""
from statistics import median

from vtt_base import DARK, DOOR, FLOOR, OUTSIDE, SUB, WALL
from vtt_grid import thin_line_profiles
from vtt_parts import components, mark_outside, neighbours

WIDEST_OPENING = 3.0    # squares: the widest way in the flood is tried against before it is let through
SLIT = 0.75             # squares: a bare gap narrower than this is a window (an arrow slit)
LINE_SHARE = 0.9        # a thin line across a gap is ink along this share of it
MOST_LINES = 2          # more lines than this across one gap are treads, not a window


def flood_outside(grid, marks, reach):
    """mark_outside, as narrow as keeps the rooms in. What is a room is read from the widest
    flood (WIDEST_OPENING): each floor piece there that holds a room mark (a part) or has a door
    on it. Where the flood from `reach` takes more than a square of one of them, the next width
    up is tried. The grid is padded for the wider floods, so that the outside is still found past
    a narrow margin. With no marks nothing is protected."""
    h, w = len(grid), len(grid[0])

    def flooded(r, pad):
        out = [[FLOOR] * (w + 2 * pad) for _ in range(pad)]
        out += [[FLOOR] * pad + list(row) + [FLOOR] * pad for row in grid]
        out += [[FLOOR] * (w + 2 * pad) for _ in range(pad)]
        mark_outside(out, r)
        return [row[pad:pad + w] for row in out[pad:pad + h]]

    best = flooded(reach, 0)
    widest = round(WIDEST_OPENING * SUB / 2)
    if marks and reach < widest:
        wide = flooded(widest, widest + 1)
        rooms = [cells for cells in components(wide, lambda k: k == FLOOR)
                 if marks.intersection(cells)
                 or any(wide[ny][nx] == DOOR for x, y in cells for nx, ny in neighbours(x, y, w, h))]

        def dry(g):
            return all(sum(g[y][x] == OUTSIDE for x, y in cells) <= SUB * SUB for cells in rooms)

        if not dry(best):
            wider = (flooded(r, r + 1) for r in range(reach + 1, widest))
            best = next((g for g in wider if dry(g)), wide)
    for row, new in zip(grid, best):
        row[:] = new


def wall_depth(grid, a, b):
    """How deep the wall is at a gap from a to b (parts): the span, across the gap, of the wall
    parts at both its jambs, within a square of the mouth. None where a jamb has no wall."""
    h, w = len(grid), len(grid[0])
    upright = abs(b[1] - a[1]) >= abs(b[0] - a[0])
    along, across = (1, 0) if upright else (0, 1)
    mouth = round((a[across] + b[across]) / 2)
    first, last = sorted((a[along], b[along]))

    def jamb(rows):
        for row in rows:                  # the first row past the gap's end that holds wall
            at = [c for c in range(mouth - SUB, mouth + SUB)
                  if 0 <= (c if upright else row) < w and 0 <= (row if upright else c) < h
                  and grid[row if upright else c][c if upright else row] == WALL]
            if at:
                near = min(at, key=lambda c: abs(c + 0.5 - mouth))
                lo = hi = near
                while lo - 1 in at:
                    lo -= 1
                while hi + 1 in at:
                    hi += 1
                return lo, hi + 1
        return None

    ends = jamb(range(first - 1, first - 3, -1)), jamb(range(last, last + 2))
    if None in ends:
        return None
    lo, hi = max(e[0] for e in ends), min(e[1] for e in ends)
    return (lo, hi) if lo < hi else None


def grid_line_width(kind, w, h, pitch, ox, oy):
    """How many pixels wide the map's grid lines are, as drawn over open floor (the median)."""
    widths = []
    for profile, off in zip(thin_line_profiles(kind, w, h), (ox, oy)):
        k = 0
        while off + k * pitch < len(profile):
            c = int(round(off + k * pitch))
            near = range(max(0, c - 3), min(len(profile), c + 4))
            top = max((profile[i] for i in near), default=0)
            if top:
                widths.append(sum(1 for i in near if profile[i] >= top / 2))
            k += 1
    return median(widths) if widths else 1


def line_across(kind, w, h, a, b, depth, pitch, off, grid_width):
    """Whether one or two thin lines are drawn across the gap from a to b (pixels), within the
    wall's depth there (pixels across the gap). A grid line counts only where it is drawn wider
    than the grid's own."""
    upright = abs(b[1] - a[1]) >= abs(b[0] - a[0])   # the gap runs up and down: so does its line
    along, across = (1, 0) if upright else (0, 1)
    lo, hi = sorted((a[along], b[along]))
    trim = (hi - lo) * 0.1                            # the jambs' own edges
    span = range(max(0, int(lo + trim)), min(h if upright else w, int(hi - trim) + 1))
    size = w if upright else h
    if not span:
        return False

    def inked(c):   # wall or mark ink, as the grid's own width is measured; not a door's colour
        if not 0 <= c < size:
            return False
        hits = sum(1 for s in span if kind[s * w + c if upright else c * w + s] in (WALL, DARK))
        return hits >= LINE_SHARE * len(span)

    widest = max(3, pitch / 6)
    lines = 0
    c, end = int(min(depth)), int(max(depth))
    while c < end:
        if not inked(c):
            c += 1
            continue
        first, last = c, c
        while inked(first - 1):
            first -= 1
        while inked(last + 1):
            last += 1
        width, centre = last - first + 1, (first + last) / 2
        k = round((centre - off[across]) / pitch)
        on_grid = abs(centre - off[across] - k * pitch) <= width / 2 + 1.5
        if width <= widest and (not on_grid or width > grid_width + 1):
            lines += 1
        c = last + 1
    return 0 < lines <= MOST_LINES
