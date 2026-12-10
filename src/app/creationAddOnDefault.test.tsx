// Creation reads the settled choices (SP7 #845, its departure 2; review of #848, C4): an add-on option whose parent
// lacks the choice it needs reads its default in creation, as on every other screen. Invented pack only.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import { optionOn } from './GuidedCreation.tsx';

const onOff = (fallback: string) => ({ default: fallback, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });

/** Fen Rules with lantern oil and its add-on oil smoke (needs lantern oil on), the link's stored choices as given. */
function setting(optionChoices: Record<string, string>) {
  const pack: CampaignPack = {
    id: 'link-fen', campaignId: 'camp-fen', packId: 'row-fen', metaId: 'fen-rules', refId: 'fen-rules', name: 'Fen Rules', shortName: 'Fen Rules',
    version: '1', kind: 'setting', optionChoices, priority: 1, overrides: {}, campaignHomebrew: false,
  };
  const option = (id: string, name: string, data: Record<string, unknown>): CampaignEntry => ({ packId: 'row-fen', kind: 'option', packEntryId: id, name, data: { id, name, ...data } });
  return settingInPlay([pack], [option('lantern-oil', 'Lantern oil', onOff('off')), option('oil-smoke', 'Oil smoke', { ...onOff('off'), requires: { 'lantern-oil': 'on' } })], null);
}

describe('creation reads the settled choices', () => {
  // Purpose: an add-on stored on, whose parent is off, reads its default (off) in creation; with its parent on, it reads on.
  it('reads an add-on at its default while its parent lacks the choice it needs', () => {
    expect(optionOn(setting({ 'oil-smoke': 'on' }), 'oil-smoke')).toBe(false);
    expect(optionOn(setting({ 'lantern-oil': 'on', 'oil-smoke': 'on' }), 'oil-smoke')).toBe(true);
  });
});
