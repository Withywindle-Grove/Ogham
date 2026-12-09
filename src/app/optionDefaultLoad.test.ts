// Ticket #529: an optional rule can change a setting's load tiers. With nothing stored for it, the app's load tiers follow
// the option's own default: the same table of cases as the database's (src/testing/optionDefaultCases.ts; the database's
// side is supabase/tests/weather-default-471.test.ts). Invented packs; the setting's tier is Lit with "lamp-oil" on.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { OPTION_DEFAULT_CASES } from '../testing/optionDefaultCases.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';

const load = (label: string) => ({ encumbrance: { coin: { tiers: [{ label, max: 400 }] } } });

describe("the load tiers with an optional rule's default", () => {
  it.each(OPTION_DEFAULT_CASES)('$name', ({ packs, rulesIn = 0, on }) => {
    const links = packs.map(({ choices = {} }, i): CampaignPack => ({ id: `link-${i}`, campaignId: 'camp-ash', packId: `pack-${i}`, name: `Fen oil ${i}`, shortName: `Fen oil ${i}`, version: '1', kind: 'setting', optionChoices: choices, priority: i + 1, overrides: {}, campaignHomebrew: false }));
    // The options in the table's order, as the app reads a campaign's entries by their ids.
    const options = packs.flatMap(({ option }, i): CampaignEntry[] =>
      option ? [{ packId: `pack-${i}`, kind: 'option', packEntryId: 'lamp-oil', name: 'Lamp oil', data: { id: 'lamp-oil', choices: [{ id: 'on' }, { id: 'off' }], replaces: ['lantern-oil'], ...option } }] : [],
    );
    const rulesSet: CampaignEntry = { packId: `pack-${rulesIn}`, kind: 'rulesSet', packEntryId: 'fen-oil', name: 'Fen oil', data: { id: 'fen-oil', ...load('Plain'), byOption: { 'lamp-oil=on': load('Lit') } } };
    expect(settingInPlay(links, [...options, rulesSet], null).encumbrance.coin?.tiers.map((t) => t.label)).toEqual([on ? 'Lit' : 'Plain']);
  });
});
