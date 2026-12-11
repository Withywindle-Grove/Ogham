// The fix-branch commit check (.githooks/pre-commit; retro of the reader faults loop, finding 3). On a branch whose
// name starts with "fix-", the failing test lands in a commit before its fix (bq-6, `.claude/README.md`, Fix branches).
// The Edit guard (scripts/guard-tests.mjs) lets a test that is in no commit yet change freely (gd-1), and the full check
// refuses only a failing test, so a new passing test and its fix could land in one commit. This check refuses that
// commit: one that adds a plain test (`it(` / `test(`, without `.fails`) to a test file and also changes a file under
// `src/` that is not a test. A plain test whose title the last commit holds as `it.fails` / `test.fails` is the ruled
// second step (the fix removes `.fails`) and passes. So do a commit of tests alone (the first step, or a test-only
// correction), a merge, and any branch not named "fix-" (a test-only correction goes there; `.claude/README.md`).
// A test file it can't read for sure counts as adding a plain test.
// It also refuses a commit that removes `.fails` from a committed test and changes that test's text in any other way
// (changedPromotedTest; retro of the clock-step loop, finding 1): the Edit guard holds that rule only for edits made
// through Claude Code's Edit tool, and a shell edit or an unloaded settings file goes round it.
// Usage (in the hook): node scripts/guard-fix-commit.mjs. Exit 1 with the message when refused, else 0.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findCalls, isTestFile } from './guard-tests.mjs';

export const MESSAGE =
  'On a fix branch the failing test comes first, in a commit of its own (bq-6). This commit adds a test without ' +
  '`.fails` and also changes code under src/. Commit the new test alone first, marked `it.fails` / `test.fails`; then ' +
  'the fix removes `.fails` and changes the code (.claude/README.md, Fix branches). A test-only correction goes on a ' +
  'branch not named fix-.';

const FAILS_START = /^(?:it|test)\.fails\b/;

/**
 * The tests of a file's text, as { plain, fails }: each a map from the title (null for a title that is not a plain
 * string) to how many tests carry it. Null when the text can't be read for sure.
 */
export function testsOf(text) {
  const calls = findCalls(text);
  if (!calls) return null;
  const tests = { plain: new Map(), fails: new Map() };
  for (const call of calls) {
    if (call.kind !== 'test') continue;
    const map = FAILS_START.test(text.slice(call.start)) ? tests.fails : tests.plain;
    map.set(call.title, (map.get(call.title) ?? 0) + 1);
  }
  return tests;
}

/**
 * True when `after` holds a plain test that `before` (the last commit's text, '' for a new file) did not, and that is
 * not a test `before` held as `.fails`. Also true when either text can't be read for sure.
 */
export function addsPlainTest(before, after) {
  const old = testsOf(before);
  const now = testsOf(after);
  if (!old || !now) return true;
  for (const [title, count] of now.plain) {
    const allowed = (old.plain.get(title) ?? 0) + (title === null ? 0 : (old.fails.get(title) ?? 0));
    if (count > allowed) return true;
  }
  return false;
}

/**
 * The title of the first test that `before` holds as `.fails` and `after` holds plain, with any other change to its
 * text: the ruled second step removes `.fails` and changes nothing else in that test (bq-6; retro of the clock-step
 * loop, finding 1: the fix commit of PR 1101 rewrote the test's expectation). Null when none. A test whose title is
 * not a plain string, or held more than once, is left to `addsPlainTest`. When either text can't be read for sure,
 * it returns '' (a refusal with no title).
 */
export function changedPromotedTest(before, after) {
  const old = findCalls(before);
  const now = findCalls(after);
  if (!old || !now) return '';
  const tests = (calls) => calls.filter((call) => call.kind === 'test' && call.title !== null);
  const once = (calls, title) => {
    const found = tests(calls).filter((call) => call.title === title);
    return found.length === 1 ? found[0] : null;
  };
  for (const call of tests(old)) {
    const was = before.slice(call.start, call.end);
    if (!FAILS_START.test(was)) continue;
    const held = once(old, call.title);
    const next = once(now, call.title);
    if (!held || !next) continue;
    const is = after.slice(next.start, next.end);
    if (FAILS_START.test(is)) continue;
    if (is !== was.replace(/^(it|test)\.fails\b/, '$1')) return call.title;
  }
  return null;
}

export const CHANGED_MESSAGE =
  'The fix removes `.fails` and changes nothing else in that test (bq-6). This commit also changes the test\'s text. ' +
  'Put the test back as committed and remove only `.fails`. A test that must change goes on a branch not named fix-, ' +
  'cut from this one (tg-1, docs/testing.md).';

/** True when the path is a file under src/ that is not a test. */
export const isSourceFile = (path) => /^src\//.test(path) && !isTestFile(path);

/**
 * The refusal message, or null to let the commit through. `branch`: the current branch; `merging`: a merge is being
 * committed; `staged`: the staged paths; `textsOf(path)`: { before, after }, the file at the last commit ('' when it
 * has none) and as staged ('' when deleted).
 */
export function decide({ branch, merging, staged, textsOf }) {
  if (typeof branch !== 'string' || !branch.startsWith('fix-') || merging) return null;
  if (!staged.some(isSourceFile)) return null;
  for (const path of staged.filter(isTestFile)) {
    const { before, after } = textsOf(path);
    if (addsPlainTest(before, after)) return `Refused: ${path} adds a test without \`.fails\`.\n${MESSAGE}`;
    const changed = changedPromotedTest(before, after);
    if (changed !== null) {
      const name = changed === '' ? 'a test it could not read for sure' : `"${changed}"`;
      return `Refused: ${path} removes \`.fails\` from ${name} and changes the test.\n${CHANGED_MESSAGE}`;
    }
  }
  return null;
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 * 1024 * 1024 });
}

function gitOr(args, fallback) {
  try {
    return git(args);
  } catch {
    return fallback;
  }
}

function main() {
  const branch = gitOr(['rev-parse', '--abbrev-ref', 'HEAD'], '').trim();
  if (!branch.startsWith('fix-')) return 0;
  // A merge committed after a conflict has MERGE_HEAD; a clean one (pre-merge-commit) has none yet, but git merge sets
  // GIT_REFLOG_ACTION to "merge <branch>" for its hook.
  const merging =
    /^merge\b/.test(process.env.GIT_REFLOG_ACTION ?? '') ||
    gitOr(['rev-parse', '-q', '--verify', 'MERGE_HEAD'], '').trim() !== '';
  const staged = git(['diff', '--cached', '--name-only', '--diff-filter=ACMRD', '-z']).split('\0').filter(Boolean);
  const textsOf = (path) => ({
    before: gitOr(['show', `HEAD:${path}`], ''),
    after: gitOr(['show', `:${path}`], ''),
  });
  const message = decide({ branch, merging, staged, textsOf });
  if (message) {
    console.error(message);
    return 1;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exit(main());
