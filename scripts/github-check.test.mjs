// Tests for the rules of a ticket's check on GitHub (scripts/github-check.mjs; #1899, #2233). The commit hook's side of
// it, through real git, is in scripts/checked-tree.test.mjs.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { branchRole, cloudRole, FULL_CHECK_JOBS, judgeJobs, nameNote, newestRun, verdictOn } from './github-check.mjs';

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const cloud = { on: true, env:{ CLAUDE_CODE_REMOTE: 'true' }, platform: 'linux' };
const passed = (name) => ({ name, status: 'completed', conclusion: 'success' });
const allPassed = () => FULL_CHECK_JOBS.map(passed);
const byHand = (more = {}) => ({ id: 1, head_sha: SHA, event: 'workflow_dispatch', status: 'completed', html_url: 'https://example.invalid/run/1', ...more });
/** A stand-in for GitHub: the runs it lists, and each run's jobs by run id. */
const github = (runs, jobs) => (path) =>
  path.startsWith('actions/workflows/') ? { workflow_runs: runs } : { jobs: jobs[/^actions\/runs\/(\d+)\/jobs/.exec(path)[1]] };

describe('where the checks on GitHub apply', () => {
  // Purpose: a ticket branch of any loop is known by its ticket number, a loop that no list ever named too (#2233).
  it.each(['bog-loop-1833', 'bog-loop-1833-page', 'town-2241-pack-fields', 'scene-repairs-2355', 'text-marks-2367-bold-2', 'review-2407-fixes-a'])(
    'takes %s for a ticket branch',
    (branch) => expect(branchRole(branch, true)).toBe('ticket'),
  );

  // Purpose: a plain name with no ticket number is an integration branch, so a commit there gets the full check. A date,
  // a short number and a number with a letter on it are no ticket number.
  it.each(['town', 'bog-loop', 'bog-loop-fixes', 'retro-2026-12-27', 'bog-loop-1833b', 'encounter-loop-3', 'Bog-loop-1833', '1833-page', 'bog-loop-1833-'])(
    'takes %s for an integration branch',
    (branch) => expect(branchRole(branch, true)).toBe('loop'),
  );

  // Purpose: main, a fault's branch (its test guards need the full check) and a name with a slash are outside, with a
  // ticket number too; so is no branch at all.
  it.each(['main', 'HEAD', 'fix-2241-town', 'fix-bog-loop-1833', 'claude/bog-loop-1833', 'dependabot/npm/x-1833', '', null])('leaves %s outside', (branch) =>
    expect(branchRole(branch, true)).toBeNull(),
  );

  // Purpose: a session on the PC keeps the full check before each commit, whatever its settings say.
  it('applies in a cloud session only', () => {
    expect(cloudRole('bog-loop-1833', cloud)).toBe('ticket');
    for (const value of [undefined, '', 'false', '1']) expect(cloudRole('bog-loop-1833', { ...cloud, env: { CLAUDE_CODE_REMOTE: value } })).toBeNull();
    expect(cloudRole('bog-loop-1833', { ...cloud, platform: 'win32' })).toBeNull();
  });

  // Purpose: the one switch turns the checks on GitHub off for every branch.
  it('applies nowhere when the switch is off', () => {
    for (const branch of ['bog-loop', 'bog-loop-1833']) {
      expect(cloudRole(branch, { ...cloud, on: false })).toBeNull();
      expect(branchRole(branch, false)).toBeNull();
    }
  });

  // Purpose: a builder in the cloud whose branch has a wrong name learns why its commit takes 25 minutes, and the name
  // to give it. No word where the full check is the rule: a ticket branch, a fault's, main, the PC, or the switch off.
  it('says which name a ticket branch must have', () => {
    for (const branch of ['bog-loop-1833b', 'bog-loop', 'claude/bog-loop-1833']) {
      expect(nameNote(branch, cloud), branch).toContain(`"${branch}" is not the name of a ticket branch`);
      expect(nameNote(branch, cloud)).toContain('<loop>-<ticket number>-<words>');
      expect(nameNote(branch, { ...cloud, env: {} })).toBeNull();
      expect(nameNote(branch, { ...cloud, on: false })).toBeNull();
    }
    for (const branch of ['bog-loop-1833-page', 'fix-1833-page', 'main', null]) expect(nameNote(branch, cloud), String(branch)).toBeNull();
  });
});

describe('the verdict on a commit', () => {
  // Purpose: only a run in which the summary job and all four parts passed is the full check.
  it('is green only when every job of the full check passed', () => {
    expect(judgeJobs(allPassed()).state).toBe('green');
    for (const name of FULL_CHECK_JOBS) {
      const others = allPassed().filter((job) => job.name !== name);
      expect(judgeJobs(others).state, `${name} missing`).toBe('running');
      expect(judgeJobs([...others, { name, status: 'in_progress', conclusion: null }]).state, `${name} running`).toBe('running');
      for (const conclusion of ['failure', 'cancelled', 'skipped', 'neutral', 'timed_out'])
        expect(judgeJobs([...others, { name, status: 'completed', conclusion }]).state, `${name} ${conclusion}`).toBe('red');
    }
  });

  // Purpose: the run's red layout job (the pictures were left out) does not make the full check red.
  it('does not read the jobs outside the full check', () => {
    const jobs = [...allPassed(), { name: 'layout', status: 'completed', conclusion: 'failure' }];
    expect(verdictOn(SHA, github([byHand({ conclusion: 'failure' })], { 1: jobs }))).toMatchObject({ state: 'green', url: 'https://example.invalid/run/1' });
  });

  // Purpose: a pull request's run checks another tree (merged with its base), and another commit's run proves nothing.
  it('takes a run by hand on that exact commit, and no other run', () => {
    const jobs = { 1: allPassed() };
    expect(verdictOn(SHA, github([], jobs)).state).toBe('none');
    expect(verdictOn(SHA, github([byHand({ head_sha: OTHER })], jobs)).state).toBe('none');
    for (const event of ['pull_request', 'push', 'schedule']) expect(verdictOn(SHA, github([byHand({ event })], jobs)).state, event).toBe('none');
  });

  // Purpose: a green run does not hide a later red or unfinished one on the same commit; a later green one cures a red.
  it('judges the newest run on the commit', () => {
    const red = [{ name: 'check', status: 'completed', conclusion: 'failure' }];
    const two = [byHand({ id: 2 }), byHand({ id: 1 })];
    expect(newestRun([...two].reverse(), SHA).id).toBe(2);
    expect(verdictOn(SHA, github(two, { 1: allPassed(), 2: red })).state).toBe('red');
    expect(verdictOn(SHA, github([byHand({ id: 2, status: 'queued' }), byHand()], { 1: allPassed(), 2: [] })).state).toBe('running');
    expect(verdictOn(SHA, github(two, { 1: red, 2: allPassed() })).state).toBe('green');
  });

  // Purpose: a run that ended without one of the jobs never gets it, so nobody waits for it.
  it('is red when the run ended without a job of the full check', () => {
    expect(verdictOn(SHA, github([byHand()], { 1: allPassed().slice(1) })).state).toBe('red');
  });

  // Purpose: no answer from GitHub is never a pass.
  it('is unread when GitHub gives no answer', () => {
    const silent = () => {
      throw new Error('no network');
    };
    expect(verdictOn(SHA, silent)).toEqual({ state: 'unread', words: 'GitHub not read: no network' });
    expect(verdictOn(SHA, () => ({})).state).toBe('unread');
  });

  // Purpose: the names judged are the workflow's own, so a part added or renamed there cannot be left out here.
  it('names every part the workflow runs', () => {
    const workflow = readFileSync(new URL('../.github/workflows/check.yml', import.meta.url), 'utf8');
    const parts = /\n {8}part: \[([^\]]+)\]/.exec(workflow)[1].split(', ');
    expect(workflow).toContain('name: check part ${{ matrix.part }}');
    expect([...FULL_CHECK_JOBS].sort()).toEqual(['check', ...parts.map((part) => `check part ${part}`)].sort());
  });
});
