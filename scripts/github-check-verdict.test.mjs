// Tests for the answer a builder and the driver read before a merge (`node scripts/github-check.mjs verdict`; #2104): it
// reads the whole run, the database tests included. The rules the commit hook uses are in scripts/github-check.test.mjs.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as check from './github-check.mjs';

const SHA = 'a'.repeat(40);
const DATABASE = ['database', 'database shard 1/3', 'database shard 2/3', 'database shard 3/3'];
const PICTURES = 'layout shard ${{ matrix.shard }}/12';
const ended = (name, conclusion) => ({ name, status: 'completed', conclusion });
const passed = (name) => ended(name, 'success');
const going = (name) => ({ name, status: 'in_progress', conclusion: null });

/** The jobs GitHub lists for a run with pictures=skip: its layout job is red by design, and no picture was checked. */
const wholeRun = () => [
  ...['pick', 'changes', ...check.FULL_CHECK_JOBS, ...DATABASE].map(passed),
  ended('layout', 'failure'),
  ...[PICTURES, 'stale-label', 'local-review', 'triage', 'redraw', 'deploy-production'].map((name) => ended(name, 'skipped')),
];
const without = (...names) => wholeRun().filter((job) => !names.includes(job.name));

/** A stand-in for GitHub: one run by hand on SHA, over unless `status` says otherwise, with these jobs. */
const github = (jobs, status = 'completed') => (path) =>
  path.startsWith('actions/workflows/')
    ? { workflow_runs: [{ id: 1, head_sha: SHA, event: 'workflow_dispatch', status, html_url: 'https://example.invalid/run/1' }] }
    : { jobs };
const whole = (jobs, status) => check.wholeVerdictOn(SHA, github(jobs, status));

describe('the verdict on the whole run', () => {
  // Purpose: a run whose every job passed, its picture checks too, is green.
  it('is green when every job passed, the pictures included', () => {
    const jobs = [...without('layout', PICTURES), passed('layout'), passed('layout shard 1/12')];
    expect(whole(jobs)).toMatchObject({ state: 'green', url: 'https://example.invalid/run/1' });
  });

  // Purpose: a run that left the pictures out ends with a red layout by design: no fault, and no pass of the pictures.
  it.fails('says that the pictures were not checked when the run left them out', () => {
    expect(whole(wholeRun()).state).toBe('pictures not checked');
  });

  // Purpose: the exit code is what a merge goes by: a run without its database result never gives the code of a green one.
  it.fails('ends with 0 for a pass only, and with a code of its own for a run of the check alone', () => {
    expect(check.VERDICT_EXIT).toEqual({ green: 0, 'pictures not checked': 0, red: 1, none: 1, running: 2, unread: 3, 'check only': 4 });
  });

  // Purpose: on 24 Dec 2026 the verdict read green while two database shards still ran.
  it.fails('is not finished while a database job still runs or is not there yet', () => {
    for (const name of DATABASE) {
      expect(whole([...without(name), going(name)], 'in_progress').state, `${name} running`).toBe('running');
      expect(whole(without(name), 'in_progress').state, `${name} missing`).toBe('running');
    }
  });

  // Purpose: a database job that failed, was cancelled or was skipped is no proof, and one that never came is none either.
  it.fails('is red when a database job did not pass, or the run ended without it', () => {
    for (const name of DATABASE) {
      for (const conclusion of ['failure', 'cancelled', 'skipped', 'timed_out']) {
        const verdict = whole([...without(name), ended(name, conclusion)]);
        expect(verdict.state, `${name} ${conclusion}`).toBe('red');
        expect(verdict.words).toContain(`${name}: ${conclusion}`);
      }
      expect(whole(without(name)).state, `${name} never came`).toBe('red');
    }
  });

  // Purpose: every job counts, one this script does not know by name included; only a job skipped by design does not.
  it.fails('is red when any other job of the run failed or was cancelled', () => {
    for (const name of ['changes', 'a job added later'])
      for (const conclusion of ['failure', 'cancelled'])
        expect(whole([...without(name), ended(name, conclusion)]).state, `${name} ${conclusion}`).toBe('red');
  });

  // Purpose: a run that still goes may yet add a job or fail one, so it is never green.
  it.fails('is not finished while the run itself is not over', () => {
    expect(whole(wholeRun(), 'in_progress').state).toBe('running');
    expect(whole([...wholeRun(), going('a job added later')], 'in_progress').words).toContain('a job added later');
  });

  // Purpose: layout is red by design only when no picture was checked; a red picture check is a real one.
  it.fails('takes a red layout only when the pictures were left out', () => {
    const checked = [...without(PICTURES), passed('layout shard 1/12'), ended('layout shard 2/12', 'failure')];
    expect(whole(checked)).toMatchObject({ state: 'red', words: 'layout: failure, layout shard 2/12: failure' });
    expect(whole([...without(PICTURES), ended(PICTURES, 'cancelled')]).state, 'cancelled before they began').toBe('red');
    expect(whole(without(PICTURES)).state, 'no word on the pictures').toBe('red');
    expect(whole([...without('layout'), ended('layout', 'cancelled')]).state, 'layout itself cancelled').toBe('red');
  });

  // Purpose: a run with check_only holds no database result, so it never reads as green; its answer has a name of its own.
  it.fails('says that a run of the check alone left the database tests out', () => {
    const alone = [...without(...DATABASE), passed('database (left out)'), ended('database shard ${{ matrix.shard }}/3', 'skipped')];
    const unchecked = alone.filter((job) => job.name !== 'check');
    expect(whole(alone).state).toBe('check only');
    expect(whole(alone, 'in_progress').state).toBe('running');
    expect(whole([...unchecked, ended('check', 'failure')]).state).toBe('red');
    expect(whole(unchecked).state).toBe('red');
  });

  // Purpose: the database jobs judged are the workflow's own, so a shard added or renamed there cannot be left out here.
  it.fails('names every database job the workflow runs', () => {
    const workflow = readFileSync(new URL('../.github/workflows/check.yml', import.meta.url), 'utf8');
    const shards = JSON.parse(/database_all == 'false' && '\[1\]' \|\| '(\[[^\]]+\])'\) \}\}/.exec(workflow)[1]);
    const of = /\n {4}name: database shard \$\{\{ matrix\.shard \}\}\/(\d+)\n/.exec(workflow)[1];
    expect([...check.DATABASE_JOBS].sort()).toEqual(['database', ...shards.map((shard) => `database shard ${shard}/${of}`)].sort());
    expect(workflow).toContain(`name: \${{ inputs.check_only && '${check.DATABASE_LEFT_OUT}' || 'database' }}`);
  });

  // Purpose: no run and no answer from GitHub are never a pass here either.
  it('is none without a run, and unread without an answer', () => {
    expect(check.wholeVerdictOn(SHA, () => ({ workflow_runs: [] })).state).toBe('none');
    expect(check.wholeVerdictOn(SHA, () => ({})).state).toBe('unread');
  });

  // Purpose: the commit hook asks only whether the merged commit passed the full check, so its answer stays as it was.
  it('leaves the verdict the commit hook reads as it was', () => {
    const jobs = [...without(...DATABASE), going('database shard 1/3')];
    expect(check.verdictOn(SHA, github(jobs, 'in_progress')).state).toBe('green');
  });
});
