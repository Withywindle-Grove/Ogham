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
// The text behind its head (retro of Pack tab 10a, finding 4: fix round A's section was never appended, and sitting C
// reads the text): this mode and --local-review also fail (exit 1) when a fix merge on the pull request names a fix
// letter the pull request's text does not. A fix merge is a merge commit whose subject, before any " into ", names
// the branch `review-<pr>-fixes` or `review-<pr>-fixes-<letter>`; its letters are that branch's (a bare one is A) and
// those its subject names ("fix E", "fixes C and D", "fixes G to J", "part A"). The text names a letter in the same
// words ("## Fix round B", "Fixes L, M and N") or by the branch's name. CI's gallery redraws are not fix merges.
//
// Usage: npm run review:covers -- --local-review <pull request number>
// Whether the local review's comment is on the pull request (retro of the encounter steps loop, finding 2: the review
// stayed in the build thread's container). It passes when one comment holds the four lines the driver's review
// comment carries: `<!-- local-review -->`, `Reviewed: <sha>`, `Notes: grimoire-notes <branch> scratch/<loop>/
// review….md` and `Pictures: <n> pairs opened` or `Pictures: none, no frame named` (dungeon turn retro, finding 2:
// PR 973's review read the frames in words only). It also fails when the newest automatic review comment
// (`<!-- grimoire-review -->`) says the review didn't run, unless the pull request's text holds the line `Automatic review: not run, Francis said go (<date>)`
// (retro of the speed batch, finding 2: PR 906's review stopped at its turn limit, every later head read green, and
// it merged with no automatic review). Exit 0: both hold. Exit 1: one does not; it says which. Exit 3: GitHub not read.
// check.yml runs it on a "Spec:" pull request that carries the `ready` label.
//
// Usage: npm run review:covers -- --skip-paid <pull request number>
// Whether the paid automatic review at `ready` can be skipped (Francis's spend ruling, 12 Dec 2026): the local
// review's comment is on the pull request and its `Reviewed: <sha>` line covers the head (no src/ or supabase/ file
// changed after it, as above). Exit 0: skip it. Exit 1 or 2: run it. Exit 3: GitHub not read, so run it.
// review.yml runs it on the `ready` label of a "Spec:" pull request.
// OGHAM_REVIEW_COVERS_DATA (for testing only): a JSON file read in place of GitHub, `{ "head": "<sha>", "base":
// "<ref>", "statuses": ["<sha>", ...], "comments": ["<body>", ...], "body": "<pull request text>", "commits":
// [{ "sha": "<sha>", "message": "<message>", "merge": true }] }`; nothing is fetched.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';
import { githubRepo } from './tip-green.mjs';
import { logTextBehind, textBehind } from './review-text-behind.mjs';

/** The marker line of the local review's comment. */
export const LOCAL_REVIEW_MARK = '<!-- local-review -->';

/** The two forms of the local review's Pictures line (dungeon turn retro, finding 2). */
export const PICTURES_FORMS = '`Pictures: <n> pairs opened` (n of 1 or more) or `Pictures: none, no frame named`';

/**
 * Whether one comment is the local review's: it holds the marker, a `Reviewed: <sha>` line and a `Notes:` line naming
 * the review file in grimoire-notes; with `pictures`, also a Pictures line in one of its two forms (--local-review).
 * Returns { ok } or { ok: false, missing: [line, ...] } for the nearest comment.
 */
export function localReview(bodies, { pictures = false } = {}) {
  const lines = [
    ['the marker `<!-- local-review -->`', (b) => b.includes(LOCAL_REVIEW_MARK)],
    ['a `Reviewed: <sha>` line', (b) => /^Reviewed: [0-9a-f]{7,40}\b/m.test(b)],
    ['a `Notes: grimoire-notes <branch> scratch/<loop>/review.md` line', (b) => /^Notes: grimoire-notes \S+ scratch\/\S+\/review[\w.-]*\.md\s*$/m.test(b)],
    ...(pictures ? [[`a Pictures line, ${PICTURES_FORMS}`, (b) => /^Pictures: (1 pairs? opened|([2-9]|[1-9]\d+) pairs opened|none, no frame named)\s*$/m.test(b)]] : []),
  ];
  let best;
  for (const body of bodies) {
    const missing = lines.filter(([, has]) => !has(body ?? '')).map(([words]) => words);
    if (missing.length === 0) return { ok: true };
    if (best === undefined || missing.length < best.length) best = missing;
  }
  return { ok: false, missing: best ?? lines.map(([words]) => words) };
}

/** The marker line of the automatic review's comment (review.yml posts it through .github/scripts/pr-comment.sh). */
export const AUTO_REVIEW_MARK = '<!-- grimoire-review -->';

/** The words review.yml's comment opens with when the automatic review did not run. */
export const NOT_RUN_WORDS = "Automatic review didn't run.";

/** The words review.yml's comment opens with when the local review covered the head and the paid review was skipped. */
export const SKIPPED_WORDS = 'Automatic review skipped.';

/** The line in the pull request's text that lets a pull request go on without the automatic review. */
// The date is a real one (2026-12-12 or 12 Dec 2026), so the template `(<date>)` quoted in a pull request's text
// does not waive anything.
export const NOT_RUN_WAIVER = /^Automatic review: not run, Francis said go \((\d{4}-\d{2}-\d{2}|\d{1,2} [A-Z][a-z]{2} \d{4})\)\s*$/m;

/**
 * What the newest automatic review comment says: 'none' (no such comment), 'ran' or 'not run', with 'waived' when it
 * did not run and the pull request's text holds the waiver line.
 */
export function autoReview(bodies, prText) {
  const newest = bodies.filter((b) => (b ?? '').startsWith(AUTO_REVIEW_MARK)).at(-1);
  if (newest === undefined) return 'none';
  if (newest.includes(`**${SKIPPED_WORDS}`)) return 'skipped';
  // The words open the comment, right after the marker: a review that quotes them is still a review.
  if (!newest.slice(AUTO_REVIEW_MARK.length).trimStart().startsWith(`**${NOT_RUN_WORDS}`)) return 'ran';
  return NOT_RUN_WAIVER.test(prText ?? '') ? 'waived' : 'not run';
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

/**
 * The pull request's head, base and review marks from GitHub; fetches the head and base so git can read them.
 * `statuses: false` leaves out the `automatic review` statuses (one call per commit), which --skip-paid does not use.
 */
function readGitHub(repo, n, cwd, { statuses: withStatuses = true } = {}) {
  const pr = gh(`repos/${repo}/pulls/${n}`);
  if (pr.error) return { error: pr.error };
  const head = pr.json.head.sha;
  const base = `origin/${pr.json.base.ref}`;
  spawnSync('git', ['fetch', '--quiet', 'origin', pr.json.base.ref, `refs/pull/${n}/head`], { cwd, env: withoutGitVariables(process.env), stdio: 'ignore' });
  const comments = ghAll(`repos/${repo}/issues/${n}/comments`);
  if (comments.error) return { error: comments.error };
  if (!withStatuses) return { head, base, statuses: [], comments: comments.json.map((c) => c.body) };
  const commits = ghAll(`repos/${repo}/pulls/${n}/commits`, 3);
  if (commits.error) return { error: commits.error };
  const body = pr.json.body ?? '';
  const listed = commits.json.map(asCommit);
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
  return { head, base, statuses, comments: comments.json.map((c) => c.body), body, commits: listed };
}

/** A commit from GitHub's list of a pull request's commits, as fixMerges reads it. */
const asCommit = (c) => ({ sha: c.sha, message: c.commit?.message ?? '', merge: (c.parents ?? []).length > 1 });

/** The repository on GitHub from the origin (or GITHUB_REPOSITORY in CI), or undefined. */
function repoOf(cwd, env) {
  if (env.GITHUB_REPOSITORY) return env.GITHUB_REPOSITORY;
  try {
    return githubRepo(git(cwd, 'remote', 'get-url', 'origin'));
  } catch {
    return undefined;
  }
}

/** The pull request's comments and text, from the test file or GitHub; or { error }, or { code } when nothing to read. */
function readComments(n, { cwd, env, log }) {
  if (env.OGHAM_REVIEW_COVERS_DATA) {
    const read = JSON.parse(readFileSync(env.OGHAM_REVIEW_COVERS_DATA, 'utf8'));
    if (read.error) return { error: read.error };
    return { bodies: read.comments ?? [], prText: read.body ?? '', commits: read.commits ?? [] };
  }
  const repo = repoOf(cwd, env);
  if (!repo) {
    log(`review:covers: #${n}: the origin is not on GitHub, so there is no pull request to read.`);
    return { code: 3 };
  }
  const pr = gh(`repos/${repo}/pulls/${n}`);
  if (pr.error) return { error: pr.error };
  const res = ghAll(`repos/${repo}/issues/${n}/comments`);
  if (res.error) return { error: res.error };
  const commits = ghAll(`repos/${repo}/pulls/${n}/commits`, 3);
  if (commits.error) return { error: commits.error };
  return { bodies: res.json.map((c) => c.body), prText: pr.json.body ?? '', commits: commits.json.map(asCommit) };
}

/** --local-review: is the local review's comment on the pull request, and did the automatic review run? */
function runLocalReview(n, { cwd, env, log }) {
  const read = readComments(n, { cwd, env, log });
  if (read.code !== undefined) return read.code;
  if (read.error) {
    log(`review:covers: #${n}: not checked. Could not read GitHub: ${read.error}`);
    return 3;
  }
  const found = localReview(read.bodies, { pictures: true });
  const auto = autoReview(read.bodies, read.prText);
  const behind = textBehind(read.commits, read.prText, n);
  if (found.ok && auto !== 'not run' && behind.length === 0) {
    const said = { none: 'no automatic review comment yet', ran: 'the automatic review ran', skipped: 'the automatic review was skipped (the local review covers the head)', waived: "the automatic review didn't run, and the text says Francis said go" }[auto];
    log(`review:covers: #${n}: the local review's comment is on the pull request; ${said}.`);
    return 0;
  }
  if (!found.ok) {
    log(`review:covers: #${n}: no local review comment. A spec's pull request needs one before \`ready\` counts.`);
    log(`The nearest comment lacks: ${found.missing.join('; ')}.`);
    log('The driver posts the local review as one comment with those four lines (.claude/agents/driver.md, Review and');
    log('merge), with its review file pushed to grimoire-notes; then re-run this job. The Pictures line is the');
    log("reviewer's own: frames named and no pair opened means the reviewer gets the pairs and reviews again.");
  }
  if (auto === 'not run') {
    log(`review:covers: #${n}: the automatic review didn't run (its newest comment says so). Tell Francis why; then ask`);
    log('for it again with the `review` label, or, on his go without it, add the line');
    log('`Automatic review: not run, Francis said go (<date>)` to the pull request text; then re-run this job.');
  }
  logTextBehind(n, behind, log);
  return 1;
}

/**
 * Whether the last reviewed commit among `candidates` covers the pull request's head; logs the answer. Exit 0 covers,
 * 1 lists files, 2 no reviewed commit in the head's history, 3 git could not read the commits.
 */
function coverage(n, read, candidates, { cwd, log, notCovered }) {
  try {
    const head = git(cwd, 'rev-parse', `${read.head}^{commit}`);
    const last = lastReviewed(cwd, head, candidates);
    if (!last) {
      log(`review:covers: #${n} (head ${head.slice(0, 8)}): no reviewed commit found in the head's history.`);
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
    notCovered(head);
    return 1;
  } catch (e) {
    log(`review:covers: #${n}: not checked. git could not read the commits: ${(e.stderr?.toString() || e.message).trim().split('\n')[0]}`);
    log('Fetch the pull request (git fetch origin main refs/pull/<n>/head), then run this again.');
    return 3;
  }
}

/** The pull request's head, base and comments, from the test file or GitHub; or { error } / { code }. */
function readAll(n, { cwd, env, log }, options) {
  if (env.OGHAM_REVIEW_COVERS_DATA) return JSON.parse(readFileSync(env.OGHAM_REVIEW_COVERS_DATA, 'utf8'));
  const repo = repoOf(cwd, env);
  if (!repo) {
    log(`review:covers: #${n}: the origin is not on GitHub, so there is no pull request to read.`);
    return { code: 3 };
  }
  return readGitHub(repo, n, cwd, options);
}

/** --skip-paid: does the local review's comment cover the head, so the paid review at `ready` can be skipped? */
function runSkipPaid(n, { cwd, env, log }) {
  const read = readAll(n, { cwd, env, log }, { statuses: false });
  if (read.code !== undefined) return read.code;
  if (read.error) {
    log(`review:covers: #${n}: not checked. Could not read GitHub: ${read.error}. The paid review runs.`);
    return 3;
  }
  const local = (read.comments ?? []).filter((b) => (b ?? '').includes(LOCAL_REVIEW_MARK));
  if (!localReview(local).ok) {
    log(`review:covers: #${n}: no local review comment. The paid review runs.`);
    return 1;
  }
  const candidates = reviewedLines(local).map((sha) => ({ sha, by: 'the local review' }));
  const code = coverage(n, read, candidates, { cwd, log, notCovered: () => {} });
  log(code === 0 ? `review:covers: #${n}: the local review covers the head. The paid review is skipped.` : `review:covers: #${n}: the paid review runs.`);
  return code;
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const mode = argv[0]?.startsWith('--') ? argv[0] : undefined;
  const n = mode ? argv[1] : argv[0];
  if (!/^\d+$/.test(n ?? '') || (mode && mode !== '--local-review' && mode !== '--skip-paid')) {
    log('Usage: npm run review:covers -- [--local-review | --skip-paid] <pull request number>');
    return 3;
  }
  if (mode === '--local-review') return runLocalReview(n, { cwd, env, log });
  if (mode === '--skip-paid') return runSkipPaid(n, { cwd, env, log });
  const read = readAll(n, { cwd, env, log });
  if (read.code !== undefined) return read.code;
  if (read.error) {
    log(`review:covers: #${n}: not checked. Could not read GitHub: ${read.error}`);
    log('Fix the GitHub access (gh api user), then run this again. Nothing goes to sitting C on a guess.');
    return 3;
  }
  const candidates = [
    ...(read.statuses ?? []).map((sha) => ({ sha, by: 'the automatic review' })),
    ...reviewedLines(read.comments ?? []).map((sha) => ({ sha, by: 'a Reviewed: line' })),
  ];
  const code = coverage(n, read, candidates, {
    cwd,
    log,
    notCovered: (head) => {
      log('Before sitting C: one local `reviewer` pass (Fable, high) on this delta, with a merge of main read through');
      log('`git show --remerge-diff <merge>` (.claude/agents/driver.md, Review and merge). Its comment ends with');
      log(`\`Reviewed: ${head}\`; then run this again.`);
    },
  });
  if (code === 2) log('Neither an `automatic review` status of success nor a `Reviewed: <sha>` line names one. Review the pull request first.');
  const behind = logTextBehind(n, textBehind(read.commits, read.body, n), log);
  return behind && code === 0 ? 1 : code;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
