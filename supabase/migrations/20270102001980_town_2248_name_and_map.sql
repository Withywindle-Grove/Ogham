-- #2248 (docs/specs/town.md, TWN3 and "What each player may read", L1, L4): two things that a player's page of a town needs
-- once the expedition has ended there. A place with nothing open shows its name, and the map that the GM shared stays.
--
-- What it changes, plainly. Replaces two functions. It drops, renames and deletes nothing, and writes no row.
--   1. private.scene_part_town: each line of `here` has the name of the place where that character of the reader stands, as
--      players read it. It comes with nothing open there too, as a place's name does on an expedition (#1924). The place's id
--      still stays out until something there is open.
--   2. public.map_for_players: after an expedition ended in a town, the shared map of the place where the group came to, by
--      the rule that holds while the expedition is under way: something of the place is shown, and the map's eye is open.
--      Anywhere else a map ends with its expedition, as before.
-- `#variable_conflict use_column`: a name that is a column and also an input stays the column, as in SQL.

-- 1. --------------------------------------------------------------------------------------------------------------------

-- `place_name`: a place in the town by private.town_place_name, which leaves out a name that is in doubt; the town's own
-- name also left out where the pack keeps it for the GM. A place with no name to tell reads as the town around it,
-- as in public.town_whereabouts (L3).
-- builds on: private.scene_part_town from 20270102001750_town_2247_players_read.sql
create or replace function private.scene_part_town(campaign uuid, as_player uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reader uuid := private.town_reader(scene_part_town.campaign, scene_part_town.as_player);
  cast_in jsonb;
  places jsonb;
  here jsonb;
begin
  if reader is null then
    return null;
  end if;
  cast_in := private.town_cast(scene_part_town.campaign);
  select jsonb_agg(to_jsonb(k)) into places from private.town_places_here(scene_part_town.campaign, reader, cast_in) k;
  with known as materialized (
    select k.* from jsonb_to_recordset(coalesce(places, '[]'::jsonb)) k(actor_id uuid, place_id uuid, place_name text)
  ), stands as (
    select c.actor_id, c.town_id, c.spot, a.created_at, g.number, r.by_group, o.place_name as known_as, coalesce(o.place_id,
      -- The town's own page, shown to the group in a way from before the town's eyes.
      case when c.spot is null and r.by_group and private.place_shown(scene_part_town.campaign, g.number, c.town_id) then c.town_id end
    ) as place_id
    from jsonb_to_recordset(cast_in) c(actor_id uuid, owner_user_id uuid, town_id uuid, spot text)
    join public.actors a on a.id = c.actor_id
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    cross join lateral (select coalesce(m.group_number, 1) as number) g
    cross join lateral (select not private.stays_behind(c.actor_id) as by_group) r
    left join lateral (select k.place_id, k.place_name from known k where k.actor_id = c.actor_id order by k.place_id limit 1) o on true
    where c.owner_user_id = reader
  ), named as (
    select s.*, coalesce(s.known_as, private.plain_link_text(i.name), private.plain_link_text(coalesce(
      nullif(private.stock_trim(coalesce(t.players_name, '')), ''),
      w.name
    ))) as place_name
    from stands s
    join public.places t on t.id = s.town_id
    -- With no name for players on the town's row: the pack's name for players, else the row's own, unless it is in doubt or
    -- the pack keeps it for the GM.
    left join lateral (
      select case when t.pack_id is null then t.name
        when not private.named_in_doubt(t.campaign_id, t.pack_id, t.pack_entry_id) then coalesce(
          (select nullif(private.stock_trim(case when jsonb_typeof(e.data #> '{playerView,name}') = 'string' then e.data #>> '{playerView,name}' end), '')),
          case when not exists (select 1 from public.library_entry_secrets h where h.id = e.id and h.data ? 'name') then t.name end
        ) end as name
      from (select 1) one
      left join lateral private.location_now(t.pack_id, t.pack_entry_id) e on t.pack_id is not null
      where private.stock_trim(coalesce(t.players_name, '')) = ''
    ) w on true
    left join lateral (
      select n.name
      from (select private.town_key_now(t, s.spot) as now_key) k
      left join lateral private.location_now(t.pack_id, substr(k.now_key, 7)) e on true
      cross join lateral private.town_place_name(t, substr(k.now_key, 7), coalesce(t.town -> k.now_key ->> 'name', e.data ->> 'name')) n
      where s.known_as is null and left(s.spot, 6) = 'place:'
    ) i on true
  )
  select jsonb_agg(jsonb_build_object('actor_id', s.actor_id, 'place_id', s.place_id, 'place_name', s.place_name, 'rules', coalesce((
    select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality)
    from private.rules_of_place(scene_part_town.campaign, s.number, s.place_id, s.by_group, s.known_as) with ordinality r
  ), '[]'::jsonb)) order by s.created_at, s.actor_id) into here
  from named s;
  return jsonb_build_object(
    'mark', private.town_mark(scene_part_town.campaign, reader, cast_in),
    'here', coalesce(here, '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from private.town_rows(scene_part_town.campaign, scene_part_town.as_player, places) with ordinality r
    ), '[]'::jsonb),
    'shops', private.town_part_shops(scene_part_town.campaign, reader),
    'orders', private.town_part_orders(scene_part_town.campaign, reader),
    'rooms', private.town_part_rooms(scene_part_town.campaign, reader),
    'arrival', private.town_part_arrival(scene_part_town.campaign, reader)
  );
end;
$$;

-- 2. --------------------------------------------------------------------------------------------------------------------

-- As there, but for `last_shown`: the place where the group came to, in the newest expedition when that one ended in a town.
-- builds on: public.map_for_players(uuid, uuid) from 20261226021612_scene_2037_map_titles.sql
create or replace function public.map_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, asset_id uuid, title text)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  newest as materialized (
    select x.ended_at from public.expeditions x
    where x.campaign_id = campaign and not x.undone
    order by x.created_at desc, x.id desc
    limit 1
  ),
  last_shown as (
    -- Each group's last place shown to it, in the expedition under way (mc-39b).
    (select distinct on (gp.group_number) gp.group_number, p.id as place_id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc)
    union all
    -- With none under way, the place in a town where the last one ended.
    select mine.number, p.id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from newest
    cross join mine
    cross join lateral private.town_visit(campaign, mine.number) v
    join public.places p on p.id = v.place_id and not p.undone
    where newest.ended_at is not null
      and private.place_shown(campaign, mine.number, p.id)
      and (private.town_of_group(campaign, mine.number)).id is not null
  ),
  -- Its copy: the one tied to it, else the copy another place of the campaign holds for the same pack map.
  held as (
    select l.group_number, l.place_id, coalesce(
      l.map_asset_id,
      (select q.map_asset_id from public.places q
       where l.pack_id is not null and q.campaign_id = campaign and not q.undone and q.id <> l.place_id
         and q.map_asset_id is not null and q.pack_id = l.pack_id and q.pack_entry_id is not null
         and private.pack_place_map(q.pack_id, q.pack_entry_id) = private.pack_place_map(l.pack_id, l.pack_entry_id)
       order by q.created_at, q.id
       limit 1)
    ) as asset_id
    from last_shown l
  )
  -- The title as players read the place they are at (pn-1, rp-11).
  select c.group_number, a.id, private.told_title(campaign, a.id, array[c.group_number], c.place_id)
  from held c
  join public.assets a on a.id = c.asset_id and a.campaign_id = campaign and a.kind = 'map' and a.visibility = 'all'
  order by c.group_number;
$$;
