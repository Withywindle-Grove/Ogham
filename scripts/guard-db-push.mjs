// Claude Code hook (.claude/settings.json, PreToolUse on Bash and PowerShell): blocks a typed `supabase db push`, to any
// target, and `npm run db:push`, with one exception (Francis, 4 Dec 2026): in manual mode (Claude Code's `default`
// permission mode, where Francis approves each command at a prompt), `npm run db:push:main` typed on its own goes
// through when a full backup of the main project (`npm run db:backup`) started in the last 30 minutes is in `backups/`.
// It takes migration file names, `--include-all` and `--accept-overlap=<file>:<file>` only (dungeon turn retro, finding
// 4; Pack 10a's push 4, 16 Dec 2026). The bare `npm run db:push` is blocked in every mode (#1617): it skips the overlap
// check, the dry-run match and the report. scripts/db-push-main.mjs starts it from node, where this hook can't see it.
// `npm run db:push:test` and `npm run db:dry-run` start the CLI from node too, so they go through. It reads words, not text:
// a search or a commit message with "db push" inside quotes is one word, and is no push. It stops a mistake; it is not a lock.
// In a cloud thread it also blocks the database commands it knows, all but `npm run db:local` and `npm run test:db` (`cloudBlocks`),
// and a command whose program its words do not show, such as one read from a file (#2444, scripts/guard-hidden-program.mjs).
// Claude Code passes the tool call as JSON on stdin (its `permission_mode` and `cwd` included); exit code 2 blocks it and
// shows the message on stderr.
import { pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { inCloud } from './github-check.mjs';
import { hiddenProgram } from './guard-hidden-program.mjs';

/** The block message when the call carries no permission mode Claude Code names. */
export const MESSAGE =
  'Blocked: Claude pushes to the main database only in manual mode, where Francis approves the command, and this ' +
  'call does not say its mode. The test project: `npm run db:push:test`. A list of what main lacks: ' +
  '`npm run db:dry-run` (CLAUDE.md, Database changes).';

/** The block message in a mode other than manual. */
export const wrongMode = (mode) =>
  `Blocked: Claude pushes to the main database only in manual mode, where Francis approves the command; this session is ` +
  `in "${mode}" mode. Ask Francis to switch to manual mode (shift+tab) and try again (CLAUDE.md, Database changes).`;

/** The block message for a push in manual mode that is not `npm run db:push:main` with its files, on its own. */
export const NOT_ALONE =
  'Blocked: the push to main is typed on its own as `npm run db:push:main -- <migration file> ... [--include-all] [--accept-overlap=<file>:<later file> ...]` ' +
  'so Francis sees exactly what he approves: no raw `supabase db push`, no other push script (it skips the overlap ' +
  'check, the dry-run match and the report), no other arguments, nothing before or after it.';

/** The block message for a push in manual mode without a recent backup. */
export const NO_BACKUP =
  'Blocked: no full backup of the main project from the last 30 minutes in backups/. Run `npm run db:backup` first ' +
  '(docs/testing.md, Backups).';

/** How long a backup counts as fresh. */
const FRESH_MINUTES = 30;

/** A backup's file name, as db-backup.mjs writes it: main-<UTC yyyymmdd-hhmm>-<structure|data>.sql. */
const BACKUP_FILE = /^main-(\d{8}-\d{4})-(structure|data)\.sql$/;

/** The time a stamp (yyyymmdd-hhmm, UTC) names, or null when it is no real time. */
function stampTime(stamp) {
  const [y, mo, d, h, mi] = [stamp.slice(0, 4), stamp.slice(4, 6), stamp.slice(6, 8), stamp.slice(9, 11), stamp.slice(11, 13)].map(Number);
  const time = new Date(Date.UTC(y, mo - 1, d, h, mi));
  return time.getUTCMonth() === mo - 1 && time.getUTCDate() === d && time.getUTCHours() === h && time.getUTCMinutes() === mi ? time : null;
}

/**
 * The stamp of the newest full backup (both its structure and its data file) started at most 30 minutes before `now`,
 * from the file names in backups/, or null when there is none. A stamp more than a minute ahead of `now` doesn't count.
 */
export function freshBackup(fileNames, now) {
  const parts = new Map();
  for (const name of fileNames) {
    const match = BACKUP_FILE.exec(name);
    if (match) parts.set(match[1], (parts.get(match[1]) ?? new Set()).add(match[2]));
  }
  let newest = null;
  for (const [stamp, kinds] of parts) {
    const time = stampTime(stamp);
    if (!time || kinds.size < 2) continue;
    const age = now.getTime() - time.getTime();
    if (age > FRESH_MINUTES * 60_000 || age < -60_000) continue;
    if (newest === null || stamp > newest) newest = stamp;
  }
  return newest;
}

/** The folder npm runs the push from (the nearest one up from `cwd` with a package.json), then its backups/ folder's file names. */
function listBackups(cwd) {
  let folder = resolve(cwd || process.cwd());
  while (!existsSync(join(folder, 'package.json')) && dirname(folder) !== folder) folder = dirname(folder);
  try {
    return readdirSync(join(folder, 'backups'));
  } catch {
    return [];
  }
}

/** Programs that run a quoted text as a command. */
const SHELL = /^(?:bash|sh|zsh|powershell|pwsh|cmd|eval|iex|invoke-expression|start-process)$/;

/** The commands in a line, each as its words: split at ; & | brackets and new lines, quotes taken off, comments dropped. */
export function commands(text) {
  const found = [[]];
  let word = null;
  let quote = '';
  const endWord = () => {
    if (word !== null) found.at(-1).push(word);
    word = null;
  };
  const line = text.replace(/[\\`]\r?\n/g, ' ');
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && line[i + 1] === '"') word += line[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      word ??= '';
    } else if (c === '#' && word === null) {
      while (i + 1 < line.length && line[i + 1] !== '\n') i++;
    } else if (/[;&|(){}`\n]/.test(c)) {
      endWord();
      found.push([]);
    } else if (/\s/.test(c)) endWord();
    else word = (word ?? '') + c;
  }
  endWord();
  return found.filter((words) => words.length > 0);
}

/** A program's plain name: no folder, version or file ending. */
function program(word) {
  return word
    .replace(/^.*[\\/]/, '')
    .replace(/@.*$/, '')
    .replace(/\.(?:cmd|exe|ps1|bat|[cm]?js)$/i, '')
    .toLowerCase();
}

/** Words that run the command after them, such as `env` or `npx` (a stop on a mistake, not a full list). */
const WRAPPER = /^(?:env|time|nohup|command|exec|npx|sudo|nice|timeout)$/;

/** True when the command's program, after any `NAME=value` and wrappers (with their options), runs JavaScript. */
function runner(words) {
  let i = 0;
  while (i < words.length && (/^\w+=/.test(words[i]) || WRAPPER.test(program(words[i])) || words[i].startsWith('-') || /^\d+[smh]?$/.test(words[i]))) i++;
  return /^(?:node|bun|deno|tsx)$/.test(program(words[i] ?? ''));
}

/** True when the line would run a database push. */
export function pushes(text) {
  return commands(text).some((words) => {
    const names = words.map(program);
    const cli = names.indexOf('supabase');
    const db = cli < 0 ? -1 : words.indexOf('db', cli + 1);
    if (db > 0 && words.includes('push', db + 1)) return true;
    // The script itself, run by node (or bun, deno, tsx), is a push too, with a `NAME=value` or one of the wrappers
    // below in front (reviews of #1220). `node --check` is blocked too, a false block accepted. A command that only
    // reads, lints or searches the file is not a push. The script itself also refuses to run unless npm started it as
    // `db:push:main`, which this guard sees anywhere in a line, so a launcher not listed here can't push either.
    if (runner(words) && names.includes('db-push-main')) return true;
    if ((words.includes('db:push') || words.includes('db:push:main')) && names.some((name) => /^(?:npm|pnpm|yarn|node)$/.test(name))) return true;
    return names.some((name) => SHELL.test(name)) && words.some((word) => /\s/.test(word) && pushes(word));
  });
}

/** A migration file named to `db:push:main`, with or without its folder. */
export const MIGRATION_ARG = /^(?:supabase[\\/]migrations[\\/])?\d+_[\w-]+\.sql$/;

/**
 * An overlap pair the driver has read and accepts, named to `db:push:main`: `--accept-overlap=<pushed file>:<later file
 * on main>` (Pack 10a's push 4, 16 Dec 2026: its pairs were expected and read, and the script had no way to say so).
 */
export const ACCEPT_ARG = /^--accept-overlap=\d+_[\w-]+\.sql:\d+_[\w-]+\.sql$/;

/**
 * True when the line is `npm run db:push:main` alone with `--`, one migration file or more, `--include-all` and
 * `--accept-overlap=<file>:<file>` only.
 */
function scriptPushAlone(text) {
  const found = commands(text);
  if (found.length !== 1) return false;
  const [npm, run, script, ...rest] = found[0];
  if (!/^npm(?:\.cmd)?$/i.test(npm ?? '') || run !== 'run') return false;
  if (script !== 'db:push:main' || rest[0] !== '--') return false;
  const args = rest.slice(1);
  return args.some((a) => MIGRATION_ARG.test(a)) && args.every((a) => a === '--include-all' || MIGRATION_ARG.test(a) || ACCEPT_ARG.test(a));
}

/** The block message in a cloud thread (Francis, 23 Dec 2026). */
export const CLOUD =
  'Blocked: in a cloud thread the only database commands are `npm run db:local -- start|reset|stop|status --slot <n>` and ' +
  '`npm run test:db`, on a throwaway database on this machine. The TEST and MAIN databases, and every Supabase login, ' +
  "link and key, stay on Francis's PC (docs/testing.md, A database in a cloud thread). Stop and report to the driver.";

/** The block message in a cloud thread for a command whose program the guard can't read (#2444). */
export const HIDDEN =
  "Blocked: this command's program is not in its words: it comes from a file, from another command's output, or from a " +
  'variable this command does not set. The guard cannot tell whether it is a database command. Write the program by its ' +
  'name. In a cloud thread the only database commands are `npm run db:local -- start|reset|stop|status --slot <n>` and ' +
  '`npm run test:db` (docs/testing.md, A database in a cloud thread).';

/** The npm scripts that can reach a shared database, and their files. */
const SHARED_SCRIPT = /^(?:db:push(?::test|:main)?|db:backup|db:dry-run|db:types|seed:test|bench:setup|bench:run|perf:count|perf:feel)$/;
const SHARED_FILE = /^(?:db-push-test|db-push-main|db-backup|daily-backup|db-dry-run|seed-test-campaigns|bench-setup|bench-run|perf-run|perf-feel|sandbox-copy)$/;

/** What may stand before a command's own program: a setting, a wrapper, an option, a shell word, a shell script (`check-slot.sh`). */
const BEFORE = /^(?:\w+=.*|-.*|\d+[smh]?|xargs|do|then|else|if|while|until|!|.*\.sh)$/;

/** True when a command, as its words, is a database command this guard knows, other than `db:local` and `test:db`. */
function databaseCommand(words) {
  let at = 0;
  const runsScript = (i) => SHELL.test(program(words[i])) && /\.sh$/.test(words[i + 1] ?? '');
  while (at < words.length && (BEFORE.test(words[at]) || WRAPPER.test(program(words[at])) || runsScript(at))) at++;
  const head = program(words[at] ?? '');
  const rest = words.slice(at + 1);
  if (/^(?:supabase|psql|pg_dump|pg_dumpall|pg_restore)$/.test(head)) return true;
  if (/^(?:npm|pnpm|yarn|bun|bunx)$/.test(head) && rest.some((word) => SHARED_SCRIPT.test(word) || program(word) === 'supabase')) return true;
  if (/^(?:node|bun|deno|tsx)$/.test(head) && rest.some((word) => SHARED_FILE.test(program(word)) || (program(word) === 'supabase' && /[\\/]/.test(word)))) return true;
  return SHELL.test(head) && rest.some((word) => /\s/.test(word) && cloudBlocks(word));
}

/** True when the line runs a database command this guard knows, as its words are typed. */
export function cloudBlocks(text) {
  return commands(text).some(databaseCommand);
}

/** The block message for a command in a cloud thread, or null. */
function cloudMessage(text) {
  if (cloudBlocks(text)) return CLOUD;
  let verdict = 'hidden';
  try {
    verdict = hiddenProgram(text, databaseCommand);
  } catch {
    // A text nested too deep to read. A throw here would end the hook with code 1, which blocks nothing.
  }
  if (verdict === null) return null;
  return verdict === 'database' ? CLOUD : HIDDEN;
}

/**
 * The block message, or null to let the call through. `env` is for the tests: `listBackups(cwd)` gives the file names
 * in backups/, `now` the time, `cloud` whether this is a cloud thread.
 */
export function decide(input, env = {}) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string') return null;
  const inCloudThread = (env.cloud ?? inCloud()) ? cloudMessage(command) : null;
  if (inCloudThread) return inCloudThread;
  if (!pushes(command)) return null;
  const mode = input?.permission_mode;
  if (typeof mode !== 'string' || mode === '') return MESSAGE;
  if (mode !== 'default') return wrongMode(mode);
  if (!scriptPushAlone(command)) return NOT_ALONE;
  const files = (env.listBackups ?? listBackups)(input?.cwd);
  return freshBackup(files, env.now ?? new Date()) ? null : NO_BACKUP;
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
