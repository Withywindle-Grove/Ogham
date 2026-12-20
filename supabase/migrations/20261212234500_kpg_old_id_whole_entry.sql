-- Keep pack gaps (spec docs/specs/keep-pack-gaps.md, "Who reads what"; hard rule 5): one fix forward of
-- 20261212220000_kpg_patch_old_id_per_pack.sql and 20261212050000_kpg_review_secret_fixes.sql (never edited).
--
-- What it changes, plainly (local review 3 of PR 1062, Important 1).
--   An entry's `replaces` (the old ids it once had) was read from its readable part alone, and each old id compared as
--   written. So:
--     (A) an entry whose gmOnly list names `replaces` has that list kept apart (private.visible_of moves it to
--         library_entry_secrets): a patch naming it by an old id reached nothing, and players read the patch;
--     (B) the app trims each old id (src/modules/library/replaces.ts), but the database needed the exact string: an
--         old id written " bog-cold" was missed, and players read a patch naming "bog-cold".
--   Now `replaces` is read from the whole entry (its readable part with its hidden part laid over) and each old id is
--   trimmed, as the app reads it. One new helper, used by both functions below:
--     private.replaces_of               new: an entry's old ids, from its whole data, each trimmed (blanks and
--                                       anything not a string dropped).
--     private.patch_hides_target_field  replaces the newest (20261212220000_kpg_patch_old_id_per_pack.sql): only the
--                                       `reached` list's old-id arm changes (the whole entry's `replaces`, trimmed).
--     private.condition_whole_in        replaces the newest (20261212050000_kpg_review_secret_fixes.sql): its two reads
--                                       of `replaces` (the claim and the count of claimants) read the whole entry,
--                                       trimmed. A miss there refused a status from the conditions, or put a rest's
--                                       status on by its name; now it finds the secret condition.
-- Adds one function and replaces two. No table, column, grant or read rule changes; drops, renames and deletes nothing;
-- writes no stored row.

-- An entry's old ids, as the app reads them (src/modules/library/replaces.ts): each string in `replaces`, trimmed;
-- blanks and anything else dropped. `whole` is the entry's whole data (readable part || hidden part).
create function private.replaces_of(whole jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select btrim(r.value #>> '{}')
    from jsonb_array_elements(case when jsonb_typeof(whole -> 'replaces') = 'array' then whole -> 'replaces' else '[]'::jsonb end) r(value)
    where jsonb_typeof(r.value) = 'string' and btrim(r.value #>> '{}') <> ''
  ), '{}');
$$;
revoke execute on function private.replaces_of(jsonb) from public, anon;
grant execute on function private.replaces_of(jsonb) to authenticated, service_role;

-- builds on: private.patch_hides_target_field from 20261212220000_kpg_patch_old_id_per_pack.sql
-- As there, plus: an entry's `replaces` is read from the whole entry (its hidden part laid over), each old id trimmed.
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
    -- `replaces` is read from the whole entry, each old id trimmed (local review 3 of PR 1062, Important 1).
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
    left join public.library_entry_secrets hidden on hidden.id = e.id
    where cardinality(target.ids) > 0
      and old.id = any (private.replaces_of(e.data || coalesce(hidden.data, '{}'::jsonb)))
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

-- builds on: private.condition_whole_in from 20261212050000_kpg_review_secret_fixes.sql
-- As there, plus: `replaces` is read from the whole entry (its hidden part laid over), each old id trimmed, both for the
-- claim and for the count of claimants.
create or replace function private.condition_whole_in(campaign uuid, condition text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select e.data || coalesce(x.data, '{}'::jsonb)
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  left join public.campaign_pack_secrets s on s.id = cp.id
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'condition'
  left join public.library_entry_secrets x on x.id = e.id
  where cp.campaign_id = campaign and private.is_gm(campaign)
    and (e.pack_entry_id = condition or (
      condition = any (private.replaces_of(e.data || coalesce(x.data, '{}'::jsonb)))
      and not exists (
        select 1 from public.library_entries o where o.pack_id = e.pack_id and o.kind = 'condition' and o.pack_entry_id = condition)
      and (
        select count(distinct c.pack_entry_id)
        from public.library_entries c
        left join public.library_entry_secrets cx on cx.id = c.id
        where c.pack_id = e.pack_id and c.kind = 'condition'
          and condition = any (private.replaces_of(c.data || coalesce(cx.data, '{}'::jsonb)))) = 1))
  order by (e.pack_entry_id = condition) desc, coalesce(s.overrides ? ('condition:' || e.pack_entry_id), false) desc,
    e.removed, (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text
  limit 1;
$$;
