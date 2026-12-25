-- A return visit shows again only what the new Scene has an eye for (#2019; gp-5).
-- A place's old pieces (public.place_pieces) were each shown and hidden on the old place card. The new Scene draws that
-- card no more: the GM has an eye for the place's picture, for the look of a hazard the pack gives (Hidden here) and for
-- a town's places, and for no other old piece. A return copied every piece shown on the place's last visit, by any group,
-- so words came back that the GM could neither see nor close.
-- Now:
--   1. Back at a place writes as shown only the picture and the looks of its hazards.
--   2. The players' reads send, of a visit where the group still is (after End expedition too), only those: also for a
--      visit under way when this runs. What a group was shown on an earlier visit is read as before.
--   3. A town shown on an earlier visit is still shown: its open places come back with nothing of the town written as
--      shown.
-- Replaces public.back_at_place, public.scene_pieces, public.known_places, public.known_places_campaign, public.scene_town,
-- public.scene_town_here and private.town_parts_for (both forms). Changes no table and no row; drops, renames and deletes
-- nothing. The rows of the book's text (public.place_row_shows) are not touched.

-- 1. An old piece the GM has an eye for -----------------------------------------------------------------------------------

-- The place's picture; and a hazard's piece while its words are the look of a hazard the pack has at the place now, as
-- Hidden here finds it (withPieces, src/modules/expedition/hiddenHere.ts). A piece with other words, written or changed
-- by the GM, has no eye. The hazards are read whole: the pack may keep them for the GM.
create function private.piece_has_eye(piece public.place_pieces) returns boolean
language sql stable security definer set search_path = '' as $$
  select case piece.kind
    when 'picture' then true
    when 'hazard' then exists (
      select 1 from public.places p
      cross join lateral private.location_now(p.pack_id, p.pack_entry_id) e
      left join public.library_entry_secrets h on h.id = e.id
      cross join lateral (select (e.data || coalesce(h.data, '{}'::jsonb)) -> 'hazards' as listed) l
      cross join lateral jsonb_array_elements(case when jsonb_typeof(l.listed) = 'array' then l.listed else '[]'::jsonb end) w(hazard)
      where p.id = piece.place_id and jsonb_typeof(w.hazard) = 'object'
        and jsonb_typeof(w.hazard -> 'appearance') = 'string' and private.stock_trim(w.hazard ->> 'appearance') = piece.body
        -- One with no name, trigger or effect is not listed there.
        and exists (
          select 1 from unnest(array['name', 'trigger', 'effect']) f(field)
          where jsonb_typeof(w.hazard -> f.field) = 'string' and private.stock_trim(w.hazard ->> f.field) <> ''
        )
    )
    else false
  end;
$$;
revoke execute on function private.piece_has_eye(public.place_pieces) from public, anon;
-- The GM's public.back_at_place (security invoker) calls it; the private schema isn't exposed to the API.
grant execute on function private.piece_has_eye(public.place_pieces) to authenticated, service_role;

-- The visit a group is on: on the expedition under way, else where the newest one ended. Under way first: after Undo of
-- an older End expedition the newest expedition is not the one under way. The reads of What we know send of this visit
-- only the pieces with an eye, and of an earlier one each shown piece.
create function private.group_here(campaign uuid, group_no integer) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((private.current_group_place(campaign, group_no)).id, (private.town_visit(campaign, group_no)).id);
$$;
revoke execute on function private.group_here(uuid, integer) from public, anon, authenticated;

-- 2. A town shown to the group that is in it --------------------------------------------------------------------------------

-- Something of it is shown on this visit, or was shown on a visit before it, by any group, when this one began (a return
-- copied that until now).
create function private.town_open(visit public.group_places) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.visit_shown(visit.id) or exists (
    select 1 from public.group_places b
    join public.expeditions x on x.id = b.expedition_id and not x.undone
    join public.piece_shows s on s.group_place_id = b.id and s.shown and not s.undone and s.shown_at <= visit.created_at
    join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
    where b.campaign_id = visit.campaign_id and b.place_id = visit.place_id and b.id <> visit.id and not b.undone
      and b.created_at < visit.created_at
  );
$$;
revoke execute on function private.town_open(public.group_places) from public, anon, authenticated;

-- 3. A return visit ---------------------------------------------------------------------------------------------------

-- builds on: public.back_at_place from 20261102321000_m5b_g2b_back_at_latest.sql
create or replace function public.back_at_place(visit uuid) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  here public.group_places;
  last_visit public.group_places;
  shown integer;
begin
  select * into here from public.group_places gp where gp.id = visit;
  if here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if here.place_id is null then
    return 0;
  end if;
  if here.undone or here.moved_on or (private.current_group_place(here.campaign_id, here.group_number)).id is distinct from here.id then
    raise exception 'That group has moved on from there.';
  end if;
  if exists (select 1 from public.piece_shows s where s.group_place_id = visit and not s.undone) then
    select count(*) into shown from public.piece_shows s where s.group_place_id = visit and s.shown and not s.undone;
    return shown;
  end if;
  select gp.* into last_visit from public.group_places gp
  where gp.campaign_id = here.campaign_id and gp.place_id = here.place_id and gp.id <> here.id and not gp.undone
    and (gp.created_at, gp.id) < (here.created_at, here.id)
  order by gp.moved_on, gp.updated_at desc, gp.created_at desc, gp.id desc
  limit 1;
  if last_visit.id is null then
    return 0;
  end if;
  insert into public.piece_shows (campaign_id, group_place_id, piece_id, group_number, shown, shown_at)
  select here.campaign_id, here.id, s.piece_id, here.group_number, true, s.shown_at
  from public.piece_shows s
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and private.piece_has_eye(pc)
  where s.group_place_id = last_visit.id and s.shown and not s.undone
  order by s.shown_at, s.id;
  get diagnostics shown = row_count;
  return shown;
end;
$$;

-- 4. The players' reads of the old pieces -------------------------------------------------------------------------------

-- builds on: public.scene_pieces from 20261226021616_scene_2042_town_list.sql
create or replace function public.scene_pieces(campaign uuid, as_player uuid) returns table (group_number integer, place_name text, piece_id uuid, kind text, body text, lead text)
language sql stable security definer set search_path = '' as $$
  select gp.group_number, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), pc.id, private.told_piece_kind(pc.kind), private.plain_link_text(pc.body), private.plain_link_text(pc.lead)
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join public.places p on p.id = gp.place_id and not p.undone
  join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and private.piece_has_eye(pc)
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  order by gp.group_number, s.shown_at, s.id;
$$;

-- builds on: public.known_places from 20261226021616_scene_2042_town_list.sql
create or replace function public.known_places(campaign uuid)
returns table (visit_id uuid, group_number integer, place_id uuid, place_name text, visited_at timestamptz, piece_id uuid, kind text, body text)
language sql stable security definer set search_path = '' as $$
  with here as materialized (
    select v.group_number, private.group_here(campaign, v.group_number) as visit_id
    from (select distinct g.group_number from public.group_places g where g.campaign_id = campaign) v
  )
  select gp.id, gp.group_number, p.id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), gp.created_at, pc.id, private.told_piece_kind(pc.kind), private.plain_link_text(pc.body)
  from public.group_places gp
  join here h on h.group_number = gp.group_number
  join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null and not x.undone
  join public.places p on p.id = gp.place_id and not p.undone
  join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
  where gp.campaign_id = campaign and not gp.undone and (gp.id is distinct from h.visit_id or private.piece_has_eye(pc)) and private.in_my_group(campaign, gp.group_number)
  order by gp.created_at, gp.id, s.shown_at, s.id;
$$;

-- builds on: public.known_places_campaign from 20261226021616_scene_2042_town_list.sql
create or replace function public.known_places_campaign(campaign uuid, as_player uuid)
returns table (expedition_id uuid, current boolean, expedition_started bigint, visit_id uuid, group_number integer, place_id uuid, place_name text, visited_at timestamptz, piece_id uuid, kind text, body text, lead text)
language sql stable security definer set search_path = '' as $$
  with here as materialized (
    select v.group_number, private.group_here(campaign, v.group_number) as visit_id
    from (select distinct g.group_number from public.group_places g where g.campaign_id = campaign) v
  )
  select x.id, x.ended_at is null, x.started_at, gp.id, gp.group_number, p.id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), gp.created_at, pc.id, private.told_piece_kind(pc.kind), private.plain_link_text(pc.body), private.plain_link_text(pc.lead)
  from public.group_places gp
  join here h on h.group_number = gp.group_number
  join public.expeditions x on x.id = gp.expedition_id and not x.undone
  join public.places p on p.id = gp.place_id and not p.undone
  join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
  where gp.campaign_id = campaign and not gp.undone and (gp.id is distinct from h.visit_id or private.piece_has_eye(pc)) and private.group_read_as(campaign, gp.group_number, as_player)
  order by (x.ended_at is null) desc, x.created_at desc, gp.created_at, gp.id, s.shown_at, s.id;
$$;

-- 5. A town the group is back in ------------------------------------------------------------------------------------

-- builds on: public.scene_town from 20261226021630_fix_2077_place_in_doubt.sql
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
  cross join lateral (select private.place_claims(t) as ids offset 0) t_old
  cross join lateral jsonb_each(p.town) e
  -- A `place:` entry of a pack town: its row (`q`), else its pack location (`o`); one row at most, none for any other
  -- entry. The location is read through a rename. The row is the one made from that location, under its own id or one it
  -- had, one that sits in this town first. With both ids shown, both lines tell one place's players' name and number; the
  -- GM's one row hides both (town.ts, `withEntry`).
  left join lateral (
    select
      case when q.id is not null then coalesce(nullif(q.given, ''), q.name)
        else coalesce(nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'playerView' -> 'name') = 'string' then o.data -> 'playerView' ->> 'name' end), ''), e.value ->> 'name') end as name,
      case when q.id is not null then case when q.inside then private.place_number(q.pack_id, q.pack_entry_id, q.pack_key) end
        when (o.data ->> 'parentId') in (p.pack_entry_id, t.pack_entry_id)
          and exists (select 1 from public.campaign_packs cp where cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id)
          then nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'key') = 'string' then o.data ->> 'key' end), '') end as map_number
    from (select substr(e.key, 7) as entry_id) k
    left join lateral private.location_now(p.pack_id, k.entry_id) o on true
    -- Read once for a line (`offset 0`), not once for each place of the campaign.
    cross join lateral (select private.place_claims(o) as ids offset 0) o_old
    left join lateral (
      select m.*, i.inside,
        -- The players' name: this row's, else another's of the same place.
        first_value(private.stock_trim(coalesce(m.players_name, ''))) over (order by (private.stock_trim(coalesce(m.players_name, '')) = ''),
          i.inside desc, (m.pack_entry_id = k.entry_id) desc, m.created_at, m.id) as given
      from public.places m
      cross join lateral (
        select coalesce(m.pack_parent_id in (p.pack_entry_id, t.pack_entry_id)
          or (m.pack_parent_id = any (t_old.ids) and t.pack_entry_id = private.place_id_now(m.pack_id, m.pack_parent_id)), false) as inside
      ) i
      where m.campaign_id = p.campaign_id and not m.undone and m.pack_id = p.pack_id
        and (m.pack_entry_id in (k.entry_id, o.pack_entry_id)
          or (m.pack_entry_id = any (o_old.ids) and o.pack_entry_id = private.place_id_now(m.pack_id, m.pack_entry_id)))
      order by i.inside desc, (m.pack_entry_id = k.entry_id) desc, m.created_at, m.id
      limit 1
    ) q on true
    where left(e.key, 6) = 'place:' and p.pack_id is not null and (q.id is not null or o.id is not null)
      and (nullif(q.given, '') is not null or not private.named_in_doubt(p.campaign_id, p.pack_id, coalesce(o.pack_entry_id, k.entry_id)))
    limit 1
  ) n on true
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and (e.value ->> 'shown') = 'true'
    and (left(e.key, 6) <> 'place:' or p.pack_id is null or n.name is not null)
    -- The place itself is shown to this group.
    and private.town_open(v)
  order by v.group_number, lower(private.plain_link_text(coalesce(n.name, e.value ->> 'name'))), e.key;
$$;

-- builds on: public.scene_town_here from 20261130120000_town_rest_k1_scene_town_here.sql
create or replace function public.scene_town_here(campaign uuid, as_player uuid)
returns table (group_number integer)
language sql stable security definer set search_path = '' as $$
  select v.group_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    -- The town itself is shown to this group (public.scene_town's rule).
    and private.town_open(v)
  order by v.group_number;
$$;

-- builds on: private.town_parts_for from 20261115130000_dec_3_w4b_w4c_place_in_town.sql
create or replace function private.town_parts_for(campaign uuid)
returns table (group_number integer, entry_key text, place_name text, piece_id uuid, kind text, body text, lead text, asset_id uuid, shown_at timestamptz, show_id uuid)
language sql stable security definer set search_path = '' as $$
  select v.group_number, 'place:' || p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name), pc.id, pc.kind, pc.body, pc.lead, pc.asset_id, s.shown_at, s.id
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places t on t.id = v.place_id
  join public.town_piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and pc.kind <> 'person'
  join public.places p on p.id = pc.place_id
  where g.campaign_id = campaign and private.in_my_group(campaign, g.number)
    and private.town_part_of(p.id, v.id)
    and private.town_shown_now(s)
    and (t.town -> ('place:' || p.pack_entry_id) ->> 'shown') = 'true'
    and private.town_open(v);
$$;

-- builds on: private.town_parts_for from 20261122150000_c15f_reads_as_player.sql
create or replace function private.town_parts_for(campaign uuid, as_player uuid)
returns table (group_number integer, entry_key text, place_name text, piece_id uuid, kind text, body text, lead text, asset_id uuid, shown_at timestamptz, show_id uuid)
language sql stable security definer set search_path = '' as $$
  select v.group_number, 'place:' || p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name), pc.id, pc.kind, pc.body, pc.lead, pc.asset_id, s.shown_at, s.id
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places t on t.id = v.place_id
  join public.town_piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
  join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and pc.kind <> 'person'
  join public.places p on p.id = pc.place_id
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and private.town_part_of(p.id, v.id)
    and private.town_shown_now(s)
    and (t.town -> ('place:' || p.pack_entry_id) ->> 'shown') = 'true'
    and private.town_open(v);
$$;
