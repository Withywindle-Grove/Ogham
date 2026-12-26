// The figures typed in Edit over the setting's (#1846, #1057): which stored values count as typed, and what the saves and
// skills lists make of them. Invented names and numbers only.
import { describe, expect, it } from 'vitest';
import type { Filled } from '../library/fills.ts';
import { actionFigure, type ActionCharacter } from './actionFigures.ts';
import { savesOf, skillsOf } from './play.ts';
import { typedFigures } from './typedFigures.ts';

const field = (key: string, fill: string | null, hidden = false) => ({ key, fill, hidden });
const FIELDS = [field('mire', 'saves.mire'), field('hark', ' skills.hark '), field('title', 'title'), field('speed', 'movement'), field('motto', null)];

describe('what counts as typed', () => {
  // Purpose: creation stores the rules' figures in the same fields, so only a marked value is somebody's typing; a value
  // with no mark follows the rules, or it would stand still at the next level.
  it('is a save, a skill or the title with its mark, and nothing else', () => {
    const values = { mire: 9, hark: 2, title: ' Reed Reader ', speed: 45, motto: 'Dry boots.' };
    expect(typedFigures(FIELDS, values, [])).toEqual({});
    expect(typedFigures(FIELDS, values, ['mire'])).toEqual({ 'saves.mire': 9 });
    expect(typedFigures(FIELDS, values, ['mire', 'hark', 'title', 'speed', 'motto'])).toEqual({ 'saves.mire': 9, 'skills.hark': 2, title: 'Reed Reader' });
  });

  // Purpose: 0 is a figure; an emptied box is not, even with a mark left behind.
  it('keeps 0 and leaves out an empty value', () => {
    expect(typedFigures(FIELDS, { mire: 0, hark: '', title: '  ' }, ['mire', 'hark', 'title'])).toEqual({ 'saves.mire': 0 });
    expect(typedFigures(FIELDS, null, ['mire'])).toEqual({});
  });

  // Purpose (hard rule 5): a hidden field's value is the GM's alone and never reaches a figure the player reads.
  it('gives nothing for a hidden field', () => {
    expect(typedFigures([field('mire', 'saves.mire', true)], { mire: 9 }, ['mire'])).toEqual({});
  });

  // Purpose: a figure kept in a text field works as a number, or a skill would have no chance to roll; two fields over
  // one figure give one answer, the first's.
  it('reads a number kept as words, and the first of two fields', () => {
    const typed = typedFigures([field('a', 'skills.hark'), field('b', 'skills.hark')], { a: '3', b: '5' }, ['a', 'b']);
    expect(typed).toEqual({ 'skills.hark': 3 });
  });
});

describe('the saves with one typed', () => {
  const rules = [{ saveCategories: [{ key: 'mire', name: 'Mire' }, { key: 'gale', name: 'Gale' }] }];
  const filled: Filled = { 'saves.mire': 11, 'saves.gale': 14 };

  // Purpose: the typed save has its own figure and keeps the setting's beside it; the others are as they were.
  it('shows the typed figure and keeps the setting’s', () => {
    const [mire, gale] = savesOf(filled, rules, {}, { 'saves.mire': 9 });
    expect([mire!.value, mire!.given]).toEqual(['9', '11']);
    expect(gale!.value).toBe('14');
    expect('given' in gale!).toBe(false);
    expect(savesOf(filled, rules, {}, {})).toEqual(savesOf(filled, rules));
  });

  // Purpose: 0 shows as 0, not as nothing, and a save the setting gives no figure for says it has none.
  it('shows 0, and a save the setting has no figure for', () => {
    expect(savesOf(filled, rules, {}, { 'saves.mire': 0 })[0]!.value).toBe('0');
    const [mire] = savesOf({ 'saves.gale': 14 }, rules, {}, { 'saves.mire': 999 });
    expect([mire!.value, mire!.given]).toEqual(['999', null]);
  });
});

describe('the skills with one typed', () => {
  const rules = [{ skills: [{ id: 'hark', name: 'Hark', die: 'd6', default: 1 }] }];
  const klass = { id: 'latch-warden', skills: { names: { locks: 'Locks', ears: 'Keen ears' }, die: 'd6' } };
  const filled: Filled = { 'skills.hark': 3, 'skills.locks': 2, 'skills.ears': 3 };
  // The class's Keen ears stands under everyone's Hark, and its chance is the one that counts (plf-1).
  const bests = { hark: { classCounted: 'ears', classSkills: [{ code: 'ears', name: 'Keen ears', onScale: 3 }] } } as unknown as ActionCharacter['bests'];
  const list = (typed: Record<string, number>) => skillsOf(filled, klass, {}, rules, { bests, typed });
  const of = (typed: Record<string, number>, code: string) => list(typed).find((s) => s.code === code);

  // Purpose: a typed skill's words and its chance are both the typed one's, so its roll and its figure never differ.
  it('shows the typed chance and keeps the setting’s', () => {
    const locks = of({ 'skills.locks': 4 }, 'locks')!;
    expect(locks.chance?.hits).toBe(4);
    expect(locks.given?.chance?.hits).toBe(2);
    expect(locks.shown).not.toBe(locks.given!.shown);
  });

  // Purpose: typed as the setting has it, nothing is said to be typed.
  it('says nothing for the setting’s own figure', () => {
    expect('given' in of({ 'skills.locks': 2 }, 'locks')!).toBe(false);
  });

  // Purpose: everyone's skill typed over is not "from your class" any more, though the class's chance still counts in the
  // setting's figure under it.
  it('drops "from your class" on a typed skill', () => {
    expect(of({}, 'hark')!.fromClass?.name).toBe('Keen ears');
    expect(of({ 'skills.hark': 5 }, 'hark')!.fromClass).toBeUndefined();
    expect(of({ 'skills.hark': 5 }, 'hark')!.given?.chance?.hits).toBe(3);
  });

  // Purpose: a class skill that stands under everyone's has no row; typed over, it gets one, or its figure shows nowhere.
  it('gives a folded class skill its own row once it is typed', () => {
    expect(list({}).map((s) => s.code)).toEqual(['hark', 'locks']);
    expect(list({ 'skills.ears': 5 }).map((s) => s.code).sort()).toEqual(['ears', 'hark', 'locks']);
  });

  // Purpose: the GM's table reads the figure the player's sheet shows, and names no rule as where a typed one is from.
  it('is the figure of the GM’s table too', () => {
    const who: ActionCharacter = { level: 1, classRef: 'latch-warden', raceRef: null, klass, race: null, filled, bests: {}, typed: { 'skills.locks': 5 } };
    const action = { name: 'Pick a lock', icon: null, skill: 'locks', own: null } as unknown as Parameters<typeof actionFigure>[0];
    expect(actionFigure(action, who, rules)?.shown).toBe('1–5');
    expect(actionFigure(action, { ...who, typed: {} }, rules)?.shown).toBe('1–2');
  });
});
