-- A level shown whole tells players nothing of what it leaves out (#1816; docs/specs/scene-build.md, SB20, "The whole
-- level"; hard rule 5). On a map whose walls leave the rock open, the rock is sent and the room behind a secret door is
-- not, so the squares had a hole in the room's shape, and its outer walls were sent because they touch the rock.
--   1. public.grid_reveals.whole: the reveal is the whole level, a found map. The GM's alone, as the table is. Its
--      squares stay what they are (what can be reached), for the GM's device and for the doors players may see.
--   2. public.reveal_grid takes it.
--   3. public.level_for_players: while such a reveal is live, `found` is true and `squares` and `walls` are empty. It
--      reads the same whether or not a room is left out. `fresh`: when the reader last saw new ground, so their device
--      fetches the painted copy again when a room left out is shown later.
-- It only adds. A level shown whole before this reads as before, until the GM shows it whole again.
-- builds on: private.grid_reveal_rules from 20261223200000_m11_1791_dungeon_doors.sql
-- builds on: public.reveal_grid from 20261223200000_m11_1791_dungeon_doors.sql
-- builds on: public.level_for_players from 20261223200000_m11_1791_dungeon_doors.sql

alter table public.grid_reveals add column whole boolean not null default false;

-- As in 20261223200000_m11_1791_dungeon_doors.sql, plus: whether it is the whole level never changes.
create or replace function private.grid_reveal_rules() returns trigger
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
    or new.whole is distinct from old.whole
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and (new.undone <> old.undone or (old.hidden and not new.hidden)) then
    raise exception 'That can''t be changed.';
  end if;
  if new.squares is null and not new.hidden and not new.undone and (old.hidden or old.undone) then
    raise exception 'That level was shown before its secret doors were kept hidden. Show it again on the map.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- As in 20261223200000_m11_1791_dungeon_doors.sql, plus `whole`; the same squares may be shown once as a room and once as the whole level.
drop function public.reveal_grid(uuid, text, jsonb);
create function public.reveal_grid(grid uuid, label text default null, squares jsonb default null, whole boolean default false)
returns public.grid_reveals
language plpgsql security definer set search_path = '' as $$
declare
  found_map boolean := coalesce(reveal_grid.whole, false);
  made uuid := private.made_by_request('grid_reveals');
  level public.level_grids;
  named text := nullif(left(private.stock_trim(coalesce(reveal_grid.label, '')), 200), '');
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
  if jsonb_typeof(reveal_grid.squares) is distinct from 'array' or jsonb_array_length(reveal_grid.squares) = 0
    or not private.grid_squares_ok(reveal_grid.squares, level.width, level.height, 20000) then
    raise exception 'Those squares aren''t on this map.';
  end if;
  outline := private.grid_squares_union(reveal_grid.squares, null);
  if exists (
    select 1 from public.grid_reveals r where r.grid_id = level.id and not r.hidden and not r.undone and r.squares = outline and r.whole = found_map
  ) then
    raise exception 'That room is shown already.';
  end if;
  insert into public.grid_reveals (campaign_id, grid_id, label, squares, whole)
  values (level.campaign_id, level.id, named, outline, found_map)
  returning * into found;
  perform private.keep_sight(level, null, (
    select coalesce(jsonb_agg(n - 1), '[]'::jsonb) from jsonb_array_elements(level.doors) with ordinality d(door, n)
    where exists (
      select 1 from jsonb_array_elements(d.door -> 'squares') s
      where private.grid_key(s) in (select private.grid_key(o) from jsonb_array_elements(outline) o)
    )
  ), null, false);
  return found;
end;
$$;
revoke execute on function public.reveal_grid(uuid, text, jsonb, boolean) from public, anon;
grant execute on function public.reveal_grid(uuid, text, jsonb, boolean) to authenticated, service_role;

-- As in 20261223200000_m11_1791_dungeon_doors.sql, plus `found` and `fresh`. The doors, looks and rooms are still those of
-- the squares really seen: a door between a hidden room and the rest is a hidden door.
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
  -- Each of the reader's groups' own copy, shown or held back (HO-2).
  select coalesce(jsonb_agg(jsonb_build_object(
      'group', v.group_number,
      'view', case when a.visibility <> 'gm' and not unsafe then a.id end,
      'held', a.visibility = 'gm' or unsafe
    ) order by v.group_number), '[]'::jsonb) into copies
  from public.level_grid_views v
  join public.assets a on a.id = v.asset_id
  where v.grid_id = level.id and not v.undone and v.group_number = any (groups);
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
    'found', found_map,
    'fresh', fresh,
    'squares', case when found_map then '[]'::jsonb else seen end,
    'walls', case when found_map then '[]'::jsonb else (
      select private.walls_joined(coalesce(jsonb_agg(piece), '[]'::jsonb))
      from (
        select w as piece from jsonb_array_elements(level.walls) w
        union all
        select p from jsonb_array_elements(level.doors) with ordinality d(door, n), private.door_wall_pieces(d.door, level.width, level.height) p
        where n - 1 = any (hid)
      ) pieces
      where exists (select 1 from jsonb_array_elements(piece -> 'squares') s where private.grid_key(s) = any (seen_keys))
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
    'rooms', (
      select coalesce(jsonb_agg(jsonb_build_object('number', number, 'at', at) order by number), '[]'::jsonb)
      from (
        select distinct on (r ->> 'number') r ->> 'number' as number, r -> 'at' as at
        from public.group_sights s, jsonb_array_elements(s.rooms) r
        where s.grid_id = level.id and not s.undone and s.group_number = any (groups)
        order by r ->> 'number', s.created_at desc, s.id desc
      ) entered
    ),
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
