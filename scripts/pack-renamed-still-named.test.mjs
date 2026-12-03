// pack:check --stack on an id renamed by an entry's `replaces` that another pack of the stack still names (ticket #343,
// spec supplement-import; spec A's review R8). The note sits with the stack's notes; the exit code stays. Invented names.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const setting = (statBlockIds) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen setting', kind: 'setting', id: 'fen-setting' },
  tables: [{ id: 'wandering-marsh', name: 'Wandering marsh', die: 'd6', rows: [{ min: 1, max: 6, result: 'Lurkers', statBlockIds }] }],
});
const zine = {
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Mire zine', kind: 'setting', id: 'mire-zine', requires: [{ packId: 'fen-setting' }] },
  statBlocks: [{ id: 'fen-lurker', name: 'Fen lurker', replaces: ['bog-lurker'] }],
};

const stack = (...files) => {
  const dir = mkdtempSync(join(tmpdir(), 'still-named-'));
  try {
    const paths = files.map((file, i) => {
      const path = join(dir, `${i + 1}.pack.json`);
      writeFileSync(path, JSON.stringify(file));
      return path;
    });
    return spawnSync(process.execPath, [join(import.meta.dirname, 'check-pack.mjs'), '--stack', ...paths], { encoding: 'utf8' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('pack:check --stack on a renamed id another pack still names', () => {
  // Purpose: a supplement renames "bog-lurker" to "fen-lurker" with replaces, and the setting's table still names
  // "bog-lurker": the stack's notes say so, and the exit code stays.
  it('notes the old id another pack still names', () => {
    const run = stack(setting(['bog-lurker']), zine);
    expect(run.stdout).toContain('Renamed ids another pack still names (1):');
    expect(run.stdout).toContain('Mire zine renames "bog-lurker" to "fen-lurker"; Fen setting still names "bog-lurker" in tables: "Wandering marsh".');
    expect(run.status).toBe(0);
  });

  // Purpose: no note when nothing else names the old id.
  it('says nothing when nothing else names it', () => {
    const run = stack(setting(['fen-lurker']), zine);
    expect(run.stdout).not.toContain('Renamed ids another pack still names');
    expect(run.status).toBe(0);
  });
});
