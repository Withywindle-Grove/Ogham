// PLT6 of spec player-tab (#1829): the pack checker on the mark for rules on characters, run on the invented test pack
// scripts/fixtures/character-rules.fixture.json, which marks a group, a part, a panel and a panel's entry. Every name
// is invented.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { characterRuleNotes } from './pack-character-rules.mjs';

const FIXTURE = 'scripts/fixtures/character-rules.fixture.json';
const pack = () => JSON.parse(readFileSync(FIXTURE, 'utf8'));
const run = (file) => spawnSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });

describe('the checker on rules on characters', () => {
  // Purpose: a pack that marks each kind of piece right earns no note about the marks.
  it('says nothing of a pack written right', () => {
    const { stdout, status } = run(FIXTURE);
    expect(status).toBe(0);
    expect(stdout).not.toMatch(/rulesFor|rules on characters|in a chapter/);
  });

  // Purpose: the checker prints each fault the format names, on every kind of piece, and the exit code stays 0.
  it('names a piece with no chapter, one with no place and two at one place', () => {
    const wrong = pack();
    delete wrong.groups[2].chapter;
    wrong.parts[0].place = 2;
    delete wrong.gmReference[1].place;
    wrong.gmReference[2].entries[1] = { ...wrong.gmReference[2].entries[1], rulesFor: 'character', chapter: ' ', place: 1.5 };
    const dir = mkdtempSync(join(tmpdir(), 'pack-character-rules-'));
    try {
      const file = join(dir, 'pack.json');
      writeFileSync(file, JSON.stringify(wrong));
      const { stdout, status } = run(file);
      expect(status).toBe(0);
      for (const note of [
        'groups: "Names": is marked rulesFor "character" but names no chapter',
        'rules on characters: the part "Scores" and the entry "Left-handed marshers" of the panel "Odds and ends" have one place, 2, in the chapter "Making a marsher"; give each its own.',
        'gmReference: "rm-years": is marked rulesFor "character" but has no place',
        'gmReference: "rm-mixed", entry "Fog": is marked rulesFor "character" but names no chapter',
        'gmReference: "rm-mixed", entry "Fog": has place 1.5; a place in a chapter is a whole number from 1.',
      ])
        expect(stdout).toContain(note);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // Purpose: one chapter written once by its id and once by its name is one chapter; the same place in two chapters is
  // no fault; a panel on a rules set counts as one at the top level does.
  it('compares places within one chapter, however it is named', () => {
    const panel = (id, chapter) => ({ id, title: id, rulesFor: 'character', chapter, place: 1, entries: [{ heading: 'One', text: 'Words.' }] });
    const file = { groups: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }], rulesSets: [{ id: 'r', gmReference: [panel('x', 'a')] }], gmReference: [panel('y', 'b')] };
    expect(characterRuleNotes(file)).toEqual([]);
    file.gmReference.push(panel('z', 'ALPHA'));
    expect(characterRuleNotes(file)).toEqual(['rules on characters: the panel "x" and the panel "z" have one place, 1, in the chapter "Alpha"; give each its own.']);
  });

  // Purpose: a chapter a setting doesn't have is a slip the checker names; in a supplement it is allowed, so no note. A
  // pack with no kind is a setting, and one pack written as an object is a requirement too, as the import reads them.
  it("names a setting's chapter that isn't one of its groups, and no supplement's", () => {
    const file = (meta) => ({ meta, groups: [{ id: 'a', name: 'Alpha' }], gmReference: [{ id: 'x', title: 'Oars', rulesFor: 'character', chapter: 'alhpa', place: 1 }] });
    expect(characterRuleNotes(file({ kind: 'setting' }))).toEqual(['rules on characters: the chapter "alhpa" isn\'t one of this setting\'s groups, so it stands last; named by the panel "Oars".']);
    expect(characterRuleNotes(file({}))).toHaveLength(1);
    for (const meta of [{ kind: 'homebrew' }, { kind: 'setting', requires: ['fen'] }, { requires: { packId: 'fen' } }, { kind: 'setting', prefers: 'fen' }]) expect(characterRuleNotes(file(meta))).toEqual([]);
  });

  // Purpose: odd input never stops the checker.
  it('says nothing of a file with no such lists', () => {
    for (const odd of [null, [], {}, { groups: 'x', parts: [null], gmReference: [{ entries: 3 }] }]) expect(characterRuleNotes(odd)).toEqual([]);
  });
});
