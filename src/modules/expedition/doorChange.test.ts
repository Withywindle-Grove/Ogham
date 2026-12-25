// A tap on a door of the GM's map, worked out before it is sent (doorChange.ts, and doorHere of doorsStanding.ts; SB21;
// #1793). Every place is invented ("The Gull Tower"). In plain words:
//   * a door is named in the log by the rooms beside it, never by a number;
//   * a Reveal shows the door's own hidden ways not shown yet, never one that only may be its own, and what still keeps
//     the door from players after it is known;
//   * the room a found door leads to is the one nobody has set foot in;
//   * a group has in sight the doors its light reaches as they stand after the change, each group by its own light, and
//     only on the level it stands on;
//   * a door that players may not know of lets no light through, whatever its state;
//   * a door goes by its way of the pack, else by its number, with the state under a block and the pack's lock.
import { describe, expect, it } from 'vitest';
import type { BigMapLevel, GridMoveRow } from './bigMap.ts';
import { doorName, roomBeyond, roomsBeside, sightsAfter, staysHidden, waysToShow } from './doorChange.ts';
import { doorHere, type DoorsKept } from './doorsStanding.ts';
import type { DoorTie } from './doorTies.ts';
import type { GridDoor, GridWall } from './dungeonMaps.ts';
import { KEPT_SOURCES } from './levelPictures.ts';

/** Three rooms of 3 by 1 squares in a row: a door between each two, on column lines 3 and 6. */
const door = (x: number): GridDoor => ({ line: [[x, 0], [x, 1]], squares: [[x - 1, 0], [x, 0]], closed: true });
const room = (key: string, x: number) => ({ key, squares: [{ x0: x, y0: 0, x1: x + 3, y1: 1 }], entryId: key });
const level = (more: Partial<BigMapLevel> = {}): BigMapLevel => ({
  entryId: 'ground', name: 'Ground floor', placeId: 'p',
  grid: { id: 'g', placeId: 'p', assetId: 'a', width: 9, height: 1, feet: 10, pixels: 50, walls: [] as GridWall[], doors: [door(3), door(6)], viewAssetId: null },
  rooms: [room('1', 0), room('2', 3), room('3', 6)], ties: [], unfound: new Set(), walled: new Set(), pictures: KEPT_SOURCES, ...more,
});
const kept = (more: Partial<DoorsKept> = {}): DoorsKept => ({ ways: new Map(), plain: new Map(), letThrough: new Set(), under: new Map(), ...more });
const stands = (group: number, x: number, grid = 'g'): GridMoveRow => ({ id: `m${group}`, group_number: group, grid_id: grid, kind: 'place', at: [x, 0], feet: 0, clock_seconds: 0, explored: [[x, 0]], undone: false });
const dungeon = { packDoors: new Map(), shownWays: new Set<string>() };

describe('what a door is called', () => {
  // Purpose: the log names the door in the GM's own words for the rooms, in the key's order, with no map number.
  it('goes by the rooms beside it', () => {
    expect(roomsBeside(level(), 1)).toEqual(['2', '3']);
    expect(roomsBeside(level({ rooms: [room('1', 0)] }), 0)).toEqual(['1']);
    expect(doorName(['Gate hall', 'Long store'], 'Ground floor')).toBe('the door between Gate hall and Long store');
    expect(doorName(['Gate hall'], 'Ground floor')).toBe('the door of Gate hall');
    expect(doorName([], 'Ground floor')).toBe('a door of Ground floor');
  });

  // Purpose: "showed players the way to …" names the room that is new to them, not the one they stand in, whichever of
  // the two has the lower number.
  it('leads to the room nobody has set foot in', () => {
    expect(roomBeyond(level(), 0, [[1, 0]])).toBe('2');
    expect(roomBeyond(level(), 0, [[4, 0]])).toBe('1');
    expect(roomBeyond(level(), 0, [[1, 0], [4, 0]])).toBe('2');
    expect(roomBeyond(level({ rooms: [] }), 0, [])).toBeNull();
  });
});

describe('what Reveal shows', () => {
  // Purpose: only what the pack says is this door's own, and only what is still hidden: one that only may be behind it
  // is another door's, and to show it here would give that one away.
  it('is the door’s own hidden ways that are not shown', () => {
    const tie = (route: string, more: Partial<DoorTie> = {}): DoorTie => ({ door: 0, route, hidden: true, ...more });
    const ties = [tie('cell'), tie('shown'), tie('maybe', { guess: true }), tie('plain', { hidden: false }), tie('other', { door: 1 })];
    expect(waysToShow({ ties }, 0, new Set(['shown']))).toEqual(['cell']);
    expect(waysToShow({ ties: [tie('maybe', { guess: true })] }, 0, new Set())).toEqual([]);
  });

  // Purpose: a Reveal that leaves players without the door must say what still holds it, and never blame the adventure
  // for a way it does name. The four answers, each where the next rule would give another.
  it('says what still keeps the door from players', () => {
    const tie = (route: string, more: Partial<DoorTie> = {}): DoorTie => ({ door: 0, route, hidden: true, ...more });
    const secret = level().grid!;
    secret.doors = [{ ...door(3), secret: true }, door(6)];
    const maybe = [tie('maybe', { guess: true }), tie('perhaps', { guess: true })];
    // Its own way is shown, and two others that may be this door are not: one of them, then neither.
    expect(staysHidden(level({ ties: [tie('cell'), ...maybe] }), 0, new Set(['cell']))).toEqual({ why: 'held', ways: ['maybe', 'perhaps'] });
    expect(staysHidden(level({ ties: maybe }), 0, new Set(['maybe']))).toEqual({ why: 'held', ways: ['perhaps'] });
    expect(staysHidden(level({ grid: secret, ties: [tie('cell'), ...maybe] }), 0, new Set(['cell', 'maybe', 'perhaps']))).toBeNull();
    // Secret in the map's file alone: the pack has its way as an open one, or has none for it.
    expect(staysHidden(level({ grid: secret, ties: [tie('hall', { hidden: false })] }), 0, new Set())).toEqual({ why: 'open way' });
    expect(staysHidden(level({ grid: secret, ties: [tie('other', { door: 1 })] }), 0, new Set())).toEqual({ why: 'no way' });
    // Ways that only may be its own never find it, shown or not: the GM is not sent to show one for nothing.
    for (const shown of [[], ['maybe', 'perhaps']]) expect(staysHidden(level({ grid: secret, ties: maybe }), 0, new Set(shown))).toEqual({ why: 'no way' });
    expect(staysHidden(level({ grid: secret }), 1, new Set())).toBeNull();
  });
});

describe('what each group has in sight after the change', () => {
  const radii = new Map([[1, ['90 ft']], [2, ['90 ft']]]);

  // Purpose: opening the first door lets the light on to the second, shutting it hides the second again: players see the
  // second door change only while they look at it.
  it('goes by the doors as they stand after it', () => {
    const at = (after: { stands: boolean }, doors = kept()) => sightsAfter({ dungeon, level: level(), kept: doors, moves: [stands(1, 1)], radii, door: 0, ...after });
    expect(at({ stands: false })).toEqual([{ group: 1, grid: 'g', doors: [0] }]);
    expect(at({ stands: true }, kept({ plain: new Map([['g:0', 'locked']]) }))).toEqual([{ group: 1, grid: 'g', doors: [0, 1] }]);
  });

  // Purpose: a split party's groups each see for themselves, one without a light only the room it stands in, and one on
  // another level nothing here.
  it('is each group’s own, on the level it stands on', () => {
    const moves = [stands(1, 1), stands(2, 7), stands(3, 1), stands(4, 1, 'cellar')];
    expect(sightsAfter({ dungeon, level: level(), kept: kept({ plain: new Map([['g:1', 'stuck']]) }), moves, radii, door: 0, stands: true })).toEqual([
      { group: 1, grid: 'g', doors: [0, 1] },
      { group: 2, grid: 'g', doors: [1] },
      { group: 3, grid: 'g', doors: [0] },
    ]);
    expect(sightsAfter({ dungeon, level: level({ grid: null }), kept: kept(), moves, radii, door: 0, stands: false })).toEqual([]);
  });

  // Purpose: a hidden door is wall to the light until its way is shown, and is seen through once it is (it is then open).
  it('passes a found door, and none that players may not know of', () => {
    const hidden = level({ ties: [{ door: 0, route: 'cell', hidden: true }], unfound: new Set([0]), walled: new Set([0]) });
    const at = (after: { stands?: boolean; reveals?: string[] }) => sightsAfter({ dungeon, level: hidden, kept: kept(), moves: [stands(1, 1)], radii, door: 0, ...after })[0]!.doors;
    expect(at({ stands: true })).toEqual([0]);
    expect(at({ reveals: ['cell'] })).toEqual([0, 1]);
  });
});

describe('a door as it stands', () => {
  // Purpose: the pop-up reads one door whole: whose state it has, what is under its block, and the pack's lock and key.
  it('goes by its way of the pack, else by its number', () => {
    const ties: DoorTie[] = [{ door: 0, route: 'store', hidden: false }, { door: 1, route: 'cell', hidden: true, guess: true }];
    const packDoors = new Map([['store', { locked: { keyItemId: 'brass-key', note: '' } }]]);
    const recorded = kept({ ways: new Map([['store', 'blocked']]), plain: new Map([['g:1', 'blocked']]), under: new Map([['store', 'locked'], ['g:1', 'stuck']]) });
    expect(doorHere(level({ ties }), packDoors, recorded, 0)).toEqual({ way: 'store', state: 'blocked', under: 'locked', secret: false, hasLock: true, keyId: 'brass-key' });
    // The way that only may be behind the second door gives it no state and no lock.
    expect(doorHere(level({ ties }), packDoors, recorded, 1)).toEqual({ way: null, state: 'blocked', under: 'stuck', secret: false, hasLock: false, keyId: null });
    expect(doorHere(level({ ties, walled: new Set([1]) }), packDoors, kept(), 1)).toMatchObject({ state: 'open', secret: true });
  });
});
