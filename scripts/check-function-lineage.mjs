// Function-lineage check (rvw-7). Part of `npm run check`.
// A migration that (re)defines the log, Undo or pack-import function must say which earlier
// migration's version it was built on, and that must be the NEWEST earlier version. Otherwise two
// pull requests can copy the same old definition and the later one silently drops the other's change.
// Marker, one line per watched function in the migration:
//   -- builds on: private.undo_body from 20261110120000_some_migration.sql
// It also checks the stand-in's copies of database functions under src/testing/ (#1546; see checkMirrors below).
// Reads only the files on disk: no git, no network.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WATCHED = ['private.undo_body', 'private.log_change', 'public.import_pack', 'public.undo_request'];

// Migrations up to and including this one are grandfathered (they are applied and never edited).
export const CUTOFF = '20261115170000_dec13_c8_pins.sql';

// The functions a migration file defines (create function / create or replace function), comments ignored.
export function definedWatched(sql) {
  const code = sql.replace(/--[^\n]*/g, '');
  return WATCHED.filter((name) => {
    const [schema, fn] = name.split('.');
    const re = new RegExp(`create\\s+(?:or\\s+replace\\s+)?function\\s+"?${schema}"?\\s*\\.\\s*"?${fn}"?\\s*\\(`, 'i');
    return re.test(code);
  });
}

// files: [{ name, sql }]. Returns a list of plain-language problems (empty = fine).
export function checkLineage(files, cutoff = CUTOFF) {
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const newest = new Map(); // function -> file name of the newest definition so far
  const problems = [];
  for (const file of sorted) {
    const defined = definedWatched(file.sql);
    for (const fn of defined) {
      const previous = newest.get(fn);
      if (file.name > cutoff && previous) {
        const re = new RegExp(`^[ \\t]*--[ \\t]*builds on:[ \\t]*${fn.replace('.', '\\.')}[ \\t]+from[ \\t]+(\\S+)`, 'im');
        const named = file.sql.match(re)?.[1];
        if (named !== previous) {
          problems.push(
            `${file.name} rewrites ${fn} but ${named ? `builds on ${named}` : 'has no "-- builds on:" marker for it'}; ` +
              `the newest version is in ${previous}. Rebuild it on ${previous}'s version and ` +
              `${named ? 'update the marker' : `add the line "-- builds on: ${fn} from ${previous}"`}.`,
          );
        }
      }
      newest.set(fn, file.name);
    }
  }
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
  const code = sql.replace(/--[^\n]*/g, '');
  const re = /create\s+(?:or\s+replace\s+)?function\s+"?([a-z_][a-z0-9_]*)"?\s*\.\s*"?([a-z_][a-z0-9_]*)"?\s*\(/gi;
  return new Set([...code.matchAll(re)].map((m) => `${m[1]}.${m[2]}`.toLowerCase()));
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
  const sorted = [...migrations].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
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

const here = dirname(fileURLToPath(import.meta.url));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = join(here, '..');
  const migrations = readMigrations(join(root, 'supabase', 'migrations'));
  const problems = checkLineage(migrations);
  const mirrors = checkMirrors(readSources(join(root, 'src', 'testing'), root), migrations);
  for (const note of mirrors.notes) console.log(`Function-lineage check, note: ${note}`);
  if (problems.length || mirrors.problems.length) {
    console.error('Function-lineage check failed (rvw-7, #1546):\n' + [...problems, ...mirrors.problems].map((p) => `  - ${p}`).join('\n'));
    process.exit(1);
  }
  console.log('Function-lineage check: ok');
}
