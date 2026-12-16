// Tests for scripts/tip-green.mjs (retro of fixes loop 3, finding 2): it says whether a branch's pushed tip has its
// `check` and `database` jobs green, so no merge and no review starts on a red tip.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { githubRepo, judgeTip, run } from './tip-green.mjs';

const done = (id, name, conclusion) => ({ id, name, status: 'completed', conclusion });

describe('judgeTip', () => {
  // Both watched jobs green (a skipped one counts as green) is green; other jobs do not matter.
  it('is green when check and database are green or skipped', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'skipped'), done(3, 'layout', 'failure')];
    expect(judgeTip(runs).verdict).toBe('green');
  });

  // One red watched job makes the tip red, whatever the other says; cancelled and timed out are red too.
  it.each(['failure', 'cancelled', 'timed_out'])('is red when database ended %s', (conclusion) => {
    expect(judgeTip([done(1, 'check', 'success'), done(2, 'database', conclusion)]).verdict).toBe('red');
  });

  // A job still queued or in progress is running.
  it('is running when a watched job has not finished', () => {
    const runs = [done(1, 'check', 'success'), { id: 2, name: 'database', status: 'in_progress', conclusion: null }];
    expect(judgeTip(runs).verdict).toBe('running');
  });

  // A re-run replaces the older run of the same job: the newest (highest id) decides.
  it('reads the newest run of a job', () => {
    expect(judgeTip([done(5, 'database', 'success'), done(2, 'database', 'failure'), done(1, 'check', 'success')]).verdict).toBe('green');
    expect(judgeTip([done(2, 'database', 'success'), done(5, 'database', 'failure'), done(1, 'check', 'success')]).verdict).toBe('red');
  });

  // With no runs at all, a branch with an open pull request is still to be checked; one with none has nothing to read.
  it('treats missing runs as not started when a pull request is open, and as nothing to read when none is', () => {
    expect(judgeTip([], { prOpen: true }).verdict).toBe('running');
    expect(judgeTip([], { prOpen: false }).verdict).toBe('none');
  });

  // The layout shards that ran on the tip are judged (retro of speed at the table, finding 2: a real red shard sat 29 h):
  // one red shard makes the tip red, one still running makes it running, the summary `layout` job stays unwatched.
  it('judges the layout shards that ran, and never the summary layout job', () => {
    const base = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(3, 'layout', 'failure')];
    expect(judgeTip([...base, done(4, 'layout shard 1/12', 'success'), done(5, 'layout shard 2/12', 'failure')]).verdict).toBe('red');
    const running = { id: 6, name: 'layout shard 3/12', status: 'in_progress', conclusion: null };
    expect(judgeTip([...base, done(4, 'layout shard 1/12', 'success'), running]).verdict).toBe('running');
    expect(judgeTip([...base, done(4, 'layout shard 1/12', 'success'), done(5, 'layout shard 2/12', 'skipped')]).verdict).toBe('green');
  });

  // On a draft no shard ran: that is normal, not "not started", whether or not a pull request is open.
  it('does not wait for layout shards that never started', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(3, 'layout', 'failure')];
    expect(judgeTip(runs, { prOpen: true }).verdict).toBe('green');
  });

  // A re-run of a shard replaces its older run: the newest decides.
  it('reads the newest run of a shard', () => {
    const ok = [done(1, 'check', 'success'), done(2, 'database', 'success')];
    expect(judgeTip([...ok, done(3, 'layout shard 4/12', 'failure'), done(9, 'layout shard 4/12', 'success')]).verdict).toBe('green');
  });

  // A job of the same name from another app (not GitHub Actions) is not the CI job.
  it('ignores runs from other apps', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), { ...done(9, 'database', 'failure'), app: { slug: 'other-app' } }];
    expect(judgeTip(runs).verdict).toBe('green');
  });
});

describe('githubRepo', () => {
  // The owner and name come from an https or ssh origin; any other host is not GitHub.
  it('reads owner/name from a GitHub origin only', () => {
    expect(githubRepo('https://github.com/Owner/Repo.git\n')).toBe('Owner/Repo');
    expect(githubRepo('git@github.com:Owner/Repo')).toBe('Owner/Repo');
    expect(githubRepo('https://example.com/Owner/Repo.git')).toBeUndefined();
  });
});

describe('the tip:green command', () => {
  let root;
  afterEach(() => root && rmSync(root, { recursive: true, force: true }));

  /** A throwaway repository with an origin on GitHub, and the tip's check runs in a file read in place of GitHub. */
  function setUp(read) {
    root = mkdtempSync(join(tmpdir(), 'tip-green-'));
    const env = withoutGitVariables(process.env, { OGHAM_TIP_GREEN_RUNS: join(root, 'runs.json') });
    writeFileSync(env.OGHAM_TIP_GREEN_RUNS, JSON.stringify(read));
    execFileSync('git', ['init', '-q'], { cwd: root, env });
    execFileSync('git', ['remote', 'add', 'origin', 'https://github.com/example/repo.git'], { cwd: root, env });
    const lines = [];
    const code = () => run(['some-branch'], { cwd: root, env, log: (line) => lines.push(line) });
    return { code, lines };
  }

  // The exit codes a merge or a review reads: 0 green, 1 red, 2 still running; a red one names the fix's merge.
  it('exits 0 green, 1 red with the way to merge the fix, 2 running', () => {
    expect(setUp({ check_runs: [done(1, 'check', 'success'), done(2, 'database', 'success')] }).code()).toBe(0);
    rmSync(root, { recursive: true, force: true });

    const red = setUp({ check_runs: [done(1, 'check', 'success'), done(2, 'database', 'failure')] });
    expect(red.code()).toBe(1);
    expect(red.lines.join('\n')).toContain('--fixes-red <fix branch>');
    rmSync(root, { recursive: true, force: true });

    expect(setUp({ pr_open: true, check_runs: [] }).code()).toBe(2);
  });

  // A branch that changes src/ with no full layout run started by hand gets a warning, and its exit code stays as the
  // checks say (retro of the Scene loop, finding 1); one run by hand, or no change to src/, gives no warning.
  it('warns when a branch that changes src/ has no full layout run, without changing the exit code', () => {
    const green = [done(1, 'check', 'success'), done(2, 'database', 'success')];
    const none = setUp({ check_runs: green, changes_src: true, layout_full_runs: 0 });
    expect(none.code()).toBe(0);
    expect(none.lines.join('\n')).toContain('no full layout run on some-branch yet');
    rmSync(root, { recursive: true, force: true });
    const ran = setUp({ check_runs: green, changes_src: true, layout_full_runs: 1 });
    ran.code();
    expect(ran.lines.join('\n')).not.toContain('no full layout run');
    rmSync(root, { recursive: true, force: true });
    const docs = setUp({ check_runs: green, changes_src: false, layout_full_runs: 0 });
    docs.code();
    expect(docs.lines.join('\n')).not.toContain('no full layout run');
  });

  // A branch not on GitHub has nothing to read; a GitHub that cannot be read stops with 3, never a guess.
  it('exits 0 for a branch not pushed, and 3 when GitHub cannot be read', () => {
    expect(setUp({ missing: true }).code()).toBe(0);
    rmSync(root, { recursive: true, force: true });
    const broken = setUp({ error: 'HTTP 401' });
    expect(broken.code()).toBe(3);
    expect(broken.lines.join('\n')).toContain('Nothing is merged on a guess');
  });
});
