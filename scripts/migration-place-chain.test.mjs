// Tests for scripts/migration-place-chain.mjs (retro of the Scene build, #2235). Purposes, as sentences:
// - A call of private.place_chain is refused with its line, and the words name private.place_chain_whole.
// - private.place_chain_whole, a call in a comment, and the function's own definition and grants pass.
// - A "-- place-chain-ok: <reason>" comment allows the one call it stands above or beside; with no reason it allows
//   nothing. (How far a marker reaches is tested in scripts/migration-btrim.test.mjs, which shares that code.)
// - It checks a new migration and refuses it (exit 1), but not one on main; with no origin/main it passes with a note.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { fileProblems, placeChainCalls, run } from './migration-place-chain.mjs';

const FILE = 'supabase/migrations/20261210000000_bog_lurker.sql';
const CALL = 'select * from private.place_chain(v_pack, v_entry);\n';

describe('the calls it refuses', () => {
  it('refuses a call, in any case, with its line and the other function to use', () => {
    expect(placeChainCalls(`select 1;\n${CALL}select PRIVATE.place_chain (a, b);\n`)).toEqual([2, 3]);
    const [problem] = fileProblems(FILE, CALL);
    expect(problem).toContain(`${FILE}:1: private.place_chain()`);
    expect(problem).toContain('private.place_chain_whole()');
  });

  it('lets the whole chain, a comment, and the function\'s own definition and grants through', () => {
    const sql =
      'select * from private.place_chain_whole(v_pack, v_entry);\n-- as private.place_chain(pack, entry) does\n' +
      'create or replace function private.place_chain(pack uuid, entry_id text)\nreturns text language sql as $$ select 1 $$;\n' +
      'drop function if exists private.place_chain(uuid, text);\n' +
      'revoke execute on function private.place_chain(uuid, text) from public, anon, authenticated;\n';
    expect(fileProblems(FILE, sql)).toEqual([]);
  });

  it('lets a call through under a comment with a reason, and only that call', () => {
    expect(fileProblems(FILE, `-- place-chain-ok: players are sent these places\n${CALL}`)).toEqual([]);
    expect(fileProblems(FILE, `-- place-chain-ok: players are sent these places\n${CALL}${CALL}`)).toHaveLength(1);
  });

  it('lets nothing through under a comment with no reason, and says so', () => {
    const problems = fileProblems(FILE, `-- place-chain-ok:\n${CALL}`);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('"-- place-chain-ok:" needs a reason');
  });
});

describe('which migrations it checks', () => {
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  let repo;
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
  const write = (name) => writeFileSync(path.join(repo, 'supabase/migrations', name), CALL);
  const problems = () => {
    const lines = [];
    const code = run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line) });
    return { code, lines };
  };

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'migration-place-chain-'));
    git('init', '-q', '-b', 'main');
    mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
    write('20261101000000_lantern_wardens.sql');
    git('add', '.');
    git('commit', '-qm', 'main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('refuses a new migration, but not the one on main', () => {
    expect(problems()).toEqual({ code: 0, lines: [] });
    write('20261210000000_mossy_tower.sql');
    const { code, lines } = problems();
    expect(code).toBe(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^supabase\/migrations\/20261210000000_mossy_tower\.sql:1: private\.place_chain\(\)/);
  });

  it('passes with a note when there is no origin/main', () => {
    git('update-ref', '-d', 'refs/remotes/origin/main');
    write('20261210000000_mossy_tower.sql');
    const { code, lines } = problems();
    expect(code).toBe(0);
    expect(lines[0]).toMatch(/no origin\/main here/);
  });
});
