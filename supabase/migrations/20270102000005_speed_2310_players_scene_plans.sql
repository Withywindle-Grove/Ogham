-- #2310: the players' read of the Scene (public.scene_for_players) answers faster. The rules are the same.
--
-- On the test project, with a GM and six players on a big adventure, one call took 4.6 s, and the database's 8 s limit stopped some of them:
-- those players kept the old place on their screen (27 Dec 2026). Most of the time goes to making query plans. A
-- function in SQL that another function calls is planned again at every call. One in plpgsql keeps its plan
-- (20261223040000_fix_1726_log_read_cost.sql did the same for the log).
--
-- What it changes, plainly. Eleven functions that this read calls, many of them once for each place, visit or way, are
-- written in plpgsql, each with the body it had, word for word. Who may read what does not change, no policy changes,
-- and every function keeps its rights (create or replace keeps them), its security mark, its stable mark, its cost and
-- its empty search_path. private.in_my_group is also asked by the access rules of other tables, with the same answer.
-- `#variable_conflict use_column`: a name that is a column and also an input or an output of the
-- function stays the column, as in SQL. A later migration that replaces one of them keeps plpgsql
-- (supabase/tests/speed-2310-players-scene-plans.test.ts checks it).
-- Drops, renames or deletes no table, column, row or log line.
--
-- builds on: private.in_my_group from 20261031180000_m5_places_review.sql
-- builds on: private.group_visits from 20261226021558_reads_1924_new_eyes.sql
-- builds on: private.visit_shown from 20261226021641_scene_2098_town_opens.sql
-- builds on: private.place_shown from 20261227000034_scene_n14_shown_place_reads.sql
-- builds on: private.part_in_play from 20261226021631_ways_2086_switched_off.sql
-- builds on: private.entry_in_play from 20261226021631_ways_2086_switched_off.sql
-- builds on: private.way_of_place from 20261226021548_m4_1663_region_switches_and_way.sql
-- builds on: public.known_places_campaign(uuid, uuid) from 20261226021639_scene_2019_return_visits.sql
-- builds on: public.encounter_check_for_players(uuid, uuid) from 20261226021625_fix_2064_switch_after_rename.sql
-- builds on: public.place_card_for_players(uuid, uuid) from 20261226021642_scene_2045_no_room_numbers.sql
-- builds on: public.campaign_ways_on(uuid, uuid) from 20261227000032_scene_review_ways_on_book_rows.sql

create or replace function private.in_my_group(campaign uuid, group_no integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select private.is_member(campaign) and exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = campaign and m.group_number = group_no
      and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
      and a.approval = 'approved' and a.status = 'active'
  )
  );
end;
$$;

create or replace function private.group_visits(campaign uuid, group_no integer, place uuid default null) returns setof public.group_places
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select v.* from public.group_places v
  join public.expeditions x on x.id = v.expedition_id and not x.undone
  where v.campaign_id = group_visits.campaign and v.group_number = group_visits.group_no and not v.undone
    and (group_visits.place is null or v.place_id = group_visits.place);
end;
$$;

create or replace function private.visit_shown(visit uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select exists (
    select 1 from public.piece_shows s
    join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
    where s.group_place_id = visit and s.shown and not s.undone
  ) or exists (
    select 1 from public.group_places gp
    join public.places p on p.id = gp.place_id and (p.safety is not null or p.settlement is not null)
    where gp.id = visit and private.town_open(gp)
  )
  );
end;
$$;

create or replace function private.place_shown(campaign uuid, group_no integer, place uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select (
    exists (
      select 1 from public.place_row_shows s
      where s.place_id = place_shown.place and s.campaign_id = place_shown.campaign and s.group_number = place_shown.group_no
        and s.shown and not s.undone and not s.replaced
    ) and exists (
      select 1 from private.record_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
      where v.place_id = place_shown.place
    )
  ) or exists (
    select 1 from private.group_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
    where private.visit_shown(v.id)
  )
  );
end;
$$;

create or replace function private.part_in_play(campaign uuid, pack uuid, part text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select coalesce((
    select case
      when f.kind not in ('toolkit', 'adventure') then true
      when cp.option_choices ? ('$part:' || part_in_play.part) then coalesce(cp.option_choices ->> ('$part:' || part_in_play.part), '') = 'on'
      else p.kind = 'setting' and f.kind = 'toolkit' and f.starts_on
    end
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    cross join lateral (
      select coalesce(q.value ->> 'kind', '') as kind, coalesce(q.value -> 'startsOn' = 'true'::jsonb, false) as starts_on
      from jsonb_array_elements(case when jsonb_typeof(p.extra_meta -> '$parts') = 'array' then p.extra_meta -> '$parts' else '[]'::jsonb end) with ordinality q(value, at)
      where private.stock_trim(q.value ->> 'id') = part_in_play.part
      order by q.at
      limit 1
    ) f
    where cp.campaign_id = part_in_play.campaign and cp.pack_id = part_in_play.pack and part_in_play.part <> ''
  ), true)
  );
end;
$$;

create or replace function private.entry_in_play(campaign uuid, entry uuid, settled jsonb, any_part boolean, doubt boolean) returns boolean
language plpgsql stable security definer cost 1000 set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select not e.removed
    and (entry_in_play.any_part or private.part_in_play(entry_in_play.campaign, e.pack_id, case when jsonb_typeof(w.whole -> 'part') = 'string' then private.stock_trim(w.whole ->> 'part') else '' end))
    and private.spec_in_play(entry_in_play.settled, coalesce(nullif(spec.of_option, ''), spec.of_older), false, entry_in_play.doubt)
    and not exists (
      -- A patch that takes entries out (patches.ts: `option: null`). The cheap tests come first: a pack may have many patches,
      -- and nearly none is about this entry.
      select 1
      from public.campaign_packs cp
      join public.library_entries t on t.pack_id = cp.pack_id and t.kind = 'patch' and not t.removed
      left join public.library_entry_secrets h on h.id = t.id
      cross join lateral (select t.data || coalesce(h.data, '{}'::jsonb) as whole) patch
      -- What it matches by; anything that isn't words is left out.
      cross join lateral (
        select case when jsonb_typeof(patch.whole -> 'match' -> 'category') = 'string' then private.stock_trim(patch.whole -> 'match' ->> 'category') else '' end as category,
          case when patch.whole -> 'match' ? 'ids' then array(
            select private.stock_trim(i.value #>> '{}') from jsonb_array_elements(case when jsonb_typeof(patch.whole -> 'match' -> 'ids') = 'array' then patch.whole -> 'match' -> 'ids' else '[]'::jsonb end) i(value)
            where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''
          ) else '{}' end as ids
      ) named
      where cp.campaign_id = entry_in_play.campaign
        and case
          when patch.whole -> 'option' is distinct from 'null'::jsonb or strpos(coalesce(patch.whole -> 'match' ->> 'kind', ''), e.kind) = 0 then false
          when strpos(coalesce(patch.whole -> 'match' ->> 'ids', ''), e.pack_entry_id) = 0 and not w.whole ? 'replaces' and named.ids <> '{}' then false
          else private.stock_trim(patch.whole -> 'match' ->> 'kind') = e.kind
            -- By category: as written, or as a choice of the entry's own may make it (`byOption`), which can't be told.
            and (named.category = '' or case
              when not exists (select 1 from jsonb_each(turns.by_option) b where jsonb_typeof(b.value) = 'object' and b.value ? 'category') then named.category = turns.category
              else not entry_in_play.doubt and (named.category = turns.category or exists (select 1 from jsonb_each(turns.by_option) b where private.stock_trim(b.value ->> 'category') = named.category))
            end)
            -- By id: its own, or an old one that no entry of the campaign still has and no other claims.
            and (named.ids = '{}' or e.pack_entry_id = any (named.ids) or exists (
              select 1 from unnest(private.replaces_of(w.whole)) r(id)
              where r.id = any (named.ids) and not exists (
                select 1 from public.campaign_packs op
                join public.library_entries o on o.pack_id = op.pack_id and o.kind = e.kind and not o.removed
                left join public.library_entry_secrets oh on oh.id = o.id
                where op.campaign_id = entry_in_play.campaign and o.pack_entry_id <> e.pack_entry_id
                  and (o.pack_entry_id = r.id or r.id = any (private.replaces_of(o.data || coalesce(oh.data, '{}'::jsonb))))
              )
            ))
            and private.part_in_play(entry_in_play.campaign, t.pack_id, case when jsonb_typeof(patch.whole -> 'part') = 'string' then private.stock_trim(patch.whole ->> 'part') else '' end)
            and private.spec_in_play(entry_in_play.settled, patch.whole ->> 'byOption', true, not entry_in_play.doubt)
        end
    )
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
  -- A list of specs is any of them.
  cross join lateral (
    select
      coalesce((select string_agg(private.stock_trim(i.value #>> '{}'), ',') from jsonb_array_elements(case jsonb_typeof(w.whole -> 'option') when 'array' then w.whole -> 'option' when 'string' then jsonb_build_array(w.whole -> 'option') else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''), '') as of_option,
      coalesce((select string_agg(private.stock_trim(i.value #>> '{}'), ',') from jsonb_array_elements(case jsonb_typeof(w.whole -> 'onlyWithOption') when 'array' then w.whole -> 'onlyWithOption' when 'string' then jsonb_build_array(w.whole -> 'onlyWithOption') else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''), '') as of_older
  ) spec
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'category') = 'string' then private.stock_trim(w.whole ->> 'category') else '' end as category,
      case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end as by_option
  ) turns
  where e.id = entry_in_play.entry
  );
end;
$$;

create or replace function private.way_of_place(campaign uuid, place uuid, without uuid default null) returns text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  with chain as (
    select * from private.exploration_chain(way_of_place.campaign, way_of_place.place)
  ),
  marked as (
    select exists (select 1 from chain where mark is not null) as yes
  ),
  said as (
    select c.depth, case when x.way is not null and x.id is distinct from without and (x.over_mark or not marked.yes) then x.way else c.mark end as way
    from chain c
    cross join marked
    left join lateral private.exploration_choice_of(way_of_place.campaign, way_of_place.place, c.entry_row) x on true
  )
  select case
    when not exists (select 1 from chain) then (
      select x.way from private.exploration_choice_of(way_of_place.campaign, way_of_place.place, null) x where x.id is distinct from without
    )
    else coalesce(
      (select s.way from said s where s.way is not null order by s.depth limit 1),
      (select case when c.area_mode = 'dungeon' then 'dungeon' else 'wilderness' end from chain c where c.is_area order by c.depth limit 1),
      'wilderness'
    )
  end
  );
end;
$$;

create or replace function public.known_places_campaign(campaign uuid, as_player uuid)
returns table (expedition_id uuid, current boolean, expedition_started bigint, visit_id uuid, group_number integer, place_id uuid, place_name text, visited_at timestamptz, piece_id uuid, kind text, body text, lead text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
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
end;
$$;

create or replace function public.encounter_check_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, checked jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.pack_id, p.pack_entry_id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as shown_name
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- The nearest place in its chain with an encounter check decides (07: a child's own check wins), the GM's part counted.
  -- `ec` is the check as players may read it: null when the pack keeps it for the GM.
  deciding as (
    select distinct on (l.group_number) l.group_number, l.pack_id, l.shown_name, c.depth, c.entry,
      (c.entry).data -> 'encounterCheck' as ec
    from last_shown l
    cross join lateral private.place_chain(l.pack_id, l.pack_entry_id) c
    left join public.library_entry_secrets h on h.id = (c.entry).id
    where l.pack_id is not null and jsonb_typeof(((c.entry).data || coalesce(h.data, '{}'::jsonb)) -> 'encounterCheck') = 'object'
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
    and jsonb_typeof(d.ec) = 'object'
    -- G-27 (dg-3): a "none" stands in for the setting's check; any other check only when it says it replaces it. A
    -- `none` that isn't `true` is no check at all.
    and ((d.ec -> 'none') = 'true'::jsonb or (not (d.ec ? 'none') and (d.ec -> 'replacesScheduled') = 'true'::jsonb))
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = d.pack_id
         and private.switch_names_place(s.entry_id, d.entry)
         and s.rule_id = 'encounterCheck' and s.which = 'inForce' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true)
  order by d.group_number;
end;
$$;

create or replace function public.place_card_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, kind text, at integer, place_id uuid, key text, name text, line text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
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
end;
$$;

create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  ),
  -- The campaign's choices, settled once (#2086).
  choices as materialized (
    select private.choices_in_play(campaign) as settled
  ),
  -- The groups at a place that is shown to them (private.place_shown), settled once: it reads every visit of the group,
  -- and asked beside the ways it could be asked again for every way and place of the campaign.
  at_shown as materialized (
    select n.number, at.place_id
    from public.party_groups n
    cross join lateral private.current_group_place(n.campaign_id, n.number) at
    where n.campaign_id = campaign and at.place_id is not null and private.place_shown(n.campaign_id, n.number, at.place_id)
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
  -- Whether something of the place the group is at now is shown to it, on any visit (mc-28b, mc-28c): a row of the book's
  -- text or an old piece, the far end's own test below, asked of this place. Without it the group gets no row (the
  -- filter at the end).
  cross join lateral (
    select exists (select 1 from at_shown s where s.number = g.number and s.place_id = here.id) as shown
  ) here_now
  -- One place at most, as before: the one made under the entry's own id, else the oldest made under an id it had.
  -- `offset 0`, here and in far_area: private.place_shown reads every visit of the group, so it is asked only of the
  -- places the way names, never of all the campaign's places first.
  left join lateral (
    select m.* from (
      select n.* from made n where n.pack_id = here.pack_id and n.entry_now = f.far_entry and not n.undone offset 0
    ) m
    where private.place_shown(g.campaign_id, g.number, m.id)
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
  -- format version (lb-18, E-D8), or a place the group has itself explored (something of it shown: the far end's own
  -- test above).
  cross join lateral (
    select exists (
      select 1 from public.library_entries ae
      join public.packs ap on ap.id = ae.pack_id
      where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
        and jsonb_typeof(ae.data -> 'type') = 'string'
        and private.place_type(btrim(ae.data ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
    ) or exists (
      select 1
      from (
        select n.id from made n where n.pack_id = here.pack_id and n.entry_now = far_in.container and not n.undone offset 0
      ) a
      where private.place_shown(g.campaign_id, g.number, a.id)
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
end;
$$;
