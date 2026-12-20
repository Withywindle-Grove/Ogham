// The pack checker on names longer than the library keeps (200 characters): it reads through the app's own reader, so a
// pack it passes imports. Invented content only (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const fen = (more) => ({ format: 'tabletop-pack', formatVersion: 2, meta: { id: 'fen-rules', name: 'Fen rules', kind: 'setting' }, items: [{ id: 'lamp', name: 'Lamp' }], ...more });

const check = (pack) => {
  const path = join(mkdtempSync(join(tmpdir(), 'pack-long-names-')), 'fen.json');
  writeFileSync(path, JSON.stringify(pack));
  return spawnSync(process.execPath, ['scripts/check-pack.mjs', path], { encoding: 'utf8' });
};

describe('the pack checker on long names', () => {
  // Purpose: an entry whose own name is longer than the library keeps fails the check, and the output names the entry,
  // so the pack is fixed before an import that would leave it out.
  it('fails an entry name over 200 characters and names the entry', () => {
    const run = check(fen({ items: [{ id: 'long-lamp', name: 'Lamp '.repeat(50).trim() }, { id: 'lamp', name: 'Lamp' }] }));
    expect(run.status).toBe(1);
    expect(run.stdout).toContain('items: "long-lamp" has a name 249 characters long');
  });

  // Purpose: a patch naming many ids, under an option of many choices, passes the check: its built name always fits, so
  // nothing is left out for it and the exit code is 0.
  it('passes a patch with many ids, since its built name fits', () => {
    const ids = Array.from({ length: 40 }, (_, i) => `bog-lurker-hide-${i + 1}`);
    const items = ids.map((id) => ({ id, name: `Bog lurker hide ${id.slice(16)}` }));
    const byOption = Array.from({ length: 30 }, (_, i) => `metals=reed-bone-${i + 1}`).join(',');
    const run = check(fen({ items, patches: [{ byOption, match: { kind: 'item', ids }, option: null }] }));
    expect(run.stdout).not.toContain('characters long');
    expect(run.status).toBe(0);
  });
});
