// Tests for the function-lineage check (scripts/check-function-lineage.mjs, rvw-7).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkLineage, checkMirrors, readMarkers, readMigrations, readSources, run } from './check-function-lineage.mjs';
import { withoutGitVariables } from './git-test-env.mjs';

const CUT = '20260101000000_cutoff.sql';
const OLD = '20250101000000_old.sql';
const NEW = '20260201000000_new.sql';
const def = (fn) => `create or replace function ${fn}(a int) returns int as $$ select 1 $$ language sql;\n`;
const f = (name, sql) => ({ name, sql });

describe('the function-lineage check', () => {
  it('passes when the new migration names the newest earlier version of the function', () => {
    const files = [f(OLD, def('private.undo_body')), f('20260201000000_new.sql', '-- builds on: private.undo_body from ' + OLD + '\n' + def('private.undo_body'))];
    expect(checkLineage(files, CUT)).toEqual([]);
  });

  it('fails, and says what to add, when the marker is missing', () => {
    const files = [f(OLD, def('private.log_change')), f('20260201000000_new.sql', def('private.log_change'))];
    const [msg] = checkLineage(files, CUT);
    expect(msg).toMatch(/20260201000000_new\.sql rewrites private\.log_change/);
    expect(msg).toContain(`newest version is in ${OLD}`);
  });

  it('fails when two pull requests copied the same old version (the marker names an older file)', () => {
    const mid = '20250601000000_mid.sql';
    const files = [
      f(OLD, def('public.import_pack')),
      f(mid, '-- builds on: public.import_pack from ' + OLD + '\n' + def('public.import_pack')),
      f('20260201000000_late.sql', '-- builds on: public.import_pack from ' + OLD + '\n' + def('public.import_pack')),
    ];
    const [msg] = checkLineage(files, CUT);
    expect(msg).toContain(`builds on ${OLD}`);
    expect(msg).toContain(`newest version is in ${mid}`);
  });

  it('needs a marker for each function when a migration defines two', () => {
    const both = def('private.undo_body') + def('public.undo_request');
    const files = [f(OLD, both), f('20260201000000_new.sql', '-- builds on: private.undo_body from ' + OLD + '\n' + both)];
    const problems = checkLineage(files, CUT);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('public.undo_request');
  });

  it('ignores files at or before the cutoff', () => {
    const files = [f(OLD, def('private.undo_body')), f(CUT, def('private.undo_body')), f('20250201000000_x.sql', def('private.undo_body'))];
    expect(checkLineage(files, CUT)).toEqual([]);
  });

  // Purpose: every function in public and private is watched, not a list of four; the message gives the line to add.
  it('fails for any function replaced without the marker, and gives the line to add', () => {
    const files = [f(OLD, def('public.lantern_words')), f(NEW, def('public.lantern_words'))];
    const problems = checkLineage(files, CUT);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`add the line "-- builds on: public.lantern_words from ${OLD}"`);
  });

  // Purpose: a function made for the first time has no earlier version to name, also when its name starts like another's.
  it('needs nothing for a first definition, or a name that only starts the same', () => {
    const files = [f(OLD, def('private.lantern_words')), f(NEW, def('private.lantern_words_said') + def('public.lantern_words'))];
    expect(checkLineage(files, CUT)).toEqual([]);
  });

  // Purpose: the four functions watched from the start keep their older cut-off, so their files after it stay checked.
  it('still checks the first four functions between the old cut-off and the new one', () => {
    const mid = '20261201000000_mid.sql';
    const files = [f(OLD, def('private.undo_body') + def('private.lantern_words')), f(mid, def('private.undo_body') + def('private.lantern_words'))];
    const problems = checkLineage(files);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`${mid} rewrites private.undo_body`);
  });

  // Purpose: two forms of one function are two functions: each marker names its form, and its own newest file.
  it('tells two forms of one function apart', () => {
    const mid = '20250601000000_mid.sql';
    const one = 'create function private.lantern_words(campaign uuid) returns int as $$ select 1 $$ language sql;\n';
    const two = "create or replace function private.lantern_words(campaign uuid, words text default 'a, b)') returns int as $$ select 1 $$ language sql;\n";
    const lines = (a, b) => `-- builds on: private.lantern_words(uuid) from ${a}\n-- builds on: private.lantern_words(uuid, text) from ${b}\n`;
    const old = [f(OLD, one + two), f(mid, two)];
    expect(checkLineage([...old, f(NEW, lines(OLD, mid) + one + two)], CUT)).toEqual([]);
    const [wrong, ...rest] = checkLineage([...old, f(NEW, lines(OLD, OLD) + one + two)], CUT);
    expect(rest).toEqual([]);
    expect(wrong).toContain(`"-- builds on: private.lantern_words(uuid, text) from ${mid}"`);
    const [bare] = checkLineage([...old, f(NEW, `-- builds on: private.lantern_words from ${mid}\n${two}`)], CUT);
    expect(bare).toContain('does not say which form');
  });

  // Purpose: a new form beside a form that stays is a first definition: it replaces nothing.
  it('needs nothing for a second form made beside the first', () => {
    const files = [f(OLD, def('private.lantern_words')), f(NEW, 'create function private.lantern_words(a int, b text) returns int as $$ select 1 $$ language sql;')];
    expect(checkLineage(files, CUT)).toEqual([]);
  });

  // Purpose: one form written two ways (names, defaults, sizes, "out" arguments, other spellings of a type) is one
  // form, so a copy cannot pass as a first definition.
  it('reads one form through other spellings of its arguments', () => {
    const first = 'create function private.lantern_words(a int4, b timestamp with time zone, c varchar(20)[], row_at public.actors) returns int';
    const again = 'CREATE OR REPLACE FUNCTION private.lantern_words(\n  in x integer = 3, -- the count, of oil\n  y timestamptz default now(), z character varying[], actors, out n int) returns int';
    const [msg] = checkLineage([f(OLD, first), f(NEW, again)], CUT);
    expect(msg).toContain(`newest version is in ${OLD}`);
  });

  // Purpose: a function dropped and made again counts as replaced, in one file or two, and also when its arguments
  // change: a copy with one more argument can lose a fix the same way.
  it('needs the marker when a function is dropped and made again', () => {
    const more = 'create function private.lantern_words(a int, b text) returns int as $$ select 1 $$ language sql;\n';
    const drop = 'drop function if exists public.other_words(uuid), private.lantern_words(int);\n';
    const start = f(OLD, def('private.lantern_words'));
    const line = `-- builds on: private.lantern_words from ${OLD}\n`;
    for (const made of [def('private.lantern_words'), more]) {
      expect(checkLineage([start, f(NEW, drop + made)], CUT), made).toHaveLength(1);
      expect(checkLineage([start, f(NEW, line + drop + made)], CUT), made).toEqual([]);
      const apart = [start, f('20250601000000_drop.sql', 'drop function private.lantern_words;')];
      expect(checkLineage([...apart, f(NEW, made)], CUT), made).toHaveLength(1);
      expect(checkLineage([...apart, f(NEW, line + made)], CUT), made).toEqual([]);
    }
  });

  // Purpose: quotes round a name change nothing, in the function and in the marker.
  it('reads quoted and unquoted names as one', () => {
    const files = (line) => [f(OLD, def('private.lantern_words')), f(NEW, line + def('"private"."lantern_words"'))];
    expect(checkLineage(files(''), CUT)).toHaveLength(1);
    expect(checkLineage(files(`-- builds on: private.lantern_words from ${OLD}\n`), CUT)).toEqual([]);
    expect(checkLineage(files(`-- builds on: "private"."lantern_words" from ${OLD}\n`), CUT)).toEqual([]);
  });

  // Purpose: a comment is no definition, and quoted text that looks like a comment's start hides none.
  it('reads past comments, and past quoted text that looks like one', () => {
    const start = f(OLD, def('private.lantern_words'));
    const inComments = '-- create function private.lantern_words(a int)\n/* drop function private.lantern_words(int); */ select 1;\n';
    expect(checkLineage([start, f(NEW, inComments)], CUT)).toEqual([]);
    expect(checkLineage([start, f(NEW, "select 'image/*';\n" + def('private.lantern_words') + "select '*/';\n")], CUT)).toHaveLength(1);
  });

  // Purpose: the town branch's fault. A file main does not have, stamped before a file of main's that replaces the
  // same function, would lose to it or undo it: it fails whatever its stamp, and main's own file is not blamed.
  it('fails a file main does not have when a later file of main replaces the same function', () => {
    const late = '20250601000000_late.sql';
    const newer = (sql) => [f(OLD, def('private.lantern_words')), f(late, `-- builds on: private.lantern_words from ${OLD}\n${def('private.lantern_words')}`), f(NEW, sql)];
    const onMain = new Set([OLD, NEW]);
    for (const sql of [`-- builds on: private.lantern_words from ${OLD}\n${def('private.lantern_words')}`, 'drop function private.lantern_words(int);']) {
      const problems = checkLineage(newer(sql), CUT, onMain);
      expect(problems, sql).toHaveLength(1);
      expect(problems[0]).toContain(`${late} rewrites private.lantern_words, but ${NEW}, already on main`);
    }
    // Main's file was built on the late one: nothing is lost.
    expect(checkLineage(newer(`-- builds on: private.lantern_words from ${late}\n${def('private.lantern_words')}`), CUT, onMain)).toEqual([]);
  });

  // Purpose: a file that reached the test project is never renamed, so a new migration rebuilt on main's version clears
  // the alarm; one that names another file does not.
  it('lets a new migration built on main\'s version put an overruled file right', () => {
    const late = '20250601000000_late.sql';
    const forward = (from) => f('20260301000000_forward.sql', `-- builds on: private.lantern_words from ${from}\n${def('private.lantern_words')}`);
    const files = [f(OLD, def('private.lantern_words')), f(late, def('private.lantern_words')), f(NEW, `-- builds on: private.lantern_words from ${OLD}\n${def('private.lantern_words')}`)];
    const onMain = new Set([OLD, NEW]);
    expect(checkLineage([...files, forward(NEW)], CUT, onMain)).toEqual([]);
    expect(checkLineage([...files, forward(OLD)], CUT, onMain)).toHaveLength(2);
    expect(checkLineage(files, CUT, onMain)[0]).toContain(`in a new migration with the line "-- builds on: private.lantern_words from ${NEW}"`);
  });

  // Purpose: main and a branch both change a function's arguments from the same old version: the branch's file loses
  // main's fix, though the form it drops is gone already. The same when it makes that dropped form again.
  it('fails a form built on a version an earlier file already dropped, and names the newest of any form', () => {
    const wide = (type) => `create function private.lantern_words(a int, b ${type}) returns int as $$ select 1 $$ language sql;\n`;
    const drop = 'drop function if exists private.lantern_words(int);\n';
    const start = [f(OLD, def('private.lantern_words')), f('20250601000000_mid.sql', drop + wide('text'))];
    for (const sql of [drop + wide('jsonb'), def('private.lantern_words')]) {
      const [msg, ...rest] = checkLineage([...start, f(NEW, `-- builds on: private.lantern_words(int) from ${OLD}\n${sql}`)], CUT);
      expect(rest, sql).toEqual([]);
      expect(msg, sql).toContain('newest version is in 20250601000000_mid.sql');
    }
  });

  // Purpose: a form that is still there is replaced by itself, not by another form the same file drops; and of two
  // dropped forms the newer one counts.
  it('picks the form that is replaced: the same one first, else the newest one dropped', () => {
    const mid = '20250601000000_mid.sql';
    const form = (args) => `create or replace function private.lantern_words(${args}) returns int as $$ select 1 $$ language sql;\n`;
    const start = [f(OLD, form('a int') + form('a text')), f(mid, form('a text'))];
    const same = '-- builds on: private.lantern_words(int) from ' + OLD + '\ndrop function private.lantern_words(text);\n' + form('a int');
    expect(checkLineage([...start, f(NEW, same)], CUT)).toEqual([]);
    const [msg] = checkLineage([...start, f(NEW, 'drop function private.lantern_words(int), private.lantern_words(text);\n' + form('a uuid'))], CUT);
    expect(msg).toContain(`newest version is in ${mid}`);
  });

  // Purpose: a marker that names the form is read before one that names none.
  it('reads the marker that names the form first', () => {
    const mid = '20250601000000_mid.sql';
    const files = (named, bare) => [f(OLD, def('private.lantern_words')), f(mid, def('private.lantern_words')),
      f(NEW, `-- builds on: private.lantern_words from ${bare}\n-- builds on: private.lantern_words(int) from ${named}\n${def('private.lantern_words')}`)];
    expect(checkLineage(files(mid, OLD), CUT)).toEqual([]);
    expect(checkLineage(files(OLD, mid), CUT)).toHaveLength(1);
  });

  // Purpose: a name with no schema is one in public, so it is no way past the check.
  it('reads a name with no schema as one in public', () => {
    const [msg] = checkLineage([f(OLD, def('public.lantern_words')), f(NEW, def('lantern_words'))], CUT);
    expect(msg).toContain('rewrites public.lantern_words');
  });

  // Purpose: a file already on main looks new when origin/main was not fetched: the message says how to find out,
  // before it asks for a line in a file nobody may edit.
  it('says to fetch main first, for a file checked only because main lacks it', () => {
    const late = '20250601000000_late.sql';
    const [msg] = checkLineage([f(OLD, def('private.lantern_words')), f(late, def('private.lantern_words'))], CUT, new Set([OLD]));
    expect(msg).toContain('git fetch origin main');
  });

  // Purpose: a file main does not have needs its marker also when its stamp is before the cut-off.
  it('checks a file main does not have, though its stamp is before the cut-off', () => {
    const late = '20250601000000_late.sql';
    const files = [f(OLD, def('private.lantern_words')), f(late, def('private.lantern_words'))];
    expect(checkLineage(files, CUT)).toEqual([]);
    expect(checkLineage(files, CUT, new Set([OLD, late]))).toEqual([]);
    const [msg] = checkLineage(files, CUT, new Set([OLD]));
    expect(msg).toContain(`${late} rewrites private.lantern_words but has no "-- builds on:" marker`);
  });

  it('the real migrations pass', () => {
    const dir = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'supabase', 'migrations');
    expect(checkLineage(readMigrations(dir))).toEqual([]);
  });
});

describe('the run on a repository', () => {
  const env = withoutGitVariables(process.env, {
    GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid',
  });
  const late = '20250601000000_late.sql';
  let repo;
  const git = (...args) => execFileSync('git', args, { cwd: repo, env });
  const write = (name, sql) => writeFileSync(join(repo, 'supabase/migrations', name), sql);
  const result = () => {
    const said = [];
    const code = run({ cwd: repo, log: (line) => said.push(line), error: (line) => said.push(line) });
    return { code, said: said.join('\n') };
  };

  // Main holds one migration; the working tree has one more, stamped before the cut-off, with no marker.
  beforeEach(() => {
    repo = mkdtempSync(join(tmpdir(), 'function-lineage-'));
    mkdirSync(join(repo, 'supabase/migrations'), { recursive: true });
    mkdirSync(join(repo, 'src/testing'), { recursive: true });
    write(OLD, def('private.lantern_words'));
    git('init', '-q', '-b', 'main');
    git('add', '.');
    git('commit', '-q', '-m', 'main');
    write(late, def('private.lantern_words'));
  });
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  // Purpose: main is read from origin/main on a person's machine, and from the check's own ref on GitHub.
  it.each(['refs/remotes/origin/main', 'refs/lineage/main'])('checks a file %s lacks, whatever its stamp', (ref) => {
    git('update-ref', ref, 'HEAD');
    const { code, said } = result();
    expect(code).toBe(1);
    expect(said).toContain(`${late} rewrites private.lantern_words`);
  });

  // Purpose: with no main to read, the check says what it leaves out and passes.
  it('says so when there is no main to compare with', () => {
    const { code, said } = result();
    expect(code).toBe(0);
    expect(said).toContain('no origin/main here');
  });

  // Purpose: the ref the check reads on GitHub is the one the static part of check.yml fetches, before the check runs.
  it('has its ref fetched by check.yml before the static part runs', () => {
    const workflow = readFileSync(fileURLToPath(new URL('../.github/workflows/check.yml', import.meta.url)), 'utf8');
    const fetched = workflow.indexOf('origin +refs/heads/main:refs/lineage/main');
    expect(fetched).toBeGreaterThan(-1);
    expect(fetched).toBeLessThan(workflow.indexOf('- run: ${{ matrix.run }}'));
  });
});

// The stand-in's copies (#1546, shared scenarios retro finding 2): a copy of a database function in src/testing/ says
// which migration it copies, and goes stale with no warning when a newer migration redefines that function.
const A = '20261201000000_a.sql';
const B = '20261202000000_b.sql';
const src = (text) => ({ path: 'src/testing/fakeDb/x.ts', text });
const marker = (fn, from, tail = '') => `// mirrors: ${fn} from ${from}${tail}\n`;

describe('the stand-in mirrors check', () => {
  // Purpose: a marker that names the newest migration defining its function is current, and passes.
  it('passes a copy whose marker names the newest migration that defines the function', () => {
    const migs = [f(A, def('private.lines_absorbing')), f(B, def('private.lines_absorbing'))];
    expect(checkMirrors([src(marker('private.lines_absorbing', B))], migs)).toEqual({ problems: [], notes: [] });
  });

  // Purpose: the fault the retro found: a newer migration redefines the function and the copy was not brought up.
  it('fails a copy when a newer migration redefines its function, and names the newer file', () => {
    const migs = [f(A, def('private.lines_absorbing')), f(B, def('private.lines_absorbing'))];
    const { problems } = checkMirrors([src(marker('private.lines_absorbing', A))], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('src/testing/fakeDb/x.ts:1 copies private.lines_absorbing from ' + A);
    expect(problems[0]).toContain(`the newest version is in ${B}`);
    expect(problems[0]).toContain('behind: #');
  });

  // Purpose: a copy known to be behind, with its ticket, passes with a note instead of failing.
  it('passes a copy marked behind with a ticket, and notes it', () => {
    const migs = [f(A, def('private.lines_absorbing')), f(B, def('private.lines_absorbing'))];
    const { problems, notes } = checkMirrors([src(marker('private.lines_absorbing', A, ' behind: #1542'))], migs);
    expect(problems).toEqual([]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('#1542');
    expect(notes[0]).toContain(B);
  });

  // Purpose: a "behind" left on a copy that has caught up would hide the next real drift's ticket, so it fails.
  it('fails a copy marked behind when it already names the newest migration', () => {
    const migs = [f(A, def('private.lines_absorbing'))];
    const { problems } = checkMirrors([src(marker('private.lines_absorbing', A, ' behind: #1542'))], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/remove "behind: #1542"/);
  });

  // Purpose: a marker that names a file which does not define the function (a typo, or the wrong file) fails.
  it('fails a marker whose file does not define the function', () => {
    const migs = [f(A, def('private.other_fn')), f(B, def('private.lines_absorbing'))];
    const { problems } = checkMirrors([src(marker('private.lines_absorbing', A))], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain(`${A} does not define private.lines_absorbing`);
  });

  // Purpose: a marker that names a migration file which does not exist fails with its own message (ticket item 3).
  it('fails a marker whose migration file does not exist, saying so', () => {
    const migs = [f(A, def('private.lines_absorbing'))];
    const { problems } = checkMirrors([src(marker('private.lines_absorbing', '20261231000000_gone.sql'))], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('20261231000000_gone.sql is not in supabase/migrations/');
  });

  // Purpose: a marker for a function no migration defines (a misspelt name) fails instead of passing unchecked.
  it('fails a marker for a function no migration defines', () => {
    const migs = [f(A, def('private.lines_absorbing'))];
    const { problems } = checkMirrors([src(marker('private.lines_absorbin', A))], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('no migration defines private.lines_absorbin');
  });

  // Purpose: a file checked out with Windows line endings reads as the same markers, on the same lines, so the check
  // passes on the PC when it passes on CI.
  it('reads a marker the same way with Windows line endings', () => {
    const text = 'const x = 1;\n' + marker('private.lines_absorbing', B) + marker('private.other', A, ' behind: #12');
    expect(readMarkers(text.replaceAll('\n', '\r\n'))).toEqual(readMarkers(text));
    expect(readMarkers(text)).toEqual([
      { line: 2, fn: 'private.lines_absorbing', from: B, behind: null },
      { line: 3, fn: 'private.other', from: A, behind: '12' },
    ]);
  });

  // Purpose: a "mirrors:" comment that is not in the one form fails, so a marker is never skipped by a misspelling.
  it('fails a mirrors comment that is not in the one form', () => {
    const migs = [f(A, def('private.lines_absorbing'))];
    const { problems } = checkMirrors([src('// mirrors: private.lines_absorbing in ' + A + '\n')], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('src/testing/fakeDb/x.ts:1');
    expect(problems[0]).toContain('// mirrors: <function> from <migration file>');
  });

  // Purpose: a marker written in another comment form (a doc comment's line, three slashes, after code) is not skipped
  // with no warning: it fails, so every copy that names its migration is checked.
  it('fails a marker in another comment form', () => {
    const migs = [f(A, def('private.lines_absorbing'))];
    const forms = [` * mirrors: private.lines_absorbing from ${A}`, `/// mirrors: private.lines_absorbing from ${A}`, `const x = 1; // mirrors: private.lines_absorbing from ${A}`];
    for (const text of forms) {
      const { problems } = checkMirrors([src(text + '\n')], migs);
      expect(problems, text).toHaveLength(1);
      expect(problems[0]).toContain('// mirrors: <function> from <migration file>');
    }
  });

  // Purpose: a function defined in a comment of a newer migration (a "builds on" note, prose) is not a definition.
  it('ignores a function named only in a newer migration\'s comment', () => {
    const migs = [f(A, def('private.lines_absorbing')), f(B, '-- create or replace function private.lines_absorbing(a int)\nselect 1;\n')];
    expect(checkMirrors([src(marker('private.lines_absorbing', A))], migs).problems).toEqual([]);
  });

  // Purpose: one source may hold several markers; each is checked, and the problem names its line.
  it('checks each marker in a file and names its line', () => {
    const migs = [f(A, def('private.is_magic') + def('private.face_name')), f(B, def('private.is_magic'))];
    const text = '// header\n' + marker('private.face_name', A) + marker('private.is_magic', A);
    const { problems } = checkMirrors([src(text)], migs);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('src/testing/fakeDb/x.ts:3');
    expect(problems[0]).toContain('private.is_magic');
  });

  // Purpose: the real stand-in's markers are all current or marked behind, with the real migrations.
  it('the real stand-in passes', () => {
    const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
    const { problems } = checkMirrors(readSources(join(root, 'src', 'testing'), root), readMigrations(join(root, 'supabase', 'migrations')));
    expect(problems).toEqual([]);
  });

  // Purpose: all 682 markers are found (39 of #1546, 2 of #2681, 2 of #2803, 4 of #2453, 1 of #1273, 3 of the review of PR 1629, E1, 2 of #1632, 1 each of #1510 and
  // #1588, 2 of #1591, 7 of #1589, 6 of the audit's rows 70, 82, 83, 87, 90 and 92, 1 each of #1607, #1608 and #1609, 2 of
  // #2030, 1 of #1995, 2 of #2047, 8 of #2103, 4 of #2157, the Magic tab's (6 of #996, 8 of #1002, 6 of #2140, 1 of its review, PR 2182, 2 of a copy with a supplement attached), and the Scene build's: the six of #1657, the four
  // of #1658, the four of #1659, the six of #1660, the nine of #1661, the three of #1662, the six of #1663, the seven of
  // #1664, the ten of #1665, #1732's one, the two of #1728, the seven of #1790, the fourteen of #1791, the sixteen of
  // #1804, the five of #1911, #1816's two, the three of #1668, the six of #1822, the nine of #1666, the four of #1924,
  // #1673's one, #1960's one, the eleven of #1796, the four of #2037, #2042's one, #2070's one, #2082's one, the two of
  // #1925, #1955's one, #2086's one, the seven of #2058, the two of #2105, #1682's two, #2155's one, #2113's two, the six
  // of #2019, two more of #2098, #2164's two, #2045's one and one of the final review; the Player tab's: the eight of
  // #1827, the seven of #1825 and the three of #1826; the Pack tab's: the two of #1871, the three of #1872, the nine of
  // #1869, the nine of #1870, #1828's one among them, and the two of #2229; the two of #2318 and #2336; the two of #2367;
  // #2429's one; the two of #2505; the fifteen of #2487 and the one after it; #1862's one; #2425's one; #2426's one;
  // #2438's one; #2432's one; #2462's two; the four of #1863; #1977's one; #2390's one; the two of #2285; the seven
  // of #2388; #1550's one; the three of #1858 and #2129; #2619's one; #1992's one; the one of names from every pack; the
  // two of #2628; #2708's one; the two of the weather rolls' small repair; the one of #461; the two of #2777; two of #2649; the town's: the four of #2243, the two of #2244, the nine of #2257, the thirteen of #2245, the six of #2247, the ten of #2259, the two of #2251, the seven of #2266, the eleven of #2269, the eight of #2264, the eight of #2270, the thirteen of #2271, the seventeen of #2275, the eleven of #2265, the three of #2254, the sixteen of #2268, the thirteen of #2261, the seventeen of #2273, the four of #2262, the four of #2246, the two of #2255, the six of #2274, the nine of #2272, the fifteen of #2263, the twelve of #2252, #2248's one, the nine of the middle repairs, #2250's one, the three of #2277, the five of #2278, the eleven of #2680, #2256's one, the three of #2421, the fifteen of #2683, the two of giving up a room (#2271), the ten of #2685 and #2751's one), so the real-stand-in test above is not passing on fewer; a marker
  // added or taken away changes this count on purpose.
  it('finds all 682 of the real stand-in\'s markers', () => {
    const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
    const found = readSources(join(root, 'src', 'testing'), root).flatMap((s) => readMarkers(s.text));
    expect(found.filter((m) => m.bad)).toEqual([]);
    expect(found).toHaveLength(682);
  });
});
