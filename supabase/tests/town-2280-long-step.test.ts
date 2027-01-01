// A long step of the clock in a town, and its Undo, may take longer than another request (20270102002110): each dawn of it
// writes the nights of every room. The setting is lost when a later migration makes one of these functions again.
import { expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

// Purpose: every function that moves the clock, and the two that undo a move, keep their longer time.
it('each function that moves the clock or undoes has 30 seconds', () => {
  const rows = JSON.parse(
    runSql(
      sqlTarget(),
      `select p.proname as name, coalesce('statement_timeout=30s' = any (p.proconfig), false) as longer
       from pg_catalog.pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and (p.proname in ('undo_request', 'undo_request_said') or p.prosrc ~ 'update public\\.campaign_clocks')
       order by p.proname`,
    ),
  ) as { name: string; longer: boolean }[];
  expect(rows).toEqual(['advance_clock', 'set_clock', 'undo_request', 'undo_request_said'].map((name) => ({ name, longer: true })));
}, 60_000);
