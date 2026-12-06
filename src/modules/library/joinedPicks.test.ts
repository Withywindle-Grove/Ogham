// The GM's pick list for the setting's group holds a supplement's members that join it (cl-2, ticket #606;
// docs/specs/creation-loop.md; CL-1 ruled B): listed after the setting's own with their source line, counted in the
// row's "1 of 3 allowed", each read and saved on its own pack (a supplement's off until allowed, an adventure's on).
// Pure: the joined entries, the pop-up's members, the row's count, and a change split by pack. Invented content only.
import { describe, expect, it } from 'vitest';
import { pickKey } from './campaignAllowed.ts';
import type { RuleSource } from './ruleGroups.ts';
import { settingChapters, type PickRow } from './settingChapters.ts';
import { joinedEntries, joinedId, picksBackByPack, picksByPack, type JoiningPack } from './joinedPicks.ts';
import { pickMembers } from './supplementList.ts';
import type { SupplementGroup } from './supplementGroups.ts';

const callings: SupplementGroup = { id: 'callings', name: 'Callings', mode: 'pickMany', of: 'classes' };
const cls = (id: string, name: string, more: Record<string, unknown> = {}) => ({ kind: 'class', packEntryId: id, data: { id, name, ...more } });

const fen: JoiningPack = {
  packId: 'pack-fen',
  refIds: ['fen-rules'],
  shortName: 'Fen Rules',
  kind: 'setting',
  choices: {},
  groups: [callings],
  entries: [cls('bog-mage', 'Bog mage', { group: 'callings', part: 'classes-part', source: 'p. 9' })],
};
const reed: JoiningPack = {
  packId: 'pack-reed',
  refIds: ['reed-zine'],
  shortName: 'Reed Zine',
  kind: 'setting',
  choices: {},
  requires: ['fen-rules'],
  entries: [cls('lantern-warden', 'Lantern warden', { group: 'callings', source: 'p. 4' }), cls('mist-caller', 'Mist caller', { group: 'nowhere' })],
};
const tide: JoiningPack = {
  packId: 'pack-tide',
  refIds: ['tide-barrow'],
  shortName: 'Tide Barrow',
  kind: 'adventure',
  choices: {},
  requires: ['fen-rules'],
  // Its own "callings" is read first: its member stays in its own group (ZS-S4).
  groups: [{ id: 'callings', name: 'Barrow callings' }],
  entries: [cls('tide-reader', 'Tide reader', { group: 'callings' })],
};
const moss: JoiningPack = { packId: 'pack-moss', refIds: ['moss-notes'], shortName: 'Moss Notes', kind: 'adventure', choices: {}, requires: ['fen-rules'], entries: [cls('moss-tender', 'Moss tender', { group: 'callings' })] };

/** The setting as the Rules tab's source, its pick list holding what joins it. */
const fenSource = (packs: readonly JoiningPack[]): RuleSource => ({
  packId: 'pack-fen',
  name: 'Fen Rules',
  shortName: 'Fen Rules',
  kind: 'setting',
  rules: [],
  choices: {},
  supplement: {
    parts: [{ id: 'classes-part', name: 'Classes', kind: 'rules' }],
    groups: [callings],
    entries: fen.entries,
    writtenFor: '',
    joined: joinedEntries(fen, packs),
  },
});

describe('the setting’s pick list with a supplement’s members (cl-2)', () => {
  // Purpose: the supplement's class naming the setting's group joins it, with "From Reed Zine, p. 4", off until allowed
  // (CL-1 B); the adventure's starts on; a class naming no group of the setting, or its own pack's group, does not join.
  it('lists who joins, each with its source line and its own pack’s state', () => {
    const members = pickMembers(callings, { ...fenSource([fen, reed, tide, moss]), supplement: fenSource([fen, reed, tide, moss]).supplement! });
    expect(members.map((m) => [m.name, m.source, m.allowed])).toEqual([
      ['Bog mage', 'p. 9', true],
      ['Lantern warden', 'From Reed Zine, p. 4', false],
      ['Moss tender', 'From Moss Notes', true],
    ]);
  });

  // Purpose: allowed on its own pack, the supplement's member reads as allowed in the setting's list.
  it('reads a joined member as its own pack allows it', () => {
    const allowedReed = { ...reed, choices: { [pickKey('lantern-warden')]: 'on' } };
    expect(joinedEntries(fen, [allowedReed]).map((e) => [e.packEntryId, e.allowed])).toEqual([['lantern-warden', true]]);
  });

  // Purpose: the row counts the joined members with the setting's own: "2 of 3 allowed" on set-up (cl-17).
  it('counts them on the list’s row', () => {
    const tree = settingChapters([fenSource([fen, reed, moss])], 'pack-fen', { setUp: true })!;
    const row = [...tree.loose, ...tree.chapters.flatMap((c) => c.rows)].find((r): r is PickRow => r.kind === 'pick')!;
    expect([row.allowed, row.members]).toEqual([2, 3]);
  });

  // Purpose: a visit's Undo puts each member back on its own pack, matched by pack and member, so a setting member and a
  // joined member with the same id each get their own state back (review finding 5 of the creation loop).
  it('puts a visit back by pack and member when two packs share a member id', () => {
    const members = [
      { id: 'wade', name: 'Wade', source: '', about: '', allowed: true },
      { id: joinedId('pack-reed', 'wade'), name: 'Wade', source: 'From Reed Zine', about: '', allowed: false, packId: 'pack-reed', memberId: 'wade' },
    ];
    // The visit turned the setting's Wade on and the Reed Zine's Wade off.
    expect(picksBackByPack(members, { added: ['wade'], removed: [joinedId('pack-reed', 'wade')] }, 'pack-fen')).toEqual([
      { packId: 'pack-fen', on: [], off: ['wade'] },
      { packId: 'pack-reed', on: ['wade'], off: [] },
    ]);
    // And the other way round.
    expect(picksBackByPack(members, { added: [joinedId('pack-reed', 'wade')], removed: ['wade'] }, 'pack-fen')).toEqual([
      { packId: 'pack-reed', on: [], off: ['wade'] },
      { packId: 'pack-fen', on: ['wade'], off: [] },
    ]);
  });

  // Purpose: Allow all in the setting's list is split by pack, each member under its own id, so one change saves each
  // pack's own link.
  it('splits a change by the pack each member is stored on', () => {
    const members = pickMembers(callings, { ...fenSource([fen, reed, moss]), supplement: fenSource([fen, reed, moss]).supplement! });
    expect(picksByPack(members, members.map((m) => m.id), 'pack-fen')).toEqual([
      { packId: 'pack-fen', memberIds: ['bog-mage'] },
      { packId: 'pack-reed', memberIds: ['lantern-warden'] },
      { packId: 'pack-moss', memberIds: ['moss-tender'] },
    ]);
  });
});
