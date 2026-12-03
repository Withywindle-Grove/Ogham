import { describe, expect, it } from 'vitest';
import { readPackJson } from './packFile.ts';
import { entriesInPlay, optionGate } from './optionGate.ts';
import { readOptions } from './options.ts';
import type { RuleSource } from './ruleGroups.ts';
import { adventureRules, groupMembers, groupTree, pickedMembers, settingWayOf, startingChoices } from './supplementGroups.ts';

// Invented content only (hard rule 2). The supplement is "the zine" (`zine-compendium`), as in the spec; the setting it
// was written for is "Fen Rules" (`fen-rules`).

const zine = (extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { id: 'zine-compendium', name: 'The zine', kind: 'homebrew' },
    groups: [
      { id: 'magic', name: 'Magic' },
      { id: 'casting', name: 'Casting', parentId: 'magic', mode: 'pickOne' },
      { id: 'kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'classes' },
      { id: 'bestiary', name: 'Bestiary' },
    ],
    parts: [
      { id: 'tiring-casting', name: 'Tiring casting', kind: 'rules', group: 'casting' },
      { id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit', group: 'bestiary' },
      { id: 'drowned-chapel', name: 'The drowned chapel', kind: 'adventure' },
    ],
    options: [
      {
        id: 'zine-casting', name: 'Spell casting', part: 'tiring-casting', group: 'casting', ruleKey: 'spell-casting',
        choices: [{ id: 'setting', name: "The setting's way" }, { id: 'tiring', name: 'Tiring' }, { id: 'wild', name: 'Wild' }],
      },
      { id: 'lantern-oil', name: 'Lanterns need oil', part: 'tiring-casting', category: 'Adventuring', choices: [{ id: 'on' }, { id: 'off' }] },
      { id: 'chapel-damp', name: 'The damp', part: 'drowned-chapel', default: 'off', choices: [{ id: 'on' }, { id: 'off' }] },
    ],
    classes: [
      { id: 'ash-kin', name: 'Ash-kin', part: 'tiring-casting', group: 'kin-classes' },
      { id: 'reed-kin', name: 'Reed-kin', part: 'tiring-casting', group: 'kin-classes' },
    ],
    statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', part: 'mire-beasts' }],
    ...extra,
  });

const readOk = (text: string) => {
  const read = readPackJson(text);
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

describe('a pack with groups', () => {
  // Purpose: a pack's top-level groups list reads into the pack, each with its id, name, parent, mode and (pick many) what
  // it lists, and is not reported as an unknown part of the file (sp-10, sp-11).
  it('reads its groups', () => {
    const pack = readOk(zine());
    expect(pack.groups).toEqual([
      { id: 'magic', name: 'Magic' },
      { id: 'casting', name: 'Casting', parentId: 'magic', mode: 'pickOne' },
      { id: 'kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'classes' },
      { id: 'bestiary', name: 'Bestiary' },
    ]);
    expect(pack.warnings).toEqual([]);
  });

  // Purpose: a heading, a rule set under it, a pick-one and a pick-many read into the two-level tree spec C draws: each
  // group with the options, parts and (pick many) members that name it, and an option with only a `category` under a
  // heading with no id, named by its category, as today's topics are (sp-10).
  it('reads into the tree spec C needs', () => {
    const pack = readOk(zine());
    expect(groupTree(pack.groups ?? [], pack.entries, pack.parts)).toEqual([
      {
        id: 'magic', name: 'Magic', options: [], parts: [], members: [],
        children: [{ id: 'casting', name: 'Casting', mode: 'pickOne', options: ['zine-casting'], parts: ['tiring-casting'], members: [], children: [] }],
      },
      { id: 'kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'classes', options: [], parts: [], members: ['ash-kin', 'reed-kin'], children: [] },
      { id: 'bestiary', name: 'Bestiary', options: [], parts: ['mire-beasts'], members: [], children: [] },
      { id: '', name: 'Adventuring', options: ['lantern-oil'], parts: [], members: [], children: [] },
    ]);
  });

  // Purpose: a pack using only `category` reads as a tree of headings with no id, one per category, in the order the
  // categories first appear; an option with neither group nor category sits in no heading (sp-10, "category reads as a
  // group with no id").
  it('reads category alone as headings with no id', () => {
    const entries = [
      { kind: 'option', packEntryId: 'oil', data: { category: 'Adventuring' } },
      { kind: 'option', packEntryId: 'morale', data: { category: 'Combat' } },
      { kind: 'option', packEntryId: 'torches', data: { category: 'Adventuring' } },
      { kind: 'option', packEntryId: 'loose', data: {} },
    ];
    expect(groupTree([], entries).map((n) => [n.id, n.name, n.options])).toEqual([
      ['', 'Adventuring', ['oil', 'torches']],
      ['', 'Combat', ['morale']],
    ]);
  });
});

describe('a pick-many group', () => {
  const pack = readOk(zine());
  const groups = pack.groups ?? [];
  const classes = pack.entries.filter((e) => e.kind === 'class');
  const marked = (picked?: readonly string[]) =>
    classes.map((e) => {
      const gated = optionGate(e, {}, { parts: [], groups, picked });
      return { ...e, optionOff: gated.inPlay ? undefined : gated.offBy || gated.offPart || gated.offGroup };
    });

  // Purpose: the members of a pick-many group are read from the entries that name it, with no second list to keep in step
  // (sp-11).
  it('gives the members of the group', () => {
    expect(groupMembers('kin-classes', pack.entries).map((e) => e.packEntryId)).toEqual(['ash-kin', 'reed-kin']);
  });

  // Purpose: with no allowed ids stored, every member is off, as a supplement's switches start off (sp-3).
  it('has every member off while no ids are stored', () => {
    expect(entriesInPlay(marked(undefined))).toEqual([]);
    expect(optionGate(classes[0]!, {}, { parts: [], groups })).toMatchObject({ inPlay: false, offGroup: 'kin-classes' });
    expect(pickedMembers('kin-classes', pack.entries, undefined)).toEqual([]);
  });

  // Purpose: some allowed ids give those members only, so creation (which lists the entries in play) offers only the
  // classes the GM allowed (sp-11, user story 15).
  it('lets in only the allowed members, so creation offers only those', () => {
    expect(entriesInPlay(marked(['reed-kin'])).map((e) => e.name)).toEqual(['Reed-kin']);
    expect(pickedMembers('kin-classes', pack.entries, ['reed-kin', 'not-a-member'])).toEqual(['reed-kin']);
  });

  // Purpose: with no gate given, nothing changes, so every reader behaves as today until spec C stores the allowed ids.
  it('changes nothing when no gate is given', () => {
    expect(optionGate(classes[0]!, {})).toMatchObject({ inPlay: true, offGroup: '' });
    expect(optionGate(classes[0]!, {}, { parts: [] })).toMatchObject({ inPlay: true, offGroup: '' });
  });

  // Purpose: only a class or race naming a pick-many group of its own kind is gated by it; an option's or a part's group
  // is a heading only, and a stat block naming the group is not a member.
  it('gates only members of its own kind', () => {
    const gate = { parts: [], groups, picked: [] };
    expect(optionGate({ kind: 'option', data: { id: 'x', group: 'kin-classes' } }, {}, gate).inPlay).toBe(true);
    expect(optionGate({ kind: 'race', data: { id: 'x', group: 'kin-classes' } }, {}, gate).inPlay).toBe(true);
    expect(optionGate({ kind: 'option', data: { id: 'zine-casting', group: 'casting' } }, {}, gate).inPlay).toBe(true);
  });

  // Purpose: an entry the campaign's options switch off keeps naming its option as the reason, whatever its group.
  it('keeps the option as the reason when both switch a member off', () => {
    const gated = optionGate({ kind: 'class', data: { id: 'ash-kin', group: 'kin-classes', option: 'kin' } }, {}, { parts: [], groups });
    expect(gated).toMatchObject({ inPlay: false, offBy: 'kin', offGroup: 'kin-classes' });
  });
});

describe('a pick-one group', () => {
  const setting: RuleSource = {
    packId: 'fen-rules', name: 'Fen Rules, Advanced', shortName: 'Fen Rules', kind: 'setting',
    rules: readOptions([{ kind: 'option', packEntryId: 'fen-casting', name: 'Spell casting by memory', data: { ruleKey: 'spell-casting', choices: [{ id: 'memory' }] } }]),
    choices: {},
  };
  const pack = readOk(zine());
  const zineSource: RuleSource = { packId: 'zine-compendium', name: 'The zine', shortName: 'The zine', kind: 'homebrew', rules: readOptions(pack.entries), choices: {} };
  const pickOne = zineSource.rules.find((r) => r.id === 'zine-casting')!;

  // Purpose: a pick-one carrying the setting's `ruleKey` yields the setting's own option's name (and the setting's), so
  // the screen says the setting's name for its first choice, not "the setting's way" (C10).
  it("yields the setting's own option's name", () => {
    expect(settingWayOf(pickOne, 'zine-compendium', [zineSource, setting])).toEqual({
      packId: 'fen-rules', packName: 'Fen Rules, Advanced', shortName: 'Fen Rules', optionId: 'fen-casting', optionName: 'Spell casting by memory',
    });
  });

  // Purpose: with no setting rule of that key attached, or no `ruleKey` on the pick-one, there is no setting's name to give.
  it('gives nothing when no setting rule shares its key', () => {
    expect(settingWayOf(pickOne, 'zine-compendium', [zineSource])).toBeNull();
    expect(settingWayOf({ ...pickOne, ruleKey: '' }, 'zine-compendium', [zineSource, setting])).toBeNull();
  });
});

describe("an adventure part's own rules", () => {
  const pack = readOk(zine());
  const parts = pack.parts ?? [];

  // Purpose: an adventure part's own options are listed under it (sp-13).
  it('are listed under the part', () => {
    expect(adventureRules(parts, pack.entries)).toEqual([{ partId: 'drowned-chapel', options: ['chapel-damp'] }]);
  });

  // Purpose: once the part is allowed, its own rules start on, whatever the option's own default says (sp-4); while it
  // is not allowed they are not there at all (the part gate), so they get no start.
  it('start on once the part is allowed', () => {
    expect(startingChoices(parts, pack.entries, ['drowned-chapel'])).toEqual({ 'chapel-damp': 'on' });
    expect(startingChoices(parts, pack.entries, [])).toEqual({});
    expect(startingChoices(parts, pack.entries, undefined)).toEqual({ 'chapel-damp': 'on' });
  });
});

describe('the notes on groups', () => {
  const notesOf = (extra: Record<string, unknown>) => readOk(zine(extra)).warnings;

  // Purpose: a group deeper than two levels is noted, and read as a heading, so a GM never folds three times (sp-10).
  it('notes a group deeper than two', () => {
    const read = readOk(zine({
      groups: [
        { id: 'magic', name: 'Magic' },
        { id: 'casting', name: 'Casting', parentId: 'magic', mode: 'pickOne' },
        { id: 'kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'classes' },
        { id: 'bestiary', name: 'Bestiary' },
        { id: 'chanting', name: 'Chanting', parentId: 'casting' },
        { id: 'loop-a', name: 'Loop A', parentId: 'loop-b' },
        { id: 'loop-b', name: 'Loop B', parentId: 'loop-a' },
      ],
    }));
    expect(read.warnings).toContain('groups: "Chanting" sits under "Casting", which sits under another group: two levels at most. It is read as a heading.');
    expect(read.warnings).toContain('groups: "Loop A" sits under "Loop B", which sits under another group: two levels at most. It is read as a heading.');
    const tree = groupTree(read.groups ?? [], read.entries, read.parts);
    expect(tree.map((n) => n.id)).toContain('chanting');
  });

  // Purpose: a pick-one holding other than one option is noted, as it is one row with one switch (sp-10).
  it('notes a pick-one holding other than one option', () => {
    const notes = notesOf({
      options: [
        { id: 'zine-casting', name: 'Spell casting', group: 'casting', part: 'tiring-casting', choices: [{ id: 'setting' }, { id: 'tiring' }] },
        { id: 'zine-chanting', name: 'Chanting', group: 'casting', part: 'tiring-casting', choices: [{ id: 'setting' }, { id: 'loud' }] },
      ],
    });
    expect(notes).toContain('groups: "Casting" is pick one but holds 2 options; a pick-one holds exactly one option, the setting\'s own way its first choice.');
    const empty = notesOf({ options: [{ id: 'oil', name: 'Oil', part: 'tiring-casting', choices: [{ id: 'on' }] }] });
    expect(empty).toContain('groups: "Casting" is pick one but holds 0 options; a pick-one holds exactly one option, the setting\'s own way its first choice.');
  });

  // Purpose: an entry naming a pick-many group that is not of what it lists (a kindred in a list of classes, an item) is
  // noted, as it can never be allowed there (sp-11).
  it('notes a pick-many whose members are not of its `of`', () => {
    const notes = notesOf({
      races: [{ id: 'mire-folk', name: 'Mire-folk', part: 'tiring-casting', group: 'kin-classes' }],
      items: [{ id: 'reed-charm', name: 'Reed charm', part: 'tiring-casting', group: 'kin-classes' }],
    });
    expect(notes).toContain('races: "Mire-folk" names "New kin-classes", a pick-many of classes, so it is never offered there.');
    expect(notes).toContain('items: "Reed charm" names "New kin-classes", a pick-many of classes, so it is never offered there.');
  });

  // Purpose: a group the reader can't use is noted: no valid id, an id twice, an unknown mode, a pick-many not saying
  // what it lists, a parent the pack doesn't have.
  it('notes groups it cannot use', () => {
    const notes = notesOf({
      groups: [
        { id: 'magic', name: 'Magic' },
        { id: 'magic', name: 'Magic again' },
        { name: 'No id' },
        { id: 'casting', name: 'Casting', parentId: 'magic', mode: 'pickTwo' },
        { id: 'kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'spells' },
        { id: 'bestiary', name: 'Bestiary', parentId: 'no-such-group' },
      ],
    });
    expect(notes).toEqual(expect.arrayContaining([
      'groups: "magic" appears twice; the second was left out.',
      'groups: entry 3 has no valid id (lowercase letters, digits and dashes); left out.',
      'groups: "Casting" has mode "pickTwo"; the modes are pickOne and pickMany. It is read as a plain group.',
      'groups: "New kin-classes" is pick many but lists "spells"; it lists classes or races. It is read as a plain group.',
      'groups: "Bestiary" sits under "no-such-group", which isn\'t one of this pack\'s groups. It is read as a heading.',
    ]));
  });
});

// Spec setting-format A-D12, ticket #365: a class naming a pick-many group by its old id (the group's `replaces`, kept
// when the groups are read) joins the renamed group, resolved through `resolveReplaced` after the group's own lookup
// fails. Invented: the setting's "fen-kin" group is now "kin-03".
describe('a class naming a group by its old id', () => {
  const groups = readOk(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'fen-rules', name: 'Fen Rules', kind: 'setting' },
      groups: [{ id: 'kin-03', name: 'Kin-classes', mode: 'pickMany', of: 'classes', replaces: ['fen-kin'] }],
      classes: [{ id: 'heron-kin', name: 'Heron-kin', group: 'fen-kin' }, { id: 'eel-kin', name: 'Eel-kin', group: 'kin-03' }],
    }),
  );
  const classes = groups.entries.filter((e) => e.kind === 'class');

  // Purpose: the group keeps its old ids when the pack is read, so a reader can find it by one.
  it('keeps the group’s old ids', () => {
    expect(groups.groups).toEqual([{ id: 'kin-03', name: 'Kin-classes', mode: 'pickMany', of: 'classes', replaces: ['fen-kin'] }]);
  });

  // Purpose: a class naming the old id joins the renamed group: it is one of its members and the pick-many gate keeps it
  // out until the campaign allows it.
  it('joins the renamed group', () => {
    expect(groupMembers('kin-03', classes, groups.groups).map((e) => e.packEntryId)).toEqual(['heron-kin', 'eel-kin']);
    const heron = classes.find((e) => e.packEntryId === 'heron-kin')!;
    expect(optionGate(heron, {}, { parts: [], groups: groups.groups }).offGroup).toBe('kin-03');
    expect(optionGate(heron, {}, { parts: [], groups: groups.groups, picked: ['heron-kin'] }).inPlay).toBe(true);
  });

  // Purpose: a group named by an id another group still has is that group, never the renamed one.
  it('the group with the id itself wins', () => {
    const both = [...groups.groups!, { id: 'fen-kin', name: 'Old kin', mode: 'pickMany' as const, of: 'races' as const }];
    expect(groupMembers('kin-03', classes, both).map((e) => e.packEntryId)).toEqual(['eel-kin']);
  });
});
