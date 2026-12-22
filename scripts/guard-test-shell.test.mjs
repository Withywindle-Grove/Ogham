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
//      tracks or once held, a folder, a wildcard, `-r`, a `cd`, or no answer from git stays blocked (the same finding);
//      so does any `rm` of one while a test file the last commit holds is deleted and not exactly renamed, staged or
//      not: a move whose staging was dropped, in whole or for the new name only (reviews 2 to 4 of PR 1572).
//   8. With real git in a throwaway repository, the two new cases read git's answers as the fake ones say, a name in
//      another case counts as the same name, and a linked file or folder is not let through.
//   9. The two cases go through only as the whole command on one line, with plain paths that resolve to themselves:
//      each command shape the review of PR 1572 found (findings 1-5) is blocked.
//  10. A script run by node, python or the like, inline or from an untracked file, whose code writes files and names a
//      test file, is blocked; one that only reads, writes other files, or is tracked by the repository goes through
//      (retro of the Notices loop, finding 5).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decide, MESSAGE, realWorld } from './guard-test-shell.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

/**
 * A made-up disk and git for the move and rm cases: `files` on disk, `tracked` in the index, `committed` in some
 * branch, `ignored` by git, all repo-relative under /w. `links` maps a linked path to where it leads; `configs` is the
 * runners' config text. `git: false` stands for git failing.
 */
function fakeWorld({ files = [], tracked = files, committed = tracked, ignored = [], branch = 'claude/x', git = true, links = {}, configs = '', missing = [] } = {}) {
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
    canonical: (path) => {
      const at = rel(path);
      const link = Object.keys(links).find((from) => at === from || at.startsWith(`${from}/`));
      return link ? resolve(top, links[link] + at.slice(link.length)) : resolve(path);
    },
    runnerConfigs: () => (git ? configs : undefined),
    missing: () => (git ? missing : undefined),
    repoPath: (path) => (git && inside(path) ? rel(path) : undefined),
    branch: () => (git ? branch : undefined),
    tracked: answer(tracked),
    committed: answer(committed),
    ignored: answer(ignored),
  };
}

// Review of PR 1572, nit 9: the older cases ask a made-up, empty world, not the real disk and git.
const run = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, fakeWorld());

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

  // Purpose 10 (retro of the Notices loop, finding 5).
  describe('a script run by an interpreter', () => {
    const files = {
      '/w/fix.mjs': "import { readFileSync, writeFileSync } from 'node:fs';\nconst f = 'src/app/smoke.test.tsx';\nwriteFileSync(f, readFileSync(f, 'utf8').replace('a', 'b'));\n",
      '/w/edit.py': "import sys\nfor p in sys.argv[1:]:\n    open(p, 'w').write('x')\n",
      '/w/specs.py': "import glob\nfor p in glob.glob('tests/layout/*.ts'):\n    print(open(p).read())\n",
      '/w/scripts/tool.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('tests/layout/x.spec.ts', '');\n",
      '/w/docs.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('docs/notes.md', 'x');\n",
    };
    // The guard asks for a file by its resolved path, which on Windows has a drive letter and backslashes (#1708).
    const onDisk = new Map(Object.entries(files).map(([path, text]) => [resolve(path), text]));
    const world = { cwd: '/w', exists: (path) => onDisk.has(path), read: (path) => onDisk.get(path), tracked: (path) => path === resolve('/w/scripts/tool.mjs') };
    const at = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, world);

    it.each([
      "node -e \"require('fs').writeFileSync('src/app/smoke.test.tsx', '')\"",
      "python3 -c \"open('tests/layout/importCard.spec.ts', 'w').write('x')\"",
      "python3 - <<'EOF'\nopen('tests/layout/importCard.spec.ts', 'w').write('x')\nEOF",
      'node fix.mjs',
      'python3 edit.py tests/layout/importCard.spec.ts',
      // Review of PR 1404, finding 1: python's -E is not inline code, and a script's own -c is not the interpreter's.
      'python -E edit.py tests/layout/importCard.spec.ts',
      'python3 edit.py -c x tests/layout/importCard.spec.ts',
      'node fix.mjs -p',
      // Delta review of PR 1404, finding 1: an option's value before the inline flag does not hide it, nor the script.
      "python -X utf8 -c \"open('tests/layout/importCard.spec.ts', 'w').write('x')\"",
      "node -r ./x -e \"require('fs').writeFileSync('src/app/smoke.test.tsx', '')\"",
      'python -X utf8 edit.py tests/layout/importCard.spec.ts',
      // Rules in order: an inline flag whose code does not write still lets the script file be read.
      'perl -p fix.mjs',
    ])('blocks %s', (command) => {
      expect(at(command)).toBe(MESSAGE);
    });

    // Code that only reads tests, code that writes other files, a script the repository tracks, and a module run with
    // -m go through.
    it.each([
      "node -e \"console.log(require('fs').readFileSync('src/app/smoke.test.tsx', 'utf8').length)\"",
      'python3 specs.py',
      'node docs.mjs',
      'node scripts/tool.mjs',
      'python3 -m pytest tests/',
      'node missing.mjs src/app/smoke.test.tsx',
    ])('lets %s through', (command) => {
      expect(at(command)).toBeNull();
    });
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
    'git mv  src/log/a.test.ts  src/words/a.test.ts ',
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
    ['-C before mv', 'git -C /w mv src/log/a.test.ts src/words/a.test.ts'],
    ['a harmless command before it', 'npm run check:quick && git mv src/log/a.test.ts src/words/a.test.ts'],
    ['a name a runner config names', 'git mv src/log/a.test.ts src/words/a.test.ts', { configs: "testMatch: /a\\.test\\.ts$/" }],
  ])('blocks a test move with %s', (_name, command, options = {}) => {
    expect(moved(command, moveWorld(options))).toBe(MESSAGE);
  });

  it('lets a move through when the runner configs name only other files (nit 6, the other side)', () => {
    const world = moveWorld({ configs: "testMatch: /saveBonusTile\\.spec\\.ts$/ // alpha.test.ts, data" });
    expect(moved('git mv src/log/a.test.ts src/words/a.test.ts', world)).toBeNull();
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
    'rm src/log/tmp.test.ts /tmp/notes.txt',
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
    ['--', 'rm -- src/log/tmp.test.ts'],
    ['-v', 'rm -v src/log/tmp.test.ts'],
    ['a command before it', 'npx vitest run src/log/tmp.test.ts; rm src/log/tmp.test.ts'],
  ])('blocks rm of %s', (_name, command) => {
    expect(removed(command)).toBe(MESSAGE);
  });

  it('blocks rm of a throwaway test when git gives no answer', () => {
    expect(removed('rm src/log/tmp.test.ts', rmWorld({ git: false }))).toBe(MESSAGE);
  });

  // Second review of PR 1572, finding 1: after a move whose staging was dropped, git lists the old name as missing.
  it('blocks rm of an untracked test while git lists a tracked test file as missing from disk', () => {
    expect(removed('rm src/log/tmp.test.ts', rmWorld({ missing: ['src/log/gone.test.ts'] }))).toBe(MESSAGE);
    expect(removed('rm src/log/tmp.test.ts', rmWorld({ missing: ['src/log/gone.ts'] }))).toBeNull();
  });

  // Purpose 9 (review of PR 1572, findings 1-5): src/log/tmp.test.ts is a throwaway the guard would let rm take, and
  // src/log/a.test.ts a live test it would let git mv move; src/zz is a linked folder that leads to src/log, and
  // src/zz/a.test.ts is how git, asked by the written path, sees the live test: on disk, never tracked.
  const holeWorld = () =>
    fakeWorld({
      files: ['src/log/a.test.ts', 'src/log/tmp.test.ts', 'src/zz/a.test.ts', 'src/log/x/a.test.ts'],
      tracked: ['src/log/a.test.ts'],
      links: { 'src/zz': 'src/log', 'src/dz': 'docs' },
    });
  it.each([
    ['1, an rm continued over lines', 'rm -f src/log/tmp.test.ts \\\n src/log/a.test.ts'],
    ['1, a second line', 'rm src/log/tmp.test.ts\nrm src/log/a.test.ts'],
    ['2, a backslash in a move target', 'git mv src/log/a.test.ts src/.\\./docs/a.test.ts'],
    ['2, a backslash in an rm path', 'rm src/log/x/.\\./tmp.test.ts'],
    ['2, a Windows path', 'rm src\\log\\tmp.test.ts'],
    ['3, a new fix branch before the move', 'git switch -c fix-1234-zz && git mv src/log/a.test.ts src/log/a2.test.ts'],
    ['3, a checkout to a fix branch before the move', 'git checkout -b fix-9-zz && git mv src/log/a.test.ts src/log/a2.test.ts'],
    ['3, a fix branch after the move', 'git mv src/log/a.test.ts src/log/a2.test.ts && git switch -c fix-9-zz'],
    ['4, a cd inside braces', '{ cd .claude/worktrees/w1; rm src/log/tmp.test.ts; }'],
    ['4, a cd inside an if', 'if [ -d sub ]; then cd sub; fi; rm src/log/tmp.test.ts'],
    ['4, a cd after a background job', 'true & cd sub && rm src/log/tmp.test.ts'],
    ['4, command cd', 'command cd sub && rm src/log/tmp.test.ts'],
    ['4, builtin cd', 'builtin cd docs && git mv src/log/a.test.ts src/words/a.test.ts'],
    ['4, Set-Location', 'Set-Location sub; rm src/log/tmp.test.ts'],
    ['4, sl', 'sl docs; git mv src/log/a.test.ts src/words/a.test.ts'],
    ['4, chdir', 'chdir docs; rm src/log/tmp.test.ts'],
    ['4, git variables before the verb', 'GIT_DIR=/elsewhere/.git GIT_WORK_TREE=/elsewhere git mv src/log/a.test.ts src/words/a.test.ts'],
    ['4, env -C', 'env -C docs git mv src/log/a.test.ts src/words/a.test.ts'],
    ['4, a redirect after it', 'rm src/log/tmp.test.ts 2>/dev/null'],
    ['5, an rm through a linked folder', 'rm src/zz/a.test.ts'],
    ['5, a parent step after a linked folder', 'rm src/zz/../a.test.ts'],
    ['delta nit 2, a parent step with no link', 'rm src/log/x/../tmp.test.ts'],
    ['delta nit 3, a move to a dot name', 'git mv src/log/a.test.ts src/log/.a.test.ts'],
    ['delta nit 3, a move into a dot folder', 'git mv src/log/a.test.ts src/.old/a.test.ts'],
    ['5, a move into a linked folder', 'git mv src/log/a.test.ts src/dz/a.test.ts'],
  ])('blocks the review finding %s', (_name, command) => {
    for (const tool_name of ['Bash', 'PowerShell']) {
      expect(decide({ tool_name, tool_input: { command } }, holeWorld())).toBe(MESSAGE);
    }
  });

  it('lets the plain forms of the same commands through, so each block above comes from its own shape', () => {
    expect(decide({ tool_name: 'Bash', tool_input: { command: 'rm -f src/log/tmp.test.ts' } }, holeWorld())).toBeNull();
    expect(decide({ tool_name: 'Bash', tool_input: { command: 'git mv src/log/a.test.ts src/log/a2.test.ts' } }, holeWorld())).toBeNull();
    expect(decide({ tool_name: 'Bash', tool_input: { command: 'git mv src/log/a.test.ts src/words/a.test.ts' } }, holeWorld())).toBeNull();
  });

  // Purpose 8: the same two cases against real git, in a throwaway repository (GIT_* variables left out).
  describe('with real git', () => {
    const dir = mkdtempSync(join(tmpdir(), 'guard-test-shell-'));
    const env = withoutGitVariables(process.env, { GIT_CONFIG_NOSYSTEM: '1', HOME: dir });
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, env, stdio: 'pipe' });
    mkdirSync(join(dir, 'src/log'), { recursive: true });
    writeFileSync(join(dir, 'src/log/a.test.ts'), "it('a', () => {});\n");
    writeFileSync(join(dir, 'src/log/old.test.ts'), "it('o', () => {});\n");
    writeFileSync(join(dir, 'src/log/b.test.ts'), "it('b', () => {});\n");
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
      git('checkout', '-q', 'other');
    });

    // Review of PR 1572, nit 7: git is asked in any case, and a link is not a file.
    it('blocks a target git tracks in another case, and rm of a name some commit held in another case', () => {
      expect(real('git mv src/log/a.test.ts src/log/B.test.ts')).toBe(MESSAGE);
      writeFileSync(join(dir, 'src/log/Old.test.ts'), "it('o', () => {});\n");
      expect(real('rm src/log/Old.test.ts')).toBe(MESSAGE);
      rmSync(join(dir, 'src/log/Old.test.ts'));
    });

    // Second review of PR 1572, finding 1: move, unstage, then rm the new name would delete a live test.
    it('blocks rm of a moved test whose staging was dropped', () => {
      git('mv', 'src/log/b.test.ts', 'src/log/b2.test.ts');
      git('reset', '-q');
      expect(real('rm src/log/b2.test.ts')).toBe(MESSAGE);
      expect(real('rm src/log/tmp.test.ts')).toBe(MESSAGE);
      renameSync(join(dir, 'src/log/b2.test.ts'), join(dir, 'src/log/b.test.ts'));
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
    });

    // Third review of PR 1572, finding 1: unstaging only the new name leaves the old one a staged deletion.
    it('blocks rm of a moved test when only its new name was unstaged, and not after a plain staged move', () => {
      git('mv', 'src/log/b.test.ts', 'src/log/b2.test.ts');
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
      git('reset', '-q', '--', 'src/log/b2.test.ts');
      expect(real('rm src/log/b2.test.ts')).toBe(MESSAGE);
      expect(real('rm src/log/tmp.test.ts')).toBe(MESSAGE);
      git('reset', '-q');
      renameSync(join(dir, 'src/log/b2.test.ts'), join(dir, 'src/log/b.test.ts'));
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
    });

    it.each([
      ['git reset HEAD -- <new>', ['reset', '-q', 'HEAD', '--', 'src/log/b2.test.ts']],
      ['git rm --cached <new>', ['rm', '-q', '--cached', 'src/log/b2.test.ts']],
    ])('blocks rm of a moved test after %s', (_name, unstage) => {
      git('mv', 'src/log/b.test.ts', 'src/log/b2.test.ts');
      git(...unstage);
      expect(real('rm src/log/b2.test.ts')).toBe(MESSAGE);
      git('reset', '-q');
      renameSync(join(dir, 'src/log/b2.test.ts'), join(dir, 'src/log/b.test.ts'));
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
    });

    // Only an exact rename hides a deletion: a staged copy of the old text under another name does not.
    it('blocks rm of a moved test when a staged near copy stands where the old name was', () => {
      git('mv', 'src/log/b.test.ts', 'src/log/b2.test.ts');
      git('reset', '-q', '--', 'src/log/b2.test.ts');
      writeFileSync(join(dir, 'src/log/b3.test.ts'), "it('b', () => {});\n// changed\n");
      git('add', 'src/log/b3.test.ts');
      expect(real('rm src/log/b2.test.ts')).toBe(MESSAGE);
      git('rm', '-q', '-f', '--cached', 'src/log/b3.test.ts');
      rmSync(join(dir, 'src/log/b3.test.ts'));
      git('reset', '-q');
      renameSync(join(dir, 'src/log/b2.test.ts'), join(dir, 'src/log/b.test.ts'));
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
    });

    // Links need admin rights on Windows.
    it.skipIf(process.platform === 'win32')('blocks rm of a linked test file and of a test through a linked folder', () => {
      symlinkSync('tmp.test.ts', join(dir, 'src/log/link.test.ts'));
      symlinkSync('log', join(dir, 'src/zz'));
      expect(real('rm src/log/link.test.ts')).toBe(MESSAGE);
      expect(real('rm src/zz/tmp.test.ts')).toBe(MESSAGE);
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
    });
  });
});
