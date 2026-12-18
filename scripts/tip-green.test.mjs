// Tests for scripts/tip-green.mjs (retro of fixes loop 3, finding 2): it says whether a branch's pushed tip has its
// `check` and `database` jobs green, so no merge and no review starts on a red tip.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { excuseShard, githubRepo, judgeTip, run, shardPictures } from './tip-green.mjs';

const done = (id, name, conclusion) => ({ id, name, status: 'completed', conclusion });

const STAMP = '2026-12-18T12:43:57.7052100Z ';
const GALLERY_TEST = (view) => `[webkit] › tests/layout/gallery.spec.ts:55:7 › ${view} › gallery (${view.replace(' ', ', ')}) matches the approved pictures`;

/**
 * A layout shard's job log as GitHub keeps it: each [view, picture] failure as an `##[error]` line with its error
 * lines unstamped, then the plain report (every line stamped), then the "N failed" summary. A picture whose name has
 * "menu-bar" fails as a missing snapshot; the rest as a changed picture.
 */
function shardLog(failures, { extraFailed = [] } = {}) {
  const lines = [`${STAMP}Running 414 tests using 1 worker`];
  failures.forEach(([view, picture], i) => {
    lines.push(`${STAMP}##[error]  ${i + 1}) ${GALLERY_TEST(view)} `);
    if (picture.includes('menu-bar')) {
      lines.push(`    Error: A snapshot doesn't exist at /__w/Ogham/Ogham/tests/layout/gallery-baselines/${picture}, writing actual.`);
    } else {
      lines.push('    Error: expect(locator).toHaveScreenshot(expected) failed', '', `      Snapshot: ${picture}`, '');
    }
  });
  failures.forEach(([view], i) => lines.push(`${STAMP}  ${i + 1}) ${GALLERY_TEST(view)} `, `${STAMP}    Error: (the plain report)`));
  const failed = [...new Set([...failures.map(([view]) => GALLERY_TEST(view)), ...extraFailed])];
  lines.push(`${STAMP}  ${failed.length} failed`, ...failed.map((test) => `${STAMP}    ${test} `), `${STAMP}  410 passed (19.6m)`);
  lines.push(`${STAMP}##[error]Process completed with exit code 1.`);
  return lines.join('\n');
}

describe('shardPictures', () => {
  // The pictures come from the `##[error]` blocks only: changed ones by their Snapshot line, missing ones by path.
  it('reads the changed and the missing pictures of a gallery failure', () => {
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png'], ['tablet dark', 'tablet-dark-menu-bar.png']]);
    expect(shardPictures(log)).toEqual({ pictures: ['phone-light-sheet-magic.png', 'tablet-dark-menu-bar.png'], problems: [] });
  });

  // A failed test that is not a gallery comparison keeps the shard red, even with every picture announced.
  it('names a failure that is not a gallery comparison as a problem', () => {
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png']], { extraFailed: ['[webkit] › tests/layout/sheet.spec.ts:12:3 › the sheet opens'] });
    const verdict = excuseShard(log, { announced: new Set(['phone-light-sheet-magic.png']) });
    expect(verdict.ok).toBe(false);
    expect(verdict.words).toContain('tests/layout/sheet.spec.ts');
  });

  // A shard that stopped before its summary (a crash, a time-out of the job) cannot be read, so it stays red.
  it('names a log with no summary as a problem', () => {
    expect(shardPictures(`${STAMP}npm ERR! code 1`).problems).toEqual([
      'its log has no "N failed" summary (it stopped before its tests ended, or failed outside them)',
    ]);
  });
});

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

  // A tip whose only red is a layout shard that failed on announced pictures, or on pictures of a section on the
  // waiting list, is green (retro of light, speed and charge, finding 1: such a tip blocked every merge).
  it('counts a tip green when its red shard failed only on announced or waiting pictures', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png'], ['tablet dark', 'tablet-dark-menu-bar.png']]);
    const tip = setUp({ check_runs: runs, pr_open: true, pr_body: 'Gallery pictures expected to change: phone-light-sheet-magic.png', shard_logs: { 7: log } });
    expect(tip.code()).toBe(0);
    expect(tip.lines.join('\n')).toContain('only announced or waiting pictures (counted green): phone-light-sheet-magic.png, tablet-dark-menu-bar.png');
  });

  // One unannounced picture, not on the waiting list, keeps the shard and the tip red, and names the picture.
  it('keeps a tip red when its shard failed on one unannounced picture', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png'], ['phone light', 'phone-light-atoms.png']]);
    const tip = setUp({ check_runs: runs, pr_open: true, pr_body: 'Gallery pictures expected to change: phone-light-sheet-magic.png', shard_logs: { 7: log } });
    expect(tip.code()).toBe(1);
    expect(tip.lines.join('\n')).toContain('phone-light-atoms.png differs and is not announced or waiting');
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
