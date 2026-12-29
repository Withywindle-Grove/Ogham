-- Ticket #2464 (spec big-test-repairs, BT10; tsr-53): a new day of weather starts at dawn, also on the road.
--
-- What it changes, plainly. Where the weather is rolled once a day, the database counted its days from the hour the party
-- left. Now they are counted from the dawn of the day that holds the expedition's start, as the app does
-- (src/modules/expedition/procedure.ts, weatherNow). So a party that left at 2 PM keeps that day's weather, and the next
-- roll comes at dawn. Weather rolled on any other beat still counts from the expedition's start.
-- Old rows keep their numbers: an old row p began p whole days after the start, and that moment lies in weather day p.
-- src/testing/weatherDayCases.ts is the one list of cases for the app and the database.
-- Makes one private function and replaces one body. Nothing is dropped; no table, column, policy or row changes.

-- When dawn is, in seconds from the start of the campaign's day: a quarter of the day, 06:00 on a day of 24 hours
-- (src/modules/expedition/clock.ts, morningStarts). The one place that says it: a change of the hour of dawn changes
-- this function alone. The last dawn at or before a second `t` is
-- private.day_dawn(campaign) + floor((t - private.day_dawn(campaign))::numeric / <seconds in a day>) * <seconds in a day>.
create function private.day_dawn(campaign uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select (private.campaign_units(day_dawn.campaign, private.campaign_rules_sets(day_dawn.campaign)) ->> 'day')::bigint / 4;
$$;
revoke execute on function private.day_dawn(uuid) from public, anon, authenticated;

-- The weather step due on an expedition now. The way is the one the app reads for the person asking: their first group's
-- (public.group_exploration, WeatherCard.tsx), as `skyWay` turns it: indoors a Dungeon's; outdoors never one. Null at a
-- typed place, or for no person: the method says it. Rolled once a day, each step but the first begins at dawn.
-- builds on: private.weather_now from 20270102000290_scene_2438_outdoors.sql
create or replace function private.weather_now(campaign uuid, expedition uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip public.expeditions;
  sky text;
  every bigint;
  dawn bigint;
  counted_from bigint;
  period bigint;
begin
  select * into trip from public.expeditions x where x.id = expedition and x.campaign_id = campaign;
  if trip.id is null then
    return null;
  end if;
  select case when not g.outdoors then 'dungeon' when g.outdoors and g.way = 'dungeon' then 'wilderness' else g.way end into sky
  from public.group_exploration(campaign) g order by g.group_number limit 1;
  every := private.weather_every(campaign, trip.mode, sky);
  if every is null then
    return null;
  end if;
  counted_from := trip.started_at;
  if every = (private.campaign_units(campaign, private.campaign_rules_sets(campaign)) ->> 'day')::bigint then
    -- The dawn of the day that holds the start; before the clock's first dawn it is below 0, so floor, not a cut.
    dawn := private.day_dawn(campaign);
    counted_from := dawn + floor((trip.started_at - dawn)::numeric / every)::bigint * every;
  end if;
  period := (greatest(private.clock_now(campaign), trip.started_at) - counted_from) / every;
  return jsonb_build_object('every', every, 'period', period, 'startsAt', greatest(trip.started_at, counted_from + period * every));
end;
$$;
