-- Doors after a pack update, under a block, and beside a hidden way the map can't place (#1955; SB21; hard rule 5).
--
-- What it changes, plainly.
--   1. private.way_hidden: a way's `type` is read without its blanks and in small letters, and any `hidden` but `false`
--      hides the way (`null` is no mark, as for every field of a pack). So the doors, the ways on and way.reveal agree on
--      a way marked in another way than docs/07 says: before, players were sent its door, and the GM could not show it.
--   2. private.pack_shape, new, and level_door_ties.shape, new: what a pack said of its ways and places, as far as the doors
--      are worked out from it, when the GM's device last sent a level's doors.
--      private.level_unsafe: doors sent before a pack update that changed any of it count as not sent. So players are sent no
--      door and no painted copy of a level with a hidden way they have not found, until the GM's device sends again. Before,
--      only another door point counted: not another type, end, room or old id.
--      public.door_shape, new, the GM's alone: the device reads the shape before the pack and sends it back with the doors.
--      public.send_door_ties: doors worked out from the pack of before an update are refused (`shape`, one argument more).
--      After such an update the painted copies of a level with a hidden door are held back. Before, the
--      pack as it is now told what the copies already leave out: a plain door's way made secret by the update counted as
--      left out, and the old copy, painted with the door, was sent again. A tie may carry `guess: true`: the way is hidden
--      and gives no point on this level, so the door may not be its own.
--   3. private.door_open: a `guess` gives a door no state. The door stands as its own state says; open with none.
--   4. public.set_door_state: a door that only a `guess` names takes a state of its own. Unblock asks for no key: only Lock
--      (from open) does.
--   5. public.campaign_ways_on: asks private.way_hidden alone, which now holds its second test (a `hidden` in words of its
--      own). A way with `hidden: null` is a plain way here too.
-- Replaces six bodies, each from its newest definition, with the same return types, security settings and grants, and the
-- same signatures but for send_door_ties. Adds one column, empty at first; drops, renames and deletes no data. The doors kept before this have no
-- `shape`: a level with a hidden way not found reads as after a pack update, until the GM's device sends its doors again. An app of
-- before this can't send them: it is told that the doors didn't send.
-- builds on: private.way_hidden from 20261226021554_m11_1791_dungeon_doors.sql
-- builds on: private.level_unsafe from 20261226021554_m11_1791_dungeon_doors.sql
-- builds on: private.door_open from 20261226021554_m11_1791_dungeon_doors.sql
-- builds on: public.send_door_ties from 20261226021554_m11_1791_dungeon_doors.sql
-- builds on: public.set_door_state from 20261226021601_ways_1822_renamed_ways.sql
-- builds on: public.campaign_ways_on from 20261226021605_ways_2025_one_hidden_rule.sql

-- Whether the pack hides a way: its `type` or `hidden` says so, or the pack keeps for the GM a field the map reads of it
-- (the app's `packHidesWay`). As in 20261226021554_m11_1791_dungeon_doors.sql, but for how the two are read.
create or replace function private.way_hidden(pack uuid, route text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select lower(private.stock_trim(coalesce(w.whole ->> 'type', ''))) = 'secret'
      or coalesce(w.whole -> 'hidden', 'null'::jsonb) not in ('null'::jsonb, 'false'::jsonb)
      or coalesce(s.data ?| array['from', 'to', 'type', 'hidden', 'oneWay', 'door', 'fromSquare', 'toSquare'], false)
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
    where e.pack_id = way_hidden.pack and e.kind = 'route' and e.pack_entry_id = way_hidden.route
    order by e.id limit 1
  ), false);
$$;

-- What the doors of a pack's levels are worked out from, in one short text: the ways' ends, type, marks and points, the
-- places' tree and levels, and the old ids. What is kept for the GM counts, and that it is kept. A lock, a note or a name
-- is no part of it. Null for no pack.
create function private.pack_shape(pack uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(string_agg(jsonb_build_array(e.kind, e.pack_entry_id, e.removed,
    (select jsonb_agg(jsonb_build_array(f, w.whole -> f, coalesce(s.data ? f, false)) order by f)
     from unnest(array['from', 'to', 'type', 'hidden', 'oneWay', 'door', 'fromSquare', 'toSquare', 'replaces', 'parentId', 'vtt']) f
     where w.whole ? f))::text, ',' order by e.kind, e.pack_entry_id, e.id))
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  -- Put together once an entry (`offset 0`): its data is long, and each field would unpack it again.
  cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole offset 0) w
  where e.pack_id = pack_shape.pack and e.kind in ('route', 'location');
$$;
revoke execute on function private.pack_shape(uuid) from public, anon, authenticated;
alter table public.level_door_ties add column shape text;

-- The shape of a pack a campaign has places of, for its GM's device: read before the pack, and sent back with the doors
-- worked out from it (map.sendDoors). Null for anyone else.
create function public.door_shape(campaign uuid, pack uuid) returns text
language sql stable security definer set search_path = '' as $$
  select private.pack_shape(door_shape.pack)
  where private.is_gm(door_shape.campaign)
    and exists (select 1 from public.places p where p.campaign_id = door_shape.campaign and p.pack_id = door_shape.pack);
$$;
revoke execute on function public.door_shape(uuid, uuid) from public, anon;
grant execute on function public.door_shape(uuid, uuid) to authenticated, service_role;

-- A level players may not be sent the doors of yet: a hidden way, not shown, that touches it (or may) and that the GM's
-- device has not looked at as it is now. As in 20261226021554_m11_1791_dungeon_doors.sql, plus the pack's shape.
create or replace function private.level_unsafe(level public.level_grids) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  pack uuid;
  entry_id text;
  looked jsonb;
  way record;
begin
  select p.pack_id, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id)
  into pack, entry_id from public.places p where p.id = level.place_id;
  if pack is null then return false; end if;
  for way in
    select e.pack_entry_id as id, coalesce(w.whole -> 'door', 'null'::jsonb) as point, w.whole ->> 'from' as from_place, w.whole ->> 'to' as to_place
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
    where e.pack_id = pack and e.kind = 'route' and not e.removed
      and private.way_hidden(pack, e.pack_entry_id)
      and not private.way_shown(level.campaign_id, pack, e.pack_entry_id)
  loop
    -- Read at the first such way: most packs and levels have none, and the shape takes the longest.
    if looked is null then
      select t.ways into looked from public.level_door_ties t where t.grid_id = level.id and t.pack_id = pack and t.shape = private.pack_shape(pack);
      looked := coalesce(looked, '{}'::jsonb);
    end if;
    continue when looked -> way.id is not distinct from way.point;
    if private.place_under(pack, way.from_place, entry_id) or private.place_under(pack, way.to_place, entry_id) then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

-- Whether a door of a level stands open now: its way's, a plain one before a hidden one; else its own; else open. As in
-- 20261226021554_m11_1791_dungeon_doors.sql, but a `guess` is no way of the door's.
create or replace function private.door_open(level public.level_grids, door integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select private.door_now(level.campaign_id, t.pack_id, x ->> 'route')
     from public.level_door_ties t, jsonb_array_elements(t.ties) with ordinality e(x, i)
     where t.grid_id = level.id and (x ->> 'door')::integer = door_open.door
       and x -> 'guess' is distinct from 'true'::jsonb
     order by x -> 'hidden' = 'true'::jsonb, i limit 1),
    (select d.state from public.door_states d where d.grid_id = level.id and d.door_number = door_open.door and not d.undone),
    'open'
  ) in ('open', 'spiked', 'broken');
$$;

-- map.sendDoors: as in 20261226021554_m11_1791_dungeon_doors.sql, plus `guess` and the pack's shape.
drop function public.send_door_ties(uuid, jsonb, jsonb, jsonb);
create function public.send_door_ties(grid uuid, ties jsonb, ways jsonb, sights jsonb default null, shape text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  level public.level_grids;
  pack uuid;
  hid integer[];
  current_shape text;
  sent_shape text;
begin
  select * into level from public.level_grids g where g.id = send_door_ties.grid;
  if (select auth.uid()) is null or level.id is null or not private.is_gm(level.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if level.replaced or level.undone then
    raise exception 'That map has changed since.';
  end if;
  select p.pack_id into pack from public.places p where p.id = level.place_id;
  if jsonb_typeof(send_door_ties.ties) is distinct from 'array' or jsonb_array_length(send_door_ties.ties) > 10000
    or jsonb_typeof(send_door_ties.ways) is distinct from 'object'
    or (pack is null and (send_door_ties.ties <> '[]'::jsonb or send_door_ties.ways <> '{}'::jsonb))
    or exists (
      select 1 from jsonb_array_elements(send_door_ties.ties) t
      where case when jsonb_typeof(t) = 'object' and jsonb_typeof(t -> 'door') = 'number' and t ->> 'door' ~ '^[0-9]{1,4}$'
          and jsonb_typeof(t -> 'route') = 'string' and jsonb_typeof(t -> 'hidden') = 'boolean' and t - array['door', 'route', 'hidden', 'guess'] = '{}'::jsonb
          and coalesce(t -> 'guess', 'true'::jsonb) = 'true'::jsonb
        then (t ->> 'door')::integer >= jsonb_array_length(level.doors)
          or not exists (select 1 from public.library_entries e where e.pack_id = pack and e.kind = 'route' and e.pack_entry_id = t ->> 'route')
        else true end
    ) then
    raise exception 'Those doors aren''t on this map.';
  end if;
  perform 1 from public.level_grids g where g.id = level.id for update;
  -- Worked out from the pack as it was before an update: what was sent before stays, and counts as not sent (hard rule 5).
  current_shape := private.pack_shape(pack);
  if send_door_ties.shape is distinct from current_shape then
    raise exception 'The adventure has changed since. Open the map again.';
  end if;
  -- What the painted copies already leave out: the doors hidden before, or, before the first ties, the file's own marks. After
  -- a pack update that changed the ways, nothing is known to be left out: the ties of before, read by the pack of now, may
  -- say hidden of a door that every copy shows.
  select t.shape into sent_shape from public.level_door_ties t where t.grid_id = level.id;
  hid := case when found and sent_shape is distinct from current_shape then '{}' else private.hidden_doors(level) end;
  insert into public.level_door_ties as t (grid_id, campaign_id, pack_id, ties, ways, shape)
  values (level.id, level.campaign_id, pack, send_door_ties.ties, send_door_ties.ways, current_shape)
  on conflict (grid_id) do update set pack_id = excluded.pack_id, ties = excluded.ties, ways = excluded.ways, shape = excluded.shape, updated_at = now()
  where (t.pack_id, t.ties, t.ways, t.shape) is distinct from (excluded.pack_id, excluded.ties, excluded.ways, excluded.shape);
  if not (private.hidden_doors(level) <@ hid) then
    perform private.hide_level_copies(level.id, null);
  end if;
  perform set_config('grimoire.sight_quiet', 'on', true);
  perform private.keep_sights(level.campaign_id, send_door_ties.sights, true);
  perform set_config('grimoire.sight_quiet', '', true);
end;
$$;
revoke execute on function public.send_door_ties(uuid, jsonb, jsonb, jsonb, text) from public, anon;
grant execute on function public.send_door_ties(uuid, jsonb, jsonb, jsonb, text) to authenticated, service_role;

-- door.setState: as in 20261226021601_ways_1822_renamed_ways.sql, but for a door only a `guess` names, and the key.
create or replace function public.set_door_state(
  campaign uuid, pack uuid, route text, state text, label text default null,
  seen text default null, grid uuid default null, door integer default null, sights jsonb default null
)
returns public.door_states
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('door_states');
  route_said text := private.stock_trim(coalesce(set_door_state.route, ''));
  state_said text := private.stock_trim(coalesce(set_door_state.state, ''));
  named text := nullif(left(private.stock_trim(coalesce(set_door_state.label, '')), 200), '');
  whole jsonb;
  level public.level_grids;
  standing public.door_states;
  kept public.door_states;
  was text;
  found public.door_states;
begin
  if made is not null then
    select * into found from public.door_states d where d.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(set_door_state.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if state_said not in ('stuck', 'locked', 'open', 'spiked', 'blocked', 'broken') then
    raise exception 'A door is open, stuck, locked, blocked or broken.';
  end if;
  if set_door_state.grid is not null then
    select * into level from public.level_grids g where g.id = set_door_state.grid and g.campaign_id = set_door_state.campaign;
    if level.id is null or level.replaced or level.undone then
      raise exception 'That map has changed since.';
    end if;
    -- Only a door that no way of the pack names keeps a state of its own: the ties must be known, and this door in none but
    -- a `guess` (a hidden way that gives no point on this level may be behind any door that no way names).
    if route_said <> '' or set_door_state.door is null or set_door_state.door not between 0 and jsonb_array_length(level.doors) - 1
      or not exists (select 1 from public.level_door_ties t where t.grid_id = level.id)
      or exists (select 1 from public.level_door_ties t, jsonb_array_elements(t.ties) x where t.grid_id = level.id and (x ->> 'door')::integer = set_door_state.door
        and x -> 'guess' is distinct from 'true'::jsonb) then
      raise exception 'That door isn''t on this map.';
    end if;
    select * into standing from public.door_states d where d.grid_id = level.id and d.door_number = set_door_state.door and not d.undone for update;
    kept := standing;
    was := coalesce(standing.state, 'open');
  else
    if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = set_door_state.campaign and cp.pack_id = set_door_state.pack) then
      raise exception 'That adventure isn''t in this campaign.';
    end if;
    whole := case when route_said <> '' and length(route_said) <= 200 then private.route_whole(set_door_state.pack, route_said) end;
    if whole is null then
      raise exception 'That isn''t a way of this adventure.';
    end if;
    if lower(private.stock_trim(coalesce(whole ->> 'type', ''))) not in ('door', 'secret') and set_door_state.seen is null then
      raise exception 'That way isn''t a door.';
    end if;
    select * into standing from public.door_states d
    where d.campaign_id = set_door_state.campaign and d.pack_id = set_door_state.pack and d.route_entry_id = route_said and not d.undone
    for update;
    kept := private.door_kept(set_door_state.campaign, set_door_state.pack, route_said);
    was := case when set_door_state.seen is not null then private.door_now(set_door_state.campaign, set_door_state.pack, route_said)
      else coalesce(kept.state, case when jsonb_typeof(whole -> 'locked') = 'object' then 'locked' else 'stuck' end) end;
  end if;
  -- A repeat of this request (it changed the row it names): the row as it left it.
  if standing.id is not null and standing.state = state_said and private.repeated_request('door_states', standing.id) then
    return standing;
  end if;
  if set_door_state.seen is not null then
    if set_door_state.grid is null and private.way_hidden(set_door_state.pack, route_said)
      and not private.way_shown(set_door_state.campaign, set_door_state.pack, route_said) then
      raise exception 'That door is still secret. Reveal it first.';
    end if;
    if was <> private.stock_trim(set_door_state.seen) then
      raise exception 'That door has changed since. Tap it again.';
    end if;
    if not (case was
      when 'open' then state_said in ('stuck', 'blocked') or (state_said = 'locked' and coalesce(jsonb_typeof(whole -> 'locked'), '') = 'object')
      when 'stuck' then state_said in ('broken', 'blocked')
      when 'locked' then state_said in ('open', 'broken', 'blocked')
      when 'broken' then state_said = 'blocked'
      -- Unblock gives back what was under the block; an old `spiked` is open.
      when 'blocked' then state_said = case kept.under when 'spiked' then 'open' else coalesce(kept.under, 'open') end
      else false end) then
      raise exception 'That can''t be done to this door now.';
    end if;
    -- Lock asks for the key; Unblock gives back the lock that was under the block.
    if state_said = 'locked' and was = 'open' and not private.key_carried(set_door_state.campaign, set_door_state.pack, private.stock_trim(coalesce(whole #>> '{locked,keyItemId}', ''))) then
      raise exception 'Nobody in the party carries the key to this door.';
    end if;
  elsif was in ('blocked', 'broken') or state_said in ('blocked', 'broken') then
    raise exception 'That door has changed since. Tap it again.';
  elsif was = state_said then
    raise exception 'The door is % already.', state_said;
  end if;
  if standing.id is not null then
    update public.door_states d set state = state_said, label = coalesce(named, d.label),
      under = case when state_said = 'blocked' then standing.state end
    where d.id = standing.id returning * into found;
  else
    insert into public.door_states (campaign_id, pack_id, route_entry_id, grid_id, door_number, label, state, under)
    values (set_door_state.campaign, case when set_door_state.grid is null then set_door_state.pack end, nullif(route_said, ''),
      set_door_state.grid, set_door_state.door, named, state_said, case when state_said = 'blocked' then was end)
    returning * into found;
  end if;
  perform private.keep_sights(set_door_state.campaign, set_door_state.sights, false);
  return found;
end;
$$;

-- The players' ways on: as in 20261226021605_ways_2025_one_hidden_rule.sql, but for what tells a hidden way.
create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  )
  select g.number, r.id, far.id, case when far.id is not null then private.plain_link_text(coalesce(nullif(far.players_name, ''), far.name)) end,
    -- The part players may read, not the whole route: a `travel` the pack keeps for the GM is never sent (#2025).
    private.route_ways(r.data -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
    not reach.known,
    -- The Area's players' name (#122's ⚑ 1): only for a way that does not lead elsewhere, only for an Area or a place
    -- the group has explored (far_area), and only a name given for players; never the Area's own name.
    private.plain_link_text(case when reach.known and far_in.container <> '' and far_area.nameable then coalesce(
      (select nullif(btrim(a.players_name, E' \t\n\r'), '') from made a
       where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
       order by (a.pack_entry_id = far_in.container) desc, a.created_at, a.id
       limit 1),
      (select case when jsonb_typeof(ae.data #> '{playerView,name}') = 'string'
         then nullif(left(btrim(ae.data #>> '{playerView,name}', E' \t\n\r'), 200), '') end
       from public.library_entries ae
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container)
    ) end)
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join made here on here.id = gp.place_id and not here.undone
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, -- btrim-ok: copied unchanged from 20261216210000_fix_1302b_more_place_names_plain.sql.
    btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends -- btrim-ok: copied unchanged from 20261216210000_fix_1302b_more_place_names_plain.sql.
  -- The far end, as the route names it.
  cross join lateral (
    select case when ends.from_entry in (here.entry_now, here.pack_entry_id) then ends.to_entry else ends.from_entry end as named
  ) e
  -- The far place as the pack has it (sf-9): its map number and the place it sits in. Read here, never sent as
  -- written; one row at most. Found by the id the route names, else by the id that replaced it.
  left join lateral private.location_now(here.pack_id, e.named) fe on true
  cross join lateral (select coalesce(fe.pack_entry_id, e.named) as far_entry) f
  -- Whether a piece of the place the group is at now has been shown to it, on any visit (mc-28b, mc-28c): the
  -- far end's own test below, asked of this place. Without it the group gets no row (the filter at the end).
  cross join lateral (
    select exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where v.campaign_id = g.campaign_id and v.place_id = here.id and v.group_number = g.number and not v.undone
    ) as shown
  ) here_now
  -- One place at most, as before: the one made under the entry's own id, else the oldest made under an id it had.
  left join lateral (
    select m.* from made m
    where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone
      and exists (
        select 1
        from public.group_places v
        join public.expeditions x on x.id = v.expedition_id and not x.undone
        join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
        join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
        where v.campaign_id = g.campaign_id and v.place_id = m.id and v.group_number = g.number and not v.undone
      )
    order by (m.pack_entry_id = f.far_entry) desc, m.created_at, m.id
    limit 1
  ) far on true
  -- The far place's GM-only part, read for one thing only: whether the pack hides where the place sits (one row at most).
  left join public.library_entry_secrets fes on fes.id = fe.id
  cross join lateral (
    select
      case when jsonb_typeof(fe.data -> 'key') = 'string' then nullif(left(btrim(fe.data ->> 'key', E' \t\n\r'), 200), '') end as number,
      case when coalesce(fes.data ? 'parentId', false) then ''
        when jsonb_typeof(fe.data -> 'parentId') = 'string' then btrim(fe.data ->> 'parentId', E' \t\n\r') else '' end as container,
      coalesce(fes.data ? 'parentId', false) as container_hidden
  ) far_in
  -- Whether the group knows the far place or where it sits (sf-19): explored, or one of its visits stood at the far
  -- place's container or inside it; with no container, at a place that has none either.
  cross join lateral (
    select far.id is not null or (
      fe.id is not null
      and not far_in.container_hidden
      and exists (
        select 1
        from public.places q
        cross join lateral private.place_chain(q.pack_id, q.pack_entry_id) c
        cross join lateral (
          select case when jsonb_typeof((c.entry).data -> 'parentId') = 'string' then btrim((c.entry).data ->> 'parentId', E' \t\n\r') else '' end as container
        ) up
        where q.campaign_id = g.campaign_id and q.pack_id = here.pack_id and q.pack_entry_id is not null and not q.undone
          and exists (
            select 1
            from public.group_places v
            join public.expeditions x on x.id = v.expedition_id and not x.undone
            where v.campaign_id = g.campaign_id and v.place_id = q.id and v.group_number = g.number and not v.undone
          )
          and case
            when far_in.container = '' then c.depth = 0 and up.container = ''
              and not exists (select 1 from public.library_entry_secrets cs where cs.id = (c.entry).id and cs.data ? 'parentId')
            else far_in.container in ((c.entry).pack_entry_id, up.container)
          end
      )
    ) as known
  ) reach
  -- Whether the far place's container may be named to this group: it is an Area as the pack has it, read by the pack's
  -- format version (lb-18, E-D8), or a place the group has itself explored (a piece of it shown on some visit: the far
  -- end's own test above).
  cross join lateral (
    select exists (
      select 1 from public.library_entries ae
      join public.packs ap on ap.id = ae.pack_id
      where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
        and jsonb_typeof(ae.data -> 'type') = 'string'
        and private.place_type(btrim(ae.data ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
    ) or exists (
      select 1
      from made a
      join public.group_places v on v.campaign_id = g.campaign_id and v.place_id = a.id and v.group_number = g.number and not v.undone
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
    ) as nameable
  ) far_area
  -- Whether the route is open yet (#311; F5, G-229): a route whose `opensAfter` (read from the whole entry, as the GM's
  -- readers read it, when it is text, trimmed) names a place is open only once a visit by ANY group of the campaign
  -- (not this group alone: ruled A, 2026-11-30) stood at the campaign's place made from that entry of this pack, the
  -- visit not undone, in an expedition not undone; it stays open. `opensAfter` that is absent, blank or not text: open.
  -- The same test as src/modules/expedition/moveOnWays.ts, `openRoutes` (no test of the place's own `undone` there
  -- either), but that the place the route names is found through a rename too.
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'opensAfter') = 'string' then btrim(w.whole ->> 'opensAfter', E' \t\n\r') else '' end as entry
  ) gate
  left join lateral private.location_now(here.pack_id, gate.entry) gate_now on true
  cross join lateral (
    select gate.entry = '' or exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join made q on q.id = v.place_id and q.pack_id = here.pack_id and q.entry_now = coalesce(gate_now.pack_entry_id, gate.entry)
      where v.campaign_id = g.campaign_id and not v.undone
    ) as is_open
  ) opens_after
  -- EB8 (G-177, elb-7 A): a route with `onlyAfter` (an object on the whole entry, as the app's readRoute reads it) is
  -- open only once the GM has opened it in this campaign (way_states, "opened", not undone; through a rename, #1822);
  -- any other route is as before.
  cross join lateral (
    select coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') <> 'object'
      or private.way_state_kept(g.campaign_id, here.pack_id, r.pack_entry_id, 'opened') as is_open
  ) only_after
  -- FX3-2 (#932, fx3-1): whether the far end is its Area's arrival place and this group has left it, by the GM's rule
  -- (`leftLanding`, areas.ts; `loadLeftPlaces`, leftLandings.ts). The far end's chain is climbed by each entry read whole
  -- (open part and hidden part, as the GM's device reads it), through renames; only tested here, never sent.
  cross join lateral (
    select coalesce((
      with recursive up as (
        select 0 as depth, n.data || coalesce(s.data, '{}'::jsonb) as whole
        from private.location_now(here.pack_id, f.far_entry) n
        left join public.library_entry_secrets s on s.id = n.id
        union all
        select up.depth + 1, n.data || coalesce(s.data, '{}'::jsonb)
        from up
        cross join lateral private.location_now(here.pack_id, btrim(up.whole ->> 'parentId', E' \t\n\r')) n
        left join public.library_entry_secrets s on s.id = n.id
        where up.depth < 11 and jsonb_typeof(up.whole -> 'parentId') = 'string'
      ),
      -- The nearest Area up the chain, the far end itself included, by the pack's format version; its arrival place.
      area as (
        select case when jsonb_typeof(a.whole -> 'arrivalId') = 'string' then btrim(a.whole ->> 'arrivalId', E' \t\n\r') else '' end as arrival
        from up a
        join public.packs ap on ap.id = here.pack_id
        where jsonb_typeof(a.whole -> 'type') = 'string'
          and private.place_type(btrim(a.whole ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
        order by a.depth
        limit 1
      )
      select ar.arrival <> ''
        and coalesce((select n.pack_entry_id from private.location_now(here.pack_id, ar.arrival) n), ar.arrival) = f.far_entry
        -- Left: the campaign's place for the far end has a visit not undone and moved on, by this group (#932's review,
        -- Important 3: a group that never stood there keeps its way in, story 9).
        and exists (
          select 1
          from made m
          join public.group_places v on v.place_id = m.id
          where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone
            and v.campaign_id = g.campaign_id and v.group_number = g.number and not v.undone and v.moved_on
        )
      from area ar
    ), false) as is_left
  ) left_landing
  -- DT3 (#944, way.reveal): whether the GM has shown this `hidden` route in this campaign (way_reveals, shown, not
  -- undone; through a rename, #1822).
  cross join lateral (
    select private.way_shown(g.campaign_id, here.pack_id, r.pack_entry_id) as is_shown
  ) revealed
  where g.campaign_id = campaign
    -- With nobody named: the GM every group, a player their own groups, as before. With a player named: only the
    -- campaign's GM, for that player's groups (private.group_read_as, C15f).
    and case
      when as_player is null then private.is_gm(campaign) or private.in_my_group(campaign, g.number)
      else private.group_read_as(campaign, g.number, as_player)
    end
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    -- #805's ⚑ 1, ruled A: a hidden route is unsent, but an `onlyAfter` way the GM has opened (only_after below). Hidden:
    -- as the pack hides it (private.way_hidden, #2025).
    and (
      not private.way_hidden(here.pack_id, r.pack_entry_id)
      or (coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') = 'object' and only_after.is_open)
      -- DT3 (#944): a hidden route the GM has revealed (revealed above); an `onlyAfter` one still waits to be opened.
      or revealed.is_shown
    )
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    -- EB8 (elb-7 A): an `onlyAfter` route only once opened, then sent even when `hidden` (#805's ⚑ 1, ruled A, above).
    and only_after.is_open
    -- FX3-2 (#932): no way back to a landing place this group has left (left_landing above).
    and not left_landing.is_left
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
