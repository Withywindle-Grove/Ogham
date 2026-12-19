// npm run migrations:clash [-- <branch> ...] (retro of the takeover, 11 Dec 2026, finding 2): the overlap report of
// migrations-pending.mjs compares with main only, so two pending branches that each replace the same function passed every
// check (speed batch and keep pack gaps both changed the read path of public.campaign_library). This compares pending
// branches with each other: each pair of pending migrations, on different branches, that both touch one object
// (objectsTouched), or where one redefines a function the other calls, and that no single branch holds together
// (no branch "includes the other"). With no branch named it reads every remote branch, less each one whose pending
// files another branch also holds (a ticket branch already merged into its integration branch). Exit 0: no clash;
// exit 1: a clash is listed; exit 2: a bad argument or an unknown branch.
import { pathToFileURL } from 'node:url';
import { objectsTouched, pendingMigrations, sqlOn } from './migrations-pending.mjs';

/** The functions a migration's SQL creates or replaces, as lower-case names with their schema. */
export function functionsDefined(sql) {
  return objectsTouched(sql)
    .filter((name) => name.startsWith('function '))
    .map((name) => name.slice('function '.length));
}

/** Whether a migration's SQL calls the function (schema-qualified name or bare name, then "("), comments dropped. */
export function callsFunction(sql, qualified) {
  const text = sql.replace(/--[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase();
  const [schema, name] = qualified.split('.');
  const escape = (s) => s.replace(/[^\w]/g, '\\$&');
  const call = new RegExp(`(?:\\b"?${escape(schema)}"?\\.|(?<![\\w."]))"?${escape(name)}"?\\s*\\(`);
  // A "create or replace function x(" or "drop function x(" is a definition, not a call; a trigger's
  // "execute function x(" is a call.
  const defined = new RegExp(
    `(?<!\\bexecute\\s+)\\b(?:function|procedure)\\s+(?:if\\s+exists\\s+)?(?:"?${escape(schema)}"?\\.)?"?${escape(name)}"?\\s*\\(`,
    'g',
  );
  return call.test(text.replace(defined, ' '));
}

/**
 * The branches to compare: the named ones, or every remote branch with a pending migration, less each whose pending
 * files another kept branch also holds (on a tie, the first by name is kept). Returns { branches } or { error }.
 */
export function clashBranches(pending, named = []) {
  const files = new Map();
  for (const { file, branch } of pending) {
    if (!files.has(branch)) files.set(branch, new Set());
    files.get(branch).add(file);
  }
  if (named.length > 0) {
    const unknown = named.filter((b) => !files.has(b));
    if (unknown.length > 0) return { error: `No pending migration on origin/${unknown.join(', origin/')}.` };
    return { branches: [...new Set(named)], dropped: [] };
  }
  const all = [...files.keys()].sort();
  const covered = (a, b) => [...files.get(a)].every((f) => files.get(b).has(f));
  const kept = all.filter(
    (a) => !all.some((b) => b !== a && covered(a, b) && (!covered(b, a) || b < a)),
  );
  const dropped = all
    .filter((a) => !kept.includes(a))
    .map((a) => ({ branch: a, heldBy: kept.find((b) => covered(a, b)) }));
  return { branches: kept, dropped };
}

/**
 * The clash report: [{ object, a: { file, branches }, b: { file, branches } }], one entry per object and pair of
 * files, where file a and file b are pending on the compared branches, no compared branch holds both, and both touch
 * the object ("table public.lanterns") or one defines a function the other calls ("function private.fuel, called").
 * `branches` of each file names every remote branch that holds it, compared or not. Sorted by object, then file.
 * `sqlOf(branch, file)` reads a file's SQL (for tests); it defaults to git show.
 */
export function clashes(pending, branches, { cwd = process.cwd(), sqlOf } = {}) {
  const read = sqlOf ?? ((branch, file) => sqlOn(`refs/remotes/origin/${branch}`, file, cwd));
  // Every remote branch that holds a file is named in the report; only the compared ones decide a clash.
  const holders = new Map();
  for (const { file, branch } of pending) {
    if (!holders.has(file)) holders.set(file, { compared: [], all: [] });
    holders.get(file).all.push(branch);
    if (branches.includes(branch)) holders.get(file).compared.push(branch);
  }
  const files = [...holders.keys()].filter((file) => holders.get(file).compared.length > 0).sort();
  const info = new Map(
    files.map((file) => {
      const sql = read(holders.get(file).compared[0], file);
      return [file, { sql, touched: new Set(objectsTouched(sql)), defines: functionsDefined(sql) }];
    }),
  );
  const found = [];
  for (let i = 0; i < files.length; i++) {
    for (let j = i + 1; j < files.length; j++) {
      const [fa, fb] = [files[i], files[j]];
      if (holders.get(fa).compared.some((b) => holders.get(fb).compared.includes(b))) continue;
      const [ha, hb] = [holders.get(fa).all, holders.get(fb).all];
      const [ia, ib] = [info.get(fa), info.get(fb)];
      const objects = new Set([...ia.touched].filter((o) => ib.touched.has(o)));
      for (const fn of ia.defines) if (!ib.touched.has(`function ${fn}`) && callsFunction(ib.sql, fn)) objects.add(`function ${fn}, called`);
      for (const fn of ib.defines) if (!ia.touched.has(`function ${fn}`) && callsFunction(ia.sql, fn)) objects.add(`function ${fn}, called`);
      for (const object of objects) found.push({ object, a: { file: fa, branches: ha }, b: { file: fb, branches: hb } });
    }
  }
  const order = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  return found.sort((x, y) => order(x.object, y.object) || order(x.a.file, y.a.file) || order(x.b.file, y.b.file));
}

/** Runs npm run migrations:clash; returns the exit code (0 no clash, 1 clash, 2 bad argument). */
export function runClash(argv, { cwd = process.cwd(), log = console.log, error = console.error } = {}) {
  if (argv.some((a) => a.startsWith('-'))) {
    error('Usage: npm run migrations:clash [-- <branch> ...]');
    return 2;
  }
  const pending = pendingMigrations({ cwd });
  const picked = clashBranches(pending, argv);
  if (picked.error) {
    error(picked.error);
    return 2;
  }
  const { branches, dropped } = picked;
  log(`Compared ${branches.length} branch(es) with pending migrations: ${branches.join(', ') || 'none'}.`);
  // A branch left out, or two files held together on one branch, silences a pair: say which, so a stale branch
  // (not pruned, or an abandoned trial merge) that hides a clash can be seen.
  for (const { branch, heldBy } of dropped) log(`Left out: ${branch} (its pending files are all on ${heldBy}).`);
  const found = clashes(pending, branches, { cwd });
  if (found.length === 0) {
    log('Clash: none. No two pending migrations on different branches touch the same object.');
    return 0;
  }
  log('Clash: two pending migrations on different branches touch the same object, and no branch holds both.');
  log('Whichever reaches the database second wins. Read each pair. A merge of one branch into the other is not enough: the later migration must be rewritten on top of the earlier one and carry its change, and the Shared report of migrations:pending must list the pair as settled:');
  for (const { object, a, b } of found) {
    log(`${object}\n  ${a.file}  ${a.branches.join(', ')}\n  ${b.file}  ${b.branches.join(', ')}`);
  }
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = runClash(process.argv.slice(2));
}
