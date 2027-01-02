-- Where the places that a player can name stand on the town's map they are shown (#2250; docs/specs/town.md, TWN2, L3, L4).
-- A tap on such a spot picks the place for Move on. Asked while the map stands open, never with the Scene.
--   * public.town_spots_for_players (new): for each group of the reader, the places that private.town_names_to names to
--     the reader and that have a pin on the map public.map_for_players gives the group: the place's key, the pin's x and y.
-- Who reads which group's map, whether its eye is open, and which places are named are those two functions' own rules;
-- none is repeated here. A pack's pins are the GM's (hidden fields of the map's entry): no other pin, no count of them and
-- no place without a name is ever sent. A tap beside every spot sent says the same words, so nothing tells that a number
-- there has a place.
-- It replaces no function, adds no table and changes no row.

create function public.town_spots_for_players(campaign uuid, as_player uuid default null)
returns table (group_number integer, entry_key text, x double precision, y double precision)
language sql stable security definer set search_path = '' as $$
  with shown as (
    select m.group_number, t as town, private.entry_whole(map.id) -> 'pins' as pins
    from public.map_for_players(town_spots_for_players.campaign, town_spots_for_players.as_player) m
    join public.assets a on a.id = m.asset_id
    -- The pack's map that the copy is a picture of; a copy that does not say so has no spots.
    join public.library_entries map on map.id = a.map_entry_id and map.kind = 'map'
    cross join lateral private.town_of_group(town_spots_for_players.campaign, m.group_number) t
    where t.id is not null and t.pack_id = map.pack_id
  ), pinned as (
    -- The pins that stand on the picture, as the app reads them (packMaps.ts, `readPins`), each by its place's key of now.
    select s.group_number, private.town_key_now(s.town, 'place:' || private.stock_trim(pin.said ->> 'locationId')) as entry_key, p.x, p.y, pin.at
    from shown s
    cross join lateral jsonb_array_elements(case when jsonb_typeof(s.pins) = 'array' then s.pins else '[]'::jsonb end) with ordinality as pin (said, at)
    cross join lateral (
      select case when jsonb_typeof(pin.said -> 'x') = 'number' then (pin.said ->> 'x')::double precision end as x,
        case when jsonb_typeof(pin.said -> 'y') = 'number' then (pin.said ->> 'y')::double precision end as y
    ) p
    where jsonb_typeof(pin.said -> 'locationId') = 'string' and p.x between 0 and 100 and p.y between 0 and 100
  )
  -- A place's first pin counts.
  select distinct on (s.group_number, n.entry_key) s.group_number, n.entry_key, p.x, p.y
  from shown s
  cross join lateral private.town_names_to(s.town, coalesce(town_spots_for_players.as_player, (select auth.uid()))) n
  join pinned p on p.group_number = s.group_number and p.entry_key = n.entry_key
  where not n.common
  order by s.group_number, n.entry_key, p.at;
$$;
revoke execute on function public.town_spots_for_players(uuid, uuid) from public, anon;
grant execute on function public.town_spots_for_players(uuid, uuid) to authenticated, service_role;
