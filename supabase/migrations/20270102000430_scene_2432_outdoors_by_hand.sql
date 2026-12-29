-- Ticket #2432 (spec big-test-repairs, BT10; tsr-24): the GM marks a place outdoors or indoors by hand.
--
-- What it changes, plainly. A pack may mark a place outdoors or indoors (#2438). Now the GM can too, for the place where
-- the party is, and with it for the places inside. On one place the GM's mark goes before the pack's; a nearer place's
-- mark, the GM's or the pack's, still goes before both. An Update of the pack never touches the GM's mark.
--   1. public.exploration_choices keeps it, beside the way of exploring the GM chose for the same place: one new column,
--      `outdoors`, empty where the GM has no mark there. The GM alone reads this table, so a player's device never learns
--      whose mark it is; it gets the one answer it gets today (public.group_exploration, `outdoors`).
--   2. private.outdoors_of_place reads the GM's mark before the pack's, and reads it at a place of no pack too. It takes a
--      third argument, `without`: as if that row held no mark (private.way_of_place has the same).
--   3. private.weather_now: a place of no pack has no way of its own (null). Marked outdoors, it now has the day's weather,
--      whatever the expedition's method.
--   4. public.mark_outdoors (exploration.outdoors; the GM's) sets it. The answer the place has without it ends the mark, so
--      a switch turned and turned back leaves nothing behind, and the pack decides again.
-- src/testing/outdoorsCases.ts is the one list of cases for the app and the database.
-- Adds one column, one function, and one row in logged_commands and in undoable_makings; drops one private function (its
-- form with two arguments) and makes it again with three; replaces one body. No policy changes, and no row is written.
-- The table's own rules, tick, log and Undo hold for the new column as they are (20261226021548).
-- no-canary: a column that the GM alone reads, on a table whose hidden row is in the canary (hiddenCanaryScene.ts, 10).

alter table public.exploration_choices add column outdoors boolean;
comment on column public.exploration_choices.outdoors is 'The GM''s mark: the place is outdoors (true) or indoors (false). Empty: no mark of the GM''s, so the pack''s, or the way of exploring, says it.';

-- 2. The mark of a place -------------------------------------------------------------------------------------------------

drop function private.outdoors_of_place(uuid, uuid);

-- The nearest place, from this one up, that the GM or the pack marks outdoors or indoors, on one place the GM's first; null
-- with no mark. A place that is in no attached pack has the GM's own mark or none. The pack's entry is read whole, its
-- GM-only part too, as private.exploration_chain does. `without`: as if that row held no mark (mark_outdoors asks it).
-- builds on: private.outdoors_of_place from 20270102000290_scene_2438_outdoors.sql
create function private.outdoors_of_place(campaign uuid, place uuid, without uuid default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  in_pack boolean := false;
  one record;
  said boolean;
begin
  for one in
    select (c.entry).id as entry_row, whole.data -> 'outdoors' as mark
    from public.places p
    join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
    cross join lateral private.place_chain_whole(p.pack_id, p.pack_entry_id) c
    cross join lateral (
      select (c.entry).data || coalesce((select s.data from public.library_entry_secrets s where s.id = (c.entry).id), '{}'::jsonb) as data
    ) whole
    where p.id = outdoors_of_place.place and p.campaign_id = outdoors_of_place.campaign
    order by c.depth
  loop
    in_pack := true;
    select x.outdoors into said
    from private.exploration_choice_of(outdoors_of_place.campaign, outdoors_of_place.place, one.entry_row) x
    where x.id is distinct from without;
    if said is null and jsonb_typeof(one.mark) = 'boolean' then
      said := one.mark::boolean;
    end if;
    if said is not null then
      return said;
    end if;
  end loop;
  if not in_pack then
    select x.outdoors into said
    from private.exploration_choice_of(outdoors_of_place.campaign, outdoors_of_place.place, null) x
    where x.id is distinct from without;
  end if;
  return said;
end;
$$;
revoke execute on function private.outdoors_of_place(uuid, uuid, uuid) from public, anon, authenticated;

-- 3. The weather of a place that no pack has ------------------------------------------------------------------------------

-- The weather step due on an expedition now. The way is the one the app reads for the person asking: their first group's
-- (public.group_exploration, WeatherCard.tsx), as `skyWay` turns it: indoors a Dungeon's; outdoors never one. Null at a
-- place with no way and no mark, or for no person: the method says it. Rolled once a day, each step but the first begins
-- at dawn.
-- builds on: private.weather_now from 20270102000360_scene_2464_weather_day_at_dawn.sql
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
  select case when not g.outdoors then 'dungeon' when g.outdoors and coalesce(g.way, 'dungeon') = 'dungeon' then 'wilderness' else g.way end into sky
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

-- 4. The GM's mark (exploration.outdoors) ------------------------------------------------------------------------------------

-- Gives back the place's standing row, or null when there is none and the place has that answer already. A repeat changes
-- nothing. The way of exploring on the row stays as it is. Refused (42501) for anyone but the campaign's GM.
create function public.mark_outdoors(place uuid, outdoors boolean) returns public.exploration_choices
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  own_entry uuid;
  row_now public.exploration_choices;
  mark boolean := mark_outdoors.outdoors;
begin
  -- Locked, so that two taps at once make one row.
  select * into here from public.places p where p.id = mark_outdoors.place and not p.undone for update;
  if (select auth.uid()) is null or here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if mark is null then
    raise exception 'Say whether the place is outdoors or indoors.';
  end if;
  select c.entry_row into own_entry from private.exploration_chain(here.campaign_id, here.id) c where c.depth = 0;
  select * into row_now from private.exploration_choice_of(here.campaign_id, here.id, own_entry);
  -- What the place is without the GM's mark on it: the pack's, else its way of exploring; null where only the method says.
  if mark = coalesce(private.outdoors_of_place(here.campaign_id, here.id, row_now.id), private.way_of_place(here.campaign_id, here.id) <> 'dungeon') then
    mark := null;
  end if;
  if row_now.id is null then
    if mark is null then
      return null;
    end if;
    insert into public.exploration_choices (campaign_id, place_id, outdoors) values (here.campaign_id, here.id, mark)
    returning * into row_now;
  elsif row_now.outdoors is distinct from mark then
    update public.exploration_choices x set outdoors = mark where x.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.mark_outdoors(uuid, boolean) from public, anon;
grant execute on function public.mark_outdoors(uuid, boolean) to authenticated, service_role;

insert into public.undoable_makings (name) values ('exploration.outdoors') on conflict do nothing;
insert into public.logged_commands (name, level, gm_only) values ('exploration.outdoors', 'simple', true);
