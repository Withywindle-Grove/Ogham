// A new secret with no row in the hidden-values canary (#2230; retro of the Scene build). REVIEW.md asks for a row for
// each new secret (docs/testing.md, The hidden-values canary); in the Scene build it was missing in many tickets, and
// two reviews had to find it.
// It lists each new table, view, column or function that a signed-in person may read or run, in a migration the branch
// adds or changes, and refuses them while no canary file (supabase/tests/hidden-canary.test.ts, hiddenCanary*.ts)
// changes on the branch. One line in the migration, `-- no-canary: <reason>`, says why none is due and passes that
// whole file.
// "New" is a name no other migration in the folder with an older stamp makes, so a function whose body alone is
// replaced passes; nor, in a migration the base holds, one that its version there makes. A migration or a canary file
// that reads word for word as on the base or main (a merge brought it) is not the branch's. "May read or run" is the `public` schema only (the API serves no other), less what the same file
// revokes from `authenticated` and does not grant back. A column of a public table counts whatever that table's grants.
// Not covered: a name written with no `public.`, `add <column>` with no word `column`, a new overload of an old
// function, a replaced view's new column, a renamed table or column, a new key inside a jsonb value or in what an old function answers, a secret that a new grant or policy
// opens on an old table, SQL put together at run time, and whether the canary's change is the row that was due: the
// reviewer keeps those (REVIEW.md, Secret reads).
// Part of `npm run check:quick` only, which gives it the changed paths and their base.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { withoutComments } from './migration-btrim.mjs';
import { hasRef } from './migration-realtime-writes.mjs';
import { compareTimestamps, git, MIGRATIONS, timestampOf } from './migrations-pending.mjs';

const CANARY = /^supabase\/tests\/(hidden-canary\.test|hiddenCanary\w*)\.ts$/;
const MARKER = /--[ \t]*no-canary:[ \t]*(.*?)[ \t]*\r?$/gm;
const NAME = String.raw`"?public"?\s*\.\s*"?(\w+)"?`;
const MAKES = [
  ['table', new RegExp(String.raw`\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?${NAME}`, 'gi')],
  ['view', new RegExp(String.raw`\bcreate\s+(?:or\s+replace\s+)?(?:materialized\s+)?view\s+(?:if\s+not\s+exists\s+)?${NAME}`, 'gi')],
  ['function', new RegExp(String.raw`\bcreate\s+(?:or\s+replace\s+)?function\s+${NAME}`, 'gi')],
];
const ALTERS = new RegExp(String.raw`\balter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NAME}([^;]*)`, 'gi');
const ADDS = /\badd\s+column\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?/gi;
const RIGHTS = /\b(grant|revoke)\s+([^;]*?)\s+(?:to|from)\s+([^;]*)/gi;

/** What a migration's text makes in `public`: "table x", "view x", "function x", "column x.y", each once, in order. */
export function madeNames(text) {
  const live = withoutComments(text);
  const found = [];
  for (const [kind, pattern] of MAKES) {
    for (const match of live.matchAll(pattern)) found.push({ at: match.index, name: `${kind} ${match[1].toLowerCase()}` });
  }
  for (const match of live.matchAll(ALTERS)) {
    for (const add of match[2].matchAll(ADDS)) {
      found.push({ at: match.index + add.index, name: `column ${match[1].toLowerCase()}.${add[1].toLowerCase()}` });
    }
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map(({ name }) => name))];
}

/**
 * The tables, views and functions whose last right in this text, for a signed-in person, is a revoke: closed to them.
 * A revoke that names `public` or `anon` alone closes nothing here, since Supabase grants to `authenticated` by itself.
 */
export function closedNames(text) {
  const closed = new Set();
  for (const [, verb, what, whom] of withoutComments(text).matchAll(RIGHTS)) {
    if (!/\bauthenticated\b/i.test(whom)) continue;
    const kind = /\bon\s+function\b/i.test(what) ? 'function' : 'table';
    for (const [, name] of what.matchAll(new RegExp(NAME, 'gi'))) {
      const key = `${kind} ${name.toLowerCase()}`;
      if (verb.toLowerCase() === 'grant') closed.delete(key);
      else if (kind === 'function' || /^\s*(all|select)\b(?!\s*\()/i.test(what)) closed.add(key);
    }
  }
  return closed;
}

/** The new names of one migration that a signed-in person may read or run; `older` holds the names made before it. */
export function openNames(text, older = new Set()) {
  const closed = closedNames(text);
  return madeNames(text).filter((name) => !older.has(name) && !closed.has(name.replace(/^view /, 'table ')));
}

/** The reasons a migration's `-- no-canary:` lines give ('' for one that gives none). */
export function reasons(text) {
  return [...text.matchAll(MARKER)].map((match) => match[1]);
}

/**
 * The problems of the changed migrations, one plain line each. `texts` holds every migration in the folder (file name
 * to text), `changed` the file names the branch adds or changes, `canaryChanged` whether a canary file changes too, and
 * `before` the texts the base or main holds of a changed file.
 */
export function canaryProblems({ texts, changed, canaryChanged, before = new Map() }) {
  const problems = [];
  const files = [...texts.keys()].sort((a, b) => compareTimestamps(timestampOf(a), timestampOf(b)));
  const older = new Set();
  for (const file of files) {
    const text = texts.get(file);
    if (changed.includes(file)) {
      const given = reasons(text);
      if (given.includes('')) problems.push(`${MIGRATIONS}${file}: "-- no-canary:" needs a reason after it.`);
      const open = canaryChanged || given.some(Boolean) ? [] : openNames(text, new Set([...older, ...(before.get(file) ?? []).flatMap(madeNames)]));
      if (open.length > 0) {
        problems.push(
          `${MIGRATIONS}${file}: new, and a signed-in person may read or run it: ${open.join(', ')}. No canary file ` +
            'changes on this branch. If one holds a secret, add its row (docs/testing.md, The hidden-values canary); ' +
            'if none does, add one line to the migration, "-- no-canary: <why no row is due>".',
        );
      }
    }
    for (const name of madeNames(text)) older.add(name);
  }
  return problems;
}

/** The text of `path` on each of `refs` that holds it. */
function textsOn(refs, path, cwd) {
  return refs.flatMap((ref) => (git(['ls-tree', '--name-only', ref, path], cwd).trim() ? [git(['show', `${ref}:${path}`], cwd)] : []));
}

/** Runs the check on the changed `paths` (repo-relative); returns the exit code. */
export function run(changedPaths, { base = 'origin/main', cwd = process.cwd(), error = console.error } = {}) {
  const paths = changedPaths.filter((path) => existsSync(join(cwd, path)));
  const migrations = paths.filter((path) => path.startsWith(MIGRATIONS) && path.endsWith('.sql'));
  if (migrations.length === 0) return 0;
  const refs = [...new Set([base, 'origin/main'])].filter((ref) => ref === base || hasRef(ref, cwd));
  const onDisk = (path) => readFileSync(join(cwd, path), 'utf8');
  const held = new Map(migrations.map((path) => [path.slice(MIGRATIONS.length), textsOn(refs, path, cwd)]));
  const changed = [...held].filter(([file, was]) => !was.includes(onDisk(MIGRATIONS + file))).map(([file]) => file);
  const canaryChanged = paths.some((path) => CANARY.test(path) && !textsOn(refs, path, cwd).includes(onDisk(path)));
  const files = readdirSync(join(cwd, MIGRATIONS)).filter((name) => name.endsWith('.sql'));
  const texts = new Map(files.map((file) => [file, onDisk(MIGRATIONS + file)]));
  const problems = canaryProblems({ texts, changed, canaryChanged, before: held });
  for (const problem of problems) error(problem);
  return problems.length === 0 ? 0 : 1;
}
