// Tests for the checked tree (scripts/checked-tree.mjs) through the real git hooks (.githooks/), in a throwaway
// repository whose other hook scripts and `npm run check` are stand-ins that only note that they ran.
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { reflogMergeName, untrackedThatCount, withoutTrailer } from './checked-tree.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

/** A repository on branch `int` with the real hooks and checked-tree script, and stand-ins for the rest. */
function repo() {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'checked-tree-')));
  const dir = join(root, 'repo');
  const log = join(root, 'check.log');
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
    CHECK_LOG: log,
  });
  mkdirSync(join(dir, 'scripts'), { recursive: true });
  cpSync(here('../.githooks'), join(dir, '.githooks'), { recursive: true });
  for (const hook of ['pre-commit', 'pre-merge-commit', 'commit-msg']) chmodSync(join(dir, '.githooks', hook), 0o755);
  cpSync(here('./checked-tree.mjs'), join(dir, 'scripts', 'checked-tree.mjs'));
  // The repository's own .gitignore: what it leaves untracked decides whether a commit gets its trailer.
  cpSync(here('../.gitignore'), join(dir, '.gitignore'));
  for (const name of ['check-names.mjs', 'guard-fix-commit.mjs']) writeFileSync(join(dir, 'scripts', name), '');
  // The three migration checks run on a skipped merge too: they note that they ran.
  for (const name of ['migration-stamp-order.mjs', 'migration-realtime-writes.mjs', 'migration-btrim.mjs'])
    writeFileSync(join(dir, 'scripts', name), "import { appendFileSync } from 'node:fs';\nappendFileSync(process.env.CHECK_LOG, 'migrations\\n');\n");
  // The repeat's stand-in notes its arguments, so a test can tell the changed-tests run from the related run.
  writeFileSync(join(dir, 'scripts', 'test-repeat.mjs'), "import { appendFileSync } from 'node:fs';\nappendFileSync(process.env.CHECK_LOG, `repeat ${process.argv.slice(2).join(' ')}\\n`);\n");
  writeFileSync(join(dir, 'scripts', 'docs-only.mjs'), "console.log(process.env.DOCS_ONLY ? 'docs' : 'code');\n");
  const note = (what) => `node -e "require('fs').appendFileSync(process.env.CHECK_LOG, '${what}\\n')"`;
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { check: note('check'), 'docs:check': note('docs') } }));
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
  return { git, run, status, write, checks, repeats, repeatArgs, migrationChecks, trailer };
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
    expect(migrationChecks()).toBe(3);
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

  it('reads the message and the untracked files as described', () => {
    expect(withoutTrailer('a\n\nchecked-tree: x\nOther: y')).toBe('a\n\nOther: y');
    expect(untrackedThatCount(['pr-text.md', 'src/x.test.ts', 'docs/x.md', ''])).toEqual(['src/x.test.ts', 'docs/x.md']);
    expect(reflogMergeName('merge ticket')).toBe('ticket');
    expect(reflogMergeName('merge a b')).toBeNull();
    expect(reflogMergeName('commit')).toBeNull();
  });
});
