"""The colours of a map and its grid. See vtt_from_map.py."""
from vtt_base import DARK, DARK_LIMIT, DOOR, FLOOR, WALL, MapError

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
