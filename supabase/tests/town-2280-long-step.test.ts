// A long step of the clock in a town, and its Undo, may take longer than another request (20270102002110): each dawn of it
// writes the nights of every room. The setting is lost when a later migration makes one of these functions again.
import { expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

/**
 * The 8 seconds of any request are enough for these: a group's night crosses a few dawns at most, and the answer to a secret
 * activity gives `answer_request` no time to pass, so it moves no clock.
 */
const SHORT_STEPS = ['answer_secret_activity', 'end_group_night'];

// Purpose: every function that the app calls to move the clock, itself or through others however many, and the two that
// undo, keep their longer time; a new one that moves the clock must be given it too, or be named above with its reason.
it('each function that moves the clock or undoes has 30 seconds', () => {
  const rows = JSON.parse(
    runSql(
      sqlTarget(),
      `with recursive moves(name) as (
         select p.proname from pg_catalog.pg_proc p
         where p.pronamespace = 'public'::regnamespace and p.prosrc ~ 'update public\\.campaign_clocks'
         union
         select p.proname from moves m
         join pg_catalog.pg_proc p on p.pronamespace = 'public'::regnamespace and p.prosrc ~ ('public\\.' || m.name || '\\(')
       )
       select p.proname as name, coalesce('statement_timeout=30s' = any (p.proconfig), false) as longer
       from pg_catalog.pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and (p.proname in ('undo_request', 'undo_request_said') or p.proname in (select name from moves))
       order by p.proname`,
    ),
  ) as { name: string; longer: boolean }[];
  const names = [
    ...['advance_clock', 'answer_request', 'answer_secret_activity', 'end_expedition_at', 'end_group_night', 'end_night'],
    ...['fast_travel', 'move_between_places', 'set_clock', 'take_turn', 'undo_request', 'undo_request_said'],
  ];
  expect(rows).toEqual(names.map((name) => ({ name, longer: !SHORT_STEPS.includes(name) })));
}, 60_000);
