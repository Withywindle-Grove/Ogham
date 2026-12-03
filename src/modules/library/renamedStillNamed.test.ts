// An id renamed by `replaces` that another pack still names (ticket #343, spec supplement-import; spec A's review R8).
// Invented packs only.
import { describe, expect, it } from 'vitest';
import type { PackEntry } from './packFile.ts';
import { renamedStillNamed, stillNamedLine, stillNamedLines, type NamingPack } from './renamedStillNamed.ts';

const entry = (kind: PackEntry['kind'], data: Record<string, unknown>): PackEntry => ({ kind, packEntryId: String(data.id), name: String(data.name), data });
const zine: NamingPack = { name: 'Mire zine', entries: [entry('statBlock', { id: 'fen-lurker', name: 'Fen lurker', replaces: ['bog-lurker'] })] };
const wandering = (row: Record<string, unknown>) => entry('table', { id: 'wandering-marsh', name: 'Wandering marsh', rows: [{ min: 1, max: 1, result: 'Lurkers', ...row }] });
const setting = (row: Record<string, unknown>): NamingPack => ({ name: 'Fen setting', entries: [wandering(row)] });

describe('an id renamed by replaces that another pack still names', () => {
  // Purpose: a supplement renames "bog-lurker" to "fen-lurker" and another pack's table still names "bog-lurker": noted,
  // with both packs, both ids and the table.
  it('notes a table in another pack naming the old id', () => {
    const notes = renamedStillNamed([setting({ statBlockIds: ['bog-lurker'] }), zine]);
    expect(notes.map(stillNamedLine)).toEqual(['Mire zine renames "bog-lurker" to "fen-lurker"; Fen setting still names "bog-lurker" in tables: "Wandering marsh".']);
  });

  // Purpose: nothing is noted when no other pack names the old id, or names only the new one.
  it('says nothing when nothing else names the old id', () => {
    expect(renamedStillNamed([setting({ statBlockIds: ['eel-mother'] }), zine])).toEqual([]);
    expect(renamedStillNamed([setting({ statBlockIds: ['fen-lurker'] }), zine])).toEqual([]);
  });

  // Purpose: a pack's reference to the old id (`mire-zine:bog-lurker`) is a name of it too.
  it('notes a reference by pack and id', () => {
    expect(renamedStillNamed([setting({ statBlockIds: [{ statBlockRef: 'mire-zine:bog-lurker', count: 1 }] }), zine])).toHaveLength(1);
  });

  // Purpose: the old id inside a longer sentence, or as part of another id, is not a name of it.
  it('passes over the old id inside other words', () => {
    expect(renamedStillNamed([setting({ result: 'A bog-lurker rises', statBlockIds: ['bog-lurker-young'] }), zine])).toEqual([]);
  });

  // Purpose: no note while another pack still has its own entry of that kind with the old id (the name still finds it).
  it('says nothing while another pack still has the old id', () => {
    const own: NamingPack = { name: 'Fen setting', entries: [wandering({ statBlockIds: ['bog-lurker'] }), entry('statBlock', { id: 'bog-lurker', name: 'Bog lurker' })] };
    expect(renamedStillNamed([own, zine])).toEqual([]);
  });

  // Purpose: another pack's entry that itself replaces the same old id is not a name of it.
  it("doesn't count another entry's replaces or id", () => {
    const other: NamingPack = { name: 'Fen setting', entries: [entry('statBlock', { id: 'marsh-lurker', name: 'Marsh lurker', replaces: ['bog-lurker'] })] };
    expect(renamedStillNamed([other, zine]).filter((n) => n.renamedIn === 'Mire zine')).toEqual([]);
  });

  // Purpose: a rename the checker refuses (an old id two entries claim) moves nothing, so it is never noted.
  it('says nothing for a refused rename', () => {
    const refused: NamingPack = { name: 'Mire zine', entries: [...zine.entries, entry('statBlock', { id: 'mud-lurker', name: 'Mud lurker', replaces: ['bog-lurker'] })] };
    expect(renamedStillNamed([setting({ statBlockIds: ['bog-lurker'] }), refused])).toEqual([]);
  });

  // Purpose: many naming entries are listed as the first three and a count.
  it('shortens a long list of places', () => {
    const many: NamingPack = { name: 'Fen setting', entries: ['One', 'Two', 'Three', 'Four', 'Five'].map((n) => entry('table', { id: n.toLowerCase(), name: n, rows: [{ statBlockIds: ['bog-lurker'] }] })) };
    expect(renamedStillNamed([many, zine]).map(stillNamedLine)).toEqual(['Mire zine renames "bog-lurker" to "fen-lurker"; Fen setting still names "bog-lurker" in tables: "One", tables: "Two", tables: "Three" and 2 more.']);
  });

  // Purpose: the preview notes the pack being imported either way (its own rename another names; another's rename it
  // names), and leaves out what concerns only the other packs.
  it("keeps the preview's notes to the pack being imported", () => {
    const named = setting({ statBlockIds: ['bog-lurker'] });
    expect(stillNamedLines(zine, [named])).toHaveLength(1);
    expect(stillNamedLines(named, [zine])).toHaveLength(1);
    const bystander: NamingPack = { name: 'Heath rules', entries: [] };
    expect(stillNamedLines(bystander, [zine, named])).toEqual([]);
  });
});
