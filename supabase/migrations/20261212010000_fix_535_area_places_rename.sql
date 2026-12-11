-- Ticket #535 (spec keep-pack-gaps): on the players' place card, the places of an Area list each other across an Update
-- that renamed the Area through `replaces`.
--
-- What it changes, plainly. A place made in play keeps the parent id its entry had when it was made (no stored id is
-- rewritten, 20261202180000_supplement_315c_renamed_places.sql). The card's list of the Area's other places matched those
-- stored ids as written, so a place made before the rename and one made after did not list each other.
--   1. public.place_card_for_players (the two-argument form): each stored parent id is read once through
--      private.location_now, as the app's lookup reads it (src/modules/library/stack.ts, `entryByRef`): the entry with that
--      id, else the one entry whose `replaces` lists it; where it finds nothing, the id as stored. Two places list each
--      other when their parents read as the same entry. An old id still one of the pack's places, or one two of them claim,
--      is no rename, as there.
-- Only the match of the parent changes: a place is still listed only when the group was shown it on a visit (the same
-- visit_shown gate), with the same columns, number, name and line; the trail and the Area's name are as they were.
-- The one-argument form calls this one and is unchanged.
-- Replaces one body, from its newest definition. Same signature, return columns, security settings and grants. No table,
-- column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: public.place_card_for_players from 20261122150000_c15f_reads_as_player.sql
-- As there, with each place's parent read through private.location_now (`parents`).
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
  order by 1, 2, 3;
$$;
revoke execute on function public.place_card_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_card_for_players(uuid, uuid) to authenticated, service_role;
