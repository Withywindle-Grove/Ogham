// The division of the Party stash (MG-6, #1036; spec docs/specs/pack-tab-make-give-reveal.md, The readers, "The
// division" and "Who shares"; pt-1, pt-46, pt-48 ⚑ 6, B4): pure, so each case is the sheet's numbers and words.
// Invented coins, names and things only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { Denomination } from './coinWords.ts';
import { coinShares, DIVIDE_OFFLINE_WHY, divideToast, eachGets, eachWords, givenThings, leftWords, NOTHING_TO_DIVIDE, sharersOf, whatStays } from './stashDivision.ts';

const GOLD: Denomination = { key: 'gold', label: 'gold' };
const SILVER: Denomination = { key: 'silver', label: 'silver' };
const COINS = [GOLD, SILVER];

describe('coinShares', () => {
  it('rounds each share down and leaves the rest in the stash', () => {
    // Purpose: 412 gold and 30 silver among 4 is 103 gold and 7 silver each, with 2 silver left (85-E1).
    expect(coinShares({ gold: 412, silver: 30 }, COINS, 4)).toEqual([
      { key: 'gold', name: 'Gold', inStash: 412, each: 103, left: 0 },
      { key: 'silver', name: 'Silver', inStash: 30, each: 7, left: 2 },
    ]);
  });

  it('never changes one coin into another: too few of a coin to go round stays whole', () => {
    // Purpose: 3 silver among 4 gives no silver to anyone and leaves all 3, rather than turning gold into silver (pt-1).
    expect(coinShares({ gold: 8, silver: 3 }, COINS, 4)).toEqual([
      { key: 'gold', name: 'Gold', inStash: 8, each: 2, left: 0 },
      { key: 'silver', name: 'Silver', inStash: 3, each: 0, left: 3 },
    ]);
  });

  it('lists the setting’s coins in its order, then a coin it does not name, by its key', () => {
    // Purpose: the table's rows follow the setting's coin order; an unnamed coin still shows, and nothing at 0 shows.
    expect(coinShares({ zz: 5, silver: 10, gold: 0 }, COINS, 2).map((c) => c.name)).toEqual(['Silver', 'Zz']);
  });

  it('gives nothing to anyone while nobody shares', () => {
    // Purpose: with no one chosen, each share is 0 and all the coin is left.
    expect(coinShares({ gold: 9 }, COINS, 0)).toEqual([{ key: 'gold', name: 'Gold', inStash: 9, each: 0, left: 9 }]);
  });

  it('has no rows when the stash holds no coin', () => {
    // Purpose: an empty purse (or none) gives an empty table, not a row of zeros.
    expect(coinShares({}, COINS, 4)).toEqual([]);
  });

  it('keeps 999,999,999 whole', () => {
    // Purpose: the largest a purse holds divides as whole numbers (hard rule 8).
    expect(coinShares({ gold: 999_999_999 }, COINS, 4)).toEqual([{ key: 'gold', name: 'Gold', inStash: 999_999_999, each: 249_999_999, left: 3 }]);
  });
});

describe('the line at the top of the next Pack tab’s Divide (100-P20)', () => {
  const heron: Denomination = { key: 'heron', label: 'herons', unitName: 'heron', pluralName: 'herons' };
  const bit: Denomination = { key: 'bit', label: 'bits', unitName: 'bit', pluralName: 'bits' };
  const words = (coins: Record<string, number>, sharers: number) => {
    const shares = coinShares(coins, [heron, bit], sharers);
    return [eachGets(shares, [heron, bit]), whatStays(shares, [heron, bit])];
  };

  it.each([
    [{ heron: 40, bit: 12 }, 6, ['6 herons, 2 bits', '4 herons stay.']],
    [{ heron: 40, bit: 12 }, 2, ['20 herons, 6 bits', null]],
    [{ heron: 999, bit: 1204 }, 8, ['124 herons, 150 bits', '7 herons and 4 bits stay.']],
    [{ heron: 1 }, 2, [null, '1 heron stays.']],
    [{ heron: 1, bit: 1 }, 2, [null, '1 heron and 1 bit stay.']],
    [{ heron: 5 }, 0, [null, '5 herons stay.']],
    [{}, 4, [null, null]],
  ])('%o among %i', (coins, sharers, said) => {
    // Purpose: each share and what stays, one coin that stays said as one, and nothing said of what is not there.
    expect(words(coins as Record<string, number>, sharers)).toEqual(said);
  });
});

describe('the division’s words', () => {
  it('says each share and what stays, as 85-E1 does', () => {
    // Purpose: the sheet's two lines read "103 gold and 7 silver each" and "2 silver left over stays in the stash".
    const shares = coinShares({ gold: 412, silver: 30 }, COINS, 4);
    expect(eachWords(shares, COINS)).toBe('103 gold and 7 silver each');
    expect(leftWords(shares, COINS)).toBe('2 silver left over stays in the stash');
  });

  it('joins three coins with commas and a last "and"', () => {
    // Purpose: a share of three coins reads as a list, "1 gold, 2 silver and 3 copper each".
    const copper: Denomination = { key: 'copper', label: 'copper' };
    const shares = coinShares({ gold: 2, silver: 4, copper: 6 }, [...COINS, copper], 2);
    expect(eachWords(shares, [...COINS, copper])).toBe('1 gold, 2 silver and 3 copper each');
    expect(leftWords(shares, [...COINS, copper])).toBeNull();
  });

  it('says nothing of a share when no coin goes round', () => {
    // Purpose: 3 silver among 4 has no "each" line; its left line says all 3 stay.
    const shares = coinShares({ silver: 3 }, COINS, 4);
    expect(eachWords(shares, COINS)).toBeNull();
    expect(leftWords(shares, COINS)).toBe('3 silver left over stays in the stash');
  });

  it('says the toast’s words for coin and things, coin alone, and things alone', () => {
    // Purpose: the toast reads "Divided: 103 gold and 7 silver each, 3 things given." and drops the part with nothing.
    expect(divideToast('103 gold and 7 silver each', 3)).toBe('Divided: 103 gold and 7 silver each, 3 things given.');
    expect(divideToast('103 gold and 7 silver each', 0)).toBe('Divided: 103 gold and 7 silver each.');
    expect(divideToast(null, 1)).toBe('Divided: 1 thing given.');
  });

  it('has a sentence for a division that would move nothing, and for offline', () => {
    // Purpose: the sheet's Divide explains, rather than greys out, when nothing would move or the device is offline.
    expect(NOTHING_TO_DIVIDE).toMatch(/\.$/);
    expect(DIVIDE_OFFLINE_WHY).toMatch(/waits until you’re back\.$/);
  });
});

describe('givenThings', () => {
  it('gives each thing to its person and leaves every other one in the stash (B4)', () => {
    // Purpose: a thing set to Stash, or to nobody, stays: only the things with a person are sent.
    const chosen = new Map<string, string | null>([
      ['candlestick', 'tamsin'],
      ['vial', 'wenna'],
      ['bell', null],
    ]);
    expect(givenThings(['candlestick', 'vial', 'bell', 'whistle'], chosen, ['wenna', 'tamsin', 'orrin'])).toEqual([
      { lineId: 'candlestick', to: 'tamsin' },
      { lineId: 'vial', to: 'wenna' },
    ]);
  });

  it('puts a thing back to the stash when its person no longer shares', () => {
    // Purpose: unticking Tamsin under Who shares means her candlestick stays, so the database never refuses it.
    const chosen = new Map<string, string | null>([['candlestick', 'tamsin']]);
    expect(givenThings(['candlestick'], chosen, ['wenna'])).toEqual([]);
  });

  it('forgets a thing no longer in the stash', () => {
    // Purpose: a thing someone took while the sheet was open is not sent.
    const chosen = new Map<string, string | null>([['gone', 'wenna']]);
    expect(givenThings(['vial'], chosen, ['wenna'])).toEqual([]);
  });
});

describe('sharersOf', () => {
  const pc = (id: string, name: string, hp: number | null) => ({ id, name, hp_current: hp });

  it('lists each character with Down marked from the rules’ mark, and chooses all of them (⚑ 6, pt-48)', () => {
    // Purpose: a Down character shares by default and says so: "Pell, Down".
    expect(sharersOf([pc('w', 'Wenna Rook', 7), pc('p', 'Pell', 0)], 0)).toEqual([
      { actorId: 'w', name: 'Wenna Rook', down: false },
      { actorId: 'p', name: 'Pell', down: true },
    ]);
  });

  it('marks no one Down when the rules set no mark or the hit points are unknown', () => {
    // Purpose: with no death mark, or no hit points, nobody reads as Down.
    expect(sharersOf([pc('p', 'Pell', -3)], null).map((s) => s.down)).toEqual([false]);
    expect(sharersOf([pc('p', 'Pell', null)], 0).map((s) => s.down)).toEqual([false]);
  });
});
