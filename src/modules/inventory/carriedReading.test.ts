// One reading of the carried load (EN-4, #1084): every reader asks `readCarried` with the campaign's load rules, and
// none passes the mode or the Carrying treasure switch to the load itself. Purposes, in plain words:
//   Each mode, with the GM's switch unset, on and off, gives the load, its weight, its level's word and its speed:
//   in armour mode the switch decides whether treasure slows the character; in coin and slot mode it changes nothing;
//   with no tracking there is no load.
//   The switch is the character's own: another character's switch never counts.
//   The reading's load is `carrierLoad`'s, so the screens that now ask the reading show what they showed before.
//   Past the max, the level's word is the pack's over-max words, and there is no speed.
//   With slot bands, travel's speed is the slower band's, whatever mode the switch is in; without bands it is none.
//   Travel's speed from the database's load word is read the same way as before (`speedFromTier`, moved here).
// Invented rules, names and numbers only (hard rule 2); weights stay whole numbers (hard rule 8).
import { describe, expect, it } from 'vitest';
import type { EncumbranceMode } from '../../core/campaignSettings.ts';
import { bandedSpeed, campaignLoad, characterLoad, readCarried, speedFromTier } from './carriedReading.ts';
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
  // Expected per mode and switch: Wenna wears the coat and carries rope and 50 moon opals (treasure).
  const table: { mode: EncumbranceMode; gmSwitch: TreasureSwitch; weight: number | null; tier: string | null; speed: number | null; treasure?: boolean }[] = [
    { mode: 'armour', gmSwitch: null, weight: 50, tier: null, speed: 40, treasure: true },
    { mode: 'armour', gmSwitch: true, weight: 50, tier: null, speed: 40, treasure: true },
    { mode: 'armour', gmSwitch: false, weight: 50, tier: null, speed: 50, treasure: false },
    ...switches.map((gmSwitch) => ({ mode: 'coin' as const, gmSwitch, weight: 200, tier: 'Unhurried', speed: 60 })),
    ...switches.map((gmSwitch) => ({ mode: 'slot' as const, gmSwitch, weight: 2, tier: 'Slowed', speed: 20 })),
    ...switches.map((gmSwitch) => ({ mode: 'none' as const, gmSwitch, weight: null, tier: null, speed: null })),
  ];
  for (const row of table) {
    it(`${row.mode} mode, switch ${name(row.gmSwitch)}: weight ${row.weight}, ${row.tier ?? 'no level'}, speed ${row.speed}`, () => {
      const reading = readCarried(characterLoad(rules, row.mode, 'actor-wenna', row.gmSwitch), wenna, 'actor-wenna');
      expect(reading).toMatchObject({ weight: row.weight, tier: row.tier, speed: row.speed, treasureSwitch: row.gmSwitch });
      expect(reading.load.mode).toBe(row.mode);
      if (row.treasure !== undefined) expect(reading.load).toMatchObject({ mode: 'armour', carriesTreasure: row.treasure, treasureSuggested: true });
      // The same load the screens read before, through `carrierLoad`.
      expect(reading.load).toEqual(carrierLoad(wenna, 'actor-wenna', rules, row.mode, row.gmSwitch));
      if (reading.weight !== null) expect(Number.isInteger(reading.weight)).toBe(true);
    });
  }

  it("reads each character's own switch from the campaign's, and another's never counts", () => {
    const osk = wenna.map((l) => ({ ...l, id: `${l.id}-osk`, actorId: 'actor-osk' }));
    const campaign = campaignLoad(rules, 'armour', new Map<string, TreasureSwitch>([['actor-osk', false]]));
    expect(readCarried(campaign, [...wenna, ...osk], 'actor-wenna')).toMatchObject({ treasureSwitch: null, speed: 40 });
    expect(readCarried(campaign, [...wenna, ...osk], 'actor-osk')).toMatchObject({ treasureSwitch: false, speed: 50 });
    // No switches read: every character follows the pack.
    expect(readCarried(campaignLoad(rules, 'armour'), wenna, 'actor-wenna')).toMatchObject({ treasureSwitch: null, speed: 40 });
  });

  it("past the max, the level's word is the pack's over-max words and there is no speed", () => {
    const heavy = [...wenna, line('Bog-iron anvil', { weightCoin: 900, slots: 9 })];
    expect(readCarried(characterLoad(rules, 'coin', 'actor-wenna', null), heavy, 'actor-wenna')).toMatchObject({ weight: 1100, tier: 'Burdened', speed: null });
    expect(readCarried(characterLoad(rules, 'slot', 'actor-wenna', null), heavy, 'actor-wenna')).toMatchObject({ weight: 11, tier: 'Burdened', speed: null });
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
    expect(bandedSpeed(banded, [rope()], 'actor-wenna')).toBe(50);
    expect(bandedSpeed(banded, [coat(), line('Tent', { slots: 7 })], 'actor-wenna')).toBe(15);
    expect(bandedSpeed(rules, wenna, 'actor-wenna')).toBeNull();
  });

  it("reads the database's load word as before: a level's movement, or armour's move", () => {
    expect(speedFromTier(rules, 'coin', 'Laden')).toBe(30);
    expect(speedFromTier(rules, 'slot', 'Unhurried')).toBe(60);
    expect(speedFromTier(rules, 'armour', 'Move 50 paces')).toBe(50);
    expect(speedFromTier(rules, 'coin', null)).toBeNull();
    expect(speedFromTier(rules, 'none', 'Laden')).toBeNull();
  });
});
