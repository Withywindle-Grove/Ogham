// Which tooling commits `main` has that this branch lacks (retro of setting in play, finding 2b). The loop's
// integration branch was cut from `main` 8 minutes before the kindred retro fixes merged, and "merge main in only on
// a conflict" kept them out for the whole build: no ticket merge ran the merge hook, and a builder repeated a fault
// the new builder line forbids. A change to the hooks, the agents' files, the scripts or the CI workflows reaches a
// loop only when `main` is merged into its branch, so the driver runs this before each ticket thread, and a builder
// runs it first.
//
// The list has two parts (Magic 9b retro, finding 3: three mid-build merges of `main` each cost the next ticket merge
// its known-tree skip, about 1 hour a ticket, and stopped two builders for the answer "commit on this base"):
// - "stop": a commit that touches `.githooks/`, `package.json`, `.claude/settings.json`, or a script that `npm run
//   check`, `npm run check:quick`, a git hook or a Claude Code hook runs. Those change what a commit or a merge is
//   checked against, or what a session's guards let through (review of PR 1480, Important 1), so the branch needs them.
// - "note": every other tooling commit (an agent's file, a workflow, a script no check runs). The builder writes them
//   under a `[note]` and carries on; the driver merges `main` in at the next planned point.
// The check scripts are found, not listed by hand: from the `check` and `check:quick` scripts of package.json and
// from each git hook and each Claude Code hook command (`.claude/settings.json`, `hooks`), following `npm run <name>`,
// `npm test`, `scripts/<file>` paths, relative imports and a quoted `<file>.mjs` that is in `scripts/`, in the tree
// of HEAD and of <ref> both (so a script that <ref>'s check began to run counts). Inside a script, only an `npm run`
// in a '…' or "…" string counts (a command); one in a message's backticks does not (review of PR 1480, nit 3).
//
// Usage: npm run tooling:behind [-- <ref>]   (ref: default origin/main, fetched first)
// Exits 1 when it lists a "stop" commit (and prints the "note" commits after them); with only "note" commits, it
// prints them and exits 0; with none, one line and exit 0. When it could not tell (the fetch failed, or the ref is
// not there), one line and exit 2: an old copy of origin/main would say "nothing missing" wrongly. A builder that sees
// a "stop" list or exit 2 stops and reports it: merging `main` into an integration branch is the driver's
// (.claude/agents/driver.md, Merging `main` into a spec's branch).
import { execFileSync } from 'node:child_process';
import { posix } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The paths whose changes steer how a loop is built and checked. */
export const TOOLING = ['.claude/', '.githooks/', '.github/', 'scripts/', 'package.json'];

/** The package.json scripts whose runs, with the hooks, make "the checks". */
export const CHECK_ROOTS = ['check', 'check:quick'];

/**
 * The variables that point git at a repository, as `.githooks/pre-commit` unsets them: inside a hook they would aim
 * this command at the hook's repository. The rest (a certificate, a proxy, credentials) stay, so the fetch works.
 */
export const REPOSITORY_VARIABLES = ['GIT_DIR', 'GIT_INDEX_FILE', 'GIT_WORK_TREE', 'GIT_PREFIX', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_ALTERNATE_OBJECT_DIRECTORIES'];

const NPM_RUN = /\bnpm\s+(?:run(?:-script)?\s+([\w:.-]+)|(test)\b)/g;
const NPM_RUN_IN_STRING = /['"]npm\s+(?:run(?:-script)?\s+([\w:.-]+)|(test)\b)/g;
const QUOTED_FILE = /['"]([\w-]+\.(?:mjs|cjs|js|sh|py))['"]/g;
const PROJECT_DIR = /"?\$\{?CLAUDE_PROJECT_DIR\}?"?\//g;
const SCRIPT_PATH = /(?<![\w./-])(?:\.\/)?scripts\/[\w./-]*[\w-]\.(?:mjs|cjs|js|ts|sh|py)\b/g;
const COMMENT_LINE = /^\s*(?:\/\/|\/\*|\*|#)/;
const RELATIVE_IMPORT =/(?:\bfrom|\bimport)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;

function git(args, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !REPOSITORY_VARIABLES.includes(name)));
  return execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * The repo-relative paths of the scripts the checks run. `read(path)` gives a file's text or null; `hooks` are the
 * git hook files' paths. Follows `npm run` names through package.json, `scripts/` paths, and a script's relative
 * imports and quoted file names; the Claude Code hook commands are read from `.claude/settings.json`.
 */
export function checkScripts(read, hooks) {
  let names = {};
  try {
    names = JSON.parse(read('package.json') ?? '{}').scripts ?? {};
  } catch {
    names = {};
  }
  const found = new Set();
  const seenNames = new Set();
  const queue = [];
  const scan = (raw, from) => {
    // A comment that names a script does not run it: comment lines are left out, as `//`, ` *`, `/*` or `#` starts them.
    const text = raw.split('\n').filter((line) => !COMMENT_LINE.test(line)).join('\n').replace(PROJECT_DIR, '');
    for (const match of text.matchAll(from === undefined ? NPM_RUN : NPM_RUN_IN_STRING)) queue.push({ name: match[1] ?? match[2] });
    for (const match of text.matchAll(SCRIPT_PATH)) queue.push({ path: posix.normalize(match[0]) });
    if (from === undefined) return;
    for (const match of text.matchAll(QUOTED_FILE)) queue.push({ path: `scripts/${match[1]}` });
    for (const match of text.matchAll(RELATIVE_IMPORT)) {
      const path = posix.normalize(posix.join(posix.dirname(from), match[1]));
      if (path.startsWith('scripts/')) queue.push({ path });
    }
  };
  for (const name of CHECK_ROOTS) queue.push({ name });
  for (const hook of hooks) scan(read(hook) ?? '', undefined);
  for (const command of sessionHookCommands(read('.claude/settings.json'))) scan(command, undefined);
  while (queue.length > 0) {
    const next = queue.shift();
    if (next.name !== undefined) {
      if (seenNames.has(next.name) || typeof names[next.name] !== 'string') continue;
      seenNames.add(next.name);
      scan(names[next.name], undefined);
    } else if (!found.has(next.path)) {
      const text = read(next.path);
      if (text === null) continue;
      found.add(next.path);
      scan(text, next.path);
    }
  }
  return found;
}

/** The `command` of each Claude Code hook in a `.claude/settings.json` text (none when it is missing or unreadable). */
export function sessionHookCommands(text) {
  let settings;
  try {
    settings = JSON.parse(text ?? '{}');
  } catch {
    return [];
  }
  const commands = [];
  for (const entries of Object.values(settings?.hooks ?? {})) {
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) for (const hook of entry?.hooks ?? []) if (typeof hook?.command === 'string') commands.push(hook.command);
  }
  return commands;
}

/** The check scripts as `rev`'s tree has them. */
function checkScriptsAt(rev, cwd) {
  const read = (path) => {
    try {
      return git(['show', `${rev}:${path}`], cwd);
    } catch {
      return null;
    }
  };
  const hooks = git(['ls-tree', '--name-only', rev, '.githooks/'], cwd).split('\n').filter((line) => line.length > 0);
  return checkScripts(read, hooks);
}

/**
 * The commits of `ref` that touch TOOLING and HEAD lacks, newest first, in two lists: `stop` ("<short sha> <subject>
 * [<the first file that makes it a stop>]") and `note` ("<short sha> <subject>").
 */
export function toolingBehind(ref, cwd = process.cwd()) {
  const out = git(['log', '--no-merges', '--format=%x00%h %s', '--name-only', `HEAD..${ref}`, '--', ...TOOLING], cwd);
  const scripts = new Set([...checkScriptsAt('HEAD', cwd), ...checkScriptsAt(ref, cwd)]);
  const isStop = (file) => file === 'package.json' || file === '.claude/settings.json' || file.startsWith('.githooks/') || scripts.has(file);
  const stop = [];
  const note = [];
  for (const chunk of out.split('\0').slice(1)) {
    const [head, ...files] = chunk.split('\n').filter((line) => line.length > 0);
    const reason = files.find(isStop);
    if (reason === undefined) note.push(head);
    else stop.push(`${head} [${reason}]`);
  }
  return { stop, note };
}

/** Runs the command; returns the exit code. */
export function run(argv, { cwd = process.cwd(), log = console.log } = {}) {
  const ref = argv[0] ?? 'origin/main';
  if (argv[0] === undefined) {
    try {
      git(['fetch', '-q', 'origin', 'main'], cwd);
    } catch {
      log('tooling:behind: not checked. Could not fetch origin main, and the copy here may be old.');
      return 2;
    }
  }
  let behind;
  try {
    behind = toolingBehind(ref, cwd);
  } catch {
    log(`tooling:behind: not checked. Git could not compare this branch with ${ref}.`);
    return 2;
  }
  const { stop, note } = behind;
  if (stop.length === 0 && note.length === 0) {
    log(`This branch holds every change ${ref} made to ${TOOLING.join(', ')}.`);
    return 0;
  }
  if (stop.length === 0) {
    log(`${ref} has ${note.length} tooling change(s) this branch lacks, none to a hook, package.json, .claude/settings.json or a script the checks or hooks run. Carry on: a builder lists them under a [note], and the driver merges ${ref} in at the next planned point:`);
    for (const line of note) log(`  ${line}`);
    return 0;
  }
  log(`${ref} has ${stop.length} change(s) to a hook, package.json, .claude/settings.json or a script the checks or hooks run that this branch lacks. Merge ${ref} in before the next ticket (a builder stops and reports this):`);
  for (const line of stop) log(`  ${line}`);
  if (note.length > 0) {
    log(`And ${note.length} other tooling change(s), a [note] only:`);
    for (const line of note) log(`  ${line}`);
  }
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
