// The training reader (LU10, #832; seam 1): the weeks and the cost, alone and with a mentor, the mentors who qualify,
// and the pack's mentors for the GM's list. Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { RequirementGate } from '../library/levelUpRules.ts';
import { costWords, packMentorsOf, trainingCoinOf, trainingOf, weeksOpening, type TrainingMentor } from './training.ts';

const RULE: RequirementGate = {
  kind: 'requirement',
  option: null,
  note: 'A week or more under a mentor of the warden’s own calling.',
  source: 'p. 44',
  id: 'mentoring',
  name: 'Training',
  weeks: { roll: '1d4' },
  cost: { coin: 50, perWeek: true, timesLevel: true },
  by: { sameClass: true, levelAbove: true },
  alone: { weeksTimes: 2, costTimes: 1 },
  xpWhile: 'lost',
  inDowntime: true,
};

const mentor = (id: string, extra: Partial<TrainingMentor> = {}): TrainingMentor => ({ id, name: id, classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep', ...extra });

describe('trainingOf', () => {
  // Purpose (#2642): a week is priced at the level the character has now, not at the level trained for.
  it('with a mentor, the cost is the rate times the weeks times the character’s present level', () => {
    const read = trainingOf(RULE, { level: 4, alone: false, roll: 3, classId: 'lantern-warden', mentors: [] });
    expect(read).toMatchObject({ weeks: 3, cost: 450, rate: 50, aloneAllowed: true });
    expect(trainingOf(RULE, { level: 2, alone: false, roll: 3, classId: 'lantern-warden', mentors: [] }).cost).toBe(150);
  });

  // Purpose (#2642, point 3; Francis, 30 Dec 2026, "Half in all"): the pack's cost factor for training alone is held
  // against the whole price with a mentor, so the longer weeks do not raise it.
  it('alone, the weeks are doubled and the whole cost is halved, by the pack’s factors', () => {
    const rule = { ...RULE, alone: { weeksTimes: 2, costTimes: 0.5 } };
    const asked = { level: 4, roll: 2, classId: 'lantern-warden', mentors: [] };
    expect(trainingOf(rule, { ...asked, alone: false })).toMatchObject({ weeks: 2, cost: 300 });
    expect(trainingOf(rule, { ...asked, alone: true })).toMatchObject({ weeks: 4, cost: 150 });
  });

  // Purpose (#2642, point 3; hard rule 8): half of an odd price is still a whole number of coins.
  it('alone, half of an odd price is a whole number of coins', () => {
    const rule: RequirementGate = { ...RULE, cost: { coin: 25, perWeek: true, timesLevel: true }, alone: { weeksTimes: 2, costTimes: 0.5 } };
    expect(trainingOf(rule, { level: 2, alone: true, roll: 1, classId: 'lantern-warden', mentors: [] })).toMatchObject({ weeks: 2, cost: 13 });
  });

  it('a pack with no alone factor trains only with a mentor: alone reads as with one', () => {
    const read = trainingOf({ ...RULE, alone: null }, { level: 4, alone: true, roll: 3, classId: 'lantern-warden', mentors: [] });
    expect(read).toMatchObject({ weeks: 3, cost: 450, aloneAllowed: false });
  });

  it('with no cost in the pack the training is free', () => {
    expect(trainingOf({ ...RULE, cost: null }, { level: 4, alone: false, roll: 2, classId: null, mentors: [] })).toMatchObject({ cost: 0, rate: null });
  });

  // Purpose (#2642): the mentor's own level is held against the character's present level (3 here), and how far they
  // train (`trainsTo`) against the level trained for (4 here).
  it('only mentors of the same class, of a level above the character’s, whose trains-to reaches the level trained for, qualify', () => {
    const mentors = [
      mentor('Dame Orrin'),
      mentor('One level above', { level: 4, trainsTo: 4 }),
      mentor('Same level', { level: 3, trainsTo: null }),
      mentor('Stops short', { level: 9, trainsTo: 3 }),
      mentor('Brother Fenn', { classes: ['hedge-caster'], level: 9, trainsTo: null }),
      mentor('Anyone', { classes: 'any', level: 9, trainsTo: null }),
    ];
    const read = trainingOf(RULE, { level: 4, alone: false, roll: 2, classId: 'lantern-warden', mentors });
    expect(read.mentors.map((m) => m.id)).toEqual(['Dame Orrin', 'One level above', 'Anyone']);
    expect(read.otherClass.map((m) => m.id)).toEqual(['Brother Fenn']);
  });

  it('a pack that asks neither the same class nor a level above lets every shown mentor train', () => {
    const read = trainingOf({ ...RULE, by: { sameClass: false, levelAbove: false } }, { level: 4, alone: false, roll: 2, classId: 'lantern-warden', mentors: [mentor('Brother Fenn', { classes: ['hedge-caster'], level: 2, trainsTo: null })] });
    expect(read.mentors).toHaveLength(1);
    expect(read.otherClass).toHaveLength(0);
  });
});

describe('the weeks and the cost in words', () => {
  it('a roll opens on its average, rounded down; a set number on itself', () => {
    expect(weeksOpening(RULE)).toEqual({ weeks: 2, dice: '1d4' });
    expect(weeksOpening({ ...RULE, weeks: { set: 3 } })).toEqual({ weeks: 3, dice: null });
    expect(weeksOpening({ ...RULE, weeks: null })).toEqual({ weeks: 1, dice: null });
  });

  // Purpose (#2642): the words name the level that the cost is counted from, the character's present one.
  it('says the working in the form 75-D3 draws, at the character’s present level', () => {
    const coin = (n: number) => `${n} herons`;
    const read = trainingOf(RULE, { level: 4, alone: false, roll: 3, classId: null, mentors: [] });
    expect(costWords(RULE, read, 4, false, coin)).toBe('3 weeks at level 3 × 50 herons a week');
    const one = trainingOf(RULE, { level: 4, alone: false, roll: 1, classId: null, mentors: [] });
    expect(costWords({ ...RULE, cost: { coin: 50, perWeek: true, timesLevel: false } }, one, 4, false, coin)).toBe('1 week × 50 herons a week');
    expect(costWords({ ...RULE, cost: { coin: 50, perWeek: false, timesLevel: true } }, read, 4, false, coin)).toBe('Level 3 × 50 herons');
  });

  // Purpose (#2642, point 3): alone, the words name the weeks that are paid for, not the longer weeks it takes, so the
  // working gives the sum beside it (3 × 3 × 50 × 0.5 = 225).
  it('alone, the working names the weeks paid for and the cost’s factor', () => {
    const coin = (n: number) => `${n} herons`;
    const rule = { ...RULE, alone: { weeksTimes: 2, costTimes: 0.5 } };
    const read = trainingOf(rule, { level: 4, alone: true, roll: 3, classId: null, mentors: [] });
    expect(read).toMatchObject({ weeks: 6, cost: 225 });
    expect(costWords(rule, read, 4, true, coin)).toBe('3 weeks at level 3 × 50 herons a week, × 0.5 alone');
  });
});

describe('the setting’s coin and the pack’s mentors', () => {
  it('counts the cost in the coin worth 1, else the first listed', () => {
    const denominations = [{ key: 'crown', label: 'crowns' }, { key: 'heron', label: 'herons' }];
    const rules = [{ currency: [{ key: 'crown', valueInBase: 10 }, { key: 'heron', valueInBase: 1 }] }];
    expect(trainingCoinOf(rules, denominations)?.key).toBe('heron');
    expect(trainingCoinOf([], denominations)?.key).toBe('crown');
    expect(trainingCoinOf([], [])).toBeNull();
  });

  it('lists every person with a mentor block, with where to find them in the players’ words', () => {
    const entries = [
      { kind: 'npc', packId: 'pack-1', packEntryId: 'orrin', name: 'Dame Orrin', data: { mentor: { classes: ['lantern-warden'], level: 7, trainsTo: 6, placeId: 'keep' } } },
      { kind: 'npc', packId: 'pack-1', packEntryId: 'miller', name: 'The miller', data: {} },
      { kind: 'location', packId: 'pack-1', packEntryId: 'keep', name: 'Keep of the Drowned (GM)', data: { playerView: { name: 'The Fenwatch keep' } } },
    ];
    expect(packMentorsOf(entries)).toEqual([
      { packId: 'pack-1', entryId: 'orrin', words: { name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep' } },
    ]);
  });
});
