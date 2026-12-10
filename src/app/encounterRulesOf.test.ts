// The encounter rules the run's counter opens, read from the campaign's setting (encounter steps, ET3; es-3): each
// rules set in play with its pack's short name and sources map, top pack first, its optional rules read. Invented
// packs and words only.
import { describe, expect, it } from 'vitest';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { encounterRulesOf } from './encounterRulesOf.ts';

const pack = (packId: string, shortName: string, priority: number, sourceTitles = {}) => ({ packId, shortName, name: shortName, priority, kind: 'setting', sourceTitles });
const rulesSet = (packId: string, data: Record<string, unknown>, optionOff = false) => ({ kind: 'rulesSet', packId, packEntryId: `${packId}-rules`, name: 'Rules', data, ...(optionOff ? { optionOff: true } : {}) });
const setting = (packs: unknown[], all: unknown[], choices: Record<string, string> = {}) => ({ packs, all, rulesSets: [], choices }) as unknown as CampaignSetting;

describe('encounterRulesOf', () => {
  // Purpose: with no setting, or no rules set with encounter rules, there are none (the counter's word stays plain).
  it('gives none without a setting or encounter rules', () => {
    expect(encounterRulesOf(null)).toBeNull();
    expect(encounterRulesOf(setting([pack('fen', 'Fen Almanac', 1)], [rulesSet('fen', { time: { turnMinutes: 10 } })]))).toBeNull();
  });

  // Purpose: the top pack's rules come first, each source line with its own pack's name and its book's title.
  it('reads top pack first, with each pack’s name and titles in the source line', () => {
    const found = encounterRulesOf(
      setting(
        [pack('base', 'Fen Almanac', 1), pack('top', 'Reed Notes', 5, { rn: 'Reed Notes Vol. 2' })],
        [rulesSet('base', { encounter: { text: 'Base words.', source: 'p. 40' } }), rulesSet('top', { encounter: { text: 'Top words.', source: 'rn p. 7' } })],
      ),
    );
    expect(found?.blocks.map((b) => (b.kind === 'p' ? b.text : b.kind))).toEqual(['Top words.', 'Base words.']);
    expect(found?.source).toContain('Reed Notes Vol. 2, p. 7');
    expect(found?.source).toContain('Fen Almanac, p. 40');
    expect(found!.source.indexOf('Reed Notes')).toBeLessThan(found!.source.indexOf('Fen Almanac'));
  });

  // Purpose: a rules set's optional rules are read with the setting's choices; one switched off is left out.
  it('reads optional rules and leaves out a rules set switched off', () => {
    const found = encounterRulesOf(
      setting(
        [pack('fen', 'Fen Almanac', 1), pack('off', 'Moss Book', 3)],
        [
          rulesSet('fen', { encounter: { text: 'Plain words.' }, byOption: { 'lantern-rule:lit': { encounter: { text: 'Lantern words.' } } } }),
          rulesSet('off', { encounter: { text: 'Never shown.' } }, true),
        ],
        { 'lantern-rule': 'lit' },
      ),
    );
    expect(found?.blocks.map((b) => (b.kind === 'p' ? b.text : b.kind))).toEqual(['Lantern words.']);
  });
});
