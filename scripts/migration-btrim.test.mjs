// Tests for scripts/migration-btrim.mjs (retro of the keep pack gaps loop, finding 1a). Purposes, as sentences:
// - A one-argument btrim call is flagged with its line; a two-argument call, a call in a comment and another schema's
//   btrim are not.
// - Commas inside a nested call or inside quoted text (with '' and E'\'' in it) do not count as arguments.
// - A "-- btrim-ok: <reason>" marker allows one flagged call: on its own line, or on the first line of code after its
//   comment lines, and not further down; CRLF line ends keep it; one with no reason allows nothing and is a problem
//   itself.
// - A `--` or `/*` inside quoted text is text, and a `/*` inside a `--` comment opens nothing.
// - The problem names private.stock_trim.
// - It checks a new migration and refuses it (exit 1), but not one on main; with no origin/main it passes with a note.
// - A migration already pushed is checked again after an edit, and one older than main's newest is checked too (#1730).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { argumentCount, fileProblems, oneArgumentCalls, run } from './migration-btrim.mjs';

describe('the calls it flags', () => {
  it('flags a one-argument btrim with its line, in any case and with pg_catalog', () => {
    const sql = "select 1;\nselect btrim(lantern_id);\nselect BTRIM ( x ) , pg_catalog.btrim(y);\n";
    expect(oneArgumentCalls(sql)).toEqual([2, 3, 3]);
  });

  it('leaves a two-argument call, a call in a comment and another schema\'s btrim alone', () => {
    const sql =
      "select btrim(x, E' \\t\\n');\n-- select btrim(x);\n/* btrim(y)\n btrim(z) */\nselect private.btrim(x);\nselect my_btrim(x);\n";
    expect(oneArgumentCalls(sql)).toEqual([]);
  });

  it('counts commas only at the call\'s own depth and outside quoted text', () => {
    const at = (sql) => argumentCount(sql, sql.indexOf('('));
    expect(at("btrim(coalesce(a, b))")).toBe(1);
    expect(at("btrim(a || ', ' || b)")).toBe(1);
    expect(at("btrim(a || 'it''s, here')")).toBe(1);
    expect(at("btrim(a || E'\\', ')")).toBe(1);
    expect(at("btrim(a, ' ')")).toBe(2);
    expect(at('btrim()')).toBe(0);
    expect(at('btrim(a')).toBeNull();
  });
});

describe('the problems and the marker', () => {
  const FILE = 'supabase/migrations/20261210000000_bog_lurker.sql';

  it('names private.stock_trim in the problem', () => {
    const [problem] = fileProblems(FILE, 'select btrim(x);\n');
    expect(problem).toMatch(/^supabase\/migrations\/20261210000000_bog_lurker\.sql:1: btrim\(\) with one argument/);
    expect(problem).toContain('private.stock_trim');
  });

  it('a marker with a reason allows the next flagged call, and only one', () => {
    const sql = '-- btrim-ok: lantern codes never hold tabs\nselect btrim(a);\nselect btrim(b);\n';
    expect(fileProblems(FILE, sql)).toHaveLength(1);
    expect(fileProblems(FILE, sql)[0]).toContain(':3:');
  });

  it('a marker with no reason allows nothing, and says so', () => {
    const problems = fileProblems(FILE, '-- btrim-ok:\nselect btrim(a);\n');
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain('needs a reason');
  });

  it('a marker below the call does not allow it', () => {
    expect(fileProblems(FILE, 'select btrim(a);\n-- btrim-ok: too late\n')).toHaveLength(1);
  });

  // Review of PR 1277, nit 3: a marker reaches only its own line, or the first line of code after its comment lines; a
  // marker left at the top of a file does not pardon a call further down.
  it('a marker reaches only its own line or the next line of code', () => {
    expect(fileProblems(FILE, 'select btrim(a); -- btrim-ok: codes hold no tabs\n')).toEqual([]);
    expect(fileProblems(FILE, '-- btrim-ok: codes hold no tabs\n-- (a second comment line)\n\nselect btrim(a);\n')).toEqual([]);
    const far = '-- btrim-ok: codes hold no tabs\nselect 1;\nselect btrim(a);\n';
    expect(fileProblems(FILE, far)).toHaveLength(1);
    expect(fileProblems(FILE, far)[0]).toContain(':3:');
  });

  // Review of PR 1277, nit 2: a file with CRLF line ends keeps its marker.
  it('reads a marker on a CRLF line', () => {
    expect(fileProblems(FILE, '-- btrim-ok: codes hold no tabs\r\nselect btrim(a);\r\n')).toEqual([]);
  });
});

// Review of PR 1277, nit 1: comments are read in one pass that knows quoted text.
describe('comments and quoted text', () => {
  it('reads a call after a `--` inside quotes, and a call after a `--` comment that holds `/*`', () => {
    expect(oneArgumentCalls("select ' -- ' || btrim(a);\n")).toEqual([1]);
    expect(oneArgumentCalls("select btrim(a || '--');\n")).toEqual([1]);
    expect(oneArgumentCalls('-- Types: image/* only\nselect btrim(a);\n-- */\n')).toEqual([2]);
  });

  // Review of PR 1277, delta nit 5: nested block comments, a `--` inside a quoted name, and an E'' string with an
  // escaped quote each keep the reading in step.
  it('reads nested block comments, quoted names and E strings', () => {
    expect(oneArgumentCalls('/* outer /* inner */ btrim(x) */\nselect btrim(a);\n')).toEqual([2]);
    expect(oneArgumentCalls('select "a--b", btrim(a);\n')).toEqual([1]);
    expect(oneArgumentCalls("select E'it\\'s -- ', btrim(a);\n")).toEqual([1]);
  });

  // #2868: an apostrophe in dollar-quoted words opens no quote for what follows them.
  it('reads a comment after dollar-quoted words with an apostrophe as a comment', () => {
    const sql = "comment on table t is $$the GM's lanterns$$;\n-- btrim(x)\nselect $f$ -- btrim(y)\n btrim(a) $f$;\n";
    expect(oneArgumentCalls(sql)).toEqual([4]);
  });

  // #2868: a marker is a comment; the same words in quoted text allow nothing.
  it('takes no marker from quoted text', () => {
    expect(fileProblems('x.sql', "select '-- btrim-ok: only words', btrim(a);\n")).toHaveLength(1);
    expect(fileProblems('x.sql', "select btrim(a), '\n-- btrim-ok: only words', btrim(b);\n")).toHaveLength(2);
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
  const write = (name, text) => {
    mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
    writeFileSync(path.join(repo, 'supabase/migrations', name), text);
  };
  const problems = () => {
    const lines = [];
    const code = run({ cwd: repo, log: (line) => lines.push(line), error: (line) => lines.push(line) });
    return { code, lines };
  };
  const TRIM = 'select btrim(lantern_id) from public.lanterns;\n';

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'migration-btrim-'));
    git('init', '-q', '-b', 'main');
    write('20261101000000_lantern_wardens.sql', TRIM);
    git('add', '.');
    git('commit', '-qm', 'main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('refuses a new migration, but not the one on main', () => {
    write('20261210000000_mossy_tower.sql', TRIM);
    const { code, lines } = problems();
    expect(code).toBe(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^supabase\/migrations\/20261210000000_mossy_tower\.sql:1: btrim\(\)/);
  });

  it('refuses a pushed migration that a later edit gives a one-argument btrim', () => {
    for (const name of ['20261210000000_mossy_tower.sql', '20261001000000_older_than_main.sql']) write(name, 'select 1;\n');
    git('add', '.');
    git('commit', '-qm', 'ticket');
    git('update-ref', 'refs/remotes/origin/mossy', 'HEAD');
    expect(problems()).toEqual({ code: 0, lines: [] });
    for (const name of ['20261210000000_mossy_tower.sql', '20261001000000_older_than_main.sql']) write(name, TRIM);
    const { code, lines } = problems();
    expect(code).toBe(1);
    expect(lines.map((line) => line.split(':')[0])).toEqual([
      'supabase/migrations/20261001000000_older_than_main.sql',
      'supabase/migrations/20261210000000_mossy_tower.sql',
    ]);
  });

  it('passes with a note when there is no origin/main', () => {
    git('update-ref', '-d', 'refs/remotes/origin/main');
    write('20261210000000_mossy_tower.sql', TRIM);
    expect(problems()).toEqual({
      code: 0,
      lines: ['One-argument btrim in new migrations: no origin/main here (run git fetch origin), so nothing to compare with.'],
    });
  });
});
