// Tests for the Claude Code hook that stops a shell write to a test file (scripts/guard-test-shell.mjs; retro of device
// copy two, finding 2). Purposes, in plain words:
//   1. Every way the retro found to change a test file by shell is blocked: sed -i, perl -i, a redirect, tee,
//      git checkout --, git restore, git rm.
//   2. Reading a test file, and the same verbs on other files, go through, and so does a whole-branch checkout.
//   3. A write chained after something harmless, or inside a `&&`, is still seen; a quoted ';' does not split.
//   4. `git rm` of a test file that tests only deleted code goes through (Scene loop retro, finding 5).
//   5. git's own options, plain rm, mv and cp, and other redirects do not get round the guard (review of PR 1295).
//   6. `git mv` of a test file to a new test file of the same group and ending goes through, off a fix branch; every
//      other move stays blocked, and so does any move git can't answer for (log words rest retro, finding 3).
//   7. `rm` of a test file that git does not track and that no commit of any branch holds goes through; a file git
//      tracks or once held, a folder, a wildcard, `-r`, a `cd`, or no answer from git stays blocked (the same finding).
//   8. With real git in a throwaway repository, the two new cases read git's answers as the fake ones say.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decide, MESSAGE, realWorld } from './guard-test-shell.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

/**
 * A made-up disk and git for the move and rm cases: `files` on disk, `tracked` in the index, `committed` in some
 * branch, `ignored` by git, all repo-relative under /w. A git answer given as null stands for git failing.
 */
function fakeWorld({ files = [], tracked = files, committed = tracked, ignored = [], branch = 'claude/x', git = true } = {}) {
  const top = resolve('/w');
  const rel = (path) => relative(top, resolve(top, path)).split('\\').join('/');
  const inside = (path) => !rel(path).startsWith('..');
  const answer = (list) => (path) => (git && inside(path) ? list.includes(rel(path)) : undefined);
  return {
    cwd: top,
    exists: (path) => files.includes(rel(path)),
    read: () => '',
    isFile: (path) => files.includes(rel(path)),
    top: (path) => (git && inside(path) ? top : undefined),
    repoPath: (path) => (git && inside(path) ? rel(path) : undefined),
    branch: () => (git ? branch : undefined),
    tracked: answer(tracked),
    committed: answer(committed),
    ignored: answer(ignored),
  };
}

const run = (command) => decide({ tool_name: 'Bash', tool_input: { command } });

describe('the test files by shell guard', () => {
  // Purpose 1.
  it.each([
    "sed -i 's/a/b/' src/app/hpBurstCopy.test.tsx",
    "sed -i.bak -e 's/a/b/' tests/layout/deviceCopy.spec.ts",
    "sed --in-place 's/a/b/' supabase/tests/m5-clock.test.ts",
    "perl -pi -e 's/a/b/' scripts/tip-green.test.mjs",
    'echo x >> tests/layout/deviceCopy.spec.ts',
    'cat patch.txt > src/app/BogPicker.test.tsx',
    'echo x >src/app/BogPicker.test.tsx',
    'printf x | tee supabase/tests/a.test.ts',
    'git checkout -- tests/layout/deviceCopy.spec.ts',
    'git checkout HEAD -- src/app/BogPicker.test.tsx',
    'git restore src/app/BogPicker.test.tsx',
    'git rm tests/layout/old.spec.ts',
    'git checkout -- tests/layout',
  ])('blocks %s', (command) => {
    expect(run(command)).toBe(MESSAGE);
  });

  // Purpose 2.
  it.each([
    'grep -n openTab tests/layout/deviceCopy.spec.ts',
    'cat src/app/BogPicker.test.tsx',
    'git diff --name-only a b -- tests/layout',
    'git checkout claude/project-thread-x',
    'git checkout -- src/app/BogPicker.tsx',
    "sed -i 's/a/b/' src/app/BogPicker.tsx",
    'echo x > notes.txt',
    'npx vitest run src/app/BogPicker.test.tsx > /dev/null 2>&1',
    'npx playwright test tests/layout/deviceCopy.spec.ts 2>&1 | tail -5',
    'scripts/check-slot.sh git commit -m "add tests/layout/deviceCopy.spec.ts"',
  ])('lets %s through', (command) => {
    expect(run(command)).toBeNull();
  });

  // Purpose 4 (Scene loop retro, finding 5): `git rm` of a test file that tests only deleted code goes through; one
  // that still tests live code, or whose source is still there, is blocked.
  it('lets git rm take a test file whose every test names a deleted source, and nothing else', () => {
    const files = {
      'src/app/TravelPopUp.test.tsx': "import { it } from 'vitest';\nimport { wayTapWords } from './TravelPopUp';\nit('names the way', () => wayTapWords('n'));\n",
      'src/app/Travel.test.tsx': "import { it } from 'vitest';\nimport { wayTapWords } from './TravelPopUp';\nimport { days } from './travel';\nit('a', () => wayTapWords('n'));\nit('b', () => days(1));\n",
    };
    const gone = (path) => /TravelPopUp(?:\.\w+)?$/.test(path) && !path.endsWith('.test.tsx');
    const world = { exists: (path) => path in files || (!gone(path) && /travel/.test(path)), read: (path) => files[path] };
    const rm = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, world);
    expect(rm('git rm src/app/TravelPopUp.test.tsx')).toBeNull();
    expect(rm('git rm src/app/TravelPopUp.tsx src/app/TravelPopUp.test.tsx')).toBeNull();
    expect(rm('git rm src/app/Travel.test.tsx')).toBe(MESSAGE);
    expect(rm('git rm src/app/TravelPopUp.test.tsx src/app/Travel.test.tsx')).toBe(MESSAGE);
    const stillThere = { exists: (path) => path in files || /travel/i.test(path), read: (path) => files[path] };
    expect(decide({ tool_name: 'Bash', tool_input: { command: 'git rm src/app/TravelPopUp.test.tsx' } }, stillThere)).toBe(MESSAGE);
    // Review of PR 1295, delta finding 2: a source that is only gone from disk (moved, not deleted in git) keeps its
    // test file, for rm and git rm alike.
    const moved = { ...world, deleted: () => false };
    for (const command of ['rm src/app/TravelPopUp.test.tsx', 'git rm src/app/TravelPopUp.test.tsx', 'git -C /w rm src/app/TravelPopUp.test.tsx']) {
      expect(decide({ tool_name: 'Bash', tool_input: { command } }, moved)).toBe(MESSAGE);
    }
    expect(decide({ tool_name: 'Bash', tool_input: { command: 'rm src/app/TravelPopUp.test.tsx' } }, world)).toBeNull();
  });

  // Purpose 3.
  it('sees a write after another command, and does not split inside quotes', () => {
    expect(run('npm ci && sed -i "s/a/b/" tests/layout/deviceCopy.spec.ts')).toBe(MESSAGE);
    expect(run('echo "a; b" | tee notes.txt')).toBeNull();
    expect(decide({ tool_input: {} })).toBeNull();
  });

  // Purpose 5 (review of PR 1295, finding 3): git's own options, a checkout from a commit without `--`, plain rm, mv
  // and cp, and the `>|` and `&>` redirects do not get round the guard; a quoted `>` is not a redirect.
  it.each([
    'git -C /home/user/Ogham checkout -- src/a.test.ts',
    'git -C /w restore tests/layout/x.spec.ts',
    'git -c core.pager=cat rm src/a.test.ts',
    'git checkout HEAD~1 src/a.test.ts',
    'git checkout origin/main tests/layout/x.spec.ts',
    'rm src/a.test.ts',
    'mv src/a.test.ts src/b.ts',
    'mv src/b.ts src/a.test.ts',
    'cp /tmp/old.ts src/a.test.ts',
    'echo x >| src/a.test.ts',
    'echo x &> src/a.test.ts',
  ])('blocks %s', (command) => {
    expect(run(command)).toBe(MESSAGE);
  });

  // Purpose 5, the other side.
  it.each([
    "grep '>' src/a.test.ts",
    'cp src/a.test.ts /tmp/a.ts',
    'git -C /w checkout main',
    'rm -f /tmp/out.txt',
  ])('lets %s through', (command) => {
    expect(run(command)).toBeNull();
  });

  // Purpose 6: a move beside its module, on a disk where src/log/a.test.ts is a committed test.
  const moveWorld = (options = {}) =>
    fakeWorld({ files: ['src/log/a.test.ts', 'src/log/b.test.ts', 'src/log/a.ts'], ignored: ['src/tmp/c.test.ts'], ...options });
  const moved = (command, world = moveWorld()) => decide({ tool_name: 'Bash', tool_input: { command } }, world);

  it.each([
    'git mv src/log/a.test.ts src/words/a.test.ts',
    'git mv ./src/log/a.test.ts src/log/kept.test.ts',
    'git -C /w mv src/log/a.test.ts src/words/a.test.ts',
    'npm run check:quick && git mv src/log/a.test.ts src/words/a.test.ts',
  ])('lets the test move %s through', (command) => {
    expect(moved(command)).toBeNull();
  });

  it.each([
    ['plain mv', 'mv src/log/a.test.ts src/words/a.test.ts'],
    ['-f', 'git mv -f src/log/a.test.ts src/words/a.test.ts'],
    ['-k', 'git mv -k src/log/a.test.ts src/words/a.test.ts'],
    ['a target that is not a test file', 'git mv src/log/a.test.ts src/log/a.ts'],
    ['a test file moved to a name its runner skips', 'git mv src/log/a.test.ts src/log/a.test.bak'],
    ['another ending', 'git mv src/log/a.test.ts src/log/a.test.tsx'],
    ['the ending in another case', 'git mv src/log/a.test.ts src/log/a.Test.ts'],
    ['another group', 'git mv src/log/a.test.ts tests/layout/a.test.ts'],
    ['into node_modules', 'git mv src/log/a.test.ts src/node_modules/a.test.ts'],
    ['an ignored target', 'git mv src/log/a.test.ts src/tmp/c.test.ts'],
    ['a target already there', 'git mv src/log/a.test.ts src/log/b.test.ts'],
    ['the layout folder', 'git mv tests/layout tests/old'],
    ['three names', 'git mv src/log/a.test.ts src/log/b.test.ts src/words'],
    ['a wildcard', 'git mv src/log/*.test.ts src/words/a.test.ts'],
    ['a variable', 'git mv $F src/words/a.test.ts'],
    ['a name Windows reads without its last dot', 'git mv src/log/a.test.ts src/words/a.test.ts.'],
    ['an untracked source', 'git mv src/log/new.test.ts src/words/new.test.ts'],
    ['a git option other than -C', 'git --git-dir=/o/.git mv src/log/a.test.ts src/words/a.test.ts'],
    ['a cd in the command', 'cd /other && git mv src/log/a.test.ts src/words/a.test.ts'],
    ['a later write in the chain', "git mv src/log/a.test.ts src/words/a.test.ts && sed -i 's/a/b/' src/words/a.test.ts"],
    ['a source outside the repo', 'git mv /elsewhere/src/a.test.ts src/words/a.test.ts'],
  ])('blocks a test move with %s', (_name, command) => {
    expect(moved(command)).toBe(MESSAGE);
  });

  it('blocks a test move on a fix branch, a detached HEAD, a target git tracks in another case, and when git fails', () => {
    const command = 'git mv src/log/a.test.ts src/words/a.test.ts';
    expect(moved(command, moveWorld({ branch: 'fix-1234-log' }))).toBe(MESSAGE);
    expect(moved(command, moveWorld({ branch: 'Fix-1234-log' }))).toBe(MESSAGE);
    expect(moved(command, moveWorld({ branch: 'HEAD' }))).toBe(MESSAGE);
    const caseTwin = moveWorld({ tracked: ['src/log/a.test.ts', 'src/words/a.test.ts'] });
    expect(moved(command, caseTwin)).toBe(MESSAGE);
    expect(moved(command, moveWorld({ git: false }))).toBe(MESSAGE);
  });

  // Purpose 7: a throwaway test file the thread made (src/log/tmp.test.ts) and a committed one (src/log/a.test.ts).
  const rmWorld = (options = {}) =>
    fakeWorld({
      files: ['src/log/a.test.ts', 'src/log/tmp.test.ts', 'src/log/tmp2.test.ts', 'src/log/old.test.ts'],
      tracked: ['src/log/a.test.ts'],
      committed: ['src/log/a.test.ts', 'src/log/old.test.ts'],
      ...options,
    });
  const removed = (command, world = rmWorld()) => decide({ tool_name: 'Bash', tool_input: { command } }, world);

  it.each([
    'rm src/log/tmp.test.ts',
    'rm -f src/log/tmp.test.ts src/log/tmp2.test.ts',
    'rm -- src/log/tmp.test.ts',
    'rm src/log/tmp.test.ts /tmp/notes.txt',
    'npx vitest run src/log/tmp.test.ts; rm src/log/tmp.test.ts',
  ])('lets %s through', (command) => {
    expect(removed(command)).toBeNull();
  });

  it.each([
    ['a tracked test', 'rm src/log/a.test.ts'],
    ['an untracked test some branch holds', 'rm src/log/old.test.ts'],
    ['one held test among free ones', 'rm src/log/tmp.test.ts src/log/old.test.ts'],
    ['a test file not on disk', 'rm src/log/gone.test.ts'],
    ['-r', 'rm -r src/log/tmp.test.ts'],
    ['-rf', 'rm -rf src/log/tmp.test.ts'],
    ['a folder', 'rm -f tests/layout'],
    ['a wildcard', 'rm src/log/tmp*.test.ts'],
    ['a variable', 'rm $T src/log/tmp.test.ts'],
    ['a name Windows reads without its last dot', 'rm src/log/a.test.ts.'],
    ['a cd in the command', 'cd ../other && rm src/log/tmp.test.ts'],
    ['git rm of a live test', 'git rm src/log/a.test.ts'],
  ])('blocks rm of %s', (_name, command) => {
    expect(removed(command)).toBe(MESSAGE);
  });

  it('blocks rm of a throwaway test when git gives no answer', () => {
    expect(removed('rm src/log/tmp.test.ts', rmWorld({ git: false }))).toBe(MESSAGE);
  });

  // Purpose 8: the same two cases against real git, in a throwaway repository (GIT_* variables left out).
  describe('with real git', () => {
    const dir = mkdtempSync(join(tmpdir(), 'guard-test-shell-'));
    const env = withoutGitVariables(process.env, { GIT_CONFIG_NOSYSTEM: '1', HOME: dir });
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, env, stdio: 'pipe' });
    mkdirSync(join(dir, 'src/log'), { recursive: true });
    writeFileSync(join(dir, 'src/log/a.test.ts'), "it('a', () => {});\n");
    writeFileSync(join(dir, 'src/log/old.test.ts'), "it('o', () => {});\n");
    writeFileSync(join(dir, '.gitignore'), 'src/tmp/\n');
    git('init', '-q', '-b', 'main');
    git('add', '.');
    git('commit', '-q', '-m', 'one');
    git('checkout', '-q', '-b', 'other');
    git('rm', '-q', '--cached', 'src/log/old.test.ts');
    git('commit', '-q', '-m', 'old leaves the index, stays on disk');
    writeFileSync(join(dir, 'src/log/tmp.test.ts'), "it('t', () => {});\n");
    afterAll(() => rmSync(dir, { recursive: true, force: true }));
    const real = (command) => decide({ tool_name: 'Bash', cwd: dir, tool_input: { command } }, realWorld(dir));

    it('lets rm take the never-held test and the move through, and blocks the held and ignored ones', () => {
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
      expect(real('rm src/log/old.test.ts')).toBe(MESSAGE);
      expect(real('rm src/log/a.test.ts')).toBe(MESSAGE);
      expect(real('rm src/log/A.test.ts')).toBe(MESSAGE);
      expect(real('git mv src/log/a.test.ts src/words/a.test.ts')).toBeNull();
      expect(real('git mv src/log/a.test.ts src/tmp/a.test.ts')).toBe(MESSAGE);
      git('checkout', '-q', '-b', 'fix-1-log');
      expect(real('git mv src/log/a.test.ts src/words/a.test.ts')).toBe(MESSAGE);
    });
  });
});
