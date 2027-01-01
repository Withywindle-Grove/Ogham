"""Parts of a square: what each eighth of a square is (floor, wall, door, outside). See vtt_from_map.py."""
import math
from collections import Counter, deque

from vtt_base import DARK, DOOR, FLOOR, MAX_DOOR, MIN_DOOR, MIN_SPECK, OUTSIDE, STAIR_LINES, STAIR_WALL_SHARE, SUB, WALL, WALL_SHARE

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
