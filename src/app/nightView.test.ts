// The Rest sheet's rules, as the campaign's packs give them (nightView.ts; scene-build SB26, #1805). Invented packs.
import { describe, expect, it } from 'vitest';
import { timeUnits } from '../modules/expedition/clock.ts';
import { readExploration, type Mode } from '../modules/expedition/modes.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { nightRuleFor, restRuleText, restSheetChoices } from './nightView.ts';

const every = { value: 6, unit: 'turn' };
const mode = (rest: object | null) => ({ id: 'creep', rest }) as unknown as Mode;

describe('the rule over the Rest sheet’s button', () => {
  // Purpose (97-P14): the book's own words and page; with none, what the rule comes to, as the app's plain line; no rest
  // rule, nothing.
  it('is the setting’s words, else what the rule comes to', () => {
    expect(restRuleText(null, mode({ every, length: null, condition: null, note: 'Stop for a turn in six.', source: 'River Rules, p. 12' }), null)).toMatchObject({ text: 'Stop for a turn in six.', source: 'River Rules, p. 12', plain: false });
    expect(restRuleText(null, mode({ every, length: { value: 1, unit: 'turn' }, condition: null, note: null }), null)).toMatchObject({ text: 'Rest 1 turn every 6 turns.', source: null, plain: true });
    expect(restRuleText(null, mode(null), null)).toBeNull();
    expect(restRuleText(null, null, null)).toBeNull();
  });

  // Purpose (hard rule 5): the app's plain line names the condition of pushing on only where this person's read of the
  // setting has it; a player's lacks a secret one, and then neither its name nor its id is in the words.
  it('says nothing of a condition this person cannot read', () => {
    const rule = mode({ every, length: null, condition: 'fen-lure', note: null });
    const all = [{ kind: 'condition', packEntryId: 'fen-lure', data: { id: 'fen-lure', name: 'Fen lure' } }];
    expect(restRuleText({ all } as unknown as CampaignSetting, rule, null)?.text).toBe("Rest every 6 turns. Pushing on marks Fen lure on those who didn't rest.");
    expect(restRuleText({ all: [] } as unknown as CampaignSetting, rule, null)?.text).toBe('Rest every 6 turns.');
  });

  // Purpose (pp-4): a condition switched off at this table is not in the night's rule; one no pack has keeps its id for a
  // name, so that what the setting does is still said.
  it('leaves a switched-off condition out of the night', () => {
    const camp = { procedure: [{ id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', onBadRest: [{ condition: 'weary' }, { condition: 'sore-feet' }] }] };
    const { modes } = readExploration([{ id: 'river-rules', name: 'River rules', exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], camp }] } }]);
    const names = (optionOff: boolean) => {
      const setting = { all: [{ kind: 'condition', packEntryId: 'weary', data: { id: 'weary', name: 'Weary' }, optionOff }] } as unknown as CampaignSetting;
      return nightRuleFor({ setting, mode: modes[0]!, modes, choices: {} })!.conditions.map((c) => c.name);
    };
    expect([names(false), names(true)]).toEqual([['Weary', 'Sore feet'], ['Sore feet']]);
  });

  // Purpose (SB26; 97-P45, 97-P46): each length has its own rule, the night's with the pack it is from, so that a mark in
  // its words opens that pack's entry; a setting with no words on a night shows none.
  it('is the rule of each length', () => {
    const rules = (camp: object | undefined) => ({
      id: 'river-rules',
      name: 'River rules',
      exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], rest: { every, length: { value: 1, unit: 'turn' }, note: 'Stop for a turn in six.' }, camp }] },
    });
    const choices = (camp?: object) => {
      const set = rules(camp);
      const setting = { all: [], rulesSetsByPack: [{ packId: 'pack-river', rules: set }] } as unknown as CampaignSetting;
      const { modes } = readExploration([set]);
      return restSheetChoices({ setting, mode: modes[0]!, modes, choices: {}, units: timeUnits({ roundSeconds: 6, turnMinutes: 10, dayHours: 24 }), now: 22 * 3600, group: [], links: null });
    };
    const camp = { procedure: [{ id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', note: 'Eight hours, and the river forgives.', source: 'River Rules, p. 14' }] };
    expect(choices(camp)).toMatchObject([
      { length: 'due', name: 'One turn', rule: { text: 'Stop for a turn in six.', home: 'pack-river' } },
      { length: 'morning', words: '8 hours', rule: { name: 'A night’s rest', text: 'Eight hours, and the river forgives.', home: 'pack-river', source: 'River Rules, p. 14' } },
    ]);
    expect(choices()[1]).toMatchObject({ length: 'morning', rule: null });
  });
});
