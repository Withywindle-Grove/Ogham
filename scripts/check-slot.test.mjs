// Tests for the check slot (scripts/check-slot.sh): it refuses a commit that would run no check, lets a docs-only
// commit through without its lock, removes a node_modules/node_modules link before it runs, and stops at once when
// the disk is nearly full. Bash and symlinks: skipped on Windows (CI runs them on Linux).
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';

const slot = fileURLToPath(new URL('./check-slot.sh', import.meta.url));
const hasFlock = spawnSync('flock', ['--version']).status === 0;
let root;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

/** A throwaway repository, with its own lock and log folder for the slot. */
function setUp(extraEnv = {}) {
  root = mkdtempSync(join(tmpdir(), 'check-slot-'));
  const repo = join(root, 'repo');
  const locks = join(root, 'locks');
  mkdirSync(repo);
  mkdirSync(locks);
  const env = withoutGitVariables(process.env, {
    OGHAM_CHECK_TMP: locks,
    // No disk floor unless a test sets one: the host may have under 5 GB free (review of #681, finding 4).
    OGHAM_CHECK_MIN_FREE_GB: '0',
    // Not under Claude Code unless a test says so: these tests may run in a foreground call themselves.
    CLAUDECODE: '',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
    ...extraEnv,
  });
  execFileSync('git', ['init', '-q'], { cwd: repo, env });
  const run = (...args) => spawnSync('bash', [slot, ...args], { cwd: repo, env, encoding: 'utf8' });
  const log = () => (existsSync(join(locks, 'ogham-check-times.log')) ? readFileSync(join(locks, 'ogham-check-times.log'), 'utf8') : '');
  return { repo, env, run, log };
}

describe.skipIf(process.platform === 'win32')('the check slot', () => {
  // With no hooks path, a commit through the slot is refused, with the rule and the command that turns them on.
  it('refuses a commit when the hooks are off, naming the rule and npm run hooks:install', () => {
    const { repo, env, run } = setUp();
    writeFileSync(join(repo, 'a.txt'), 'a');
    execFileSync('git', ['add', 'a.txt'], { cwd: repo, env });
    const result = run('git', 'commit', '-qm', 'a');
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('npm run check passes before every commit');
    expect(result.stdout).toContain('npm run hooks:install');
    expect(spawnSync('git', ['rev-parse', 'HEAD'], { cwd: repo, env }).status).not.toBe(0);
  });

  // A hooks path that holds no pre-commit counts as off too.
  it('refuses a commit when the hooks path has no pre-commit', () => {
    const { repo, env, run } = setUp();
    mkdirSync(join(repo, 'hooks'));
    execFileSync('git', ['config', 'core.hooksPath', join(repo, 'hooks')], { cwd: repo, env });
    expect(run('git', 'commit', '--allow-empty', '-qm', 'a').status).toBe(1);
  });

  // With a pre-commit reachable through the hooks path, the commit runs, and its hook with it.
  it('lets the commit through when a pre-commit hook is on', () => {
    const { repo, env, run } = setUp();
    mkdirSync(join(repo, 'hooks'));
    writeFileSync(join(repo, 'hooks', 'pre-commit'), '#!/bin/sh\ntouch hook-ran\n');
    chmodSync(join(repo, 'hooks', 'pre-commit'), 0o755);
    execFileSync('git', ['config', 'core.hooksPath', join(repo, 'hooks')], { cwd: repo, env });
    const result = run('git', 'commit', '--allow-empty', '-qm', 'a');
    expect(result.status).toBe(0);
    expect(existsSync(join(repo, 'hook-ran'))).toBe(true);
  });

  // Purpose: under Claude Code the slot refuses a commit or merge in a foreground call by itself, also where the command's
  // text hides it from the hook, and runs the same words in a background call (#1397). The call is started as Claude
  // Code starts one, after the real hook has noted it. Other uses of the slot, and a call that no hook noted, go ahead.
  it.skipIf(!existsSync('/proc/self/cmdline'))('refuses a commit in a foreground call, whatever its text', { timeout: 60_000 }, () => {
    const { repo, env, log } = setUp({ CLAUDECODE: '1' });
    env.HOME = root;
    mkdirSync(join(repo, 'hooks'));
    for (const hook of ['pre-commit', 'pre-merge-commit']) {
      writeFileSync(join(repo, 'hooks', hook), '#!/bin/sh\n');
      chmodSync(join(repo, 'hooks', hook), 0o755);
    }
    execFileSync('git', ['config', 'core.hooksPath', join(repo, 'hooks')], { cwd: repo, env });
    const guard = fileURLToPath(new URL('./guard-slot-background.mjs', import.meta.url));
    const call = (command, { background = false, noted = true } = {}) => {
      const input = JSON.stringify({ tool_input: { command, run_in_background: background } });
      if (noted) expect(spawnSync('node', [guard], { env, input }).status, `the hook lets ${command} through`).toBe(0);
      const quoted = `'${command.replaceAll("'", `'"'"'`)}'`;
      return spawnSync('bash', ['-c', `shopt -u extglob && eval ${quoted} < /dev/null && pwd -P`], { cwd: repo, env, encoding: 'utf8' });
    };
    const commits = () => Number(spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: repo, env, encoding: 'utf8' }).stdout);
    writeFileSync(join(repo, 'run.sh'), `bash ${slot} git commit --allow-empty -qm a\n`);
    const hidden = [
      `S=${slot}; bash $S git commit --allow-empty -qm a`,
      `bash ${slot} git \\\n  commit --allow-empty -qm a`,
      `bash ${slot} git commit --allow-empty -qm a & wait`,
      `bash ${slot} git commit --allow-empty -qm R\\&D & wait`,
      `S='${slot}'; bash "$S" git merge --no-ff side | tail -5`,
      'bash run.sh',
    ];
    for (const command of hidden) expect(call(command).stdout, command).toContain('Run the same command with run_in_background: true');
    expect(commits()).toBe(0);
    expect(log()).toMatch(/ end args rc=1 secs=0 /);
    for (const command of hidden.filter((text) => !text.includes('merge'))) {
      const before = commits();
      call(command, { background: true });
      expect(commits(), command).toBe(before + 1);
    }
    expect(call(`bash ${slot} echo ran`).stdout).toContain('ran');
    const before = commits();
    call(`T=${slot}; bash $T git commit --allow-empty -qm b`, { noted: false });
    expect(commits()).toBe(before + 1);
  });

  /**
   * A repository with the real .githooks/pre-merge-commit beside a pre-commit that passes or fails, hooks on, and a
   * branch `side` one commit apart from main, so `git merge --no-ff side` makes a merge commit.
   */
  function withMergeHook(preCommit, extraEnv = {}) {
    const ctx = setUp(extraEnv);
    const { repo, env } = ctx;
    const hooks = join(repo, 'hooks');
    mkdirSync(hooks);
    writeFileSync(join(hooks, 'pre-commit'), preCommit);
    chmodSync(join(hooks, 'pre-commit'), 0o755);
    const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trim();
    git('checkout', '-q', '-b', 'main');
    git('commit', '-q', '--allow-empty', '-m', 'start');
    git('checkout', '-q', '-b', 'side');
    writeFileSync(join(repo, 'b.txt'), 'b');
    git('add', 'b.txt');
    git('commit', '-qm', 'side');
    git('checkout', '-q', 'main');
    writeFileSync(join(hooks, 'pre-merge-commit'), readFileSync(fileURLToPath(new URL('../.githooks/pre-merge-commit', import.meta.url)), 'utf8'));
    chmodSync(join(hooks, 'pre-merge-commit'), 0o755);
    git('config', 'core.hooksPath', hooks);
    return { ...ctx, git };
  }

  // A merge through the slot runs the check by itself (retro of the kindred line, finding 1): when the check fails, the
  // merge makes no commit; when it passes, the merge commit is made.
  it('makes no merge commit when the check fails, and makes it when the check passes', () => {
    const failing = withMergeHook('#!/bin/sh\necho "check: FAILED"\nexit 1\n');
    const start = failing.git('rev-parse', 'HEAD');
    const refused = failing.run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side');
    expect(refused.status).not.toBe(0);
    expect(refused.stdout + refused.stderr).toContain('check: FAILED');
    expect(failing.git('rev-parse', 'HEAD')).toBe(start);
    rmSync(root, { recursive: true, force: true });

    const passing = withMergeHook('#!/bin/sh\ntouch "$PWD/check-ran"\n');
    const before = passing.git('rev-parse', 'HEAD');
    expect(passing.run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side').status).toBe(0);
    expect(passing.git('rev-parse', 'HEAD^1')).toBe(before);
    expect(existsSync(join(passing.repo, 'check-ran'))).toBe(true);
  });

  // Purpose: the hook says that a branch's name is no ticket branch's before a long check, where no builder reads it; the
  // slot says it again at the end, and on a `note` line (#2233).
  it('repeats the word about the branch name after the check', () => {
    const { run, log } = withMergeHook('#!/bin/sh\necho \'github-check: "mist" is not the name of a ticket branch, so …\'\necho "check: passed"\n');
    const said = 'github-check: "mist" is not the name of a ticket branch';
    const result = run('git', 'commit', '--allow-empty', '-qm', 'a');
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split('\n').at(-1)).toContain(`check-slot: ${said}`);
    expect(log()).toContain(` ${said}`);
  });

  // Purpose: in the cloud a ticket's commits had the quick check only (#1899, #2233), and its merges may owe their repeat
  // runs (#1913). A fast-forward runs no hook, so the slot refuses a merge without --no-ff into any loop's integration
  // branch or ticket branch, on any machine (this one is not a cloud session), the switch on or off. Into a branch with a
  // slash in its name a fast-forward goes through.
  it("refuses a merge without --no-ff on any loop's branches, and not elsewhere", { timeout: 60_000 }, () => {
    const { git, run, log } = withMergeHook('#!/bin/sh\n', { CLAUDE_CODE_REMOTE: '' });
    const start = git('rev-parse', 'HEAD');
    for (const branch of ['mist-loop', 'mist-loop-107-lamp']) {
      git('checkout', '-q', '-b', branch, 'main');
      for (const flags of [[], ['--no-ff', '--ff-o']]) {
        const refused = run('git', 'merge', ...flags, 'side');
        expect(refused.status, `${branch} ${flags}`).toBe(1);
        expect(refused.stdout).toContain(`a merge into ${branch} needs --no-ff`);
        expect(git('rev-parse', 'HEAD')).toBe(start);
      }
      expect(run('git', 'merge', '--no-ff', '-m', 'merge side', 'side').status).toBe(0);
      expect(git('rev-parse', 'HEAD^1')).toBe(start);
    }
    expect(log()).toMatch(/ end args rc=1 secs=0 /);
    git('checkout', '-q', '-b', 'claude/mist', 'main');
    expect(run('git', 'merge', 'side').status).toBe(0);
    expect(git('rev-parse', 'HEAD')).toBe(git('rev-parse', 'side'));
  });

  // A merge through the slot with no pre-merge-commit on the hooks path is refused: it would run no check.
  it('refuses a merge when the hooks path has no pre-merge-commit', () => {
    const { repo, env, run } = setUp();
    mkdirSync(join(repo, 'hooks'));
    writeFileSync(join(repo, 'hooks', 'pre-commit'), '#!/bin/sh\n');
    chmodSync(join(repo, 'hooks', 'pre-commit'), 0o755);
    execFileSync('git', ['config', 'core.hooksPath', join(repo, 'hooks')], { cwd: repo, env });
    const result = run('git', 'merge', 'side');
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('this merge would run no check');
  });

  /**
   * withMergeHook with a passing check, an origin on GitHub, and the tip's check runs read from a file in place of
   * GitHub (OGHAM_TIP_GREEN_RUNS): `database` with this conclusion, or still running when it is null.
   */
  function withTip(databaseConclusion, more = {}) {
    const runs = join(tmpdir(), `tip-runs-${process.pid}-${Date.now()}.json`);
    const database = databaseConclusion === null ? { status: 'in_progress', conclusion: null } : { status: 'completed', conclusion: databaseConclusion };
    writeFileSync(runs, JSON.stringify({ pr_open: true, check_runs: [{ id: 1, name: 'check', status: 'completed', conclusion: 'success' }, { id: 2, name: 'database', ...database }], ...more }));
    const ctx = withMergeHook('#!/bin/sh\ntouch "$PWD/check-ran"\n', { OGHAM_TIP_GREEN_RUNS: runs });
    ctx.git('remote', 'add', 'origin', 'https://github.com/example/repo.git');
    return { ...ctx, runs };
  }

  // A merge onto a tip whose database check is red is refused before any check runs, with the way to merge the fix
  // and an end line (retro of fixes loop 3, finding 2: 6 merges landed on a red tip unread).
  it('refuses a merge onto a red tip, and says how to merge its fix', () => {
    const { git, run, log, runs, repo } = withTip('failure');
    const start = git('rev-parse', 'HEAD');
    const refused = run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('database: failure');
    expect(refused.stdout).toContain('--fixes-red <fix branch>');
    expect(git('rev-parse', 'HEAD')).toBe(start);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
    expect(log()).toMatch(/ end tip rc=1 secs=0 /);
  });

  // A tip still being checked is not green either: the merge waits.
  it('refuses a merge onto a tip still being checked', () => {
    const { run, runs } = withTip(null);
    const refused = run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('still being checked');
  });

  // #1713: the words that end or continue a merge skip the tip check only as the bare command, never in a message.
  it.each(['--abort', '--continue', '--quit'])('refuses a merge onto a red tip whose message holds %s', (word) => {
    for (const message of [`stop on ${word} here`, word]) {
      const { git, run, runs, repo } = withTip('failure');
      const start = git('rev-parse', 'HEAD');
      const refused = run('git', 'merge', '--no-ff', '-m', message, 'side');
      rmSync(runs, { force: true });
      expect(refused.status).toBe(1);
      expect(refused.stdout).toContain('database: failure');
      expect(git('rev-parse', 'HEAD')).toBe(start);
      expect(existsSync(join(repo, 'check-ran'))).toBe(false);
      rmSync(root, { recursive: true, force: true });
    }
  });

  // The other side: the bare command still ends or continues a half-done merge on a red tip.
  it.each(['--abort', '--continue', '--quit'])('lets the bare git merge %s through on a red tip', (word) => {
    const { git, run, runs, repo } = withTip('failure');
    const mergeHead = join(repo, '.git', 'MERGE_HEAD');
    git('config', 'core.editor', 'true');
    git('merge', '--no-ff', '--no-commit', '-q', 'side');
    expect(existsSync(mergeHead)).toBe(true);
    const result = run('git', 'merge', word);
    rmSync(runs, { force: true });
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('database: failure');
    expect(existsSync(mergeHead)).toBe(false);
  });

  // #1713: with git's own options first, neither the hooks check nor the tip check saw the merge; `-c` can also turn
  // the hooks off, and `-C` points at another repository. Refused, on a green tip too, with an end line.
  it.each([
    ['-c', ['-c', 'user.name=Fen', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side']],
    ['-c with the hooks off', ['-c', 'core.hooksPath=/dev/null', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side']],
    ['-C', ['-C', '.', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side']],
    ['two options', ['--no-pager', '-c', 'a.b=c', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side']],
    ['-c before a commit', ['-c', 'user.name=Fen', 'commit', '--allow-empty', '-qm', 'a']],
  ])('refuses a commit or merge with git options before it: %s', (_, words) => {
    for (const tip of ['failure', 'success']) {
      const { git, run, runs, log } = withTip(tip);
      const start = git('rev-parse', 'HEAD');
      const refused = run('git', ...words);
      rmSync(runs, { force: true });
      expect(refused.status).toBe(1);
      expect(refused.stdout).toContain('Type it as scripts/check-slot.sh git ');
      expect(git('rev-parse', 'HEAD')).toBe(start);
      expect(log()).toMatch(/ end args rc=1 secs=0 /);
      rmSync(root, { recursive: true, force: true });
    }
  });

  // A git command that is neither goes through with its options, even when a later word says merge.
  it('runs other git commands with options before them', () => {
    const { run, runs } = withTip('failure');
    const result = run('git', '-c', 'a.b=c', 'log', '--format=%s', '--grep', 'merge');
    rmSync(runs, { force: true });
    expect(result.status).toBe(0);
  });

  // The fix of a red tip, named with --fixes-red, merges onto it; the flag never reaches git.
  it('merges the branch named with --fixes-red onto a red tip', () => {
    const { git, run, runs, repo } = withTip('failure');
    const before = git('rev-parse', 'HEAD');
    const result = run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', '--fixes-red', 'side');
    rmSync(runs, { force: true });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('--fixes-red names side as its fix');
    expect(git('rev-parse', 'HEAD^1')).toBe(before);
    expect(git('log', '-1', '--format=%s')).toBe('merge side');
    expect(existsSync(join(repo, 'check-ran'))).toBe(true);
  });

  // The word after --fixes-red must be a ref git knows (retro of light, speed and charge, finding 2: `--fixes-red -m`
  // took -m as the fix): a fake ref, an option, an empty word or nothing after it is refused with the usage line, and
  // nothing merges; the log gets an `end args` line and an `out args` line naming the file with the message (review of
  // PR 1396, nit 5: an empty word skipped the refusal).
  it.each([
    ['a fake ref', ['--fixes-red', 'no-such-branch']],
    ['an option', ['--fixes-red', '-m', 'merge side', 'side']],
    ['an empty word', ['side', '--fixes-red', '']],
    ['nothing', ['side', '--fixes-red']],
  ])('refuses --fixes-red followed by %s, with the usage line', (_, extra) => {
    const { git, run, runs, repo, log } = withTip('failure');
    const start = git('rev-parse', 'HEAD');
    const refused = run('git', 'merge', '--no-ff', '-q', ...extra);
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('--fixes-red must be followed by the fix branch');
    expect(refused.stdout).toContain('Usage: scripts/check-slot.sh git merge --no-ff [-m "<message>"] --fixes-red <fix branch>');
    expect(git('rev-parse', 'HEAD')).toBe(start);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
    expect(log()).toMatch(/ end args rc=1 secs=0 /);
    const out = /^\S+ out args (\S+)$/m.exec(log())?.[1];
    expect(out && readFileSync(out, 'utf8')).toContain('--fixes-red must be followed by the fix branch');
  });

  // A tip whose pull request conflicts with main is refused, even with green runs from before the conflict (retro of
  // dungeon maps, finding 3: GitHub starts no CI run on it, and DM-G merged with no CI).
  it('refuses a merge onto a tip whose pull request conflicts with main', () => {
    const { git, run, runs, repo } = withTip('success', { pr_number: 972, mergeable: false });
    const start = git('rev-parse', 'HEAD');
    const refused = run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('PR #972 conflicts with main');
    expect(git('rev-parse', 'HEAD')).toBe(start);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
  });

  const conflict = { pr_number: 972, mergeable: false };
  const job = (id, name, conclusion) => ({ id, name, status: conclusion === null ? 'in_progress' : 'completed', conclusion });

  /** withTip, with `side` fetched as origin/main too, so one commit can be merged under either name. */
  function withFetchedMain(databaseConclusion, more) {
    const ctx = withTip(databaseConclusion, more);
    ctx.git('update-ref', 'refs/remotes/origin/main', 'side');
    return ctx;
  }

  // Its cure is main merged in, plainly: no flag, when the conflict is the tip's only fault, with green runs from
  // before the conflict or with none (retro of the visual reworks, finding 6a: five pull requests waited on the flag).
  it.each([
    ['green runs from before it', {}],
    ['no run at all', { check_runs: [] }],
  ])('merges origin/main without a flag onto a tip whose only fault is the conflict, with %s', (_, more) => {
    const { git, run, runs, repo } = withFetchedMain('success', { ...conflict, ...more });
    const before = git('rev-parse', 'HEAD');
    const result = run('git', 'merge', '--no-ff', '-q', '-m', 'merge main', 'origin/main');
    rmSync(runs, { force: true });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('the conflict is the only fault');
    expect(git('rev-parse', 'HEAD^1')).toBe(before);
    expect(existsSync(join(repo, 'check-ran'))).toBe(true);
  });

  // The older way in still works: a ref named with --fixes-red merges onto a conflicting tip.
  it('still merges the branch named with --fixes-red onto a conflicting tip', () => {
    const { git, run, runs, repo } = withTip('success', conflict);
    const before = git('rev-parse', 'HEAD');
    const result = run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', '--fixes-red', 'side');
    rmSync(runs, { force: true });
    expect(result.status).toBe(0);
    expect(git('rev-parse', 'HEAD^1')).toBe(before);
    expect(existsSync(join(repo, 'check-ran'))).toBe(true);
  });

  // A conflicting tip with another fault still refuses main: a red or running `check`, `database` or layout shard.
  it.each([
    ['check red', [job(1, 'check', 'failure'), job(2, 'database', 'success')]],
    ['check running', [job(1, 'check', null), job(2, 'database', 'success')]],
    ['database red', [job(1, 'check', 'success'), job(2, 'database', 'failure')]],
    ['database running', [job(1, 'check', 'success'), job(2, 'database', null)]],
    ['a layout shard red', [job(1, 'check', 'success'), job(2, 'database', 'success'), job(3, 'layout shard 3/12', 'failure')]],
    ['a layout shard running', [job(1, 'check', 'success'), job(2, 'database', 'success'), job(3, 'layout shard 3/12', null)]],
  ])('refuses origin/main onto a conflicting tip with %s', (_, checkRuns) => {
    const { git, run, runs, repo } = withFetchedMain('success', { ...conflict, check_runs: checkRuns });
    const start = git('rev-parse', 'HEAD');
    const refused = run('git', 'merge', '--no-ff', '-q', '-m', 'merge main', 'origin/main');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(git('rev-parse', 'HEAD')).toBe(start);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
  });

  // Without a conflict nothing is loosened: origin/main onto a red or a running tip is refused like any branch.
  it.each([
    ['red', 'failure'],
    ['running', null],
  ])('refuses origin/main onto a %s tip with no conflict', (_, conclusion) => {
    const { run, runs, repo } = withFetchedMain(conclusion, { pr_number: 972, mergeable: true });
    const refused = run('git', 'merge', '--no-ff', '-q', '-m', 'merge main', 'origin/main');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
  });

  // Only that plain merge passes onto a conflicting tip: not another branch (the same commit under another name
  // included), not two at once, not one with an option that changes what is merged or skips the hook, and not a message
  // that only says origin/main.
  it.each([
    ['another branch', ['side']],
    ['another branch beside origin/main', ['origin/main', 'side']],
    ['another branch whose message is origin/main', ['-m', 'origin/main', 'side']],
    ['no branch and the message origin/main', ['-m', 'origin/main']],
    ['origin/main with a strategy option', ['-X', 'theirs', 'origin/main']],
    ['origin/main with --no-verify', ['--no-verify', 'origin/main']],
    ['origin/main with --squash', ['--squash', 'origin/main']],
    ['origin/main spelled another way', ['origin/main~0']],
  ])('refuses %s onto a conflicting tip', (_, extra) => {
    const { git, run, runs, repo } = withFetchedMain('success', conflict);
    const start = git('rev-parse', 'HEAD');
    const refused = run('git', 'merge', '--no-ff', '-q', ...extra);
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('PR #972 conflicts with main');
    expect(git('rev-parse', 'HEAD')).toBe(start);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
  });

  // A local branch named origin/main hides the fetched one from git, so it is not taken for main.
  it('refuses a local branch named origin/main onto a conflicting tip', () => {
    const { git, run, runs, repo } = withTip('success', conflict);
    git('update-ref', 'refs/remotes/origin/main', 'main');
    git('update-ref', 'refs/heads/origin/main', 'side');
    const refused = run('git', 'merge', '--no-ff', '-q', '-m', 'merge main', 'origin/main');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
  });

  // On a conflicting tip --fixes-red still needs a ref git knows: origin/main elsewhere in the command does not stand in.
  it('refuses --fixes-red with no real fix branch onto a conflicting tip, even with origin/main in the command', () => {
    const { run, runs, repo } = withFetchedMain('success', conflict);
    const refused = run('git', 'merge', '--no-ff', '-q', 'origin/main', '--fixes-red', 'no-such-branch');
    rmSync(runs, { force: true });
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain('--fixes-red must be followed by the fix branch');
    expect(existsSync(join(repo, 'check-ran'))).toBe(false);
  });

  // A green tip lets the merge through as before.
  it('merges onto a green tip', () => {
    const { run, runs } = withTip('success');
    const result = run('git', 'merge', '--no-ff', '-q', '-m', 'merge side', 'side');
    rmSync(runs, { force: true });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('is green');
  });

  /** Hooks on, with a pre-commit that writes "free" or "held": whether the slot's lock was held while it ran. */
  function withLockProbe() {
    const ctx = setUp();
    const lock = join(root, 'locks', 'ogham-check.lock');
    mkdirSync(join(ctx.repo, 'hooks'));
    writeFileSync(
      join(ctx.repo, 'hooks', 'pre-commit'),
      `#!/bin/sh\nif flock -n "${lock}" true; then echo free >"${join(root, 'probe')}"; else echo held >"${join(root, 'probe')}"; fi\n`,
    );
    chmodSync(join(ctx.repo, 'hooks', 'pre-commit'), 0o755);
    execFileSync('git', ['config', 'core.hooksPath', join(ctx.repo, 'hooks')], { cwd: ctx.repo, env: ctx.env });
    const stage = (path, text) => {
      mkdirSync(join(ctx.repo, path, '..'), { recursive: true });
      writeFileSync(join(ctx.repo, path), text);
      execFileSync('git', ['add', path], { cwd: ctx.repo, env: ctx.env });
    };
    const probe = () => readFileSync(join(root, 'probe'), 'utf8').trim();
    return { ...ctx, stage, probe };
  }

  // A commit that stages only docs and mockups goes through without taking the slot's lock, logged as docs-only.
  it.skipIf(!hasFlock)('lets a docs-only commit through without the lock', () => {
    const { run, stage, probe, log } = withLockProbe();
    stage('docs/notes.md', 'a');
    stage('docs/design/mockups/december/screen.png', 'png');
    expect(run('git', 'commit', '-qm', 'docs').status).toBe(0);
    expect(probe()).toBe('free');
    expect(log()).toContain('start docs-only');
    expect(log()).not.toContain('start ogham-check.lock');
  });

  // A commit that stages docs and code together takes the lock, so its hook's full check waits its turn.
  it.skipIf(!hasFlock)('takes the lock for a commit that stages docs and code', () => {
    const { run, stage, probe, log } = withLockProbe();
    stage('docs/notes.md', 'a');
    stage('src/thing.ts', 'export {};');
    expect(run('git', 'commit', '-qm', 'mixed').status).toBe(0);
    expect(probe()).toBe('held');
    expect(log()).toContain('start ogham-check.lock');
    expect(log()).not.toContain('start docs-only');
  });

  // Docs staged but a tracked code file changed in the folder: `git commit -a` would commit it, so the lock is taken.
  it.skipIf(!hasFlock)('takes the lock when a tracked code file has changes not staged', () => {
    const { repo, env, run, stage, probe } = withLockProbe();
    stage('src/thing.ts', 'export {};');
    expect(run('git', 'commit', '-qm', 'code').status).toBe(0);
    writeFileSync(join(repo, 'src', 'thing.ts'), 'export const a = 1;');
    stage('docs/notes.md', 'a');
    expect(run('git', 'commit', '-aqm', 'all').status).toBe(0);
    expect(probe()).toBe('held');
    expect(execFileSync('git', ['show', '--name-only', '--format=', 'HEAD'], { cwd: repo, env, encoding: 'utf8' })).toContain('src/thing.ts');
  });

  // Any command other than a commit (a full check, say) runs whether the hooks are on or not.
  it('runs other commands with the hooks off', () => {
    const { run } = setUp();
    expect(run('true').status).toBe(0);
  });

  // A failed run's output must outlive the session that started it: the slot keeps it in a file and names that file
  // on an `out` line right after the `end` line, which still ends with the worktree so the builders' waits match.
  it('keeps the full output of a failed run and names its file after the end line', () => {
    const { repo, run, log } = setUp();
    const result = run('sh', '-c', 'echo a real test failed; echo to stderr >&2; exit 3');
    expect(result.status).toBe(3);
    expect(result.stdout).toContain('a real test failed');
    const lines = log().trim().split('\n');
    const end = lines.findIndex((line) => / end .* rc=3 secs=\d+ /.test(line));
    expect(lines[end]).toMatch(new RegExp(` end .* rc=[0-9]+ secs=[0-9]+ ${repo}$`));
    const out = /^\S+ out \S+ (\S+)$/.exec(lines[end + 1])[1];
    expect(out).toMatch(new RegExp(`/ogham-check-out/repo-\\d{6}\\.log$`));
    expect(readFileSync(out, 'utf8')).toBe('a real test failed\nto stderr\n');
  });

  // A commit can land with no Checked-tree trailer, said at the start of a run of about 20 minutes, so no builder read
  // it (log words, the rest retro, finding 2). The slot says it again as the output's last line, and in the times log
  // after the `out` line, and leaves the `end` and `out` lines as they were.
  it('repeats a lost trailer as the last line and in the log after the out line', () => {
    const { repo, env, run, log } = setUp();
    mkdirSync(join(repo, 'hooks'));
    const said = 'No Checked-tree trailer for this commit: an untracked file (stray.txt) took part in its check. A merge of it will run the full check.';
    writeFileSync(join(repo, 'hooks', 'pre-commit'), `#!/bin/sh\necho "${said}" >&2\necho "check: passed"\n`);
    chmodSync(join(repo, 'hooks', 'pre-commit'), 0o755);
    execFileSync('git', ['config', 'core.hooksPath', join(repo, 'hooks')], { cwd: repo, env });
    writeFileSync(join(repo, 'a.txt'), 'a');
    execFileSync('git', ['add', 'a.txt'], { cwd: repo, env });
    const result = run('git', 'commit', '-qm', 'a');
    expect(result.status).toBe(0);
    expect(result.stdout.trimEnd().split('\n').at(-1)).toBe(`check-slot: ${said}`);
    const lines = log().trim().split('\n');
    const end = lines.findIndex((line) => / end .* rc=0 secs=\d+ /.test(line));
    expect(lines[end]).toMatch(new RegExp(` end ogham-check.lock rc=0 secs=[0-9]+ ${repo}$`));
    expect(lines[end + 1]).toMatch(/^\S+ out ogham-check.lock \S+$/);
    expect(lines[end + 2]).toMatch(new RegExp(`^\\S+ note ogham-check.lock ${said.replace(/[().]/g, '\\$&')} ${repo}$`));
  });

  // A commit that keeps its trailer gets no such line, even when its check's own tests print the sentence from their
  // throwaway repositories (as scripts/checked-tree.test.mjs does inside the full check): the commit decides.
  it('adds no trailer line when the commit kept its trailer, whatever its check printed', () => {
    const { repo, env, run, log } = setUp();
    mkdirSync(join(repo, 'hooks'));
    writeFileSync(join(repo, 'hooks', 'pre-commit'), '#!/bin/sh\necho "check: passed"\necho "No Checked-tree trailer for this commit: an unstaged change took part in its check." >&2\n');
    writeFileSync(join(repo, 'hooks', 'commit-msg'), '#!/bin/sh\ngit interpret-trailers --in-place --trailer "Checked-tree: $(git write-tree)" "$1"\n');
    for (const hook of ['pre-commit', 'commit-msg']) chmodSync(join(repo, 'hooks', hook), 0o755);
    execFileSync('git', ['config', 'core.hooksPath', join(repo, 'hooks')], { cwd: repo, env });
    writeFileSync(join(repo, 'a.txt'), 'a');
    execFileSync('git', ['add', 'a.txt'], { cwd: repo, env });
    const result = run('git', 'commit', '-qm', 'a');
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('check-slot: No Checked-tree trailer');
    expect(log()).not.toContain(' note ');
  });

  /** A repository with one commit, then a `pre-commit` hook that passes (or fails) and writes no trailer. */
  function withPlainHook(body = 'exit 0') {
    const ctx = setUp();
    const { repo, env } = ctx;
    const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trim();
    const write = (path, text) => {
      mkdirSync(join(repo, path, '..'), { recursive: true });
      writeFileSync(join(repo, path), text);
    };
    git('checkout', '-q', '-b', 'main');
    write('a.txt', 'a');
    write('docs/a.md', 'a');
    git('add', '.');
    git('commit', '-qm', 'start');
    const hooks = join(repo, '.git', 'test-hooks');
    mkdirSync(hooks);
    for (const hook of ['pre-commit', 'pre-merge-commit']) {
      writeFileSync(join(hooks, hook), `#!/bin/sh\n${body}\n`);
      chmodSync(join(hooks, hook), 0o755);
    }
    git('config', 'core.hooksPath', hooks);
    return { ...ctx, git, write };
  }

  // A docs-only commit never gets a trailer, so it gets no note: in the fast lane, and as a `git commit -a`, which
  // decides by what it commits and not by the slot it took.
  it('adds no trailer line for a docs-only commit', () => {
    const { git, write, run, log } = withPlainHook();
    write('docs/a.md', 'b');
    git('add', '.');
    expect(run('git', 'commit', '-qm', 'staged docs').stdout).not.toContain('check-slot: No Checked-tree trailer');
    write('docs/a.md', 'c');
    const result = run('git', 'commit', '-qam', 'docs with -a');
    expect(result.status).toBe(0);
    expect(result.stdout).not.toContain('check-slot: No Checked-tree trailer');
    expect(log()).not.toContain(' note ');
  });

  // A merge commit with no trailer is told; with no reason printed by the hook, the line gives the general one.
  it('adds the general trailer line to a merge commit whose hook gave no reason', () => {
    const { git, write, run, log } = withPlainHook();
    git('checkout', '-q', '-b', 'side');
    write('b.txt', 'b');
    git('add', '.');
    git('commit', '-qm', 'side');
    git('checkout', '-q', 'main');
    const result = run('git', 'merge', '--no-ff', '-m', 'merge side', 'side');
    expect(result.status).toBe(0);
    const said = 'No Checked-tree trailer for this commit. A merge of it will run the full check.';
    expect(result.stdout.trimEnd().split('\n').at(-1)).toBe(`check-slot: ${said}`);
    expect(log()).toContain(` note ogham-check.lock ${said} `);
  });

  // Only a commit this run made can have lost its trailer: a failed commit, a merge with nothing to do and a
  // fast-forward make none, though HEAD has no trailer.
  it('adds no trailer line when the run made no commit', () => {
    const failing = withPlainHook('exit 1');
    failing.write('b.txt', 'b');
    failing.git('add', '.');
    expect(failing.run('git', 'commit', '-qm', 'b').status).not.toBe(0);
    expect(failing.log()).not.toContain(' note ');
    rmSync(root, { recursive: true, force: true });

    const { git, write, run, log } = withPlainHook();
    git('checkout', '-q', '-b', 'side');
    write('b.txt', 'b');
    git('add', '.');
    git('commit', '-qm', 'side');
    git('checkout', '-q', 'main');
    expect(run('git', 'merge', 'side').status).toBe(0);
    expect(run('git', 'merge', 'side').status).toBe(0);
    expect(log()).not.toContain(' note ');
  });

  // A command can leave a child running that still holds its output (a test worker, a watcher): the slot must not wait
  // for it, or the end line never comes and the lock stays held, blocking every other worker. The run ends when the
  // command does, with its end line written and the lock free.
  it('ends and frees the lock when the command leaves a child holding its output', { timeout: 40_000 }, () => {
    const { repo, run, log } = setUp();
    const started = Date.now();
    const result = run('sh', '-c', 'sleep 20 & echo $! >stray.pid; echo started');
    const secs = (Date.now() - started) / 1000;
    const stray = Number(readFileSync(join(repo, 'stray.pid'), 'utf8'));
    let held = false;
    if (hasFlock) held = spawnSync('flock', ['-n', join(root, 'locks', 'ogham-check.lock'), 'true']).status !== 0;
    else held = existsSync(join(root, 'locks', 'ogham-check.lock.d'));
    try {
      process.kill(stray);
    } catch {
      // already gone
    }
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('started');
    expect(secs).toBeLessThan(10);
    expect(log()).toMatch(new RegExp(` end ogham-check.lock rc=0 secs=[0-9]+ ${repo}\n`));
    expect(held).toBe(false);
  });

  // A node_modules/node_modules symlink is removed before the run, and one line in the log says so.
  it('removes a node_modules/node_modules link and logs it', () => {
    const { repo, run, log } = setUp();
    mkdirSync(join(repo, 'node_modules'));
    symlinkSync(join(repo, 'node_modules'), join(repo, 'node_modules', 'node_modules'));
    expect(run('true').status).toBe(0);
    expect(existsSync(join(repo, 'node_modules', 'node_modules'))).toBe(false);
    expect(existsSync(join(repo, 'node_modules'))).toBe(true);
    expect(log().match(/removed link node_modules\/node_modules/g)).toHaveLength(1);
  });

  // A real folder of that name is left alone: only a symlink is ever removed.
  it('leaves a real node_modules/node_modules folder alone', () => {
    const { repo, run, log } = setUp();
    mkdirSync(join(repo, 'node_modules', 'node_modules'), { recursive: true });
    writeFileSync(join(repo, 'node_modules', 'node_modules', 'keep.txt'), 'k');
    expect(run('true').status).toBe(0);
    expect(lstatSync(join(repo, 'node_modules', 'node_modules')).isDirectory()).toBe(true);
    expect(existsSync(join(repo, 'node_modules', 'node_modules', 'keep.txt'))).toBe(true);
    expect(log()).not.toContain('removed link');
  });

  // Each run says how much disk is free on the folder's filesystem before it starts (retro of the creation loop,
  // finding 2: a full disk failed a commit after 275 s).
  it('prints the free disk at the start of a run', () => {
    const { run } = setUp();
    const result = run('true');
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/^check-slot: \d+ GB free on this folder's disk\.$/m);
  });

  // Under the floor (5 GB; a test lowers the disk's reading by raising the floor), the run stops at once, before the
  // lock and the command, with a plain message, and writes an end line so a waiting builder sees it stopped.
  it('stops at once, with a plain message and an end line, when the disk is nearly full', () => {
    const { repo, run, log } = setUp({ OGHAM_CHECK_MIN_FREE_GB: '999999' });
    const result = run('sh', '-c', 'touch ran');
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('the disk is nearly full');
    expect(result.stdout).toContain('git worktree remove');
    expect(existsSync(join(repo, 'ran'))).toBe(false);
    expect(log()).toMatch(new RegExp(` end disk rc=1 secs=0 ${repo}\n`));
    expect(log()).not.toContain('start ');
    // The end line is followed by an out line naming a file that holds the stop's message (review of #681, finding 2).
    const out = /^\S+ out disk (\S+)$/m.exec(log())?.[1];
    expect(out).toBeDefined();
    expect(readFileSync(out, 'utf8')).toContain('the disk is nearly full');
  });
});
