// The one case table of coin in slots and of the score that moves the limit (spec pack-tab, PKT11; pkb-40; #1872; cs-36):
// each case is one character with one thing (1 slot, 50 weight), a purse and scores, in one setting and mode, with the load
// the app counts and the level's word. The app's reading runs it in src/modules/inventory/coinSlots.test.ts;
// src/testing/scenarios/coinInSlots.scenario.ts runs it on the stand-in and on the real database
// (private.load_tier_words), so the copies can't part. Invented rules and numbers only (hard rule 2).
import type { EncumbranceMode } from '../core/campaignSettings.ts';

const LEVELS = {
  slot: {
    tiers: [
      { label: 'Free-handed', maxSlots: 2, movement: '40 ft' },
      { label: 'Full-handed', maxSlots: 4, movement: '20 ft' },
    ],
    overMax: 'Rooted',
  },
  coin: {
    maxLoadCoin: 200,
    tiers: [
      { label: 'Nimble', max: 100, movement: '40 ft' },
      { label: 'Laden', max: 200, movement: '30 ft' },
    ],
    overMax: 'Cannot budge',
  },
  armour: { maxLoadCoin: 60, movement: [{ armour: 'none', withoutTreasure: '120 ft', withTreasure: '90 ft' }], armourTypes: {} },
};
const COUNTED = { ...LEVELS, slot: { ...LEVELS.slot, coinsPerSlot: 100 } };
/** Out of order, with a second row for 13, and two rows with a part that is not whole. */
const TABLE = [
  { min: 16, add: 2 },
  { min: 13, add: 1 },
  { min: 13, add: 9 },
  { min: 5, add: -1 },
  { min: 18, add: 0.5 },
  { min: 17.5, add: 9 },
];

export const COIN_SLOT_RULES = {
  /** Coin takes slots, and no score counts. */
  slots: COUNTED,
  /** The same levels, and coin takes no slot. */
  plain: LEVELS,
  /** A number of coins that is no count: read as if it weren't there. */
  bad: { ...LEVELS, slot: { ...LEVELS.slot, coinsPerSlot: 0 } },
  /** Coin takes slots, and a score of GRIT (blanks around it in the pack) moves the limit. */
  score: { ...COUNTED, scoreLimit: { ability: ' GRIT ', table: TABLE } },
  /** The rule switched off by an empty table. */
  off: { ...COUNTED, scoreLimit: { ability: 'GRIT', table: [] } },
  /** An ability named like a part every object has. */
  odd: { ...COUNTED, scoreLimit: { ability: 'constructor', table: [{ min: 0, add: 2 }] } },
};

export interface CoinSlotCase {
  what: string;
  mode: EncumbranceMode;
  rules: keyof typeof COIN_SLOT_RULES;
  coins: Record<string, number>;
  fields?: Record<string, unknown>;
  /** The scores kept at creation. */
  made?: Record<string, unknown>;
  load: number;
  word: string;
}

const inSlots = (herons: number, load: number, word: string): CoinSlotCase => ({ what: `${herons} coins at 100 a slot`, mode: 'slot', rules: 'slots', coins: { heron: herons }, load, word });
const withGrit = (grit: number, herons: number, load: number, word: string): CoinSlotCase => ({ what: `a score of ${grit} with ${herons} coins`, mode: 'slot', rules: 'score', coins: { heron: herons }, fields: { grit }, load, word });

export const COIN_SLOT_CASES: CoinSlotCase[] = [
  inSlots(0, 1, 'Free-handed'),
  inSlots(1, 2, 'Free-handed'),
  inSlots(99, 2, 'Free-handed'),
  inSlots(100, 2, 'Free-handed'),
  inSlots(101, 3, 'Full-handed'),
  inSlots(300, 4, 'Full-handed'),
  inSlots(301, 5, 'Rooted'),
  inSlots(999_999, 10_001, 'Rooted'),
  { what: 'two kinds of coin, counted together', mode: 'slot', rules: 'slots', coins: { heron: 60, bit: 40 }, load: 2, word: 'Free-handed' },
  { what: 'no number of coins for a slot', mode: 'slot', rules: 'plain', coins: { heron: 999_999 }, load: 1, word: 'Free-handed' },
  { what: '0 coins for a slot', mode: 'slot', rules: 'bad', coins: { heron: 999_999 }, load: 1, word: 'Free-handed' },
  // With no score the limits are 2 and 4; the cases stand on both sides of each limit the score gives.
  withGrit(4, 100, 2, 'Free-handed'),
  withGrit(4, 101, 3, 'Full-handed'),
  withGrit(5, 100, 2, 'Full-handed'),
  withGrit(12, 201, 4, 'Rooted'),
  withGrit(13, 200, 3, 'Free-handed'),
  withGrit(13, 201, 4, 'Full-handed'),
  withGrit(15, 300, 4, 'Full-handed'),
  withGrit(16, 300, 4, 'Free-handed'),
  withGrit(16, 501, 7, 'Rooted'),
  withGrit(18, 300, 4, 'Free-handed'),
  withGrit(18, 301, 5, 'Full-handed'),
  { what: 'no score written down', mode: 'slot', rules: 'score', coins: { heron: 101 }, load: 3, word: 'Full-handed' },
  { what: 'the score kept at creation', mode: 'slot', rules: 'score', coins: { heron: 300 }, made: { GRIT: 16 }, load: 4, word: 'Free-handed' },
  { what: "the sheet's field over the score kept at creation", mode: 'slot', rules: 'score', coins: { heron: 300 }, fields: { grit: 4 }, made: { GRIT: 16 }, load: 4, word: 'Full-handed' },
  { what: 'a field with words, not a number, over the score kept at creation', mode: 'slot', rules: 'score', coins: { heron: 300 }, fields: { grit: '4' }, made: { GRIT: 16 }, load: 4, word: 'Free-handed' },
  { what: 'an empty table', mode: 'slot', rules: 'off', coins: { heron: 101 }, fields: { grit: 16 }, load: 3, word: 'Full-handed' },
  { what: 'an ability no character has', mode: 'slot', rules: 'odd', coins: { heron: 101 }, made: { GRIT: 16 }, load: 3, word: 'Full-handed' },
  // By weight and by armour, coin counts one a coin as before; the score moves those limits too.
  { what: 'coin mode, at a limit', mode: 'coin', rules: 'slots', coins: { heron: 50 }, load: 100, word: 'Nimble' },
  { what: 'coin mode, past a limit', mode: 'coin', rules: 'slots', coins: { heron: 51 }, load: 101, word: 'Laden' },
  { what: 'coin mode, a limit moved by the score', mode: 'coin', rules: 'score', coins: { heron: 52 }, fields: { grit: 16 }, load: 102, word: 'Nimble' },
  { what: 'coin mode, past the most the score gives', mode: 'coin', rules: 'score', coins: { heron: 153 }, fields: { grit: 16 }, load: 203, word: 'Cannot budge' },
  { what: 'armour mode, at the most', mode: 'armour', rules: 'slots', coins: { heron: 60 }, load: 60, word: 'Move 90 ft' },
  { what: 'armour mode, past the most', mode: 'armour', rules: 'slots', coins: { heron: 61 }, load: 61, word: 'Over the limit' },
  { what: 'armour mode, the most moved by the score', mode: 'armour', rules: 'score', coins: { heron: 61 }, fields: { grit: 13 }, load: 61, word: 'Move 90 ft' },
];
