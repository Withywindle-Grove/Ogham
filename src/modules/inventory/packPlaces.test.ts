// The new Pack tab's places as data (#1873; docs/specs/pack-tab.md, PKT4). Invented names and numbers only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { packPlaces } from './packPlaces.ts';

const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: name.toLowerCase(),
  campaignId: 'campaign-saltmere',
  actorId: 'actor-wenna',
  locationId: null,
  libraryEntryId: null,
  name,
  category: 'gear',
  weightCoin: null,
  slots: null,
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

const rules = combineEncumbrance([
  {
    mode: 'coin',
    coin: { maxLoadCoin: 1000, tiers: [{ label: 'Unhurried', max: 1000, effect: '' }], overMax: 'Rooted', miscGearCoin: 7, miscGearCategories: ['gear-small'] },
    armour: { maxLoadCoin: 1000, movement: [] },
    treasureWeights: { gem: 1 },
    separateCategories: ['mount'],
  },
]);

const slotRules = combineEncumbrance([{ mode: 'slot', slot: { baseSlots: 9, tiers: [{ label: 'Unhurried', maxSlots: 9, effect: '' }], overMax: 'Rooted' } }]);

const places = (lines: InventoryLine[], extra: Partial<Parameters<typeof packPlaces>[0]> = {}) => packPlaces({ lines, carrierId: 'actor-wenna', mode: 'coin', rules, ...extra });
const rows = (place: { rows: { line: InventoryLine; weight: number }[] } | undefined) => place?.rows.map((r) => [r.line.name, r.weight]);
const bag = (capacityCoin: number) => ({ container: { capacityCoin } });

const pack = () => [
  line('Quilted coat', { equipped: true, weightCoin: 100, details: { slot: 'armour' } }),
  line('Reed spear', { equipped: true, weightCoin: 30, pinned: true, category: 'weapon', details: { slot: 'hand', weapon: {} } }),
  line('Wand', { weightCoin: 4, pinned: true, category: 'wand', details: { charges: { initial: '2d4' } }, chargesLeft: 3 }),
  line('Bone needle', { category: 'gear-small' }),
  line('Sack', { weightCoin: 5, details: bag(200) }),
  line('Backpack', { weightCoin: 20, details: bag(60) }),
  line('Rope', { weightCoin: 25, containerLineId: 'backpack' }),
  line('Rations', { weightCoin: 15, qty: 3, containerLineId: 'backpack', pinned: true }),
  line('Quiver', { weightCoin: 2, details: { container: { capacityCount: 24, holds: ['arrows'] } } }),
  line('Arrows', { weightCoin: 1, qty: 18, stack: 20, category: 'arrows', containerLineId: 'quiver' }),
];

describe('packPlaces', () => {
  // Purpose: the two places at the left are always there, everything stands by name in its own place, a pinned thing
  // and a tiny thing too, and a place weighs what its rows weigh.
  it('puts each thing in its place, by name', () => {
    const { left } = places(pack());
    expect(left.map((p) => [p.kind, p.weight])).toEqual([['worn', 130], ['loose', 4]]);
    expect(rows(left[0])).toEqual([['Quilted coat', 100], ['Reed spear', 30]]);
    expect(rows(left[1])).toEqual([['Bone needle', 0], ['Wand', 4]]);
  });

  // Purpose: an empty pack still has its two places, and no bag.
  it('keeps the two places of an empty pack', () => {
    expect(places([])).toEqual({ left: [{ kind: 'worn', category: null, rows: [], weight: 0 }, { kind: 'loose', category: null, rows: [], weight: 0 }], bags: [] });
  });

  // Purpose: one box a bag, by name with the quiver among them; how full it is stays uncut past its most; a quiver
  // counts things, not weight; an empty bag keeps its box.
  it('gives each bag a box with what it holds of its most', () => {
    const { bags } = places(pack());
    expect(bags.map((b) => [b.container.name, b.holds])).toEqual([
      ['Backpack', { held: 70, of: 60 }],
      ['Quiver', { held: 18, of: 24 }],
      ['Sack', { held: 0, of: 200 }],
    ]);
    expect(rows(bags[0])).toEqual([['Rations', 45], ['Rope', 25]]);
  });

  // Purpose: a bag with no most weighs itself and all in it, a bag in it too.
  it('weighs a bag that has no most with everything in it', () => {
    const { bags } = places([line('Net', { weightCoin: 5, details: { container: {} } }), line('Pouch', { weightCoin: 1, containerLineId: 'net', details: bag(50) }), line('Lead', { weightCoin: 30, containerLineId: 'pouch' })]);
    expect(bags.map((b) => [b.container.name, b.holds, b.weight])).toEqual([['Net', null, 36], ['Pouch', { held: 30, of: 50 }, 31]]);
  });

  // Purpose: with no load tracked nothing weighs, and only a count is left on a bag; in slots the figures are slots.
  it('follows the campaign’s way to track the load', () => {
    const none = places(pack(), { mode: 'none' });
    expect([...none.left, ...none.bags].flatMap((p) => p.rows.map((r) => r.weight)).some((w) => w > 0)).toBe(false);
    expect(none.bags.map((b) => [b.holds, b.weight])).toEqual([[null, 0], [{ held: 18, of: 24 }, 0], [null, 0]]);
    const slots = places([line('Anvil', { weightCoin: 500, slots: 3 })], { mode: 'slot', rules: slotRules });
    expect(rows(slots.left[1])).toEqual([['Anvil', 3]]);
  });

  // Purpose: a thing that waits for the GM is a row in Carried loose by its name, even one put in a bag, and weighs nothing.
  it('lists a thing that waits for the GM as loose, with no weight', () => {
    const { left, bags } = places([...pack(), line('Charm', { weightCoin: 9, approval: 'pending', containerLineId: 'backpack' })]);
    expect(rows(left[1])).toEqual([['Bone needle', 0], ['Charm', 0], ['Wand', 4]]);
    expect(rows(bags[0])!.map(([name]) => name)).not.toContain('Charm');
  });

  // Purpose: by armour worn, what doesn't count is Gear, after the two places; what is not carried is last, by its kind.
  it('ends the left with Gear and what is not carried', () => {
    const { left } = places([...pack(), line('Pearls', { category: 'gem', qty: 6 }), line('Mule', { category: 'mount' })], { mode: 'armour' });
    expect(left.map((p) => [p.kind, p.category])).toEqual([['worn', null], ['loose', null], ['gear', null], ['other', 'mount']]);
    expect(rows(left[1])).toEqual([['Pearls', 6]]);
    expect(rows(left[2])!.map(([name]) => name)).toEqual(['Arrows', 'Bone needle', 'Rations', 'Rope', 'Wand']);
  });

  // Purpose: the kind of a thing whose magic is untold never heads a place on a player's screen (hard rule 5); the GM reads it.
  it('gives no kind for a thing whose type is hidden', () => {
    const unknown = line('Pale foal', { category: 'mount', identified: false });
    expect(places([unknown]).left[2]?.category).toBe('');
    expect(places([unknown], { gm: true }).left[2]?.category).toBe('mount');
  });
});
