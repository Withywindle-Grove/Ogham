// npm run pack:check's notes on a part's startsOn and tags (spec setting-format, A-D1, A-D2, A-D17; rulings lb-12,
// lb-17, lb-27). Every name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const check = (pack) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-starts-on-'));
  try {
    const file = join(dir, 'pack.json');
    writeFileSync(file, JSON.stringify(pack));
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
    return { out: run.stdout, code: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

const pack = (kind, parts) => ({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { id: `fen-${kind}`, name: 'The fen', kind },
  parts,
  options: [{ id: 'fen-fog', name: 'Fen fog', part: 'fen-rules', choices: [{ id: 'on' }, { id: 'off' }] }],
  tables: [{ id: 'fen-sayings', name: 'Fen sayings', part: 'fen-lore' }],
});

describe('pack:check on startsOn and tags', () => {
  // Purpose: the checker notes startsOn on a part that is not a toolkit, and a tag off the list naming the listed word;
  // notes never change the exit code.
  it('notes startsOn on a rules part and an off tag, exit 0', () => {
    const { out, code } = check(pack('setting', [
      { id: 'fen-rules', name: 'Fen rules', kind: 'rules', startsOn: true },
      { id: 'fen-lore', name: 'Fen lore', kind: 'toolkit', startsOn: true, tags: ['Rumors'] },
    ]));
    expect(out).toContain('parts: "Fen rules" is a rules part, so startsOn means nothing there; only a toolkit part starts on.');
    expect(out).toContain('parts: "Fen lore": the tag "Rumors" isn\'t on the list; write "Rumours".');
    expect(out).not.toContain('"Fen lore" has startsOn, but this pack is not a setting');
    expect(code).toBe(0);
  });

  // Purpose: the checker notes startsOn in a pack that is not a setting, and the exit code stays 0.
  it('notes startsOn outside a setting pack, exit 0', () => {
    const { out, code } = check(pack('homebrew', [
      { id: 'fen-rules', name: 'Fen rules', kind: 'rules' },
      { id: 'fen-lore', name: 'Fen lore', kind: 'toolkit', startsOn: true },
    ]));
    expect(out).toContain('parts: "Fen lore" has startsOn, but this pack is not a setting; a supplement\'s parts start off.');
    expect(code).toBe(0);
  });
});
