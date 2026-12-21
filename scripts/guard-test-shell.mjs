// Claude Code hook (.claude/settings.json, PreToolUse on Bash and PowerShell): blocks a shell command that writes to a
// test file (retro of device copy two, finding 2). The rule "test files only through the Edit or Write tool" is in every
// brief, but `scripts/guard-tests.mjs` watches only Edit, Write and MultiEdit: a builder changed test files four times by
// shell (a `sed`, two `git checkout --`, a redirect) and no guard fired. This one reads the words of the command, as
// `guard-db-push.mjs` does, and blocks:
//   - `sed -i` / `sed --in-place` and `perl -i` (any `-pi`, `-i.bak`) with a test file among its words;
//   - a `>` or `>>` redirect, or `tee`, whose target is a test file;
//   - `rm`, `mv` (either side) and `cp` (the target) of one;
//   - `git checkout … <test file>` (with or without `--`), `git restore <test file>`, `git rm` and `git mv` of one,
//     git's own options (`git -C <dir>`, `-c k=v`, `--git-dir=…`) skipped (review of PR 1295, finding 3).
// A test file is what `isTestFile` (scripts/guard-tests.mjs) says, or the folder of the layout or database tests
// (`tests/layout`, `supabase/tests`). Reading is free:
// `grep`, `cat`, `git diff`, `git log` and `git checkout <branch>` (no `--`, no test file) go through. It stops a mistake;
// it is not a lock (a script that writes the file, `python -c`, is not seen).
// Except (Scene loop retro, finding 5): `git rm` of test files that each test only code already deleted goes through
// (`isDeadTestFile`, scripts/guard-tests.mjs: every test names what a gone module exported), so dead code and its
// tests leave in one commit.
// And (log words rest retro, finding 3): two safe shapes go through, so a cloud thread can move a test beside its module
// and clear away a throwaway test file it made itself:
//   - `git mv <test file> <test file>` (only `-C <dir>` before `mv`): both names test files of the same kind (same
//     folder group, same `.test.`/`.spec.` ending, letter for letter, so the runner still finds it), the target neither
//     on disk, nor tracked in any case, nor ignored by git, and the branch not a fix branch. On a fix branch the move
//     stays blocked: `guard-tests.mjs` would read the moved file as in no commit yet (gd-1) and let any edit through,
//     and `guard-fix-commit.mjs` would read its tests as new plain ones. Later edits still go through Edit or Write.
//   - `rm <file> …` (only `-f`, `-v`, `--`) where each test file named is a file on disk, untracked now, and in no commit
//     of any branch, local or remote (`git log --all`, any case).
// Neither holds with a wildcard, a variable, a folder, other options, or a `cd` anywhere in the command (the paths are
// read from the hook's folder). When git gives no answer, the command is blocked.
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { isDeadTestFile, isTestFile, runGit } from './guard-tests.mjs';

export const MESSAGE =
  'Blocked: this command writes to a test file. Test files are changed only with the Edit or Write tool, so the test ' +
  'guard sees the change (CLAUDE.md, hard rules of every brief; retro of device copy two, finding 2). Use Edit or Write; ' +
  'to put a test file back as the last commit holds it, Edit it back. To change a test any other way, stop and report ' +
  'to the driver.';

/** The words of one command segment, quotes taken off; `quoted` lists the words that were in quotes. */
function words(segment) {
  const out = [];
  const quoted = new Set();
  for (const match of segment.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)) {
    if (match[3] === undefined) quoted.add(out.length);
    out.push(match[1] ?? match[2] ?? match[3]);
  }
  out.quoted = quoted;
  return out;
}

/** Whether a word names a test file, or the folder of the layout and database tests. */
function isTestWord(word) {
  const path = word.replace(/^[<>]+/, '').replace(/\\/g, '/').replace(/^\.\//, '');
  return isTestFile(path) || isTestFile(`${path.replace(/\/$/, '')}/x`);
}

/** The segments of a command, split at `;`, `&&`, `||`, `|` and new lines, outside quotes. */
function segments(command) {
  const out = [];
  let current = '';
  let quote = '';
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote) {
      if (c === quote) quote = '';
      current += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      current += c;
    } else if (c === '|' && command[i - 1] === '>') {
      current += c; // `>|` is a redirect, not a pipe.
    } else if (c === ';' || c === '\n' || c === '|' || (c === '&' && command[i + 1] === '&')) {
      out.push(current);
      current = '';
      if (c === '&' || (c === '|' && command[i + 1] === '|')) i += 1;
    } else current += c;
  }
  out.push(current);
  return out.filter((s) => s.trim() !== '');
}

/** Whether a word names a test file that tests only deleted code. */
function isDeadWord(word, world) {
  const path = word.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!isTestFile(path) || !world.exists(path)) return false;
  try {
    // `world.deleted` (git's deleted list by default): a moved source is not deleted (review of PR 1295, delta 2).
    return isDeadTestFile(world.read(path), path, world.exists, world.deleted);
  } catch {
    return false;
  }
}

/** A path word with no wildcard, variable, quote-only character or Windows-dropped ending: read as written. */
const isPlainWord = (word) => /^(?:[A-Za-z]:)?[\w./\\@+,-]+$/.test(word) && !/[. ]$/.test(word);

/** The absolute path of a plain word, read from `base`. */
const absolute = (base, word) => resolve(base, word.replace(/\\/g, '/'));

/**
 * Whether `rm` may take this test file (log words rest retro, finding 3): a plain word naming a file on disk that git
 * does not track now and that no commit of any branch holds. Any question git can't answer blocks.
 */
function isUnheldWord(word, world) {
  if (!isPlainWord(word) || !isTestFile(word.replace(/\\/g, '/'))) return false;
  const path = absolute(world.cwd ?? process.cwd(), word);
  return world.isFile?.(path) === true && world.tracked?.(path) === false && world.committed?.(path) === false;
}

// The folder groups of test files, each run by its own runner; a move stays inside its group.
const GROUPS = ['src/', 'scripts/', 'tests/layout/', 'supabase/tests/'];
const groupOf = (repoPath) => GROUPS.find((group) => repoPath.startsWith(group));
// The ending the runners match on, letter for letter: `.test.ts`, `.spec.ts`, `.test.mjs` …
const endingOf = (repoPath) => /\.(?:test|spec)\.[^/.]+$/.exec(repoPath)?.[0];

/**
 * Whether `git <options> mv <args>` is a safe move of one test file (log words rest retro, finding 3): only `-C <dir>`
 * as git's own option; two plain words and no option after `mv`; both test files of the same group and ending; the
 * target not on disk, not tracked in any case, not ignored, not under node_modules; the source a file git tracks; the
 * same repository; the branch not a fix branch. Any question git can't answer blocks.
 */
function isSafeMove(options, args, world) {
  let base = world.cwd ?? process.cwd();
  for (let i = 0; i < options.length; i += 2) {
    if (options[i] !== '-C' || !isPlainWord(options[i + 1] ?? '')) return false;
    base = absolute(base, options[i + 1]);
  }
  if (args.length !== 2 || !args.every(isPlainWord)) return false;
  const [from, to] = args.map((word) => absolute(base, word));
  const [fromRepo, toRepo] = [world.repoPath?.(from), world.repoPath?.(to)];
  if (typeof fromRepo !== 'string' || typeof toRepo !== 'string') return false;
  if (world.top?.(from) !== world.top?.(to)) return false;
  if (!isTestFile(fromRepo) || !isTestFile(toRepo) || /(?:^|\/)node_modules\//.test(toRepo)) return false;
  const group = groupOf(fromRepo);
  if (!group || group !== groupOf(toRepo) || !endingOf(fromRepo) || endingOf(fromRepo) !== endingOf(toRepo)) return false;
  const branch = world.branch?.(from);
  if (typeof branch !== 'string' || branch === '' || branch === 'HEAD' || /^fix-/i.test(branch)) return false;
  if (world.isFile?.(from) !== true || world.tracked?.(from) !== true) return false;
  return world.exists(to) === false && world.tracked?.(to) === false && world.ignored?.(to) === false;
}

/** Whether one segment writes to a test file. */
function writesTest(segment, world, context) {
  const w = words(segment);
  const verb = w.findIndex((x) => /^(?:sed|perl|tee|git|rm|mv|cp)(?:\.exe)?$/i.test(x.split('/').pop() ?? ''));
  const command = verb >= 0 ? w[verb].split('/').pop().replace(/\.exe$/i, '').toLowerCase() : '';
  const tests = w.some(isTestWord);
  // A redirect into a test file: `> file`, `>> file`, `>file` (not `2>&1`, not `/dev/null`).
  for (let i = 0; i < w.length; i++) {
    if (w.quoted.has(i)) continue; // `grep '>' a.test.ts` reads, it does not redirect.
    const m = /^(?:\d*|&)(>>?\|?)(.*)$/.exec(w[i]);
    if (!m || /^&\d*$/.test(m[2])) continue;
    const target = m[2] !== '' ? m[2] : w[i + 1];
    if (target && isTestWord(target)) return true;
  }
  if (!tests) return false;
  const flags = w.filter((x) => x.startsWith('-'));
  if (command === 'tee') return true;
  if (command === 'sed') return flags.some((f) => /^-[a-zA-Z]*i/.test(f) || f.startsWith('--in-place'));
  if (command === 'perl') return flags.some((f) => /^-[a-zA-Z]*i/.test(f));
  const rest = w.slice(verb + 1);
  const removesOnlyDead = (list) => list.filter(isTestWord).every((word) => isDeadWord(word, world));
  if (command === 'rm') {
    const free = !context.cd && rest.every((x) => (x.startsWith('-') ? /^(?:-[fv]+|--)$/.test(x) : isPlainWord(x)));
    return !rest.filter(isTestWord).every((word) => isDeadWord(word, world) || (free && isUnheldWord(word, world)));
  }
  if (command === 'mv') return true;
  if (command === 'cp') {
    const paths = rest.filter((x) => !x.startsWith('-'));
    return paths.length > 0 && isTestWord(paths[paths.length - 1]);
  }
  if (command === 'git') {
    let at = verb + 1;
    // git's own options before the subcommand: `-C <dir>`, `-c k=v`, `--git-dir <dir>`, `--work-tree=<dir>`, `--no-pager`.
    while (at < w.length && w[at].startsWith('-')) {
      if (/^(?:-C|-c|--git-dir|--work-tree|--namespace)$/.test(w[at])) at += 2;
      else at += 1;
    }
    const sub = w[at];
    if (sub === 'mv') return context.cd || !isSafeMove(w.slice(verb + 1, at), w.slice(at + 1), world);
    if (sub === 'checkout' || sub === 'restore') return true;
    if (sub === 'rm') return !removesOnlyDead(w.slice(at + 1));
    return false;
  }
  return false;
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
export function realWorld(cwd = process.cwd(), git = runGit) {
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
    repoPath,
    branch: (path) => {
      try {
        return git(['rev-parse', '--abbrev-ref', 'HEAD'], topOf(path, git)).trim();
      } catch {
        return undefined;
      }
    },
    tracked: (path) => ask(path, ['ls-files', '-z'], (out) => out !== ''),
    committed: (path) => ask(path, ['log', '--all', '-1', '--format=%H'], (out) => out.trim() !== ''),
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

/** Whether a segment changes folder (`cd`, `pushd`, `popd`), so later paths are not read from the hook's folder. */
const changesFolder = (segment) => /^\s*\(?\s*(?:cd|pushd|popd)(?:\s|$)/.test(segment);

/** The block message, or null to let the call through. */
export function decide(input, world = realWorld(typeof input?.cwd === 'string' ? input.cwd : process.cwd())) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return null;
  const parts = segments(command);
  const context = { cd: parts.some(changesFolder) };
  return parts.some((segment) => writesTest(segment, world, context)) ? MESSAGE : null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  let input = {};
  try {
    // Read stdin as a stream: a plain synchronous read can fail on Windows pipes.
    let text = '';
    for await (const chunk of process.stdin) text += chunk;
    const BOM = String.fromCharCode(0xfeff);
    input = JSON.parse(text.replace(BOM, '').trim() || '{}');
  } catch {
    process.exit(0); // Not a tool call we understand: let it through.
  }
  const message = decide(input);
  if (message) {
    console.error(message);
    process.exit(2);
  }
  process.exit(0);
}
