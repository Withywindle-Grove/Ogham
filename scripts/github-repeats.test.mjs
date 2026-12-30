// Tests for the five repeat test runs on GitHub (scripts/github-repeats.mjs; #1913). The commit hook's side of it,
// through real git, is in scripts/checked-tree.test.mjs.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REPEAT_JOBS, REPEATS_LOOPS, repeatPlan, repeatsRole, repeatsVerdict } from './github-repeats.mjs';

const SHA = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const done = (name, conclusion = 'success') => ({ name, status: 'completed', conclusion });
const five = () => REPEAT_JOBS.map((name) => done(name));
/** Five jobs with the third one as given. */
const withThird = (job) => five().map((each) => (each.name === REPEAT_JOBS[2] ? { ...each, ...job } : each));
const byHand = (more = {}) => ({ id: 1, head_sha: SHA, event: 'workflow_dispatch', status: 'completed', html_url: 'https://example.invalid/run/1', ...more });
/** A stand-in for GitHub: the runs it lists, and each run's jobs by run id. */
const github = (runs, jobs) => (path) =>
  path.startsWith('actions/workflows/repeats.yml/') ? { workflow_runs: runs } : { jobs: jobs[/^actions\/runs\/(\d+)\/jobs\?filter=all/.exec(path)[1]] };
const verdictFor = (jobs, run = {}) => repeatsVerdict(SHA, github([byHand(run)], { 1: jobs })).state;

describe('where the five runs on GitHub apply', () => {
  // Purpose: only a loop's integration branch and its numbered ticket branches are covered; every other loop keeps its
  // repeats on the machine that merges.
  it('covers a loop and its numbered ticket branches, and no other branch', () => {
    const loops = { 'bog-loop': /^bog-loop-\d+(-|$)/ };
    expect(repeatsRole('bog-loop', loops)).toBe('loop');
    expect(repeatsRole('bog-loop-1742', loops)).toBe('ticket');
    expect(repeatsRole('bog-loop-1742-tiles', loops)).toBe('ticket');
    for (const branch of ['main', 'bog-loop-fixes', 'bog-loop-1742b', 'fix-bog-loop-1742', 'scene-build', 'claude/bog-loop-1742', '', null])
      expect(repeatsRole(branch, loops), String(branch)).toBeNull();
  });

  // Purpose: a switch that names no loop turns it off everywhere.
  it('covers nothing when the switch is off', () => {
    for (const branch of ['scene-build', 'scene-1742', 'magic-tab-1002', 'null']) expect(repeatsRole(branch, {})).toBeNull();
  });

  // Purpose: the switch covers the Scene, its speed, the Magic, Player and Pack tabs, the town, the two repair loops of
  // the big test and the older pages' one join at most, the loops Francis said yes to, each with its ticket branches.
  // Every other loop repeats its tests on the machine that merges.
  it('names the Scene, its speed, the Magic, Player and Pack tabs, the town, the two repair loops and the older pages at most', () => {
    const tickets = { 'scene-build': 'scene-1742-tiles', 'scene-speed': 'scene-2301-page', 'magic-tab': 'magic-tab-1002-cast-statuses', 'player-tab': 'player-tab-1833-page', 'pack-tab': 'pack-tab-1873-page', town: 'town-2241-pack-fields', 'scene-repairs': 'scene-2355-links-open', 'text-marks': 'scene-2365-text-marks', 'older-pages': 'claude/project-thread-9mm799' };
    for (const loop of Object.keys(REPEATS_LOOPS)) {
      expect(Object.keys(tickets)).toContain(loop);
      expect(repeatsRole(loop)).toBe('loop');
      expect(repeatsRole(tickets[loop])).toBe('ticket');
    }
    for (const branch of ['main', 'player-tab-page', 'player-tab-1833b', 'fix-player-tab-1833', 'pack-tab-page', 'pack-tab-1873b', 'shared-parts', 'shared-parts-2321-foot', 'scene-advance', 'scene-build-1742', 'scene-1742b', 'magic-tab-page', 'magic-tab-1002b', 'fix-magic-tab-1002', 'town-settlement', 'town-2241b', 'fix-town-2241'])
      expect(repeatsRole(branch), branch).toBeNull();
  });
});

describe('the verdict on a commit', () => {
  // Purpose: five green runs prove a commit; four green and one missing, cancelled or skipped do not.
  it('is green only when all five passed', () => {
    expect(verdictFor(five())).toBe('green');
    expect(verdictFor(five().slice(1))).toBe('red');
    for (const conclusion of ['cancelled', 'skipped', 'failure', 'timed_out', 'neutral']) expect(verdictFor(withThird({ conclusion })), conclusion).toBe('red');
    expect(verdictFor([])).toBe('red');
  });

  // Purpose: while a run goes on and none has failed, the answer is to wait; a failed repeat is red at once.
  it('is running until the five have ended, and red at the first failure', () => {
    const going = { status: 'in_progress', conclusion: null };
    expect(verdictFor(withThird(going), { status: 'in_progress' })).toBe('running');
    expect(verdictFor([], { status: 'queued' })).toBe('running');
    expect(verdictFor([...withThird(going), done(REPEAT_JOBS[0], 'failure')], { status: 'in_progress' })).toBe('red');
  });

  // Purpose: a race passes on a second try, so neither a new run nor a re-run job clears a red one on the same commit.
  it('stays red after a later green run or a re-run job', () => {
    const red = withThird({ conclusion: 'failure' });
    const two = [byHand({ id: 2 }), byHand()];
    expect(repeatsVerdict(SHA, github(two, { 1: red, 2: five() })).state).toBe('red');
    expect(verdictFor([...red, done(REPEAT_JOBS[2])])).toBe('red');
  });

  // Purpose: a cancelled run is no proof, but it found no fault either: a full green run beside it proves the commit.
  // The five greens must come from one run.
  it('takes one whole green run beside a cancelled one, and never adds two halves', () => {
    const two = [byHand({ id: 2 }), byHand()];
    const half = (from, to) => five().map((job, i) => (i >= from && i < to ? job : { ...job, conclusion: 'cancelled' }));
    expect(repeatsVerdict(SHA, github(two, { 1: half(0, 2), 2: five() })).state).toBe('green');
    expect(repeatsVerdict(SHA, github(two, { 1: half(0, 3), 2: half(3, 5) })).state).toBe('red');
  });

  // Purpose: a second run that is still going may yet find the race, so a green one beside it does not decide.
  it('waits for a second run that is still going', () => {
    const two = [byHand({ id: 2, status: 'in_progress' }), byHand()];
    expect(repeatsVerdict(SHA, github(two, { 1: five(), 2: [] })).state).toBe('running');
  });

  // Purpose: only a run by hand on that exact commit counts; a pull request's run tests another tree.
  it('takes a run by hand on that exact commit, and no other run', () => {
    for (const run of [{ head_sha: OTHER }, { event: 'pull_request' }, { event: 'push' }]) expect(verdictFor(five(), run), JSON.stringify(run)).toBe('none');
    expect(repeatsVerdict(SHA, github([], {})).state).toBe('none');
  });

  // Purpose: no answer from GitHub is never a pass.
  it('is unread when GitHub gives no answer', () => {
    const silent = () => {
      throw new Error('no network');
    };
    expect(repeatsVerdict(SHA, silent)).toEqual({ state: 'unread', words: 'GitHub not read: no network' });
    expect(repeatsVerdict(SHA, () => ({})).state).toBe('unread');
  });

  // Purpose: the names judged are the workflow's own, all five run the whole suite, one red does not stop the rest, and
  // a hang fails the test step (a job past its own limit reads as cancelled, which a second run may clear).
  it('names the jobs the workflow runs', () => {
    const workflow = readFileSync(new URL('../.github/workflows/repeats.yml', import.meta.url), 'utf8');
    const runs = /\n {8}run: \[([^\]]+)\]/.exec(workflow)[1].split(', ');
    expect(workflow).toContain('name: repeat ${{ matrix.run }}/5\n');
    expect(runs.map((n) => `repeat ${n}/5`)).toEqual(REPEAT_JOBS);
    expect(workflow).toContain('fail-fast: false');
    const [, step] = /\n {6}- run: npm test\n {8}timeout-minutes: (\d+)\n/.exec(workflow);
    const [, job] = /name: repeat [^\n]+\n[^\n]+\n {4}timeout-minutes: (\d+)\n/.exec(workflow);
    expect(Number(step)).toBeLessThan(Number(job));
  });
});

describe('how a merge repeats its tests', () => {
  const plan = (more) => repeatPlan({ role: 'loop', cloud: true, known: true, verdict: () => 'green', owed: () => true, ...more });

  const never = () => {
    throw new Error('asked');
  };

  // Purpose: a merge into scene-build goes without repeats only for a known tree with five green runs. With no proof, a
  // branch that owes its repeats runs the related tests here. One that owes none repeats its changed test files, as
  // before, and GitHub is not asked.
  it('takes scene-build without repeats only on proof', () => {
    expect(plan()).toBe('proved');
    expect(plan({ known: false })).toBe('related');
    for (const state of ['red', 'running', 'none', 'unread']) expect(plan({ verdict: () => state }), state).toBe('related');
    expect(plan({ verdict: never, owed: () => false })).toBe('staged');
  });

  // Purpose: a ticket branch leaves its repeats to GitHub in a cloud session only; the PC runs them, as before.
  it('leaves the repeats to GitHub on a cloud ticket branch only', () => {
    expect(plan({ role: 'ticket', known: false })).toBe('github');
    expect(plan({ role: 'ticket', known: false, cloud: false })).toBe('related');
    expect(plan({ role: 'ticket', cloud: false })).toBe('staged');
  });

  // Purpose: every other branch repeats as before, whatever GitHub says, and GitHub is not asked.
  it('changes nothing on another branch', () => {
    expect(plan({ role: null, verdict: never, owed: never })).toBe('staged');
    expect(plan({ role: null, known: false, verdict: never, owed: never })).toBe('related');
  });
});
