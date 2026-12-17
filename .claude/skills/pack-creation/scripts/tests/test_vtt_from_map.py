"""Tests for the VTT map maker, on an invented map drawn in code. No package needed.

Run from the repo root (npm run test:python does, in npm run check):
  py -E -m unittest discover -s .claude/skills/pack-creation/scripts/tests
"""
import math
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import vtt_from_map as V  # noqa: E402

PITCH = 40          # pixels a square in the invented picture
W, H = 16, 15       # squares

ROOMS = [["1", 4.5, 6], ["2", 10, 4], ["3", 13.5, 5], ["4", 4.5, 12]]   # in squares


def invented_map(pitch=PITCH, shift=0.0, grid=True):
    """The Lantern Wardens' cellar, invented: in one block of rock, a west room (1) and an east
    room (2) with a door between them, a south room (4) behind a door marked S, a window in the
    west room's outer wall, a flight of stairs in the west room, a secret door (no door drawn)
    from the east room to a closet (3), a speck of splatter, and the grid drawn as thin dotted
    lines. `shift` moves the whole drawing right and down by that many pixels (the grid too)."""
    w, h = int(math.ceil(W * pitch + shift)), int(math.ceil(H * pitch + shift))
    kind = [V.FLOOR] * (w * h)

    def px(v):
        return int(round(shift + v * pitch))

    def fill(x0, y0, x1, y1, k):     # in squares
        for y in range(px(y0), px(y1)):
            for x in range(px(x0), px(x1)):
                kind[y * w + x] = k

    fill(1, 1, 15, 14, V.WALL)              # the block
    fill(2, 2, 7, 10, V.FLOOR)              # west room, 5 x 8
    fill(8, 2, 12, 10, V.FLOOR)             # east room, 4 x 8
    fill(13, 4, 14, 6, V.FLOOR)             # the closet, behind the east room's wall
    fill(2, 11, 7, 13, V.FLOOR)             # south room, 5 x 2
    fill(7, 5.5, 8, 6.5, V.DOOR)            # the door between rooms 1 and 2 (in an upright wall)
    fill(4, 10, 5, 11, V.DOOR)              # the door between rooms 1 and 4 (in a wall across)
    fill(1, 4, 2, 4.5, V.FLOOR)             # a window: a half-square slit to the outside
    for i in range(12):                      # stairs: six thin treads a square, squares (2..4, 8)
        x = px(2 + i / 6 + 1 / 12)
        for y in range(px(8), px(9)):
            kind[y * w + x] = V.WALL
    if grid:
        for k in range(W + 1):              # the grid: dotted lines, one pixel wide
            x = px(k)
            for y in range(0, h, 2):
                if x < w and kind[y * w + x] == V.FLOOR:
                    kind[y * w + x] = V.WALL
        for k in range(H + 1):
            y = px(k)
            for x in range(0, w, 2):
                if y < h and kind[y * w + x] == V.FLOOR:
                    kind[y * w + x] = V.WALL
    speck = max(3, int(pitch * 0.15))       # a speck of splatter in the east room
    for y in range(px(7), px(7) + speck):
        for x in range(px(10), px(10) + speck):
            kind[y * w + x] = V.WALL
    to_px = lambda v: shift + v * pitch  # noqa: E731
    marks = {"rooms": [[label, to_px(x), to_px(y)] for label, x, y in ROOMS],
             "secret": [[to_px(12.5), to_px(5)], [to_px(4.5), to_px(10.5)]]}
    return kind, w, h, marks


class GridTest(unittest.TestCase):
    def test_finds_the_pitch_not_a_multiple(self):
        """The grid's pitch is found from its thin lines, and not twice or three times it."""
        kind, w, h, _ = invented_map()
        pitch, ox, oy = V.find_grid(kind, w, h)
        self.assertAlmostEqual(pitch, PITCH, delta=0.2)
        self.assertLess(min(ox % PITCH, PITCH - ox % PITCH), 1.0)

    def test_a_fractional_pitch_and_offset(self):
        """A grid of 23.4 pixels a square that starts 7.3 pixels in is found to a tenth of a pixel."""
        kind, w, h, _ = invented_map(pitch=23.4, shift=7.3)
        pitch, ox, oy = V.find_grid(kind, w, h)
        self.assertAlmostEqual(pitch, 23.4, delta=0.1)
        self.assertAlmostEqual(ox, 7.3, delta=0.5)
        self.assertAlmostEqual(oy, 7.3, delta=0.5)

    def test_no_grid(self):
        """A map with no grid drawn stops with a plain message, not a made-up pitch."""
        kind, w, h, _ = invented_map(grid=False)
        with self.assertRaises(V.MapError) as caught:
            V.find_grid(kind, w, h)
        self.assertIn("--pitch", str(caught.exception))

    def test_a_pitch_past_the_search_stops(self):
        """A grid wider than the search reaches stops, rather than taking a fraction of it."""
        kind, w, h, _ = invented_map()
        with self.assertRaises(V.MapError):
            V.find_grid(kind, w, h, lo=12, hi=30)

    def test_the_first_partial_square_is_kept(self):
        """When the first grid line is under a square in, the part before it is a square of its own."""
        x0, y0, nx, ny = V.squares(16 * 20 + 8, 10 * 20 + 8, 20, 8, 8)
        self.assertEqual((x0, y0), (-12, -12))
        self.assertEqual((nx, ny), (17, 11))

    def test_a_shifted_map_keeps_its_walls(self):
        """A grid shifted 0.4 square: the file is a square larger each way and the west wall
        stays on its grid line (two squares in, counting the partial square)."""
        kind, w, h, marks = invented_map(shift=0.4 * PITCH)
        vtt, side, _ = V.trace(kind, w, h, 5, marks)
        self.assertEqual(vtt["resolution"]["map_size"], {"x": W + 1, "y": H + 1})
        xs = [p["x"] for line in vtt["line_of_sight"] for p in line]
        self.assertAlmostEqual(min(xs), 2.0, delta=0.15)


class PaletteTest(unittest.TestCase):
    FLOOR_C, WALL_C, DOOR_C = (240, 236, 220), (90, 150, 200), (190, 210, 230)

    def test_picks_floor_wall_and_door(self):
        """Floor is the commonest light colour, wall the commonest much darker one, door between."""
        counts = [(5000, self.FLOOR_C), (3000, self.WALL_C), (300, self.DOOR_C), (50, (20, 20, 20))]
        pal = V.palette(counts)
        self.assertEqual((pal["floor"], pal["wall"], pal["door"]), (self.FLOOR_C, self.WALL_C, self.DOOR_C))

    def test_a_black_wall_is_refused(self):
        """Walls darker than the dark-mark limit are not read: the script says so in plain words."""
        with self.assertRaises(V.MapError) as caught:
            V.palette([(5000, self.FLOOR_C), (3000, (100, 100, 100))])
        self.assertIn("wall", str(caught.exception))

    def test_no_light_floor(self):
        """A picture with no light colour stops with a message, not a bare error."""
        with self.assertRaises(V.MapError):
            V.palette([(5000, (60, 60, 60))])

    def test_classify(self):
        """Each pixel takes the nearest of floor, wall and door; anything darker than the limit is a mark."""
        pal = V.palette([(5000, self.FLOOR_C), (3000, self.WALL_C), (300, self.DOOR_C)])
        got = list(V.classify([self.FLOOR_C, (92, 148, 202), self.DOOR_C, (30, 30, 30)], pal))
        self.assertEqual(got, [V.FLOOR, V.WALL, V.DOOR, V.DARK])


class TraceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        kind, w, h, marks = invented_map()
        cls.vtt, cls.side, _ = V.trace(kind, w, h, 5, marks)

    def door(self, rooms):
        found = [d for d in self.side["doors"] if d["rooms"] == rooms]
        self.assertEqual(len(found), 1, self.side["doors"])
        return found[0], self.vtt["portals"][found[0]["door"]]

    def test_whole_squares(self):
        """The file covers whole squares, with an integer number of pixels a square."""
        res = self.vtt["resolution"]
        self.assertEqual(res["map_size"], {"x": W, "y": H})
        self.assertEqual(res["pixels_per_grid"], PITCH)
        self.assertEqual(res["map_origin"], {"x": 0, "y": 0})

    def test_the_format_fields(self):
        """The file has the fields a VTT reads, as the published sample has them."""
        for key in ("format", "resolution", "line_of_sight", "objects_line_of_sight", "portals",
                    "environment", "lights"):
            self.assertIn(key, self.vtt)
        portal = self.vtt["portals"][0]
        self.assertEqual(sorted(portal), ["bounds", "closed", "freestanding", "position", "rotation"])

    def test_the_drawn_door(self):
        """The door between rooms 1 and 2 is a closed portal in an upright wall, joining them."""
        door, portal = self.door(["1", "2"])
        self.assertFalse(door["secret"])
        self.assertTrue(portal["closed"])
        self.assertAlmostEqual(portal["rotation"], 1.570796, places=4)
        self.assertAlmostEqual(portal["position"]["x"], 7.5, delta=0.2)
        self.assertAlmostEqual(portal["position"]["y"], 6.0, delta=0.2)

    def test_the_across_door(self):
        """The door in the wall that runs across, between rooms 1 and 4, lies across (rotation 0)."""
        _, portal = self.door(["1", "4"])
        self.assertEqual(portal["rotation"], 0)
        self.assertAlmostEqual(portal["position"]["x"], 4.5, delta=0.2)
        self.assertAlmostEqual(portal["position"]["y"], 10.5, delta=0.2)
        self.assertEqual(portal["bounds"][0]["y"], portal["bounds"][1]["y"])

    def test_an_s_beside_a_drawn_door(self):
        """An S beside a drawn door makes that door secret; nothing is cut."""
        door, _ = self.door(["1", "4"])
        self.assertTrue(door["secret"])
        self.assertFalse(door["cut"])

    def test_the_cut_secret_door(self):
        """An S with no door drawn beside it cuts a secret door through the thin wall to the
        closet, and the side file says it was cut."""
        door, _ = self.door(["2", "3"])
        self.assertTrue(door["secret"])
        self.assertTrue(door["cut"])
        self.assertEqual(self.side["unread"], [])

    def test_sealed(self):
        """With every door shut, no room reaches the edge or another room: the window stays shut,
        the stairs' treads and the speck of splatter add no wall."""
        self.assertEqual(V.sealed(self.vtt, self.side["rooms"], W, H), [])

    def test_speck_dropped(self):
        """The speck of splatter in the east room makes no wall of its own."""
        for line in self.vtt["line_of_sight"]:
            xs = [p["x"] for p in line]
            ys = [p["y"] for p in line]
            self.assertFalse(9.5 < min(xs) and max(xs) < 10.8 and 6.5 < min(ys) and max(ys) < 7.8)

    def test_the_window(self):
        """The slit in the west room's outer wall is listed as that room's window, and stays shut."""
        self.assertEqual([w["room"] for w in self.side["windows"]], ["1"])
        self.assertAlmostEqual(self.side["windows"][0]["from"]["x"], 1.0, delta=0.2)

    def test_the_stairs(self):
        """The flight of treads is listed in the side file with its room and squares, and its
        treads make no wall."""
        self.assertEqual(self.side["stairs"], [{"stairs": 0, "rooms": ["1"], "squares": [2, 8, 4, 9]}])
        for line in self.vtt["line_of_sight"]:
            for p in line:
                self.assertFalse(2.2 < p["x"] < 3.8 and 8.2 < p["y"] < 8.8, line)

    def test_scale_recorded(self):
        """The side file keeps the scale it was given."""
        self.assertEqual(self.side["feetPerSquare"], 5)


class NoMarksTest(unittest.TestCase):
    def test_rooms_keep_their_walls(self):
        """With no room marks, no room is turned to outside (the west room, with its window,
        keeps its walls), and the side file says the marks were missing."""
        kind, w, h, marks = invented_map()
        vtt, side, _ = V.trace(kind, w, h, 5, None)
        self.assertTrue(any("no room marks" in line for line in side["unread"]), side["unread"])
        rooms = [{"room": label, "x": x, "y": y} for label, x, y in ROOMS if label != "3"]
        self.assertEqual(V.sealed(vtt, rooms, W, H), [])


class SealedTest(unittest.TestCase):
    BOX = [[{"x": 1, "y": 1}, {"x": 4, "y": 1}, {"x": 4, "y": 4}, {"x": 1, "y": 4}, {"x": 1, "y": 2}]]

    def test_a_gap_is_found(self):
        """A room whose wall has a gap and no door reaches the map's edge."""
        problems = V.sealed({"line_of_sight": self.BOX, "portals": []}, [{"room": "1", "x": 2.5, "y": 2.5}], 6, 6)
        self.assertTrue(any("edge" in p for p in problems))

    def test_a_one_part_gap_is_found(self):
        """A gap an eighth of a square wide (one part) is found too."""
        box = [[{"x": 1, "y": 1.125}, {"x": 1, "y": 4}, {"x": 4, "y": 4}, {"x": 4, "y": 1}, {"x": 1.125, "y": 1}]]
        problems = V.sealed({"line_of_sight": box, "portals": []}, [{"room": "1", "x": 2.5, "y": 2.5}], 6, 6)
        self.assertTrue(any("edge" in p for p in problems), problems)

    def test_a_shut_door_seals(self):
        """The same room with a portal across the gap is shut in."""
        vtt = {"line_of_sight": self.BOX, "portals": [{"bounds": [{"x": 1, "y": 2}, {"x": 1, "y": 1}]}]}
        self.assertEqual(V.sealed(vtt, [{"room": "1", "x": 2.5, "y": 2.5}], 6, 6), [])

    def test_no_rooms_is_a_problem(self):
        """With no room marks there is nothing to fill from: a problem, never "sealed"."""
        problems = V.sealed({"line_of_sight": self.BOX, "portals": []}, [], 6, 6)
        self.assertTrue(any("no room marks" in p for p in problems), problems)

    def test_a_mark_on_a_wall_is_a_problem(self):
        """A room mark that sits on a wall line is reported, not skipped."""
        problems = V.sealed({"line_of_sight": self.BOX, "portals": []}, [{"room": "7", "x": 4, "y": 2.5}], 6, 6)
        self.assertIn("room 7: its mark is on a wall", problems)


class MarksTest(unittest.TestCase):
    """The PDF's text layer to marks: words are (x0, y0, x1, y1, text) in points; the clip is
    the map's area in points; discs are filled shapes' boxes."""
    CLIP = (100, 100, 300, 300)

    def test_an_s_is_a_secret_mark_and_ink(self):
        """An S is a secret mark, and its box is ink to ignore when sorting."""
        m = V.read_marks([(150, 150, 154, 156, "S")], [], self.CLIP, 2)
        self.assertEqual(m["secret"], [[104.0, 106.0]])
        self.assertEqual(m["ink"], [[100, 100, 108, 112]])

    def test_a_number_on_a_disc(self):
        """A number on a disc is a room, and its disc hides what is under it."""
        m = V.read_marks([(150, 150, 156, 156, "12")], [(148, 148, 158, 158)], self.CLIP, 1)
        self.assertEqual(m["rooms"], [["12", 53.0, 53.0]])
        self.assertEqual(m["cover"], [[48, 48, 58, 58]])

    def test_a_bare_number_beside_discs_is_text(self):
        """Where the map puts its numbers on discs, a number off a disc is not a room."""
        m = V.read_marks([(200, 200, 206, 206, "40")], [(148, 148, 158, 158)], self.CLIP, 1)
        self.assertEqual(m["rooms"], [])

    def test_a_bare_number_with_no_discs(self):
        """On a map with no discs, a bare number is a room."""
        m = V.read_marks([(200, 200, 206, 206, "3")], [], self.CLIP, 1)
        self.assertEqual([r[0] for r in m["rooms"]], ["3"])

    def test_a_lettered_room(self):
        """A room label with a letter after its number (12a) is a room too."""
        m = V.read_marks([(150, 150, 158, 156, "12a")], [], self.CLIP, 1)
        self.assertEqual([r[0] for r in m["rooms"]], ["12a"])

    def test_a_word_outside_the_area(self):
        """A word outside the map's area is left out."""
        m = V.read_marks([(20, 20, 26, 26, "5"), (20, 20, 24, 26, "S")], [], self.CLIP, 1)
        self.assertEqual((m["rooms"], m["secret"]), ([], []))


class CutTest(unittest.TestCase):
    def grid(self, wall_squares):
        n = V.SUB
        row = [V.FLOOR] * n + [V.WALL] * (wall_squares * n) + [V.FLOOR] * n
        return [list(row) for _ in range(2 * n)]

    def test_a_thin_wall_is_cut(self):
        """Beside a wall a square thick, an S cuts a door through it."""
        grid = self.grid(1)
        self.assertIsNotNone(V.cut_secret_door(grid, V.SUB + V.SUB // 2, V.SUB))

    def test_a_thick_wall_is_not_cut(self):
        """Through a wall over two squares thick nothing is cut (it goes to the unread list)."""
        grid = self.grid(3)
        self.assertIsNone(V.cut_secret_door(grid, 2 * V.SUB, V.SUB))


class SizeTest(unittest.TestCase):
    def test_a_huge_picture_stops(self):
        """A picture over the size limit stops with advice, before any memory is used on it."""
        with self.assertRaises(V.MapError) as caught:
            V.check_size(20000, 20000)
        self.assertIn("--dpi", str(caught.exception))
        V.check_size(2000, 2000)


class SimplifyTest(unittest.TestCase):
    def test_steps_become_a_slope(self):
        """A staircase of small steps (a curved or slanting wall) becomes one straight line."""
        steps = [(i / 8, (i + i % 2) / 8) for i in range(17)]
        self.assertEqual(len(V.simplify(steps, V.SIMPLIFY)), 2)

    def test_corners_stay(self):
        """A real corner is kept."""
        self.assertEqual(len(V.simplify([(0, 0), (2, 0), (2, 2)], V.SIMPLIFY)), 3)


if __name__ == "__main__":
    unittest.main()
