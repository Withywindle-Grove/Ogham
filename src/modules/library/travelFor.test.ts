// PF3 of spec pack-format-for-the-scene (#1560; G-308): a way on's time per exploration mode, read through the import
// (the test seam, pfs-1): the invented test pack scripts/fixtures/pack-format-for-the-scene.fixture.json is read by the
// importer's own reader, and readRoute and travelFor read the route entries it keeps. Every name is invented.
import { describe, expect, it } from 'vitest';
import type { PackEntry } from './packFile.ts';
import { readPackFile } from './packMarkdown.ts';
import fixture from '../../../scripts/fixtures/pack-format-for-the-scene.fixture.json?raw';
import { readRoute, travelFor, type Route } from './routes.ts';

function routeOf(id: string): Route {
  const read = readPackFile('pack-format-for-the-scene.pack.json', fixture);
  if (!read.ok) throw new Error(read.message);
  const entry = read.pack.entries.find((e: PackEntry) => e.kind === 'route' && e.packEntryId === id)!;
  return readRoute(id, entry.data)!;
}
const time = (route: Route, mode: 'dungeon' | 'wilderness' | 'waterborne') => {
  const way = travelFor(route, mode);
  return way ? `${way.by || '(one amount)'} ${way.value} ${way.unit}` : null;
};

describe('a route\'s time in a mode', () => {
  // Purpose: the importer keeps each way's mode, and the way for the mode asked answers.
  it('gives the way for that mode', () => {
    const ladder = routeOf('sl-ladder');
    expect(ladder.ways.map((w) => w.mode)).toEqual(['dungeon', 'wilderness']);
    expect(time(ladder, 'dungeon')).toBe('climb 1 turn');
    expect(time(ladder, 'wilderness')).toBe('walk 2 turn');
  });

  // Purpose: the way for the mode wins over a way with no mode written before it (the first step before the second),
  // and of two ways for one mode the first answers.
  it('prefers the way for the mode over an earlier way with none', () => {
    const hatch = routeOf('sl-hatch');
    expect(hatch.ways[0]!.mode).toBeUndefined();
    expect(time(hatch, 'dungeon')).toBe('lower 1 turn');
  });

  // Purpose: in a mode no way names, the first way with no mode answers; a mode the app doesn't know reads as none,
  // so that way is passed over for the earlier one with none.
  it('falls back to the first way with no mode', () => {
    const hatch = routeOf('sl-hatch');
    expect(hatch.ways[3]).not.toHaveProperty('mode');
    expect(time(hatch, 'wilderness')).toBe('drop 1 round');
    expect(time(hatch, 'waterborne')).toBe('drop 1 round');
  });

  // Purpose: a route with one amount answers every mode with that amount.
  it('gives a single amount for every mode', () => {
    const gap = routeOf('sl-gap');
    for (const mode of ['dungeon', 'wilderness', 'waterborne'] as const) expect(time(gap, mode)).toBe('(one amount) 2 turn');
  });

  // Purpose: a list whose every way names another mode gives nothing for this one ("no time for this mode").
  it('gives nothing when no way is for this mode and every way names one', () => {
    expect(travelFor(routeOf('sl-ladder'), 'waterborne')).toBeNull();
  });
});
