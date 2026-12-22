// The rules on characters by chapter (spec player-tab, PLT6; #1829). Every name is invented (hard rule 2).
import { describe, expect, it } from 'vitest';
import fixture from '../../../scripts/fixtures/character-rules.fixture.json?raw';
import { characterChapters, type MarkedPack } from './characterChapters.ts';
import { readPackJson } from './packFile.ts';
import { storedGroups, storedParts, withStoredLists } from './storedLists.ts';
import type { SupplementGroup } from './supplementGroups.ts';

const SETTING: SupplementGroup[] = [{ id: 'making', name: 'Making a marsher', replaces: ['birth'] }, { id: 'growing', name: 'Growing older' }];
const of = (groups: SupplementGroup[], ...pieces: [string, string | undefined, number?][]): MarkedPack<string> => ({
  groups,
  pieces: pieces.map(([piece, chapter, place]) => ({ piece, mark: { rulesFor: 'character', ...(chapter ? { chapter } : {}), ...(place ? { place } : {}) } })),
});
/** Each chapter as "name: the setting's | a supplement's". */
const drawn = (setting: MarkedPack<string>, ...others: MarkedPack<string>[]) => characterChapters(setting, others).map((c) => `${c.name}: ${c.packs.map((p) => `${p.pack}[${p.pieces.map((m) => m.piece).join(' ')}]`).join(' ')}`);

describe('the rules on characters by chapter', () => {
  // Purpose: the chapters follow the setting's groups and the pieces their place, whatever order the pack lists them in;
  // a piece with no place stands after those with one, and a chapter with no piece is not there.
  it('sets the chapters in the order of the groups, and the pieces by place', () => {
    expect(drawn(of(SETTING, ['age', 'growing', 1], ['loose', 'making'], ['looks', 'making', 12], ['scores', 'making', 2]))).toEqual(['Making a marsher: 0[scores looks loose]', 'Growing older: 0[age]']);
    expect(drawn(of(SETTING, ['age', 'growing', 1]))).toEqual(['Growing older: 0[age]']);
  });

  // Purpose: a supplement's piece stands in the setting's chapter after the setting's own, whether it names the chapter
  // by its id, by an id it had before, or by its name, and never mixes with the setting's by place.
  it("puts a supplement's pieces in the setting's chapter", () => {
    expect(drawn(of(SETTING, ['scores', 'making', 5]), of([], ['a', 'making', 3], ['b', 'birth', 2], ['c', 'making a MARSHER', 1]))).toEqual(['Making a marsher: 0[scores] 1[c b a]']);
  });

  // Purpose: a chapter the setting doesn't have stands last under its own name, once for all supplements that name it;
  // the id of a supplement's own group shows as that group's name.
  it("puts a chapter the setting doesn't have last, under its own name", () => {
    const own: SupplementGroup[] = [{ id: 'z-boats', name: 'Boats and crews' }];
    expect(drawn(of(SETTING, ['age', 'growing', 1]), of(own, ['crew', 'z-boats', 1], ['old', 'growing', 1]), of([], ['oars', 'boats and crews', 1]))).toEqual([
      'Growing older: 0[age] 1[old]',
      'Boats and crews: 1[crew] 2[oars]',
    ]);
  });

  // Purpose: a supplement's own group named as the setting's chapter is that chapter, though its id differs.
  it("joins a supplement's own group to the setting's chapter of the same name", () => {
    expect(drawn(of(SETTING), of([{ id: 'z-old', name: 'Growing older' }], ['late', 'z-old', 1]))).toEqual(['Growing older: 1[late]']);
  });

  // Purpose: a piece marked for something else, or with no chapter, stands in none.
  it('leaves out a piece with no chapter or another mark', () => {
    expect(characterChapters({ groups: SETTING, pieces: [{ piece: 'x', mark: { rulesFor: 'gear', chapter: 'making' } }, { piece: 'y', mark: { rulesFor: 'character' } }] })).toEqual([]);
  });
});

describe('the mark through the import', () => {
  // Purpose: the importer keeps the mark, the chapter and the place on groups and parts through the store and back, and
  // on a panel and its entry as written, with no note.
  it('keeps the chapter and the place of every kind of piece', () => {
    const read = readPackJson(fixture);
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toEqual([]);
    const stored = withStoredLists({}, { parts: read.pack.parts, groups: read.pack.groups });
    expect(storedGroups(stored)?.[2]).toEqual({ id: 'rm-names', name: 'Names', rulesFor: 'character', chapter: 'rm-making', place: 3 });
    expect(storedParts(stored)?.[0]).toMatchObject({ rulesFor: 'character', chapter: 'rm-making', place: 1 });
    const panel = (id: string) => read.pack.entries.find((e) => e.packEntryId === id)?.data;
    expect(panel('rm-years')).toMatchObject({ rulesFor: 'character', chapter: 'Growing older', place: 1 });
    expect(panel('rm-mixed')).toMatchObject({ entries: [{ rulesFor: 'character', chapter: 'rm-making', place: 2 }, {}] });
  });

  // Purpose: the import preview says when a marked group or part names no chapter or no place.
  it('says in the import what a marked group or part lacks', () => {
    const pack = JSON.parse(fixture) as { groups: object[]; parts: object[] };
    pack.groups[2] = { id: 'rm-names', name: 'Names', rulesFor: 'character', place: 3 };
    pack.parts[0] = { id: 'rm-scores', name: 'Scores', kind: 'rules', rulesFor: 'character', chapter: 'rm-making' };
    const read = readPackJson(JSON.stringify(pack));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings).toEqual([expect.stringContaining('parts: "Scores": is marked rulesFor "character" but has no place'), expect.stringContaining('groups: "Names": is marked rulesFor "character" but names no chapter')]);
  });

  // Purpose: a chapter or a place on a piece without the mark means nothing: neither kept nor noted, so an older pack
  // that has such words imports as before.
  it('reads no chapter or place without the mark', () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 3, meta: { id: 'old', name: 'Old', kind: 'setting' }, groups: [{ id: 'g', name: 'G', chapter: 'x', place: 'here' }], parts: [{ id: 'p', name: 'P', kind: 'rules', rulesFor: 'gear', chapter: 'x', place: 0 }], gmReference: [{ id: 'r', title: 'R', part: 'p', entries: [{ heading: 'One', text: 'Words.' }] }] }));
    if (!read.ok) throw new Error(read.message);
    expect(read.pack.warnings.join()).not.toMatch(/chapter|place/);
    expect(read.pack.groups).toEqual([{ id: 'g', name: 'G' }]);
    expect(read.pack.parts).toEqual([{ id: 'p', name: 'P', kind: 'rules', rulesFor: 'gear' }]);
  });
});
