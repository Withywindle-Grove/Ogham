-- LR-10 (#1054; spec docs/specs/pack-tab-lists-and-rules.md, Further Notes B7, ruled by Francis 2026-12-11; 07 7c-18;
-- 11 G-247; hard rule 5): players read the GM reference panels a pack does not mark GM-only.
--
-- What it changes, plainly. A GM reference panel reaches a campaign's members unless it carries `"gmOnly": true`; one
-- that does stays the GM's alone. Read fail-closed: only a panel with no `gmOnly`, or `"gmOnly": false`, is open; any
-- other value ("true", 1, a list inside a rules set) keeps it the GM's.
--   private.panel_open_to_players  new: that test, on one panel. Mirrored by panelOpenToPlayers in
--                                  src/modules/library/packFile.ts.
--   private.gm_reference_for_players new: a rules set's `gmReference` as players read it, its open panels in order;
--                                  NULL when it is not a list (then it stays the GM's whole).
--   private.hidden_keys            replaces the newest (20261202150000_af_375_starts_unidentified.sql): a rules set's
--                                  `gmReference` goes to the hidden part only when a panel in it is the GM's (as
--                                  `weather` does), not always. Named in the rules set's own gmOnly list it is still
--                                  the GM's whole.
--   private.visible_of             replaces the newest (20261208110000_fx2_764_listed_seasons_hidden.sql): the readable
--                                  part keeps the open panels when some are the GM's (none left: no `gmReference`),
--                                  unless the rules set's gmOnly list names `gmReference`.
--   private.overrides_for_players  replaces the newest (20261207190000_fx2_742_gm_only_list_in_overrides.sql): an
--                                  optional rule's override keeps its open panels for players and loses its GM-only
--                                  ones (none left: no `gmReference`); the rules set's gmOnly list naming
--                                  `gmReference` still loses them all.
--   The read rule on library_entries  replaces the newest (20261122100000_k22_unidentified_face.sql): a member of a
--                                  campaign using the pack reads a top-level panel (kind `gmReferencePanel`) that is
--                                  open, beside a table the pack opens. The owner's and the GM's reads are unchanged.
--   public.campaign_library        replaces the newest (20261206140000_perf_library_faster.sql): the same for a
--                                  player's read of the campaign.
--   Existing rules sets            whose readable part is not what players may now read (a GM reference, or an
--                                  override carrying one) are re-filed in place, as 20261207190000 did: only the
--                                  readable part's `gmReference` and `byOption` are written, from private.visible_of on
--                                  the whole entry. The hidden part already holds the whole of both (gmReference was
--                                  always hidden), so nothing is lost: the GM's read lays it over the readable one.
--   Stamps                         the re-filed rules sets move their pack's content stamp (the bump_content_rev
--                                  triggers stay on); a campaign using a pack with an open top-level panel gets its
--                                  seen stamp bumped (private.bump_seen_revs), since that panel's row does not change:
--                                  players' devices read the campaign again and receive the panels.
-- Left as they were, on purpose: private.player_facing and private.player_facing_entry (a panel's kind stays
-- "not player-facing", so a patch on a panel, a patch on a rules set's `gmReference` and a change's log line stay the
-- GM's), and the "what changed" line of an import.
--
-- APPLYING THIS OPENS EVERY STORED PANEL NOT MARKED `"gmOnly": true`. Packs built before 2026-12-03 left their GM-only
-- panels unmarked (the old default, GM-only unless `"gmOnly": false`); this reaches the main project only after every
-- live pack's GM-only panels are re-marked (the pack pass, spec B7).
-- No table or column changes. Drops, renames or deletes no data; no row is removed.

-- builds on: private.hidden_keys from 20261202150000_af_375_starts_unidentified.sql
-- builds on: private.visible_of from 20261208110000_fx2_764_listed_seasons_hidden.sql
-- builds on: private.overrides_for_players from 20261207190000_fx2_742_gm_only_list_in_overrides.sql
-- builds on: public.campaign_library from 20261206140000_perf_library_faster.sql

-- 1. Which panels are open -------------------------------------------------------------------------------------------

create function private.panel_open_to_players(panel jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(panel) = 'object' and coalesce(panel -> 'gmOnly', 'false'::jsonb) = 'false'::jsonb, false);
$$;
revoke execute on function private.panel_open_to_players(jsonb) from public, anon;
grant execute on function private.panel_open_to_players(jsonb) to authenticated, service_role;

create function private.gm_reference_for_players(panels jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(panels) = 'array' then coalesce((
    select jsonb_agg(p.value order by p.n)
    from jsonb_array_elements(panels) with ordinality p(value, n)
    where private.panel_open_to_players(p.value)
  ), '[]'::jsonb) end;
$$;
revoke execute on function private.gm_reference_for_players(jsonb) from public, anon;
grant execute on function private.gm_reference_for_players(jsonb) to authenticated, service_role;

-- 2. A rules set's own panels ----------------------------------------------------------------------------------------

-- As in 20261202150000_af_375_starts_unidentified.sql, but `gmReference` is hidden only when a panel in it is the GM's.
create or replace function private.hidden_keys(kind text, data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array(
    select distinct k from (
      select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end) as k
      union all
      select e.key from jsonb_each(case when kind = 'rulesSet' then data else '{}'::jsonb end) e
      where e.key in ('monsters', 'magicItems', 'procedures')
        or (jsonb_typeof(e.value) = 'object' and (e.value -> 'gmOnly') = 'true'::jsonb)
      union all
      select e.key from jsonb_each(case when kind = 'patron' and jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) e
      where e.key in ('cult', 'statBlockId')
      union all
      select e.key from jsonb_each(case when kind = 'item' and jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) e
      where e.key = 'startsUnidentified'
      union all
      select 'gmReference' where kind = 'rulesSet' and data ? 'gmReference'
        and private.gm_reference_for_players(data -> 'gmReference') is distinct from data -> 'gmReference'
      union all
      select 'byOption' where kind = 'rulesSet' and jsonb_typeof(data -> 'byOption') = 'object'
        and private.overrides_for_players(data) is distinct from data -> 'byOption'
      union all
      select 'specialSeasons' where kind = 'rulesSet' and jsonb_typeof(data -> 'specialSeasons') = 'array'
        and private.special_seasons_for_players(data -> 'specialSeasons') is distinct from data -> 'specialSeasons'
      union all
      select 'weather' where kind = 'rulesSet' and jsonb_typeof(data -> 'weather') = 'object'
        and private.weather_for_players(data -> 'weather') is distinct from data -> 'weather'
      union all
      select 'exploration' where kind = 'rulesSet' and jsonb_typeof(data -> 'exploration') = 'object'
        and private.exploration_for_players(data -> 'exploration') is distinct from data -> 'exploration'
    ) keys
  );
$$;

-- As in 20261208110000_fx2_764_listed_seasons_hidden.sql, plus: the open panels of a GM reference that is hidden are
-- added back for players, unless the rules set's gmOnly list names it.
create or replace function private.visible_of(kind text, data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select (data - private.hidden_keys(kind, data) - 'gmOnly')
    || case
         when kind = 'rulesSet' and jsonb_typeof(data -> 'magicItems' -> 'charges') = 'object'
           then jsonb_build_object('magicItems', jsonb_build_object('charges', data -> 'magicItems' -> 'charges'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'byOption' = any (private.hidden_keys(kind, data))
           then jsonb_build_object('byOption', private.overrides_for_players(data))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'gmReference' = any (private.hidden_keys(kind, data))
           and not ('gmReference' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           and coalesce(jsonb_array_length(private.gm_reference_for_players(data -> 'gmReference')), 0) > 0
           then jsonb_build_object('gmReference', private.gm_reference_for_players(data -> 'gmReference'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'specialSeasons' = any (private.hidden_keys(kind, data))
           and not ('specialSeasons' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           then jsonb_build_object('specialSeasons', private.special_seasons_for_players(data -> 'specialSeasons'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'weather' = any (private.hidden_keys(kind, data))
           and (data -> 'weather' -> 'gmOnly') is distinct from 'true'::jsonb
           and not ('weather' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           then jsonb_build_object('weather', private.weather_for_players(data -> 'weather'))
         else '{}'::jsonb
       end
    || case
         when kind = 'rulesSet' and 'exploration' = any (private.hidden_keys(kind, data))
           and (data -> 'exploration' -> 'gmOnly') is distinct from 'true'::jsonb
           and not ('exploration' = any (array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end))))
           then jsonb_build_object('exploration', private.exploration_for_players(data -> 'exploration'))
         else '{}'::jsonb
       end
    || case
         when cardinality(private.one_hidden_labels(data)) > 0 and not ('fields' = any (private.hidden_keys(kind, data)))
           then jsonb_build_object('fields', (data -> 'fields') - private.one_hidden_labels(data))
         else '{}'::jsonb
       end;
$$;

-- As in 20261207190000_fx2_742_gm_only_list_in_overrides.sql, but an override's `gmReference` keeps its open panels
-- (none left: left out), unless the rules set's gmOnly list names `gmReference`.
create or replace function private.overrides_for_players(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with secret_sections as (
    select array['monsters', 'magicItems', 'procedures'] || coalesce(array(
      select e.key from jsonb_each(data) e where jsonb_typeof(e.value) = 'object' and (e.value -> 'gmOnly') = 'true'::jsonb
    ), '{}') || coalesce(array(
      select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end)
    ), '{}') as names
  )
  select coalesce(jsonb_object_agg(o.key,
      case when jsonb_typeof(o.value) = 'object' then
        (o.value - (select names from secret_sections) - 'gmReference' - coalesce(array(
          select p.key from jsonb_each(o.value) p where jsonb_typeof(p.value) = 'object' and (p.value -> 'gmOnly') = 'true'::jsonb
        ), '{}'))
        || case when jsonb_typeof(o.value -> 'magicItems' -> 'charges') = 'object'
             then jsonb_build_object('magicItems', jsonb_build_object('charges', o.value -> 'magicItems' -> 'charges'))
             else '{}'::jsonb end
        || case when not exists (select 1 from secret_sections ss where 'gmReference' = any (ss.names))
               and coalesce(jsonb_array_length(private.gm_reference_for_players(o.value -> 'gmReference')), 0) > 0
             then jsonb_build_object('gmReference', private.gm_reference_for_players(o.value -> 'gmReference'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'specialSeasons') = 'array' and not exists (select 1 from secret_sections ss where 'specialSeasons' = any (ss.names))
             then jsonb_build_object('specialSeasons', private.special_seasons_for_players(o.value -> 'specialSeasons'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'weather') = 'object' and not exists (select 1 from secret_sections ss where 'weather' = any (ss.names))
               and (o.value -> 'weather' -> 'gmOnly') is distinct from 'true'::jsonb
             then jsonb_build_object('weather', private.weather_for_players(o.value -> 'weather'))
             else '{}'::jsonb end
        || case when jsonb_typeof(o.value -> 'exploration') = 'object' and not exists (select 1 from secret_sections ss where 'exploration' = any (ss.names))
               and (o.value -> 'exploration' -> 'gmOnly') is distinct from 'true'::jsonb
             then jsonb_build_object('exploration', private.exploration_for_players(o.value -> 'exploration'))
             else '{}'::jsonb end
      else o.value end), '{}'::jsonb)
  from jsonb_each(case when jsonb_typeof(data -> 'byOption') = 'object' then data -> 'byOption' else '{}'::jsonb end) o;
$$;

-- 3. A pack's top-level panels: who reads them -----------------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus: a member reads an open top-level panel.
drop policy "library entries: owner or campaigns using the pack read" on public.library_entries;
create policy "library entries: owner or campaigns using the pack read" on public.library_entries
  for select to authenticated
  using (
    exists (select 1 from public.packs p where p.id = pack_id and p.owner_user_id = (select auth.uid()))
    or private.pack_in_my_campaign(pack_id, true)
    or (private.pack_in_my_campaign(pack_id) and private.player_facing_entry(kind, data)
        and case kind
          when 'item' then private.item_readable(pack_id, pack_entry_id) and not private.entry_masked_for_me(id, pack_id, data)
          when 'patch' then private.patch_open_to_me(pack_id, data)
          else true
        end)
    -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
    or (private.pack_in_my_campaign(pack_id) and kind = 'table' and (data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(data))
    -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
    or (private.pack_in_my_campaign(pack_id) and kind = 'gmReferencePanel' and private.panel_open_to_players(data))
  );

-- As in 20261206140000_perf_library_faster.sql, plus: a player reads an open top-level panel.
create or replace function public.campaign_library(campaign uuid, packs uuid[] default null, after_id uuid default null, page_size integer default 1000)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with open_items as materialized (
    select o.item
    from private.items_open_in(campaign) o(item)
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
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
        or (private.player_facing_entry(e.kind, e.data)
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
        -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
        or (e.kind = 'gmReferencePanel' and private.panel_open_to_players(e.data))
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

-- 4. Stored rules sets re-filed --------------------------------------------------------------------------------------

-- Rules sets holding a GM reference, at the top or in an override, worked out on the whole entry (its hidden part
-- added back); those whose readable part already is what players may read are left alone.
create temporary table open_panels_refile as
select w.id, private.visible_of('rulesSet', w.data) as players
from (
  select e.id, e.data as readable, e.data || coalesce(s.data, '{}'::jsonb) as data
  from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
  where e.kind = 'rulesSet'
) w
where (w.data ? 'gmReference'
    or (jsonb_typeof(w.data -> 'byOption') = 'object'
      and exists (select 1 from jsonb_each(w.data -> 'byOption') o where jsonb_typeof(o.value) = 'object' and o.value ? 'gmReference')))
  and ((w.readable -> 'gmReference') is distinct from (private.visible_of('rulesSet', w.data) -> 'gmReference')
    or (w.readable -> 'byOption') is distinct from (private.visible_of('rulesSet', w.data) -> 'byOption'));

-- The split is paused, as this isn't a change anyone made.
alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;

-- The readable part's GM reference and overrides become what players may read; nothing else in it changes.
update public.library_entries e
  set data = (e.data - 'gmReference' - 'byOption')
    || case when r.players ? 'gmReference' then jsonb_build_object('gmReference', r.players -> 'gmReference') else '{}'::jsonb end
    || case when r.players ? 'byOption' then jsonb_build_object('byOption', r.players -> 'byOption') else '{}'::jsonb end
  from open_panels_refile r
  where e.id = r.id;

-- Run any deferred checks now, before the triggers are turned back on (as 20261207190000 does; harmless here).
set constraints all immediate;

alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

drop table open_panels_refile;

-- 5. Players' devices read again -------------------------------------------------------------------------------------

-- A top-level panel's row doesn't change, so its pack's content stamp doesn't move: the campaigns using a pack with an
-- open one get their seen stamp bumped, and their players' devices read the campaign again.
-- realtime-ok: one row per campaign using such a pack (a handful), bumped once; each device then reads that campaign's packs again, which is the point.
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from public.campaign_packs cp
  where exists (
    select 1 from public.library_entries e
    where e.pack_id = cp.pack_id and e.kind = 'gmReferencePanel' and private.panel_open_to_players(e.data))
));
