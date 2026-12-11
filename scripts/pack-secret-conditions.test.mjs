// Tests that the pack checker reads a condition's secret parts as 07 says (KG-1, #964; kpg-2, P-1 in
// design/rulings/keep-pack-gaps-a-2026-12-10.md): a condition's `gmOnly` lists any of `name`, `notes`, `duration` and
// `levels`; a secret name needs `appearsAs`, the name players see. Invented packs only (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readPackJson } from '../src/modules/library/packFile.ts';

/** An invented supplement with one condition, written as given. */
const withCondition = (condition) => ({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { id: 'fen-curses', name: 'Fen curses', kind: 'supplement' },
  conditions: [condition],
});

/** The spec's invented secret condition: the name, the effect and the length are the GM's. */
const fenLure = {
  id: 'fen-lure',
  name: 'Fen lure',
  appearsAs: 'Restless',
  notes: 'Must follow the marsh lights at night',
  duration: { value: 3, unit: 'day' },
  gmOnly: ['name', 'notes', 'duration'],
};

/** Runs npm run pack:check on a pack, as the command does; returns what it printed and its exit code. */
const check = (file) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-secret-conditions-'));
  const path = join(dir, 'fen-curses.pack.json');
  writeFileSync(path, JSON.stringify(file));
  const out = spawnSync('node', ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { out: out.stdout, code: out.status };
};

/** The lines the checker printed that speak of the condition's gmOnly or appearsAs. */
const secretLines = (out) => out.split('\n').filter((line) => /gmOnly|appearsAs|hides "/.test(line));

describe('a condition with secret parts (KG-1)', () => {
  // Purpose: the spec's own example, a secret name with the name players see, a secret effect and a secret length, is
  // read with nothing to say about it, and the check passes.
  it('says nothing about a well-formed secret condition', () => {
    const { out, code } = check(withCondition(fenLure));
    expect(secretLines(out)).toEqual([]);
    expect(code).toBe(0);
  });

  // Purpose: a condition with no gmOnly at all (every condition before this loop) gets none of the new warnings.
  it('says nothing about a condition with no gmOnly', () => {
    const { out } = check(withCondition({ id: 'fen-sting', name: 'Fen sting', notes: 'Slow for a turn' }));
    expect(secretLines(out)).toEqual([]);
  });

  // Purpose: a secret name with no appearsAs would leave the status with no word players can read, so the checker warns
  // and says what to add; the exit code stays (a warning never fails the check).
  it('warns when a secret name has no appearsAs', () => {
    const { appearsAs: _dropped, ...noFace } = fenLure;
    const { out, code } = check(withCondition(noFace));
    expect(secretLines(out)).toEqual([
      '  - conditions: "Fen lure" keeps its name secret but has no appearsAs, so players see no name for it. Add the name players see, like "appearsAs": "Restless".',
    ]);
    expect(code).toBe(0);
  });

  // Purpose: an appearsAs that is blank or not words counts as none, so the same warning shows.
  it('reads a blank appearsAs as none', () => {
    const { out } = check(withCondition({ ...fenLure, appearsAs: '  ' }));
    expect(out).toContain('"Fen lure" keeps its name secret but has no appearsAs');
  });

  // Purpose: a gmOnly naming a part the condition does not have (a typo, or levels on a condition with none) hides
  // nothing, so the checker warns rather than let the author think a secret is kept.
  it('warns when gmOnly names a part the condition does not have', () => {
    const { out } = check(withCondition({ ...fenLure, gmOnly: ['name', 'levels'] }));
    expect(secretLines(out)).toEqual([
      '  - conditions: "Fen lure" hides "levels", but it has no levels, so nothing is hidden. Take "levels" out of gmOnly.',
    ]);
  });

  // Purpose: a misspelt part is not a part at all; the warning names the four a condition can keep secret.
  it('warns when gmOnly names something that is not a condition part', () => {
    const { out } = check(withCondition({ ...fenLure, gmOnly: ['name', 'note'] }));
    expect(secretLines(out)).toEqual([
      '  - conditions: "Fen lure" hides "note", but only its name, notes, duration or levels can be secret. Take "note" out of gmOnly.',
    ]);
  });

  // Purpose: the ring's look (icon, tone), stacks and family are never secret (kpg-5), so naming one in gmOnly is warned
  // even though the condition has it.
  it('warns when gmOnly names a part that is never secret', () => {
    const { out } = check(withCondition({ ...fenLure, icon: 'spiral', gmOnly: ['name', 'icon'] }));
    expect(secretLines(out)).toEqual([
      '  - conditions: "Fen lure" hides "icon", but only its name, notes, duration or levels can be secret. Take "icon" out of gmOnly.',
    ]);
  });

  // Purpose: a gmOnly that is not a list hides nothing, so the checker warns and shows the list's shape.
  it('warns when gmOnly is not a list', () => {
    const { out } = check(withCondition({ ...fenLure, gmOnly: 'name' }));
    expect(secretLines(out)).toEqual([
      '  - conditions: "Fen lure" has gmOnly that isn\'t a list, so nothing is hidden. Write it like ["name", "notes"].',
    ]);
  });

  // Purpose: the importer keeps the condition as written (P-1): its gmOnly and appearsAs reach the stored entry unchanged.
  it('keeps the condition as written on import', () => {
    const read = readPackJson(JSON.stringify(withCondition(fenLure)));
    expect(read.ok).toBe(true);
    const entry = read.pack.entries.find((e) => e.kind === 'condition');
    expect(entry.data).toEqual(fenLure);
  });
});
