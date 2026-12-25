-- A way's marks read through a pack update's rename (#1822; hard rule 5). A campaign keeps what the GM did to a way under
-- the route's pack id: shown or hidden again (public.way_reveals), let through or opened (public.way_states), a door's
-- state (public.door_states). After an update renamed the route (`replaces`), nothing under the old id was found.
--
-- The rule, the same for the three, and the same in the app (src/modules/expedition/renamedWays.ts):
--   * the mark under the route's id now decides;
--   * with none, the marks under the ids it had before count only when every one of those ids has a live mark and is this
--     route's alone (no other route of the pack claims it or still has it); the newest mark is then the GM's last word.
--     Anything else reads as no mark: a way the GM never showed under one of its ids stays hidden.
-- So: an old id that two routes claim shows neither; a route that joins two old ones, one of them never shown, is not
-- shown; a way hidden under its first id and shown under its second is shown.
--
-- What it changes, plainly.
--   1. private.route_ids_before, private.way_state_kept and private.door_kept, new: the rule above.
--   2. private.way_shown, private.door_now, public.campaign_ways_on, public.open_way and private.open_locked_way read by it.
--   3. public.reveal_way: "shown already" and "hidden already" are asked by it. Hide again on a way whose only marks are
--      under old ids changes the newest of them: it stays under the id it was made with, and one Undo puts it back.
--   4. public.set_door_state: the door's state and the state under its block are read by it. A change is still kept under
--      the route's id now.
--   5. private.hide_copies_of_renamed_way, new, with its trigger: a mark under an old id that stops showing its way holds
--      back the players' painted copies of the levels tied to the way by its id now, as private.hide_copies_of_way does
--      for the mark's own id.
-- Adds four functions and one trigger; replaces seven bodies, each from its newest definition, with the same signatures,
-- return columns, security settings and grants. Rewrites no stored id and no stored row; drops, renames and deletes nothing.
-- builds on: private.way_shown, private.door_now, public.set_door_state and public.reveal_way from
-- 20261226021554_m11_1791_dungeon_doors.sql
-- builds on: public.campaign_ways_on from 20261216210000_fix_1302b_more_place_names_plain.sql
-- builds on: public.open_way and private.open_locked_way from 20261209150000_eb8_805_way_states.sql

-- 1. The rule ----------------------------------------------------------------------------------------------------------

-- The ids a route had before (`replaces`, read on the whole entry), when each is this route's alone; else none.
create function private.route_ids_before(pack uuid, route text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
declare
  ids text[];
begin
  select array_agg(distinct o.id) into ids
  from unnest(private.replaces_of(private.route_whole(route_ids_before.pack, route_ids_before.route))) o(id)
  where o.id <> route_ids_before.route;
  if ids is null or exists (
    select 1
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    where e.pack_id = route_ids_before.pack and e.kind = 'route' and not e.removed and e.pack_entry_id <> route_ids_before.route
      and (e.pack_entry_id = any (ids) or private.replaces_of(e.data || coalesce(s.data, '{}'::jsonb)) && ids)
  ) then
    return '{}';
  end if;
  return ids;
end;
$$;

-- Whether the GM has shown a way in this campaign (way.reveal). As in 20261226021554_m11_1791_dungeon_doors.sql, plus the
-- marks under the ids it had before; two of the same moment: hidden.
create or replace function private.way_shown(campaign uuid, pack uuid, route text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  ids text[];
  said boolean;
begin
  select r.shown into said from public.way_reveals r
  where r.campaign_id = way_shown.campaign and r.pack_id = way_shown.pack and r.route_entry_id = way_shown.route and not r.undone;
  if found then return said; end if;
  ids := private.route_ids_before(way_shown.pack, way_shown.route);
  if ids = '{}' then return false; end if;
  select count(*) = cardinality(ids) and (array_agg(r.shown order by r.updated_at desc, r.shown))[1] into said
  from public.way_reveals r
  where r.campaign_id = way_shown.campaign and r.pack_id = way_shown.pack and r.route_entry_id = any (ids) and not r.undone;
  return coalesce(said, false);
end;
$$;

-- Whether a way has this state in this campaign (`open`: let through its lock; `opened`: Open the way).
create function private.way_state_kept(campaign uuid, pack uuid, route text, state text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  ids text[];
begin
  if exists (
    select 1 from public.way_states w
    where w.campaign_id = way_state_kept.campaign and w.pack_id = way_state_kept.pack and w.route_entry_id = way_state_kept.route
      and w.state = way_state_kept.state and not w.undone
  ) then
    return true;
  end if;
  ids := private.route_ids_before(way_state_kept.pack, way_state_kept.route);
  return ids <> '{}' and (
    select count(*) = cardinality(ids) from public.way_states w
    where w.campaign_id = way_state_kept.campaign and w.pack_id = way_state_kept.pack and w.route_entry_id = any (ids)
      and w.state = way_state_kept.state and not w.undone
  );
end;
$$;

-- What the GM recorded of a way's door in this campaign; no row (every field null) when nothing is.
create function private.door_kept(campaign uuid, pack uuid, route text) returns public.door_states
language plpgsql stable security definer set search_path = '' as $$
declare
  ids text[];
  kept public.door_states;
begin
  select * into kept from public.door_states d
  where d.campaign_id = door_kept.campaign and d.pack_id = door_kept.pack and d.route_entry_id = door_kept.route and not d.undone;
  if found then return kept; end if;
  ids := private.route_ids_before(door_kept.pack, door_kept.route);
  if ids <> '{}' and cardinality(ids) = (
    select count(*) from public.door_states d
    where d.campaign_id = door_kept.campaign and d.pack_id = door_kept.pack and d.route_entry_id = any (ids) and not d.undone
  ) then
    select * into kept from public.door_states d
    where d.campaign_id = door_kept.campaign and d.pack_id = door_kept.pack and d.route_entry_id = any (ids) and not d.undone
    order by d.updated_at desc, d.route_entry_id limit 1;
  end if;
  return kept;
end;
$$;

-- As in 20261226021554_m11_1791_dungeon_doors.sql, but what is kept is read by the rule above.
create or replace function private.door_now(campaign uuid, pack uuid, route text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case d.state when 'spiked' then 'open' else d.state end from private.door_kept(door_now.campaign, door_now.pack, door_now.route) d),
    case when private.way_state_kept(door_now.campaign, door_now.pack, door_now.route, 'open') then 'open' end,
    (select case when jsonb_typeof(r.whole -> 'locked') = 'object' then 'locked' when r.whole -> 'stuck' = 'true'::jsonb then 'stuck' end
     from (select private.route_whole(door_now.pack, door_now.route) as whole) r),
    'open'
  );
$$;
revoke execute on function private.route_ids_before(uuid, text) from public, anon, authenticated;
revoke execute on function private.way_state_kept(uuid, uuid, text, text) from public, anon, authenticated;
revoke execute on function private.door_kept(uuid, uuid, text) from public, anon, authenticated;

-- 2. The commands ------------------------------------------------------------------------------------------------------

-- way.reveal: as in 20261226021554_m11_1791_dungeon_doors.sql, plus: whether the way is shown is asked through a rename,
-- and Hide again changes the newest mark under an old id when there is none under the id now.
create or replace function public.reveal_way(campaign uuid, pack uuid, route text, label text default null, shown boolean default true, sights jsonb default null)
returns public.way_reveals
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('way_reveals');
  route_said text := private.stock_trim(coalesce(reveal_way.route, ''));
  named text := nullif(left(private.stock_trim(coalesce(reveal_way.label, '')), 200), '');
  showing boolean := coalesce(reveal_way.shown, true);
  standing public.way_reveals;
  found public.way_reveals;
begin
  if made is not null then
    select * into found from public.way_reveals w where w.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(reveal_way.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = reveal_way.campaign and cp.pack_id = reveal_way.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  if route_said = '' or length(route_said) > 200 or private.route_whole(reveal_way.pack, route_said) is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if not private.way_hidden(reveal_way.pack, route_said) then
    raise exception 'That way isn''t hidden.';
  end if;
  select * into standing from public.way_reveals w
  where w.campaign_id = reveal_way.campaign and w.pack_id = reveal_way.pack and w.route_entry_id = route_said and not w.undone
  for update;
  if standing.id is null and not showing then
    select * into standing from public.way_reveals w
    where w.campaign_id = reveal_way.campaign and w.pack_id = reveal_way.pack and not w.undone
      and w.route_entry_id = any (private.route_ids_before(reveal_way.pack, route_said))
    order by w.updated_at desc, w.shown limit 1
    for update;
  end if;
  if private.way_shown(reveal_way.campaign, reveal_way.pack, route_said) = showing then
    -- A repeat of this request (it changed the row it names): the row as it left it.
    if standing.id is not null and private.repeated_request('way_reveals', standing.id) then
      return standing;
    end if;
    raise exception '%', case when showing then 'That way is shown already.' else 'That way is hidden already.' end;
  end if;
  if standing.id is not null then
    update public.way_reveals w set shown = showing, label = coalesce(named, w.label) where w.id = standing.id returning * into found;
  else
    insert into public.way_reveals (campaign_id, pack_id, route_entry_id, label)
    values (reveal_way.campaign, reveal_way.pack, route_said, named)
    returning * into found;
  end if;
  perform private.keep_sights(reveal_way.campaign, reveal_way.sights, false);
  return found;
end;
$$;

-- A mark under an old id that stops showing its way: its door may be in a painted copy of a level tied by the id now.
create function private.hide_copies_of_renamed_way() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.hide_level_copies(t.grid_id, null) from public.level_door_ties t
  where t.campaign_id = new.campaign_id and t.pack_id = new.pack_id
    and exists (
      select 1 from jsonb_array_elements(t.ties) x
      where new.route_entry_id = any (private.replaces_of(private.route_whole(t.pack_id, x ->> 'route')))
    );
  return null;
end;
$$;
revoke execute on function private.hide_copies_of_renamed_way() from public, anon, authenticated;
create trigger hide_players_copy_renamed after update on public.way_reveals
  for each row when (old.shown and not old.undone and (new.undone or not new.shown)) execute function private.hide_copies_of_renamed_way();

-- door.setState: as in 20261226021554_m11_1791_dungeon_doors.sql, plus: `kept`, what is recorded of the door, is read
-- through a rename; a change to a door recorded under an old id makes a row under the id now.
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
    -- Only a door that no way of the pack names keeps a state of its own: the ties must be known, and this door in none.
    if route_said <> '' or set_door_state.door is null or set_door_state.door not between 0 and jsonb_array_length(level.doors) - 1
      or not exists (select 1 from public.level_door_ties t where t.grid_id = level.id)
      or exists (select 1 from public.level_door_ties t, jsonb_array_elements(t.ties) x where t.grid_id = level.id and (x ->> 'door')::integer = set_door_state.door) then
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
    if coalesce(whole ->> 'type', '') not in ('door', 'secret') and set_door_state.seen is null then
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
    if state_said = 'locked' and not private.key_carried(set_door_state.campaign, set_door_state.pack, private.stock_trim(coalesce(whole #>> '{locked,keyItemId}', ''))) then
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

-- way.open: as in 20261209150000_eb8_805_way_states.sql, but "open already" is asked through a rename.
create or replace function public.open_way(campaign uuid, pack uuid, route text, label text default null) returns public.way_states
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('way_states');
  route_said text := private.stock_trim(coalesce(open_way.route, ''));
  named text := nullif(left(private.stock_trim(coalesce(open_way.label, '')), 200), '');
  whole jsonb;
  found public.way_states;
begin
  if made is not null then
    select * into found from public.way_states w where w.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(open_way.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = open_way.campaign and cp.pack_id = open_way.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  if route_said = '' or length(route_said) > 200 then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  whole := private.route_whole(open_way.pack, route_said);
  if whole is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if coalesce(jsonb_typeof(whole -> 'onlyAfter'), '') <> 'object' then
    raise exception 'That way doesn''t wait to be opened.';
  end if;
  if private.way_state_kept(open_way.campaign, open_way.pack, route_said, 'opened') then
    raise exception 'That way is open already.';
  end if;
  insert into public.way_states (campaign_id, pack_id, route_entry_id, state, label)
  values (open_way.campaign, open_way.pack, route_said, 'opened', named)
  returning * into found;
  return found;
end;
$$;

-- A lock's Yes: as in 20261209150000_eb8_805_way_states.sql, but "open already" is asked through a rename.
create or replace function private.open_locked_way(campaign uuid, place uuid, route text, label text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  route_said text := private.stock_trim(coalesce(open_locked_way.route, ''));
  named text := nullif(left(private.stock_trim(coalesce(open_locked_way.label, '')), 200), '');
  pack uuid;
  whole jsonb;
begin
  if not private.is_gm(open_locked_way.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select p.pack_id into pack from public.places p where p.id = open_locked_way.place and p.campaign_id = open_locked_way.campaign;
  if pack is null or route_said = '' or length(route_said) > 200 then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  whole := private.route_whole(pack, route_said);
  if whole is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if coalesce(jsonb_typeof(whole -> 'locked'), '') <> 'object' then
    raise exception 'That way has no lock.';
  end if;
  if private.way_state_kept(open_locked_way.campaign, pack, route_said, 'open') then
    return;
  end if;
  insert into public.way_states (campaign_id, pack_id, route_entry_id, state, label)
  values (open_locked_way.campaign, pack, route_said, 'open', named);
end;
$$;

-- 3. The players' ways on ----------------------------------------------------------------------------------------------

-- As in 20261216210000_fix_1302b_more_place_names_plain.sql, but `only_after` and `revealed` are read by the rule above.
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
    private.route_ways(w.whole -> 'travel'),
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
    -- #805's ⚑ 1, ruled A: a `hidden` route is unsent, but an `onlyAfter` way the GM has opened (only_after below).
    and (
      coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb
      or (coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') = 'object' and only_after.is_open)
      -- DT3 (#944): a `hidden` route the GM has revealed (revealed above); an `onlyAfter` one still waits to be opened.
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
