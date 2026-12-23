// The way of exploring (spec scene-build, SB1; scn-2, scn-12; #1655): the one reader's order, by pairs of cases that give
// another answer when the order is wrong. Every place and mode is invented.
import { describe, expect, it } from 'vitest';
import { WAY_CASES } from '../../testing/wayOfExploringCases.ts';
import type { ChainPlace } from './areas.ts';
import { pointToPoint, readMode } from './modes.ts';
import { explorationMark, wayOfExploring, wayOfMethod, type WayChoice, type WayOfExploring } from './wayOfExploring.ts';

const creep = readMode({ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' } })!;
const roam = readMode({ id: 'roam', name: 'Roaming', step: { value: 1, unit: 'day' } })!;

const place = (entryId: string, data: Record<string, unknown> = {}): ChainPlace => ({ entryId, name: entryId, data: { type: 'location', ...data } });
const area = (mode: string | null, data: Record<string, unknown> = {}) => place('mill', { type: 'area', ...(mode ? { mode } : {}), ...data });
/** The GM's overrides of a mark, newest first. */
const gm = (...said: [string, WayOfExploring][]): WayChoice[] => said.map(([entryId, way]) => ({ entryId, way, overMark: true }));
const wayAt = (chain: ChainPlace[], choices?: readonly WayChoice[], method = roam) => wayOfExploring({ chain, choices, method });

describe('the way of exploring', () => {
  // Purpose: the app's copy of the order gives the way each case of the shared table says (the database's copy runs the
  // same table, src/testing/scenarios/exploration.scenario.ts).
  it.each(WAY_CASES.map((c) => [c.what, c] as const))('%s', (_what, { chain, way }) => {
    const places = chain.map(({ type = 'location', mark, mode }, i) => place(`p${i}`, { type, ...(mark ? { exploration: mark } : {}), ...(mode ? { mode } : {}) }));
    const choices = chain.flatMap(({ choice }, i) => (choice ? [{ entryId: `p${i}`, ...choice }] : []));
    expect(wayAt(places, choices, creep)).toBe(way);
  });

  // Purpose: the database's answer for the group is taken as it is; where it doesn't say, the method answers.
  it('takes what the database worked out, else the method', () => {
    expect(wayOfExploring({ chain: [], known: 'waterborne', method: creep })).toBe('waterborne');
    expect([null, undefined].map((known) => wayOfExploring({ chain: [], known, method: creep }))).toEqual(['dungeon', 'dungeon']);
  });

  // Purpose: a choice kept under the id a place had before its pack renamed it still counts; of two, the newest.
  it("finds a choice under the place's old id, the newest first", () => {
    const renamed = [{ ...place('cellar'), oldIds: ['vault'] }];
    expect(wayAt(renamed, gm(['vault', 'waterborne']))).toBe('waterborne');
    expect(wayAt(renamed, gm(['cellar', 'dungeon'], ['vault', 'waterborne']))).toBe('dungeon');
    expect(wayAt([place('cellar')], gm(['vault', 'waterborne']))).toBe('wilderness');
  });

  // Purpose: each of the three words a pack may write is read; any other value, or none, is no mark.
  it("reads a place's own mark, and nothing from another value", () => {
    expect((['dungeon', 'wilderness', 'waterborne'] as const).map((exploration) => explorationMark({ exploration }))).toEqual(['dungeon', 'wilderness', 'waterborne']);
    expect(['Dungeon', 'underground', '', 3, null, undefined].map((exploration) => explorationMark({ exploration }))).toEqual([null, null, null, null, null, null]);
  });

  // Purpose: of two marks up the chain the nearest place's decides, whichever way round they are.
  it('takes the nearest mark up the chain', () => {
    expect(wayAt([place('cellar', { exploration: 'dungeon' }), area(null, { exploration: 'waterborne' })])).toBe('dungeon');
    expect(wayAt([place('jetty', { exploration: 'waterborne' }), area(null, { exploration: 'dungeon' })])).toBe('waterborne');
    expect(wayAt([place('loft'), area(null, { exploration: 'waterborne' })])).toBe('waterborne');
  });

  // Purpose: on one place the GM's choice wins over the pack's mark.
  it("takes the GM's choice over a mark on the same place", () => {
    expect(wayAt([place('cellar', { exploration: 'dungeon' })], gm(['cellar', 'waterborne']))).toBe('waterborne');
  });

  // Purpose: nearness comes before whose answer it is: a mark on the place wins over the GM's choice on the place above.
  it("takes a nearer mark over the GM's choice further up, and a nearer choice over a mark further up", () => {
    const chain = [place('cellar', { exploration: 'dungeon' }), area(null)];
    expect(wayAt(chain, gm(['mill', 'waterborne']))).toBe('dungeon');
    expect(wayAt([place('cellar'), area(null, { exploration: 'dungeon' })], gm(['cellar', 'waterborne']))).toBe('waterborne');
  });

  // Purpose: any mark or choice, even on the region, wins over how the Area is played.
  it("takes an answer anywhere up the chain over the Area's mode", () => {
    const region = place('fen', { type: 'region', exploration: 'waterborne' });
    expect(wayAt([place('cellar'), area('dungeon'), region])).toBe('waterborne');
    expect(wayAt([place('cellar'), area('dungeon'), place('fen', { type: 'region' })], gm(['fen', 'wilderness']))).toBe('wilderness');
  });

  // Purpose: with no answer, an Area played as a dungeon is Dungeon and every other known place is Wilderness (a
  // point-to-point Area, a settlement, an Area that says nothing, no Area at all), even while the method is stepped by turns.
  it('with no answer reads the Area: a dungeon is Dungeon, all else is Wilderness', () => {
    expect(wayAt([place('cellar'), area('dungeon')], undefined, roam)).toBe('dungeon');
    for (const chain of [[place('stile'), area('pointToPoint')], [place('green'), area('settlement')], [place('cellar'), area(null)], [place('cairn')]]) {
      expect(wayAt(chain, undefined, creep)).toBe('wilderness');
    }
  });

  // Purpose: where the place isn't known (a typed place, a player's device), the method answers: one stepped by turns is
  // Dungeon; Point to point is not, though its step is a turn, nor is a mode marked for point-to-point Areas.
  it("where the place isn't known reads the method, and Point to point is never Dungeon", () => {
    expect([wayOfMethod(creep), wayOfMethod(roam)]).toEqual(['dungeon', 'wilderness']);
    expect(wayOfMethod(pointToPoint([creep, roam]))).toBe('wilderness');
    expect(wayOfMethod({ ...creep, forArea: 'pointToPoint' })).toBe('wilderness');
  });
});
