// What the scripts that read "what this branch changed" share (#924): the git call, the default base, and how a file
// names another by a relative import. Used by screens-affected, layout-affected, twin-check, gallery-changed and
// check-quick.
import { execFileSync } from 'node:child_process';
import { diffBase } from './diff-base.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

/** What `git <args>` prints, run in `cwd`, whatever repository a git hook's variables name. */
export function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** The commit where HEAD left `from`: by default the remote branch it was cut from, else origin/main (diff-base.mjs). */
export function forkPoint(cwd, from = diffBase({ cwd })) {
  return { from, base: git(['merge-base', 'HEAD', from], cwd).trim() };
}

/** A relative import in a source file's text, its path as the first group (use with matchAll). */
export const RELATIVE_IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;
