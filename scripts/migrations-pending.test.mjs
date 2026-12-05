// Tests for scripts/migrations-pending.mjs (retro of loop 7, specs B and C). Purposes, as sentences:
// - A migration a remote branch has and origin/main lacks is listed with its branch; one main has is not.
// - The list is sorted by timestamp, oldest first, across branches, and a file on two branches is listed for each.
// - With --before, only migrations older than the given timestamp (or migration file name) are listed.
// - With none pending, it says so and exits 0; a bad argument prints the usage and exits 2.
// - It reads only refs/remotes/origin: a local branch's migration is not listed.
// - Inside a git hook (GIT_DIR and GIT_INDEX_FILE exported), it still reads the repository at cwd, not the hook's.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { parseArgs, pendingMigrations, run, timestampOf } from './migrations-pending.mjs';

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

  it.fails("ignores a hook's GIT_DIR and GIT_INDEX_FILE and reads the repository at cwd", () => {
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
  it('prints "<file>  <branch>" lines and exits 0', () => {
    const lines = [];
    expect(run(['--before', '20261115000000'], { cwd: repo, log: (l) => lines.push(l) })).toBe(0);
    expect(lines).toEqual(['20261110000000_mossy_tower.sql  mossy-tower']);
  });

  it('says so when nothing is pending', () => {
    const lines = [];
    expect(run(['--before', '20261101000000'], { cwd: repo, log: (l) => lines.push(l) })).toBe(0);
    expect(lines).toEqual(['No migration on a remote branch that origin/main lacks before 20261101000000.']);
  });

  it('prints the usage and exits 2 on a bad argument', () => {
    const errors = [];
    expect(run(['--after', 'x'], { cwd: repo, error: (l) => errors.push(l) })).toBe(2);
    expect(errors[0]).toMatch(/^Usage: npm run migrations:pending/);
  });
});

describe('parseArgs and timestampOf', () => {
  it('reads --before and the leading digits of a name', () => {
    expect(parseArgs([])).toEqual({});
    expect(parseArgs(['--before', '20261203100000_x.sql'])).toEqual({ before: '20261203100000_x.sql' });
    expect(parseArgs(['--before'])).toHaveProperty('error');
    expect(parseArgs(['--before', 'soon'])).toHaveProperty('error');
    expect(timestampOf('supabase/migrations/20261203100000_x.sql')).toBe('20261203100000');
  });
});
