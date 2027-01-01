// Which hex a move takes the party into (#2805): its encounter checks use that hex's table. Invented places.
import { describe, expect, it } from 'vitest';
import { readExploration } from './modes.ts';
import { hexEnteredOf } from './moveOnRows.ts';
import { campaignUnits } from './play.ts';
import { hexTablesOf } from './placeRegion.ts';
import type { ChainEntry } from './placeRules.ts';
import { advanceBy, checkNow, enteringHex, type Expedition } from './procedure.ts';

const place = (entryId: string, hex?: string): ChainEntry => ({ packId: 'fen', entryId, name: entryId, data: hex ? { hex } : {} });
const reeds = place('reeds', '0101');
const ridge = place('ridge', '0102');
const entered = (from: ChainEntry[], to: ChainEntry[]) => hexEnteredOf({ hereChain: from, farChains: new Map([['there', to]]) }, 'there')?.entryId ?? null;

describe('the hex a move enters', () => {
  // Purpose: only a move that ends in another hex changes whose table counts.
  it.each([
    ['from hex to hex', [reeds], [ridge], 'ridge'],
    ['into a hut of another hex', [reeds], [place('hut'), ridge], 'ridge'],
    ['from a place in no hex into a hex', [place('cellar')], [ridge], 'ridge'],
    ['within one hex', [reeds], [place('hut'), reeds], null],
    ['from a hex to a place in none', [reeds], [place('cellar')], null],
    ['between rooms in no hex', [place('hall')], [place('cellar')], null],
  ])('%s', (_, from, to, hex) => {
    expect(entered(from, to)).toBe(hex);
  });
});

describe('the ground of the hex a move enters', () => {
  const rules = readExploration([
    {
      exploration: {
        modes: [
          {
            id: 'trek',
            name: 'Trekking',
            step: { value: 1, unit: 'turn' },
            procedure: [
              { id: 'lurk', name: 'Lurkers', icon: 'monster', kind: 'check', checkId: 'lurk' },
              { id: 'stray', name: 'Astray', icon: 'lost', kind: 'check', checkId: 'stray' },
            ],
            checks: [
              { id: 'lurk', name: 'Lurkers', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [6] }, byTerrain: true, terrainChance: 'wanderChance' },
              { id: 'stray', name: 'Astray', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [6] }, byTerrain: true, terrainChance: 'lostChance' },
            ],
            terrain: [
              { id: 'bog', name: 'Bog', wanderChance: [1], lostChance: [1, 2], encounterTableId: 'bog-ground' },
              { id: 'crag', name: 'Crag', wanderChance: [1, 2, 3], lostChance: [1, 2, 3, 4], encounterTableId: 'crag-ground' },
            ],
            movement: {},
          },
        ],
      },
    },
  ]);
  const units = campaignUnits({ time: { roundSeconds: 6, turnMinutes: 10, dayHours: 24 } }, []);
  const inBog: Expedition = { rules, mode: rules.modes.find((m) => m.id === 'trek')!, units, startedAt: 0, now: 0, situation: { terrainId: 'bog' } };
  const into = (terrain?: string) => enteringHex(inBog, hexTablesOf({ packId: 'fen', data: terrain ? { terrain } : {} }, undefined));
  const checks = (prompts: ReturnType<typeof checkNow>['prompts']) =>
    Object.fromEntries(prompts.flatMap((p) => (p.kind === 'check' ? [[p.checkId, [p.chance?.on, p.hit.candidates.filter((c) => c.why === 'terrain').map((c) => c.tableId)]]] : [])));

  // Purpose: the chance and the terrain's table come from one hex, the entered one; a hex that names no terrain leaves
  // the check its own chance, never the bog's. Getting lost is no encounter check: it keeps the ground crossed.
  it.each([
    ['crag', [[1, 2, 3], ['crag-ground']]],
    [undefined, [[6], []]],
  ])('an encounter check uses its chance and table (terrain: %s), the lost check does not', (terrain, lurk) => {
    expect(checks(checkNow(into(terrain)).prompts)).toEqual({ lurk });
    expect(checks(advanceBy(into(terrain), { value: 1, unit: 'turn' })!.each[0]!.prompts)).toEqual({ lurk, stray: [[1, 2], []] });
  });
});
