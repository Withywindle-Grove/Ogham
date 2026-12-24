// How a door is drawn on a dungeon map (doorShape.ts; SB21; 97-G101, 97-P31; #1793), in squares. In plain words:
//   * a door hangs from its left end, or its top one, whichever way its line was written, so that the GM's map and the
//     players' agree; it swings up, or to the right;
//   * a wide one has two leaves that meet in the middle;
//   * the ring's box takes in the swing of a door that stands open, and only the block of a shut one.
import { describe, expect, it } from 'vitest';
import { doorBox, doorLeaves } from './doorShape.ts';

describe('a door’s leaves', () => {
  // Purpose: the same door from a file that wrote its line the other way round is drawn the same.
  it('hangs from the left end or the top one, however its line is written', () => {
    const flat = { hinge: { x: 2, y: 5 }, along: { x: 1, y: 0 }, out: { x: 0, y: -1 }, length: 1 };
    expect(doorLeaves([[2, 5], [3, 5]])).toEqual([flat]);
    expect(doorLeaves([[3, 5], [2, 5]])).toEqual([flat]);
    const upright = { hinge: { x: 4, y: 1 }, along: { x: 0, y: 1 }, out: { x: 1, y: 0 }, length: 1 };
    expect(doorLeaves([[4, 1], [4, 2]])).toEqual([upright]);
    expect(doorLeaves([[4, 2], [4, 1]])).toEqual([upright]);
  });

  // Purpose: a double door of a real map is two leaves, not one as long as a room.
  it('gives a door of a square and a half or more two leaves', () => {
    expect(doorLeaves([[2, 5], [3.4, 5]])).toHaveLength(1);
    expect(doorLeaves([[2, 5], [4, 5]])).toEqual([
      { hinge: { x: 2, y: 5 }, along: { x: 1, y: 0 }, out: { x: 0, y: -1 }, length: 1 },
      { hinge: { x: 4, y: 5 }, along: { x: -1, y: 0 }, out: { x: 0, y: -1 }, length: 1 },
    ]);
  });

  // Purpose: a door with no length in a map file draws nothing, and breaks nothing.
  it('has none for a line with no length', () => {
    expect(doorLeaves([[2, 5], [2, 5]])).toEqual([]);
    expect(doorLeaves([])).toEqual([]);
    expect(doorBox([[2, 5], [2, 5]], 'shut')).toBeNull();
  });
});

describe('the box of a door', () => {
  // Purpose: the ring goes round what is drawn: the block on the wall, or the leaf and its swing too.
  it('takes in the swing of a door that stands open, and only the block of a shut one', () => {
    const line = [[2, 5], [3, 5]] as const;
    expect(doorBox(line, 'shut')).toEqual({ x0: 2, y0: 4.8, x1: 3, y1: 5.2 });
    expect(doorBox(line, 'secret')).toEqual({ x0: 2, y0: 4.8, x1: 3, y1: 5.2 });
    expect(doorBox(line, 'open')).toEqual({ x0: 2, y0: 4, x1: 3, y1: 5.2 });
    expect(doorBox(line, 'broken')).toEqual({ x0: 2, y0: 4, x1: 3, y1: 5.2 });
  });
});
