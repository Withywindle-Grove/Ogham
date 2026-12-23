-- One rule for a hidden way (#2025; hard rule 5). The doors of a level ask private.way_hidden (#1791): a way is hidden
-- when its `type` is "secret", when `hidden` is true, or when the pack keeps for the GM a field that the map reads of it.
-- The players' ways on asked `hidden` alone, so they sent the other two kinds to players before the GM showed them.
--
-- What it changes, plainly.
--   1. public.campaign_ways_on: a way that private.way_hidden calls hidden is not sent, until the GM shows it (way.reveal)
--      or opens it (`onlyAfter`), as before for `hidden: true`. A `hidden` that is neither true nor false still hides the
--      way, as before.
--   2. The same function: how a way goes and how long it takes (`travel`) is read from the part players may read. It was
--      read from the whole route, so a `travel` kept for the GM was sent. Such a way now comes with no time given.
-- Replaces one body, from its newest definition, with the same signature, return columns, security settings and grants.
-- Changes no stored row; drops, renames and deletes nothing.
-- builds on: public.campaign_ways_on from 20261224034000_ways_1822_renamed_ways.sql

-- As in 20261224034000_ways_1822_renamed_ways.sql, but which ways are hidden is private.way_hidden's answer,
-- and `travel` is the readable part's.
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
    -- The part players may read, not the whole route: a `travel` the pack keeps for the GM is never sent (#2025).
    private.route_ways(r.data -> 'travel'),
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
    -- as the pack hides it (private.way_hidden, #2025), or a `hidden` that is neither true nor false.
    and (
      (coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb and not private.way_hidden(here.pack_id, r.pack_entry_id))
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
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
