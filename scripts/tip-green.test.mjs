// Tests for scripts/tip-green.mjs (retro of fixes loop 3, finding 2): it says whether a branch's pushed tip has its
// `check` and `database` jobs green, so no merge and no review starts on a red tip.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { excuseShard, shardPictures } from './shard-pictures.mjs';
import { githubRepo, judgeTip, readMergeable, run } from './tip-green.mjs';

const done = (id, name, conclusion) => ({ id, name, status: 'completed', conclusion });
const running = (id, name) => ({ id, name, status: 'in_progress', conclusion: null });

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

  // A shard that stopped before its summary (a crash, a time-out of the job) cannot be read, so it stays red: the
  // missing summary and the missing picture are its two problems, and nothing else.
  it('names a log with no summary as a problem', () => {
    expect(shardPictures(`${STAMP}npm ERR! code 1`).problems).toEqual([
      'its log has no "N failed" summary (it stopped before its tests ended, or failed outside them)',
      'no picture was read from its failures',
    ]);
  });
});

// The reader fails closed (review of PR 1396, finding 1): each way a log can hide a failure is its own problem, so the
// shard stays red. Each test starts from a log that reads clean and changes one thing.
describe('shardPictures fails closed', () => {
  const PICTURE = [['phone light', 'phone-light-sheet-magic.png']];
  const clean = () => shardLog(PICTURE);
  const problemsOf = (log) => shardPictures(log).problems;

  // The starting log reads clean, so each problem below comes from its one change.
  it('reads the starting log with no problem', () => {
    expect(shardPictures(clean())).toEqual({ pictures: ['phone-light-sheet-magic.png'], problems: [] });
  });

  // A summary of gallery comparisons whose failure header is in a form the reader does not know (the reporter changed
  // its header) gave no picture and no problem, and so counted green: now the unknown error line is a problem, the
  // test has no block, and no picture was read.
  it('keeps red a log whose failure header it does not know', () => {
    const problems = problemsOf(clean().replace('##[error]  1) [webkit] › ', '##[error]  1) [webkit] :: '));
    expect(problems.some((p) => p.startsWith("an error line that is not a test's failure"))).toBe(true);
    expect(problems.some((p) => p.endsWith('no error block for it'))).toBe(true);
    expect(problems).toContain('no picture was read from its failures');
  });

  // An `##[error]` line that is neither a failure header nor the job's exit line is a problem.
  it('names any other error line as a problem', () => {
    const log = `${clean()}\n${STAMP}##[error]The runner lost its connection.`;
    expect(problemsOf(log)).toContain("an error line that is not a test's failure: The runner lost its connection.");
  });

  // The job's own exit line is not a problem (it is in every red shard's log).
  it('reads the exit line as no problem', () => {
    expect(clean()).toContain('##[error]Process completed with exit code 1.');
    expect(problemsOf(clean())).toEqual([]);
  });

  // With no failure at all, no picture is read: a red shard with nothing to excuse it stays red.
  it('names a log that reads no picture as a problem', () => {
    expect(problemsOf(shardLog([]))).toContain('no picture was read from its failures');
  });

  // A failed test the summary lists with no error block of its own is a problem, even when N matches the items listed.
  it('names a summary item with no error block as a problem', () => {
    const second = `${STAMP}    ${GALLERY_TEST('tablet dark')} `;
    const log = clean().replace(`${STAMP}  1 failed`, `${STAMP}  2 failed\n${second}`);
    expect(problemsOf(log)).toContain(`${GALLERY_TEST('tablet dark')}: no error block for it`);
  });

  // An error block for a test the summary does not list is a problem.
  it('names an error block whose test the summary does not list as a problem', () => {
    const log = clean().replace(`${STAMP}    ${GALLERY_TEST('phone light')} \n`, '').replace(`${STAMP}  1 failed`, `${STAMP}  0 failed`);
    expect(problemsOf(log).some((p) => p.endsWith('an error block for a test the summary does not list as a failed gallery comparison'))).toBe(true);
  });

  // The count N must equal the items listed and the failed tests that have a block.
  it('names a summary count that differs from its items and blocks as a problem', () => {
    const problems = problemsOf(clean().replace(`${STAMP}  1 failed`, `${STAMP}  2 failed`));
    expect(problems).toContain('its summary says 2 failed but lists 1');
    expect(problems).toContain('its summary says 2 failed but 1 failed tests have an error block');
  });

  // Two "N failed" lines that differ (the plain report and the notice) are a problem: the first is not taken on trust.
  it('names two summary counts that differ as a problem', () => {
    const log = `${clean()}\n${STAMP}##[notice]  3 failed`;
    expect(problemsOf(log)).toContain('its "N failed" lines differ (1, 3)');
  });

  // An error outside any test, an interrupted test, and tests that did not run are each a problem.
  it.each([
    ['Error: a fixture failed, not a part of any test', 'an error outside any test ("not a part of any test")'],
    ['  1 interrupted', 'a test was interrupted'],
    ['  12 did not run', 'some tests did not run'],
  ])('names "%s" as a problem', (line, problem) => {
    expect(problemsOf(`${clean()}\n${STAMP}${line}`)).toContain(problem);
  });

  // A log with no time stamps cannot be cut into blocks for sure, so it is a problem on its own.
  it('names a log with no time stamps as a problem', () => {
    const log = clean().split('\n').map((line) => line.replace(STAMP, '')).join('\n');
    expect(problemsOf(log)).toEqual(['its log has no time stamps, so its failures cannot be told apart']);
  });

  // One block that holds two errors is a problem, even when both are pictures.
  it('names a block with two errors as a problem', () => {
    const log = clean().replace('      Snapshot: phone-light-sheet-magic.png', '      Snapshot: phone-light-sheet-magic.png\n    Error: expect(locator).toHaveScreenshot(expected) failed');
    expect(problemsOf(log)).toContain('"phone light › gallery (phone, light) matches the approved pictures": a failure with 2 errors in one block');
  });

  // An error in a gallery test that is not a picture error is a problem.
  it('names a non-picture error inside a gallery test as a problem', () => {
    const log = clean().replace('Error: expect(locator).toHaveScreenshot(expected) failed', 'Error: locator.click: Target closed');
    expect(problemsOf(log)).toContain('"phone light › gallery (phone, light) matches the approved pictures": failed on something other than a picture');
  });

  // A picture that never held still (a time-out with the sizes the same, or Playwright's stable-screenshot words).
  it.each(['    Timeout: 5000ms', '    Failed to take two consecutive stable screenshots.'])('names "%s" as a picture that never held still', (line) => {
    const log = clean().replace('      Snapshot: phone-light-sheet-magic.png', `      Snapshot: phone-light-sheet-magic.png\n${line}`);
    expect(problemsOf(log)).toContain('"phone light › gallery (phone, light) matches the approved pictures": a picture never held still');
  });

  // A picture failure that names two pictures in one block is a problem.
  it('names a block that names two pictures as a problem', () => {
    const log = clean().replace('      Snapshot: phone-light-sheet-magic.png', '      Snapshot: phone-light-sheet-magic.png\n      Snapshot: phone-light-atoms.png');
    expect(problemsOf(log)).toContain('"phone light › gallery (phone, light) matches the approved pictures": a failure that names more than one picture');
  });

  // A Snapshot line outside every block (here a stamped line, which ends a block) names a picture no block read: a
  // problem, so the shard stays red. A Snapshot line for a picture a block read (the plain report's repeat) is none.
  it.each([
    [`${STAMP}      Snapshot: phone-light-atoms.png`, ['a Snapshot line names phone-light-atoms.png, which no failure\'s block read']],
    [`${STAMP}      Snapshot: phone-light-sheet-magic.png`, []],
  ])('reads the Snapshot line %s outside a block', (line, problems) => {
    expect(problemsOf(`${clean()}\n${line}`)).toEqual(problems);
  });

  // A picture failure that names no picture is a problem.
  it('names a picture failure that names no picture as a problem', () => {
    const log = clean().replace('      Snapshot: phone-light-sheet-magic.png', '');
    expect(problemsOf(log)).toContain('"phone light › gallery (phone, light) matches the approved pictures": a failure that names no picture');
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

// GitHub works out `mergeable` lazily: a first read can give null. The reader waits once and reads again, then goes on
// with what it has (retro of dungeon maps, finding 3).
describe('readMergeable', () => {
  // A null first read is read once more after one wait, and the second answer is kept.
  it('reads once more after a wait when GitHub has not worked it out yet', () => {
    const answers = [{ mergeable: null }, { mergeable: false, mergeable_state: 'dirty' }];
    let waits = 0;
    expect(readMergeable(() => answers.shift(), () => waits++)).toBe(false);
    expect(waits).toBe(1);
  });

  // A known first answer needs no wait; two null reads give null, so the checks alone decide.
  it('needs no wait for a known answer, and gives null after two unknown reads', () => {
    let waits = 0;
    expect(readMergeable(() => ({ mergeable: true }), () => waits++)).toBe(true);
    expect(waits).toBe(0);
    expect(readMergeable(() => ({ mergeable: null }), () => waits++)).toBe(null);
    expect(waits).toBe(1);
  });

  // GitHub's "dirty" state is a conflict even when `mergeable` is missing from the answer.
  it('reads a dirty mergeable_state as a conflict', () => {
    expect(readMergeable(() => ({ mergeable_state: 'dirty' }), () => {})).toBe(false);
  });

  // A read that fails gives null, so a GitHub hiccup never blocks a merge on a guess of a conflict.
  it('gives null when the pull request cannot be read', () => {
    expect(readMergeable(() => null, () => {})).toBe(null);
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
    const code = (...flags) => run(['some-branch', ...flags], { cwd: root, env, log: (line) => lines.push(line) });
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
    // The run goes on beside the review, so it is read before `ready` (#1781).
    expect(none.lines.join('\n')).toContain('read it before `ready`, not before the review');
    rmSync(root, { recursive: true, force: true });
    const ran = setUp({ check_runs: green, changes_src: true, layout_full_runs: 1 });
    ran.code();
    expect(ran.lines.join('\n')).not.toContain('no full layout run');
    rmSync(root, { recursive: true, force: true });
    const docs = setUp({ check_runs: green, changes_src: false, layout_full_runs: 0 });
    docs.code();
    expect(docs.lines.join('\n')).not.toContain('no full layout run');
  });

  // At a review's start (--review-start) unfinished picture jobs alone do not hold the tip, and the output names them;
  // without the option they do, as before (#1781).
  it('starts a review beside unfinished layout shards, and names them', () => {
    const ok = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(3, 'layout shard 1/12', 'success')];
    const read = { pr_open: true, mergeable: true, check_runs: [...ok, running(4, 'layout shard 2/12'), { ...running(5, 'layout shard 3/12'), status: 'queued' }] };
    const review = setUp(read);
    expect(review.code('--review-start')).toBe(0);
    expect(review.lines.join('\n')).toContain('a review may start. Still going: layout shard 2/12, layout shard 3/12. Read them before `ready`.');
    expect(review.lines.join('\n')).not.toContain('Wait for it');
    rmSync(root, { recursive: true, force: true });
    const merge = setUp(read);
    expect(merge.code()).toBe(2);
    expect(merge.lines.join('\n')).not.toContain('a review may start');
  });

  // The option excuses unfinished shards only: a red job, an unfinished or missing check or database, and a conflict
  // with main stop a review as they stop a merge.
  it.each([
    ['a red shard beside a running one', [done(1, 'check', 'success'), done(2, 'database', 'success'), done(3, 'layout shard 1/12', 'failure'), running(4, 'layout shard 2/12')], {}, 1],
    ['a red database', [done(1, 'check', 'success'), done(2, 'database', 'failure'), running(4, 'layout shard 2/12')], {}, 1],
    ['a running database', [done(1, 'check', 'success'), running(2, 'database'), running(4, 'layout shard 2/12')], {}, 2],
    ['no database run yet', [done(1, 'check', 'success'), running(4, 'layout shard 2/12')], {}, 2],
    ['no database run and no pull request', [done(1, 'check', 'success'), running(4, 'layout shard 2/12')], { pr_open: false }, 2],
    ['a conflict with main', [done(1, 'check', 'success'), done(2, 'database', 'success'), running(4, 'layout shard 2/12')], { mergeable: false }, 1],
  ])('gives %s the same exit with and without --review-start', (_, checkRuns, more, exit) => {
    const read = { pr_open: true, pr_number: 972, mergeable: true, check_runs: checkRuns, ...more };
    for (const flags of [[], ['--review-start']]) {
      const tip = setUp(read);
      expect(tip.code(...flags)).toBe(exit);
      expect(tip.lines.join('\n')).not.toContain('a review may start');
      rmSync(root, { recursive: true, force: true });
    }
  });

  // A tip whose only red is a layout shard that failed on announced pictures, or on pictures of a section on the
  // waiting list, is green (retro of light, speed and charge, finding 1: such a tip blocked every merge). The test
  // gives its own waiting list, so it does not rest on the real one (review of PR 1396, nit 3).
  it('counts a tip green when its red shard failed only on announced or waiting pictures', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png'], ['tablet dark', 'tablet-dark-menu-bar.png']]);
    const tip = setUp({
      check_runs: runs,
      pr_open: true,
      pr_body: 'Gallery pictures expected to change: phone-light-sheet-magic.png',
      shard_logs: { 7: log },
      waiting: ['tablet-dark-menu-bar.png'],
    });
    expect(tip.code()).toBe(0);
    expect(tip.lines.join('\n')).toContain('only on announced or waiting pictures (counted green): phone-light-sheet-magic.png, tablet-dark-menu-bar.png');
  });

  // The same tip with an empty waiting list is red: the waiting picture was what excused it.
  it('keeps the tip red when the waiting list does not hold the picture', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png'], ['tablet dark', 'tablet-dark-menu-bar.png']]);
    const tip = setUp({ check_runs: runs, pr_open: true, pr_body: 'Gallery pictures expected to change: phone-light-sheet-magic.png', shard_logs: { 7: log }, waiting: [] });
    expect(tip.code()).toBe(1);
    expect(tip.lines.join('\n')).toContain('tablet-dark-menu-bar.png differs and is not announced or waiting');
  });

  // One unannounced picture, not on the waiting list, keeps the shard and the tip red, and names the picture.
  it('keeps a tip red when its shard failed on one unannounced picture', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const log = shardLog([['phone light', 'phone-light-sheet-magic.png'], ['phone light', 'phone-light-atoms.png']]);
    const tip = setUp({ check_runs: runs, pr_open: true, pr_body: 'Gallery pictures expected to change: phone-light-sheet-magic.png', shard_logs: { 7: log }, waiting: [] });
    expect(tip.code()).toBe(1);
    expect(tip.lines.join('\n')).toContain('phone-light-atoms.png differs and is not announced or waiting');
  });

  // A red shard whose log cannot be read stays red, and says so.
  it('keeps a tip red when its red shard has no log to read', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const tip = setUp({ check_runs: runs, pr_open: true, pr_body: '', shard_logs: {}, waiting: [] });
    expect(tip.code()).toBe(1);
    expect(tip.lines.join('\n')).toContain('its log could not be read, so it stays red');
  });

  // A red shard whose log reads with a problem stays red, and names the problem on its line.
  it('keeps a tip red when its red shard log has a problem, and names it', () => {
    const runs = [done(1, 'check', 'success'), done(2, 'database', 'success'), done(7, 'layout shard 3/12', 'failure')];
    const log = `${shardLog([['phone light', 'phone-light-sheet-magic.png']])}\n${STAMP}  2 did not run`;
    const tip = setUp({ check_runs: runs, pr_open: true, pr_body: 'Gallery pictures expected to change: phone-light-sheet-magic.png', shard_logs: { 7: log }, waiting: [] });
    expect(tip.code()).toBe(1);
    expect(tip.lines.join('\n')).toContain('red: some tests did not run');
  });

  // A pull request that conflicts with main starts no CI run, so its tip waits forever on "not started yet": tip:green
  // stops it with exit 1 and says to merge main in first (retro of dungeon maps, finding 3: DM-G merged with no CI).
  it('exits 1 for a pull request that conflicts with main, and says to merge main in first', () => {
    const tip = setUp({ check_runs: [], pr_open: true, pr_number: 972, mergeable: false });
    expect(tip.code()).toBe(1);
    expect(tip.lines.join('\n')).toContain('PR #972 conflicts with main: merge main in first; no CI runs until then');
    expect(tip.lines.join('\n')).toContain('The driver merges it in: git fetch origin main, then scripts/check-slot.sh git merge --no-ff origin/main');
    rmSync(root, { recursive: true, force: true });

    // Green runs from before the conflict do not make it green: nothing ran on the merge GitHub would make.
    const green = setUp({ check_runs: [done(1, 'check', 'success'), done(2, 'database', 'success')], pr_open: true, pr_number: 972, mergeable: false });
    expect(green.code()).toBe(1);
    expect(green.lines.join('\n')).not.toContain('is green');
  });

  // Asked for a merge of main (--merging-main), a conflict that is the only fault exits 0; a red tip still exits 1 and
  // an unfinished one 2, a run that has not reached `check` or `database` yet included (#1577).
  it.each([
    ['no run at all', [], 0, 'the conflict is the only fault'],
    ['green runs', [done(1, 'check', 'success'), done(2, 'database', 'success')], 0, 'the conflict is the only fault'],
    ['a red database', [done(1, 'check', 'success'), done(2, 'database', 'failure')], 1, 'merge the fix of that red first'],
    ['a red check and a running database', [done(1, 'check', 'failure'), running(2, 'database')], 1, 'merge the fix of that red first'],
    ['a running check', [running(1, 'check'), done(2, 'database', 'success')], 2, 'not finished, so main waits'],
    ['a running database shard and no database job yet', [done(1, 'check', 'success'), running(3, 'database shard 1/3')], 2, 'not finished, so main waits'],
    ['check and database green and another job running', [done(1, 'check', 'success'), done(2, 'database', 'success'), running(3, 'check part static')], 2, 'not finished, so main waits'],
    ['only the first job done',[done(1, 'pick', 'success')], 2, 'not finished, so main waits'],
  ])('judges a conflicting tip with %s for a merge of main', (_, checkRuns, exit, words) => {
    const read = { check_runs: checkRuns, pr_open: true, pr_number: 972, mergeable: false };
    const merging = setUp(read);
    expect(merging.code('--merging-main')).toBe(exit);
    expect(merging.lines.join('\n')).toContain(words);
    rmSync(root, { recursive: true, force: true });
    // Without the flag (a review, any other branch) a conflict exits 1 whatever the checks say.
    expect(setUp(read).code()).toBe(1);
  });

  // A pull request into another branch conflicts with that branch, so a merge of main is not its cure and is refused.
  it('exits 1 for a merge of main when the pull request goes into another branch', () => {
    expect(setUp({ check_runs: [], pr_open: true, pr_number: 972, pr_base: 'some-spec', mergeable: false }).code('--merging-main')).toBe(1);
  });

  // The flag excuses a conflict only: with none, or one GitHub has not worked out, the checks decide as before.
  it('gives --merging-main no effect on a tip with no known conflict', () => {
    for (const mergeable of [true, null]) {
      expect(setUp({ check_runs: [], pr_open: true, pr_number: 972, mergeable }).code('--merging-main')).toBe(2);
      rmSync(root, { recursive: true, force: true });
      const red = [done(1, 'check', 'success'), done(2, 'database', 'failure')];
      expect(setUp({ check_runs: red, pr_open: true, pr_number: 972, mergeable }).code('--merging-main')).toBe(1);
      rmSync(root, { recursive: true, force: true });
    }
  });

  // A pull request with no conflict (or one GitHub has not worked out yet) is judged by its checks as before.
  it('judges a pull request with no conflict, or an unknown one, by its checks only', () => {
    expect(setUp({ check_runs: [], pr_open: true, pr_number: 972, mergeable: true }).code()).toBe(2);
    rmSync(root, { recursive: true, force: true });
    const unknown = setUp({ check_runs: [], pr_open: true, pr_number: 972, mergeable: null });
    expect(unknown.code()).toBe(2);
    expect(unknown.lines.join('\n')).not.toContain('conflicts with main: merge main in first');
    // An unknown answer is said, so a reader knows the conflict was not checked (review of PR 1429, nit 3).
    expect(unknown.lines.join('\n')).toContain('could not tell whether PR #972 conflicts with main; run this again before a merge');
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
