// The straight walls of a level's drawing (crosshatch-maps CM2, step 1; #1860): a hidden door closed into its wall, and
// the pieces of a wall joined. What a hidden room may not change in the whole drawing is in `wallsInSight.test.ts`.
import { describe, expect, it } from 'vitest';
import { joinedLines, wallsClosed, type WallLine } from './wallLines.ts';

describe('a hidden door closed into its wall', () => {
  // Purpose: the door and the wall's two parts are one wall, whichever way round the file wrote each of them.
  it('is one wall with both parts', () => {
    expect(wallsClosed([[4, 2.5, 1, 2.5], [5, 2.5, 9, 2.5]], [[5, 2.5, 4, 2.5]])).toEqual([[9, 2.5, 1, 2.5]]);
  });

  // Purpose: two hidden doors with a bit of wall between them, in one wall, still give one wall.
  it('is one wall with a second hidden door in it', () => {
    expect(joinedLines(wallsClosed([[1, 2.5, 3, 2.5], [4, 2.5, 5, 2.5], [6, 2.5, 9, 2.5]], [[3, 2.5, 4, 2.5], [5, 2.5, 6, 2.5]]))).toEqual([[1, 2.5, 9, 2.5]]);
    expect(wallsClosed([[1, 2.5, 3, 2.5], [4, 2.5, 5, 2.5], [6, 2.5, 9, 2.5]], [[3, 2.5, 4, 2.5], [5, 2.5, 6, 2.5]])).toHaveLength(1);
  });

  // Purpose: of two walls at the door's end, it goes on with the straight one, though the other's angle is small too.
  it('goes on with the straightest wall', () => {
    const turned: WallLine = [4, 2.5, 3.6, 2.504];
    expect(wallsClosed([turned, [4, 2.5, 1, 2.5]], [[4, 2.5, 5, 2.5]])).toEqual([turned, [1, 2.5, 5, 2.5]]);
  });

  // Purpose: at a corner there is no wall straight on: the door stays a wall of its own, and the corner stands, also
  // where the corner's first piece is a hair long because a grid line cuts it.
  it('turns no corner', () => {
    expect(wallsClosed([[4, 2.5, 4, 6]], [[4, 2.5, 5, 2.5]])).toEqual([[4, 2.5, 4, 6], [4, 2.5, 5, 2.5]]);
    expect(wallsClosed([[4, 2.996, 4, 3]], [[4, 2.996, 5, 2.996]])).toEqual([[4, 2.996, 4, 3], [4, 2.996, 5, 2.996]]);
    expect(wallsClosed([[4, 2.996, 3.996, 3]], [[4, 2.996, 5, 2.996]])).toHaveLength(2);
  });
});

describe('the pieces of a wall joined', () => {
  // Purpose: a gap that nobody could see is closed, on the grid's lines and off them; one that a door leaves is not.
  it.each([
    ['on a grid line', 2],
    ['off the grid’s lines', 2.3],
  ])('closes a hair of a gap, and no door’s, %s', (_, y) => {
    expect(joinedLines([[1, y, 1.98, y], [2.02, y, 3, y]])).toEqual([[1, y, 3, y]]);
    expect(joinedLines([[1, y, 1.9, y], [2.1, y, 3, y]])).toEqual([[1, y, 1.9, y], [2.1, y, 3, y]]);
  });

  // Purpose: a bit shorter than a file's own error is no wall by itself, but it counts where it touches one: dropped too
  // soon, it would leave a gap wide enough to stay.
  it('drops a sliver only when it stands alone', () => {
    expect(joinedLines([[1, 2.3, 1.004, 2.3]])).toEqual([]);
    expect(joinedLines([[1, 2.3, 2, 2.3], [2, 2.3, 2.004, 2.3], [2.052, 2.3, 3, 2.3]])).toEqual([[1, 2.3, 3, 2.3]]);
  });

  // Purpose: a wall across many squares is one wall, from whichever piece it starts; walls beside it stay their own.
  it('joins a long slanted wall from its pieces', () => {
    const at = (t: number) => [t, 1.2 + t * 0.35] as const;
    const pieces = Array.from({ length: 30 }, (_, i): WallLine => [...at(i / 2), ...at((i + 1) / 2)]);
    const other: WallLine = [0, 1.5, 1, 1.85];
    expect(joinedLines([...pieces.filter((_, i) => i % 2), other, ...pieces.filter((_, i) => i % 2 === 0)])).toEqual([[0, 1.2, 15, 6.45], other]);
  });
});
