// The known part of a level the app draws (crosshatch-maps CM2, step 1; #1860), on an invented level of "The Gull
// Tower", through the same steps as at the table: the pack's squares, the grid made from them, what the party's light or
// "the whole level" clears, and the drawing of that. In plain words:
//   * a hidden room, way, stair or feature leaves no trace: the drawing is that of a level that never had it;
//   * a new room changes nothing of the first one's drawing but the edge between them;
//   * dots only where open floor goes on, never at a door; caves, round rooms, steps and features only as far as known.
import { describe, expect, it } from 'vitest';
import type { BigMapLevel } from './bigMap.ts';
import type { Square } from './dungeonMaps.ts';
import { fogCleared, sightGrid } from './gridFog.ts';
import { levelDrawing, type DrawnLevel, type LevelDrawing } from './levelDrawing.ts';
import { readLevelMap, type LevelMap } from './levelMap.ts';
import { KEPT_SOURCES } from './levelPictures.ts';
import { openSquares } from './levelReach.ts';
import type { WayOnLevel } from './levelSquares.ts';
import { packGrid, type PackGrid } from './packGrid.ts';
import type { SquarePoint } from './vttReader.ts';

type Rect = [number, number, number, number];
interface Vtt {
  columns: number;
  rows: number;
  rooms: { key: string; squares: Rect[]; shape?: 'cave' | 'round' }[];
  corridors: Rect[];
  doors: { x: number; y: number; opening?: boolean }[];
  stairs: { squares: Rect; down: string }[];
  features: { kind: string; at?: [number, number]; squares?: Rect; seen?: boolean }[];
}
interface Pack {
  vtt: Vtt;
  /** The doors of the hidden ways within the level. */
  secrets: SquarePoint[];
  ways: WayOnLevel[];
}

/** Room 1, a corridor east to a cave (an opening), and a passage south of it to a round room; a stair up out of room 1. */
const PLAIN: Pack = {
  vtt: {
    columns: 24, rows: 16,
    rooms: [{ key: '1', squares: [[1, 8, 6, 13]] }, { key: '2', squares: [[17, 9, 23, 12]], shape: 'cave' }, { key: '3', squares: [[7, 12, 11, 16]], shape: 'round' }],
    corridors: [[6, 10, 17, 11], [8, 11, 9, 12]],
    doors: [{ x: 6, y: 10.5 }, { x: 17, y: 10.5, opening: true }, { x: 8.5, y: 12 }],
    stairs: [{ squares: [1, 13, 2, 15], down: 'south' }],
    features: [{ kind: 'pillar', at: [20, 10], seen: true }, { kind: 'well', at: [9.5, 14.5], seen: true }],
  },
  secrets: [],
  ways: [{ x: 1, y: 14, hidden: false }],
};
const CLOSET = { key: '4', squares: [[12, 11, 16, 14] as Rect] };
const CLOSET_DOOR = { x: 13.5, y: 11 };
const withVtt = (pack: Pack, vtt: Partial<Vtt>, more: Partial<Pack> = {}): Pack => ({ ...pack, ...more, vtt: { ...pack.vtt, ...vtt } });
/** The plain level with a room south of the corridor, behind a secret door that the list of doors holds. */
const SECRET = withVtt(PLAIN, { rooms: [...PLAIN.vtt.rooms, CLOSET], doors: [...PLAIN.vtt.doors, CLOSET_DOOR] }, { secrets: [CLOSET_DOOR] });

const mapOf = (pack: Pack): LevelMap => readLevelMap({ vtt: pack.vtt })!;
const gridOf = (pack: Pack): PackGrid => packGrid(mapOf(pack), { hiddenDoors: pack.secrets, waySquares: pack.ways })!;
const drawnOf = (pack: Pack): DrawnLevel => ({ grid: gridOf(pack), map: mapOf(pack), ways: pack.ways });
/** The players' drawing: before any secret door is found, or once all are. */
const forPlayers = (pack: Pack, known: readonly Square[], found = false): LevelDrawing =>
  levelDrawing(drawnOf(pack), { kind: 'players', known, unfound: new Set(gridOf(pack).doors.flatMap((door, i) => (door.secret && !found ? [i] : []))) });
const forGm = (pack: Pack) => levelDrawing(drawnOf(pack), { kind: 'gm' });

const row = (y: number, from: number, to: number): Square[] => Array.from({ length: to - from + 1 }, (_, i): Square => [from + i, y]);
/** What a party with a light clears on its walk. */
const walked = (pack: Pack, path: Square[], radius: number | null = 3) =>
  fogCleared({ sight: sightGrid(gridOf(pack)), rooms: mapOf(pack).rooms, path, radius, explored: [] });
/** What "the whole level" shows players. */
function whole(pack: Pack): Square[] {
  const grid = gridOf(pack);
  const unfound = new Set(grid.doors.flatMap((door, i) => (door.secret ? [i] : [])));
  const level: BigMapLevel = { entryId: 'gt-ground', name: 'Ground floor', placeId: 'p', grid: { ...grid, id: 'g', placeId: 'p', assetId: '', pixels: 1, viewAssetId: null }, rooms: [], ties: [], unfound, walled: unfound, pictures: KEPT_SOURCES };
  const links = [
    ...pack.ways.map(({ x, y, hidden }) => ({ from: null, to: { level: 0, square: [x, y] as Square }, oneWay: false, hidden })),
    ...pack.secrets.map(() => ({ from: { level: 0, square: null }, to: { level: 0, square: null }, oneWay: false, hidden: true })),
  ];
  return openSquares({ levels: [level], links }, 0, []) ?? Array.from({ length: grid.height }, (_, y) => row(y, 0, grid.width - 1)).flat();
}

const squaresOf = (drawing: LevelDrawing) => new Set(drawing.floor.flatMap(([x, y, length]) => row(y, x, x + length - 1).map(String)));
/** Each unit of wall along the grid's lines, by its middle. */
const wallsOf = (drawing: LevelDrawing) =>
  new Set(drawing.walls.flatMap(([x0, y0, x1, y1]) => Array.from({ length: x1 - x0 + y1 - y0 }, (_, i) => (y0 === y1 ? `${x0 + i + 0.5},${y0}` : `${x0},${y0 + i + 0.5}`))));

const CORRIDOR = row(10, 4, 16);

describe('a hidden part leaves no trace in the players’ drawing (hard rule 5)', () => {
  const hiddenOpening = withVtt(SECRET, { doors: [...PLAIN.vtt.doors, { ...CLOSET_DOOR, opening: true }] });
  const unlistedDoor = withVtt(SECRET, { doors: PLAIN.vtt.doors });
  const pit = withVtt(PLAIN, { features: [...PLAIN.vtt.features, { kind: 'pit', squares: [18, 9.5, 20, 11] }] });
  const hiddenStair = withVtt(PLAIN, { stairs: [...PLAIN.vtt.stairs, { squares: [14, 8, 15, 10], down: 'north' }] }, { ways: [...PLAIN.ways, { x: 14, y: 8, hidden: true }] });
  const stairInRoom = withVtt(PLAIN, { stairs: [...PLAIN.vtt.stairs, { squares: [4, 8, 6, 9], down: 'east' }] }, { ways: [...PLAIN.ways, { x: 4, y: 8, hidden: true }] });
  const stairNotWritten = withVtt(PLAIN, {}, { ways: [...PLAIN.ways, { x: 14, y: 9, hidden: true }] });
  const strayStair = withVtt(PLAIN, { stairs: [...PLAIN.vtt.stairs, { squares: [4, 8, 6, 9], down: 'east' }] });
  const doorToStair = withVtt(hiddenStair, { doors: [...PLAIN.vtt.doors, { x: 14.5, y: 10 }] });
  // A second corridor above the first, which only the hidden steps between them reach.
  const stairBetween = withVtt(PLAIN, { corridors: [...PLAIN.vtt.corridors, [12, 6, 17, 7]], stairs: [...PLAIN.vtt.stairs, { squares: [14, 7, 15, 10], down: 'north' }] }, { ways: [...PLAIN.ways, { x: 14, y: 8, hidden: true }] });
  // The corridor goes on south behind a secret door, and the steps of an open way touch it on both sides of that door.
  const bend = (more: Rect[]) => withVtt(PLAIN, { corridors: [...PLAIN.vtt.corridors, [13, 11, 14, 13], ...more], stairs: [...PLAIN.vtt.stairs, { squares: [14, 12, 15, 14], down: 'east' }] }, { ways: [...PLAIN.ways, { x: 14, y: 13, hidden: false }] });
  const steppedRound = withVtt(bend([[13, 13, 14, 16]]), { doors: [...PLAIN.vtt.doors, { x: 13.5, y: 13 }] }, { secrets: [{ x: 13.5, y: 13 }] });

  // Purpose: for each hidden thing, what players get is, to the last number, the drawing of the level that never had it:
  // after a walk past it with a light, and after the whole level is shown. The GM's drawing does hold it.
  it.each([
    ['a room behind a secret door', SECRET],
    ['a room behind a hidden opening', hiddenOpening],
    ['a room behind a hidden way whose door is not in the list', unlistedDoor],
    ['a pit that players do not see', pit],
    ['the stair of a hidden way, beside the corridor', hiddenStair],
    ['the stair of a hidden way, in a room', stairInRoom],
    ['the one square of a hidden way with no stair written', stairNotWritten],
    ['a stair that no way uses', strayStair],
    ['the stair of a hidden way, with a door to it in the list', doorToStair],
    ['a corridor beyond the steps of a hidden way', stairBetween],
  ])('%s', (_, pack) => {
    expect(forPlayers(pack, walked(pack, CORRIDOR))).toEqual(forPlayers(PLAIN, walked(PLAIN, CORRIDOR)));
    expect(forPlayers(pack, whole(pack))).toEqual(forPlayers(PLAIN, whole(PLAIN)));
    expect(forGm(pack)).not.toEqual(forGm(PLAIN));
  });

  // Purpose: the check above sees something: the plain drawings hold the corridor's wall unbroken where the secret door
  // stands, and the cave, the round room, the stair and the features.
  it('compares drawings with something in them', () => {
    const drawing = forPlayers(SECRET, whole(SECRET));
    expect(drawing.walls).toContainEqual([9, 11, 17, 11]);
    expect(squaresOf(drawing)).toContain('13,10');
    expect(squaresOf(drawing)).not.toContain('13,11');
    expect([drawing.caves.length, drawing.rounds.length, drawing.stairs.length, drawing.features.length]).toEqual([1, 1, 1, 2]);
    expect(drawing.ends).toEqual([]);
  });

  // Purpose: the steps of an open way beside a secret door show nothing of what is behind it, walked past or shown whole.
  it('a corridor behind a secret door that steps stand beside', () => {
    const path = [...CORRIDOR.slice(0, 10), [13, 11], [13, 12]] as Square[];
    for (const known of [walked(steppedRound, path), whole(steppedRound)]) {
      expect(squaresOf(forPlayers(steppedRound, known))).toContain('13,12');
      expect(squaresOf(forPlayers(steppedRound, known))).not.toContain('13,13');
    }
  });

  // Purpose: on a map file's grid, in a pack that lists rooms only, a hidden way's square in a corridor leaves the floor
  // whole for players and no steps on it; the GM sees the steps.
  it('the square of a hidden way in a corridor of a map file', () => {
    const map = readLevelMap({ vtt: { columns: 12, rows: 3, rooms: [{ key: '1', squares: [[0, 0, 3, 3]] }] } })!;
    const box = (x0: number, y0: number, x1: number, y1: number) => ({ line: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]] as [number, number][] });
    const grid = { width: 12, height: 3, walls: [{ line: [[3, 1], [11, 1], [11, 2], [3, 2]] as [number, number][] }, { line: [[3, 0], [3, 1]] as [number, number][] }, { line: [[3, 2], [3, 3]] as [number, number][] }, box(0, 0, 12, 3)], doors: [] };
    const players = { kind: 'players' as const, known: [0, 1, 2].flatMap((y) => row(y, 0, 11)), unfound: new Set<number>() };
    const level = { grid, map, ways: [{ x: 6, y: 1, hidden: true }] };
    expect(levelDrawing(level, players)).toEqual(levelDrawing({ ...level, ways: [] }, players));
    expect(levelDrawing(level, players).floor).toContainEqual([0, 1, 11]);
    expect(levelDrawing(level, { kind: 'gm' }).stairs).toHaveLength(1);
  });

  // Purpose: in a map file whose walls stand off the grid's lines, the walls of a hidden room start inside squares that
  // players know, behind the wall: they are not in the players' drawing. The wall itself is.
  it('a room behind a wall of a map file that stands inside a square', () => {
    const map = readLevelMap({ vtt: { columns: 8, rows: 8, rooms: [{ key: '1', squares: [[1, 1, 7, 4]] }] } })!;
    const line = (...points: [number, number][]) => ({ line: points });
    const outer = [line([1, 3.8], [1, 1], [7, 1], [7, 3.8])];
    const known = [1, 2, 3].flatMap((y) => row(y, 1, 6));
    const plain = levelDrawing({ grid: { width: 8, height: 8, walls: [...outer, line([1, 3.8], [7, 3.8])], doors: [] }, map, ways: [] }, { kind: 'players', known, unfound: new Set() });
    const secret = { width: 8, height: 8, walls: [...outer, line([1, 3.8], [3, 3.8]), line([4, 3.8], [7, 3.8]), line([2.4, 3.8], [2.4, 7], [5, 7], [5, 3.8])], doors: [line([3, 3.8], [4, 3.8])] };
    expect(levelDrawing({ grid: secret, map, ways: [] }, { kind: 'players', known, unfound: new Set([0]) })).toEqual(plain);
    expect(plain.walls).toContainEqual([1, 3.8, 7, 3.8]);
  });

  // Purpose: a secret door in a slanted wall of a map file, whose wall is cut in two around it, gives the drawing of the
  // file with one whole wall: no joint shows where the door is.
  it('a secret door in a slanted wall of a map file', () => {
    const map = readLevelMap({ vtt: { columns: 6, rows: 4, rooms: [{ key: '1', squares: [[0, 0, 2, 2]] }] } })!;
    const at = (t: number): [number, number] => [t, t * 0.7];
    const file = (walls: { line: [number, number][] }[], doors: { line: [number, number][] }[]): DrawnLevel => ({ grid: { width: 6, height: 4, walls, doors }, map, ways: [] });
    const known = [0, 1, 2, 3].flatMap((y) => row(y, 0, 5));
    const secret = levelDrawing(file([{ line: [at(0), at(2.3)] }, { line: [at(3.1), at(5.7)] }], [{ line: [at(2.3), at(3.1)] }]), { kind: 'players', known, unfound: new Set([0]) });
    expect(secret).toEqual(levelDrawing(file([{ line: [at(0), at(5.7)] }], []), { kind: 'players', known, unfound: new Set() }));
    expect(secret.walls).toContainEqual([0, 0, 5.7, 3.99]);
  });

  // Purpose: the same where the file's numbers are rounded, so that the door is not on the wall's line to the last digit:
  // still one wall, end to end.
  it.each([
    ['six decimals', (n: number) => Number(n.toFixed(6))],
    ['four decimals', (n: number) => Number(n.toFixed(4))],
    ['32 bits', Math.fround],
  ])('a secret door in a slanted wall with numbers of %s', (_, round) => {
    const map = readLevelMap({ vtt: { columns: 8, rows: 6, rooms: [{ key: '1', squares: [[0, 0, 8, 6]] }] } })!;
    const at = (t: number): [number, number] => [round(0.6993 + t * 5.6839), round(0.3598 + t * 4.4646)];
    const known = [0, 1, 2, 3, 4, 5].flatMap((y) => row(y, 0, 7));
    for (let from = 0.05; from < 0.8; from += 0.0417) {
      const walls = [{ line: [at(0), at(from)] }, { line: [at(from + 0.131), at(1)] }];
      const drawing = levelDrawing({ grid: { width: 8, height: 6, walls, doors: [{ line: [at(from), at(from + 0.131)] }] }, map, ways: [] }, { kind: 'players', known, unfound: new Set([0]) });
      expect(drawing.walls.filter(([x0, y0, x1, y1]) => x0 !== x1 && y0 !== y1)).toEqual([[0.7, 0.36, 6.38, 4.82]]);
    }
  });

  // Purpose: a hidden wall that leaves the known wall at a small angle shows no sliver of its first hundredths; and a
  // wall cut around a secret door, one end a hair off its line, is listed from the same end as the whole wall.
  it.each([
    ['a hidden wall at a small angle', 5.7, [[5.7, 3.97], [5.85, 4.57], [5.85, 6.87], [5.7, 6.17]]],
    ['an end a hair off the line', 5.6996, [[5.7, 3.97], [7, 3.97], [7, 6.17], [5.7, 6.17]]],
  ])('a secret door in a straight wall of a map file, with %s', (_, end, room) => {
    const map = readLevelMap({ vtt: { columns: 8, rows: 9, rooms: [{ key: '1', squares: [[2, 2, 6, 8]] }] } })!;
    const known = [2, 3, 4, 5, 6, 7].flatMap((y) => row(y, 2, 5));
    const around = { line: [[5.7, 2.4], [2.3, 2.4], [2.3, 7.8], [5.7, 7.8]] as [number, number][] };
    const wall = (...line: [number, number][]) => ({ line });
    const grid = { width: 8, height: 9, walls: [around, wall([5.7, 2.4], [5.7, 4.97]), wall([5.7, 5.77], [end, 7.8]), { line: room as [number, number][] }], doors: [wall([5.7, 4.97], [5.7, 5.77])] };
    const plain = { width: 8, height: 9, walls: [around, wall([5.7, 2.4], [5.7, 7.8])], doors: [] };
    const drawing = levelDrawing({ grid, map, ways: [] }, { kind: 'players', known, unfound: new Set([0]) });
    expect(drawing).toEqual(levelDrawing({ grid: plain, map, ways: [] }, { kind: 'players', known, unfound: new Set() }));
    expect(drawing.walls).toContainEqual([5.7, 2.4, 5.7, 7.8]);
  });
});

describe('a secret door once it is found', () => {
  // Purpose: the wall opens where the door is and nothing else changes; no dots stand at it, because a door is drawn
  // there; the room comes in when players know its squares.
  it('leaves a gap for the door, then shows the room', () => {
    const known = walked(SECRET, CORRIDOR);
    const before = forPlayers(SECRET, known);
    const found = forPlayers(SECRET, known, true);
    expect(wallsOf(before)).toContain('13.5,11');
    expect([...wallsOf(before)].filter((edge) => !wallsOf(found).has(edge))).toEqual(['13.5,11']);
    expect({ ...found, walls: [] }).toEqual({ ...before, walls: [] });
    expect(squaresOf(forPlayers(SECRET, [...known, [13, 11]], true))).toContain('13,11');
  });

  // Purpose: a room the GM reveals by hand while its door is not found shows with the wall whole between.
  it('keeps the wall while the room beyond is known and the door is not', () => {
    const drawing = forPlayers(SECRET, [...walked(SECRET, CORRIDOR), [13, 11]]);
    expect(squaresOf(drawing)).toContain('13,11');
    expect(wallsOf(drawing)).toContain('13.5,11');
  });
});

describe('what players know in part', () => {
  // Purpose: with no light the party knows the squares it stood on: dots stand where open floor goes on, on the side it
  // goes on to, and none at the door to the room it has not entered.
  it('puts open ends where the floor goes on, and none at a door', () => {
    const drawing = forPlayers(PLAIN, row(10, 6, 8));
    expect(drawing.floor).toEqual([[6, 10, 3]]);
    expect(drawing.ends).toEqual([{ x: 9, y: 10.5, to: 'east' }, { x: 8.5, y: 11, to: 'south' }]);
    expect(drawing.walls).toEqual([[6, 10, 9, 10], [6, 11, 8, 11]]);
  });

  // Purpose: an opening is open floor, so dots stand at it while the cave beyond is not known.
  it('puts an open end at an opening', () => {
    expect(forPlayers(PLAIN, row(10, 15, 16)).ends).toEqual([{ x: 15, y: 10.5, to: 'west' }, { x: 17, y: 10.5, to: 'east' }]);
  });

  // Purpose: a new room adds its own floor and walls and moves none: all of the first drawing is still there but the
  // wall or the open end on the edge between the two.
  it('changes nothing of the first room when a second comes in', () => {
    const known = walked(PLAIN, row(10, 4, 13), null);
    const [first, second] = [forPlayers(PLAIN, known), forPlayers(PLAIN, [...known, ...row(10, 14, 16), ...walked(PLAIN, [[17, 10]], null)])];
    expect([...squaresOf(first)].filter((square) => !squaresOf(second).has(square))).toEqual([]);
    expect([...wallsOf(first)].filter((edge) => !wallsOf(second).has(edge))).toEqual([]);
    expect(first.ends.filter((end) => !second.ends.some((e) => e.x === end.x && e.y === end.y))).toEqual([{ x: 14, y: 10.5, to: 'east' }]);
    expect([...wallsOf(second)].filter((edge) => !wallsOf(first).has(edge)).every((edge) => Number(edge.split(',')[0]) > 14)).toBe(true);
  });

  // Purpose: a cave known in part gives its known squares only; a round room, a feature and steps wait until all of
  // their squares are known, so that none tells how far the unknown part reaches.
  it('shows shapes, features and steps only as far as they are known', () => {
    const part = forPlayers(PLAIN, [[17, 10], [18, 10], [19, 10], [7, 12], [8, 12], [1, 12], [1, 13]]);
    expect(part.caves).toEqual([[[17, 10, 3]]]);
    expect([part.rounds, part.features, part.stairs]).toEqual([[], [], []]);
    const more = forPlayers(PLAIN, [[19, 9], [20, 9], [19, 10], [20, 10], [9, 14], [1, 13], [1, 14]]);
    expect(more.features).toEqual([{ kind: 'pillar', at: { x: 20, y: 10 } }, { kind: 'well', at: { x: 9.5, y: 14.5 } }]);
    expect(more.stairs).toEqual([{ squares: { x0: 1, y0: 13, x1: 2, y1: 15 }, down: 'south' }]);
    expect(forPlayers(PLAIN, walked(PLAIN, [[8, 12]], null)).rounds).toEqual([{ x0: 7, y0: 12, x1: 11, y1: 16 }]);
  });

  // Purpose: squares that are no floor (rock, off the grid) never show, whatever list comes in; with none, all is empty.
  it('draws no floor where the level has none', () => {
    const empty = { floor: [], walls: [], caves: [], rounds: [], ends: [], stairs: [], features: [] };
    expect(forPlayers(PLAIN, [[0, 0], [14, 9], [-1, 10], [24, 10], [3, 99]])).toEqual(empty);
    expect(forPlayers(PLAIN, [])).toEqual(empty);
  });
});

describe('a map file’s wall inside a square', () => {
  // Purpose: a wall that runs through the middles of squares, corner to corner or straight, is in the players' drawing,
  // whole: the squares beside it look onto it, though its own middles lie on it.
  it.each([
    ['corner to corner', [[5, 1], [1, 5]], [1, 5, 5, 1]],
    ['through the middle of a row', [[1, 3.5], [5, 3.5]], [1, 3.5, 5, 3.5]],
    ['in two pieces that meet at a middle', [[1, 3.5], [2.5, 3.5], [5, 3.5]], [1, 3.5, 5, 3.5]],
  ])('shows when it runs %s', (_, line, drawn) => {
    const map = readLevelMap({ vtt: { columns: 6, rows: 6, rooms: [{ key: '1', squares: [[1, 1, 5, 5]] }] } })!;
    const known = [1, 2, 3, 4].flatMap((y) => row(y, 1, 4));
    const grid = { width: 6, height: 6, walls: [{ line: line as [number, number][] }], doors: [] };
    expect(levelDrawing({ grid, map, ways: [] }, { kind: 'players', known, unfound: new Set() }).walls).toContainEqual(drawn);
  });
});

describe('the floor', () => {
  // Purpose: a corridor that only its own way in reaches is floor, for the GM and for a party that walks it.
  it('holds a corridor that no room leads to', () => {
    const pack = withVtt(PLAIN, { corridors: [...PLAIN.vtt.corridors, [10, 2, 14, 3]] }, { ways: [...PLAIN.ways, { x: 10, y: 2, hidden: false }] });
    expect(forGm(pack).floor).toContainEqual([10, 2, 4]);
    expect(forPlayers(pack, walked(pack, row(2, 10, 13))).floor).toEqual([[10, 2, 4]]);
  });

  // Purpose: a room written far past the grid, a slip of the keys, is drawn up to the grid's edge.
  it('ends at the grid’s edge', () => {
    const pack = withVtt(PLAIN, { rooms: [{ key: '1', squares: [[1, 8, 6, 13000]] }, PLAIN.vtt.rooms[1]!, { key: '3', squares: [[7, 12, 11, 90000]], shape: 'round' }] });
    expect(forGm(pack).floor.at(-1)).toEqual([7, 15, 4]);
    expect(forGm(pack).rounds).toEqual([]);
    // So large that listing its squares would run out of memory.
    const huge = withVtt(PLAIN, { rooms: [{ key: '1', squares: [[1, 1, 90000, 90000]] }], corridors: [], doors: [], stairs: [], features: [] }, { ways: [] });
    expect(forGm(huge).floor).toHaveLength(15);
  });
});

describe('the GM’s drawing', () => {
  // Purpose: the GM has all of it: the hidden room, with a gap for its door; the pit; the hidden way's steps; no dots.
  it('holds the hidden parts', () => {
    const pack = withVtt(SECRET, { features: [{ kind: 'pit', squares: [18, 9.5, 20, 11] }] }, { ways: [...PLAIN.ways, { x: 10, y: 9, hidden: true }] });
    const drawing = forGm(pack);
    expect(squaresOf(drawing)).toContain('13,11');
    expect(wallsOf(drawing)).not.toContain('13.5,11');
    expect(drawing.features).toEqual([{ kind: 'pit', squares: { x0: 18, y0: 9.5, x1: 20, y1: 11 } }]);
    expect(drawing.stairs).toEqual([{ squares: { x0: 1, y0: 13, x1: 2, y1: 15 }, down: 'south' }, { squares: { x0: 10, y0: 9, x1: 11, y1: 10 }, down: null }]);
    expect(drawing.ends).toEqual([]);
  });
});
