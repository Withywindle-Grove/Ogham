// The fix-branch commit check (.githooks/pre-commit; retro of the reader faults loop, finding 3). On a branch whose
// name starts with "fix-", the failing test lands in a commit before its fix (bq-6, `.claude/README.md`, Fix branches).
// The Edit guard (scripts/guard-tests.mjs) lets a test that is in no commit yet change freely (gd-1), and the full check
// refuses only a failing test, so a new passing test and its fix could land in one commit. This check refuses that
// commit: one that adds a plain test (`it(` / `test(`, without `.fails`) to a test file and also changes a file under
// `src/` that is not a test. A plain test whose title the last commit holds as `it.fails` / `test.fails` is the ruled
// second step (the fix removes `.fails`) and passes. So do a commit of tests alone (the first step, or a test-only
// correction), a merge, and any branch not named "fix-" (a test-only correction goes there; `.claude/README.md`).
// A test file it can't read for sure counts as adding a plain test.
// It also refuses a commit, tests alone included, that removes `.fails` from a committed test and changes that test's
// text in any other way (changedPromotedTest; retro of the clock-step loop, finding 1): the Edit guard holds that rule only for edits made
// through Claude Code's Edit tool, and a shell edit or an unloaded settings file goes round it.
// And (#1162) a commit without a source change that leaves a file fewer `.fails` tests and a plain test under a title
// the last commit does not hold: a `.fails` test renamed and rewritten in one step (dropsFailsForNewTitle).
// A test whose title is not a plain string (a template, a variable) can't be paired by title. It passes as the second
// step only when the whole file changes by nothing but dropped `.fails` marks (onlyDropsMarks, #2853). Any other commit,
// tests alone included, is refused when such a `.fails` test is changed, unmarked or gone and the file gains a plain
// test (promotesUntitledTest); a text that can't be read passes in a commit of tests alone, as for a plain title.
// A test file the commit renames is compared with its text under the old name (#1579).
// And (#2860) no commit, tests alone included, may put another test in the place of a `.fails` test, in any form
// (`it.skip`, `it.each`, a weaker one under another test's title: swapsFailsTest), or change the describe, the loop, the
// table or the helper around a test that loses its mark (changedAround). Both are in scripts/guard-fix-around.mjs.
// Usage (in the hook): node scripts/guard-fix-commit.mjs. Exit 1 with the message when refused, else 0.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { changedAround, marksDropped, swapsFailsTest } from './guard-fix-around.mjs';
import { findCalls, isTestFile, stagedRenames } from './guard-tests.mjs';

export const MESSAGE =
  'On a fix branch the failing test comes first, in a commit of its own (bq-6). This commit adds a test without ' +
  '`.fails` and also changes code under src/. Commit the new test alone first, marked `it.fails` / `test.fails`; then ' +
  'the fix removes `.fails` and changes the code (.claude/README.md, Fix branches). Commit only on the branch your ' +
  'brief names. If the fix cannot go this way, do not pick a branch yourself. Stop and report to the driver, who ' +
  'names the branch.';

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

// Line ends as git may hand them over from a Windows edit; the Edit guard compares them the same way.
const lf = (text) => text.replace(/\r\n/g, '\n');

/**
 * True when `after` is `before` with `.fails` dropped from one or more tests and nothing else changed in the whole file
 * (line ends aside). The whole file, because a test with a template title takes its title, and often its expected
 * values, from the loop or the table around it (#2853). Marks are read at the test calls that `findCalls` finds, so a
 * `.fails` in a plain string or a comment counts as a change. False when either text can't be read for sure.
 */
function onlyDropsMarks(before, after) {
  const was = lf(before);
  const is = lf(after);
  const testCalls = (text) => findCalls(text)?.filter((call) => call.kind === 'test');
  const old = testCalls(was);
  const now = testCalls(is);
  if (!old || !now || old.length !== now.length) return false;
  let expected = '';
  let from = 0;
  for (const [index, call] of old.entries()) {
    const mark = FAILS_START.exec(was.slice(call.start));
    if (!mark || FAILS_START.test(is.slice(now[index].start))) continue;
    const end = call.start + mark[0].length;
    expected += was.slice(from, end - '.fails'.length);
    from = end;
  }
  return from > 0 && expected + was.slice(from) === is;
}

/**
 * True when `after` holds a plain test that `before` (the last commit's text, '' for a new file) did not, and that is
 * not a test `before` held as `.fails`. Also true when either text can't be read for sure.
 */
export function addsPlainTest(before, after) {
  if (onlyDropsMarks(before, after)) return false;
  const old = testsOf(before);
  const now = testsOf(after);
  if (!old || !now) return true;
  // The tests that lost only their mark make room too, when a new `.fails` test of the same title hides it in the count
  // (#2860).
  const dropped = (marksDropped(before, after)?.dropped ?? []).map(({ was }) => findCalls(was.text)?.[0]?.title ?? null);
  for (const [title, count] of now.plain) {
    // A `.fails` test that keeps its mark makes no room for a plain one of its title (review of PR 2858).
    const fewer = (old.fails.get(title) ?? 0) - (now.fails.get(title) ?? 0);
    const freed = title === null ? 0 : Math.max(0, fewer, dropped.filter((one) => one === title).length);
    const allowed = (old.plain.get(title) ?? 0) + freed;
    if (count > allowed) return true;
  }
  return false;
}

/**
 * The title of the first test that `before` holds as `.fails` and `after` holds plain, with any other change to its
 * text: the ruled second step removes `.fails` and changes nothing else in that test (bq-6; retro of the clock-step
 * loop, finding 1: the fix commit of PR 1101 rewrote the test's expectation). Null when none. A test whose title is
 * not a plain string is left to `promotesUntitledTest`; a title whose count changed is left to `addsPlainTest`.
 * `it.fails.each` is not read (guard-tests' TEST_CALL does not match it). '' when either text can't be read for sure:
 * `addsPlainTest` refuses that text when the commit changes src/, and a commit of tests alone goes through, as before.
 */
export function changedPromotedTest(before, after) {
  const was = lf(before);
  const is = lf(after);
  const old = findCalls(was);
  const now = findCalls(is);
  if (!old || !now) return '';
  // Tests that share a title are paired in order: the first with the first, and so on.
  const byTitle = (calls) => {
    const map = new Map();
    for (const call of calls) {
      if (call.kind !== 'test' || call.title === null) continue;
      map.set(call.title, [...(map.get(call.title) ?? []), call]);
    }
    return map;
  };
  const nowByTitle = byTitle(now);
  for (const [title, calls] of byTitle(old)) {
    const next = nowByTitle.get(title) ?? [];
    if (next.length !== calls.length) continue;
    for (const [index, call] of calls.entries()) {
      const text = was.slice(call.start, call.end);
      if (!FAILS_START.test(text)) continue;
      const promoted = is.slice(next[index].start, next[index].end);
      if (FAILS_START.test(promoted)) continue;
      if (promoted !== text.replace(/^(it|test)\.fails\b/, '$1')) return title;
    }
  }
  return null;
}

export const CHANGED_MESSAGE =
  'The fix removes `.fails` and changes nothing else in that test (bq-6). This commit also changes the test\'s text. ' +
  'Put the test back as committed and remove only `.fails`. A test that must change goes on another branch (tg-1, ' +
  'docs/testing.md), never one you pick. Stop and report to the driver, who names the branch.';

/**
 * True when `after` holds fewer `.fails` tests than `before` and a plain test whose title `before` does not hold (#1162):
 * a `.fails` test renamed as its mark is dropped, which `changedPromotedTest` can't pair by title. False when either
 * text can't be read for sure: a commit without a source change goes through then, as in `changedPromotedTest`.
 */
export function dropsFailsForNewTitle(before, after) {
  const old = testsOf(before);
  const now = testsOf(after);
  if (!old || !now) return false;
  const total = (map) => [...map.values()].reduce((sum, count) => sum + count, 0);
  return total(now.fails) < total(old.fails) && addsPlainTest(before, after);
}

export const RENAMED_MESSAGE =
  'The fix removes `.fails` and changes nothing else in that test, its title included (bq-6). If the test was renamed, ' +
  'put it back as committed and remove only `.fails`. If the plain test is a new one, take it out of this commit: a new ' +
  'test starts with `.fails`, in a commit of its own. If the test must change, ' +
  'do not pick a branch yourself. Stop and report to the driver, who names the branch.';

/**
 * True when a `.fails` test of `before` whose title is not a plain string is no longer there as it was, `after` holds a
 * plain test that `before` did not, and the file changes by more than dropped marks (#2853). Such tests are compared by
 * their text, so a new `.fails` test beside it can't hide the promotion, as it would in a count. False when either text
 * can't be read for sure, as in `changedPromotedTest`.
 */
function promotesUntitledTest(before, after) {
  if (onlyDropsMarks(before, after)) return false;
  const untitled = (text) => {
    const calls = findCalls(text);
    if (!calls) return null;
    const tests = { plain: [], fails: [] };
    for (const call of calls) {
      if (call.kind !== 'test' || call.title !== null) continue;
      const body = text.slice(call.start, call.end);
      (FAILS_START.test(body) ? tests.fails : tests.plain).push(body);
    }
    return tests;
  };
  const old = untitled(lf(before));
  const now = untitled(lf(after));
  if (!old || !now) return false;
  // Whether `some` holds a text more often than `others` does.
  const more = (some, others) => {
    const left = [...others];
    return some.some((body) => {
      const at = left.indexOf(body);
      if (at !== -1) left.splice(at, 1);
      return at === -1;
    });
  };
  return more(old.fails, now.fails) && (more(now.plain, old.plain) || addsPlainTest(before, after));
}

export const UNTITLED_MESSAGE =
  'A test whose title is a template or a variable loses `.fails` only in a commit that changes nothing else in that ' +
  'file (bq-6, #2853). Put the rest of the file back as committed. A new `.fails` test goes in a commit of its own. If ' +
  'the test must change, do not pick a branch yourself. Stop and report to the driver, who names the branch.';

export const SWAPPED_MESSAGE =
  'The fix removes `.fails` and changes nothing else in that test (bq-6, #2860). A skip, a table, or a test under another ' +
  'title is not that test. Put the `.fails` test back as committed and remove only `.fails`. Take any other new or ' +
  'changed test out of this commit. If the test must change, do not pick a branch yourself. Stop and report to the ' +
  'driver, who names the branch.';

export const AROUND_MESSAGE =
  'The fix removes `.fails` and changes nothing that the test stands in or reads (bq-6, #2860): a describe, a loop, a ' +
  'table, a helper. Put it back as committed; a new helper or an import may come beside it. If it must change, do not ' +
  'pick a branch yourself. Stop and report to the driver, who names the branch.';

/** True when the path is a file under src/ that is not a test. */
export const isSourceFile = (path) => /^src\//.test(path) && !isTestFile(path);

/**
 * The refusal message, or null to let the commit through. `branch`: the current branch; `merging`: a merge is being
 * committed; `staged`: the staged paths; `textsOf(path)`: { before, after }, the file at the last commit (under its old
 * name when the commit renames it, '' when it has none) and as staged ('' when deleted).
 */
export function decide({ branch, merging, staged, textsOf }) {
  if (typeof branch !== 'string' || !branch.startsWith('fix-') || merging) return null;
  const tests = staged.filter(isTestFile);
  // The second step's rule holds for any commit, tests alone included: a fix committed first and the test rewritten
  // after would go round it (review of #1125, finding 2).
  for (const path of tests) {
    const { before, after } = textsOf(path);
    const changed = changedPromotedTest(before, after);
    if (changed) return `Refused: ${path} removes \`.fails\` from "${changed}" and changes the test.\n${CHANGED_MESSAGE}`;
    if (promotesUntitledTest(before, after)) {
      return `Refused: ${path} changes, removes or unmarks a \`.fails\` test without a plain title and adds a plain test.\n${UNTITLED_MESSAGE}`;
    }
    if (swapsFailsTest(before, after)) return `Refused: ${path} drops a \`.fails\` test and puts another test in its place.\n${SWAPPED_MESSAGE}`;
    const around = changedAround(before, after);
    if (around) return `Refused: ${path} removes \`.fails\` and changes ${around.what} around "${around.title}".\n${AROUND_MESSAGE}`;
  }
  if (!staged.some(isSourceFile)) {
    const renamed = tests.find((path) => {
      const { before, after } = textsOf(path);
      return dropsFailsForNewTitle(before, after);
    });
    return renamed ? `Refused: ${renamed} drops a \`.fails\` test and adds a plain test under a new title.\n${RENAMED_MESSAGE}` : null;
  }
  for (const path of tests) {
    const { before, after } = textsOf(path);
    if (addsPlainTest(before, after)) return `Refused: ${path} adds a test without \`.fails\`.\n${MESSAGE}`;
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
  const renames = stagedRenames(git(['diff', '--cached', '-M', '--name-status', '-z']));
  const textsOf = (path) => ({
    before: gitOr(['show', `HEAD:${renames.get(path) ?? path}`], ''),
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
