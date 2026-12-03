// npm run pack:check on an adventure's timeline, premades, changelog and a source list of pages (07 §1, §10, §11, §12;
// spec adventure-format B3, ticket #374). Notes only: the exit code stays. Invented packs only.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { premadeRefNotes } from './pack-premades.mjs';
import { sourceCodeNotes, sourceListNotes } from './pack-built-shapes.mjs';

/** An invented setting the adventure's premades name. */
const setting = () => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'river-rules', name: 'River rules', kind: 'setting' },
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden' }],
  items: [{ id: 'rope-50ft', name: 'Rope, 50 ft' }],
});

/** An invented adventure with a timeline, two premades, a changelog and a stat block printed twice. */
const adventure = () => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'sunken-mill', name: 'The Sunken Mill', kind: 'adventure', code: 'sm', requires: [{ packId: 'river-rules' }], changelog: [{ version: '1.0', date: '2026-12-01', text: 'First release.' }] },
  statBlocks: [{ id: 'sm-bog-lurker', name: 'Bog lurker', hp: '3d8', source: ['p. 12', 'p. 40'] }],
  timeline: [{ id: 'sm-beat-day3', day: 3, gm: 'Day 3: the mill wheel stops.' }],
  premades: [
    { id: 'sm-pre-pell', name: 'Pell', classRef: 'river-rules:lantern-warden', level: 1, itemRefs: ['river-rules:rope-50ft'], use: 'replacement' },
    { id: 'sm-pre-hild', name: 'Hild', classRef: 'river-rules:lantern-warden', level: 2, use: 'retainer' },
  ],
});

const at = (pack, file) => ({ name: pack.meta.name, file: pack, id: pack.meta.id, entries: [], requires: [], path: file });

const checkStack = (...packs) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-premades-'));
  const files = packs.map((pack, i) => {
    const file = join(dir, `${i}-${pack.meta.id}.pack.json`);
    writeFileSync(file, JSON.stringify(pack));
    return file;
  });
  return execFileSync('node', ['scripts/check-pack.mjs', '--stack', ...files], { encoding: 'utf8' });
};

describe("a premade's references across a stack", () => {
  // Purpose: premades whose class and items are in a pack of the stack are said nothing about.
  it('says nothing when every reference resolves', () => {
    expect(premadeRefNotes([at(setting()), at(adventure())])).toEqual([]);
  });

  // Purpose: a premade's classRef or an itemRefs entry that resolves in no pack of the stack is noted, whether the pack
  // it names is missing or holds no such entry.
  it('notes a class or an item no pack of the stack holds', () => {
    const pack = adventure();
    pack.premades[0].itemRefs = ['river-rules:lantern-oil'];
    pack.premades[1].classRef = 'marsh-rules:reed-witch';
    expect(premadeRefNotes([at(setting()), at(pack)])).toEqual([
      'The Sunken Mill, premades: "sm-pre-pell": itemRefs "river-rules:lantern-oil" names "lantern-oil", which isn\'t an item of "river-rules".',
      'The Sunken Mill, premades: "sm-pre-hild": classRef "marsh-rules:reed-witch" names the pack "marsh-rules", which isn\'t in this stack.',
    ]);
  });

  // Purpose: pack:check --stack prints the premade notes under their own heading and the kept-in-the-pack notes, and
  // exits 0: they are notes.
  it('prints them in a stack run, with the exit code kept', () => {
    const pack = adventure();
    pack.premades[1].classRef = 'river-rules:reed-witch';
    const out = checkStack(setting(), pack);
    expect(out).toContain('Premades naming what no pack of the stack holds (1):');
    expect(out).toContain('classRef "river-rules:reed-witch" names "reed-witch", which isn\'t a class of "river-rules".');
    expect(out).toContain('timeline: 1 beat, kept in the pack; the app reads it later.');
    expect(out).toContain('premades: 2 premades, kept in the pack; the app reads it later.');
    expect(out).not.toContain("isn't a part");
  });
});

describe('a source as a list of pages', () => {
  // Purpose: a list of pages that are all words is said nothing about.
  it('says nothing about a list of words', () => {
    expect(sourceListNotes(adventure())).toEqual([]);
  });

  // Purpose: a list holding a number (or a blank) is noted with where it sits.
  it('notes a list holding a number', () => {
    const pack = adventure();
    pack.statBlocks[0].source = ['p. 12', 40];
    expect(sourceListNotes(pack)).toEqual(['statBlocks "sm-bog-lurker": source lists 40, which isn\'t words; write each page like "p. 12".']);
  });

  // Purpose: each page of a list is read for its book's code, as a source written as words is (07 meta.sourceTitles).
  it("reads each page's book code", () => {
    const pack = adventure();
    pack.statBlocks[0].source = ['xb p. 12', 'xb p. 40'];
    expect(sourceCodeNotes(pack)).toHaveLength(1);
    expect(sourceCodeNotes(pack)[0]).toContain('"xb" (2 sources');
  });
});
