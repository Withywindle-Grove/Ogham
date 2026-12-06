// npm run pack:check's notes on a class ability's cap (pp-17, ticket #631; scripts/pack-ability-caps.mjs). Warnings
// only. Every name is invented: the Fen rules' Lantern Warden and its Lantern wards.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { abilityCapNotes } from './pack-ability-caps.mjs';

const conditions = [{ id: 'mist-ward', name: 'Mist ward', note: 'Hidden in the mist.' }, { id: 'lamp-ward', name: 'Lamp ward', note: '+1 to saves.' }];
const warden = (cap) => ({ id: 'lantern-warden', name: 'Lantern Warden', abilities: [{ name: 'Lamp sense', note: 'Sees by lamplight.' }, { name: 'Lantern wards', note: 'Two at once.', cap }] });
const fen = (cap, more = {}) => ({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' }, classes: [warden(cap)], conditions, ...more });
const AT = 'classes: "lantern-warden": abilities[1] "Lantern wards": cap';

describe("a class ability's cap (pp-17)", () => {
  // Purpose: a clean cap (count, or byLevel rows) naming conditions the pack has says nothing.
  it('says nothing on a clean pack', () => {
    expect(abilityCapNotes([fen({ count: 2, conditions: ['mist-ward', 'lamp-ward'] })])).toEqual([]);
    expect(abilityCapNotes([fen({ byLevel: [{ level: 1, count: 2 }, { level: 5, count: 3 }], conditions: ['mist-ward'] })])).toEqual([]);
  });

  // Purpose: a cap with neither count nor byLevel, a count below 1 (or not whole, in count or a row), one naming no
  // condition, and one that isn't an object are each noted.
  it('notes a cap it cannot count', () => {
    expect(abilityCapNotes([fen({ conditions: ['mist-ward'] })])).toEqual([`${AT} has neither count nor byLevel, so it caps nothing (pp-17).`]);
    expect(abilityCapNotes([fen({ count: 0, conditions: ['mist-ward'] })])).toEqual([`${AT}.count should be a whole number of 1 or more (pp-17).`]);
    expect(abilityCapNotes([fen({ byLevel: [{ level: 1, count: 2 }, { level: 5, count: 1.5 }], conditions: ['mist-ward'] })])).toEqual([`${AT}.byLevel[1].count should be a whole number of 1 or more (pp-17).`]);
    expect(abilityCapNotes([fen({ count: 2 })])).toEqual([`${AT} names no condition (conditions: [condition ids]), so it counts nothing (pp-17).`]);
    expect(abilityCapNotes([fen(2)])).toEqual([`${AT} should be { count | byLevel: [{ level, count }], conditions: [condition ids] } (pp-17).`]);
  });

  // Purpose: a condition no checked pack has is noted: alone, for a file with conditions of its own; checked together,
  // across every file; an overlay with no conditions of its own is not noted alone (its base may have them).
  it('notes a condition no checked pack has', () => {
    expect(abilityCapNotes([fen({ count: 2, conditions: ['mist-ward', 'reed-ward'] })])).toEqual([`${AT} names the condition "reed-ward", which isn't in this pack (pp-17).`]);
    const overlay = { format: 'tabletop-pack', formatVersion: 2, meta: { id: 'reed-zine', name: 'The Reed Zine', kind: 'supplement', requires: ['fen-rules'] }, classes: [warden({ count: 2, conditions: ['mist-ward', 'reed-ward'] })] };
    expect(abilityCapNotes([overlay])).toEqual([]);
    const base = { format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' }, conditions };
    expect(abilityCapNotes([base, overlay], true)).toEqual([`${AT} names the condition "reed-ward", which isn't in any of these packs (pp-17).`]);
  });

  // Purpose: npm run pack:check prints the note among the Format notes and still passes (a note never fails a pack).
  it('reaches pack:check as a note, never an error', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pack-caps-'));
    const path = join(dir, 'fen.json');
    writeFileSync(path, JSON.stringify(fen({ count: 0, conditions: ['mist-ward'] })));
    const out = execFileSync(process.execPath, ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
    expect(out).toContain(`${AT}.count should be a whole number of 1 or more (pp-17).`);
  });
});
