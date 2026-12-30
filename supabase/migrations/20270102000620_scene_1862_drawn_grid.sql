-- A level's grid with no map file (#1862; docs/specs/crosshatch-maps.md, CM3, "A grid with no picture"): a level that the
-- app draws itself can hold the party, its plan and its doors, as a level with a map file does.
--   1. public.level_grids.asset_id may be empty: the grid was made from the pack's squares, and has no picture.
--   2. public.draw_level_grid (place.drawGrid): the GM's alone. A place with a live grid gives that one back, unchanged, so
--      two devices, or one that asks twice, make one grid. The size, the feet, the walls and the doors are checked as
--      public.add_level_grid checks them. `pixels` is the app's own choice with no picture: 70, a common map file's, or fewer
--      on a large level, so that a players' copy cut at this size stays within the 2,400 pixels of a kept map.
-- A map file added later replaces a drawn grid as it replaces an older file's (public.add_level_grid), and its Undo puts
-- the drawn one back. That function, private.level_grid_rules and private.gridded_map_stays_gm need no change: each of
-- them compares an asset's id with the grid's, and an empty one is no asset's.
-- The event is the GM's, named after its table (level_grids.insert): place.drawGrid has no row in logged_commands, because
-- it changes nothing in the game. So it is in no undoable_makings either.
-- no-canary: draw_level_grid answers the GM alone with their own grid, and refuses everyone else before it reads anything out.
-- Lets one column be empty and adds one function. Replaces no function; changes no row; drops, renames and deletes no data.

alter table public.level_grids alter column asset_id drop not null;

create function public.draw_level_grid(
  place uuid, width integer, height integer, feet integer, walls jsonb default '[]'::jsonb, doors jsonb default '[]'::jsonb
) returns public.level_grids
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  found public.level_grids;
  wall_list jsonb := coalesce(draw_level_grid.walls, '[]'::jsonb);
  door_list jsonb := coalesce(draw_level_grid.doors, '[]'::jsonb);
begin
  select * into here from public.places p where p.id = draw_level_grid.place;
  if (select auth.uid()) is null or here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The place is locked, so of two calls at once the later one finds the earlier one's grid.
  select * into here from public.places p where p.id = draw_level_grid.place for update;
  if here.id is null or here.undone then
    raise exception 'That place isn''t in this campaign.';
  end if;
  select * into found from public.level_grids g where g.place_id = here.id and not g.replaced and not g.undone;
  if found.id is not null then
    return found;
  end if;
  if draw_level_grid.width is null or draw_level_grid.width not between 1 and 500
    or draw_level_grid.height is null or draw_level_grid.height not between 1 and 500 then
    raise exception 'A map''s grid is 1 to 500 squares each way.';
  end if;
  if draw_level_grid.feet is null or draw_level_grid.feet not between 1 and 1000 then
    raise exception 'A square is 1 to 1000 feet.';
  end if;
  if jsonb_typeof(wall_list) <> 'array' or jsonb_array_length(wall_list) > 20000 or exists (
    select 1 from jsonb_array_elements(wall_list) w where not private.grid_piece_ok(w, draw_level_grid.width, draw_level_grid.height, false)
  ) then
    raise exception 'That level''s walls can''t be read.';
  end if;
  if jsonb_typeof(door_list) <> 'array' or jsonb_array_length(door_list) > 2000 or exists (
    select 1 from jsonb_array_elements(door_list) d where not private.grid_piece_ok(d, draw_level_grid.width, draw_level_grid.height, true)
  ) then
    raise exception 'That level''s doors can''t be read.';
  end if;
  insert into public.level_grids (campaign_id, place_id, asset_id, width, height, feet, pixels, walls, doors)
  values (here.campaign_id, here.id, null, draw_level_grid.width, draw_level_grid.height, draw_level_grid.feet,
    least(70, 2400 / greatest(draw_level_grid.width, draw_level_grid.height)), wall_list, door_list)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.draw_level_grid(uuid, integer, integer, integer, jsonb, jsonb) from public, anon;
grant execute on function public.draw_level_grid(uuid, integer, integer, integer, jsonb, jsonb) to authenticated, service_role;
