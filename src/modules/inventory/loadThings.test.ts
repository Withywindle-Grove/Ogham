// What makes a load, and what moves its limit (#1885; docs/specs/pack-tab.md, PKT11; page 100, 100-P24, P25). Purposes:
//   1. The rows add up to the load `readCarried` gives, by weight and by slots, with coin, small gear and bags.
//   2. A bag that weighs by its fill is one row, with its contents in it; what is in an ordinary bag has its own row.
//   3. Heaviest first, then by name; the flat weight for small gear is last, whatever it weighs. A thing that weighs
//      nothing has no row.
//   4. At a level's end the load is still in that level; one more is in the next; past the last it is over. The rows add up
//      at each.
//   5. The things that move the limit are named with their figure, what is worn or held before a bag that adds room; with
//      the score's move they are all of what the load says was added. A thing not worn moves nothing.
//   6. By armour, with two bands and with no tracking there is nothing to list. Another character's things never count.
// Invented rules, names and numbers only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { characterLoad, readCarried } from './carriedReading.ts';
import { combineEncumbrance, type EncumbranceRules } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { readLoadThings } from './loadThings.ts';

const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: name, campaignId: 'campaign-reedmouth', actorId: 'wenna', locationId: null, libraryEntryId: null, name, category: 'gear', weightCoin: null, slots: null, stack: 1, qty: 1,
  containerLineId: null, version: 1, equipped: false, howGot: 'found', cost: '', notes: '', details: {}, sourcePackId: null, sourceEntryId: null, chargesLeft: null, chargesHidden: false,
  chargesUsed: 0, spentShown: false, pinned: false, atHandHidden: false, approval: 'approved', perUnits: 1, baseArmourId: null, ...extra,
});

const SET = {
  coin: {
    maxLoadCoin: 100,
    miscGearCoin: 30,
    miscGearCategories: ['gear'],
    tiers: [
      { label: 'Light', max: 40, movement: '60 paces (20 paces)' },
      { label: 'Laden', max: 100, movement: '30 paces (10 paces)' },
    ],
    overMax: 'Stuck fast',
  },
  slot: { baseSlots: 10, coinsPerSlot: 100, tiers: [{ label: 'Nimble', maxSlots: 5, movement: '60 paces' }, { label: 'Burdened', maxSlots: 10, movement: '30 paces' }] },
};
const rulesOf = (more: Record<string, unknown> = {}) => combineEncumbrance([{ ...SET, ...more }]);

function read(lines: InventoryLine[], { rules = rulesOf(), mode = 'coin' as EncumbranceMode, purse = null as Record<string, number> | null, score = null as number | null } = {}) {
  const input = { campaign: characterLoad(rules, mode, 'wenna', null), lines, carrierId: 'wenna', purse };
  const things = readLoadThings(input);
  const { load } = readCarried({ ...input, scores: score === null ? null : { fields: { MUS: score }, creation: {} } });
  return {
    load,
    rows: things.rows.map((r) => [r.kind === 'thing' ? r.line.name : r.kind, r.weight]),
    holds: things.rows.flatMap((r) => (r.kind === 'thing' && r.holds ? [r.line.name] : [])),
    movers: things.movers.map((m) => [m.line.name, m.amount]),
    sum: things.rows.reduce((sum, r) => sum + r.weight, 0),
  };
}
const loadIn = (load: ReturnType<typeof read>['load']) => {
  if (load.mode === 'none') throw new Error('no load');
  return load;
};
const inBag = (name: string, bag: string, weightCoin: number, extra: Partial<InventoryLine> = {}) => line(name, { containerLineId: bag, weightCoin, ...extra });
const bag = (name: string, container: Record<string, unknown>, extra: Partial<InventoryLine> = {}) => line(name, { details: { container }, ...extra });

describe('what makes the load (#1885)', () => {
  // Purposes 1 and 3.
  it('lists every thing that weighs, heaviest first, small gear last, and adds up', () => {
    const got = read([line('Rope', { weightCoin: 12 }), line('Bell', { weightCoin: 12 }), line('Spear', { weightCoin: 25 }), line('Eggs', { weightCoin: 2, qty: 4 }), line('Chalk')], { purse: { gp: 3, sp: 4 } });
    expect(got.rows).toEqual([['Spear', 25], ['Bell', 12], ['Rope', 12], ['Eggs', 8], ['purse', 7], ['small', 30]]);
    expect(got.sum).toBe(loadIn(got.load).load);
  });

  // Purpose 2.
  it('has a bag that weighs by its fill as one row, and an ordinary bag’s things as their own', () => {
    const got = read([
      bag('Deep satchel', { capacityCoin: 100, weightEmpty: 5, weightFull: 15 }),
      inBag('Anvil', 'Deep satchel', 60),
      bag('Sack', { capacityCoin: 50 }, { weightCoin: 4 }),
      inBag('Kettle', 'Sack', 9),
    ]);
    expect(got.sum).toBe(loadIn(got.load).load);
    expect(got.holds.sort()).toEqual(['Deep satchel', 'Sack']);
    expect(got.rows.map(([name]) => name)).not.toContain('Anvil');
    expect(got.rows).toContainEqual(['Deep satchel', 11]);
    expect(got.rows).toContainEqual(['Kettle', 9]);
    expect(got.rows).toContainEqual(['Sack', 4]);
  });

  // Purpose 1, by slots: coin takes a slot for each 100 or part of it.
  it('adds up by slots, coin and all', () => {
    const got = read([line('Spear', { slots: 1 }), line('Coat', { slots: 2 }), line('Chalk', { slots: 0 })], { mode: 'slot', purse: { gp: 101 } });
    expect(got.rows).toEqual([['Coat', 2], ['purse', 2], ['Spear', 1]]);
    expect(got.sum).toBe(loadIn(got.load).load);
  });

  // Purpose 4.
  it.each([
    [40, 'Light', false],
    [41, 'Laden', false],
    [100, 'Laden', false],
    [101, null, true],
  ])('at %i coins', (weight, level, over) => {
    const got = read([line('Stone', { weightCoin: weight - 1 }), line('Reed', { weightCoin: 1 })]);
    const load = loadIn(got.load);
    expect('tier' in load ? (load.tier?.label ?? null) : undefined).toBe(level);
    expect(load.over).toBe(over);
    expect(got.sum).toBe(weight);
  });

  it('is empty for one who carries nothing', () => {
    expect(read([])).toMatchObject({ rows: [], movers: [], sum: 0 });
  });

  // Purpose 6.
  it('lists nothing by armour or with no tracking, and never another’s things', () => {
    const things = [line('Spear', { weightCoin: 25 })];
    const armour = rulesOf({ armour: { maxLoadCoin: 100, movement: [{ armour: 'none', withoutTreasure: '60 paces', withTreasure: '30 paces' }], armourTypes: {} } });
    expect(read(things, { mode: 'armour', rules: armour }).rows).toEqual([]);
    expect(read(things, { mode: 'none' }).rows).toEqual([]);
    expect(read([...things, line('Oar', { actorId: 'tam', weightCoin: 9 })]).rows).toEqual([['Spear', 25]]);
  });
});

describe('what moves the limit (#1885)', () => {
  const gauntlets = line('Gauntlets', { weightCoin: 2, equipped: true, details: { slot: 'hands', carryBonus: 20 } });
  const added = (got: ReturnType<typeof read>) => ('added' in loadIn(got.load) ? (loadIn(got.load) as { added?: number }).added : undefined);

  // Purpose 5: none, one, and a thing with a score.
  it('names what is worn, never what is only carried', () => {
    expect(read([line('Spear', { weightCoin: 1 })]).movers).toEqual([]);
    expect(read([{ ...gauntlets, equipped: false }]).movers).toEqual([]);
    const one = read([gauntlets]);
    expect(one.movers).toEqual([['Gauntlets', 20]]);
    expect(added(one)).toBe(20);
  });

  it('with a bag that adds room and a score, gives all that was added', () => {
    const rules: EncumbranceRules = rulesOf({ containers: 'add', scoreLimit: { ability: 'MUS', table: [{ min: 3, add: -10 }, { min: 9, add: 0 }, { min: 16, add: 5 }] } });
    const got = read([bag('Backpack', { capacityCoin: 40 }, { weightCoin: 5 }), gauntlets], { rules, score: 16 });
    expect(got.movers).toEqual([['Gauntlets', 20], ['Backpack', 40]]);
    const load = loadIn(got.load);
    expect('scoreMove' in load && load.scoreMove).toMatchObject({ ability: 'MUS', score: 16, amount: 5 });
    expect(added(got)).toBe(65);
  });
});
