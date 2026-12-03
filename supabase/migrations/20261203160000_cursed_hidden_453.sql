-- A cursed item patched through its plain category follows the item's own hidden state (#453; #375 flag 2, ruled at
-- sitting C of adventure-format, 2026-12-03: docs/specs/adventure-format.md; hard rule 5).
--
-- What it changes, plainly.
--   private.patch_hides_target_field replaces the newest (20261202150000_af_375_starts_unidentified.sql): a patch that
--                               targets items through a category, and changes a fact of one that starts unidentified and
--                               is not yet told, is the GM's, whatever made that item start unidentified (its category,
--                               its own `startsUnidentified`, or a curse). Before, a cursed item in a category not marked
--                               unidentified was passed over, so players read the patch. One condition is taken out;
--                               the rest of the function is as it was.
-- No other function, table, column, grant, read rule or stored row changes. Drops, renames or deletes no data.

-- builds on: private.patch_hides_target_field from 20261202150000_af_375_starts_unidentified.sql

-- As in 20261202150000_af_375_starts_unidentified.sql, less the condition on a category-matched item (its category marked
-- unidentified, or its own `startsUnidentified: true`): private.is_masked alone decides whether an item is hidden.
create or replace function private.patch_hides_target_field(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with target as (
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
    where (target.category is null or w.whole ->> 'category' = target.category
        or exists (select 1 from jsonb_each(case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end) o
                   where jsonb_typeof(o.value) = 'object' and o.value ->> 'category' = target.category))
      and (target.heads && case
          when e.kind = 'rulesSet' then private.hidden_keys(e.kind, w.whole)
          else coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(w.whole -> 'gmOnly') = 'array' then w.whole -> 'gmOnly' else '[]'::jsonb end)), '{}')
        end
        -- G-70: a label hidden one by one, a path under it, or the whole block holding it.
        or exists (
          select 1
          from unnest(private.one_hidden_labels(w.whole)) l(label)
          cross join unnest(target.paths) p(path)
          where p.path = 'fields' or p.path = 'fields.' || l.label or starts_with(p.path, 'fields.' || l.label || '.')
        ))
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
    where private.patch_touches_face(patch, w.whole)
      and (target.category is null or w.whole ->> 'category' = target.category)
      and exists (
        select 1 from public.campaign_packs cp
        where cp.pack_id = e.pack_id
          and private.is_masked(w.whole, private.unidentified_categories(cp.campaign_id))
          and not private.patch_told_in(cp.campaign_id, e.pack_id, e.pack_entry_id, patch, w.whole))
  );
$$;
