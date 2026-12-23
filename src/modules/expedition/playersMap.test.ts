// Reveal's rows, the players' copy and the players' levels (dungeon-maps DM6; sb-1; #959), on invented levels of "The
// Gull Tower". In plain words:
//   * a room's outline becomes its squares; Reveal lists the rooms by number, the whole level and each other level,
//     and a room is "shown" only while a live reveal of exactly its squares is, a level while any reveal of it that is
//     no room's is; a whole level leaves out what only an unfound secret door leads to (#1785);
//   * the copy keeps clear every group's explored squares and the revealed ones; its key changes only when those squares
//     or the doors still to be found change;
//   * the copy's mask paints every square neither explored nor revealed dark, and no explored square;
//   * a player reads only the levels their party visited or was shown that have a copy, as players see them (no secret
//     door), named by the copy, with their own marker; and can get a link to the copy but never to the original.
import { describe, expect, it } from 'vitest';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { assetPath, fileLinks, forgetFileLinks } from '../../core/files.ts';
import type { Db } from '../../core/supabase.ts';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { dimRuns, type BigMapLevel, type GridMoveRow } from './bigMap.ts';
import { sendLevelView, setLevelView, type Square } from './dungeonMaps.ts';
import { andList, copyCleared, copyGroups, copyKey, copyWanted, loadPlayersDungeons, paintMask, playersReadKey, REVEAL_WORDS, revealChoices, roomSquares, wholeRooms, type RevealRow } from './playersMap.ts';
import * as playersMapModule from './playersMap.ts';
import { wallPatches } from './wallPatches.ts';

const grid = (id: string, placeId: string) => ({ id, placeId, assetId: `asset-${id}`, width: 10, height: 6, feet: 5, pixels: 100, walls: [], doors: [], viewAssetId: null });
const NO_DOORS = { ties: [], unfound: new Set<number>() };
const LEVELS: BigMapLevel[] = [
  { entryId: 'gt-cellar', name: 'Cellar', placeId: 'p-cellar', grid: grid('grid-cellar', 'p-cellar'), rooms: [], ...NO_DOORS },
  {
    entryId: 'gt-ground',
    name: 'Ground floor',
    placeId: 'p-ground',
    grid: grid('grid-ground', 'p-ground'),
    rooms: [
      { key: '1', squares: [{ x0: 0, y0: 0, x1: 2, y1: 2 }], entryId: 'gt-1' },
      { key: '2', squares: [{ x0: 6, y0: 0, x1: 8, y1: 1 }], entryId: null },
    ],
    ...NO_DOORS,
  },
  { entryId: 'gt-roof', name: 'Roof', placeId: null, grid: null, rooms: [], ...NO_DOORS },
];
const DUNGEON = { levels: LEVELS, links: [] };
const keyOf = (id: string) => (id === 'gt-ground' ? [{ number: '1', name: 'Gate hall' }] : []);
const move = (grid_id: string, group_number: number, explored: Square[], undone = false): GridMoveRow => ({ id: `m-${explored.length}-${group_number}`, group_number, grid_id, kind: 'step', at: explored.at(-1)!, feet: 0, clock_seconds: 0, explored, undone });

describe("Reveal's rows (82-4, stories 35 and 36)", () => {
  it('lists the rooms by number and name, the whole level, then each other level with a grid', () => {
    // Purpose: Reveal offers a room by its number, the whole level (a found map) and another level, never a level with
    // no grid to reveal.
    const rows = revealChoices(DUNGEON, 1, [], [], keyOf);
    expect(rows.map((r) => [r.label, r.note])).toEqual([
      ['1. Gate hall', null],
      ['Room 2', null],
      ['The whole Ground floor', 'a found map'],
      ['Cellar', 'another level'],
    ]);
    expect(rows[0]!.squares).toEqual([[0, 0], [1, 0], [0, 1], [1, 1]]);
    expect(rows[2]!.squares).toEqual([]);
  });

  it('marks a room shown only while a live reveal of exactly its squares is, and a level while one that is no room’s is', () => {
    // Purpose: a reveal of room 1's squares shows room 1, not room 2 and not the level; a reveal of squares that are no
    // room's outline shows its own level's row (#1785) and nothing on another grid.
    const reveals: RevealRow[] = [
      { id: 'r1', gridId: 'grid-ground', label: '1. Gate hall', squares: [[1, 1], [0, 0], [1, 0], [0, 1]] },
      { id: 'r2', gridId: 'grid-cellar', label: null, squares: [[6, 0], [7, 0]], whole: true },
    ];
    const rows = revealChoices(DUNGEON, 1, reveals, [], keyOf);
    expect(rows.map((r) => r.shown.map((s) => s.id))).toEqual([['r1'], [], [], ['r2']]);
    expect(rows.map((r) => r.more)).toEqual([false, true, true, false]);
  });

  /** The ground floor with a wall down column 5 and a secret door in it, the way in at its left. */
  const SECRET = (found: boolean) => ({
    levels: LEVELS.map((l) =>
      l.entryId === 'gt-ground'
        ? {
            ...l,
            grid: { ...l.grid!, walls: [{ line: [[5, 0], [5, 5]] as [number, number][], squares: [[5, 0]] as Square[] }], doors: [{ line: [[5, 5], [5, 6]] as [number, number][], squares: [[5, 5]] as Square[], closed: true, secret: true }] },
            unfound: new Set(found ? [] : [0]),
          }
        : l,
    ),
    links: [{ from: null, to: { level: 1, square: [0, 0] as Square }, oneWay: false, hidden: false }],
  });

  it('sends for a whole level only what no unfound secret door closes, and keeps an earlier reveal on its row once one is found', () => {
    // Purpose (#1785, pts-22): the level's row holds no square past the secret door (columns 5 to 9). Shown, there is
    // no more to reveal; the door found, the row is still shown (Hide again can take it back) and Reveal has more.
    const before = revealChoices(SECRET(false), 1, [], [], keyOf)[2]!;
    expect(before.squares).toHaveLength(30);
    expect(before.squares.every(([x]) => x < 5)).toBe(true);
    const shown: RevealRow[] = [{ id: 'whole', gridId: 'grid-ground', label: 'The whole Ground floor', squares: before.squares, whole: true }];
    const state = (found: boolean) => revealChoices(SECRET(found), 1, shown, [], keyOf)[2]!;
    expect([state(false).shown.map((r) => r.id), state(false).more]).toEqual([['whole'], false]);
    expect([state(true).shown.map((r) => r.id), state(true).more, state(true).squares.length]).toEqual([['whole'], true, 60]);
  });

  it('has more to show of a level shown before a whole level was a found map', () => {
    // Purpose (#1816; hard rule 5): such a reveal still darkens what it leaves out, so its row can be shown again.
    const { squares } = revealChoices(SECRET(false), 1, [], [], keyOf)[2]!;
    const row = revealChoices(SECRET(false), 1, [{ id: 'old', gridId: 'grid-ground', label: null, squares }], [], keyOf)[2]!;
    expect([row.shown.map((r) => r.id), row.more]).toEqual([['old'], true]);
  });

  it('tells a room from the whole level where the room is every square of it', () => {
    // Purpose (#1816): the whole level shown is the level's row, not the room's, though both hold the same squares.
    const one = { ...DUNGEON, levels: LEVELS.map((l) => (l.entryId === 'gt-ground' ? { ...l, rooms: [{ ...l.rooms[0]!, squares: [{ x0: 0, y0: 0, x1: 10, y1: 6 }] }] } : l)) };
    const all = roomSquares({ squares: [{ x0: 0, y0: 0, x1: 10, y1: 6 }] });
    const shownAs = (whole: boolean) => revealChoices(one, 1, [{ id: 'r', gridId: 'grid-ground', label: null, squares: all, whole }], [], keyOf).slice(0, 2).map((r) => r.shown.length);
    expect(shownAs(true)).toEqual([0, 1]);
    expect(shownAs(false)[0]).toBe(1);
  });

  it('says why a level can’t be shown as a whole: no open way in, or too many squares for one reveal', () => {
    // Purpose (#1785): the cellar has no way in and no marker; a floor of 200 by 200 open squares is over the limit.
    const dungeon = SECRET(false);
    expect(revealChoices(dungeon, 1, [], [], keyOf).map((r) => r.why)).toEqual([null, null, null, REVEAL_WORDS.noWayIn('Cellar')]);
    const large = { ...dungeon, levels: dungeon.levels.map((l) => (l.entryId === 'gt-ground' ? { ...l, grid: { ...l.grid!, width: 200, height: 200 } } : l)) };
    expect(revealChoices(large, 1, [], [], keyOf)[2]!.why).toBe(REVEAL_WORDS.tooLarge('Ground floor'));
  });

  it('names the toast and the button by what is ticked', () => {
    // Purpose: the toast lists names with "and"; Reveal counts rooms, and with a level among them says Reveal alone.
    expect(REVEAL_WORDS.shown(['2', '3'])).toBe('Shown to the players: 2 and 3');
    expect(andList(['1', '2', 'Cellar'])).toBe('1, 2 and Cellar');
    expect([REVEAL_WORDS.reveal(2, 0), REVEAL_WORDS.reveal(1, 0), REVEAL_WORDS.reveal(1, 1)]).toEqual(['Reveal 2 rooms', 'Reveal 1 room', 'Reveal']);
  });

  it('turns a room of several rectangles into its squares once each', () => {
    // Purpose: overlapping rectangles of one room give each square once.
    expect(roomSquares({ squares: [{ x0: 0, y0: 0, x1: 2, y1: 1 }, { x0: 1, y0: 0, x1: 3, y1: 1 }] })).toEqual([[0, 0], [1, 0], [2, 0]]);
  });
});

describe("the players' copy (sb-1, story 31)", () => {
  it('keeps clear every group’s explored squares and the revealed ones, never an undone move’s', () => {
    // Purpose: the copy holds what any group explored (live moves only) and what is revealed on this level.
    const moves = [move('grid-ground', 1, [[3, 3]]), move('grid-ground', 2, [[4, 4]]), move('grid-ground', 1, [[5, 5]], true), move('grid-cellar', 1, [[0, 0]])];
    const reveals: RevealRow[] = [{ id: 'r', gridId: 'grid-ground', label: null, squares: [[9, 5]] }];
    const cleared = copyCleared(moves, reveals, 'grid-ground');
    expect(cleared).toEqual([[3, 3], [4, 4], [9, 5]]);
    expect(copyWanted(copyCleared([], [], 'grid-ground'))).toBe(false);
  });

  it("keeps clear in a group's copy only that group's explored squares, and every revealed one", () => {
    // Purpose: HO-2 (finding 2): group 2's copy holds none of group 1's explored squares; a reveal is in both.
    const moves = [move('grid-ground', 1, [[3, 3]]), move('grid-ground', 2, [[4, 4]]), move('grid-ground', 1, [[5, 5]], true)];
    const reveals: RevealRow[] = [{ id: 'r', gridId: 'grid-ground', label: null, squares: [[9, 5]] }];
    expect(copyCleared(moves, reveals, 'grid-ground', 1)).toEqual([[3, 3], [9, 5]]);
    expect(copyCleared(moves, reveals, 'grid-ground', 2)).toEqual([[4, 4], [9, 5]]);
  });

  it('makes a copy for each group with a live move on the level, and for every group while anything of it is revealed', () => {
    // Purpose: HO-2: the groups a level's copies are for; an undone move counts for none, a reveal on another level
    // for none.
    const moves = [move('grid-ground', 2, [[4, 4]]), move('grid-ground', 3, [[5, 5]], true), move('grid-cellar', 1, [[0, 0]])];
    expect(copyGroups(moves, [], 'grid-ground', [1, 2, 3])).toEqual([2]);
    expect(copyGroups(moves, [{ id: 'r', gridId: 'grid-cellar', label: null, squares: [[0, 0]] }], 'grid-ground', [1, 2, 3])).toEqual([2]);
    expect(copyGroups(moves, [{ id: 'r', gridId: 'grid-ground', label: null, squares: [[1, 1]] }], 'grid-ground', [1, 2, 3])).toEqual([1, 2, 3]);
  });

  it('gives the same key for the same squares in any order, and a new one when they change', () => {
    // Purpose: the copy is sent again only when what it keeps clear changes.
    const none = new Set<number>();
    expect(copyKey([[1, 0], [0, 0]], 10, 6, none)).toBe(copyKey([[0, 0], [1, 0]], 10, 6, none));
    expect(copyKey([[0, 0]], 10, 6, none)).not.toBe(copyKey([[0, 0], [1, 0]], 10, 6, none));
  });

  it('gives a new key when the level is shown whole or no longer is, also where the same squares stay clear', () => {
    // Purpose (#1816): what is left out is then painted with rock, or dark again, so the copy is sent again.
    const none = new Set<number>();
    expect(copyKey([[0, 0]], 10, 6, none, true)).not.toBe(copyKey([[0, 0]], 10, 6, none, false));
    expect(copyKey([[0, 0]], 10, 6, none, false)).toBe(copyKey([[0, 0]], 10, 6, none));
  });

  it('gives the rooms never taken for rock only while the level itself is shown whole', () => {
    // Purpose (#1816; hard rule 5): a room's reveal, or another level's, leaves what players don't see dark.
    const rooms = [{ squares: [{ x0: 0, y0: 0, x1: 2, y1: 1 }] }];
    const row = (gridId: string, whole: boolean): RevealRow => ({ id: 'r', gridId, label: null, squares: [[5, 5]], whole });
    expect(wholeRooms([row('grid-ground', true)], 'grid-ground', rooms)).toEqual([[0, 0], [1, 0]]);
    expect(wholeRooms([row('grid-ground', false), row('grid-cellar', true)], 'grid-ground', rooms)).toBeNull();
  });

  it("reads a level's key anew when a found map shows new ground, though it sends no squares", () => {
    // Purpose (#1816): the player's device fetches the copy again when the GM shows a room the found map left out.
    const level = { viewAssetId: 'view', found: true, fresh: '2026-12-23T10:00:00Z', squares: [] as Square[] } as unknown as Parameters<typeof playersReadKey>[0];
    expect(playersReadKey({ ...level, fresh: '2026-12-23T11:00:00Z' })).not.toBe(playersReadKey(level));
    expect(playersReadKey({ ...level })).toBe(playersReadKey(level));
  });

  it('gives a new key when a secret door is found, and the same one for the same unfound doors in any order', () => {
    // Purpose (#1593; hard rule 5): the copy is made again when a door is found (it may show) and when it is hidden
    // again.
    expect(copyKey([[0, 0]], 10, 6, new Set([1, 3]))).toBe(copyKey([[0, 0]], 10, 6, new Set([3, 1])));
    expect(copyKey([[0, 0]], 10, 6, new Set([1, 3]))).not.toBe(copyKey([[0, 0]], 10, 6, new Set([1])));
    expect(copyKey([[0, 0]], 10, 6, new Set([1]))).not.toBe(copyKey([[0, 0]], 10, 6, new Set()));
  });

  it("covers a secret door's whole place with the wall just past each of its ends", () => {
    // Purpose (#1593; hard rule 5): the patches of an upright, a level and a slanted door reach past both its ends and
    // 0.3 of a square to each side, and what they draw is taken from outside the door, so no part of a printed mark is
    // copied.
    const lines: [number, number][][] = [[[5, 3], [5, 4]], [[2, 2], [3, 2]], [[1, 1], [2, 2]]];
    for (const line of lines) {
      const patches = wallPatches([{ line }], { x: 100, y: 100 }, { width: 10, height: 6, walls: [], doors: [] });
      expect(patches).toHaveLength(2);
      const [a, b] = line.map(([x, y]) => ({ x: x! * 100, y: y! * 100 })) as [{ x: number; y: number }, { x: number; y: number }];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      const along = { x: (b.x - a.x) / long, y: (b.y - a.y) / long };
      const place = (p: { x: number; y: number }) => ({ along: (p.x - a.x) * along.x + (p.y - a.y) * along.y, across: (p.y - a.y) * along.x - (p.x - a.x) * along.y });
      const reach = patches.flatMap((p) => p.corners.map(place));
      expect(Math.min(...reach.map((r) => r.along))).toBeLessThan(0);
      expect(Math.max(...reach.map((r) => r.along))).toBeGreaterThan(long);
      expect(Math.min(...reach.map((r) => r.across))).toBeCloseTo(-30, 5);
      expect(Math.max(...reach.map((r) => r.across))).toBeCloseTo(30, 5);
      // The two halves meet in the middle: each reaches it.
      for (const patch of patches) {
        const at = patch.corners.map((c) => place(c).along);
        expect(Math.min(...at)).toBeLessThanOrEqual(long / 2);
        expect(Math.max(...at)).toBeGreaterThanOrEqual(long / 2);
        // Where each corner's paint comes from in the picture: the transform the other way round.
        const [ta, tb, tc, td, te, tf] = patch.transform as [number, number, number, number, number, number];
        const det = ta * td - tb * tc;
        for (const c of patch.corners) {
          const from = place({ x: (td * (c.x - te) - tc * (c.y - tf)) / det, y: (ta * (c.y - tf) - tb * (c.x - te)) / det });
          expect(from.along < 0 || from.along > long).toBe(true);
          expect(from.across).toBeCloseTo(place(c).across, 5);
        }
      }
    }
    // A door with no length has no wall to take.
    expect(wallPatches([{ line: [[5, 3], [5, 3]] }, { line: [] }], { x: 100, y: 100 }, { width: 10, height: 6, walls: [], doors: [] })).toEqual([]);
  });

  it('takes the wall for a secret door from where a wall really runs', () => {
    // Purpose (#1593; review of PR 1613; #1816): a whole piece of the wall some squares along first, one for each side of
    // it; where a side has none, each end's own wall, else the other end's, else a wall that turns away from the door,
    // else the end's own ground. Checked by where in the picture the paint of the patch's middle line comes from, 100
    // pixels a square; the door runs from (4, 3) to (5, 3).
    const door = { line: [[4, 3], [5, 3]] as [number, number][] };
    const from = (walls: [number, number][][], doors: [number, number][][] = []) =>
      wallPatches([door], { x: 100, y: 100 }, { width: 10, height: 6, walls: walls.map((line) => ({ line })), doors: [door, ...doors.map((line) => ({ line }))] }).map((patch) => {
        const [a, b, c, d, e, f] = patch.transform;
        const det = a * d - b * c;
        const mid = { x: patch.corners.reduce((sum, p) => sum + p.x, 0) / 4 - e, y: patch.corners.reduce((sum, p) => sum + p.y, 0) / 4 - f };
        return { x: (d * mid.x - c * mid.y) / det / 100, y: (a * mid.y - b * mid.x) / det / 100 };
      });
    const left: [number, number][] = [[0, 3], [4, 3]];
    const right: [number, number][] = [[5, 3], [10, 3]];
    const beforeDoor = (p: { x: number; y: number }) => p.x < 4 && Math.abs(p.y - 3) < 0.01;
    const afterDoor = (p: { x: number; y: number }) => p.x > 5 && Math.abs(p.y - 3) < 0.01;
    // A long wall: two whole squares along, (6, 3) to (7, 3), so a grid line that meets the wall lands on a grid line.
    const moved = from([left, right]);
    expect(moved.map((p) => p.x)).toEqual([6.5, 6.5]);
    expect(moved.map((p) => p.y).sort()).toEqual([2.86, 3.14]);
    // A door past it there: the piece on the other side, two squares back.
    expect(from([left, right], [[[7, 3], [8, 3]]]).map((p) => p.x)).toEqual([2.5, 2.5]);
    // Short walls, with no whole piece clear of the door: a strip past each end.
    const both = from([[[3, 3], [4, 3]], [[5, 3], [6, 3]]]);
    expect([beforeDoor(both[0]!), afterDoor(both[1]!)]).toEqual([true, true]);
    // Walls that turn away below, all along: that side keeps the strips, and the other is a whole piece over them.
    const teeth = [1, 2, 3, 6, 7, 8, 9].map((x): [number, number][] => [[x, 3], [x, 6]]);
    const oneSide = from([left, right, ...teeth]);
    expect(oneSide).toHaveLength(3);
    expect([beforeDoor(oneSide[0]!), afterDoor(oneSide[1]!)]).toEqual([true, true]);
    expect([oneSide[2]!.x, oneSide[2]!.y < 3]).toEqual([6.5, true]);
    expect(from([right]).every(afterDoor)).toBe(true);
    // A plain door in the wall on the right: its print is not taken.
    expect(from([left, right], [[[5, 3], [6, 3]]]).every(beforeDoor)).toBe(true);
    // A corridor's end: each half from its side wall, below the door; then each side wall is drawn again from itself.
    const turned = from([[[4, 3], [4, 6]], [[5, 3], [5, 6]]]);
    expect(turned.map((p) => Math.round(p.x))).toEqual([4, 5, 4, 5]);
    expect(turned.every((p) => p.y > 3.3)).toBe(true);
    // A corridor that runs on past the door: both halves from the same side of it.
    const through = from([[[4, 0], [4, 6]], [[5, 0], [5, 6]]]).slice(0, 2);
    expect(through[0]!.y > 3).toBe(through[1]!.y > 3);
    const none = from([]);
    expect([beforeDoor(none[0]!), afterDoor(none[1]!)]).toEqual([true, true]);
  });

  it('sends at once when a found door is hidden again, and not when one is found', () => {
    // Purpose (#1593): like a square taken back, a door taken back does not wait.
    const { doorsTakenBack } = playersMapModule as unknown as { doorsTakenBack: (before: ReadonlySet<number>, now: ReadonlySet<number>) => boolean };
    expect(doorsTakenBack(new Set([1]), new Set([1, 3]))).toBe(true);
    expect(doorsTakenBack(new Set([1, 3]), new Set([1]))).toBe(false);
    expect(doorsTakenBack(new Set([1]), new Set([1]))).toBe(false);
  });

  it('paints a hidden square dark and leaves an explored one as it is', () => {
    // Purpose: hard rule 5 — in the copy players receive, a square nobody explored or revealed is covered in the fog's
    // colour, in the picture's own pixels; an explored square is not touched.
    const rects: { x: number; y: number; w: number; h: number; fill: string }[] = [];
    const painter = {
      fillStyle: '' as string,
      fillRect(x: number, y: number, w: number, h: number) {
        rects.push({ x, y, w, h, fill: this.fillStyle });
      },
    };
    paintMask(painter, dimRuns(4, 2, [[1, 0]]), 100, 'the fog');
    const covered = (sx: number, sy: number) => rects.some((r) => r.fill === 'the fog' && sx * 100 >= r.x && sx * 100 + 100 <= r.x + r.w && sy * 100 >= r.y && sy * 100 + 100 <= r.y + r.h);
    expect(covered(0, 0)).toBe(true);
    expect(covered(3, 1)).toBe(true);
    expect(covered(1, 0)).toBe(false);
    expect(rects.some((r) => r.x < 200 && r.x + r.w > 100 && r.y === 0)).toBe(false);
  });

  it('masks a smaller picture at its real size a square, a dark square rounded outward', () => {
    // Purpose (review of PR 972, finding 4a; hard rule 5): a 44-column map made smaller to 2,400 px has 54.5 px a
    // square, though the grid keeps 55; the mask follows the picture, so no part of an unexplored square shows far
    // across the map, and a dark square covers every pixel it touches. A picture wider than its grid keeps the
    // grid's own size a square.
    const { copyScale } = playersMapModule as unknown as { copyScale: (image: { width: number; height: number }, grid: { width: number; height: number; pixels: number }) => { x: number; y: number } };
    expect(copyScale({ width: 2400, height: 1636 }, { width: 44, height: 30, pixels: 55 })).toEqual({ x: 2400 / 44, y: 1636 / 30 });
    expect(copyScale({ width: 1200, height: 600 }, { width: 8, height: 6, pixels: 100 })).toEqual({ x: 100, y: 100 });
    const rects: number[][] = [];
    const painter = { fillStyle: '' as string, fillRect: (x: number, y: number, w: number, h: number) => void rects.push([x, y, w, h]) };
    (paintMask as unknown as (p: typeof painter, runs: { x: number; y: number; length: number }[], scale: { x: number; y: number }, fill: string) => void)(painter, [{ x: 40, y: 1, length: 1 }], { x: 2400 / 44, y: 1636 / 30 }, 'the fog');
    expect(rects).toEqual([[2181, 54, 56, 56]]);
  });
});

describe("what a player reads (DM6, stories 28-32)", () => {
  async function world() {
    const w = createFakeDb();
    const gm = w.addPerson('priya@gull.example', 'Priya');
    const player = w.addPerson('wenna@gull.example', 'Wenna');
    const campaign = w.addCampaign('The Gull Coast', gm);
    w.addMember(campaign, player, 'player');
    w.tables.actors.push({ id: 'wenna', campaign_id: campaign, kind: 'pc', owner_type: 'user', owner_user_id: player, name: 'Wenna', approval: 'approved', status: 'active' });
    for (const [id, name, added] of [['ground', 'Ground floor', '01'], ['cellar', 'Cellar', '02'], ['roof', 'Roof', '03']] as const) {
      w.tables.places.push({ id: `p-${id}`, campaign_id: campaign, name, description: '', pack_id: null, pack_entry_id: null, map_asset_id: `asset-${id}`, version: 1, undone: false });
      w.tables.assets.push({ id: `asset-${id}`, campaign_id: campaign, kind: 'map', name, visibility: 'gm' });
      w.tables.level_grids.push({ id: `grid-${id}`, campaign_id: campaign, place_id: `p-${id}`, asset_id: `asset-${id}`, width: 10, height: 6, feet: 5, pixels: 100, walls: [{ line: [[5, 0], [5, 1]], squares: [[4, 0], [5, 0]] }, { line: [[9, 5], [9, 6]], squares: [[8, 5], [9, 5]] }], doors: [{ line: [[2, 0], [3, 0]], squares: [[2, 0], [2, 1]], closed: true, secret: true }, { line: [[4, 1], [5, 1]], squares: [[4, 0], [4, 1]], closed: false }], view_asset_id: null, replaced: false, undone: false, version: 1, created_at: `2026-12-17T${added}:00:00.000Z` });
    }
    w.signInAs(gm);
    const user = { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser;
    const db = w.db as unknown as Db;
    const registry = createAppRegistry();
    // The party walked on the ground floor (squares 2,0 to 4,0); the cellar's room is revealed; the roof is unknown.
    w.tables.grid_moves.push({ id: 'move-1', campaign_id: campaign, group_number: 1, grid_id: 'grid-ground', kind: 'step', path: [[3, 0], [4, 0]], at_col: 4, at_row: 0, feet: 10, clock_seconds: 0, explored: [[2, 0], [3, 0], [4, 0]], undone: false, version: 1, created_at: '2026-12-17T10:00:00.000Z' });
    w.tables.grid_reveals.push({ id: 'reveal-1', campaign_id: campaign, grid_id: 'grid-cellar', label: '3. Well', squares: [[0, 0], [1, 0]], hidden: false, undone: false, version: 1 });
    for (const id of ['ground', 'cellar', 'roof']) {
      await w.db.storage.from('campaign-files').upload(`${campaign}/asset-${id}`, new Blob(['the map'], { type: 'image/png' }));
      const sent = await runCommand(registry, db, user, sendLevelView, { campaignId: campaign, gridId: `grid-${id}`, viewAssetId: null, name: id === 'ground' ? 'Ground floor' : id === 'cellar' ? 'Cellar' : 'Roof', image: new Blob(['a copy'], { type: 'image/png' }) });
      if (!sent.ok) throw new Error(sent.message);
      const tied = await runCommand(registry, db, user, setLevelView, { campaignId: campaign, gridId: `grid-${id}`, group: 1, assetId: sent.value });
      if (!tied.ok) throw new Error(tied.message);
    }
    w.signInAs(player);
    return { w, db, campaign, player };
  }

  it('reads only the levels the party visited or was shown, as players see them, by no name they were not given', async () => {
    // Purpose: the player's level buttons are the ground floor (walked) and the cellar (revealed), never the roof; the
    // ground floor shows their squares, the open door touching them and their marker, never the secret door. Neither
    // place was shown to players, so the buttons read "Level 1" and "Level 2", never the copy's name (hard rule 5;
    // review of PR 972, finding 3).
    const { db, campaign } = await world();
    const dungeons = await loadPlayersDungeons(db, campaign);
    const party = dungeons?.get(1);
    expect(party?.levels.map((l) => l.name)).toEqual(['Level 1', 'Level 2']);
    const ground = party!.levels[party!.at]!;
    expect(ground.name).toBe('Level 1');
    expect(ground.level.squares).toEqual([[2, 0], [3, 0], [4, 0]]);
    expect(ground.level.doors.map((d) => d.closed)).toEqual([false]);
    // The wall touching their squares, and the secret door as plain wall (#1791).
    expect(ground.level.walls.map((w) => w.line)).toEqual(expect.arrayContaining([[[5, 0], [5, 1]], [[2, 0], [3, 0]]]));
    expect(ground.level.walls).toHaveLength(2);
    expect(ground.level.markers).toEqual([{ group: 1, at: [4, 0] }]);
    expect(party!.levels[1]!.level.squares).toEqual([[0, 0], [1, 0]]);
  });

  it('gets a link to the copy and never to the original (hard rule 5)', async () => {
    // Purpose: the players' copy is readable by a player; the level's original map copy is not.
    const { w, db, campaign } = await world();
    const copyId = String(w.tables.level_grid_views.find((v) => v.grid_id === 'grid-ground' && v.group_number === 1)!.asset_id);
    forgetFileLinks();
    const links = await fileLinks(db, [assetPath(campaign, 'asset-ground'), assetPath(campaign, copyId)]);
    expect(links.has(assetPath(campaign, 'asset-ground'))).toBe(false);
    expect(links.has(assetPath(campaign, copyId))).toBe(true);
    const row = w.tables.assets.find((a) => a.id === copyId)!;
    expect([row.kind, row.visibility, row.name]).toEqual(['mapView', 'users', 'Ground floor']);
  });

  it('refuses a player sending a copy', async () => {
    // Purpose: map.sendView is the GM's alone; a player's try makes no asset.
    const { w, db, campaign, player } = await world();
    const before = w.tables.assets.length;
    const sent = await runCommand(createAppRegistry(), db, { id: player, roles: { [campaign]: 'player' } } as unknown as CurrentUser, sendLevelView, { campaignId: campaign, gridId: 'grid-ground', viewAssetId: null, name: 'x', image: new Blob(['x'], { type: 'image/png' }) });
    expect(sent.ok).toBe(false);
    expect(w.tables.assets.length).toBe(before);
  });

  it("a player in group 2 reads group 2's copy and gets no link to group 1's", async () => {
    // Purpose: HO-2 (finding 2; hard rule 5): each group reads its own copy of a level; a group 2 player's dungeon
    // shows group 2's copy, and a link to group 1's copy (with group 1's explored squares) is refused them.
    const { w, db, campaign } = await world();
    const tam = w.addPerson('tam@gull.example', 'Tam');
    w.addMember(campaign, tam, 'player');
    w.tables.actors.push({ id: 'tam', campaign_id: campaign, kind: 'pc', owner_type: 'user', owner_user_id: tam, name: 'Tam', approval: 'approved', status: 'active' });
    w.tables.party_groups.push({ id: 'group-2', campaign_id: campaign, number: 2 });
    w.tables.party_group_members.push({ id: 'tam', actor_id: 'tam', campaign_id: campaign, group_number: 2 });
    w.tables.grid_moves.push({ id: 'move-2', campaign_id: campaign, group_number: 2, grid_id: 'grid-ground', kind: 'place', path: [[9, 5]], at_col: 9, at_row: 5, feet: 0, clock_seconds: 0, explored: [[9, 5]], undone: false, version: 1, created_at: '2026-12-17T11:00:00.000Z' });
    const gm = w.tables.members.find((m) => m.campaign_id === campaign && m.base_role === 'gm')!.user_id as string;
    w.signInAs(gm);
    const sent = await runCommand(createAppRegistry(), db, { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser, sendLevelView, { campaignId: campaign, gridId: 'grid-ground', viewAssetId: null, name: 'x', image: new Blob(['a copy'], { type: 'image/png' }) });
    if (!sent.ok) throw new Error(sent.message);
    await runCommand(createAppRegistry(), db, { id: gm, roles: { [campaign]: 'gm' } } as unknown as CurrentUser, setLevelView, { campaignId: campaign, gridId: 'grid-ground', group: 2, assetId: sent.value });
    const partyCopy = String(w.tables.level_grid_views.find((v) => v.grid_id === 'grid-ground' && v.group_number === 1)!.asset_id);
    w.signInAs(tam);
    const dungeons = await loadPlayersDungeons(db, campaign);
    expect([...(dungeons?.keys() ?? [])]).toEqual([2]);
    const here = dungeons!.get(2)!;
    expect(here.levels[here.at]!.level.viewAssetId).toBe(sent.value);
    forgetFileLinks();
    const links = await fileLinks(db, [assetPath(campaign, partyCopy), assetPath(campaign, sent.value)]);
    expect([links.has(assetPath(campaign, partyCopy)), links.has(assetPath(campaign, sent.value))]).toEqual([false, true]);
  });
});
