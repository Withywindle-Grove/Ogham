-- DM-C (#955; docs/specs/dungeon-maps.md, Implementation Decisions DM3, DM4, DM5, DM6 and DM8, Testing Decisions
-- "Seam 2"; sitting B, sb-1 and sb-2): the database of the dungeon maps. No screen reads it yet (DM-D to DM-I build them).
--   1. public.level_grids: a level's grid (DM3), kept beside the map's campaign copy (an asset of kind `map`), the GM's
--      alone: the place that is the level, the copy, its size in squares, a square's feet, the picture's pixels a
--      square, and the file's walls and doors. Each wall and door names the squares it touches (`squares`), so the
--      players' read (6. below) is a set test, never geometry. One live grid a place: a new one replaces the old one
--      (`replaced`), in one request, so one Undo puts the old one back. public.add_level_grid (place.addGrid).
--   2. sb-1, the players' copy of the picture: a new asset kind `mapView`, read (row and file) by every member as any
--      asset at visibility `all` is, and never listed as a map of What we know (that list reads kinds `map` and
--      `handout`). The GM's device makes it and uploads it (DM-G, #959); public.set_level_view (map.setView) ties it to
--      the grid. The original copy stays the GM's: a map copy with a live grid can't be shown to players (a trigger on
--      public.assets), and a grid is refused for a copy shown to them.
--   3. public.grid_moves: the party's square and the squares it explored (DM4, DM5). One row a move: the group, the
--      grid, the squares moved into (`path`, the start left out), the square it stops on, its feet (squares × a
--      square's feet; none for a placing), the clock's seconds then (the turn: "Moved <spent> ft" sums a group's steps at
--      the clock's seconds now), and every square the move cleared (`explored`, the path's own squares included). A
--      group's marker is its newest live move; its explored squares are the union of its live moves'. So Undo of a move
--      (it marks the row undone) puts the marker back and removes only what that move added: a square another live
--      move also cleared stays explored. public.step_party (party.step, the GM's path) and public.place_party
--      (party.place, any square, no feet).
--   4. public.grid_reveals: squares the GM reveals to every player of the campaign (DM6): a room's outline (its squares)
--      or a whole level (no squares). public.reveal_grid (map.reveal) and public.hide_grid_reveal (map.hide, the
--      reveal hidden again; Undo puts it back).
--   5. The tables are the GM's alone, with the rules, triggers, log lines (the GM's, by private.log_audience's
--      default) and the campaign's tick every table has (perf_723).
--   6. What players read (rule 5): public.levels_for_players(campaign), the levels the reader knows (a level their
--      group was shown the place of, or has a live move on, or one with anything revealed), and
--      public.level_for_players(grid, party_group): the grid's size, the explored (by the reader's own groups) and revealed squares, the walls and doors that touch one of
--      them (a door marked `secret` never: "found" waits for the dungeon turn's way reveals, DM-G), the reader's own
--      groups' markers, and the players' copy of the picture. Never the original, never a key, never a trap. The GM may
--      read it for one group (Players' view).
--   7. sb-2, the caller's path: the scene loop's `moveOn` ask carries an optional path. private.request_move_on_ask
--      (newest: 20261210233000_sl1_909_caller_ask_own_group.sql) keeps, beside its six strings, `grid` (a live grid of
--      the campaign), `path` (1 to 500 squares, each next to the one before, inside the grid), `doors` (squares of the
--      path), and `feet`, worked out here (squares × a square's feet), never taken from the ask. A malformed path is
--      refused. The trigger request_rules_on_insert_move_on, the kind check and the read policy are unchanged.
--   8. The six commands' rows in logged_commands, their makings in undoable_makings (src/core/undo.ts keeps the same
--      list) and the three tables in undoable_tables.
-- builds on: private.request_move_on_ask from 20261210233000_sl1_909_caller_ask_own_group.sql
-- The assets kind check is the newest one's, 20261103200000_m5b_1b_place_picture.sql, with `mapView` added.
-- What it changes, plainly. Adds three tables with their rules, policies and triggers, one trigger on assets, 26
-- functions, and rows in logged_commands, undoable_makings and undoable_tables; replaces one function
-- (private.request_move_on_ask: it keeps a path) and the assets kind check (it gains `mapView`). Drops, renames and
-- deletes no data; changes no existing row.

-- 0. Squares ----------------------------------------------------------------------------------------------------------

-- A square is [column, row], whole numbers from 0, inside a grid of `width` by `height` squares.
create function private.grid_square_ok(square jsonb, width integer, height integer) returns boolean
language sql immutable set search_path = '' as $$
  -- The shape first, then the numbers (a case: the cast only runs on a whole number).
  select case
    when jsonb_typeof(square) = 'array' and jsonb_array_length(square) = 2
      and jsonb_typeof(square -> 0) = 'number' and jsonb_typeof(square -> 1) = 'number'
      and (square ->> 0) ~ '^[0-9]{1,4}$' and (square ->> 1) ~ '^[0-9]{1,4}$'
    then (square ->> 0)::integer < width and (square ->> 1)::integer < height
    else false
  end;
$$;

-- A square's key, "column,row": compares squares exactly (jsonb containment would match [2,1] with [1,2]).
create function private.grid_key(square jsonb) returns text
language sql immutable set search_path = '' as $$
  select (square ->> 0) || ',' || (square ->> 1);
$$;
revoke execute on function private.grid_key(jsonb) from public, anon, authenticated;
revoke execute on function private.grid_square_ok(jsonb, integer, integer) from public, anon, authenticated;

-- A list of squares: an array of at most `most` squares inside the grid (an empty one is a list too).
create function private.grid_squares_ok(squares jsonb, width integer, height integer, most integer) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(squares) = 'array' and jsonb_array_length(squares) <= most
    then not exists (select 1 from jsonb_array_elements(squares) s where not private.grid_square_ok(s, width, height))
    else false
  end;
$$;
revoke execute on function private.grid_squares_ok(jsonb, integer, integer, integer) from public, anon, authenticated;

-- A path: 1 to 500 squares inside the grid, each next to the one before (a side or a corner).
create function private.grid_path_ok(path jsonb, width integer, height integer) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(path) = 'array' and jsonb_array_length(path) between 1 and 500
      and private.grid_squares_ok(path, width, height, 500)
    then not exists (
      select 1 from generate_series(1, jsonb_array_length(path) - 1) i
      where greatest(
        abs((path -> i ->> 0)::integer - (path -> (i - 1) ->> 0)::integer),
        abs((path -> i ->> 1)::integer - (path -> (i - 1) ->> 1)::integer)
      ) <> 1
    )
    else false
  end;
$$;
revoke execute on function private.grid_path_ok(jsonb, integer, integer) from public, anon, authenticated;

-- The squares of these lists as one sorted list, each once.
create function private.grid_squares_union(a jsonb, b jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_array(c, r) order by r, c), '[]'::jsonb)
  from (
    select distinct (s ->> 0)::integer as c, (s ->> 1)::integer as r
    from jsonb_array_elements(coalesce(a, '[]'::jsonb) || coalesce(b, '[]'::jsonb)) s
  ) q;
$$;
revoke execute on function private.grid_squares_union(jsonb, jsonb) from public, anon, authenticated;

-- A wall or a door of the file: an object with the squares it touches (1 to 500) and its line (2 to 1000 points, each
-- [x, y] in squares); a door also says whether it is closed and may be marked secret (from the pack, DM2).
create function private.grid_piece_ok(piece jsonb, width integer, height integer, is_door boolean) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  -- One test at a time (plpgsql), so a length is only read from an array.
  if jsonb_typeof(piece) is distinct from 'object' then return false; end if;
  if jsonb_typeof(piece -> 'squares') is distinct from 'array' or jsonb_array_length(piece -> 'squares') not between 1 and 500 then
    return false;
  end if;
  if not private.grid_squares_ok(piece -> 'squares', width, height, 500) then return false; end if;
  if jsonb_typeof(piece -> 'line') is distinct from 'array' or jsonb_array_length(piece -> 'line') not between 2 and 1000 then
    return false;
  end if;
  if exists (
    select 1 from jsonb_array_elements(piece -> 'line') p
    where case when jsonb_typeof(p) = 'array'
      then jsonb_array_length(p) <> 2 or jsonb_typeof(p -> 0) <> 'number' or jsonb_typeof(p -> 1) <> 'number'
      else true end
  ) then
    return false;
  end if;
  if is_door and (coalesce(jsonb_typeof(piece -> 'closed'), 'boolean') <> 'boolean'
    or coalesce(jsonb_typeof(piece -> 'secret'), 'boolean') <> 'boolean') then
    return false;
  end if;
  return true;
end;
$$;
revoke execute on function private.grid_piece_ok(jsonb, integer, integer, boolean) from public, anon, authenticated;

-- 1. A level's grid ---------------------------------------------------------------------------------------------------

create table public.level_grids (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The level: the campaign's place whose map this is.
  place_id uuid not null references public.places (id) on delete cascade,
  -- The map's campaign copy (kind `map`), the GM's alone.
  asset_id uuid not null references public.assets (id) on delete cascade,
  -- The grid's size in squares, a square's size in feet, and the picture's pixels a square.
  width integer not null check (width between 1 and 500),
  height integer not null check (height between 1 and 500),
  feet integer not null check (feet between 1 and 1000),
  pixels integer not null check (pixels between 1 and 10000),
  -- The file's walls and doors, each with the squares it touches (private.grid_piece_ok).
  walls jsonb not null default '[]'::jsonb check (jsonb_typeof(walls) = 'array' and jsonb_array_length(walls) <= 20000),
  doors jsonb not null default '[]'::jsonb check (jsonb_typeof(doors) = 'array' and jsonb_array_length(doors) <= 2000),
  -- sb-1: the players' copy of the picture (kind `mapView`), every unexplored square painted dark; none yet.
  view_asset_id uuid references public.assets (id) on delete set null,
  -- A newer grid for the same place took its place (an Undo of that one puts it back).
  replaced boolean not null default false,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live grid a place.
create unique index level_grids_one_live on public.level_grids (place_id) where not replaced and not undone;
create index level_grids_campaign on public.level_grids (campaign_id);
create index level_grids_asset on public.level_grids (asset_id);

alter table public.level_grids enable row level security;
grant select, update on public.level_grids to authenticated;
grant select, insert, update, delete on public.level_grids to service_role;

-- The GM's alone: players read a level only through public.level_for_players.
create policy "level grids: the GM reads" on public.level_grids
  for select to authenticated using (private.is_gm(campaign_id));
create policy "level grids: an undo by the GM" on public.level_grids
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.level_grid_rules() returns trigger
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
    or new.height is distinct from old.height or new.feet is distinct from old.feet or new.pixels is distinct from old.pixels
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

-- Security invoker on purpose (as private.way_states_by_functions): a direct write through the API is refused unless
-- it is an undo putting things back; the functions below run as the database, so their writes pass.
create function private.level_grids_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.level_grids
  for each row execute function private.check_copy_version();
create trigger level_grid_rules before update on public.level_grids for each row
  when (not private.gone_account_cleared('public.level_grids', to_jsonb(old), to_jsonb(new))) execute function private.level_grid_rules();
create trigger level_grid_rules_on_insert before insert on public.level_grids
  for each row execute function private.level_grid_rules();
create trigger level_grids_by_functions before insert or update on public.level_grids
  for each row execute function private.level_grids_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.level_grids
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.level_grids
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.level_grids
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('level_grids');

-- place.addGrid: the GM keeps the file's grid beside the place's map copy. Refused for anyone but the campaign's GM, for
-- a copy that isn't this campaign's map, for one shown to players (the original stays the GM's, sb-1), and for a grid
-- that doesn't fit (a square, a wall or a door outside it). The place's live grid, if any, is replaced in the same
-- request. A repeat of the request gives back its grid.
create function public.add_level_grid(
  place uuid, asset uuid, width integer, height integer, feet integer, pixels integer,
  walls jsonb default '[]'::jsonb, doors jsonb default '[]'::jsonb
) returns public.level_grids
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('level_grids');
  here public.places;
  map_copy public.assets;
  found public.level_grids;
  wall_list jsonb := coalesce(add_level_grid.walls, '[]'::jsonb);
  door_list jsonb := coalesce(add_level_grid.doors, '[]'::jsonb);
begin
  if made is not null then
    select * into found from public.level_grids g where g.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into here from public.places p where p.id = add_level_grid.place;
  if (select auth.uid()) is null or here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if here.undone then
    raise exception 'That place isn''t in this campaign.';
  end if;
  select * into map_copy from public.assets a where a.id = add_level_grid.asset;
  if map_copy.id is null or map_copy.campaign_id <> here.campaign_id or map_copy.kind <> 'map' then
    raise exception 'That map isn''t in this campaign.';
  end if;
  if map_copy.visibility <> 'gm' then
    raise exception 'Players see this map. Hide it from them first: they see a level''s map through its fog.';
  end if;
  if add_level_grid.width is null or add_level_grid.width not between 1 and 500
    or add_level_grid.height is null or add_level_grid.height not between 1 and 500 then
    raise exception 'A map''s grid is 1 to 500 squares each way.';
  end if;
  if add_level_grid.feet is null or add_level_grid.feet not between 1 and 1000 then
    raise exception 'A square is 1 to 1000 feet.';
  end if;
  if add_level_grid.pixels is null or add_level_grid.pixels not between 1 and 10000 then
    raise exception 'That file''s grid can''t be read.';
  end if;
  if jsonb_typeof(wall_list) <> 'array' or jsonb_array_length(wall_list) > 20000 or exists (
    select 1 from jsonb_array_elements(wall_list) w where not private.grid_piece_ok(w, add_level_grid.width, add_level_grid.height, false)
  ) then
    raise exception 'That file''s walls can''t be read.';
  end if;
  if jsonb_typeof(door_list) <> 'array' or jsonb_array_length(door_list) > 2000 or exists (
    select 1 from jsonb_array_elements(door_list) d where not private.grid_piece_ok(d, add_level_grid.width, add_level_grid.height, true)
  ) then
    raise exception 'That file''s doors can''t be read.';
  end if;
  update public.level_grids g set replaced = true
  where g.place_id = here.id and not g.replaced and not g.undone;
  insert into public.level_grids (campaign_id, place_id, asset_id, width, height, feet, pixels, walls, doors)
  values (here.campaign_id, here.id, map_copy.id, add_level_grid.width, add_level_grid.height, add_level_grid.feet,
    add_level_grid.pixels, wall_list, door_list)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.add_level_grid(uuid, uuid, integer, integer, integer, integer, jsonb, jsonb) from public, anon;
grant execute on function public.add_level_grid(uuid, uuid, integer, integer, integer, integer, jsonb, jsonb) to authenticated, service_role;

-- 2. The players' copy of the picture (sb-1) --------------------------------------------------------------------------

alter table public.assets drop constraint assets_kind_check;
alter table public.assets add constraint assets_kind_check
  check (kind in ('portrait', 'sigil', 'handout', 'map', 'place', 'mapView'));

-- A map copy with a live grid stays the GM's: players see the level through its players' copy.
create function private.gridded_map_stays_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'map' and new.visibility <> 'gm' and new.visibility is distinct from old.visibility and exists (
    select 1 from public.level_grids g where g.asset_id = new.id and not g.replaced and not g.undone
  ) then
    raise exception 'Players see this level''s map through its fog, not the map itself.';
  end if;
  return new;
end;
$$;
revoke execute on function private.gridded_map_stays_gm() from public, anon, authenticated;
create trigger gridded_map_stays_gm before update of visibility on public.assets
  for each row execute function private.gridded_map_stays_gm();

-- map.setView: the GM ties the players' copy (an asset of kind `mapView` of the campaign, shown to every member) to the
-- grid, or takes it off (null). A logged change of the grid: Undo puts the one before back.
create function public.set_level_view(grid uuid, asset uuid) returns public.level_grids
language plpgsql security definer set search_path = '' as $$
declare
  standing public.level_grids;
  found public.level_grids;
begin
  select * into standing from public.level_grids g where g.id = set_level_view.grid for update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.';
  end if;
  if set_level_view.asset is not null and not exists (
    select 1 from public.assets a
    where a.id = set_level_view.asset and a.campaign_id = standing.campaign_id and a.kind = 'mapView' and a.visibility = 'all'
  ) then
    raise exception 'That isn''t the players'' copy of this map.';
  end if;
  if standing.view_asset_id is not distinct from set_level_view.asset then
    return standing;
  end if;
  update public.level_grids g set view_asset_id = set_level_view.asset where g.id = standing.id returning * into found;
  return found;
end;
$$;
revoke execute on function public.set_level_view(uuid, uuid) from public, anon;
grant execute on function public.set_level_view(uuid, uuid) to authenticated, service_role;

-- 3. The party's square and the squares it explored -------------------------------------------------------------------

create table public.grid_moves (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The group moved (1 is the party).
  group_number integer not null check (group_number between 1 and 50),
  grid_id uuid not null references public.level_grids (id) on delete cascade,
  -- step: along a path (party.step); place: set down on a square (party.place, no feet, no time).
  kind text not null check (kind in ('step', 'place')),
  -- The squares moved into, the start left out; the last is where the marker stops.
  path jsonb not null check (jsonb_typeof(path) = 'array' and jsonb_array_length(path) between 1 and 500),
  at_col integer not null check (at_col between 0 and 499),
  at_row integer not null check (at_row between 0 and 499),
  -- The move's feet: the path's squares × a square's feet; 0 for a placing.
  feet integer not null check (feet between 0 and 500000),
  -- The clock's seconds when it moved: the turn its feet count in.
  clock_seconds bigint not null,
  -- Every square this move cleared, the path's own included (DM5), each once.
  explored jsonb not null check (jsonb_typeof(explored) = 'array' and jsonb_array_length(explored) <= 20000),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index grid_moves_group on public.grid_moves (campaign_id, group_number, created_at);
create index grid_moves_grid on public.grid_moves (grid_id);

alter table public.grid_moves enable row level security;
grant select, update on public.grid_moves to authenticated;
grant select, insert, update, delete on public.grid_moves to service_role;

create policy "grid moves: the GM reads" on public.grid_moves
  for select to authenticated using (private.is_gm(campaign_id));
create policy "grid moves: an undo by the GM" on public.grid_moves
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Written once by the functions below; after that only an undo changes it (`undone`). Never removed (hard rule 4).
create function private.grid_move_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.group_number is distinct from old.group_number
    or new.grid_id is distinct from old.grid_id or new.kind is distinct from old.kind or new.path is distinct from old.path
    or new.at_col is distinct from old.at_col or new.at_row is distinct from old.at_row or new.feet is distinct from old.feet
    or new.clock_seconds is distinct from old.clock_seconds or new.explored is distinct from old.explored
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.grid_move_rules() from public, anon, authenticated;

create function private.grid_moves_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.grid_moves
  for each row execute function private.check_copy_version();
create trigger grid_move_rules before update on public.grid_moves for each row
  when (not private.gone_account_cleared('public.grid_moves', to_jsonb(old), to_jsonb(new))) execute function private.grid_move_rules();
create trigger grid_move_rules_on_insert before insert on public.grid_moves
  for each row execute function private.grid_move_rules();
create trigger grid_moves_by_functions before insert or update on public.grid_moves
  for each row execute function private.grid_moves_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.grid_moves
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines hold squares, so they are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.grid_moves
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.grid_moves
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('grid_moves');

-- The move both commands make: the GM's; a live grid of the campaign, a group of it, a path inside the grid, and the
-- squares cleared (inside it too; the path's own are added). A repeat of the request gives back its row.
create function private.add_grid_move(campaign uuid, party_group integer, grid uuid, move_kind text, path jsonb, explored jsonb)
returns public.grid_moves
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('grid_moves');
  level public.level_grids;
  found public.grid_moves;
  last_square jsonb;
  seconds bigint;
begin
  if made is not null then
    select * into found from public.grid_moves m where m.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(add_grid_move.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into level from public.level_grids g where g.id = add_grid_move.grid;
  if level.id is null or level.campaign_id <> add_grid_move.campaign or level.replaced or level.undone then
    raise exception 'That map isn''t in this campaign.';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = add_grid_move.campaign and g.number = add_grid_move.party_group) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if not private.grid_path_ok(add_grid_move.path, level.width, level.height) then
    raise exception 'That path isn''t on this map.';
  end if;
  if not private.grid_squares_ok(coalesce(add_grid_move.explored, '[]'::jsonb), level.width, level.height, 19500) then
    raise exception 'Those squares aren''t on this map.';
  end if;
  last_square := add_grid_move.path -> (jsonb_array_length(add_grid_move.path) - 1);
  select c.seconds into seconds from public.campaign_clocks c where c.campaign_id = add_grid_move.campaign;
  insert into public.grid_moves (campaign_id, group_number, grid_id, kind, path, at_col, at_row, feet, clock_seconds, explored)
  values (
    add_grid_move.campaign, add_grid_move.party_group, level.id, move_kind, add_grid_move.path,
    (last_square ->> 0)::integer, (last_square ->> 1)::integer,
    case when move_kind = 'step' then jsonb_array_length(add_grid_move.path) * level.feet else 0 end,
    coalesce(seconds, 0),
    private.grid_squares_union(add_grid_move.path, add_grid_move.explored)
  )
  returning * into found;
  return found;
end;
$$;
revoke execute on function private.add_grid_move(uuid, integer, uuid, text, jsonb, jsonb) from public, anon, authenticated;

-- party.step: the GM moves a group along a path of squares (the start left out), logged with its feet.
create function public.step_party(campaign uuid, party_group integer, grid uuid, path jsonb, explored jsonb default '[]'::jsonb)
returns public.grid_moves
language sql security definer set search_path = '' as $$
  select * from private.add_grid_move(campaign, party_group, grid, 'step', path, explored);
$$;
revoke execute on function public.step_party(uuid, integer, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.step_party(uuid, integer, uuid, jsonb, jsonb) to authenticated, service_role;

-- party.place: the GM sets a group down on any square of any level: no feet, no time.
-- `x` is the square's column, `y` its row.
create function public.place_party(campaign uuid, party_group integer, grid uuid, x integer, y integer, explored jsonb default '[]'::jsonb)
returns public.grid_moves
language sql security definer set search_path = '' as $$
  select * from private.add_grid_move(campaign, party_group, grid, 'place', jsonb_build_array(jsonb_build_array(x, y)), explored);
$$;
revoke execute on function public.place_party(uuid, integer, uuid, integer, integer, jsonb) from public, anon;
grant execute on function public.place_party(uuid, integer, uuid, integer, integer, jsonb) to authenticated, service_role;

-- 4. Revealed squares -------------------------------------------------------------------------------------------------

create table public.grid_reveals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  grid_id uuid not null references public.level_grids (id) on delete cascade,
  -- What the GM's line names: a room's key ("3. The Bone Larder"), or the level.
  label text check (label is null or length(btrim(label)) between 1 and 200),
  -- A room's outline; none: the whole level.
  squares jsonb check (squares is null or (jsonb_typeof(squares) = 'array' and jsonb_array_length(squares) between 1 and 20000)),
  -- Hidden again by map.hide (Undo puts it back).
  hidden boolean not null default false,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index grid_reveals_grid on public.grid_reveals (grid_id);
create index grid_reveals_campaign on public.grid_reveals (campaign_id);

alter table public.grid_reveals enable row level security;
grant select, update on public.grid_reveals to authenticated;
grant select, insert, update, delete on public.grid_reveals to service_role;

create policy "grid reveals: the GM reads" on public.grid_reveals
  for select to authenticated using (private.is_gm(campaign_id));
create policy "grid reveals: an undo by the GM" on public.grid_reveals
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.grid_reveal_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.hidden := false;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.grid_id is distinct from old.grid_id
    or new.label is distinct from old.label or new.squares is distinct from old.squares
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and (new.undone <> old.undone or (old.hidden and not new.hidden)) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.grid_reveal_rules() from public, anon, authenticated;

create function private.grid_reveals_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.grid_reveals
  for each row execute function private.check_copy_version();
create trigger grid_reveal_rules before update on public.grid_reveals for each row
  when (not private.gone_account_cleared('public.grid_reveals', to_jsonb(old), to_jsonb(new))) execute function private.grid_reveal_rules();
create trigger grid_reveal_rules_on_insert before insert on public.grid_reveals
  for each row execute function private.grid_reveal_rules();
create trigger grid_reveals_by_functions before insert or update on public.grid_reveals
  for each row execute function private.grid_reveals_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.grid_reveals
  for each row execute function private.refuse_when_retired();
-- No audience function: the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.grid_reveals
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.grid_reveals
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('grid_reveals');

-- map.reveal: the GM reveals a room's outline (its squares) or the whole level (no squares) to every player of the
-- campaign. Refused for anyone but the GM, for squares outside the grid, and for what is shown already (the same room's
-- squares, or the whole level). A repeat of the request gives back its row.
create function public.reveal_grid(grid uuid, label text default null, squares jsonb default null)
returns public.grid_reveals
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('grid_reveals');
  level public.level_grids;
  named text := nullif(left(btrim(coalesce(reveal_grid.label, '')), 200), '');
  outline jsonb;
  found public.grid_reveals;
begin
  if made is not null then
    select * into found from public.grid_reveals r where r.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into level from public.level_grids g where g.id = reveal_grid.grid;
  if (select auth.uid()) is null or level.id is null or not private.is_gm(level.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if level.replaced or level.undone then
    raise exception 'That map has changed since.';
  end if;
  if reveal_grid.squares is not null then
    if jsonb_typeof(reveal_grid.squares) <> 'array' or jsonb_array_length(reveal_grid.squares) = 0
      or not private.grid_squares_ok(reveal_grid.squares, level.width, level.height, 20000) then
      raise exception 'Those squares aren''t on this map.';
    end if;
    outline := private.grid_squares_union(reveal_grid.squares, null);
  end if;
  if exists (
    select 1 from public.grid_reveals r
    where r.grid_id = level.id and not r.hidden and not r.undone and r.squares is not distinct from outline
  ) then
    raise exception '%', case when outline is null then 'That level is shown already.' else 'That room is shown already.' end;
  end if;
  insert into public.grid_reveals (campaign_id, grid_id, label, squares)
  values (level.campaign_id, level.id, named, outline)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.reveal_grid(uuid, text, jsonb) from public, anon;
grant execute on function public.reveal_grid(uuid, text, jsonb) to authenticated, service_role;

-- map.hide: the GM hides a reveal again. A logged change of the reveal: Undo shows it again.
create function public.hide_grid_reveal(reveal uuid) returns public.grid_reveals
language plpgsql security definer set search_path = '' as $$
declare
  standing public.grid_reveals;
  found public.grid_reveals;
begin
  select * into standing from public.grid_reveals r where r.id = hide_grid_reveal.reveal for update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.undone or standing.hidden then
    if standing.hidden and not standing.undone and private.repeated_request('grid_reveals', standing.id) then
      return standing;
    end if;
    raise exception 'That is hidden already.';
  end if;
  update public.grid_reveals r set hidden = true where r.id = standing.id returning * into found;
  return found;
end;
$$;
revoke execute on function public.hide_grid_reveal(uuid) from public, anon;
grant execute on function public.hide_grid_reveal(uuid) to authenticated, service_role;

-- 6. What players read ------------------------------------------------------------------------------------------------

-- The reader's own groups (each a group with one of their characters in play), or, for the GM, the group asked for.
create function private.grid_readers_groups(campaign uuid, party_group integer) returns setof integer
language sql stable security definer set search_path = '' as $$
  select g.number from public.party_groups g
  where g.campaign_id = campaign
    and case when private.is_gm(campaign) then g.number = coalesce(party_group, 1)
      else private.in_my_group(campaign, g.number) and (party_group is null or g.number = party_group) end;
$$;
revoke execute on function private.grid_readers_groups(uuid, integer) from public, anon, authenticated;

-- A level the reader's group has visited: it was shown the level's place, or it stands or stood on the level's grid
-- (a live move of the group there: the marker stopping in a room makes the room the group's place, DM4).
create function private.grid_visited(grid public.level_grids, party_group integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.group_places gp
      where gp.campaign_id = grid.campaign_id and gp.place_id = grid.place_id and not gp.undone
        and gp.group_number in (select private.grid_readers_groups(grid.campaign_id, party_group))
        and private.visit_shown(gp.id)
    )
    or exists (
      select 1 from public.grid_moves m
      where m.grid_id = grid.id and not m.undone
        and m.group_number in (select private.grid_readers_groups(grid.campaign_id, party_group))
    );
$$;
revoke execute on function private.grid_visited(public.level_grids, integer) from public, anon, authenticated;

-- A level the reader knows: one their group visited, or one with anything revealed.
create function private.grid_known(grid public.level_grids, party_group integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select not grid.replaced and not grid.undone and private.is_member(grid.campaign_id) and (
    exists (select 1 from public.grid_reveals r where r.grid_id = grid.id and not r.hidden and not r.undone)
    or private.grid_visited(grid, party_group)
  );
$$;
revoke execute on function private.grid_known(public.level_grids, integer) from public, anon, authenticated;

-- The levels the reader knows (the players' level buttons, DM6): the grid, its place, and whether it was visited or
-- has anything revealed. Nothing else: the names are read where players read places.
create function public.levels_for_players(campaign uuid, party_group integer default null)
returns table (grid_id uuid, place_id uuid, visited boolean, revealed boolean)
language sql stable security definer set search_path = '' as $$
  select g.id, g.place_id,
    private.grid_visited(g, party_group),
    exists (select 1 from public.grid_reveals r where r.grid_id = g.id and not r.hidden and not r.undone)
  from public.level_grids g
  where g.campaign_id = campaign and private.grid_known(g, party_group)
  order by g.created_at, g.id;
$$;
revoke execute on function public.levels_for_players(uuid, integer) from public, anon;
grant execute on function public.levels_for_players(uuid, integer) to authenticated, service_role;

-- A level as players see it (DM6), or null when the reader doesn't know it: its size, the explored (the reader's
-- groups') and revealed squares (`whole`: the whole level is revealed), the walls and doors touching one of them (a
-- secret door never), the reader's groups' markers, and the players' copy of the picture. The GM may read it for one
-- group (Players' view; group 1 unless another is named).
create function public.level_for_players(grid uuid, party_group integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  level public.level_grids;
  whole boolean;
  seen jsonb;
  seen_keys text[];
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
  return jsonb_build_object(
    'grid', level.id,
    'place', level.place_id,
    'width', level.width,
    'height', level.height,
    'feet', level.feet,
    'pixels', level.pixels,
    'view', level.view_asset_id,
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
revoke execute on function public.level_for_players(uuid, integer) from public, anon;
grant execute on function public.level_for_players(uuid, integer) to authenticated, service_role;

-- 7. The caller's path on the moveOn ask (sb-2) -----------------------------------------------------------------------

-- The path part of a `moveOn` ask's prompt: {} when it sends none; else the live grid of the campaign it is on, the
-- path (1 to 500 squares, the start left out, each next to the one before, inside the grid), the doors on it (squares
-- of the path) and its feet, worked out here. A malformed path is refused.
create function private.move_on_path(campaign uuid, prompt jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  level public.level_grids;
  doors jsonb;
begin
  if jsonb_typeof(prompt) is distinct from 'object' or (not (prompt ? 'path') and not (prompt ? 'grid')) then
    return '{}'::jsonb;
  end if;
  if jsonb_typeof(prompt -> 'grid') is distinct from 'string' or (prompt ->> 'grid') !~ '^[0-9a-f-]{36}$' then
    raise exception 'That path isn''t on a map.';
  end if;
  select * into level from public.level_grids g
  where g.id = (prompt ->> 'grid')::uuid and g.campaign_id = move_on_path.campaign and not g.replaced and not g.undone;
  if level.id is null then
    raise exception 'That path isn''t on a map.';
  end if;
  if not private.grid_path_ok(prompt -> 'path', level.width, level.height) then
    raise exception 'That path isn''t on this map.';
  end if;
  doors := coalesce(prompt -> 'doors', '[]'::jsonb);
  if not private.grid_squares_ok(doors, level.width, level.height, 50)
    or exists (
      select 1 from jsonb_array_elements(doors) d
      where private.grid_key(d) <> all (array(select private.grid_key(p) from jsonb_array_elements(prompt -> 'path') p))
    ) then
    raise exception 'Those doors aren''t on the path.';
  end if;
  return jsonb_build_object(
    'grid', level.id::text,
    'path', prompt -> 'path',
    'doors', doors,
    'feet', jsonb_array_length(prompt -> 'path') * level.feet
  );
end;
$$;
revoke execute on function private.move_on_path(uuid, jsonb) from public, anon, authenticated;

-- As in 20261210233000_sl1_909_caller_ask_own_group.sql, plus: the prompt keeps the caller's path (private.move_on_path).
create or replace function private.request_move_on_ask() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  caller text;
  kept jsonb;
begin
  select c.settings ->> 'caller' into caller from public.campaigns c where c.id = new.campaign_id;
  if new.direction <> 'playerAsks' or new.actor_id is null or caller is null or caller <> new.actor_id::text
    or private.is_gm(new.campaign_id) then
    raise exception 'Only the caller asks the GM to move on.' using errcode = '42501';
  end if;
  new.group_number := coalesce(
    (select m.group_number from public.party_group_members m where m.campaign_id = new.campaign_id and m.actor_id = new.actor_id limit 1),
    1);
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into kept
  from jsonb_each(case when jsonb_typeof(new.prompt) = 'object' then new.prompt else '{}'::jsonb end) e
  where e.key in ('to', 'place', 'way', 'word', 'time', 'by')
    and jsonb_typeof(e.value) = 'string' and length(e.value #>> '{}') <= 200;
  -- Changed (DM-C, sb-2): the caller's path, checked, with its feet worked out here.
  new.prompt := kept || private.move_on_path(new.campaign_id, new.prompt);
  update public.requests r set status = 'withdrawn'
  where r.campaign_id = new.campaign_id and r.kind = 'moveOn' and r.status = 'waiting' and not r.undone
    and coalesce(r.group_number, 1) = new.group_number;
  return new;
end;
$$;
revoke execute on function private.request_move_on_ask() from public, anon, authenticated;

-- 8. The commands -----------------------------------------------------------------------------------------------------

-- All six the GM's alone (the path ask is the scene loop's request.send, the caller's).
insert into public.logged_commands (name, level, gm_only) values
  ('place.addGrid', 'simple', true),
  ('map.setView', 'verbose', true),
  ('party.step', 'simple', true),
  ('party.place', 'simple', true),
  ('map.reveal', 'simple', true),
  ('map.hide', 'simple', true);
-- A grid, a move and a reveal each make a row (Undo marks it undone).
insert into public.undoable_makings (name) values ('place.addGrid'), ('party.step'), ('party.place'), ('map.reveal');
