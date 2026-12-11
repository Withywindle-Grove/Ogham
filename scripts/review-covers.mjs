// Does a review cover a pull request's head? (retro of the device copy loop, finding 1a). The automatic review ran
// once, at `ready`; a merge of main with 16 conflicts and a fix round came after it, and reached `main` with no review.
// The `automatic review` status marked the reviewed commit, but nothing checked that it was the head. This does: the
// driver runs it before sitting C, and sitting C's message says "review covers the head", or names the files.
//
// Usage: npm run review:covers -- <pull request number>
// The reviewed commits: each commit of the pull request whose `automatic review` status is success, and each
// `Reviewed: <sha>` line at the start of a line in a comment on it (the local review's comment carries one). The last
// reviewed commit is the one of those nearest the head that the head descends from.
// The delta: the src/ and supabase/ files changed after that commit, leaving out what came from the base branch
// (main): each commit not on the base, and for a merge only what it changed by hand (`git show --remerge-diff`).
// Exit 0: the review covers the head (no src/ or supabase/ file in the delta).
// Exit 1: it does not; the files are listed. One local `reviewer` pass (Fable, high) on the delta first
//         (.claude/agents/driver.md, Review and merge), then a `Reviewed: <head sha>` line in its comment.
// Exit 2: no reviewed commit found in the head's history.
// Exit 3: it could not read GitHub or git. Nothing goes to sitting C on a guess.
//
// Usage: npm run review:covers -- --local-review <pull request number>
// Whether the local review's comment is on the pull request (retro of the encounter steps loop, finding 2: the review
// stayed in the build thread's container). It passes when one comment holds the three lines the driver's review
// comment carries: `<!-- local-review -->`, `Reviewed: <sha>` and `Notes: grimoire-notes <branch> scratch/<loop>/
// review….md`. Exit 0: it is there. Exit 1: it is not; the missing lines are named. Exit 3: GitHub not read.
// check.yml runs it on a "Spec:" pull request that carries the `ready` label.
// OGHAM_REVIEW_COVERS_DATA (for testing only): a JSON file read in place of GitHub, `{ "head": "<sha>", "base":
// "<ref>", "statuses": ["<sha>", ...], "comments": ["<body>", ...] }`; nothing is fetched.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';
import { githubRepo } from './tip-green.mjs';

/** The marker line of the local review's comment. */
export const LOCAL_REVIEW_MARK = '<!-- local-review -->';

/**
 * Whether one comment is the local review's: it holds the marker, a `Reviewed: <sha>` line and a `Notes:` line naming
 * the review file in grimoire-notes. Returns { ok } or { ok: false, missing: [line, ...] } for the nearest comment.
 */
export function localReview(bodies) {
  const lines = [
    ['the marker `<!-- local-review -->`', (b) => b.includes(LOCAL_REVIEW_MARK)],
    ['a `Reviewed: <sha>` line', (b) => /^Reviewed: [0-9a-f]{7,40}\b/m.test(b)],
    ['a `Notes: grimoire-notes <branch> scratch/<loop>/review.md` line', (b) => /^Notes: grimoire-notes \S+ scratch\/\S+\/review[\w.-]*\.md\s*$/m.test(b)],
  ];
  let best;
  for (const body of bodies) {
    const missing = lines.filter(([, has]) => !has(body ?? '')).map(([words]) => words);
    if (missing.length === 0) return { ok: true };
    if (best === undefined || missing.length < best.length) best = missing;
  }
  return { ok: false, missing: best ?? lines.map(([words]) => words) };
}

/** The paths a review must cover. */
export const WATCHED_PATHS = ['src/', 'supabase/'];

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** Whether git ran without an error (for checks such as `merge-base --is-ancestor`). */
function gitOk(cwd, ...args) {
  return spawnSync('git', args, { cwd, env: withoutGitVariables(process.env), stdio: 'ignore' }).status === 0;
}

/** The shas named by `Reviewed: <sha>` at the start of a line, in comment bodies, in order. */
export function reviewedLines(bodies) {
  const shas = [];
  for (const body of bodies) for (const m of (body ?? '').matchAll(/^Reviewed: ([0-9a-f]{7,40})\b/gm)) shas.push(m[1]);
  return shas;
}

/**
 * Of the candidate commits ({ sha, by }), the one nearest `head` that `head` descends from, with its full sha; or
 * undefined when none is in the head's history (unknown here, or on another line).
 */
export function lastReviewed(cwd, head, candidates) {
  let best;
  for (const c of candidates) {
    if (!gitOk(cwd, 'rev-parse', '--verify', '--quiet', `${c.sha}^{commit}`)) continue;
    const sha = git(cwd, 'rev-parse', `${c.sha}^{commit}`);
    if (!gitOk(cwd, 'merge-base', '--is-ancestor', sha, head)) continue;
    const distance = Number(git(cwd, 'rev-list', '--count', `${sha}..${head}`));
    if (best === undefined || distance < best.distance) best = { sha, by: c.by, distance };
  }
  return best;
}

/** Whether a path is one a review must cover. */
const watched = (file) => WATCHED_PATHS.some((p) => file.startsWith(p));

/**
 * The src/ and supabase/ files changed after `reviewed` up to `head`, leaving out what came from `base`: each commit
 * not on `base`, and for a merge only what it changed by hand. Returns [{ file, commits: [short sha] }], sorted.
 */
export function uncovered(cwd, reviewed, head, base) {
  const files = new Map();
  const add = (file, sha) => {
    if (!watched(file)) return;
    if (!files.has(file)) files.set(file, []);
    if (!files.get(file).includes(sha)) files.get(file).push(sha);
  };
  const range = [`${reviewed}..${head}`, ...(base ? [`^${base}`] : [])];
  const list = (out) => out.split('\n').filter(Boolean);
  for (const sha of list(git(cwd, 'rev-list', '--reverse', '--no-merges', ...range))) {
    for (const file of list(git(cwd, 'show', '--format=', '--name-only', sha))) add(file, sha.slice(0, 8));
  }
  for (const sha of list(git(cwd, 'rev-list', '--reverse', '--merges', ...range))) {
    for (const file of list(git(cwd, 'show', '--remerge-diff', '--format=', '--name-only', sha))) add(file, sha.slice(0, 8));
  }
  return [...files].map(([file, commits]) => ({ file, commits })).sort((a, b) => a.file.localeCompare(b.file));
}

function gh(path) {
  const out = spawnSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (out.error) return { error: `gh did not start (${out.error.code})` };
  if (out.status !== 0) return { error: (out.stderr || out.stdout).trim().split('\n')[0] };
  return { json: JSON.parse(out.stdout) };
}

/** Every page of a list from GitHub (100 a page), or { error }. */
function ghAll(path, max = 30) {
  const all = [];
  for (let page = 1; page <= max; page++) {
    const res = gh(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    if (res.error) return res;
    all.push(...res.json);
    if (res.json.length < 100) break;
  }
  return { json: all };
}

/** The pull request's head, base and review marks from GitHub; fetches the head and base so git can read them. */
function readGitHub(repo, n, cwd) {
  const pr = gh(`repos/${repo}/pulls/${n}`);
  if (pr.error) return { error: pr.error };
  const head = pr.json.head.sha;
  const base = `origin/${pr.json.base.ref}`;
  spawnSync('git', ['fetch', '--quiet', 'origin', pr.json.base.ref, `refs/pull/${n}/head`], { cwd, env: withoutGitVariables(process.env), stdio: 'ignore' });
  const comments = ghAll(`repos/${repo}/issues/${n}/comments`);
  if (comments.error) return { error: comments.error };
  const commits = ghAll(`repos/${repo}/pulls/${n}/commits`, 3);
  if (commits.error) return { error: commits.error };
  // Newest first; the first commit with a successful `automatic review` is the last one GitHub reviewed.
  const statuses = [];
  for (const c of [...commits.json].reverse()) {
    const res = gh(`repos/${repo}/commits/${c.sha}/statuses?per_page=100`);
    if (res.error) return { error: res.error };
    if (res.json.some((s) => s.context === 'automatic review' && s.state === 'success')) {
      statuses.push(c.sha);
      break;
    }
  }
  return { head, base, statuses, comments: comments.json.map((c) => c.body) };
}

/** The repository on GitHub from the origin (or GITHUB_REPOSITORY in CI), or undefined. */
function repoOf(cwd, env) {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try {
    return githubRepo(git(cwd, 'remote', 'get-url', 'origin'));
  } catch {
    return undefined;
  }
}

/** --local-review: is the local review's comment on the pull request? */
function runLocalReview(n, { cwd, env, log }) {
  let bodies;
  if (env.OGHAM_REVIEW_COVERS_DATA) {
    const read = JSON.parse(readFileSync(env.OGHAM_REVIEW_COVERS_DATA, 'utf8'));
    if (read.error) bodies = { error: read.error };
    else bodies = read.comments ?? [];
  } else {
    const repo = repoOf(cwd, env);
    if (!repo) {
      log(`review:covers: #${n}: the origin is not on GitHub, so there is no pull request to read.`);
      return 3;
    }
    const res = ghAll(`repos/${repo}/issues/${n}/comments`);
    bodies = res.error ? { error: res.error } : res.json.map((c) => c.body);
  }
  if (bodies.error) {
    log(`review:covers: #${n}: not checked. Could not read GitHub: ${bodies.error}`);
    return 3;
  }
  const found = localReview(bodies);
  if (found.ok) {
    log(`review:covers: #${n}: the local review's comment is on the pull request.`);
    return 0;
  }
  log(`review:covers: #${n}: no local review comment. A spec's pull request needs one before \`ready\` counts.`);
  log(`The nearest comment lacks: ${found.missing.join('; ')}.`);
  log('The driver posts the local review as one comment with those three lines (.claude/agents/driver.md, Review and');
  log('merge), with its review file pushed to grimoire-notes; then re-run this job.');
  return 1;
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const local = argv[0] === '--local-review';
  const n = local ? argv[1] : argv[0];
  if (!/^\d+$/.test(n ?? '')) {
    log('Usage: npm run review:covers -- [--local-review] <pull request number>');
    return 3;
  }
  if (local) return runLocalReview(n, { cwd, env, log });
  let read;
  if (env.OGHAM_REVIEW_COVERS_DATA) {
    read = JSON.parse(readFileSync(env.OGHAM_REVIEW_COVERS_DATA, 'utf8'));
  } else {
    const repo = repoOf(cwd, env);
    if (!repo) {
      log(`review:covers: #${n}: the origin is not on GitHub, so there is no pull request to read.`);
      return 3;
    }
    read = readGitHub(repo, n, cwd);
  }
  if (read.error) {
    log(`review:covers: #${n}: not checked. Could not read GitHub: ${read.error}`);
    log('Fix the GitHub access (gh api user), then run this again. Nothing goes to sitting C on a guess.');
    return 3;
  }
  const candidates = [
    ...(read.statuses ?? []).map((sha) => ({ sha, by: 'the automatic review' })),
    ...reviewedLines(read.comments ?? []).map((sha) => ({ sha, by: 'a Reviewed: line' })),
  ];
  try {
    const head = git(cwd, 'rev-parse', `${read.head}^{commit}`);
    const last = lastReviewed(cwd, head, candidates);
    if (!last) {
      log(`review:covers: #${n} (head ${head.slice(0, 8)}): no reviewed commit found in the head's history.`);
      log('Neither an `automatic review` status of success nor a `Reviewed: <sha>` line names one. Review the pull request first.');
      return 2;
    }
    const at = `#${n} (head ${head.slice(0, 8)}, last reviewed ${last.sha.slice(0, 8)} by ${last.by})`;
    const files = uncovered(cwd, last.sha, head, read.base);
    if (files.length === 0) {
      log(`review:covers: ${at}: review covers the head.`);
      return 0;
    }
    log(`review:covers: ${at}: NOT covered. ${files.length} src/ or supabase/ file(s) changed after the review:`);
    for (const f of files) log(`  ${f.file}  (${f.commits.join(', ')})`);
    log('Before sitting C: one local `reviewer` pass (Fable, high) on this delta, with a merge of main read through');
    log('`git show --remerge-diff <merge>` (.claude/agents/driver.md, Review and merge). Its comment ends with');
    log(`\`Reviewed: ${head}\`; then run this again.`);
    return 1;
  } catch (e) {
    log(`review:covers: #${n}: not checked. git could not read the commits: ${(e.stderr?.toString() || e.message).trim().split('\n')[0]}`);
    log('Fetch the pull request (git fetch origin main refs/pull/<n>/head), then run this again.');
    return 3;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
