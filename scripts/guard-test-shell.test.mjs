// Tests for the Claude Code hook that stops a shell write to a test file (scripts/guard-test-shell.mjs; retro of device
// copy two, finding 2). Purposes, in plain words:
//   1. Every way the retro found to change a test file by shell is blocked: sed -i, perl -i, a redirect, tee,
//      git checkout --, git restore, git rm.
//   2. Reading a test file, and the same verbs on other files, go through, and so does a whole-branch checkout.
//   3. A write chained after something harmless, or inside a `&&`, is still seen; a quoted ';' does not split.
//   4. `git rm` of a test file that tests only deleted code goes through (Scene loop retro, finding 5).
//   5. A script run by node, python or the like, inline or from an untracked file, whose code writes files and names a
//      test file, is blocked; one that only reads, writes other files, or is tracked by the repository goes through
//      (retro of the Notices loop, finding 5).
import { describe, expect, it } from 'vitest';
import { decide, MESSAGE } from './guard-test-shell.mjs';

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

  // Purpose 5 (retro of the Notices loop, finding 5).
  describe('a script run by an interpreter', () => {
    const files = {
      '/w/fix.mjs': "import { readFileSync, writeFileSync } from 'node:fs';\nconst f = 'src/app/smoke.test.tsx';\nwriteFileSync(f, readFileSync(f, 'utf8').replace('a', 'b'));\n",
      '/w/edit.py': "import sys\nfor p in sys.argv[1:]:\n    open(p, 'w').write('x')\n",
      '/w/specs.py': "import glob\nfor p in glob.glob('tests/layout/*.ts'):\n    print(open(p).read())\n",
      '/w/scripts/tool.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('tests/layout/x.spec.ts', '');\n",
      '/w/docs.mjs': "import { writeFileSync } from 'node:fs';\nwriteFileSync('docs/notes.md', 'x');\n",
    };
    const world = { cwd: '/w', exists: (path) => path in files, read: (path) => files[path], tracked: (path) => path === '/w/scripts/tool.mjs' };
    const at = (command) => decide({ tool_name: 'Bash', tool_input: { command } }, world);

    it.each([
      "node -e \"require('fs').writeFileSync('src/app/smoke.test.tsx', '')\"",
      "python3 -c \"open('tests/layout/importCard.spec.ts', 'w').write('x')\"",
      "python3 - <<'EOF'\nopen('tests/layout/importCard.spec.ts', 'w').write('x')\nEOF",
      'node fix.mjs',
      'python3 edit.py tests/layout/importCard.spec.ts',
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
});
