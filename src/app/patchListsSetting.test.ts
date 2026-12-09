// A supplement's patch into the setting's lists, read through settingInPlay as the app builds the campaign's rules (cl-3,
// ZS-T1; spec creation-loop, seam 1; ticket #607). Invented packs only: Fen Rules (the setting) and The Reed Zine (a
// supplement that changes the setting's Lantern Warden under its own option).
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';

const entry = (packId: string, kind: CampaignEntry['kind'], id: string, name: string, data: Record<string, unknown> = {}): CampaignEntry => ({ packId, kind, packEntryId: id, name, data: { id, name, ...data } });
const link = (packId: string, name: string, priority: number, choices: Record<string, string>): CampaignPack => ({
  id: `link-${packId}`,
  campaignId: 'camp-reed',
  packId,
  name,
  shortName: name,
  version: '1',
  kind: packId === 'fen-rules' ? 'setting' : 'homebrew',
  optionChoices: choices,
  priority,
  overrides: {},
  campaignHomebrew: false,
});

const fen: CampaignEntry[] = [
  entry('fen-rules', 'class', 'lantern-warden', 'Lantern Warden', {
    abilities: [
      { id: 'read-script', name: 'Read old script', level: 3 },
      { id: 'wade', name: 'Wade', level: 1 },
    ],
    weapons: { allowed: ['staff', 'sling'] },
  }),
  entry('fen-rules', 'race', 'marsh-folk', 'Marsh folk', { speed: 30, byOption: { 'lamps=on': { speed: 40 } } }),
];
const zine = (change: Record<string, unknown>, kind = 'class'): CampaignEntry[] => [
  entry('reed-zine', 'option', 'lamps', 'Lamps', { default: 'on', choices: [{ id: 'on', name: 'Lamps' }, { id: 'off', name: 'No lamps' }] }),
  entry('reed-zine', 'patch', 'warden-lamps', 'Warden lamps', { byOption: 'lamps=on', match: { kind }, change }),
];
const settingWith = (entries: CampaignEntry[]) => settingInPlay([link('fen-rules', 'Fen Rules', 1, {}), link('reed-zine', 'The Reed Zine', 2, { lamps: 'on' })], [...fen, ...entries], null);
const warden = (entries: CampaignEntry[]) => settingWith(entries).all.find((e) => e.kind === 'class' && e.packEntryId === 'lantern-warden')!;

describe("a supplement's patch into the setting's lists (cl-3)", () => {
  // Purpose: in the campaign, the setting's class plays as the supplement changes it: one ability by name, a weapon
  // added, and each change named in the class's breakdown.
  it('changes the class in play and names the patch', () => {
    const played = warden(zine({ 'abilities[name=Read old script].level': 1, 'weapons.allowed': { append: 'reed spear' }, abilities: { remove: 'wade' } }));
    expect(played.data.abilities).toEqual([{ id: 'read-script', name: 'Read old script', level: 1 }]);
    expect(played.data.weapons).toEqual({ allowed: ['staff', 'sling', 'reed spear'] });
    expect((played as { patched?: { text: string }[] }).patched?.map((l) => l.text)).toEqual([
      'Level 1: Lamps, The Reed Zine',
      'Allowed adds reed spear: Lamps, The Reed Zine',
      'Abilities removes wade: Lamps, The Reed Zine',
    ]);
  });

  // Purpose: a change naming an ability the class lacks leaves the class as written; the patch's other change is made.
  it('leaves a missing member alone and makes the rest', () => {
    const played = warden(zine({ 'abilities[name=Read runes].level': 1, 'weapons.allowed': { append: 'reed spear' } }));
    expect(played.data.abilities).toEqual(fen[0]!.data.abilities);
    expect(played.data.weapons).toEqual({ allowed: ['staff', 'sling', 'reed spear'] });
  });
});

describe('the order 07 states (spec creation-loop, Further Notes, Noticed)', () => {
  // Purpose: 07 says a patch applies after the entry's own byOption, so the patch's speed should win over the race's
  // own byOption speed. The setting reader applies a race's byOption after the patches (withRaceOptions runs last), so
  // this fails today: marked as failing and listed as a departure in #607's pr-text, not fixed in this ticket.
  it.fails("applies a patch after a race's own byOption", () => {
    const race = settingWith(zine({ speed: 50 }, 'race')).all.find((e) => e.kind === 'race' && e.packEntryId === 'marsh-folk')!;
    expect(race.data.speed).toBe(50);
  });
});
