"""What every part of the VTT map maker shares: the kinds of a part, the limits and its error. See vtt_from_map.py."""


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
