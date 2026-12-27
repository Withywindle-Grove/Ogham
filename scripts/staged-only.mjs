// Refuses a commit whose folder differs from what is staged (#1927). The quick check reads the folder, so a commit
// passed with a correction that was on disk and not in the commit: twice on 23 Dec 2026, each found by GitHub half an
// hour to an hour later. It names each tracked file with an unstaged change and each untracked file that a check could
// read (all but a Markdown note at the top, such as pr-text.md: scripts/checked-tree.mjs).
// .githooks/pre-commit runs it before the quick check, while git's own variables still stand: with `git commit -a` or
// `git commit <paths>`, GIT_INDEX_FILE names the index being committed. A quick check typed by hand has no such rule,
// since it reads work not staged yet. Where git can't answer, it refuses.
import { execFileSync } from 'node:child_process';
import { untrackedThatCount } from './checked-tree.mjs';

const paths = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean);

let unstaged;
let untracked;
try {
  unstaged = paths('diff', '--name-only', '-z');
  untracked = untrackedThatCount(paths('ls-files', '--others', '--exclude-standard', '--full-name', '-z', ':/'));
} catch (error) {
  console.error(`The folder could not be compared with what is staged: ${error.message}`);
  process.exit(1);
}
if (unstaged.length + untracked.length > 0) {
  console.error('The folder differs from what this commit holds, and the check reads the folder:');
  for (const file of unstaged) console.error(`  not staged: ${file}`);
  for (const file of untracked) console.error(`  not in git: ${file}`);
  console.error('Add what belongs to the commit (git add <file>). Put any other change away, what is staged kept: git stash push --keep-index -- <file>; move an untracked file out of the folder. In a merge, abort it, put the change away, then merge again.');
  process.exit(1);
}
