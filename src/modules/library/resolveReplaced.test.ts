// The app finds a renamed entry by its old id (spec setting-format A-D12, ticket #364; lb-24 C-I2; ⚑ A-1 ruled A: at
// read time, the stored pack untouched). One function beside the stack's order, `resolveReplaced`, answers "which entry
// is this kind and id now" from the campaign's entries with loop 7's `replacedBy` map; the import preview notes each
// reference of the imported pack it resolved this way (`replacedNotes`, walked with the one reference walk). Every
// pack here is invented.
import { describe, expect, it } from 'vitest';
import type { PackEntry, ReadPack } from './packFile.ts';
import { replacedNotes } from './replacedNotes.ts';
import { resolveReplaced } from './stack.ts';

const entry = (kind: PackEntry['kind'], id: string, name: string, data: Record<string, unknown> = {}): PackEntry => ({ kind, packEntryId: id, name, data: { id, name, ...data } });

/** The setting: its lantern was "lantern-of-the-drowned" and is now "lantern-07"; its song was "old-hush", now "song-04". */
const setting = [
  entry('item', 'lantern-07', 'Drowned lantern', { replaces: ['lantern-of-the-drowned'] }),
  entry('item', 'reed-rope', 'Reed rope'),
  entry('spell', 'song-04', 'Hush', { replaces: ['old-hush'] }),
];

describe('resolveReplaced', () => {
  // Purpose: a zine's kit line naming the setting's old item id finds the setting's new entry.
  it('finds the new entry by its old id', () => {
    expect(resolveReplaced(setting, 'item', 'lantern-of-the-drowned')?.packEntryId).toBe('lantern-07');
    expect(resolveReplaced(setting, 'spell', 'old-hush')?.name).toBe('Hush');
  });

  // Purpose: a lookup that finds the id itself never reaches the map: the entry with that id wins, even one another
  // entry claims as its old id.
  it('gives the entry with the id itself first', () => {
    expect(resolveReplaced(setting, 'item', 'reed-rope')?.packEntryId).toBe('reed-rope');
    expect(resolveReplaced(setting, 'item', 'lantern-07')?.packEntryId).toBe('lantern-07');
    const both = [...setting, entry('item', 'lantern-of-the-drowned', 'Old lantern')];
    expect(resolveReplaced(both, 'item', 'lantern-of-the-drowned')?.name).toBe('Old lantern');
  });

  // Purpose: an old id two entries claim resolves to neither (loop 7's refusal), as the checker refuses it.
  it('resolves an id two entries claim to neither', () => {
    const twice = [...setting, entry('item', 'lantern-09', 'Bog lantern', { replaces: ['lantern-of-the-drowned'] })];
    expect(resolveReplaced(twice, 'item', 'lantern-of-the-drowned')).toBeUndefined();
  });

  // Purpose: an old id belongs to its kind: a spell named by an item's old id is not matched, nor an unknown id.
  it('matches an old id of its own kind only', () => {
    expect(resolveReplaced(setting, 'spell', 'lantern-of-the-drowned')).toBeUndefined();
    expect(resolveReplaced(setting, 'item', 'old-hush')).toBeUndefined();
    expect(resolveReplaced(setting, 'item', 'marsh-candle')).toBeUndefined();
  });
});

/** The zine, built before the setting renamed its lantern: its kit, a trait list and a kindred name the old ids. */
const zine = (requires: string[] = ['fen-setting']): Pick<ReadPack, 'meta' | 'entries'> => ({
  meta: { name: 'Reed zine', version: '1', kind: 'adventure', formatVersion: 2, source: '', notes: '', extra: { id: 'reed-zine', requires } },
  entries: [
    entry('startingKit', 'reed-cutters-pack', "Reed-cutter's pack", { items: [{ itemId: 'lantern-of-the-drowned', qty: 1 }, { itemId: 'reed-rope', qty: 1 }] }),
    entry('traitList', 'reed-oaths', 'Reed oaths', { entries: [{ id: 'hush-oath', name: 'Hush oath', items: [{ itemId: 'marsh-candle' }], abilities: [{ name: 'Hush', spellId: 'old-hush' }] }] }),
    entry('item', 'marsh-candle', 'Marsh candle'),
  ],
});
const fen = { name: 'Fen Setting', refId: 'fen-setting', entries: setting };

describe('replacedNotes (the import preview)', () => {
  // Purpose: importing the zine with the setting it names in the library, the preview notes each reference it
  // resolved by an old id, once per reference, naming the setting and the new id.
  it('names each reference resolved by an old id', () => {
    expect(replacedNotes(zine(), [fen])).toEqual([
      `startingKits: "reed-cutters-pack", line 1 names "lantern-of-the-drowned", which Fen Setting now calls "lantern-07".`,
      `traitLists: "reed-oaths", "hush-oath", ability "Hush" names "old-hush", which Fen Setting now calls "song-04".`,
    ]);
  });

  // Purpose: importing the zine alone (no pack it names in the library) says nothing new.
  it('says nothing without the setting', () => {
    expect(replacedNotes(zine(), [])).toEqual([]);
  });

  // Purpose: the preview resolves against the packs the file names in requires and prefers only (T-2).
  it('reads only the packs the file names', () => {
    expect(replacedNotes(zine([]), [fen])).toEqual([]);
    const prefers = zine([]);
    prefers.meta = { ...prefers.meta, prefers: 'fen-setting' };
    expect(replacedNotes(prefers, [fen])).toHaveLength(2);
  });

  // Purpose: the zine's entries are left as the file held them (read at read time, never rewritten).
  it('leaves the entries untouched', () => {
    const pack = zine();
    const before = JSON.stringify(pack.entries);
    replacedNotes(pack, [fen]);
    expect(JSON.stringify(pack.entries)).toBe(before);
  });
});
