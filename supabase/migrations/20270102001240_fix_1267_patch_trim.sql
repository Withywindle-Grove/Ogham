-- Who reads a rule change (a patch) is worked out from its words as the app reads them (#1267; hard rule 5).
--
-- The database asks of each patch whether it changes a part that an entry keeps from players. It read the patch's words
-- a little differently from the app (src/modules/library/patches.ts, patchPath.ts), so some patches that the app applies
-- to such a part were taken for patches that touch none.
--
-- What it changes, plainly.
--   Replaces private.patch_heads: a path is trimmed of every blank JavaScript's .trim() takes (private.stock_trim), not
--     of spaces alone; and a step that names a member of a list (`strings[id=low]`) counts as the list too.
--   Replaces private.patch_paths: trimmed in the same way, and with each path that names a member of a list, the path of
--     the list itself.
--   Replaces private.patch_hides_target_field (the form with the lists): the patch's category, the entry's category and
--     the names of the hidden parts are trimmed in the same way; and a patch whose ids hold no words is judged against
--     the whole kind, as the app applies it. A category that an item has under a choice counts for an unidentified item too.
--   Replaces private.patch_touches_face: the same reading of a path, for the parts an unidentified item keeps back.
-- Each answer is the one of before, or "hidden" where it was not. (The names of the hidden parts are read in the same way,
-- so that a part whose own name holds a blank or a bracket stays matched.) One exception: a category of blanks alone is no
-- category, as in the app.
-- Same arguments, so the grants stand. No table, column or read rule changes; drops, renames and deletes nothing.
-- What it writes: the stored log lines that tell of a patch players may not read become the GM's (only who may read them
-- changes; the GM reads every one), and the seen stamp of the campaigns that hold a patch this closes moves, so that their
-- devices drop their copy of it.
--
-- builds on: private.patch_heads from 20261111110000_fix_hidden_data_cache_and_patches.sql
-- builds on: private.patch_paths from 20261130200000_g70_one_hidden_field.sql
-- builds on: private.patch_hides_target_field(uuid, jsonb, jsonb) from 20261226021528_rules_read_lists_once.sql
-- builds on: private.patch_touches_face from 20261226020620_fix_2047_face_parts.sql

-- The patches players may read before this, but for the items they name. Read again at the end.
create temporary table fix_1267_open as
  select p.id, p.pack_id
  from public.library_entries p
  where p.kind = 'patch' and private.player_facing_entry('patch', p.data) and not private.patch_hides_target_field(p.pack_id, p.data);

-- 1. The words of a patch ------------------------------------------------------------------------------------------------

-- The first key of each path a patch changes ("armour.ac" -> "armour"), trimmed as the app trims it. A step that names a
-- member of a list gives the list's name too ("strings[id=low].name" -> "strings"): the app changes that list.
create or replace function private.patch_heads(data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select distinct h.head
    from jsonb_object_keys(case when jsonb_typeof(data -> 'change') = 'object' then data -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (select split_part(private.stock_trim(p.path), '.', 1) as step) s
    cross join lateral (values (private.stock_trim(s.step)), (private.stock_trim(split_part(s.step, '[', 1)))) h(head)
  ), '{}');
$$;

-- The paths a patch changes, each step trimmed ("fields . Where" -> "fields.Where"), as the app reads them; and each once
-- more without its brackets ("fields.Parts[id=low].name" -> "fields.Parts.name"): the app changes that list.
create or replace function private.patch_paths(data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select distinct array_to_string(array(
      select private.stock_trim(s.step) from unnest(string_to_array(w.path, '.')) with ordinality s(step, n) order by s.n
    ), '.')
    from jsonb_object_keys(case when jsonb_typeof(data -> 'change') = 'object' then data -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (values (p.path), (regexp_replace(p.path, '\[[^\]]*\]', '', 'g'))) w(path)
  ), '{}');
$$;

-- As in 20261226020620_fix_2047_face_parts.sql, plus: each path as private.patch_paths reads it too.
create or replace function private.patch_touches_face(patch jsonb, whole jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_object_keys(case when jsonb_typeof(patch -> 'change') = 'object' then patch -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (
      select f.path, private.stock_trim(split_part(f.path, '.', 1)) as head
      from (select private.stock_trim(p.path) as path
        union select unnest(private.patch_paths(jsonb_build_object('change', jsonb_build_object(p.path, true))))) f
    ) k
    where k.head = 'charges' or k.head <> all (private.face_keys())
      or k.path in ('weapon', 'armour', 'fields')
      or k.path ~ '^(weapon|armour)\.(magicBonus|bonusVs)(\.|$)'
      or (k.head = 'fields' and (
        substr(k.path, 8) = any (private.hidden_labels(whole))
        or exists (select 1 from private.fact_fields(whole) ff where k.path = 'fields.' || ff.label or k.path like 'fields.' || ff.label || '.%')))
  );
$$;

-- 2. Whether a patch changes a hidden part -------------------------------------------------------------------------------

-- As in 20261226021528_rules_read_lists_once.sql, but for the trims and `whole_kind`.
create or replace function private.patch_hides_target_field(patch_pack uuid, patch jsonb, marks jsonb) returns boolean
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
  or exists (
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
  );
$$;

-- 3. The log lines stored before this ------------------------------------------------------------------------------------------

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

-- 4. The copies the devices hold -------------------------------------------------------------------------------------------

-- realtime-ok: one small row for each campaign that holds a patch this closes (none or a handful), once; its devices must
-- drop their copy of the patch.
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from fix_1267_open o
  join public.library_entries p on p.id = o.id
  join public.campaign_packs cp on cp.pack_id = o.pack_id
  where not private.player_facing_entry('patch', p.data) or private.patch_hides_target_field(p.pack_id, p.data)
));

drop table fix_1267_open;
