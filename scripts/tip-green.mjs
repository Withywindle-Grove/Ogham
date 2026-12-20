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
//         Exit 1 too for a branch whose open pull request conflicts with main: GitHub starts no CI run on it, so it
//         would wait on "not started yet" forever (retro of dungeon maps, finding 3: DM-G merged with no CI). Merge
//         main in first. A commit sha reads no pull request, so it is not checked for a conflict.
// Exit 2: one is still running, or not started on a branch with an open pull request. Wait, then run this again.
// Exit 3: it could not read GitHub (gh missing, not signed in, no network). Nothing is merged on a guess.
// For a branch that changes `src/` against main, it also says when no full layout run (a Check run started by hand,
// `workflow_dispatch`) exists on the branch: a warning, the exit code unchanged (retro of the Scene loop, finding 1:
// driver.md asked for one after the first screen moved, and the first ran 5.5 days later).
// A red layout shard counts as green when its log shows only gallery picture comparisons that failed, and every
// picture named is announced on the pull request text's "Gallery pictures expected to change:" line or belongs to a
// section on the waiting list (scripts/gallery-waiting.mjs). Retro of light, speed and charge, finding 1: a tip red
// only from announced pictures blocked every merge for about 70 minutes. Any other failure in the shard keeps it red,
// and so does a log it cannot read for sure (shardPictures; review of PR 1396, finding 1).
// OGHAM_TIP_GREEN_RUNS (for testing only): a JSON file read in place of GitHub, `{ "check_runs": [...], "pr_open":
// false, "pr_number": 972, "mergeable": false, "changes_src": true, "layout_full_runs": 0, "pr_body": "<text>", "shard_logs": { "<check run id>": "<log>" },
// "waiting": ["<picture>", …] (in place of the waiting list) }`,
// or `{ "missing": true }` for a branch not on GitHub.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { announcedPictures } from './ci-redraws.mjs';
import { waitingPictures } from './gallery-waiting.mjs';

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
 * `excused`: check run id to words, for a red layout shard whose only failures are announced or waiting pictures
 * (shardPictures); it counts as green, with those words.
 */
export function judgeTip(checkRuns, { prOpen = false, excused = {} } = {}) {
  const actions = checkRuns.filter((r) => (r.app?.slug ?? 'github-actions') === 'github-actions');
  const shards = [...new Set(actions.filter((r) => SHARD.test(r.name)).map((r) => r.name))].sort();
  const jobs = [...WATCHED, ...shards].map((name) => {
    const runs = actions.filter((r) => r.name === name);
    const newest = runs.reduce((a, b) => (a === undefined || b.id > a.id ? b : a), undefined);
    if (newest === undefined) return { name, state: prOpen ? 'running' : 'none', words: prOpen ? 'not started yet' : 'no run' };
    if (newest.status !== 'completed') return { name, state: 'running', words: `still ${newest.status.replace('_', ' ')}` };
    if (GREEN.includes(newest.conclusion)) return { name, state: 'green', words: newest.conclusion };
    if (SHARD.test(name) && excused[newest.id]) return { name, state: 'green', words: excused[newest.id], id: newest.id };
    return { name, state: 'red', words: newest.conclusion ?? 'no conclusion', url: newest.html_url, id: newest.id };
  });
  const has = (state) => jobs.some((j) => j.state === state);
  const verdict = has('red') ? 'red' : has('running') ? 'running' : jobs.every((j) => j.state === 'none') ? 'none' : 'green';
  return { verdict, jobs };
}

const EXIT = { green: 0, none: 0, red: 1, running: 2 };

/**
 * Whether a pull request can merge with main: false when it conflicts, true when not, null when unknown. GitHub works
 * `mergeable` out lazily, so a null first read is read once more after `wait`; still null, the checks alone decide.
 * `readPull` gives the pull request's REST answer, or null when it cannot be read.
 */
export function readMergeable(readPull, wait) {
  const judge = (pr) => (pr?.mergeable_state === 'dirty' ? false : typeof pr?.mergeable === 'boolean' ? pr.mergeable : null);
  const first = judge(readPull());
  if (first !== null) return first;
  wait();
  return judge(readPull());
}


/** A GitHub Actions log line's time stamp, at its start. */
const STAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /;

/** Playwright's header of one failure: `1) [webkit] › tests/layout/gallery.spec.ts:55:7 › … › <title>`. */
const FAILURE = /^\s*\d+\) \[[^\]]+\] › (\S+?):\d+:\d+ › (.*?)\s*$/;

/** Playwright's end summary: `4 failed`, then one indented line per failed test. */
const SUMMARY = /^\s*(\d+) failed\s*$/;

/** A gallery picture comparison (tests/layout/gallery.spec.ts, "… matches the approved pictures"). */
const isGalleryComparison = (file, title) =>
  path.posix.basename(file.replace(/\\/g, '/')) === 'gallery.spec.ts' && / matches the approved pictures$/.test(title);

/** True when the text holds Playwright's "Expected an image AxB, received CxD" with the sizes differing. */
function changedSize(text) {
  for (const [, ew, eh, rw, rh] of text.matchAll(/Expected an image (\d+)px by (\d+)px, received (\d+)px by (\d+)px/g)) {
    if (ew !== rw || eh !== rh) return true;
  }
  return false;
}

/**
 * Reads a layout shard's job log: the gallery pictures its failures name, or the problems that keep it red. It fails
 * closed: anything it does not know for sure is a problem (review of PR 1396, finding 1).
 * GitHub stamps each line it logs. Each failure's block is its `##[error]` header line and the unstamped lines after
 * it (the github reporter's form; the plain report, every line stamped, repeats each failure and is not read). A block
 * must be a gallery comparison with one error, a picture error: `toHaveScreenshot` failed (a `Snapshot: <name>` line)
 * or `A snapshot doesn't exist at <path>, writing actual.` Red too: a log with no stamps; an `##[error]` line that is
 * neither a failure header nor `Process completed with exit code`; "not a part of any test", "interrupted" or "did
 * not run"; no "N failed" summary, or two that differ; a summary item with no block, or a block whose test is not in
 * the summary; N not equal to the items or to the tests in blocks; a `Snapshot:` name anywhere in the log that no
 * block read; no picture read.
 * Returns { pictures: [name, …], problems: [words, …] }.
 */
export function shardPictures(log) {
  const lines = String(log ?? '').replace(/\x1b\[[0-9;]*m/g, '').split(/\r?\n/);
  const problems = [];
  if (!lines.some((line) => STAMP.test(line))) {
    return { pictures: [], problems: ['its log has no time stamps, so its failures cannot be told apart'] };
  }
  const bare = (line) => line.replace(STAMP, '').replace(/^##\[\w+\]/, '');
  const pictures = new Set();
  const blockTests = new Set();
  let summary = null;
  const counts = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = bare(lines[i]);
    if (/not a part of any test/i.test(line)) problems.push('an error outside any test ("not a part of any test")');
    if (/^\s*\d+ interrupted\s*$/.test(line)) problems.push('a test was interrupted');
    if (/^\s*\d+ did not run\s*$/.test(line)) problems.push('some tests did not run');
    const count = SUMMARY.exec(line);
    if (count) {
      counts.add(Number(count[1]));
      if (summary === null) {
        summary = [];
        for (let j = i + 1; j < lines.length; j++) {
          const item = bare(lines[j]).trim();
          if (!item.startsWith('[')) break;
          summary.push(item);
        }
      }
      continue;
    }
    const error = /^##\[error\]/.test(lines[i].replace(STAMP, ''));
    if (!error) continue;
    if (/^Process completed with exit code \d+\.?\s*$/.test(line)) continue;
    const header = FAILURE.exec(line);
    if (!header) {
      problems.push(`an error line that is not a test's failure: ${line.trim().slice(0, 120)}`);
      continue;
    }
    const [, file, title] = header;
    blockTests.add(`${file} › ${title}`);
    const block = [];
    for (let j = i + 1; j < lines.length && !STAMP.test(lines[j]); j++) block.push(lines[j]);
    const text = block.join('\n');
    if (!isGalleryComparison(file, title)) {
      problems.push(`"${title}" failed`);
      continue;
    }
    const errors = block.filter((l) => /^\s*Error:/.test(l));
    if (errors.length !== 1) {
      problems.push(`"${title}": a failure with ${errors.length} errors in one block`);
      continue;
    }
    const named = [];
    const missing = /A snapshot doesn't exist at (\S+?), writing actual/.exec(errors[0]);
    if (missing) named.push(path.posix.basename(missing[1].replace(/\\/g, '/')));
    else if (!/toHaveScreenshot/.test(errors[0])) problems.push(`"${title}": failed on something other than a picture`);
    if ((/^\s*Timeout:/m.test(text) && !changedSize(text)) || /stable screenshots/i.test(text)) {
      problems.push(`"${title}": a picture never held still`);
    }
    for (const m of text.matchAll(/^\s*Snapshot: (\S+)\s*$/gm)) named.push(m[1]);
    if (named.length !== 1) problems.push(`"${title}": a failure that names ${named.length ? 'more than one picture' : 'no picture'}`);
    named.forEach((name) => pictures.add(name));
  }
  if (summary === null) {
    problems.push('its log has no "N failed" summary (it stopped before its tests ended, or failed outside them)');
  } else {
    const [n] = counts;
    if (counts.size > 1) problems.push(`its "N failed" lines differ (${[...counts].join(', ')})`);
    if (summary.length !== n) problems.push(`its summary says ${n} failed but lists ${summary.length}`);
    if (blockTests.size !== n) problems.push(`its summary says ${n} failed but ${blockTests.size} failed tests have an error block`);
    const listed = new Set();
    for (const item of summary) {
      const m = /^\[[^\]]+\] › (\S+?):\d+:\d+ › (.*?)\s*$/.exec(item);
      if (!m || !isGalleryComparison(m[1], m[2])) {
        problems.push(`${item} failed`);
        continue;
      }
      const test = `${m[1]} › ${m[2]}`;
      listed.add(test);
      if (!blockTests.has(test)) problems.push(`${item}: no error block for it`);
    }
    for (const test of blockTests) if (!listed.has(test)) problems.push(`${test}: an error block for a test the summary does not list as a failed gallery comparison`);
  }
  // Every `Snapshot:` name in the log, on any line, stamped or not, must be a picture read from a failure's block: a
  // picture failure in a form the blocks do not hold must not pass unread (review of PR 1396, round 2, nit 7).
  for (const line of lines) {
    const snapshot = /^\s*Snapshot: (\S+)\s*$/.exec(bare(line));
    if (snapshot && !pictures.has(snapshot[1])) problems.push(`a Snapshot line names ${snapshot[1]}, which no failure's block read`);
  }
  if (!pictures.size) problems.push('no picture was read from its failures');
  return { pictures: [...pictures].sort(), problems: [...new Set(problems)] };
}

/**
 * Whether a red shard's failures are all allowed pictures: announced on the pull request's text, or on the waiting
 * list. Returns { ok, words } (words for the job's line).
 */
export function excuseShard(log, { announced = new Set(), waiting = waitingPictures() } = {}) {
  const { pictures, problems } = shardPictures(log);
  const unannounced = pictures.filter((name) => !announced.has(name) && !waiting.has(name));
  if (problems.length || unannounced.length) {
    const why = [...unannounced.map((name) => `${name} differs and is not announced or waiting`), ...problems];
    return { ok: false, words: `red: ${why.join('; ')}` };
  }
  return { ok: true, words: `red only on announced or waiting pictures (counted green): ${pictures.join(', ')}` };
}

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

function gh(apiPath, ...more) {
  const out = spawnSync('gh', ['api', apiPath, ...more], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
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
  let prBody = '';
  let prNumber;
  let mergeable = null;
  if (!isSha) {
    const pulls = gh(`repos/${repo}/pulls?state=open&per_page=1&head=${encodeURIComponent(`${repo.split('/')[0]}:${ref}`)}`);
    if (pulls.error) return { error: pulls.error };
    prOpen = pulls.json.length > 0;
    prBody = pulls.json[0]?.body ?? '';
    prNumber = pulls.json[0]?.number;
    if (prNumber !== undefined) { // the list leaves `mergeable` out: only the pull request's own read has it
      const readPull = () => {
        const pull = gh(`repos/${repo}/pulls/${prNumber}`);
        return pull.error ? null : pull.json;
      };
      mergeable = readMergeable(readPull, () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3000));
    }
  }
  let fullRuns;
  if (!isSha) {
    const runs = gh(`repos/${repo}/actions/workflows/check.yml/runs?branch=${encodeURIComponent(ref)}&event=workflow_dispatch&status=success&per_page=1`);
    if (!runs.error) fullRuns = runs.json.total_count;
  }
  return { sha, checkRuns, prOpen, prBody, prNumber, mergeable, fullRuns, shardLog: (id) => jobLog(repo, id) };
}

/** A job's log from GitHub (an Actions check run's id is its job's id), or null when it can't be read. */
function jobLog(repo, id) {
  const out = spawnSync('gh', ['api', `repos/${repo}/actions/jobs/${id}/logs`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  return out.error || out.status !== 0 ? null : out.stdout;
}

/** check run id to words, for each red layout shard whose failures are all announced or waiting pictures. */
function excusedShards(read, checkRuns, prOpen) {
  const shardLog = read.shardLog ?? ((id) => read.shard_logs?.[id] ?? null);
  const announced = announcedPictures(read.pr_body ?? read.prBody ?? '');
  const waiting = Array.isArray(read.waiting) ? new Set(read.waiting) : waitingPictures();
  const excused = {};
  const refused = {};
  for (const job of judgeTip(checkRuns, { prOpen }).jobs) {
    if (job.state !== 'red' || !SHARD.test(job.name)) continue;
    const log = shardLog(job.id);
    if (log === null) {
      refused[job.id] = 'its log could not be read, so it stays red';
      continue;
    }
    const verdict = excuseShard(log, { announced, waiting });
    if (verdict.ok) excused[job.id] = verdict.words;
    else refused[job.id] = verdict.words;
  }
  return { excused, refused };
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
  const checkRuns = read.check_runs ?? read.checkRuns ?? [];
  const prOpen = read.pr_open ?? read.prOpen;
  const { excused, refused } = excusedShards(read, checkRuns, prOpen);
  const { verdict, jobs } = judgeTip(checkRuns, { prOpen, excused });
  const at = read.sha ? ` (tip ${read.sha.slice(0, 8)})` : '';
  for (const j of jobs) {
    const why = j.state === 'red' && refused[j.id] ? ` (${refused[j.id]})` : '';
    log(`  ${j.name}: ${j.words}${why}${j.url ? ` ${j.url}` : ''}`);
  }
  const prNumber = read.pr_number ?? read.prNumber;
  const conflicts = prOpen === true && read.mergeable === false;
  if (verdict === 'green' && !conflicts) log(`tip:green: ${ref}${at} is green.`);
  if (verdict === 'none') log(`tip:green: ${ref}${at} has no check runs (no open pull request): nothing to read.`);
  if (verdict === 'red') {
    log(`tip:green: ${ref}${at} is RED. A fresh worker fixes it first; nothing else merges into it, and no review starts on it.`);
    log('Merge the fix with: scripts/check-slot.sh git merge --no-ff --fixes-red <fix branch>');
  }
  if (conflicts) {
    log(`tip:green: PR #${prNumber} conflicts with main: merge main in first; no CI runs until then.`);
    log('The driver merges it in: git fetch origin main, then scripts/check-slot.sh git merge --no-ff --fixes-red origin/main');
  } else if (verdict === 'running') log(`tip:green: ${ref}${at} is still being checked. Wait for it, then run this again.`);
  if (!/^[0-9a-f]{40}$/.test(ref)) {
    const warning = layoutRunWarning(ref, {
      changesSrc: read.changes_src ?? changesSrc(ref, cwd),
      fullRuns: read.layout_full_runs ?? read.fullRuns,
    });
    if (warning) log(warning);
  }
  if (prOpen === true && read.mergeable === null && prNumber !== undefined) {
    log(`tip:green: could not tell whether PR #${prNumber} conflicts with main; run this again before a merge.`);
  }
  return conflicts ? 1 : EXIT[verdict];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
