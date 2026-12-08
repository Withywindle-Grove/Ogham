// npm run pack:check's note on minor spells known with no list to read from (pp-13, ticket #625;
// scripts/pack-minor-spells.mjs). Warnings only. Every name is invented: the Reed Zine gives the Fen rules' Lantern
// Warden reed charms.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { knownListNotes } from './pack-minor-spells.mjs';

const charms = { id: 'reed-charms', name: 'Reed charms', levels: [{ level: 0, spells: ['frog-chorus'] }] };
const fen = { format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' }, classes: [{ id: 'lantern-warden', name: 'Lantern Warden' }], spellLists: [charms] };
const zine = (known, more = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'reed-zine', name: 'The Reed Zine', kind: 'supplement', requires: ['fen-rules'] },
  options: [{ id: 'reed-charms', name: 'Reed charms', choices: [{ id: 'on' }, { id: 'off' }] }],
  patches: [{ id: 'reed-charms-for-wardens', byOption: 'reed-charms=on', match: { kind: 'class', ids: ['lantern-warden'] }, change: { spellcasting: { known } }, ...more }],
});
const byLevel = [{ level: 1, count: 2 }];

describe('minor spells with no list to read from (pp-13)', () => {
  // Purpose: a clean pack says nothing: a patch naming a list the stack has, and a class whose known reads its own list.
  it('says nothing on a clean pack', () => {
    expect(knownListNotes([fen, zine({ byLevel, listId: 'reed-charms' })], true)).toEqual([]);
    const witch = { classes: [{ id: 'reed-witch', spellcasting: { listId: 'reed-charms', known: { byLevel } } }], spellLists: [charms] };
    expect(knownListNotes([witch])).toEqual([]);
  });

  // Purpose: a patch's known with no known.listId, onto a class with no spellcasting.listId, is noted.
  it('notes a known with no list named anywhere', () => {
    expect(knownListNotes([fen, zine({ byLevel })], true)).toEqual([
      'patches #1: the known it adds to "lantern-warden" has no list to pick its minor spells from: give known.listId (or spellcasting.listId) (pp-13).',
    ]);
    const bare = { classes: [{ id: 'reed-cutter', spellcasting: { known: { byLevel } } }] };
    expect(knownListNotes([bare])).toEqual(['classes: "reed-cutter": spellcasting.known has no list to pick its minor spells from: give known.listId (or spellcasting.listId) (pp-13).']);
  });

  // Purpose: a list no pack has is noted when the packs are checked together; checked alone, a list (or a class) this
  // file lacks may be its base pack's, so nothing is said.
  it('notes a list no pack has, only when checked together', () => {
    expect(knownListNotes([fen, zine({ byLevel, listId: 'bog-songs' })], true)).toEqual(['patches #1: known picks from "bog-songs", a spell list that isn\'t in any of these packs (pp-13).']);
    expect(knownListNotes([zine({ byLevel, listId: 'reed-charms' })])).toEqual([]);
    expect(knownListNotes([zine({ byLevel })])).toEqual([]);
    expect(knownListNotes([zine({ byLevel })], true)).toEqual([
      'patches #1: the known it adds names no list, and the class "lantern-warden" isn\'t in any of these packs, so its spellcasting.listId can\'t be read (pp-13).',
    ]);
  });

  // Purpose: the note reaches a writer through npm run pack:check, checked together, once.
  it('prints the note when the packs are checked together', () => {
    const dir = mkdtempSync(join(tmpdir(), 'minor-spells-'));
    writeFileSync(join(dir, 'fen.pack.json'), JSON.stringify(fen));
    writeFileSync(join(dir, 'zine.pack.json'), JSON.stringify(zine({ byLevel, listId: 'bog-songs' })));
    let out;
    try {
      out = execFileSync(process.execPath, ['scripts/check-pack.mjs', join(dir, 'fen.pack.json'), join(dir, 'zine.pack.json')], { encoding: 'utf8' });
    } catch (error) {
      out = String(error.stdout);
    }
    expect(out.split('known picks from "bog-songs"').length - 1).toBe(1);
    expect(out).toContain('a spell list that isn\'t in any of these packs');
  });
});
