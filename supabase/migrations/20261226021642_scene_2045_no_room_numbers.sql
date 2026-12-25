-- Players read no room number (#2045; sfm-3; hard rule 5). Data and logic only.
--
-- The players' map is a blank map: no name, no number, no key. The number of a place is the GM's alone, so no read sends
-- it to a player's device any more.
--
-- What it changes, plainly:
--   1. public.level_for_players: `rooms` is always an empty list;
--   2. public.campaign_ways_on: `to_number` is null for a player, and where the GM reads as one. The GM's own read keeps it;
--   3. public.visited_place_names: `place_number` is always null;
--   4. public.place_card_for_players: `key` is always empty, and the places known come by name;
--   5. private.trap_answer_name: a new answer of a trap is always kept without the number, as players read its name once
--      the trap is told.
-- Replaces five bodies, each from its newest definition, with the same arguments and columns. No table, column, policy or
-- stored row changes: the rooms entered stay in group_sights, and an answer recorded before keeps its name.
-- Not changed: public.scene_town, where players read the map number of a place in town (tsn-6).

-- 1. A level ----------------------------------------------------------------------------------------------------------------

-- As 20261226021556_rock_1816_found_map.sql, but for `rooms`.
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

-- 2. The ways on ------------------------------------------------------------------------------------------------------------

-- As 20261226021641_scene_2098_town_opens.sql, but for `to_number`.
create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  ),
  -- The campaign's choices, settled once (#2086).
  choices as materialized (
    select private.choices_in_play(campaign) as settled
  )
  select g.number, r.id, far.id, case when far.id is not null then private.plain_link_text(coalesce(nullif(far.players_name, ''), far.name)) end,
    -- The part players may read, not the whole route: a `travel` the pack keeps for the GM is never sent (#2025).
    private.route_ways(r.data -> 'travel'),
    -- The map number is the GM's own, for the GM's line of a suggestion; players are sent none (sfm-3, #2045).
    case when reader.is_gm and reach.known and not far_in.container_hidden then far_in.number end,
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
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
         and not private.named_in_doubt(g.campaign_id, ae.pack_id, ae.pack_entry_id))
    ) end)
  from public.party_groups g
  cross join (select as_player is null and coalesce(private.is_gm(campaign), false) as is_gm) reader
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
      where v.campaign_id = g.campaign_id and v.place_id = here.id and v.group_number = g.number and not v.undone
        and private.visit_shown(v.id)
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
        where v.campaign_id = g.campaign_id and v.place_id = m.id and v.group_number = g.number and not v.undone
          and private.visit_shown(v.id)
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
      where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
        and private.visit_shown(v.id)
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
  -- Whether the place the group is at is itself off in the campaign (#2086): it then keeps all its ways. A place whose entry
  -- is not found is not, nor is one that only may be off.
  cross join lateral (
    select coalesce((select not private.entry_in_play(g.campaign_id, n.id, (select c.settled from choices c), false, true) from private.location_now(here.pack_id, here.pack_entry_id) n), false) as is_off
  ) here_off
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
    -- #2086: neither a way that is off nor one to a place that is off, but from a place that is off itself. To a place the
    -- campaign has already, a way whose part alone is off stays.
    and (
      here_off.is_off
      or case
        when exists (select 1 from made m where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone) then private.entry_in_play(g.campaign_id, r.id, (select c.settled from choices c), true, false)
        else private.entry_in_play(g.campaign_id, r.id, (select c.settled from choices c), false, false) and (fe.id is null or private.entry_in_play(g.campaign_id, fe.id, (select c.settled from choices c), false, false))
      end
    )
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;

-- 3. The places visited -----------------------------------------------------------------------------------------------------

-- As 20261226021558_reads_1924_new_eyes.sql, but for `place_number`.
create or replace function public.visited_place_names(campaign uuid, as_player uuid default null)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language sql stable security definer set search_path = '' as $$
  with visited as materialized (
    select v.group_number, (row_number() over (partition by v.group_number order by v.came, p.id))::integer as at, p.id as place_id,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as place_name, p.pack_id, p.pack_entry_id, k.format_version
    from (
      select gp.group_number, gp.place_id, min(gp.created_at) as came
      from public.party_groups g
      cross join lateral private.group_visits(visited_place_names.campaign, g.number) gp
      where g.campaign_id = visited_place_names.campaign
        and private.group_read_as(visited_place_names.campaign, g.number, as_player)
      group by gp.group_number, gp.place_id
    ) v
    join public.places p on p.id = v.place_id and not p.undone
    -- The pack, while it is attached.
    left join public.packs k on k.id = p.pack_id
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = visited_place_names.campaign and cp.pack_id = p.pack_id)
  ),
  -- Each place of a pack with the places it sits in: the part of each entry players may read.
  chains as materialized (
    select v.group_number, v.at, v.place_id, v.pack_id, c.depth, (c.entry).pack_entry_id as entry_id,
      nullif(private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then private.stock_trim((c.entry).data ->> 'type') end, v.format_version), '') as kind
    from visited v
    cross join lateral private.place_chain(v.pack_id, v.pack_entry_id) c
    where v.format_version is not null
  ),
  -- The places above whose names the group may know: those above a place shown to it, or shown to it themselves. Named
  -- once each, however many places sit in them.
  shown as materialized (
    select v.group_number, v.at from visited v
    where v.format_version is not null and private.place_shown(visited_place_names.campaign, v.group_number, v.place_id)
  ),
  known as materialized (
    select d.group_number, d.pack_id, d.entry_id, private.known_entry_name(visited_place_names.campaign, d.group_number, d.pack_id, d.entry_id) as name
    from (
      select distinct c.group_number, c.pack_id, c.entry_id from chains c
      join shown s on s.group_number = c.group_number and s.at = c.at
      where exists (select 1 from chains a where a.group_number = c.group_number and a.pack_id = c.pack_id and a.entry_id = c.entry_id and a.depth > 0)
    ) d
  ),
  above as (
    select c.group_number, c.at as holds, c.depth, c.kind, c.pack_id, c.entry_id, k.name
    from chains c
    join known k on k.group_number = c.group_number and k.pack_id = c.pack_id and k.entry_id = c.entry_id and k.name <> ''
    where c.depth > 0
  ),
  -- Each place above, with the number it has as a place visited, if it is one.
  held as (
    select a.group_number, a.pack_id, a.entry_id, min(array[a.holds, -a.depth]) as met,
      (select min(o.at) from chains o where o.group_number = a.group_number and o.pack_id = a.pack_id and o.entry_id = a.entry_id and o.depth = 0) as own_at
    from above a
    group by a.group_number, a.pack_id, a.entry_id
  ),
  numbered as (
    select h.group_number, h.pack_id, h.entry_id, coalesce(h.own_at,
      (select count(*) from visited v where v.group_number = h.group_number)::integer
        + (row_number() over (partition by h.group_number, h.own_at is null order by h.met))::integer) as at
    from held h
  )
  select v.group_number, v.at, v.place_id, v.place_name,
    null::text, -- place_number: the GM's (sfm-3, #2045).
    (select c.kind from chains c where c.group_number = v.group_number and c.at = v.at and c.depth = 0),
    coalesce((
      select jsonb_agg(jsonb_build_object('at', n.at, 'name', a.name, 'kind', a.kind) order by a.depth desc)
      from above a
      join numbered n on n.group_number = a.group_number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
      where a.group_number = v.group_number and a.holds = v.at
    ), '[]'::jsonb)
  from visited v
  order by v.group_number, v.at;
$$;

-- 4. The place card ---------------------------------------------------------------------------------------------------------

-- As 20261226021558_reads_1924_new_eyes.sql, but for `key` and the order of the places known.
create or replace function public.place_card_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, kind text, at integer, place_id uuid, key text, name text, line text)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, p.id as place_id, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as name,
      -- Something of it is shown to the group: only then does anything but its name come (#1924).
      private.place_shown(campaign, g.number, p.id) as shown
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    join public.places p on p.id = gp.place_id and not p.undone
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
      -- A place of a pack no longer attached to the campaign sends nothing, as knowledge_for_players (local review of the
      -- P4 fixes, 1): since ppf-1 its Area's and Region's names come from the pack's entries.
      and (p.pack_id is null or exists (select 1 from public.campaign_packs cp where cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id))
  ),
  -- Each parent id the campaign's places of these packs stored, once, with the id of the entry it reads as now: its own,
  -- else the one entry whose `replaces` lists it (one nothing replaced, or two claim: as stored).
  parents as (
    select d.pack_id, d.stored,
      coalesce((select n.pack_entry_id from private.location_now(d.pack_id, d.stored) n order by n.id limit 1), d.stored) as now
    from (
      select distinct q.pack_id, q.pack_parent_id as stored
      from public.places q
      where q.campaign_id = campaign and not q.undone and coalesce(q.pack_parent_id, '') <> ''
        and q.pack_id in (select h.pack_id from here h where h.shown and h.pack_id is not null and h.parent <> '')
    ) d
  ),
  trail as (
    select h.group_number, c.depth, private.known_entry_name(campaign, h.group_number, h.pack_id, (c.entry).pack_entry_id) as name
    from here h
    cross join lateral private.place_chain(h.pack_id, h.pack_entry_id) c
    where h.shown and h.pack_id is not null and c.depth > 0
  ),
  known as (
    select h.group_number, q.id as place_id, private.plain_link_text(coalesce(nullif(q.players_name, ''), q.name)) as name,
      -- The first piece the group was shown there, on any visit of its own, as known_places_campaign
      -- sends its pieces (ppf-4); never a picture, never one not shown.
      (select private.plain_link_text(pc.body)
       from private.group_visits(campaign, h.group_number, q.id) v
       join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
       join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and pc.kind <> 'picture' and private.stock_trim(pc.body) <> ''
       order by s.shown_at, s.id
       limit 1) as line
    from here h
    join parents hp on hp.pack_id = h.pack_id and hp.stored = h.parent
    join public.places q on q.campaign_id = campaign and not q.undone and q.pack_id = h.pack_id
      and q.id <> h.place_id and q.pack_entry_id is distinct from h.pack_entry_id
    join parents qp on qp.pack_id = q.pack_id and qp.stored = q.pack_parent_id and qp.now = hp.now
    where h.shown and h.pack_id is not null and h.parent <> ''
      and private.place_shown(campaign, h.group_number, q.id)
  ),
  -- The shown place's entry and the entries it sits in (#915), each with its type in the new words (lb-18) and its
  -- `playerActions` when that is a list with something in it.
  chain as (
    select h.group_number, h.place_id, c.depth,
      private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then btrim((c.entry).data ->> 'type', E' \t\n\r') end, pk.format_version) as type,
      -- As players may read it (review of PR 1056, finding 1; hard rule 5): each entry that is an object, in the pack's
      -- order, holding only its id, name, group, text, source and chance, its words through private.plain_link_marks
      -- (as 20261113200000 does for the card's other words). Null when nothing is left.
      case when jsonb_typeof((c.entry).data -> 'playerActions') = 'array' then
        (select jsonb_agg(private.plain_link_marks(e.kept) order by e.at)
         from (
           select a.at, (select jsonb_object_agg(k.key, k.value) from jsonb_each(a.value) k
                         where k.key in ('id', 'name', 'group', 'text', 'source', 'chance')) as kept
           from jsonb_array_elements((c.entry).data -> 'playerActions') with ordinality a(value, at)
           where jsonb_typeof(a.value) = 'object'
         ) e
         where e.kept is not null)
      end as actions
    from here h
    join public.packs pk on pk.id = h.pack_id
    cross join lateral private.place_chain(h.pack_id, h.pack_entry_id) c
    where h.shown and h.pack_id is not null
  ),
  -- The place's own list, then its Area's (sb-2): the nearest Area above a place that is neither an Area nor a Region.
  activities as (
    select o.group_number, o.place_id, o.actions as own,
      case when o.type not in ('area', 'region') then
        (select a.actions from chain a
         where a.group_number = o.group_number and a.depth > 0 and a.type = 'area'
         order by a.depth limit 1)
      end as area
    from chain o
    where o.depth = 0
  )
  -- key: always empty, the map number is the GM's (sfm-3, #2045).
  select h.group_number, 'here', 0, h.place_id, '', h.name, null::text from here h
  union all
  select t.group_number, 'trail', (row_number() over (partition by t.group_number order by t.depth desc))::integer, null::uuid, null::text, t.name, null::text
  from trail t where t.name is not null
  union all
  select t.group_number, 'area', 0, null::uuid, null::text, t.name, null::text
  from trail t where t.depth = 1 and t.name is not null
  union all
  select k.group_number, 'known', (row_number() over (partition by k.group_number order by lower(k.name), k.name, k.place_id))::integer, k.place_id, '', k.name, coalesce(k.line, '')
  from known k
  union all
  select a.group_number, 'activities', 0, a.place_id, null::text, null::text, jsonb_build_object('place', a.own, 'area', a.area)::text
  from activities a where a.own is not null or a.area is not null
  order by 1, 2, 3;
$$;

-- 5. A trap's answer --------------------------------------------------------------------------------------------------------

-- As 20261226021618_scene_2070_trap_answer_name.sql, but whether players may read the number no longer counts.
create or replace function private.trap_answer_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  number_kept text;
begin
  select ' in ' || private.stock_trim(p.pack_key) into number_kept
  from public.group_places v
  join public.places p on p.id = v.place_id and p.campaign_id = new.campaign_id
  where v.campaign_id = new.campaign_id and v.id::text = split_part(new.check_key, ':', 2)
    and private.stock_trim(coalesce(p.pack_key, '')) <> '';
  if right(private.stock_trim(new.name), length(number_kept)) = number_kept and length(private.stock_trim(new.name)) > length(number_kept) then
    new.name := private.stock_trim(left(private.stock_trim(new.name), -length(number_kept)));
  end if;
  return new;
end;
$$;
