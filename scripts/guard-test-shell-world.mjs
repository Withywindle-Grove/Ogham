// What the test-file shell guard (scripts/guard-test-shell.mjs) asks of the disk and of git, and how a test file's folder
// group and ending are read.
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { canonicalPath, isTestFile, runGit } from './guard-tests.mjs';

// The folder groups of test files, each run by its own runner; a move stays inside its group.
const GROUPS = ['src/', 'scripts/', 'tests/layout/', 'supabase/tests/'];
export const groupOf = (repoPath) => GROUPS.find((group) => repoPath.startsWith(group));
// The ending the runners match on, letter for letter: `.test.ts`, `.spec.ts`, `.test.mjs` …
export const endingOf = (repoPath) => /\.(?:test|spec)\.[^/.]+$/.exec(repoPath)?.[0];

/** Whether a rename keeps a test file where its runner reads it: the same group and ending. */
const staysTest = (from, to) =>
  isTestFile(to) && groupOf(from) !== undefined && groupOf(from) === groupOf(to) && endingOf(from) !== undefined && endingOf(from) === endingOf(to);

// The config files that can name one test file to run (review of PR 1572, nit 6).
const RUNNER_CONFIGS = ['playwright.config.ts', 'playwright.chromium.config.ts', 'vite.config.ts', 'vitest.db.config.ts'];

// The whole test files and the gallery pictures Francis said yes to removing, read from main alone. The full ref: a local
// branch or tag that is named `origin/main` is not it.
export const APPROVED_REMOVALS = 'scripts/approved-test-removals.json';
const MAIN = 'refs/remotes/origin/main';

/** The entries of the approved list's text, or undefined when any one is faulty: a half-read list approves nothing. */
export function readApproved(text) {
  let list;
  try {
    list = JSON.parse(text);
  } catch {
    return undefined;
  }
  const isPath = (path) => typeof path === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9._/-]*$/.test(path) && endingOf(path) !== undefined && isTestFile(path);
  // An approved gallery picture by its exact name (#1887): the one kind of file on the list that holds no test to keep.
  const isPicture = (path) => typeof path === 'string' && /^tests\/layout\/gallery-baselines\/[A-Za-z0-9_-]+\.png$/.test(path);
  const isKept = (kept) =>
    isPath(kept?.in) && Array.isArray(kept.tests) && kept.tests.length > 0 && kept.tests.every((title) => typeof title === 'string' && title !== '');
  // The day of Francis's yes; `null` stands for a yes still open, and the guard approves nothing for it.
  const isDate = (approved) => typeof approved === 'string' && /^\d{4}-\d\d-\d\d$/.test(approved);
  const isEntry = (one) =>
    (isPath(one?.path) || (isPicture(one?.path) && one.kept === undefined)) && Object.keys(one).every((key) => ['path', 'ticket', 'approved', 'kept'].includes(key)) && /^#\d+$/.test(one.ticket) && (one.approved === null || isDate(one.approved)) && (one.kept === undefined || isKept(one.kept));
  if (!Array.isArray(list) || !list.every(isEntry)) return undefined;
  // Each file once, and no kept test in a file that may go too.
  const paths = new Set(list.map((one) => one.path));
  return paths.size === list.length && !list.some((one) => one.kept && paths.has(one.kept.in)) ? list : undefined;
}

/** The repository's top folder for a path (its nearest folder on disk), or undefined when git can't tell. */
function topOf(path, git) {
  let dir = dirname(path);
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  try {
    return resolve(git(['rev-parse', '--show-toplevel'], dir).trim());
  } catch {
    return undefined;
  }
}

/**
 * What the guard asks of the disk and of git, for paths read from `cwd`. Each git answer is undefined when git can't
 * give one. `git(args, cwd)` runs git (runGit: GIT_* variables left out).
 */
export function realWorld(cwd = process.cwd(), git = runGit, temp = tmpdir()) {
  const repoPath = (path) => {
    const top = topOf(path, git);
    if (!top) return undefined;
    const rel = relative(top, path).replace(/\\/g, '/');
    return rel === '' || rel.startsWith('../') ? undefined : rel;
  };
  // A pathspec from the top, in any case (Windows opens a path in any case).
  const ask = (path, args, read) => {
    const rel = repoPath(path);
    if (rel === undefined) return undefined;
    try {
      return read(git([...args, '--', `:(top,icase)${rel}`], topOf(path, git)));
    } catch {
      return undefined;
    }
  };
  // The files HEAD holds that are gone from disk, staged or not, from the top; undefined when git can't answer.
  // Against HEAD, not the index: third review of PR 1572, finding 1. An exact rename is no deletion, unless it takes a
  // test file to a name its runner does not read (#1611).
  const missing = (path) => {
    const top = topOf(path, git);
    if (!top) return undefined;
    try {
      const listing = git(['diff', 'HEAD', '-M100%', '--name-status', '--diff-filter=DR', '-z'], top);
      const parts = listing.split('\0');
      const gone = [];
      for (let i = 0; i < parts.length && parts[i] !== ''; i += parts[i].startsWith('R') ? 3 : 2) {
        if (parts[i] === 'D' || !staysTest(parts[i + 1], parts[i + 2])) gone.push(parts[i + 1]);
      }
      return gone;
    } catch {
      return undefined;
    }
  };
  return {
    cwd,
    exists: existsSync,
    read: (path) => readFileSync(path, 'utf8'),
    isFile: (path) => {
      try {
        return lstatSync(path).isFile();
      } catch {
        return false;
      }
    },
    top: (path) => topOf(path, git),
    canonical: canonicalPath,
    missing,
    // The runners' config files at the top, as one text ('' when none is there); undefined when git can't tell the top.
    runnerConfigs: (path) => {
      const top = topOf(path, git);
      if (!top) return undefined;
      try {
        return RUNNER_CONFIGS.map((name) => resolve(top, name)).filter(existsSync).map((file) => readFileSync(file, 'utf8')).join('\n');
      } catch {
        return undefined;
      }
    },
    repoPath,
    // The approved removals on main as last fetched; undefined when git can't answer or the list can't be read.
    approvedRemovals: (path) => {
      try {
        return readApproved(git(['show', `${MAIN}:${APPROVED_REMOVALS}`], topOf(path, git)));
      } catch {
        return undefined;
      }
    },
    branch: (path) => {
      try {
        return git(['rev-parse', '--abbrev-ref', 'HEAD'], topOf(path, git)).trim();
      } catch {
        return undefined;
      }
    },
    tracked: (path) => ask(path, ['ls-files', '-z'], (out) => out !== ''),
    committed: (path) => ask(path, ['log', '--all', '-1', '--format=%H'], (out) => out.trim() !== ''),
    // The files git tracks under a folder, from the top. While a test file HEAD holds is gone from disk, the untracked
    // ones too: one of them may be that test, moved and unstaged (review of PR 1704, nit 4). A whole repository in the
    // system's temporary folder may go, a throwaway clone, unless the session or the command runs in it (`bases`: the
    // folders the command may run in; `git -C` leaves the session's folder out of them).
    filesUnder: (path, bases = [cwd]) => {
      const top = topOf(resolve(path, 'x'), git);
      if (!top) return undefined;
      const inTemp = relative(temp, top); // Absolute between two Windows drives.
      const throwaway = !inTemp.startsWith('..') && !isAbsolute(inTemp) && ![cwd, ...bases].some((base) => topOf(resolve(base, 'x'), git) === top);
      if (top === resolve(path) && throwaway) return undefined;
      const all = (missing(path) ?? []).some((file) => isTestFile(file)) ? ['--cached', '--others', '--exclude-standard'] : ['--cached'];
      try {
        return git(['ls-files', '-z', ...all, '--', `:(top,icase)${relative(top, path).replace(/\\/g, '/')}`], top).split('\0').filter(Boolean);
      } catch {
        return undefined;
      }
    },
    // Whether this file's text is a committed test's that the last commit no longer holds in any test file (#1580). A
    // text git never stored, and a copy of a test the last commit holds, are not.
    lastCopy: (path) => {
      const top = topOf(path, git);
      if (!top) return undefined;
      try {
        const blob = git(['hash-object', '--', path], top).trim();
        const held = git(['ls-tree', '-r', '-z', 'HEAD'], top).split('\0').map((line) => line.split('\t'));
        if (held.some(([about, name]) => about.endsWith(` ${blob}`) && isTestFile(name))) return false;
        try {
          git(['cat-file', '-e', blob], top);
        } catch {
          return false;
        }
        return git(['log', '--all', '-1', '--format=%H', `--find-object=${blob}`], top).trim() !== '';
      } catch {
        return undefined;
      }
    },
    ignored: (path) => {
      const rel = repoPath(path);
      if (rel === undefined) return undefined;
      try {
        git(['check-ignore', '-q', '--no-index', '--', rel], topOf(path, git));
        return true;
      } catch (error) {
        return error?.status === 1 ? false : undefined;
      }
    },
  };
}
