// Tests for scripts/db-push-main.mjs (dungeon turn retro, finding 4): one command does a main database push in order,
// stops at the first step that fails, and prints one report to paste back. The command runner is injected, so no
// database command runs here.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { advisorCount, findingKey, KNOWN_ADVISORS, newFindingLines, newFindings, readKnownAdvisors } from './advisor-findings.mjs';
import { appliedVersions, dryRunFiles, parseArgs, run } from './db-push-main.mjs';

const NOW = new Date('2026-12-12T15:30:00Z');
const FRESH = ['main-20261212-1520-structure.sql', 'main-20261212-1520-data.sql'];
const OLD = ['main-20261212-1450-structure.sql', 'main-20261212-1450-data.sql'];
const A = '20261212100000_bog_lurker.sql';
const B = '20261212110000_lantern_warden.sql';
const D = '20261212090000_fen_keeper.sql';

const PENDING_OK = `${A}  dungeon-turn\n\nOverlap: none. No pending migration older than main's newest touches what a later migration on main touches.\n`;
const PENDING_OVERLAP = `${A}  dungeon-turn\n\nOverlap: a pending migration older than main's newest touches what a later migration on main touches.\n`;
const dryRun = (...files) => `Dry run: a push to the main project would apply ${files.length} migration(s):\n${files.map((f) => `  ${f}`).join('\n')}\n`;
const ADVISORS = JSON.stringify([{ level: 'WARN', name: 'function_search_path_mutable' }, { level: 'WARN', name: 'auth_leaked_password_protection' }, { level: 'ERROR', name: 'rls_disabled_in_public' }]);

/** The known advisor list the run tests read (two of ADVISORS' three; invented objects). */
const KNOWN = [
  { name: 'function_search_path_mutable', object: '' },
  { name: 'auth_leaked_password_protection', object: '' },
];

/** Advisor findings as CLI 3.4.0 prints them, with invented objects. */
const FINDING = (name, level, schema, object) => ({ name, level, metadata: schema ? { schema, name: object, type: 'function' } : {}, detail: `${name} on ${object}` });

/** A runner that answers each command from `answers` (keyed by the command's words joined) and records the order. */
function fakeRunner(answers) {
  const calls = [];
  const runner = (words, options = {}) => {
    const key = words.join(' ');
    calls.push({ key, interactive: Boolean(options.interactive) });
    const found = Object.entries(answers).find(([prefix]) => key.startsWith(prefix));
    return found ? found[1] : { status: 0, output: '' };
  };
  return { runner, calls };
}

/** The Supabase CLI's `migration list` table: D and A applied on MAIN, B only local, one applied with no local file. */
const MIGRATION_LIST = [
  '',
  '   Local          | Remote         | Time (UTC)          ',
  '  ----------------|----------------|---------------------',
  '   20261212090000 | 20261212090000 | 2026-12-12 09:00:00 ',
  '                  | 20261212095000 | 2026-12-12 09:50:00 ',
  '   20261212100000 | 20261212100000 | 2026-12-12 10:00:00 ',
  '   20261212110000 |                | 2026-12-12 11:00:00 ',
  '',
].join('\n');

const happy = (extra = {}) => ({
  'npm run --silent migrations:pending': { status: 0, output: PENDING_OK },
  'npm run --silent db:dry-run': { status: 0, output: dryRun(A) },
  'npm run db:push': { status: 0, output: '' },
  'npm run --silent db:types': { status: 0, output: '' },
  'npx supabase db advisors': { status: 0, output: ADVISORS },
  'npx supabase migration list': { status: 0, output: MIGRATION_LIST, stdout: MIGRATION_LIST },
  ...extra,
});

const go = (argv, answers, backups = FRESH) => {
  const { runner, calls } = fakeRunner(answers);
  const lines = [];
  const code = run(argv, {
    runner,
    listBackups: () => backups,
    listMigrations: () => [D, A, B],
    readKnown: () => KNOWN,
    now: NOW,
    log: (l) => lines.push(l),
    lifecycle: 'db:push:main',
  });
  return { code, calls: calls.map((c) => c.key), interactive: calls.filter((c) => c.interactive).map((c) => c.key), out: lines.join('\n') };
};

describe('parseArgs', () => {
  // The push names its migrations by file name or path; --include-all and --accept-overlap=<file>:<later file> are its
  // flags.
  it('reads migration files, --include-all and the accepted overlap pairs', () => {
    expect(parseArgs([`supabase/migrations/${A}`, B, '--include-all'])).toEqual({ files: [A, B], includeAll: true, accepted: [] });
    expect(parseArgs([A])).toEqual({ files: [A], includeAll: false, accepted: [] });
    expect(parseArgs([A, `--accept-overlap=${A}:${B}`])).toEqual({ files: [A], includeAll: false, accepted: [`${A}:${B}`] });
  });

  // No file, a file that is no migration, any other flag, a malformed pair, or a pair whose first file is not pushed is
  // refused before anything runs.
  it('refuses no file, a non-migration, other flags and stray or malformed pairs', () => {
    expect(parseArgs([]).error).toBeDefined();
    expect(parseArgs(['notes.txt']).error).toBeDefined();
    expect(parseArgs([A, '--yes']).error).toBeDefined();
    expect(parseArgs([A, `--accept-overlap=${B}:${A}`]).error).toContain('does not apply');
    expect(parseArgs([A, `--accept-overlap=${A}`]).error).toBeDefined();
    expect(parseArgs([A, '--accept-overlap=*']).error).toBeDefined();
  });
});

describe('dryRunFiles', () => {
  // The files the dry run lists, or [] when main is up to date; null when its words can't be read.
  it('reads the dry run list', () => {
    expect(dryRunFiles(dryRun(A, B))).toEqual([A, B]);
    expect(dryRunFiles('Dry run: the main project is up to date. Nothing would be pushed.\n')).toEqual([]);
    expect(dryRunFiles('something else')).toBeNull();
  });
});

// The Remote column of `supabase migration list` is what MAIN holds, in each shape the CLI prints (the shared reader of
// db:push:test). Anything it cannot read gives null, never [] (review of PR 1434, finding 1).
describe('appliedVersions', () => {
  // The plain table.
  it('reads the Remote column of the table', () => {
    expect(appliedVersions(MIGRATION_LIST)).toEqual(['20261212090000', '20261212095000', '20261212100000']);
  });

  // The table with each value in backticks (seen on the PC on 6 Dec, where every version was missed).
  it('reads a table whose values are in backticks', () => {
    const ticked = MIGRATION_LIST.replace(/(\d{14})/g, '`$1`').replace(/\| {16}\|/g, '| `` |');
    expect(appliedVersions(ticked)).toEqual(['20261212090000', '20261212095000', '20261212100000']);
  });

  // The JSON line the CLI prints outside an interactive terminal.
  it('reads the JSON line', () => {
    const json = JSON.stringify({
      migrations: [
        { local: '20261212090000', remote: '20261212090000', time: 'x' },
        { local: '20261212110000', remote: '', time: '' },
      ],
    });
    expect(appliedVersions(`Connecting...\n${json}\n`)).toEqual(['20261212090000']);
  });

  // No table, a table with no applied row, a row it cannot read, or a list without a pushed file: null.
  it('gives null for what it cannot read, an empty list, or one without a pushed file', () => {
    expect(appliedVersions('Connecting to remote database...\nerror')).toBe(null);
    expect(appliedVersions(MIGRATION_LIST.split('\n').slice(0, 3).join('\n'))).toBe(null);
    expect(appliedVersions(`${MIGRATION_LIST}\n   soon | later | x`)).toBe(null);
    expect(appliedVersions(MIGRATION_LIST, [B])).toBe(null);
    expect(appliedVersions(MIGRATION_LIST, [A])).toHaveLength(3);
  });
});

// Dungeon maps retro, finding 7: the push of 19 Dec reported 118 advisor warnings where there had been 108, and nobody
// read the 10 new names. The report names each finding not on the committed known list, by level, name and object.
describe('new advisor findings', () => {
  const bog = FINDING('function_search_path_mutable', 'WARN', 'public', 'bog_lurker');
  const lantern = FINDING('function_search_path_mutable', 'WARN', 'public', 'lantern_warden');
  const project = { name: 'auth_leaked_password_protection', level: 'WARN', detail: 'Leaked password protection is off' };

  // The object is tried in order: schema.name, then the metadata's entity, then the detail. Each pair below has both
  // arms, so the first one wins (CLAUDE.md: rules tried in order each need a test where they differ). A line break in
  // the detail becomes a space, so a report line stays one line.
  it('keys a finding by its name and object, trying schema.name, then entity, then detail', () => {
    expect(findingKey(bog)).toEqual({ name: 'function_search_path_mutable', object: 'public.bog_lurker' });
    expect(findingKey({ name: 'x', metadata: { schema: 'public', name: 'mossy_tower', entity: 'Auth' }, detail: 'd' }).object).toBe('public.mossy_tower');
    expect(findingKey({ name: 'x', metadata: { entity: 'Auth' }, detail: 'd' }).object).toBe('Auth');
    expect(findingKey(project)).toEqual({ name: 'auth_leaked_password_protection', object: 'Leaked password protection is off' });
    expect(findingKey({ name: 'x', detail: 'two\nlines' }).object).toBe('two lines');
  });

  // Same name on another object is new: the known list holds name and object, not name alone.
  it('finds those not on the known list, by name and object', () => {
    const { fresh, gone } = newFindings([bog, lantern, project], [findingKey(bog), findingKey(project)]);
    expect(fresh.map(({ item }) => item)).toEqual([lantern]);
    expect(gone).toEqual([]);
  });

  // Two findings on one object (a function with two signatures) and one known entry: both are named, with the counts
  // and each one's detail, so the second is not hidden behind the first and the two can be told apart (review of PR
  // 1449, finding 1; delta review, nit 3). Two known entries cover both.
  it('names every finding of a key found more often than it is known, with its detail', () => {
    const one = { ...bog, detail: 'bog_lurker(a)' };
    const two = { ...bog, detail: 'bog_lurker(a, b)' };
    expect(newFindingLines([one, two], () => [findingKey(bog)])).toEqual([
      '    New since the known list: 2. Read each; add the accepted ones to scripts/advisors-known.json:',
      '    WARN function_search_path_mutable public.bog_lurker (2 found, 1 known): bog_lurker(a)',
      '    WARN function_search_path_mutable public.bog_lurker (2 found, 1 known): bog_lurker(a, b)',
    ]);
    expect(newFindingLines([one, two], () => [findingKey(bog), findingKey(bog)])).toEqual(['    New since the known list: none.']);
  });

  // With a known list: only the new ones are named, with their count; none new says so; a known entry with no finding is
  // named as spare, so the list can be pruned (review of PR 1449, nit 5).
  it('names only the new findings, with their count, and a known entry no longer found', () => {
    expect(newFindingLines([bog, lantern], () => [findingKey(bog)])).toEqual([
      '    New since the known list: 1. Read each; add the accepted ones to scripts/advisors-known.json:',
      '    WARN function_search_path_mutable public.lantern_warden',
    ]);
    expect(newFindingLines([bog], () => [findingKey(bog), findingKey(project)])).toEqual([
      '    New since the known list: none.',
      '    On the known list more often than found: 1. Take the spare entries off:',
      '    auth_leaked_password_protection Leaked password protection is off (0 found, 1 known): take 1 off',
    ]);
  });

  // A key known twice and found once is named as spare too: left on the list, the spare entry would hide a later new
  // finding with the same name and object. The sequence: two accepted, one fixed, then a different one comes back
  // (delta review of PR 1449, finding 1).
  it('names a known key held more often than it is found, so it cannot hide a later finding', () => {
    const known = () => [findingKey(bog), findingKey(bog)];
    expect(newFindingLines([bog], known)).toEqual([
      '    New since the known list: none.',
      '    On the known list more often than found: 1. Take the spare entries off:',
      '    function_search_path_mutable public.bog_lurker (1 found, 2 known): take 1 off',
    ]);
    // Pruned to one entry, the finding that comes back on that object is named.
    const back = { ...bog, detail: 'bog_lurker(c)' };
    expect(newFindingLines([bog, back], () => [findingKey(bog)])[0]).toBe('    New since the known list: 2. Read each; add the accepted ones to scripts/advisors-known.json:');
  });

  // A known entry typed with a stray space matches its finding: both sides are keyed through the same one-line form.
  it('matches a known entry with stray spaces', () => {
    expect(newFindingLines([bog], () => [{ name: ' function_search_path_mutable', object: 'public.bog_lurker  ' }])).toEqual(['    New since the known list: none.']);
  });

  // With no finding at all and a known list, every entry is named as spare.
  it('names every known entry as spare when nothing is found', () => {
    expect(newFindingLines([], () => [findingKey(bog)])).toContain('    function_search_path_mutable public.bog_lurker (0 found, 1 known): take 1 off');
  });

  // While the known list is empty (until the next push fills it), every finding is named, and the line says why; two on
  // one key carry their details, so the first push can tell them apart (delta review of PR 1449, round 2, nit 1). With
  // no finding at all, it says so.
  it('names every finding while the known list is empty, with details where two share a key', () => {
    const lines = newFindingLines([bog, project], () => []);
    expect(lines[0]).toBe('    The known list (scripts/advisors-known.json) is empty: all 2 below. Add the accepted ones after reading them.');
    expect(lines.slice(1)).toEqual(['    WARN function_search_path_mutable public.bog_lurker', '    WARN auth_leaked_password_protection Leaked password protection is off']);
    const twins = newFindingLines([{ ...bog, detail: 'bog_lurker(a)' }, { ...bog, detail: 'bog_lurker(a, b)' }], () => []);
    expect(twins.slice(1)).toEqual([
      '    WARN function_search_path_mutable public.bog_lurker: bog_lurker(a)',
      '    WARN function_search_path_mutable public.bog_lurker: bog_lurker(a, b)',
    ]);
    expect(newFindingLines([], () => [])).toEqual(['    No finding to read, and the known list is empty.']);
  });

  // A finding keyed by its detail does not print the detail twice (delta review of PR 1449, round 2, nit 5).
  it('does not repeat a detail that is already the object', () => {
    expect(newFindingLines([project, project], () => [findingKey(project)])).toContain(
      '    WARN auth_leaked_password_protection Leaked password protection is off (2 found, 1 known)',
    );
  });

  // A known list that cannot be read hides nothing: every finding is named, with the reason.
  it('names every finding when the known list cannot be read', () => {
    const lines = newFindingLines([bog], () => {
      throw new Error('Unexpected token');
    });
    expect(lines[0]).toBe('    The known list (scripts/advisors-known.json) was not read (Unexpected token): all 1 below.');
    expect(lines[1]).toBe('    WARN function_search_path_mutable public.bog_lurker');
  });

  // The reader refuses a file that is not a list of { name, object } strings with a plain message, which the report
  // turns into "was not read": a bad entry never throws after the push and loses the report (review of PR 1449, nit 3).
  it('reads the known list, and refuses one that is not a list of name and object', () => {
    const dir = mkdtempSync(join(tmpdir(), 'advisors-known-'));
    try {
      const file = join(dir, 'known.json');
      writeFileSync(file, JSON.stringify([{ name: 'n', object: 'o' }]));
      expect(readKnownAdvisors(file)).toEqual([{ name: 'n', object: 'o' }]);
      writeFileSync(file, '{}');
      expect(() => readKnownAdvisors(file)).toThrow('it is not a JSON list');
      writeFileSync(file, JSON.stringify([{ name: 'n', object: 'o' }, null]));
      expect(() => readKnownAdvisors(file)).toThrow('entry 2 is not { "name": "…", "object": "…" }');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // The committed list starts empty, as the ticket asks, and reads clean, so a bad entry fails the check, not the push.
  it('commits the known list, and it reads clean', () => {
    expect(readKnownAdvisors(KNOWN_ADVISORS)).toEqual([]);
  });
});

describe('advisorCount', () => {
  // The advisor's JSON line gives a count per level (CLI 3.4.0 prints `{"results":[…],"message":"db advisors"}` on
  // stdout); text it cannot read gives null, and the report says so.
  it('counts the advisor findings by level', () => {
    expect(advisorCount(ADVISORS)).toEqual({ total: 3, ERROR: 1, WARN: 2 });
    expect(advisorCount(`${JSON.stringify({ results: [{ level: 'WARN' }], message: 'db advisors' })}\n`)).toEqual({ total: 1, WARN: 1 });
    expect(advisorCount(JSON.stringify({ results: [], message: 'db advisors' }))).toEqual({ total: 0 });
    expect(advisorCount('not json')).toBeNull();
  });

  // The advisor's stderr (such as "No issues found") does not spoil the count: only stdout is read.
  it('reads the count from stdout when stderr has lines', () => {
    const answers = happy({ 'npx supabase db advisors': { status: 0, stdout: `${JSON.stringify({ results: [], message: 'db advisors' })}\n`, output: '{"results":[],"message":"db advisors"}\nNo issues found' } });
    const { out } = go([A], answers);
    expect(out).toContain('Advisors (warn and above): 0\n');
    expect(out).not.toContain('0 ()');
  });
});

describe('run', () => {
  // The whole push in order: backup, pending, dry run, push (with --yes: Francis approved the typed command), types, advisors, report.
  it('runs the steps in order and prints one report', () => {
    const { code, calls, interactive, out } = go([A], happy());
    expect(code).toBe(0);
    expect(calls).toEqual([
      'npm run --silent migrations:pending',
      'npm run --silent db:dry-run',
      'npm run db:push -- --yes',
      'npm run --silent db:types',
      'npx supabase db advisors --linked --output-format json',
      'npx supabase migration list --remote',
    ]);
    // Francis's approval of the typed command is the push's one yes (his ruling, 12 Dec 2026).
    expect(interactive).toEqual(['npm run db:push -- --yes']);
    expect(out).toContain('--- db:push:main report ---');
    expect(out).toContain(`Migrations: ${A}`);
    expect(out).toContain('Advisors (warn and above): 3 (ERROR 1, WARN 2)');
    // The one finding not on the known list is named in the report, under the count.
    expect(out).toContain('5b. Advisors (warn and above): 3 (ERROR 1, WARN 2)\n    New since the known list: 1.');
    expect(out).toContain('    ERROR rls_disabled_in_public');
    expect(out).toContain('--- end of report ---');
  });

  // Only `npm run db:push:main` may run it (third review of #1220): a direct run, or another npm script, runs nothing.
  it('refuses to run unless npm started it as db:push:main', () => {
    for (const lifecycle of [undefined, 'db:push', 'test']) {
      const { runner, calls } = fakeRunner(happy());
      const lines = [];
      expect(run([A], { runner, listBackups: () => FRESH, now: NOW, log: (l) => lines.push(l), lifecycle })).toBe(2);
      expect(calls).toEqual([]);
      expect(lines.join('\n')).toContain('Nothing was run');
    }
  });

  // With nothing pending at all, the report says that, not "no overlap" (third review of #1220).
  it('says when no migration is pending', () => {
    const none = { status: 0, output: 'No migration on a remote branch that origin/main lacks.\n' };
    expect(go([A], happy({ 'npm run --silent migrations:pending': none })).out).toContain('2. migrations:pending: no migration on a remote branch');
  });

  // --include-all goes to the dry run and to the push: CLI 3.4.0 refuses a plain dry run on an out-of-order file.
  it('passes --include-all to the dry run and the push', () => {
    const { calls } = go([A, '--include-all'], happy());
    expect(calls).toContain('npm run --silent db:dry-run -- --include-all');
    expect(calls).toContain('npm run db:push -- --include-all --yes');
  });

  // A failed or unreadable migrations:pending stops too: only a known "none" line lets the push on.
  it('stops when migrations:pending fails or its report is not read', () => {
    for (const answer of [{ status: 1, output: 'git failed' }, { status: 0, output: `${A}  dungeon-turn\n\nOverlap: reworded.\n` }]) {
      const { code, calls, out } = go([A], happy({ 'npm run --silent migrations:pending': answer }));
      expect(code).toBe(1);
      expect(calls).toEqual(['npm run --silent migrations:pending']);
      expect(out).toContain('Stopped at step 2');
    }
    const none = { status: 0, output: 'No migration on a remote branch that origin/main lacks.\n' };
    expect(go([A], happy({ 'npm run --silent migrations:pending': none })).code).toBe(0);
  });

  // Step 1: no full backup from the last 30 minutes stops before any command runs.
  it('stops on a stale backup and runs nothing', () => {
    const { code, calls, out } = go([A], happy(), OLD);
    expect(code).toBe(1);
    expect(calls).toEqual([]);
    expect(out).toContain('npm run db:backup');
    expect(out).toContain('Stopped at step 1');
  });

  // Step 2: an overlap in the pending list stops before the dry run.
  it('stops on an overlap', () => {
    const { code, calls, out } = go([A], happy({ 'npm run --silent migrations:pending': { status: 0, output: PENDING_OVERLAP } }));
    expect(code).toBe(1);
    expect(calls).toEqual(['npm run --silent migrations:pending']);
    expect(out).toContain('Stopped at step 2');
  });

  // Step 2: an overlap pair that names a file this push applies stops the push, and its pair is printed.
  it('stops when an overlap pair names a pushed file', () => {
    const output = `${PENDING_OVERLAP}Pushing it with --include-all applies it after that later one. Read each pair before the push:\n${A}  dungeon-turn  function public.lantern_read  later on main: ${B}\n`;
    const { code, calls, out } = go([A], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(1);
    expect(calls).toEqual(['npm run --silent migrations:pending']);
    expect(out).toContain('Stopped at step 2');
    expect(out).toContain(`${A}  dungeon-turn  function public.lantern_read`);
  });

  // Step 2: overlap pairs only in files this push does not apply (another loop's branch) do not stop it; the report
  // names those files, so the driver of that loop still reads them before its own push.
  it('goes on when every overlap pair names a file outside the push, and reports them', () => {
    const other = '20261211020000_bog_lurker_panels.sql';
    const output = `${A}  dungeon-turn\n${other}  pack-tab\n\nOverlap: a pending migration older than main's newest touches what a later migration on main touches.\nPushing it with --include-all applies it after that later one. Read each pair before the push:\n${other}  pack-tab  function public.lantern_read  later on main: ${B}\n`;
    const { code, calls, out } = go([A], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(0);
    expect(calls).toContain('npm run --silent db:dry-run');
    expect(out).toContain(`overlap only in files this push does not apply: ${other}`);
  });

  // Step 2: a pair that names a pushed file goes on when that exact pair is named with --accept-overlap, and the report
  // prints it (Pack 10a's push 4, 16 Dec 2026: its pairs were expected and read, and the push could not say so).
  it('goes on when every pair naming a pushed file is accepted, and prints the accepted pairs', () => {
    const C = '20261212120000_reed_witch.sql';
    const output = `${PENDING_OVERLAP}Pushing it with --include-all applies it after that later one. Read each pair before the push:\n${A}  dungeon-turn  function public.lantern_read  later on main: ${B}\n${A}  pack-tab  function public.lantern_read  later on main: ${B}\n${A}  dungeon-turn  table public.marsh_rows  later on main: ${C}\n`;
    const { code, calls, out } = go([A, `--accept-overlap=${A}:${B}`, `--accept-overlap=${A}:${C}`], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(0);
    expect(calls).toContain('npm run --silent db:dry-run');
    expect(out).toContain(`overlap pairs read and accepted: ${A}:${B}, ${A}:${C}.`);
  });

  // Step 2: accepting one pair does not accept another pair of the same pushed file: it still stops.
  it('stops when a pair naming a pushed file is not among the accepted ones', () => {
    const C = '20261212120000_reed_witch.sql';
    const output = `${PENDING_OVERLAP}Pushing it with --include-all applies it after that later one. Read each pair before the push:\n${A}  dungeon-turn  function public.lantern_read  later on main: ${B}\n${A}  dungeon-turn  table public.marsh_rows  later on main: ${C}\n`;
    const { code, calls, out } = go([A, `--accept-overlap=${A}:${B}`], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(1);
    expect(calls).toEqual(['npm run --silent migrations:pending']);
    expect(out).toContain('Stopped at step 2');
    expect(out).toContain(`Pairs not accepted: ${A}:${C}.`);
  });

  // Step 2, push 4's own shape: accepted pairs of the pushed files, a pair only in another branch's file, and a typed
  // pair the report does not hold. It goes on, and the report names all three kinds.
  it('goes on with accepted pairs beside another loop\'s pair, and names a typed pair it did not see', () => {
    const C = '20261212120000_reed_witch.sql';
    const other = '20261211060000_bog_lurker_spark.sql';
    const output = `${PENDING_OVERLAP}Read each pair before the push:\n${A}  pack-tab  function public.lantern_read  later on main: ${B}\n${other}  make-give  function private.marsh_facts  later on main: ${C}\n`;
    const { code, calls, out } = go([A, `--accept-overlap=${A}:${B}`, `--accept-overlap=${A}:${C}`], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(0);
    expect(calls).toContain('npm run --silent db:dry-run');
    expect(out).toContain(`overlap pairs read and accepted: ${A}:${B}.`);
    expect(out).toContain(`overlap only in files this push does not apply: ${other}`);
    expect(out).toContain(`Accepted on the command but not in the report: ${A}:${C}.`);
  });

  // Step 2: a pair line the pattern cannot read stops the push, even when every pair it can read is accepted.
  it('stops when a pair line cannot be read, though the readable pairs are accepted', () => {
    const output = `${PENDING_OVERLAP}Read each pair before the push:\n${A}  pack-tab  function public.lantern_read  later on main: ${B}\n${A}  pack-tab  table public.marsh_rows  later on main: odd name.sql\n`;
    const { code, calls, out } = go([A, `--accept-overlap=${A}:${B}`], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(1);
    expect(calls).toEqual(['npm run --silent migrations:pending']);
    expect(out).toContain('Stopped at step 2');
  });

  // Step 2: two pushed files share one later file; accepting the pair of one does not accept the other's.
  it('stops when only one of two pushed files sharing a later file is accepted', () => {
    const output = `${PENDING_OVERLAP}Read each pair before the push:\n${A}  pack-tab  table public.marsh_rows  later on main: ${B}\n${D}  pack-tab  table public.marsh_rows  later on main: ${B}\n`;
    const { code, out } = go([A, D, `--accept-overlap=${A}:${B}`], happy({ 'npm run --silent migrations:pending': { status: 0, output } }));
    expect(code).toBe(1);
    expect(out).toContain(`Pairs not accepted: ${D}:${B}.`);
  });

  // Step 3: the dry run must list exactly the named files: one more, one fewer, or "up to date" stops the push.
  it('stops unless the dry run lists exactly the named files', () => {
    for (const output of [dryRun(A, B), dryRun(), 'Dry run: the main project is up to date. Nothing would be pushed.\n']) {
      const { code, calls, out } = go([A], happy({ 'npm run --silent db:dry-run': { status: 0, output } }));
      expect(code).toBe(1);
      expect(calls).not.toContain('npm run db:push -- --yes');
      expect(out).toContain('Stopped at step 3');
    }
    // After the push, MAIN's list holds B too (the list check below wants every pushed file in it).
    const withB = MIGRATION_LIST.replace('   20261212110000 |                |', '   20261212110000 | 20261212110000 |');
    const list = { status: 0, output: withB, stdout: withB };
    expect(go([B, A], happy({ 'npm run --silent db:dry-run': { status: 0, output: dryRun(A, B) }, 'npx supabase migration list': list })).code).toBe(0);
  });

  // A failed dry run stops too.
  it('stops when the dry run fails', () => {
    const { code, calls, out } = go([A], happy({ 'npm run --silent db:dry-run': { status: 1, output: 'The dry run failed\n--- stderr ---\nthe real cause' } }));
    expect(code).toBe(1);
    expect(calls).not.toContain('npm run db:push -- --yes');
    // The whole output is shown, not its last lines (the cause can sit above them).
    expect(out).toContain('the real cause');
  });

  // Step 4: a push that fails stops before the types and the advisors.
  it('stops when the push fails', () => {
    const { code, calls, out } = go([A], happy({ 'npm run db:push': { status: 1, output: '' } }));
    expect(code).toBe(1);
    expect(calls.at(-1)).toBe('npm run db:push -- --yes');
    expect(out).toContain('Stopped at step 4');
  });

  // Step 5: after the push, a failed db:types or advisor run is reported, not hidden, and the other still runs.
  it('reports a failed db:types and still runs the advisors', () => {
    const { code, calls, out } = go([A], happy({ 'npm run --silent db:types': { status: 1, output: 'error' } }));
    expect(code).toBe(1);
    expect(calls).toContainEqual(expect.stringContaining('advisors'));
    expect(out).toContain('db:types: FAILED');
    expect(out).toContain('git checkout -- src/core/database.types.ts');
    expect(out).toContain('The push is done');
    expect(out).toContain('--- end of report ---');
  });

  // After the push, the report lists the migrations MAIN holds, one file name a line, indented (not fenced: the report
  // is pasted back inside a code block), so the driver saves it to grimoire-notes memory/main-db.md (dungeon maps
  // retro, finding 1: no cloud thread could read MAIN's list, and STATUS said DM-C was on MAIN when it was not). A stamp
  // with no local file is listed by its stamp; a file only local is left out.
  it('lists the migrations MAIN holds after the push, one name a line', () => {
    const { code, out } = go([A], happy());
    expect(code).toBe(0);
    expect(out).toContain("5c. MAIN's applied migrations: 3, one a line below. Save them to grimoire-notes memory/main-db.md:");
    expect(out).toContain([`    ${D}`, '    20261212095000', `    ${A}`].join('\n'));
    expect(out).not.toContain(B);
    expect(out).not.toContain('```');
    expect(out.indexOf('5c.')).toBeLessThan(out.indexOf('--- end of report ---'));
  });

  // A list that fails is reported FAILED with its exit; one it cannot read is reported "not read". Both name the
  // command to re-run, and the push still counts as done.
  it('reports a migration list that fails, or that it cannot read', () => {
    const failed = go([A], happy({ 'npx supabase migration list': { status: 1, output: 'not linked' } }));
    expect(failed.code).toBe(1);
    expect(failed.out).toContain("5c. MAIN's applied migrations: FAILED (exit 1), output above. Re-run: npx supabase migration list --remote");
    expect(failed.out).toContain('The push is done');
    const unread = go([A], happy({ 'npx supabase migration list': { status: 0, output: 'something else', stdout: 'something else' } }));
    expect(unread.code).toBe(1);
    expect(unread.out).toContain("5c. MAIN's applied migrations: not read (or it lacks a file this push applied)");
    expect(unread.out).toContain('The push is done');
  });

  // A list that lacks a file the push just applied is a misread: it is never saved as MAIN's (review of PR 1434, 1).
  it('reports as not read a list that lacks a file this push applied', () => {
    const { code, out } = go([B], happy({ 'npm run --silent db:dry-run': { status: 0, output: dryRun(B) } }));
    expect(code).toBe(1);
    expect(out).toContain('not read (or it lacks a file this push applied)');
    expect(out).not.toContain('one a line below');
  });
});
