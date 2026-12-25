// Ticket #1610 (hardening study S17): what every table, function and policy must hold, read from the database's own
// catalogue, so a migration that forgets one is caught in its own ticket and not at a push to the main project (hard rule
// 5: hidden means hidden). The SQL goes through the Supabase CLI, as audit-12-anon-functions.test.ts does: CI's local
// database, or the TEST project (sqlTarget.ts). Never the main project. Nothing is written. Each check's answer is a list
// of names, empty when all is well, so a failure names the table, function or policy.
import { describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

/**
 * The policies open to every signed-in person (their whole condition is `true`), each with why that is safe. A new line
 * here is a decision, so it goes with a 09 line.
 */
const OPEN_TO_ALL_SIGNED_IN: Record<string, string> = {
  'public.logged_commands: logged commands: everyone signed in reads': "the app's list of command names; no campaign's data",
  'public.undoable_deletions: undoable deletions: everyone signed in reads': 'which commands’ deletions Undo puts back; no campaign’s data',
  'public.undoable_makings: undoable makings: everyone signed in reads': 'which commands’ made rows Undo takes away; no campaign’s data',
  'public.undoable_tables: undoable tables: everyone signed in reads': 'which tables Undo may change; no campaign’s data',
};

/** Runs one select of a single column `name` through the Supabase CLI and returns its values. */
const names = (sql: string): string[] => (JSON.parse(runSql(sqlTarget(), sql)) as { name: string }[]).map((row) => row.name);

/** Every ordinary or partitioned table in `public`, or those that also meet this condition. */
const tables = (condition = 'true') =>
  names(
    "select n.nspname || '.' || c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace " +
      `where n.nspname = 'public' and c.relkind in ('r', 'p') and ${condition} order by 1`,
  );

/** Every `security definer` function in our schemas (`request_gate` holds the write limit's), or those that also meet this condition. */
const definers = (condition = 'true') =>
  names(
    "select n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as name " +
      'from pg_proc p join pg_namespace n on n.oid = p.pronamespace ' +
      `where p.prosecdef and n.nspname in ('public', 'private', 'request_gate') and ${condition} order by 1`,
  );

/** The policies that meet this condition, in every schema of ours and in `storage`, as `schema.table: policy`. */
const policies = (condition: string) =>
  names(
    "select schemaname || '.' || tablename || ': ' || policyname as name from pg_policies " +
      `where schemaname in ('public', 'private', 'storage') and (${condition}) order by 1`,
  );

describe('the database’s catalogue (hardening study S17)', () => {
  it('has row-level security on for every public table', () => {
    // Purpose: a new table without it is open to anyone with the app's public key, whatever its policies say.
    expect(tables('not c.relrowsecurity')).toEqual([]);
  }, 60_000);

  it('pins an empty search path on every security definer function', () => {
    // Purpose: such a function runs with its owner's rights; with the caller's search path, a table or function of the
    // caller's own could stand in for ours.
    expect(definers(`not coalesce(p.proconfig, '{}') @> array['search_path=""']`)).toEqual([]);
  }, 60_000);

  it('gives the signed-out visitor no policy', () => {
    // Purpose: no row is ever for someone signed out. A policy written with no `to` line is for the role `public`, which
    // takes in the signed-out visitor, so it counts too.
    expect(policies("'anon' = any(roles) or 'public' = any(roles)")).toEqual([]);
  }, 60_000);

  it('opens a whole table to everyone signed in only on the listed lookup tables', () => {
    // Purpose: a policy whose condition is just `true`, to read or to write, shows every campaign's rows to every
    // account. A listed one that is gone fails here too, so the list stays true.
    const plainlyTrue = (column: string) => `btrim(coalesce(${column}, ''), '() ') = 'true'`;
    expect(policies(`${plainlyTrue('qual')} or ${plainlyTrue('with_check')}`)).toEqual(Object.keys(OPEN_TO_ALL_SIGNED_IN).sort());
  }, 60_000);

  it('sends live changes only from tables with row-level security', () => {
    // Purpose: Realtime asks a table's read policies before it sends a row; without row-level security it sends every row
    // to every listener. The table may be in any schema, so this asks on its own.
    const sent = (condition: string) =>
      names(
        "select pt.schemaname || '.' || pt.tablename as name from pg_publication_tables pt " +
          "join pg_class c on c.oid = format('%I.%I', pt.schemaname, pt.tablename)::regclass " +
          `where pt.pubname = 'supabase_realtime' and ${condition} order by 1`,
      );
    expect(sent('not c.relrowsecurity')).toEqual([]);
    expect(sent('true')).toContain('public.events');
  }, 60_000);

  it('asks the right catalogue: it finds the tables and functions that are there', () => {
    // Purpose: the checks above can't pass by reading nothing.
    expect(tables()).toContain('public.library_entries');
    const found = definers();
    expect(found.some((fn) => fn.startsWith('public.'))).toBe(true);
    expect(found).toContain('private.unidentified_where_used(used_pack uuid)');
    expect(found).toContain('request_gate.count_write()');
  }, 60_000);
});
