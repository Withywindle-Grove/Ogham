// The coin line's words (December step 6, piece c, the words only; docs/plans/dec-6-purse.md, "Words").
// Invented coins only: crowns, herons, bits.
import { describe, expect, it } from 'vitest';
import { coinsOf } from '../characters/startingGear.ts';
import { amountWords, coinLine, denominationsOf, inCoins, metalHeld, priceText, worthWords, type Denomination } from './coinWords.ts';

const crowns: Denomination = { key: 'cr', label: 'crowns' };
const herons: Denomination = { key: 'he', label: 'herons' };
const bits: Denomination = { key: 'bi', label: 'bits' };
const fen = [crowns, herons, bits];
const heron: Denomination = { key: 'he', label: 'herons', unitName: 'heron', pluralName: 'herons' };
const named: Denomination[] = [{ key: 'cr', label: 'crowns', unitName: 'crown', pluralName: 'crowns' }, heron];

describe('the coin line', () => {
  // Purpose: three denominations with amounts read in the setting's order, joined by commas.
  it('names each coin the purse holds, in the setting’s order', () => {
    expect(coinLine(fen, { bi: 4, cr: 12, he: 30 })).toBe('12 crowns, 30 herons, 4 bits');
  });

  // Purpose: a denomination the purse has none of is left out of the line.
  it('leaves out a coin at zero or missing', () => {
    expect(coinLine(fen, { cr: 12, he: 0, bi: 4 })).toBe('12 crowns, 4 bits');
    expect(coinLine(fen, { he: 30 })).toBe('30 herons');
  });

  // Purpose: a purse with nothing in it reads "No coin".
  it('reads "No coin" when every amount is zero, or the purse is empty', () => {
    expect(coinLine(fen, { cr: 0, he: 0, bi: 0 })).toBe('No coin');
    expect(coinLine(fen, {})).toBe('No coin');
  });

  // Purpose: with no purse at all (none given, or not the shape a purse has), the line reads "No coin".
  it('reads "No coin" with no purse', () => {
    expect(coinLine(fen, null)).toBe('No coin');
    expect(coinLine(fen, undefined)).toBe('No coin');
    expect(coinLine(fen, [12, 30])).toBe('No coin');
    expect(coinLine(fen, 'twelve crowns')).toBe('No coin');
  });

  // Purpose: one coin reads in the singular where the setting gives a singular.
  it('uses the setting’s singular for one coin', () => {
    expect(coinLine(named, { cr: 1, he: 2 })).toBe('1 crown, 2 herons');
  });

  // Purpose: a setting that lists its coins in an unusual order (smallest first) keeps that order.
  it('keeps an unusual order as the setting lists it', () => {
    expect(coinLine([bits, crowns, herons], { cr: 12, he: 30, bi: 4 })).toBe('4 bits, 12 crowns, 30 herons');
  });

  // Purpose: a long coin name is printed whole, never cut.
  it('never cuts a long coin name', () => {
    const long: Denomination = { key: 'lw', label: 'Lantern Warden’s silver-rimmed marsh tokens of the Old Fen Toll' };
    expect(coinLine([long, bits], { lw: 999, bi: 1 })).toBe('999 Lantern Warden’s silver-rimmed marsh tokens of the Old Fen Toll, 1 bits');
  });

  // Purpose: a setting that names no coins invents none; its purse's coin shows under its keys as written, and an empty purse reads "No coin" (lead's ruling, 2026-11-13).
  it('shows coin as written when the setting names no coins, and "No coin" only for an empty purse', () => {
    expect(coinLine([], { cr: 12 })).toBe('12 cr');
    expect(coinLine([], {})).toBe('No coin');
  });

  // Purpose: coin under a key the setting doesn't list shows after the listed coins, as written (lead's ruling, 2026-11-13).
  it('shows listed and unlisted coin together, the unlisted after', () => {
    expect(coinLine(fen, { zz: 7, cr: 12 })).toBe('12 crowns, 7 zz');
  });

  // Purpose: a purse holding only unlisted coin never reads empty.
  it('shows unlisted coin alone rather than "No coin"', () => {
    expect(coinLine(fen, { zz: 7 })).toBe('7 zz');
  });

  // Purpose: an unlisted coin at zero is left out like any other.
  it('leaves out an unlisted coin at zero', () => {
    expect(coinLine(fen, { cr: 2, zz: 0 })).toBe('2 crowns');
    expect(coinLine(fen, { zz: 0 })).toBe('No coin');
  });

  // Purpose: thousands print with a comma, as the Pack tab prints "1,200".
  it('prints thousands with a comma', () => {
    expect(coinLine(fen, { cr: 12000, bi: 1200 })).toBe('12,000 crowns, 1,200 bits');
  });

  // Purpose: a key the setting lists twice is printed once.
  it('prints a key the setting lists twice once', () => {
    expect(coinLine([crowns, herons, { key: 'cr', label: 'crowns again' }], { cr: 3, he: 1 })).toBe('3 crowns, 1 herons');
  });

  // Purpose: a fraction, a negative or a non-number is never printed: that coin is left out as if none (hard rule 8).
  it('leaves out an amount that isn’t a whole number from 0', () => {
    expect(coinLine(fen, { cr: 2.5, he: -3, bi: 4 })).toBe('4 bits');
    expect(coinLine(fen, { cr: '12', he: Number.NaN, bi: Infinity })).toBe('No coin');
  });
});

describe('an amount’s words', () => {
  // Purpose: an amount reads as the number and the setting's own words, singular for one where it gives one.
  it('reads "2 herons", "10 herons", "1 heron" with the setting’s singular and plural', () => {
    expect(amountWords(heron, 2)).toBe('2 herons');
    expect(amountWords(heron, 10)).toBe('10 herons');
    expect(amountWords(heron, 1)).toBe('1 heron');
  });

  // Purpose: with one name only, that name is used as given for every amount: no plural is invented.
  it('uses the one name as given when the setting gives one name only', () => {
    expect(amountWords(herons, 1)).toBe('1 herons');
    expect(amountWords({ key: 'g', label: 'Gold' }, 12)).toBe('12 Gold');
    expect(amountWords({ key: 'g', label: 'Gold' }, 1)).toBe('1 Gold');
  });

  // Purpose: the singular and plural are used only when both are given; otherwise the label as given, whatever the amount (lead's ruling, 2026-11-13).
  it('uses the label for every amount unless both unitName and pluralName are given', () => {
    expect(amountWords({ key: 'he', label: 'herons', unitName: 'heron' }, 3)).toBe('3 herons');
    expect(amountWords({ key: 'he', label: 'herons', unitName: 'heron' }, 1)).toBe('1 herons');
    expect(amountWords(bits, 1)).toBe('1 bits');
  });

  // Purpose: an amount's thousands print with a comma.
  it('prints an amount’s thousands with a comma', () => {
    expect(amountWords(heron, 12000)).toBe('12,000 herons');
  });

  // Purpose: a fraction, a negative or a non-number is refused (null), never printed (hard rule 8).
  it('refuses an amount that isn’t a whole number from 0', () => {
    expect(amountWords(herons, 2.5)).toBeNull();
    expect(amountWords(herons, -1)).toBeNull();
    expect(amountWords(herons, Number.NaN)).toBeNull();
    expect(amountWords(herons, Infinity)).toBeNull();
    expect(amountWords(herons, 0)).toBe('0 herons');
  });
});

describe('a price as the pack writes it', () => {
  // Purpose (#571): a price of 1,000 or more prints its thousands with a comma, in each coin it names, as other figures do.
  it('prints a price’s thousands with a comma', () => {
    expect(priceText({ herons: 12500 })).toBe('12,500 herons');
    expect(priceText({ crowns: 1000, bits: 2500 })).toBe('1,000 crowns 2,500 bits');
  });

  // Purpose: an amount a pack writes that isn't whole is printed as written, never rounded to another price.
  it('prints an amount that is not whole as written', () => {
    expect(priceText({ herons: 0.0625 })).toBe('0.0625 herons');
    expect(priceText({ herons: 1250.0625, bits: 1000 })).toBe('1250.0625 herons 1,000 bits');
  });

  // Purpose: a price under 1,000 reads as it did, a part that is no number is left out, and no price reads as nothing.
  it('leaves a smaller price as it is, and says nothing for no price', () => {
    expect(priceText({ herons: 999, bits: 5 })).toBe('999 herons 5 bits');
    expect(priceText({ herons: 0, bits: 'five' })).toBe('0 herons');
    expect(priceText(null)).toBe('');
    expect(priceText([12500])).toBe('');
  });
});

describe('a worth written in the setting’s coins (#2360)', () => {
  const worth = [{ ...bits, valueInBase: 1 }, { ...crowns, valueInBase: 100 }, { ...herons, valueInBase: 20 }];

  // Purpose: the dearest coins come first and none is dearer than the price's own; what the coins can't write is null.
  it('uses the dearest coins it may, and says when it cannot', () => {
    expect(inCoins(worth, 135, 100)).toEqual({ cr: 1, he: 1, bi: 15 });
    expect(inCoins(worth, 135, 20)).toEqual({ he: 6, bi: 15 });
    expect(inCoins(worth.slice(1), 135, 100)).toBeNull();
    expect(inCoins(fen, 135, 100)).toBeNull();
  });
});

describe('the setting’s coins as listed', () => {
  // Purpose: the coins are read from the top rules set that names any, in the order it lists them (not sorted by value).
  it('reads the top rules set’s currency in its own order', () => {
    const lower = { currency: [{ key: 'xx', label: 'shells', valueInBase: 1 }] };
    const top = {
      currency: [
        { key: 'bi', label: 'bits', valueInBase: 1 },
        { key: 'cr', label: 'crowns', valueInBase: 100 },
        { key: 'he', label: 'herons', valueInBase: 10 },
      ],
    };
    expect(denominationsOf([lower, top])).toEqual([
      { key: 'bi', label: 'bits', valueInBase: 1 },
      { key: 'cr', label: 'crowns', valueInBase: 100 },
      { key: 'he', label: 'herons', valueInBase: 10 },
    ]);
  });

  // Purpose (#1880; 100-P14, P15): a coin's worth is told in the next coin down, whatever order the setting lists them in,
  // in the singular where it has one; a cheaper coin that does not go into it whole is passed over, never a fraction.
  it('says what a coin is worth in the next coin down', () => {
    const worths = (currency: Record<string, unknown>[]) => {
      const coins = denominationsOf([{ currency }]);
      return coins.map((coin) => worthWords(coins, coin));
    };
    const crowns = { key: 'cr', label: 'crowns', valueInBase: 96 };
    const herons = { key: 'he', label: 'herons', valueInBase: 8 };
    const bits = { key: 'bi', label: 'bits', valueInBase: 1 };
    expect(worths([bits, crowns, herons])).toEqual(['', '12 herons each', '8 bits each']);
    expect(worths([crowns, { ...herons, valueInBase: 9 }, bits])).toEqual(['96 bits each', '9 bits each', '']);
    expect(worths([{ ...crowns, valueInBase: 5 }, { ...herons, valueInBase: 2 }])).toEqual(['', '']);
    expect(worths([crowns, { ...herons, valueInBase: 96 }])).toEqual(['', '']);
    expect(worthWords(denominationsOf([{ currency: [bits] }]), { key: 'zz', label: 'zz' })).toBe('');
  });

  // Purpose: the setting's unitName and pluralName are read when it gives both, so one coin reads in the singular.
  it('reads a coin’s unitName and pluralName when both are given', () => {
    const rules = { currency: [{ key: 'cr', label: 'crowns', valueInBase: 10, unitName: 'crown', pluralName: 'crowns' }, { key: 'he', label: 'herons', valueInBase: 1, unitName: 'heron' }] };
    const coins = denominationsOf([rules]);
    expect(coins).toEqual([{ key: 'cr', label: 'crowns', unitName: 'crown', pluralName: 'crowns', valueInBase: 10 }, { key: 'he', label: 'herons', valueInBase: 1 }]);
    expect(coinLine(coins, { cr: 1, he: 1 })).toBe('1 crown, 1 herons');
    expect(coinLine(coins, { cr: 30 })).toBe('30 crowns');
  });

  // Purpose (PKT3, G-320): a coin has a metal only when the pack names one the app knows; it is never worked out from the worth.
  it('reads a coin’s metal, and none for a word it doesn’t know', () => {
    const rules = {
      currency: [
        { key: 'cr', label: 'crowns', valueInBase: 100, metal: 'gold' },
        { key: 'he', label: 'herons', valueInBase: 50, metal: 'pale' },
        { key: 'el', label: 'eels', valueInBase: 10, metal: 'Silver' },
        { key: 'bi', label: 'bits', valueInBase: 1 },
      ],
    };
    expect(denominationsOf([rules]).map((c) => [c.key, 'metal' in c, c.metal])).toEqual([['cr', true, 'gold'], ['he', true, 'pale'], ['el', false, undefined], ['bi', false, undefined]]);
  });

  // Purpose (std-27, #2455): a purse's icon has the metal of the largest coin held, by worth and not by the pack's order;
  // a largest coin of no metal gives none, though a smaller one held has a metal, and so does an empty purse.
  it('finds the metal of the largest coin held', () => {
    const coins: Denomination[] = [{ ...bits, valueInBase: 1, metal: 'copper' }, { ...crowns, valueInBase: 100, metal: 'gold' }, { ...herons, valueInBase: 10 }];
    expect(metalHeld(coins, { cr: 1, he: 5, bi: 40 })).toBe('gold');
    expect(metalHeld(coins, { cr: 0, bi: 40 })).toBe('copper');
    expect(metalHeld(coins, { he: 5, bi: 40 })).toBeUndefined();
    for (const none of [{}, { cr: 0 }, null, undefined]) expect(metalHeld(coins, none)).toBeUndefined();
  });

  // Purpose: a coin is valid only with a whole valueInBase, as coinsOf counts it, so the two agree.
  it('skips a coin whose valueInBase isn’t a whole number, as coinsOf does', () => {
    const rules = { currency: [{ key: 'cr', label: 'crowns', valueInBase: 10 }, { key: 'he', label: 'herons', valueInBase: 0.5 }, { key: 'bi', label: 'bits' }] };
    expect(denominationsOf([rules])).toEqual([{ key: 'cr', label: 'crowns', valueInBase: 10 }]);
    expect(coinsOf([rules]).map((c) => c.key)).toEqual(['cr']);
    expect(denominationsOf([{ currency: [{ key: 'bi', label: 'bits' }] }])).toEqual([]);
  });

  // Purpose: a key the setting lists twice is read once, the first time it's listed.
  it('reads a key listed twice once', () => {
    expect(denominationsOf([{ currency: [{ key: 'cr', label: 'crowns', valueInBase: 10 }, { key: 'cr', label: 'again', valueInBase: 10 }] }])).toEqual([{ key: 'cr', label: 'crowns', valueInBase: 10 }]);
  });

  // Purpose: a coin with no label is named by its key; an entry with no key is skipped; a set naming none gives none.
  it('names a coin by its key when it has no label, and invents nothing when no set names coins', () => {
    expect(denominationsOf([{ currency: [{ key: 'he', valueInBase: 1 }, { label: 'nameless', valueInBase: 1 }, 'cr'] }])).toEqual([{ key: 'he', label: 'he', valueInBase: 1 }]);
    expect(denominationsOf([{ time: {} }, { currency: [] }])).toEqual([]);
    expect(denominationsOf([])).toEqual([]);
  });
});
