// The merge guard's five repeat test runs on GitHub, for the Scene (Francis, 23 Dec 2026, "Yes, build it for the
// Scene"; #1913; docs/testing.md, The five runs on GitHub). A merge for scene-build is made on a ticket branch first
// (scene-build's tip merged into it); .github/workflows/repeats.yml then runs the tests five times on that commit, side
// by side, and the merge into scene-build takes that same tree. The commit hook calls:
//   node scripts/github-repeats.mjs plan <merged commit> [known]   prints how this merge's tests are repeated; `known`
//                                         says that the merge's tree is the merged commit's own and passed the full check
//       github    a merge into a numbered Scene ticket branch, in a cloud session: no repeat here. The merge into
//                 scene-build asks for it
//       proved    a merge into scene-build of a known tree whose commit has its five green runs: no repeat
//       staged    any other known tree: the test files this merge changes, 5 times here
//       related   anything else: the tests related to the merge, 5 times here. Also a known tree going into scene-build
//                 with a merge of its own that is not proved: its repeats may have been left to GitHub
// scripts/check-slot.sh calls:
//   node scripts/github-repeats.mjs covers   exit 0 on scene-build or a numbered Scene ticket branch, on any machine: a
//                                         merge there needs --no-ff, since a fast-forward runs no hook
// A builder and the driver call:
//   node scripts/github-repeats.mjs verdict [<commit>]   the five runs of a commit (default HEAD), in one line. Exit 0
//                                         green, 1 red or no run, 2 not finished, 3 GitHub or the commit not read
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { branchNow, gh, git, line } from './github-check.mjs';

/** The one switch: the integration branch this covers. Set it to null to turn it off. */
export const REPEATS_LOOP = 'scene-build';
/** Its ticket branches: `scene-<number>` or `scene-<number>-<words>`. */
const TICKET = /^scene-\d+(-|$)/;

/** The jobs of repeats.yml that together are the five runs. */
export const REPEAT_JOBS = [1, 2, 3, 4, 5].map((n) => `repeat ${n}/5`);

/** What this covers of a branch: 'loop' (the integration branch), 'ticket', or null. */
export function repeatsRole(branch, loop = REPEATS_LOOP) {
  if (!loop || !branch) return null;
  if (branch === loop) return 'loop';
  return TICKET.test(branch) ? 'ticket' : null;
}

/**
 * The verdict on all the runs of one commit, each given as its jobs, every attempt included; null when they do not
 * decide it. One red repeat in any of them is red for good: a race passes on a second try. Green needs one run with all
 * five green.
 */
export function judgeRuns(runs) {
  const repeats = runs.map((jobs) => jobs.filter((job) => REPEAT_JOBS.includes(job.name) && job.status === 'completed'));
  const bad = repeats.flat().filter((job) => !['success', 'cancelled', 'skipped'].includes(job.conclusion));
  if (bad.length > 0) return { state: 'red', words: `${bad.map((job) => `${job.name}: ${job.conclusion}`).join(', ')}; a second run does not clear it` };
  if (repeats.some((jobs) => REPEAT_JOBS.every((name) => jobs.some((job) => job.name === name && job.conclusion === 'success'))))
    return { state: 'green', words: 'all five runs passed' };
  return null;
}

/** The five runs of one commit: { state: 'green' | 'red' | 'running' | 'none' | 'unread', words, url }. */
export function repeatsVerdict(sha, read = gh) {
  try {
    const { workflow_runs: listed } = read(`actions/workflows/repeats.yml/runs?head_sha=${sha}&event=workflow_dispatch&per_page=100`);
    const runs = listed.filter((run) => run.head_sha === sha && run.event === 'workflow_dispatch').sort((a, b) => b.id - a.id);
    if (runs.length === 0) return { state: 'none', words: 'no run by hand on this commit' };
    const url = runs[0].html_url;
    const verdict = judgeRuns(runs.map((run) => read(`actions/runs/${run.id}/jobs?filter=all&per_page=100`).jobs));
    if (verdict) return { ...verdict, url };
    if (runs.some((run) => run.status !== 'completed')) return { state: 'running', words: 'not finished', url };
    return { state: 'red', words: 'no run has all five green', url };
  } catch (error) {
    return { state: 'unread', words: `GitHub not read: ${error.message}` };
  }
}

/** True when `merged` brings a merge of its own into HEAD, other than one of main: its repeats may be owed. */
function bringsMerges(merged) {
  const merges = git('rev-list', '--merges', '--parents', merged, '^HEAD', '^origin/main');
  if (merges === null) return true;
  return merges
    .split('\n')
    .filter(Boolean)
    .some((entry) => entry.split(' ').slice(2).some((parent) => git('merge-base', '--is-ancestor', parent, 'origin/main') === null));
}

/** How a merge's tests are repeated: 'github', 'proved', 'staged' or 'related' (the head of this file). */
export function repeatPlan({ role, cloud, known, verdict, owed }) {
  if (role === 'ticket' && cloud) return 'github';
  if (!known) return 'related';
  if (role !== 'loop') return 'staged';
  if (verdict() === 'green') return 'proved';
  return owed() ? 'related' : 'staged';
}

function plan(merged, known) {
  const verdict = () => {
    const result = repeatsVerdict(merged);
    console.error(line('github-repeats', merged, result));
    return result.state;
  };
  const cloud = process.env.CLAUDE_CODE_REMOTE === 'true' && process.platform !== 'win32';
  console.log(repeatPlan({ role: repeatsRole(branchNow()), cloud, known: known === 'known', verdict, owed: () => bringsMerges(merged) }));
  return 0;
}

function verdict(ref = 'HEAD') {
  const sha = git('rev-parse', '-q', '--verify', `${ref}^{commit}`);
  if (!sha) {
    console.error(`github-repeats: ${ref} is not a commit here.`);
    return 3;
  }
  const result = repeatsVerdict(sha);
  console.log(line('github-repeats', sha, result));
  return { green: 0, red: 1, none: 1, running: 2, unread: 3 }[result.state];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [step, ...args] = process.argv.slice(2);
  const steps = { plan: () => plan(...args), covers: () => (repeatsRole(branchNow()) === null ? 1 : 0), verdict: () => verdict(...args) };
  if (!steps[step] || (step === 'plan' && !args[0])) {
    console.error('Usage: node scripts/github-repeats.mjs plan <merged commit> [known] | covers | verdict [<commit>]');
    process.exit(3);
  }
  process.exit(steps[step]());
}
