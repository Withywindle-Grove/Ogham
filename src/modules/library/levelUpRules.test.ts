// The level-up loop's pack shapes, read (spec level-up-loop, LU1, Seam 1). Invented packs only (hard rule 2).
import { describe, expect, it } from 'vitest';
import { abilityLevelsOf, challengeAt, hpGainOf, levelGatesOf, mentorOf, readGate, traitListLevelsOf, xpRulesOf, xpSourcesOf } from './levelUpRules.ts';

describe('XP sources', () => {
  it('always has the three core sources first, even when a pack lists none', () => {
    expect(xpSourcesOf([]).map((s) => [s.id, s.name, s.core, s.fedBy])).toEqual([
      ['foes', 'Foes', true, 'app'],
      ['treasure', 'Treasure', true, 'app'],
      ['gm', 'From the GM', true, 'app'],
    ]);
  });

  it('puts a pack’s own source after the core three as a bucket of its own, fed only by the GM', () => {
    const sources = xpSourcesOf([{ xp: { sources: [{ id: 'shrines', name: 'Hidden shrines', note: 'Found, not fought.' }, { id: 'foes', name: 'Beasts' }] } }]);
    expect(sources.map((s) => s.id)).toEqual(['foes', 'treasure', 'gm', 'shrines']);
    expect(sources[0]).toMatchObject({ name: 'Beasts', core: true, fedBy: 'app' });
    expect(sources[3]).toEqual({ id: 'shrines', name: 'Hidden shrines', note: 'Found, not fought.', core: false, fedBy: 'gm' });
  });

  it('passes over a source with no id, and keeps a source two packs list once, with the later pack’s words', () => {
    const sources = xpSourcesOf([{ xp: { sources: [{ name: 'Nameless' }, { id: 'songs', name: 'Songs' }] } }, { xp: { sources: [{ id: 'songs', name: 'Ballads' }] } }]);
    expect(sources.map((s) => `${s.id}:${s.name}`)).toEqual(['foes:Foes', 'treasure:Treasure', 'gm:From the GM', 'songs:Ballads']);
  });
});

describe('the XP rules', () => {
  it('takes the spec’s defaults when the pack says nothing', () => {
    expect(xpRulesOf([{}])).toEqual({ treasurePerGp: null, magical: false, retainerShare: null, hirelingShare: 0, rounding: 'nearest', maxOneLevelPerSession: false, excess: 'lost' });
  });

  it('reads each field the pack writes', () => {
    const rules = xpRulesOf([{ xp: { treasure: { perGp: 1, magical: true }, retainerShare: 0.5, shares: { hireling: 0.25 }, rounding: 'down', maxOneLevelPerSession: true, excess: 'kept' } }]);
    expect(rules).toEqual({ treasurePerGp: 1, magical: true, retainerShare: 0.5, hirelingShare: 0.25, rounding: 'down', maxOneLevelPerSession: true, excess: 'kept' });
  });

  it('reads magical treasure under an option, and anything else as false', () => {
    expect(xpRulesOf([{ xp: { treasure: { perGp: 1, magical: { option: 'glimmer-xp' } } } }]).magical).toEqual({ option: 'glimmer-xp' });
    expect(xpRulesOf([{ xp: { treasure: { perGp: 1, magical: 'yes' } } }]).magical).toBe(false);
  });

  it('lets the top rules set of the stack win, field by field', () => {
    const rules = xpRulesOf([{ xp: { rounding: 'up', retainerShare: 0.5 } }, { xp: { rounding: 'down' } }]);
    expect(rules.rounding).toBe('down');
    expect(rules.retainerShare).toBe(0.5);
  });

  it('passes over values in a shape it can’t read, taking the default', () => {
    const rules = xpRulesOf([{ xp: { rounding: 'sideways', excess: 'banked', retainerShare: 2, shares: { hireling: 'half' } } }]);
    expect(rules).toMatchObject({ rounding: 'nearest', excess: 'lost', retainerShare: null, hirelingShare: 0 });
  });
});

describe('the level gates', () => {
  it('has no gate when the pack says nothing', () => {
    expect(levelGatesOf([{}])).toEqual({ gates: [], from: 'none' });
  });

  it('maps the older levelUp.when: downtime to a time gate, anyTime to none', () => {
    expect(levelGatesOf([{ levelUp: { when: 'downtime' } }])).toEqual({ gates: [{ kind: 'time', option: null, note: null, source: null }], from: 'when' });
    expect(levelGatesOf([{ levelUp: { when: 'anyTime' } }])).toEqual({ gates: [], from: 'when' });
  });

  it('keeps several gates on one rules set in order, each with its option, and reads gates over when', () => {
    const { gates, from } = levelGatesOf([{ levelUp: { when: 'anyTime', gates: [{ kind: 'place', note: 'Only in safety.', source: 'p. 1' }, { kind: 'time', option: 'slow-levels' }, { kind: 'drift' }] } }]);
    expect(from).toBe('gates');
    expect(gates).toEqual([
      { kind: 'place', option: null, note: 'Only in safety.', source: 'p. 1' },
      { kind: 'time', option: 'slow-levels', note: null, source: null },
    ]);
  });

  it('reads a training requirement with its weeks, cost, who may train, the alone variant and XP while training', () => {
    const gate = readGate({
      kind: 'requirement', id: 'mentoring', name: 'Mentoring', note: 'Learn from a master.', option: ['mentors=on'],
      weeks: { roll: '1d4' }, cost: { coin: 100, perWeek: true, timesLevel: true }, by: { sameClass: true, levelAbove: true },
      alone: { weeksTimes: 2, costTimes: 0.5 }, xpWhile: 'lost', inDowntime: true,
    });
    expect(gate).toEqual({
      kind: 'requirement', id: 'mentoring', name: 'Mentoring', note: 'Learn from a master.', source: null, option: 'mentors=on',
      weeks: { roll: '1d4' }, cost: { coin: 100, perWeek: true, timesLevel: true }, by: { sameClass: true, levelAbove: true },
      alone: { weeksTimes: 2, costTimes: 0.5 }, xpWhile: 'lost', inDowntime: true,
    });
  });

  it('gives a bare requirement its defaults: set weeks read, no cost, anyone trains, not alone, XP kept', () => {
    expect(readGate({ kind: 'requirement', id: 'r', name: 'R', weeks: { set: 2 } })).toMatchObject({ weeks: { set: 2 }, cost: null, by: { sameClass: false, levelAbove: false }, alone: null, xpWhile: 'kept', inDowntime: false });
    expect(readGate({ kind: 'requirement', id: 'r', name: 'R', weeks: { roll: 'often' } })).toMatchObject({ weeks: null });
  });

  it('lets the top rules set that writes levelUp win', () => {
    expect(levelGatesOf([{ levelUp: { gates: [{ kind: 'place' }] } }, { levelUp: { when: 'anyTime' } }])).toEqual({ gates: [], from: 'when' });
  });
});

describe('a person’s mentor', () => {
  it('reads the classes, level and trainsTo, the place falling back to the person’s own', () => {
    expect(mentorOf({ id: 'old-reed', locationId: 'mill', mentor: { classes: ['lantern-warden'], level: 6, trainsTo: 5 } })).toEqual({ classes: ['lantern-warden'], level: 6, trainsTo: 5, placeId: 'mill' });
    expect(mentorOf({ id: 'sage', locationId: 'mill', mentor: { classes: 'any', level: 9, placeId: 'tower' } })).toEqual({ classes: 'any', level: 9, trainsTo: null, placeId: 'tower' });
  });

  it('is no mentor without a level or a class', () => {
    expect(mentorOf({ id: 'a', mentor: { classes: [], level: 3 } })).toBeNull();
    expect(mentorOf({ id: 'b', mentor: { classes: 'any' } })).toBeNull();
    expect(mentorOf({ id: 'c' })).toBeNull();
  });
});

describe('levels on abilities, trait lists and progression rows', () => {
  it('lists the levels an ability changes at, from its uses and its own byLevel table, after the first row', () => {
    const ability = { name: 'Reed song', fromLevel: 2, uses: { byLevel: [{ level: 2, count: 1 }, { level: 6, count: 2 }], per: 'day' }, byLevel: [{ level: 2, range: 'near' }, { level: 4, range: 'far' }, { level: 6, range: 'far' }] };
    expect(abilityLevelsOf(ability)).toEqual({ fromLevel: 2, changesAt: [4, 6] });
    expect(abilityLevelsOf({ name: 'Plain' })).toEqual({ fromLevel: null, changesAt: [] });
  });

  // Purpose (#2641): a first row above the level an ability comes at is a change; one at that level is not.
  it('counts a first row above the ability’s own level as a change', () => {
    const uses = { byLevel: [{ level: 5, count: 1 }], per: 'day' };
    expect(abilityLevelsOf({ name: 'Call the heron', uses }).changesAt).toEqual([5]);
    expect(abilityLevelsOf({ name: 'Call the heron', fromLevel: 5, uses }).changesAt).toEqual([]);
  });

  // Purpose (#2641, clw-8): a challenge is read on its own level alone, and only as words.
  it('reads a level’s challenge', () => {
    const klass = { progression: [{ level: 9, challenge: ' Win the great lantern. ' }, { level: 10, challenge: 3 }] };
    expect(challengeAt(klass, 9)).toBe('Win the great lantern.');
    expect([challengeAt(klass, 10), challengeAt(klass, 11), challengeAt(null, 9)]).toEqual([null, null, null]);
  });

  it('reads a trait list’s later levels with its classes, or none', () => {
    expect(traitListLevelsOf({ atLevels: [5, 1, 10], forClasses: ['lantern-warden'] })).toEqual({ atLevels: [1, 5, 10], forClasses: ['lantern-warden'] });
    expect(traitListLevelsOf({ atLevels: [0] })).toBeNull();
    expect(traitListLevelsOf({})).toBeNull();
  });

  it('reads a progression row’s set hit point gain, addCon false when absent', () => {
    expect(hpGainOf({ level: 10, hpGain: { fixed: 2, addCon: true } })).toEqual({ fixed: 2, addCon: true });
    expect(hpGainOf({ level: 10, hpGain: { fixed: 2 } })).toEqual({ fixed: 2, addCon: false });
    expect(hpGainOf({ level: 10, hpGain: 2 })).toBeNull();
    expect(hpGainOf({ level: 3 })).toBeNull();
  });
});
