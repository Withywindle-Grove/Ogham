// The range a delta review reads (retro of light, speed and charge, finding 3). A test change, a7048b55, sat after
// delta review 3's head and before delta review 4's base: the brief named a merge commit as the base, so the commit
// fell between two reviews. This prints the range from the last reviewed head to the pull request's head, so a delta
// brief copies it and never picks a base by hand.
//
// Usage: npm run review:delta -- <pull request number> [--body-out <file>]
// The reviewed heads: each `Reviewed: <sha>` line at the start of a line in a comment on the pull request (as
// `npm run review:covers` reads them). The last one is the reviewed commit nearest the head that the head descends from.
// It prints:
//   - the range, `<last reviewed>..<head>`, for the delta brief;
//   - the commits in it that no earlier range holds: not reachable from any reviewed head, nor from the base branch
//     (main's own commits came in through a merge); each merge among them is read with `git show --remerge-diff`;
//   - the path of the file it wrote the pull request's live text to (three-loop retro of 20 Dec 2026, finding 2: two
//     delta reviews read an old saved copy of the text and could not read the live one). `--body-out <file>` names the
//     file (the brief names one beside the loop's notes, `scratch/<loop>/pr-<n>-body.md`); with none it is
//     `test-results/review/pr-<n>-body.md` under the folder it runs in (ignored by git). It is written before the range,
//     so exit 2 has it too.
// The text behind its head (visual reworks retro of 21 Dec 2026, finding 2: in 6 of 14 pull requests the second review
// had an Important finding for old text): after the range, it looks in the live text for the head's sha, 8 characters
// or more. The head is the pull request's own newest commit: a merge of the base branch or CI's redraw commit on top of
// it needs no new text (the text may name either). When nothing but those came after the last `Reviewed:` head, there
// is nothing to name.
// Exit 0: the range printed (it may hold no commit: the review covers the head), and the text names the head.
// Exit 1: the range printed, but the text does not name the head: update the text before the review.
// Exit 2: no `Reviewed:` line names a commit in the head's history; the whole pull request is the range.
// Exit 3: it could not read GitHub or git.
// OGHAM_REVIEW_DELTA_DATA (for testing only): a JSON file read in place of GitHub, `{ "head": "<sha>", "base": "<ref>",
// "body": "<the pull request's text>", "comments": ["<body>", …] }`; nothing is fetched.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';
import { lastReviewed, reviewedLines } from './review-covers.mjs';
import { githubRepo } from './tip-green.mjs';

const USAGE = 'Usage: npm run review:delta -- <pull request number> [--body-out <file>]';

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

const isCommit = (cwd, sha) =>
  spawnSync('git', ['rev-parse', '--verify', '--quiet', `${sha}^{commit}`], { cwd, env: withoutGitVariables(process.env), stdio: 'ignore' }).status === 0;

/**
 * The commits from `reviewed` (exclusive) to `head` that no reviewed head and not `base` reaches, oldest first:
 * [{ sha, subject, merge }]. `reviewedShas`: every reviewed head (those not in git are left out).
 */
export function deltaCommits(cwd, { head, reviewed, reviewedShas = [], base }) {
  const not = [reviewed, ...reviewedShas.filter((sha) => isCommit(cwd, sha))].map((sha) => `^${sha}`);
  if (base && isCommit(cwd, base)) not.push(`^${base}`);
  const out = git(cwd, 'log', '--reverse', '--format=%H%x09%P%x09%s', head, ...not);
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [sha, parents, ...subject] = line.split('\t');
      return { sha, subject: subject.join('\t'), merge: parents.trim().split(/\s+/).length > 1 };
    });
}

/** The subject and author of the commit CI's redraw job makes (.github/workflows/check.yml, "Commit the redraws"). */
export const REDRAW_SUBJECT = 'Redraw the announced gallery pictures';
export const REDRAW_AUTHOR = 'github-actions[bot]';

/** Whether a commit is the one CI's redraw job makes. */
const isRedraw = (cwd, sha) => git(cwd, 'show', '--no-patch', '--format=%an%x09%s', sha) === `${REDRAW_AUTHOR}\t${REDRAW_SUBJECT}`;

/**
 * The shas the pull request's text may name as its head, newest first: `head`, and while the commit is CI's redraw
 * commit or a merge that brings in only commits of `base` and redraws, the one under it. The last is the pull
 * request's own newest commit. Empty when that walk reaches a commit `reviewed` holds: nothing of the pull request's
 * own came after the review.
 */
export function headsToName(cwd, { head, reviewed, base }) {
  const reaches = (from, sha) => git(cwd, 'rev-list', '--max-count=1', sha, `^${from}`) === '';
  const notBase = base && isCommit(cwd, base) ? [`^${base}`] : [];
  const heads = [];
  for (let sha = head; !reaches(reviewed, sha); ) {
    heads.push(sha);
    const [first, ...merged] = git(cwd, 'show', '--no-patch', '--format=%P', sha).split(' ');
    const brought = merged.length ? git(cwd, 'rev-list', ...merged, `^${first}`, ...notBase).split('\n').filter(Boolean) : [sha];
    if (!brought.every((c) => isRedraw(cwd, c))) return heads;
    sha = first;
  }
  return [];
}

/** Whether a text names one of the commits: a word of 8 to 40 hex characters that one of the shas starts with. */
export function namesOne(text, shas) {
  return (text.match(/\b[0-9a-f]{8,40}\b/g) ?? []).some((word) => shas.some((sha) => sha.startsWith(word)));
}

function gh(apiPath) {
  const out = spawnSync('gh', ['api', apiPath], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (out.error) return { error: `gh did not start (${out.error.code})` };
  if (out.status !== 0) return { error: (out.stderr || out.stdout).trim().split('\n')[0] };
  return { json: JSON.parse(out.stdout) };
}

/** The pull request's head, base, text and comment bodies from GitHub (fetched so git can read them), or { error }. */
function readGitHub(repo, n, cwd) {
  const pr = gh(`repos/${repo}/pulls/${n}`);
  if (pr.error) return { error: pr.error };
  spawnSync('git', ['fetch', '--quiet', 'origin', pr.json.base.ref, `refs/pull/${n}/head`], { cwd, env: withoutGitVariables(process.env), stdio: 'ignore' });
  const comments = [];
  for (let page = 1; page <= 30; page++) {
    const res = gh(`repos/${repo}/issues/${n}/comments?per_page=100&page=${page}`);
    if (res.error) return { error: res.error };
    comments.push(...res.json.map((c) => c.body));
    if (res.json.length < 100) break;
  }
  return { head: pr.json.head.sha, base: `origin/${pr.json.base.ref}`, body: pr.json.body ?? '', comments };
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), env = process.env, log = console.log } = {}) {
  const args = [...argv];
  let bodyOut = null;
  const at = args.indexOf('--body-out');
  if (at !== -1) {
    bodyOut = args[at + 1] ?? '';
    args.splice(at, 2);
  }
  const n = args[0];
  if (!/^\d+$/.test(n ?? '') || args.length > 1 || bodyOut === '' || bodyOut?.startsWith('--')) {
    log(USAGE);
    return 3;
  }
  let read;
  if (env.OGHAM_REVIEW_DELTA_DATA) {
    read = JSON.parse(readFileSync(env.OGHAM_REVIEW_DELTA_DATA, 'utf8'));
  } else {
    let url = '';
    try {
      url = git(cwd, 'remote', 'get-url', 'origin');
    } catch {
      // no origin
    }
    const repo = env.GITHUB_REPOSITORY || githubRepo(url);
    if (!repo) {
      log(`review:delta: #${n}: the origin is not on GitHub, so there is no pull request to read.`);
      return 3;
    }
    read = readGitHub(repo, n, cwd);
  }
  if (read.error) {
    log(`review:delta: #${n}: not read. Could not read GitHub: ${read.error}`);
    return 3;
  }
  const bodyFile = resolve(cwd, bodyOut ?? join('test-results', 'review', `pr-${n}-body.md`));
  try {
    mkdirSync(dirname(bodyFile), { recursive: true });
    writeFileSync(bodyFile, read.body ?? '');
  } catch (e) {
    log(`review:delta: #${n}: the pull request's text was not written to ${bodyFile}: ${e.message.split('\n')[0]}`);
    return 3;
  }
  log(`review:delta: #${n}: the pull request's live text is in ${bodyFile} (give the reviewer this file, not a saved copy).`);
  try {
    const head = git(cwd, 'rev-parse', `${read.head}^{commit}`);
    const shas = reviewedLines(read.comments ?? []);
    const last = lastReviewed(cwd, head, shas.map((sha) => ({ sha, by: 'a Reviewed: line' })));
    if (!last) {
      log(`review:delta: #${n} (head ${head.slice(0, 8)}): no \`Reviewed:\` line names a commit in the head's history.`);
      log(`Review the whole pull request: ${read.base ?? 'origin/main'}...${head}`);
      return 2;
    }
    const commits = deltaCommits(cwd, { head, reviewed: last.sha, reviewedShas: shas, base: read.base });
    log(`review:delta: #${n}: the delta brief's range is ${last.sha}..${head}`);
    log(`  (from the last \`Reviewed:\` head ${last.sha.slice(0, 8)} to the head ${head.slice(0, 8)}; never a merge commit's parent as the base)`);
    if (!commits.length) {
      log('  No commit in it that an earlier range does not hold: the review covers the head.');
      return 0;
    }
    log(`  ${commits.length} commit(s) in it that no earlier range holds, oldest first:`);
    for (const c of commits) log(`  ${c.sha.slice(0, 8)} ${c.subject}${c.merge ? `  (a merge: read it with git show --remerge-diff ${c.sha.slice(0, 8)})` : ''}`);
    const heads = headsToName(cwd, { head, reviewed: last.sha, base: read.base });
    if (heads.length && !namesOne(read.body ?? '', heads)) {
      log(`review:delta: #${n}: the text does not name the head ${heads.at(-1).slice(0, 8)}: update it before the review`);
      if (heads.length > 1) log(`  (the pull request's own newest commit; only merges of ${read.base} and CI's redraws came after it)`);
      log(`  (head, pictures, Screens affected, departures: .claude/agents/driver.md, The fix worker's brief), then run this again.`);
      return 1;
    }
    return 0;
  } catch (e) {
    log(`review:delta: #${n}: not read. git could not read the commits: ${(e.stderr?.toString() || e.message).trim().split('\n')[0]}`);
    log(`Fetch the pull request (git fetch origin main refs/pull/${n}/head), then run this again.`);
    return 3;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
