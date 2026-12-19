// Tests for npm run migrations:clash (scripts/migrations-pending.mjs; retro of the takeover, 11 Dec 2026, finding 2).
// Purposes, as sentences:
// - Two pending migrations on different branches that replace the same function are listed as a clash, and it exits 1.
// - A migration that calls a function another branch's migration redefines is listed as a clash ("called").
// - Two branches where one holds the other's migration (a ticket on its integration branch) are not a clash.
// - A branch whose pending files another branch also holds is left out of the comparison when no branch is named.
// - Each file in the report names every remote branch that holds it.
// - With no clash, it says so and exits 0; an unknown branch or a flag exits 2.
// - A function's own definition is not read as a call of it; a comment is not read at all.
// - A trigger's "execute function x()" is a call of x, and a quoted schema or name is read as the same function.
// - Each branch left out of the comparison is named with the branch that holds its pending files.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { pendingMigrations } from './migrations-pending.mjs';
import { callsFunction, clashBranches, clashes, runClash } from './migrations-clash.mjs';

const env = withoutGitVariables(process.env, {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
});

let repo;
const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });

function write(name, sql) {
  mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
  writeFileSync(path.join(repo, 'supabase/migrations', name), sql);
  git('add', '.');
  git('commit', '-q', '-m', `add ${name}`);
}
const asRemote = (branch) => git('update-ref', `refs/remotes/origin/${branch}`, 'HEAD');

const LIBRARY = (body) =>
  `create or replace function public.lantern_library(c uuid) returns setof int language sql as $$ ${body} $$;\n`;

beforeAll(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'migrations-clash-'));
  git('init', '-q', '-b', 'main');
  write('20261101000000_start.sql', 'create table public.lanterns (id int);\n');
  asRemote('main');
  // Two loops each replace public.lantern_library: the clash.
  git('checkout', '-q', '-b', 'wick-loop');
  write('20261110000000_wick_reads.sql', LIBRARY('select 1'));
  asRemote('wick-loop');
  // A ticket branch of wick-loop, already merged into it: its pending file is on wick-loop too.
  git('checkout', '-q', '-b', 'wick-ticket-done', 'main');
  write('20261110000000_wick_reads.sql', LIBRARY('select 1'));
  asRemote('wick-ticket-done');
  // A ticket branch on top of wick-loop with one more migration: holds wick-loop's file, so no clash with it.
  git('checkout', '-q', '-b', 'wick-ticket-next', 'wick-loop');
  write('20261112000000_wick_more.sql', LIBRARY('select 2'));
  asRemote('wick-ticket-next');
  git('checkout', '-q', '-b', 'oil-loop', 'main');
  write(
    '20261111000000_oil_reads.sql',
    '-- public.wick_secret(1) in a comment is not a call\n' + LIBRARY('select 3') + 'create or replace function private.oil_secret(x int) returns int language sql as $$ select x $$;\n',
  );
  asRemote('oil-loop');
  // A third loop calls private.oil_secret, which oil-loop redefines, and touches nothing oil-loop touches.
  git('checkout', '-q', '-b', 'smoke-loop', 'main');
  write('20261113000000_smoke.sql', 'create or replace function public.smoke(x int) returns int language sql as $$ select private.oil_secret(x) $$;\n');
  asRemote('smoke-loop');
  // A loop that clashes with nobody.
  git('checkout', '-q', '-b', 'moss-loop', 'main');
  write('20261114000000_moss.sql', 'create table public.moss (id int);\n');
  asRemote('moss-loop');
  git('checkout', '-q', 'main');
});

afterAll(() => {
  if (repo) rmSync(repo, { recursive: true, force: true });
});

describe('clashBranches', () => {
  it('leaves out a branch whose pending files another branch holds; keeps the first by name on a tie', () => {
    const { branches, dropped } = clashBranches(pendingMigrations({ cwd: repo }));
    expect(branches).toEqual(['moss-loop', 'oil-loop', 'smoke-loop', 'wick-ticket-next']);
    expect(dropped).toEqual([
      { branch: 'wick-loop', heldBy: 'wick-ticket-next' },
      { branch: 'wick-ticket-done', heldBy: 'wick-ticket-next' },
    ]);
  });

  it('takes the named branches, and refuses a branch with no pending migration', () => {
    const pending = pendingMigrations({ cwd: repo });
    expect(clashBranches(pending, ['wick-loop', 'oil-loop'])).toEqual({ branches: ['wick-loop', 'oil-loop'], dropped: [] });
    expect(clashBranches(pending, ['no-such-loop'])).toHaveProperty('error');
  });
});

describe('clashes', () => {
  it('lists a shared function and a called one, names every branch that holds each file, and skips included pairs', () => {
    const pending = pendingMigrations({ cwd: repo });
    const found = clashes(pending, ['wick-loop', 'wick-ticket-next', 'oil-loop', 'smoke-loop', 'moss-loop'], { cwd: repo });
    expect(found).toEqual([
      {
        object: 'function private.oil_secret, called',
        a: { file: '20261111000000_oil_reads.sql', branches: ['oil-loop'] },
        b: { file: '20261113000000_smoke.sql', branches: ['smoke-loop'] },
      },
      {
        object: 'function public.lantern_library',
        a: { file: '20261110000000_wick_reads.sql', branches: ['wick-loop', 'wick-ticket-done', 'wick-ticket-next'] },
        b: { file: '20261111000000_oil_reads.sql', branches: ['oil-loop'] },
      },
      {
        object: 'function public.lantern_library',
        a: { file: '20261111000000_oil_reads.sql', branches: ['oil-loop'] },
        b: { file: '20261112000000_wick_more.sql', branches: ['wick-ticket-next'] },
      },
    ]);
    // wick-ticket-next holds both wick files, so they are not a clash with each other.
    expect(found.some((c) => c.a.file === '20261110000000_wick_reads.sql' && c.b.file === '20261112000000_wick_more.sql')).toBe(false);
  });
});

describe('callsFunction', () => {
  it('finds a call with or without the schema, and not the definition, a longer name or a comment', () => {
    expect(callsFunction('select private.oil_secret(1);', 'private.oil_secret')).toBe(true);
    expect(callsFunction('select oil_secret (1);', 'private.oil_secret')).toBe(true);
    expect(callsFunction('create or replace function private.oil_secret(x int) returns int;', 'private.oil_secret')).toBe(false);
    expect(callsFunction('select private.oil_secret_two(1);', 'private.oil_secret')).toBe(false);
    expect(callsFunction('select other.oil_secret(1);', 'private.oil_secret')).toBe(false);
    expect(callsFunction('-- private.oil_secret(1)\nselect 1;', 'private.oil_secret')).toBe(false);
  });

  it("reads a trigger's execute function as a call, and a quoted schema or name as the same function", () => {
    expect(
      callsFunction('create trigger burn after insert on public.lanterns for each row execute function private.oil_secret();', 'private.oil_secret'),
    ).toBe(true);
    expect(callsFunction('select "private".oil_secret(1);', 'private.oil_secret')).toBe(true);
    expect(callsFunction('select "private"."oil_secret"(1);', 'private.oil_secret')).toBe(true);
    expect(callsFunction('drop function if exists "private"."oil_secret"(int);', 'private.oil_secret')).toBe(false);
  });
});

describe('runClash', () => {
  it('prints each clash with its files and branches and exits 1', () => {
    const lines = [];
    expect(runClash([], { cwd: repo, log: (l) => lines.push(l) })).toBe(1);
    expect(lines[0]).toBe('Compared 4 branch(es) with pending migrations: moss-loop, oil-loop, smoke-loop, wick-ticket-next.');
    expect(lines[1]).toBe('Left out: wick-loop (its pending files are all on wick-ticket-next).');
    expect(lines.join('\n')).toContain(
      'function public.lantern_library\n  20261110000000_wick_reads.sql  wick-loop, wick-ticket-done, wick-ticket-next\n  20261111000000_oil_reads.sql  oil-loop',
    );
  });

  it('says so and exits 0 when the named branches do not clash', () => {
    const lines = [];
    expect(runClash(['moss-loop', 'wick-loop'], { cwd: repo, log: (l) => lines.push(l) })).toBe(0);
    expect(lines.at(-1)).toMatch(/^Clash: none\./);
  });

  it('exits 2 on a flag or a branch with no pending migration', () => {
    const errors = [];
    expect(runClash(['--all'], { cwd: repo, error: (l) => errors.push(l) })).toBe(2);
    expect(runClash(['no-such-loop'], { cwd: repo, error: (l) => errors.push(l) })).toBe(2);
    expect(errors[0]).toMatch(/^Usage: npm run migrations:clash/);
  });
});
