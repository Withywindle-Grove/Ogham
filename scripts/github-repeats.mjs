// The merge guard's five repeat test runs on GitHub, for the Scene (Francis, 23 Dec 2026, "Yes, build it for the
// Scene"; #1913; docs/testing.md, The five runs on GitHub), the Magic tab (his decision card, 25 Dec 2026),
// the Player tab and the Pack tab (his yes in the project chat, 25 Dec 2026, 16:10 UTC), and the shared parts (his
// decision card, "Yes, on GitHub", 28 Dec 2026, 00:25 UTC; this loop only). Below, scene-build and the Scene stand for
// each loop in REPEATS_LOOPS. A merge for scene-build is made on a ticket branch first (scene-build's tip merged into
// it); .github/workflows/repeats.yml then runs the tests five times on that commit, side by side, and the merge into
// scene-build takes that same tree. The commit hook calls:
//   node scripts/github-repeats.mjs plan <merged commit> [known]   prints how this merge's tests are repeated; `known`
//                                         says that the merge's tree is the merged commit's own and passed the full check
//       github    a merge into a numbered Scene ticket branch, in a cloud session: no repeat here. The merge into
//                 scene-build asks for it
//       proved    a merge into scene-build of a known tree whose commit has its five green runs: no repeat
//       staged    any other known tree: the test files this merge changes, 5 times here
//       related   anything else: the tests related to the merge, 5 times here. Also a known tree going into scene-build
//                 that owes repeats and is not proved: it brings a merge without the trailer `Repeats-settled`, which
//                 the hooks write on each merge that owes none (scripts/checked-tree.mjs)
// scripts/check-slot.sh calls:
//   node scripts/github-repeats.mjs covers   exit 0 on scene-build or a numbered Scene ticket branch, on any machine: a
//                                         merge there needs --no-ff, since a fast-forward runs no hook
// A builder and the driver call:
//   node scripts/github-repeats.mjs verdict [<commit>]   the five runs of a commit (default HEAD), in one line. Exit 0
//                                         green, 1 red or no run, 2 not finished, 3 GitHub or the commit not read
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SETTLED } from './checked-tree.mjs';
import { branchNow, branchRole, gh, git, inCloud, line, MAGIC_TICKET, PLAYER_TICKET, SCENE_TICKET, TOWN_TICKET } from './github-check.mjs';

/** The one switch: each integration branch this covers, with the names of its ticket branches. {} is off. */
export const REPEATS_LOOPS = {
  'scene-build': SCENE_TICKET,
  // The Scene's speed (#2298), under Francis's standing yes to these checks on GitHub (25 Dec 2026, 16:16 UTC).
  'scene-speed': SCENE_TICKET,
  'magic-tab': MAGIC_TICKET,
  'player-tab': PLAYER_TICKET,
  // Not in the GitHub check trial: its commits keep the full check on the machine that makes them.
  'pack-tab': /^pack-tab-\d+(-|$)/,
  // The town's build (#2238), this loop only: its line comes out when the loop is on main.
  town: TOWN_TICKET,
  // The repairs of the Scene findings (#2369), this loop only: these two lines come out when both are on main.
  'scene-repairs': SCENE_TICKET,
  'text-marks': SCENE_TICKET,
  // The join of the older pages with the campaign rules (#2541), one branch only, under Francis's standing approval of
  // these checks (25 Dec 2026, 16:16 UTC). The next commit on that branch takes this line out.
  'older-pages': /^claude\/project-thread-9mm799$/,
};

/** The jobs of repeats.yml that together are the five runs. */
export const REPEAT_JOBS = [1, 2, 3, 4, 5].map((n) => `repeat ${n}/5`);

/** What this covers of a branch: 'loop' (the integration branch), 'ticket', or null. */
export const repeatsRole = (branch, loops = REPEATS_LOOPS) => branchRole(branch, loops);

/**
 * The five runs of one commit: { state: 'green' | 'red' | 'running' | 'none' | 'unread', words, url }. Every run by hand
 * on it counts, and every attempt. One red repeat in any of them is red for good: a race passes on a second try. Green
 * needs one run with all five green, and no other run still going.
 */
export function repeatsVerdict(sha, read = gh) {
  try {
    const { workflow_runs: listed } = read(`actions/workflows/repeats.yml/runs?head_sha=${sha}&event=workflow_dispatch&per_page=100`);
    const runs = listed.filter((run) => run.head_sha === sha && run.event === 'workflow_dispatch').sort((a, b) => b.id - a.id);
    if (runs.length === 0) return { state: 'none', words: 'no run by hand on this commit' };
    const judged = runs.map((run) => {
      const { jobs } = read(`actions/runs/${run.id}/jobs?filter=all&per_page=100`);
      return { ...run, repeats: jobs.filter((job) => REPEAT_JOBS.includes(job.name) && job.status === 'completed') };
    });
    for (const run of judged) {
      const bad = run.repeats.filter((job) => !['success', 'cancelled', 'skipped'].includes(job.conclusion));
      if (bad.length > 0) return { state: 'red', words: `${bad.map((job) => `${job.name}: ${job.conclusion}`).join(', ')}; a second run does not clear it`, url: run.html_url };
    }
    const going = judged.find((run) => run.status !== 'completed');
    if (going) return { state: 'running', words: 'not finished', url: going.html_url };
    const whole = judged.find((run) => REPEAT_JOBS.every((name) => run.repeats.some((job) => job.name === name && job.conclusion === 'success')));
    if (whole) return { state: 'green', words: 'all five runs passed', url: whole.html_url };
    return { state: 'red', words: 'no run has all five green', url: runs[0].html_url };
  } catch (error) {
    return { state: 'unread', words: `GitHub not read: ${error.message}` };
  }
}

/** True when `merged` brings HEAD a merge, not yet in main, that no hook marked as owing no repeats. */
function owesRepeats(merged) {
  const merges = git('log', '--merges', `--format=%T %(trailers:key=${SETTLED},valueonly,separator=%x20)`, merged, '^HEAD', '^origin/main');
  if (merges === null) return true;
  return merges
    .split('\n')
    .filter(Boolean)
    .some((entry) => {
      const [tree, ...settled] = entry.trim().split(' ');
      return !settled.includes(tree);
    });
}

/** How a merge's tests are repeated: 'github', 'proved', 'staged' or 'related' (the head of this file). */
export function repeatPlan({ role, cloud, known, verdict, owed }) {
  if (role === 'ticket' && cloud) return 'github';
  if (!known) return 'related';
  if (role !== 'loop') return 'staged';
  if (!owed()) return 'staged';
  return verdict() === 'green' ? 'proved' : 'related';
}

function plan(merged, known) {
  const verdict = () => {
    const result = repeatsVerdict(merged);
    console.error(line('github-repeats', merged, result));
    return result.state;
  };
  console.log(repeatPlan({ role: repeatsRole(branchNow()), cloud: inCloud(), known: known === 'known', verdict, owed: () => owesRepeats(merged) }));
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
