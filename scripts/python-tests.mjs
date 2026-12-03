// Runs the Python pack tools' tests (npm run test:python, part of npm run check and so of CI's check job; gap 12,
// R99). The tools live in .claude/skills/pack-creation/scripts/ and their tests use the standard library only: a
// test that needs a package is a new dependency (hard rule 9). Windows uses the py launcher, elsewhere python3,
// always with -E (never -I: it hides the user's site-packages; root CLAUDE.md).
//
// Usage:
//   node scripts/python-tests.mjs           the skill folder's tests
//   node scripts/python-tests.mjs <folder>  another folder's tests (the runner's own tests use this)
// Exit code 0 when every test passes; otherwise not 0, also when Python is missing or the folder holds no tests.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';

export const TESTS_DIR = fileURLToPath(new URL('../.claude/skills/pack-creation/scripts/tests', import.meta.url));

/** The Python command for this platform: the py launcher on Windows, python3 elsewhere, with -E. */
export function pythonCommand(platform = process.platform) {
  return { command: platform === 'win32' ? 'py' : 'python3', args: ['-E'] };
}

function main(dir) {
  const tests = existsSync(dir) ? readdirSync(dir).filter((name) => /^test_.*\.py$/.test(name)) : [];
  if (tests.length === 0) {
    console.error(`No Python test files (test_*.py) in ${dir}.`);
    return 1;
  }
  const { command, args } = pythonCommand();
  const result = spawnSync(command, [...args, '-m', 'unittest', 'discover', '-s', dir], { stdio: 'inherit' });
  if (result.error) {
    console.error(`Couldn't start ${command} (${result.error.message}). The pack tools' tests need Python 3 installed.`);
    return 1;
  }
  return result.status ?? 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main(process.argv[2] ?? TESTS_DIR);
}
