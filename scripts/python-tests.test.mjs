// Tests for the Python tools' test runner (scripts/python-tests.mjs): the pack tools' tests run in the check, with the
// standard library only, on Windows and elsewhere.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { TESTS_DIR, pythonCommand } from './python-tests.mjs';

const script = fileURLToPath(new URL('./python-tests.mjs', import.meta.url));
const made = [];

afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A throwaway folder holding one unittest file with the given body. */
function testFolder(body) {
  const dir = mkdtempSync(join(tmpdir(), 'python-tests-'));
  made.push(dir);
  writeFileSync(join(dir, 'test_one.py'), `import unittest\n\nclass One(unittest.TestCase):\n${body}\n`);
  return dir;
}

const run = (dir) => spawnSync(process.execPath, [script, dir], { encoding: 'utf8' });

describe('the Python tools test runner', () => {
  // On Windows the runner uses the py launcher, elsewhere python3; always with -E, never -I (root CLAUDE.md).
  it('picks py -E on Windows and python3 -E elsewhere', () => {
    expect(pythonCommand('win32')).toEqual({ command: 'py', args: ['-E'] });
    expect(pythonCommand('linux')).toEqual({ command: 'python3', args: ['-E'] });
    expect(pythonCommand('darwin')).toEqual({ command: 'python3', args: ['-E'] });
  });

  // The runner points at the skill folder's tests, and that folder holds the tools' test files.
  it('runs the tests in the pack creation skill folder', () => {
    expect(TESTS_DIR.replace(/\\/g, '/')).toMatch(/\.claude\/skills\/pack-creation\/scripts\/tests$/);
    expect(existsSync(TESTS_DIR)).toBe(true);
    expect(readdirSync(TESTS_DIR).filter((name) => /^test_.*\.py$/.test(name)).length).toBeGreaterThan(0);
  });

  // A passing Python test lets the check go on; a failing one stops it.
  it('exits 0 when the tests pass and 1 when one fails', () => {
    expect(run(testFolder('    def test_ok(self):\n        self.assertEqual(1, 1)')).status).toBe(0);
    expect(run(testFolder('    def test_broken(self):\n        self.assertEqual(1, 2)')).status).not.toBe(0);
  });

  // A folder with no tests at all fails too, so a wrong path can't pass the check unseen.
  it('fails when the folder holds no tests', () => {
    const dir = mkdtempSync(join(tmpdir(), 'python-tests-'));
    made.push(dir);
    const result = run(dir);
    expect(result.status).not.toBe(0);
  });
});
