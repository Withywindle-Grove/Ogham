-- Speed batch SB-3 (#881; spec docs/specs/speed-batch.md, SB-3; hard rule 5): the database time of the rules read.
--
-- Why. A player's public.campaign_rules (SB-2) took 2.3 to 2.8 s inside the database with seven callers at once on the
-- test project (the invented pack of 2,071 entries). Its plan: nine tenths of each page of public.campaign_library went
-- to private.player_facing_entry, called once per entry (about 150 microseconds a call: a function with its own
-- search_path is never inlined). For every kind but a patch its answer depends on the kind alone.
--
-- What it changes, plainly. public.campaign_library is made again: the kinds of the page's packs are read once
-- (`kinds`), private.player_facing_entry is asked once per kind (`facing`), and an entry's kind is looked up there; a
-- patch is still asked about entry by entry (its answer reads its data). `kinds` is `materialized` on purpose: without
-- that fence the planner pushes the function call back down to every entry. Which rows are sent, and every field, are
-- unchanged (checked on the test project, page by page, for a player and the GM: none differs). One page of 1,000
-- entries for a player: 741 ms before, 75 ms after (one caller, the plan).
-- Built on the definition on main (20261206140000). LR-10 (#1054, 20261211020000, on the pack-tab-lists-and-rules
-- branch) also replaces this function from that base, with an arm for open GM reference panels; ruled 2026-12-11 by
-- the drivers: this builds on main's, and that loop fixes forward with a migration holding both.
-- No table, column, grant, read rule or stored row changes. Drops, renames or deletes no data. Adds no function.

-- builds on: public.campaign_library from 20261206140000_perf_library_faster.sql
create or replace function public.campaign_library(campaign uuid, packs uuid[] default null, after_id uuid default null, page_size integer default 1000)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with open_items as materialized (
    select o.item
    from private.items_open_in(campaign) o(item)
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), kinds as materialized (
    -- The kinds of the packs read, once (materialized: kept apart, so the next step runs once per kind).
    select distinct e.kind
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign and (packs is null or cp.pack_id = any (packs))
  ), facing as materialized (
    -- The kinds a player may read, asked once per kind: for every kind but a patch, private.player_facing_entry's
    -- answer depends on the kind alone.
    select k.kind from kinds k where k.kind <> 'patch' and private.player_facing_entry(k.kind, null)
  ), masking as materialized (
    select private.unidentified_categories(campaign) as categories
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), rows_read as materialized (
    select e.id, e.pack_id, e.kind, e.pack_entry_id, e.name, e.data, e.removed
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (select private.is_member(campaign))
      and (packs is null or cp.pack_id = any (packs))
      and (after_id is null or e.id > after_id)
      and (
        (select private.is_gm(campaign))
        or (case when e.kind = 'patch' then private.player_facing_entry(e.kind, e.data) else e.kind in (select f.kind from facing f) end
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
      )
    order by e.id
    limit least(greatest(coalesce(page_size, 1000), 1), 1000)
  ), singulars as materialized (
    -- One read of the category's word per category of the page, not one per item. Only for a player (`masking` is
    -- empty for the GM and for someone outside the campaign, who get no face).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (select distinct r.data ->> 'category' as category from rows_read r where r.kind = 'item') c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else its category's word.
    case when f.masked then left(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''),
           (select sg.singular from singulars sg where sg.category is not distinct from r.data ->> 'category')), 200)
         else r.name end,
    case when f.masked then private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed'))
         else r.data end,
    r.removed
  from rows_read r
  left join lateral (
    select w.whole, private.is_masked(w.whole, m.categories) as masked
    from masking m
    cross join lateral (
      select r.data || coalesce((select s.data from public.library_entry_secrets s where s.id = r.id), '{}'::jsonb) as whole
    ) w
    where r.kind = 'item'
  ) f on true
  order by r.id;
$$;
