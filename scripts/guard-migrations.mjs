// Claude Code hook (.claude/settings.json, PreToolUse on Edit and Write): blocks changes to a database migration that
// has already been applied, meaning any file in supabase/migrations/ that is already on main. Applied migrations are
// never edited (CLAUDE.md, Database changes); the fix is a new migration. New migration files are allowed. When git gives
// no answer, the edit is blocked. `shellDecide` does the same for a shell command; guard-test-shell.mjs calls it.
// Claude Code passes the tool call as JSON on stdin; exit code 2 blocks it and shows the message on stderr.
import { existsSync } from 'node:fs';
import { dirname, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { INTERPRETER, pathOf, programOf, redirectTargets, segments, startsCommand, words, WRITES } from './guard-shell-words.mjs';
import { runGit } from './guard-tests.mjs';

// A local database is built from throwaway copies in .local-db/slot-N/ (`npm run db:local`): changing one edits no
// migration (#1950).
const COPIES = /(?:^|\/)\.local-db\/slot-\d\/supabase\/migrations(?:\/|$)/;
const COPY_NAMED = /\.local-db\/slot-\d\/supabase\/migrations\/[\w-]+\.sql/g;

/** The migration's file name if the path is inside supabase/migrations/ (not a local database's copy), otherwise null. */
export function migrationName(filePath) {
  if (typeof filePath !== 'string') return null;
  const path = posix.normalize(filePath.replace(/\\/g, '/')); // `.local-db/slot-1/../../supabase/…` is the real folder.
  const match = COPIES.test(path) ? null : /(?:^|\/)supabase\/migrations\/([^/]+)$/.exec(path);
  return match ? match[1] : null;
}

/** The message when git can't say whether main holds the file. */
const noAnswer = (name) =>
  `Blocked: git can't say whether supabase/migrations/${name} is already on main, so it must not be edited.\n` +
  'Run `git fetch origin main` in the Ogham folder, then try again.';

const applied = (name) =>
  `Blocked: supabase/migrations/${name} is already on main, so it has been applied and must not be edited.\n` +
  'Write a new migration that fixes forward instead (supabase/CLAUDE.md).';

/** The block message, or null to let the edit through. `isOnMain(name, path)`: main has the file; undefined, no answer. */
export function decide(input, isOnMain) {
  const path = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path;
  const name = migrationName(path);
  if (!name) return null;
  const answer = isOnMain(name, path);
  if (answer === false) return null;
  return answer ? applied(name) : noAnswer(name);
}

/**
 * Whether main (local or GitHub's copy) has this migration, asked of the repository that holds the file: in a cloud
 * thread the project folder is not Ogham's. Undefined when there is no repository or neither ref is there.
 */
export function onMain(path, git = runGit) {
  let dir = dirname(path);
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  let answered = false;
  try {
    const top = git(['rev-parse', '--show-toplevel'], dir).trim();
    for (const ref of ['main', 'origin/main']) {
      try {
        if (git(['ls-tree', '--name-only', ref, '--', `supabase/migrations/${migrationName(path)}`], top).trim() !== '') return true;
        answered = true;
      } catch {
        // The ref doesn't exist here: try the next one.
      }
    }
  } catch {
    return undefined;
  }
  return answered ? false : undefined;
}

const SHELL_MESSAGE =
  'Blocked: this command changes a migration that is already on main (or the whole migrations folder). An applied ' +
  'migration is never edited, moved or deleted: write a new one with the Write tool (supabase/CLAUDE.md). To put one ' +
  'back as main holds it: `git checkout origin/main -- <file>`.';

const SHELL_UNKNOWN =
  "Blocked: this command changes a migration, and git can't say whether main holds it. Run `git fetch origin main` in the " +
  'Ogham folder, then try again.';

/** The words one segment writes to, moves or deletes. */
function written(segment) {
  const w = words(segment);
  const targets = redirectTargets(w);
  const at = w.findIndex((x) => /^(?:sed|perl|tee|git|rm|mv|cp|truncate)$/.test(programOf(x.replace(/^[$({]+/, ''))));
  if (at < 0 || !startsCommand(w, at)) return targets;
  let program = programOf(w[at].replace(/^[$({]+/, ''));
  let rest = w.slice(at + 1);
  if (program === 'git') {
    while (rest[0]?.startsWith('-')) rest = rest.slice(/^(?:-C|-c|--git-dir|--work-tree|--namespace)$/.test(rest[0]) ? 2 : 1);
    program = `git ${rest[0]}`;
    rest = rest.slice(1);
    // Putting a file back as main holds it is no edit.
    if (/^git (?:checkout|restore)$/.test(program) && rest.some((x) => /^(?:--source=)?(?:origin\/)?main$/.test(x))) return targets;
  }
  const inPlace = rest.some((x) => /^-[a-zA-Z]*i/.test(x) || x.startsWith('--in-place'));
  const paths = rest.filter((x) => !x.startsWith('-'));
  if (program === 'cp') return [...targets, ...paths.slice(-1)];
  if (/^(?:tee|rm|mv|truncate|git (?:checkout|restore|rm|mv))$/.test(program) || (/^(?:sed|perl)$/.test(program) && inPlace)) {
    return [...targets, ...paths];
  }
  return targets;
}

/**
 * The block message for a shell command that changes a migration main holds, or null. It stops a mistake; it is not a
 * lock. Not read: a script file's text, a list piped to `xargs`, `find -delete`, a loop's variable, a quoted `bash -c`,
 * `git apply`, `patch`, and PowerShell's own verbs (`Set-Content`, `Remove-Item`). `main` is read as last fetched.
 */
export function shellDecide(input, isOnMain = (_, path) => onMain(path)) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string' || !/migrations|supabase/.test(`${command} ${input?.cwd ?? ''}`)) return null;
  const bases = [typeof input?.cwd === 'string' ? input.cwd : process.cwd()];
  /** 'applied' when main holds the file a word names in any base, 'unknown' when git answers for none, else null. */
  const held = (word) => {
    const answers = bases.map((base) => {
      const full = resolve(base, pathOf(word)).replace(/\\/g, '/');
      const name = migrationName(full);
      if (!name) return null;
      return /[*?[{]/.test(name) || isOnMain(name, full);
    });
    if (answers.includes(true)) return 'applied';
    // A base outside the repository (a cloud thread starts above it) has no answer; the base that has one decides.
    return answers.includes(undefined) && !answers.includes(false) ? 'unknown' : null;
  };
  // The folder itself: named to `rm`, `mv` or git, all of it goes. A new file may be copied into it.
  const folder = (word) =>
    bases.some((base) => {
      const full = resolve(base, pathOf(word) || '.').replace(/\\/g, '/');
      return /\/supabase\/migrations$/.test(full) && !COPIES.test(full);
    });
  for (const segment of segments(command.replace(/[\\`]\r?\n/g, ' '))) {
    const w = words(segment);
    const cd = w.findIndex((x) => /^(?:cd|chdir|pushd|sl|set-location)$/i.test(x.replace(/^[({]+/, '')));
    const to = cd < 0 ? undefined : w.slice(cd + 1).find((x) => !x.startsWith('-'));
    if (to) bases.push(resolve(bases.at(-1), pathOf(to)));
    const inRepo = w.indexOf('-C') > 0 ? w[w.indexOf('-C') + 1] : undefined;
    if (inRepo && w.some((x) => programOf(x) === 'git')) bases.push(resolve(bases.at(-1), pathOf(inRepo)));
    const targets = written(segment);
    const answers = targets.map(held);
    if (answers.includes('applied')) return SHELL_MESSAGE;
    if (answers.includes('unknown')) return SHELL_UNKNOWN;
    if (!w.some((x) => programOf(x) === 'cp') && !/^\s*(?:mv|git\s+mv)\s/.test(segment) && targets.some(folder)) return SHELL_MESSAGE;
    if (/^\s*(?:mv|git\s+mv)\s/.test(segment) && targets.slice(0, -1).some(folder)) return SHELL_MESSAGE;
    if (w.some((x) => INTERPRETER.test(programOf(x))) && WRITES.test(command)) {
      const named = command.replace(COPY_NAMED, '').match(/supabase\/migrations\/[\w-]+\.sql/g) ?? [];
      if (named.some((word) => held(word) === 'applied')) return SHELL_MESSAGE;
    }
  }
  return null;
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
  const cwd = typeof input?.cwd === 'string' ? input.cwd : process.cwd();
  const message = decide(input, (_, path) => onMain(resolve(cwd, path)));
  if (message) {
    console.error(message);
    process.exit(2);
  }
  process.exit(0);
}
