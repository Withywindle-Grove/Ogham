-- Two gaps of the town (#2751, points 2 and 4; twn-91): one who stays keeps the town's map while the party is away, and an
-- eye opened ahead at a place inside a town opens when a group arrives in that town.
--
-- What it changes, plainly.
--   1. The maps and the spots of one who stays (twn-84, twn-89). A player whose character stayed in a town reads the map of
--      that town while its eye is open, and the spots of the places there that the player can name. Each such row names
--      its town in a new column (`town`; `stays_in` for the spots); a group's own row has null there.
--      The town has to be shown: to the group before it parted, or to everyone in the town (the town's own eyes, number 0).
--      The map's title is read with no group, so no name that the group learned on its trip is in it. The ways on a map
--      stay the group's alone: they tell where the group is.
--   2. An eye opened ahead at a place inside a town (#2388). A group's arrival in the town, at the town itself or at any place
--      in it, now opens the waiting rows of every place inside that town that the campaign has, for everyone, as an eye in
--      a town does (#2244). Only a character who is at that place reads the words, as before (twn-55). The Undo of the
--      arrival takes them back and they wait again. With the group in the town, a tap on such an eye read ahead is refused,
--      as it was with the group at the place itself.
-- It replaces four functions as they were (same signatures, settings and rights), makes three again with one more column,
-- and adds one. It drops no data and changes no stored row.
-- no-canary: no new function that a signed-in person can run and no new table; the new column `town` is the id of a town
-- where the reader's own character is, which they read already (public.town_whereabouts).

-- 1. The map of one who stays ---------------------------------------------------------------------------------------------------

-- One more column needs each made again. The functions that call them name no column of theirs by place.
drop function public.map_for_players(uuid);
drop function public.map_for_players(uuid, uuid);
drop function public.town_spots_for_players(uuid, uuid);

-- builds on: public.map_for_players(uuid, uuid) from 20270102001980_town_2248_name_and_map.sql
create function public.map_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, asset_id uuid, title text, town uuid)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  newest as materialized (
    select x.ended_at from public.expeditions x
    where x.campaign_id = campaign and not x.undone
    order by x.created_at desc, x.id desc
    limit 1
  ),
  last_shown as (
    -- Each group's last place shown to it, in the expedition under way (mc-39b).
    (select distinct on (gp.group_number) gp.group_number, p.id as place_id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc)
    union all
    -- With none under way, the place in a town where the last one ended.
    select mine.number, p.id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from newest
    cross join mine
    cross join lateral private.town_visit(campaign, mine.number) v
    join public.places p on p.id = v.place_id and not p.undone
    where newest.ended_at is not null
      and private.place_shown(campaign, mine.number, p.id)
      and (private.town_of_group(campaign, mine.number)).id is not null
  ),
  -- The town where a character of the reader stays while the party is away (#2751), by the group they are of.
  stays as (
    select coalesce(m.group_number, 1) as group_number, s.place_id, max(private.parted_since(a.id)) as since
    from public.character_settlements s
    join public.actors a on a.id = s.actor_id and a.campaign_id = map_for_players.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and a.owner_type = 'user' and a.owner_user_id = private.town_reader(map_for_players.campaign, map_for_players.as_player)
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    where s.left_by is null and not s.undone and private.stays_behind(a.id)
    group by 1, 2
  ),
  stays_shown as (
    select y.group_number, p.id as place_id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from stays y
    join public.places p on p.id = y.place_id and not p.undone
    where private.place_shown_before(map_for_players.campaign, y.group_number, p.id, y.since)
      -- Or to everyone in the town, since then.
      or exists (
        select 1 from public.place_row_shows r
        where r.place_id = p.id and r.campaign_id = map_for_players.campaign and r.group_number = 0 and r.shown and not r.undone and not r.replaced
          and r.row_id not like 'service:%'
      )
  ),
  wanted as (
    select l.*, null::uuid as town from last_shown l
    union all
    select y.*, y.place_id from stays_shown y
  ),
  -- Its copy: the one tied to it, else the copy another place of the campaign holds for the same pack map.
  held as (
    select l.group_number, l.place_id, l.town, coalesce(
      l.map_asset_id,
      (select q.map_asset_id from public.places q
       where l.pack_id is not null and q.campaign_id = campaign and not q.undone and q.id <> l.place_id
         and q.map_asset_id is not null and q.pack_id = l.pack_id and q.pack_entry_id is not null
         and private.pack_place_map(q.pack_id, q.pack_entry_id) = private.pack_place_map(l.pack_id, l.pack_entry_id)
       order by q.created_at, q.id
       limit 1)
    ) as asset_id
    from wanted l
  )
  -- The title as players read the place they are at (pn-1, rp-11).
  select c.group_number, a.id, private.told_title(campaign, a.id, case when c.town is null then array[c.group_number] else '{}'::integer[] end, c.place_id), c.town
  from held c
  join public.assets a on a.id = c.asset_id and a.campaign_id = campaign and a.kind = 'map' and a.visibility = 'all'
  -- The group's own row comes last: a page from before this one keeps the last row of each group.
  order by c.group_number, c.town nulls last;
$$;

-- As the reader, nobody named.
-- builds on: public.map_for_players(uuid) from 20261206234000_perf_723_ticks_and_scene_read.sql
create function public.map_for_players(campaign uuid)
returns table (group_number integer, asset_id uuid, title text, town uuid)
language sql stable security definer set search_path = '' as $$
  select * from public.map_for_players(campaign, null::uuid);
$$;
revoke execute on function public.map_for_players(uuid) from public, anon;
grant execute on function public.map_for_players(uuid) to authenticated, service_role;
revoke execute on function public.map_for_players(uuid, uuid) from public, anon;
grant execute on function public.map_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.town_spots_for_players from 20270102002000_town_2250_spots_on_the_map.sql
create function public.town_spots_for_players(campaign uuid, as_player uuid default null)
returns table (group_number integer, entry_key text, x double precision, y double precision, stays_in uuid)
language sql stable security definer set search_path = '' as $$
  with shown as (
    select m.group_number, m.town as stays_in, t.town, private.entry_whole(map.id) -> 'pins' as pins
    from public.map_for_players(town_spots_for_players.campaign, town_spots_for_players.as_player) m
    join public.assets a on a.id = m.asset_id
    -- The pack's map that the copy is a picture of; a copy that does not say so has no spots.
    join public.library_entries map on map.id = a.map_entry_id and map.kind = 'map'
    -- The town of the group, or the one where the reader's character stays (#2751).
    cross join lateral (
      select g as town from private.town_of_group(town_spots_for_players.campaign, m.group_number) g where m.town is null
      union all
      select p from public.places p where p.id = m.town
    ) t
    where (t.town).id is not null and (t.town).pack_id = map.pack_id
  ), pinned as (
    -- The pins that stand on the picture, as the app reads them (packMaps.ts, `readPins`), each by its place's key of now.
    select s.group_number, s.stays_in, private.town_key_now(s.town, 'place:' || private.stock_trim(pin.said ->> 'locationId')) as entry_key, p.x, p.y, pin.at
    from shown s
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.pins) = 'array' then s.pins else '[]'::jsonb end) with ordinality as pin (said, at)
    cross join lateral (
      select case when jsonb_typeof(pin.said -> 'x') = 'number' then (pin.said ->> 'x')::double precision end as x,
        case when jsonb_typeof(pin.said -> 'y') = 'number' then (pin.said ->> 'y')::double precision end as y
    ) p
    where jsonb_typeof(pin.said -> 'locationId') = 'string' and p.x between 0 and 100 and p.y between 0 and 100
  )
  -- A place's first pin counts.
  select distinct on (s.group_number, s.stays_in, n.entry_key) s.group_number, n.entry_key, p.x, p.y, s.stays_in
  from shown s
  cross join lateral private.town_names_to(s.town, coalesce(town_spots_for_players.as_player, (select auth.uid()))) n
  join pinned p on p.group_number = s.group_number and p.stays_in is not distinct from s.stays_in and p.entry_key = n.entry_key
  where not n.common
  order by s.group_number, s.stays_in, n.entry_key, p.at;
$$;
revoke execute on function public.town_spots_for_players(uuid, uuid) from public, anon;
grant execute on function public.town_spots_for_players(uuid, uuid) to authenticated, service_role;

-- The ways on a map are the group's: the map of one who stays has none.
-- builds on: public.map_ways_for_players from 20270102001573_map_2390_ways_on_the_map.sql
create or replace function public.map_ways_for_players(campaign uuid, as_player uuid default null)
returns table (group_number integer, route_id uuid, x double precision, y double precision)
language sql stable security definer set search_path = '' as $$
  with shown as (
    select m.group_number, map.pack_id, private.entry_whole(map.id) -> 'pins' as pins, here.id as here_id, here.pack_entry_id as here_made,
      (select n.pack_entry_id from private.location_now(here.pack_id, here.pack_entry_id) n) as here_now
    from public.map_for_players(campaign, as_player) m
    join public.assets a on a.id = m.asset_id and m.town is null
    -- The pack's map that the copy is a picture of; a copy that does not say so has no spots.
    join public.library_entries map on map.id = a.map_entry_id and map.kind = 'map'
    cross join lateral private.current_group_place(campaign, m.group_number) at
    join public.places here on here.id = at.place_id and here.pack_id = map.pack_id and not here.undone
  ), wanted as (
    -- Where the group is, once something of that place is shown to it (the ways below ask the same), and not where the
    -- pack keeps for the GM what the place lies in, nor where the pack no longer has the place.
    select s.group_number, null::uuid as route_id, s.here_made as named from shown s
    where private.place_shown(campaign, s.group_number, s.here_id)
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = s.pack_id)
      and (
        select bool_and(not coalesce(es.data ? 'parentId', false))
        from public.library_entries e left join public.library_entry_secrets es on es.id = e.id
        where e.pack_id = s.pack_id and e.kind = 'location' and e.pack_entry_id in (s.here_made, s.here_now))
    union all
    -- The end that is not here, as the route names it.
    select s.group_number, w.route_id,
      case when private.stock_trim(route.whole ->> 'from') in (s.here_made, s.here_now) then private.stock_trim(route.whole ->> 'to')
        else private.stock_trim(route.whole ->> 'from') end
    from shown s
    join public.campaign_ways_on(campaign, as_player) w on w.group_number = s.group_number and not w.elsewhere
    join public.library_entries r on r.id = w.route_id and r.pack_id = s.pack_id
    cross join lateral (select private.entry_whole(r.id) as whole) route
  )
  select s.group_number, far.route_id, spot.x, spot.y
  from shown s
  join wanted far on far.group_number = s.group_number
  -- Its first pin that stands on the picture, as the app reads a map's pins (packMaps.ts, `readPins`), by that id or by
  -- the id its place has now.
  cross join lateral (
    select p.x, p.y
    from jsonb_array_elements(case when jsonb_typeof(s.pins) = 'array' then s.pins else '[]'::jsonb end) with ordinality as pin (said, at)
    cross join lateral (
      select case when jsonb_typeof(pin.said -> 'x') = 'number' then (pin.said ->> 'x')::double precision end as x,
        case when jsonb_typeof(pin.said -> 'y') = 'number' then (pin.said ->> 'y')::double precision end as y
    ) p
    where jsonb_typeof(pin.said -> 'locationId') = 'string'
      and private.stock_trim(pin.said ->> 'locationId') in (far.named, (select n.pack_entry_id from private.location_now(s.pack_id, far.named) n))
      and p.x between 0 and 100 and p.y between 0 and 100
    order by pin.at
    limit 1
  ) spot
  -- No spot, the place's own or a way's far end, where the pack keeps for the GM what that place lies in: its spot on this
  -- map would tell it (hard rule 5).
  where not exists (
    select 1 from public.library_entries e join public.library_entry_secrets es on es.id = e.id
    where e.pack_id = s.pack_id and e.kind = 'location' and es.data ? 'parentId'
      and e.pack_entry_id in (far.named, (select n.pack_entry_id from private.location_now(s.pack_id, far.named) n)))
  order by s.group_number, far.route_id nulls first;
$$;

-- 2. Eyes opened ahead inside a town --------------------------------------------------------------------------------------------

-- The places whose waiting rows open when a group is at `place`: the place itself, and in a town every place inside that town
-- (one level under it, as private.place_in_town). `now_id`: the id its entry has now.
create function private.places_opened_at(place uuid) returns table (place_id uuid, now_id text)
language sql stable security definer set search_path = '' as $$
  with here as (
    select p.*, private.entry_id_now(p.pack_id, p.pack_entry_id) as is_now from public.places p
    where p.id = places_opened_at.place and p.pack_id is not null and p.pack_entry_id is not null
  ), town as (
    select h.campaign_id, h.pack_id, case
      when h.safety is not null or h.settlement is not null then h.is_now
      when h.pack_parent_id is not null and private.place_in_town(h.id) then private.entry_id_now(h.pack_id, h.pack_parent_id)
    end as is_now
    from here h
  )
  select h.id, h.is_now from here h
  union all
  select p.id, private.entry_id_now(p.pack_id, p.pack_entry_id)
  from town t
  join public.places p on p.campaign_id = t.campaign_id and p.pack_id = t.pack_id and not p.undone and p.id <> places_opened_at.place
    and p.pack_entry_id is not null and p.pack_parent_id is not null
  where t.is_now is not null and private.entry_id_now(p.pack_id, p.pack_parent_id) = t.is_now
    and private.entry_id_now(p.pack_id, p.pack_entry_id) <> (select h.is_now from here h);
$$;
revoke execute on function private.places_opened_at(uuid) from public, anon, authenticated;

-- builds on: private.show_rows_ahead from 20270102001730_town_2244_eyes.sql
create or replace function private.show_rows_ahead() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  opened public.places;
  ahead record;
  standing public.place_row_shows;
  copied record;
  made uuid;
  moment timestamptz;
  target integer;
begin
  if new.undone or new.place_id is null then
    return null;
  end if;
  select * into here from public.places p where p.id = new.place_id;
  if here.pack_id is null or here.pack_entry_id is null then
    return null;
  end if;
  perform private.hold_rows_ahead(new.campaign_id, new.group_number);
  if not exists (
    select 1 from public.place_rows_ahead a
    where a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id and a.waiting and not a.undone and not a.replaced
  ) then
    return null;
  end if;
  target := case when private.place_in_town(here.id) then 0 else new.group_number end;
  if target = 0 then
    -- One row for everyone: a tap of the GM and another group's arrival wait here (public.show_place_row). In the order of
    -- their ids, so that two arrivals in one town wait for each other.
    perform 1 from public.places p
    where p.id in (
      select o.place_id from private.places_opened_at(here.id) o
      join public.place_rows_ahead a on a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id
        and a.waiting and not a.undone and not a.replaced and private.entry_id_now(a.pack_id, a.pack_entry_id) = o.now_id
    )
    order by p.id
    for no key update;
  end if;
  for ahead in
    select a.*, o.place_id, o.now_id from public.place_rows_ahead a
    join private.places_opened_at(here.id) o on o.now_id = private.entry_id_now(a.pack_id, a.pack_entry_id)
    where a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id and a.waiting and not a.undone and not a.replaced
    order by a.created_at, a.id
    for update of a
  loop
    begin
      made := null;
      select * into opened from public.places p where p.id = ahead.place_id;
      select * into standing from public.place_row_shows s
      where s.place_id = opened.id and s.group_number in (0, target) and s.row_id = ahead.row_id and s.table_row is not distinct from ahead.table_row
        and not s.undone and not s.replaced and not s.stands_only
      order by s.shown desc, (s.group_number = target) desc
      limit 1
      for update;
      if standing.shown is distinct from true then
        select w.words, w.at into copied from private.place_row_words(new.campaign_id, opened.pack_id, opened.pack_entry_id, ahead.row_id, ahead.table_row) w;
        -- One hidden before is put aside and kept; both rows hold the one moment, by which an Undo finds it.
        moment := clock_timestamp();
        if standing.group_number = target then
          update public.place_row_shows s set replaced = true, replaced_at = moment where s.id = standing.id;
        end if;
        -- The words are new from the pack: private.keep_names_in_place_row searches them for the names players don't know.
        perform set_config('grimoire.rows_ahead', 'on', true);
        insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, carried, created_at, shown_at)
        values (new.campaign_id, opened.id, target, ahead.row_id, ahead.table_row, copied.words, copied.at, true, moment, moment)
        returning id into made;
        perform set_config('grimoire.rows_ahead', '', true);
      end if;
      update public.place_rows_ahead a set waiting = false, arrival_id = new.id, show_id = made where a.id = ahead.id;
    -- A deadlock is no fault of the row: it stops the whole call, which is then asked again.
    exception when deadlock_detected then
      raise;
    when others then
      -- The pack no longer has the row, or it can't be shown now: it goes on waiting, and the arrival stands.
      raise warning 'A row read ahead was not shown at the arrival: %', sqlerrm;
      continue;
    end;
    if ahead.table_row is null then
      begin
        perform private.show_ways_of_row(new.campaign_id, here.pack_id, ahead.now_id, ahead.row_id);
      exception when deadlock_detected then
        raise;
      when others then
        -- The words stand; the GM shows the way by the eye.
        raise warning 'The way of a row read ahead was not shown at the arrival: %', sqlerrm;
      end;
    end if;
  end loop;
  return null;
end;
$$;

-- builds on: public.ready_place_row from 20270102001572_scene_2388_eyes_ahead.sql
create or replace function public.ready_place_row(campaign uuid, pack uuid, place_entry text, party_group integer, book_row text, ready_it boolean, tapped_row integer default null)
returns public.place_rows_ahead
language plpgsql security definer set search_path = '' as $$
declare
  entry_now text;
  made uuid;
  row_now public.place_rows_ahead;
begin
  if not coalesce(private.is_gm(ready_place_row.campaign), false) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('place_rows_ahead');
  if made is not null then
    select * into row_now from public.place_rows_ahead a where a.id = made and a.campaign_id = ready_place_row.campaign;
    return row_now;
  end if;
  perform private.hold_rows_ahead(ready_place_row.campaign, party_group);
  entry_now := private.entry_id_now(pack, private.stock_trim(place_entry));
  select * into row_now from public.place_rows_ahead a
  where a.campaign_id = ready_place_row.campaign and a.group_number = party_group and a.pack_id = ready_place_row.pack
    and private.entry_id_now(a.pack_id, a.pack_entry_id) = entry_now
    and a.row_id = book_row and a.table_row is not distinct from tapped_row and not a.undone and not a.replaced
  order by a.waiting desc, a.updated_at desc limit 1
  for update;
  if not coalesce(ready_it, false) then
    if row_now.waiting then
      update public.place_rows_ahead a set waiting = false where a.id = row_now.id returning * into row_now;
    end if;
    update public.place_row_shows s set shown = false
    where s.id in (select r.id from private.rows_shown_at(ready_place_row.campaign, ready_place_row.pack, entry_now, party_group) r where r.row_id = book_row and r.table_row is not distinct from tapped_row);
    return row_now;
  end if;
  if row_now.waiting or exists (
    select 1 from private.rows_shown_at(ready_place_row.campaign, ready_place_row.pack, entry_now, party_group) r where r.row_id = book_row and r.table_row is not distinct from tapped_row
  ) then
    return row_now;
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = ready_place_row.campaign and cp.pack_id = ready_place_row.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  -- The group came while the GM read: the row would wait for the next time.
  if exists (
    select 1 from private.current_group_place(ready_place_row.campaign, party_group) v
    join public.places p on p.id = v.place_id and p.pack_id = ready_place_row.pack
    cross join lateral private.places_opened_at(p.id) o
    where o.now_id = entry_now
  ) then
    raise exception 'That group is there now. Go back to the Scene and tap the eye there.';
  end if;
  -- Refuses a row that can't be shown; its words are copied at the arrival.
  perform private.place_row_words(ready_place_row.campaign, ready_place_row.pack, entry_now, book_row, tapped_row);
  if row_now.id is null then
    insert into public.place_rows_ahead (campaign_id, pack_id, pack_entry_id, group_number, row_id, table_row)
    values (ready_place_row.campaign, ready_place_row.pack, entry_now, party_group, book_row, tapped_row)
    returning * into row_now;
  else
    update public.place_rows_ahead a set waiting = true where a.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;

-- builds on: private.place_row_ahead_rules from 20270102001572_scene_2388_eyes_ahead.sql
create or replace function private.place_row_ahead_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    if old.replaced then
      raise exception 'That group has changed since.';
    end if;
    if new.undone and not old.undone and old.arrival_id is not null then
      raise exception 'That group has arrived there since.';
    end if;
    -- The Undo of a shut eye, with the group there by now. The Undo of an arrival (private.take_rows_ahead_back) clears the
    -- arrival, so it is not this.
    if new.waiting and not old.waiting and new.arrival_id is not distinct from old.arrival_id and exists (
      select 1 from private.current_group_place(new.campaign_id, new.group_number) v
      join public.places p on p.id = v.place_id and p.pack_id = new.pack_id
      cross join lateral private.places_opened_at(p.id) o
      where o.now_id = private.entry_id_now(new.pack_id, new.pack_entry_id)
    ) then
      raise exception 'That group has arrived there since.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
