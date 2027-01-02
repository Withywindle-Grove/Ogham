-- A rule change (a patch) with nothing left to change is the GM's, and one on a category of items follows each item
-- (#1788, #1777, #461; hard rule 5).
--
-- What it changes, plainly.
--   #1788  Whether an entry that a patch names is still there is asked of one campaign's packs at a time. Until now the
--          packs of every campaign that shares the patch's pack counted together.
--   #1777  A patch that names no id, only a kind or a category, is the GM's too when no entry is left that it can match:
--          by the category of the whole entry, or one that the entry has under a choice.
--   #461   A patch on a category of items was the GM's for every item while one of them was unidentified. Now a player is
--          sent it with the ids of the items it may be read for: those the player reads, less those that are unidentified
--          and not wholly told. Every such patch is sent in this way, also where nothing is hidden, so that its form tells nothing.
--          With no such item it is not sent. A patch that changes only what an unidentified item shows is sent as written.
--
-- How.
--   Adds a form of private.patch_names_unknown_target that takes the campaigns to ask about. The first form asks about
--     every campaign that uses the pack, and the homebrew's own, for the log's lines.
--   Replaces private.patch_open_in (the form with the lists): asks about its own campaign.
--   Replaces private.patch_open_to_me: asks about each campaign of the reader that uses the pack, as private.item_readable
--     does. The table's read rule cannot tell which campaign is asked for; the app reads through private.library_read.
--   Adds a form of private.patch_hides_target_field with `with_faces`: false leaves the unidentified items out of the
--     question. The form with the lists calls it, so the rule is written once.
--   Adds private.patches_by_item, and replaces private.library_read, which asks it once.
-- A patch on a category where one item keeps the changed part hidden (`gmOnly`) stays the GM's whole, as before: to leave
-- that item out would tell a player that it hides something. The log's lines and the table's read rule do not split a patch.
-- Names, arguments and grants of what there was stand. No table, column or read rule changes; drops, renames and deletes nothing.
-- What it writes: the stored log lines that tell of a patch players may not read become the GM's (only who may read them
-- changes), and the seen stamp of each campaign with such a patch moves, so that its devices fetch their copy again.
--
-- builds on: private.patch_names_unknown_target(uuid, jsonb) from 20261222121000_fix_1584_log_follows_mask.sql
-- builds on: private.patch_open_to_me from 20261222121000_fix_1584_log_follows_mask.sql
-- builds on: private.patch_open_in(uuid, uuid, jsonb, jsonb) from 20261226021528_rules_read_lists_once.sql
-- builds on: private.patch_hides_target_field(uuid, jsonb, jsonb) from 20270102001240_fix_1267_patch_trim.sql
-- builds on: private.library_read from 20270102001380_batch1_2669_1636_unidentified_items.sql

-- 1. What a patch can still match ---------------------------------------------------------------------------------------

-- Every category an entry can have, trimmed as the app trims it: its own, and those its choices give it.
create function private.entry_categories(whole jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select private.stock_trim(c.category)
    from (
      select whole ->> 'category' as category
      union
      select o.value ->> 'category'
      from jsonb_each(case when jsonb_typeof(whole -> 'byOption') = 'object' then whole -> 'byOption' else '{}'::jsonb end) o
      where jsonb_typeof(o.value) = 'object'
    ) c
    where c.category is not null
  ), '{}');
$$;
revoke execute on function private.entry_categories(jsonb) from public, anon, authenticated;
grant execute on function private.entry_categories(jsonb) to service_role;

-- Whether a patch is on every entry of its kind: the app reads only the ids that are words, and it names none (#1267).
create function private.patch_names_no_id(patch jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select not exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(patch -> 'match' -> 'ids') = 'array' then patch -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
    where jsonb_typeof(i.id) = 'string' and private.stock_trim(i.id #>> '{}') <> '');
$$;
revoke execute on function private.patch_names_no_id(jsonb) from public, anon, authenticated;
grant execute on function private.patch_names_no_id(jsonb) to service_role;

-- As in 20261222121000_fix_1584_log_follows_mask.sql, for each of `campaigns` by itself: true when one of them holds
-- nothing that the patch names. With no campaign, the patch's own pack alone is asked. Plus: a patch that names no id, when
-- no entry has its kind and category.
create function private.patch_names_unknown_target(patch_pack uuid, patch jsonb, campaigns uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  with named as materialized (
    select private.patch_ids(patch) as ids, private.patch_names_no_id(patch) as whole_kind, patch -> 'match' ->> 'kind' as kind,
      nullif(private.stock_trim(case when jsonb_typeof(patch -> 'match' -> 'category') = 'string' then patch -> 'match' ->> 'category' else '' end), '') as category
  ), asked as (
    select c.id from unnest(campaigns) c(id)
    union
    select null::uuid where coalesce(cardinality(campaigns), 0) = 0
  ), alongside as materialized (
    select a.id as campaign, patch_pack as pack_id from asked a
    union
    select a.id, cp.pack_id from asked a join public.campaign_packs cp on cp.campaign_id = a.id
  )
  select exists (
    select 1 from asked q cross join named n cross join unnest(n.ids) i(id)
    -- An id an entry has now is found by the index; the old ids, read entry by entry, are asked only when none has it.
    -- (A case, so that the second question is never asked for the others: the library's read runs this for each patch.)
    where case
      when exists (
        select 1 from alongside a
        join public.library_entries c on c.pack_id = a.pack_id and c.kind = n.kind and c.pack_entry_id = i.id
        where a.campaign is not distinct from q.id
      ) then false
      else not exists (
        select 1 from alongside a
        join public.library_entries c on c.pack_id = a.pack_id and c.kind = n.kind
        left join public.library_entry_secrets s on s.id = c.id
        where a.campaign is not distinct from q.id
          and (c.data ? 'replaces' or s.data ? 'replaces')
          and i.id = any (private.replaces_of(c.data || coalesce(s.data, '{}'::jsonb)))
      )
    end
  ) or exists (
    select 1 from asked q cross join named n
    -- The category as it stands in the open part is asked first; the whole entries only when none has it.
    where n.whole_kind and case
      when exists (
        select 1 from alongside a
        join public.library_entries c on c.pack_id = a.pack_id and c.kind = n.kind
        where a.campaign is not distinct from q.id and (n.category is null or c.data ->> 'category' = n.category)
      ) then false
      else not exists (
        select 1 from alongside a
        join public.library_entries c on c.pack_id = a.pack_id and c.kind = n.kind
        left join public.library_entry_secrets s on s.id = c.id
        where a.campaign is not distinct from q.id
          and n.category = any (private.entry_categories(c.data || coalesce(s.data, '{}'::jsonb)))
      )
    end
  );
$$;
-- The database's own functions alone name the campaigns.
revoke execute on function private.patch_names_unknown_target(uuid, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function private.patch_names_unknown_target(uuid, jsonb, uuid[]) to service_role;

-- For the log, whose line is one for every campaign: gone in one campaign that uses the pack is gone.
create or replace function private.patch_names_unknown_target(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.patch_names_unknown_target(patch_pack, patch, array(
    select cp.campaign_id from public.campaign_packs cp where cp.pack_id = patch_pack
    union
    select p.campaign_id from public.packs p where p.id = patch_pack and p.campaign_id is not null
  ));
$$;

-- 2. Who reads a patch --------------------------------------------------------------------------------------------------

-- As in 20261226021528_rules_read_lists_once.sql, but that what is gone is asked of this campaign.
create or replace function private.patch_open_in(campaign uuid, patch_pack uuid, patch jsonb, marks jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when patch -> 'match' ->> 'kind' = 'item'
      and exists (select 1 from unnest(private.patch_ids(patch)) i(id) where not private.item_open_in(campaign, i.id))
    then false
    else not private.patch_hides_target_field(patch_pack, patch, marks)
      and not private.patch_names_unknown_target(patch_pack, patch, array[campaign])
  end;
$$;

-- As in 20261222121000_fix_1584_log_follows_mask.sql, but that what is gone is asked of each of the reader's campaigns.
create or replace function private.patch_open_to_me(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when patch -> 'match' ->> 'kind' = 'item'
      and exists (select 1 from unnest(private.patch_ids(patch)) i(id) where not private.item_readable(patch_pack, i.id))
    then false
    else not private.patch_hides_target_field(patch_pack, patch)
      and not private.patch_names_unknown_target(patch_pack, patch, array(
        select cp.campaign_id from public.campaign_packs cp where cp.pack_id = patch_pack and private.is_member(cp.campaign_id)))
  end;
$$;

-- As in 20270102001240_fix_1267_patch_trim.sql, but that the last question is asked only `with_faces`.
create function private.patch_hides_target_field(patch_pack uuid, patch jsonb, marks jsonb, with_faces boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  with target as materialized (
    select patch -> 'match' ->> 'kind' as kind,
      private.patch_heads(patch) as heads,
      private.patch_paths(patch) as paths,
      private.patch_ids(patch) as ids,
      -- The app reads only the ids that are words: with none of those, the patch is on every entry of the kind.
      not exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(patch -> 'match' -> 'ids') = 'array' then patch -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
        where jsonb_typeof(i.id) = 'string' and private.stock_trim(i.id #>> '{}') <> '') as whole_kind,
      nullif(private.stock_trim(case when jsonb_typeof(patch -> 'match' -> 'category') = 'string' then patch -> 'match' ->> 'category' else '' end), '') as category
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
      and (target.whole_kind or e.id in (select r.id from reached r))
    join alongside on alongside.pack_id = e.pack_id
    -- Only an entry with a hidden part can keep a field hidden (private.visible_of moves gmOnly and every hidden
    -- section there), so the others are never merged. The category is still read on the whole entry: it may itself
    -- be one of the hidden fields.
    join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || s.data as whole) w
    -- The category is tested first, and the costly tests only for an entry that passes it (`case` fixes the order;
    -- the result is that of the two joined by `and`). An entry's category is trimmed only when it holds the patch's.
    where case when (target.category is null or w.whole ->> 'category' = target.category
        or (strpos(w.whole ->> 'category', target.category) > 0 and private.stock_trim(w.whole ->> 'category') = target.category)
        or exists (select 1 from jsonb_each(case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end) o
                   where jsonb_typeof(o.value) = 'object' and strpos(o.value ->> 'category', target.category) > 0
                     and private.stock_trim(o.value ->> 'category') = target.category)) is not true then false
      else (exists (
          select 1
          from unnest(case
            when e.kind = 'rulesSet' then private.hidden_keys(e.kind, w.whole)
            else coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(w.whole -> 'gmOnly') = 'array' then w.whole -> 'gmOnly' else '[]'::jsonb end)), '{}')
          end) k(key)
          -- (A list may hold a null, which names no part.)
          where (k.key is not null and private.stock_trim(k.key) = any (target.heads))
            -- A part whose own name holds a dot or a bracket: read as private.patch_paths reads a patch's path.
            -- (`coalesce`: a null is no key of an object, whatever is worked out first.)
            or (k.key ~ '[.[]' and w.whole ? k.key and exists (
              select 1
              from unnest(private.patch_paths(jsonb_build_object('change', jsonb_build_object(coalesce(k.key, ''), true)))) hidden(path)
              cross join unnest(target.paths) p(path)
              where p.path = hidden.path or starts_with(p.path, hidden.path || '.'))))
        -- G-70: a label hidden one by one, a path under it, or the whole block holding it. The label's own path is written
        -- as private.patch_paths writes a patch's.
        or exists (
          select 1
          from unnest(private.one_hidden_labels(w.whole)) l(label)
          cross join lateral unnest(private.patch_paths(jsonb_build_object('change', jsonb_build_object('fields.' || l.label, true)))) hidden(path)
          cross join unnest(target.paths) p(path)
          where p.path = 'fields' or p.path = hidden.path or starts_with(p.path, hidden.path || '.')
        )
        -- Review of PR 1062, Important 3: a patch naming a secret condition by id is the GM's, whatever it changes.
        or (e.kind = 'condition' and cardinality(target.ids) > 0 and e.id in (select r.id from reached r)
          and jsonb_typeof(w.whole -> 'gmOnly') = 'array' and jsonb_array_length(w.whole -> 'gmOnly') > 0)) end
  )
  -- #375: an item's startsUnidentified is never a player's (⚑ B-3 = A), so a patch that changes it is the GM's, whatever
  -- it matches.
  or exists (select 1 from target where target.kind = 'item' and 'startsUnidentified' = any (target.heads))
  -- K22a: a patch on an unidentified item's untold truth, when it targets that item (by id, or by its category: either
  -- way private.is_masked alone says whether the item is hidden, #453). An old id reaches it too, as above.
  or (with_faces and exists (
    select 1
    from target
    join public.library_entries e on target.kind = 'item' and e.kind = 'item'
      and (e.id in (select r.id from reached r) or (target.whole_kind and target.category is not null))
    join alongside on alongside.pack_id = e.pack_id
    cross join lateral (
      select e.data || coalesce((select s.data from public.library_entry_secrets s where s.id = e.id), '{}'::jsonb) as whole
    ) w
    -- The category first, as above: private.patch_touches_face ran for every item of every pack, once per patch.
    -- (`case` fixes the order of all three tests; the result is that of the three joined by `and`.)
    where case
      when (target.category is null or w.whole ->> 'category' = target.category
        or (strpos(w.whole ->> 'category', target.category) > 0 and private.stock_trim(w.whole ->> 'category') = target.category)
        or exists (select 1 from jsonb_each(case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end) o
                   where jsonb_typeof(o.value) = 'object' and strpos(o.value ->> 'category', target.category) > 0
                     and private.stock_trim(o.value ->> 'category') = target.category)) is not true then false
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
  ));
$$;
revoke execute on function private.patch_hides_target_field(uuid, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function private.patch_hides_target_field(uuid, jsonb, jsonb, boolean) to service_role;

create or replace function private.patch_hides_target_field(patch_pack uuid, patch jsonb, marks jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.patch_hides_target_field(patch_pack, patch, marks, true);
$$;

-- 3. A patch on a category, item by item ---------------------------------------------------------------------------------

-- The campaign's patches on a category of items that change more than an unidentified item shows. `data`: the patch with
-- the ids of the items a player may read it for; null where there is none, or where it is the GM's for another reason.
-- `open_items`: the items the campaign's players read. `unidentified`: the categories that start unidentified there.
create function private.patches_by_item(campaign uuid, packs uuid[], open_items text[], unidentified text[])
returns table (id uuid, data jsonb)
language sql stable security definer set search_path = '' as $$
  with asked as materialized (
    select p.id, p.pack_id, p.data, private.stock_trim(p.data -> 'match' ->> 'category') as category
    from public.campaign_packs cp
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
    where cp.campaign_id = patches_by_item.campaign and (packs is null or cp.pack_id = any (packs))
      and p.data -> 'match' ->> 'kind' = 'item' and jsonb_typeof(p.data -> 'match' -> 'category') = 'string'
      and private.stock_trim(p.data -> 'match' ->> 'category') <> ''
      and private.patch_names_no_id(p.data)
      -- Told by the patch alone, never by an item, so that it says nothing of one.
      and (private.patch_touches_face(p.data, '{}'::jsonb) or 'fields' = any (private.patch_heads(p.data)))
      and private.player_facing_entry('patch', p.data)
  ), items as materialized (
    -- Every item of the campaign's packs, its hidden part too (read only when a patch asks).
    -- `shown`: the categories in the part that players are sent. One that its pack hides is never told by an id.
    select e.pack_id, e.pack_entry_id, w.whole, private.entry_categories(w.whole) as categories, private.entry_categories(e.data) as shown,
      e.pack_entry_id = any (open_items) as readable, private.is_masked(w.whole, unidentified) as masked,
      -- Nothing but its magic is hidden on a line of it, as for the parts that come last (#2047, private.patch_told_in).
      private.is_masked(w.whole, unidentified) and exists (
        select 1 from public.inventory_lines l
        where l.campaign_id = patches_by_item.campaign and l.source_pack_id = e.pack_id and l.source_entry_id = e.pack_entry_id
          and cardinality(array_remove(private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, private.line_true_category(l), w.whole), 'magic')) = 0
      ) as told
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole offset 0) w
    where cp.campaign_id = patches_by_item.campaign and exists (select 1 from asked)
  ), found as materialized (
    select a.id, i.pack_entry_id
    from asked a
    join items i on a.category = any (i.categories)
    where i.readable
    group by a.id, i.pack_entry_id
    having bool_or(a.category = any (i.shown))
    -- Every pack's copy of the item: one that is unidentified and not told keeps it out, also where the patch changes
    -- nothing that it hides. To let that one in would tell which unidentified items hide such a part.
      and not bool_or(case
        when not i.masked then false
        when not i.told then true
        else not private.patch_told_in(patches_by_item.campaign, i.pack_id, i.pack_entry_id, a.data, i.whole)
      end)
  ), ids as (
    select f.id, jsonb_agg(f.pack_entry_id order by f.pack_entry_id) as list from found f group by f.id
  )
  select a.id, case
      when g.list is null then null
      when private.patch_hides_target_field(a.pack_id, a.data, '{}'::jsonb, false) then null
      else jsonb_set(a.data, '{match,ids}', g.list)
    end
  from asked a
  left join ids g on g.id = a.id;
$$;
revoke execute on function private.patches_by_item(uuid, uuid[], text[], text[]) from public, anon, authenticated;
grant execute on function private.patches_by_item(uuid, uuid[], text[], text[]) to service_role;

-- As in 20270102001380_batch1_2669_1636_unidentified_items.sql, with the patches on a category read item by item (`by_item`).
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
  ), by_item as materialized (
    -- For a player: the rule changes on a category of items, each read item by item (#461).
    select s.id, s.data
    from private.patches_by_item(campaign, packs, (select array_agg(o.item) from open_items o), (select m.categories from masking m)) s
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), rows_read as materialized (
    select e.id, e.pack_id, e.kind, e.pack_entry_id, e.name, case when e.kind = 'patch' then coalesce((select b.data from by_item b where b.id = e.id), e.data) else e.data end as data, e.removed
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
            when 'patch' then case when e.id in (select b.id from by_item b) then (select b.data from by_item b where b.id = e.id) is not null
              else private.patch_open_in(campaign, e.pack_id, e.data, (select k.lists from marks k)) end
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
  ), linked as materialized (
    -- The entries with a link mark, through the index library_entries_with_links. Only for a player, as `masking`.
    select e.id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (packs is null or cp.pack_id = any (packs))
      and e.data::text ~ '\[\[[A-Za-z]+:'
      and exists (select 1 from masking)
  ), open_links as materialized (
    -- What the rows' marks name that a player may open: asked once for the whole read.
    select private.links_open_to_players(campaign,
      (select array_agg(distinct t.target) from rows_read r cross join lateral unnest(private.link_targets(r.data::text)) t(target)
       where r.id in (select k.id from linked k)),
      (select array_agg(o.item) from open_items o)) as targets
    where exists (select 1 from linked)
  ), faces as materialized (
    -- The unidentified items among the rows, for a player: the whole entry its face is made of, put together once for
    -- each item (`offset 0` keeps the planner from writing it out again at each use).
    select w.id, w.whole,
      -- The category the face shows: its magic word taken off while the item is magic, as private.item_face_data does.
      case when private.is_magic(w.whole, w.category) then private.face_category(w.category, private.item_face_data(w.whole)) else w.category end as name_category
    from masking m
    cross join lateral (
      select r.id, r.data ->> 'category' as category, r.data || coalesce(s.data, '{}'::jsonb) as whole
      from rows_read r
      left join public.library_entry_secrets s on s.id = r.id
      where r.kind = 'item'
      offset 0
    ) w
    where private.is_masked(w.whole, m.categories)
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    -- Each category read and its face (fix 3: a hidden magic item is named by its face's word; #2669: that can be `weapon`).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (
      select distinct x.category
      from rows_read r
      cross join lateral (values (r.data ->> 'category'), (private.face_category(r.data ->> 'category')), ('weapon')) x(category)
      where r.kind = 'item'
    ) c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else the word of the category its face shows (the face's
    -- of a magic item, fix 3). A player reads a name as plain words (#2103).
    case when f.id is not null then left(private.player_link_text(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from f.name_category)), '{}'), 200)
         when strpos(r.name, '[[') > 0 and exists (select 1 from masking) then private.player_link_text(r.name, '{}')
         else r.name end,
    case when f.id is not null then private.player_link_marks(private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed')), '{}')
         when r.id in (select k.id from linked k) then private.player_marked_data(r.data, (select l.targets from open_links l))
         else r.data end,
    r.removed
  from rows_read r
  left join faces f on f.id = r.id
  order by r.id;
$$;

-- 4. The log lines stored before this ------------------------------------------------------------------------------------

-- The two statements of 20270102001240_fix_1267_patch_trim.sql, unchanged: they ask the questions of section 1 and 2.
-- The lines about a homebrew patch, as 20261222121000_fix_1584_log_follows_mask.sql made them the GM's: the same question.
-- realtime-ok: no device listens for a changed log line (watchLog in src/core/events.ts hears new lines only), and only the
-- lines of homebrew patches players may not read change, once each.
with patches as (
  select e.campaign_id, e.target_id from public.events e where e.target_table = 'library_entries'
  group by 1, 2
  having bool_or(coalesce(e.after ->> 'kind', e.before ->> 'kind') = 'patch')
    or exists (select 1 from public.library_entries x where x.id = e.target_id and x.kind = 'patch')
), once_secret as materialized (
  select distinct e.campaign_id, coalesce(x.pack_entry_id, e.after ->> 'pack_entry_id', e.before ->> 'pack_entry_id') as entry_id
  from public.events e left join public.library_entries x on x.id = e.target_id
  where e.target_table = 'library_entries' and e.audience = 'gm'
    and coalesce(x.kind, e.after ->> 'kind', e.before ->> 'kind') = 'condition'
), versions as (
  select p.campaign_id, p.target_id, v.data
  from patches p
  join public.events e on e.campaign_id = p.campaign_id and e.target_id = p.target_id and e.target_table = 'library_entries'
  cross join lateral (values (e.before -> 'data'), (e.after -> 'data')) v(data)
  where jsonb_typeof(v.data) = 'object'
  union
  select p.campaign_id, p.target_id, private.entry_whole(x.id) from patches p join public.library_entries x on x.id = p.target_id
), closed as materialized (
  select distinct v.campaign_id, v.target_id
  from versions v left join public.packs home on home.campaign_id = v.campaign_id
  where not private.player_facing_entry('patch', v.data)
    or not private.patch_open_to_all(home.id, v.data)
    or private.patch_names_unknown_target(home.id, v.data)
    or (v.data -> 'match' ->> 'kind' = 'condition' and exists (
      select 1 from once_secret s where s.campaign_id = v.campaign_id and s.entry_id = any (private.patch_ids(v.data))))
)
update public.events e set audience = 'gm'
from closed c
where e.target_table = 'library_entries' and e.audience <> 'gm' and e.campaign_id = c.campaign_id and e.target_id = c.target_id;

-- A pack Update's players' line that names such a patch (its name holds what it reaches): the same question as there too,
-- with the category and the ids read as above for the packs no campaign uses any more.
-- realtime-ok: as above, and only the Update lines that name such a patch change, at most one per Update and campaign.
with named as (
  select e.id, e.campaign_id, e.after, cp.pack_id
  from public.events e join public.campaign_packs cp on cp.id = e.target_id
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
  union
  select e.id, e.campaign_id, e.after, p.id
  from public.events e join public.packs p on p.name = e.after ->> 'pack_name' and p.owner_user_id = e.actor_user_id
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
), entries as materialized (
  -- Only what a line names: the questions below are costly.
  select x.pack_id, x.kind, x.name, private.entry_whole(x.id) as whole
  from public.library_entries x
  where x.kind in ('condition', 'patch') and exists (
    select 1 from named n
    where n.pack_id = x.pack_id and (n.after -> 'added' ? x.name or n.after -> 'changed' ? x.name or n.after -> 'removed' ? x.name))
), unlinked as materialized (
  -- The masked items of the packs no campaign uses any more.
  select distinct n.pack_id, i.pack_entry_id, w.whole
  from (select distinct pack_id, campaign_id from named) n
  join public.library_entries i on i.pack_id = n.pack_id and i.kind = 'item'
  cross join lateral (select private.entry_whole(i.id) as whole) w
  where not exists (select 1 from public.campaign_packs cp where cp.pack_id = n.pack_id)
    and private.is_masked(w.whole, private.unidentified_categories(n.campaign_id))
), secret as materialized (
  select x.pack_id, x.name from entries x
  where case
    when not private.player_facing_entry(x.kind, x.whole) then true
    when x.kind = 'patch' then not private.patch_open_to_all(x.pack_id, x.whole)
      or private.patch_names_unknown_target(x.pack_id, x.whole)
      or (x.whole -> 'match' ->> 'kind' = 'item' and exists (
        select 1 from unlinked u
        where u.pack_id = x.pack_id
          -- By an id or an old id, or by the category, each read as private.patch_hides_target_field reads it.
          and (u.pack_entry_id = any (private.patch_ids(x.whole)) or private.replaces_of(u.whole) && private.patch_ids(x.whole)
            or (not exists (
                select 1 from jsonb_array_elements(case when jsonb_typeof(x.whole -> 'match' -> 'ids') = 'array' then x.whole -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
                where jsonb_typeof(i.id) = 'string' and private.stock_trim(i.id #>> '{}') <> '')
              and private.stock_trim(x.whole -> 'match' ->> 'category') <> ''
              and (private.stock_trim(u.whole ->> 'category') = private.stock_trim(x.whole -> 'match' ->> 'category')
                or exists (select 1 from jsonb_each(case when jsonb_typeof(u.whole -> 'byOption') = 'object' then u.whole -> 'byOption' else '{}'::jsonb end) o
                  where jsonb_typeof(o.value) = 'object' and private.stock_trim(o.value ->> 'category') = private.stock_trim(x.whole -> 'match' ->> 'category')))))
          and private.patch_touches_face(x.whole, u.whole)))
    else false
  end
)
update public.events e set audience = 'gm'
where e.id in (
  select n.id
  from named n
  join secret s on s.pack_id = n.pack_id
    and (n.after -> 'added' ? s.name or n.after -> 'changed' ? s.name or n.after -> 'removed' ? s.name)
);

-- 5. The copies the devices hold -----------------------------------------------------------------------------------------

-- realtime-ok: one small row for each campaign that uses a pack with a patch, once; its devices must fetch the patches again.
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from public.campaign_packs cp
  where exists (select 1 from public.library_entries p where p.pack_id = cp.pack_id and p.kind = 'patch')
));
