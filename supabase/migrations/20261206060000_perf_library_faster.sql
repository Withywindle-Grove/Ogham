-- The campaign's library, faster for a player (performance review 2026-12-06, cause C0; technical, Claude's; hard rule 5).
--
-- Why. On 5 December the live project stopped one page of public.campaign_library at its 8-second limit while three
-- devices reloaded (a player; 2,615 pack entries, 651 items, 30 patches), and the character screen did not open. At that
-- size on a local database a player's call took over a second and the GM's 7 ms: the time went to work repeated per row.
--
-- What it changes, plainly. Three functions are made again; what each returns is unchanged, row for row.
--   private.patch_hides_target_field  replaces the newest (20261203160000_cursed_hidden_453.sql). Its `target` (the
--                               patch's kind, heads, paths, ids and category) is worked out once per call
--                               (`materialized`), not again for every entry the patch is held against. And an entry's
--                               category is tested before the costly tests, which then run only for the entries of
--                               the patch's category: before, private.patch_touches_face ran for every item of every
--                               pack once per patch (19,650 calls for 655 items and 30 patches). The same tests
--                               decide; only their order is fixed.
--   public.campaign_library     replaces the newest (20261203140000_supplement_review_fixes_db.sql). The word a masked
--                               item's face falls back on (its category's word, private.category_singular) is read once
--                               per category of the page, not once per item; private.face_name is written out in place
--                               with the same expression. Which rows are sent, and every name and field, are unchanged.
--   private.item_face_data      replaces the newest (20261202130000_sf_409_replaces_off_face.sql). The visible part of
--                               the item is worked out once per call (`materialized`), not once for each of the six
--                               places that read it. The value is the same.
-- No table, column, grant, read rule or stored row changes. Drops, renames or deletes no data. Adds no function.

-- builds on: private.patch_hides_target_field from 20261203160000_cursed_hidden_453.sql
create or replace function private.patch_hides_target_field(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with target as materialized (
    select patch -> 'match' ->> 'kind' as kind,
      private.patch_heads(patch) as heads,
      private.patch_paths(patch) as paths,
      private.patch_ids(patch) as ids,
      nullif(btrim(case when jsonb_typeof(patch -> 'match' -> 'category') = 'string' then patch -> 'match' ->> 'category' else '' end), '') as category
  ), alongside as (
    select patch_pack as pack_id
    union
    select other.pack_id
    from public.campaign_packs mine
    join public.campaign_packs other on other.campaign_id = mine.campaign_id
    where mine.pack_id = patch_pack
  )
  select exists (
    select 1
    from target
    join public.library_entries e on e.kind = target.kind
      and (cardinality(target.ids) = 0 or e.pack_entry_id = any (target.ids))
    join alongside on alongside.pack_id = e.pack_id
    -- Only an entry with a hidden part can keep a field hidden (private.visible_of moves gmOnly and every hidden
    -- section there), so the others are never merged. The category is still read on the whole entry: it may itself
    -- be one of the hidden fields.
    join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || s.data as whole) w
    -- The category is tested first, and the costly tests only for an entry that passes it (`case` fixes the order;
    -- the result is that of the two joined by `and`).
    where case when (target.category is null or w.whole ->> 'category' = target.category
        or exists (select 1 from jsonb_each(case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end) o
                   where jsonb_typeof(o.value) = 'object' and o.value ->> 'category' = target.category)) is not true then false
      else (target.heads && case
          when e.kind = 'rulesSet' then private.hidden_keys(e.kind, w.whole)
          else coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(w.whole -> 'gmOnly') = 'array' then w.whole -> 'gmOnly' else '[]'::jsonb end)), '{}')
        end
        -- G-70: a label hidden one by one, a path under it, or the whole block holding it.
        or exists (
          select 1
          from unnest(private.one_hidden_labels(w.whole)) l(label)
          cross join unnest(target.paths) p(path)
          where p.path = 'fields' or p.path = 'fields.' || l.label or starts_with(p.path, 'fields.' || l.label || '.')
        )) end
  )
  -- #375: an item's startsUnidentified is never a player's (⚑ B-3 = A), so a patch that changes it is the GM's, whatever
  -- it matches.
  or exists (select 1 from target where target.kind = 'item' and 'startsUnidentified' = any (target.heads))
  -- K22a: a patch on an unidentified item's untold truth, when it targets that item (by id, or by its category: either
  -- way private.is_masked alone says whether the item is hidden, #453).
  or exists (
    select 1
    from target
    join public.library_entries e on target.kind = 'item' and e.kind = 'item'
      and (e.pack_entry_id = any (target.ids) or (cardinality(target.ids) = 0 and target.category is not null))
    join alongside on alongside.pack_id = e.pack_id
    cross join lateral (
      select e.data || coalesce((select s.data from public.library_entry_secrets s where s.id = e.id), '{}'::jsonb) as whole
    ) w
    -- The category first, as above: private.patch_touches_face ran for every item of every pack, once per patch.
    -- (`case` fixes the order of all three tests; the result is that of the three joined by `and`.)
    where case
      when (target.category is null or w.whole ->> 'category' = target.category) is not true then false
      when private.patch_touches_face(patch, w.whole) is not true then false
      else exists (
        select 1 from public.campaign_packs cp
        where cp.pack_id = e.pack_id
          and private.is_masked(w.whole, private.unidentified_categories(cp.campaign_id))
          and not private.patch_told_in(cp.campaign_id, e.pack_id, e.pack_entry_id, patch, w.whole))
      end
  );
$$;

-- builds on: public.campaign_library from 20261203140000_supplement_review_fixes_db.sql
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

-- builds on: private.item_face_data from 20261202130000_sf_409_replaces_off_face.sql
create or replace function private.item_face_data(whole jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  -- Worked out once (`materialized`): written as a plain sub-select, the visible part was computed again for each
  -- of the places below that read it.
  with f as materialized (
    select private.visible_part(coalesce(whole, '{}'::jsonb))
      - array['name', 'bonus', 'cursed', 'properties', 'description', 'source', 'notes', 'appearsAs', 'noticed',
              'unitName', 'pluralName', 'replaces'] as d
  )
  select f.d
    || case when jsonb_typeof(f.d -> 'weapon') = 'object'
         then jsonb_build_object('weapon', (f.d -> 'weapon') - 'magicBonus' - 'bonusVs') else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'armour') = 'object'
         then jsonb_build_object('armour', (f.d -> 'armour') - 'magicBonus' - 'bonusVs') else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'fields') = 'object'
         then jsonb_build_object('fields', (f.d -> 'fields') - private.hidden_labels(whole)
           - array(select ff.label from private.fact_fields(whole) ff)) else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'charges') = 'object'
         then jsonb_build_object('charges', (f.d -> 'charges') - 'unit' - 'units') else '{}'::jsonb end
  from f;
$$;
