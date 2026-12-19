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
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isDeadTestFile, isTestFile } from './guard-tests.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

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

/** Whether one segment writes to a test file. */
function writesTest(segment, world) {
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
  if (command === 'rm') return !removesOnlyDead(rest);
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
    if (sub === 'checkout' || sub === 'restore' || sub === 'mv') return true;
    if (sub === 'rm') return !removesOnlyDead(w.slice(at + 1));
    return false;
  }
  return false;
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
  // Code in the command itself: `-e`/`-c`, a here-document, or code read from stdin (`python3 -`).
  if (rest.some((x) => INLINE.test(x)) || segment.includes('<<') || rest[0] === '-') return WRITES.test(command) && namesTest(command);
  if (rest.includes('-m')) return false; // `python -m pytest`: a module, not a script file.
  const file = rest.find((x) => !x.startsWith('-'));
  if (!file || /(?:^|[/\\])node_modules[/\\]/.test(file)) return false;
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

/** Whether git tracks a file (a script the repository holds was reviewed). */
function trackedByGit(path) {
  try {
    execFileSync('git', ['ls-files', '--error-unmatch', path], { cwd: dirname(path), env: withoutGitVariables(process.env), stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** The block message, or null to let the call through. */
export function decide(input, world = { exists: existsSync, read: (path) => readFileSync(path, 'utf8'), tracked: trackedByGit }) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return null;
  const here = { ...world, cwd: world.cwd ?? (typeof input?.cwd === 'string' ? input.cwd : undefined) };
  const parts = segments(command);
  if (parts.some((segment) => writesTest(segment, here))) return MESSAGE;
  return parts.some((segment) => runsTestWriter(segment, command, here)) ? MESSAGE : null;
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
