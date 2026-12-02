-- Adventure format B4 (#375; spec docs/specs/adventure-format.md, "An item that starts unidentified by itself"; ruling
-- lb-23, A-F4; ⚑ B-3 ruled A at sitting B, 2026-12-01; hard rule 5): an item's own `startsUnidentified: true | false`
-- decides over its category, and a player never reads it.
--
-- What it changes, plainly.
--   private.is_masked           replaces the newest (20261122100000_k22_unidentified_face.sql): whether an item starts
--                               unidentified reads the item's own `startsUnidentified` first (a JSON true or false;
--                               anything else is as if it were not there), then its category, and a cursed item (`cursed:
--                               true`, or a negative magic bonus) starts unidentified either way. Its signature is
--                               unchanged, so every caller follows: private.starts_unidentified (a line made from the
--                               entry), public.campaign_library (a player's read of the entry), private.entry_masked_for_me
--                               (a player's plain read) and the patch check below.
--   private.hidden_keys         replaces the newest (20261111130000_dec_1a_patrons.sql): an item's `startsUnidentified`
--                               always goes to its hidden part, as a patron's `cult` does, whether or not the pack lists
--                               it in `gmOnly` (⚑ B-3 = A).
--   private.visible_part        replaces the newest (20261130200000_g70_one_hidden_field.sql): leaves
--                               `startsUnidentified` out too, so an unidentified item's face (made from the whole entry)
--                               never carries it to a player's line or library read.
--   private.patch_hides_target_field replaces the newest (20261130200000_g70_one_hidden_field.sql): a patch that targets
--                               items through a category is the GM's for an item that starts unidentified by the item's
--                               own value (true in a plain category: the GM's; false in an unidentified category: read
--                               as a plain item's patch); a cursed item in a category marked unidentified stays the GM's.
--                               And a patch that changes an item's `startsUnidentified` is the GM's (its value would say
--                               it).
-- No table, column, grant, read rule or stored row changes. No pack holds the field yet, so no entry is split again
-- and no seen stamp is bumped. Drops, renames or deletes no data.

-- builds on: private.is_masked from 20261122100000_k22_unidentified_face.sql
-- builds on: private.hidden_keys from 20261111130000_dec_1a_patrons.sql
-- builds on: private.visible_part from 20261130200000_g70_one_hidden_field.sql
-- builds on: private.patch_hides_target_field from 20261130200000_g70_one_hidden_field.sql

-- 1. Whether an item starts unidentified ------------------------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus: the item's own `startsUnidentified` (a JSON boolean) decides
-- over its category; a curse decides over both. Mirrored by startsUnidentified in src/modules/characters/play.ts.
create or replace function private.is_masked(whole jsonb, unidentified text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce((whole -> 'cursed') = 'true'::jsonb, false)
    or coalesce(jsonb_typeof(whole #> '{weapon,magicBonus}') = 'number' and (whole #>> '{weapon,magicBonus}')::numeric < 0, false)
    or coalesce(jsonb_typeof(whole #> '{armour,magicBonus}') = 'number' and (whole #>> '{armour,magicBonus}')::numeric < 0, false)
    or coalesce(case
         when jsonb_typeof(whole -> 'startsUnidentified') = 'boolean' then (whole -> 'startsUnidentified') = 'true'::jsonb
         else coalesce(whole ->> 'category', '') = any (coalesce(unidentified, '{}'))
       end, false);
$$;

-- 2. It is always the GM's ----------------------------------------------------------------------------------------------

-- As in 20261111130000_dec_1a_patrons.sql, plus an item's startsUnidentified.
create or replace function private.hidden_keys(kind text, data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array(
    select distinct k from (
      select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end) as k
      union all
      select e.key from jsonb_each(case when kind = 'rulesSet' then data else '{}'::jsonb end) e
      where e.key in ('monsters', 'magicItems', 'procedures', 'gmReference')
        or (jsonb_typeof(e.value) = 'object' and (e.value -> 'gmOnly') = 'true'::jsonb)
      union all
      select e.key from jsonb_each(case when kind = 'patron' and jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) e
      where e.key in ('cult', 'statBlockId')
      union all
      select e.key from jsonb_each(case when kind = 'item' and jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) e
      where e.key = 'startsUnidentified'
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

-- As in 20261130200000_g70_one_hidden_field.sql, plus: `startsUnidentified` is left out. A face is made from the whole
-- entry (its hidden part laid over), where the field is not listed in gmOnly.
create or replace function private.visible_part(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(data -> 'gmOnly') = 'array'
      then (data - array(select jsonb_array_elements_text(data -> 'gmOnly')) - 'gmOnly' - 'startsUnidentified')
        || case when cardinality(private.one_hidden_labels(data)) > 0
             then jsonb_build_object('fields', (data -> 'fields') - private.one_hidden_labels(data)) else '{}'::jsonb end
    when jsonb_typeof(data) = 'object' then data - 'startsUnidentified'
    else data
  end;
$$;

-- 3. Who reads a patch ------------------------------------------------------------------------------------------------

-- As in 20261130200000_g70_one_hidden_field.sql, plus: a patch through a category follows each item's own
-- `startsUnidentified` (private.is_masked), and a patch that changes an item's `startsUnidentified` is the GM's.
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
  -- K22a: a patch on an unidentified item's untold truth, when it targets that item (by id, or by a category: then an
  -- item that starts unidentified by its own value, or a masked item of a category marked unidentified, #375).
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
          and (cardinality(target.ids) > 0
            or target.category = any (private.unidentified_categories(cp.campaign_id))
            or (w.whole -> 'startsUnidentified') = 'true'::jsonb)
          and not private.patch_told_in(cp.campaign_id, e.pack_id, e.pack_entry_id, patch, w.whole))
  );
$$;
