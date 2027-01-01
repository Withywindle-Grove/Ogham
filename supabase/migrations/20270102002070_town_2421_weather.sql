-- The day's weather in a town with no expedition (#2421; docs/specs/town.md; twn-59, twn-73, twn-53).
--
-- What it changes, plainly.
--   1. One hour of dawn everywhere: private.day_dawn and private.next_dawn answered a quarter of the day. Now they read
--      private.dawn_and_dusk (#2271): the GM's own hours, else the pack's, else 06:00. So the weather's day on the road and
--      an effect "until dawn" follow the hours too. An effect that is on keeps the end it has.
--   2. A weather needs no expedition: `expedition_id` of public.weather_rolls may be empty, for a town's. A second index
--      keeps one live row for a town's step.
--   3. private.weather_now answers for a town (`expedition` null), and says where its step begins and ends (`from`,
--      `until`). In a town: the setting's general weather, else that of its first way of travel by the day; never a
--      dungeon's. Rolled once a day, `period` counts the clock's dawns; on another beat, the steps from its first dawn.
--   4. One day, one weather: a row belongs to the step in which it starts, whoever made it, and the newest live one is the
--      step's. private.weather_roll_rules refuses a second. While an expedition with weather is out, it is entered there.
--   5. The players' and the GM's Scene get the rows near the clock, a town's too (private.scene_part_weather_rolls).
-- Every old row stays and keeps its meaning: it lies in the day in which it starts.
-- src/testing/weatherDayCases.ts is the one list of cases for the app and the database.
-- Makes two indexes and replaces five functions (same signatures, settings and rights). Drops no table, column, function or
-- row: only the rule that `expedition_id` is never empty goes. No policy changes: each member reads the weather, as before.
-- no-canary: no new table, column or function; a weather is everyone's to read.

-- 1. Dawn ------------------------------------------------------------------------------------------------------------------

-- When dawn is, in seconds from the start of the campaign's day. The one day that keeps an hour of its own (`first_day`)
-- is not in it: private.next_dawn has it.
-- builds on: private.day_dawn from 20270102000960_scene_2464_weather_day_at_dawn.sql
create or replace function private.day_dawn(campaign uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select h.dawn from private.dawn_and_dusk(day_dawn.campaign) h;
$$;

-- The first dawn after a second of the campaign's clock. The app's: `nextDawn` (src/modules/expedition/dawns.ts).
-- builds on: private.next_dawn from 20270102001000_scene_2462_ends_or_stays.sql
create or replace function private.next_dawn(campaign uuid, at bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select private.next_dawn_or_dusk(next_dawn.campaign, next_dawn.at, 'dawn');
$$;

-- 2. The table -------------------------------------------------------------------------------------------------------------

alter table public.weather_rolls alter column expedition_id drop not null;
comment on column public.weather_rolls.expedition_id is 'The expedition on which it was entered. Empty: in a town.';
create unique index weather_rolls_one_per_town_step on public.weather_rolls (campaign_id, period) where expedition_id is null and not undone;

-- 3. The step that is due ----------------------------------------------------------------------------------------------------

-- The weather step due now, on an expedition or (`expedition` null) in a town. On an expedition the way is the one the app
-- reads for the person asking: their first group's (public.group_exploration, WeatherCard.tsx), as `skyWay` turns it:
-- indoors a Dungeon's; outdoors never one. Null at a place with no way and no mark, or for no person: the method says it.
-- Rolled once a day, a step is from dawn to dawn, and only an expedition's first begins later. The app's: `weatherNow` and
-- `townWeatherNow` (src/modules/expedition/procedure.ts).
-- builds on: private.weather_now from 20270102000990_scene_2432_outdoors_by_hand.sql
create or replace function private.weather_now(campaign uuid, expedition uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip public.expeditions;
  sky text;
  every bigint;
  day bigint := (private.campaign_units(campaign, private.campaign_rules_sets(campaign)) ->> 'day')::bigint;
  at bigint := private.clock_now(campaign);
  counted_from bigint;
  period bigint;
  from_at bigint;
  until_at bigint;
begin
  if expedition is null then
    -- Point to point has no weather of its own, so it takes the general one (private.weather_every).
    every := coalesce(private.weather_every(campaign, 'app:point-to-point', null), private.weather_every(campaign, 'wilderness', null));
  else
    select * into trip from public.expeditions x where x.id = expedition and x.campaign_id = campaign;
    if trip.id is null then
      return null;
    end if;
    select case when not g.outdoors then 'dungeon' when g.outdoors and coalesce(g.way, 'dungeon') = 'dungeon' then 'wilderness' else g.way end into sky
    from public.group_exploration(campaign) g order by g.group_number limit 1;
    every := private.weather_every(campaign, trip.mode, sky);
    at := greatest(at, trip.started_at);
  end if;
  if every is null then
    return null;
  end if;
  if every = day then
    -- Each day has one dawn, so the day of the next dawn is the count of the dawns that have passed.
    until_at := private.next_dawn(campaign, at);
    period := until_at / day;
    from_at := case when period > 0 then private.next_dawn(campaign, (period - 1) * day - 1) else 0 end;
    if expedition is not null then
      period := period - private.next_dawn(campaign, trip.started_at) / day;
    end if;
  else
    counted_from := coalesce(trip.started_at, private.day_dawn(campaign));
    period := floor((at - counted_from)::numeric / every)::bigint;
    from_at := counted_from + period * every;
    until_at := from_at + every;
    if expedition is null then
      -- The steps before the clock's first dawn count too, from 0.
      period := period + ceil(counted_from::numeric / every)::bigint;
    end if;
  end if;
  from_at := greatest(from_at, 0);
  return jsonb_build_object('every', every, 'period', period, 'from', from_at, 'until', until_at, 'startsAt', greatest(coalesce(trip.started_at, 0), from_at));
end;
$$;

-- 4. Entering it -------------------------------------------------------------------------------------------------------------

-- As before, but for a town, and for a step that has a weather already, whoever made it.
-- builds on: private.weather_roll_rules from 20270102000980_scene_2459_weather_icon.sql
create or replace function private.weather_roll_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  as_gm boolean := private.is_gm(new.campaign_id);
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  reading jsonb;
  due jsonb;
  who_enters boolean;
  on_time boolean := false;
begin
  if tg_op = 'INSERT' then
    who_enters := who is not null;
    if new.expedition_id is null then
      -- A town's. A player: with a character of their own in a town. The refusal is the one that is said with no expedition.
      if who_enters and not as_gm and not exists (
        select 1 from private.characters_in_towns(new.campaign_id) c where private.is_my_character(c.actor_id)
      ) then
        raise exception 'The weather is entered while an expedition is under way.';
      end if;
    elsif not exists (
      select 1 from public.expeditions x
      where x.id = new.expedition_id and x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone
    ) then
      raise exception 'The weather is entered while an expedition is under way.';
    end if;
    if who_enters and not as_gm
      and (select c.settings ->> 'weatherRolledBy' from public.campaigns c where c.id = new.campaign_id) = 'gm' then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    new.table_id := private.stock_trim(new.table_id);
    if who_enters then
      -- One entry at a time in a campaign, so that the first counts, from a town or from the road.
      perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('weather:' || new.campaign_id::text, 0));
      due := private.weather_now(new.campaign_id, new.expedition_id);
      -- While an expedition with weather is out, its weather is the town's too, and is entered as the expedition's.
      if new.expedition_id is null and exists (
        select 1 from public.expeditions x
        where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone and private.weather_now(new.campaign_id, x.id) is not null
      ) then
        raise exception 'That isn''t the weather that''s due. Enter today''s.';
      end if;
      if due is null and new.expedition_id is null then
        raise exception 'The weather isn''t rolled in a town here.';
      end if;
      if due is null and not as_gm then
        raise exception 'The weather isn''t rolled on this expedition.';
      end if;
      on_time := coalesce(new.period = (due ->> 'period')::integer, false);
      -- On the road the GM may enter another step's.
      if not on_time and (not as_gm or new.expedition_id is null) then
        raise exception 'That isn''t the weather that''s due. Enter today''s.';
      end if;
    end if;
    if on_time then
      new.starts_at := (due ->> 'startsAt')::bigint;
      if exists (
        select 1 from public.weather_rolls w
        where w.campaign_id = new.campaign_id and not w.undone and w.starts_at >= (due ->> 'from')::bigint and w.starts_at < (due ->> 'until')::bigint
      ) then
        raise exception 'Someone entered the weather first. It''s on the card now.';
      end if;
      if not as_gm and exists (
        select 1 from public.weather_rolls w
        where w.campaign_id = new.campaign_id and w.undone and w.entered_by = who
          and w.starts_at >= (due ->> 'from')::bigint and w.starts_at < (due ->> 'until')::bigint
      ) then
        raise exception 'You undid the weather for this step. The GM enters it now.';
      end if;
      -- The hour of dawn was changed since, and another day's weather holds the number: the next free one.
      if exists (
        select 1 from public.weather_rolls w
        where w.campaign_id = new.campaign_id and w.expedition_id is not distinct from new.expedition_id and w.period = new.period and not w.undone
      ) then
        select max(w.period) + 1 into new.period from public.weather_rolls w
        where w.campaign_id = new.campaign_id and w.expedition_id is not distinct from new.expedition_id and not w.undone;
      end if;
    end if;
    if who_enters and not as_gm and not (coalesce(new.table_id, '') = any (private.campaign_readable_weather_tables(new.campaign_id))) then
      raise exception 'That isn''t one of the setting''s weather tables.';
    end if;
    new.roll := regexp_replace(coalesce(new.roll, ''), '\s+', '', 'g');
    reading := private.weather_read(new.campaign_id, new.table_id, new.roll);
    new.result := reading ->> 'result';
    new.tags := reading -> 'tags';
    new.icon := reading ->> 'icon';
    new.entered_by := who;
    new.entered_at := now();
    new.corrected_by := null;
    new.undone := false;
    return new;
  end if;
  if old.undone then
    raise exception 'That weather was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.period is distinct from old.period or new.starts_at is distinct from old.starts_at
    or new.entered_by is distinct from old.entered_by or new.entered_at is distinct from old.entered_at
    or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if who is not null and not as_gm then
    -- The entrant's Undo from the toast, and only that, while the toast could still be showing.
    if not (reverting and new.undone and old.entered_by = who and old.entered_at >= now() - interval '30 seconds'
      and new.table_id is not distinct from old.table_id and new.roll is not distinct from old.roll
      and new.result is not distinct from old.result and new.tags is not distinct from old.tags
      and new.icon is not distinct from old.icon
      and new.corrected_by is not distinct from old.corrected_by) then
      raise exception 'Only the GM changes the weather once it''s in.' using errcode = '42501';
    end if;
  elsif not reverting then
    if new.table_id is distinct from old.table_id or new.roll is distinct from old.roll then
      new.table_id := private.stock_trim(new.table_id);
      new.roll := regexp_replace(coalesce(new.roll, ''), '\s+', '', 'g');
      reading := private.weather_read(new.campaign_id, new.table_id, new.roll);
      new.result := reading ->> 'result';
      new.tags := reading -> 'tags';
      new.icon := reading ->> 'icon';
      new.corrected_by := who;
    else
      new.result := old.result;
      new.tags := old.tags;
      new.icon := old.icon;
      new.corrected_by := old.corrected_by;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 5. The Scene's part ----------------------------------------------------------------------------------------------------------

-- Bounds both reads by the clock below, in a campaign of years.
create index weather_rolls_by_start on public.weather_rolls (campaign_id, starts_at) where not undone;

-- The open expedition's weather, every step's, and the live rows nearest to the clock, ten up to it and five after it,
-- whoever made them; the screen picks the step it is in (`weatherOfStep`, weatherPlay.ts). No rule is read here, so that
-- the Scene stays quick.
-- builds on: private.scene_part_weather_rolls from 20261207060000_perf_726_scene_time_parts.sql
create or replace function private.scene_part_weather_rolls(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with trip as (
    select x.id, x.started_at from public.expeditions x where x.id = private.scene_part_open_expedition(campaign)
  ), clock as (
    select greatest(coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = campaign), 0), coalesce((select t.started_at from trip t), 0)) as at
  ), near as (
    (select w.id from public.weather_rolls w
      where w.campaign_id = campaign and not w.undone and w.starts_at <= (select c.at from clock c)
      order by w.starts_at desc limit 10)
    union
    (select w.id from public.weather_rolls w
      where w.campaign_id = campaign and not w.undone and w.starts_at > (select c.at from clock c)
      order by w.starts_at limit 5)
    union
    (select w.id from public.weather_rolls w where w.expedition_id = (select t.id from trip t) and not w.undone)
  )
  select coalesce(jsonb_agg(to_jsonb(w)), '[]'::jsonb)
  from public.weather_rolls w where w.id in (select n.id from near n);
$$;
