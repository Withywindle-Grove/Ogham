"""One map from its pixel kinds to the file and side file. See vtt_from_map.py."""
import math

from vtt_base import DARK, SUB, WALL
from vtt_grid import find_grid
from vtt_openings import SLIT, flood_outside, grid_line_width, line_across, wall_depth
from vtt_parts import clean, close_pockets, components, door_boxes, fill_dark, sort_parts, squares, stair_squares
from vtt_walls import chain, cut_secret_door, door_sides, portal_from_cells, regions, walls, window_edges

# ---------- the whole map ----------

def trace(kind, w, h, feet, marks=None, grid_override=None, window=None):
    """kind: one kind a pixel (classify()). marks, all in picture pixels, any key left out:
    "rooms": [[label, x, y], …] the room marks; "secret": [[x, y], …] the S marks;
    "ink": [[x0, y0, x1, y1], …] letters printed in the wall's colour (an S over a door),
    ignored when sorting; "cover": [[x0, y0, x1, y1], …] a number's disc, which hides what is
    under it (filled from around). window: the widest bare gap in an outer wall that is a window,
    in squares; left out, only a slit is (SLIT). Returns (vtt without image, side, crop box)."""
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
    keep = {to_part(rx, ry) for _, rx, ry in marks.get("rooms", [])}
    flood_outside(grid, keep, reach=max(1, round((window or 1.5) * SUB / 2)))
    if marks.get("rooms"):
        unread += close_pockets(grid, keep)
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
            unread.append(f"room {label}: its mark is not on a floor the script found (an opening over three "
                          "squares wide lets the outside in)")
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

    windows, openings, open_edges = [], [], set()
    grid_width = grid_line_width(kind, w, h, pitch, ox, oy)
    slit = (window or SLIT) * SUB

    # a way out is read in the wall of a room: a floor with a number, or with a door on it
    doored = {s for cells in door_cells for s in door_sides(grid, cells, owner) if s != "outside"}

    def to_px(p):
        return x0 + p[0] * pitch / SUB, y0 + p[1] * pitch / SUB

    for line in chain(window_edges(grid)):
        a, b = line[0], line[-1]
        x, y = line[len(line) // 2]
        near = [owner[c] for c in ((x, y), (x - 1, y), (x, y - 1), (x - 1, y - 1)) if c in owner]
        gap = {"room": room_name(near[0]) if near else "?",
               "from": {"x": a[0] / SUB, "y": a[1] / SUB}, "to": {"x": b[0] / SUB, "y": b[1] / SUB}}
        # a bare gap wider than a slit in a room's wall is a way out; all else stays shut
        room = near[0] if near else None
        wide = math.dist(a, b) > slit if window else math.dist(a, b) >= slit
        depth = wall_depth(grid, a, b)
        lined = False
        if depth:
            across = 0 if abs(b[1] - a[1]) >= abs(b[0] - a[0]) else 1
            deep = [to_px((d, d))[across] for d in depth]
            lined = line_across(kind, w, h, to_px(a), to_px(b), deep, pitch, (x0, y0), grid_width)
        if marks.get("rooms") and (room in room_of_region or room in doored) and wide and not lined:
            openings.append({"opening": len(openings), **gap, "line": [[px / SUB, py / SUB] for px, py in line]})
            open_edges.update(tuple(sorted(edge)) for edge in zip(line, line[1:]))
        else:
            windows.append({"window": len(windows), **gap})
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
        "line_of_sight": walls(grid, open_edges),
        "objects_line_of_sight": [],
        "portals": portals,
        "environment": {"baked_lighting": True, "ambient_light": "ffffffff"},
        "lights": [],
    }
    side = {"feetPerSquare": feet, "squares": [nx, ny], "pitchPx": round(pitch, 3),
            "doors": doors, "windows": windows, "openings": openings, "stairs": flights, "rooms": rooms, "unread": unread}
    return vtt, side, (x0, y0, nx, ny, pitch)
