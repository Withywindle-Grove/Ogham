-- Keep pack gaps (spec docs/specs/keep-pack-gaps.md, "Who reads what"; hard rule 5): one fix forward of
-- 20261212130000_kpg_patch_old_id.sql (applied on TEST; never edited).
--
-- What it changes, plainly (local review 2 of PR 1062, Important 1).
--   A patch naming a secret entry by an OLD id (one its `replaces` lists) stayed readable by players in two cases:
--     (a) an entry with that id exactly, in ANY pack alongside (another campaign's pack included), cleared the secret
--         everywhere: the test "an entry still has this id" ran over the union of every campaign's packs, so a campaign
--         without that entry read the patch, its old id and what it changes;
--     (b) an old id two entries of one pack claim reached neither, so a patch naming it hid nothing, though either
--         claimant could be the secret one (the opposite of the rest rule in 20261212210000_kpg_rest_by_name.sql).
--   Now the old-id arm is tested pack by pack: an entry of a pack alongside whose `replaces` lists one of the patch's
--   ids is reached unless that same pack still holds an entry of the kind with that id exactly (and not removed). Any
--   number of claimants are reached. So a patch is the GM's when any secret entry of its kind in any pack alongside
--   has or claims one of its ids (save one its own pack answers with an exact holder), and is never judged "not hidden"
--   from a union of packs.
--     private.patch_hides_target_field  replaces the newest (20261212130000_kpg_patch_old_id.sql): only the `reached`
--                                       list's old-id arm changes. The current-id arm, the hidden-field tests, the
--                                       secret condition named by id, startsUnidentified and the unidentified items'
--                                       test are as there.
-- Replaces one function. No table, column, grant or read rule changes; drops, renames and deletes nothing; writes no
-- stored row.

-- builds on: private.patch_hides_target_field from 20261212130000_kpg_patch_old_id.sql
-- As there, plus: an old id is tested in each claimant's own pack, and two claimants of one old id are both reached.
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
  ), reached as (
    -- The entries the patch's ids reach: those with one of the ids, and every entry of a pack whose `replaces` lists
    -- one of the ids, unless that same pack still holds an entry of the kind with the id (local review 2 of PR 1062,
    -- Important 1: never a union of packs; two claimants are both reached). Tried only for a patch that names ids.
    select e.id
    from target
    join public.library_entries e on e.kind = target.kind and e.pack_entry_id = any (target.ids)
    join alongside on alongside.pack_id = e.pack_id
    union
    select e.id
    from target
    cross join unnest(target.ids) old(id)
    join alongside on true
    join public.library_entries e on e.pack_id = alongside.pack_id and e.kind = target.kind
      and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? old.id
    where cardinality(target.ids) > 0
      and not exists (
        select 1 from public.library_entries o
        where o.pack_id = e.pack_id and o.kind = target.kind and o.pack_entry_id = old.id and o.removed is not true)
  )
  select exists (
    select 1
    from target
    join public.library_entries e on e.kind = target.kind
      and (cardinality(target.ids) = 0 or e.id in (select r.id from reached r))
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
        )
        -- Review of PR 1062, Important 3: a patch naming a secret condition by id is the GM's, whatever it changes.
        or (e.kind = 'condition' and cardinality(target.ids) > 0
          and jsonb_typeof(w.whole -> 'gmOnly') = 'array' and jsonb_array_length(w.whole -> 'gmOnly') > 0)) end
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
