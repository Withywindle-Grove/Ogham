// The full check on GitHub in place of the one before each commit: a trial on named loops (Francis, 23 Dec 2026, "Try
// it on the Player tab", #1899, and "Yes, for the Scene too", #1918; the Magic tab, his decision card, 25 Dec 2026;
// retro of Scene advance, finding 4; docs/testing.md, The GitHub check trial). On a ticket branch of a loop named in TRIAL_LOOPS, in a cloud session, the pre-commit hook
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
//                                         green, or all but the pictures passed and those were left out, which the line
//                                         says; 1 red or no run, 2 not finished, 3 GitHub or the commit not read, 4 check
//                                         only: the full check passed, but the run left the database tests out
// Both read the newest run by hand of check.yml on that exact commit. A pull request's run does not count: it checks
// the commit merged with its base, which is another tree.
// For `known`, green means that the job `check` and each of its parts passed: the hook asks for the full check alone.
// For `verdict`, green means that the run is over and every job passed, the database shards included (#2104), but for
// the jobs skipped by design. The run's own result is not read: a run that left the pictures out ends with a layout job
// that is red by design, which is no fault and no pass either.
import { execFileSync, spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mergedTip } from './checked-tree.mjs';

/** The Scene's ticket branches: `scene-<number>` or `scene-<number>-<words>`. scripts/github-repeats.mjs uses it too. */
export const SCENE_TICKET = /^scene-\d+(-|$)/;

/** The Magic tab's, in the same way: `magic-tab-<number>` or `magic-tab-<number>-<words>`. */
export const MAGIC_TICKET = /^magic-tab-\d+(-|$)/;

/** The Player tab's, in the same way: `player-tab-<number>` or `player-tab-<number>-<words>`. */
export const PLAYER_TICKET = /^player-tab-\d+(-|$)/;

/** The town's (#2238), in the same way: `town-<number>` or `town-<number>-<words>`; never `town-settlement`. */
export const TOWN_TICKET = /^town-\d+(-|$)/;

/** The trial's one switch: each loop's integration branch, with the names of its ticket branches. {} is off. */
export const TRIAL_LOOPS = {
  'player-tab': PLAYER_TICKET,
  'scene-build': SCENE_TICKET,
  // The Scene's speed (#2298), under Francis's standing yes to these checks on GitHub (25 Dec 2026, 16:16 UTC).
  'scene-speed': SCENE_TICKET,
  'magic-tab': MAGIC_TICKET,
  // The town's build (#2238), this loop only: its line comes out when the loop is on main.
  town: TOWN_TICKET,
  // The repairs of the Scene findings (#2369), this loop only: these two lines come out when both are on main.
  'scene-repairs': SCENE_TICKET,
  'text-marks': SCENE_TICKET,
};

const REPO = 'Withywindle-Grove/Ogham';

/** The jobs of check.yml that together are `npm run check`, and the one that sums them up. */
export const FULL_CHECK_JOBS = ['check', 'check part static', 'check part tests 1/3', 'check part tests 2/3', 'check part tests 3/3'];

/** The jobs of check.yml that together are the database tests, and the one that sums them up. */
export const DATABASE_JOBS = ['database', 'database shard 1/4', 'database shard 2/4', 'database shard 3/4', 'database shard 4/4'];

/** The name `database` has in a run started with check_only, which leaves the database tests out. */
export const DATABASE_LEFT_OUT = 'database (left out)';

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

/** The exit code of `verdict` for each answer. */
export const VERDICT_EXIT = { green: 0, 'pictures not checked': 0, red: 1, none: 1, running: 2, unread: 3, 'check only': 4 };

/** True when a run left the pictures out: GitHub lists its layout shards as skipped, and no other. */
function picturesLeftOut(jobs) {
  const shards = jobs.filter((job) => job.name.startsWith('layout shard '));
  return shards.length > 0 && shards.every((job) => job.conclusion === 'skipped');
}

/**
 * The verdict on every job of a run; `over`: the run itself has ended. 'red' when a job did not pass, or never came;
 * 'running' until the run is over; 'check only' or 'pictures not checked' when all passed but what the run left out;
 * else 'green'.
 */
function judgeRun(jobs, over) {
  const checkOnly = jobs.some((job) => job.name === DATABASE_LEFT_OUT);
  const due = checkOnly ? FULL_CHECK_JOBS : [...FULL_CHECK_JOBS, ...DATABASE_JOBS];
  const noPictures = picturesLeftOut(jobs);
  const excused = (job) =>
    (job.conclusion === 'skipped' && !due.includes(job.name)) || (job.name === 'layout' && job.conclusion === 'failure' && noPictures);
  const red = jobs.filter((job) => job.status === 'completed' && job.conclusion !== 'success' && !excused(job));
  if (red.length > 0) return { state: 'red', words: red.map((job) => `${job.name}: ${job.conclusion}`).join(', ') };
  const missing = due.filter((name) => !jobs.some((job) => job.name === name));
  const waiting = [...jobs.filter((job) => job.status !== 'completed').map((job) => job.name), ...missing];
  if (!over) return { state: 'running', words: `not finished: ${waiting.join(', ') || 'the run itself'}` };
  // A run that ended without one of the jobs will never have it.
  if (waiting.length > 0) return { state: 'red', words: `the run ended without: ${waiting.join(', ')}` };
  if (checkOnly) return { state: 'check only', words: 'the full check passed; the database tests were left out' };
  if (noPictures) return { state: 'pictures not checked', words: 'every other job passed, the database tests included' };
  return { state: 'green', words: 'every job passed, the database tests and the pictures included' };
}

/** One GitHub read, as an object; throws when GitHub gives no answer. */
export function gh(path) {
  const out = spawnSync('gh', ['api', `repos/${REPO}/${path}`], { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });
  if (out.error) throw new Error(`gh did not run (${out.error.code})`);
  if (out.status !== 0) throw new Error((out.stderr || out.stdout).trim().split('\n')[0]);
  return JSON.parse(out.stdout);
}

/** The newest run by hand on one commit, as `judge` sees its jobs: { state, words, url }; or 'none', or 'unread'. */
function judgeNewest(sha, read, judge) {
  try {
    const { workflow_runs: runs } = read(`actions/workflows/check.yml/runs?head_sha=${sha}&event=workflow_dispatch&per_page=100`);
    const run = newestRun(runs, sha);
    if (run === undefined) return { state: 'none', words: 'no run by hand on this commit' };
    const { jobs } = read(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`);
    return { ...judge(jobs, run.status === 'completed'), url: run.html_url };
  } catch (error) {
    return { state: 'unread', words: `GitHub not read: ${error.message}` };
  }
}

/** The full check of one commit, for the commit hook: 'green' | 'red' | 'running' | 'none' | 'unread'. */
export const verdictOn = (sha, read = gh) =>
  judgeNewest(sha, read, (jobs, over) => {
    const verdict = judgeJobs(jobs);
    // A run that ended without one of the jobs will never have it.
    return over && verdict.state === 'running' ? { ...verdict, state: 'red' } : verdict;
  });

/** The whole run of one commit, for a builder and the driver: the states above, 'check only' and 'pictures not checked'. */
export const wholeVerdictOn = (sha, read = gh) => judgeNewest(sha, read, judgeRun);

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
  const result = wholeVerdictOn(sha);
  console.log(line('github-check', sha, result));
  return VERDICT_EXIT[result.state] ?? 3;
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
