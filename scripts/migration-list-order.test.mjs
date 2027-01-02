// Tests for scripts/migration-list-order.mjs (#2868). Purposes, as sentences:
// - Each of jsonb_agg, json_agg, array_agg and string_agg with no "order by" inside the call is flagged with its line.
// - An "order by" of the call's own passes: on one line, over several lines, with distinct and with filter.
// - An order that stands only in a subquery, in a nested call or in a window does not count.
// - A call in a comment or in quoted text is not read; a function's body between dollar signs is, also after
//   dollar-quoted words that hold an apostrophe.
// - A "-- any order: <reason>" comment allows one call, on its line or on the comment line above it; one with no reason
//   allows nothing and says so; one further up, or inside quoted text, allows nothing.
// - The message names the file, the line and both ways to pass.
// - It refuses a new migration (exit 1), but reads neither one on main nor one older than main's newest; with no
//   origin/main it passes with a note; with a list of files it reads those, whatever their age.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutGitVariables } from './git-test-env.mjs';
import { fileProblems, run, unorderedCalls } from './migration-list-order.mjs';

const lines = (sql) => unorderedCalls(sql).map((call) => call.line);

describe('the calls it flags', () => {
  it('flags each of the four list calls with no order, in any case and with pg_catalog', () => {
    const sql =
      "select jsonb_agg(l.name)\nfrom lanterns l;\nselect JSON_AGG (x), array_agg(x);\nselect pg_catalog.string_agg(x, ', ');\n";
    expect(lines('select "pg_catalog".array_agg(x);\n')).toEqual([1]);
    expect(unorderedCalls(sql)).toEqual([
      { line: 1, name: 'jsonb_agg' },
      { line: 3, name: 'json_agg' },
      { line: 3, name: 'array_agg' },
      { line: 4, name: 'string_agg' },
    ]);
  });

  it("leaves another schema's function and a longer name alone", () => {
    expect(lines('select private.array_agg(x), my_array_agg(x), jsonb_agg_sorted(x);\n')).toEqual([]);
  });

  it('passes a call with its own order, on one line or over several', () => {
    expect(lines('select jsonb_agg(l.name order by l.name, l.id);\n')).toEqual([]);
    expect(lines("select jsonb_agg(\n  jsonb_build_object('id', l.id)\n  ORDER\n  BY l.id\n);\n")).toEqual([]);
  });

  it('passes distinct and filter only with an order inside the call', () => {
    expect(lines('select array_agg(distinct x order by x) filter (where x > 0);\n')).toEqual([]);
    expect(
      lines('select array_agg(distinct x);\nselect array_agg(x) filter (where x in (select y from t order by y));\n'),
    ).toEqual([1, 2]);
  });

  it('does not count an order in a subquery, a nested call or a window', () => {
    expect(lines('select jsonb_agg(s.x) from (select x from t order by x) s;\n')).toEqual([1]);
    expect(lines('select jsonb_agg((select y from u order by y limit 1));\n')).toEqual([1]);
    expect(lines('select jsonb_agg(\n  (select array_agg(y order by y) from u)\n);\n')).toEqual([1]);
    expect(lines('select array_agg(x) over (order by y);\n')).toEqual([1]);
  });

  it('flags the inner call alone when only the outer one has an order', () => {
    expect(lines('select jsonb_agg(\n  (select array_agg(y) from u)\n  order by t.id\n);\n')).toEqual([2]);
  });
});

describe('comments and quoted text', () => {
  it('reads no call in a comment or in quoted text', () => {
    const sql =
      "-- jsonb_agg(x)\n/* array_agg(x)\n json_agg(y) */\ncomment on table t is 'made with jsonb_agg(x), the GM''s';\n" +
      "select E'it\\'s array_agg(x)', \"array_agg(x)\";\n";
    expect(lines(sql)).toEqual([]);
  });

  it('does not take an "order by" in a comment or in quoted text for the call\'s own', () => {
    expect(lines('select jsonb_agg(x -- order by x\n);\n')).toEqual([1]);
    expect(lines("select string_agg(x, ' order by ');\n")).toEqual([1]);
  });

  it('is not misled by a bracket in quoted text', () => {
    expect(lines("select string_agg(x, ')' order by x);\nselect string_agg('(' || x, '');\n")).toEqual([2]);
  });

  it("reads a function's body between dollar signs", () => {
    const sql = 'create function private.f() returns jsonb language sql as $$\n  select jsonb_agg(x) from t;\n$$;\n';
    expect(lines(sql)).toEqual([2]);
  });

  it('reads on after dollar-quoted words that hold an apostrophe', () => {
    expect(lines("comment on table t is $$the GM's lanterns$$;\nselect jsonb_agg(x) from t;\n")).toEqual([2]);
  });
});

describe('the problems and the comment that allows a call', () => {
  const FILE = 'supabase/migrations/20261210000000_bog_lurker.sql';

  it('names the file, the line, the call and both ways to pass', () => {
    const [problem] = fileProblems(FILE, 'select 1;\nselect jsonb_agg(x) from (select x from t order by x) s;\n');
    expect(problem).toMatch(/^supabase\/migrations\/20261210000000_bog_lurker\.sql:2: jsonb_agg\(\)/);
    expect(problem).toContain('inside the call');
    expect(problem).toContain('order by');
    expect(problem).toContain('-- any order: <');
    expect(problem).toContain('subquery');
    expect(problem).toContain('older');
  });

  it('a comment with a reason allows the call on its line, or on the line under it', () => {
    expect(fileProblems(FILE, 'select array_agg(x); -- any order: only counted\n')).toEqual([]);
    expect(fileProblems(FILE, '-- any order: only counted\r\nselect array_agg(x);\r\n')).toEqual([]);
  });

  it('one comment allows one call', () => {
    expect(fileProblems(FILE, '-- any order: only counted\nselect array_agg(a), array_agg(b);\n')).toHaveLength(1);
  });

  it('a comment with no reason allows nothing, and says so', () => {
    const problems = fileProblems(FILE, '-- any order:  \nselect array_agg(x);\n');
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain(':1: "-- any order:" needs a reason');
  });

  it('a comment further up, under the call or in quoted text does not allow it', () => {
    expect(fileProblems(FILE, '-- any order: only counted\nselect 1;\nselect array_agg(x);\n')).toHaveLength(1);
    expect(fileProblems(FILE, 'select array_agg(x);\n-- any order: too late\n')).toHaveLength(1);
    expect(fileProblems(FILE, "select array_agg(x),\n  'a\n-- any order: only words', array_agg(y);\n")).toHaveLength(2);
    expect(fileProblems(FILE, "select '-- any order: only words', array_agg(x);\n")).toHaveLength(1);
  });
});

describe('which migrations it reads', () => {
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  const LIST = 'select jsonb_agg(name) from public.lanterns;\n';
  let repo;
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
  const write = (name, text) => {
    mkdirSync(path.join(repo, 'supabase/migrations'), { recursive: true });
    writeFileSync(path.join(repo, 'supabase/migrations', name), text);
  };
  const result = (options) => {
    const printed = [];
    const code = run({ cwd: repo, log: (line) => printed.push(line), error: (line) => printed.push(line), ...options });
    return { code, printed };
  };

  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), 'migration-list-order-'));
    git('init', '-q', '-b', 'main');
    write('20261101000000_lantern_wardens.sql', LIST);
    git('add', '.');
    git('commit', '-qm', 'main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it('refuses a new migration, and reads neither the one on main nor an older one', () => {
    write('20261210000000_mossy_tower.sql', LIST);
    write('20261001000000_old_mill.sql', LIST);
    const { code, printed } = result();
    expect(code).toBe(1);
    expect(printed).toHaveLength(1);
    expect(printed[0]).toMatch(/^supabase\/migrations\/20261210000000_mossy_tower\.sql:1: jsonb_agg\(\)/);
  });

  it('passes a new migration whose list has an order', () => {
    write('20261210000000_mossy_tower.sql', 'select jsonb_agg(name order by name, id) from public.lanterns;\n');
    expect(result()).toEqual({ code: 0, printed: [] });
  });

  it('passes with a note when there is no origin/main', () => {
    git('update-ref', '-d', 'refs/remotes/origin/main');
    write('20261210000000_mossy_tower.sql', LIST);
    expect(result()).toEqual({
      code: 0,
      printed: ['List order in new migrations: no origin/main here (run git fetch origin), so nothing to compare with.'],
    });
  });

  it('reads the files it is given, whatever their age', () => {
    const { code, printed } = result({ files: ['supabase/migrations/20261101000000_lantern_wardens.sql'] });
    expect(code).toBe(1);
    expect(printed).toHaveLength(1);
  });
});
