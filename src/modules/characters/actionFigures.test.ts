// A character's figure for a rule's action (scene-build SB8, SB17; pts-4, pts-5; #1744). Invented names and numbers only.
import { describe, expect, it } from 'vitest';
import { ruleFills, type Filled } from '../library/fills.ts';
import { readRuleActions, type RuleAction } from '../library/ruleActions.ts';
import { actionFigure, figureTable, type ActionCharacter } from './actionFigures.ts';
import { skillRollOf, succeedsOn } from './explain.ts';
import { skillTop } from './explain.ts';
import { skillOdds } from './skillOdds.ts';
import { skillsOf } from './play.ts';

const RULES = [{ skills: [{ id: 'hark', name: 'Hark', die: 'd6', default: 1, fill: { races: { 'marsh-born': 2 } } }, { id: 'wade', name: 'Wade', die: 'd6', rollMode: 'equal-or-over', default: 5 }] }];
const WARDEN = { id: 'latch-warden', skills: { names: { locks: 'Locks', omens: 'Omens' }, die: '%' } };

const action = (raw: Record<string, unknown>): RuleAction => readRuleActions([{ name: 'Try', ...raw }]).actions[0]!;

/** A character with what the hooks filled in, and what the rules add to it, as the sheet has them. */
function character(over: Partial<ActionCharacter> = {}): ActionCharacter {
  const who = { level: 1, classRef: 'latch-warden', raceRef: null, klass: WARDEN, race: null, bests: {}, ...over };
  const hooked: Filled = over.filled ?? {};
  return { ...who, filled: { ...hooked, ...ruleFills(RULES, who, hooked) } };
}
const shown = (raw: Record<string, unknown>, who = character(), rules: Record<string, unknown>[] = RULES) => actionFigure(action(raw), who, rules)?.shown ?? null;

describe('an action that names a skill', () => {
  // Purpose: the figure is the Skills list's own chance, so the table and the Player tab never differ; a kindred betters it.
  it('has the chance the Skills list has', () => {
    const born = character({ raceRef: 'marsh-born' });
    const listed = skillsOf(born.filled, born.klass, {}, RULES, { raceRef: 'marsh-born' }).find((s) => s.code === 'hark')!;
    expect(listed.chance).toEqual({ hits: 2, sides: 6 });
    expect(actionFigure(action({ skill: 'hark' }), born, RULES)).toEqual({ shown: '1–2', said: '1 to 2', sides: 6 });
    expect(shown({ skill: 'hark' })).toBe('1');
  });

  // Purpose (#1891): the GM's table and the skill's own pop-up name the same faces for the same skill, whatever its die
  // and its style, so a roll never passes on one screen and fails on another.
  it('names the faces the skill’s pop-up names', () => {
    for (const [die, value, rollMode, faces] of [['d6', 1, undefined, '1'], ['d6', 2, undefined, '1–2'], ['d6', 6, undefined, '1–6'], ['d8', 3, undefined, '1–3'], ['d6', 5, 'equal-or-over', '5+']] as const) {
      const rules = [{ skills: [{ id: 'hark', name: 'Hark', die, default: value, ...(rollMode ? { rollMode } : {}) }] }];
      const who = character({ filled: { 'skills.hark': value } });
      const roll = skillRollOf('hark', { level: 1, filled: who.filled, klass: who.klass, klassName: null, race: null, raceName: null, xpTable: null }, rules)!;
      expect(actionFigure(action({ skill: 'hark' }), who, rules)?.shown).toBe(faces);
      expect(succeedsOn(roll).replace(/^a /, '')).toBe(faces);
    }
  });

  // Purpose (#1958, B11): a chance the pack writes as a run of faces is those faces, high or low, in the table as in the
  // skill's own pop-up: a "5-6" never reads as "1–2", which would pass the wrong rolls. "2-in-6" stays the low faces.
  it.fails('keeps the faces of a run the pack writes, as the skill’s pop-up does', () => {
    const klass = { id: 'latch-warden', skills: { names: { locks: 'Locks' }, die: 'd6' } };
    const locks = (value: string) => actionFigure(action({ skill: 'locks' }), character({ klass, filled: { 'skills.locks': value } }), RULES);
    expect(locks('2-in-6')).toEqual({ shown: '1–2', said: '1 to 2', sides: 6 });
    for (const [value, said] of [['1-2', '1 to 2'], ['5-6', '5 to 6'], ['4–6', '4 to 6'], ['6-6', '6']] as const) {
      expect(locks(value)).toEqual({ shown: value, said, sides: 6 });
      expect(skillTop(skillOdds(value, 'd6'), null)).toBe(`${value}, as your setting gives it.`);
    }
  });

  // Purpose: each way a pack writes a chance keeps its own words: a target, a percentage, words the app can't read.
  it('writes a target, a percentage and the pack’s words as the sheet does', () => {
    expect(actionFigure(action({ skill: 'wade' }), character(), RULES)).toEqual({ shown: '5+', said: '5 or more', sides: 6 });
    const warden = character({ filled: { 'skills.locks': 35, 'skills.omens': 'by the moon' } });
    expect(actionFigure(action({ skill: 'locks' }), warden, RULES)).toEqual({ shown: '35%', said: '35%', sides: 100 });
    expect(actionFigure(action({ skill: 'omens' }), warden, RULES)).toEqual({ shown: 'by the moon', said: 'by the moon', sides: null });
  });

  // Purpose: a character without the skill, or with no chance at all in it, has no figure.
  it('has none for a skill the character lacks, or a chance of nought', () => {
    expect(shown({ skill: 'locks' })).toBeNull();
    expect(shown({ skill: 'locks' }, character({ filled: { 'skills.locks': 0 } }))).toBeNull();
  });
});

describe('an action with a chance of its own', () => {
  // Purpose: the base figure, bettered by the character's class or kindred, and never made worse by one.
  it('takes the best of the base, the class and the kindred', () => {
    const listen = { die: 'd8', default: 2, fill: { classes: { 'latch-warden': 1 }, races: { 'marsh-born': 3 } } };
    expect(shown(listen)).toBe('1–2');
    expect(shown(listen, character({ raceRef: 'marsh-born' }))).toBe('1–3');
  });

  // Purpose: an action with no base is for those who have it from their class; anyone else has no figure.
  it('has none where only another class has the chance', () => {
    expect(shown({ die: 'd8', fill: { classes: { 'marsh-listener': 3 } } })).toBeNull();
  });

  const might = (hatches: unknown, more: Filled = {}) => character({ filled: { 'abilityModifiers.MIG': { hatches } as never, ...more } });
  const force = { die: 'd8', default: 2, fill: { ability: { from: 'MIG', column: 'hatches' } } };

  // Purpose: a score's modifier is added to the figure, the other way for a target to reach, and never past the die.
  it('adds a score’s modifier, within the die', () => {
    expect(shown(force, might(1))).toBe('1–3');
    expect(shown(force, might(0))).toBe('1–2');
    expect(shown(force, might(-1))).toBe('1');
    expect(shown(force, might(-3))).toBeNull();
    expect(shown(force, might(99))).toBe('1–8');
    expect(shown({ ...force, rollMode: 'equal-or-over', default: 7 }, might(2))).toBe('5+');
  });

  // Purpose: a column the pack marks as a plain value, or writes as a chance, is a figure of its own: the better counts.
  it('reads a value column or a chance in words as the figure, not a bonus', () => {
    const marked = [{ ...RULES[0]!, abilityModifierColumns: { hatches: 'value' } }];
    expect(shown(force, might(3), marked)).toBe('1–3');
    expect(shown(force, might(1), marked)).toBe('1–2');
    expect(shown(force, might('4-in-8'))).toBe('1–4');
    expect(shown({ die: 'd8', fill: force.fill }, might('3 in 8'))).toBe('1–3');
  });

  // Purpose (#1958, B11): a run of faces the action's own scale doesn't count is no figure, from a score's row or from a
  // row by level: written again on that scale it would name the wrong faces ("5-6" as "1–2"). A run it counts is one.
  it.fails('has none for a run of faces its scale does not count', () => {
    const latch = { die: 'd6', fill: force.fill };
    const byLevel = (value: string) => ({ die: 'd6', default: { byLevel: [{ level: 1, value }] } });
    const target = { rollMode: 'equal-or-over' };
    expect([shown(latch, might('1-2')), shown(byLevel('1-2'))]).toEqual(['1–2', '1–2']);
    expect([shown({ ...latch, ...target }, might('5-6')), shown({ ...byLevel('5–6'), ...target })]).toEqual(['5+', '5+']);
    expect([shown(latch, might('5-6')), shown({ ...latch, default: 1 }, might('5-6')), shown(byLevel('5–6'))]).toEqual([null, null, null]);
    expect([shown({ ...latch, ...target }, might('1-2')), shown({ ...byLevel('1-2'), ...target })]).toEqual([null, null]);
  });

  // Purpose: with the score unknown the app has no figure; it never shows the base as if the score did nothing.
  it('has none while the score is not known', () => {
    expect(shown(force)).toBeNull();
  });
});

describe('the party’s table', () => {
  const listen = action({ name: 'Listen', die: 'd8', default: 1 });
  const locks = action({ name: 'Locks', skill: 'locks' });
  const wade = action({ name: 'Wade', skill: 'wade' });
  const party = [character(), character({ filled: { 'skills.locks': 35 } })];

  // Purpose: a figure for each character in the order given, the rows of one die together, the first action's die first;
  // the die is found from whoever has the figure.
  it('sets the rows by die, each with every character', () => {
    const table = figureTable([listen, locks, wade, { ...listen, name: 'Smell' }], party, RULES);
    expect(table.map((g) => [g.sides, g.rows.map((r) => [r.action.name, r.figures.map((f) => f?.shown ?? null)])])).toEqual([
      [8, [['Listen', ['1', '1']], ['Smell', ['1', '1']]]],
      [100, [['Locks', [null, '35%']]]],
      [6, [['Wade', ['5+', '5+']]]],
    ]);
  });

  // Purpose: a rule for which nobody has a figure has no table; one figure is enough for a table.
  it('is empty when nobody has a figure', () => {
    expect(figureTable([locks], [character()], RULES)).toEqual([]);
    expect(figureTable([listen], [], RULES)).toEqual([]);
    expect(figureTable([locks], party, RULES)).toHaveLength(1);
  });
});
