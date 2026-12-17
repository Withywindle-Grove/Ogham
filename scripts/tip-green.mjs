// Is the pushed tip of a branch green on CI? (retro of fixes loop 3, finding 2). The `database` check of the
// integration branch was red 5 h 17 min across 6 merges, and the review started on the red tip; the reader faults
// loop had the same fault for 11 h. A line in driver.md did not hold twice, so this is a check: `scripts/check-slot.sh
// git merge` runs it on the branch it merges into, and the review brief runs it before the review starts.
//
// Usage: npm run tip:green -- <branch or commit sha>
// Reads the check runs of the branch's tip on GitHub (through `gh api`) and looks at the jobs WATCHED.
// Exit 0: each one is green (or skipped), or the tip has none to read (an origin not on GitHub, a branch not pushed,
//         a branch with no open pull request and no runs).
// Exit 1: one is red (failed, cancelled, timed out). A fresh worker fixes it first; its branch is then merged with
//         `scripts/check-slot.sh git merge --no-ff --fixes-red <its branch>`.
// Exit 2: one is still running, or not started on a branch with an open pull request. Wait, then run this again.
// Exit 3: it could not read GitHub (gh missing, not signed in, no network). Nothing is merged on a guess.
// For a branch that changes `src/` against main, it also says when no full layout run (a Check run started by hand,
// `workflow_dispatch`) exists on the branch: a warning, the exit code unchanged (retro of the Scene loop, finding 1:
// driver.md asked for one after the first screen moved, and the first ran 5.5 days later).
// OGHAM_TIP_GREEN_RUNS (for testing only): a JSON file read in place of GitHub, `{ "check_runs": [...], "pr_open":
// false, "changes_src": true, "layout_full_runs": 0 }`, or `{ "missing": true }` for a branch not on GitHub.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The jobs of `.github/workflows/check.yml` that must be green before a merge or a review. */
export const WATCHED = ['check', 'database'];

/**
 * The layout shards (`layout shard N/12`) are judged only when some ran on the tip: they run only for a ready pull
 * request, so none is normal on a draft. The summary `layout` job stays unwatched: it is red on every draft for the
 * guard "Pictures not checked yet". A real red shard sat 29 h unread (retro of speed at the table, finding 2).
 */
const SHARD = /^layout shard \d+\/\d+$/;

const GREEN = ['success', 'skipped', 'neutral'];

/**
 * The verdict on a tip from its check runs: for each watched job its newest run (re-runs keep the older ones), and
 * one word for the whole. `prOpen`: a pull request is open for the branch, so a job with no run is still to start.
 */
export function judgeTip(checkRuns, { prOpen = false } = {}) {
  const actions = checkRuns.filter((r) => (r.app?.slug ?? 'github-actions') === 'github-actions');
  const shards = [...new Set(actions.filter((r) => SHARD.test(r.name)).map((r) => r.name))].sort();
  const jobs = [...WATCHED, ...shards].map((name) => {
    const runs = actions.filter((r) => r.name === name);
    const newest = runs.reduce((a, b) => (a === undefined || b.id > a.id ? b : a), undefined);
    if (newest === undefined) return { name, state: prOpen ? 'running' : 'none', words: prOpen ? 'not started yet' : 'no run' };
    if (newest.status !== 'completed') return { name, state: 'running', words: `still ${newest.status.replace('_', ' ')}` };
    if (GREEN.includes(newest.conclusion)) return { name, state: 'green', words: newest.conclusion };
    return { name, state: 'red', words: newest.conclusion ?? 'no conclusion', url: newest.html_url };
  });
  const has = (state) => jobs.some((j) => j.state === state);
  const verdict = has('red') ? 'red' : has('running') ? 'running' : jobs.every((j) => j.state === 'none') ? 'none' : 'green';
  return { verdict, jobs };
}

const EXIT = { green: 0, none: 0, red: 1, running: 2 };

/**
 * The warning for a branch with no full layout run, or null: only when the branch changes `src/` and no Check run
 * started by hand exists on it (unknowns give no warning).
 */
export function layoutRunWarning(ref, { changesSrc, fullRuns }) {
  if (changesSrc !== true || fullRuns !== 0) return null;
  return (
    `tip:green: no full layout run on ${ref} yet, and it changes src/. Start one (gh workflow run check.yml --ref ${ref}) ` +
    'and read it before the review: a run by hand checks every layout spec, pictures included (.claude/agents/driver.md).'
  );
}

/** Whether the branch changes `src/` against origin/main, from the local clone; undefined when git cannot say. */
function changesSrc(ref, cwd) {
  for (const head of [`origin/${ref}`, ref]) {
    try {
      const out = execFileSync('git', ['diff', '--name-only', `origin/main...${head}`, '--', 'src'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return out.trim() !== '';
    } catch {
      // try the next name
    }
  }
  return undefined;
}

/** "owner/name" from the origin's URL, or undefined when the origin is not on GitHub. */
export function githubRepo(url) {
  return /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?\/?$/.exec(url.trim())?.[1];
}

function gh(path, ...more) {
  const out = spawnSync('gh', ['api', path, ...more], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (out.error) return { error: `gh did not start (${out.error.code})` };
  if (out.status !== 0) return { error: (out.stderr || out.stdout).trim().split('\n')[0], notFound: /HTTP (404|422)/.test(out.stderr) };
  return { json: more.length > 0 ? out.stdout.trim() : JSON.parse(out.stdout) };
}

/** The tip's check runs and whether a pull request is open, from GitHub; or { missing } or { error }. */
function readGitHub(repo, ref) {
  const isSha = /^[0-9a-f]{40}$/.test(ref);
  let sha = ref;
  if (!isSha) {
    const commit = gh(`repos/${repo}/commits/${encodeURIComponent(ref)}`, '--jq', '.sha');
    if (commit.notFound) return { missing: true };
    if (commit.error) return { error: commit.error };
    sha = commit.json;
  }
  const checkRuns = [];
  for (let page = 1; page <= 10; page++) {
    const res = gh(`repos/${repo}/commits/${sha}/check-runs?per_page=100&page=${page}`);
    if (res.notFound) return { missing: true };
    if (res.error) return { error: res.error };
    checkRuns.push(...res.json.check_runs);
    if (res.json.check_runs.length < 100) break;
  }
  let prOpen = false;
  if (!isSha) {
    const pulls = gh(`repos/${repo}/pulls?state=open&per_page=1&head=${encodeURIComponent(`${repo.split('/')[0]}:${ref}`)}`);
    if (pulls.error) return { error: pulls.error };
    prOpen = pulls.json.length > 0;
  }
  let fullRuns;
  if (!isSha) {
    const runs = gh(`repos/${repo}/actions/workflows/check.yml/runs?branch=${encodeURIComponent(ref)}&event=workflow_dispatch&status=completed&per_page=1`);
    if (!runs.error) fullRuns = runs.json.total_count;
  }
  return { sha, checkRuns, prOpen, fullRuns };
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const ref = argv[0];
  if (!ref) {
    log('Usage: npm run tip:green -- <branch or commit sha>');
    return 3;
  }
  let url = '';
  try {
    url = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    // no origin: nothing to read
  }
  const repo = githubRepo(url);
  if (!repo) {
    log(`tip:green: ${ref}: the origin is not on GitHub, so there are no checks to read.`);
    return 0;
  }
  const read = env.OGHAM_TIP_GREEN_RUNS ? JSON.parse(readFileSync(env.OGHAM_TIP_GREEN_RUNS, 'utf8')) : readGitHub(repo, ref);
  if (read.error) {
    log(`tip:green: ${ref}: not checked. Could not read GitHub: ${read.error}`);
    log('Fix the GitHub access (gh api user), then run this again. Nothing is merged on a guess.');
    return 3;
  }
  if (read.missing) {
    log(`tip:green: ${ref} is not on GitHub yet, so there are no checks to read.`);
    return 0;
  }
  const { verdict, jobs } = judgeTip(read.check_runs ?? read.checkRuns ?? [], { prOpen: read.pr_open ?? read.prOpen });
  const at = read.sha ? ` (tip ${read.sha.slice(0, 8)})` : '';
  for (const j of jobs) log(`  ${j.name}: ${j.words}${j.url ? ` ${j.url}` : ''}`);
  if (verdict === 'green') log(`tip:green: ${ref}${at} is green.`);
  if (verdict === 'none') log(`tip:green: ${ref}${at} has no check runs (no open pull request): nothing to read.`);
  if (verdict === 'red') {
    log(`tip:green: ${ref}${at} is RED. A fresh worker fixes it first; nothing else merges into it, and no review starts on it.`);
    log('Merge the fix with: scripts/check-slot.sh git merge --no-ff --fixes-red <fix branch>');
  }
  if (verdict === 'running') log(`tip:green: ${ref}${at} is still being checked. Wait for it, then run this again.`);
  if (!/^[0-9a-f]{40}$/.test(ref)) {
    const warning = layoutRunWarning(ref, {
      changesSrc: read.changes_src ?? changesSrc(ref, cwd),
      fullRuns: read.layout_full_runs ?? read.fullRuns,
    });
    if (warning) log(warning);
  }
  return EXIT[verdict];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
