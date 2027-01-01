// Which hex a move takes the party into (#2805): its encounter checks use that hex's table. Invented places.
import { describe, expect, it } from 'vitest';
import { hexEnteredOf } from './moveOnRows.ts';
import type { ChainEntry } from './placeRules.ts';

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
