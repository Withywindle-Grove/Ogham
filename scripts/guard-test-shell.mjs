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
// it is not a lock.
// Retro of the Notices loop, finding 5 (a builder's script reordered a test and dropped a `waitFor`): it also blocks a
// script run by an interpreter (`node`, `python`, `perl`, `ruby`, `bun`, `deno`, `tsx`) when its code writes files and
// names a test file or a test folder. The code is the text of `-e`, `-c`, `-p` or a here-document (the whole command),
// or the script file's text, read when the hook runs; the command's own words count as names too. A script file the
// repository tracks, or one under node_modules, goes through: it is a reviewed tool (`node scripts/…`).
// Except (Scene loop retro, finding 5): `git rm` of test files that each test only code already deleted goes through
// (`isDeadTestFile`, scripts/guard-tests.mjs: every test names what a gone module exported), so dead code and its
// tests leave in one commit.
// And (log words rest retro, finding 3): two safe shapes go through, so a cloud thread can move a test beside its module
// and clear away a throwaway test file it made itself. Each goes through only as the whole command, on one line, with
// nothing before the verb (review of PR 1572: a chain, a backslash, a `cd`, a word before the verb or a link each let a
// live test through):
//   - `git mv <a> <b>`: both names test files of the same kind (same folder group, same `.test.`/`.spec.` ending, letter
//     for letter, so the runner still finds it), the source's name not named by a runner's config (Chromium runs one spec
//     by name), the target neither on disk, nor tracked in any case, nor ignored by git, and the branch not a fix branch.
//     On a fix branch the move stays blocked: `guard-tests.mjs` would read the moved file as in no commit yet (gd-1) and
//     let any edit through, and `guard-fix-commit.mjs` would read its tests as new plain ones. Later edits still go
//     through Edit or Write.
//   - `rm [-f] <file> …`: each test file named is a file on disk (not a link), untracked now, and in no commit of any
//     ref git holds here (`git log --all`, any case), while no test file HEAD holds is gone from disk (staged or not).
//     Its text must not be a test's that a commit holds and the last commit does not (#1580: a moved test whose old
//     name's deletion was committed), and a held test renamed to a name no runner reads counts as deleted (#1611).
// Each path is only letters, digits, `.`, `_`, `-` and `/`, does not start with `-`, has no part but `.` that starts
// with a dot (no `..`, no dot name or folder), and resolves to itself (no linked folder on the way: `canonicalPath`).
// When git gives no answer, the command is blocked.
// Ways round it that it also reads (#1580): `(rm …)` and `$(rm …)`, a command continued over lines, `C:src/…`, a `>`
// joined to the word before it, a path read from the folder of `git -C <dir>` or of a `cd` in the command, a trailing
// slash, `/./` and `//`, and a folder that holds test files git tracks, for `rm -r`, `mv`, `git rm` and `git mv`, and
// for a plain `rm` with a wildcard (`*` read as git reads it, across folders: `rm *.ts` at the top is blocked). The words
// a brace stands for (`{a,b}`) are not read. A whole repository in the temporary folder may go when nothing runs in it. A
// `git mv <folder> <new folder>` goes through as one safe move does, when each test file in it could move alone.
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { posix, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeadTestFile, isTestFile } from './guard-tests.mjs';
import { endingOf, groupOf, realWorld } from './guard-test-shell-world.mjs';

export const MESSAGE =
  'Blocked: this command writes to a test file. Test files are changed only with the Edit or Write tool, so the test ' +
  'guard sees the change (CLAUDE.md, hard rules of every brief; retro of device copy two, finding 2). Use Edit or Write; ' +
  'to put a test file back as the last commit holds it, Edit it back. Two shapes go through, each alone as the whole ' +
  'command on one line, plain paths only: `git mv <test file> <new test file>` (same folder group and ending, not on a ' +
  'fix branch) and `rm [-f] <file> …` of a test file you made that no branch holds, while no test file the last commit ' +
  'holds is deleted (commit that deletion first). A folder that holds test files counts as one. To change a test any other way, ' +
  'stop and report to the driver.';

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

/** A word as a path: no redirect sign, quote or bracket round it, forward slashes, no drive letter. */
const pathOf = (word) => word.replace(/^[<>'"({]+|['")};`]+$/g, '').replace(/\\/g, '/').replace(/^[A-Za-z]:/, '');

/** Whether a word names a test file, or the folder of the layout and database tests. */
function isTestWord(word) {
  const raw = word.replace(/^[<>]+/, '').replace(/\\/g, '/').replace(/^\.\//, '');
  // As written, and with a drive letter, a trailing slash and `.`, `..` and empty parts read out (#1580).
  return [raw, posix.normalize(pathOf(word) || '.')].some((path) => {
    const bare = path.replace(/\/+$/, '');
    return isTestFile(path) || isTestFile(bare) || isTestFile(`${bare}/x`);
  });
}

/**
 * Whether a word names a test file read from one of `bases`, the folders the command may run in (#1580). A word that is
 * no `.test.` or `.spec.` name must be on disk: in tests/layout, `main` in `git checkout main` is a branch.
 */
function isTestFrom(word, bases, world) {
  if (isTestWord(word)) return true;
  if (word.startsWith('-') || pathOf(word) === '') return false;
  return bases.some((base) => {
    const full = resolve(base, pathOf(word));
    return isTestWord(full) && (/\.(?:test|spec)\./i.test(full) || world.exists(full));
  });
}

/** The test files git tracks under the folder a word names (a trailing `/*` read as the folder), from the top. */
function testsUnder(word, bases, world) {
  const path = pathOf(word).replace(/(?:^|\/)\*+$/, '') || '.';
  return [...new Set(bases.flatMap((base) => world.filesUnder?.(resolve(base, path), bases) ?? []))].filter(isTestFile);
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

/**
 * A path of the one-line shape: letters, digits, `.`, `_`, `-` and `/` only, no leading `-`, and no part but `.` that
 * starts with a dot (second review of PR 1572, nit 3: TypeScript skips dot names).
 */
const isShapePath = (word) => /^(?!-)[A-Za-z0-9._/-]+$/.test(word) && word.split('/').every((part) => part === '.' || !part.startsWith('.'));

/**
 * The one-line shape the two safe cases need (review of PR 1572, findings 1-5), or null: the whole command is
 * `git mv <a> <b>` or `rm [-f] <file> …`, words split by spaces, each path a shape path that resolves to itself from
 * the real folder (no linked folder on the way). Anything else (a chain, a new line, a backslash, a `cd`, a word before
 * the verb, a redirect, another option) is null, and the guard blocks as it did before.
 */
function shapeOf(command, world) {
  const line = command.replace(/^ +| +$/g, '');
  if (!/^[ A-Za-z0-9._/-]+$/.test(line)) return null;
  const w = line.split(/ +/);
  let shape = null;
  if (w.length === 4 && w[0] === 'git' && w[1] === 'mv') shape = { verb: 'mv', paths: w.slice(2) };
  else if (w[0] === 'rm') shape = { verb: 'rm', paths: w.slice(w[1] === '-f' ? 2 : 1) };
  if (!shape || shape.paths.length === 0 || !shape.paths.every(isShapePath)) return null;
  const cwd = world.cwd ?? process.cwd();
  const real = world.canonical?.(cwd);
  if (typeof real !== 'string') return null;
  return shape.paths.every((path) => world.canonical(absolute(cwd, path)) === resolve(real, path)) ? shape : null;
}

/** The absolute path of a word, read from `base`. */
const absolute = (base, word) => resolve(base, word);

/**
 * Whether `rm` may take this test file (log words rest retro, finding 3): a path of the one-line shape naming a file on
 * disk that git does not track now and that no commit of any ref holds, while no test file HEAD holds is gone from
 * disk, staged or not (second and third reviews of PR 1572, finding 1: a `git mv` whose staging was dropped, wholly or
 * for the new name only, leaves the new name untracked), and its text is not that of a committed test the last commit
 * no longer holds (#1580: the same move with the old name's deletion committed). Any question git can't answer blocks.
 */
function isUnheldWord(word, world) {
  const path = absolute(world.cwd ?? process.cwd(), word);
  if (!isTestFile(path)) return false;
  const missing = world.missing?.(path);
  if (!Array.isArray(missing) || missing.some((file) => isTestFile(file))) return false;
  if (world.isFile?.(path) !== true || world.tracked?.(path) !== false || world.committed?.(path) !== false) return false;
  return world.lastCopy?.(path) === false;
}

/**
 * Whether `git mv <from> <to>`, already of the one-line shape, is a safe move of one test file (log words rest retro,
 * finding 3): both test files of the same group and ending; the source's name not named by a runner's config; the
 * target not on disk, not tracked in any case, not ignored, not under node_modules; the source a file git tracks; the
 * same repository; the branch not a fix branch. Any question git can't answer blocks.
 */
function isSafeMove([fromWord, toWord], world) {
  const base = world.cwd ?? process.cwd();
  const [from, to] = [absolute(base, fromWord), absolute(base, toWord)];
  const [fromRepo, toRepo] = [world.repoPath?.(from), world.repoPath?.(to)];
  if (typeof fromRepo !== 'string' || typeof toRepo !== 'string') return false;
  if (world.top?.(from) !== world.top?.(to)) return false;
  if (!isTestFile(fromRepo) || !isTestFile(toRepo) || /(?:^|\/)node_modules\//.test(toRepo)) return false;
  const group = groupOf(fromRepo);
  if (!group || group !== groupOf(toRepo) || !endingOf(fromRepo) || endingOf(fromRepo) !== endingOf(toRepo)) return false;
  // Review of PR 1572, nit 6: Chromium runs `saveBonusTile.spec.ts` by name; a renamed one would run nowhere.
  const name = fromRepo.split('/').pop().slice(0, -endingOf(fromRepo).length);
  const configs = world.runnerConfigs?.(from);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (typeof configs !== 'string' || new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`).test(configs)) return false;
  const branch = world.branch?.(from);
  if (typeof branch !== 'string' || branch === '' || branch === 'HEAD' || /^fix-/i.test(branch)) return false;
  if (world.isFile?.(from) !== true || world.tracked?.(from) !== true) return false;
  return world.exists(to) === false && world.tracked?.(to) === false && world.ignored?.(to) === false;
}

/** Whether `git mv <from> <to>` moves a folder whose every test file could move alone (isSafeMove) to a new folder. */
function isSafeFolderMove([from, to], tests, world) {
  const base = world.cwd ?? process.cwd();
  const [fromFull, toFull] = [absolute(base, from), absolute(base, to)];
  const top = world.top?.(fromFull);
  if (typeof top !== 'string' || world.exists(toFull) !== false) return false;
  return tests.every((file) => {
    const full = resolve(top, file);
    return isSafeMove([full, resolve(toFull, relative(fromFull, full))], world);
  });
}

/** The targets of the redirects in a segment's words: `> file`, `>file`, `x>file`, `x> file`, `>| file`, `&> file`. */
function redirectTargets(w) {
  const targets = [];
  for (let i = 0; i < w.length; i++) {
    // `grep '>' a.test.ts` reads, it does not redirect; `a -> b` and `a => b` are arrows in a text.
    if (w.quoted.has(i) || /^[-=]>$/.test(w[i])) continue;
    const pieces = w[i].replace(/"[^"]*"|'[^']*'/g, (quote) => quote.replace(/>/g, ' ')).split('>');
    for (const [at, piece] of pieces.entries()) {
      if (at === 0) continue;
      const target = piece.replace(/^[|&]/, '');
      if (target !== '') targets.push(target);
      else if (at === pieces.length - 1 && w[i + 1]) targets.push(w[i + 1]);
    }
  }
  return targets;
}

const VERB = /^(?:sed|perl|tee|git|rm|mv|cp)$/;
const programOf = (word) => (word.split('/').pop() ?? '').replace(/\.exe$/i, '').toLowerCase();
/** The program a word starts after a bracket or `&`: `(rm`, `$(git`, `x=$(rm`; '' when it has none. */
const openedProgram = (word) => (/[({&]/.test(word) ? programOf(word.replace(/^.*[({&]/, '')) : '');

/** Whether the word at `verb` starts the command: only variables, wrappers, options and shell words come before it. */
const startsCommand = (w, verb) =>
  w.slice(0, verb).every((x) => /^(?:\w+=.*|-.*|[{(!]|sudo|env|command|builtin|exec|nohup|time|xargs|then|do|else)$/.test(x));

/** Whether one segment writes to a test file. */
function writesTest(segment, world, context) {
  const w = words(segment);
  if (redirectTargets(w).some((target) => isTestFrom(target, context.bases, world))) return true;
  // The first program named, and each one a bracket opens (#1580); any of them writing blocks.
  const first = w.findIndex((x) => VERB.test(programOf(x)));
  // `grep -r rm src/app` only reads: past the command's start, a word is judged by its own path alone, as before #1580.
  const place = startsCommand(w, first) ? context : { ...context, bases: [] };
  if (first >= 0 && verbWrites(programOf(w[first]), w, first, world, place)) return true;
  return w.some((x, at) => !w.quoted.has(at) && VERB.test(openedProgram(x)) && verbWrites(openedProgram(x), w, at, world, context));
}

/** Whether the program `command`, the word at `verb`, writes to a test file. */
function verbWrites(command, w, verb, world, context) {
  let at = verb + 1;
  let bases = context.bases;
  if (command === 'git') {
    // git's own options before the subcommand: `-C <dir>`, `-c k=v`, `--git-dir <dir>`, `--work-tree=<dir>`, `--no-pager`.
    while (at < w.length && w[at].startsWith('-')) {
      if (w[at] === '-C' && w[at + 1]) bases = bases.map((base) => resolve(base, pathOf(w[at + 1])));
      if (/^(?:-C|-c|--git-dir|--work-tree|--namespace)$/.test(w[at])) at += 2;
      else at += 1;
    }
  }
  const isTest = (word) => isTestFrom(word, bases, world);
  const tests = w.some(isTest);
  const flags = w.filter((x) => x.startsWith('-'));
  if (command === 'tee') return tests;
  if (command === 'sed') return tests && flags.some((f) => /^-[a-zA-Z]*i/.test(f) || f.startsWith('--in-place'));
  if (command === 'perl') return tests && flags.some((f) => /^-[a-zA-Z]*i/.test(f));
  const sub = command === 'git' ? w[at] : command;
  const rest = w.slice(command === 'git' ? at + 1 : at);
  const paths = rest.filter((x) => !x.startsWith('-'));
  if (sub === 'cp') return command === 'cp' && paths.length > 0 && isTest(paths[paths.length - 1]);
  if (sub === 'rm') {
    const free = command === 'rm' && context.shape?.verb === 'rm';
    if (!rest.filter(isTest).every((word) => isDeadWord(word, world) || (free && isUnheldWord(word, world)))) return true;
    // A folder's test files (#1580): plain `rm` takes a folder only with -r, or its files by a wildcard.
    const deep = flags.some((f) => /^-[a-z]*r/i.test(f) || f === '--recursive') || paths.some((word) => /[*?[]/.test(word));
    if (command === 'rm' && !deep) return false;
    return paths.filter((word) => !isTest(word)).some((word) =>
      testsUnder(word, bases, world).some((file) => !isDeadWord(resolve(world.top?.(resolve(bases[0], pathOf(word))) ?? bases[0], file), world)));
  }
  if (sub === 'mv') {
    // The last path is where they go: a folder with tests in it may take a new file.
    const held = paths.slice(0, -1).flatMap((word) => (isTestWord(word) ? [] : testsUnder(word, bases, world)));
    const free = command === 'git' && context.shape?.verb === 'mv';
    // Both answers hold (review of PR 1704, finding 1): a folder moved to a test file's name is no safe folder move.
    if (held.length > 0 && !(free && isSafeFolderMove(context.shape.paths, held, world))) return true;
    return tests && !(free && isSafeMove(context.shape.paths, world));
  }
  return command === 'git' && tests && (sub === 'checkout' || sub === 'restore');
}

/** A program that runs a script: `node`, `python3`, `py`, `perl`, `ruby`, `bun`, `deno`, `tsx`, `ts-node`. */
const INTERPRETER = /^(?:node|nodejs|python[\d.]*|py|perl|ruby|bun|deno|tsx|ts-node)(?:\.exe)?$/i;

/** A flag whose next word is code: `node -e`, `node -p`, `node --eval`, `python -c`, `perl -e`, `perl -pe`. */
const INLINE = /^(?:-[a-zA-Z]*[ecpE]|--eval|--print)$/;

/** Code that writes, moves or deletes a file. */
const WRITES =
  /\b(?:writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream|renameSync|unlinkSync|rmSync|copyFileSync|cpSync|truncateSync|write_text|write_bytes|shutil|os\.remove|os\.replace|os\.rename|os\.unlink)\b|\.(?:rename|unlink|rm|copyFile|cp|truncate)\(|\bopen\([^)]*,\s*['"][wax]|\.write\(/;

/** Whether a text names a test file, or a folder of tests, in any of its words. */
function namesTest(text) {
  if (/(?:^|[\s'"`/(])tests[/\\]/.test(text)) return true;
  return [...text.matchAll(/[\w@.*/\\-]+/g)].some((m) => isTestWord(m[0]));
}

/** Whether a segment runs a script whose code writes files and names a test file. */
function runsTestWriter(segment, command, world) {
  const w = words(segment);
  const verb = w.findIndex((x) => INTERPRETER.test(x.replace(/\\/g, '/').split('/').pop() ?? ''));
  if (verb < 0) return false;
  const rest = w.slice(verb + 1);
  // Two checks, both run (review of PR 1404, finding 1 and its delta review): an inline flag anywhere judges the whole
  // command, and a script file is read whether or not an inline-looking flag came first (`python -E` is python's
  // "ignore environment"; `edit.py -c x` is the script's own argument; `python -X utf8 -c …` has a value before `-c`).
  // Python's inline flag is `-c` only.
  const python = /^py(?:thon[\d.]*)?(?:\.exe)?$/i.test(w[verb].replace(/\\/g, '/').split('/').pop() ?? '');
  const inline = rest.some((x) => (python ? /^-[a-zA-Z]*c$/.test(x) : INLINE.test(x)));
  // Code in the command itself: `-e`/`-c`, a here-document, or code read from stdin (`python3 -`).
  if ((inline || segment.includes('<<') || rest.includes('-')) && WRITES.test(command) && namesTest(command)) return true;
  // The script: the first word with no dash that is a file on disk (an option's value is skipped, as it is no file).
  const base = world.cwd ?? process.cwd();
  const at = rest.findIndex((x) => !x.startsWith('-') && world.exists(resolve(base, x)));
  if (at < 0 || rest.slice(0, at).includes('-m')) return false; // `python -m pytest`: a module, not a script file.
  const file = rest[at];
  if (/(?:^|[/\\])node_modules[/\\]/.test(file)) return false;
  const full = resolve(world.cwd ?? process.cwd(), file);
  if (!world.exists(full) || (world.tracked ?? (() => false))(full)) return false;
  let text = '';
  try {
    text = world.read(full);
  } catch {
    return false;
  }
  return WRITES.test(text) && namesTest(`${text}\n${rest.join(' ')}`);
}

/** The block message, or null to let the call through. */
export function decide(input, world = realWorld(typeof input?.cwd === 'string' ? input.cwd : process.cwd())) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return null;
  // The lines as they stand, and with each continued line joined (#1580: `rm \`, then the path on the next line).
  const joined = command.replace(/[\\`]\r?\n/g, ' ');
  const parts = [...new Set([...segments(command), ...segments(joined)])];
  const context = { shape: shapeOf(command, world), bases: [world.cwd ?? process.cwd()] };
  for (const segment of parts) {
    // A `cd` in the command: a later path may be read from there (#1580).
    const w = words(segment);
    const at = w.findIndex((x) => /^(?:cd|chdir|pushd|sl|set-location)$/i.test(x.replace(/^[({]+/, '')));
    const folder = at < 0 ? undefined : w.slice(at + 1).find((x) => !x.startsWith('-'));
    if (folder) context.bases.push(resolve(context.bases[context.bases.length - 1], pathOf(folder)));
  }
  if (parts.some((segment) => writesTest(segment, world, context))) return MESSAGE;
  // `world.tracked` is undefined outside a repository: the script is read then (retro of the Notices loop, finding 5).
  return parts.some((segment) => runsTestWriter(segment, command, world)) ? MESSAGE : null;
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
