-- The feet in one square of a level's map can be changed (#2429, tsr-34). Until now the size was set when the map file
-- was added and never after, and the app took 5 ft where the pack gave none. The GM now types it, and changes it later.
--   1. public.set_grid_feet (place.setGridFeet): the GM's alone; a live grid's feet, 1 to 1000. The same size again
--      writes nothing.
--   2. private.level_grid_rules lets `feet` change. A write that is not a function's or an Undo's stays refused by
--      private.level_grids_by_functions; every other column stays as it was kept.
--   3. The command's row in logged_commands. Its Undo is a change's: the old size back.
-- A change moves no group and takes back no square, reveal or plan. The feet of the moves already made stay as logged.
-- Players read the size as before, in public.level_for_players, and nothing new.
-- builds on: private.level_grid_rules from 20261211180000_dm_c_955_dungeon_maps.sql
-- no-canary: set_grid_feet answers the GM alone with their own grid, and refuses everyone else before it reads anything out.
-- Adds one function and one row, and replaces one function (same signature, settings and rights). Changes no stored
-- grid; drops, renames and deletes nothing.

create or replace function private.level_grid_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.replaced := false;
    new.undone := false;
    new.view_asset_id := null;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.place_id is distinct from old.place_id
    or new.asset_id is distinct from old.asset_id or new.width is distinct from old.width
    or new.height is distinct from old.height or new.pixels is distinct from old.pixels
    or new.walls is distinct from old.walls or new.doors is distinct from old.doors
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and (new.undone <> old.undone or (old.replaced and not new.replaced)) then
    raise exception 'That can''t be changed.';
  end if;
  -- An undo putting a grid back while the place has a newer one: the newer one is undone first.
  if reverting and not new.replaced and not new.undone and (old.replaced or old.undone) and exists (
    select 1 from public.level_grids g
    where g.place_id = new.place_id and g.id <> new.id and not g.replaced and not g.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  -- Nor while its map copy is shown to players (sb-1: the original stays the GM's).
  if reverting and not new.replaced and not new.undone and (old.replaced or old.undone) and exists (
    select 1 from public.assets a where a.id = new.asset_id and a.visibility <> 'gm'
  ) then
    raise exception 'Players see this map. Hide it from them first: they see a level''s map through its fog.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.level_grid_rules() from public, anon, authenticated;

-- place.setGridFeet. The row is locked, so two changes at once come one after the other.
create function public.set_grid_feet(grid uuid, feet integer) returns public.level_grids
language plpgsql security definer set search_path = '' as $$
declare
  level public.level_grids;
begin
  select * into level from public.level_grids g where g.id = set_grid_feet.grid for update;
  if (select auth.uid()) is null or level.id is null or not private.is_gm(level.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if level.replaced or level.undone then
    raise exception 'That map has changed since.';
  end if;
  if set_grid_feet.feet is null or set_grid_feet.feet not between 1 and 1000 then
    raise exception 'A square is 1 to 1000 feet.';
  end if;
  if level.feet = set_grid_feet.feet then
    return level;
  end if;
  update public.level_grids g set feet = set_grid_feet.feet where g.id = level.id returning * into level;
  return level;
end;
$$;
revoke execute on function public.set_grid_feet(uuid, integer) from public, anon;
grant execute on function public.set_grid_feet(uuid, integer) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('place.setGridFeet', 'simple', true);
