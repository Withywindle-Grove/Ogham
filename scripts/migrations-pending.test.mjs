// Tests for scripts/migrations-pending.mjs (retro of loop 7, specs B and C). Purposes, as sentences:
// - A migration a remote branch has and origin/main lacks is listed with its branch; one main has is not.
// - The list is sorted by timestamp, oldest first, across branches, and a file on two branches is listed for each.
// - With --before, only migrations older than the given timestamp (or migration file name) are listed.
// - With none pending, it says so and exits 0; a bad argument prints the usage and exits 2.
// - It reads only refs/remotes/origin: a local branch's migration is not listed.
// - Inside a git hook (GIT_DIR and GIT_INDEX_FILE exported), it still reads the repository at cwd, not the hook's.
// - A pending migration older than main's newest is reported with each object it shares with a later migration on main.
// - Two pending migrations on different branches that touch the same function are reported as a pair, with their
//   branches; a file written on top of another is not, two files one branch holds only by a later merge still are,
//   and grants alone make no pair (keep pack gaps retro, 2; review of PR 1277, Important 1).
// - With --touches <object>, the pending files that touch that object are listed, before the new migration exists.
// - The whole report asks git no more often with thirty more branches than without them (#2295).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { NO_SHARED, objectsTouched, parseArgs, pendingMigrations, run, SHARED, timestampOf } from './migrations-pending.mjs';

// The real git, with each call counted.
vi.mock('node:child_process', async (original) => {
  const real = await original();
  return { ...real, execFileSync: vi.fn(real.execFileSync) };
});

const env = withoutGitVariables(process.env, {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
});

let repo;

function git(...args) {
  return execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
}

/** Commits the named migration files (empty SQL) on the current branch. */
function addMigrations(...names) {
  mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
  for (const name of names) writeFileSync(path.join(repo, 'supabase/migrations', name), '-- invented\n');
  git('add', '.');
  git('commit', '-q', '-m', `add ${names.join(' ')}`);
}

/** Points refs/remotes/origin/<branch> at the current commit, as a fetch would. */
function asRemote(branch) {
  git('update-ref', `refs/remotes/origin/${branch}`, 'HEAD');
}

beforeAll(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'migrations-pending-'));
  git('init', '-q', '-b', 'main');
  addMigrations('20261101000000_lantern_wardens.sql');
  asRemote('main');
  git('checkout', '-q', '-b', 'bog-lurker');
  addMigrations('20261120000000_bog_lurker.sql');
  asRemote('bog-lurker');
  git('checkout', '-q', '-b', 'bog-lurker-two');
  addMigrations('20261125000000_bog_lurker_two.sql');
  asRemote('bog-lurker-two');
  git('checkout', '-q', 'main');
  git('checkout', '-q', '-b', 'mossy-tower');
  addMigrations('20261110000000_mossy_tower.sql');
  asRemote('mossy-tower');
  git('checkout', '-q', 'main');
  git('checkout', '-q', '-b', 'local-only');
  addMigrations('20261105000000_local_only.sql');
  git('checkout', '-q', 'main');
});

afterAll(() => {
  if (repo) rmSync(repo, { recursive: true, force: true });
});

describe('pendingMigrations', () => {
  it('lists each migration a remote branch has and main lacks, oldest first, once per branch', () => {
    expect(pendingMigrations({ cwd: repo })).toEqual([
      { file: '20261110000000_mossy_tower.sql', timestamp: '20261110000000', branch: 'mossy-tower' },
      { file: '20261120000000_bog_lurker.sql', timestamp: '20261120000000', branch: 'bog-lurker' },
      { file: '20261120000000_bog_lurker.sql', timestamp: '20261120000000', branch: 'bog-lurker-two' },
      { file: '20261125000000_bog_lurker_two.sql', timestamp: '20261125000000', branch: 'bog-lurker-two' },
    ]);
  });

  it('with before, lists only the older ones; a migration file name works as the limit', () => {
    const older = pendingMigrations({ cwd: repo, before: '20261120000000' }).map((m) => m.file);
    expect(older).toEqual(['20261110000000_mossy_tower.sql']);
    const byName = pendingMigrations({ cwd: repo, before: '20261125000000_bog_lurker_two.sql' }).map((m) => m.branch);
    expect(byName).toEqual(['mossy-tower', 'bog-lurker', 'bog-lurker-two']);
  });

  it("ignores a hook's GIT_DIR and GIT_INDEX_FILE and reads the repository at cwd", () => {
    const other = mkdtempSync(path.join(tmpdir(), 'migrations-pending-other-'));
    const saved = { GIT_DIR: process.env.GIT_DIR, GIT_INDEX_FILE: process.env.GIT_INDEX_FILE };
    try {
      execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: other, env });
      process.env.GIT_DIR = path.join(other, '.git');
      process.env.GIT_INDEX_FILE = path.join(other, '.git', 'index');
      expect(pendingMigrations({ cwd: repo })).toHaveLength(4);
    } finally {
      for (const [name, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
      rmSync(other, { recursive: true, force: true });
    }
  });
});

describe('run', () => {
  it('prints "<file>  <branch>" lines, then an empty overlap report and an empty shared report, and exits 0', () => {
    const lines = [];
    expect(run(['--before', '20261115000000'], { cwd: repo, log: (l) => lines.push(l) })).toBe(0);
    expect(lines[0]).toBe('20261110000000_mossy_tower.sql  mossy-tower');
    expect(lines).toContainEqual(expect.stringMatching(/^Overlap: none\./));
    expect(lines.at(-1)).toBe(NO_SHARED);
  });

  it('says so when nothing is pending', () => {
    const lines = [];
    expect(run(['--before', '20261101000000'], { cwd: repo, log: (l) => lines.push(l) })).toBe(0);
    expect(lines).toEqual(['No migration on a remote branch that origin/main lacks before 20261101000000.']);
  });

  // With --main <file> (MAIN's applied list, one name a line, as db:push:main reports it), each pending line says
  // whether MAIN holds it (dungeon maps retro, finding 1: DM-C was pending on a branch and taken to be on MAIN). Two
  // invented pending files, one in the list, as a bare stamp (how the report names a file MAIN holds with no local
  // copy). A prose line that names the other file is not a list line, so it stays "not on MAIN" (review of PR 1434).
  it('marks each pending file on MAIN or not on MAIN with --main', () => {
    const list = path.join(repo, 'main-db.txt');
    writeFileSync(list, "# MAIN, 19 Dec\nNot yet pushed: 20261120000000_bog_lurker.sql\n    20261101000000_lantern_wardens.sql\n    20261110000000\n");
    const lines = [];
    expect(run(['--before', '20261121000000', '--main', list], { cwd: repo, log: (l) => lines.push(l) })).toBe(0);
    expect(lines[0]).toBe('20261110000000_mossy_tower.sql  mossy-tower  on MAIN');
    expect(lines[1]).toBe('20261120000000_bog_lurker.sql  bog-lurker  not on MAIN');
    expect(lines).toContain(`Read against MAIN's list in ${list} (2 applied).`);
    rmSync(list);
  });

  // Without --main, the lines are as before (db:push:main reads them).
  it('leaves the lines unmarked without --main', () => {
    const lines = [];
    run(['--before', '20261121000000'], { cwd: repo, log: (l) => lines.push(l) });
    expect(lines[1]).toBe('20261120000000_bog_lurker.sql  bog-lurker');
  });

  // A list it cannot read, or one with no migration in it, stops with exit 2: no file is called "not on MAIN" on a guess.
  it('exits 2 for a --main list it cannot read or that names no migration', () => {
    const empty = path.join(repo, 'empty.txt');
    writeFileSync(empty, '\n');
    for (const file of [path.join(repo, 'no-such.txt'), empty]) {
      const errors = [];
      expect(run(['--main', file], { cwd: repo, log: () => {}, error: (l) => errors.push(l) })).toBe(2);
      expect(errors.join('\n')).toContain(file);
    }
    rmSync(empty);
  });

  it('prints the usage and exits 2 on a bad argument', () => {
    const errors = [];
    expect(run(['--after', 'x'], { cwd: repo, error: (l) => errors.push(l) })).toBe(2);
    expect(errors[0]).toMatch(/^Usage: npm run migrations:pending/);
  });
});

// Retro of the performance loop, finding 4a: a pending migration stamped older than main's newest is applied out of
// order by --include-all, so the report names each object it touches that a later migration on main also touches.
describe('the overlap report', () => {
  let other;
  function inOther(...args) {
    return execFileSync('git', args, { cwd: other, env, encoding: 'utf8' });
  }
  function write(name, sql) {
    mkdirSync(path.join(other, 'supabase/migrations'), { recursive: true });
    writeFileSync(path.join(other, 'supabase/migrations', name), sql);
    inOther('add', '.');
    inOther('commit', '-q', '-m', `add ${name}`);
  }

  beforeAll(() => {
    other = mkdtempSync(path.join(tmpdir(), 'migrations-overlap-'));
    inOther('init', '-q', '-b', 'main');
    write('20261101000000_start.sql', 'create table public.lanterns (id int);\n');
    inOther('checkout', '-q', '-b', 'slow-loop');
    write(
      '20261105000000_slow_loop.sql',
      '-- create table public.ignored_in_a_comment (id int);\ncreate or replace function private.lantern_fuel(x int) returns int as $$ select x $$ language sql;\nalter table lanterns add column wick int;\n',
    );
    inOther('update-ref', 'refs/remotes/origin/slow-loop', 'HEAD');
    inOther('checkout', '-q', 'main');
    write('20261110000000_fast_fix.sql', 'create or replace function private.lantern_fuel(x int) returns int as $$ select x + 1 $$ language sql;\n');
    write('20261112000000_unrelated.sql', 'create table public.bog_lurkers (id int);\n');
    inOther('update-ref', 'refs/remotes/origin/main', 'HEAD');
  });

  afterAll(() => {
    if (other) rmSync(other, { recursive: true, force: true });
  });

  it('reads the functions, tables, views and triggers a migration creates, replaces, alters or drops, not its comments', () => {
    expect(
      objectsTouched(
        '-- create table nope (id int);\nCREATE OR REPLACE FUNCTION private.fuel(x int) returns int;\nalter table only "Wicks" add column y int;\ncreate view if not exists burning as select 1;\ndrop trigger if exists lit on wicks;',
      ),
    ).toEqual(['function private.fuel', 'table public.wicks', 'trigger lit on public.wicks', 'view public.burning']);
  });

  it('keys triggers and policies by their table, and reads grants and revokes as the grants on an object', () => {
    expect(
      objectsTouched(
        'create trigger log_change after insert on lanterns for each row execute function private.log();\ncreate trigger log_change after insert on public.wicks for each row execute function private.log();\ncreate policy "Members read" on lanterns for select using (true);\ndrop policy if exists keepers_write on public.wicks;\ngrant execute on function private.fuel(uuid) to authenticated;\nrevoke all on table lanterns from anon;',
      ),
    ).toEqual([
      'grants on private.fuel',
      'grants on public.lanterns',
      'policy keepers_write on public.wicks',
      'policy members read on public.lanterns',
      'trigger log_change on public.lanterns',
      'trigger log_change on public.wicks',
    ]);
  });

  it('lists an older pending migration that touches what a later one on main touches, with both files', () => {
    const lines = [];
    expect(run([], { cwd: other, log: (l) => lines.push(l) })).toBe(0);
    expect(lines[0]).toBe('20261105000000_slow_loop.sql  slow-loop');
    expect(lines).toContain(
      '20261105000000_slow_loop.sql  slow-loop  function private.lantern_fuel  later on main: 20261110000000_fast_fix.sql',
    );
    // The table it alters was created earlier on main, and nothing later touches it: no line for it.
    expect(lines.join('\n')).not.toContain('table public.lanterns');
    expect(lines.join('\n')).not.toContain('ignored_in_a_comment');
  });
});

// Retro of the keep pack gaps loop, finding 2: two loops replaced the same function in different migration files, and
// the later push ran over the earlier one. The shared report names each such pair across pending branches.
describe('the shared report', () => {
  let shared;
  function inShared(...args) {
    return execFileSync('git', args, { cwd: shared, env, encoding: 'utf8' });
  }
  function write(name, sql) {
    mkdirSync(path.join(shared, 'supabase/migrations'), { recursive: true });
    writeFileSync(path.join(shared, 'supabase/migrations', name), sql);
    inShared('add', '.');
    inShared('commit', '-q', '-m', `add ${name}`);
  }
  const replaceLibrary = (n) =>
    `create or replace function private.lantern_library(x int) returns int as $$ select x + ${n} $$ language sql;\ngrant execute on function private.lantern_library(int) to authenticated;\n`;

  beforeAll(() => {
    shared = mkdtempSync(path.join(tmpdir(), 'migrations-shared-'));
    inShared('init', '-q', '-b', 'main');
    write('20261101000000_start.sql', replaceLibrary(0));
    inShared('update-ref', 'refs/remotes/origin/main', 'HEAD');
    // One loop's integration branch, and its ticket branch that holds the same file and a later fix to it.
    inShared('checkout', '-q', '-b', 'keep-loop');
    write('20261110000000_keep_secrets.sql', replaceLibrary(1));
    inShared('update-ref', 'refs/remotes/origin/keep-loop', 'HEAD');
    inShared('checkout', '-q', '-b', 'keep-fix');
    write('20261112000000_keep_fix.sql', replaceLibrary(2));
    inShared('update-ref', 'refs/remotes/origin/keep-fix', 'HEAD');
    // Another loop that replaces the same function from main's copy, and grants on it again.
    inShared('checkout', '-q', 'main');
    inShared('checkout', '-q', '-b', 'speed-loop');
    write('20261111000000_speed_library.sql', replaceLibrary(3));
    write('20261111100000_speed_grants.sql', 'grant execute on function private.lantern_library(int) to anon;\n');
    inShared('update-ref', 'refs/remotes/origin/speed-loop', 'HEAD');
    inShared('checkout', '-q', 'main');
  });

  afterAll(() => {
    if (shared) rmSync(shared, { recursive: true, force: true });
  });

  it("lists each pair of files on different branches that touch one function, not one branch's own files", () => {
    const lines = [];
    expect(run([], { cwd: shared, log: (l) => lines.push(l) })).toBe(0);
    const pairs = lines.slice(lines.indexOf(SHARED) + 2);
    expect(pairs).toEqual([
      '  function private.lantern_library: 20261110000000_keep_secrets.sql (keep-fix, keep-loop) and 20261111000000_speed_library.sql (speed-loop)',
      '  function private.lantern_library: 20261111000000_speed_library.sql (speed-loop) and 20261112000000_keep_fix.sql (keep-fix)',
    ]);
    // The grants-only migration makes no pair: every new function has grants.
    expect(pairs.join('\n')).not.toContain('speed_grants');
  });

  // Review of PR 1277, Important 1: before a migration brief the new file is not written, so `--touches <object>` lists
  // the pending files that touch the object the new one will replace. With no schema any schema matches, and a
  // signature is dropped (review of PR 1277, delta Important 1).
  it('lists with --touches each pending file that touches one object, before the new migration exists', () => {
    const want = [
      '  20261110000000_keep_secrets.sql (keep-fix, keep-loop): function private.lantern_library',
      '  20261111000000_speed_library.sql (speed-loop): function private.lantern_library',
      '  20261112000000_keep_fix.sql (keep-fix): function private.lantern_library',
    ];
    for (const object of ['private.lantern_library', 'lantern_library', 'function private.lantern_library(int)']) {
      const lines = [];
      expect(run(['--touches', object], { cwd: shared, log: (l) => lines.push(l) })).toBe(0);
      expect(lines.slice(1), object).toEqual(want);
    }
    const none = [];
    expect(run(['--touches', 'public.lantern_library'], { cwd: shared, log: (l) => none.push(l) })).toBe(0);
    expect(none).toEqual(['Touches public.lantern_library: none. No pending migration on a remote branch touches it.']);
  });

  // Review of PR 1277, delta Important 1: a trigger or a policy is named `<name> on <table>`, with or without the
  // table's schema and the kind word; a policy is row-level security, so a false "none" there is the worst miss.
  it('lists with --touches a trigger and a policy named with or without the schema', () => {
    inShared('checkout', '-q', '-b', 'rls-loop', 'main');
    write(
      '20261113000000_rls.sql',
      'create policy "Players read" on public.places for select using (true);\ncreate trigger log_change after insert on places for each row execute function private.log_change();\n',
    );
    inShared('update-ref', 'refs/remotes/origin/rls-loop', 'HEAD');
    inShared('checkout', '-q', 'main');
    for (const object of ['Players read on public.places', 'Players read on places', 'policy players read on places', 'trigger log_change on places', 'log_change on public.places']) {
      const lines = [];
      expect(run(['--touches', object], { cwd: shared, log: (l) => lines.push(l) })).toBe(0);
      expect(lines.slice(1).join('\n'), object).toContain('20261113000000_rls.sql (rls-loop)');
    }
    const none = [];
    run(['--touches', 'log_change on private.places'], { cwd: shared, log: (l) => none.push(l) });
    expect(none[0]).toContain(': none.');
  });

  // Review of PR 1277, Important 1: two files that met only by a merge, after both were written, are still a pair when
  // one branch now holds both; a file written on top of another (keep_fix on keep_secrets) is not. Runs last: it adds
  // a branch.
  it('still pairs two files that one branch holds only by a later merge', () => {
    inShared('checkout', '-q', '-b', 'joined', 'speed-loop');
    inShared('merge', '-q', '--no-edit', 'keep-loop');
    inShared('update-ref', 'refs/remotes/origin/joined', 'HEAD');
    inShared('checkout', '-q', 'main');
    const lines = [];
    expect(run([], { cwd: shared, log: (l) => lines.push(l) })).toBe(0);
    const pairs = lines.slice(lines.indexOf(SHARED) + 2).join('\n');
    expect(pairs).toContain('20261110000000_keep_secrets.sql (joined, keep-fix, keep-loop) and 20261111000000_speed_library.sql (joined, speed-loop)');
    expect(pairs).not.toMatch(/keep_secrets\.sql \([^)]*\) and 20261112000000_keep_fix/);
  });
});

// #2295: one git call a branch took 5 minutes for 1,900 branches on 27 Dec. Every new branch here holds a pending file
// older than main's newest, one that shares a function with it, so all three reports read each branch.
describe('the number of git calls', () => {
  it('stays the same when thirty more branches hold the pending migration', () => {
    const many = mkdtempSync(path.join(tmpdir(), 'migrations-many-'));
    const inMany = (...args) => execFileSync('git', args, { cwd: many, env, encoding: 'utf8' });
    const write = (name, sql) => {
      mkdirSync(path.join(many, 'supabase/migrations'), { recursive: true });
      writeFileSync(path.join(many, 'supabase/migrations', name), sql);
      inMany('add', '.');
      inMany('commit', '-q', '-m', `add ${name}`);
    };
    const report = () => {
      const lines = [];
      vi.mocked(execFileSync).mockClear();
      expect(run([], { cwd: many, log: (l) => lines.push(l) })).toBe(0);
      return { lines, calls: vi.mocked(execFileSync).mock.calls.length };
    };
    try {
      const fuel = (n) => `create or replace function private.lantern_fuel(x int) returns int as $$ select x + ${n} $$ language sql;\n`;
      inMany('init', '-q', '-b', 'main');
      write('20261101000000_start.sql', fuel(0));
      inMany('checkout', '-q', '-b', 'lantern-00');
      write('20261105000000_lantern.sql', fuel(1));
      inMany('update-ref', 'refs/remotes/origin/lantern-00', 'HEAD');
      inMany('checkout', '-q', 'main');
      write('20261110000000_later.sql', fuel(2));
      inMany('update-ref', 'refs/remotes/origin/main', 'HEAD');
      const one = report();
      for (let i = 1; i <= 30; i++) inMany('update-ref', `refs/remotes/origin/lantern-${String(i).padStart(2, '0')}`, 'lantern-00');
      const all = report();
      expect(one.lines.filter((line) => line.includes('later on main'))).toHaveLength(1);
      expect(all.lines.filter((line) => line.includes('later on main'))).toHaveLength(31);
      expect(all.calls).toBe(one.calls);
    } finally {
      rmSync(many, { recursive: true, force: true });
    }
  });
});

describe('parseArgs and timestampOf', () => {
  it('reads --before and the leading digits of a name', () => {
    expect(parseArgs([])).toEqual({});
    expect(parseArgs(['--before', '20261203100000_x.sql'])).toEqual({ before: '20261203100000_x.sql' });
    expect(parseArgs(['--before'])).toHaveProperty('error');
    expect(parseArgs(['--before', 'soon'])).toHaveProperty('error');
    expect(parseArgs(['--main', 'a.txt', '--before', '20261203100000'])).toEqual({ main: 'a.txt', before: '20261203100000' });
    expect(parseArgs(['--main'])).toHaveProperty('error');
    expect(parseArgs(['--main', 'a.txt', '--main', 'b.txt'])).toHaveProperty('error');
    expect(parseArgs(['--touches', 'x', '--main', 'a.txt'])).toHaveProperty('error');
    for (const inherited of ['constructor', 'toString', '__proto__']) expect(parseArgs([inherited, 'x'])).toHaveProperty('error');
    expect(parseArgs(['--touches', 'public.x'])).toEqual({ touches: 'public.x' });
    expect(timestampOf('supabase/migrations/20261203100000_x.sql')).toBe('20261203100000');
  });
});
