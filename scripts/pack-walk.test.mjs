// The command of the pack walk (scripts/pack-walk.mjs, #2867). Invented packs only.
// Purpose:
//   1. The words typed are read: paths, `--options on`, `--help`, and a switch it does not know.
//   2. The whole command on a pack with a fault ends with 1, prints the fault by its place, and prints nothing of the pack.
//   3. A file that is no pack is refused by its number, without its name.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { walkArgs } from './pack-walk.mjs';
import { CHECKOUT } from './pack-paths.mjs';

// Colours on, as on GitHub: the runner then puts colour codes before each line that the command reads.
const walk = (...args) => spawnSync(process.execPath, [join(CHECKOUT, 'scripts/pack-walk.mjs'), ...args], { cwd: CHECKOUT, encoding: 'utf8', env: { ...process.env, CI: 'true', FORCE_COLOR: '1', INIT_CWD: CHECKOUT } });

describe('pack:walk', () => {
  it('reads what was typed', () => {
    expect(walkArgs(['a.json', '--options', 'on', 'b'])).toEqual({ paths: ['a.json', 'b'], optionsOn: true, help: false, wrong: null });
    expect(walkArgs([]).help).toBe(true);
    expect(walkArgs(['--help']).help).toBe(true);
    expect(walkArgs(['--fast', 'a']).wrong).toBe('--fast');
  });

  it('walks a pack and prints places and numbers only', { timeout: 120_000 }, () => {
    const file = 'scripts/fixtures/g07-format.fixture.json';
    const { status, stdout, stderr } = walk(file);
    expect(stdout).toContain('1 classes, 1 kindreds, 9 levels taken');
    // This pack has no fill hook, so its Hit Dice stand nowhere on the sheet.
    expect(stdout).toContain('class 1.1, kindred 1.1, levels 1 to 10: the Hit Dice');
    expect(status).toBe(1);
    const pack = JSON.parse(readFileSync(resolve(CHECKOUT, file), 'utf8'));
    for (const { id, name } of [pack.meta, ...pack.classes, ...pack.races, ...pack.rulesSets]) for (const text of [id, name].filter(Boolean)) expect(stdout + stderr).not.toContain(text);
  });

  it('refuses a file that is no pack by its number', () => {
    const folder = mkdtempSync(join(tmpdir(), 'pack-walk-'));
    try {
      const file = join(folder, 'salt-stair.pack.json');
      writeFileSync(file, '{');
      const { status, stdout, stderr } = walk(file);
      expect([status, stdout]).toEqual([2, '']);
      expect(stderr).toContain('cannot read file 1');
      expect(stderr).not.toContain('salt-stair');
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
