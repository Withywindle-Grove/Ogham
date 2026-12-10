"""Tests for the VTT map maker, on an invented map drawn in code. No package needed.

Run from the repo root (npm run test:python does, in npm run check):
  py -E -m unittest discover -s .claude/skills/pack-creation/scripts/tests
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import vtt_from_map as V  # noqa: E402

PITCH = 20          # pixels a square in the invented picture
W, H = 16, 12       # squares


def invented_map():
    """The Lantern Wardens' cellar, invented: two rooms side by side in one block of rock,
    a door between them, a window in the west room's outer wall, a secret door (no door
    drawn) from the east room to a closet, and the grid drawn as thin dotted lines."""
    w, h = W * PITCH, H * PITCH
    kind = [V.FLOOR] * (w * h)

    def fill(x0, y0, x1, y1, k):     # in squares
        for y in range(int(y0 * PITCH), int(y1 * PITCH)):
            for x in range(int(x0 * PITCH), int(x1 * PITCH)):
                kind[y * w + x] = k

    fill(1, 1, 15, 11, V.WALL)              # the block
    fill(2, 2, 7, 10, V.FLOOR)              # west room, 5 x 8
    fill(8, 2, 12, 10, V.FLOOR)             # east room, 4 x 8
    fill(13, 4, 14, 6, V.FLOOR)             # the closet, behind the east room's wall
    fill(7, 5.5, 8, 6.5, V.DOOR)            # the door between the rooms
    fill(1, 4, 2, 4.5, V.FLOOR)             # a window: a half-square slit to the outside
    for k in range(W + 1):                  # the grid: dotted lines, one pixel wide
        for y in range(0, h, 2):
            x = k * PITCH
            if x < w and kind[y * w + x] == V.FLOOR:
                kind[y * w + x] = V.WALL
    for k in range(H + 1):
        for x in range(0, w, 2):
            y = k * PITCH
            if y < h and kind[y * w + x] == V.FLOOR:
                kind[y * w + x] = V.WALL
    for y in range(int(7 * PITCH), int(7 * PITCH) + 3):   # a speck of splatter in the east room
        for x in range(int(10 * PITCH), int(10 * PITCH) + 3):
            kind[y * w + x] = V.WALL
    marks = {"rooms": [["1", 4.5 * PITCH, 6 * PITCH], ["2", 10 * PITCH, 4 * PITCH],
                       ["3", 13.5 * PITCH, 5 * PITCH]],
             "secret": [[12.5 * PITCH, 5 * PITCH]]}
    return kind, w, h, marks


class GridTest(unittest.TestCase):
    def test_finds_the_pitch_not_a_multiple(self):
        """The grid's pitch is found from its thin lines, and not twice or three times it."""
        kind, w, h, _ = invented_map()
        pitch, ox, oy = V.find_grid(kind, w, h)
        self.assertAlmostEqual(pitch, PITCH, delta=0.2)
        self.assertLess(min(ox % PITCH, PITCH - ox % PITCH), 1.0)


class TraceTest(unittest.TestCase):
    def setUp(self):
        kind, w, h, marks = invented_map()
        self.vtt, self.side, _ = V.trace(kind, w, h, 5, marks)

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
        """The door between the rooms is a closed portal across the wall, upright, joining 1 and 2."""
        doors = [d for d in self.side["doors"] if not d["secret"]]
        self.assertEqual(len(doors), 1)
        self.assertEqual(doors[0]["rooms"], ["1", "2"])
        portal = self.vtt["portals"][doors[0]["door"]]
        self.assertTrue(portal["closed"])
        self.assertAlmostEqual(portal["rotation"], 1.570796, places=4)
        self.assertAlmostEqual(portal["position"]["x"], 7.5, delta=0.2)
        self.assertAlmostEqual(portal["position"]["y"], 6.0, delta=0.2)

    def test_the_secret_door(self):
        """An S with no door drawn beside it cuts a secret door through the thin wall to the closet."""
        secret = [d for d in self.side["doors"] if d["secret"]]
        self.assertEqual(len(secret), 1)
        self.assertEqual(secret[0]["rooms"], ["2", "3"])
        self.assertEqual(self.side["unread"], [])

    def test_sealed(self):
        """With every door shut, no room reaches the edge or another room: the window stays shut
        and the speck of splatter adds no wall."""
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

    def test_scale_recorded(self):
        """The side file keeps the scale it was given."""
        self.assertEqual(self.side["feetPerSquare"], 5)


class SealedTest(unittest.TestCase):
    def test_a_gap_is_found(self):
        """A room whose wall has a gap and no door reaches the map's edge."""
        vtt = {"line_of_sight": [[{"x": 1, "y": 1}, {"x": 4, "y": 1}, {"x": 4, "y": 4}, {"x": 1, "y": 4}, {"x": 1, "y": 2}]],
               "portals": []}
        problems = V.sealed(vtt, [{"room": "1", "x": 2.5, "y": 2.5}], 6, 6)
        self.assertTrue(any("edge" in p for p in problems))

    def test_a_shut_door_seals(self):
        """The same room with a portal across the gap is shut in."""
        vtt = {"line_of_sight": [[{"x": 1, "y": 1}, {"x": 4, "y": 1}, {"x": 4, "y": 4}, {"x": 1, "y": 4}, {"x": 1, "y": 2}]],
               "portals": [{"bounds": [{"x": 1, "y": 2}, {"x": 1, "y": 1}]}]}
        self.assertEqual(V.sealed(vtt, [{"room": "1", "x": 2.5, "y": 2.5}], 6, 6), [])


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
