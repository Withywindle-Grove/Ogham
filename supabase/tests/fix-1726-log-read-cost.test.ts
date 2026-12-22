// #1726 (review of PR 1629, F4): what keeps a player's read of the log and the notes fast. The read rule asks these
// functions once for each line, so each is planned once (plpgsql; one in SQL is planned again at every call), and the
// database is told that private.lines_absorbing gives a few lines (its own guess, 1,000, made it read the whole log for
// each inventory line). A later migration that writes one of them again and drops either would make every read slow with
// no other test failing. Reads the database's own catalogue. TEST project or a local database only.
//
// Purposes, one sentence each:
//   - Each of the functions made fast here is written in plpgsql.
//   - private.lines_absorbing tells the database to expect 2 lines.
import { describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

const PLANNED_ONCE = ['event_readable', 'gm_only_event', 'is_gm', 'is_member', 'lines_absorbing'];

const functions = () =>
  JSON.parse(
    runSql(
      sqlTarget(),
      `select p.proname as name, l.lanname as language, p.prorows::integer as rows from pg_proc p join pg_language l on l.oid = p.prolang where p.pronamespace = 'private'::regnamespace and p.proname in (${PLANNED_ONCE.map((name) => `'${name}'`).join(', ')}) order by p.proname`,
    ),
  ) as { name: string; language: string; rows: number }[];

describe('the read rule of the log stays cheap', () => {
  it('#1726:each function made fast here is planned once (plpgsql)', () => {
    expect(functions().map(({ name, language }) => ({ name, language }))).toEqual(PLANNED_ONCE.map((name) => ({ name, language: 'plpgsql' })));
  });

  it('#1726:the database is told that a line was merged into few others', () => {
    expect(functions().find(({ name }) => name === 'lines_absorbing')?.rows).toBe(2);
  });
});
