"""Tests for how the VTT map maker reads a gap in a wall (#1072), on the invented map of
test_vtt_from_map.py with one more gap cut in it. No package needed."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from test_vtt_from_map import H, PITCH, ROOMS, W, V, invented_map  # noqa: E402


class GapTest(unittest.TestCase):
    def trace(self, gap, lines=(), solid_grid=False, door_edge=False, rooms=None, window=None):
        """gap: the floor to cut, in squares. lines: thin lines two pixels wide drawn down it,
        each as (x, y0, y1). solid_grid: the grid's lines drawn whole, not dotted; door_edge: and
        with a pixel of the door's colour each side. rooms: the room marks, as ROOMS gives them,
        in place of the map's own. window: the script's --window."""
        kind, w, h, marks = invented_map()
        if solid_grid:
            for y in range(h):
                for x in range(w):
                    if kind[y * w + x] != V.FLOOR:
                        continue
                    if x % PITCH == 0 or y % PITCH == 0:
                        kind[y * w + x] = V.WALL
                    elif door_edge and (x % PITCH in (1, PITCH - 1) or y % PITCH in (1, PITCH - 1)):
                        kind[y * w + x] = V.DOOR
        x0, y0, x1, y1 = (int(v * PITCH) for v in gap)
        for y in range(y0, y1):
            for x in range(x0, x1):
                kind[y * w + x] = V.FLOOR
        for at, top, foot in lines:
            for y in range(int(top * PITCH), int(foot * PITCH)):
                kind[y * w + int(at * PITCH)] = kind[y * w + int(at * PITCH) + 1] = V.WALL
        if rooms is not None:
            marks["rooms"] = [[label, x * PITCH, y * PITCH] for label, x, y in rooms]
        vtt, side, _ = V.trace(kind, w, h, 5, marks, window=window)
        return vtt, side

    def assert_way_out(self, vtt, side, room, ends):
        """The room has one way out between these points, and is shut in but for it."""
        gaps = [g for g in side["openings"] if g["room"] == room]
        self.assertEqual(len(gaps), 1, side["openings"])
        for end, (x, y) in zip((gaps[0]["from"], gaps[0]["to"]), ends):
            self.assertAlmostEqual(end["x"], x, delta=0.2)
            self.assertAlmostEqual(end["y"], y, delta=0.2)
        self.assertEqual(V.sealed(vtt, side["rooms"], W, H, openings=side["openings"]), [])
        self.assertTrue(any("edge" in p for p in V.sealed(vtt, side["rooms"], W, H)))

    def test_an_archway_between_rooms_stays_open(self):
        """A doorless archway between two rooms is no wall and no window, and the rooms keep their
        outer walls: the sealed check says only that they share their floor."""
        vtt, side = self.trace((7, 7, 8, 9))
        self.assertEqual(side["openings"], [])
        self.assertEqual([w["room"] for w in side["windows"]], ["1/2"])   # the slit, as before
        self.assertEqual(V.sealed(vtt, side["rooms"], W, H),
                         ["room 1 shares its floor with 2 with every door shut",
                          "room 2 shares its floor with 1 with every door shut"])

    def test_a_one_square_way_out_is_not_a_window(self):
        """An open archway a square wide in an outer wall is left open, not shut as a window."""
        vtt, side = self.trace((1, 6, 2, 7))
        self.assert_way_out(vtt, side, "1", [(1, 6), (1, 7)])
        self.assertEqual([w["room"] for w in side["windows"]], ["1"])

    def test_a_two_square_way_out_keeps_the_rooms_walls(self):
        """Through a way out two squares wide the outside does not take the room behind it."""
        vtt, side = self.trace((3, 13, 5, 14))
        self.assert_way_out(vtt, side, "4", [(3, 14), (5, 14)])

    def test_a_thin_line_is_a_window(self):
        """A gap with a thin line drawn across it is a window, one square wide or two."""
        for top in (6, 5):
            vtt, side = self.trace((1, top, 2, 7), lines=[(1.4, top, 7)])
            self.assertEqual(side["openings"], [], top)
            self.assertEqual([w["room"] for w in side["windows"]], ["1", "1"], top)
            self.assertEqual(V.sealed(vtt, side["rooms"], W, H), [], top)

    def test_a_grid_line_is_no_window(self):
        """A grid drawn in whole lines, which runs across a way out, does not make it a window."""
        vtt, side = self.trace((1, 6, 2, 7), solid_grid=True)
        self.assert_way_out(vtt, side, "1", [(1, 6), (1, 7)])
        vtt, side = self.trace((1, 6, 2, 7), solid_grid=True, door_edge=True)
        self.assert_way_out(vtt, side, "1", [(1, 6), (1, 7)])

    def test_a_mark_in_a_corner(self):
        """A room whose number sits in a corner is kept in, as one numbered in its middle is."""
        corner = [ROOMS[0], ROOMS[1], ROOMS[2], ["4", 2.25, 11.25]]
        vtt, side = self.trace((3, 13, 5, 14), rooms=corner)
        self.assert_way_out(vtt, side, "4", [(3, 14), (5, 14)])

    def test_a_number_outside_the_walls(self):
        """A numbered place outside the walls does not stop the other rooms being kept in."""
        vtt, side = self.trace((3, 13, 5, 14), rooms=ROOMS + [["5", 0.4, 7]])
        self.assertEqual([g["room"] for g in side["openings"]], ["4"])
        inside = [r for r in side["rooms"] if r["room"] != "5"]
        self.assertEqual(V.sealed(vtt, inside, W, H, openings=side["openings"]), [])

    def test_a_way_out_of_a_room_with_no_number(self):
        """A floor with no number but a door on it (an entrance passage) keeps its walls, and
        its way out is left open."""
        vtt, side = self.trace((3, 13, 5, 14), rooms=ROOMS[:3])
        self.assertEqual([g["room"] for g in side["openings"]], ["?"])
        self.assertIn(["1", "?"], [sorted(d["rooms"], key=lambda r: r == "?") for d in side["doors"]])

    def test_lines_that_are_no_window(self):
        """A stair's tread just inside the wall, a frame line outside it, and three lines across
        a gap leave the way out open."""
        for lines in ([(2.1, 6, 7)], [(0.5, 6, 7)], [(1.2, 6, 7), (1.45, 6, 7), (1.7, 6, 7)]):
            _, side = self.trace((1, 6, 2, 7), lines=lines)
            self.assertEqual([g["room"] for g in side["openings"]], ["1"], lines)

    def test_the_window_width_given(self):
        """--window makes a bare gap up to that width a window, and no wider one."""
        for width, ways in ((1.0, 0), (1.5, 0), (0.9, 1)):
            _, side = self.trace((1, 6, 2, 7), window=width)
            self.assertEqual(len(side["openings"]), ways, width)

    def test_a_gap_too_wide_is_said(self):
        """Through a way out over three squares wide the outside comes in, and the script says so."""
        _, side = self.trace((2, 13, 6, 15))
        self.assertTrue(any("room 4" in line for line in side["unread"]), side["unread"])




if __name__ == "__main__":
    unittest.main()
