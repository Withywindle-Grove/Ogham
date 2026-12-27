// Function-lineage check (rvw-7, #2305). Part of `npm run check`.
// A migration that replaces a function in public or private must say which earlier migration's version it was built
// on, and that must be the NEWEST earlier version. Otherwise it can copy an old definition and silently drop a later
// fix (a closed leak, for one). Marker, one line per function in the migration:
//   -- builds on: private.undo_body from 20261110120000_some_migration.sql
// Forms with different arguments are different functions; where a function has more than one, the marker names the form:
//   -- builds on: private.some_words(uuid, text) from 20261110120000_some_migration.sql
// A function dropped and made again counts as replaced, also when its arguments change.
// It also checks the stand-in's copies of database functions under src/testing/ (#1546; see checkMirrors below).
// No network. It reads the files on disk, and from git only the list of main's migrations, so that a file main does not
// have yet is checked whatever its stamp. Not read: a function renamed or moved to another schema, one made by dynamic
// SQL, and one after a dollar-quoted text with a lone apostrophe that a quoted "/*" follows.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { git, MIGRATIONS, migrationsOn } from './migrations-pending.mjs';

// Migrations up to and including this one, the newest on main when the check began to watch every function, are
// grandfathered (they are applied and never edited).
export const CUTOFF = '20261230000170_pack_2193_review_fixes.sql';

// The four functions watched from the start keep their older cut-off.
const FIRST_WATCHED = ['private.undo_body', 'private.log_change', 'public.import_pack', 'public.undo_request'];
const FIRST_CUTOFF = '20261115170000_dec13_c8_pins.sql';

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

// The SQL without its comments. Quoted text is stepped over, so 'image/*' or '--' in it starts no comment.
function withoutComments(sql) {
  return sql.replace(/'(?:[^']|'')*'|"[^"]*"|--[^\n]*|\/\*[\s\S]*?\*\//g, (part) => (/^['"]/.test(part) ? part : ' '));
}

// Splits a text at its commas, those inside quotes, brackets or parentheses left alone. Stops at the parenthesis that
// closes the list, or at a semicolon.
function listFrom(text) {
  const items = [''];
  let depth = 0;
  for (const [part] of text.matchAll(/'(?:[^']|'')*'|"[^"]*"|[\s\S]/g)) {
    if (depth === 0 && (part === ')' || part === ';')) break;
    if (part === '(' || part === '[') depth += 1;
    if (part === ')' || part === ']') depth -= 1;
    if (part === ',' && depth === 0) items.push('');
    else items[items.length - 1] += part;
  }
  return items.map((item) => item.trim()).filter(Boolean);
}

const SHORT_TYPES = {
  int: 'integer', int4: 'integer', int8: 'bigint', int2: 'smallint', bool: 'boolean', decimal: 'numeric',
  varchar: 'character varying', char: 'character', float8: 'double precision', float: 'double precision', float4: 'real',
  'timestamp with time zone': 'timestamptz', 'timestamp without time zone': 'timestamp',
  'time with time zone': 'timetz', 'time without time zone': 'time',
};
const LONG_TYPE = /^(?:double precision|character varying|bit varying|(?:timestamp|time) with(?:out)? time zone)$/;

// One argument's type as Postgres tells functions apart: no name, default or size, one spelling per type. An "out"
// argument gives null: it is no part of the form.
function argumentType(argument) {
  let text = argument.replace(/"/g, '').toLowerCase().replace(/\s+/g, ' ').replace(/ ?(?:\bdefault\b|:?=).*$/s, '').trim();
  const mode = /^(in out|inout|in|out|variadic) /.exec(text)?.[1];
  if (mode === 'out') return null;
  if (mode) text = text.slice(mode.length + 1);
  text = text.replace(/ ?\([\d, ]*\)/, '');
  const array = /(?: ?\[\d*\])+$/.test(text) ? '[]' : '';
  text = text.replace(/(?: ?\[\d*\])+$/, '');
  if (text.includes(' ') && !LONG_TYPE.test(text)) text = text.slice(text.indexOf(' ') + 1);
  text = text.replace(/^(?:public|pg_catalog)\./, '');
  return (SHORT_TYPES[text] ?? text) + array;
}

const formOf = (args) => listFrom(args).map(argumentType).filter((type) => type !== null).join(', ');

// A function's name, with its schema (public when none is written).
const NAME = '(?:"?([a-z_][a-z0-9_]*)"?\\s*\\.\\s*)?"?([a-z_][a-z0-9_]*)"?';
const nameOf = (match) => `${match[1] ?? 'public'}.${match[2]}`.toLowerCase();

// What a migration does to functions, in order: [{ does: 'make' | 'drop', fn, form }]. A drop that names no arguments
// has form null.
export function functionSteps(sql) {
  const code = withoutComments(sql);
  const steps = [];
  const re = new RegExp(`create\\s+(?:or\\s+replace\\s+)?(?:function|procedure)\\s+${NAME}\\s*\\(|drop\\s+(?:function|procedure|routine)\\s+(?:if\\s+exists\\s+)?`, 'gi');
  for (const m of code.matchAll(re)) {
    // An argument list or a drop is short; the slice keeps a long migration quick to read.
    const rest = code.slice(m.index + m[0].length, m.index + m[0].length + 5000);
    if (m[2]) {
      steps.push({ does: 'make', fn: nameOf(m), form: formOf(rest) });
      continue;
    }
    for (const dropped of listFrom(rest)) {
      const d = new RegExp(`^${NAME}\\s*(\\()?`, 'i').exec(dropped);
      if (d) steps.push({ does: 'drop', fn: nameOf(d), form: d[3] ? formOf(dropped.slice(d[0].length)) : null });
    }
  }
  return steps;
}

// The "builds on" lines of a migration: [{ fn, form, from }], form null when the line names no arguments.
function buildsOn(sql) {
  const re = new RegExp(`^[ \\t]*--[ \\t]*builds on:[ \\t]*${NAME}[ \\t]*(?:\\(([^\\n]*?)\\))?[ \\t]+from[ \\t]+(\\S+)`, 'gim');
  return [...sql.matchAll(re)].map((m) => ({
    fn: nameOf(m),
    form: m[3] === undefined ? null : formOf(m[3]),
    from: m[4],
  }));
}

// Main's last migration that replaces or drops a function (one of the forms a new file touches) after that new file's
// stamp: the database would keep main's version, without the new file's change. Undefined when there is none, or when
// one of main's later files was built on the new one.
function overruledBy(file, fn, laterOnMain) {
  const touched = new Set(file.steps.filter((step) => step.fn === fn).map((step) => step.form));
  const later = laterOnMain.filter((next) =>
    next.steps.some((step) => step.fn === fn && (step.form === null || touched.has(null) || touched.has(step.form))));
  const builtOnIt = later.some((next) => buildsOn(next.sql).some((marker) => marker.fn === fn && marker.from === file.name));
  return builtOnIt ? undefined : later.at(-1);
}

// The earlier versions a new definition of one form replaces, as [form, file] pairs, and the newest file among them
// (undefined for a first definition). before: the function's forms as they were before this file.
function replacedBy(form, before, steps) {
  const versions = [...before];
  const newest = (some) => some.map(([, version]) => version.file).sort().at(-1);
  if (before.get(form)?.live) return { forms: [form], previous: before.get(form).file };
  const drops = steps.filter((step) => step.does === 'drop').map((step) => step.form);
  const dropped = versions.filter(([known]) => drops.includes(null) || drops.includes(known));
  const live = dropped.filter(([, version]) => version.live);
  if (live.length) return { forms: live.map(([known]) => known), previous: newest(live) };
  // What it replaces is gone already (an earlier file dropped it): the newest version of any form took its place.
  const gone = dropped.length > 0 || before.has(form) || !versions.some(([, version]) => version.live);
  return gone ? { forms: versions.map(([known]) => known), previous: newest(versions) } : { forms: [], previous: undefined };
}

// files: [{ name, sql }]. onMain: the names of the migrations main holds, or null when they are not known.
// Returns a list of plain-language problems (empty = fine).
export function checkLineage(files, cutoff = CUTOFF, onMain = null) {
  const sorted = [...files].sort(byName).map((file) => ({ ...file, steps: functionSteps(file.sql) }));
  const isNew = (name) => onMain !== null && !onMain.has(name);
  const versions = new Map(); // function -> Map(form -> { file: its newest definition so far, live: not dropped })
  const problems = [];
  sorted.forEach((file, at) => {
    const markers = buildsOn(file.sql);
    for (const fn of new Set(file.steps.map((step) => step.fn))) {
      const steps = file.steps.filter((step) => step.fn === fn);
      const forms = versions.get(fn) ?? new Map();
      versions.set(fn, forms);
      const before = new Map([...forms].map(([form, version]) => [form, { ...version }]));
      for (const { does, form } of steps) {
        if (does === 'make') forms.set(form, { file: file.name, live: true });
        else for (const [known, version] of forms) if (form === null || form === known) version.live = false;
      }
      if (!(file.name > cutoff || isNew(file.name) || (FIRST_WATCHED.includes(fn) && file.name > FIRST_CUTOFF))) continue;
      const liveBefore = [...before].filter(([, version]) => version.live);
      const liveAfter = [...forms].filter(([, version]) => version.live);
      const staleHint = isNew(file.name) ? ` (Is ${file.name} on main already? Then run "git fetch origin main" and check again.)` : '';
      const manyForms = Math.max(liveBefore.length, liveAfter.length) > 1;
      for (const form of new Set(steps.filter((step) => step.does === 'make').map((step) => step.form))) {
        const shown = manyForms ? `${fn}(${form})` : fn;
        const later = isNew(file.name) ? overruledBy(file, fn, sorted.slice(at + 1).filter((next) => !isNew(next.name))) : undefined;
        if (later) {
          const fixedForward = sorted.some((next) => next.name > later.name && isNew(next.name) &&
            next.steps.some((step) => step.does === 'make' && step.fn === fn) &&
            buildsOn(next.sql).some((marker) => marker.fn === fn && marker.from === later.name));
          if (!fixedForward) {
            problems.push(
              `${file.name} rewrites ${shown}, but ${later.name}, already on main with a later stamp, replaces or drops it too and would overrule it. ` +
                `If ${file.name} has reached only a local database, rebuild it on main's newest version and give it a stamp newer than main's newest. ` +
                `If it has reached the test project, leave it, and replace ${fn} again in a new migration with the line "-- builds on: ${shown} from ${later.name}".${staleHint}`,
            );
          }
          continue;
        }
        const { forms: replaced, previous } = replacedBy(form, before, steps);
        if (!previous) continue;
        // The newer one of two is a new file stamped before a file of main's: the new file's own problem, above.
        if (isNew(previous) && !isNew(file.name)) continue;
        const own = markers.filter((marker) => marker.fn === fn);
        const named = own.filter((marker) => marker.form === form || replaced.includes(marker.form));
        const bare = own.filter((marker) => marker.form === null);
        const usable = named.length || manyForms ? named : bare;
        if (usable.some((marker) => marker.from === previous)) continue;
        const line = `"-- builds on: ${shown} from ${previous}"`;
        const why = usable.length
          ? `builds on ${usable[0].from}`
          : bare.length
            ? 'its "-- builds on:" marker does not say which form (the function has more than one)'
            : 'has no "-- builds on:" marker for it';
        problems.push(
          `${file.name} rewrites ${shown} but ${why}; the newest version is in ${previous}. ` +
            `Rebuild it on ${previous}'s version and ${usable.length || bare.length ? 'change the marker to' : 'add'} the line ${line}.${file.name > cutoff ? '' : staleHint}`,
        );
      }
    }
  });
  return problems;
}

export function readMigrations(dir) {
  return readdirSync(dir)
    .filter((n) => n.endsWith('.sql'))
    .map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') }));
}

// The stand-in's copies (#1546). A copy of a database function under src/testing/ carries one line per function it
// copies, above the copy:
//   // mirrors: private.lines_absorbing from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
// The check fails when a newer migration defines that function, unless the line ends "behind: #<ticket>" (a copy known
// to be behind, with the ticket that brings it up): that passes with a note.
// A line that starts a "// mirrors:" comment, or holds "mirrors: <schema>.<function> from" anywhere (a doc comment's
// line, three slashes, after code): each must be the one form, so no marker is skipped by its form.
const MARKER_START = /^[ \t]*\/\/[ \t]*mirrors:|mirrors:[ \t]*[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*[ \t]+from\b/i;
const MARKER = /^[ \t]*\/\/[ \t]*mirrors:[ \t]+([a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*)[ \t]+from[ \t]+(\S+\.sql)(?:[ \t]+behind:[ \t]*#(\d+))?[ \t]*$/i;

// Every schema-qualified function a migration defines, comments ignored.
export function definedFunctions(sql) {
  return new Set(functionSteps(sql).filter((step) => step.does === 'make').map((step) => step.fn));
}

// The markers in one source text: [{ line, fn, from, behind }], or { line, bad: true } for a "mirrors:" line not in the form.
export function readMarkers(text) {
  const found = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    if (!MARKER_START.test(raw)) return;
    const m = raw.match(MARKER);
    found.push(m ? { line: i + 1, fn: m[1].toLowerCase(), from: m[2], behind: m[3] ?? null } : { line: i + 1, bad: true });
  });
  return found;
}

// sources: [{ path, text }]; migrations: [{ name, sql }]. Returns { problems, notes } in plain language.
export function checkMirrors(sources, migrations) {
  const sorted = [...migrations].sort(byName);
  const defines = new Map(sorted.map((m) => [m.name, definedFunctions(m.sql)]));
  const newest = new Map(); // function -> newest migration file that defines it
  for (const m of sorted) for (const fn of defines.get(m.name)) newest.set(fn, m.name);
  const problems = [];
  const notes = [];
  for (const { path, text } of sources) {
    for (const mk of readMarkers(text)) {
      const at = `${path}:${mk.line}`;
      if (mk.bad) {
        problems.push(`${at} has a "mirrors:" line not in the one form "// mirrors: <function> from <migration file>" (optionally ending "behind: #<ticket>").`);
        continue;
      }
      const latest = newest.get(mk.fn);
      if (!latest) {
        problems.push(`${at}: no migration defines ${mk.fn}. Check the function's name.`);
      } else if (!defines.has(mk.from)) {
        problems.push(`${at}: ${mk.from} is not in supabase/migrations/; the newest version of ${mk.fn} is in ${latest}. Name the migration the copy was made from.`);
      } else if (!defines.get(mk.from).has(mk.fn)) {
        problems.push(`${at}: ${mk.from} does not define ${mk.fn}; the newest version is in ${latest}. Name the migration the copy was made from.`);
      } else if (mk.from !== latest && mk.behind) {
        notes.push(`${at} copies ${mk.fn} from ${mk.from}, behind ${latest} (#${mk.behind}).`);
      } else if (mk.from !== latest) {
        problems.push(
          `${at} copies ${mk.fn} from ${mk.from}, but the newest version is in ${latest}. ` +
            `Copy ${latest}'s version and update the marker, or, if a ticket brings it up later, end the marker with "behind: #<ticket>".`,
        );
      } else if (mk.behind) {
        problems.push(`${at}: ${mk.from} is the newest version of ${mk.fn}; remove "behind: #${mk.behind}".`);
      }
    }
  }
  return { problems, notes };
}

// The stand-in's source files under dir, with their paths relative to root.
export function readSources(dir, root) {
  return readdirSync(dir, { recursive: true })
    .filter((n) => /\.(?:ts|tsx|mjs)$/.test(n))
    .map((n) => ({ path: relative(root, join(dir, n)).split(sep).join('/'), text: readFileSync(join(dir, n), 'utf8') }));
}

// The migrations main holds, as the last fetch left it; null when there is no main to read. GitHub's check has no
// origin/main: check.yml fetches main into a ref of this check's own, so that the other checks that read origin/main
// do not begin to compare there.
function migrationsOfMain(cwd) {
  const wanted = ['refs/remotes/origin/main', 'refs/lineage/main'];
  let there;
  try {
    there = git(['for-each-ref', '--format=%(refname)', ...wanted], cwd).split('\n');
  } catch {
    return null; // Not a git repository (a copy of the files alone): run() says that nothing was compared.
  }
  const ref = wanted.find((name) => there.includes(name));
  return ref ? new Set(migrationsOn(ref, cwd)) : null;
}

/** Runs the check on the repository at cwd; returns the exit code. */
export function run({ cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  const migrations = readMigrations(join(cwd, MIGRATIONS));
  const onMain = migrationsOfMain(cwd);
  if (!onMain) log('Function-lineage check, note: no origin/main here, so a new migration stamped before the cut-off is not checked.');
  const problems = checkLineage(migrations, CUTOFF, onMain);
  const mirrors = checkMirrors(readSources(join(cwd, 'src', 'testing'), cwd), migrations);
  for (const note of mirrors.notes) log(`Function-lineage check, note: ${note}`);
  if (problems.length || mirrors.problems.length) {
    error('Function-lineage check failed (rvw-7, #1546, #2305):\n' + [...problems, ...mirrors.problems].map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  log('Function-lineage check: ok');
  return 0;
}

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = run({ cwd: join(here, '..') });
}
