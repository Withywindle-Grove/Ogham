// What "the whole level" shows players (#1785, pts-22), on invented levels of "The Gull Tower". In plain words:
//   * the walk starts at the ways in and goes through every door but a secret one not found yet;
//   * a way between levels opens a level only from squares that are open themselves, in the direction it goes, and
//     never while it is hidden;
//   * a level no way in leads to is walked from where the party first stood, one square, so never on both sides of an
//     unfound secret door; with neither, nothing of it is open;
//   * with nothing secret left to find in the dungeon it is the same walk, and squares all the same (#1791).
import { describe, expect, it } from 'vitest';
import type { BigMapLevel, GridMoveRow } from './bigMap.ts';
import type { GridDoor, Square } from './dungeonMaps.ts';
import { levelFinder, levelLinks, UNMAPPED, type LevelLink } from './levelLinks.ts';
import { KEPT_SOURCES } from './levelPictures.ts';
import { openSquares } from './levelReach.ts';

/** An upright wall piece or door between columns x-1 and x, on row y. */
const upright = (x: number, y: number) => ({ line: [[x, y], [x, y + 1]] as [number, number][], squares: [[x - 1, y], [x, y]] as Square[] });
const door = (x: number, y: number, secret: boolean): GridDoor => ({ ...upright(x, y), closed: true, ...(secret ? { secret: true } : {}) });

/** A level of 9 by 2 squares in three parts of 3 columns: walls at columns 3 and 6, each with its door on row 0. */
function level(id: string, doors: GridDoor[], found: readonly number[] = []): BigMapLevel {
  const unfound = new Set(doors.flatMap((d, i) => (d.secret && !found.includes(i) ? [i] : [])));
  const walls = [3, 6].flatMap((x) => [0, 1].map((y) => upright(x, y))).filter((w) => !doors.some((d) => d.line[0]![0] === w.line[0]![0] && d.line[0]![1] === w.line[0]![1]));
  return { entryId: id, name: id, placeId: `p-${id}`, grid: { id: `grid-${id}`, placeId: `p-${id}`, assetId: `asset-${id}`, width: 9, height: 2, feet: 5, pixels: 100, walls, doors, viewAssetId: null }, rooms: [], ties: [], unfound, walled: unfound, pictures: KEPT_SOURCES };
}
const PLAIN_THEN_SECRET = [door(3, 0, false), door(6, 0, true)];
const part = (n: number): Square[] => [0, 1].flatMap((y) => [0, 1, 2].map((x): Square => [n * 3 + x, y]));
const sorted = (squares: Square[] | null) => squares && squares.map(String).sort();
const link = (from: LevelLink['from'], to: LevelLink['to'], more: Partial<LevelLink> = {}): LevelLink => ({ from, to, oneWay: false, hidden: false, ...more });
const end = (index: number, x: number) => ({ level: index, square: [x, 1] as Square });
const move = (gridId: string, at: Square, more: Partial<GridMoveRow> = {}): GridMoveRow => ({ id: 'm', group_number: 1, grid_id: gridId, kind: 'place', at, feet: 0, clock_seconds: 0, explored: [at], undone: false, ...more });

describe('the links between levels (#1785)', () => {
  it('reads each route onto a level: its square or its room, one way or both, hidden until shown', () => {
    // Purpose: a route from outside names the gate hall, so the hall's middle square alone is the way in; a stair gives
    // its squares; a secret or hidden route is hidden until the GM shows it, also within one level (something is left to
    // find there); a plain route within one level, or any on none, is no link.
    const levels = [{ rooms: [{ key: '1', squares: [{ x0: 0, y0: 0, x1: 4, y1: 3 }], entryId: 'gate' }] }, { rooms: [] }];
    const at = (id: string) => ({ ground: 0, gate: 0, cellar: 1 })[id];
    const route = (id: string, data: Record<string, unknown>) => ({ packEntryId: id, data });
    const routes = [
      route('road', { from: 'moor', to: 'gate', type: 'road' }),
      route('stair', { from: 'ground', to: 'cellar', type: 'stairs', oneWay: true, fromSquare: { x: 4, y: 0 }, toSquare: { x: 5, y: 1 } }),
      route('shaft', { from: 'ground', to: 'cellar', type: 'secret' }),
      route('tunnel', { from: 'moor', to: 'cellar', hidden: true }),
      route('inside', { from: 'gate', to: 'ground', type: 'secret' }),
      route('arch', { from: 'gate', to: 'ground', type: 'door' }),
      route('far', { from: 'moor', to: 'mill', hidden: true }),
    ];
    const links = levelLinks(routes, levels, at, new Set(['tunnel']));
    expect(links).toEqual([
      { from: null, to: { level: 0, square: [2, 1] }, oneWay: false, hidden: false },
      { from: { level: 0, square: [4, 0] }, to: { level: 1, square: [5, 1] }, oneWay: true, hidden: false },
      { from: { level: 0, square: null }, to: { level: 1, square: null }, oneWay: false, hidden: true },
      { from: null, to: { level: 1, square: null }, oneWay: false, hidden: false },
      { from: { level: 0, square: [2, 1] }, to: { level: 0, square: null }, oneWay: false, hidden: true },
    ]);
  });
});

describe('a place of the dungeon with no map (#1785)', () => {
  it('gives an end that opens nothing, where a place outside gives none', () => {
    // Purpose: a stair from an unmapped attic of the same tower is no way in, wherever it lands (here behind the secret
    // door); the road from the moor is one.
    const routes = [
      { packEntryId: 'attic-stair', data: { from: 'attic', to: 'ground', toSquare: { x: 8, y: 1 } } },
      { packEntryId: 'road', data: { from: 'moor', to: 'ground', toSquare: { x: 0, y: 1 } } },
    ];
    const at = (id: string) => ({ ground: 0, attic: UNMAPPED })[id];
    const ground = level('ground', PLAIN_THEN_SECRET);
    const open = (some: typeof routes) => openSquares({ levels: [ground], links: levelLinks(some, [ground], at, new Set()) }, 0, []);
    expect(open(routes.slice(0, 1))).toEqual([]);
    expect(sorted(open(routes))).toEqual(sorted([...part(0), ...part(1)]));
  });

  /** The tower on the coast: two floors under it, and a wing with two levels of its own; written as id: parent. */
  const places = (parents: Record<string, string | null>) =>
    new Map(Object.entries(parents).map(([id, parentId]) => [id, { id, parentId, vtt: /^floor|^crypt/.test(id), area: ['coast', 'tower'].includes(id) ? { arrivalId: id === 'tower' ? 'arrival' : null } : null }]));
  const TOWER = { coast: null, tower: 'coast', floor1: 'tower', floor2: 'tower', hall: 'floor1', attic: 'tower', nook: 'attic', arrival: 'tower', wing: 'tower', crypt1: 'wing', crypt2: 'wing', tomb: 'crypt2', moor: 'coast', a: 'b', b: 'a' };

  it('tells the levels shown, the rest of the dungeon and the outside apart', () => {
    // Purpose: seen from the tower's floors, the attic, its nook and the wing's levels are inside but on none of these
    // levels; the tower itself, its arrival place and the moor are outside. A place the pack doesn't have, or one under
    // such a place, may lie inside, so it counts as inside; but one over the tower itself can't, so with the coast's
    // parent lacking, the tower, its arrival place and the moor stay outside.
    const at = levelFinder(['floor1', 'floor2'], 'tower', places({ ...TOWER, orphan: 'gone' }));
    expect(['floor1', 'hall', 'floor2'].map(at)).toEqual([0, 0, 1]);
    expect(['attic', 'nook', 'wing', 'crypt1', 'tomb'].map(at)).toEqual([-1, -1, -1, -1, -1]);
    expect(['tower', 'arrival', 'moor', 'coast', 'a'].map(at)).toEqual(Array(5).fill(undefined));
    expect(['unknown', 'orphan'].map(at)).toEqual([UNMAPPED, UNMAPPED]);
    const adrift = levelFinder(['floor1', 'floor2'], 'tower', places({ ...TOWER, coast: 'gone' }));
    expect(['tower', 'arrival', 'moor', 'gone'].map(adrift)).toEqual(Array(4).fill(undefined));
    expect(['attic', 'unknown'].map(adrift)).toEqual([UNMAPPED, UNMAPPED]);
  });

  it('takes no way in when a place over the levels is lacking and none over them is an Area', () => {
    // Purpose: the lacking place may be the dungeon itself, so its attic, or any other place, may lie inside: a stair
    // from it is no way in. So when the wing's parent is mistyped, or the pack has no tower.
    const mistyped = levelFinder(['crypt1', 'crypt2'], 'wing', places({ ...TOWER, wing: 'towr' }));
    expect(['tomb', 'attic', 'moor', 'towr', 'wing'].map(mistyped)).toEqual([1, UNMAPPED, UNMAPPED, UNMAPPED, UNMAPPED]);
    const lost = levelFinder(['crypt1', 'crypt2'], 'wing', places({ wing: 'tower', crypt1: 'wing', crypt2: 'wing', attic: 'tower' }));
    expect(['crypt1', 'attic', 'tower'].map(lost)).toEqual([0, UNMAPPED, UNMAPPED]);
  });

  it('takes the Area as the dungeon for levels that lie deeper in it, and a mapped level as inside in any case', () => {
    // Purpose: seen from the wing's levels, the tower's floors and attic are inside too, so a stair from a hidden part of
    // a floor is no way in. With no Area and no parent over the levels, only another mapped level counts as inside.
    const deeper = levelFinder(['crypt1', 'crypt2'], 'wing', places(TOWER));
    expect(['tomb', 'hall', 'floor2', 'attic', 'wing'].map(deeper)).toEqual([1, UNMAPPED, UNMAPPED, UNMAPPED, UNMAPPED]);
    expect(['tower', 'arrival', 'moor'].map(deeper)).toEqual([undefined, undefined, undefined]);
    const loose = levelFinder(['floor1'], null, places({ floor1: null, floor2: 'shed', attic: null }));
    expect(['floor1', 'floor2', 'attic'].map(loose)).toEqual([0, UNMAPPED, undefined]);
  });
});

describe('the open squares of a level (#1785)', () => {
  it('leaves out the part behind an unfound secret door, and goes through a plain closed one', () => {
    // Purpose: the leak: from the way in at column 0 the walk passes the plain door to the middle part, and no square
    // of the part behind the secret door is given.
    const dungeon = { levels: [level('ground', PLAIN_THEN_SECRET)], links: [link(null, end(0, 0))] };
    expect(sorted(openSquares(dungeon, 0, []))).toEqual(sorted([...part(0), ...part(1)]));
  });

  it('opens the part behind a secret door once it is found, while another one keeps its own', () => {
    // Purpose: a found door is walked through; the second secret door, not found, still closes the part behind it.
    const doors = [door(3, 0, true), door(6, 0, true)];
    const open = (found: readonly number[]) => openSquares({ levels: [level('ground', doors, found)], links: [link(null, end(0, 0))] }, 0, []);
    expect(sorted(open([]))).toEqual(sorted(part(0)));
    expect(sorted(open([0]))).toEqual(sorted([...part(0), ...part(1)]));
  });

  it('stops at a door the app can’t tell from a hidden one, though the GM’s own marker goes through', () => {
    // Purpose (hard rule 5; #1961): players are sent these squares. The third part may be the secret room, so it stays out
    // while the door is kept from players, whether or not it stops the GM's marker (`walled`).
    const ground: BigMapLevel = { ...level('ground', PLAIN_THEN_SECRET), walled: new Set() };
    expect(sorted(openSquares({ levels: [ground], links: [link(null, end(0, 0))] }, 0, []))).toEqual(sorted([...part(0), ...part(1)]));
  });

  it('gives the squares a party can reach also when nothing secret is left to find in the dungeon', () => {
    // Purpose (#1791; hard rule 5): the third part is behind a wall with no door. It is left out the same with every
    // secret door found and no hidden way, with a hidden way into it, and with another level's unfound secret door, so
    // what players are sent never says which of these it is.
    const plain = level('ground', [door(3, 0, false)]);
    const way = link(null, end(0, 0));
    const reached = sorted([...part(0), ...part(1)]);
    expect(sorted(openSquares({ levels: [plain], links: [way] }, 0, []))).toEqual(reached);
    expect(sorted(openSquares({ levels: [plain], links: [way, link(null, end(0, 8), { hidden: true })] }, 0, []))).toEqual(reached);
    expect(sorted(openSquares({ levels: [plain, level('cellar', PLAIN_THEN_SECRET)], links: [way] }, 0, []))).toEqual(reached);
    expect(sorted(openSquares({ levels: [level('ground', PLAIN_THEN_SECRET, [1])], links: [way] }, 0, []))).toEqual(sorted([...part(0), ...part(1), ...part(2)]));
  });

  it('opens another level by a stair in an open part, never by one in a hidden part', () => {
    // Purpose: the stair in the ground floor's open part leads to the cellar's first part; the one behind the secret
    // door leads to the cellar's last part, which stays closed until that door is found.
    const cellar = level('cellar', [door(3, 0, false)]);
    const links = [link(null, end(0, 0)), link(end(0, 2), end(1, 0)), link(end(0, 8), end(1, 8))];
    const open = (found: readonly number[]) => openSquares({ levels: [level('ground', PLAIN_THEN_SECRET, found), cellar], links: [...links, link(null, end(0, 8), { hidden: true })] }, 1, []);
    expect(sorted(open([]))).toEqual(sorted([...part(0), ...part(1)]));
    expect(sorted(open([1]))).toEqual(sorted([...part(0), ...part(1), ...part(2)]));
  });

  it('follows a one-way way only the way it goes, and a two-way one from either end', () => {
    // Purpose: a chute from the cellar up to the ground floor opens nothing in the cellar; the same way both ways does.
    const levels = [level('ground', PLAIN_THEN_SECRET), level('cellar', [door(3, 0, false)])];
    const open = (oneWay: boolean) => openSquares({ levels, links: [link(null, end(0, 0)), link(end(1, 0), end(0, 1), { oneWay })] }, 1, []);
    expect(open(true)).toEqual([]);
    expect(sorted(open(false))).toEqual(sorted([...part(0), ...part(1)]));
  });

  it('opens nothing by a way from a level with no map file', () => {
    // Purpose: the app can't tell whether that far end is open, and its square may lie behind the secret door (here it
    // does), so such a way is no way in.
    const cellar: BigMapLevel = { ...level('cellar', []), grid: null };
    const levels = [level('ground', PLAIN_THEN_SECRET), cellar];
    const stair = link({ level: 1, square: [0, 0] }, end(0, 8));
    expect(openSquares({ levels, links: [stair] }, 0, [])).toEqual([]);
    expect(sorted(openSquares({ levels, links: [link(null, end(0, 0)), stair] }, 0, []))).toEqual(sorted([...part(0), ...part(1)]));
  });

  it('walks from where the party first stood only when no way in leads to the level', () => {
    // Purpose: with no way in marked, the party's first place says which side is open (an undone move says nothing);
    // with a way in, a marker behind the secret door does not open the part it stands in.
    const levels = [level('ground', PLAIN_THEN_SECRET)];
    const inside = move('grid-ground', [8, 0]);
    expect(sorted(openSquares({ levels, links: [] }, 0, [move('grid-ground', [4, 1])]))).toEqual(sorted([...part(0), ...part(1)]));
    expect(openSquares({ levels, links: [] }, 0, [move('grid-ground', [4, 1], { undone: true })])).toEqual([]);
    expect(sorted(openSquares({ levels, links: [link(null, end(0, 0))] }, 0, [inside]))).toEqual(sorted([...part(0), ...part(1)]));
  });

  it('never shows both sides of an unfound secret door, whoever was put behind it later', () => {
    // Purpose: with no way in marked, a second group or a later move behind the secret door opens nothing more; on
    // another level, the stair from where the party first stood counts before a marker put in that level's hidden part.
    const levels = [level('ground', PLAIN_THEN_SECRET), level('cellar', PLAIN_THEN_SECRET)];
    const moves = [move('grid-ground', [0, 0]), move('grid-ground', [8, 0], { group_number: 2 }), move('grid-cellar', [8, 0]), move('grid-cellar', [0, 0])];
    expect(sorted(openSquares({ levels, links: [] }, 0, moves))).toEqual(sorted([...part(0), ...part(1)]));
    expect(sorted(openSquares({ levels, links: [link(end(0, 1), end(1, 1))] }, 1, moves))).toEqual(sorted([...part(0), ...part(1)]));
    expect(sorted(openSquares({ levels, links: [] }, 1, moves))).toEqual(sorted(part(2)));
  });
});
