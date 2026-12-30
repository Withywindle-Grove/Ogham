-- The players' list of a town, and the pieces shown to players (#2042; hard rule 5; tsn-6). Data and logic only.
--
-- What it changes, plainly:
--   * public.scene_town takes the number of a place that has a row from private.place_number (#1924), as the place card and
--     the visited places do. A place with no row takes it from the players' part of its entry, as before;
--   * public.scene_pieces, public.known_places_campaign, public.known_places and public.scene_town_pieces send a piece's
--     kind only as far as the players' screens use it: the description and the picture; any other kind reads "other"
--     (private.told_piece_kind). The GM's own reads keep every kind;
--   * private.known_entry_name gives a place above one shown to a group the players' name the GM gave it in the campaign
--     (pn-1), before the pack's own name for it. It is read by the place card, the visited places and shared Knowledge.
-- Adds one private function; replaces six bodies, each from its newest definition, with the same signatures, settings and
-- grants. No table, column, trigger or policy changes; writes no row and deletes no data.

-- What a player's device is told of a piece's kind. The rest is how the GM filed it, and the words do not say it.
create function private.told_piece_kind(kind text) returns text
language sql immutable set search_path = '' as $$
  select case when told_piece_kind.kind in ('description', 'picture') then told_piece_kind.kind else 'other' end;
$$;
revoke execute on function private.told_piece_kind(text) from public, anon, authenticated;

-- builds on: public.scene_town from 20261216200000_fix_1302_place_names_plain.sql
create or replace function public.scene_town(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, entry_key text, name text, kind text, open boolean, map_number text)
language sql stable security definer set search_path = '' as $$
  select v.group_number, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), e.key, private.plain_link_text(coalesce(n.name, e.value ->> 'name')),
    coalesce(e.value ->> 'kind', ''), (e.value ->> 'open')::boolean, n.map_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  -- The town's own entry, by the id it has now.
  left join lateral private.location_now(p.pack_id, p.pack_entry_id) t on true
  cross join lateral jsonb_each(p.town) e
  -- A `place:` entry of a pack town: its row, else its pack location (one row at most; none for any other entry). The
  -- location (`l`) is read through a rename, but for an old id whose new one the town's list also has. Its row (`q`) is the
  -- one made from that location, under its own id or one it had; a row made under the old id is found by that id all the
  -- same. So with both ids shown, both lines may tell one place's players' name and number. That read stays: without it the
  -- old line would tell the name the list keeps for the GM (pn-1). The GM's one row hides both (town.ts, `withEntry`).
  left join lateral (
    select
      case when q.id is not null then coalesce(nullif(q.players_name, ''), q.name)
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'playerView' -> 'name') = 'string' then l.data -> 'playerView' ->> 'name' end), '') end as name,
      case when q.id is not null then private.place_number(q.pack_id, q.pack_entry_id, q.pack_key)
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'key') = 'string' then l.data ->> 'key' end), '') end as map_number
    from (select substr(e.key, 7) as entry_id) k
    left join lateral private.location_now(p.pack_id, k.entry_id) o
      on o.pack_entry_id = k.entry_id or not p.town ? ('place:' || o.pack_entry_id)
    left join lateral (
      select m.* from public.places m
      where m.campaign_id = p.campaign_id and not m.undone and m.pack_id = p.pack_id
        and (m.pack_entry_id in (k.entry_id, o.pack_entry_id)
          or ((o.data -> 'replaces') ? m.pack_entry_id
            and o.pack_entry_id = (select x.pack_entry_id from private.location_now(m.pack_id, m.pack_entry_id) x)))
        and (m.pack_parent_id in (p.pack_entry_id, t.pack_entry_id)
          or ((t.data -> 'replaces') ? m.pack_parent_id
            and t.pack_entry_id = (select x.pack_entry_id from private.location_now(m.pack_id, m.pack_parent_id) x)))
      order by (m.pack_entry_id = k.entry_id) desc, m.created_at, m.id
      limit 1
    ) q on true
    left join public.library_entries l on q.id is null and l.id = o.id
      and (l.data ->> 'parentId') in (p.pack_entry_id, t.pack_entry_id)
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id)
    where left(e.key, 6) = 'place:' and p.pack_id is not null
    limit 1
  ) n on true
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and (e.value ->> 'shown') = 'true'
    -- The place itself is shown to this group: a piece of it shown on the visit.
    and exists (
      select 1 from public.piece_shows s
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where s.group_place_id = v.id and s.shown and not s.undone
    )
  order by v.group_number, lower(private.plain_link_text(coalesce(n.name, e.value ->> 'name'))), e.key;
$$;
revoke execute on function public.scene_town(uuid, uuid) from public, anon;
grant execute on function public.scene_town(uuid, uuid) to authenticated, service_role;

-- builds on: public.scene_pieces from 20261216200000_fix_1302_place_names_plain.sql
create or replace function public.scene_pieces(campaign uuid, as_player uuid) returns table (group_number integer, place_name text, piece_id uuid, kind text, body text, lead text)
language sql stable security definer set search_path = '' as $$
  select gp.group_number, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), pc.id, private.told_piece_kind(pc.kind), private.plain_link_text(pc.body), private.plain_link_text(pc.lead)
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join public.places p on p.id = gp.place_id and not p.undone
  join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  order by gp.group_number, s.shown_at, s.id;
$$;
revoke execute on function public.scene_pieces(uuid, uuid) from public, anon;
grant execute on function public.scene_pieces(uuid, uuid) to authenticated, service_role;

-- builds on: public.known_places_campaign from 20261216200000_fix_1302_place_names_plain.sql
create or replace function public.known_places_campaign(campaign uuid, as_player uuid)
returns table (expedition_id uuid, current boolean, expedition_started bigint, visit_id uuid, group_number integer, place_id uuid, place_name text, visited_at timestamptz, piece_id uuid, kind text, body text, lead text)
language sql stable security definer set search_path = '' as $$
  select x.id, x.ended_at is null, x.started_at, gp.id, gp.group_number, p.id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), gp.created_at, pc.id, private.told_piece_kind(pc.kind), private.plain_link_text(pc.body), private.plain_link_text(pc.lead)
  from public.group_places gp
  join public.expeditions x on x.id = gp.expedition_id and not x.undone
  join public.places p on p.id = gp.place_id and not p.undone
  join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
  where gp.campaign_id = campaign and not gp.undone and private.group_read_as(campaign, gp.group_number, as_player)
  order by (x.ended_at is null) desc, x.created_at desc, gp.created_at, gp.id, s.shown_at, s.id;
$$;
revoke execute on function public.known_places_campaign(uuid, uuid) from public, anon;
grant execute on function public.known_places_campaign(uuid, uuid) to authenticated, service_role;

-- builds on: public.known_places from 20261216210000_fix_1302b_more_place_names_plain.sql
-- Nothing in src/ calls it; it is still granted.
create or replace function public.known_places(campaign uuid)
returns table (visit_id uuid, group_number integer, place_id uuid, place_name text, visited_at timestamptz, piece_id uuid, kind text, body text)
language sql stable security definer set search_path = '' as $$
  select gp.id, gp.group_number, p.id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), gp.created_at, pc.id, private.told_piece_kind(pc.kind), private.plain_link_text(pc.body)
  from public.group_places gp
  join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null and not x.undone
  join public.places p on p.id = gp.place_id and not p.undone
  join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
  where gp.campaign_id = campaign and not gp.undone and private.in_my_group(campaign, gp.group_number)
  order by gp.created_at, gp.id, s.shown_at, s.id;
$$;
revoke execute on function public.known_places(uuid) from public, anon;
grant execute on function public.known_places(uuid) to authenticated, service_role;

-- builds on: public.scene_town_pieces from 20261216200000_fix_1302_place_names_plain.sql
create or replace function public.scene_town_pieces(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, piece_id uuid, kind text, body text, lead text, entry_key text)
language sql stable security definer set search_path = '' as $$
  select t.group_number, private.plain_link_text(t.place_name), t.piece_id, private.told_piece_kind(t.kind), private.plain_link_text(t.body), private.plain_link_text(t.lead), t.entry_key
  from private.town_parts_for(campaign, as_player) t
  order by t.group_number, t.shown_at, t.show_id;
$$;
revoke execute on function public.scene_town_pieces(uuid, uuid) from public, anon;
grant execute on function public.scene_town_pieces(uuid, uuid) to authenticated, service_role;

-- builds on: private.known_entry_name from 20261226021558_reads_1924_new_eyes.sql
-- As there, but a place the group was not shown itself is told by the players' name of the campaign's place made from it
-- (its oldest that has one; found by the id its entry has now), where the GM gave one.
create or replace function private.known_entry_name(campaign uuid, group_no integer, pack uuid, entry_id text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    nullif(private.shown_place_name(campaign, group_no, pack, entry_id, null), ''),
    (select coalesce(
       (select private.stock_trim(m.players_name) from public.places m
        where m.campaign_id = campaign and m.pack_id = pack and not m.undone and private.stock_trim(coalesce(m.players_name, '')) <> ''
          and e.pack_entry_id = (select n.pack_entry_id from private.location_now(pack, m.pack_entry_id) n)
        order by m.created_at, m.id
        limit 1),
       nullif(private.stock_trim(left(e.data #>> '{playerView,name}', 200)), ''), e.name)
     from public.library_entries e
     where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = known_entry_name.entry_id
       and exists (
         select 1 from public.places q
         where q.campaign_id = campaign and q.pack_id = pack and not q.undone and q.pack_entry_id is distinct from known_entry_name.entry_id
           and private.place_shown(campaign, group_no, q.id)
           and exists (select 1 from private.place_chain(pack, q.pack_entry_id) c where c.depth > 0 and (c.entry).pack_entry_id = known_entry_name.entry_id)
       )
     limit 1)));
$$;
revoke execute on function private.known_entry_name(uuid, integer, uuid, text) from public, anon, authenticated;
