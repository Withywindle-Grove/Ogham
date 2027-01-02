// A player's line on the dungeon map (spec scene-build, SB23; pts-8, pts-24; reading 8; #1794), on an invented level of 8 by
// 6 squares as the players' read sends it. In plain words:
//   * a wall that players see on both sides stops the line; the same wall with the dark beyond it does not;
//   * a door they see shut stops it, in the light and into the dark; an open one lets it through; the map file's own mark
//     of a door is never read;
//   * one wall stops it at the same square in every row, and in the dark not at all; a level shown whole (a found map)
//     stops it only at a shut door;
//   * the words of the foot never say that a line stopped, and give no turns where a turn's distance is not known;
//   * what is sent leaves the marker's square out and names only doors that players see.
import { describe, expect, it } from 'vitest';
import type { GridWall, PlayersLevel, Square } from './dungeonMaps.ts';
import type { LevelDrawing } from './levelDrawing.ts';
import { drawOn, letGo, lineFrom, type DrawnLine } from './planLine.ts';
import { lineAsk, lineWords, playersDoors, playersLineLevel, sentFrom, startsAt } from './playersLine.ts';
import type { SceneSuggestion } from './sceneSuggestions.ts';

/** A piece of the wall down column line 4, in row y. */
const wall = (y: number): GridWall => ({ line: [[4, y], [4, y + 1]], squares: [[3, y], [4, y]] });
const doorAt = (y: number, open: boolean) => ({ line: [[4, y], [4, y + 1]] as [number, number][], squares: [[3, y], [4, y]] as Square[], open });
/** The columns from x0 up to x1, in every row. */
const columns = (x0: number, x1: number): Square[] => Array.from({ length: 6 }, (_, y) => Array.from({ length: x1 - x0 }, (_, i): Square => [x0 + i, y])).flat();

function level(given: Partial<Pick<PlayersLevel, 'squares' | 'walls' | 'looks'>> = {}) {
  return { gridId: 'g', width: 8, height: 6, squares: columns(0, 8), walls: [0, 1, 2, 3, 4, 5].map(wall), looks: [], ...given };
}

const mid = ([x, y]: Square) => ({ x: x + 0.5, y: y + 0.5 });
/** The line of a finger that goes straight from the marker to a square, and lets go there. */
function drawn(on: ReturnType<typeof level>, from: Square, to: Square): DrawnLine {
  const now = playersLineLevel(on);
  return letGo(drawOn(lineFrom(from), mid(from), mid(to), now), mid(to), now);
}
const ends = (line: DrawnLine) => line.squares.at(-1);

describe('what stops a player’s line', () => {
  // Purpose (pts-8): in the part that players see, the line is as the GM's: it doesn't cross a wall drawn there.
  it('stops at a wall with a seen square on each side', () => {
    expect(ends(drawn(level(), [1, 2], [6, 2]))).toEqual([3, 2]);
  });

  // Purpose (reading 8; hard rule 5): into the dark, and in it, the line is the finger's own, though the device was sent
  // the wall that touches the last seen square.
  it('goes on into the dark, and through a wall there', () => {
    const dark = level({ squares: columns(0, 4) });
    expect(ends(drawn(dark, [1, 2], [6, 2]))).toEqual([6, 2]);
    const far = level({ squares: columns(0, 2) });
    expect(ends(drawn(far, [1, 2], [6, 2]))).toEqual([6, 2]);
  });

  // Purpose (#1865): on a level that the app draws the read sends no squares and no walls, so the drawing's own floor and
  // walls stop the line, and only between two squares of its floor.
  it('stops at a wall of the drawing with its floor on each side, and nowhere in its rock', () => {
    const sent = { ...level({ squares: [], walls: [] }) };
    const drawing = (length: number): LevelDrawing => ({ floor: Array.from({ length: 6 }, (_, y) => [0, y, length] as const), walls: [[4, 0, 4, 6]], caves: [], rounds: [], ends: [], stairs: [], features: [] });
    const to = (length: number) => {
      const now = playersLineLevel(sent, drawing(length));
      return ends(letGo(drawOn(lineFrom([1, 2]), mid([1, 2]), mid([6, 2]), now), mid([6, 2]), now));
    };
    expect(to(8)).toEqual([3, 2]);
    expect(to(4)).toEqual([6, 2]);
  });

  // Purpose (reading 8): a door that players see shut stops it, whether or not they see what is behind.
  it('stops at a shut door they see, with the dark behind it too', () => {
    const walls = [0, 1, 3, 4, 5].map(wall);
    for (const squares of [columns(0, 8), columns(0, 4)]) {
      expect(ends(drawn(level({ walls, squares, looks: [doorAt(2, false)] }), [1, 2], [6, 2]))).toEqual([3, 2]);
      expect(ends(drawn(level({ walls, squares, looks: [doorAt(2, true)] }), [1, 2], [6, 2]))).toEqual([6, 2]);
    }
  });

  // Purpose (hard rule 5): a wall ends the line at the same square in every row, in the light and in the dark, so no row
  // can stand out. The read sends a hidden door as such a wall; playersBigMap.test.tsx draws at one, through that read.
  it('ends the same in every row of one wall', () => {
    for (const squares of [columns(0, 8), columns(0, 4), columns(0, 2)]) {
      const [atDoor, atWall] = [2, 4].map((y) => drawn(level({ squares }), [1, y], [6, y]));
      expect(atDoor!.squares.map(([x]) => x)).toEqual(atWall!.squares.map(([x]) => x));
      expect([atDoor!.ended, atDoor!.stop]).toEqual([atWall!.ended, atWall!.stop]);
    }
  });

  // Purpose (#1816; hard rule 5): a level shown whole sends no squares and no walls, so nothing but a shut door stops it.
  it('is stopped on a found map by a shut door alone', () => {
    const found = level({ squares: [], walls: [], looks: [doorAt(1, false)] });
    expect(ends(drawn(found, [1, 1], [6, 1]))).toEqual([3, 1]);
    expect(ends(drawn(found, [1, 3], [6, 3]))).toEqual([6, 3]);
  });
});

describe('the doors as players see them', () => {
  // Purpose (SB21; pts-24): open or shut comes from the look the group was sent, and there is no door before that.
  it('are the looks, open or shut', () => {
    expect(playersDoors(level({ looks: [doorAt(1, true), doorAt(3, false)] })).map((d) => d.closed)).toEqual([false, true]);
    expect(playersDoors(level())).toEqual([]);
  });
});

describe('what is sent', () => {
  // Purpose (SB23): the level, the squares after the marker's, and of its doors only those that players see, each once.
  it('leaves the marker’s square out, and names a seen door once', () => {
    const line: Square[] = [[2, 1], [3, 1], [4, 1], [5, 1], [4, 1]];
    expect(lineAsk(level({ looks: [doorAt(1, true)] }), line)).toEqual({ grid: 'g', path: [[3, 1], [4, 1], [5, 1], [4, 1]], doors: [[3, 1], [4, 1]] });
    expect(lineAsk(level(), line).doors).toEqual([]);
  });
});

describe('the foot’s words', () => {
  // Purpose (97-P32): as the GM's, this turn and the next.
  it('split at the turn’s feet', () => {
    expect(lineWords({ squares: 17, squareFeet: 5, left: 60, unit: 'ft' })).toBe('60 ft this turn, 25 ft next turn');
    expect(lineWords({ squares: 4, squareFeet: 5, left: 60, unit: 'ft' })).toBe('20 ft this turn');
  });

  // Purpose: a device that may not know how far the group goes in a turn says the length alone, and guesses no turn.
  it('give the length alone where a turn’s distance is not known', () => {
    expect(lineWords({ squares: 17, squareFeet: 5, left: null, unit: 'ft' })).toBe('85 ft');
  });
});

describe('which line stands', () => {
  // Purpose: a move ends a line, and this device may hear of the move first: a line that starts elsewhere isn't drawn.
  it('starts at the marker, or next to it', () => {
    expect(startsAt([[3, 1], [4, 1]], [2, 1])).toBe(true);
    expect(startsAt([[3, 1], [4, 1]], [5, 3])).toBe(false);
    expect(startsAt([], [2, 1])).toBe(false);
  });

  // Purpose (97-P34): a player's is their own; the caller's is what is with the GM, their own or passed on, and never one
  // that still waits with them, nor one that another player sent the GM.
  it('is a player’s own, and for the caller what they sent or passed on', () => {
    const one = (id: string, given: Partial<SceneSuggestion>) => ({ id, group: 1, mine: false, to: 'caller', passed: false, ...given }) as SceneSuggestion;
    const all = [one('waits', {}), one('passed', { to: 'gm', passed: true }), one('mine', { to: 'gm', mine: true }), one('straight', { to: 'gm' }), one('elsewhere', { to: 'gm', mine: true, group: 2 })];
    expect(sentFrom(all, 1, true).map((s) => s.id)).toEqual(['passed', 'mine']);
    expect(sentFrom(all, 1, false).map((s) => s.id)).toEqual(['mine']);
  });
});
