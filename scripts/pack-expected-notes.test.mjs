// npm run pack:check prints the reader's notes grouped (spec supplement-import, ticket #320; I4): the real ones first,
// then one line with the count of expected ones, then those (src/modules/library/expectedNotes.ts). Every name is
// invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Runs the checker on one pack file in a fresh folder. */
const check = (pack) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-expected-'));
  try {
    writeFileSync(join(dir, 'fen.pack.json'), JSON.stringify(pack));
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', dir], { encoding: 'utf8' });
    return { out: run.stdout, code: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const REAL = `"fenGossip" isn't a part Tome knows; it was left out.`;
const supplement = (extra = {}) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: 'fen-supplement', name: 'Fen supplement' },
  classes: [{ id: 'lantern-warden', name: 'Lantern Warden', raceMaxLevels: { 'race-reedfolk': 9, 'race-stone-kin': 7 } }],
  options: [{ id: 'fen-method', name: 'Fen method', ruleKey: 'creation-method', choices: [{ id: 'reed-roll', races: 'required' }] }],
  ...extra,
});

describe('pack:check groups the expected notes', () => {
  // Purpose: with one real and three expected notes, "Good to know" lists the real one first, then "3 expected notes",
  // then the three; the exit code is unchanged.
  it('prints the real note first, then the count line, then the three expected notes', () => {
    const { out, code } = check(supplement({ fenGossip: [] }));
    const section = out.slice(out.indexOf('Good to know'));
    const lines = section.split('\n').slice(0, 6);
    expect(lines[0]).toBe('Good to know (4):');
    expect(lines[1]).toBe(`  - ${REAL}`);
    expect(lines[2]).toBe('  3 expected notes:');
    // The three, in the reader's order: the creation method's note is read before the classes' reach.
    expect(lines[3]).toMatch(/^ {4}- options: "fen-method", choice "reed-roll": says a race is required/);
    expect(lines[4]).toMatch(/^ {4}- classes: "lantern-warden": raceMaxLevels names "race-reedfolk"/);
    expect(lines[5]).toMatch(/^ {4}- classes: "lantern-warden": raceMaxLevels names "race-stone-kin"/);
    expect(code).toBe(0);
  });

  // Purpose: with no real note, the count line still says how many notes it holds and nothing is hidden.
  it('prints the count line alone when every note is expected', () => {
    const { out } = check(supplement());
    const lines = out.slice(out.indexOf('Good to know')).split('\n').slice(0, 2);
    expect(lines).toEqual(['Good to know (3):', '  3 expected notes:']);
  });
});
