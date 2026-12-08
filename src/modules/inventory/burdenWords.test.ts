// The burden's words (FX2-5, #746; fx2-15, fx2-17): the heading and each level's word, as pure functions. Invented packs
// and words only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { carriedLoad, combineEncumbrance, type Tier } from './encumbrance.ts';
import { BURDEN_HEADING, burdenHeading, isUnnamed, levelWords, nameLevels, type BurdenSource } from './burdenWords.ts';

const tier = (label: string, max: number): Tier => ({ label, max, effect: '' });
const levels = [tier('', 200), tier('Up to 400 coins', 400), tier('', 600), tier('Up to 800', 800)];
const borrowed = ['Unburdened', 'Light load', 'Burdened', 'Overloaded'];
const source = (pack: string, section: Record<string, unknown>): BurdenSource => ({ pack, section });

describe('a level with no name of its own', () => {
  // Purpose: a level that has no label, or whose label only says its own limit, counts as unnamed; a word does not.
  it('is one with no label, or a label holding its own limit', () => {
    expect(isUnnamed(tier('', 400))).toBe(true);
    expect(isUnnamed(tier('Up to 400 coins', 400))).toBe(true);
    expect(isUnnamed(tier('1,600 coins', 1600))).toBe(true);
    expect(isUnnamed(tier('Laden', 400))).toBe(false);
    // Another level's figure is a name, not this level's limit.
    expect(isUnnamed(tier('Past 400', 800))).toBe(false);
  });
});

describe("the burden's heading", () => {
  // Purpose: the tile and the pop-up read the highest pack's word for the burden, and "Encumbrance" where no pack gives one.
  it("takes the highest pack's heading, else Encumbrance", () => {
    expect(burdenHeading([])).toBe(BURDEN_HEADING);
    expect(burdenHeading([source('Fen rules', { mode: 'coin' })])).toBe('Encumbrance');
    expect(burdenHeading([source('Fen rules', { heading: 'Load' }), source('Reed homebrew', { heading: 'Pack weight' })])).toBe('Pack weight');
    // A heading that isn't words is passed over.
    expect(burdenHeading([source('Fen rules', { heading: 'Load' }), source('Reed homebrew', { heading: 7 })])).toBe('Load');
  });
});

describe("each level's word", () => {
  // Purpose: a level with its own name keeps it, and nothing says another pack gave it.
  it('keeps named levels as they are', () => {
    const own = [tier('Fleet', 200), tier('Laden', 400)];
    expect(levelWords(own, [source('Reed homebrew', { levelNames: ['A', 'B'] })], 'Fen rules')).toEqual({ words: ['Fleet', 'Laden'], from: null });
  });

  // Purpose: where the setting names no level, the names come by place from another pack in the campaign, and the pop-up can say which.
  it("borrows the names by place from the highest other pack whose list is as long, and says which", () => {
    const sources = [source('Fen rules', { coin: { tiers: [] } }), source('Old tables', { levelNames: ['W', 'X', 'Y', 'Z'] }), source('Reed homebrew', { levelNames: borrowed })];
    expect(levelWords(levels, sources, 'Fen rules')).toEqual({ words: borrowed, from: 'Reed homebrew' });
  });

  // Purpose: the setting's own names come first, and then the pop-up names no other pack.
  it("takes the setting's own names first", () => {
    const sources = [source('Fen rules', { levelNames: ['Fleet', 'Laden', 'Weighed down', 'Staggering'] }), source('Reed homebrew', { levelNames: borrowed })];
    expect(levelWords(levels, sources, 'Fen rules')).toEqual({ words: ['Fleet', 'Laden', 'Weighed down', 'Staggering'], from: null });
  });

  // Purpose: a list of names is used only where it is as long as the levels (B17), so no level gets another's name.
  it('passes over a list that is not as long as the levels', () => {
    const sources = [source('Reed homebrew', { levelNames: ['Light', 'Heavy'] })];
    expect(levelWords(levels, sources, 'Fen rules')).toEqual({ words: levels.map((t) => t.label), from: null });
  });

  // Purpose: with no names anywhere the levels read as built, unnamed ones kept (B16).
  it('reads as built with no names anywhere', () => {
    expect(levelWords(levels, [], 'Fen rules')).toEqual({ words: ['', 'Up to 400 coins', '', 'Up to 800'], from: null });
  });
});

describe('the rules as the campaign reads them', () => {
  // Purpose: a level with no label is kept, not dropped (B16), and the heading and borrowed names reach the rules every screen reads.
  it('keeps unlabelled levels and names them from the homebrew pack', () => {
    const fen = { mode: 'coin', coin: { maxLoadCoin: 800, tiers: [{ max: 200 }, { max: 400 }, { max: 600 }, { max: 800 }] } };
    const brew = { levelNames: borrowed };
    const combined = combineEncumbrance([fen, brew]);
    expect(combined.coin?.tiers.map((t) => t.max)).toEqual([200, 400, 600, 800]);
    const rules = nameLevels(combined, [source('Fen rules', fen), source('Reed Marches homebrew', brew)]);
    expect(rules.heading).toBe('Encumbrance');
    expect(rules.coin?.tiers.map((t) => t.label)).toEqual(borrowed);
    expect(rules.coin?.namesFrom).toBe('Reed Marches homebrew');
  });

  // Purpose: messy figures still read: a burden of 999, past the third level's limit of 800, reads "Overloaded", the fourth level's borrowed name.
  it('reads 999 past the limit of 800 as Overloaded', () => {
    const fen = { mode: 'coin', coin: { maxLoadCoin: 1600, tiers: [{ max: 400 }, { max: 600 }, { max: 800 }, { max: 1600 }], overMax: 'Stuck fast' } };
    const rules = nameLevels(combineEncumbrance([fen]), [source('Fen rules', fen), source('Reed Marches homebrew', { levelNames: borrowed })]);
    const reeds = { id: 'l1', name: 'Reeds', category: 'gear', qty: 999, weightCoin: 1, slots: null, stack: 1, containerLineId: null, equipped: false, container: null, armourType: null };
    const load = carriedLoad([reeds], rules, 'coin');
    expect(load.mode === 'coin' && !load.over && load.tier?.label).toBe('Overloaded');
    // Past the most, the pack's own words for it, as built.
    const over = carriedLoad([{ ...reeds, qty: 1601 }], rules, 'coin');
    expect(over.mode === 'coin' && over.over && over.overMax).toBe('Stuck fast');
  });
});
