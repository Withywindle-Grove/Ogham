// The turns "Turns of travel" suggests (#2387; mbm-4; BT8), from an invented pack whose ways have the shapes a real one
// has: `travel` as one amount, as 0, as a list, absent; `barrier` with and without `extraTurns`; `locked` as {}. In plain
// words:
//   1. A way straight there: its time, an obstacle's extra turns in it; the shortest of its ways of moving and of two links.
//   2. Straight there with no time: 0, or the obstacle's extra turns; a time of 0 is a time.
//   3. Not straight there: the shortest sum, never by a way with no time, nor against a one-way link, nor through a place
//      that is switched off.
//   4. No way: 0. A part of a turn is a whole one. Never more than one move takes.
// Invented places only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { readBarrier, readRoute, type WayMode } from '../library/routes.ts';
import { timeUnits } from './clock.ts';
import type { OpenWay } from './moveOnWays.ts';
import { MOST_TURNS, turnsBetween } from './turnsBetween.ts';

const UNITS = timeUnits({ roundSeconds: 10, turnMinutes: 10, dayHours: 24 });
const HERE = { placeId: 'p', packId: 'pack-quay', entryId: 'jetty', name: 'The Jetty' };
/** A route as the pack writes it. */
const link = (from: string, to: string, data: Record<string, unknown> = {}): OpenWay => ({ route: readRoute(`${from}-${to}`, { from, to, ...data })!, from, to, barrier: readBarrier(data.barrier, 'gm') });
const turns = (value: number, unit = 'turn') => ({ value, unit });
const suggested = (openWays: OpenWay[], to: string, mode: WayMode = 'dungeon', isOff?: (id: string) => boolean) => turnsBetween({ here: HERE, openWays }, to, mode, UNITS, isOff).turns;

describe('a way straight there', () => {
  // Purpose 1: one amount, either way along the link; a lock (`{}`) is not asked about and adds nothing.
  it('is its own time, forward and back, a shut lock or not', () => {
    expect(suggested([link('jetty', 'islet', { travel: turns(2) })], 'islet')).toBe(2);
    expect(suggested([link('islet', 'jetty', { travel: turns(2), locked: {} })], 'islet')).toBe(2);
    expect(suggested([link('jetty', 'islet', { travel: turns(1, 'hour') })], 'islet')).toBe(6);
  });

  // Purpose 1: the obstacle's turns are added; an obstacle that gives none adds none.
  it('adds an obstacle’s extra turns', () => {
    expect(suggested([link('jetty', 'islet', { travel: turns(2), barrier: { extraTurns: 3, note: '' } })], 'islet')).toBe(5);
    expect(suggested([link('jetty', 'islet', { travel: turns(2), barrier: { note: 'Slippery.' } })], 'islet')).toBe(2);
  });

  // Purpose 1: rowing or swimming: the shorter; of two links, the shorter with its obstacle in it; a way timed for this
  // way of exploring wins over the rest.
  it('takes the shortest way of moving, and the shortest link', () => {
    const boat = link('jetty', 'islet', { travel: [{ by: 'swim', name: 'Swimming', value: 3, unit: 'turn' }, { by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] });
    expect(suggested([boat], 'islet')).toBe(1);
    const two = [link('jetty', 'islet', { travel: turns(1), barrier: { extraTurns: 9 } }), link('islet', 'jetty', { travel: turns(4) })];
    expect(suggested(two, 'islet')).toBe(4);
    const byMode = link('jetty', 'islet', { travel: [{ by: 'creep', name: 'Creeping', value: 5, unit: 'turn', mode: 'dungeon' }, { by: 'walk', name: 'Walking', value: 1, unit: 'turn' }] });
    expect(suggested([byMode], 'islet', 'dungeon')).toBe(5);
    expect(suggested([byMode], 'islet', 'wilderness')).toBe(1);
  });

  // Purpose 2: `travel` absent: 0, or the obstacle's turns; a timed link beside it wins; 0 written by the pack is a time.
  it('with no time given is 0, or the obstacle’s extra turns', () => {
    expect(suggested([link('jetty', 'islet')], 'islet')).toBe(0);
    expect(suggested([link('jetty', 'islet', { barrier: { extraTurns: 2 } })], 'islet')).toBe(2);
    expect(suggested([link('jetty', 'islet'), link('jetty', 'islet', { travel: turns(3) })], 'islet')).toBe(3);
    expect(suggested([link('jetty', 'islet', { travel: turns(0) }), link('jetty', 'islet', { travel: turns(3) })], 'islet')).toBe(0);
  });

  // Purpose 1: it wins over a shorter way round, and says the place its obstacle passes, for the move's check.
  it('wins over a way round, and gives the place its obstacle passes', () => {
    const ways = [link('jetty', 'islet', { travel: turns(9), barrier: { extraTurns: 1, through: 'weir' } }), link('jetty', 'cave', { travel: turns(1) }), link('cave', 'islet', { travel: turns(1) })];
    expect(turnsBetween({ here: HERE, openWays: ways }, 'islet', 'dungeon', UNITS)).toEqual({ turns: 10, through: 'weir' });
  });
});

describe('a place further off', () => {
  // Purpose 3: two stretches one way, three the other: the shortest sum, obstacles in it, not the fewest stretches.
  it('is the shortest sum along the ways', () => {
    const ways = [
      link('jetty', 'cave', { travel: turns(2) }),
      link('islet', 'cave', { travel: turns(2), barrier: { extraTurns: 4 } }),
      link('jetty', 'road', { travel: turns(1) }),
      link('road', 'weir', { travel: turns(1) }),
      link('weir', 'islet', { travel: turns(3) }),
    ];
    expect(suggested(ways, 'islet')).toBe(5);
    expect(turnsBetween({ here: HERE, openWays: ways }, 'islet', 'dungeon', UNITS).through).toBeNull();
  });

  // Purpose 3: a stretch with no time can't be summed, though it has an obstacle's turns; one the pack times at 0 can.
  it('goes by no stretch without a time', () => {
    const last = link('cave', 'islet', { travel: turns(2) });
    expect(suggested([link('jetty', 'cave', { barrier: { extraTurns: 1 } }), last], 'islet')).toBe(0);
    expect(suggested([link('jetty', 'cave', { travel: turns(0) }), last], 'islet')).toBe(2);
  });

  // Purpose 3: a one-way link leads only forward; a place that is switched off is no way through, but may be the end.
  it('goes against no one-way link, and through no place that is off', () => {
    const oneWay = link('cave', 'jetty', { travel: turns(1), oneWay: true });
    expect(suggested([oneWay, link('cave', 'islet', { travel: turns(1) })], 'islet')).toBe(0);
    const ways = [link('jetty', 'cave', { travel: turns(1) }), link('cave', 'islet', { travel: turns(1) })];
    expect(suggested(ways, 'islet', 'dungeon', (id) => id === 'cave')).toBe(0);
    expect(suggested(ways, 'islet', 'dungeon', (id) => id === 'islet')).toBe(2);
  });

  // Purpose 4: ways in a ring end; no way there is 0.
  it('with no way there is 0', () => {
    const ring = [link('jetty', 'cave', { travel: turns(1) }), link('cave', 'weir', { travel: turns(1) }), link('weir', 'jetty', { travel: turns(1) })];
    expect(suggested(ring, 'islet')).toBe(0);
    expect(suggested([], 'islet')).toBe(0);
  });
});

// Purpose 4: 90 rounds of 10 seconds are 2 turns of 10 minutes; two stretches of 30 rounds are 1, summed before they are
// rounded; a month's walk stops at the most one move takes.
it('counts part of a turn as a whole one, once, up to the most a move takes', () => {
  expect(suggested([link('jetty', 'islet', { travel: turns(90, 'round') })], 'islet')).toBe(2);
  expect(suggested([link('jetty', 'cave', { travel: turns(30, 'round') }), link('cave', 'islet', { travel: turns(30, 'round') })], 'islet')).toBe(1);
  expect(suggested([link('jetty', 'islet', { travel: turns(30, 'day') })], 'islet')).toBe(MOST_TURNS);
});
