// The burden's stack (FX2-5, #746, item 5): why the tile did not show. The campaign stored coin mode, and the burden's
// levels come from a lower pack's rules set through its option (`byOption`), while a higher pack's rules set of the same
// id gives only an armour key. The stack let the higher rules set win whole, so the lower pack's levels were never read,
// the load read "none" and the tile was not drawn; the load-method offer reads every pack's rules sets, so it offered
// (and stored) coin. Invented packs and names only (hard rule 2).
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';

const link = (packId: string, name: string, priority: number, kind: 'homebrew' | 'setting' | 'adventure', optionChoices: Record<string, string> = {}): CampaignPack => ({
  id: `link-${packId}`,
  campaignId: 'c-1',
  packId,
  name,
  shortName: name,
  version: '0.1',
  kind,
  optionChoices,
  priority,
  overrides: {},
  campaignHomebrew: false,
});
const entry = (packId: string, kind: string, id: string, data: Record<string, unknown>) => ({ kind, packId, packEntryId: id, name: id, data: { id, ...data } }) as unknown as CampaignEntry;

const coinLevels = {
  maxLoadCoin: 1600,
  tiers: [
    { label: 'Light', max: 400 },
    { label: 'Laden', max: 600 },
    { label: 'Heavy', max: 800 },
    { label: 'Crawling', max: 1600 },
  ],
  overMax: 'Stuck in the mud',
};

/** The campaign's shape: tables homebrew (4), a zine with an armour key only (3), the classic rules whose option gives coin (2), an adventure (1). */
function stack(rulesSetId: (pack: string) => string) {
  const packs = [
    link('tables', 'Reed tables', 4, 'homebrew'),
    link('zine', 'Mire zine', 3, 'setting'),
    link('classic', 'Fen rules', 2, 'setting', { 'burden-rules': 'detailed' }),
    link('adventure', 'The Lantern Cellar', 1, 'adventure'),
  ];
  const entries = [
    entry('tables', 'rulesSet', rulesSetId('tables'), { itemCategories: [{ id: 'charm', name: 'Charms' }] }),
    entry('zine', 'rulesSet', rulesSetId('zine'), { encumbrance: { armour: { armourTypes: { 'reed-mail': 'light' } } } }),
    entry('classic', 'rulesSet', rulesSetId('classic'), { encumbrance: { mode: 'none', byOption: { 'burden-rules=detailed': { mode: 'coin', coin: coinLevels } } } }),
    entry('classic', 'option', 'burden-rules', { choices: [{ id: 'basic', name: 'Basic' }, { id: 'detailed', name: 'Detailed' }], default: 'basic' }),
  ];
  return settingInPlay(packs, entries, { encumbrance: { mode: 'coin' } });
}

describe("the burden from a lower pack's rules set", () => {
  // Purpose: a campaign whose burden levels come from a lower pack's option keeps them when a higher pack's rules set has another id.
  it('reads the four coin levels when the rules sets have their own ids', () => {
    const setting = stack((pack) => `${pack}-rules`);
    expect(setting.encumbrance.mode).toBe('coin');
    expect(setting.encumbrance.coin?.tiers.map((t) => t.max)).toEqual([400, 600, 800, 1600]);
  });

  // Purpose: the burden still shows when a higher pack's rules set shares the lower one's id and says only its armour (the cause of item 5).
  it('reads the four coin levels when a higher rules set of the same id gives only an armour key', () => {
    const setting = stack(() => 'rules');
    expect(setting.encumbrance.mode).toBe('coin');
    expect(setting.encumbrance.coin?.tiers.map((t) => t.max)).toEqual([400, 600, 800, 1600]);
    expect(setting.encumbrance.armour?.armourTypes).toEqual({ 'reed-mail': 'light' });
  });
});
