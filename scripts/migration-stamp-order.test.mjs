// Tests for scripts/migration-stamp-order.mjs (retro of the magic loop, #670, change 4). Purposes, as sentences:
// - A new migration (on disk, on no remote branch) whose stamp is newer than every migration on every remote branch,
//   origin/main included, passes.
// - One older than, or equal to, a migration on another remote branch is refused, and the message names the file, its
//   stamp, and the newest stamp with its file and branch.
// - One older than the newest on origin/main is refused too.
// - A migration already on a remote branch (pushed: maybe applied to the test project, so never renamed) is not
//   checked again, even when a newer one has since reached another branch.
// - With no origin/main (a fresh CI checkout of a pull request), the check passes with a note: it has nothing to
//   compare with.
// - Inside a git hook (GIT_DIR and GIT_INDEX_FILE exported), it reads the repository at cwd, not the hook's.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { APPLIED_EXCEPTIONS } from './migration-applied-exceptions.mjs';
import { run } from './migration-stamp-order.mjs';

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

/** Writes the named migration files (empty SQL) into the working tree. */
function write(...names) {
  mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
  for (const name of names) writeFileSync(path.join(repo, 'supabase/migrations', name), '-- invented\n');
}

/** Commits the named migration files on the current branch. */
function commit(...names) {
  write(...names);
  git('add', '.');
  git('commit', '-q', '-m', `add ${names.join(' ')}`);
}

/** Points refs/remotes/origin/<branch> at the current commit, as a fetch would. */
function asRemote(branch) {
  git('update-ref', `refs/remotes/origin/${branch}`, 'HEAD');
}

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'migration-stamp-order-'));
  git('init', '-q', '-b', 'main');
  commit('20261101000000_lantern_wardens.sql');
  asRemote('main');
  git('checkout', '-q', '-b', 'bog-lurker');
  commit('20261120000000_bog_lurker.sql');
  asRemote('bog-lurker');
  git('checkout', '-q', 'main');
  git('checkout', '-q', '-b', 'mossy-tower');
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

/** The lines the check prints on stderr (the problems), through run(), as the hook and the quick check call it. */
function stampProblems({ cwd }) {
  const lines = [];
  run({ cwd, log: () => {}, error: (line) => lines.push(line) });
  return lines;
}

describe('the problems it prints', () => {
  it('passes a new migration newer than every remote one', () => {
    write('20261125000000_mossy_tower.sql');
    expect(stampProblems({ cwd: repo })).toEqual([]);
  });

  it('refuses a new migration older than, or equal to, one on another remote branch, naming both stamps and the branch', () => {
    write('20261110000000_mossy_tower.sql', '20261120000000_reed_gate.sql');
    expect(stampProblems({ cwd: repo })).toEqual([
      'supabase/migrations/20261110000000_mossy_tower.sql: its stamp 20261110000000 is not newer than 20261120000000 (20261120000000_bog_lurker.sql on origin/bog-lurker). Give it a stamp newer than 20261120000000 before you push it.',
      'supabase/migrations/20261120000000_reed_gate.sql: its stamp 20261120000000 is not newer than 20261120000000 (20261120000000_bog_lurker.sql on origin/bog-lurker). Give it a stamp newer than 20261120000000 before you push it.',
    ]);
  });

  it("refuses a new migration older than origin/main's newest", () => {
    git('checkout', '-q', 'main');
    commit('20261130000000_mire_bell.sql');
    asRemote('main');
    git('checkout', '-q', 'mossy-tower');
    write('20261125000000_mossy_tower.sql');
    expect(stampProblems({ cwd: repo })).toEqual([
      'supabase/migrations/20261125000000_mossy_tower.sql: its stamp 20261125000000 is not newer than 20261130000000 (20261130000000_mire_bell.sql on origin/main). Give it a stamp newer than 20261130000000 before you push it.',
    ]);
  });

  it('does not check again a migration already on a remote branch', () => {
    commit('20261115000000_mossy_tower.sql');
    asRemote('mossy-tower');
    git('checkout', '-q', 'bog-lurker');
    commit('20261128000000_bog_lurker_two.sql');
    asRemote('bog-lurker');
    git('checkout', '-q', 'mossy-tower');
    expect(stampProblems({ cwd: repo })).toEqual([]);
  });

  // Purpose: a migration named on the ruled list (applied to the test project before its branch was pushed) passes,
  // and only that one: another old file beside it is still refused.
  it('lets through a migration on the ruled list, and only that one', () => {
    write('20261110000000_mossy_tower.sql', '20261111000000_mossy_tower_two.sql');
    const lines = [];
    const code = run({ cwd: repo, log: () => {}, error: (line) => lines.push(line), exceptions: new Map([['20261110000000', 'ruled']]) });
    expect(code).toBe(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/20261111000000_mossy_tower_two\.sql/);
  });

  // Purpose: the list holds exactly the files Francis ruled on, and each reason names the ruling.
  it('names only the migrations Francis let through: KG-2 on 2026-12-11, #2469 on 2026-12-29, the book text files, #1862 and the larger portrait copy on 2026-12-30, the two weather rolls files, the creation record and the four Place page files on 2026-12-31', () => {
    expect([...APPLIED_EXCEPTIONS.keys()]).toEqual([
      '20261211080000',
      '20261211090000',
      '20261211100000',
      '20270102000450',
      '20270102000190',
      '20270102000250',
      '20270102000320',
      '20270102000580',
      '20270102000620',
      '20270102000920',
      '20270102001540',
      '20270102001550',
      '20270102001560',
      '20270102001570',
      '20270102001571',
      '20270102001572',
      '20270102001573',
    ]);
    const reasons = [...APPLIED_EXCEPTIONS.values()];
    for (const reason of reasons.slice(0, 3)) expect(reason).toMatch(/Francis, card 2026-12-11/);
    expect(reasons[3]).toMatch(/Francis, card 2026-12-29/);
    for (const reason of reasons.slice(4, 8)) expect(reason).toMatch(/Francis, message 2026-12-30/);
    for (const reason of reasons.slice(8, 10)) expect(reason).toMatch(/Francis, card 2026-12-30/);
    for (const reason of reasons.slice(10)) expect(reason).toMatch(/Francis, card 2026-12-31/);
  });

  it('a file removed from the working tree is not checked', () => {
    write('20261110000000_mossy_tower.sql');
    unlinkSync(path.join(repo, 'supabase/migrations/20261110000000_mossy_tower.sql'));
    expect(stampProblems({ cwd: repo })).toEqual([]);
  });
});

describe('run', () => {
  it('exits 1 and prints each problem; exits 0 when there is none', () => {
    const lines = [];
    write('20261125000000_mossy_tower.sql');
    expect(run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line) })).toBe(0);
    write('20261110000000_reed_gate.sql');
    expect(run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line) })).toBe(1);
    expect(lines.at(-1)).toContain('20261110000000_reed_gate.sql: its stamp 20261110000000');
  });

  it('passes with a note when there is no origin/main to compare with', () => {
    git('update-ref', '-d', 'refs/remotes/origin/main');
    write('20261010000000_mossy_tower.sql');
    const lines = [];
    expect(run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line) })).toBe(0);
    expect(lines).toEqual(['Migration stamp order: no origin/main here (run git fetch origin), so nothing to compare with.']);
  });

  it('reads the repository at cwd even inside a git hook', () => {
    write('20261110000000_mossy_tower.sql');
    const saved = { GIT_DIR: process.env.GIT_DIR, GIT_INDEX_FILE: process.env.GIT_INDEX_FILE };
    process.env.GIT_DIR = path.join(tmpdir(), 'not-this-repo.git');
    process.env.GIT_INDEX_FILE = path.join(tmpdir(), 'not-this-index');
    try {
      expect(stampProblems({ cwd: repo })).toHaveLength(1);
    } finally {
      for (const [name, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
      }
    }
  });
});
