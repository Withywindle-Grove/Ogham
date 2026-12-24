-- Ticket #2176: when the new Scene goes live, every GM reminder that still runs is stopped (Francis, 2026-12-24: "End
-- them at go-live"). The new Scene has no screen that shows, changes or stops one, and it would still come due.
--
-- What it changes in stored rows, plainly.
--   1. public.reminders: each reminder that runs (active, not undone), in every campaign, a retired one too, gets
--      active = false. The table's own triggers also raise its version by one and set updated_at, as for any change, so
--      a device with an old copy is refused. Nothing else in the row changes, and no row is removed.
--   2. public.events: one new log line for each reminder stopped, as "Stop it" wrote it (reminder.edit, active from true
--      to false), but with no person on it, because nobody tapped: so the log offers no Undo of this line. (Undo of an
--      older line, from a stop by hand, still starts that reminder again, as before this migration.) The line of a
--      public reminder is everyone's, who could read that reminder already; the line of the GM's own is the GM's only
--      (private.log_audience). It holds no words of the reminder.
--   3. public.campaign_ticks: the number of each campaign with a stop goes up by one, so its devices read again.
-- A reminder already stopped or undone keeps its row as it is, so a second run changes nothing.
--
-- Not touched, for they are not rows of this table: the new Scene's timers (public.campaign_timers), the setting's own
-- reminders (its hooks) and items that recharge.
--
-- Two triggers are off while it runs: refuse_when_retired (a retired campaign can be brought back, with its reminders)
-- and log_change (it would name the line reminders.update, as no GM is signed in). It is one statement, so they are never
-- left off. Drops nothing; replaces no function; no table, column, policy or grant changes.
do $$
begin
  alter table public.reminders disable trigger refuse_when_retired;
  alter table public.reminders disable trigger log_change;

  with stopped as (
    update public.reminders r set active = false
    where r.active and not r.undone
    returning r.*
  )
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, owner_user_id)
  select s.campaign_id, 'reminder.edit', (select c.level from public.logged_commands c where c.name = 'reminder.edit'), null,
    'reminders', s.id, '{"active": true}', '{"active": false}', a.who_sees, a.owner
  from stopped s
  cross join lateral private.log_audience('reminders', to_jsonb(s), to_jsonb(s)) a;

  -- What waits for the end of the transaction (the campaign's tick) runs now: a table with waiting triggers can't be altered.
  set constraints all immediate;
  alter table public.reminders enable trigger log_change;
  alter table public.reminders enable trigger refuse_when_retired;
end;
$$;
