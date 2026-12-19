// "This carrier's load" (spec carrier-load, C-D1, seam 1): the one function every screen asks for a carrier's load. It
// picks the carrier's own lines (approved only, none kept apart), the armour worn and the GM's Carrying treasure
// switch. Purposes, in plain words:
//   In armour mode the GM's switch decides whether treasure counts: on, off, or unset (null follows the pack), with
//   treasure in the pack and without; the treasure's weight is the same either way.
//   The move follows the armour worn: light and heavy rows.
//   A one-off waiting for the GM's approval counts for nothing, as on the Pack tab.
//   An animal kept apart counts for nothing, its barding included.
//   Another carrier's lines are left out, from a pack of the whole campaign.
//   In slot and coin mode the answer is `carriedLoad`'s own, the switch changing nothing.
// Invented rules, names and numbers only (hard rule 2); the load stays a whole number (hard rule 8).
import { describe, expect, it } from 'vitest';
import { carriedLoad, combineEncumbrance, toLoadLine } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { carrierLoad, isSeparate } from './packView.ts';

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`,
  campaignId: 'campaign-reedmouth',
  actorId: 'actor-wren',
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
    armour: {
      maxLoadCoin: 999,
      movement: [
        { armour: 'none', withoutTreasure: '7 paces', withTreasure: '5 paces' },
        { armour: 'light', withoutTreasure: '5 paces', withTreasure: '4 paces' },
        { armour: 'heavy', withoutTreasure: '4 paces', withTreasure: '3 paces' },
      ],
      armourTypes: { padded: 'light', plated: 'heavy' },
    },
    coin: {
      maxLoadCoin: 1000,
      tiers: [
        { label: 'Easy', max: 300, effect: 'Full pace' },
        { label: 'Loaded', max: 1000, effect: 'Slower' },
      ],
      overMax: 'Stuck',
    },
    slot: { baseSlots: 10, tiers: [{ label: 'Nimble', maxSlots: 5, effect: 'Full pace' }, { label: 'Burdened', maxSlots: 10, effect: 'Slower' }], overMax: 'Stuck' },
    treasureWeights: { gem: 1 },
    separateCategories: ['animal'],
  },
]);

const quilt = () => line('Quilted reed coat', { category: 'armour', equipped: true, weightCoin: 100, slots: 1, details: { armourType: 'padded' } });
const plate = () => line('Bog-iron plates', { category: 'armour', equipped: true, weightCoin: 400, slots: 2, details: { armourType: 'plated' } });
const pearls = (qty = 50) => line('Moon pearl', { category: 'gem', qty, weightCoin: 1 });
const rope = () => line('Reed rope', { weightCoin: 50, slots: 1 });

describe("this carrier's load (C-D1)", () => {
  describe('armour mode: the GM\'s Carrying treasure switch, with and without treasure', () => {
    const cases = [
      { treasure: false, gmSwitch: null, carries: false, move: '5 paces' },
      { treasure: false, gmSwitch: true, carries: true, move: '4 paces' },
      { treasure: false, gmSwitch: false, carries: false, move: '5 paces' },
      { treasure: true, gmSwitch: null, carries: true, move: '4 paces' },
      { treasure: true, gmSwitch: true, carries: true, move: '4 paces' },
      { treasure: true, gmSwitch: false, carries: false, move: '5 paces' },
    ] as const;
    for (const c of cases) {
      it(`${c.treasure ? 'with' : 'without'} treasure, switch ${c.gmSwitch === null ? 'unset' : c.gmSwitch ? 'on' : 'off'}: ${c.carries ? 'carrying' : 'not carrying'}, ${c.move}`, () => {
        const lines = [quilt(), rope(), ...(c.treasure ? [pearls()] : [])];
        const load = carrierLoad(lines, 'actor-wren', rules, 'armour', c.gmSwitch, null);
        expect(load).toMatchObject({ mode: 'armour', carriesTreasure: c.carries, treasureSuggested: c.treasure, movement: c.move, load: c.treasure ? 50 : 0 });
      });
    }
  });

  // FB-13 (#1411; Francis, 19 Dec: "Coins are treasure"): in armour mode the carrier's own coin is treasure, so coin
  // alone suggests Carrying treasure; the GM's switch still wins when set (eq-3).
  describe('armour mode: coins are treasure (FB-13)', () => {
    const cases = [
      { coins: 0, gmSwitch: null, suggested: false, carries: false, move: '5 paces' },
      { coins: 1, gmSwitch: null, suggested: true, carries: true, move: '4 paces' },
      { coins: 999, gmSwitch: null, suggested: true, carries: true, move: '4 paces' },
      { coins: 999, gmSwitch: false, suggested: true, carries: false, move: '5 paces' },
      { coins: 0, gmSwitch: true, suggested: false, carries: true, move: '4 paces' },
    ] as const;
    for (const c of cases) {
      // Purpose: a purse of this many coins, no treasure line, and this switch gives this suggestion and this move.
      it(`${c.coins} coins and no treasure line, switch ${c.gmSwitch === null ? 'unset' : c.gmSwitch ? 'on' : 'off'}: ${c.carries ? 'carrying' : 'not carrying'}, ${c.move}`, () => {
        const load = carrierLoad([quilt(), rope()], 'actor-wren', rules, 'armour', c.gmSwitch, { heron: c.coins });
        expect(load).toMatchObject({ mode: 'armour', treasureSuggested: c.suggested, carriesTreasure: c.carries, movement: c.move, load: c.coins });
      });
    }
  });

  it('the move follows the heaviest armour worn: heavy over light', () => {
    expect(carrierLoad([quilt(), plate()], 'actor-wren', rules, 'armour', null, null)).toMatchObject({ movement: '4 paces' });
    expect(carrierLoad([plate(), pearls()], 'actor-wren', rules, 'armour', null, null)).toMatchObject({ movement: '3 paces' });
    // Armour carried, not worn, gives no row of its own.
    expect(carrierLoad([{ ...plate(), equipped: false }], 'actor-wren', rules, 'armour', null, null)).toMatchObject({ movement: '7 paces' });
  });

  it("a one-off waiting for the GM's approval counts for nothing", () => {
    const waiting = [quilt(), { ...pearls(), approval: 'pending' as const }, { ...plate(), approval: 'pending' as const }];
    expect(carrierLoad(waiting, 'actor-wren', rules, 'armour', null, null)).toMatchObject({ load: 0, treasureSuggested: false, carriesTreasure: false, movement: '5 paces' });
    const heavy = [rope(), { ...rope(), weightCoin: 900, approval: 'pending' as const }];
    expect(carrierLoad(heavy, 'actor-wren', rules, 'coin', null, null)).toMatchObject({ load: 50 });
  });

  it('an animal kept apart counts for nothing, its barding included', () => {
    const mule = line('Barded mule', { category: 'animal', equipped: true, weightCoin: 900, slots: 9, details: { armourType: 'plated' } });
    expect(carrierLoad([quilt(), mule], 'actor-wren', rules, 'armour', null, null)).toMatchObject({ movement: '5 paces' });
    expect(carrierLoad([rope(), mule], 'actor-wren', rules, 'coin', null, null)).toMatchObject({ load: 50 });
    expect(carrierLoad([rope(), mule], 'actor-wren', rules, 'slot', null, null)).toMatchObject({ load: 1 });
  });

  it("another carrier's lines are left out of a pack of the whole campaign", () => {
    const theirs = [{ ...plate(), actorId: 'actor-osk' }, { ...pearls(500), actorId: 'actor-osk' }, { ...rope(), actorId: null }];
    expect(carrierLoad([quilt(), ...theirs], 'actor-wren', rules, 'armour', null, null)).toMatchObject({ load: 0, carriesTreasure: false, movement: '5 paces' });
    expect(carrierLoad([quilt(), ...theirs], 'actor-osk', rules, 'armour', null, null)).toMatchObject({ load: 500, carriesTreasure: true, movement: '3 paces' });
  });

  it("slot and coin mode give carriedLoad's own answers, whatever the switch", () => {
    const mule = line('Pack mule', { category: 'animal', weightCoin: 900, slots: 9 });
    const lines = [quilt(), rope(), pearls(), mule, { ...rope(), approval: 'pending' as const }, { ...plate(), actorId: 'actor-osk' }];
    const own = lines.filter((l) => l.actorId === 'actor-wren' && l.approval === 'approved' && !isSeparate(l, rules)).map(toLoadLine);
    for (const mode of ['slot', 'coin'] as const) {
      const expected = carriedLoad(own, rules, mode);
      for (const gmSwitch of [null, true, false]) expect(carrierLoad(lines, 'actor-wren', rules, mode, gmSwitch, null)).toEqual(expected);
      expect(Number.isInteger((expected as { load: number }).load)).toBe(true);
    }
  });

  it('with no rule for the mode, there is no load', () => {
    expect(carrierLoad([quilt(), pearls()], 'actor-wren', rules, 'none', true, null)).toEqual({ mode: 'none' });
  });

  // Purpose (FB-11, #1399): the purse asked for is the carrier's own, one weight a coin; the Party stash's things and
  // coin are nobody's load, so a stash beside the carrier changes nothing.
  it("counts the carrier's own purse, one weight a coin, and nothing of the stash's", () => {
    const stashed = { ...rope(), actorId: null, locationId: 'place-stash', weightCoin: 300 };
    expect(carrierLoad([rope(), stashed], 'actor-wren', rules, 'coin', null, { heron: 240, bit: 10 })).toMatchObject({ load: 300, coins: 250, tier: { label: 'Easy' } });
    expect(carrierLoad([rope(), stashed], 'actor-wren', rules, 'coin', null, null)).toMatchObject({ load: 50 });
  });
});
