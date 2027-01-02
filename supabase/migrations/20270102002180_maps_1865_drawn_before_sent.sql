-- A drawn level before its first drawing is sent (#1865; docs/specs/crosshatch-maps.md, CM3 and CM5; hard rule 5: hidden
-- means hidden).
--
-- A level that the app draws has no map file: its grid has no picture. Players were told `drawn` only once a drawing was
-- kept. Until then their read had the fields of a map file's level: the squares, the walls, and `found`, which tells
-- that the whole level was shown. Now the grid itself says that the level is drawn: with no picture of its own, and no
-- picture sent to the reader's groups, its read leaves those out from the start.
--
-- What it changes, plainly. Replaces one function. Reads only: no table, no data and no permission changes.
-- builds on: public.level_for_players from 20270102001350_maps_2619_border_doors.sql

-- As in 20270102001350_maps_2619_border_doors.sql, but `drawn` is also true where the grid has no picture and the reader's
-- groups have none (#1865). A level whose pack has a picture for the players keeps that once it is sent: it is not drawn.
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
  select coalesce(jsonb_agg(own.copy order by own.group_number), '[]'::jsonb), coalesce(bool_or(own.by_app), level.asset_id is null) into copies, drawn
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
