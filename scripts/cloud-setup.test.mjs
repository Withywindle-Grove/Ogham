// Tests for .claude/cloud/setup.sh (retro of the takeover, 11 Dec 2026, finding 1). Purposes, as sentences:
// - Run in a clean home, the script writes settings.json and an executable guard wrapper, settings.json parses, and
//   it exits 0. The executable bit is checked off Windows only: NTFS keeps no such bit, so Node reports none there.
// - Git's attributes give the script text and eol=lf, so a new checkout is LF on every machine and bash on Windows
//   does not read a CR on each line.
// - The script file holds only printable ASCII, so a copy taken from it carries no non-breaking space.
// - A copy whose JSON holds non-breaking spaces (the 11 Dec fault) still writes a settings.json that parses.
// - A copy whose JSON is broken exits non-zero and says the guards are off, so the environment shows the failure.
// - A copy that leaves another byte outside printable ASCII in a written file exits non-zero.
// The odd characters are built with String.fromCharCode, so this file holds none an editor could swap.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';

const SCRIPT = path.resolve('.claude/cloud/setup.sh');
const original = readFileSync(SCRIPT, 'utf8');
const NBSP = String.fromCharCode(0xa0);
const E_ACUTE = String.fromCharCode(0xe9);
const made = [];

/** Runs a copy of the script (its text given) with HOME and the working folder in a fresh temporary folder. */
function runCopy(text) {
  const dir = mkdtempSync(path.join(tmpdir(), 'cloud-setup-'));
  made.push(dir);
  const file = path.join(dir, 'setup.sh');
  writeFileSync(file, text);
  const out = spawnSync('bash', [file], {
    cwd: dir,
    env: withoutGitVariables(process.env, { HOME: dir }),
    encoding: 'utf8',
  });
  return { dir, status: out.status, stdout: out.stdout, stderr: out.stderr };
}

afterEach(() => {
  while (made.length) rmSync(made.pop(), { recursive: true, force: true });
});

describe('.claude/cloud/setup.sh', () => {
  it('writes settings that parse and an executable guard wrapper, and exits 0', () => {
    const { dir, status, stdout } = runCopy(original);
    expect(status).toBe(0);
    expect(stdout).toMatch(/settings written and parsed/);
    const settings = JSON.parse(readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'));
    expect(settings.hooks.PreToolUse).toHaveLength(7);
    expect(settings.permissions.deny).toContain('Bash(rm -rf*)');
    execFileSync('bash', ['-n', path.join(dir, '.claude/ogham-guard.sh')]);
    if (process.platform !== 'win32') {
      expect(statSync(path.join(dir, '.claude/ogham-guard.sh')).mode & 0o111).not.toBe(0);
    }
  });

  it("gets text and eol=lf from git's attributes, so a new checkout is LF", () => {
    const attr = execFileSync('git', ['check-attr', 'text', 'eol', '--', '.claude/cloud/setup.sh'], {
      env: withoutGitVariables(process.env),
      encoding: 'utf8',
    });
    expect(attr).toContain('.claude/cloud/setup.sh: text: set');
    expect(attr).toContain('.claude/cloud/setup.sh: eol: lf');
  });

  it('holds only printable ASCII', () => {
    const bad = [...original].filter((c) => c !== '\n' && c !== '\t' && (c < ' ' || c > '~'));
    expect(bad).toEqual([]);
  });

  it('turns non-breaking spaces in the written JSON into spaces, so the settings still parse', () => {
    const withNbsp = original.replace('{\n  "permissions"', `{\n${NBSP}${NBSP}"permissions"`);
    expect(withNbsp).not.toBe(original);
    const { dir, status } = runCopy(withNbsp);
    expect(status).toBe(0);
    expect(() => JSON.parse(readFileSync(path.join(dir, '.claude/settings.json'), 'utf8'))).not.toThrow();
  });

  it('exits non-zero and says the guards are off when the written JSON is broken', () => {
    const broken = original.replace('"Bash(rm -rf*)",', '"Bash(rm -rf*)"');
    expect(broken).not.toBe(original);
    const { status, stderr } = runCopy(broken);
    expect(status).not.toBe(0);
    expect(stderr).toMatch(/not valid JSON; the guards are off/);
  });

  it('exits non-zero when a byte outside printable ASCII is left in the written files', () => {
    const odd = original.replace('"Bash(rm -rf*)",', `"Bash(rm -rf*)", "Bash(caf${E_ACUTE}*)",`);
    expect(odd).not.toBe(original);
    const { status, stderr } = runCopy(odd);
    expect(status).not.toBe(0);
    expect(stderr).toMatch(/outside printable ASCII/);
  });
});
