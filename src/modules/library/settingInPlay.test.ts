// The setting in play's interface (spec setting-in-play, seam 1; ticket SP1 #839): packs, entries and settings held in
// memory in, the answer out. Invented packs only: "Fen Rules" (the setting, in chapters: parts and a pick-many group of
// callings), "The Reed Zine" (a supplement that requires Fen Rules: its class joins Fen's pick list, and its option
// extends Fen's) and "Moss Notes" (a plain homebrew pack that requires nothing).
// What it checks, each through the module's answer only:
//   * the settled choices hold every option's choice, and a pack's own option under its pack's keys (cl-1);
//   * the attached packs find a pack by its row id, its meta id and the id other packs name it by;
//   * a pack's gate reads its required packs' groups; a pack with neither parts, groups nor requirements has none;
//   * the rule sources carry a supplement in chapters, an extending option on its base, and the joined picks.
import { describe, expect, it } from 'vitest';
import { campaignChoices } from '../../app/weaponSetup.ts';
import type { CampaignEntry, CampaignPack } from './campaignPacks.ts';
import { entriesInPlay } from './optionGate.ts';
import { settingInPlay } from './settingInPlay.ts';

// As the app loads them: a link's and an entry's packId is the library row's id; other packs name a pack by its link's
// metaId and refId.
const row = (refId: string) => `row-${refId}`;
const link = (refId: string, name: string, priority: number, more: Partial<CampaignPack> = {}): CampaignPack => ({
  id: `link-${refId}`,
  campaignId: 'camp-fen',
  packId: row(refId),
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
const entry = (refId: string, kind: CampaignEntry['kind'], id: string, name: string, data: Record<string, unknown> = {}): CampaignEntry => ({
  packId: row(refId),
  kind,
  packEntryId: id,
  name,
  data: { id, name, ...data },
});

const parts = [{ id: 'callings-part', name: 'Callings', kind: 'rules' as const, group: 'callings' }];
const groups = [
  { id: 'callings', name: 'Callings' },
  { id: 'callings-allowed', name: 'Allowed callings', parentId: 'callings', mode: 'pickMany' as const, of: 'classes' as const },
];
const onOff = (fallback: string) => ({ default: fallback, choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] });

/** Fen Rules (setting, top), The Reed Zine (requires Fen) and Moss Notes; each link's stored choices as given. */
function campaign(choices: { fen?: Record<string, string>; zine?: Record<string, string>; moss?: Record<string, string> } = {}, mossMore: Partial<CampaignPack> = {}) {
  const packs = [
    // The homebrew layer sits on top of the setting (stack.ts stackOrder); a higher priority is higher.
    link('fen-rules', 'Fen Rules', 1, { kind: 'setting', parts, groups, optionChoices: choices.fen ?? {} }),
    link('reed-zine', 'The Reed Zine', 2, { requires: ['fen-rules'], prefers: 'fen-rules', optionChoices: choices.zine ?? {} }),
    link('moss-notes', 'Moss Notes', 1, { optionChoices: choices.moss ?? {}, ...mossMore }),
  ];
  const entries = [
    entry('fen-rules', 'option', 'lantern-oil', 'Lantern oil', { ...onOff('off'), part: 'callings-part' }),
    entry('fen-rules', 'class', 'lantern-warden', 'Lantern Warden', { part: 'callings-part', group: 'callings-allowed' }),
    entry('fen-rules', 'rulesSet', 'fen-core', 'Fen core', { optionPresets: [{ id: 'gentle', name: 'Gentle' }] }),
    // The zine's option extends Fen's (of-1): one more choice on Fen's row.
    entry('reed-zine', 'option', 'lantern-oil-reed', 'Reed oil', { extends: 'lantern-oil', choices: [{ id: 'reed', name: 'Reed oil' }] }),
    // The zine's own option, and a calling that joins Fen's pick list (cl-2).
    entry('reed-zine', 'option', 'mire-walk', 'Mire walk', onOff('off')),
    entry('reed-zine', 'class', 'reed-cutter', 'Reed Cutter', { group: 'callings-allowed' }),
    // Moss Notes has an option of the same id as the zine's: under its own pack's key it reads its own choice.
    entry('moss-notes', 'option', 'mire-walk', 'Mire walk', onOff('on')),
    // An item only while the zine's mire walk is on, named by the cross-pack key.
    entry('moss-notes', 'item', 'bog-boots', 'Bog boots', { option: 'reed-zine:mire-walk=on' }),
  ];
  return settingInPlay(packs, entries, null);
}

describe('the setting in play: the settled choices', () => {
  // Purpose: a choice made under another pack's key reads the same through the settled choices as through the setting:
  // the item it gates is in play exactly when the choices say the zine's option is on.
  it('holds each pack’s own option under its pack’s keys, as the entries were read', () => {
    const off = campaign();
    expect(off.choices['reed-zine:mire-walk']).toBe('off');
    expect(off.choices['moss-notes:mire-walk']).toBe('on');
    expect(entriesInPlay(off.all).some((e) => e.packEntryId === 'bog-boots')).toBe(false);

    const on = campaign({ zine: { 'mire-walk': 'on' } });
    expect(on.choices['reed-zine:mire-walk']).toBe('on');
    expect(entriesInPlay(on.all).some((e) => e.packEntryId === 'bog-boots')).toBe(true);
  });

  // Purpose: each pack's key reads that pack's own stored choice, and a pack not attached has no key, so a key naming
  // it reads nothing.
  it('reads each pack’s own choice under its key, and nothing for a pack not attached', () => {
    const setting = campaign({ moss: { 'mire-walk': 'off' } });
    expect(setting.choices['reed-zine:mire-walk']).toBe('off');
    expect(setting.choices['moss-notes:mire-walk']).toBe('off');
    const zineOn = campaign({ zine: { 'mire-walk': 'on' }, moss: { 'mire-walk': 'off' } });
    expect(zineOn.choices['reed-zine:mire-walk']).toBe('on');
    expect(zineOn.choices['moss-notes:mire-walk']).toBe('off');
    expect(setting.choices['bracken-rules:mire-walk']).toBeUndefined();
  });

  // Purpose (SP3 #841): a screen reads the settled choices, not its own reading of raw arrays, so a choice under another
  // pack's key reads the same on a moved screen's reader (the weapon step's `campaignChoices`) as through the setting;
  // a setting built by hand without `choices` reads them the same way from its entries.
  it('reads the same on a moved screen’s reader as through the setting', () => {
    const setting = campaign({ zine: { 'mire-walk': 'on' }, moss: { 'mire-walk': 'off' } });
    const onScreen = campaignChoices(setting);
    expect(onScreen['reed-zine:mire-walk']).toBe('on');
    expect(onScreen['moss-notes:mire-walk']).toBe('off');
    expect(onScreen).toEqual(setting.choices);
    expect(campaignChoices({ ...setting, choices: undefined })).toEqual(setting.choices);
  });
});

describe('the setting in play: the attached packs', () => {
  // Purpose: "which pack does this id name" has one answer, whichever of a pack's ids a reader holds.
  it('finds a pack by its row id, its meta id and the id other packs name it by', () => {
    const { attached } = campaign({}, { metaId: undefined, refId: 'moss' });
    expect(attached.find('row-moss-notes')?.name).toBe('Moss Notes');
    expect(attached.find('moss')?.name).toBe('Moss Notes');
    expect(attached.find('fen-rules')?.name).toBe('Fen Rules');
    expect(attached.find('row-fen-rules')?.name).toBe('Fen Rules');
    expect(attached.find('bracken-rules')).toBeUndefined();
    expect(attached.list.map((p) => p.name)).toEqual(['The Reed Zine', 'Moss Notes', 'Fen Rules']);
  });

  // Purpose: the zine has no groups of its own, but requires Fen Rules, so its gate reads Fen's pick list: its calling
  // is off until the zine's own link picks it. Moss Notes requires nothing and has no gate.
  it('gives a pack its required packs’ groups, and no gate to a pack with none', () => {
    const before = campaign();
    expect(before.attached.gate('row-reed-zine')).toBeDefined();
    expect(before.attached.gate('row-moss-notes')).toBeUndefined();
    // Fen Rules has its own groups and requires nothing: a gate of its own, its callings on from the start (sp-3).
    expect(before.attached.gate('row-fen-rules')).toBeDefined();
    expect(before.attached.pickAllowed('row-fen-rules', 'lantern-warden')).toBe(true);
    expect(before.attached.pickAllowed('row-reed-zine', 'reed-cutter')).toBe(false);
    expect(before.attached.allowing('row-reed-zine')).toEqual({ kind: 'homebrew', optionChoices: {}, prefers: 'fen-rules', requires: ['fen-rules'] });
    expect(entriesInPlay(before.all).some((e) => e.packEntryId === 'reed-cutter')).toBe(false);

    const picked = campaign({ zine: { '$pick:reed-cutter': 'on' } });
    expect(picked.attached.pickAllowed('row-reed-zine', 'reed-cutter')).toBe(true);
    expect(entriesInPlay(picked.all).some((e) => e.packEntryId === 'reed-cutter')).toBe(true);
    expect(picked.attached.pickAllowed('row-bracken-rules', 'reed-cutter')).toBe(false);
  });
});

describe('the setting in play: the rule sources', () => {
  // Purpose: one builder gives every source its supplement when the pack is in chapters, with the other packs'
  // callings joining its pick list, its presets, and "Written for" on the supplement that prefers the setting.
  it('carries a supplement in chapters with its joined picks', () => {
    const setting = campaign();
    const fen = setting.ruleSources.find((s) => s.packId === 'row-fen-rules')!;
    expect(fen.supplement?.parts.map((p) => p.id)).toEqual(['callings-part']);
    expect(fen.supplement?.entries.map((e) => e.packEntryId)).toEqual(['lantern-oil', 'lantern-warden', 'fen-core']);
    expect(fen.supplement?.joined?.map((j) => `${j.packEntryId} ${j.from} ${j.allowed ? 'on' : 'off'}`)).toEqual(['reed-cutter From The Reed Zine off']);
    expect(fen.presets?.map((p) => p.id)).toEqual(['gentle']);
    // A pack without parts is a plain source.
    expect(setting.ruleSources.find((s) => s.packId === 'row-moss-notes')?.supplement).toBeUndefined();
    expect(setting.ruleSources.map((s) => s.name)).toEqual(['The Reed Zine', 'Moss Notes', 'Fen Rules']);
  });

  // Purpose: an option that extends another pack's shows on its base's row with both packs' choices, and leaves its
  // own pack's list; the rule groups read the same sources.
  it('puts an extending option on its base’s row', () => {
    const setting = campaign();
    const fen = setting.ruleSources.find((s) => s.packId === 'row-fen-rules')!;
    const zine = setting.ruleSources.find((s) => s.packId === 'row-reed-zine')!;
    expect(fen.rules.find((r) => r.id === 'lantern-oil')?.choices.map((c) => `${c.id} (${c.pack})`)).toEqual(['off (Fen Rules)', 'on (Fen Rules)', 'reed (The Reed Zine)']);
    expect(zine.rules.map((r) => r.id)).toEqual(['mire-walk']);
  });
});
