// The Party Stash as data, and the lines as a take leaves them (#1881; docs/specs/pack-tab.md, PKT9). Invented names and
// numbers only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { afterTake, stashPlaces } from './stashPlaces.ts';

const STASH = 'location-stash';
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: name.toLowerCase(),
  campaignId: 'campaign-saltmere',
  actorId: null,
  locationId: STASH,
  libraryEntryId: null,
  name,
  category: 'gear',
  weightCoin: 10,
  slots: 1,
  stack: 1,
  qty: 1,
  containerLineId: null,
  version: 1,
  equipped: false,
  howGot: 'found',
  cost: '',
  notes: '',
  details: {},
  sourcePackId: null,
  sourceEntryId: null,
  chargesLeft: null,
  chargesHidden: false,
  chargesUsed: 0,
  spentShown: false,
  pinned: false,
  atHandHidden: false,
  approval: 'approved',
  perUnits: 1,
  baseArmourId: null,
  ...extra,
});
const box = (name: string, extra: Partial<InventoryLine> = {}) => line(name, { details: { container: { capacityCoin: 100 } }, ...extra });
const rules = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Unhurried', max: 1000, effect: '' }], overMax: 'Rooted' } }]);
const placesOf = (lines: InventoryLine[]) => {
  const { loose, bags } = stashPlaces({ lines, locationId: STASH, mode: 'coin', rules });
  return { loose: loose.map((r) => r.line.name), bags: bags.map((b) => ({ name: b.container.name, rows: b.rows.map((r) => r.line.name), holds: b.holds, weight: b.weight })) };
};
const taker = { actorId: 'actor-wenna', locationId: null };

describe('stashPlaces (#1881)', () => {
  // Purpose: loose things and boxes stand by name; a box says what it holds of its most and weighs with all in it; a pack's
  // things and what waits for the GM are not in the stash.
  it('puts the loose things first, then a box for each container', () => {
    const lines = [line('Rope'), box('Chest'), line('Oil', { qty: 6, containerLineId: 'chest' }), line('Awl', { containerLineId: 'chest' }), box('Basket'), line('Ewer'), line('Spear', { ...taker }), line('Charm', { approval: 'pending' })];
    expect(placesOf(lines)).toEqual({
      loose: ['Ewer', 'Rope'],
      bags: [
        { name: 'Basket', rows: [], holds: { held: 0, of: 100 }, weight: 10 },
        { name: 'Chest', rows: ['Awl', 'Oil'], holds: { held: 70, of: 100 }, weight: 80 },
      ],
    });
  });

  // Purpose: a thing whose container is not in the stash stands loose, so nothing goes unseen; a box in a box is a box too.
  it('shows every thing once', () => {
    const lines = [line('Oil', { containerLineId: 'gone' }), box('Chest'), box('Pouch', { containerLineId: 'chest' }), line('Awl', { containerLineId: 'pouch' })];
    expect(placesOf(lines)).toMatchObject({ loose: ['Oil'], bags: [{ name: 'Chest', rows: [] }, { name: 'Pouch', rows: ['Awl'] }] });
  });
});

describe('afterTake (#1881)', () => {
  const where = (lines: InventoryLine[]) => lines.map((l) => [l.name, l.qty, l.actorId, l.containerLineId]);

  // Purpose: a part of a stack leaves the rest in its box, and stands loose on the taker.
  it('splits a stack', () => {
    expect(where(afterTake([line('Oil', { qty: 6, containerLineId: 'chest' })], 'oil', 2, taker))).toEqual([
      ['Oil', 4, null, 'chest'],
      ['Oil', 2, 'actor-wenna', null],
    ]);
  });

  // Purpose: the whole of a container goes with all in it, at any depth, each still in its box; other things stay.
  it('takes a container with all in it', () => {
    const lines = [box('Chest'), box('Pouch', { containerLineId: 'chest' }), line('Awl', { containerLineId: 'pouch' }), line('Rope')];
    expect(where(afterTake(lines, 'chest', 1, taker))).toEqual([
      ['Chest', 1, 'actor-wenna', null],
      ['Pouch', 1, 'actor-wenna', 'chest'],
      ['Awl', 1, 'actor-wenna', 'pouch'],
      ['Rope', 1, null, null],
    ]);
  });

  // Purpose: a thing that is not there any more changes nothing.
  it('leaves the lines as they are for a thing that is gone', () => {
    const lines = [line('Rope')];
    expect(afterTake(lines, 'ewer', 1, taker)).toEqual(lines);
  });
});
