-- Ticket #915 (spec scene-loop, SC4 and SC5; rulings sl-8 and sb-2): a shown place's own activities, then its Area's,
-- reach its group's players.
--
-- What it changes, plainly. Players never read a place's pack entry: every word of a shown place reaches them through
-- public.place_card_for_players (sent inside scene_for_players). So the place's `playerActions` (07, A place's own
-- activities; #912), then its Area's, now come through that read, as one more row per group:
--   kind 'activities', at 0, place_id the place's id, key and name null, and `line` a JSON text
--   {"place": <the place entry's playerActions, or null>, "area": <its Area entry's playerActions, or null>}.
-- Under exactly the gate the `here` row has (the `here` CTE): the group's current place, shown to it on its visit
-- (private.visit_shown), read as the named player (private.group_read_as), its pack still attached to the campaign.
-- A place not shown, another group's place, a place made in play (no pack entry) and a detached pack send no row. Each
-- side is sent only when it is a list with something in it; no row when neither is (hard rule 5: never more than that).
-- Each list goes as players may read it (review of PR 1056, finding 1; hard rule 5): only its entries that are objects,
-- in the pack's order; each holding only the keys id, name, group, text, source and chance that it has (no other key,
-- none added as null); every string in them, a `{ blocks }` text's included, through private.plain_link_marks, so a link
-- mark reads as its label (or its id's words) and never sends its id. A list with no such entry left counts as none.
-- The entries are read as the card's trail reads them (private.place_chain: the entry by its id, else the one entry
-- whose `replaces` lists it). "Its Area" is the one shared rule's (lb-19; knowledgeParts in
-- src/modules/expedition/placeKnowledge.ts, fxl-3): for a place that is itself neither an Area nor a Region, the nearest
-- Area above it at any depth, its type read through private.place_type with the pack's format version; an Area or a
-- Region sends its own list only. The client shapes the two lists with placeOwnActions
-- (src/modules/expedition/playerActions.ts).
-- Nothing else of the card changes: the here, trail, area and known rows are as 20261212010000 sends them. The
-- one-argument form calls this one and is unchanged.
-- Replaces one body, from its newest definition, which is on keep pack gaps (PR 1062): the scene loop's push to the main
-- database must follow keep pack gaps'. Same signature, return columns, security settings and grants. No table, column,
-- policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: public.place_card_for_players from 20261212010000_fix_535_area_places_rename.sql
-- As there, with the `chain` and `activities` parts and their row added.
create or replace function public.place_card_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, kind text, at integer, place_id uuid, key text, name text, line text)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, gp.id as visit, p.id as place_id, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      coalesce(p.pack_key, '') as key, coalesce(nullif(p.players_name, ''), p.name) as name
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
    select h.group_number, q.id as place_id, coalesce(q.pack_key, '') as key, coalesce(nullif(q.players_name, ''), q.name) as name,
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
