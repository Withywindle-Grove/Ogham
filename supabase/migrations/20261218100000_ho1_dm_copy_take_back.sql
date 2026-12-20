-- HO-1 (dungeon-maps fix round; review of PR 972, finding 1 c to f; hard rule 5): a take-back hides the players' copy
-- of a level's picture at once, in the database, whatever device made the take-back and whether a big map is open.
-- The copy (an asset of kind `mapView`, tied by public.level_grids.view_asset_id, sb-1) is a picture made on the GM's
-- device: after an Undo, a Hide again or a replaced grid it can still hold squares players no longer see. Now:
--   1. private.hide_players_copy() (a trigger, after update) sets the tied copy to visibility `gm` in the same
--      transaction as any change that shrinks what players see on a grid: a move undone (grid_moves.undone false to
--      true), a reveal hidden or undone (grid_reveals.hidden or .undone false to true), a grid replaced or undone
--      (level_grids.replaced or .undone false to true: the old grid's copy stays `gm` for good, as a replaced grid's
--      copy is never sent again), and a copy untied from its grid (level_grids.view_asset_id changed: map.setView's
--      Undo, or another copy tied). It runs under `grimoire.reverting` too (an Undo is the main case). It writes no log
--      line of its own: the change that ran it is logged. The quiet write: private.hold_copy sets the
--      transaction-local `grimoire.copy_quiet` around its write, and the assets' log_change trigger is made again (same
--      name, same function) with a `when` that skips a row written while it is set. Nothing else sets it.
--   2. public.send_level_view(grid, asset) (map.sendView, the GM's alone, unlogged as before): after the GM's device
--      uploads a fresh copy over the tied one, the copy is shown to players again (visibility `all`), quietly too.
--      Refused for anyone but the GM, for a grid replaced or undone, and for an asset that is not the grid's tied copy.
--      The write to assets ticks the campaign (assets' tick_campaign), so players read again.
--   3. public.level_for_players: `view` is null while the copy is held back (`gm`), and a new `held` is true then (a
--      copy is tied but waits for the GM's device): the players' card keeps the level, its fog read, and the map frame
--      waiting, rather than dropping the level until the copy comes back.
--   private.gridded_map_stays_gm still holds: it watches kind `map` (the original), never the copy. private.can_read_file
--   refuses a `gm` asset's file to players, so a held copy's file can't be signed by them.
-- builds on: public.level_for_players from 20261211180000_dm_c_955_dungeon_maps.sql
-- The assets' log_change trigger as in 20261020140000_m2_events.sql (dropped and made again at once, with the `when`).
-- What it changes, plainly. Adds four functions and three triggers, replaces one function (public.level_for_players:
-- `view` null while held, and `held`) and makes the assets' log_change trigger again with a `when`. Drops, renames and
-- deletes no data; changes no existing row.

-- 1. The quiet write -----------------------------------------------------------------------------------------------------

-- A row of assets written by the copy's hide or send (`grimoire.copy_quiet` set) is not logged: the change that caused
-- it is. Every other write is logged as before.
drop trigger log_change on public.assets;
create trigger log_change after insert or update or delete on public.assets
  for each row when (coalesce(current_setting('grimoire.copy_quiet', true), '') = '')
  execute function private.log_change();

-- A players' copy held back from players (visibility `gm`), quietly.
create function private.hold_copy(asset uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.copy_quiet', 'on', true);
  update public.assets a set visibility = 'gm' where a.id = hold_copy.asset and a.kind = 'mapView' and a.visibility <> 'gm';
  perform set_config('grimoire.copy_quiet', '', true);
end;
$$;
revoke execute on function private.hold_copy(uuid) from public, anon, authenticated;

-- The players' copies of a grid held back. `party_group`: the group whose squares shrank (a move's), or null for every
-- group's (a reveal, a grid). One copy a level for now (HO-2 makes one a group).
create function private.hide_level_copies(grid uuid, party_group integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.hold_copy(g.view_asset_id) from public.level_grids g where g.id = hide_level_copies.grid and g.view_asset_id is not null;
end;
$$;
revoke execute on function private.hide_level_copies(uuid, integer) from public, anon, authenticated;

-- 2. A take-back hides the copy --------------------------------------------------------------------------------------

create function private.hide_players_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'grid_moves' then
    if new.undone and not old.undone then
      perform private.hide_level_copies(new.grid_id, new.group_number);
    end if;
  elsif tg_table_name = 'grid_reveals' then
    if (new.undone and not old.undone) or (new.hidden and not old.hidden) then
      perform private.hide_level_copies(new.grid_id, null);
    end if;
  elsif tg_table_name = 'level_grids' then
    -- A copy untied from its grid (map.setView's Undo, or another copy tied) is no grid's: held back too.
    if old.view_asset_id is not null and old.view_asset_id is distinct from new.view_asset_id then
      perform private.hold_copy(old.view_asset_id);
    end if;
    if (new.replaced and not old.replaced) or (new.undone and not old.undone) then
      perform private.hide_level_copies(new.id, null);
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function private.hide_players_copy() from public, anon, authenticated;

create trigger hide_players_copy after update on public.grid_moves
  for each row when (new.undone and not old.undone) execute function private.hide_players_copy();
create trigger hide_players_copy after update on public.grid_reveals
  for each row when ((new.undone and not old.undone) or (new.hidden and not old.hidden)) execute function private.hide_players_copy();
create trigger hide_players_copy after update on public.level_grids
  for each row when ((new.replaced and not old.replaced) or (new.undone and not old.undone)
    or (old.view_asset_id is not null and old.view_asset_id is distinct from new.view_asset_id))
  execute function private.hide_players_copy();

-- 3. Sent again: shown again -----------------------------------------------------------------------------------------

-- map.sendView: the GM's device uploaded a fresh copy over the grid's tied one; players see it again. The first copy
-- of a grid is made shown (the app's insert) and tied by map.setView; this is for every copy after it.
create function public.send_level_view(grid uuid, asset uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  standing public.level_grids;
begin
  select * into standing from public.level_grids g where g.id = send_level_view.grid;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.';
  end if;
  if send_level_view.asset is null or standing.view_asset_id is distinct from send_level_view.asset then
    raise exception 'That isn''t the players'' copy of this map.';
  end if;
  perform set_config('grimoire.copy_quiet', 'on', true);
  update public.assets a set visibility = 'all'
  where a.id = send_level_view.asset and a.kind = 'mapView' and a.visibility <> 'all';
  perform set_config('grimoire.copy_quiet', '', true);
end;
$$;
revoke execute on function public.send_level_view(uuid, uuid) from public, anon;
grant execute on function public.send_level_view(uuid, uuid) to authenticated, service_role;

-- 4. What players read ------------------------------------------------------------------------------------------------

-- As in 20261211180000_dm_c_955_dungeon_maps.sql, plus: `view` only while the copy is shown (not `gm`), and `held`
-- while a tied copy is held back after a take-back (the GM's device sends it again).
create or replace function public.level_for_players(grid uuid, party_group integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  level public.level_grids;
  whole boolean;
  seen jsonb;
  seen_keys text[];
  shown_copy uuid;
begin
  select * into level from public.level_grids g where g.id = level_for_players.grid;
  if level.id is null or not private.grid_known(level, level_for_players.party_group) then
    return null;
  end if;
  whole := exists (
    select 1 from public.grid_reveals r where r.grid_id = level.id and r.squares is null and not r.hidden and not r.undone
  );
  select coalesce(jsonb_agg(jsonb_build_array(c, r) order by r, c), '[]'::jsonb) into seen
  from (
    select distinct (s ->> 0)::integer as c, (s ->> 1)::integer as r
    from (
      select m.explored as squares from public.grid_moves m
      where m.grid_id = level.id and not m.undone
        and m.group_number in (select private.grid_readers_groups(level.campaign_id, level_for_players.party_group))
      union all
      select r.squares from public.grid_reveals r
      where r.grid_id = level.id and r.squares is not null and not r.hidden and not r.undone
    ) lists, jsonb_array_elements(lists.squares) s
  ) q;
  select coalesce(array_agg(private.grid_key(s)), '{}') into seen_keys from jsonb_array_elements(seen) s;
  -- Changed (HO-1): the copy only while it is shown; held back after a take-back.
  select a.id into shown_copy from public.assets a where a.id = level.view_asset_id and a.visibility <> 'gm';
  return jsonb_build_object(
    'grid', level.id,
    'place', level.place_id,
    'width', level.width,
    'height', level.height,
    'feet', level.feet,
    'pixels', level.pixels,
    'view', shown_copy,
    'held', level.view_asset_id is not null and shown_copy is null,
    'whole', whole,
    'squares', case when whole then '[]'::jsonb else seen end,
    'walls', (
      select coalesce(jsonb_agg(jsonb_build_object('line', w -> 'line', 'squares', w -> 'squares') order by n), '[]'::jsonb)
      from jsonb_array_elements(level.walls) with ordinality as t(w, n)
      where whole or exists (select 1 from jsonb_array_elements(w -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    'doors', (
      select coalesce(jsonb_agg(jsonb_build_object('line', d -> 'line', 'squares', d -> 'squares', 'closed', coalesce(d -> 'closed', 'true'::jsonb)) order by n), '[]'::jsonb)
      from jsonb_array_elements(level.doors) with ordinality as t(d, n)
      where coalesce(d -> 'secret', 'false'::jsonb) <> 'true'::jsonb
        and (whole or exists (select 1 from jsonb_array_elements(d -> 'squares') s where private.grid_key(s) = any (seen_keys)))
    ),
    'markers', (
      select coalesce(jsonb_agg(jsonb_build_object('group', newest.group_number, 'col', newest.at_col, 'row', newest.at_row) order by newest.group_number), '[]'::jsonb)
      from (
        select distinct on (m.group_number) m.group_number, m.grid_id, m.at_col, m.at_row
        from public.grid_moves m
        where m.campaign_id = level.campaign_id and not m.undone
          and m.group_number in (select private.grid_readers_groups(level.campaign_id, level_for_players.party_group))
        order by m.group_number, m.created_at desc, m.id desc
      ) newest
      where newest.grid_id = level.id
    )
  );
end;
$$;
