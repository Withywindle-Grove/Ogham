// A campaign's rule choice on a renamed option keeps its choice (ticket #315, part b; spec supplement-import, "Renamed
// ids read through"): after an update renames the option "lantern-oil" to "lamp-oil" through `replaces`, the campaign
// pack still stores { "lantern-oil": "scarce" }. Every reader of the choice reads it through the rename (the choice in
// play, the setting's rules sets, the rule groups, the Rules rows' current choice, the load method), and none changes
// the stored map. When both ids are stored, the new id wins. Invented pack: Fen Rules.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { readOptions } from '../modules/library/options.ts';
import { choiceOf } from '../modules/library/ruleGroups.ts';
import { choiceInPlay, choicesInPlay, settingInPlay } from '../modules/library/settingInPlay.ts';
import { loadMethodOf } from './loadMethod.ts';

const lampOil: CampaignEntry = {
  packId: 'pack-fen',
  kind: 'option',
  packEntryId: 'lamp-oil',
  name: 'Lamp oil',
  data: { id: 'lamp-oil', name: 'Lamp oil', replaces: ['lantern-oil'], ruleKey: 'oil', default: 'full', choices: [{ id: 'full', name: 'Full' }, { id: 'scarce', name: 'Scarce' }] },
};
const rulesSet: CampaignEntry = {
  packId: 'pack-fen',
  kind: 'rulesSet',
  packEntryId: 'fen-rules',
  name: 'Fen rules',
  data: {
    id: 'fen-rules',
    name: 'Fen rules',
    oilNote: 'none',
    encumbrance: { mode: 'none' },
    byOption: { 'lamp-oil=full': { oilNote: 'Full' }, 'lamp-oil=scarce': { oilNote: 'Scarce' } },
  },
};
const fen = (choices: Record<string, string>): CampaignPack => ({
  id: 'link-fen',
  campaignId: 'camp-ash',
  packId: 'pack-fen',
  name: 'Fen Rules',
  shortName: 'Fen Rules',
  version: '2',
  kind: 'setting',
  optionChoices: choices,
  priority: 1,
  overrides: {},
  campaignHomebrew: false,
});
const entries = [lampOil, rulesSet];

describe('a rule choice stored under a renamed option', () => {
  it('is the choice in play under the new id', () => {
    const packs = [fen({ 'lantern-oil': 'scarce' })];
    expect(choiceInPlay({ all: entries, packs }, 'lamp-oil')).toBe('scarce');
    expect(choicesInPlay({ all: entries, packs })['lamp-oil']).toBe('scarce');
  });

  it("reaches the rules sets' byOption and the rule group, and the stored map is left as it was", () => {
    const stored = { 'lantern-oil': 'scarce' };
    const packs = [fen(stored)];
    const setting = settingInPlay(packs, entries, null);
    expect(setting.rulesSets[0]?.oilNote).toBe('Scarce');
    expect(setting.ruleGroups.find((g) => g.ruleKey === 'oil')?.winner.choiceId).toBe('scarce');
    expect(packs[0]!.optionChoices).toBe(stored);
    expect(stored).toEqual({ 'lantern-oil': 'scarce' });
  });

  it("is the Rules row's current choice", () => {
    const [rule] = readOptions([lampOil]);
    expect(rule?.replaces).toEqual(['lantern-oil']);
    expect(choiceOf(rule!, { 'lantern-oil': 'scarce' })).toBe('scarce');
  });

  it('gives way to a choice stored under the new id', () => {
    const packs = [fen({ 'lantern-oil': 'scarce', 'lamp-oil': 'full' })];
    expect(choiceInPlay({ all: entries, packs }, 'lamp-oil')).toBe('full');
    expect(choiceOf(readOptions([lampOil])[0]!, { 'lantern-oil': 'scarce', 'lamp-oil': 'full' })).toBe('full');
  });

  // Purpose: a zine's option that extends the base option by its old id still adds its choice once the base is renamed,
  // so the campaign's "none" (the zine's) stays in play instead of falling back to the default (review finding 2).
  it("keeps a choice an overlay brought when the overlay's extends names the old id", () => {
    const zine: CampaignEntry = {
      packId: 'pack-zine',
      kind: 'option',
      packEntryId: 'zine-oil',
      name: 'Zine oil',
      data: { id: 'zine-oil', name: 'Zine oil', extends: 'lantern-oil', choices: [{ id: 'none', name: 'None' }] },
    };
    const packs = [fen({ 'lantern-oil': 'none' })];
    expect(choiceInPlay({ all: [...entries, zine], packs }, 'lamp-oil')).toBe('none');
  });

  it('moves the load method as the new id would', () => {
    const loads: CampaignEntry = { ...rulesSet, data: { encumbrance: { coin: { maxLoadCoin: 500 }, byOption: { 'lamp-oil=scarce': { mode: 'coin' } } } } };
    expect(loadMethodOf([{ entries: [lampOil, loads], choices: { 'lamp-oil': 'scarce' } }])).toBe('coin');
    expect(loadMethodOf([{ entries: [lampOil, loads], choices: { 'lantern-oil': 'scarce' } }])).toBe('coin');
  });
});
