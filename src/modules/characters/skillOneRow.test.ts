// One row for two skills that are one (ticket #250; plf-1 to plf-3, pfb-1): the skills reader (play.ts skillsOf) with
// what the rules fill (fills.ts ruleFills, skillBests). Every name and number is invented. Purposes:
//   A class skill an everyone's skill names in `fill.best` has no row while its value is comparable; the class's other
//   skills keep theirs; with no link, both show.
//   `fromClass` only when the class's chance is the one used: not on a tie (whichever the pack lists first), nor when
//   the general chance is better.
//   The hidden skill stays readable for what reads every skill (an activity), through `everySkill`.
import { describe, expect, it } from 'vitest';
import { ruleFills, skillBests, type Filled } from '../library/fills.ts';
import { everySkill, skillsOf } from './play.ts';

const listening = (defaultValue: number, best: unknown[] = ['base', { classSkill: 'EAR' }]) => ({ id: 'listen', name: 'Listening', die: 'd6', default: defaultValue, fill: { best } });
const stalker = { skills: { names: { EAR: 'Keen ear', WL: 'Work locks' }, die: 'd6', gmRolls: ['EAR'] } };

/** The Skills list for a stalker whose class skills are `values`, as the sheet reads it. */
function listOf(rulesSets: Record<string, unknown>[], values: Record<string, number | string>) {
  const character = { klass: stalker, race: null };
  const hooked: Filled = Object.fromEntries(Object.entries(values).map(([code, v]) => [`skills.${code}`, v]));
  const filled = { ...hooked, ...ruleFills(rulesSets, character, hooked) };
  return skillsOf(filled, stalker, {}, rulesSets, { bests: skillBests(rulesSets, character, hooked) });
}
const rows = (skills: ReturnType<typeof skillsOf>) => skills.map((s) => `${s.name} ${s.shown}${s.fromClass ? ` (from ${s.fromClass.name}, ${s.fromClass.shown})` : ''}${s.gmRolls ? ' GM' : ''}`);

describe('one row for two skills that are one (plf-1 to plf-3)', () => {
  it('folds Keen ear into Listening when the class’s chance is better, and says so', () => {
    // Purpose: Listening shows 3-in-6 from Keen ear, is a GM roll as Keen ear is, and Work locks keeps its row.
    expect(rows(listOf([{ skills: [listening(1)] }], { EAR: 3, WL: 2 }))).toEqual(['Listening 3-in-6 (from Keen ear, 3-in-6) GM', 'Work locks 2-in-6']);
  });

  it('has no line on a tie, even when the pack lists the class skill first', () => {
    // Purpose: "No line ... on a tie" holds whichever way round `fill.best` lists the two.
    expect(rows(listOf([{ skills: [listening(2)] }], { EAR: 2 }))).toEqual(['Listening 2-in-6 GM']);
    expect(rows(listOf([{ skills: [listening(2, [{ classSkill: 'EAR' }, 'base'])] }], { EAR: 2 }))).toEqual(['Listening 2-in-6 GM']);
  });

  it('has no line when the general chance is better, and Keen ear still has no row', () => {
    // Purpose: the skill's own chance counted, so the pop-up says nothing of the class.
    expect(rows(listOf([{ skills: [listening(3)] }], { EAR: 1 }))).toEqual(['Listening 3-in-6 GM']);
  });

  it('shows both rows when Keen ear is in words, or when nothing links the two', () => {
    // Purpose: plf-2, a value that can't be compared; and a pack with no `fill.best` is as built.
    expect(rows(listOf([{ skills: [listening(1)] }], { EAR: 'sharp' }))).toEqual(['Listening 1-in-6', 'Keen ear sharp GM']);
    expect(rows(listOf([{ skills: [{ id: 'listen', name: 'Listening', die: 'd6', default: 1 }] }], { EAR: 3 }))).toEqual(['Listening 1-in-6', 'Keen ear 3-in-6 GM']);
  });

  it('keeps the hidden skill for what reads every skill', () => {
    // Purpose: an activity that names Keen ear still finds it (everySkill), with its own figure.
    const skills = listOf([{ skills: [listening(1)] }], { EAR: 3, WL: 2 });
    expect(everySkill(skills).map((s) => `${s.code} ${s.shown}`)).toEqual(['listen 3-in-6', 'EAR 3-in-6', 'WL 2-in-6']);
  });

  it('folds one class skill into both everyone’s skills that name it', () => {
    // Purpose: two everyone's skills naming Keen ear in `fill.best` each say "from Keen ear" and are a GM roll; the
    // second is not left without them (review nit 3), and Keen ear still has no row.
    const spotting = { id: 'spot', name: 'Spotting', die: 'd6', default: 1, fill: { best: ['base', { classSkill: 'EAR' }] } };
    expect(rows(listOf([{ skills: [listening(1), spotting] }], { EAR: 3, WL: 2 }))).toEqual([
      'Listening 3-in-6 (from Keen ear, 3-in-6) GM',
      'Spotting 3-in-6 (from Keen ear, 3-in-6) GM',
      'Work locks 2-in-6',
    ]);
  });
});
