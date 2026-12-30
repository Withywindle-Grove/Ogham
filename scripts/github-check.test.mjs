// Tests for the GitHub check trial's rules (scripts/github-check.mjs; #1899). The commit hook's side of it, through real
// git, is in scripts/checked-tree.test.mjs.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { branchRole, FULL_CHECK_JOBS, judgeJobs, newestRun, trialRole, TRIAL_LOOPS, verdictOn } from './github-check.mjs';

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const cloud = { loops: { 'bog-loop': /^bog-loop-\d+(-|$)/ }, env: { CLAUDE_CODE_REMOTE: 'true' }, platform: 'linux' };
const passed = (name) => ({ name, status: 'completed', conclusion: 'success' });
const allPassed = () => FULL_CHECK_JOBS.map(passed);
const byHand = (more = {}) => ({ id: 1, head_sha: SHA, event: 'workflow_dispatch', status: 'completed', html_url: 'https://example.invalid/run/1', ...more });
/** A stand-in for GitHub: the runs it lists, and each run's jobs by run id. */
const github = (runs, jobs) => (path) =>
  path.startsWith('actions/workflows/') ? { workflow_runs: runs } : { jobs: jobs[/^actions\/runs\/(\d+)\/jobs/.exec(path)[1]] };

describe('where the trial applies', () => {
  // Purpose: the loop's ticket branches are named by their ticket number; no other branch gets the quick check.
  it('takes the loop and its numbered ticket branches, and no other branch', () => {
    expect(trialRole('bog-loop', cloud)).toBe('loop');
    expect(trialRole('bog-loop-1833-page', cloud)).toBe('ticket');
    expect(trialRole('bog-loop-1833', cloud)).toBe('ticket');
    for (const branch of ['main', 'bog-loop-fixes', 'bog-loop-1833b', 'bog-loops-1833', 'fix-bog-loop-1833', 'claude/bog-loop-1833', 'scene-build', '', null])
      expect(trialRole(branch, cloud), String(branch)).toBeNull();
  });

  // Purpose: a session on the PC keeps the full check before each commit, whatever its settings say.
  it('applies in a cloud session only', () => {
    for (const value of [undefined, '', 'false', '1']) expect(trialRole('bog-loop-1833', { ...cloud, env: { CLAUDE_CODE_REMOTE: value } })).toBeNull();
    expect(trialRole('bog-loop-1833', { ...cloud, platform: 'win32' })).toBeNull();
  });

  // Purpose: a switch that names no loop ends the trial everywhere.
  it('applies nowhere when the switch is off', () => {
    for (const branch of ['bog-loop', 'bog-loop-1833', 'null', 'null-1833']) {
      expect(trialRole(branch, { ...cloud, loops: {} })).toBeNull();
      expect(branchRole(branch, {})).toBeNull();
    }
  });

  // Purpose: the trial covers five loops at most, the Player tab, the Scene, its speed, the Magic tab and the town, each
  // with its numbered ticket branches and no other loop's (scene-advance, scene-pack) nor the old branch
  // town-settlement. Another loop needs an edit here.
  it('names the Player tab, the Scene, its speed, the Magic tab and the town at most', () => {
    const tickets = { 'player-tab': 'player-tab-1833-page', 'scene-build': 'scene-1742-tiles', 'scene-speed': 'scene-2301-page', 'magic-tab': 'magic-tab-1002-cast-statuses', town: 'town-2241-pack-fields', 'scene-repairs': 'scene-2355-links-open', 'text-marks': 'scene-2365-text-marks' };
    for (const loop of Object.keys(TRIAL_LOOPS)) {
      expect(Object.keys(tickets)).toContain(loop);
      expect(branchRole(loop)).toBe('loop');
      expect(branchRole(tickets[loop])).toBe('ticket');
    }
    for (const branch of ['main', 'player-tab-page', 'scene-build-1742', 'scene-advance-12', 'scene-pack-205-rows', 'scene-1742b', 'fix-scene-1742', 'magic-tab-page', 'magic-tab-1002b', 'fix-magic-tab-1002', 'town-settlement', 'town-2241b', 'fix-town-2241'])
      expect(branchRole(branch), branch).toBeNull();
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
