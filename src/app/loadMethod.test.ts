// The load method the setting rules set (A3, bq3-13) and the shared reader's add-ons (A1). Invented packs only.
import { describe, expect, it } from 'vitest';
import type { CampaignEntry, CampaignPack } from '../modules/library/campaignPacks.ts';
import type { PackEntry } from '../modules/library/packFile.ts';
import { readOptions } from '../modules/library/options.ts';
import { choicesInPlay } from '../modules/library/settingInPlay.ts';
import { broughtLoadMethod, loadMethodOf, loadStackOf, loadSwitchesOf,modesOfferedBy } from './loadMethod.ts';

const rulesSet: PackEntry = {
  kind: 'rulesSet',
  packEntryId: 'fen-rules',
  name: 'Fen rules',
  data: { encumbrance: { coin: { maxLoadCoin: 500 }, byOption: { 'carry=coin': { mode: 'coin' }, 'carry=slot': { mode: 'slot' } } } },
};

describe('the load method (A3)', () => {
  // Purpose: the method follows the choice the rule has now, as at set-up.
  it('follows the encumbrance choice', () => {
    expect(loadMethodOf([{ entries: [rulesSet], choices: { carry: 'coin' } }])).toBe('coin');
    expect(loadMethodOf([{ entries: [rulesSet], choices: {} }])).toBe('none');
  });

  // Purpose: a method the packs give no data for (slots here) isn't set: the campaign reads "Not tracked".
  it('sets only a method the packs give data for', () => {
    expect(modesOfferedBy([{ entries: [rulesSet], choices: {} }])).toEqual(['none', 'coin']);
    expect(loadMethodOf([{ entries: [rulesSet], choices: { carry: 'slot' } }])).toBe('none');
  });

  // Purpose: a rules set an option switches off gives no method and no data for one (#1971), so the campaign never keeps
  // a method that nothing in play gives data for. With no choice stored, the option's default counts.
  it('takes nothing from a rules set an option switches off', () => {
    const weights: PackEntry = { kind: 'option', packEntryId: 'weights', name: 'Weights', data: { default: 'off', choices: [{ id: 'off' }, { id: 'on' }] } };
    const heavy: PackEntry = { kind: 'rulesSet', packEntryId: 'heavy', name: 'Heavy', data: { option: 'weights', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 300 } } } };
    const packs = (choices: Record<string, string>) => [{ entries: [weights, heavy], choices }];
    expect([modesOfferedBy(packs({ weights: 'on' })), loadMethodOf(packs({ weights: 'on' }))]).toEqual([['none', 'coin'], 'coin']);
    expect([modesOfferedBy(packs({ weights: 'off' })), loadMethodOf(packs({ weights: 'off' }))]).toEqual([['none'], 'none']);
    expect([modesOfferedBy(packs({})), loadMethodOf(packs({}))]).toEqual([['none'], 'none']);
  });
});

describe('the stack the Rules tab reads load from (#2048)', () => {
  // Purpose: an option that declares no default has no choice until one is stored, so a rules set behind it gives no
  // method, as in the setting in play; one that declares a default counts at it.
  it('fills in a declared default only', () => {
    const heavy: PackEntry = { kind: 'rulesSet', packEntryId: 'heavy', name: 'Heavy', data: { option: 'weights=on', encumbrance: { mode: 'coin', coin: { maxLoadCoin: 300 } } } };
    const method = (more: Record<string, unknown>, choices: Record<string, string> = {}) => {
      const entries: PackEntry[] = [{ kind: 'option', packEntryId: 'weights', name: 'Weights', data: { ...more, choices: [{ id: 'on' }, { id: 'off' }] } }, heavy];
      const source = { packId: 'fen', name: 'Fen', shortName: 'Fen', kind: 'setting' as const, rules: readOptions(entries), choices };
      return loadMethodOf(loadStackOf([source], () => entries, {}));
    };
    expect(method({ default: 'on' })).toBe('coin');
    expect(method({})).toBe('none');
    expect(method({}, { weights: 'on' })).toBe('coin');
  });
});

describe('the load method a pack about to be added brings (#2100)', () => {
  const sets = (packId: string, encumbrance: Record<string, unknown>) => ({
    packId,
    choices: {},
    rules: [],
    entries: [{ kind: 'rulesSet', packEntryId: packId, name: packId, data: { encumbrance } } as PackEntry],
  });
  const coin = { mode: 'coin', coin: { maxLoadCoin: 500 } };
  const slot = { mode: 'slot', slot: { tiers: [{ label: 'Light', maxSlots: 10, effect: 'Full pace' }] } };

  // Purpose: only a pack that decides another way than the campaign's is asked about: not one that says nothing of
  // load, nor one a pack above it overrules, nor one that names a way no pack gives data for.
  it('is null unless the pack itself decides another way', () => {
    expect(broughtLoadMethod([sets('fen', coin), sets('reed', slot)], 'reed', 'coin')).toBe('slot');
    expect(broughtLoadMethod([sets('fen', coin), sets('reed', slot)], 'reed', 'slot')).toBeNull();
    expect(broughtLoadMethod([sets('fen', coin), sets('reed', {})], 'reed', 'none')).toBeNull();
    expect(broughtLoadMethod([sets('reed', slot), sets('home', coin)], 'reed', 'none')).toBeNull();
    expect(broughtLoadMethod([sets('fen', coin), sets('reed', { mode: 'slot' })], 'reed', 'coin')).toBeNull();
  });

  // Purpose: a pack that names no way but gives the data another pack's way lacked brings that way.
  it('is the way of another pack whose data it completes', () => {
    expect(broughtLoadMethod([sets('fen', { mode: 'slot' }), sets('reed', { slot: slot.slot })], 'reed', 'none')).toBe('slot');
  });
});

describe('the shared reader and requires (A1)', () => {
  // Purpose: an add-on stored on reads its default while its parent is off, and its stored choice once the parent is on.
  it('reads a hidden add-on at its default', () => {
    const option = (packId: string, data: Record<string, unknown>): CampaignEntry => ({ kind: 'option', packEntryId: String(data.id), name: String(data.id), data, packId });
    const all = [
      option('fen', { id: 'songs', default: 'off', choices: [{ id: 'off' }, { id: 'on' }] }),
      option('reed', { id: 'chorus', default: 'off', requires: { songs: 'on' }, choices: [{ id: 'off' }, { id: 'on' }] }),
    ];
    const link = (packId: string, optionChoices: Record<string, string>) => ({ id: `link-${packId}`, packId, optionChoices }) as unknown as CampaignPack;
    expect(choicesInPlay({ all, packs: [link('fen', {}), link('reed', { chorus: 'on' })] })).toEqual({ songs: 'off', chorus: 'off' });
    expect(choicesInPlay({ all, packs: [link('fen', { songs: 'on' }), link('reed', { chorus: 'on' })] })).toEqual({ songs: 'on', chorus: 'on' });
  });
});

describe('the one switch for how load is carried (2026-10-24; gate check 4)', () => {
  const carry = { id: 'carry', choices: [{ id: 'none' }, { id: 'coin' }, { id: 'slot' }] };
  const songs = { id: 'songs', choices: [{ id: 'off' }, { id: 'on' }] };

  // Purpose: an option whose choice moves the load method is found by what the rules set does, not by its id; one
  // that moves nothing isn't.
  it('finds the option that moves the method, whatever its id', () => {
    expect(loadSwitchesOf([{ entries: [rulesSet], choices: {}, rules: [carry, songs] }])).toEqual(['carry']);
    expect(loadSwitchesOf([{ entries: [rulesSet], choices: {}, rules: [songs] }])).toEqual([]);
  });

  // Purpose: an overlay's rules set may set the method from the base's option (of-1, `extends`): with the base's
  // option holding the overlay's choice, the base's option is the switch even when the base alone moves nothing.
  it("finds a base option an overlay's rules set reads", () => {
    const bare: PackEntry = { kind: 'rulesSet', packEntryId: 'moor', name: 'Moor', data: { encumbrance: { mode: 'none' } } };
    const zine: PackEntry = { kind: 'rulesSet', packEntryId: 'zine', name: 'Zine', data: { encumbrance: { coin: { maxLoadCoin: 300 } }, byOption: { 'carry=coin': { encumbrance: { mode: 'coin' } } } } };
    const joined = { id: 'carry', choices: [{ id: 'none' }, { id: 'coin' }] };
    expect(loadSwitchesOf([{ entries: [bare], choices: {}, rules: [joined] }])).toEqual([]);
    expect(loadSwitchesOf([{ entries: [bare], choices: {}, rules: [joined] }, { entries: [zine], choices: {}, rules: [] }])).toEqual(['carry']);
  });
});
