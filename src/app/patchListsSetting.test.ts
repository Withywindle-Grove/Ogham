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
  // Purpose: 07 says a patch applies after the entry's own byOption, so the patch's speed wins over the race's own
  // byOption speed (#674).
  it("applies a patch after a race's own byOption", () => {
    const race = settingWith(zine({ speed: 50 }, 'race')).all.find((e) => e.kind === 'race' && e.packEntryId === 'marsh-folk')!;
    expect(race.data.speed).toBe(50);
  });

  // Purpose: a race's optional abilities are added after the patch (#674): the patch sets the score change to 2, and the
  // option that is on adds its 1 to that.
  it("adds a race's optional abilities after the patch", () => {
    const reedKin = entry('fen-rules', 'race', 'reed-kin', 'Reed kin', { abilityModifiers: { WIT: 0 }, optionalAbilities: { whenOption: 'lamps=on', abilityModifiers: { WIT: 1 } } });
    const race = settingWith([reedKin, ...zine({ 'abilityModifiers.WIT': 2 }, 'race')]).all.find((e) => e.kind === 'race' && e.packEntryId === 'reed-kin')!;
    expect(race.data.abilityModifiers).toEqual({ WIT: 3 });
  });
});

describe('a patch on a rules set, over its own byOption (#1972)', () => {
  // Fen Rules' own figures, which its own option (`tide=high`, in force) changes at the top level and in a section.
  const fenCore = entry('fen-rules', 'rulesSet', 'fen-core', 'Fen core', {
    time: { turnMinutes: 10 },
    encumbrance: { coin: { maxLoadCoin: 500 }, byOption: { 'tide=high': { coin: { maxLoadCoin: 400 } } } },
    rest: { hours: { default: 8, byOption: { 'tide=high': 9 } } },
    byOption: { 'tide=high': { time: { turnMinutes: 20 } } },
  });
  const tide = entry('fen-rules', 'option', 'tide', 'Tide', { default: 'high', choices: [{ id: 'high', name: 'High' }, { id: 'low', name: 'Low' }] });
  const patched = (change: Record<string, unknown>, more: CampaignEntry[] = []) => settingWith([tide, fenCore, ...more, ...zine(change, 'rulesSet')]);
  const fenRules = (change: Record<string, unknown>) => patched(change).rulesSets.find((r) => r.id === 'fen-core')!;

  // Purpose: a value a patch sets wins over the rules set's own byOption, at the top level and in a section; a figure
  // no patch touches still follows the byOption.
  it('sets a value over the byOption', () => {
    expect(fenRules({ 'time.turnMinutes': 30 })).toMatchObject({ time: { turnMinutes: 30 }, encumbrance: { coin: { maxLoadCoin: 400 } }, rest: { hours: 9 } });
    expect(fenRules({ 'encumbrance.coin.maxLoadCoin': 300 })).toMatchObject({ time: { turnMinutes: 20 }, encumbrance: { coin: { maxLoadCoin: 300 } } });
    expect(fenRules({ 'rest.hours': 6 })).toMatchObject({ rest: { hours: 6 } });
  });

  // Purpose: a patch that adds to a figure adds to the one the byOption gives, not to the one it replaces.
  it('adds to the value the byOption gives', () => {
    expect(fenRules({ 'time.turnMinutes': { delta: 5 }, 'encumbrance.coin.maxLoadCoin': { delta: -50 } })).toMatchObject({ time: { turnMinutes: 25 }, encumbrance: { coin: { maxLoadCoin: 350 } } });
  });

  // Purpose: the load rules read the same order, for the copy the stack keeps and for a lower pack's copy of the same id
  // that loses it.
  it('counts in the load rules, a losing copy included', () => {
    const change = { 'encumbrance.coin.maxLoadCoin': 300 };
    expect(patched(change).encumbrance.coin?.maxLoadCoin).toBe(300);
    const over = entry('reed-zine', 'rulesSet', 'fen-core', 'Fen core, as the zine has it', { armour: { shieldBonus: 1 } });
    expect(patched(change, [over]).encumbrance.coin?.maxLoadCoin).toBe(300);
  });

  // Purpose: a patch written on the option's own form (a path inside `byOption`, or a `default` beside one) changes that
  // form before the choices are read, as before; so does a section a patch sets with a byOption of its own.
  it('still changes a byOption, a default, and sets a section with its own byOption', () => {
    expect(fenRules({ 'byOption.tide=high.time.turnMinutes': 15 })).toMatchObject({ time: { turnMinutes: 15 } });
    const low = settingWith([{ ...tide, data: { ...tide.data, default: 'low' } }, fenCore, ...zine({ 'rest.hours.default': 7 }, 'rulesSet')]);
    expect(low.rulesSets.find((r) => r.id === 'fen-core')).toMatchObject({ rest: { hours: 7 } });
    expect(fenRules({ 'rest.hours': { default: 5, byOption: { 'tide=high': 4 } } })).toMatchObject({ rest: { hours: 4 } });
  });
});
