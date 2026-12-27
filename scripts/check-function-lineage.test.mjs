// Tests for the function-lineage check (scripts/check-function-lineage.mjs, rvw-7).
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLineage, checkMirrors, readMarkers, readMigrations, readSources } from './check-function-lineage.mjs';

const CUT = '20260101000000_cutoff.sql';
const OLD = '20250101000000_old.sql';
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

  it('needs a marker for each watched function when a migration defines two', () => {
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

  it('needs nothing for a function that is not watched, or a near-miss name', () => {
    const files = [f(OLD, def('public.other_fn') + def('public.undo_request_said')), f('20260201000000_new.sql', def('public.other_fn') + def('public.undo_request_said'))];
    expect(checkLineage(files, CUT)).toEqual([]);
  });

  it('the real migrations pass', () => {
    const dir = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'supabase', 'migrations');
    expect(checkLineage(readMigrations(dir))).toEqual([]);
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

  // Purpose: all 321 markers are found (39 of #1546, 3 of the review of PR 1629, E1, 2 of #1632, 1 each of #1510 and
  // #1588, 2 of #1591, 7 of #1589, 6 of the audit's rows 70, 82, 83, 87, 90 and 92, 1 each of #1607, #1608 and #1609, 2 of
  // #2030, 1 of #1995, 2 of #2047, 8 of #2103, 4 of #2157, the Magic tab's (6 of #996, 8 of #1002, 6 of #2140, 1 of its review, PR 2182, 2 of a copy with a supplement attached), and the Scene build's: the six of #1657, the four
  // of #1658, the four of #1659, the six of #1660, the nine of #1661, the three of #1662, the six of #1663, the seven of
  // #1664, the ten of #1665, #1732's one, the two of #1728, the seven of #1790, the fourteen of #1791, the sixteen of
  // #1804, the five of #1911, #1816's two, the three of #1668, the six of #1822, the nine of #1666, the four of #1924,
  // #1673's one, #1960's one, the eleven of #1796, the four of #2037, #2042's one, #2070's one, #2082's one, the two of
  // #1925, #1955's one, #2086's one, the seven of #2058, the two of #2105, #1682's two, #2155's one, #2113's two, the six
  // of #2019, two more of #2098, #2164's two, #2045's one and one of the final review; the Player tab's: the eight of
  // #1827, the seven of #1825 and the three of #1826; the Pack tab's: the two of #1871, the three of #1872, the nine of
  // #1869, the nine of #1870, #1828's one among them, and the two of #2229), so the real-stand-in test above is not passing on fewer; a marker
  // added or taken away changes this count on purpose.
  it('finds all 321 of the real stand-in\'s markers', () => {
    const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
    const found = readSources(join(root, 'src', 'testing'), root).flatMap((s) => readMarkers(s.text));
    expect(found.filter((m) => m.bad)).toEqual([]);
    expect(found).toHaveLength(321);
  });
});
