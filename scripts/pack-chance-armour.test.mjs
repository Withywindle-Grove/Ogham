// npm run pack:check on a skill's chance by level, armour.vs, armour.for and the printed sheet's coin fields (spec
// setting-format, A-D3, A-D4, A-D8, A-D9, A-D17; ruling lb-23, C-F2, C-F3, C-F5, C-F8). Every name is invented (hard
// rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { homelessFields } from './pack-sheet-fields.mjs';

const check = (pack) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-chance-armour-'));
  try {
    const file = join(dir, 'pack.json');
    writeFileSync(file, JSON.stringify(pack));
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
    return { out: run.stdout, code: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const pack = (extra) => ({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-kit', name: 'Fen kit', kind: 'homebrew' }, ...extra });

describe('pack:check on a chance by level and armour.vs', () => {
  // Purpose: a skill's byLevel row with no whole level is noted, and a well-formed chance by level is not; notes
  // never change the exit code.
  it('notes a byLevel row with no whole level, exit 0', () => {
    const reedSense = { byLevel: [{ level: 1, value: '1 in 6' }, { level: 'fourth', value: '2 in 6' }, { value: '3 in 6' }] };
    const { out, code } = check(pack({ rulesSets: [{ id: 'fen-rules', name: 'Fen rules', skills: [
      { id: 'reed-sense', name: 'Reed-sense', die: 'd6', fill: { classes: { 'lantern-warden': reedSense } } },
      { id: 'mud-wading', name: 'Mud-wading', die: 'd6', default: { byLevel: [{ level: 1, value: '1 in 6' }, { level: 5, value: '2 in 6' }] } },
    ] }] }));
    expect(out).toContain('rulesSets: "fen-rules": skill "Reed-sense" fill.classes "lantern-warden": byLevel rows 2 and 3 have no whole level, so they never count.');
    expect(out).not.toContain('"Mud-wading"');
    expect(code).toBe(0);
  });

  // Purpose: an armour.vs row with no "against" is noted; a whole one is not, and armour.for "mount" raises nothing.
  it('notes an armour.vs row with no against, and says nothing of armour.for, exit 0', () => {
    const { out, code } = check(pack({ items: [
      { id: 'reed-mail', name: 'Reed mail', slot: 'armour', armour: { base: 13, vs: [{ against: 'missiles', bonus: 2 }, { bonus: 1 }] } },
      { id: 'reed-barding', name: 'Reed barding', armour: { base: 13, for: 'mount' } },
    ] }));
    expect(out).toContain('items: "reed-mail": armour.vs row 2 has no against, so it says nothing of what it\'s worth more against.');
    expect(out).not.toContain('armour.vs isn\'t read');
    expect(out).not.toContain('reed-barding');
    expect(out).not.toContain('armour.for');
    expect(code).toBe(0);
  });
});

describe("the printed sheet's coin fields (A-D9)", () => {
  // Purpose: a printed sheet's coin field homed on the Pack tab is not listed as homeless.
  it('a coin field at home "pack" is not homeless', () => {
    const file = { sheetFields: [{ name: 'Copper bits', home: 'pack' }, { name: 'Silver reeds', home: 'pack' }] };
    expect(homelessFields(file, new Set()).homeless).toEqual([]);
  });
});
