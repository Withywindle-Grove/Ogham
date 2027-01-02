// A score's pop-up from the bonuses (#2600; frame situation-score, approved 2026-12-30; docs/07, "Bonuses").
// Purposes, in plain words:
//   1. What always holds is counted into its column: loyalty into loyalty, a reaction into the column the encounter's
//      `actions` step names (else the first named for reactions). Words of the pack's take no sum: the bonus is a row of its own.
//   2. A bonus with no such column on this score is on neither list: each bonus stands in one score's pop-up alone.
//   3. At times the score is never above `most` nor outside its table, a score already above `most` stays, and the better
//      of two givers counts once, whichever comes first. What changes nothing is left out.
//   4. A column read a step higher is the next row's, in either order of the table, and never past the last row.
// Every name and number is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import { bonusListOf } from './bonusList.ts';
import { columnStepsOf, scoreWorking } from './scoreBonuses.ts';

const CHARM = [
  { range: '2-6', reaction: -2, parley: -2, loyalty: 4 },
  { range: '7-11', reaction: 0, parley: 0, loyalty: 5 },
  { range: '12-14', reaction: 1, parley: 1, loyalty: 9 },
  { range: '15-20', reaction: 3, parley: 3, loyalty: 12 },
];
const MUS = [
  { range: '2-9', openDoors: '1-in-8' },
  { range: '10-13', openDoors: '2-in-8' },
  { range: '14-20', openDoors: '4-in-8' },
];
const RULES = { abilityModifierColumns: { loyalty: 'value' }, abilityModifiers: { CHARM, MUS } };
type Given = Record<string, unknown>[];

function working(kindred: Given, { klass = [], key = 'CHARM', score = 11, rules = [RULES] }: { klass?: Given; key?: string; score?: number; rules?: Record<string, unknown>[] } = {}) {
  const bonuses = bonusListOf({ race: { name: 'Bog folk', bonuses: kindred }, klass: { name: 'Lantern Warden', bonuses: klass }, level: 1, scores: {}, picked: [] } as unknown as Parameters<typeof bonusListOf>[0]);
  return scoreWorking({ rulesSets: rules, key, name: key === 'CHARM' ? 'Charm' : 'Muscle', score, bonuses });
}
const counted = (w: ReturnType<typeof working>) => w.counted.map((r) => `${r.words} | ${r.number}`);
const atTimes = (w: ReturnType<typeof working>) => w.atTimes.map((r) => [r.words, r.from, ...r.then]);

describe('what always holds (#2600)', () => {
  // Purpose 1: both givers' loyalty, each named, in one sum.
  it("counts loyalty into the score's loyalty column, each giver named", () => {
    expect(counted(working([{ loyalty: -1 }], { klass: [{ loyalty: 2 }] }))).toEqual(['Reaction | no change', 'Parley | no change', 'Loyalty: 5 from Charm, −1 from Bog folk, +2 from Lantern Warden | 6']);
  });

  // Purpose 1: the column the actions step names wins over the one that only has the word; another step's says nothing.
  it('counts a reaction into the column the actions step names, else the one named for reactions', () => {
    expect(counted(working([{ reaction: 1 }]))[0]).toBe('Reaction: +1 from Bog folk | +1');
    const named = (kind: string) => ({ ...RULES, encounterSequence: [{ id: 'fen-step', kind, modifier: { column: 'parley' } }] });
    expect(counted(working([{ reaction: 1 }], { rules: [named('actions')], score: 13 })).slice(0, 2)).toEqual(['Reaction | +1', 'Parley: +1 from Charm, +1 from Bog folk | +2']);
    expect(counted(working([{ reaction: 1 }], { rules: [named('surprise')], score: 13 })).slice(0, 2)).toEqual(['Reaction: +1 from Charm, +1 from Bog folk | +2', 'Parley | +1']);
  });

  // Purpose 1: "steady" plus one is no sum the app can make.
  it('gives a bonus to a column written in words a row of its own', () => {
    const words = { abilityModifiers: { CHARM: [{ range: '2-20', loyalty: 'steady' }] } };
    expect(counted(working([{ loyalty: 1 }], { rules: [words] }))).toEqual(['Loyalty | steady', 'Loyalty: +1 from Bog folk | +1']);
    expect(atTimes(working([{ when: 'at the ferry', loyalty: 2 }], { rules: [words] }))).toEqual([['At the ferry', '+2 from Bog folk', 'Loyalty +2']]);
  });

  // Purpose 2: a reaction bonus belongs to Charm here, so Muscle says nothing of it.
  it('says nothing of a reaction or loyalty on a score without the column', () => {
    const w = working([{ reaction: 1 }, { loyalty: 1 }, { when: 'with herons', reaction: 1 }], { key: 'MUS' });
    expect(counted(w)).toEqual(['Open doors | 2-in-8']);
    expect(w.atTimes).toEqual([]);
  });
});

describe('the score at times (#2600)', () => {
  const traders = (add: number, most?: number) => ({ when: 'with marsh traders', scores: { CHARM: add }, ...(most === undefined ? {} : { most }) });

  // Purpose 3: +4 on 14 is 18, held at the book's 16.
  it('stops at the highest the book allows, and says it', () => {
    expect(atTimes(working([traders(4, 16)], { score: 14 }))).toEqual([['With marsh traders', '+4 from Bog folk, 16 at most', 'Charm 16', 'Reaction +3', 'Parley +3', 'Loyalty 12']]);
  });

  // Purpose 3: a natural 17 is not lowered to 16, and a row that changes nothing is no row.
  it('never lowers a score that is above it already', () => {
    expect(working([traders(2, 16)], { score: 17 }).atTimes).toEqual([]);
    expect(working([traders(2, 16)], { score: 16 }).atTimes).toEqual([]);
  });

  // Purpose 3: with no `most` the table's own end holds the score, above and below, so its figures are never lost.
  it("stays inside the score's table", () => {
    expect(atTimes(working([traders(9)], { score: 14 }))).toEqual([['With marsh traders', '+9 from Bog folk, 20 at most', 'Charm 20', 'Reaction +3', 'Parley +3', 'Loyalty 12']]);
    expect(atTimes(working([traders(-9)], { score: 8 }))).toEqual([['With marsh traders', '−9 from Bog folk, 2 at least', 'Charm 2', 'Reaction −2', 'Parley −2', 'Loyalty 4']]);
  });

  // Purpose 3: "no change" would read as "still +1"; the figure then is +0.
  it('says +0 where the score gives nothing then', () => {
    expect(atTimes(working([traders(-2)], { score: 13 }))).toEqual([['With marsh traders', '−2 from Bog folk', 'Charm 11', 'Reaction +0', 'Parley +0', 'Loyalty 5']]);
    expect(atTimes(working([{ reaction: 1 }, { when: 'in the rain', reaction: -1 }]))).toEqual([['In the rain', '−1 from Bog folk', 'Reaction +0']]);
  });

  // Purpose 3: the better alone, in either order, and not the sum (+5).
  it.each([[[traders(2), traders(3)]], [[traders(3), traders(2)]]])('counts the better of two givers once', (given) => {
    expect(atTimes(working([given[0]!], { klass: [given[1]!], score: 12 }))[0]!.slice(2, 3)).toEqual(['Charm 15']);
  });

  // Purpose 3: two equal givers are not summed, and the first is named.
  it('names the first of two equal givers', () => {
    expect(atTimes(working([traders(3)], { klass: [traders(3)], score: 12 }))[0]!.slice(1, 3)).toEqual(['+3 from Bog folk', 'Charm 15']);
  });

  // Purpose 3: the score's own reaction and the bonus to it add up, and each number says what it is for.
  it('adds a reaction in the same situation to what the score gives then', () => {
    expect(atTimes(working([{ ...traders(2), reaction: 1 }]))).toEqual([['With marsh traders', '+2 to Charm from Bog folk; +1 to reaction from Bog folk', 'Charm 13', 'Reaction +2', 'Parley +1', 'Loyalty 9']]);
  });

  // Purpose 3: what always holds is in the number at times too.
  it('keeps the standing loyalty in the number at times', () => {
    expect(atTimes(working([traders(2), { loyalty: -1 }]))[0]!.at(-1)).toBe('Loyalty 8');
  });

  // Purpose 3: the book's highest is no stop for a penalty.
  it('takes a penalty from the score', () => {
    expect(atTimes(working([traders(-5, 16)]))[0]!.slice(0, 4)).toEqual(['With marsh traders', '−5 from Bog folk', 'Charm 6', 'Reaction −2']);
  });
});

describe('a column read a step higher (#2591)', () => {
  const step = { columnSteps: { MUS: { openDoors: 1 } } };

  // Purpose 4: 11 reads the 14 to 20 row's chance, and says from whom.
  it("shows the next row's chance and who gives it, in either order of the table", () => {
    const from = ['Open doors: 2-in-8 from Muscle, one step higher from Bog folk | 4-in-8'];
    expect(counted(working([step], { key: 'MUS' }))).toEqual(from);
    expect(counted(working([step], { key: 'MUS', rules: [{ abilityModifiers: { MUS: [...MUS].reverse() } }] }))).toEqual(from);
  });

  // Purpose 4: at the top there is no better chance, so no giver is named.
  it('stays at the last row', () => {
    expect(counted(working([step], { key: 'MUS', score: 15 }))).toEqual(['Open doors | 4-in-8']);
  });

  // Purpose 4: two givers of one step are one step.
  it('takes the same step from two givers once', () => {
    expect(counted(working([step], { klass: [step], key: 'MUS', score: 5 }))).toEqual(['Open doors: 1-in-8 from Muscle, one step higher from Bog folk | 2-in-8']);
  });

  // Purpose 4: in a situation the step stands at times, and the figures the app fills do not take it.
  it('stands at times with a situation, and only then', () => {
    const w = working([{ when: 'with a crowbar', ...step }], { key: 'MUS' });
    expect(counted(w)).toEqual(['Open doors | 2-in-8']);
    expect(atTimes(w)).toEqual([['With a crowbar', 'one step higher from Bog folk', 'Open doors 4-in-8']]);
    const all = (bonuses: Given) => columnStepsOf(bonusListOf({ race: { name: 'Bog folk', bonuses }, klass: null, level: 1, scores: {}, picked: [] } as unknown as Parameters<typeof bonusListOf>[0]));
    expect(all([{ when: 'with a crowbar', ...step }])).toEqual({});
    expect(all([step])).toEqual({ MUS: { openDoors: 1 } });
  });
});
