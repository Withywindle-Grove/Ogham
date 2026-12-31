-- Weather rolls, a small repair, its second step (hard rule 5; Francis, 30 Dec 2026, "Yes, all seven"): the rolls stored
-- before 20270102001540_weather_rolls_small_repair.sql get what a new one gets. It puts '-' for the id of a weather table
-- that the readable part of the campaign's setting rules does not name, in weather_rolls and in both sides of the rolls'
-- log lines. It changes nothing else: no version, no time, no result, and it writes no log line of its own. A second run
-- changes nothing. Retired campaigns are cleaned too. An id whose pack the campaign no longer has goes too: nobody can tell
-- any more whether it was kept. It deletes no row. Counted on the main project before: 2 rolls and 2 log lines.
do $clean$
declare
  rolls integer;
  lines integer;
  changed uuid[];
  one uuid;
begin
  -- It holds every logged write until it ends: it gives up rather than wait behind one.
  set local lock_timeout = '5s';
  alter table public.weather_rolls disable trigger user;
  alter table public.events disable trigger user;

  -- Each roll has a log line, so the campaigns with a roll are the campaigns with a line; the log is read by its index.
  select coalesce(array_agg(distinct w.campaign_id), '{}') into changed from public.weather_rolls w;

  with told as materialized (
    select c.id, private.campaign_readable_weather_tables(c.id) as ids from public.campaigns c where c.id = any (changed)
  )
  update public.weather_rolls w set table_id = '-'
  from told t where t.id = w.campaign_id and w.table_id <> '-' and not (w.table_id = any (t.ids));
  get diagnostics rolls = row_count;

  with lines_of as materialized (
    select e.id, e.campaign_id, e.before ->> 'table_id' as was, e.after ->> 'table_id' as became
    from public.events e where e.target_table = 'weather_rolls' and e.campaign_id = any (changed)
  ), told as materialized (
    select c.campaign_id, private.campaign_readable_weather_tables(c.campaign_id) as ids
    from (select distinct l.campaign_id from lines_of l) c
  ), found as (
    select l.id, coalesce(l.was <> '-' and not (l.was = any (t.ids)), false) as fix_before, coalesce(l.became <> '-' and not (l.became = any (t.ids)), false) as fix_after
    from lines_of l join told t on t.campaign_id = l.campaign_id
  )
  -- realtime-ok: only the log lines of weather rolled on a table that players can't read.
  update public.events e set
    before = case when f.fix_before then e.before || '{"table_id": "-"}'::jsonb else e.before end,
    after = case when f.fix_after then e.after || '{"table_id": "-"}'::jsonb else e.after end
  from found f where f.id = e.id and (f.fix_before or f.fix_after);
  get diagnostics lines = row_count;

  set constraints all immediate;
  alter table public.events enable trigger user;
  alter table public.weather_rolls enable trigger user;
  -- The devices read again.
  if rolls + lines > 0 then
    foreach one in array changed loop
      perform private.tick_campaign(one);
    end loop;
  end if;
  raise notice 'Cleaned: % weather rolls, % log lines.', rolls, lines;
end $clean$;
