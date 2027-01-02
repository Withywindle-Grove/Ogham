// One table of cases for coins taken out of a store (#2268; docs/specs/town.md, TWN10, "Stored"; twn-42, twn-49). It is held
// to by the app's own sum (src/modules/requests/storedCoins.test.ts, storedFee and storedGet) and by the database's
// (supabase/tests/town-2268-stored-coins.test.ts, private.stored_fee and private.stored_get). Invented coins only (hard
// rule 2).
import type { StoredFee } from '../modules/requests/storedCoins.ts';
import type { Coins } from '../modules/requests/townShops.ts';

/** A crown is 10 herons, a heron is 10 bits. */
const TENS = { crown: 100, heron: 10, bit: 1 };
/** Coins that don't divide each other: no coin is a part of every other. */
const ODD = { moon: 7, star: 5, shell: 3 };
/** The least coin is worth more than one of the base. */
const HEAVY = { bar: 500, ring: 25, bead: 5 };

export interface StoredFeeCase {
  says: string;
  worths: Record<string, number>;
  coin: string;
  /** How many of the coins taken out are not free yet. */
  owing: number;
  fee: StoredFee;
  is: Coins;
}
const fee = (says: string, [owing, coin]: [number, string], rule: StoredFee, is: Coins, worths: Record<string, number> = TENS): StoredFeeCase => ({ says, worths, coin, owing, fee: rule, is });

export const STORED_FEE_CASES: StoredFeeCase[] = [
  fee('a share of the coins that are not free, in that coin', [40, 'heron'], { share: 10 }, { heron: 4 }),
  fee('what is less than one of that coin is told in smaller ones', [64, 'heron'], { share: 10 }, { heron: 6, bit: 4 }),
  fee('a part of the least coin is a whole one: rounded up', [101, 'bit'], { share: 3 }, { bit: 4 }),
  fee('any fee is one of the least coin at least', [1, 'bit'], { share: 1 }, { bit: 1 }),
  fee('no fee is told in a dearer coin than the one taken out', [2000, 'bit'], { share: 10 }, { bit: 200 }),
  fee('coins that are all free cost nothing', [0, 'heron'], { share: 10 }, {}),
  fee('and nothing for an amount either', [0, 'heron'], { coins: { bit: 5 } }, {}),
  fee('a place with no fee', [40, 'heron'], null, {}),
  fee('a share of none', [40, 'heron'], { share: 0 }, {}),
  fee('a part of a percent', [1000, 'heron'], { share: 0.5 }, { heron: 5 }),
  fee('a share that a sum in fractions would put one coin too high', [1000, 'bit'], { share: 1.1 }, { bit: 11 }),
  fee('a share of everything takes everything', [40, 'heron'], { share: 100 }, { heron: 40 }),
  fee('and one of more than that no more', [40, 'heron'], { share: 250 }, { heron: 40 }),
  fee('an amount is due once, whatever the number', [40, 'heron'], { coins: { bit: 5 } }, { bit: 5 }),
  fee('an amount in more than one coin', [4, 'crown'], { coins: { crown: 1, bit: 5 } }, { crown: 1, bit: 5 }),
  fee('an amount is never more than the coins that are not free', [3, 'bit'], { coins: { heron: 1 } }, { bit: 3 }),
  fee('the least coin is worth more than one', [7, 'bead'], { share: 10 }, { bead: 1 }, HEAVY),
  fee('no more than there is, where rounding up would take more', [1, 'star'], { share: 90 }, { star: 1 }, ODD),
  fee('999,999,999 of the dearest coin', [999_999_999, 'crown'], { share: 3 }, { crown: 29_999_999, heron: 9, bit: 7 }),
];

export interface StoredGetCase {
  says: string;
  worths: Record<string, number>;
  coin: string;
  count: number;
  /** The fee that is taken: the one worked out, or the GM's own. */
  fee: Coins;
  is: { get: Coins } | { no: 'much' | 'rest' };
}
const get = (says: string, [count, coin]: [number, string], taken: Coins, is: StoredGetCase['is'], worths: Record<string, number> = TENS): StoredGetCase => ({ says, worths, coin, count, fee: taken, is });

export const STORED_GET_CASES: StoredGetCase[] = [
  get('no fee: the same coins', [40, 'heron'], {}, { get: { heron: 40 } }),
  get('the fee comes out of what is taken', [40, 'heron'], { heron: 4 }, { get: { heron: 36 } }),
  get('the rest comes in the next smaller coins', [64, 'heron'], { heron: 6, bit: 4 }, { get: { heron: 57, bit: 6 } }),
  get('a fee in a dearer coin', [40, 'heron'], { crown: 1 }, { get: { heron: 30 } }),
  get('a fee of everything', [40, 'heron'], { crown: 4 }, { get: {} }),
  get('a fee of more than everything', [40, 'heron'], { crown: 4, bit: 1 }, { no: 'much' }),
  get('no coins make the rest', [1, 'star'], { shell: 1 }, { no: 'rest' }, ODD),
  get('999,999,999 of the dearest coin', [999_999_999, 'crown'], { bit: 1 }, { get: { crown: 999_999_998, heron: 9, bit: 9 } }),
];
