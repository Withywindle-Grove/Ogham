// Which door of a level is which way of the pack, and which doors players may not know of (SB21; #1791, #1802), on invented
// levels of "The Gull Tower". In plain words:
//   * a way's door is the nearest within half a square of its point;
//   * a hidden way that misses every door hides each door touching its square, a plain one ties none;
//   * a hidden door or secret way with no point hides each door that no plain way names;
//   * a hidden way from a place the pack doesn't have counts on every level;
//   * a door stays unfound until every hidden way tied to it is shown; a door the file marks secret, until one of its own
//     is.
import { describe, expect, it } from 'vitest';
import type { GridDoor } from './dungeonMaps.ts';
import { doorMiddle, doorTies, hiddenWays, unfoundDoors } from './doorTies.ts';
import type { LevelPlace } from './levelFile.ts';

/** A door on the grid line left of column `x`, on row 0, between the squares on its two sides. */
const door = (x: number, secret = false): GridDoor => ({ line: [[x, 0], [x, 1]], squares: [[x - 1, 0], [x, 0]], closed: true, ...(secret ? { secret: true } : {}) });
const PLACES = new Map<string, LevelPlace>(
  (
    [
      ['gt', null, false],
      ['gt-ground', 'gt', true],
      ['gt-store', 'gt-ground', false],
      ['gt-cellar', 'gt', true],
      ['gt-cistern', 'gt-cellar', false],
      ['gt-adrift', 'gt-gone', false],
    ] as const
  ).map(([id, parentId, vtt]) => [id, { id, parentId, vtt }]),
);
const way = (id: string, data: Record<string, unknown>) => ({ packEntryId: id, data: { type: 'door', from: 'gt-store', ...data } });
const at = (x: number, y = 0.5) => ({ door: { x, y } });
const ground = (doors: GridDoor[], ...routes: ReturnType<typeof way>[]) => doorTies(doors, 'gt-ground', PLACES, routes);

describe('which door is which way', () => {
  it('ties a way to the nearest door within half a square, the first when two are as near', () => {
    // Purpose: the point lies in a square that touches both doors, and only the nearer is tied; past half a square a
    // plain way ties none.
    const doors = [door(2), door(3)];
    expect(doorMiddle(doors[0]!)).toEqual({ x: 2, y: 0.5 });
    expect(ground(doors, way('a', { ...at(2.4), hidden: true }))).toEqual([{ door: 0, route: 'a', hidden: true }]);
    expect(ground(doors, way('a', at(2.6)))).toEqual([{ door: 1, route: 'a', hidden: false }]);
    expect(ground(doors, way('a', at(2.5)))).toEqual([{ door: 0, route: 'a', hidden: false }]);
    expect(ground(doors, way('a', at(2.5, 0.9)))).toEqual([]);
  });

  it('ties a hidden way that misses every door to each door touching its square', () => {
    // Purpose (hard rule 5): a badly placed point must not leave its door open to players; on a grid line the squares
    // on both sides count.
    expect(ground([door(2), door(3)], way('a', { ...at(1.5, 0.95), hidden: true }))).toEqual([{ door: 0, route: 'a', hidden: true }]);
    expect(ground([door(2), door(4), door(6)], way('a', { ...at(3), type: 'secret' })).map((t) => t.door)).toEqual([0, 1]);
  });

  it('ties a hidden door with no point to every door that no plain way names', () => {
    // Purpose: the app can't tell which door is its own; a door a plain way names isn't, whichever way comes first. A
    // hidden path or stair is no door, and hides none.
    const doors = [door(2), door(4), door(6)];
    const named = way('plain', at(4));
    for (const type of ['secret', 'door']) {
      const lostDoor = way('a', { type, hidden: true });
      expect(ground(doors, named, lostDoor).filter((t) => t.hidden).map((t) => t.door)).toEqual([0, 2]);
      expect(ground(doors, lostDoor, named).filter((t) => t.hidden).map((t) => t.door)).toEqual([0, 2]);
    }
    expect(ground(doors, way('a', { type: 'stairs', hidden: true }))).toEqual([]);
    // Another hidden way names a door: it may be this way's too.
    expect(ground(doors, way('b', { ...at(4), hidden: true }), way('a', { type: 'secret' })).map((t) => [t.door, t.route])).toEqual([[0, 'a'], [1, 'b'], [1, 'a'], [2, 'a']]);
  });

  it('reads the ways of its own level, and a hidden way from a place the pack doesn’t have on every level', () => {
    // Purpose: a way starts on one level only; one that starts nowhere the app knows may be on any, so it is hidden on
    // each, also when it is a place over its own that is missing, or it names none. A plain one ties nothing.
    const doors = [door(2)];
    const on = (level: string, from: unknown, hidden: boolean) => doorTies(doors, level, PLACES, [way('a', { ...at(2), from, hidden })]).length;
    expect([on('gt-ground', 'gt-store', false), on('gt-cellar', 'gt-store', false), on('gt-cellar', 'gt-store', true)]).toEqual([1, 0, 0]);
    for (const from of ['nowhere', 'gt-adrift', null]) {
      expect([on('gt-ground', from, true), on('gt-cellar', from, true)]).toEqual([1, 1]);
      expect([on('gt-ground', from, false), on('gt-cellar', from, false)]).toEqual([0, 0]);
    }
  });
});

describe('which doors players may not know of', () => {
  it('keeps a door unfound until every hidden way tied to it is shown', () => {
    // Purpose (hard rule 5): two hidden ways through one door: showing one is not enough; a plain way through it too
    // does not open it.
    const doors = [door(2), door(4)];
    const ties = ground(doors, way('a', { ...at(2), hidden: true }), way('b', { ...at(2), type: 'secret' }), way('plain', at(2)), way('c', at(4)));
    const left = (...shown: string[]) => [...unfoundDoors(doors, ties, new Set(shown))];
    expect([left(), left('a'), left('b'), left('a', 'b')]).toEqual([[0], [0], [0], []]);
  });

  it('keeps a door the file marks secret unfound until a hidden way of its own is shown', () => {
    // Purpose: with no way of its own, or a plain one alone, nothing can find it; with a hidden one shown it is found.
    const doors = [door(2, true)];
    expect([...unfoundDoors(doors, [], new Set())]).toEqual([0]);
    expect([...unfoundDoors(doors, ground(doors, way('plain', at(2))), new Set(['plain']))]).toEqual([0]);
    expect([...unfoundDoors(doors, ground(doors, way('a', { ...at(2), hidden: true })), new Set(['a']))]).toEqual([]);
  });
});

it('sends every hidden way of the pack with its point as written, and no plain one', () => {
  // Purpose: the database tells from this list whether the ties are still those of the pack it holds.
  const routes = [way('a', { ...at(2), hidden: true }), way('b', { type: 'secret' }), way('plain', at(4)), way('odd', { door: 'left', hidden: true })];
  expect(hiddenWays(routes)).toEqual({ a: { x: 2, y: 0.5 }, b: null, odd: 'left' });
});
