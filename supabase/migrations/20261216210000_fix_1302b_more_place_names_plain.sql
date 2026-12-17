-- Ticket #1302, part B (hard rule 5; review of PR 1305, Important 1): more of the players' reads sent a place's name with
-- a link mark in it whole, the linked entry's id included. 20261216200000_fix_1302_place_names_plain.sql mended four.
--
-- What it changes, plainly: these send a place's name as plain text, a link mark turned into its label
-- (private.plain_link_text), as the four mended in part A do:
--   * the shared helpers private.shown_place_name and private.known_entry_name (the name of a place the shown one sits
--     in, a pack's `playerView.name` included); only players' reads call them (public.place_card_for_players,
--     public.knowledge_for_players, public.place_rules_for_players, public.encounter_check_for_players);
--   * public.place_card_for_players: the here and known places' names (the known rows sort by the name players read);
--   * public.knowledge_for_players, public.place_rules_for_players, public.encounter_check_for_players: the shown
--     place's name (`place_name`);
--   * public.campaign_ways_on (two-argument form; the one-argument form calls it): `to_name` and `to_area_name`;
--   * private.place_name_for_me, a player's branch only (public.party_moves' `to_name` and `from_name`); the GM keeps
--     the name as typed;
--   * public.known_places (`place_name`; nothing in src/ calls it, but it is still granted);
--   * private.entering_name_for_players: the name it gives the players' part of a travel row
--     (travel_groups.pending_place_name) from now on. Rows already stored are left as they are (hard rule 4).
-- Replaces ten bodies, each from its newest definition; same signatures, return columns, security settings and grants.
-- No table, column, policy or grant changes; drops, renames and deletes nothing; writes no row.

-- builds on: private.shown_place_name from 20261203235000_renamed_place_reads_465.sql
-- As there, with the name it returns, the stand-in passed to it included, through private.plain_link_text.
create or replace function private.shown_place_name(campaign uuid, group_no integer, pack uuid, entry_id text, shown_name text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    (select coalesce(nullif(p.players_name, ''), p.name) from public.places p
     join public.group_places gp on gp.place_id = p.id and gp.group_number = group_no and not gp.undone
     where p.campaign_id = campaign and p.pack_id = pack and not p.undone
       and (p.pack_entry_id = entry_id
         or ((select e.data -> 'replaces' from public.library_entries e
              where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = shown_place_name.entry_id) ? p.pack_entry_id
           and entry_id = (select n.pack_entry_id from private.location_now(pack, p.pack_entry_id) n)))
       and private.visit_shown(gp.id)
     order by gp.created_at desc limit 1),
    shown_name, ''));
$$;
revoke execute on function private.shown_place_name(uuid, integer, uuid, text, text) from public, anon, authenticated;

-- builds on: private.known_entry_name from 20261121230000_p4_players_place_card.sql
-- As there, with the name it returns, a shown place's or the pack's `playerView.name`, through private.plain_link_text.
create or replace function private.known_entry_name(campaign uuid, group_no integer, pack uuid, entry_id text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    nullif(private.shown_place_name(campaign, group_no, pack, entry_id, null), ''),
    (select coalesce(nullif(btrim(left(e.data #>> '{playerView,name}', 200)), ''), e.name)
     from public.library_entries e
     where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = known_entry_name.entry_id
       and exists (
         select 1 from public.places q
         join public.group_places v on v.place_id = q.id and v.campaign_id = campaign and v.group_number = group_no and not v.undone
         where q.campaign_id = campaign and q.pack_id = pack and not q.undone and q.pack_entry_id is distinct from known_entry_name.entry_id
           and private.visit_shown(v.id)
           and exists (select 1 from private.place_chain(pack, q.pack_entry_id) c where c.depth > 0 and (c.entry).pack_entry_id = known_entry_name.entry_id)
       )
     limit 1)));
$$;
revoke execute on function private.known_entry_name(uuid, integer, uuid, text) from public, anon, authenticated;

-- builds on: public.place_card_for_players from 20261213060000_sl7_915_place_activities_for_players.sql
-- As there, with the here and known places' names through private.plain_link_text (so the known rows sort by them); the trail's and the Area's come through private.known_entry_name.
create or replace function public.place_card_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, kind text, at integer, place_id uuid, key text, name text, line text)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, gp.id as visit, p.id as place_id, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      coalesce(p.pack_key, '') as key, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as name
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    join public.places p on p.id = gp.place_id and not p.undone
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
      and private.visit_shown(gp.id)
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
        and q.pack_id in (select h.pack_id from here h where h.pack_id is not null and h.parent <> '')
    ) d
  ),
  trail as (
    select h.group_number, c.depth, private.known_entry_name(campaign, h.group_number, h.pack_id, (c.entry).pack_entry_id) as name
    from here h
    cross join lateral private.place_chain(h.pack_id, h.pack_entry_id) c
    where h.pack_id is not null and c.depth > 0
  ),
  known as (
    select h.group_number, q.id as place_id, coalesce(q.pack_key, '') as key, private.plain_link_text(coalesce(nullif(q.players_name, ''), q.name)) as name,
      -- The first piece the group was shown there, on any visit of an expedition not undone, as known_places_campaign
      -- sends its pieces (ppf-4); never a picture, never one not shown.
      (select private.plain_link_text(pc.body)
       from public.group_places v
       join public.expeditions x on x.id = v.expedition_id and not x.undone
       join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
       join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and pc.kind <> 'picture' and btrim(coalesce(pc.body, '')) <> ''
       where v.place_id = q.id and v.campaign_id = campaign and v.group_number = h.group_number and not v.undone
       order by s.shown_at, s.id
       limit 1) as line
    from here h
    join parents hp on hp.pack_id = h.pack_id and hp.stored = h.parent
    join public.places q on q.campaign_id = campaign and not q.undone and q.pack_id = h.pack_id
      and q.id <> h.place_id and q.pack_entry_id is distinct from h.pack_entry_id
    join parents qp on qp.pack_id = q.pack_id and qp.stored = q.pack_parent_id and qp.now = hp.now
    where h.pack_id is not null and h.parent <> ''
      and exists (
        select 1 from public.group_places v
        join public.expeditions x on x.id = v.expedition_id and not x.undone
        where v.place_id = q.id and v.campaign_id = campaign and v.group_number = h.group_number and not v.undone
          and private.visit_shown(v.id)
      )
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
    where h.pack_id is not null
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
  select h.group_number, 'here', 0, h.place_id, h.key, h.name, null::text from here h
  union all
  select t.group_number, 'trail', (row_number() over (partition by t.group_number order by t.depth desc))::integer, null::uuid, null::text, t.name, null::text
  from trail t where t.name is not null
  union all
  select t.group_number, 'area', 0, null::uuid, null::text, t.name, null::text
  from trail t where t.depth = 1 and t.name is not null
  union all
  select k.group_number, 'known', (row_number() over (partition by k.group_number order by length(k.key), k.key, k.name, k.place_id))::integer, k.place_id, k.key, k.name, coalesce(k.line, '')
  from known k
  union all
  select a.group_number, 'activities', 0, a.place_id, null::text, null::text, jsonb_build_object('place', a.own, 'area', a.area)::text
  from activities a where a.own is not null or a.area is not null
  order by 1, 2, 3;
$$;
revoke execute on function public.place_card_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_card_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.knowledge_for_players from 20261203235000_renamed_place_reads_465.sql
-- As there, with the shown place's name through private.plain_link_text; another place's comes through private.known_entry_name.
create or replace function public.knowledge_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, share_id uuid, place_name text, heading text, body jsonb, shared_clock bigint)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      -- The ids its entry and the place it sits in have now.
      coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now,
      (select n.pack_entry_id from private.location_now(p.pack_id, p.pack_parent_id) n) as parent_now,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as name
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    join public.places p on p.id = gp.place_id and not p.undone and p.pack_id is not null
    -- A pack no longer attached to the campaign sends nothing, as place_rules_for_players (review of P4).
    join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
      and private.visit_shown(gp.id)
  ),
  -- The campaign's shares, each with the id its entry has now; where one section has a row under an old id and one under
  -- the new, the newest decides, so a section taken back stays closed (ruling 4: the newest wins).
  shares as (
    select distinct on (k.group_number, k.pack_id, k.entry_now, k.section_at) k.*
    from (
      select s.*, coalesce((select n.pack_entry_id from private.location_now(s.pack_id, s.entry_id) n), s.entry_id) as entry_now
      from public.knowledge_shares s
      where s.campaign_id = campaign and not s.undone
    ) k
    order by k.group_number, k.pack_id, k.entry_now, k.section_at, k.updated_at desc, k.id
  )
  select h.group_number, s.id,
    case when s.entry_now = h.entry_now then h.name
      else coalesce(private.known_entry_name(campaign, h.group_number, s.pack_id, s.entry_now), h.name) end,
    private.plain_link_text(s.heading), private.plain_link_marks(s.body), s.shared_clock
  from here h
  join shares s on s.group_number = h.group_number and s.pack_id = h.pack_id and s.shared
  where s.entry_now in (select (c.entry).pack_entry_id from private.place_chain(h.pack_id, h.pack_entry_id) c)
    or (h.parent <> '' and exists (
      select 1 from public.library_entries e
      where e.pack_id = s.pack_id and e.kind = 'location' and e.pack_entry_id = s.entry_now and (e.data ->> 'parentId') in (h.parent, h.parent_now)
    ))
  order by h.group_number, s.shared_clock, s.updated_at, s.id;
$$;
revoke execute on function public.knowledge_for_players(uuid, uuid) from public, anon;
grant execute on function public.knowledge_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.place_rules_for_players from 20261203180000_switch_match_469.sql
-- As there, with the shown place's name through private.plain_link_text; a place it sits in comes through private.shown_place_name.
create or replace function public.place_rules_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, name text, body jsonb, button text)
language sql stable security definer set search_path = '' as $$
  select gp.group_number,
    case when c.depth = 0 then private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))
      else private.shown_place_name(g.campaign_id, gp.group_number, p.pack_id, (c.entry).pack_entry_id, coalesce(nullif(p.players_name, ''), p.name)) end,
    private.plain_link_text(r.value ->> 'name'), private.plain_link_marks(r.value -> 'text'), private.plain_link_text(coalesce(r.value ->> 'button', ''))
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join public.places p on p.id = gp.place_id and not p.undone and p.pack_id is not null
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id
  cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
  cross join lateral jsonb_array_elements(case when jsonb_typeof((c.entry).data -> 'rules') = 'array' then (c.entry).data -> 'rules' else '[]'::jsonb end) with ordinality r(value, at)
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and private.visit_shown(gp.id)
    and jsonb_typeof(r.value) = 'object'
    and coalesce(r.value ->> 'id', '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = g.campaign_id and s.pack_id = p.pack_id
         and (s.entry_id = (c.entry).pack_entry_id
           or (jsonb_typeof((c.entry).data -> 'replaces') = 'array' and ((c.entry).data -> 'replaces') ? s.entry_id
             and not exists (
               select 1 from public.library_entries x
               where x.pack_id = s.pack_id and x.kind = 'location' and x.pack_entry_id = s.entry_id
             )
             and not exists (
               select 1 from public.library_entries y
               where y.pack_id = s.pack_id and y.kind = 'location' and y.id <> (c.entry).id
                 and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
             )))
         and s.rule_id = r.value ->> 'id' and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by gp.group_number, c.depth, r.at;
$$;
revoke execute on function public.place_rules_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_rules_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.encounter_check_for_players from 20261203180000_switch_match_469.sql
-- As there, with the shown place's name through private.plain_link_text; a place it sits in comes through private.shown_place_name.
create or replace function public.encounter_check_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, checked jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.pack_id, p.pack_entry_id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as shown_name
    from public.group_places gp
    join mine on mine.number = gp.group_number
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null and not x.undone
    join public.places p on p.id = gp.place_id and not p.undone
    where gp.campaign_id = campaign and not gp.undone and private.visit_shown(gp.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- The nearest place in its chain with an encounter check decides (07: a child's own check wins).
  deciding as (
    select distinct on (l.group_number) l.group_number, l.pack_id, l.shown_name, c.depth, c.entry,
      (c.entry).data -> 'encounterCheck' as ec
    from last_shown l
    cross join lateral private.place_chain(l.pack_id, l.pack_entry_id) c
    where l.pack_id is not null and jsonb_typeof((c.entry).data -> 'encounterCheck') = 'object'
    order by l.group_number, c.depth
  )
  select d.group_number,
    case when d.depth = 0 then d.shown_name else private.shown_place_name(campaign, d.group_number, d.pack_id, (d.entry).pack_entry_id, d.shown_name) end,
    case when (d.ec -> 'none') = 'true'::jsonb then jsonb_build_object('none', true)
    else jsonb_strip_nulls(jsonb_build_object(
      'when', d.ec -> 'when',
      'every', d.ec -> 'every',
      'chance', d.ec -> 'chance')) end
  from deciding d
  where exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = d.pack_id)
    -- G-27 (dg-3): a "none" stands in for the setting's check; any other check only when it says it replaces it. A
    -- `none` that isn't `true` is no check at all.
    and ((d.ec -> 'none') = 'true'::jsonb or (not (d.ec ? 'none') and (d.ec -> 'replacesScheduled') = 'true'::jsonb))
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = d.pack_id
         and (s.entry_id = (d.entry).pack_entry_id
           or (jsonb_typeof((d.entry).data -> 'replaces') = 'array' and ((d.entry).data -> 'replaces') ? s.entry_id
             and not exists (
               select 1 from public.library_entries x
               where x.pack_id = s.pack_id and x.kind = 'location' and x.pack_entry_id = s.entry_id
             )
             and not exists (
               select 1 from public.library_entries y
               where y.pack_id = s.pack_id and y.kind = 'location' and y.id <> (d.entry).id
                 and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
             )))
         and s.rule_id = 'encounterCheck' and s.which = 'inForce' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true)
  order by d.group_number;
$$;
revoke execute on function public.encounter_check_for_players(uuid, uuid) from public, anon;
grant execute on function public.encounter_check_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.campaign_ways_on from 20261211130000_dt_a_944_dungeon_turn.sql
-- As there, with the far place's name and its Area's players' name through private.plain_link_text.
create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  )
  select g.number, r.id, far.id, case when far.id is not null then private.plain_link_text(coalesce(nullif(far.players_name, ''), far.name)) end,
    private.route_ways(w.whole -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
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
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container)
    ) end)
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join made here on here.id = gp.place_id and not here.undone
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends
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
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where v.campaign_id = g.campaign_id and v.place_id = here.id and v.group_number = g.number and not v.undone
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
        join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
        join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
        where v.campaign_id = g.campaign_id and v.place_id = m.id and v.group_number = g.number and not v.undone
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
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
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
  -- open only once the GM has opened it in this campaign (way_states, "opened", not undone); any other route is as before.
  cross join lateral (
    select coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') <> 'object' or exists (
      select 1 from public.way_states ws
      where ws.campaign_id = g.campaign_id and ws.pack_id = here.pack_id and ws.route_entry_id = r.pack_entry_id
        and ws.state = 'opened' and not ws.undone
    ) as is_open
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
  -- DT3 (#944, way.reveal): whether the GM has shown this `hidden` route in this campaign (way_reveals, shown, not undone).
  cross join lateral (
    select exists (
      select 1 from public.way_reveals wr
      where wr.campaign_id = g.campaign_id and wr.pack_id = here.pack_id and wr.route_entry_id = r.pack_entry_id
        and wr.shown and not wr.undone
    ) as is_shown
  ) revealed
  where g.campaign_id = campaign
    -- With nobody named: the GM every group, a player their own groups, as before. With a player named: only the
    -- campaign's GM, for that player's groups (private.group_read_as, C15f).
    and case
      when as_player is null then private.is_gm(campaign) or private.in_my_group(campaign, g.number)
      else private.group_read_as(campaign, g.number, as_player)
    end
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    -- #805's ⚑ 1, ruled A: a `hidden` route is unsent, but an `onlyAfter` way the GM has opened (only_after below).
    and (
      coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb
      or (coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') = 'object' and only_after.is_open)
      -- DT3 (#944): a `hidden` route the GM has revealed (revealed above); an `onlyAfter` one still waits to be opened.
      or revealed.is_shown
    )
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    -- EB8 (elb-7 A): an `onlyAfter` route only once opened, then sent even when `hidden` (#805's ⚑ 1, ruled A, above).
    and only_after.is_open
    -- FX3-2 (#932): no way back to a landing place this group has left (left_landing above).
    and not left_landing.is_left
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
revoke execute on function public.campaign_ways_on(uuid, uuid) from public, anon;
grant execute on function public.campaign_ways_on(uuid, uuid) to authenticated, service_role;

-- builds on: private.place_name_for_me from 20261111150000_dec_4c_move_between_places.sql
-- As there, with a player's name for the place through private.plain_link_text (public.party_moves' to_name and from_name); the GM keeps the name as typed.
create or replace function private.place_name_for_me(campaign uuid, place uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when private.is_gm(campaign) then p.name
    when exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where gp.campaign_id = campaign and gp.place_id = p.id and not gp.undone and private.in_my_group(campaign, gp.group_number)
    ) then private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))
  end
  from public.places p
  where p.id = place and p.campaign_id = campaign and not p.undone;
$$;
revoke execute on function private.place_name_for_me(uuid, uuid) from public, anon, authenticated;

-- builds on: public.known_places from 20261115004000_place_players_name.sql
-- As there, with the place's name through private.plain_link_text (nothing in src/ calls it; it is still granted).
create or replace function public.known_places(campaign uuid)
returns table (visit_id uuid, group_number integer, place_id uuid, place_name text, visited_at timestamptz, piece_id uuid, kind text, body text)
language sql stable security definer set search_path = '' as $$
  select gp.id, gp.group_number, p.id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), gp.created_at, pc.id, pc.kind, private.plain_link_text(pc.body)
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

-- builds on: private.entering_name_for_players from 20261111100000_fm1_group_log_audience.sql
-- As there, with the name it gives the players' part of the travel row (travel_groups.pending_place_name) through private.plain_link_text.
create or replace function private.entering_name_for_players(campaign uuid, group_no integer, place uuid, place_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  which uuid := place;
  said text;
begin
  if which is null then
    if place_name is null or length(trim(place_name)) = 0 then
      return null;
    end if;
    select p.id into which from public.places p
    where p.campaign_id = campaign and lower(p.name) = lower(trim(place_name)) and not p.undone and p.pack_entry_id is null
    limit 1;
    if which is null then
      select min(p.id::text)::uuid into which from public.places p
      where p.campaign_id = campaign and lower(p.name) = lower(trim(place_name)) and not p.undone and p.pack_entry_id is not null
      having count(*) = 1;
    end if;
  end if;
  if which is null then
    return null;
  end if;
  select private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) into said
  from public.places p
  where p.id = which and p.campaign_id = campaign and not p.undone
    and exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = gp.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where gp.place_id = p.id and gp.campaign_id = campaign and gp.group_number = group_no and not gp.undone
    );
  return said;
end;
$$;
revoke execute on function private.entering_name_for_players(uuid, integer, uuid, text) from public, anon;
grant execute on function private.entering_name_for_players(uuid, integer, uuid, text) to authenticated, service_role;
