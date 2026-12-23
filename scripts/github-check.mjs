// The full check on GitHub in place of the one before each commit: a trial on two loops (Francis, 23 Dec 2026, "Try it
// on the Player tab", #1899, and "Yes, for the Scene too", #1918; retro of Scene advance, finding 4; docs/testing.md,
// The GitHub check trial). On a ticket branch of a loop named in TRIAL_LOOPS, in a cloud session, the pre-commit hook
// runs the quick check. The full check is then a run of .github/workflows/check.yml, started by hand on the pushed
// commit. The hook calls:
//   node scripts/github-check.mjs quick   exit 0 when this commit gets the quick check: the trial is on, this is a
//                                         cloud session, and the branch is a numbered ticket branch of a loop in
//                                         it; else 1, and the full check runs
//   node scripts/github-check.mjs known   exit 0 when this is a merge into a loop's branch or one of its ticket
//                                         branches, in a cloud session, whose tree is the merged commit's own, and that
//                                         exact commit has a green GitHub check; else 1, and the full check runs
// scripts/check-slot.sh calls:
//   node scripts/github-check.mjs trial   exit 0 on a loop's branch or one of its ticket branches, on any machine: a
//                                         merge there needs --no-ff, since a fast-forward runs no hook and would land
//                                         a cloud ticket's commits, which had the quick check only
// A builder and the driver call:
//   node scripts/github-check.mjs verdict [<commit>]   the GitHub check of a commit (default HEAD), in one line. Exit 0
//                                         green, 1 red or no run, 2 not finished, 3 GitHub or the commit not read
// Green means: the newest run by hand of check.yml on that exact commit has the job `check` and each of its parts
// green. A pull request's run does not count: it checks the commit merged with its base, which is another tree.
// The run's own result is not read, because its layout job is red by design when the pictures are left out.
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mergedTip } from './checked-tree.mjs';

/** The Scene's ticket branches: `scene-<number>` or `scene-<number>-<words>`. scripts/github-repeats.mjs uses it too. */
export const SCENE_TICKET = /^scene-\d+(-|$)/;

/** The trial's one switch: each loop's integration branch, with the names of its ticket branches. {} is off. */
export const TRIAL_LOOPS = {
  'player-tab': /^player-tab-\d+(-|$)/,
  'scene-build': SCENE_TICKET,
};

const REPO = 'Withywindle-Grove/Ogham';

/** The jobs of check.yml that together are `npm run check`, and the one that sums them up. */
export const FULL_CHECK_JOBS = ['check', 'check part static', 'check part tests 1/3', 'check part tests 2/3', 'check part tests 3/3'];

/** True in a cloud session; false on Francis's PC. */
export const inCloud = (env = process.env, platform = process.platform) => env.CLAUDE_CODE_REMOTE === 'true' && platform !== 'win32';

/** What the trial says of a branch: 'ticket', 'loop' (an integration branch), or null when it does not apply. */
export function trialRole(branch, { loops = TRIAL_LOOPS, env = process.env, platform = process.platform } = {}) {
  return inCloud(env, platform) ? branchRole(branch, loops) : null;
}

/** The same from the branch's name alone, on any machine. */
export function branchRole(branch, loops = TRIAL_LOOPS) {
  if (!branch) return null;
  if (Object.hasOwn(loops, branch)) return 'loop';
  return Object.values(loops).some((tickets) => tickets.test(branch)) ? 'ticket' : null;
}

/** The loop whose ticket branches `branch` is named like (`scene-build` for `scene-1804-group`), or undefined. */
export const loopOf = (branch, loops = TRIAL_LOOPS) => Object.keys(loops).find((loop) => loops[loop].test(branch));

/** The newest run by hand on exactly `sha`, or undefined. */
export function newestRun(runs, sha) {
  return runs
    .filter((run) => run.head_sha === sha && run.event === 'workflow_dispatch')
    .reduce((a, b) => (a === undefined || b.id > a.id ? b : a), undefined);
}

/** The verdict on a run's jobs: 'green' only when every FULL_CHECK_JOBS job succeeded. */
export function judgeJobs(jobs) {
  const named = FULL_CHECK_JOBS.map((name) => ({ name, job: jobs.find((job) => job.name === name) }));
  const red = named.filter(({ job }) => job?.status === 'completed' && job.conclusion !== 'success');
  if (red.length > 0) return { state: 'red', words: red.map(({ name, job }) => `${name}: ${job.conclusion}`).join(', ') };
  const waiting = named.filter(({ job }) => job?.status !== 'completed');
  if (waiting.length > 0) return { state: 'running', words: `not finished: ${waiting.map(({ name }) => name).join(', ')}` };
  return { state: 'green', words: 'every part of the full check passed' };
}

/** One GitHub read, as an object; throws when GitHub gives no answer. */
export function gh(path) {
  const out = spawnSync('gh', ['api', `repos/${REPO}/${path}`], { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  if (out.error) throw new Error(`gh did not run (${out.error.code})`);
  if (out.status !== 0) throw new Error((out.stderr || out.stdout).trim().split('\n')[0]);
  return JSON.parse(out.stdout);
}

/** The GitHub check of one commit: { state: 'green' | 'red' | 'running' | 'none' | 'unread', words, url }. */
export function verdictOn(sha, read = gh) {
  try {
    const { workflow_runs: runs } = read(`actions/workflows/check.yml/runs?head_sha=${sha}&event=workflow_dispatch&per_page=100`);
    const run = newestRun(runs, sha);
    if (run === undefined) return { state: 'none', words: 'no run by hand on this commit' };
    const { jobs } = read(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
    const verdict = judgeJobs(jobs);
    // A run that ended without one of the jobs will never have it.
    if (verdict.state === 'running' && run.status === 'completed') verdict.state = 'red';
    return { ...verdict, url: run.html_url };
  } catch (error) {
    return { state: 'unread', words: `GitHub not read: ${error.message}` };
  }
}

/** A verdict in one line, headed by the script's name. */
export const line = (name, sha, { state, words, url }) => `${name}: ${sha.slice(0, 8)}: ${state} (${words})${url ? ` ${url}` : ''}`;

/** What git prints, or null when it fails. */
export const git = (...args) => {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
};
export const branchNow = () => git('symbolic-ref', '-q', '--short', 'HEAD');
const role = () => trialRole(branchNow());

function known() {
  if (role() === null) return 1;
  const sha = mergedTip();
  if (!sha) return 1;
  const verdict = verdictOn(sha);
  console.log(line('github-check', sha, verdict));
  return verdict.state === 'green' ? 0 : 1;
}

function verdict(ref = 'HEAD') {
  const sha = git('rev-parse', '-q', '--verify', `${ref}^{commit}`);
  if (!sha) {
    console.error(`github-check: ${ref} is not a commit here.`);
    return 3;
  }
  const result = verdictOn(sha);
  console.log(line('github-check', sha, result));
  return { green: 0, red: 1, none: 1, running: 2, unread: 3 }[result.state];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [step, arg] = process.argv.slice(2);
  const steps = { quick: () => (role() === 'ticket' ? 0 : 1), known, trial: () => (branchRole(branchNow()) === null ? 1 : 0), verdict: () => verdict(arg) };
  if (!steps[step]) {
    console.error('Usage: node scripts/github-check.mjs quick | known | trial | verdict [<commit>]');
    process.exit(3);
  }
  process.exit(steps[step]());
}
