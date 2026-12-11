// The split of party XP (the level-up loop, LU4, #827; seam 1): who shares and how much, rounding, the bonuses by name,
// the one-level cap and the sum line. Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { splitOf, type SharePerson, type SplitRules } from './split.ts';

const RULES: SplitRules = { retainerShare: 0.5, hirelingShare: 0, rounding: 'nearest', maxOneLevelPerSession: false, excess: 'lost' };

const person = (id: string, extra: Partial<SharePerson> = {}): SharePerson => ({ id, name: id, kind: 'character', whose: null, hasClass: true, chosen: true, bonuses: [], xp: 0, level: 1, xpLevels: null, ...extra });

const PARTY = [
  person('Wren', { bonuses: [{ name: 'Prime requisite', percent: 5 }] }),
  person('Odo'),
  person('Sister Hale'),
  person('Pip', { kind: 'retainer', whose: 'Odo' }),
  person('Ash', { kind: 'hireling' }),
];

describe('splitOf (LU4, #827)', () => {
  // Purpose: the GM sees the book's split at once: three full shares and a half, rounded halves up, Wren's bonus added.
  it('splits among the characters with a half share for a retainer and none for a hireling', () => {
    const split = splitOf({ total: 255, people: PARTY, rules: RULES });
    expect(split.rows.map((r) => [r.label, r.share, r.bonus, r.gets])).toEqual([
      ['Wren', 73, 4, 77],
      ['Odo', 73, 0, 73],
      ['Sister Hale', 73, 0, 73],
      ['Pip, half', 36, 0, 36],
    ]);
    expect(split.all).toEqual({ share: 255, bonus: 4, gets: 259 });
    expect(split.rows[0]!.bonuses).toEqual([{ name: 'Prime requisite', amount: 4 }]);
    expect(split.sumLine).toBe('3 full shares and a half: 255 ÷ 3½ = 73 a full share, 36 a half. Whole numbers, halves up.');
  });

  // Purpose: each circle says its share in words, and a hireling or a person with no class says why it has none.
  it('says each person’s share in words', () => {
    const split = splitOf({ total: 255, people: [...PARTY, person('Moss', { hasClass: false })], rules: RULES });
    expect(split.people.map((p) => [p.name, p.words, p.canShare, p.chosen])).toEqual([
      ['Wren', 'Full share', true, true],
      ['Odo', 'Full share', true, true],
      ['Sister Hale', 'Full share', true, true],
      ['Pip', 'Half share, Odo’s retainer', true, true],
      ['Ash', 'No share: a hireling', false, false],
      ['Moss', 'No share: no class yet', false, false],
    ]);
  });

  // Purpose: a person tapped out takes no share, and the others' shares grow.
  it('leaves out a person who is not chosen', () => {
    const people = PARTY.map((p) => (p.id === 'Sister Hale' ? { ...p, chosen: false } : p));
    const split = splitOf({ total: 255, people, rules: RULES });
    expect(split.rows.map((r) => r.label)).toEqual(['Wren', 'Odo', 'Pip, half']);
    expect(split.rows[1]!.share).toBe(102);
    expect(split.rows[2]!.share).toBe(51);
    expect(split.people.find((p) => p.id === 'Sister Hale')!.chosen).toBe(false);
  });

  // Purpose: shares round as the pack says: halves up when it says nothing, down or up when it says so.
  it('rounds as the pack says', () => {
    const two = [person('A'), person('B'), person('C')];
    expect(splitOf({ total: 100, people: two, rules: RULES }).rows[0]!.share).toBe(33);
    expect(splitOf({ total: 101, people: [person('A'), person('B')], rules: RULES }).rows[0]!.share).toBe(51);
    expect(splitOf({ total: 101, people: [person('A'), person('B')], rules: { ...RULES, rounding: 'down' } }).rows[0]!.share).toBe(50);
    expect(splitOf({ total: 100, people: two, rules: { ...RULES, rounding: 'up' } }).rows[0]!.share).toBe(34);
    expect(splitOf({ total: 100, people: two, rules: { ...RULES, rounding: 'down' } }).sumLine).toBe('3 full shares: 100 ÷ 3 = 33 a full share. Whole numbers, rounded down.');
  });

  // Purpose: each bonus is named and added on its own (the prime score's, a kindred's, a trait's), a loss as well.
  it('adds each bonus by name', () => {
    const split = splitOf({ total: 200, people: [person('Wren', { bonuses: [{ name: 'Prime requisite', percent: 10 }, { name: 'Stone kin', percent: 5 }] }), person('Odo', { bonuses: [{ name: 'Prime requisite', percent: -10 }] })], rules: RULES });
    expect(split.rows[0]!.bonuses).toEqual([
      { name: 'Prime requisite', amount: 10 },
      { name: 'Stone kin', amount: 5 },
    ]);
    expect(split.rows[0]!.gets).toBe(115);
    expect(split.rows[1]!.bonus).toBe(-10);
    expect(split.rows[1]!.gets).toBe(90);
  });

  // Purpose: with the pack's one-level cap, a share stops one XP short of the level after next; the rest is lost.
  it('caps a share at one level, at the threshold and one past', () => {
    const xpLevels = [
      { level: 1, xp: 0 },
      { level: 2, xp: 100 },
      { level: 3, xp: 200 },
    ];
    const capped = { ...RULES, maxOneLevelPerSession: true };
    const at = splitOf({ total: 199, people: [person('Wren', { xpLevels })], rules: capped });
    expect([at.rows[0]!.gets, at.rows[0]!.capLost]).toEqual([199, 0]);
    const past = splitOf({ total: 250, people: [person('Wren', { xpLevels })], rules: capped });
    expect([past.rows[0]!.gets, past.rows[0]!.capLost]).toEqual([199, 51]);
    // Kept: the pack says the rest is kept, so nothing is lost.
    expect(splitOf({ total: 250, people: [person('Wren', { xpLevels })], rules: { ...capped, excess: 'kept' } }).rows[0]!.gets).toBe(250);
    // No cap where the pack has none.
    expect(splitOf({ total: 250, people: [person('Wren', { xpLevels })], rules: RULES }).rows[0]!.capLost).toBe(0);
  });

  // Purpose: a character training where the pack says XP is lost while training gets nothing, and says why.
  it('loses a share in training where the pack says so', () => {
    const split = splitOf({ total: 100, people: [person('Wren', { inTraining: true }), person('Odo')], rules: { ...RULES, trainingLoses: true } });
    expect([split.rows[0]!.gets, split.rows[0]!.trainingLost]).toEqual([0, 50]);
    expect(split.all.gets).toBe(50);
  });

  // Purpose: nobody chosen and nothing waiting each have their own words, never a sum by nought.
  it('says when nobody shares, and splits nothing to nothing', () => {
    expect(splitOf({ total: 255, people: [person('Ash', { kind: 'hireling' })], rules: RULES }).sumLine).toBe('Nobody shares yet. Tap a person to put them in.');
    const none = splitOf({ total: 0, people: [person('Wren')], rules: RULES });
    expect(none.rows[0]!.gets).toBe(0);
    expect(none.all.gets).toBe(0);
  });

  // Purpose: a pack's other fractions read in words: two halves, a quarter share, a hireling at a share the pack gives.
  it('reads other fractions in words', () => {
    const split = splitOf({ total: 900, people: [person('A'), person('B', { kind: 'retainer', whose: 'A' }), person('C', { kind: 'retainer', whose: 'A' }), person('D', { kind: 'hireling' })], rules: { ...RULES, hirelingShare: 0.25 } });
    expect(split.sumLine).toBe('1 full share, 2 halves and a quarter: 900 ÷ 2¼ = 400 a full share, 200 a half, 100 a quarter. Whole numbers, halves up.');
    expect(split.people.find((p) => p.id === 'D')!.words).toBe('Quarter share, a hireling');
    expect(split.rows.find((r) => r.id === 'D')!.label).toBe('D, quarter');
    expect(split.all.gets).toBe(900);
  });
});
