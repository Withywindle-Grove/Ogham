// The one page of the look (docs/design/look.md), read by the scripts that hold it: the page a session gets at its start
// (scripts/context-warn.mjs) and the look commits a branch must have (scripts/look-behind.mjs). Both read it from
// origin/main, never from the branch: a branch from before a ruling holds an old page.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPOSITORY_VARIABLES } from './tooling-behind.mjs';

export const LOOK_PAGE = 'docs/design/look.md';

/**
 * Runs git in `cwd` and gives its output; it throws when git fails or takes longer than `timeout` ms. The variables that
 * name another repository are left out; those for the certificate and the sign-in stay, or a fetch would fail.
 */
export function git(args, cwd, timeout = 20_000) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !REPOSITORY_VARIABLES.includes(name)));
  env.GIT_TERMINAL_PROMPT = '0'; // A missing sign-in must fail, not wait for a password.
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', timeout, stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Brings origin/main up to date. It leaves FETCH_HEAD alone, which other sessions in the folder may be using. */
export function fetchMain(cwd, timeout) {
  git(['fetch', '--quiet', '--no-write-fetch-head', 'origin', '+refs/heads/main:refs/remotes/origin/main'], cwd, timeout);
}

/** The page as origin/main has it. */
export function lookPage(cwd, timeout) {
  return git(['show', `origin/main:${LOOK_PAGE}`], cwd, timeout);
}

/**
 * The look commits the page names, oldest first: `{ sha, what }` for each list line "- `<sha>` <what>" under "Look
 * commits". It throws when the list is missing or a line has another form: a commit left out in silence would pass
 * every branch.
 */
export function lookCommits(page) {
  const list = /^\*\*Look commits,\*\*.*\n((?:.+\n)*)/m.exec(page)?.[1].trimEnd();
  if (!list) throw new Error(`${LOOK_PAGE} has no list of look commits`);
  return list.split('\n').map((line) => {
    const [, sha, what] = /^- `([0-9a-f]{7,40})` (.+)$/.exec(line) ?? [];
    if (!sha) throw new Error(`${LOOK_PAGE}: this look commit has another form: ${line}`);
    return { sha, what };
  });
}

/** The page works because every session can read it, so a rule must go before one comes. */
export const MAX_LINES = 70;
export const MAX_CHARACTERS = 9_000;

/** What is wrong with the page's form, for the docs check: its length, and look commits the scripts cannot read. */
export function lookPageProblems(page) {
  const problems = [];
  const lines = page.trimEnd().split('\n').length;
  if (lines > MAX_LINES) problems.push(`it has ${lines} lines; the most is ${MAX_LINES}: replace a rule, do not add one`);
  if (page.length > MAX_CHARACTERS) problems.push(`it has ${page.length} characters; the most is ${MAX_CHARACTERS}`);
  try {
    lookCommits(page);
  } catch (error) {
    problems.push(error.message);
  }
  return problems;
}

/**
 * Which summary last replaced a session's history (the page went with it), or '' when this part of its record names none.
 * `record` is the end of the record: a summary is there when the next message comes.
 */
export function lastSummary(record) {
  for (const line of record.split('\n').reverse()) {
    if (!line.includes('compact_boundary')) continue;
    try {
      const entry = JSON.parse(line);
      if (entry.subtype === 'compact_boundary') return String(entry.uuid ?? entry.timestamp ?? 'summary');
    } catch {
      // A line cut in half, or one that only speaks of a summary.
    }
  }
  return '';
}

/** How long a session with no record to read keeps the page, in ms: three hours. */
export const AGAIN_AFTER = 3 * 60 * 60 * 1000;

/**
 * The page as a session should read it now, or '' when the session has it already. A session gets it with its first
 * message, again after a summary replaced its history, and again when the page changed. A cloud session keeps no record
 * on its machine (`record` is null; seen 29 Dec 2026), so a summary cannot be seen there: it gets the page again after
 * `AGAIN_AFTER`. `cwd` is the Ogham checkout; `notes` is where the last page given to each session is noted down.
 */
export function pageForSession({ session, record, cwd, notes = join(tmpdir(), 'ogham-look'), time = Date.now() }) {
  if (!/^[\w-]+$/.test(session ?? '')) return '';
  const note = join(notes, session);
  let given = '';
  try {
    given = readFileSync(note, 'utf8');
  } catch {
    // Noted before the fetch, so that a fetch that fails is not tried again with each message.
    mkdirSync(notes, { recursive: true });
    writeFileSync(note, '');
    try {
      fetchMain(cwd, 4_000);
    } catch {
      // Offline: the page as last fetched is better than none.
    }
  }
  const page = lookPage(cwd, 2_000);
  // A summary that has moved out of the end of the record is the one noted down already.
  const [givenPage, givenSummary, givenAt] = given.split(' ');
  const summary = lastSummary(record ?? '') || (givenSummary ?? '');
  const hash = createHash('sha256').update(page).digest('hex');
  // A note with no time, from before there was one, counts as old.
  const old = record === null && !(time - Number(givenAt) <= AGAIN_AFTER);
  if (hash === givenPage && summary === givenSummary && !old) return '';
  writeFileSync(note, `${hash} ${summary} ${time}`);
  return `The app's look, from ${LOOK_PAGE} on main. It holds for every screen you draw, build or check; other work can pass it by.\n\n${page}`;
}
