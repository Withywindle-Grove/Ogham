// The GM's stock as the book's table (loop 5b piece J, TC10; spec docs/specs/town-rest.md "Piece J", seam 1, the table
// lines). Pure: which shop keeps a table, each row's Availability cell and answer, and how form (B) parts the rows.
// Invented things only. In plain words:
//   * a pack's shop and a setting's shop that sells keep a table, under the key the ask card writes; nothing else does;
//   * Availability is the die's chance or "Always", else empty: never a rarity, a size or a note (tn-5, tn-6);
//   * the GM's stored answer wins over the default; a thing with no chance rests on "?";
//   * form (B): a long shop folds "Always to be had" and "Not sold in <size>"; a short one, or a fold of one or two
//     things, keeps every thing in the table; a find lists every match;
//   * Reset takes back only the things with a chance.
import { describe, expect, it } from 'vitest';
import { createFakeDb } from '../../testing/fakeDb.ts';
import type { TownRules } from '../expedition/town.ts';
import type { StockLine } from './shopStock.ts';
import { availabilityCell, foldNote, loadPackShopStock, notSoldLabel, resetIds, stockForm, stockRows, stockShopOf, type StockThing } from './stockTable.ts';

const RULES: TownRules = {
  services: [
    { id: 'stall', name: 'The Tinker’s Stall', kind: 'buy', rate: null, note: '' },
    { id: 'fence', name: 'The Fence', kind: 'sell', rate: null, note: '' },
  ],
  lodgings: [],
  lifestyles: [],
};

const thing = (itemId: string, availability: unknown): StockThing => ({ itemId, name: itemId, price: '1 heron', availability });
const line = (itemId: string, answer: StockLine['answer']): StockLine => ({ id: `l-${itemId}`, serviceId: 'stall', itemId, day: 1, answer });

describe('which shop keeps a stock table (stockShopOf)', () => {
  // Purpose: a pack's shop keys its stock by its own place key, a setting's selling shop by its service id (the keys the
  // ask card writes); a pack's place that isn't a shop, a shop that only buys from players, and a lodging keep none.
  it('a pack shop and a setting buy shop; nothing else', () => {
    expect(stockShopOf({ key: 'place:market', group: 'shop' }, RULES, 'pack-reed')).toEqual({ stockKey: 'place:market', pack: { packId: 'pack-reed', entryId: 'market' } });
    expect(stockShopOf({ key: 'place:chapel', group: 'other' }, RULES, 'pack-reed')).toBeNull();
    expect(stockShopOf({ key: 'service:stall', group: 'shop' }, RULES, '')).toEqual({ stockKey: 'stall', pack: null });
    expect(stockShopOf({ key: 'service:fence', group: 'shop' }, RULES, '')).toBeNull();
    expect(stockShopOf({ key: 'lodging:the eel', group: 'lodging' }, RULES, '')).toBeNull();
  });
});

describe('the Availability cell (tn-5, tn-6)', () => {
  // Purpose: the cell shows only a die's chance or "Always"; a rarity, a note, words, a size and an unknown size leave it empty.
  it('a chance, Always, or nothing', () => {
    expect(availabilityCell({ chance: '3-in-6' }, 'small town')).toBe('3-in-6');
    expect(availabilityCell({ chance: 'Always' }, null)).toBe('Always');
    expect(availabilityCell({ where: ['Small town', 'City'] }, 'small town')).toBe('Always');
    expect(availabilityCell({ where: ['Small town'], chance: '2-in-6' }, 'small town')).toBe('2-in-6');
    expect(availabilityCell({ where: ['City'] }, 'small town')).toBe('');
    expect(availabilityCell({ where: ['City'] }, null)).toBe('');
    expect(availabilityCell({ rarity: 'uncommon' }, 'small town')).toBe('');
    expect(availabilityCell({ note: 'Only after the floods.' }, 'small town')).toBe('');
    expect(availabilityCell('waterside towns only', 'small town')).toBe('');
    expect(availabilityCell(undefined, 'small town')).toBe('');
  });

  // Purpose: a thing with no chance rests on "?"; the GM's stored answer wins; Always starts on.
  it('rows: default and answer in force', () => {
    const rows = stockRows([thing('rope', { chance: '3-in-6' }), thing('lantern', { rarity: 'rare' }), thing('bandages', { chance: 'always' }), thing('wheel', { where: ['City'] })], 'small town', [line('rope', 'in')]);
    expect(rows.map((r) => [r.itemId, r.cell, r.byDefault, r.answer])).toEqual([
      ['rope', '3-in-6', 'undecided', 'in'],
      ['lantern', '', 'undecided', 'undecided'],
      ['bandages', 'Always', 'in', 'in'],
      ['wheel', '', 'out', 'out'],
    ]);
  });
});

describe('form (B): the table and its folds', () => {
  const many = (n: number, availability: unknown, from = 0) => Array.from({ length: n }, (_, i) => thing(`t${from + i}`, availability));

  // Purpose: a short shop's table carries every thing, Always and not sold included, with no find field (TW3).
  it('a short shop: every thing in the table', () => {
    const rows = stockRows([...many(3, { chance: '3-in-6' }), ...many(3, { chance: 'always' }, 3), ...many(3, { where: ['City'] }, 6)], 'small town', []);
    const form = stockForm(rows, '');
    expect(form.long).toBe(false);
    expect(form.table).toHaveLength(9);
    expect(form.always).toEqual([]);
    expect(form.notSold).toEqual([]);
  });

  // Purpose: sixty things: the table holds the things to decide; Always and not sold are folded; a flip doesn't move a row.
  it('a long shop: the things to decide, then two folds', () => {
    const rows = stockRows([...many(7, { chance: '3-in-6' }), ...many(50, { chance: 'always' }, 7), ...many(3, { where: ['City'] }, 57)], 'small town', [line('t8', 'out'), line('t0', 'in')]);
    const form = stockForm(rows, '');
    expect(form.long).toBe(true);
    expect(form.table.map((r) => r.itemId)).toEqual(['t0', 't1', 't2', 't3', 't4', 't5', 't6']);
    expect(form.always).toHaveLength(50);
    expect(form.notSold).toHaveLength(3);
    expect(foldNote(form.always, 'in')).toBe('50 things, 49 on: t7, t8, t9, t10…');
    expect(foldNote(form.notSold, 'out')).toBe('3 things, all off: t57, t58, t59');
  });

  // Purpose: a fold of one or two things stays in the table (TW8j's rider).
  it('a fold of two stays in the table', () => {
    const rows = stockRows([...many(12, { chance: '3-in-6' }), ...many(2, { chance: 'always' }, 12), ...many(3, { where: ['City'] }, 14)], 'small town', []);
    const form = stockForm(rows, '');
    expect(form.always).toEqual([]);
    expect(form.table).toHaveLength(14);
    expect(form.notSold).toHaveLength(3);
  });

  // Purpose: a find lists every match, from the table and the folds alike.
  it('a find lists every match', () => {
    const rows = stockRows([...many(7, { chance: '3-in-6' }), ...many(50, { chance: 'always' }, 7), ...many(3, { where: ['City'] }, 57)], 'small town', []);
    expect(stockForm(rows, ' T5').table.map((r) => r.itemId)).toEqual(['t5', 't50', 't51', 't52', 't53', 't54', 't55', 't56', 't57', 't58', 't59']);
    expect(stockForm(rows, 'heron').table).toEqual([]);
  });

  // Purpose: the second fold names the town's size with its article; with no size known it says "here".
  it('Not sold in a small town; in an outpost; here', () => {
    expect(notSoldLabel('Small town')).toBe('Not sold in a small town');
    expect(notSoldLabel('outpost')).toBe('Not sold in an outpost');
    expect(notSoldLabel(null)).toBe('Not sold here');
  });

  // Purpose: Reset takes back only the things with an x-in-y chance.
  it('Reset: only the things with a chance', () => {
    const rows = stockRows([thing('rope', { chance: '3-in-6' }), thing('lantern', { rarity: 'rare' }), thing('bandages', { chance: 'always' }), thing('twine', { chance: '1-in-6' })], null, []);
    expect(resetIds(rows)).toEqual(['rope', 'twine']);
  });
});

describe("a pack's shop's stock (loadPackShopStock)", () => {
  // Purpose: a pack's shop lists its own lines in its order, under its own name; a place no shop names lists none.
  it('its own lines, by its place', async () => {
    const world = createFakeDb();
    const gm = world.addPerson('gm@reed.example');
    world.signInAs(gm);
    world.tables.packs.push({ id: 'pack-reed', owner_user_id: gm, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 2, source: '', notes: '', extra_meta: {} });
    world.tables.library_entries.push(
      { id: 'e-shop', pack_id: 'pack-reed', kind: 'shop', pack_entry_id: 'market-stalls', name: 'Market goods', data: { name: 'Market goods', locationId: 'market', stock: [{ itemRef: 'reed:rope', price: { heron: 2 }, availability: { chance: '3-in-6' } }, { itemRef: 'lantern' }] } },
      { id: 'e-other', pack_id: 'pack-reed', kind: 'shop', pack_entry_id: 'forge', name: 'Blades', data: { name: 'Blades', locationId: 'forge', stock: [{ itemRef: 'knife' }] } },
    );
    const read = await loadPackShopStock(world.db, 'pack-reed', 'market');
    expect(read?.name).toBe('Market goods');
    expect(read?.lines.map((l) => l.itemId)).toEqual(['rope', 'lantern']);
    expect(read?.lines[0]?.price).toEqual({ heron: 2 });
    expect(await loadPackShopStock(world.db, 'pack-reed', 'chapel')).toEqual({ name: '', lines: [] });
  });
});
