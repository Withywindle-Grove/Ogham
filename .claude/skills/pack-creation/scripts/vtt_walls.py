"""The walls, doors and rooms traced from the parts. See vtt_from_map.py."""
import math

from vtt_base import DOOR, FLOOR, MAX_CUT, OUTSIDE, SIMPLIFY, SUB, WALL
from vtt_parts import components, neighbours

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


def walls(grid, open_edges=frozenset()):
    """The wall lines, in squares. open_edges: the mouths of the ways out, which get no wall."""
    out = []
    for line in chain(boundary_edges(grid) - open_edges):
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
