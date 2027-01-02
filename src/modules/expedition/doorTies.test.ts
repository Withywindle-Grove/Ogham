// Which door of a level is which way of the pack, and which doors players may not know of (SB21; #1791, #1802), on invented
// levels of "The Gull Tower". In plain words:
//   * a way's door is the nearest within half a square of its point;
//   * a hidden way that misses every door hides each door touching its square, and finds none marked secret; a plain one
//     ties none;
//   * a hidden door or secret way with no point hides each door that no other way names, and finds none marked secret;
//   * a hidden way counts on the level it ends on too; its point is read there only when it starts on no level (#1961);
//   * a hidden way from a place the pack doesn't have counts on every level;
//   * a door stays unfound until every hidden way tied to it is shown; a door the file marks secret, until one of its own
//     is;
//   * the GM's own marker is stopped by the doors known to be secret alone, not by those the app can't tell (#1961).
import { describe, expect, it } from 'vitest';
import type { GridDoor } from './dungeonMaps.ts';
import { doorMiddle, doorTies, hiddenWays, unfoundDoors, walledDoors } from './doorTies.ts';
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

  it('only guesses at a door marked secret that such a way comes near, and leaves it to a way that names it', () => {
    // Purpose (hard rule 5; final review of the Scene): a point that misses says nothing of a secret door beside it. The
    // plain door on the other side is tied as before. The order of the ways changes nothing.
    const doors = [door(2), door(4, true)];
    const near = way('a', { ...at(3), hidden: true });
    const own = way('b', { ...at(4), hidden: true });
    expect(ground(doors, near)).toEqual([{ door: 0, route: 'a', hidden: true }, { door: 1, route: 'a', hidden: true, guess: true }]);
    for (const ways of [[near, own], [own, near]])
      expect(ground(doors, ...ways)).toEqual([{ door: 0, route: 'a', hidden: true }, { door: 1, route: 'b', hidden: true }]);
  });

  it('ties the secret doors round a hidden stair’s own steps to it, so that showing the stair finds them', () => {
    // Purpose (#1864): on a level that the app draws, a hidden stair stands behind secret doors, and its door point is on
    // the other level or nowhere. With a guess alone, nobody would ever find those doors.
    const doors = [door(2), door(4, true), door(7, true)];
    const steps = [{ route: 'down', squares: { x0: 4, y0: 0, x1: 5, y1: 1 } }];
    const drawn = (...routes: ReturnType<typeof way>[]) => doorTies(doors, 'gt-ground', PLACES, routes, steps);
    for (const more of [{}, { door: { x: 30, y: 0.5 } }]) {
      // From the cellar up to here: a point, where it has one, is written on the cellar.
      const ties = drawn(way('down', { type: 'stairs', hidden: true, from: 'gt-cistern', to: 'gt-store', ...more }));
      expect(ties).toEqual([{ door: 1, route: 'down', hidden: true }]);
      expect([...unfoundDoors(doors, ties, new Set())]).toEqual([1, 2]);
      expect([...unfoundDoors(doors, ties, new Set(['down']))]).toEqual([2]);
    }
    // A door that another way names by its point is that way's.
    const other = drawn(way('down', { type: 'stairs', hidden: true }), way('b', { ...at(4), hidden: true }));
    expect(other).toEqual([{ door: 1, route: 'b', hidden: true }]);
    // A hidden way that the app can't place guesses at the other doors only, whichever comes first.
    const lostDoor = way('a', { type: 'secret' });
    const down = way('down', { type: 'stairs', hidden: true });
    for (const ways of [[lostDoor, down], [down, lostDoor]]) expect(drawn(...ways).map((t) => [t.door, t.route, !!t.guess])).toEqual([[0, 'a', true], [1, 'down', false], [2, 'a', true]]);
    // A point here that misses every door takes nothing from the steps.
    expect(drawn(way('down', { ...at(5.9), type: 'stairs', hidden: true })).filter((t) => !t.guess)).toEqual([{ door: 1, route: 'down', hidden: true }]);
    // A way the pack does not hide has no secret doors of its own.
    expect(drawn(way('down', { type: 'stairs' }))).toEqual([]);
  });

  it('ties a hidden door with no point to every door that no other way names by its point', () => {
    // Purpose: the app can't tell which door is its own; a door another way names isn't, whichever way comes first. A
    // hidden path or stair is no door, and hides none.
    const doors = [door(2), door(4), door(6)];
    const named = way('plain', at(4));
    for (const type of ['secret', 'door']) {
      const lostDoor = way('a', { type, hidden: true });
      expect(ground(doors, named, lostDoor).filter((t) => t.hidden).map((t) => t.door)).toEqual([0, 2]);
      expect(ground(doors, lostDoor, named).filter((t) => t.hidden).map((t) => t.door)).toEqual([0, 2]);
    }
    expect(ground(doors, way('a', { type: 'stairs', hidden: true }))).toEqual([]);
    // The type in words of its own is the same type (#1955).
    for (const type of [' Secret ', 'DOOR']) expect(ground(doors, way('a', { type, hidden: true })).map((t) => t.door), type).toEqual([0, 1, 2]);
    // A door another hidden way names is that way's, so it isn't this one's.
    expect(ground(doors, way('b', { ...at(4), hidden: true }), way('a', { type: 'secret' })).map((t) => [t.door, t.route])).toEqual([[0, 'a'], [1, 'b'], [2, 'a']]);
    // One a point only comes near may still be this way's.
    expect(ground([door(2), door(4)], way('b', { ...at(3), hidden: true }), way('a', { type: 'secret' })).map((t) => [t.door, t.route])).toEqual([[0, 'b'], [0, 'a'], [1, 'b'], [1, 'a']]);
  });

  it('ties a hidden way that only ends on the level, by its point when it starts on no level', () => {
    // Purpose (hard rule 5; #1961, A2): a hidden way from the moor into the store has its door here, as one from the
    // store out has. Its point can only be on this level.
    const doors = [door(2), door(4)];
    const inward = { from: 'gt', to: 'gt-store', hidden: true };
    expect(ground(doors, way('a', { ...inward, ...at(4) }))).toEqual([{ door: 1, route: 'a', hidden: true }]);
    expect(ground(doors, way('a', inward)).map((t) => t.door)).toEqual([0, 1]);
    expect(ground(doors, way('a', { ...inward, ...at(4), to: 'gt-cistern' }))).toEqual([]);
  });

  it('hides each door that no plain way names for a hidden way from another level, whose point is on that one', () => {
    // Purpose (hard rule 5; #1961, A2): the pack writes a door's point on the level the way starts on (07 §3), so the
    // same numbers here would name a wrong door and leave the right one open to players. The level it starts on reads it.
    const doors = [door(2), door(4), door(6)];
    const up = way('a', { ...at(2), from: 'gt-cistern', to: 'gt-store', type: 'secret' });
    expect(ground(doors, up, way('plain', at(4))).filter((t) => t.hidden).map((t) => t.door)).toEqual([0, 2]);
    expect(doorTies(doors, 'gt-cellar', PLACES, [up])).toEqual([{ door: 0, route: 'a', hidden: true }]);
  });

  it('counts a hidden stair behind a secret door as a door-way on the level it ends on, and one with no door as none', () => {
    // Purpose (hard rule 5; #1961): the pack can name the door on the level the stair starts on alone. Its point says that
    // the stair is behind a door, so the other level may have one too, and players are told of no unnamed door there.
    const doors = [door(2), door(4)];
    const stair = { from: 'gt-cistern', to: 'gt-store', type: 'stairs', hidden: true };
    expect(ground(doors, way('a', { ...stair, ...at(2) }), way('plain', at(4))).filter((t) => t.hidden).map((t) => t.door)).toEqual([0]);
    expect(ground(doors, way('a', stair))).toEqual([]);
  });

  it('lets a plain way in from outside name its door, and one from another level none', () => {
    // Purpose (#1961): the front door is an open way's, so a hidden door with no point never hides it. A plain way's
    // point on another level says nothing of the doors here.
    const doors = [door(2), door(4)];
    const lostDoor = way('a', { type: 'secret' });
    const named = (from: string) => ground(doors, way('plain', { ...at(4), from, to: 'gt-store' }), lostDoor).filter((t) => t.hidden).map((t) => t.door);
    expect([named('gt'), named('gt-cistern')]).toEqual([[0], [0, 1]]);
  });

  it('reads a plain way on the level it starts on, and a hidden way from a place the pack doesn’t have on every level', () => {
    // Purpose: a plain way's door is on the level it starts on, never read on another. A hidden one that starts nowhere the
    // app knows may be on any level, so it counts on each, also when it is a place over its own that is missing, or it
    // names none. A plain one from there ties nothing.
    const doors = [door(2)];
    const on = (level: string, from: unknown, hidden: boolean) => doorTies(doors, level, PLACES, [way('a', { ...at(2), from, hidden })]).length;
    expect([on('gt-ground', 'gt-store', false), on('gt-cellar', 'gt-store', false)]).toEqual([1, 0]);
    for (const from of ['nowhere', 'gt-adrift', null]) {
      expect([on('gt-ground', from, true), on('gt-cellar', from, true)]).toEqual([1, 1]);
      expect([on('gt-ground', from, false), on('gt-cellar', from, false)]).toEqual([0, 0]);
    }
  });

  it('counts a hidden way to a place the pack doesn’t have on every level too', () => {
    // Purpose (hard rule 5; #1961): it may end on any level, and only the level it starts on can read its point. Where the
    // app can't say which level that is, the point is read on none: it would name a wrong door and leave the right one.
    const doors = [door(2), door(4)];
    const lostEnd = way('a', { ...at(2), to: 'gt-adrift', hidden: true });
    expect(ground(doors, lostEnd).map((t) => t.door)).toEqual([0]);
    expect(doorTies(doors, 'gt-cellar', PLACES, [lostEnd]).map((t) => t.door)).toEqual([0, 1]);
    for (const ends of [{ from: 'gt', to: 'gt-adrift' }, { from: 'gt-adrift', to: 'gt-store' }])
      expect(ground(doors, way('a', { ...at(2), ...ends, hidden: true })).map((t) => [t.door, t.guess]), JSON.stringify(ends)).toEqual([[0, true], [1, true]]);
    expect(doorTies(doors, 'gt-cellar', PLACES, [way('a', { ...at(2), to: 'gt-adrift' })])).toEqual([]);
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

  it('finds no door marked secret by a hidden way with no point, and lets go of the plain ones it held', () => {
    // Purpose (hard rule 5): the way shown may be any door's, so it says nothing of a secret one. A door with a hidden way
    // of its own waits for that way alone.
    const doors = [door(2), door(4, true), door(6, true)];
    const ties = ground(doors, way('a', { type: 'secret' }), way('b', { ...at(6), hidden: true }));
    const left = (...shown: string[]) => [...unfoundDoors(doors, ties, new Set(shown))];
    expect([left(), left('a'), left('b'), left('a', 'b')]).toEqual([[0, 1, 2], [1, 2], [0, 1], [1]]);
  });

  it('finds no door marked secret by a hidden way whose point misses it, and finds the plain one beside it', () => {
    // Purpose (hard rule 5; final review of the Scene): that way may be the plain door's, so shown it gives no secret away.
    // The GM's own marker is stopped at both until it is shown, and at the secret one after.
    const doors = [door(2), door(4, true)];
    const ties = ground(doors, way('a', { ...at(3), hidden: true }));
    const left = (...shown: string[]) => [unfoundDoors(doors, ties, new Set(shown)), walledDoors(doors, ties, new Set(shown))].map((s) => [...s]);
    expect([left(), left('a')]).toEqual([[[0, 1], [0, 1]], [[1], [1]]]);
  });
});

describe('which doors stop the GM’s own marker', () => {
  const walled = (doors: GridDoor[], routes: ReturnType<typeof way>[], ...shown: string[]) => [...walledDoors(doors, ground(doors, ...routes), new Set(shown))];

  it('stops at none of the doors held back only because the app can’t tell which is a hidden way’s own', () => {
    // Purpose (#1961, B1): one hidden door with no point would else shut the party in, and the only way out would be to
    // show players the secret. Players are kept from all three doors all the same.
    const doors = [door(2), door(4), door(6)];
    const lostDoor = way('a', { type: 'secret' });
    expect([...unfoundDoors(doors, ground(doors, lostDoor), new Set())]).toEqual([0, 1, 2]);
    expect(walled(doors, [lostDoor])).toEqual([]);
  });

  it('stops at a door tied by its way’s point, or marked secret in the file, until it is found', () => {
    // Purpose (hard rule 5): the path walked must not go through a door the app knows to be secret. A door the file
    // marks is not found with a hidden way that only may be its own, as players don't see it then either.
    const doors = [door(2), door(4, true), door(6)];
    const named = way('b', { ...at(2), hidden: true });
    const lostDoor = way('a', { type: 'secret' });
    expect(walled(doors, [named, lostDoor])).toEqual([0, 1]);
    expect(walled(doors, [named, lostDoor], 'b')).toEqual([1]);
    expect(walled(doors, [named, lostDoor], 'a')).toEqual([0, 1]);
  });
});

it('sends every hidden way of the pack with its point as written, and no plain one', () => {
  // Purpose: the database tells from this list whether the ties are still those of the pack it holds.
  const routes = [way('a', { ...at(2), hidden: true }), way('b', { type: 'secret' }), way('plain', at(4)), way('odd', { door: 'left', hidden: true })];
  expect(hiddenWays(routes)).toEqual({ a: { x: 2, y: 0.5 }, b: null, odd: 'left' });
});
