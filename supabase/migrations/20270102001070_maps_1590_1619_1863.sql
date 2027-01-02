-- What a player's map read gives away (#1590, #1619, #1863; hard rule 5). Data and logic only.
--
--   1. #1590: the walls of the players' read told where a secret door is. A map file draws a thick wall as two faces off
--      the grid's lines, and a door's passage as two short side walls between them. The hidden door was sent as wall, but
--      the gap in the faces and the side walls stayed. Now players are sent whole edges of squares: an edge is wall when
--      the way from one square's middle to the next one's meets a wall or a hidden door. Where a wall stands inside a
--      square, and what is cut into it, is no longer sent. A player's suggested line (pts-11) stops at the same edges.
--   2. #1619: a copy of a map painted before the app left secret doors out may show one still. Every copy sent so far of a
--      level with a secret door is held back once (Francis, 22 Dec 2026: "Yes, hide them once"). Nothing is deleted. The
--      GM's device sends a new one when the GM opens the campaign.
--   3. #1863 (docs/specs/crosshatch-maps.md, CM3): public.level_drawings, one drawing for each level and group, for a level
--      that the app draws. Players get their own group's through public.level_for_players and in no other way. A take-back
--      empties it in its own transaction, wherever a picture is held back (private.hide_level_copies),
--      and when a hidden way that was shown is hidden again, on each such level of its adventure. A group has a
--      picture or a drawing, never both. The read says `drawn` for the whole level and leaves out the squares, the walls
--      and whether the level was shown whole. The drawing is in no log line and no event: one that held it would keep a
--      room after a take-back.
--
-- What it changes, plainly. Adds one table, six functions and two triggers; replaces two functions; drops two private
-- functions that nothing calls any more (private.walls_joined, private.door_wall_pieces: rules, no data). Changes the
-- visibility of the copies that 2 names, and their levels' count of take-backs. Drops, renames and deletes no data.
-- builds on: private.hide_level_copies from 20261224010000_fix_1925_send_after_take_back.sql
-- builds on: public.level_for_players from 20261226021642_scene_2045_no_room_numbers.sql

-- 1. The walls players are sent (#1590) ------------------------------------------------------------------------------

-- The edges of a grid's squares that these lines (of walls and doors) shut, each once, as `{ line, squares }` with the
-- squares of the grid on its two sides: an edge is shut when a line meets the way from the one square's middle to the
-- other's (a touch counts, as in the app's `openGrid`, src/modules/expedition/gridPath.ts). The grid's own border counts,
-- with its one square. All the lines in one call: a map file has thousands of them.
create function private.wall_edges(lines jsonb, width integer, height integer) returns setof jsonb
language sql immutable set search_path = '' as $$
  with parts as (
    select x0, y0, x1, y1
    from jsonb_array_elements(lines) line
    cross join lateral generate_series(1, jsonb_array_length(line) - 1) i
    cross join lateral (
      select (line -> (i - 1) ->> 0)::float8 as x0, (line -> (i - 1) ->> 1)::float8 as y0, (line -> i ->> 0)::float8 as x1, (line -> i ->> 1)::float8 as y1
    ) p
    where abs(x1 - x0) > 1e-6 or abs(y1 - y0) > 1e-6
  ),
  -- Each part twice: as it is, for the ways along a row; and with x and y changed over, for the ways down a column.
  turned as (
    select false as down, x0 as a0, y0 as b0, x1 as a1, y1 as b1, width as wide, height as high from parts
    union all
    select true, y0, x0, y1, x1, height, width from parts
  ),
  shut as (
    select distinct down, at + 1 as edge, middle as beside, wide
    from turned
    cross join lateral generate_series(
      greatest(0, ceil(least(b0, b1) - 0.5 - 1e-6)::integer), least(high - 1, floor(greatest(b0, b1) - 0.5 + 1e-6)::integer)) middle
    -- Where the part meets that row's middle line: one point, or all of it (null) when it lies along the line.
    cross join lateral (
      select case when abs(b1 - b0) > 1e-6 then a0 + (a1 - a0) * least(1, greatest(0, (middle + 0.5 - b0) / (b1 - b0))) end as met
    ) m
    cross join lateral generate_series(
      greatest(-1, ceil(coalesce(met, least(a0, a1)) - 1.5 - 1e-6)::integer), least(wide - 1, floor(coalesce(met, greatest(a0, a1)) - 0.5 + 1e-6)::integer)) at
  )
  select jsonb_build_object(
    'line', case when down then jsonb_build_array(jsonb_build_array(beside, edge), jsonb_build_array(beside + 1, edge))
      else jsonb_build_array(jsonb_build_array(edge, beside), jsonb_build_array(edge, beside + 1)) end,
    'squares', case
      when edge = 0 then jsonb_build_array(case when down then jsonb_build_array(beside, 0) else jsonb_build_array(0, beside) end)
      when edge = wide then jsonb_build_array(case when down then jsonb_build_array(beside, edge - 1) else jsonb_build_array(edge - 1, beside) end)
      when down then jsonb_build_array(jsonb_build_array(beside, edge - 1), jsonb_build_array(beside, edge))
      else jsonb_build_array(jsonb_build_array(edge - 1, beside), jsonb_build_array(edge, beside)) end)
  from shut;
$$;
revoke execute on function private.wall_edges(jsonb, integer, integer) from public, anon, authenticated;

-- 2. The players' drawing of a level (#1863) -------------------------------------------------------------------------

create table public.level_drawings (
  grid_id uuid not null references public.level_grids (id) on delete cascade,
  group_number integer not null check (group_number between 1 and 50),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- What the group's players may know of the level (`LevelDrawing`, src/modules/expedition/levelDrawing.ts). Null: taken
  -- back, until the GM's device sends it again.
  drawing jsonb constraint level_drawings_drawing_shape check (jsonb_typeof(drawing) = 'object')
    constraint level_drawings_drawing_size check (char_length(drawing::text) <= 262144),
  updated_at timestamptz not null default now(),
  primary key (grid_id, group_number)
);
create index level_drawings_campaign on public.level_drawings (campaign_id);
alter table public.level_drawings enable row level security;
grant select on public.level_drawings to authenticated;
grant select, insert, update, delete on public.level_drawings to service_role;
create policy "level drawings: the GM reads" on public.level_drawings
  for select to authenticated using (private.is_gm(campaign_id));
create trigger refuse_when_retired before insert or update or delete on public.level_drawings
  for each row execute function private.refuse_when_retired();
-- Not logged: it is a copy made from stored data. Players read again.
create constraint trigger tick_campaign after insert or update or delete on public.level_drawings
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- Whether a group has a picture of a level now, shown or held back: then it has no drawing.
create function private.has_picture(grid uuid, party_group integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.level_grid_views v
    where v.grid_id = has_picture.grid and v.group_number = has_picture.party_group and not v.undone and v.asset_id is not null
  );
$$;
revoke execute on function private.has_picture(uuid, integer) from public, anon, authenticated;

-- A picture tied to a group, by whatever ties one (map.setView, map.sendView, an Undo), empties the group's drawing.
create function private.picture_for_drawing() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.level_drawings d set drawing = null, updated_at = now()
  where d.grid_id = new.grid_id and d.group_number = new.group_number and d.drawing is not null;
  return null;
end;
$$;
revoke execute on function private.picture_for_drawing() from public, anon, authenticated;
create trigger picture_for_drawing after insert or update on public.level_grid_views
  for each row when (new.asset_id is not null and not new.undone) execute function private.picture_for_drawing();

-- As in 20261224010000_fix_1925_send_after_take_back.sql, plus: the drawings emptied (#1863).
create or replace function private.hide_level_copies(grid uuid, party_group integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.level_grids g where g.id = hide_level_copies.grid for key share;
  insert into private.level_take_backs as t (grid_id, take_backs) values (hide_level_copies.grid, 1)
  on conflict (grid_id) do update set take_backs = t.take_backs + 1;
  perform private.hold_copy(g.view_asset_id) from public.level_grids g where g.id = hide_level_copies.grid and g.view_asset_id is not null;
  perform private.hold_copy(v.asset_id) from public.level_grid_views v
  where v.grid_id = hide_level_copies.grid and not v.undone and v.asset_id is not null
    and (hide_level_copies.party_group is null or v.group_number = hide_level_copies.party_group);
  update public.level_drawings d set drawing = null, updated_at = now()
  where d.grid_id = hide_level_copies.grid and d.drawing is not null
    and (hide_level_copies.party_group is null or d.group_number = hide_level_copies.party_group);
end;
$$;

-- A hidden way that was shown is hidden again: a drawing may show its steps, on a level where it has no door at all. The
-- database does not know on which level they are, so this empties the drawings, and counts a take-back, on every live level
-- of the way's adventure that the app draws (it has no map file, or a drawing was sent) and that the triggers that stand do not name: `hide_copies_when_way_hidden` (a secret door on the
-- level), `hide_players_copy` and `hide_players_copy_renamed` (a door tied to the way, by its id or by one it had) count
-- and empty theirs through private.hide_level_copies. The pictures stay: the app draws no steps on them. In the levels'
-- order.
create function private.empty_drawings_when_way_hidden() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  level uuid;
begin
  for level in
    select g.id from public.level_grids g
    join public.places p on p.id = g.place_id
    where g.campaign_id = new.campaign_id and p.pack_id = new.pack_id and not g.replaced and not g.undone
      and (g.asset_id is null or exists (select 1 from public.level_drawings d where d.grid_id = g.id))
      and not g.doors @> '[{"secret": true}]'::jsonb
      and not exists (
        select 1 from public.level_door_ties t, jsonb_array_elements(t.ties) x
        where t.grid_id = g.id and t.pack_id = new.pack_id
          and (x ->> 'route' = new.route_entry_id or new.route_entry_id = any (private.replaces_of(private.route_whole(t.pack_id, x ->> 'route'))))
      )
    order by g.id
  loop
    perform 1 from public.level_grids g where g.id = level for key share;
    insert into private.level_take_backs as t (grid_id, take_backs) values (level, 1)
    on conflict (grid_id) do update set take_backs = t.take_backs + 1;
    update public.level_drawings d set drawing = null, updated_at = now() where d.grid_id = level and d.drawing is not null;
  end loop;
  return null;
end;
$$;
revoke execute on function private.empty_drawings_when_way_hidden() from public, anon, authenticated;
create trigger empty_drawings_when_way_hidden after update on public.way_reveals
  for each row when (old.shown and not old.undone and (new.undone or not new.shown)) execute function private.empty_drawings_when_way_hidden();

-- map.sendDrawing: the GM's device sends what a group's players may know of a level, in the place of the group's drawing
-- or picture. `as_of`: the level's take-backs, counted before the device read what it drew from; a drawing made before a
-- take-back is refused (GR409), as a picture is (#1925). Unlogged. The same drawing again changes nothing.
create function public.send_level_drawing(grid uuid, party_group integer, drawing jsonb, as_of bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  parts constant text[] := array['floor', 'walls', 'caves', 'rounds', 'ends', 'stairs', 'features'];
  standing public.level_grids;
begin
  select * into standing from public.level_grids g where g.id = send_level_drawing.grid for no key update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.' using errcode = 'GR409';
  end if;
  if not exists (
    select 1 from public.party_groups g where g.campaign_id = standing.campaign_id and g.number = send_level_drawing.party_group
  ) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  -- The parts of a drawing and no other: nothing beside them can carry what players may not know.
  if send_level_drawing.drawing is null or jsonb_typeof(send_level_drawing.drawing) <> 'object' then
    raise exception 'That drawing can''t be read.';
  end if;
  if not send_level_drawing.drawing ?& parts or send_level_drawing.drawing - parts <> '{}'::jsonb
    or exists (select 1 from jsonb_each(send_level_drawing.drawing) p where jsonb_typeof(p.value) <> 'array')
    or char_length(send_level_drawing.drawing::text) > 262144
  then
    raise exception 'That drawing can''t be read.';
  end if;
  perform private.painted_since_take_back(standing.id, send_level_drawing.as_of);
  -- The picture is named as one that a newer copy took the place of, so a later send gives its file back (#1925). It is
  -- held back by its row's own trigger (private.hide_players_copy), which ends the quiet too.
  insert into private.replaced_copies (asset_id)
  select v.asset_id from public.level_grid_views v
  where v.grid_id = standing.id and v.group_number = send_level_drawing.party_group and not v.undone and v.asset_id is not null
  on conflict (asset_id) do nothing;
  perform set_config('grimoire.copy_quiet', 'on', true);
  update public.level_grid_views v set asset_id = null
  where v.grid_id = standing.id and v.group_number = send_level_drawing.party_group and not v.undone and v.asset_id is not null;
  perform set_config('grimoire.copy_quiet', '', true);
  insert into public.level_drawings as d (grid_id, group_number, campaign_id, drawing)
  values (standing.id, send_level_drawing.party_group, standing.campaign_id, send_level_drawing.drawing)
  on conflict (grid_id, group_number) do update set drawing = excluded.drawing, updated_at = now()
  where d.drawing is distinct from excluded.drawing;
end;
$$;
revoke execute on function public.send_level_drawing(uuid, integer, jsonb, bigint) from public, anon;
grant execute on function public.send_level_drawing(uuid, integer, jsonb, bigint) to authenticated, service_role;

-- 3. What players read ----------------------------------------------------------------------------------------------

-- As in 20261226021642_scene_2045_no_room_numbers.sql, but:
--   * `walls`: whole edges of the known squares (private.wall_edges, #1590);
--   * `drawn`, and a group's `drawing` in `views` (#1863): then no squares, no walls, and `found` is false.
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
      from private.wall_edges((
        select coalesce(jsonb_agg(line), '[]'::jsonb)
        from (
          select w -> 'line' as line from jsonb_array_elements(level.walls) w
          union all
          select d -> 'line' from jsonb_array_elements(level.doors) with ordinality t(d, n) where n - 1 = any (hid)
        ) pieces
      ), level.width, level.height) edge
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

-- Nothing calls them any more: private.wall_edges took their place.
drop function private.walls_joined(jsonb);
drop function private.door_wall_pieces(jsonb, integer, integer);

-- 4. The copies sent before (#1619) ----------------------------------------------------------------------------------

-- Every live level with a door that its file marks secret, or that players may not know of: its copies held back, as a
-- take-back holds them. In the levels' order.
create function private.hide_copies_with_secret_doors() returns void
language plpgsql security definer set search_path = '' as $$
declare
  level public.level_grids;
begin
  for level in select * from public.level_grids g where not g.replaced and not g.undone order by g.id loop
    if level.doors @> '[{"secret": true}]'::jsonb or cardinality(private.hidden_doors(level)) > 0 then
      perform private.hide_level_copies(level.id, null);
    end if;
  end loop;
end;
$$;
revoke execute on function private.hide_copies_with_secret_doors() from public, anon, authenticated;
-- A retired campaign's too.
alter table public.assets disable trigger refuse_when_retired;
select private.hide_copies_with_secret_doors();
set constraints all immediate;
alter table public.assets enable trigger refuse_when_retired;
