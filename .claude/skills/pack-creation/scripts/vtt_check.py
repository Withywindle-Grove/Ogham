"""What is read back from a written file: the check picture and the sealed check. See vtt_from_map.py."""
import base64
import io
import json
import math
import os
from collections import deque

from vtt_base import MapError
from vtt_parts import neighbours

def read_vtt(path):
    if not os.path.exists(path):
        raise MapError(f"No file {path}")
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def overlay(path, out):
    """Draw the file's grid (thin grey), walls (red), doors (green), secret doors (magenta;
    a cut one, where no door was drawn, in dark purple), and from the side file the windows
    (light blue), ways out left open (dark yellow), stairs (orange boxes) and room marks (blue
    rings), over its own picture: read from the written file, so it shows what a VTT will load."""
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
    for gap in side.get("openings", []):
        draw.line([(x * ppg, y * ppg) for x, y in gap["line"]], fill=(190, 150, 0), width=width)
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
    return sealed(vtt, side["rooms"], nx, ny, scale, side.get("openings", []))


def sealed(vtt, rooms, nx, ny, scale=16, openings=()):
    """Problems, as plain lines; none means every room is shut in. The side file's ways out are
    shut for the check, as the doors are. At 16 a square, a gap of one part (an eighth of a square)
    is two pixels wide, so the fill finds it."""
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
    for opening in openings:
        for a, b in zip(opening["line"], opening["line"][1:]):
            line({"x": a[0], "y": a[1]}, {"x": b[0], "y": b[1]})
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
