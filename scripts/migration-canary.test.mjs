// Tests for scripts/migration-canary.mjs (#2230). Purposes, as sentences:
// - A migration with a new table and no canary change is refused, and the problem names the table; with a change to any
//   canary file it passes, and with a "-- no-canary: <reason>" line it passes. A line with no reason is refused.
// - A new view, column and function count as a new table does; a private one, and one in a comment, do not.
// - A migration that only replaces a function's body adds no new name and passes.
// - What the file closes to signed-in people passes; a revoke with a later grant back, a revoke from anon alone, or one
//   of a single column does not close it.
// - A migration the base or main holds word for word (a merge brought it) is not the branch's to answer for; in one the
//   branch edits, only the names its old version did not make are refused.
// - A canary change that a merge brought from main does not count as the branch's own.
// - With no changed migration it reads nothing and passes.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { canaryProblems, madeNames, openNames, run } from './migration-canary.mjs';

const OLD = '20261101000000_lantern_wardens.sql';
const NEW = '20261210000000_mossy_tower.sql';
const TABLE = 'create table public.bog_lurkers (id uuid primary key);\n';

describe('the names a migration makes', () => {
  it('finds tables, views, columns and functions in public, and no private or commented one', () => {
    const sql = [
      TABLE,
      'create or replace view public.lurkers_seen as select 1;',
      'alter table public.lanterns\n  add column oil integer,\n  add column if not exists wick text;',
      'create or replace function public.light_lantern(lantern uuid) returns void language sql as $$ select 1 $$;',
      'create table private.lurker_lairs (id uuid);',
      '-- create table public.old_plan (id uuid);',
    ].join('\n');
    expect(madeNames(sql)).toEqual([
      'table bog_lurkers',
      'view lurkers_seen',
      'column lanterns.oil',
      'column lanterns.wick',
      'function light_lantern',
    ]);
  });

  it('leaves out what the file closes to signed-in people', () => {
    expect(openNames(`${TABLE}revoke all on public.bog_lurkers from anon, authenticated;\n`)).toEqual([]);
    const closed = 'create function public.lurk(a uuid, b text) returns void language sql as $$ select 1 $$;\n';
    expect(openNames(`${closed}revoke execute on function public.lurk(uuid, text) from public, anon, authenticated;\n`)).toEqual([]);
  });

  it('keeps one that is granted back, or closed to anon alone', () => {
    expect(
      openNames(`${TABLE}revoke all on public.bog_lurkers from anon, authenticated;\ngrant select on public.bog_lurkers to authenticated;\n`),
    ).toEqual(['table bog_lurkers']);
    expect(openNames(`${TABLE}revoke all on public.bog_lurkers from anon;\n`)).toEqual(['table bog_lurkers']);
    expect(openNames(`${TABLE}revoke select (id) on public.bog_lurkers from authenticated;\n`)).toEqual(['table bog_lurkers']);
  });
});

describe('the problems', () => {
  const problems = (text, canaryChanged = false, old = 'select 1;\n') =>
    canaryProblems({ texts: new Map([[OLD, old], [NEW, text]]), changed: [NEW], canaryChanged });

  it('refuses a new table with no canary change, and passes with one', () => {
    expect(problems(TABLE)).toEqual([expect.stringMatching(/20261210000000_mossy_tower\.sql: .*table bog_lurkers\. No canary/)]);
    expect(problems(TABLE, true)).toEqual([]);
  });

  it('passes with a reason, and refuses a line with none', () => {
    expect(problems(`-- no-canary: the GM alone reads it, by policy\n${TABLE}`)).toEqual([]);
    expect(problems(`-- no-canary:\n${TABLE}`)).toEqual([
      expect.stringContaining('needs a reason after it'),
      expect.stringContaining('table bog_lurkers'),
    ]);
  });

  it("passes a migration that only replaces a function's body", () => {
    const lurk = (n) => `create or replace function public.lurk(a uuid) returns int language sql as $$ select ${n} $$;\n`;
    expect(problems(lurk(2), false, lurk(1))).toEqual([]);
    expect(problems(lurk(2))).toHaveLength(1);
  });
});

describe('the check on a branch', () => {
  let repo;
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: repo,
      encoding: 'utf8',
      env: withoutGitVariables(process.env),
    });
  const write = (file, text) => {
    mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
    writeFileSync(path.join(repo, 'supabase/migrations', file), text);
  };
  const check = (paths, base = 'origin/main') => {
    const lines = [];
    return { code: run(paths, { base, cwd: repo, error: (line) => lines.push(line) }), lines };
  };

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'migration-canary-'));
    git('init', '-q', '-b', 'main');
    write(OLD, 'select 1;\n');
    git('add', '.');
    git('commit', '-qm', 'main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  const migration = `supabase/migrations/${NEW}`;
  const writeTest = (file, text) => {
    mkdirSync(path.join(repo, 'supabase/tests'), { recursive: true });
    writeFileSync(path.join(repo, 'supabase/tests', file), text);
    return `supabase/tests/${file}`;
  };

  it('refuses the new migration, and passes once any canary file is among the changed paths', () => {
    write(NEW, TABLE);
    expect(check([migration]).code).toBe(1);
    for (const file of ['hidden-canary.test.ts', 'hiddenCanaryScene.ts', 'hiddenCanaryLater.ts']) {
      expect(check([migration, writeTest(file, 'a row')])).toEqual({ code: 0, lines: [] });
    }
    expect(check([migration, writeTest('other.test.ts', 'a row')]).code).toBe(1);
  });

  it('leaves out a migration that the base holds word for word, or main', () => {
    write(NEW, TABLE);
    git('add', '.');
    git('commit', '-qm', 'the loop');
    expect(check([migration]).code).toBe(1);
    git('update-ref', 'refs/remotes/origin/bog-loop', 'HEAD');
    expect(check([migration], 'origin/bog-loop').code).toBe(0);
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    expect(check([migration], 'HEAD~1').code).toBe(0);
  });

  it('refuses what an edit adds to a migration the base holds, and names only that', () => {
    write(NEW, TABLE);
    git('add', '.');
    git('commit', '-qm', 'the loop');
    git('update-ref', 'refs/remotes/origin/bog-loop', 'HEAD');
    write(NEW, `${TABLE}alter table public.bog_lurkers add column true_name text;\n`);
    const { code, lines } = check([migration], 'origin/bog-loop');
    expect(code).toBe(1);
    expect(lines[0]).toContain('run it: column bog_lurkers.true_name. No canary');
  });

  it("does not count a canary change that a merge brought from main as the branch's own", () => {
    const canary = writeTest('hiddenCanaryScene.ts', "main's row");
    git('add', '.');
    git('commit', '-qm', 'main moves');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    write(NEW, TABLE);
    expect(check([migration, canary], 'HEAD~1').code).toBe(1);
    writeTest('hiddenCanaryScene.ts', "main's row, and the branch's");
    expect(check([migration, canary], 'HEAD~1').code).toBe(0);
  });

  it('passes with no changed migration', () => {
    expect(check(['src/app/App.tsx'])).toEqual({ code: 0, lines: [] });
  });
});
