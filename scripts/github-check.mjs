// The full check on GitHub in place of the one before each commit, for every ticket branch in the cloud (Francis,
// 26 Dec 2026, "All eight", #2233; a trial on named loops from 23 Dec 2026, #1899; docs/testing.md, A ticket's check on
// GitHub). On a ticket branch (TICKET_BRANCH, below) in a cloud session the pre-commit hook runs the quick check. The full check is then
// a run of .github/workflows/check.yml, started by hand on the pushed commit. The hook calls:
//   node scripts/github-check.mjs quick   exit 0 when this commit gets the quick check: the switch is on, this is a
//                                         cloud session, and the branch is a ticket branch; else 1, and the full check
//                                         runs. In the cloud it then says which name a ticket branch must have
//   node scripts/github-check.mjs known   exit 0 when this is a merge into an integration branch or a ticket
//                                         branch, in a cloud session, whose tree is the merged commit's own, and that
//                                         exact commit has a green GitHub check; else 1, and the full check runs
// scripts/check-slot.sh calls:
//   node scripts/github-check.mjs covers  exit 0 on an integration branch or a ticket branch, on any machine, the
//                                         switch on or off (a branch may still owe its runs): a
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

/** The one switch for the checks on GitHub, the five repeats too (scripts/github-repeats.mjs): false turns them off. */
export const ON_GITHUB = true;

/**
 * A ticket branch: lower-case words, the ticket's number (three digits or more), then words or nothing, joined by
 * hyphens: `town-2241-pack-fields`, `scene-repairs-2355`. The word after the number starts with a letter, so a date
 * (`retro-2026-12-27`) is no ticket.
 */
export const TICKET_BRANCH = /^[a-z][a-z\d]*(-[a-z\d]+)*?-\d{3,}(-[a-z][a-z\d]*(-[a-z\d]+)*)?$/;

/** Names that are neither: `main`; a fault's branch (`fix-…`), whose test guards need the full check; a name with a slash. */
const OUTSIDE = /^(?:main|HEAD|fix-.*|.*\/.*)$/;

const REPO = 'Withywindle-Grove/Ogham';

/** The jobs of check.yml that together are `npm run check`, and the one that sums them up. */
export const FULL_CHECK_JOBS = ['check', 'check part static', 'check part tests 1/3', 'check part tests 2/3', 'check part tests 3/3'];

/** The jobs of check.yml that together are the database tests, and the one that sums them up. */
export const DATABASE_JOBS = ['database', 'database shard 1/4', 'database shard 2/4', 'database shard 3/4', 'database shard 4/4'];

/** The name `database` has in a run started with check_only, which leaves the database tests out. */
export const DATABASE_LEFT_OUT = 'database (left out)';

/** True in a cloud session; false on Francis's PC. */
export const inCloud = (env = process.env, platform = process.platform) => env.CLAUDE_CODE_REMOTE === 'true' && platform !== 'win32';

/**
 * What a branch's name says, on any machine: 'ticket'; 'loop', an integration branch, which is any other plain name; or
 * null for a branch outside (OUTSIDE), for none, and for every branch while the switch is off.
 */
export function branchRole(branch, on = ON_GITHUB) {
  if (!on || !branch || OUTSIDE.test(branch)) return null;
  return TICKET_BRANCH.test(branch) ? 'ticket' : 'loop';
}

/** The same in a cloud session; null on Francis's PC. */
export const cloudRole = (branch, { on = ON_GITHUB, env = process.env, platform = process.platform } = {}) =>
  inCloud(env, platform) ? branchRole(branch, on) : null;

/** What to say when a commit in the cloud gets the full check for its branch's name, or null. A fault's branch gets it by rule. */
export function nameNote(branch, { on = ON_GITHUB, env = process.env, platform = process.platform } = {}) {
  if (!on || !inCloud(env, platform) || !branch || branch === 'main' || branch.startsWith('fix-') || branchRole(branch, on) === 'ticket') return null;
  return (
    `github-check: "${branch}" is not the name of a ticket branch, so this commit gets the full check here (about 25 minutes). ` +
    'A ticket\'s branch named <loop>-<ticket number>-<words>, in lower case, gets the quick check, with the full one on GitHub. ' +
    'If this is a ticket, tell the driver, who names the branch; any other branch keeps its name (docs/testing.md, A ticket\'s check on GitHub).'
  );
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
const role = () => cloudRole(branchNow());

function quick(merged) {
  if (role() === 'ticket') return 0;
  // An integration branch takes merges: only a commit of one's own there may be a ticket's under a wrong name.
  const note = merged ? null : nameNote(branchNow());
  if (note) console.log(note);
  return 1;
}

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
  const steps = { quick: () => quick(arg), known, covers: () => (branchRole(branchNow(), true) === null ? 1 : 0), verdict: () => verdict(arg) };
  if (!steps[step]) {
    console.error('Usage: node scripts/github-check.mjs quick [<merged commit>] | known | covers | verdict [<commit>]');
    process.exit(3);
  }
  process.exit(steps[step]());
}
