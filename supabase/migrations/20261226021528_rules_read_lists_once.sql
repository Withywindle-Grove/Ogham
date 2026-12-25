-- The rules a player reads, as fast as before (#1748, #1999; hard rule 5 is unchanged).
--
-- A player's rules read asks of each rule change (a patch) whether it tells something of an item that is still hidden.
-- That question worked out, again for each one, which categories start unidentified in every campaign that holds the pack.
--
-- What it changes, plainly.
--   Adds a second form of private.patch_hides_target_field and of private.patch_open_in, which take those lists from the
--     one who asks. A campaign with no list there is asked as before, so a missing list never opens anything.
--   Replaces their first forms: private.patch_hides_target_field now calls the second form with no lists, and
--     private.patch_open_in likewise, so each rule is written once. Every other caller keeps the first forms.
--   Replaces private.library_read: it works each campaign's list out once and hands them on.
-- What anyone may read does not change, in any case. No table, column, row or read rule changes.
--
-- builds on: private.patch_hides_target_field from 20261212234500_kpg_old_id_whole_entry.sql
-- builds on: private.patch_open_in from 20261222121000_fix_1584_log_follows_mask.sql
-- builds on: private.library_read from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql

-- `marks`: a campaign's id, and the list of the categories that start unidentified there. As in
-- 20261212234500_kpg_old_id_whole_entry.sql, with those lists read from `marks` where it has them.
create function private.patch_hides_target_field(patch_pack uuid, patch jsonb, marks jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with target as materialized (
    select patch -> 'match' ->> 'kind' as kind,
      private.patch_heads(patch) as heads,
      private.patch_paths(patch) as paths,
      private.patch_ids(patch) as ids,
      nullif(btrim(case when jsonb_typeof(patch -> 'match' -> 'category') = 'string' then patch -> 'match' ->> 'category' else '' end), '') as category -- btrim-ok: copied unchanged from 20261212234500_kpg_old_id_whole_entry.sql; how it trims is ticket #1267.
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
          -- A campaign with no list in `marks` is asked, never taken to hide nothing.
          and private.is_masked(w.whole, case when jsonb_typeof(marks -> cp.campaign_id::text) = 'array'
            then array(select jsonb_array_elements_text(marks -> cp.campaign_id::text))
            else private.unidentified_categories(cp.campaign_id) end)
          and not private.patch_told_in(cp.campaign_id, e.pack_id, e.pack_entry_id, patch, w.whole))
      end
  );
$$;
-- The database's own functions alone may hand it lists.
revoke execute on function private.patch_hides_target_field(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function private.patch_hides_target_field(uuid, jsonb, jsonb) to service_role;

create or replace function private.patch_hides_target_field(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.patch_hides_target_field(patch_pack, patch, '{}'::jsonb);
$$;

-- As in 20261222121000_fix_1584_log_follows_mask.sql, with `marks` handed on.
create function private.patch_open_in(campaign uuid, patch_pack uuid, patch jsonb, marks jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when patch -> 'match' ->> 'kind' = 'item'
      and exists (select 1 from unnest(private.patch_ids(patch)) i(id) where not private.item_open_in(campaign, i.id))
    then false
    else not private.patch_hides_target_field(patch_pack, patch, marks)
      and not private.patch_names_unknown_target(patch_pack, patch)
  end;
$$;
revoke execute on function private.patch_open_in(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function private.patch_open_in(uuid, uuid, jsonb, jsonb) to service_role;

create or replace function private.patch_open_in(campaign uuid, patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.patch_open_in(campaign, patch_pack, patch, '{}'::jsonb);
$$;

-- As in 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, with the lists worked out once (`marks`).
create or replace function private.library_read(campaign uuid, packs uuid[], after_id uuid, page_size integer)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with by_entry as materialized (
    -- The kinds whose answer reads the entry's data, so they are asked about entry by entry (keep pack gaps KG-2: a
    -- condition's gmOnly list). A kind whose answer comes to read its data joins this list.
    select b.kind from (values ('patch'), ('condition')) b(kind)
  ), open_items as materialized (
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
    -- The kinds a player may read, asked once per kind: for every kind but those of `by_entry`,
    -- private.player_facing_entry's answer depends on the kind alone.
    select k.kind from kinds k
    where k.kind not in (select b.kind from by_entry b) and private.player_facing_entry(k.kind, null)
  ), masking as materialized (
    select private.unidentified_categories(campaign) as categories
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), marks as materialized (
    -- For a player: the categories that start unidentified, once for each campaign that holds one of the packs read (this
    -- one first), for the rule changes below. No more lists than there are rule changes on items to ask with; a campaign
    -- left out is asked there.
    select jsonb_object_agg(h.campaign_id, to_jsonb(case when h.campaign_id = campaign then (select m.categories from masking m)
      else private.unidentified_categories(h.campaign_id) end)) as lists
    from (
      select held.campaign_id
      from (
        select distinct cp.campaign_id
        from public.campaign_packs mine
        join public.campaign_packs cp on cp.pack_id = mine.pack_id
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
      ) held
      where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
      order by held.campaign_id <> campaign, held.campaign_id
      limit (
        select count(*)
        from public.campaign_packs mine
        join public.library_entries p on p.pack_id = mine.pack_id and p.kind = 'patch'
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
          and p.data -> 'match' ->> 'kind' = 'item'
      )
    ) h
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
        or (case when e.kind in (select b.kind from by_entry b) then private.player_facing_entry(e.kind, e.data)
              else e.kind in (select f.kind from facing f) end
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data, (select k.lists from marks k))
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
        -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
        or (e.kind = 'gmReferencePanel' and private.panel_open_to_players(e.data))
      )
    order by e.id
    -- null: every row (the rules read); public.campaign_library holds its own page to 1 to 1,000.
    limit page_size
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    -- Each category read and its face (fix 3: a hidden magic item is named by its face's word).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (
      select distinct x.category
      from rows_read r
      cross join lateral (values (r.data ->> 'category'), (private.face_category(r.data ->> 'category'))) x(category)
      where r.kind = 'item'
    ) c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else the word of the category its face shows (the face's
    -- of a magic item, fix 3).
    case when f.masked then left(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from f.name_category)), 200)
         else r.name end,
    case when f.masked then private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed'))
         else r.data end,
    r.removed
  from rows_read r
  left join lateral (
    select w.whole, k.masked,
      -- The category the face shows: its magic word taken off while the item is magic, as private.item_face_data does.
      case when k.masked and private.is_magic(w.whole, r.data ->> 'category') then private.face_category(r.data ->> 'category')
           else r.data ->> 'category' end as name_category
    from masking m
    cross join lateral (
      select r.data || coalesce((select s.data from public.library_entry_secrets s where s.id = r.id), '{}'::jsonb) as whole
    ) w
    cross join lateral (select private.is_masked(w.whole, m.categories) as masked) k
    where r.kind = 'item'
  ) f on true
  order by r.id;
$$;
revoke execute on function private.library_read(uuid, uuid[], uuid, integer) from public, anon;
grant execute on function private.library_read(uuid, uuid[], uuid, integer) to authenticated, service_role;
