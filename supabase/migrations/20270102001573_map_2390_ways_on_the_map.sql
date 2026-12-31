-- Where a player's ways lead on the map they are shown (#2390; mbm-6; Francis, 2026-12-28: "caller could tap the map to
-- suggest, but no the key"; docs/design/rulings/move-by-map-2026-12-28.md). Asked when the map opens, never with the Scene.
--   * public.map_ways_for_players (new): for each group of the reader, the ways of public.campaign_ways_on whose far end
--     has a pin on the map that public.map_for_players gives the group: the route's id, and the pin's x and y. One more
--     row, with no route, has the pin of the place the group is at (Francis, 2026-12-30: "Yes to all, with the ring").
-- Who reads which group's map, which map is shown and which ways are listed are those two functions' own rules; none is
-- repeated here. A way that "leads elsewhere" in the list gets no row: its spot would tell where. A pack's pins are the
-- GM's (hidden fields of the map's entry), and no other pin, and no count of them, is ever sent.
-- It replaces no function, adds no table and changes no row.

create function public.map_ways_for_players(campaign uuid, as_player uuid default null)
returns table (group_number integer, route_id uuid, x double precision, y double precision)
language sql stable security definer set search_path = '' as $$
  with shown as (
    select m.group_number, map.pack_id, private.entry_whole(map.id) -> 'pins' as pins, here.id as here_id, here.pack_entry_id as here_made,
      (select n.pack_entry_id from private.location_now(here.pack_id, here.pack_entry_id) n) as here_now
    from public.map_for_players(campaign, as_player) m
    join public.assets a on a.id = m.asset_id
    -- The pack's map that the copy is a picture of; a copy that does not say so has no spots.
    join public.library_entries map on map.id = a.map_entry_id and map.kind = 'map'
    cross join lateral private.current_group_place(campaign, m.group_number) at
    join public.places here on here.id = at.place_id and here.pack_id = map.pack_id and not here.undone
  ), wanted as (
    -- Where the group is, once something of that place is shown to it (the ways below ask the same), and not where the
    -- pack keeps for the GM what the place lies in, nor where the pack no longer has the place.
    select s.group_number, null::uuid as route_id, s.here_made as named from shown s
    where private.place_shown(campaign, s.group_number, s.here_id)
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = s.pack_id)
      and (
        select bool_and(not coalesce(es.data ? 'parentId', false))
        from public.library_entries e left join public.library_entry_secrets es on es.id = e.id
        where e.pack_id = s.pack_id and e.kind = 'location' and e.pack_entry_id in (s.here_made, s.here_now))
    union all
    -- The end that is not here, as the route names it.
    select s.group_number, w.route_id,
      case when private.stock_trim(route.whole ->> 'from') in (s.here_made, s.here_now) then private.stock_trim(route.whole ->> 'to')
        else private.stock_trim(route.whole ->> 'from') end
    from shown s
    join public.campaign_ways_on(campaign, as_player) w on w.group_number = s.group_number and not w.elsewhere
    join public.library_entries r on r.id = w.route_id and r.pack_id = s.pack_id
    cross join lateral (select private.entry_whole(r.id) as whole) route
  )
  select s.group_number, far.route_id, spot.x, spot.y
  from shown s
  join wanted far on far.group_number = s.group_number
  -- Its first pin that stands on the picture, as the app reads a map's pins (packMaps.ts, `readPins`), by that id or by
  -- the id its place has now.
  cross join lateral (
    select p.x, p.y
    from jsonb_array_elements(case when jsonb_typeof(s.pins) = 'array' then s.pins else '[]'::jsonb end) with ordinality as pin (said, at)
    cross join lateral (
      select case when jsonb_typeof(pin.said -> 'x') = 'number' then (pin.said ->> 'x')::double precision end as x,
        case when jsonb_typeof(pin.said -> 'y') = 'number' then (pin.said ->> 'y')::double precision end as y
    ) p
    where jsonb_typeof(pin.said -> 'locationId') = 'string'
      and private.stock_trim(pin.said ->> 'locationId') in (far.named, (select n.pack_entry_id from private.location_now(s.pack_id, far.named) n))
      and p.x between 0 and 100 and p.y between 0 and 100
    order by pin.at
    limit 1
  ) spot
  -- No spot, the place's own or a way's far end, where the pack keeps for the GM what that place lies in: its spot on this
  -- map would tell it (hard rule 5).
  where not exists (
    select 1 from public.library_entries e join public.library_entry_secrets es on es.id = e.id
    where e.pack_id = s.pack_id and e.kind = 'location' and es.data ? 'parentId'
      and e.pack_entry_id in (far.named, (select n.pack_entry_id from private.location_now(s.pack_id, far.named) n)))
  order by s.group_number, far.route_id nulls first;
$$;
revoke execute on function public.map_ways_for_players(uuid, uuid) from public, anon;
grant execute on function public.map_ways_for_players(uuid, uuid) to authenticated, service_role;
