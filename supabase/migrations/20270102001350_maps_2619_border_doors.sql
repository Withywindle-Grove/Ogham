-- A hidden door in the map's own border (#2619, point 2; hard rule 5: hidden means hidden).
--
-- Players are sent a hidden door as plain wall (#1791, #1590). In the grid's own border, where the map file draws no wall,
-- that left one lone piece of wall on the border: it told of the door. Now a hidden door in the border is sent as wall
-- only where the border is walled there, and is left out elsewhere.
--
-- What it changes, plainly. Adds one function; replaces one. Reads only: no table, no data and no permission changes.
-- builds on: public.level_for_players from 20270102001070_maps_1590_1619_1863.sql

-- The walls players are sent of a level, as edges (private.wall_edges): the file's walls, and each hidden door (`hid`,
-- the doors' numbers from 0) as wall. A hidden door in the grid's own border (an edge with one square) only where the
-- border is walled there: the run of walls and doors that it stands in, side by side along that border, holds a wall, or
-- a wall or a door turns away from the border at each end of it (a corridor's end; at a corner, the other border's).
-- Known limit: in a file that draws no border walls, such a corridor's end reads as walled, not open.
create function private.players_walls(walls jsonb, doors jsonb, hid integer[], width integer, height integer) returns setof jsonb
language sql immutable set search_path = '' as $$
  with walled as (
    select edge from private.wall_edges((select coalesce(jsonb_agg(w -> 'line'), '[]'::jsonb) from jsonb_array_elements(walls) w), width, height) edge
  ),
  hidden as (
    select edge from private.wall_edges((
      select coalesce(jsonb_agg(d -> 'line'), '[]'::jsonb) from jsonb_array_elements(doors) with ordinality t(d, n) where n - 1 = any (hid)
    ), width, height) edge
  ),
  pieces as (
    select edge, true as wall from walled
    union all
    select edge, false from private.wall_edges((select coalesce(jsonb_agg(d -> 'line'), '[]'::jsonb) from jsonb_array_elements(doors) d), width, height) edge
  ),
  -- The border's edges with a wall or any door in them: whether it stands upright, on which line, and how far along it.
  border as (
    select edge, wall, x0 = x1 as upright, case when x0 = x1 then x0 else y0 end as side, case when x0 = x1 then y0 else x0 end as at,
      -- The line of its one square, across the border.
      case when x0 = x1 then col else row end as inner_line
    from (
      select edge, bool_or(wall) as wall, (edge #>> '{line,0,0}')::integer as x0, (edge #>> '{line,0,1}')::integer as y0,
        (edge #>> '{line,1,0}')::integer as x1, (edge #>> '{squares,0,0}')::integer as col, (edge #>> '{squares,0,1}')::integer as row
      from pieces
      where jsonb_array_length(edge -> 'squares') = 1
      group by edge
    ) b
  ),
  -- Edges side by side share one number: how far along, less their place in the list.
  numbered as (
    select b.*, b.at - row_number() over (partition by b.upright, b.side order by b.at) as run from border b
  ),
  runs as (
    select upright, inner_line, bool_or(wall) as holds_wall, min(at) as first, max(at) + 1 as past, array_agg(edge) as edges
    from numbered group by upright, side, inner_line, run
  )
  select edge from walled
  union all
  select h.edge from hidden h
  where not exists (select 1 from walled w where w.edge = h.edge)
    and (jsonb_array_length(h.edge -> 'squares') > 1 or exists (
      select 1 from runs r
      where h.edge = any (r.edges) and (r.holds_wall or not exists (
        -- An end of the run where no wall or door turns away from the border.
        select 1 from unnest(array[r.first, r.past]) stop
        where not exists (
          select 1 from pieces p
          where p.edge -> 'line' = case when r.upright then jsonb_build_array(jsonb_build_array(r.inner_line, stop), jsonb_build_array(r.inner_line + 1, stop))
            else jsonb_build_array(jsonb_build_array(stop, r.inner_line), jsonb_build_array(stop, r.inner_line + 1)) end
        )
      ))
    ));
$$;
revoke execute on function private.players_walls(jsonb, jsonb, integer[], integer, integer) from public, anon, authenticated;

-- As in 20270102001070_maps_1590_1619_1863.sql, but `walls` come from private.players_walls (#2619).
create or replace function public.level_for_players(grid uuid, party_group integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  level public.level_grids;
  groups integer[];
  found_map boolean;
  fresh timestamptz;
  seen jsonb;
  seen_keys text[];
  copies jsonb;
  drawn boolean;
  unsafe boolean;
  tied boolean;
  hid integer[];
begin
  select * into level from public.level_grids g where g.id = level_for_players.grid;
  if level.id is null or not private.grid_known(level, level_for_players.party_group) then
    return null;
  end if;
  groups := array(select private.grid_readers_groups(level.campaign_id, level_for_players.party_group));
  unsafe := private.level_unsafe(level);
  tied := exists (select 1 from public.level_door_ties t where t.grid_id = level.id);
  hid := case when unsafe then array(select generate_series(0, jsonb_array_length(level.doors) - 1)) else private.hidden_doors(level) end;
  found_map := exists (select 1 from public.grid_reveals r where r.grid_id = level.id and r.whole and not r.hidden and not r.undone);
  -- Each square with the first time it was seen; the newest of those is when they last saw new ground.
  select coalesce(jsonb_agg(jsonb_build_array(c, r) order by r, c), '[]'::jsonb), max(first_seen) into seen, fresh
  from (
    select (s ->> 0)::integer as c, (s ->> 1)::integer as r, min(lists.at) as first_seen
    from (
      select m.explored as squares, m.created_at as at from public.grid_moves m
      where m.grid_id = level.id and not m.undone and m.group_number = any (groups)
      union all
      select r.squares, r.created_at from public.grid_reveals r
      where r.grid_id = level.id and r.squares is not null and not r.hidden and not r.undone
    ) lists, jsonb_array_elements(lists.squares) s
    group by 1, 2
  ) q;
  select coalesce(array_agg(private.grid_key(s)), '{}') into seen_keys from jsonb_array_elements(seen) s;
  -- Each of the reader's groups' own copy, shown or held back (HO-2): a picture, or the app's drawing (#1863).
  select coalesce(jsonb_agg(own.copy order by own.group_number), '[]'::jsonb), coalesce(bool_or(own.by_app), false) into copies, drawn
  from (
    select v.group_number, false as by_app, jsonb_build_object(
        'group', v.group_number,
        'view', case when a.visibility <> 'gm' and not unsafe then a.id end,
        'held', a.visibility = 'gm' or unsafe
      ) as copy
    from public.level_grid_views v
    join public.assets a on a.id = v.asset_id
    where v.grid_id = level.id and not v.undone and v.group_number = any (groups)
    union all
    select d.group_number, true, jsonb_build_object(
        'group', d.group_number,
        'view', null,
        'held', d.drawing is null or unsafe,
        'drawing', case when not unsafe then d.drawing end
      )
    from public.level_drawings d
    where d.grid_id = level.id and d.group_number = any (groups) and not private.has_picture(d.grid_id, d.group_number)
  ) own;
  return jsonb_build_object(
    'grid', level.id,
    'place', level.place_id,
    'width', level.width,
    'height', level.height,
    'feet', level.feet,
    'pixels', level.pixels,
    'view', copies -> 0 -> 'view',
    'held', coalesce((copies -> 0 -> 'held')::boolean, false),
    'views', copies,
    'drawn', drawn,
    -- On a drawn level the drawing holds what is known: that the whole level was shown is not told, nor its squares.
    'found', found_map and not drawn,
    'fresh', fresh,
    'squares', case when found_map or drawn then '[]'::jsonb else seen end,
    'walls', case when found_map or drawn then '[]'::jsonb else (
      select coalesce(jsonb_agg(edge order by edge), '[]'::jsonb)
      from private.players_walls(level.walls, level.doors, hid, level.width, level.height) edge
      where exists (select 1 from jsonb_array_elements(edge -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ) end,
    'doors', (
      select coalesce(jsonb_agg(jsonb_build_object('line', d -> 'line', 'squares', d -> 'squares', 'closed', coalesce(d -> 'closed', 'true'::jsonb)) order by n), '[]'::jsonb)
      from jsonb_array_elements(level.doors) with ordinality as t(d, n)
      where coalesce(d -> 'secret', 'false'::jsonb) <> 'true'::jsonb and n - 1 <> all (hid)
        and exists (select 1 from jsonb_array_elements(d -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    'looks', (
      select coalesce(jsonb_agg(jsonb_build_object('line', d -> 'line', 'squares', d -> 'squares', 'open', private.door_look(level.id, (n - 1)::integer, groups)) order by n), '[]'::jsonb)
      from jsonb_array_elements(level.doors) with ordinality as t(d, n)
      where tied and n - 1 <> all (hid)
        and exists (select 1 from jsonb_array_elements(d -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    -- No room, entered or not: its number is the GM's (sfm-3, #2045). The list stays, empty, for an app from before.
    'rooms', '[]'::jsonb,
    'markers', (
      select coalesce(jsonb_agg(jsonb_build_object('group', newest.group_number, 'col', newest.at_col, 'row', newest.at_row) order by newest.group_number), '[]'::jsonb)
      from (
        select distinct on (m.group_number) m.group_number, m.grid_id, m.at_col, m.at_row
        from public.grid_moves m
        where m.campaign_id = level.campaign_id and not m.undone and m.group_number = any (groups)
        order by m.group_number, m.created_at desc, m.id desc
      ) newest
      where newest.grid_id = level.id
    )
  );
end;
$$;
