-- Ticket #465 (spec supplement-import, sitting C, ruling 3): after an Update renames a place's pack entry, players keep
-- the place's ways on, its shared knowledge and its map number in the town's list.
--
-- What it changes, plainly. A place made in play keeps the id its entry had when it was made; private.place_chain already
-- reads that id through the entry's `replaces`. These reads now do too, through the same private.location_now, so an old
-- id still one of the pack's places, or one two of them claim, is no rename:
--   1. public.campaign_ways_on: where the group is, the far ends, their Area and the visits a way waits for.
--   2. public.knowledge_for_players: the sections shared before a rename. Where a section has a row under an old id and
--      one under the new, the newest decides. private.shown_place_name: their places' names, and those of a place's rules,
--      check and card, stay as players know them.
--      public.set_knowledge_share: the GM can take such a section back (hard rule 5: once players read it again, the GM
--      must be able to hide it). Before, it refused the old id and, by the new id, did not find the row.
--   3. public.scene_town: the number and players' name of a place in a renamed town, or of a renamed place in a town.
-- Only the lookup of the entry changes: what is hidden, unshared, unexplored, shut or of a detached pack stays so.
-- Replaces five bodies, each from its newest definition. Same signatures, return columns, security settings and grants.
-- No table, column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- 1. The ways on -----------------------------------------------------------------------------------------------------

-- builds on: public.campaign_ways_on from 20261202100000_place_words_357_stored_types.sql
-- As there, with each of the campaign's places matched by the id its entry has now (`made`).
create or replace function public.campaign_ways_on(campaign uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  )
  select g.number, r.id, far.id, case when far.id is not null then coalesce(nullif(far.players_name, ''), far.name) end,
    private.route_ways(w.whole -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
    not reach.known,
    -- The Area's players' name (#122's ⚑ 1): only for a way that does not lead elsewhere, only for an Area or a place
    -- the group has explored (far_area), and only a name given for players; never the Area's own name.
    case when reach.known and far_in.container <> '' and far_area.nameable then coalesce(
      (select nullif(btrim(a.players_name, E' \t\n\r'), '') from made a
       where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
       order by (a.pack_entry_id = far_in.container) desc, a.created_at, a.id
       limit 1),
      (select case when jsonb_typeof(ae.data #> '{playerView,name}') = 'string'
         then nullif(left(btrim(ae.data #>> '{playerView,name}', E' \t\n\r'), 200), '') end
       from public.library_entries ae
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container)
    ) end
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join made here on here.id = gp.place_id and not here.undone
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends
  cross join lateral (
    select case when ends.from_entry = here.entry_now then ends.to_entry else ends.from_entry end as far_entry
  ) f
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
  -- The far place as the pack has it (sf-9): its map number and the place it sits in. Read here, never sent as
  -- written; one row at most (pack, kind and entry id are unique together).
  left join public.library_entries fe on fe.pack_id = here.pack_id and fe.kind = 'location' and fe.pack_entry_id = f.far_entry
  -- Its GM-only part, read for one thing only: whether the pack hides where the place sits (one row at most).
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
  -- either), so the GM and the players see one rule.
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'opensAfter') = 'string' then btrim(w.whole ->> 'opensAfter', E' \t\n\r') else '' end as entry
  ) gate
  cross join lateral (
    select gate.entry = '' or exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join made q on q.id = v.place_id and q.pack_id = here.pack_id and q.entry_now = gate.entry
      where v.campaign_id = g.campaign_id and not v.undone
    ) as is_open
  ) opens_after
  where g.campaign_id = campaign
    and (private.is_gm(campaign) or private.in_my_group(campaign, g.number))
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    and coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    and (
      ends.from_entry = here.entry_now
      or (ends.to_entry = here.entry_now and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
revoke execute on function public.campaign_ways_on(uuid) from public, anon;
grant execute on function public.campaign_ways_on(uuid) to authenticated, service_role;

-- 2. Shared knowledge ------------------------------------------------------------------------------------------------

-- builds on: private.shown_place_name from 20261113120000_dec_7_3_place_check_and_rules.sql
-- As there, with a place made under an id its entry had before also found by the id it has now.
create or replace function private.shown_place_name(campaign uuid, group_no integer, pack uuid, entry_id text, shown_name text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select coalesce(nullif(p.players_name, ''), p.name) from public.places p
     join public.group_places gp on gp.place_id = p.id and gp.group_number = group_no and not gp.undone
     where p.campaign_id = campaign and p.pack_id = pack and not p.undone
       and (p.pack_entry_id = entry_id
         or ((select e.data -> 'replaces' from public.library_entries e
              where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = shown_place_name.entry_id) ? p.pack_entry_id
           and entry_id = (select n.pack_entry_id from private.location_now(pack, p.pack_entry_id) n)))
       and private.visit_shown(gp.id)
     order by gp.created_at desc limit 1),
    shown_name, '');
$$;
revoke execute on function private.shown_place_name(uuid, integer, uuid, text, text) from public, anon, authenticated;

-- builds on: public.knowledge_for_players from 20261122150000_c15f_reads_as_player.sql
-- As there, with the place, the place it sits in and each share read by the ids their entries have now.
create or replace function public.knowledge_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, share_id uuid, place_name text, heading text, body jsonb, shared_clock bigint)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      -- The ids its entry and the place it sits in have now.
      coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now,
      (select n.pack_entry_id from private.location_now(p.pack_id, p.pack_parent_id) n) as parent_now,
      coalesce(nullif(p.players_name, ''), p.name) as name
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

-- builds on: public.set_knowledge_share from 20261121230000_p4_players_place_card.sql
-- As there, with the place found by its id or the id that replaced it, and the section's row by any id the place had.
-- It runs as the GM (security invoker), so it reads the entries itself rather than through private.location_now; the
-- rule is the same.
create or replace function public.set_knowledge_share(campaign uuid, group_no integer, pack uuid, entry_id text, section_at integer, share boolean)
returns public.knowledge_shares
language plpgsql security invoker set search_path = '' as $$
declare
  entry public.library_entries;
  section jsonb;
  clock_now bigint;
  row_now public.knowledge_shares;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if share is null or group_no is null or section_at is null or section_at < 0 then
    raise exception 'That isn''t a section to share.';
  end if;
  select * into entry from public.library_entries e where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = set_knowledge_share.entry_id;
  if entry.id is null then
    -- Else the one entry whose `replaces` lists it (two claiming it: neither).
    select * into entry from public.library_entries e
    where e.pack_id = pack and e.kind = 'location'
      and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? set_knowledge_share.entry_id
      and not exists (
        select 1 from public.library_entries y
        where y.pack_id = pack and y.kind = 'location' and y.id <> e.id
          and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? set_knowledge_share.entry_id
      );
  end if;
  if entry.id is null or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack) then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = campaign and g.number = group_no) then
    raise exception 'There is no such group.';
  end if;
  section := case when jsonb_typeof(entry.data #> '{gm,sections}') = 'array' then entry.data #> '{gm,sections}' -> section_at end;
  if section is null or jsonb_typeof(section) <> 'object' then
    raise exception 'That section isn''t in that place''s knowledge.';
  end if;
  select c.seconds into clock_now from public.campaign_clocks c where c.campaign_id = campaign;
  select * into row_now from public.knowledge_shares s
  where s.campaign_id = campaign and s.group_number = group_no and s.pack_id = pack
    and (s.entry_id = entry.pack_entry_id
      or (jsonb_typeof(entry.data -> 'replaces') = 'array' and (entry.data -> 'replaces') ? s.entry_id
        and not exists (
          select 1 from public.library_entries x
          where x.pack_id = pack and x.kind = 'location' and x.pack_entry_id = s.entry_id
        )
        and not exists (
          select 1 from public.library_entries y
          where y.pack_id = pack and y.kind = 'location' and y.id <> entry.id
            and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
        )))
    and s.section_at = set_knowledge_share.section_at and not s.undone
  order by s.updated_at desc, s.id
  limit 1;
  if row_now.id is null then
    if not share then
      return null;
    end if;
    insert into public.knowledge_shares (campaign_id, group_number, pack_id, entry_id, section_at, heading, body, shared, shared_clock, place_name)
    values (campaign, group_no, pack, entry.pack_entry_id, section_at, left(coalesce(section ->> 'heading', ''), 1000), section -> 'text', true, coalesce(clock_now, 0), left(coalesce(entry.name, ''), 200))
    returning * into row_now;
  elsif row_now.shared is distinct from share then
    -- Taking it back keeps the copy (the GM's alone while unshared); sharing again takes the pack's words and clock now.
    if share then
      update public.knowledge_shares s set shared = true, shared_clock = coalesce(clock_now, 0)
      where s.id = row_now.id
      returning * into row_now;
    else
      update public.knowledge_shares s set shared = false where s.id = row_now.id
      returning * into row_now;
    end if;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.set_knowledge_share(uuid, integer, uuid, text, integer, boolean) from public, anon;
grant execute on function public.set_knowledge_share(uuid, integer, uuid, text, integer, boolean) to authenticated, service_role;

-- 3. The town's map numbers ------------------------------------------------------------------------------------------

-- builds on: public.scene_town from 20261130100000_town_rest_a_scene_town_map_number.sql
-- As there, with the town and the places in it found by the ids their entries have now.
create or replace function public.scene_town(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, entry_key text, name text, kind text, open boolean, map_number text)
language sql stable security definer set search_path = '' as $$
  select v.group_number, coalesce(nullif(p.players_name, ''), p.name), e.key, coalesce(n.name, e.value ->> 'name'),
    coalesce(e.value ->> 'kind', ''), (e.value ->> 'open')::boolean, n.map_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  -- The town's own entry, by the id it has now.
  left join lateral private.location_now(p.pack_id, p.pack_entry_id) t on true
  cross join lateral jsonb_each(p.town) e
  -- A `place:` entry of a pack town: its row, else its pack location (one row at most; none for any other entry). The
  -- location (`l`) is read through a rename, but for an old id whose new one the town's list also has: the GM's setting
  -- under the new id is the one that counts, so nothing is read for the old one. Its row is the one made from that
  -- location, under its own id or one it had.
  left join lateral (
    select
      case when q.id is not null then coalesce(nullif(q.players_name, ''), q.name)
        else nullif(private.stock_trim(case when jsonb_typeof(l.data -> 'playerView' -> 'name') = 'string' then l.data -> 'playerView' ->> 'name' end), '') end as name,
      case when q.id is not null then nullif(private.stock_trim(q.pack_key), '')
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
  order by v.group_number, lower(coalesce(n.name, e.value ->> 'name')), e.key;
$$;
revoke execute on function public.scene_town(uuid, uuid) from public, anon;
grant execute on function public.scene_town(uuid, uuid) to authenticated, service_role;
