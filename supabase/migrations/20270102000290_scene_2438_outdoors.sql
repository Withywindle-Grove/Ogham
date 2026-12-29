-- Ticket #2438 (spec big-test-repairs, BT10; tsr-12, tsr-24): a pack marks a place outdoors or indoors.
--
-- What it changes, plainly. A pack may write `outdoors: true` or `false` on a place; it holds for the places inside, until a
-- nearer one says otherwise. The app shows the day's weather by it, and light otherwise. A player's device can't read a
-- place's marks, and the database refuses a player's weather roll at a place played as a Dungeon. So:
--   1. private.outdoors_of_place reads the nearest mark (src/modules/expedition/wayOfExploring.ts, outdoorsMark). It counts
--      only as true or false; anything else is no mark (pack:check refuses it).
--   2. public.group_exploration gives one answer more for each group, `outdoors`: the mark, else whether the place is played
--      as anything but a Dungeon; null where the way is null and no mark is. It never says where the answer comes from.
--      The reads that send its rows (scene_for_players, scene_now_for_players, scene_for_gm) take the column as they are.
--      Who gets a row does not change, and the app from before this column reads the other two.
--   3. private.weather_now goes by that answer: outdoors, a place played as a Dungeon has the day's weather; indoors, no
--      place has it.
-- src/testing/outdoorsCases.ts is the one list of cases for the app and the database.
-- Drops one function (its old form, with two columns) and makes it again with three; replaces one body. No table, column,
-- policy or row changes.

-- The nearest place, from this one up, that its pack marks outdoors or indoors; null with no mark, for a typed place and
-- for one whose pack is not attached. The whole entry is read, its GM-only part too, as private.exploration_chain does.
create function private.outdoors_of_place(campaign uuid, place uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
    select (whole.data ->> 'outdoors')::boolean
    from public.places p
    join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
    cross join lateral private.place_chain_whole(p.pack_id, p.pack_entry_id) c
    cross join lateral (
      select (c.entry).data || coalesce((select s.data from public.library_entry_secrets s where s.id = (c.entry).id), '{}'::jsonb) as data
    ) whole
    where p.id = outdoors_of_place.place and p.campaign_id = outdoors_of_place.campaign
      and jsonb_typeof(whole.data -> 'outdoors') = 'boolean'
    order by c.depth
    limit 1
  );
end;
$$;
revoke execute on function private.outdoors_of_place(uuid, uuid) from public, anon, authenticated;

-- Each of the reader's groups that stands at a place, with its way of exploring, whether it is outdoors, and nothing else
-- of the place; the way is null where the expedition's method says it (a typed place). The campaign's GM, naming nobody,
-- reads every group's.
drop function public.group_exploration(uuid, uuid);
-- builds on: public.group_exploration from 20261226021548_m4_1663_region_switches_and_way.sql
create function public.group_exploration(campaign uuid, as_player uuid default null)
returns table (group_number integer, way text, outdoors boolean)
language sql stable security definer set search_path = '' as $$
  select g.number, explored.way, coalesce(private.outdoors_of_place(group_exploration.campaign, gp.place_id), explored.way <> 'dungeon')
  from public.party_groups g
  cross join lateral private.current_group_place(group_exploration.campaign, g.number) gp
  cross join lateral (select private.way_of_place(group_exploration.campaign, gp.place_id) as way) explored
  where g.campaign_id = group_exploration.campaign and gp.id is not null
    and ((as_player is null and private.is_gm(group_exploration.campaign)) or private.group_read_as(group_exploration.campaign, g.number, as_player))
  order by g.number;
$$;
revoke execute on function public.group_exploration(uuid, uuid) from public, anon;
grant execute on function public.group_exploration(uuid, uuid) to authenticated, service_role;

-- The weather step due on an expedition now. The way is the one the app reads for the person asking: their first group's
-- (public.group_exploration, WeatherCard.tsx), as `skyWay` turns it: indoors a Dungeon's; outdoors never one. Null at a
-- typed place, or for no person: the method says it.
-- builds on: private.weather_now from 20270102000260_scene_2416_weather_any_pack.sql
create or replace function private.weather_now(campaign uuid, expedition uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip public.expeditions;
  sky text;
  every bigint;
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
  period := greatest(0, private.clock_now(campaign) - trip.started_at) / every;
  return jsonb_build_object('every', every, 'period', period, 'startsAt', trip.started_at + period * every);
end;
$$;
