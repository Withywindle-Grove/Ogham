// The checked tree (retro of the log words trial, finding 1). A merge whose tree equals its ticket branch's tip, where
// that tip already passed the full check on that same tree, skips the full check: its result is already known.
// The git hooks call it (docs/testing.md, Git hooks):
//   node scripts/checked-tree.mjs start            pre-commit, first: clears the last record; prints the tree about to
//                                                  be committed (`git write-tree`) when the working folder matches it
//                                                  (no unstaged change to a tracked file, no untracked file but a
//                                                  Markdown note at the top, such as pr-text.md), else nothing, with
//                                                  one line on stderr saying why: a check run on other files proves
//                                                  nothing (docs:check reads untracked Markdown in folders, review of
//                                                  #1114, finding 1)
//   node scripts/checked-tree.mjs record <tree>    pre-commit, after the full check passed: keeps the tree for commit-msg
//   node scripts/checked-tree.mjs settle <tree>    pre-commit, after a merge's tests were repeated here or none were
//                                                  owed: keeps its tree for commit-msg, which adds the trailer
//                                                  `Repeats-settled: <tree>`. A merge that left its repeats to GitHub
//                                                  gets none (scripts/github-repeats.mjs, #1913)
//   node scripts/checked-tree.mjs merging          pre-commit: prints the commit being merged, when this is a merge of
//                                                  one commit, else nothing. After a conflict it is MERGE_HEAD; but git
//                                                  writes no MERGE_HEAD before pre-merge-commit (a merge with no
//                                                  conflict), so there it is the one name in GIT_REFLOG_ACTION
//                                                  (`merge <name>`, as scripts/check-slot.sh git merge --no-ff gives it)
//   node scripts/checked-tree.mjs merging-several  pre-commit: the same for a merge of two commits or more, one on a
//                                                  line (a name git can't resolve is printed as it is); else nothing
//                                                  (#2040)
//   node scripts/checked-tree.mjs known            pre-commit (and so pre-merge-commit): exit 0 when this is a merge of
//                                                  one commit, its tree equals that commit's tree, and that commit's
//                                                  message has the trailer `Checked-tree: <that tree>`; else exit 1
//   node scripts/checked-tree.mjs trailer <file>   commit-msg: drops any `Checked-tree:` or `Repeats-settled:` line from
//                                                  the message, then adds each one whose record names the tree being
//                                                  committed. So only a hook writes a trailer, and a docs-only commit
//                                                  (no full check) gets no `Checked-tree:`.
// Each record is a file in the worktree's own git folder (`git rev-parse --git-path ogham-checked-tree`).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export const TRAILER = 'Checked-tree';
export const SETTLED = 'Repeats-settled';
const TREE = /^[0-9a-f]{40,64}$/;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const gitOk = (...args) => {
  try {
    return git(...args);
  } catch {
    return null;
  }
};
const recordFile = (trailer) => resolve(git('rev-parse', '--git-path', `ogham-${trailer.toLowerCase()}`));

/** The message without any line of ours, so a trailer typed by hand never counts. */
export function withoutTrailer(message) {
  return message
    .split('\n')
    .filter((line) => !new RegExp(`^(${TRAILER}|${SETTLED})\\s*:`, 'i').test(line))
    .join('\n');
}

/**
 * Untracked paths (from `git ls-files --others --exclude-standard`) that a check could read: all but a Markdown note
 * at the top of the worktree. docs:check reads untracked Markdown in folders and tests its links on disk.
 */
export function untrackedThatCount(paths) {
  return paths.filter((path) => path && !/^[^/]+\.md$/i.test(path));
}

function start() {
  for (const name of [TRAILER, SETTLED]) rmSync(recordFile(name), { force: true });
  const tree = gitOk('write-tree');
  if (!tree) return 0;
  const clean = gitOk('diff', '--quiet') !== null;
  const untracked = untrackedThatCount((gitOk('ls-files', '--others', '--exclude-standard') ?? 'x').split('\n'));
  if (clean && untracked.length === 0) console.log(tree);
  else
    console.error(
      `No Checked-tree trailer for this commit: ${clean ? `an untracked file (${untracked[0]})` : 'an unstaged change'} took part in its check. A merge of it will run the full check.`,
    );
  return 0;
}

function record(name, tree) {
  if (!TREE.test(tree ?? '')) return 0;
  writeFileSync(recordFile(name), `${tree}\n`);
  return 0;
}

/** The names a `git merge` names in GIT_REFLOG_ACTION (`merge <name> …`); none for any other action. */
export function reflogMergeNames(action) {
  const [verb, ...names] = (action ?? '').trim().split(/\s+/);
  return verb === 'merge' ? names : [];
}

/** What is being merged, as git names it: the commits in MERGE_HEAD, else the names in GIT_REFLOG_ACTION. */
function mergedNames() {
  const mergeHeadFile = resolve(git('rev-parse', '--git-path', 'MERGE_HEAD'));
  if (existsSync(mergeHeadFile)) return readFileSync(mergeHeadFile, 'utf8').trim().split('\n');
  return reflogMergeNames(process.env.GIT_REFLOG_ACTION);
}

const commitOf = (name) => gitOk('rev-parse', '-q', '--verify', `${name}^{commit}`);

/** The commit being merged (one only), or null. */
function mergedCommit() {
  const names = mergedNames();
  return names.length === 1 ? commitOf(names[0]) : null;
}

function mergingSeveral() {
  const names = mergedNames();
  if (names.length > 1) console.log(names.map((name) => commitOf(name) ?? name).join('\n'));
  return 0;
}

function merging() {
  const commit = mergedCommit();
  if (commit) console.log(commit);
  return 0;
}

/** The one commit being merged when the merge's tree is that commit's own, or null. Used by scripts/github-check.mjs too. */
export function mergedTip() {
  const commit = mergedCommit();
  const tree = commit && gitOk('write-tree');
  return tree && tree === gitOk('rev-parse', `${commit}^{tree}`) ? commit : null;
}

function known() {
  const commit = mergedTip();
  if (!commit) return 1;
  const tree = gitOk('rev-parse', `${commit}^{tree}`);
  const trailers = (gitOk('log', '-1', `--format=%(trailers:key=${TRAILER},valueonly)`, commit) ?? '').split('\n');
  return trailers.map((value) => value.trim()).includes(tree) ? 0 : 1;
}

function trailer(file) {
  const tree = gitOk('write-tree');
  const names = [TRAILER, SETTLED].filter((name) => {
    const path = recordFile(name);
    const recorded = existsSync(path) ? readFileSync(path, 'utf8').trim() : null;
    rmSync(path, { force: true });
    return recorded !== null && recorded === tree;
  });
  // A merge's message can lack its last newline; git interpret-trailers then joins the trailer to the subject line.
  const message = withoutTrailer(readFileSync(file, 'utf8'));
  writeFileSync(file, message.endsWith('\n') ? message : `${message}\n`);
  if (names.length > 0) execFileSync('git', ['interpret-trailers', '--in-place', ...names.flatMap((name) => ['--trailer', `${name}: ${tree}`]), file]);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [step, arg] = process.argv.slice(2);
  const steps = { start, record: () => record(TRAILER, arg), settle: () => record(SETTLED, arg), merging, 'merging-several': mergingSeveral, known, trailer: () => trailer(arg) };
  if (!steps[step]) {
    console.error('Usage: node scripts/checked-tree.mjs start | record <tree> | settle <tree> | merging | merging-several | known | trailer <message file>');
    process.exit(2);
  }
  process.exit(steps[step]());
}
