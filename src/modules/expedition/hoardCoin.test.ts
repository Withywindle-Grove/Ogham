// The coin of a hoard, from the pack's treasure to what a send puts in a purse (docs/plans/dec-6-the-whole-pack-tab.md,
// row K21; pf-6, pf-24, pf-24a, pk-11, pu-3, pu-5): `hoardRows` reads the rows and `sendOf` adds up what they send, as
// Treasure here does (#1672). Invented coins (crowns, herons, bits), things and places only.
//   Purposes:
//   1. A hoard with coin of one kind sends that coin, as a purse holds it, with the row's words as printed.
//   2. A hoard with coin of several kinds, over several rows, adds each coin up; a row says its coins in the setting's
//      order.
//   3. A hoard with coin and things counts the coin only: a thing, and a thing's worth (`value`), are never coin.
//   4. A hoard with no coin sends none: never a coin at 0.
//   5. Big amounts stay whole numbers (999999).
//   6. The book's words are kept as printed, with the pack's own note where it reads an odd coin word (pk-11).
//   7. What no ruling settles is said, never sent and never guessed: a key that isn't one of the setting's coins, an
//      amount that isn't a whole number of 0 or more.
//   8. Nothing here imports a component.
import { describe, expect, it } from 'vitest';
import type { Denomination } from '../inventory/coinWords.ts';
import { sendOf } from './findSend.ts';
import { hoardRows, type CoinRow, type HoardRow } from './hoard.ts';

const COINS: Denomination[] = [
  { key: 'crown', label: 'crowns', unitName: 'crown', pluralName: 'crowns' },
  { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons' },
  { key: 'bit', label: 'bits' },
];
const ITEMS = new Set(['moon-opal']);
const piece = (text: string) => ({ kind: 'treasure', text });
/** The rows of the hoard a piece opens, at a place with this treasure. */
const rowsAt = (treasure: unknown[], tapped: string): HoardRow[] => hoardRows(piece(tapped), { treasure }, COINS, ITEMS).rows;
const coinRowsOf = (rows: readonly HoardRow[]) => rows.filter((r): r is CoinRow => r.kind === 'coin');
/** The coin that all of these rows put in a purse. */
const coinOf = (rows: readonly HoardRow[]) => sendOf(rows, new Map()).coins;
const NOTE = 'The book prints hn. once and defines no such coin; read as herons.';

describe("a hoard's coin (K21)", () => {
  it('one kind of coin: the amount as a purse holds it, the words as printed', () => {
    const rows = rowsAt([{ text: '40 herons in a sock', coins: { heron: 40 } }], '40 herons in a sock');
    expect(coinOf(rows)).toEqual({ heron: 40 });
    expect(rows).toEqual([{ kind: 'coin', entry: 0, text: '40 herons in a sock', amounts: [{ key: 'heron', amount: 40, words: '40 herons' }], coins: { heron: 40 }, readAs: null, notCoins: [] }]);
  });

  it("several kinds over several rows: each coin added up, a row's coins in the setting's order", () => {
    const treasure = [
      { text: 'A purse of bits and herons', coins: { bit: 7, heron: 3 }, hoard: 'Under the stair' },
      { text: '12 crowns', coins: { crown: 12 }, hoard: 'Under the stair' },
      { text: '40 herons in a sock', coins: { heron: 40 }, hoard: 'Under the stair' },
    ];
    const rows = rowsAt(treasure, '12 crowns');
    expect(coinOf(rows)).toEqual({ crown: 12, heron: 43, bit: 7 });
    expect(coinRowsOf(rows).map((r) => r.amounts.map((a) => a.words))).toEqual([['3 herons', '7 bits'], ['12 crowns'], ['40 herons']]);
    expect(rows.map((r) => r.text)).toEqual(['A purse of bits and herons', '12 crowns', '40 herons in a sock']);
  });

  it("coin and things: the coin only; a thing's worth is never coin (pf-24)", () => {
    const treasure = [
      { text: 'Two moon opals', itemId: 'moon-opal', value: { heron: 30 }, hoard: 'Shelf' },
      { text: 'A reed chest and the herons in it', coins: { heron: 12 }, value: { crown: 1 }, hoard: 'Shelf' },
      { text: 'A tin cup', value: { bit: 2 }, hoard: 'Shelf' },
    ];
    const rows = rowsAt(treasure, 'A tin cup');
    expect(coinOf(rows)).toEqual({ heron: 12 });
    expect(coinRowsOf(rows).map((r) => [r.entry, r.text, r.readAs])).toEqual([[1, 'A reed chest and the herons in it', null]]);
  });

  it('no coin sends none, never a coin at 0', () => {
    expect(coinOf(rowsAt([{ text: 'A tin cup', value: { bit: 2 } }], 'A tin cup'))).toEqual({});
    expect(coinOf(rowsAt([{ text: 'An empty purse', coins: { heron: 0 } }], 'An empty purse'))).toEqual({});
    expect(coinOf(rowsAt([{ text: 'Herons, no bits', coins: { heron: 5, bit: 0 } }], 'Herons, no bits'))).toEqual({ heron: 5 });
    expect(coinOf([])).toEqual({});
  });

  it('big amounts stay whole', () => {
    const rows = rowsAt([{ text: 'A sunken strongbox', coins: { heron: 999999 } }], 'A sunken strongbox');
    expect(coinOf(rows)).toEqual({ heron: 999999 });
    expect(coinRowsOf(rows)[0]!.amounts[0]!.words).toBe('999,999 herons');
  });

  it("keeps the book's words as printed, with the pack's own note (pk-11, pf-24a)", () => {
    const rows = rowsAt([{ text: '200 hn.', coins: { heron: 200 }, coinsReadAs: { printed: 'hn.', note: NOTE } }], '200 hn.');
    expect(coinRowsOf(rows)[0]).toMatchObject({ entry: 0, text: '200 hn.', readAs: { printed: 'hn.', note: NOTE }, amounts: [{ key: 'heron', amount: 200, words: '200 herons' }] });
    expect(coinOf(rows)).toEqual({ heron: 200 });
  });

  it('says, and never sends, what no ruling settles: an unknown coin, an amount not whole', () => {
    const rows = rowsAt([{ text: 'A purse of mixed coin', coins: { crown: 2, zz: 9, heron: 1.5, bit: -4 } }], 'A purse of mixed coin');
    expect(coinOf(rows)).toEqual({ crown: 2 });
    expect([...coinRowsOf(rows)[0]!.notCoins].sort()).toEqual(['bit', 'heron', 'zz']);
    // A hoard whose only coin can't be handed out still says so, with nothing to send.
    const none = rowsAt([{ text: 'Odd coins', coins: { zz: 9 } }], 'Odd coins');
    expect(coinOf(none)).toEqual({});
    expect(coinRowsOf(none)[0]).toMatchObject({ coins: {}, amounts: [], notCoins: ['zz'] });
  });
});

describe('the module', () => {
  it('imports no component', () => {
    const sources = import.meta.glob<string>(['./hoard.ts', './findSend.ts'], { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(sources)).toHaveLength(2);
    for (const source of Object.values(sources)) {
      const imports = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]!);
      for (const path of imports) expect(path).not.toMatch(/\.tsx$|\/app\/|\/ui\/|^react/);
    }
  });
});
