// Code audit of 2 December 2026, finding 12: no `public` function may be called by someone who is signed out.
// Supabase lets the `anon` role call any function in `public` unless a migration revokes it; every migration so far
// revokes its own by hand, and this test is what notices one that forgets (hard rule 5: hidden means hidden).
// It reads the database's own catalogue (pg_proc), so the SQL goes through the Supabase CLI, as float-columns.test.ts
// does: CI's local database, or the TEST project (sqlTarget.ts). Never the main project. Nothing is written.
import { describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

/**
 * The `public` functions a signed-out visitor may call on purpose, each with a one-line reason. None today: every
 * function the app calls needs a signed-in person. A new line here is a decision, so it goes with a 09 line.
 */
const ANON_MAY_CALL: Record<string, string> = {};

/** Runs one select through the Supabase CLI and returns its rows. */
const query = <Row>(sql: string): Row[] => JSON.parse(runSql(sqlTarget(), sql)) as Row[];

/** Each `public` function this role may EXECUTE (its own grant, or PUBLIC's), as `name(argument types)`, sorted. */
function callableBy(role: 'anon' | 'authenticated'): string[] {
  return query<{ fn: string }>(
    "select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as fn " +
      'from pg_proc p join pg_namespace n on n.oid = p.pronamespace ' +
      `where n.nspname = 'public' and has_function_privilege('${role}', p.oid, 'EXECUTE') order by 1`,
  ).map((row) => row.fn);
}

describe('public functions and the signed-out visitor (audit 2026-12-02, finding 12)', () => {
  it('lets a signed-out visitor call no public function beyond the named exceptions', () => {
    // Purpose: a migration that makes a function in `public` and forgets to revoke it from `anon` is caught here,
    // before anyone signed out can call it.
    const open = callableBy('anon').filter((fn) => !(fn in ANON_MAY_CALL));
    expect(open).toEqual([]);
  }, 60_000);

  it('asks the right catalogue: a signed-in person can call the app’s functions', () => {
    // Purpose: the check above can't pass by reading nothing; the same question for `authenticated` finds the
    // functions the app calls, such as read_messages.
    expect(callableBy('authenticated')).toContain('read_messages(message_ids uuid[])');
  }, 60_000);

  it('keeps no stale exception: each named one is still a function a signed-out visitor can call', () => {
    // Purpose: a line in ANON_MAY_CALL whose function was dropped or closed is taken out, so the list stays true.
    const open = new Set(callableBy('anon'));
    expect(Object.keys(ANON_MAY_CALL).filter((fn) => !open.has(fn))).toEqual([]);
  }, 60_000);
});
