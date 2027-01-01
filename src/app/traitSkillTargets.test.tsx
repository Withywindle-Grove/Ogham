// @vitest-environment jsdom
// A picked trait's better chance at a skill (`skillTargets` on a trait-list entry, #2662), from the setting to the
// skill's pop-up and its page in the book. Every name and number is invented.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ownChances } from '../modules/characters/actionFigures.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { skillsOf, type Skill } from '../modules/characters/play.ts';
import { TRAIT_PICKS_JOIN } from '../modules/characters/traitLists.ts';
import { readRuleActions } from '../modules/library/ruleActions.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { SkillPage } from './BookPages.tsx';
import { SkillSheet } from './FigureSheets.tsx';
import { characterFigures } from './fromSetting.ts';
import { levelUpFor } from './levelUpPickers.tsx';

afterEach(cleanup);

const rules = {
  id: 'fen-rules',
  skills: [
    { id: 'hark', name: 'Hark', die: 'd6', default: 1, fill: { races: { 'stone-kin': 2 } } },
    { id: 'delve', name: 'Delve', die: 'd6', default: 6, rollMode: 'equal-or-over' },
  ],
};
const gifts = {
  id: 'hedge-gifts',
  name: 'Hedge gifts',
  atLevels: [1, 3],
  entries: [
    { id: 'keen-ears', name: 'Keen ears', skillTargets: { hark: 3, delve: 4 } },
    { id: 'reed-ears', name: 'Reed ears', skillTargets: { hark: { value: 4, when: 'wading' } } },
    { id: 'dull-ears', name: 'Dull ears', skillTargets: { hark: 1, delve: 6 } },
    { id: 'even-ears', name: 'Even ears', skillTargets: { hark: 2 } },
  ],
};
const setting = settingOfEntries([entryOf('rulesSet', rules), entryOf('race', { id: 'stone-kin', name: 'Stone kin' }), entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden' }), entryOf('traitList', gifts)]);
const gift: FieldDefinition = { id: 'field-gift', campaignId: 'c', key: 'gift', label: 'Gift', type: 'list', choices: [], group: 'Details', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'hedge-gifts' };

/** The figures of a level 3 Lantern Warden who picked these gifts, one line each as the sheet stores them. */
const figuresOf = (picked: string[], raceRef: string | null = null) =>
  characterFigures(setting, { level: 3, fields: { gift: picked.join(TRAIT_PICKS_JOIN) }, creation: { scores: {} }, classRef: 'lantern-warden', raceRef }, [gift]);
const skillOf = (picked: string[], code: string, raceRef: string | null = null): Skill => {
  const f = figuresOf(picked, raceRef);
  return skillsOf(f.filled, f.klass, f.skillTargets, setting.rulesSets, { race: f.race, raceRef, bests: f.bests, traits: f.skillTraits }).find((s) => s.code === code)!;
};

describe('a trait’s better chance at a skill', () => {
  // Purpose: the best of everyone's, the kindred's and the trait's number is the skill's, whichever way it is rolled.
  it('counts the better number, high or low', () => {
    expect(skillOf([], 'hark').shown).toBe('1-in-6');
    expect(skillOf(['keen-ears'], 'hark')).toMatchObject({ shown: '3-in-6', fromTraits: [{ name: 'Keen ears', shown: '3-in-6' }] });
    expect(skillOf(['keen-ears'], 'delve')).toMatchObject({ shown: '4+', fromTraits: [{ name: 'Keen ears', shown: '4+' }] });
    expect(skillOf(['keen-ears'], 'hark', 'stone-kin').shown).toBe('3-in-6');
  });

  // Purpose: a trait whose number is no better changes nothing and is not named; nor is one that only ties the kindred.
  it('says nothing of a number that is no better', () => {
    expect(skillOf(['dull-ears'], 'delve').fromTraits).toBeUndefined();
    expect(skillOf(['dull-ears'], 'hark', 'stone-kin')).toMatchObject({ shown: '2-in-6' });
    expect(skillOf(['even-ears'], 'hark', 'stone-kin').fromTraits).toBeUndefined();
  });

  // Purpose: a number for one situation stays out of the figure and is named with its situation.
  it('keeps a number for a situation beside the figure', () => {
    expect(skillOf(['reed-ears'], 'hark')).toMatchObject({ shown: '1-in-6', atTimes: [{ shown: '4-in-6', when: 'wading' }], fromTraits: [{ name: 'Reed ears', shown: '4-in-6', when: 'wading' }] });
  });

  // Purpose: once the figure is better at all times, a worse number for a situation says nothing, high or low.
  it('says no number for a situation that is worse than the figure', () => {
    const f = characterFigures(
      settingOfEntries([entryOf('rulesSet', rules), entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', skillTargets: { hark: { value: 2, when: 'wading' }, delve: { value: 5, when: 'wading' } } }), entryOf('traitList', gifts)]),
      { level: 3, fields: { gift: 'keen-ears' }, creation: { scores: {} }, classRef: 'lantern-warden', raceRef: null },
      [gift],
    );
    const skills = skillsOf(f.filled, f.klass, f.skillTargets, setting.rulesSets, { traits: f.skillTraits });
    expect(skills.map((s) => [s.shown, s.atTimes])).toEqual([['3-in-6', undefined], ['4+', undefined]]);
    expect(f.notes).toEqual({});
  });

  // Purpose: a pick made at a later level counts beside the first, as the sheet keeps both in one field.
  it('follows a pick made at a level-up', () => {
    expect(skillOf(['dull-ears'], 'hark').shown).toBe('1-in-6');
    expect(skillOf(['dull-ears', 'keen-ears'], 'hark').shown).toBe('3-in-6');
  });

  // Purpose: the level-up preview says no change of a chance that the trait keeps above the class's, as the sheet does.
  it('counts at both levels of the level-up preview', () => {
    const everyones = { ...rules, skills: [{ id: 'hark', name: 'Hark', die: 'd6', default: { byLevel: [{ level: 1, value: 1 }, { level: 3, value: 2 }] } }] };
    const inPlay = settingOfEntries([entryOf('rulesSet', everyones), entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden' }), entryOf('traitList', gifts)]);
    const changes = (picked: string) =>
      levelUpFor(inPlay, { name: 'Wren', level: 2, hpMax: 9, fields: { gift: picked }, creation: {}, classRef: 'lantern-warden', raceRef: null, spellBook: [] }, 3, [gift]).preview.changes.map((c) => [c.what, c.now, c.then]);
    expect(changes('dull-ears')).toEqual([['Hark', '1', '2']]);
    expect(changes('keen-ears')).toEqual([]);
  });

  // Purpose: "What you can do" names the trait as the reason for the chance, never the class.
  it('names the trait in the character’s own chances', () => {
    const f = figuresOf(['keen-ears']);
    const { actions } = readRuleActions([{ name: 'Listen at a door', skill: 'hark' }]);
    expect(actions).toHaveLength(1);
    const [row] = ownChances(actions, { filled: f.filled, race: f.race, klass: f.klass, raceRef: null, classRef: 'lantern-warden', level: 3, bests: f.bests, skillTraits: f.skillTraits }, setting.rulesSets, (key) => key);
    expect(row).toMatchObject({ figure: { shown: '1–3' }, why: ['Keen ears'] });
  });
});

describe('the skill’s words name the trait', () => {
  const both = () => skillOf(['keen-ears', 'reed-ears'], 'hark');
  const WORDS = 'From your traits Keen ears, 3-in-6. Reed ears, 4-in-6 when wading.';

  // Purpose: the pop-up says which trait the chance is from, with the situation where there is one.
  it('in the pop-up', () => {
    render(<SkillSheet skill={both()} roll={null} source="Fen sample" onClose={() => undefined} />);
    expect(document.querySelector('.skill-sheet__from-traits')?.textContent).toBe(WORDS);
  });

  // Purpose: the page in the open book says the same.
  it('on the page in the book', () => {
    const { container } = render(<SkillPage skill={both()} roll={null} classAt="" expertise={null} source={null} />);
    expect([...container.querySelectorAll('.book-line')].map((l) => l.textContent)).toContain(WORDS);
  });

  // Purpose: a skill no trait changes has no such line.
  it('with no trait, no line', () => {
    render(<SkillSheet skill={skillOf([], 'hark')} roll={null} source="Fen sample" onClose={() => undefined} />);
    expect(document.body.textContent).not.toContain('From your traits');
  });
});
