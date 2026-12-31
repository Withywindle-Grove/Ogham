// One reading of the carried load (#1084): every reader asks `readCarried` with the campaign's load rules, and
// none passes the mode or the Carrying treasure switch to the load itself. Purposes, in plain words:
//   Each mode, with the GM's switch unset, on and off, and with no purse, an empty purse and coin, gives the load, its
//   weight, its level's word and its speed: in armour mode the switch decides whether treasure slows the character; in
//   coin and slot mode it changes nothing; coin weighs one each in coin and armour mode, and in slot mode takes a slot
//   for each 100 or part of 100, as this setting says (more cases: coinSlots.test.ts); with no tracking there is no load.
//   In armour mode, carried coin alone is treasure: it slows a character who has no other treasure.
//   The switch is the character's own: another character's switch never counts.
//   The reading's load is `carrierLoad`'s, so the screens that now ask the reading show what they showed before.
//   Past the max, the level's word is the pack's over-max words, and there is no speed.
//   With slot bands, travel's speed is the slower band's, whatever mode the switch is in; without bands it is none.
//   Travel's speed from the database's load word is read the same way as before (`speedFromTier`, moved here).
// Invented rules, names and numbers only (hard rule 2); weights stay whole numbers (hard rule 8).
import { describe, expect, it } from 'vitest';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { bandedSpeed, campaignLoad, carriedSpeed, characterLoad, readCarried, speedFromTier, wordLeavesSpeedOpen } from './carriedReading.ts';
import { combineEncumbrance } from './encumbrance.ts';
import type { InventoryLine } from './inventory.ts';
import { carrierLoad } from './packView.ts';
import type { TreasureSwitch } from './treasureSwitch.ts';

let next = 0;
const line = (name: string, extra: Partial<InventoryLine> = {}): InventoryLine => ({
  id: `line-${++next}`,
  campaignId: 'campaign-reedmouth',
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
    armour: {
      maxLoadCoin: 999,
      movement: [
        { armour: 'none', withoutTreasure: '70 paces', withTreasure: '50 paces' },
        { armour: 'light', withoutTreasure: '50 paces', withTreasure: '40 paces' },
      ],
      armourTypes: { quilted: 'light' },
    },
    coin: {
      maxLoadCoin: 1000,
      tiers: [
        { label: 'Unhurried', max: 300, effect: 'Full pace', movement: '60 paces' },
        { label: 'Laden', max: 1000, effect: 'Slower', movement: '30 paces' },
      ],
      overMax: 'Burdened',
    },
    slot: {
      baseSlots: 10,
      coinsPerSlot: 100,
      tiers: [
        { label: 'Unhurried', maxSlots: 1, effect: 'Full pace', movement: '60 paces' },
        { label: 'Slowed', maxSlots: 10, effect: 'Slower', movement: '20 paces' },
      ],
      overMax: 'Burdened',
    },
    treasureWeights: { gem: 1 },
    separateCategories: ['animal'],
  },
]);

const coat = () => line('Quilted coat', { category: 'armour', equipped: true, weightCoin: 100, slots: 1, details: { armourType: 'quilted' } });
const rope = () => line('Marsh rope', { weightCoin: 50, slots: 1 });
const opals = () => line('Moon opal', { category: 'gem', qty: 50, weightCoin: 1 });
const wenna = [coat(), rope(), opals()];

const switches: readonly TreasureSwitch[] = [null, true, false];
const name = (s: TreasureSwitch) => (s === null ? 'unset' : s ? 'on' : 'off');

describe('one reading of the carried load (EN-4)', () => {
  // Expected per mode, switch and purse: Wenna wears the coat and carries rope and 50 moon opals (treasure).
  const purses: { purseName: string; purse: Record<string, number> | null; coins: number }[] = [
    { purseName: 'no purse', purse: null, coins: 0 },
    { purseName: 'an empty purse', purse: {}, coins: 0 },
    { purseName: '150 coins', purse: { crown: 100, bit: 50 }, coins: 150 },
  ];
  type Row = { mode: EncumbranceMode; gmSwitch: TreasureSwitch; weight: number | null; tier: string | null; speed: number | null; treasure?: boolean };
  const expected = (mode: EncumbranceMode, gmSwitch: TreasureSwitch, coins: number): Row => {
    if (mode === 'armour') return { mode, gmSwitch, weight: 50 + coins, tier: null, speed: gmSwitch === false ? 50 : 40, treasure: gmSwitch !== false };
    if (mode === 'coin') return { mode, gmSwitch, weight: 200 + coins, tier: coins ? 'Laden' : 'Unhurried', speed: coins ? 30 : 60 };
    // 150 coins at 100 a slot take 2 slots.
    if (mode === 'slot') return { mode, gmSwitch, weight: coins ? 4 : 2, tier: 'Slowed', speed: 20 };
    return { mode, gmSwitch, weight: null, tier: null, speed: null };
  };
  const modes: readonly EncumbranceMode[] = ['armour', 'coin', 'slot', 'none'];
  const table = modes.flatMap((mode) => switches.flatMap((gmSwitch) => purses.map((p) => ({ ...p, ...expected(mode, gmSwitch, p.coins) }))));
  for (const row of table) {
    it(`${row.mode} mode, switch ${name(row.gmSwitch)}, ${row.purseName}: weight ${row.weight}, ${row.tier ?? 'no level'}, speed ${row.speed}`, () => {
      const reading = readCarried({ campaign: characterLoad(rules, row.mode, 'actor-wenna', row.gmSwitch), lines: wenna, carrierId: 'actor-wenna', purse: row.purse, scores: null });
      expect(reading).toMatchObject({ weight: row.weight, tier: row.tier, speed: row.speed, treasureSwitch: row.gmSwitch });
      expect(reading.load.mode).toBe(row.mode);
      if (row.treasure !== undefined) expect(reading.load).toMatchObject({ mode: 'armour', carriesTreasure: row.treasure, treasureSuggested: true });
      // The same load the screens read before, through `carrierLoad`.
      expect(reading.load).toEqual(carrierLoad(wenna, 'actor-wenna', rules, row.mode, row.gmSwitch, row.purse));
      if (reading.weight !== null) expect(Number.isInteger(reading.weight)).toBe(true);
    });
  }

  it('in armour mode, coin alone is treasure and slows a character with no other treasure', () => {
    const campaign = characterLoad(rules, 'armour', 'actor-wenna', null);
    const lines = [coat()];
    expect(readCarried({ campaign, lines, carrierId: 'actor-wenna', purse: null, scores: null })).toMatchObject({ weight: 0, speed: 50 });
    expect(readCarried({ campaign, lines, carrierId: 'actor-wenna', purse: { bit: 1 }, scores: null })).toMatchObject({ weight: 1, speed: 40 });
  });

  it("reads each character's own switch from the campaign's, and another's never counts", () => {
    const osk = wenna.map((l) => ({ ...l, id: `${l.id}-osk`, actorId: 'actor-osk' }));
    const campaign = campaignLoad(rules, 'armour', new Map<string, TreasureSwitch>([['actor-osk', false]]));
    const lines = [...wenna, ...osk];
    expect(readCarried({ campaign, lines, carrierId: 'actor-wenna', purse: null, scores: null })).toMatchObject({ treasureSwitch: null, speed: 40 });
    expect(readCarried({ campaign, lines, carrierId: 'actor-osk', purse: null, scores: null })).toMatchObject({ treasureSwitch: false, speed: 50 });
    // No switches read: every character follows the pack.
    expect(readCarried({ campaign: campaignLoad(rules, 'armour'), lines: wenna, carrierId: 'actor-wenna', purse: null, scores: null })).toMatchObject({ treasureSwitch: null, speed: 40 });
  });

  it("past the max, the level's word is the pack's over-max words and there is no speed", () => {
    const heavy = [...wenna, line('Bog-iron anvil', { weightCoin: 900, slots: 9 })];
    const read = (mode: EncumbranceMode) => readCarried({ campaign: characterLoad(rules, mode, 'actor-wenna', null), lines: heavy, carrierId: 'actor-wenna', purse: null, scores: null });
    expect(read('coin')).toMatchObject({ weight: 1100, tier: 'Burdened', speed: null });
    expect(read('slot')).toMatchObject({ weight: 11, tier: 'Burdened', speed: null });
  });
});

describe("travel's speeds from the one reading", () => {
  const banded = combineEncumbrance([
    {
      mode: 'slot',
      slot: {
        baseSlots: 4,
        bands: {
          equipped: [
            { maxSlots: 2, speed: 50 },
            { maxSlots: 4, speed: 25 },
          ],
          stowed: [
            { maxSlots: 5, speed: 50 },
            { maxSlots: 9, speed: 15 },
          ],
        },
        combine: 'slowest',
        overMax: 'Burdened',
      },
    },
  ]);

  it("with slot bands, a character's speed is the slower band's; without bands, none", () => {
    const reads = (lines: InventoryLine[]) => ({ lines, purses: null, scores: null });
    expect(bandedSpeed(banded, reads([rope()]), 'actor-wenna')).toBe(50);
    expect(bandedSpeed(banded, reads([coat(), line('Tent', { slots: 7 })]), 'actor-wenna')).toBe(15);
    expect(bandedSpeed(rules, reads(wenna), 'actor-wenna')).toBeNull();
  });

  it("reads the database's load word as before: a level's movement, or armour's move", () => {
    expect(speedFromTier(rules, 'coin', 'Laden')).toBe(30);
    expect(speedFromTier(rules, 'slot', 'Unhurried')).toBe(60);
    expect(speedFromTier(rules, 'armour', 'Move 50 paces')).toBe(50);
    expect(speedFromTier(rules, 'coin', null)).toBeNull();
    expect(speedFromTier(rules, 'none', 'Laden')).toBeNull();
  });

  // Purpose (#1020): the word fits two levels with no name; where their speeds differ it gives none, never the first
  // level's, and the load tells it; where they are the same, or one level alone has no name, the word is enough.
  it('a word that fits two levels leaves the speed open, and the load tells it', () => {
    const levels = (...tiers: [string, number, string][]) => combineEncumbrance([{ mode: 'slot', slot: { tiers: tiers.map(([label, maxSlots, movement]) => ({ label, maxSlots, movement, effect: '' })) } }]);
    const two = levels(['Spry', 2, '60 paces'], ['', 4, '45 paces'], ['', 9, '20 paces']);
    expect(wordLeavesSpeedOpen(two, 'slot', '')).toBe(true);
    expect(wordLeavesSpeedOpen(two, 'slot', 'Spry')).toBe(false);
    expect(wordLeavesSpeedOpen(two, 'slot', null)).toBe(false);
    expect(speedFromTier(two, 'slot', '')).toBeNull();
    expect(speedFromTier(two, 'slot', 'Spry')).toBe(60);
    const reads = (slots: number) => ({ lines: [line('Tent', { slots })], purses: null, scores: null });
    expect(carriedSpeed(two, 'slot', reads(4), 'actor-wenna')).toBe(45);
    expect(carriedSpeed(two, 'slot', reads(7), 'actor-wenna')).toBe(20);
    expect(carriedSpeed(two, 'slot', { ...reads(7), lines: null }, 'actor-wenna')).toBeNull();
    expect(speedFromTier(levels(['Spry', 2, '60 paces'], ['', 9, '20 paces']), 'slot', '')).toBe(20);
    expect(speedFromTier(levels(['', 4, '45 paces'], ['', 9, '45 paces']), 'slot', '')).toBe(45);
  });

  // Purpose (#1020): by weight coin always counts, so a purse that was not read leaves the speed unknown.
  it('by weight, a load without its purse is not known', () => {
    const coin = combineEncumbrance([{ mode: 'coin', coin: { maxLoadCoin: 900, tiers: [{ label: '', max: 300, movement: '45 paces' }, { label: '', max: 900, movement: '20 paces' }] } }]);
    const reads = { lines: [line('Tent', { weightCoin: 200 })], scores: null };
    expect(carriedSpeed(coin, 'coin', { ...reads, purses: null }, 'actor-wenna')).toBeNull();
    expect(carriedSpeed(coin, 'coin', { ...reads, purses: new Map([['actor-wenna', {}]]) }, 'actor-wenna')).toBe(45);
    expect(carriedSpeed(coin, 'coin', { ...reads, purses: new Map([['actor-wenna', { heron: 150 }]]) }, 'actor-wenna')).toBe(20);
  });
});
