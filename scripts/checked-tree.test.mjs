// Tests for the checked tree (scripts/checked-tree.mjs) through the real git hooks (.githooks/), in a throwaway
// repository whose other hook scripts and `npm run check` are stand-ins that only note that they ran.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { reflogMergeNames, untrackedThatCount, withoutTrailer } from './checked-tree.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

/**
 * A repository on branch `int` with the real hooks, checked-tree and github-check scripts, and stand-ins for the rest.
 * `onGitHub` is the switch of the checks on GitHub in it, whatever the real one says; off unless a test turns it on.
 */
function repo({ onGitHub: switchedOn = false } = {}) {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'checked-tree-')));
  const dir = join(root, 'repo');
  const log = join(root, 'check.log');
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
    CHECK_LOG: log,
    CLAUDE_CODE_REMOTE: 'true',
    PATH: `${join(root, 'bin')}:${process.env.PATH}`,
    GH_RUNS: join(root, 'runs.json'),
  });
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  // A stand-in for `gh`: it notes the call, then answers from GH_RUNS, a list of [commit, result of its full check, or of
  // its five repeats when the third entry is 'repeats']; with no such file it fails, as with no network.
  mkdirSync(join(root, 'bin'));
  writeFileSync(
    join(root, 'bin', 'gh'),
    `#!/usr/bin/env node
const { appendFileSync, readFileSync } = require('node:fs');
appendFileSync(process.env.CHECK_LOG, 'gh\\n');
const runs = JSON.parse(readFileSync(process.env.GH_RUNS, 'utf8'));
const path = process.argv[3];
const jobs = {
  check: ['check', 'check part static', 'check part tests 1/3', 'check part tests 2/3', 'check part tests 3/3'],
  repeats: ['repeat 1/5', 'repeat 2/5', 'repeat 3/5', 'repeat 4/5', 'repeat 5/5'],
};
const run = /runs\\/(\\d+)\\/jobs/.exec(path);
const [, workflow] = /workflows\\/(\\w+)\\.yml/.exec(path) ?? [];
console.log(JSON.stringify(run
  ? { jobs: jobs[runs[run[1]][2] ?? 'check'].map((name) => ({ name, status: 'completed', conclusion: runs[run[1]][1] })) }
  : { workflow_runs: runs.flatMap(([head_sha, , of = 'check'], id) => (of === workflow ? [{ id, head_sha, event: 'workflow_dispatch', status: 'completed' }] : [])) }));
`,
  );
  chmodSync(join(root, 'bin', 'gh'), 0o755);
  const switched = readFileSync(here('./github-check.mjs'), 'utf8').replace(/export const ON_GITHUB = \w+;/, `export const ON_GITHUB = ${switchedOn};`);
  writeFileSync(join(dir, 'scripts', 'github-check.mjs'), switched);
  cpSync(here('../.githooks'), join(dir, '.githooks'), { recursive: true });
  for (const hook of ['pre-commit', 'pre-merge-commit', 'commit-msg']) chmodSync(join(dir, '.githooks', hook), 0o755);
  for (const name of ['checked-tree.mjs', 'staged-only.mjs', 'github-repeats.mjs']) cpSync(here(`./${name}`), join(dir, 'scripts', name));
  // The repository's own .gitignore: what it leaves untracked decides whether a commit gets its trailer.
  cpSync(here('../.gitignore'), join(dir, '.gitignore'));
  for (const name of ['check-names.mjs', 'guard-fix-commit.mjs']) writeFileSync(join(dir, 'scripts', name), '');
  // The five migration checks run on a skipped merge too: they note that they ran.
  for (const name of ['migration-stamp-order.mjs', 'migration-realtime-writes.mjs', 'migration-btrim.mjs', 'migration-place-chain.mjs', 'migration-list-order.mjs'])
    writeFileSync(join(dir, 'scripts', name), "import { appendFileSync } from 'node:fs';\nappendFileSync(process.env.CHECK_LOG, 'migrations\\n');\n");
  // The repeat's stand-in notes its arguments, so a test can tell the changed-tests run from the related run.
  writeFileSync(join(dir, 'scripts', 'test-repeat.mjs'), "import { appendFileSync } from 'node:fs';\nappendFileSync(process.env.CHECK_LOG, `repeat ${process.argv.slice(2).join(' ')}\\n`);\n");
  writeFileSync(join(dir, 'scripts', 'docs-only.mjs'), "console.log(process.env.DOCS_ONLY ? 'docs' : 'code');\n");
  const note = (what) => `node -e "require('fs').appendFileSync(process.env.CHECK_LOG, '${what}\\n')"`;
  // The quick check's stand-in notes its arguments too.
  const quick = `${note('quick')} && node -e "require('fs').appendFileSync(process.env.CHECK_LOG, 'quick args:' + process.argv.slice(1).join(' ') + '\\n')" --`;
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { check: note('check'), 'check:quick': quick, 'docs:check': note('docs') } }));
  // stderr is kept: a hook's "No Checked-tree trailer…" line must not reach the full check's output, where the check
  // slot takes a lost trailer's reason from the first such line.
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q', '-b', 'int');
  git('add', '.');
  git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'start');
  git('config', 'core.hooksPath', '.githooks');
  const count = (what) => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l === what).length : 0);
  const checks = () => count('check');
  const repeatLines = () => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('repeat')) : []);
  const repeats = () => repeatLines().length;
  /** The arguments of the last repeat run. */
  const repeatArgs = () => repeatLines().at(-1)?.slice('repeat '.length);
  const migrationChecks = () => count('migrations');
  const write = (name, text) => writeFileSync(join(dir, name), text);
  // Runs git and returns what it and its hooks printed, both streams.
  const run = (extra, ...args) => {
    const result = spawnSync('git', args, { cwd: dir, env: { ...env, ...extra }, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stdout}${result.stderr}`);
    return result.stdout + result.stderr;
  };
  const trailer = (ref) => git('log', '-1', '--format=%(trailers:key=Checked-tree,valueonly)', ref).trim();
  // Runs git and returns its exit code, for a step expected to fail.
  const status = (...args) => spawnSync('git', args, { cwd: dir, env, encoding: 'utf8' }).status;
  /** Sets what GitHub answers: a list of [commit, result], each with 'repeats' after it for the five repeats. */
  const onGitHub = (...runs) => writeFileSync(env.GH_RUNS, JSON.stringify(runs));
  return { git, run, status, write, checks, repeats, repeatArgs, migrationChecks, trailer, count, onGitHub };
}

// The hooks are shell scripts with a POSIX shell's paths, as in scripts/check-slot.test.mjs; each test runs a dozen
// git and node processes, so it gets more than the default 15 s.
describe.skipIf(process.platform === 'win32')('the checked tree', { timeout: 60_000 }, () => {
  // A commit that passed the full check carries its tree as a trailer.
  it('writes the trailer Checked-tree with the tree of a fully checked commit', () => {
    const { git, write, checks, trailer } = repo();
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    expect(checks()).toBe(1);
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // A merge whose tree equals a checked tip's tree skips the full check, and its own commit carries the trailer.
  // The repeat still runs on it, on the changed test files only (dungeon turn retro, finding 3).
  it('skips the full check on a merge whose tree is the checked tip of the merged branch', () => {
    const { git, run, write, checks, repeats, repeatArgs, migrationChecks, trailer } = repo();
    // As in every clone: without origin/main nobody can tell which merges a branch brings, so its runs count as owed.
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-qb', 'ticket');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    git('checkout', '-q', 'int');
    const out = run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'ticket');
    expect(out).toMatch(/Full check skipped/);
    expect(checks()).toBe(1);
    expect(repeats()).toBe(1);
    expect(repeatArgs()).toBe('--staged');
    expect(migrationChecks()).toBe(5);
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // A merge with a conflict, fixed by taking the checked tip's side whole, is committed through pre-commit with
  // MERGE_HEAD written: it skips the full check the same way.
  it('skips the full check on a conflict fix whose tree is the checked tip', () => {
    const { git, run, status, write, checks, trailer } = repo();
    write('a.txt', 'base');
    git('add', 'a.txt');
    git('commit', '-qm', 'base');
    git('checkout', '-qb', 'ticket');
    write('a.txt', 'ticket');
    git('commit', '-qam', 'ticket');
    git('checkout', '-q', 'int');
    write('a.txt', 'int');
    git('commit', '-qam', 'int');
    expect(checks()).toBe(3);
    // With the test's own identity: a machine with none (CI) would refuse the merge before it starts.
    expect(status('merge', '--no-ff', 'ticket')).not.toBe(0);
    expect(git('rev-parse', '-q', '--verify', 'MERGE_HEAD')).not.toBe('');
    git('checkout', '--theirs', 'a.txt');
    git('add', 'a.txt');
    expect(run({}, 'commit', '--no-edit')).toMatch(/Full check skipped/);
    expect(checks()).toBe(3);
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // `git commit -a` commits through a temporary index; the trailer names the tree committed.
  it('writes the trailer for the tree a commit -a commits', () => {
    const { git, write, trailer } = repo();
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    write('a.txt', 'changed');
    git('commit', '-qam', 'changed');
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // An untracked Markdown file in a folder took part in the check (docs:check reads it), so no trailer, said in a line.
  it('writes no trailer when an untracked Markdown file sits in a folder', () => {
    const { git, run, write, trailer } = repo();
    mkdirSync(join(root, 'repo', 'docs'));
    write('docs/new-spec.md', 'not added');
    write('a.txt', 'a');
    git('add', 'a.txt');
    expect(run({}, 'commit', '-qm', 'a')).toMatch(/No Checked-tree trailer for this commit: an untracked file \(docs\/new-spec\.md\)/);
    expect(trailer('HEAD')).toBe('');
  });

  // A builder in a second worktree links node_modules into it: that link is ignored like the folder, so the commit
  // keeps its trailer and its merge skips the full check (log words, the rest retro, finding 2: LW8 and LW9 lost it).
  it('writes the trailer when node_modules is a linked folder', () => {
    const { git, run, write, trailer } = repo();
    mkdirSync(join(root, 'modules'));
    symlinkSync(join(root, 'modules'), join(root, 'repo', 'node_modules'));
    write('a.txt', 'a');
    git('add', 'a.txt');
    expect(run({}, 'commit', '-qm', 'a')).not.toMatch(/No Checked-tree trailer/);
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // The linked node_modules does not hide another untracked file: that one still withholds the trailer.
  it('writes no trailer when another untracked file sits beside a linked node_modules', () => {
    const { git, run, write, trailer } = repo();
    mkdirSync(join(root, 'modules'));
    symlinkSync(join(root, 'modules'), join(root, 'repo', 'node_modules'));
    write('stray.txt', 'not added');
    write('a.txt', 'a');
    git('add', 'a.txt');
    expect(run({}, 'commit', '-qm', 'a')).toMatch(/No Checked-tree trailer for this commit: an untracked file \(stray\.txt\)/);
    expect(trailer('HEAD')).toBe('');
  });

  // A merge that makes a new tree (the target branch moved on) runs the full check, and the related tests' repeat.
  // The race guard: a new tree keeps the related run.
  it('runs the full check on a merge that makes a new tree', () => {
    const { git, run, write, checks, repeats, repeatArgs } = repo();
    git('checkout', '-qb', 'ticket');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    git('checkout', '-q', 'int');
    write('b.txt', 'b');
    git('add', 'b.txt');
    git('commit', '-qm', 'b');
    expect(checks()).toBe(2);
    expect(run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'ticket')).not.toMatch(/Full check skipped/);
    expect(checks()).toBe(3);
    expect(repeats()).toBe(1);
    expect(repeatArgs()).toBe('--related --staged');
  });

  // A tip with no trailer (committed with the hooks off) runs the full check on its merge.
  it('runs the full check when the merged tip has no trailer', () => {
    const { git, run, write, checks } = repo();
    git('checkout', '-qb', 'ticket');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'a');
    git('checkout', '-q', 'int');
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'ticket');
    expect(checks()).toBe(1);
  });

  // A tip whose trailer names another tree runs the full check on its merge.
  it('runs the full check when the trailer names another tree', () => {
    const { git, run, write, checks } = repo();
    const other = git('rev-parse', 'HEAD^{tree}');
    git('checkout', '-qb', 'ticket');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', `a\n\nChecked-tree: ${other}`);
    git('checkout', '-q', 'int');
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'ticket');
    expect(checks()).toBe(1);
  });

  // A trailer typed by hand is dropped, and a docs-only commit (no full check) gets none.
  it('drops a hand-typed trailer and writes none on a docs-only commit', () => {
    const { git, run, write, checks, trailer } = repo();
    write('notes.md', 'n');
    git('add', 'notes.md');
    run({ DOCS_ONLY: '1' }, 'commit', '-qm', `notes\n\nChecked-tree: ${git('write-tree')}`);
    expect(checks()).toBe(0);
    expect(trailer('HEAD')).toBe('');
  });

  // A check run while the folder holds an unstaged change checked other files, so the commit gets no trailer.
  it('writes no trailer when the folder differs from what is committed', () => {
    const { git, write, trailer } = repo();
    write('a.txt', 'a');
    git('add', 'a.txt');
    write('a.txt', 'changed after staging');
    git('commit', '-qm', 'a');
    expect(trailer('HEAD')).toBe('');
  });

  // Purpose: with the switch off, a branch may still owe its runs, so the slot is still told that a merge into a loop's
  // branch needs --no-ff (a fast-forward would run no hook and drop them); a branch outside the loops needs none.
  it.each([true, false])('covers the branches of the loops against a fast-forward, the switch on: %s', (onGitHub) => {
    const { git } = repo({ onGitHub });
    const covers = (branch) => {
      git('checkout', '-q', '-b', branch);
      return spawnSync('node', ['scripts/github-check.mjs', 'covers'], { cwd: git('rev-parse', '--show-toplevel') }).status;
    };
    expect(['bog-loop', 'bog-loop-107-lamp', 'claude/bog', 'fix-107-lamp'].map(covers)).toEqual([0, 0, 1, 1]);
  });

  // Purpose: with the switch off, a ticket branch gets the full check, and GitHub is not asked.
  it('runs the full check on every branch while the checks on GitHub are off', () => {
    const { git, write, checks, count } = repo();
    git('checkout', '-qb', 'bog-loop-107-lamp');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    expect([checks(), count('quick'), count('gh')]).toEqual([1, 0, 0]);
  });

  // Purpose: only a numbered ticket branch in a cloud session gets the quick check, and no trailer; an integration
  // branch, a name whose number is no ticket's and a fault's branch get the full check. A commit (not a merge) under a
  // name that is no ticket branch's says which name to give it.
  it('runs the quick check on ticket branches in the cloud, and the full check elsewhere', () => {
    const { git, run, write, checks, count, trailer } = repo({ onGitHub: true });
    const commitOn = (branch, name, extra = {}) => {
      git('checkout', '-q', '-B', branch);
      write(name, name);
      git('add', name);
      return run(extra, 'commit', '-qm', name);
    };
    expect(commitOn('bog-loop-107-lamp', 'a.txt')).toMatch(/No Checked-tree trailer for this commit: it gets the quick check only/);
    expect([checks(), count('quick'), trailer('HEAD')]).toEqual([0, 1, '']);
    commitOn('bog-loop-107-lamp', 'b.txt', { CLAUDE_CODE_REMOTE: '' });
    commitOn('bog-loop', 'c.txt');
    expect(commitOn('mist-loop-107b', 'd.txt')).toMatch(/"mist-loop-107b" is not the name of a ticket branch/);
    expect(commitOn('fix-107-lamp', 'e.txt')).not.toMatch(/is not the name of a ticket branch/);
    expect([checks(), count('quick')]).toEqual([4, 1]);
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
    // A merge that makes a new tree gets the full check too, and no word about the name.
    git('checkout', '-q', 'HEAD~1');
    commitOn('mist-loop', 'f.txt');
    const before = checks();
    expect(run({}, 'merge', '--no-ff', '-m', 'merge', 'fix-107-lamp')).not.toMatch(/is not the name of a ticket branch/);
    expect(checks() - before).toBe(1);
  });

  // Purpose: the quick check reads the folder, so on a ticket branch a commit is refused, before the quick check, while
  // the folder holds a change or a file that the commit does not; a note at the top is let through, and `git commit -a`
  // is read by the index it makes (#1927: two commits passed with a correction left on disk).
  it('refuses a quick-checked commit whose folder differs from what is staged', () => {
    const { git, status, write, count } = repo({ onGitHub: true });
    git('checkout', '-q', '-b', 'bog-loop-107-lamp');
    const quick = () => count('quick');
    write('a.txt', 'staged\n');
    git('add', 'a.txt');
    write('a.txt', 'corrected on disk\n');
    expect([status('commit', '-qm', 'half'), quick()]).toEqual([1, 0]);
    expect([status('commit', '-qam', 'whole'), quick()]).toEqual([0, 1]);
    write('b.txt', 'b\n');
    git('add', 'b.txt');
    write('left-out.txt', 'not in git\n');
    write('pr-text.md', 'a note\n');
    expect([status('commit', '-qm', 'b'), quick()]).toEqual([1, 1]);
    git('add', 'left-out.txt');
    expect([status('commit', '-qm', 'b'), quick()]).toEqual([0, 2]);
  });

  // Purpose: on a ticket branch the quick check is told of a merge, with or without a conflict, and only of a merge.
  it('tells the quick check when the commit is a merge', () => {
    const { git, run, status, write, checks, count } = repo({ onGitHub: true });
    const commitOn = (branch, name, text) => {
      git('checkout', '-q', '-B', branch, 'int');
      write(name, text);
      git('add', name);
      git('commit', '-qm', name);
    };
    const told = () => [count('quick args:'), count('quick args:--merge')];
    commitOn('bog-loop-108-rope', 'b.txt', 'b');
    commitOn('bog-loop-109-bell', 'a.txt', 'other');
    commitOn('bog-loop-107-lamp', 'a.txt', 'a');
    expect(told()).toEqual([3, 0]);
    run({}, 'merge', '--no-ff', '-m', 'join', 'bog-loop-108-rope');
    expect(told()).toEqual([3, 1]);
    expect(status('merge', '--no-ff', '-m', 'join', 'bog-loop-109-bell')).not.toBe(0);
    write('a.txt', 'both');
    git('add', 'a.txt');
    git('commit', '-qm', 'join');
    expect(told()).toEqual([3, 2]);
    expect(checks()).toBe(0);
  });

  // Purpose: a merge into the loop's branch skips the full check only for a green GitHub check on that exact commit.
  it("skips the full check on a merge of a cloud ticket only when GitHub's check of that commit is green", () => {
    const { git, run, write, checks, count, repeatArgs, migrationChecks, trailer, onGitHub } = repo({ onGitHub: true });
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-qb', 'bog-loop');
    const start = git('rev-parse', 'HEAD');
    git('checkout', '-qb', 'bog-loop-107-lamp');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    const tip = git('rev-parse', 'HEAD');
    const merge = () => {
      git('checkout', '-q', 'bog-loop');
      git('reset', '-q', '--hard', start);
      const before = checks();
      const out = run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'bog-loop-107-lamp');
      return { out, full: checks() - before };
    };
    expect(merge().full, 'GitHub gives no answer').toBe(1);
    onGitHub();
    expect(merge().full, 'no run').toBe(1);
    onGitHub([start, 'success']);
    expect(merge().full, 'a run on another commit').toBe(1);
    onGitHub([tip, 'failure']);
    expect(merge().full, 'a red run').toBe(1);
    expect(migrationChecks()).toBe(0);
    onGitHub([tip, 'success']);
    const known = merge();
    expect(known.full).toBe(0);
    expect(known.out).toMatch(/Full check skipped/);
    expect([migrationChecks(), repeatArgs(), count('quick')]).toEqual([5, '--staged', 1]);
    expect(trailer('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // Purpose: the hook's order on a ticket branch: docs only, then a known tree, then the quick check. A docs-only commit
  // runs the docs check alone; a merge of a green ticket is known, so it runs no quick check; a red one runs it.
  it('asks for docs only, then a known tree, then the quick check, on a ticket branch', () => {
    const { git, run, write, checks, count, onGitHub } = repo({ onGitHub: true });
    git('checkout', '-qb', 'bog-loop-107-lamp');
    write('notes.md', 'n');
    git('add', 'notes.md');
    run({ DOCS_ONLY: '1' }, 'commit', '-qm', 'notes');
    expect([count('docs'), count('quick'), checks()]).toEqual([1, 0, 0]);
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    const tip = git('rev-parse', 'HEAD');
    for (const [result, branch, quick] of [['success', 'bog-loop-108-rope', 1], ['failure', 'bog-loop-109-bell', 2]]) {
      onGitHub([tip, result]);
      git('checkout', '-q', '-b', branch, 'int');
      run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'bog-loop-107-lamp');
      expect([count('quick'), checks()], result).toEqual([quick, 0]);
    }
    // The green merge again, now read as docs only: the docs check answers before the known tree does.
    onGitHub([tip, 'success']);
    git('checkout', '-q', '-b', 'bog-loop-110-door', 'int');
    expect(run({ DOCS_ONLY: '1' }, 'merge', '--no-ff', '-m', 'merge ticket', 'bog-loop-107-lamp')).not.toMatch(/Full check skipped/);
    expect([count('docs'), count('quick'), checks()]).toEqual([2, 2, 0]);
  });

  // Purpose: a green ticket does not vouch for a merge that makes a new tree, nor for a merge into a branch that is
  // neither an integration branch nor a ticket branch.
  it("runs the full check on a new tree, and on a merge outside the loops' branches, whatever GitHub says", () => {
    const { git, run, write, checks, count, onGitHub } = repo({ onGitHub: true });
    git('checkout', '-qb', 'bog-loop-107-lamp');
    write('a.txt', 'a');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    onGitHub([git('rev-parse', 'HEAD'), 'success']);
    git('checkout', '-q', '-b', 'claude/bog', 'int');
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'bog-loop-107-lamp');
    expect([checks(), count('gh')]).toEqual([1, 0]);
    git('checkout', '-q', '-b', 'bog-loop', 'int');
    write('b.txt', 'b');
    git('add', 'b.txt');
    git('commit', '-qm', 'b');
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'bog-loop-107-lamp');
    expect([checks(), count('gh')]).toEqual([3, 0]);
  });

  /** scene-build moved on, with a ticket branch `scene-107-lamp` cut before that. */
  function scene() {
    const ctx = repo({ onGitHub: true });
    const { git, write } = ctx;
    const commit = (name) => {
      write(name, name);
      git('add', name);
      git('commit', '-qm', name);
    };
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-qb', 'scene-build');
    git('checkout', '-qb', 'scene-107-lamp');
    commit('a.txt');
    git('checkout', '-q', 'scene-build');
    commit('b.txt');
    return { ...ctx, commit, start: git('rev-parse', 'HEAD') };
  }

  // Purpose: a cloud ticket branch takes its integration branch's tip in with no repeat (#1913), and says the five are
  // owed; the merge into the integration branch, its full check green on GitHub, then goes without repeats only when that
  // exact commit has its five green runs there. With no run, a red run or another commit's run, the related tests run 5
  // times here.
  it("leaves a ticket's repeats to GitHub, and asks for them at the integration branch", () => {
    const { git, run, checks, repeats, repeatArgs, onGitHub, start } = scene();
    git('checkout', '-q', 'scene-107-lamp');
    const taken = run({}, 'merge', '--no-ff', '-m', 'take the tip in', 'scene-build');
    expect(taken).toMatch(/five repeat runs of this merge are owed/);
    expect([checks(), repeats()]).toEqual([1, 0]);
    const tip = git('rev-parse', 'HEAD');
    const merge = () => {
      git('checkout', '-q', 'scene-build');
      git('reset', '-q', '--hard', start);
      const before = repeats();
      const out = run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'scene-107-lamp');
      expect(out).toMatch(/Full check skipped/);
      return { out, args: repeats() > before ? repeatArgs() : 'none' };
    };
    const check = [tip, 'success'];
    for (const [why, ...runs] of [
      ['no run'],
      ['a red run', [tip, 'failure', 'repeats']],
      ['a cancelled run', [tip, 'cancelled', 'repeats']],
      ['a run on another commit', [start, 'success', 'repeats']],
    ]) {
      onGitHub(check, ...runs);
      expect(merge().args, why).toBe('--related --staged');
    }
    onGitHub(check, [tip, 'success', 'repeats']);
    const proved = merge();
    expect(proved.args).toBe('none');
    expect(proved.out).toMatch(/Repeat runs skipped/);
    expect(checks()).toBe(1);
  });

  // Purpose: a cloud ticket takes the tip in with the quick check alone (#1918). The merge into its integration branch
  // then needs two proofs on that exact commit, and each one that is missing runs here: the full check with no green
  // GitHub check, the related tests with no green five. The five alone never stand for the full check, which also reads
  // types, lint and the build. On the PC a cloud ticket's proof is not taken: both run.
  it('asks for both proofs at the integration branch', () => {
    const { git, run, checks, count, repeats, repeatArgs, onGitHub, start } = scene();
    git('checkout', '-q', 'scene-107-lamp');
    const [full, quick] = [checks(), count('quick')];
    run({}, 'merge', '--no-ff', '-m', 'take the tip in', 'scene-build');
    expect([checks() - full, count('quick') - quick, repeats()]).toEqual([0, 1, 0]);
    const tip = git('rev-parse', 'HEAD');
    const check = [tip, 'success'];
    const five = [tip, 'success', 'repeats'];
    for (const [why, runs, ranFull, ranRepeats, env = {}] of [
      ['neither', [], 1, '--related --staged'],
      ['the five only', [five], 1, '--related --staged'],
      ['the full check only', [check], 0, '--related --staged'],
      ['a red full check', [[tip, 'failure'], five], 1, '--related --staged'],
      ['both', [check, five], 0, 'none'],
      ['both, on the PC', [check, five], 1, '--related --staged', { CLAUDE_CODE_REMOTE: '' }],
    ]) {
      onGitHub(...runs);
      git('checkout', '-q', 'scene-build');
      git('reset', '-q', '--hard', start);
      const before = [checks(), repeats()];
      run(env,'merge', '--no-ff', '-m', 'merge ticket', 'scene-107-lamp');
      expect([checks() - before[0], repeats() > before[1] ? repeatArgs() : 'none'], why).toEqual([ranFull, ranRepeats]);
    }
  });

  // Purpose: five green runs on the ticket do not vouch for a new tree: scene-build moved on again, so the full check
  // and the related tests run here.
  it('repeats the related tests on a new tree in scene-build, whatever GitHub says', () => {
    const { git, run, checks, repeatArgs, onGitHub } = scene();
    const tip = git('rev-parse', 'scene-107-lamp');
    onGitHub([tip, 'success'], [tip, 'success', 'repeats']);
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'scene-107-lamp');
    expect([checks(), repeatArgs()]).toEqual([2, '--related --staged']);
  });

  // Purpose: a ticket whose merges were repeated on the spot (on the PC, or a fault's branch in the cloud) owes
  // nothing, so it goes in as before, its changed test files alone repeated, and GitHub is not asked.
  it.each([
    ['on the PC', 'scene-107-lamp', { CLAUDE_CODE_REMOTE: '' }],
    ['on a fix branch', 'fix-lamp', {}],
  ])('asks nothing more of a ticket that repeated its merge %s', (_, branch, env) => {
    const { git, run, count, repeats, repeatArgs } = scene();
    git('checkout', '-q', '-B', branch, 'scene-107-lamp');
    run(env, 'merge', '--no-ff', '-m', 'take the tip in', 'scene-build');
    expect([repeats(), repeatArgs()]).toEqual([1, '--related --staged']);
    git('checkout', '-q', 'scene-build');
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', branch);
    expect([repeats(), repeatArgs(), count('gh')]).toEqual([2, '--staged', 0]);
  });

  // Purpose: the runs a ticket owes are not lost where the checks on GitHub do not apply (a branch outside the loops, or
  // the switch off), also when a later commit had the full check on the spot: its merge there repeats the related tests,
  // and asks GitHub nothing.
  it('repeats the related tests of a ticket that owes its runs, on a branch outside the loops too', () => {
    const { git, run, write, count, repeatArgs } = scene();
    git('checkout', '-q', 'scene-107-lamp');
    run({}, 'merge', '--no-ff', '-m', 'take the tip in', 'scene-build');
    write('d.txt', 'd');
    git('add', 'd.txt');
    run({ CLAUDE_CODE_REMOTE: '' }, 'commit', '-qm', 'd');
    git('checkout', '-q', '-b', 'claude/join', 'scene-build');
    expect(run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'scene-107-lamp')).toMatch(/Full check skipped/);
    expect([repeatArgs(), count('gh')]).toEqual(['--related --staged', 0]);
  });

  // Purpose: one settled merge does not settle another: a ticket that took scene-build's tip in, and then main, still
  // owes the runs of the first merge.
  it('still asks for the runs of an earlier merge after a settled one', () => {
    const { git, run, commit, repeats, repeatArgs, onGitHub } = scene();
    git('checkout', '-q', 'scene-107-lamp');
    run({}, 'merge', '--no-ff', '-m', 'take the tip in', 'scene-build');
    git('checkout', '-q', '-b', 'elsewhere', 'origin/main');
    commit('d.txt');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', 'scene-107-lamp');
    run({}, 'merge', '--no-ff', '-m', 'take main in', 'origin/main');
    expect(git('log', '-1', '--format=%(trailers:key=Repeats-settled,valueonly)')).toBe(git('rev-parse', 'HEAD^{tree}'));
    expect(repeats()).toBe(0);
    onGitHub([git('rev-parse', 'HEAD'), 'success']);
    git('checkout', '-q', 'scene-build');
    expect(run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'scene-107-lamp')).toMatch(/Full check skipped/);
    expect(repeatArgs()).toBe('--related --staged');
  });

  // Purpose: only the hooks can mark a merge as owing no repeats. A mark typed by hand, on the merge or as it is
  // amended, does not count, and neither does the commit it took in having reached main since.
  it('never takes a merge that owes its repeats for a settled one', () => {
    const { git, run, repeatArgs, onGitHub } = scene();
    const settled = (ref) => git('log', '-1', '--format=%(trailers:key=Repeats-settled,valueonly)', ref);
    git('checkout', '-q', 'scene-107-lamp');
    run({}, 'merge', '--no-ff', '-m', `take the tip in\n\nRepeats-settled: ${git('merge-tree', '--write-tree', 'HEAD', 'scene-build')}`, 'scene-build');
    expect(settled('HEAD')).toBe('');
    run({}, 'commit', '--amend', '-qm', `take the tip in\n\nRepeats-settled: ${git('rev-parse', 'HEAD^{tree}')}`);
    expect(settled('HEAD')).toBe('');
    git('update-ref', 'refs/remotes/origin/main', 'scene-build');
    onGitHub([git('rev-parse', 'HEAD'), 'success']);
    git('checkout', '-q', 'scene-build');
    expect(run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'scene-107-lamp')).toMatch(/Full check skipped/);
    expect(repeatArgs()).toBe('--related --staged');
    expect(settled('HEAD')).toBe(git('rev-parse', 'HEAD^{tree}'));
  });

  // Purpose: a ticket with no merge but one of main owes no repeats, so it goes in as before too.
  it('asks nothing more of a ticket that took only main in', () => {
    const { git, run, commit, repeats, repeatArgs, onGitHub } = scene();
    git('checkout', '-q', '-b', 'scene-108-rope', 'scene-build');
    commit('c.txt');
    git('checkout', '-q', '-b', 'elsewhere', 'origin/main');
    commit('d.txt');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', 'scene-108-rope');
    run({}, 'merge', '--no-ff', '-m', 'take main in', 'origin/main');
    expect(repeats()).toBe(0);
    onGitHub([git('rev-parse', 'HEAD'), 'success']);
    git('checkout', '-q', 'scene-build');
    run({}, 'merge', '--no-ff', '-m', 'merge ticket', 'scene-108-rope');
    expect([repeats(), repeatArgs()]).toEqual([1, '--staged']);
  });

  /** A branch `int` with two open branches, `ticket-a` (a.txt) and `ticket-b` (b.txt, and a.txt when `clash`). */
  function twoTickets({ clash = false } = {}) {
    const ctx = repo();
    const { git, write } = ctx;
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    for (const [branch, ...names] of [['ticket-a', 'a.txt'], ['ticket-b', 'b.txt', ...(clash ? ['a.txt'] : [])]]) {
      git('checkout', '-q', '-b', branch, 'int');
      for (const name of names) write(name, branch);
      git('add', ...names);
      git('commit', '-qm', branch);
    }
    git('checkout', '-q', 'int');
    return ctx;
  }

  // Purpose: a merge of two branches at once repeats its related tests 5 times, as a merge of one does, and says so
  // (#2040: it ran none, and said nothing).
  it('repeats the related tests on a merge of two branches at once', () => {
    const { git, run, checks, repeats, repeatArgs } = twoTickets();
    const before = checks();
    expect(run({}, 'merge', '--no-ff', '-m', 'merge both', 'ticket-a', 'ticket-b')).toMatch(/A merge of several branches/);
    expect(git('rev-list', '--parents', '-1', 'HEAD').split(' ')).toHaveLength(4);
    expect([checks() - before, repeats(), repeatArgs()]).toEqual([1, 1, '--related --staged']);
  });

  // Purpose: the same for a merge of two branches that stopped on a conflict and is committed by hand.
  it('repeats the related tests on a merge of two branches committed after a conflict', () => {
    const { git, status, write, repeats, repeatArgs } = twoTickets({ clash: true });
    expect(status('merge', '--no-ff', '-m', 'merge both', 'ticket-a', 'ticket-b')).not.toBe(0);
    expect(git('rev-parse', '-q', '--verify', 'MERGE_HEAD')).not.toBe('');
    write('a.txt', 'both');
    git('add', 'a.txt');
    git('commit', '-qm', 'merge both');
    expect(git('rev-list', '--parents', '-1', 'HEAD').split(' ')).toHaveLength(4);
    expect([repeats(), repeatArgs()]).toEqual([1, '--related --staged']);
  });

  // Purpose: when main holds every branch of the merge it owes no repeat, as a merge of main alone.
  it('repeats nothing on a merge of several branches that main holds', () => {
    const { git, run, repeats } = twoTickets();
    git('checkout', '-q', '-b', 'later', 'ticket-a');
    git('-c', 'core.hooksPath=/dev/null', 'merge', '-q', '--no-ff', '-m', 'main has both', 'ticket-b');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('checkout', '-q', 'int');
    run({}, 'merge', '--no-ff', '-m', 'merge both', 'ticket-a', 'ticket-b');
    expect(repeats()).toBe(0);
  });

  it('reads the message and the untracked files as described', () => {
    expect(withoutTrailer('a\n\nchecked-tree: x\nOther: y')).toBe('a\n\nOther: y');
    expect(untrackedThatCount(['pr-text.md', 'src/x.test.ts', 'docs/x.md', ''])).toEqual(['src/x.test.ts', 'docs/x.md']);
    expect(reflogMergeNames('merge ticket')).toEqual(['ticket']);
    expect(reflogMergeNames('merge a b')).toEqual(['a', 'b']);
    expect(reflogMergeNames('commit')).toEqual([]);
  });
});
