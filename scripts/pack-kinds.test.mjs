// npm run pack:check's note on a stat block's kind off the list (spec setting-format, A-D7, A-D17; ⚑ A-3, ruled
// 2026-12-01). Every name is invented (hard rule 2).
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const check = (kinds) => {
  const dir = mkdtempSync(join(tmpdir(), 'pack-kinds-'));
  try {
    const file = join(dir, 'pack.json');
    writeFileSync(file, JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { id: 'fen-rules', name: 'The fen', kind: 'setting' },
      statBlocks: [{ id: 'drowned-piper', name: 'Drowned piper', fields: { HD: 2 }, kinds }],
    }));
    const run = spawnSync(process.execPath, ['scripts/check-pack.mjs', file], { encoding: 'utf8' });
    return { out: run.stdout, code: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('pack:check on a stat block\'s kinds', () => {
  // Purpose: a listed kind draws no note about kinds.
  it('says nothing about a listed kind', () => {
    const { out, code } = check(['undead']);
    expect(out).not.toContain('the kind');
    expect(code).toBe(0);
  });

  // Purpose: a word off the list ("ghostly", a fold) is noted through the reader's one function; notes never change
  // the exit code.
  it('notes a kind off the list, exit 0', () => {
    const { out, code } = check(['ghostly', 'glimmering']);
    expect(out).toContain('statBlocks: "Drowned piper": the kind "ghostly" is read as "undead"; write "undead".');
    expect(out).toContain('statBlocks: "Drowned piper": the kind "glimmering" isn\'t on the list of 22 in 07 ("statBlocks").');
    expect(code).toBe(0);
  });
});
