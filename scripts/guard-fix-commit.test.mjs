// Tests for the fix-branch commit check (scripts/guard-fix-commit.mjs): on a fix- branch the failing test lands in a
// commit before its fix (retro of the reader faults loop, finding 3).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { addsPlainTest, changedPromotedTest, decide, isSourceFile } from './guard-fix-commit.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const script = fileURLToPath(new URL('./guard-fix-commit.mjs', import.meta.url));

const FAILING = "it.fails('counts the lantern', () => { expect(1).toBe(2); });\n";
const PASSING = "it('counts the lantern', () => { expect(1).toBe(1); });\n";
const OTHER = "it('counts the rope', () => { expect(2).toBe(2); });\n";

describe('does a test file gain a plain test?', () => {
  // A new plain test is what the check looks for; a new .fails test is the ruled first step.
  it('says yes for a new plain test and no for a new .fails test', () => {
    expect(addsPlainTest('', PASSING)).toBe(true);
    expect(addsPlainTest('', FAILING)).toBe(false);
    expect(addsPlainTest(OTHER, OTHER + FAILING)).toBe(false);
  });

  // Removing .fails from a committed test is the ruled second step, not a new test.
  it('says no when a committed .fails test loses its mark', () => {
    expect(addsPlainTest(OTHER + FAILING, OTHER + PASSING)).toBe(false);
  });

  // A file it can't read for sure (an unclosed bracket) counts as adding one.
  it('says yes when the text cannot be read', () => {
    expect(addsPlainTest('', "it('x', () => {\n")).toBe(true);
  });
});

describe('does the fix change a committed .fails test beyond its mark?', () => {
  const REWRITTEN = "it('counts the lantern', () => { expect(2).toBe(2); });\n";

  // The ruled second step: only .fails goes.
  it('says no when only .fails is removed', () => {
    expect(changedPromotedTest(OTHER + FAILING, OTHER + "it('counts the lantern', () => { expect(1).toBe(2); });\n")).toBe(null);
  });

  // The fault of PR 1101's fix round: .fails removed and the expectation rewritten in the same commit.
  it('names the test when .fails is removed and its text changes', () => {
    expect(changedPromotedTest(OTHER + FAILING, OTHER + REWRITTEN)).toBe('counts the lantern');
  });

  // Nested in a describe, over several lines, test.fails, Windows line ends, a shared title: each read as it is.
  it('reads nested, multi-line, test.fails, CRLF and same-title tests', () => {
    const nested = "describe('rope', () => {\n  test.fails('ties', () => {\n    expect(1).toBe(2);\n  });\n});\n";
    const promoted = nested.replace('test.fails', 'test');
    expect(changedPromotedTest(nested, promoted)).toBe(null);
    expect(changedPromotedTest(nested, promoted.replace('toBe(2)', 'toBe(1)'))).toBe('ties');
    expect(changedPromotedTest(nested, promoted.replace(/\n/g, '\r\n'))).toBe(null);
    const twice = "describe('a', () => { it('ties', () => {}); });\ndescribe('b', () => { it.fails('ties', () => { expect(1).toBe(2); }); });\n";
    const twiceOk = twice.replace('it.fails', 'it');
    expect(changedPromotedTest(twice, twiceOk)).toBe(null);
    expect(changedPromotedTest(twice, twiceOk.replace('toBe(2)', 'toBe(1)'))).toBe('ties');
  });

  // A test still marked .fails, or one the commit removes, is not the second step (a renamed one: #1162, below).
  it('says no when the test keeps .fails or is gone', () => {
    expect(changedPromotedTest(FAILING, FAILING.replace('toBe(2)', 'toBe(3)'))).toBe(null);
    expect(changedPromotedTest(OTHER + FAILING, OTHER)).toBe(null);
  });
});

// #2853: a test whose title is a template or a variable has no title to pair it by, so its whole file must stay as it is.
describe('a .fails test whose title is not a plain string', () => {
  const LOOP =
    "for (const [says, count] of [['light', 1], ['none', 2]])\n" +
    '  it.fails(`the load says the suit ${says}`, () => {\n    expect(load(says)).toBe(count);\n  });\n';
  const OK = LOOP.replace('it.fails', 'it');
  // The refusal for the fix (code under src/ in the commit) and for a commit of tests alone.
  const judge = (before, after) =>
    [['src/a.ts', 'src/a.test.ts'], ['src/a.test.ts']].map((staged) =>
      decide({ branch: 'fix-1', merging: false, staged, textsOf: (path) => (path === 'src/a.test.ts' ? { before, after } : { before: '', after: '' }) }));
  const refused = (before, after) => judge(before, after).every((message) => message?.startsWith('Refused: src/a.test.ts'));

  // The fault of #2853: the ruled second step was refused, with the fix and alone.
  it('lets it lose only its mark', () => {
    expect(judge(OTHER + LOOP, OTHER + OK)).toEqual([null, null]);
    expect(judge(OTHER + LOOP, (OTHER + OK).replace(/\n/g, '\r\n'))).toEqual([null, null]);
    const byName = LOOP.replace('`the load says the suit ${says}`', 'says').replace('it.fails', 'test.fails');
    expect(judge(byName, byName.replace('test.fails', 'test'))).toEqual([null, null]);
    // Beside a plain title that loses its mark too, and one that keeps it.
    const kept = LOOP.replace('the load', 'the bag');
    expect(judge(FAILING + LOOP + kept, FAILING.replace('it.fails', 'it') + OK + kept)).toEqual([null, null]);
  });

  // The test itself weakened as it loses its mark: its expected value, a line of it, its title, its options.
  it('refuses any other change to the test', () => {
    expect(refused(LOOP, OK.replace('toBe(count)', 'toBeTruthy()'))).toBe(true);
    expect(refused(LOOP, OK.replace('    expect(load(says)).toBe(count);\n', ''))).toBe(true);
    expect(refused(LOOP, OK.replace('the load', 'a load'))).toBe(true);
    expect(refused(LOOP, OK.replace('`the load says the suit ${says}`', "'the load says the suit'"))).toBe(true);
    expect(refused(LOOP, OK.replace('}`, () =>', '}`, { skip: true }, () =>'))).toBe(true);
  });

  // The test's own text stays, and what it takes its values from changes: the loop's table, a helper, a skipped block.
  it('refuses a change around the test', () => {
    expect(refused(LOOP, OK.replace("['none', 2]", "['none', 0]"))).toBe(true);
    expect(refused(LOOP, OK.replace(", ['none', 2]", ''))).toBe(true);
    const helper = 'const load = (says) => real(says);\n';
    expect(refused(helper + LOOP, helper.replace('real(says)', '1') + OK)).toBe(true);
    expect(refused(LOOP, `/* ${OK} */`.replace('/* for', "it(name, () => {}); /* for"))).toBe(true);
    const block = (text, skip = '') => `describe${skip}('suits', () => {\n${text}});\n`;
    expect(refused(block(LOOP), block(OK, '.skip'))).toBe(true);
  });

  // Two such tests: one loses its mark by the rule, and the other is weakened, removed or copied under cover of it.
  it('refuses a second test changed beside one that only loses its mark', () => {
    const second = LOOP.replace('the load', 'the bag');
    const secondOk = second.replace('it.fails', 'it');
    expect(judge(LOOP + second, OK + secondOk)).toEqual([null, null]);
    expect(refused(LOOP + second, OK + secondOk.replace('toBe(count)', 'toBeTruthy()'))).toBe(true);
    expect(refused(LOOP + second, OK)).toBe(true);
    expect(refused(LOOP + second, secondOk + OK)).toBe(true);
    expect(judge(LOOP, LOOP + OK)[0]).toContain('adds a test without');
    expect(judge(OTHER, OTHER + OK)[0]).toContain('adds a test without');
  });

  // A `.fails` in a string or a comment is no mark of a test: to drop it there is a change.
  it('reads the mark at the test calls alone', () => {
    const quoting = LOOP.replace('toBe(count)', "toBe('it.fails(1)')");
    expect(refused(quoting, quoting.replaceAll('it.fails', 'it'))).toBe(true);
    expect(judge(quoting, quoting.replace('it.fails', 'it'))).toEqual([null, null]);
    const noted = '// it.fails( marks it\n' + LOOP;
    expect(refused(noted, noted.replaceAll('it.fails', 'it'))).toBe(true);
    expect(judge(noted, '// it.fails( marks it\n' + OK)).toEqual([null, null]);
  });

  // Review of #2853, finding 1: a new .fails test keeps the count of .fails tests, and hid a weakened one in a commit
  // of tests alone; so did a plain test taken out as the weakened one came in.
  it('refuses a weakened test beside a new .fails test', () => {
    const weak = OK.replace('toBe(count)', 'toBeTruthy()');
    const bag = LOOP.replace('the load', 'the bag');
    expect(refused(LOOP, weak + FAILING)).toBe(true);
    expect(refused(LOOP, weak + bag)).toBe(true);
    expect(refused(LOOP, weak.replace('`the load says the suit ${says}`', "'the load'") + bag)).toBe(true);
    expect(refused(bag.replace('it.fails', 'it') + LOOP, weak + FAILING)).toBe(true);
    expect(refused(bag.replace('it.fails', 'it') + LOOP, weak)).toBe(true);
    // Under the title of a .fails test that keeps its mark (the second review).
    expect(refused(FAILING + LOOP, FAILING + weak.replace('`the load says the suit ${says}`', "'counts the lantern'"))).toBe(true);
    // A changed test that keeps its mark, beside a changed plain one: nothing tells it from a weakened one.
    const both = bag.replace('it.fails', 'it') + LOOP;
    expect(refused(both, both.replaceAll('says', 'suit'))).toBe(true);
    // The first step stays free: a new .fails test, and a plain test of any title, beside one that keeps its mark.
    expect(judge(LOOP, LOOP + bag + FAILING)).toEqual([null, null]);
    expect(judge(LOOP, LOOP + bag.replace('it.fails', 'it'))[1]).toBeNull();
    expect(judge(LOOP, LOOP + PASSING)[1]).toBeNull();
    // A text it can't read for sure: refused with the fix, let through in a commit of tests alone, as for a plain title.
    expect(judge(LOOP, OK + "it('x', () => {\n").map((message) => message === null)).toEqual([false, true]);
  });

  // The worker reads what to put back, and is sent to the driver, to no branch.
  it('says that the rest of the file stays as committed', () => {
    for (const message of [...judge(LOOP, OK.replace("['none', 2]", "['none', 0]")), ...judge(LOOP, OK + LOOP.replace('the load', 'the bag'))]) {
      expect(message).toContain('Put the rest of the file back as committed');
      expect(message.trimEnd().endsWith('Stop and report to the driver, who names the branch.')).toBe(true);
    }
    expect(judge(OTHER, OTHER + PASSING)[0]).not.toContain('Put the rest of the file back');
  });
});

describe('the fix-branch commit check', () => {
  const texts = (map) => (path) => map[path] ?? { before: '', after: '' };

  // The clock-step retro, finding 1: the fix commit removes .fails and also rewrites the test.
  it('refuses a fix commit that rewrites the committed failing test', () => {
    const message = decide({
      branch: 'fix-1101-review',
      merging: false,
      staged: ['src/a.ts', 'src/a.test.ts'],
      textsOf: texts({ 'src/a.test.ts': { before: OTHER + FAILING, after: OTHER + "it('counts the lantern', () => { expect(3).toBe(3); });\n" } }),
    });
    expect(message).toContain('"counts the lantern"');
    expect(message).toContain('changes nothing else');
  });

  // Review of #1125, finding 2: the fix committed alone first, then a commit of tests alone rewrites the failing test.
  it('refuses the rewrite in a commit of tests alone, and in a fix outside src/', () => {
    const rewritten = { before: OTHER + FAILING, after: OTHER + "it('counts the lantern', () => { expect(3).toBe(3); });\n" };
    expect(decide({ branch: 'fix-1', merging: false, staged: ['src/a.test.ts'], textsOf: texts({ 'src/a.test.ts': rewritten }) })).toContain('changes the test');
    expect(decide({ branch: 'fix-1', merging: false, staged: ['scripts/a.mjs', 'scripts/a.test.mjs'], textsOf: texts({ 'scripts/a.test.mjs': rewritten }) })).toContain('changes the test');
    expect(decide({ branch: 'fix-1', merging: true, staged: ['src/a.test.ts'], textsOf: texts({ 'src/a.test.ts': rewritten }) })).toBeNull();
  });

  // #1162: the .fails test renamed and rewritten in one step, in a commit with no source change: no title pairs them.
  it('refuses a .fails test renamed as its mark is dropped, in a commit of tests alone', () => {
    const judge = (before, after, more = {}) =>
      decide({ branch: 'fix-1', merging: false, staged: ['src/a.test.ts'], textsOf: texts({ 'src/a.test.ts': { before, after } }), ...more });
    const renamed = "it('counts the lamp', () => { expect(3).toBe(3); });\n";
    const message = judge(OTHER + FAILING, OTHER + renamed);
    expect(message).toContain('src/a.test.ts drops a `.fails` test');
    expect(message.trimEnd().endsWith('Stop and report to the driver, who names the branch.')).toBe(true);
    expect(judge(OTHER + FAILING, OTHER + renamed, { merging: true })).toBeNull();
    expect(judge(OTHER + FAILING, OTHER + renamed, { branch: 'tests-lamp' })).toBeNull();
    // A plain test that was never .fails may take a new title; so may a .fails test that keeps its mark.
    expect(judge(OTHER + FAILING, OTHER.replace('rope', 'cord') + FAILING)).toBeNull();
    expect(judge(OTHER + FAILING, OTHER + FAILING.replace('lantern', 'lamp'))).toBeNull();
    // The ruled second step, and a .fails test taken out, add no plain title.
    expect(judge(OTHER + FAILING, OTHER + FAILING.replace('it.fails', 'it'))).toBeNull();
    expect(judge(OTHER + FAILING, OTHER)).toBeNull();
  });

  // The fault the retro found: the new test and the fix in one commit on a fix- branch.
  it('refuses a plain new test with a change under src/ on a fix- branch', () => {
    const message = decide({
      branch: 'fix-560-rules-count',
      merging: false,
      staged: ['src/a.ts', 'src/a.test.ts'],
      textsOf: texts({ 'src/a.test.ts': { before: OTHER, after: OTHER + PASSING } }),
    });
    expect(message).toContain('src/a.test.ts');
    expect(message).toContain('bq-6');
  });

  // PR 973's fix worker read "A test-only correction goes on a branch not named fix-" as a way out, and put code on
  // review-973-tests (dungeon turn retro, finding 5): both refusals now send the worker to the driver, and to no branch.
  it('sends a blocked worker to the driver, never to another branch', () => {
    const plain = decide({ branch: 'fix-1', merging: false, staged: ['src/a.ts', 'src/a.test.ts'], textsOf: texts({ 'src/a.test.ts': { before: OTHER, after: OTHER + PASSING } }) });
    const rewritten = decide({ branch: 'fix-1', merging: false, staged: ['src/a.test.ts'], textsOf: texts({ 'src/a.test.ts': { before: OTHER + FAILING, after: OTHER + "it('counts the lantern', () => { expect(3).toBe(3); });\n" } }) });
    for (const message of [plain, rewritten]) {
      expect(message.trimEnd().endsWith('Stop and report to the driver, who names the branch.')).toBe(true);
      expect(message).not.toMatch(/branch not named fix-/);
    }
  });

  // The ruled second step, tests alone, a test-only correction on another branch, and a merge all go through.
  it('lets through the ruled steps, tests alone, other branches and merges', () => {
    const fix = { 'src/a.test.ts': { before: OTHER + FAILING, after: OTHER + FAILING.replace('it.fails', 'it') } };
    const plain = { 'src/a.test.ts': { before: OTHER, after: OTHER + PASSING } };
    const both = ['src/a.ts', 'src/a.test.ts'];
    expect(decide({ branch: 'fix-1', merging: false, staged: both, textsOf: texts(fix) })).toBeNull();
    expect(decide({ branch: 'fix-1', merging: false, staged: ['src/a.test.ts'], textsOf: texts(plain) })).toBeNull();
    expect(decide({ branch: 'tests-chrome-borders', merging: false, staged: both, textsOf: texts(plain) })).toBeNull();
    expect(decide({ branch: 'fx-573-case', merging: false, staged: both, textsOf: texts(plain) })).toBeNull();
    expect(decide({ branch: 'fix-1', merging: true, staged: both, textsOf: texts(plain) })).toBeNull();
  });

  // Only code under src/ counts as the fix: a script or a doc beside the test does not.
  it('counts only non-test files under src/ as a fix', () => {
    expect(isSourceFile('src/core/undo.ts')).toBe(true);
    expect(isSourceFile('src/core/undo.test.ts')).toBe(false);
    expect(isSourceFile('scripts/x.mjs')).toBe(false);
    expect(isSourceFile('README.md')).toBe(false);
  });
});

describe('the check in a real repository', () => {
  let dir;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid',
  });
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const write = (path, text) => {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const run = (extra = {}) => spawnSync(process.execPath, [script], { cwd: dir, env: { ...env, ...extra }, encoding: 'utf8' });

  // #1579: a test file renamed in the commit is compared with its text under the old name: its plain tests are not new,
  // and a .fails test in it still may lose only its mark.
  it('reads the old name of a test file the commit renames', () => {
    dir = mkdtempSync(join(tmpdir(), 'guard-fix-commit-'));
    git('init', '-q', '-b', 'main');
    write('src/a.ts', 'export const a = 1;\n');
    // Long enough for git to read the changed file as renamed (half its lines or more kept).
    const kept = OTHER + OTHER.replace('rope', 'chalk') + OTHER.replace('rope', 'oil');
    write('src/a.test.ts', kept + FAILING);
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    git('checkout', '-q', '-b', 'fix-9-lantern');
    git('mv', 'src/a.test.ts', 'src/b.test.ts');
    write('src/a.ts', 'export const a = 2;\n');
    git('add', '.');
    expect(run().status).toBe(0);
    write('src/b.test.ts', kept + PASSING);
    git('add', '.');
    const rewritten = run();
    expect(rewritten.status).toBe(1);
    expect(rewritten.stderr).toContain('src/b.test.ts removes `.fails` from "counts the lantern"');
  });

  // The staged files and the last commit are read from git itself; a merge (a clean one: git merge's hook has
  // GIT_REFLOG_ACTION "merge …" and no MERGE_HEAD yet; one after a conflict: MERGE_HEAD) is let through.
  it('refuses the folded commit and lets the same change through during a merge', () => {
    dir = mkdtempSync(join(tmpdir(), 'guard-fix-commit-'));
    git('init', '-q', '-b', 'main');
    write('src/a.ts', 'export const a = 1;\n');
    write('src/a.test.ts', OTHER);
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    git('checkout', '-q', '-b', 'fix-9-lantern');
    write('src/a.ts', 'export const a = 2;\n');
    write('src/a.test.ts', OTHER + PASSING);
    git('add', '.');
    const refused = run();
    expect(refused.status).toBe(1);
    expect(refused.stderr).toContain('src/a.test.ts');
    expect(run({ GIT_REFLOG_ACTION: 'merge fix-9-other' }).status).toBe(0);
    writeFileSync(join(dir, '.git', 'MERGE_HEAD'), `${git('rev-parse', 'HEAD').trim()}\n`);
    expect(run().status).toBe(0);
  });
});
