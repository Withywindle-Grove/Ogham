// The split of party XP (the level-up loop, LU4, #827; seam 1): who shares and how much, rounding, the bonuses by name,
// the one-level cap and the sum line. Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { sharesOf, splitOf, whereFromOf, type SharePerson, type SplitRules } from './split.ts';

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
    expect(split.rows[0]!.bonuses).toEqual([{ name: 'Prime requisite', amount: 4, percent: 5 }]);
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
      { name: 'Prime requisite', amount: 10, percent: 10 },
      { name: 'Stone kin', amount: 5, percent: 5 },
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

  // Purpose: the GM's Keep overrules the training loss for this share-out (LU10, lu-18): the share stays, the record
  // says it was kept, and where-from says so under its table.
  it('keeps a training share the GM keeps, and the record says so', () => {
    const people = [person('Wren', { inTraining: true }), person('Odo', { inTraining: true })];
    const split = splitOf({ total: 100, people, rules: { ...RULES, trainingLoses: true }, trainingKept: new Set(['Wren']) });
    expect(split.rows.map((r) => [r.gets, r.trainingLost, r.trainingKept])).toEqual([
      [50, 0, 50],
      [0, 50, 0],
    ]);
    expect(split.lost).toBe(50);
    const [wren] = sharesOf(split, [{ source: 'foes', amount: 100 }]);
    expect(wren!.parts.trainingKept).toBe(50);
    expect(whereFromOf({ given: 50, parts: wren!.parts }, (id) => id).notes).toEqual(['Kept while training by the GM: 50 XP.']);
  });

  // Purpose: training loses nothing where the pack keeps XP while training, Keep or no Keep.
  it('loses nothing in training where the pack keeps XP', () => {
    const split = splitOf({ total: 100, people: [person('Wren', { inTraining: true })], rules: { ...RULES, trainingLoses: false } });
    expect([split.rows[0]!.gets, split.rows[0]!.trainingLost, split.rows[0]!.trainingKept]).toEqual([100, 0, 0]);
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

// LU5 (#828): the one-level cap by the session, Keep, and where-from (75-B3, 75-M1).
describe('splitOf, the one-level cap (LU5, #828)', () => {
  const xpLevels = [
    { level: 1, xp: 0 },
    { level: 2, xp: 2000 },
    { level: 3, xp: 4000 },
    { level: 4, xp: 8000 },
    { level: 5, xp: 13000 },
  ];
  const capped: SplitRules = { ...RULES, maxOneLevelPerSession: true };
  const wren = person('Wren', { level: 3, xp: 6380, xpLevels, bonuses: [{ name: 'Steady hand', percent: 5 }] });

  // Purpose: frame 75-M1's figures: Wren's 8,400 stops at 12,999, one short of level 5, and 1,781 is lost.
  it('caps a big share-out as 75-M1 draws it, and says where it stops', () => {
    const split = splitOf({ total: 8000, people: [wren], rules: capped });
    const row = split.rows[0]!;
    expect([row.share, row.bonus, row.capLost, row.gets]).toEqual([8000, 400, 1781, 6619]);
    expect(row.cap).toEqual({ stopsAt: 12999, level: 5 });
    expect(split.lost).toBe(1781);
  });

  // Purpose: the GM's Keep overrules the cap for this share-out alone: nothing lost, and the row says what was kept.
  it('keeps a capped share when the GM taps Keep', () => {
    const split = splitOf({ total: 8000, people: [wren], rules: capped, kept: new Set(['Wren']) });
    const row = split.rows[0]!;
    expect([row.capLost, row.capKept, row.gets]).toEqual([0, 1781, 8400]);
    expect(split.lost).toBe(0);
  });

  // Purpose: a Keep on a person the cap does not touch changes nothing.
  it('ignores Keep where nothing is capped', () => {
    const split = splitOf({ total: 100, people: [wren], rules: capped, kept: new Set(['Wren']) });
    expect([split.rows[0]!.capLost, split.rows[0]!.capKept, split.rows[0]!.cap]).toEqual([0, 0, null]);
  });

  // Purpose: the limit counts by the session (B3): XP given by an earlier share-out this session counts from the level
  // the character had at the session's start, so two share-outs in one session give one level at most.
  it('counts earlier share-outs of the same session', () => {
    // Wren began the session at level 1 with 1,500 XP; the first share-out gave 2,600 (now 4,100, level 3 by the table,
    // though her sheet still says 1 until she levels). The cap is one short of level 3: 3,999. She is past it already.
    const after = person('Wren', { level: 1, xp: 4100, sessionXp: 2600, xpLevels });
    const second = splitOf({ total: 500, people: [after], rules: capped });
    expect([second.rows[0]!.gets, second.rows[0]!.capLost]).toEqual([0, 500]);
    // A new session (nothing given in it yet) counts from the level the character has.
    const fresh = splitOf({ total: 500, people: [{ ...after, sessionXp: 0, level: 3 }], rules: capped });
    expect(fresh.rows[0]!.capLost).toBe(0);
  });

  // Purpose: the session's start level is the sheet's level when the table agrees, so an exact threshold still holds.
  it('caps at the exact threshold of the session’s level after next', () => {
    const first = person('Wren', { level: 2, xp: 2500, sessionXp: 500, xpLevels });
    // Started the session at 2,000 (level 2): stops at 7,999. 2,500 + 5,499 = 7,999 exactly; one more is lost.
    expect(splitOf({ total: 5499, people: [first], rules: capped }).rows[0]!.capLost).toBe(0);
    expect(splitOf({ total: 5500, people: [first], rules: capped }).rows[0]!.capLost).toBe(1);
  });

  // Purpose: where the pack keeps the rest (`xp.excess: kept`), nothing is capped and no Keep is offered.
  it('caps nothing where the pack keeps the rest', () => {
    const row = splitOf({ total: 8000, people: [wren], rules: { ...capped, excess: 'kept' } }).rows[0]!;
    expect([row.capLost, row.capKept, row.cap, row.gets]).toEqual([0, 0, null, 8400]);
  });
});

describe('whereFromOf (LU5, #828; 75-B3)', () => {
  const names = (id: string) => ({ foes: 'Foes', exploration: 'Exploration', treasure: 'Treasure' })[id] ?? id;

  // Purpose: the record's parts read as 75-B3's rows: each source's part of its whole, each bonus by name, the total.
  it('reads a share-out record as 75-B3', () => {
    const rows = whereFromOf(
      {
        given: 77,
        parts: {
          sources: [
            { source: 'foes', amount: 10, of: 35 },
            { source: 'exploration', amount: 6, of: 20 },
            { source: 'treasure', amount: 57, of: 200 },
          ],
          bonuses: [{ name: 'Steady hand', amount: 4, percent: 5 }],
          capLost: 0,
          trainingLost: 0,
        },
      },
      names,
    );
    expect(rows.rows).toEqual([
      ['Foes: share of 35', '10'],
      ['Exploration: share of 20', '6'],
      ['Treasure: share of 200', '57'],
      ['Steady hand: +5%', '4'],
    ]);
    expect(rows.total).toBe('77');
    expect(rows.notes).toEqual([]);
  });

  // Purpose: a cap's loss and a training loss are rows of their own, as losses; a kept cap is said under the table.
  it('names the cap’s loss, training’s loss and a kept cap', () => {
    const lost = whereFromOf({ given: 6619, parts: { sources: [{ source: 'treasure', amount: 8000, of: 28000 }], bonuses: [{ name: 'Steady hand', amount: 400 }], capLost: 1781, trainingLost: 0 } }, names);
    expect(lost.rows).toEqual([
      ['Treasure: share of 28,000', '8,000'],
      ['Steady hand', '400'],
      ['Capped: one level at a time', '−1,781'],
    ]);
    expect(lost.total).toBe('6,619');
    const kept = whereFromOf({ given: 8400, parts: { sources: [{ source: 'treasure', amount: 8000 }], bonuses: [{ name: 'Steady hand', amount: 400 }], capKept: 1781 } }, names);
    expect(kept.rows[0]).toEqual(['Treasure', '8,000']);
    expect(kept.notes).toEqual(['Kept past the one-level limit by the GM: 1,781 XP.']);
    const training = whereFromOf({ given: 0, parts: { sources: [{ source: 'foes', amount: 50, of: 100 }], trainingLost: 50 } }, names);
    expect(training.rows.at(-1)).toEqual(['Lost while training', '−50']);
  });

  // Purpose: an old or empty record still reads: the XP given, from party XP, never a blank pop-up.
  it('reads a record with no parts', () => {
    expect(whereFromOf({ given: 30, parts: {} }, names)).toEqual({ rows: [['Party XP', '30']], total: '30', notes: [] });
  });

  // Purpose: the share-out's records carry each source's whole, so where-from reads them later with no other read.
  it('writes each source’s whole into the record', () => {
    const split = splitOf({ total: 255, people: [person('Wren'), person('Odo'), person('Hale')], rules: RULES });
    const shares = sharesOf(split, [
      { source: 'foes', amount: 35 },
      { source: 'treasure', amount: 200 },
      { source: 'exploration', amount: 20 },
    ]);
    const sources = shares[0]!.parts.sources!;
    expect(sources.map((s) => [s.source, s.of])).toEqual([
      ['foes', 35],
      ['treasure', 200],
      ['exploration', 20],
    ]);
    expect(sources.reduce((sum, s) => sum + s.amount, 0)).toBe(85);
  });
});
