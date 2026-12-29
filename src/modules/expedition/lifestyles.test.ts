// The setting's ways of living, in the app (#2275): the table of cases that the database is held to as well
// (supabase/tests/town-2275-lifestyle.test.ts), the ways that are switched off, and which rooms a way makes free.
import { describe, expect, it } from 'vitest';
import { bare, LIFESTYLE_CASES } from '../../testing/lifestyleCases.ts';
import { readLifestyles, roomIsFree } from './lifestyles.ts';

describe('readLifestyles', () => {
  // Purpose: the app and the database read the same ways, prices and qualities from the same pack.
  it.each(LIFESTYLE_CASES)('$says', ({ sets, choices, ways }) => {
    const read = readLifestyles(sets, choices).filter((way) => way.on);
    expect(read).toEqual(ways.map((way, i) => ({ ...bare(way), on: true, option: read[i]?.option })));
  });

  // Purpose: the GM's pop-up can show the ways that are off, and which option they wait for.
  it('gives the ways that are off too, with their option, and a way that is on beside its namesake that is off', () => {
    const lifestyles = [{ name: 'Modest', rate: { heron: 1 }, option: 'fen-living=on' }, { name: 'Modest', rate: { heron: 2 } }, { name: 'Idle' }];
    const read = readLifestyles([{ id: 'fen-rules', currency: [{ key: 'heron', valueInBase: 1 }], downtime: { lifestyles } }]);
    expect(read.map((way) => [way.ref, way.price, way.on, way.option])).toEqual([['modest', { heron: 1 }, false, 'fen-living=on'], ['modest', { heron: 2 }, true, ''], ['idle', null, true, '']]);
  });
});

describe('roomIsFree', () => {
  // Purpose: a room of the way's quality or a poorer one is free, a better one never, and one with no known quality on either side never.
  it('compares the two qualities', () => {
    const free = (['poor', 'common', 'fancy', null] as const).map((way) => ['poor', 'common', 'fancy', null, 'grand'].map((room) => roomIsFree(way, room)));
    expect(free).toEqual([[true, false, false, false, false], [true, true, false, false, false], [true, true, true, false, false], [false, false, false, false, false]]);
  });
});
