// Running an activity (M5b step 3, build order 1; ruled 2026-10-30, D3, S4-8; docs/05 "Activities", 07 Activities).
// Invented fixtures only.
import { describe, expect, it } from 'vitest';
import { fenRules, plainRules } from './fixtures.ts';
import { readExploration } from './modes.ts';
import { timeUnits } from './clock.ts';
import { skillOdds } from '../characters/skillOdds.ts';
import { successChance } from '../library/skillChance.ts';
import {
  activityModifierWords,
  actorCap,
  actorsFor,
  bestRoll,
  costLine,
  finderOf,
  rollPlan,
  spendOf,
  usableActivities,
  yieldLine,
  type ActorFacts,
} from './activities.ts';

const units = timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24, turnsPerHour: 6 });
const fen = readExploration([plainRules, fenRules]);
const roam = fen.modes.find((m) => m.id === 'roam')!;
const creep = fen.modes.find((m) => m.id === 'creep')!;
const marsh = roam.terrain.find((t) => t.id === 'marsh')!;
const notMarsh = roam.terrain.find((t) => t.id !== 'marsh')!;
const ids = (list: { activity: { id: string } }[]) => list.map((u) => u.activity.id);

const facts = (id: string, name: string, skills: string[] = [], items: string[] = []): ActorFacts => ({ id, name, skills: new Set(skills), items: new Set(items) });
const lurker = facts('a', 'Bog lurker', ['pry'], ['crowbar']);
const warden = facts('b', 'Lantern Warden', ['pry']);
const witch = facts('c', 'Reed witch');

describe('which activities are offered (07 onlyOnTerrain, onlyWithOption, requires)', () => {
  it('onlyOnTerrain shows an activity only on its terrain', () => {
    expect(ids(usableActivities(roam, units, { terrain: marsh }))).toContain('gather-reeds');
    expect(ids(usableActivities(roam, units, { terrain: notMarsh }))).not.toContain('gather-reeds');
  });

  it('onlyWithOption hides an activity while its option is off (and its season must match)', () => {
    expect(ids(usableActivities(roam, units, { season: 'wet', choices: {} }))).not.toContain('eel-run');
    expect(ids(usableActivities(roam, units, { season: 'wet', choices: { eels: 'on' } }))).toContain('eel-run');
  });

  it("a character without the `requires` skill or item isn't offered", () => {
    const pry = creep.activities.find((a) => a.id === 'pry-lid')!;
    expect(actorsFor(pry, [lurker, warden, witch]).map((a) => a.name)).toEqual(['Bog lurker']);
  });
});

describe('cost, roll and finder (S4-8, D3)', () => {
  it('the cost line names the budget, all of it, or the time; the spend never goes below 0', () => {
    const forage = usableActivities(roam, units, {}).find((u) => u.activity.id === 'forage')!;
    const hunt = usableActivities(roam, units, {}).find((u) => u.activity.id === 'hunt')!;
    expect(costLine({ kind: 'budget', amount: 3 }, 5, 'Travel points', { one: 'point', many: 'points' })).toBe('3 points');
    expect(costLine(hunt.cost, 5, 'Travel points', { one: 'point', many: 'points' })).toBe("All of today's travel points (5)");
    expect(costLine({ kind: 'time', seconds: 7200 }, 5, 'Travel points', { one: 'point', many: 'points' })).toBe('2 hours');
    expect([spendOf(hunt.cost, 5), spendOf(forage.cost, 5), spendOf({ kind: 'time', seconds: 60 }, 5), spendOf(hunt.cost, -2)]).toEqual([5, 0, 0, 0]);
  });

  it('searchCost comes from the terrain (fromTerrain)', () => {
    const gather = usableActivities(roam, units, { terrain: marsh }).find((u) => u.activity.id === 'gather-reeds')!;
    expect(gather.cost.kind).toBe('budget');
  });

  it("the roll explains itself with each modifier and its source; a skill's value shows when known", () => {
    const gather = roam.activities.find((a) => a.id === 'gather-reeds')!;
    const plan = rollPlan(gather, witch, [{ label: 'Reed witch: knows the reeds', add: 1 }]);
    expect(plan.instructions).toBe('Roll a WIS check');
    expect(plan.modifiers.map((m) => [m.label, m.add, m.source])).toEqual([
      ['A whole day at it', 1, 'rules'],
      ['Reed witch: knows the reeds', 1, 'party'],
    ]);
    const listen = { chance: { skill: 'hear' }, modifiers: [] };
    const known = { ...witch, skillShown: new Map([['hear', { name: 'Hear noise', shown: '2-in-6', odds: 'Succeeds on 1–2, 2 in 6' }]]) };
    expect(rollPlan(listen, known).instructions).toBe('Roll Hear noise (2-in-6), Succeeds on 1–2, 2 in 6');
  });

  // Purpose: a skill on a d8 reads "1-in-8" and its low face in an activity's roll line, the figure the Player screen
  // shows (#526, #1891; the player's activity button and the GM's request card both draw this line).
  it('writes a d8 skill’s figure "1-in-8" in the roll line', () => {
    const listen = { chance: { skill: 'fen' }, modifiers: [] };
    const known = { ...witch, skillShown: new Map([['fen', { name: 'Fenlore', ...skillOdds(1, 'd8') }]]) };
    expect(rollPlan(listen, known).instructions).toBe('Roll Fenlore (1-in-8), Succeeds on 1, 1 in 8');
  });

  /** The reed witch with one skill, Hear noise, written as the sheet writes it; a value in words keeps its chance. */
  const hearing = (value: number | string, die?: string, rollMode?: string): ActorFacts => ({ ...witch, skillShown: new Map([['hear', { name: 'Hear noise', ...skillOdds(value, die, rollMode), chance: successChance(value, { die, rollMode }) }]]) });
  const listenWith = (...modifiers: { when: string; add: number; note: string | null }[]) => ({ chance: { skill: 'hear' }, modifiers });

  // Purpose (#1891): of several rolls the lowest is the best where the low faces succeed, the highest for a target.
  it('a low roll is the better one for "2-in-6", a run of low faces and a percentage, a high one for "5+"', () => {
    const better = (...skill: Parameters<typeof hearing>) => rollPlan(listenWith(), hearing(...skill)).better;
    expect([better(2, 'd6'), better(1, 'd8'), better('1-3', 'd6'), better(35, '%')]).toEqual(['low', 'low', 'low', 'low']);
    expect([better(5, 'd6', 'equal-or-over'), better('5-6', 'd6')]).toEqual(['high', 'high']);
  });

  // Purpose (#1891): a bonus that always holds raises the chance: 2-in-6 with +1 succeeds on 1–3. Added to the roll it
  // would do the opposite (a roll of 2 would read 3 and fail), so the line says it is the chance's.
  it('a bonus raises the chance, and its line says so', () => {
    const plan = rollPlan(listenWith(), hearing(2, 'd6'), [{ label: 'quiet boots', add: 1 }]);
    expect(plan.instructions).toBe('Roll Hear noise (2-in-6), Succeeds on 1–3, 3 in 6');
    expect(plan.modifiers.map(activityModifierWords)).toEqual(['+1 to the chance, quiet boots, the party']);
    // A run of low faces in the pack's own words is raised the same way.
    expect(rollPlan(listenWith(), hearing('1-3', 'd6'), [{ label: 'quiet boots', add: 1 }]).instructions).toBe('Roll Hear noise (1-3), Succeeds on 1–4, 4 in 6');
  });

  // Purpose (#1891): a penalty lowers the chance, to no face at all at the least; a bonus stops at the die.
  it('a penalty lowers the chance, and neither goes past the die', () => {
    const line = (value: number, add: number) => rollPlan(listenWith(), hearing(value, 'd6'), [{ label: 'the wind', add }]).instructions;
    expect(line(3, -1)).toBe('Roll Hear noise (3-in-6), Succeeds on 1–2, 2 in 6');
    expect(line(1, -2)).toBe('Roll Hear noise (1-in-6), No face succeeds, 0 in 6');
    expect(line(5, 4)).toBe('Roll Hear noise (5-in-6), Succeeds on 1–6, 6 in 6');
  });

  // Purpose (#1891): one that holds only at times is not in the roll line; its own line says the faces it comes to, on
  // top of those that always hold, within the die.
  it('a modifier that holds only at times says the faces it comes to', () => {
    const activity = listenWith({ when: 'fullDay', add: 1, note: null }, { when: 'storm', add: -9, note: 'Thunder' });
    const plan = rollPlan(activity, hearing(2, 'd6'), [{ label: 'quiet boots', add: 1 }]);
    expect(plan.instructions).toBe('Roll Hear noise (2-in-6), Succeeds on 1–3, 3 in 6');
    expect(plan.modifiers.map(activityModifierWords)).toEqual([
      '+1 to the chance, a whole day at it, the rules, then succeeds on 1–4',
      '−9 to the chance, Thunder (when storm), the rules, then no face succeeds',
      '+1 to the chance, quiet boots, the party',
    ]);
    expect(rollPlan(activity, hearing(2, 'd6')).instructions).toBe('Roll Hear noise (2-in-6), Succeeds on 1–2, 2 in 6');
  });

  // Purpose (#1891): a target and a percentage read as before, the number beside them as it was.
  it('leaves a target and a percentage as they were', () => {
    const day = listenWith({ when: 'fullDay', add: 1, note: null });
    const target = rollPlan(day, hearing(5, 'd6', 'equal-or-over'), [{ label: 'quiet boots', add: 1 }]);
    expect(target.instructions).toBe('Roll Hear noise (5+), Succeeds on 5 or more, 2 in 6');
    expect(target.modifiers.map(activityModifierWords)).toEqual(['+1 a whole day at it, the rules', '+1 quiet boots, the party']);
    const percentage = rollPlan(day, hearing(35, '%'));
    expect(percentage.instructions).toBe('Roll Hear noise (35%), Succeeds on 35 or less on d100, 35 in 100');
    expect(percentage.modifiers.map(activityModifierWords)).toEqual(['+1 a whole day at it, the rules']);
  });

  // Purpose (#1891): on the GM's request no character is known, so neither is the die: the number is still the chance's.
  it('says a number is the chance’s where the skill is not known', () => {
    const plan = rollPlan(listenWith({ when: 'fullDay', add: 1, note: null }), null);
    expect(plan.instructions).toBe('Roll hear');
    expect(plan.modifiers.map(activityModifierWords)).toEqual(['+1 to the chance, a whole day at it, the rules']);
  });

  it('bestOf keeps the best of several rolls, and the best roller finds the yield', () => {
    const rolls = [
      { actorId: 'a', roll: 4 },
      { actorId: 'b', roll: 9 },
      { actorId: 'c', roll: 2 },
    ];
    expect(bestRoll(rolls, 'high')).toEqual({ actorId: 'b', roll: 9 });
    expect(bestRoll(rolls, 'low')).toEqual({ actorId: 'c', roll: 2 });
    expect(finderOf({ bestOf: true }, ['a', 'b', 'c'], rolls, 'high')).toBe('b');
    // Without bestOf, or with no rolls, the first to act finds it.
    expect(finderOf({ bestOf: false }, ['a', 'b'], rolls, 'high')).toBe('a');
    expect(finderOf({ bestOf: true }, ['c'], [], 'high')).toBe('c');
    expect(finderOf({ bestOf: true }, [], rolls, 'high')).toBeNull();
  });

  it('who: one, several capped by maxActors, the party all', () => {
    expect(actorCap({ who: 'one', maxActors: null }, 4)).toBe(1);
    expect(actorCap({ who: 'several', maxActors: 3 }, 5)).toBe(3);
    expect(actorCap({ who: 'several', maxActors: null }, 5)).toBe(5);
    expect(actorCap({ who: 'party', maxActors: 2 }, 5)).toBe(5);
  });

  it('the yield line names how many, the item and whose pack', () => {
    expect(yieldLine(3, 'Reed bundles', 'Tam')).toBe("3 Reed bundles → Tam’s pack");
  });
});
