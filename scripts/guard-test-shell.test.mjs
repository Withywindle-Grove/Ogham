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
//  11. The older ways round it (#1580) are blocked: a bracket before the verb, a continued line, a drive letter, a
//      joined redirect, a path read from `git -C` or a `cd`, a trailing slash, `/./` and `//`, and a folder that holds
//      test files; the same commands on other files, and a search for a verb's name, still go through.
//  12. With real git, `rm` of a moved test is blocked once the old name's deletion is committed (#1580), and while an
//      exact copy under a name no runner reads hides that deletion (#1611).
//  13. `git apply` and `git am` of a patch that holds a test file, or that the guard cannot read, are blocked; a patch
//      of other files, and the forms that only read or end an `am`, go through (#2054).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decide, MESSAGE } from './guard-test-shell.mjs';
import { realWorld } from './guard-test-shell-world.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

/**
 * A made-up disk and git for the move and rm cases: `files` on disk, `tracked` in the index, `committed` in some
 * branch, `ignored` by git, all repo-relative under /w. `links` maps a linked path to where it leads; `configs` is the
 * runners' config text; `lost` files hold a committed test's text the last commit no longer has. `git: false` stands for
 * git failing.
 */
function fakeWorld({ files = [], tracked = files, committed = tracked, ignored = [], branch = 'claude/x', git = true, links = {}, configs = '', missing = [], lost = [] } = {}) {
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
    lastCopy: answer(lost),
    filesUnder: (path) => (git && inside(path) ? tracked.filter((file) => file === rel(path) || file.startsWith(`${rel(path)}/`)) : undefined),
  };
}

// Review of PR 1572, nit 9: the older cases ask a made-up, empty world, not the real disk and git.
const run = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, fakeWorld());

// Purpose 13 (#2054): four commits changed test files through `git apply`, which named none of them.
describe('a patch', () => {
  const diffOf = (from, to = from) => `diff --git a/${from} b/${to}\n--- a/${from}\n+++ b/${to}\n@@ -1 +1 @@\n-a\n+b\n`;
  const patches = {
    '/w/app.patch': diffOf('src/app/BogPicker.tsx'),
    '/w/tests.patch': diffOf('src/app/BogPicker.tsx') + diffOf('src/app/BogPicker.test.tsx'),
    '/w/renamed.patch': 'diff --git a/src/a.ts b/src/a.test.ts\nsimilarity index 100%\nrename from src/a.ts\nrename to src/a.test.ts\n',
    '/w/new.patch': '--- /dev/null\n+++ b/tests/layout/bog.spec.ts\t2026-12-29\n@@ -0,0 +1 @@\n+b\n',
    '/w/bare.patch': diffOf('layout/helpers.ts'),
    '/w/sub/inner.patch': diffOf('src/app/BogPicker.test.tsx'),
    '/w/sub/plain.patch': diffOf('src/app/BogPicker.tsx'),
  };
  const read = (path) => {
    const at = path.replace(/\\/g, '/').replace(/^[A-Za-z]:/, '');
    if (!(at in patches)) throw new Error('no such file');
    return patches[at];
  };
  const apply = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, { ...fakeWorld(), read });

  it.each([
    'git apply tests.patch',
    'git apply --index -p1 tests.patch',
    'git apply app.patch tests.patch',
    'git apply -R renamed.patch',
    'git apply new.patch',
    'git apply --directory=tests bare.patch',
    'git apply --directory tests bare.patch',
    'git apply --stat --apply tests.patch',
    'git am tests.patch',
    'git am -3 /w/tests.patch',
    'git -C sub apply inner.patch',
    'cd sub && git apply inner.patch',
    'npm run lint; git apply --check tests.patch && git apply tests.patch',
    'if git apply tests.patch; then echo ok; fi',
    'while ! git am tests.patch; do git am --abort; done',
    'timeout 60 git -C sub apply inner.patch',
    'git apply tests.patch > /dev/null 2>&1',
    '(git apply tests.patch)',
    'git apply \\\n  tests.patch',
    'bash <<EOF\ngit apply tests.patch\nEOF',
    "cat > note.txt <<'EOF'\nthe guard's rule\nEOF\ngit apply tests.patch",
    'echo "a <<b"\ngit apply tests.patch',
    'git apply --directory="tests" bare.patch',
    'git apply tests.patch # the "second" part',
    'OUT="$(git apply tests.patch)"',
    'OUT="`git apply tests.patch`"',
  ])('blocks %s, whose patch holds a test file', (command) => expect(apply(command)).toBe(MESSAGE));

  it.each([
    'git apply',
    'git apply -',
    'git apply < app.patch',
    'git diff HEAD~1 | git apply -R',
    'git apply not-there.patch',
    'git diff HEAD~1 > app.patch && git apply app.patch',
    'git diff HEAD~1 --output=app.patch; git apply app.patch',
    'git apply --stat tests.patch > app.patch && git apply app.patch',
    'git format-patch -1 --stdout | git am',
    'git am not-there.patch',
    // An older app.patch is on disk, and the first part writes it again.
    'git format-patch -1 -o /w && git am app.patch',
  ])('blocks %s, whose patch it cannot read', (command) => expect(apply(command)).toBe(MESSAGE));

  it.each([
    'git apply app.patch',
    'git apply --check app.patch && git apply --index app.patch',
    'git apply -p 1 --whitespace nowarn app.patch',
    'git am --3way app.patch',
    'git apply app.patch 2>&1 | tail -5',
    'git apply app.patch > /dev/null 2>&1 && rm app.patch',
    'git apply app.patch && git commit -am "apply app.patch"',
    'cat other-app.patch; git apply app.patch',
    'timeout 60 git apply app.patch',
    'cd sub && git apply plain.patch',
    'git apply --stat tests.patch',
    'git apply --check tests.patch',
    'git am --abort',
    'git am --continue',
    'git am --show-current-patch=diff',
    'echo git apply tests.patch',
    'git commit -m "git apply is read now"',
    // A commit message, as this very change wrote it: a here-document that no shell reads is a note.
    "cat > msg <<'E'\n- git apply and git am of a patch are refused\nE\ngit add -A",
    "scripts/check-slot.sh git commit -F - <<'E'\n- git apply and git am of a patch are refused\nE",
    'git apply --check app.patch 2>&1 && git apply app.patch',
    // Words in quotes joined to a key, and a comment, run nothing.
    'gh api repos/x/y/issues/1/comments -f body="Gap 2 is closed: git apply and git am of a test patch are refused."',
    "gh api repos/x/y/issues -f title='Guard: git am of a mailbox' -f body=ok",
    'git commit --message="The guard reads git apply now"',
    'NOTE="then git apply the patch"; echo "$NOTE"',
    'git apply app.patch  # only the app part',
  ])('lets %s through', (command) => expect(apply(command)).toBeNull());
});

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

  // Purpose 11 (#1580): on a disk where src/log and tests/layout hold live tests and src/art holds none.
  const olderWorld = (options = {}) =>
    fakeWorld({ files: ['src/log/a.test.ts', 'src/log/a.ts', 'src/art/tile.ts', 'tests/layout/b.spec.ts', 'tests/layout/harness.ts'], ...options });
  const older = (command, world = olderWorld()) => decide({ tool_name: 'Bash', tool_input: { command } }, world);

  it.each([
    ['a bracket before the verb', '(rm src/log/a.test.ts)'],
    ['a substitution', 'x=$(rm src/log/a.test.ts)'],
    ['a bracket after a harmless git command', 'git log $(rm src/log/a.test.ts)'],
    ['a harmless substitution before the verb', 'X=$(git rev-parse HEAD) rm src/log/a.test.ts'],
    ['a continued line', 'rm \\\n  src/log/a.test.ts'],
    ['a continued line, Windows ends', 'rm \\\r\n  src/log/a.test.ts'],
    ['a drive-relative path', 'rm C:src/log/a.test.ts'],
    ['a joined redirect', 'echo x>src/log/a.test.ts'],
    ['a joined append', 'echo x>>src/log/a.test.ts'],
    ['a joined redirect to a quoted name', 'echo x>"src/log/a.test.ts"'],
    ['a redirect joined on its left only', 'echo x> src/log/a.test.ts'],
    ['a second joined redirect', 'echo x>/tmp/y>src/log/a.test.ts'],
    ['git -C and mv', 'git -C src mv log/a.test.ts log/a.ts'],
    ['git -C and restore', 'git -C src/log restore a.test.ts'],
    ['two -C options', 'git -C src -C log rm a.test.ts'],
    ['a cd before it', 'cd src/log && rm a.test.ts'],
    ['a cd in brackets', '(cd src/log; rm a.test.ts)'],
    ['a cd to a folder of helpers', 'cd tests/layout && rm harness.ts'],
    ['a trailing slash', 'git mv src/log/a.test.ts/ docs/a.txt'],
    ['a dot part', 'rm scripts/./tip-green.test.mjs'],
    ['an empty part', 'rm scripts//tip-green.test.mjs'],
    ['git mv of a folder to a place no runner reads', 'git mv src/log tests/old'],
    ['mv of a folder', 'mv src/log src/words'],
    ['mv of what a folder holds', 'mv src/log/* /tmp'],
    ['rm -r of a folder', 'rm -r src/log'],
    ['rm -rf of a folder above it', 'rm -rf src/'],
    ['rm --recursive', 'rm --recursive ./src/log'],
    ['git rm -r of a folder', 'git rm -r src/log'],
    ['rm -r from a cd', 'cd src && rm -rf log'],
    ['rm of what a folder holds', 'rm src/log/*'],
    ['git mv of a folder to a test file\'s name', 'git mv src/log src/app/logWords.test.ts'],
  ])('blocks an older way round: %s', (_name, command) => {
    expect(older(command)).toBe(MESSAGE);
  });

  it.each([
    'cat C:src/log/a.test.ts',
    '(cat src/log/a.test.ts)',
    'grep -n x \\\n  src/log/a.test.ts',
    'git -C src log log/a.test.ts',
    'cd src/log && cat a.test.ts',
    'cd tests/layout && git checkout main',
    'cat src/log/a.test.ts>/tmp/a.txt',
    'npx vitest run src/log/a.test.ts>/dev/null 2>&1',
    'grep "x>src/log/a.test.ts" notes.md',
    'echo old -> src/log/a.test.ts',
    'ls scripts//tip-green.test.mjs',
    'grep -rn rm src/log',
    'cd src/log && grep -n rm a.test.ts',
    'rm -rf src/art',
    'rm src/art/*',
    'rm -rf dist /tmp/src',
    'git mv src/art src/pictures',
    'mv /tmp/new.ts src/log',
    'mv src/log/a.ts src/log/b.ts',
    'cd src/log && rm a.ts',
  ])('lets %s through', (command) => {
    expect(older(command)).toBeNull();
  });

  // A folder may move when each test in it could: the same group, a new name, off a fix branch.
  it('lets git mv take a folder of tests to a new folder of the same group, off a fix branch only', () => {
    const command = 'git mv src/log src/words';
    expect(older(command)).toBeNull();
    expect(older(command, olderWorld({ branch: 'fix-1-log' }))).toBe(MESSAGE);
    expect(older(command, olderWorld({ configs: 'testMatch: /a\\.test\\.ts$/' }))).toBe(MESSAGE);
    expect(older('git mv src/log scripts/log')).toBe(MESSAGE);
    expect(older(`npm ci && ${command}`)).toBe(MESSAGE);
  });

  // A folder whose every test names only deleted code goes with that code, as one such file does.
  it('lets rm -r and git rm -r take a folder whose tests are all of deleted code', () => {
    const text = "import { way } from './gone';\nit('names the way', () => way());\n";
    const world = { ...olderWorld(), read: () => text, deleted: (path) => /gone/.test(path) };
    expect(older('git rm -r src/log', world)).toBeNull();
    expect(older('rm -r src/log', world)).toBeNull();
    expect(older('rm -r src/log', { ...world, deleted: () => false })).toBe(MESSAGE);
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

  // Purpose 7, #1580: the text decides too, and a throwaway named from its own folder is still a throwaway.
  it('blocks rm of an untracked test that holds a committed test\'s last copy', () => {
    expect(removed('rm src/log/tmp.test.ts', rmWorld({ lost: ['src/log/tmp.test.ts'] }))).toBe(MESSAGE);
  });
  it('reads a test named from its own folder as it reads its full path', () => {
    const inside = { ...rmWorld(), cwd: resolve('/w/src/log') };
    expect(removed('rm tmp.test.ts', inside)).toBeNull();
    expect(removed('rm old.test.ts', inside)).toBe(MESSAGE);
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

    // Purpose 12, #1611: the exact copy under a name no runner reads makes git read the old name as renamed, not gone.
    it('blocks rm of a moved test while a staged copy no runner reads stands for the old name', () => {
      writeFileSync(join(dir, 'src/log/b.txt'), "it('b', () => {});\n");
      git('add', 'src/log/b.txt');
      git('mv', 'src/log/b.test.ts', 'src/log/b2.test.ts');
      git('reset', '-q', '--', 'src/log/b2.test.ts');
      expect(git('diff', 'HEAD', '-M100%', '--name-status').toString()).toMatch(/^R100\s+src\/log\/b\.test\.ts\s+src\/log\/b\.txt$/m);
      expect(real('rm src/log/b2.test.ts')).toBe(MESSAGE);
      expect(real('rm src/log/tmp.test.ts')).toBe(MESSAGE);
      git('rm', '-q', '-f', '--cached', 'src/log/b.txt');
      rmSync(join(dir, 'src/log/b.txt'));
      git('reset', '-q');
      renameSync(join(dir, 'src/log/b2.test.ts'), join(dir, 'src/log/b.test.ts'));
      expect(real('rm src/log/tmp.test.ts')).toBeNull();
    });

    // Purpose 12, #1580: with the deletion committed, no name shows the test; its text does. A copy of a test the last
    // commit still holds, and a throwaway that was only staged once, stay free.
    it('blocks rm of a moved test after the old name\'s deletion is committed', () => {
      git('checkout', '-q', '-b', 'moved');
      git('mv', 'src/log/b.test.ts', 'src/log/b2.test.ts');
      git('reset', '-q', '--', 'src/log/b2.test.ts');
      git('commit', '-q', '-m', 'the old name goes');
      expect(real('rm src/log/b2.test.ts')).toBe(MESSAGE);
      writeFileSync(join(dir, 'src/log/copy.test.ts'), "it('a', () => {});\n");
      git('add', 'src/log/tmp.test.ts');
      git('reset', '-q', '--', 'src/log/tmp.test.ts');
      expect(real('rm src/log/copy.test.ts src/log/tmp.test.ts')).toBeNull();
      rmSync(join(dir, 'src/log/copy.test.ts'));
      rmSync(join(dir, 'src/log/b2.test.ts'));
      git('checkout', '-q', 'other');
    });

    // Purpose 11: git's own list of a folder's files, and none outside a repository.
    it('blocks rm -r of a folder that holds tracked tests, and lets an untracked or outside folder go', () => {
      expect(real('rm -r src/log')).toBe(MESSAGE);
      expect(real('git mv src/log tests/old')).toBe(MESSAGE);
      expect(real('git mv src/log src/words')).toBeNull();
      mkdirSync(join(dir, 'src/new'));
      expect(real('rm -r src/new')).toBeNull();
      expect(real(`rm -rf ${join(tmpdir(), 'no-such-src')}`)).toBeNull();
      rmSync(join(dir, 'src/new'), { recursive: true });
    });

    // Third review of PR 1704, finding 1: the session's own repository counts, in the temporary folder too, when
    // `git -C` moves the command elsewhere and other options aim it back.
    it("blocks git rm of the session's own repository when git -C points elsewhere", () => {
      expect(real(`git -C / --git-dir=${dir}/.git --work-tree=${dir} rm -r ${dir}`)).toBe(MESSAGE);
      expect(real(`GIT_DIR=${dir}/.git GIT_WORK_TREE=${dir} git -C / rm -r ${dir}`)).toBe(MESSAGE);
    });

    // Second review of PR 1704, nit 2: a plain rm takes the tests a wildcard stands for, with no -r.
    it('blocks a plain rm whose wildcard takes a tracked test, and lets one that takes none go', () => {
      expect(real('rm src/log/*.ts')).toBe(MESSAGE);
      expect(real('rm src/log/a*')).toBe(MESSAGE);
      expect(real('rm src/log/*.snap')).toBeNull();
    });

    // Review of PR 1704, nit 4: the repository's own top holds its tests, for a session outside it too; another
    // repository may go whole; and a folder holding a moved test whose staging was dropped holds a live test, though git
    // tracks none there.
    it('reads the top folder from inside and outside, a clone elsewhere, and a folder with a moved, unstaged test', () => {
      expect(real('git rm -r .')).toBe(MESSAGE);
      expect(real('rm -rf ./*')).toBe(MESSAGE);
      const clone = mkdtempSync(join(tmpdir(), 'guard-test-clone-'));
      git('clone', '-q', dir, clone);
      expect(real(`rm -rf ${clone}`)).toBeNull();
      rmSync(clone, { recursive: true, force: true });
      // Second review, nit 3: a session that starts outside the repository; `/no-temp` stands for the temporary folder.
      const outside = (command, temp) => decide({ tool_name: 'Bash', tool_input: { command } }, realWorld(tmpdir(), undefined, temp));
      expect(outside(`cd ${dir} && git rm -r .`)).toBe(MESSAGE);
      expect(outside(`git -C ${dir} rm -r .`)).toBe(MESSAGE);
      expect(outside(`rm -rf ${dir}/*`, '/no-temp')).toBe(MESSAGE);
      expect(outside(`rm -rf ${dir}`)).toBeNull();
      mkdirSync(join(dir, 'src/new'));
      writeFileSync(join(dir, 'src/new/try.test.ts'), "it('try', () => {});\n");
      expect(real('rm -r src/new')).toBeNull();
      git('mv', 'src/log/b.test.ts', 'src/new/b.test.ts');
      git('reset', '-q');
      expect(real('rm -r src/new')).toBe(MESSAGE);
      renameSync(join(dir, 'src/new/b.test.ts'), join(dir, 'src/log/b.test.ts'));
      rmSync(join(dir, 'src/new'), { recursive: true });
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
