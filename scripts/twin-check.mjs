// Twins changed on one side only (retro of fixes loop 2, finding 1a). A rule the app computes and the database
// computes again (an SQL copy) is a twin: the app's function carries a comment on the line above it,
//   // twin: private.campaign_encumbrance, private.load_tiers
// naming each SQL function that carries the same rule. When a diff changes the app's function and no changed
// migration creates or replaces any of its SQL twins, or a changed migration replaces an SQL twin and the app's
// function is unchanged, this lists the pair. It fails nothing: the builder answers each pair in pr-text.md (the
// other side needs no change, because …; or it is changed in …). Fixes loop 2: the burden words were renamed in the
// app alone and travel speed broke in play (#791).
//
// Usage: node scripts/twin-check.mjs [<base>]   (base: default the merge base with origin/main). npm run check:quick
// runs it with its own base.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { withoutGitVariables } from './git-test-env.mjs';

const TWIN = /^\s*\/\/\s*twin:\s*(.+)$/;
const DECLARATION = /^(?:export\s+)?(?:async\s+)?(?:function\s+([\w$]+)|const\s+([\w$]+)\s*=)/;

/**
 * The twins one source file declares: { file, name, sql, start, end } with 1-based line numbers of the function's
 * first and last lines (its last line is the first line after it that closes at the left margin; a function written
 * on one line ends on it). A twin comment with no declaration the check can read under it (a class method, an export
 * default, a typed const) is added to `unread` as "<file>:<line>", so the run can say so.
 */
export function parseTwins(text, file, unread = []) {
  const lines = text.split('\n');
  const twins = [];
  for (let i = 0; i < lines.length; i += 1) {
    const twin = TWIN.exec(lines[i]);
    if (!twin) continue;
    let j = i + 1;
    while (j < lines.length && /^\s*(\/\/|\/\*|\*)/.test(lines[j])) j += 1; // a doc comment between them
    const declared = DECLARATION.exec(lines[j] ?? '');
    if (!declared) {
      unread.push(`${file}:${i + 1}`);
      continue;
    }
    let end = j;
    while (end < lines.length && !/^[}\]][;)]*\s*$/.test(lines[end]) && !(end > j && /;\s*$/.test(lines[end]) && /^\S/.test(lines[end]))) end += 1;
    if (/^(?:export\s+)?const\s.*;\s*$/.test(lines[j])) end = j; // a one-line const
    const opens = (lines[j].match(/\{/g) ?? []).length;
    if (opens > 0 && opens === (lines[j].match(/\}/g) ?? []).length) end = j; // a one-line function
    twins.push({
      file,
      name: declared[1] ?? declared[2],
      sql: [...twin[1].replace(/\(.*$/, '').matchAll(/[a-z_]\w*\.[a-z_]\w*/gi)].map((m) => m[0].toLowerCase()),
      start: j + 1,
      end: Math.min(end, lines.length - 1) + 1,
    });
  }
  return twins;
}

/** The changed lines of each file in a `git diff -U0` (the new side's line numbers; a pure removal counts its spot). */
export function changedLines(diff) {
  const changed = new Map();
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      file = line.slice(4).replace(/^b\//, '');
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || !file) continue;
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    const ranges = changed.get(file) ?? [];
    ranges.push([start, start + Math.max(count, 1) - 1]);
    changed.set(file, ranges);
  }
  return changed;
}

/** The SQL functions a migration's text creates or replaces, lower-case with their schema. */
export function sqlFunctions(sql) {
  const names = new Set();
  for (const m of sql.matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s+([\w."]+)/gi)) names.add(m[1].replace(/"/g, '').toLowerCase());
  return names;
}

/**
 * The pairs changed on one side only.
 * @param {{twins: ReturnType<typeof parseTwins>, changed: Map<string, number[][]>, migrations: string[]}} input
 *   migrations: the text of each migration file the diff adds or changes
 * @returns {string[]} one line per pair
 */
export function oneSided({ twins, changed, migrations }) {
  const replaced = new Set(migrations.flatMap((sql) => [...sqlFunctions(sql)]));
  const lines = [];
  for (const twin of twins) {
    const ranges = changed.get(twin.file) ?? [];
    const appChanged = ranges.some(([a, b]) => a <= twin.end && b >= twin.start);
    const sqlChanged = twin.sql.filter((name) => replaced.has(name));
    if (appChanged && sqlChanged.length === 0) {
      lines.push(`${twin.file}: ${twin.name} changed; its SQL twin ${twin.sql.join(', ')} not replaced by a changed migration`);
    } else if (!appChanged && sqlChanged.length > 0) {
      lines.push(`${sqlChanged.join(', ')} replaced by a migration; its app twin ${twin.name} (${twin.file}) unchanged`);
    }
  }
  return lines;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, env: withoutGitVariables(process.env), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

/** Every non-test TypeScript file under src/. */
function sourceFiles(dir, cwd) {
  const out = [];
  for (const name of readdirSync(path.join(cwd, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(path.join(cwd, rel)).isDirectory()) out.push(...sourceFiles(rel, cwd));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(rel);
  }
  return out;
}

/** Runs the check; returns 0 always (it lists, it never fails). */
export function run(argv, { cwd = process.cwd(), log = console.log, base: givenBase } = {}) {
  const base = givenBase ?? argv[0] ?? git(['merge-base', 'HEAD', 'origin/main'], cwd).trim();
  const unread = [];
  const twins = sourceFiles('src', cwd).flatMap((file) => parseTwins(readFileSync(path.join(cwd, file), 'utf8'), file, unread));
  for (const spot of unread) log(`twins: ${spot}: a twin comment with no function the check can read under it; it is not checked.`);
  const changed = changedLines(git(['diff', '-U0', base, '--', 'src/'], cwd));
  const migrationFiles = git(['diff', '--name-only', '--diff-filter=AM', base, '--', 'supabase/migrations/'], cwd)
    .split('\n')
    .filter((f) => f.endsWith('.sql'));
  const untracked = git(['ls-files', '--others', '--exclude-standard', '--', 'supabase/migrations/'], cwd)
    .split('\n')
    .filter((f) => f.endsWith('.sql'));
  const migrations = [...new Set([...migrationFiles, ...untracked])].map((f) => readFileSync(path.join(cwd, f), 'utf8'));
  const pairs = oneSided({ twins, changed, migrations });
  if (pairs.length === 0) {
    log(`twins: none changed on one side only (${twins.length} twins known).`);
    return 0;
  }
  log('twins: changed on one side only. Answer each in pr-text.md (why the other side needs no change, or where it changes):');
  for (const pair of pairs) log(`  ${pair}`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run(process.argv.slice(2));
}
