// The setting in play's interface (spec setting-in-play, seam 1; ticket SP1 #839): packs, entries and settings held in
// memory in, the answer out. Invented packs only: "Fen Rules" (the setting, in chapters: parts and a pick-many group of
// callings), "The Reed Zine" (a supplement that requires Fen Rules: its class joins Fen's pick list, and its option
// extends Fen's) and "Moss Notes" (a plain homebrew pack that requires nothing).
// What it checks, each through the module's answer only:
//   * the settled choices hold every option's choice, and a pack's own option under its pack's keys (cl-1);
//   * the attached packs find a pack by its row id, its meta id and the id other packs name it by;
//   * a pack's gate reads its required packs' groups; a pack with neither parts, groups nor requirements has none;
//   * the rule sources carry a supplement in chapters, an extending option on its base, and the joined picks;
//   * every screen's sources come from the one builder and give one answer: the same rule clash, a pack in chapters
//     read as one when a change hides an add-on, each rule's book by its title (SP4 #842);
//   * the book view lists the entries the in-play view does (a switched-off part, an unpicked member, a cross-pack
//     patch's removal), each with the pack's own fields (ap4-1, X3);
//   * an item sent as its face stays marked as one, whatever is laid over its data (#750, hard rule 5).
import { describe, expect, it } from 'vitest';
import { linkDetail } from '../../app/placeLinesAtHand.ts';
import { campaignChoices } from '../../app/weaponSetup.ts';
import type { CampaignEntry, CampaignPack } from './campaignPacks.ts';
import { entriesInPlay } from './optionGate.ts';
import { changesWith, ruleClashes, type RuleSource } from './ruleGroups.ts';
import { choicesIfStored, packChoiceOf } from './settingChoices.ts';
import { attachedPacksOf, bookView, ownEntriesOf, ruleSourcesOf, settingInPlay, withRulesSetsInForce, type RuleSourcePack } from './settingInPlay.ts';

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

type Stored = { fen?: Record<string, string>; zine?: Record<string, string>; moss?: Record<string, string> };

/** Fen Rules (setting, top), The Reed Zine (requires Fen) and Moss Notes; each link's stored choices as given. */
function campaign(choices: Stored = {}, mossMore: Partial<CampaignPack> = {}) {
  const { packs, entries } = fixture(choices, mossMore);
  return settingInPlay(packs, entries, null);
}

/** The links and entries `campaign` reads, as the app loads them. */
function fixture(choices: Stored = {}, mossMore: Partial<CampaignPack> = {}) {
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
  return { packs, entries };
}

/**
 * The rows the book view reads (ap4-1): Fen Rules, The Reed Zine and Moss Notes as above, and three things the campaign
 * keeps out. Moss Notes has a toolkit part, "Bog tales", that it never switched on (a homebrew pack's parts start off,
 * sp-3), holding an item. The zine's calling is a pick-many member the zine's link never picked. Moss Notes has a patch
 * that removes Fen's lantern hook while the zine's mire walk is on, named by the cross-pack key (of-13, cl-1).
 */
function bookRows(choices: { zine?: Record<string, string> } = {}) {
  const packs = [
    link('fen-rules', 'Fen Rules', 1, { kind: 'setting', parts, groups }),
    link('reed-zine', 'The Reed Zine', 2, { requires: ['fen-rules'], prefers: 'fen-rules', optionChoices: choices.zine ?? {} }),
    link('moss-notes', 'Moss Notes', 1, { parts: [{ id: 'bog-tales', name: 'Bog tales', kind: 'toolkit' }] }),
  ];
  const entries = [
    entry('fen-rules', 'class', 'lantern-warden', 'Lantern Warden', { part: 'callings-part', group: 'callings-allowed' }),
    // Its price as the pack wrote it, and another under the zine's mire walk: the book view keeps the pack's own.
    entry('fen-rules', 'item', 'lantern-hook', 'Lantern hook', { value: { gp: 2 }, byOption: { 'reed-zine:mire-walk=on': { value: { gp: 9 } } } }),
    entry('fen-rules', 'item', 'reed-pole', 'Reed pole', { value: { gp: 1 } }),
    entry('reed-zine', 'option', 'mire-walk', 'Mire walk', onOff('off')),
    entry('reed-zine', 'class', 'reed-cutter', 'Reed Cutter', { group: 'callings-allowed' }),
    entry('moss-notes', 'item', 'mud-lamp', 'Mud lamp', { part: 'bog-tales' }),
    // An optional rule in the part never switched on (B2): the book view leaves it out like any entry there.
    entry('moss-notes', 'option', 'bog-fog', 'Bog fog', { ...onOff('off'), part: 'bog-tales' }),
    // An item only while the zine's mire walk is on: an option switches it off (the agreement's fourth case).
    entry('moss-notes', 'item', 'marsh-stilts', 'Marsh stilts', { option: 'reed-zine:mire-walk=on' }),
    entry('moss-notes', 'patch', 'no-lantern-hook', 'No lantern hook', { byOption: 'reed-zine:mire-walk=on', match: { kind: 'item', ids: ['lantern-hook'] }, option: null }),
  ];
  return { packs, entries };
}

const keysOf = (list: readonly { kind: string; packEntryId: string }[]) => [...new Set(list.map((e) => `${e.kind} ${e.packEntryId}`))].sort();

describe('the setting in play: the book view (ap4-1)', () => {
  // Purpose: the GM reference and the rules browser list the same entries the campaign plays: an entry in a part the
  // campaign never switched on, a pick-many member not picked and an entry a cross-pack patch removes are left out.
  it('lists the same entries as the in-play view', () => {
    for (const zine of [{}, { 'mire-walk': 'on' }] as Record<string, string>[]) {
      const { packs, entries } = bookRows({ zine });
      const inPlay = keysOf(entriesInPlay(settingInPlay(packs, entries, null).all));
      expect(keysOf(bookView(packs, entries))).toEqual(inPlay);
    }
    const off = keysOf(bookView(bookRows().packs, bookRows().entries));
    expect(off).not.toContain('item mud-lamp');
    expect(off).not.toContain('class reed-cutter');
    expect(off).toContain('item lantern-hook');
    expect(off).not.toContain('item marsh-stilts');
    const on = bookRows({ zine: { 'mire-walk': 'on' } });
    expect(keysOf(bookView(on.packs, on.entries))).not.toContain('item lantern-hook');
    expect(keysOf(bookView(on.packs, on.entries))).toContain('item marsh-stilts');
  });

  // Purpose (B2): an optional rule (an option entry) in a part the campaign never switched on is left out of the book
  // view, as any entry there is; one outside such a part stays.
  it('leaves out an optional rule kept out by a part not allowed', () => {
    const { packs, entries } = bookRows();
    const keys = keysOf(bookView(packs, entries));
    expect(keys).not.toContain('option bog-fog');
    expect(keys).toContain('option mire-walk');
  });

  // Purpose: the book view shows each entry as the pack wrote it (X3): no option's byOption is applied.
  it('keeps the pack’s own fields', () => {
    const { packs, entries } = bookRows();
    const hook = bookView(packs, entries).find((e) => e.packEntryId === 'lantern-hook');
    expect(hook?.data).toBe(entries.find((e) => e.packEntryId === 'lantern-hook')?.data);
  });
});

describe('the setting in play: an item sent as its face (#750)', () => {
  // Purpose (hard rule 5): an item sent as its face (no name of its own in its data) keeps its mark when a patch gives
  // that data a name, in the stack and in the pack's own copies, and a link to it opens nothing; an item sent whole has
  // no mark, and its link opens.
  it('keeps the mark under a patch that gives the data a name, so a link still opens nothing', () => {
    const { packs, entries } = fixture({ zine: { 'mire-walk': 'on' } });
    const whole = entry('fen-rules', 'item', 'reed-pole', 'Reed pole');
    const face: CampaignEntry = { ...entry('fen-rules', 'item', 'ring-of-tides', 'Plain ring'), data: { id: 'ring-of-tides', appearsAs: 'Plain ring' } };
    const patch = entry('moss-notes', 'patch', 'tide-names', 'Tide names', { byOption: 'reed-zine:mire-walk=on', match: { kind: 'item', ids: ['ring-of-tides'] }, change: { name: 'Ring of tides' } });
    const setting = settingInPlay(packs, [...entries, whole, face, patch], null);
    const sent = setting.all.find((e) => e.packEntryId === 'ring-of-tides')!;
    // The patch is laid over: without the mark this row reads as a whole item.
    expect(sent.data.name).toBe('Ring of tides');
    for (const list of [setting.all, setting.ownEntries]) {
      expect(list.find((e) => e.packEntryId === 'ring-of-tides')?.face).toBe(true);
      expect(list.find((e) => e.packEntryId === 'reed-pole')?.face).toBeUndefined();
    }
    const opens = (id: string) => linkDetail({ kind: 'item', packId: '', id, label: id }, row('fen-rules'), { packs, entries: setting.all });
    expect(opens('ring-of-tides')).toBeNull();
    expect(opens('reed-pole')?.name).toBe('Reed pole');
  });
});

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
  // pack's key reads the same on a moved screen's reader (the weapon step's `campaignChoices`) as through the setting.
  it('reads the same on a moved screen’s reader as through the setting', () => {
    const setting = campaign({ zine: { 'mire-walk': 'on' }, moss: { 'mire-walk': 'off' } });
    const onScreen = campaignChoices(setting);
    expect(onScreen['reed-zine:mire-walk']).toBe('on');
    expect(onScreen['moss-notes:mire-walk']).toBe('off');
    expect(onScreen).toEqual(setting.choices);
  });

  // Purpose (C4): one pack's own option's choice reads from the settled choices: the zine's and Moss Notes' options of
  // the same id each read their own pack's choice, and a pack not attached reads none.
  it('reads one pack’s own choice through packChoiceOf', () => {
    const setting = campaign({ zine: { 'mire-walk': 'on' }, moss: { 'mire-walk': 'off' } });
    expect(packChoiceOf(setting, 'mire-walk', 'row-reed-zine')).toBe('on');
    expect(packChoiceOf(setting, 'mire-walk', 'row-moss-notes')).toBe('off');
    expect(packChoiceOf(setting, 'mire-walk', 'row-bracken-rules')).toBeUndefined();
  });

  // Purpose (C4): the choices as they would read with other stored choices (a change not saved yet) are the choices
  // the setting would settle once those choices are stored.
  it('reads the choices as they would be stored through choicesIfStored', () => {
    const before = campaign();
    const after = campaign({ zine: { 'mire-walk': 'on' } });
    const weighed = choicesIfStored(before, after.packs);
    expect(weighed['reed-zine:mire-walk']).toBe('on');
    expect(weighed['moss-notes:mire-walk']).toBe('on');
    expect(weighed['lantern-oil']).toBe(after.choices['lantern-oil']);
    expect(before.choices['reed-zine:mire-walk']).toBe('off');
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

  // Purpose (C8): a pack whose meta id differs from the id other packs name it by is found by its meta id alone.
  it('finds a pack by a meta id that differs from its other ids', () => {
    const { attached } = campaign({}, { metaId: 'moss-meta', refId: 'moss' });
    expect(attached.find('moss-meta')?.name).toBe('Moss Notes');
    expect(attached.find('moss')?.name).toBe('Moss Notes');
    expect(attached.find('moss-notes')).toBeUndefined();
  });

  // Purpose: the zine has no groups of its own, but requires Fen Rules, so its gate reads Fen's pick list: its calling
  // is off until the zine's own link picks it. Moss Notes requires nothing and has no gate.
  it('gives a pack its required packs’ groups, and no gate to a pack with none', () => {
    const before = campaign();
    expect(before.attached.gate('row-reed-zine')).toBeDefined();
    expect(before.attached.gate('row-moss-notes')).toBeUndefined();
    // Fen Rules has its own groups and requires nothing: a gate of its own, its callings on from the start (sp-3).
    expect(before.attached.gate('row-fen-rules')).toBeDefined();
    expect(before.attached.gate('row-bracken-rules')).toBeUndefined();
    expect(entriesInPlay(before.all).some((e) => e.packEntryId === 'lantern-warden')).toBe(true);
    expect(entriesInPlay(before.all).some((e) => e.packEntryId === 'reed-cutter')).toBe(false);

    const picked = campaign({ zine: { '$pick:reed-cutter': 'on' } });
    expect(entriesInPlay(picked.all).some((e) => e.packEntryId === 'reed-cutter')).toBe(true);
  });
});

describe('the attached packs from the packs picked at set-up (#905)', () => {
  // Purpose (ap4-3): the new-campaign steps read the same value from the packs picked, before there is a campaign: a
  // pack found by the id other packs name it by, and the zine's gate reading the groups of the setting it requires.
  it('finds a picked pack by any of its ids and gates it with its required packs', () => {
    const picked: RuleSourcePack[] = fixture().packs.map(({ packId, name, shortName, kind, optionChoices, priority, metaId, refId, parts, groups, prefers, requires }) => ({
      packId, name, shortName, kind, optionChoices, priority,
      ...(metaId ? { metaId } : {}), ...(refId ? { refId } : {}), ...(parts ? { parts } : {}), ...(groups ? { groups } : {}), ...(prefers ? { prefers } : {}), ...(requires ? { requires } : {}),
    }));
    const attached = attachedPacksOf(picked);
    expect(attached.find('reed-zine')?.name).toBe('The Reed Zine');
    expect(attached.find('row-fen-rules')?.name).toBe('Fen Rules');
    expect(attached.gate('row-reed-zine')).toEqual(settingInPlay(fixture().packs, fixture().entries, null).attached.gate('row-reed-zine'));
    expect(attached.gate('row-moss-notes')).toBeUndefined();
  });
});

describe('the setting in play: the rules sets (#936)', () => {
  // Purpose: a rules set an option switches off says nothing: it is not among the rules sets every screen reads (the
  // encounter's steps among them), it is there again when the option is on, and its mark stays beside its pack.
  it('leaves out a rules set an option switches off', () => {
    const setting = (choice: string) =>
      settingInPlay(
        [link('fen-rules', 'Fen Rules', 1, { kind: 'setting' }), link('moss-notes', 'Moss Notes', 1, { optionChoices: { 'moss-steps': choice } })],
        [
          entry('fen-rules', 'rulesSet', 'fen-core', 'Fen core'),
          entry('moss-notes', 'option', 'moss-steps', 'Moss steps', onOff('off')),
          entry('moss-notes', 'rulesSet', 'moss-core', 'Moss core', { option: 'moss-steps=on' }),
        ],
        null,
      );
    const ids = (choice: string) => setting(choice).rulesSets.map((r) => r.id);
    expect(ids('off')).toEqual(['fen-core']);
    expect(ids('on')).toEqual(['fen-core', 'moss-core']);
    expect(setting('off').rulesSetsByPack?.map((s) => [s.packId, !!s.optionOff])).toEqual([
      ['row-fen-rules', false],
      ['row-moss-notes', true],
    ]);
  });

  // Purpose: a rules set an option switches off supplies nothing else either (#1971): no load rules and no pack named for
  // them, no hidden charges, no item category, no tiny category. The lower pack's own then count, as with that set gone;
  // with the option on, the set's count over them.
  it('takes no load, charge or category rule from a rules set an option switches off', () => {
    const lower = entry('fen-rules', 'rulesSet', 'fen-core', 'Fen core', {
      encumbrance: { mode: 'coin', coin: { maxLoadCoin: 500 } },
      itemCategories: [{ id: 'relic', name: 'Relics', order: 1 }],
    });
    const upper = entry('moss-notes', 'rulesSet', 'moss-core', 'Moss core', {
      option: 'moss-steps=on',
      encumbrance: { coin: { maxLoadCoin: 300 }, treasureCoin: { gem: 1 } },
      magicItems: { charges: { hidden: true } },
      itemCategories: [{ id: 'relic', name: 'Old things', order: 1, unencumbering: true }, { id: 'charm', name: 'Charms', order: 2 }],
    });
    const setting = (choice: string, more: CampaignEntry[] = [upper]) =>
      settingInPlay(
        [link('fen-rules', 'Fen Rules', 1, { kind: 'setting' }), link('moss-notes', 'Moss Notes', 1, { optionChoices: { 'moss-steps': choice } })],
        [lower, entry('moss-notes', 'option', 'moss-steps', 'Moss steps', onOff('off')), ...more],
        null,
      );
    const answers = (s: ReturnType<typeof setting>) => ({ load: s.encumbrance, from: s.encumbranceFrom, charges: s.charges, categories: [...s.itemCategories], tiny: [...(s.tinyCategories ?? [])] });
    expect(answers(setting('off'))).toEqual(answers(setting('off', [])));
    expect(answers(setting('off'))).toMatchObject({ load: { coin: { maxLoadCoin: 500 } }, from: ['Fen Rules'], charges: { hidden: false }, categories: [['relic', { name: 'Relics', order: 1 }]], tiny: [] });
    expect(answers(setting('on'))).toMatchObject({
      load: { coin: { maxLoadCoin: 300 } },
      from: ['Moss Notes', 'Fen Rules'],
      charges: { hidden: true },
      categories: [['relic', { name: 'Old things', order: 1 }], ['charm', { name: 'Charms', order: 2 }]],
      tiny: ['relic'],
    });
  });

  // Purpose: a rules set an option switches off doesn't hide a lower pack's set of the same id (#1971): with the option off
  // the lower one's rules count, as with the higher pack's set gone; with it on, the higher one stands in its place alone.
  // The one switched off is still listed by pack, marked. A lower copy its own option switches off counts no more than it.
  it('reads a lower pack’s rules set of the same id when an option switches the higher one off', () => {
    const lower = (data: Record<string, unknown> = {}) =>
      entry('fen-rules', 'rulesSet', 'core', 'Fen core', { ...data, magicItems: { charges: { hidden: true } }, itemCategories: [{ id: 'relic', name: 'Relics', order: 1 }] });
    const upper = entry('moss-notes', 'rulesSet', 'core', 'Moss core', { option: 'moss-steps=on', itemCategories: [{ id: 'charm', name: 'Charms', order: 2 }] });
    const setting = (choice: string, sets: CampaignEntry[]) =>
      settingInPlay(
        [link('fen-rules', 'Fen Rules', 1, { kind: 'setting' }), link('moss-notes', 'Moss Notes', 1, { optionChoices: { 'moss-steps': choice } })],
        [entry('moss-notes', 'option', 'moss-steps', 'Moss steps', onOff('off')), ...sets],
        null,
      );
    const answers = (s: ReturnType<typeof setting>) => ({ sets: s.rulesSets, charges: s.charges.hidden, categories: [...s.itemCategories.keys()] });
    expect(answers(setting('off', [lower(), upper]))).toEqual(answers(setting('off', [lower()])));
    expect(answers(setting('off', [lower(), upper]))).toMatchObject({ charges: true, categories: ['relic'] });
    expect(setting('off', [lower(), upper]).rulesSetsByPack?.map((s) => [s.packId, !!s.optionOff])).toEqual([['row-fen-rules', false], ['row-moss-notes', true]]);
    expect(answers(setting('on', [lower(), upper]))).toMatchObject({ charges: false, categories: ['charm'] });
    expect(setting('off', [lower({ option: 'moss-steps=on' }), upper]).rulesSets).toEqual([]);
  });

  // Purpose (#2052): a kindred's copy that loses the stack is read in its own pack's list as the campaign plays it: its
  // optional abilities are in it while their option is on, and an ability whose option is off is not.
  it('gives a race copy that lost the stack its optional abilities', () => {
    const lower = entry('fen-rules', 'race', 'ash-kin', 'Ash-kin', {
      abilities: [{ name: 'Ember sight' }, { name: 'Mire step', option: 'moss-steps=off' }],
      optionalAbilities: { whenOption: 'moss-steps=on', abilities: [{ name: 'Smoke walk' }] },
    });
    const abilities = (choice: string) => {
      const setting = settingInPlay(
        [link('fen-rules', 'Fen Rules', 1, { kind: 'setting' }), link('moss-notes', 'Moss Notes', 1, { optionChoices: { 'moss-steps': choice } })],
        [lower, entry('moss-notes', 'race', 'ash-kin', 'Ash-kin of the moss'), entry('moss-notes', 'option', 'moss-steps', 'Moss steps', onOff('off'))],
        null,
      );
      expect(setting.all.find((e) => e.kind === 'race')?.packId).toBe('row-moss-notes');
      const own = ownEntriesOf(setting, 'row-fen-rules').find((e) => e.kind === 'race')!;
      return (own.data.abilities as { name: string }[]).map((a) => a.name);
    };
    expect(abilities('on')).toEqual(['Ember sight', 'Smoke walk']);
    expect(abilities('off')).toEqual(['Ember sight', 'Mire step']);
  });

  // Purpose: a screen that reads the raw entries leaves out the same rules sets as the setting in play does (#2048): one an
  // option switches off, one a patch removes and one its pack no longer has; every other entry stays as it was read, in
  // its order.
  it('leaves out of the raw entries only the rules sets that give nothing', () => {
    const packs = (choice: string) => [link('fen-rules', 'Fen Rules', 1, { kind: 'setting' }), link('moss-notes', 'Moss Notes', 1, { optionChoices: { 'moss-steps': choice } })];
    const entries: CampaignEntry[] = [
      entry('fen-rules', 'rulesSet', 'fen-core', 'Fen core'),
      entry('fen-rules', 'rulesSet', 'fen-old', 'Fen old'),
      { ...entry('fen-rules', 'rulesSet', 'fen-gone', 'Fen gone'), removed: true },
      entry('fen-rules', 'item', 'reed-knife', 'Reed knife', { option: 'moss-steps=on' }),
      entry('moss-notes', 'option', 'moss-steps', 'Moss steps', onOff('off')),
      entry('moss-notes', 'rulesSet', 'moss-core', 'Moss core', { option: 'moss-steps=on' }),
      entry('moss-notes', 'patch', 'no-old', 'No old rules', { byOption: 'moss-steps=off', match: { kind: 'rulesSet', ids: ['fen-old'] }, option: null }),
    ];
    const kept = (choice: string) => withRulesSetsInForce(packs(choice), entries);
    expect(kept('off').map((e) => e.packEntryId)).toEqual(['fen-core', 'reed-knife', 'moss-steps', 'no-old']);
    expect(kept('on').map((e) => e.packEntryId)).toEqual(['fen-core', 'fen-old', 'reed-knife', 'moss-steps', 'moss-core', 'no-old']);
    for (const e of kept('off')) expect(entries).toContain(e);
    for (const choice of ['off', 'on']) expect(kept(choice).filter((e) => e.kind === 'rulesSet').map((e) => e.packEntryId)).toEqual(settingInPlay(packs(choice), entries.filter((e) => !('removed' in e)), null).rulesSets.map((r) => r.id));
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

describe('the one builder of rule sources: one answer on every screen (ticket SP4 #842)', () => {
  // Fen Rules (in chapters) gains a rule with an add-on that needs it on, and a light rule that clashes with Moss
  // Notes' (one `ruleKey`); its book's code reads as the book's title (G-212).
  function clashing() {
    const { packs, entries } = fixture({ fen: { 'lantern-oil': 'on', 'oil-smoke': 'on' } });
    const fenPack = { ...packs[0]!, sourceTitles: { FR: 'The Fen Book' } };
    const all = [
      ...entries,
      entry('fen-rules', 'option', 'oil-smoke', 'Oil smoke', { ...onOff('off'), requires: { 'lantern-oil': 'on' } }),
      entry('fen-rules', 'option', 'fen-light', 'Fen light', { ...onOff('off'), ruleKey: 'light', source: 'FR 12' }),
      entry('moss-notes', 'option', 'moss-light', 'Moss light', { ...onOff('on'), ruleKey: 'light' }),
    ];
    return { packs: [fenPack, ...packs.slice(1)], entries: all };
  }
  const rawOf = (entries: readonly CampaignEntry[]) => (packId: string) => entries.filter((e) => e.packId === packId);
  /** Each screen's way to its sources: the setting's own, the Rules screen's from a setting, the Setting rules screen's from what it loads, and the attach command's and set-up's from a pack's meta and its options. */
  function everyScreen() {
    const { packs, entries } = clashing();
    const setting = settingInPlay(packs, entries, null);
    const libraryShaped: RuleSourcePack[] = packs.map(({ packId, name, shortName, kind, optionChoices, priority, metaId, refId, sourceTitles, parts, groups, prefers, requires }) => ({
      packId, name, shortName, kind, optionChoices, priority,
      ...(metaId ? { metaId } : {}), ...(refId ? { refId } : {}), ...(sourceTitles ? { sourceTitles } : {}),
      ...(parts ? { parts } : {}), ...(groups ? { groups } : {}), ...(prefers ? { prefers } : {}), ...(requires ? { requires } : {}),
    }));
    return {
      setting: setting.ruleSources,
      rulesScreen: ruleSourcesOf(setting.packs, rawOf(setting.all), (packId) => ownEntriesOf(setting, packId)),
      settingRules: ruleSourcesOf(packs, rawOf(entries)),
      attachAndSetUp: ruleSourcesOf(libraryShaped, (packId) => entries.filter((e) => e.packId === packId && e.kind === 'option')),
    };
  }
  const clashWords = (sources: readonly RuleSource[]) => ruleClashes(sources).map((c) => `${c.ruleKey}: ${c.offers.map((o) => `${o.source.shortName} ${o.rule.id}`).join(', ')} → ${c.winner.source.shortName}`);

  // Purpose: `ruleClashes` gives one answer for the same packs whichever screen's sources it gets.
  it('gives one rule clash for the same packs on every screen', () => {
    const screens = everyScreen();
    for (const sources of Object.values(screens)) expect(clashWords(sources)).toEqual(['light: Moss Notes moss-light, Fen Rules fen-light → Moss Notes']);
  });

  // Purpose: a pack in chapters keeps the add-on it hides for its parent's return on every screen (`changesWith` reads
  // `inChapters` from the supplement), so switching Fen's lantern oil off moves the same choices everywhere.
  it('treats a pack in chapters as one on every screen when a change hides an add-on', () => {
    const screens = everyScreen();
    const edit = { 'row-fen-rules': { 'lantern-oil': 'off', 'oil-smoke': 'on' } };
    for (const sources of Object.values(screens)) {
      expect(changesWith(sources, edit)).toEqual([
        { packId: 'row-fen-rules', previous: { 'lantern-oil': 'on', 'oil-smoke': 'on' }, next: { 'lantern-oil': 'off', 'oil-smoke': 'off', '$kept:oil-smoke': 'on' } },
      ]);
    }
    // A source built by hand without its supplement (the Setting rules screen's before SP4) read Fen as a plain pack
    // and dropped the add-on's choice.
    const plain = screens.setting.map((source) => ({ ...source, supplement: undefined }));
    expect(changesWith(plain, edit)[0]?.next).toEqual({ 'lantern-oil': 'off', 'oil-smoke': 'off' });
  });

  // Purpose: a rule's source names its book, not its code, wherever its source is built (G-212).
  it('names the book a rule comes from on every screen', () => {
    for (const sources of Object.values(everyScreen())) {
      const fen = sources.find((s) => s.packId === 'row-fen-rules')!;
      expect(fen.rules.find((r) => r.id === 'fen-light')?.source).toContain('The Fen Book');
    }
  });

  // Purpose: "Written for" names a pack not among those picked by the name the library gives it (set-up's reading).
  it('names a supplement’s setting from the packs it knows when that setting is not attached', () => {
    const { packs, entries } = clashing();
    const alone = packs.filter((p) => p.packId !== 'row-reed-zine').map((p) => (p.packId === 'row-fen-rules' ? { ...p, prefers: 'bracken-rules' } : p));
    const sources = ruleSourcesOf(alone, rawOf(entries), rawOf(entries), [{ refId: 'bracken-rules', name: 'Bracken Rules' }]);
    expect(sources.find((s) => s.packId === 'row-fen-rules')?.supplement?.writtenFor).toBe('Written for Bracken Rules; some rules may not fit.');
  });
});
