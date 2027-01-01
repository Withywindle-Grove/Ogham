// The rows of the GM's Travel (#1681; docs/specs/scene-build.md, SB10; frame 97-G26): their order, each way's time in the
// group's way of exploring, and what is in the way. Through the database's read: moveOnWays.test.ts. In plain words:
//   1. Rows go by map number as a number (2 before 10), two with one number by name, then those with no number by name.
//   2. A length of time reads in days, hours and minutes.
//   3. A route's way for this way of exploring is the one listed; with none, its ways for any; with neither, one row
//      with "no time given".
//   4. A row says the way, its time (an obstacle's turns in it), the lock or the obstacle, the way out of the Area, and
//      that it is hidden from players. A way not open yet says only the pack's words, and carries its route.
// Invented places only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { Barrier, Route, RouteWay } from '../library/routes.ts';
import { timeUnits } from './clock.ts';
import type { FarEnd, MoveOnRead, WayFromHere } from './moveOnWays.ts';
import type { ChainEntry } from './placeRules.ts';
import { lengthWords, NO_TIME_GIVEN, travelRowsOf, waysInMode } from './travelRows.ts';

const UNITS = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const way = (by: string, value: number, unit: string, more: Partial<RouteWay> = {}): RouteWay => ({ by, name: by && `${by.charAt(0).toUpperCase()}${by.slice(1)}`, value, unit, ...more });
const barrier = (more: Partial<Barrier> = {}): Barrier => ({ name: null, extraTurns: 0, needsApproval: false, through: null, note: '', ...more });
const link = (id: string, farEnd: string, ways: RouteWay[], more: Partial<WayFromHere> = {}, route: Partial<Route> = {}): WayFromHere => ({
  route: { id, from: 'jetty', to: farEnd, hidden: false, oneWay: false, ways, ...route },
  farEnd,
  barrier: null,
  ...more,
});
const HARBOUR = { entryId: 'harbour', name: 'The Harbour' };
const end = (entryId: string, number: string | null, name: string, area: FarEnd['area'] = HARBOUR): FarEnd => ({ entryId, name, number, placeId: null, area });

/** The GM's read at the Jetty, in the Harbour, with these ways and far ends. */
const read = (ways: WayFromHere[], ends: FarEnd[], more: Partial<MoveOnRead> = {}): MoveOnRead => ({
  here: { placeId: 'place-jetty', packId: 'pack-quay', entryId: 'jetty', name: 'The Jetty' },
  ways,
  farEnds: new Map(ends.map((e) => [e.entryId, e])),
  openWays: [],
  groups: 1,
  throughs: new Map(),
  farChains: new Map(),
  hereChain: ['jetty', 'harbour'].map((entryId) => ({ packId: 'pack-quay', entryId, name: entryId === 'harbour' ? 'The Harbour' : 'The Jetty' }) as ChainEntry),
  switches: [],
  wayOut: false,
  hereArea: 'harbour',
  keys: new Map(),
  routeRows: new Map(),
  ...more,
});
const words = (link: WayFromHere, far = end('islet', '2', 'The Islet')) => travelRowsOf(read([link], [far]), 'dungeon', UNITS).map((row) => row.words);

describe('the order of the rows', () => {
  // Purpose 1: the pack gives them in another order, 10 before 2 as words would sort them.
  it('goes by map number as a number, one number by name, then those with no number by name', () => {
    const ends = [end('road', null, 'The fen road'), end('ten', '10', 'The Sluice'), end('b', '3', 'The Weir'), end('two', '2', 'The Islet'), end('a', '3', 'The Alder'), end('anchorage', null, 'Anchorage'), end('zero', '0', 'The Landing')];
    const rows = travelRowsOf(read(ends.map((e) => link(`to-${e.entryId}`, e.entryId, [way('walk', 1, 'turn')])), ends), 'dungeon', UNITS);
    expect(rows.map((r) => r.place)).toEqual(['0. The Landing', '2. The Islet', '3. The Alder', '3. The Weir', '10. The Sluice', 'Anchorage', 'The fen road']);
  });

  // Purpose 1: two ways to one place stay in the pack's order, each a row with its own key.
  it('keeps the ways to one place in the pack’s order, a row each', () => {
    const rows = travelRowsOf(read([link('boat', 'islet', [way('swim', 3, 'turn'), way('row', 1, 'turn')])], [end('islet', '2', 'The Islet')]), 'dungeon', UNITS);
    expect(rows.map((r) => [r.place, r.key, r.words])).toEqual([
      ['2. The Islet', 'boat|swim', 'swim, 30 minutes'],
      ['2. The Islet', 'boat|row', 'row, 10 minutes'],
    ]);
  });
});

describe('a way’s time', () => {
  // Purpose 2.
  it('reads in days, hours and minutes', () => {
    expect([600, 60, 3600, 5400, 86400, 2 * 86400 + 3600, 90, 999 * 600].map((s) => lengthWords(s, UNITS))).toEqual([
      '10 minutes', '1 minute', '1 hour', '1 hour 30 minutes', '1 day', '2 days 1 hour', '1 minute 30 seconds', '6 days 22 hours 30 minutes',
    ]);
    expect(lengthWords(0, UNITS)).toBe(NO_TIME_GIVEN);
  });

  // Purpose 3 (rules in order: the mode's own way, then those for any, then none).
  it('lists the way for this way of exploring, else those for any, else the route with no time', () => {
    const any = [way('row', 1, 'turn'), way('swim', 3, 'turn')];
    const own = way('walk', 2, 'hour', { mode: 'wilderness' });
    expect(waysInMode({ ways: [...any, own] }, 'wilderness')).toEqual([own]);
    expect(waysInMode({ ways: [...any, own] }, 'dungeon')).toEqual(any);
    expect(words(link('path', 'islet', [own]))).toEqual([NO_TIME_GIVEN]);
    expect(words(link('path', 'islet', []))).toEqual([NO_TIME_GIVEN]);
  });

  // Purpose 3: a unit the campaign's time can't read stays as the pack says it, never a wrong length.
  it('says a time it cannot read as the pack does', () => {
    expect(words(link('path', 'islet', [way('walk', 2, 'tide')]))).toEqual(['walk, 2 tides']);
  });
});

describe('what is in the way', () => {
  const walk = [way('walk', 1, 'turn')];

  // Purpose 4: an obstacle's turns are in the time; its name is its own, else the place it passes, else plain words.
  it('says the obstacle, its turns in the time', () => {
    expect(words(link('gap', 'islet', walk, { barrier: barrier({ name: 'The weir’s gap', extraTurns: 2 }) }))).toEqual(['walk, 30 minutes, past the weir’s gap']);
    expect(words(link('gap', 'islet', walk, { barrier: barrier() }))).toEqual(['walk, 10 minutes, past an obstacle']);
  });

  // Purpose 4: a shut lock says its name and shows a door; an open one is said as the obstacle it still is.
  it('says a shut lock, with its name where it has one', () => {
    const [named, plain] = travelRowsOf(
      read([link('gate', 'islet', walk, { locked: true, barrier: barrier({ name: 'The harbour gate' }) }), link('door', 'shed', walk, { locked: true })], [end('islet', '2', 'The Islet'), end('shed', '4', 'The Shed')]),
      'dungeon',
      UNITS,
    );
    expect([named!.words, named!.locked]).toEqual(['walk, 10 minutes, through the harbour gate, locked', true]);
    expect([plain!.words, plain!.locked]).toEqual(['walk, 10 minutes, locked', true]);
  });

  // Purpose 4: a far end outside the Area the party stands in names its own Area; one in no named Area says which Area the
  // way leaves; the party's Area itself is not outside.
  it('says the Area that a way out of this one leads to', () => {
    expect(words(link('road', 'pans', walk), { ...end('pans', '8', 'The salt pans'), area: { entryId: 'moor', name: 'The Salt Moor' } })).toEqual(['walk, 10 minutes, to the Salt Moor']);
    expect(words(link('road', 'fen', walk), end('fen', null, 'The fen road', null))).toEqual(['walk, 10 minutes, out of the Harbour']);
    expect(words(link('road', 'harbour', walk), end('harbour', null, 'The Harbour', null))).toEqual(['walk, 10 minutes']);
    expect(words(link('road', 'islet', walk))).toEqual(['walk, 10 minutes']);
  });

  // Purpose 4: a hidden way says so; one the GM has opened (`onlyAfter`) no longer does.
  it('says a way is hidden from players, until the GM has opened it', () => {
    expect(words(link('crack', 'islet', walk, {}, { hidden: true }))).toEqual(['walk, 10 minutes, hidden from players']);
    expect(words(link('crack', 'islet', walk, {}, { hidden: true, onlyAfter: { note: 'when the tide is out' } }))).toEqual(['walk, 10 minutes']);
  });

  // Purpose 4: a way not open yet.
  it('a way not open yet says the pack’s words alone, and carries its route', () => {
    const [row] = travelRowsOf(read([link('gate', 'islet', walk, { closed: true }, { onlyAfter: { note: 'when three lamps are lit' } })], [end('islet', '2', 'The Islet')]), 'dungeon', UNITS);
    expect([row!.words.toLowerCase(), row!.opens, row!.locked]).toEqual(['not open: when three lamps are lit', 'gate', true]);
  });

  // Purpose: messy data: a far end the pack doesn't have reads as its id, with no number.
  it('a far end the pack lacks reads as its id', () => {
    expect(travelRowsOf(read([link('path', 'gone', walk)], []), 'dungeon', UNITS).map((r) => r.place)).toEqual(['gone']);
  });
});
