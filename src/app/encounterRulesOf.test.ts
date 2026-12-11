// The encounter rules the run's counter opens, read from the campaign's setting (encounter steps, ET3; es-3): the rules
// sets the setting reads for the steps, each with its pack's short name and sources map, top pack first, its optional
// rules read as the steps read them. Built through the real `settingInPlay`. Invented packs and words only.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import { encounterRulesOf } from './encounterRulesOf.ts';

const link = (refId: string, name: string, priority: number, more: Partial<CampaignPack> = {}): CampaignPack => ({
  id: `link-${refId}`,
  campaignId: 'camp-fen',
  packId: `row-${refId}`,
  metaId: refId,
  refId,
  name,
  shortName: name,
  version: '1',
  kind: 'homebrew',
  optionChoices: {},
  priority,
  overrides: {},
  campaignHomebrew: false,
  ...more,
});
const entry = (refId: string, kind: CampaignEntry['kind'], id: string, data: Record<string, unknown> = {}): CampaignEntry => ({
  packId: `row-${refId}`,
  kind,
  packEntryId: id,
  name: id,
  data: { id, name: id, ...data },
});
const onOff = (fallback: string) => ({ default: fallback, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });
const texts = (found: ReturnType<typeof encounterRulesOf>) => found?.blocks.map((b) => (b.kind === 'p' ? b.text : b.kind));

describe('encounterRulesOf', () => {
  // Purpose: with no setting, or no rules set with encounter rules, there are none (the counter's word stays plain).
  it('gives none without a setting or encounter rules', () => {
    expect(encounterRulesOf(null)).toBeNull();
    expect(encounterRulesOf(settingInPlay([link('fen', 'Fen Almanac', 1)], [entry('fen', 'rulesSet', 'fen-core', { time: { turnMinutes: 10 } })], null))).toBeNull();
  });

  // Purpose: the top pack's rules come first, each source line with its own pack's name and its book's title.
  it('reads top pack first, with each pack’s name and titles in the source line', () => {
    const found = encounterRulesOf(
      settingInPlay(
        [link('base', 'Fen Almanac', 1), link('top', 'Reed Notes', 5, { sourceTitles: { rn: 'Reed Notes Vol. 2' } })],
        [entry('base', 'rulesSet', 'base-core', { encounter: { text: 'Base words.', source: 'p. 40' } }), entry('top', 'rulesSet', 'top-core', { encounter: { text: 'Top words.', source: 'rn p. 7' } })],
        null,
      ),
    );
    expect(texts(found)).toEqual(['Top words.', 'Base words.']);
    expect(found?.source).toBe('Reed Notes Vol. 2, p. 7; Fen Almanac, p. 40');
  });

  // Purpose (review fix 7): the pop-up reads the rules sets the steps read, with the same optional rules: a pack's own
  // option's choice applies to its rules set, and a rules set an option switches off is left out.
  it('reads the steps’ rules sets: optional rules as chosen, one switched off left out', () => {
    const setting = settingInPlay(
      [link('fen', 'Fen Almanac', 1, { optionChoices: { 'lantern-rule': 'on' } }), link('moss', 'Moss Book', 3)],
      [
        entry('fen', 'option', 'lantern-rule', onOff('off')),
        entry('fen', 'rulesSet', 'fen-core', { encounter: { text: 'Plain words.' }, byOption: { 'lantern-rule:on': { encounter: { text: 'Lantern words.' } } } }),
        entry('moss', 'option', 'moss-rule', onOff('off')),
        entry('moss', 'rulesSet', 'moss-core', { option: 'moss:moss-rule=on', encounter: { text: 'Never shown.' } }),
      ],
      null,
    );
    expect(setting.rulesSets.map((r) => (r.encounter as { text: string }).text)).toContain('Lantern words.');
    expect(setting.rulesSetsByPack?.find((s) => s.packId === 'row-moss')?.optionOff).toBeTruthy();
    expect(texts(encounterRulesOf(setting))).toEqual(['Lantern words.']);
  });
});
