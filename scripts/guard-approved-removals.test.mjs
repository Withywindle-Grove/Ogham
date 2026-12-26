// Tests for the third shape the test-file shell guard lets through (scripts/guard-test-shell.mjs; #1850): `git rm` of whole
// test files and gallery pictures that Francis approved by name, read from scripts/approved-test-removals.json on origin/main. Real git, in a
// throwaway repository. Purposes, in plain words:
//   1. `git rm` of listed files goes through, from the top or from the file's own folder, also beside a file that is no
//      test and beside a test of deleted code only.
//   2. One test file that is not listed blocks the whole command.
//   3. Only a plain `git rm` with exact paths: an option, a folder, a wildcard, a chain, or another verb stays blocked.
//   4. The list counts only as origin/main holds it: an entry in the working copy, on this branch, or on a local branch
//      or tag named `origin/main` approves nothing.
//   5. No origin/main, no list there, or a list with one faulty entry approves nothing.
//   6. An entry that keeps tests in another file approves only while each of those tests stands there.
//   7. The refusal says how a file gets on the list, and the repository's own list can be read and names only
//      files that are there.
//   8. An entry with `approved: null`, Francis's yes still open, approves nothing for its own file (#1887).
//   9. An approved gallery picture goes by its exact path on the list, once his yes has a date; a picture that is not
//      listed, another verb or option, and any other picture or name on the list approve nothing (#1887).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { decide, MESSAGE } from './guard-test-shell.mjs';
import { APPROVED_REMOVALS, readApproved, realWorld } from './guard-test-shell-world.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const dir = mkdtempSync(join(tmpdir(), 'guard-approved-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const env = withoutGitVariables(process.env, { GIT_CONFIG_NOSYSTEM: '1', HOME: dir });
const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, env, encoding: 'utf8', stdio: 'pipe' });
const put = (path, text) => writeFileSync(join(dir, path), text);
const entry = (path, more = {}) => ({ path, ticket: '#12', approved: '2026-12-26', ...more });
const OLD = 'src/log/old.test.ts';
const OLD_SPEC = 'tests/layout/old.spec.ts';
const PICTURES = 'tests/layout/gallery-baselines';
const OLD_PICTURE = `${PICTURES}/phone-dark-old.png`;
const LIVE_PICTURE = `${PICTURES}/phone-dark-live.png`;

for (const folder of ['src/log', PICTURES, 'scripts']) mkdirSync(join(dir, folder), { recursive: true });
for (const path of [OLD_PICTURE, LIVE_PICTURE, 'tests/layout/other.png']) put(path, 'a picture');
for (const path of [OLD, OLD_SPEC, 'src/log/live.test.ts', 'src/log/older.test.ts']) put(path, "it('works', () => {});\n");
put('src/log/old.ts', 'export const old = 1;\n');
put('src/log/gone.ts', 'export const gone = 1;\n');
put('src/log/gone.test.ts', "import { gone } from './gone';\nit('is gone', () => gone);\n");
git('init', '-q', '-b', 'work');
git('add', '.');
git('commit', '-q', '-m', 'one');
git('rm', '-q', 'src/log/gone.ts');

/** Commits `list` (a text as it is) as the approved list, points `ref` at that commit, and leaves the branch as it was. */
function approve(list, ref = 'refs/remotes/origin/main') {
  put(APPROVED_REMOVALS, typeof list === 'string' ? list : JSON.stringify(list));
  git('add', APPROVED_REMOVALS);
  const commit = git('commit-tree', git('write-tree').trim(), '-m', 'list').trim();
  git('update-ref', ref, commit);
  git('rm', '-q', '-f', APPROVED_REMOVALS);
  mkdirSync(join(dir, 'scripts'), { recursive: true });
}
const ask = (command, cwd = dir) => decide({ tool_name: 'Bash', cwd, tool_input: { command } }, realWorld(cwd));

describe('git rm of test files and gallery pictures approved by name', () => {
  beforeEach(() => approve([entry(OLD), entry(OLD_SPEC)]));

  // Purpose 1.
  it.each([`git rm ${OLD}`, `git rm ${OLD} ${OLD_SPEC}`, `git rm ./${OLD}`, `git rm src/log/old.ts ${OLD}`])(
    'lets %s through',
    (command) => {
      expect(ask(command)).toBeNull();
    },
  );
  it('as the hook itself runs it: a listed file and a test of deleted code go together, a live test does not', () => {
    const hook = (command) =>
      spawnSync(process.execPath, [fileURLToPath(new URL('./guard-test-shell.mjs', import.meta.url))], {
        cwd: dir,
        env,
        encoding: 'utf8',
        input: JSON.stringify({ tool_name: 'Bash', cwd: dir, tool_input: { command } }),
      }).status;
    expect(hook(`git rm ${OLD} src/log/gone.test.ts`)).toBe(0);
    expect(hook(`git rm ${OLD} src/log/live.test.ts`)).toBe(2);
  });
  it("reads a path from the folder the command runs in, as that file's full path", () => {
    expect(ask('git rm old.test.ts', join(dir, 'src/log'))).toBeNull();
    expect(ask('git rm live.test.ts', join(dir, 'src/log'))).toBe(MESSAGE);
  });

  // Purpose 2.
  it.each([`git rm src/log/live.test.ts`, `git rm ${OLD} src/log/live.test.ts`, 'git rm src/log/older.test.ts', 'git rm src/log/Old.test.ts'])(
    'blocks %s: a file that is not on the list',
    (command) => {
      expect(ask(command)).toBe(MESSAGE);
    },
  );

  // Purpose 3.
  it.each([
    `git rm -f ${OLD}`,
    `git rm -r ${OLD}`,
    `git rm --cached ${OLD}`,
    `git rm -- ${OLD}`,
    `git -C . rm ${OLD}`,
    'git rm -r tests/layout',
    `git rm ${OLD} src/log`,
    'git rm tests/layout',
    'git rm src/log/old*.test.ts',
    `git rm "${OLD}"`,
    `git rm src/log/../log/old.test.ts`,
    `git rm ${OLD} && echo done`,
    `cd . && git rm ${OLD}`,
    `git rm ${OLD}\ngit rm src/log/live.test.ts`,
    `rm ${OLD}`,
    `git mv ${OLD} src/log/old.ts2`,
    `git checkout -- ${OLD}`,
    `sed -i 's/a/b/' ${OLD}`,
    `echo x > ${OLD}`,
  ])('blocks %s, though the file is on the list', (command) => {
    expect(ask(command)).toBe(MESSAGE);
  });
  it('a folder or a pattern on the list approves nothing', () => {
    for (const path of ['tests/layout', 'src/log/', 'src/log/*.test.ts']) {
      approve([entry(OLD), entry(path)]);
      expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
    }
  });

  // Purpose 4.
  it('reads the list from origin/main alone, not from the working copy, this branch or a name like it', () => {
    approve([entry(OLD_SPEC)]);
    const own = [entry(OLD)];
    approve(own, 'refs/heads/origin/main');
    approve(own, 'refs/tags/origin/main');
    approve(own, 'refs/heads/other');
    const before = git('rev-parse', 'HEAD').trim();
    git('update-ref', 'refs/heads/work', git('rev-parse', 'refs/heads/other').trim());
    put(APPROVED_REMOVALS, JSON.stringify(own));
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
    expect(ask(`git rm ${OLD_SPEC}`)).toBeNull();
    git('update-ref', 'refs/heads/work', before);
    for (const ref of ['refs/heads/origin/main', 'refs/tags/origin/main', 'refs/heads/other']) git('update-ref', '-d', ref);
  });

  // Purpose 5.
  it('approves nothing with no origin/main, or no list there', () => {
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
    git('update-ref', '-d', 'refs/remotes/origin/main');
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
  });
  it.each([
    ['is not JSON', '[{'],
    ['is no list', JSON.stringify(entry(OLD))],
    ['has an entry with no ticket', [entry(OLD), entry(OLD_SPEC, { ticket: undefined })]],
    ['has an entry with no date', [entry(OLD), entry(OLD_SPEC, { approved: 'yes' })]],
    ['has an entry whose date is left out', [entry(OLD), entry(OLD_SPEC, { approved: undefined })]],
    ['has an entry whose date is no text', [entry(OLD), entry(OLD_SPEC, { approved: ['2026-12-26'] })]],
    ['names a file twice, once with an open date', [entry(OLD), entry(OLD, { approved: null })]],
    ['keeps a test in a file whose date is open', [entry(OLD, { kept: { in: OLD_SPEC, tests: ['works'] } }), entry(OLD_SPEC, { approved: null })]],
    ['has an empty entry', [entry(OLD), null]],
    ['has an entry that keeps no named test', [entry(OLD), entry(OLD_SPEC, { kept: { in: 'src/log/new.test.ts', tests: [] } })]],
    ['has a misspelt key', [entry(OLD), entry(OLD_SPEC, { keep: { in: 'src/log/new.test.ts', tests: ['a'] } })]],
    ['names a file twice', [entry(OLD), entry(OLD_SPEC), entry(OLD_SPEC)]],
    ['keeps a test in a file that is listed too', [entry(OLD), entry(OLD_SPEC, { kept: { in: OLD, tests: ['works'] } })]],
    ['keeps a test in the file that goes', [entry(OLD), entry(OLD_SPEC, { kept: { in: OLD_SPEC, tests: ['works'] } })]],
  ])('approves nothing when the list %s', (_name, list) => {
    approve(list);
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
  });

  // Purpose 8.
  it('an entry whose yes is still open approves nothing for its file, and leaves the others as they are', () => {
    approve([entry(OLD, { approved: null }), entry(OLD_SPEC)]);
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
    expect(ask(`git rm ${OLD} ${OLD_SPEC}`)).toBe(MESSAGE);
    expect(ask(`git rm ${OLD_SPEC}`)).toBeNull();
    const kept = { in: 'src/log/live.test.ts', tests: ['works'] };
    approve([entry(OLD, { kept })]);
    expect(ask(`git rm ${OLD}`)).toBeNull();
    approve([entry(OLD, { approved: null, kept })]);
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
  });

  // Purpose 9.
  it('takes a listed gallery picture, alone, beside a listed test file, and from its own folder', () => {
    approve([entry(OLD), entry(OLD_PICTURE)]);
    expect(ask(`git rm ${OLD_PICTURE}`)).toBeNull();
    expect(ask(`git rm ${OLD} ${OLD_PICTURE}`)).toBeNull();
    expect(ask('git rm phone-dark-old.png', join(dir, PICTURES))).toBeNull();
  });
  it('a picture that is not on the list blocks the whole command', () => {
    approve([entry(OLD), entry(OLD_PICTURE)]);
    expect(ask(`git rm ${LIVE_PICTURE}`)).toBe(MESSAGE);
    expect(ask(`git rm ${OLD_PICTURE} ${LIVE_PICTURE}`)).toBe(MESSAGE);
    expect(ask('git rm tests/layout/other.png')).toBe(MESSAGE);
  });
  it('a listed picture whose yes is still open stays', () => {
    approve([entry(OLD), entry(OLD_PICTURE, { approved: null })]);
    expect(ask(`git rm ${OLD_PICTURE}`)).toBe(MESSAGE);
    expect(ask(`git rm ${OLD}`)).toBeNull();
  });
  it.each([
    `rm ${OLD_PICTURE}`,
    `git rm -f ${OLD_PICTURE}`,
    `git rm ${PICTURES}`,
    `git rm ${PICTURES}/*.png`,
    `git rm ${OLD_PICTURE} && echo done`,
    `git mv ${OLD_PICTURE} ${PICTURES}/phone-dark-new.png`,
    `cp ${LIVE_PICTURE} ${OLD_PICTURE}`,
  ])('blocks %s, though the picture is on the list', (command) => {
    approve([entry(OLD_PICTURE)]);
    expect(ask(command)).toBe(MESSAGE);
  });
  it.each([
    ['a picture in another folder', entry('tests/layout/other.png')],
    ['a picture in a folder below', entry(`${PICTURES}/more/phone-dark-old.png`)],
    ['a pattern', entry(`${PICTURES}/*.png`)],
    ['another kind of file there', entry(`${PICTURES}/notes.md`)],
    ['a picture that keeps tests', entry(OLD_PICTURE, { kept: { in: 'src/log/live.test.ts', tests: ['works'] } })],
    ['tests kept in a picture', entry(OLD_SPEC, { kept: { in: OLD_PICTURE, tests: ['works'] } })],
  ])('approves nothing when the list names %s', (_name, faulty) => {
    approve([entry(OLD), faulty]);
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
  });

  // Purpose 6.
  it('with tests kept in another file, approves only while each of them stands there', () => {
    const kept = { in: 'src/log/new.test.ts', tests: ['keeps one', 'keeps two’s'] };
    approve([entry(OLD, { kept })]);
    expect(ask(`git rm ${OLD}`)).toBe(MESSAGE);
    for (const second of ["it.skip('keeps two’s', f);", "xit('keeps two’s', f);", "// it('keeps two’s', f);", "it('keeps two’s and more', f);"]) {
      put(kept.in, `it('keeps one', f);\n${second}\n`);
      expect(ask(`git rm ${OLD}`), second).toBe(MESSAGE);
    }
    put(kept.in, "it('keeps one', f);\n  it(\n    \"keeps two’s\", f);\n");
    expect(ask(`git rm ${OLD}`)).toBeNull();
    rmSync(join(dir, kept.in));
  });
  it('finds a kept layout test, a `test(` whose title is a template, as its source writes it', () => {
    const kept = { in: 'tests/layout/new.spec.ts', tests: ['fits (${size.width} px)'] };
    approve([entry(OLD_SPEC, { kept })]);
    put(kept.in, 'test(`fits (375 px)`, f);\n');
    expect(ask(`git rm ${OLD_SPEC}`)).toBe(MESSAGE);
    put(kept.in, 'for (const size of SIZES) {\n  test(`fits (${size.width} px)`, f);\n}\n');
    expect(ask(`git rm ${OLD_SPEC}`)).toBeNull();
    rmSync(join(dir, kept.in));
  });
});

// Purpose 7.
it('the refusal names the list, Francis’s yes and the reviewed pull request to main', () => {
  expect(MESSAGE).toContain(APPROVED_REMOVALS);
  expect(MESSAGE).toMatch(/Francis's yes to the exact list of files, then a reviewed pull request to main/);
});
it("the repository's own list can be read, and each file on it is on disk: the commit that deletes a file takes its entry out", () => {
  const list = readApproved(readFileSync(new URL('./approved-test-removals.json', import.meta.url), 'utf8'));
  expect(list).toBeDefined();
  const gone = list.map((one) => one.path).filter((path) => !existsSync(new URL(`../${path}`, import.meta.url)));
  expect(gone).toEqual([]);
});
