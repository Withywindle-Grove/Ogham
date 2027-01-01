// One table of cases for a change of coins in a town (#2266; docs/specs/town.md, TWN10; twn-50, twn-67). It is held to by
// the app's own sum (src/modules/requests/moneyChanger.test.ts, changeSum) and by the database's
// (supabase/tests/town-2266-change-coins.test.ts, private.change_sum). Invented coins only (hard rule 2).
import type { ChangeSum, NoChange } from '../modules/requests/moneyChanger.ts';

/** A crown is 10 herons, a heron is 10 bits. */
const TENS = { crown: 100, heron: 10, bit: 1 };
/** Coins that don't divide each other: no coin is a part of every other. */
const ODD = { moon: 7, star: 5, shell: 3 };
/** The least coin is worth more than one of the base. */
const HEAVY = { bar: 500, ring: 25, bead: 5 };
/** Two coins of one worth. */
const TWINS = { crown: 100, heron: 10, egret: 10, bit: 1 };

export interface ChangeCoinsCase {
  says: string;
  worths: Record<string, number>;
  from: string;
  count: number;
  into: string;
  /** The fee in percent. */
  share: number;
  sum: ChangeSum | { no: NoChange };
}
const to = (says: string, [count, from]: [number, string], into: string, share: number, fee: ChangeSum['fee'], get: ChangeSum['get'], worths: Record<string, number> = TENS): ChangeCoinsCase =>
  ({ says, worths, from, count, into, share, sum: { give: { [from]: count }, fee, get } });
const none = (says: string, [count, from]: [number, string], into: string, share: number, no: NoChange, worths: Record<string, number> = TENS): ChangeCoinsCase => ({ says, worths, from, count, into, share, sum: { no } });

export const CHANGE_COINS_CASES: ChangeCoinsCase[] = [
  // Up and down, with no fee.
  to('small coins into a dearer one', [100, 'bit'], 'crown', 0, {}, { crown: 1 }),
  to('a dear coin into small ones', [2, 'crown'], 'bit', 0, {}, { bit: 200 }),
  to('what does not divide comes back in the next smaller coins', [1234, 'bit'], 'crown', 0, {}, { crown: 12, heron: 3, bit: 4 }),
  to('a rest that skips a coin', [105, 'bit'], 'crown', 0, {}, { crown: 1, bit: 5 }),
  // The fee.
  to('the fee comes out of what is given', [1000, 'bit'], 'crown', 3, { heron: 3 }, { crown: 9, heron: 7 }),
  to('a part of the least coin is a whole one: rounded up', [101, 'bit'], 'heron', 3, { bit: 4 }, { heron: 9, bit: 7 }),
  to('any fee is one of the least coin at least', [20, 'bit'], 'heron', 1, { bit: 1 }, { heron: 1, bit: 9 }),
  to('a fee that divides is not rounded', [200, 'bit'], 'heron', 1, { bit: 2 }, { heron: 19, bit: 8 }),
  to('the fee is told in coins no dearer than the one asked for', [30, 'crown'], 'heron', 10, { heron: 30 }, { heron: 270 }),
  to('and in more than one coin', [15, 'heron'], 'crown', 10, { heron: 1, bit: 5 }, { crown: 1, heron: 3, bit: 5 }),
  to('a fee of part of a percent', [1000, 'heron'], 'crown', 0.5, { heron: 5 }, { crown: 99, heron: 5 }),
  to('a fee that a sum in fractions would put one coin too high', [1000, 'bit'], 'heron', 1.1, { heron: 1, bit: 1 }, { heron: 98, bit: 9 }),
  // Large sums stay whole.
  to('999,999,999 of the dearest coin', [999_999_999, 'crown'], 'heron', 3, { heron: 299_999_999, bit: 7 }, { heron: 9_699_999_990, bit: 3 }),
  // Other settings.
  to('the least coin is worth more than one', [7, 'bead'], 'ring', 1, { bead: 1 }, { ring: 1, bead: 1 }, HEAVY),
  to('two coins of one worth: the one asked for', [1, 'crown'], 'heron', 0, {}, { heron: 10 }, TWINS),
  to('and the other when that one is asked for', [10, 'egret'], 'heron', 0, {}, { heron: 10 }, TWINS),
  to('a rest takes the first of the two by its key', [115, 'bit'], 'crown', 0, {}, { crown: 1, egret: 1, bit: 5 }, TWINS),
  to('coins that do not divide each other, where some make the rest', [4, 'shell'], 'moon', 0, {}, { moon: 1, star: 1 }, ODD),
  // No sum.
  none('coins that do not divide each other, and none make the rest', [3, 'star'], 'moon', 0, 'rest', ODD),
  none('not one of the coin asked for', [99, 'bit'], 'crown', 0, 'small'),
  none('not one of it once the fee is taken', [100, 'bit'], 'crown', 1, 'small'),
  none('a fee of everything', [100, 'crown'], 'bit', 100, 'small'),
  none('a coin into itself', [5, 'heron'], 'heron', 0, 'coin'),
  none('a coin that the setting does not name', [5, 'pebble'], 'heron', 0, 'coin'),
  none('into a coin that the setting does not name', [5, 'heron'], 'pebble', 0, 'coin'),
];
