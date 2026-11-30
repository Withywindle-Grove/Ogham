-- G-70: one hidden field of an item (spec docs/specs/supplement-format.md, "G-70", F12; ruled 2026-11-02, A; l5b-7;
-- hard rule 5). `gmOnly: ["fields.<label>"]` keeps that one custom field from players while the rest of `fields`
-- reaches them: a catalogue shows, where a thing lies stays hidden. Until now only top-level keys were split, so the
-- dotted form hid nothing on a plain item (only a masked item's face kept labelled fields back, K22).
--
-- How it is kept. Every reader of an entry lays its hidden part over its readable part with a shallow merge
-- (`data || secret`, in SQL and in the app's withHiddenFields), so the hidden part holds the whole `fields` block and
-- the readable part holds `fields` without the hidden labels: the GM's merge gives every field back, a player's
-- copy never has the hidden ones. Only labels the entry's `fields` holds count; when `fields` is hidden whole, the
-- dotted form adds nothing. Any kind is split this way, as top-level gmOnly keys are; packs use it on items.
--
--   private.one_hidden_labels   new: the labels an entry hides one by one.
--   private.patch_paths         new: the paths a patch changes, each step trimmed (as the app reads them).
--   private.visible_part        replaces the newest (20261022200000_m3_cleanup.sql): also leaves the hidden labels
--                               out of `fields`. It makes a line's copy of its item, a one-off's data, a face and the
--                               shop's price words.
--   private.visible_of          replaces the newest (20261030160000_m5_weather_tags.sql): the same, for the split
--                               and for import_pack's "what changed" line for players.
--   private.split_hidden_fields replaces the newest (20261023160000_m4_rules_sets_readable.sql): the hidden part
--                               also holds the whole `fields` block when a label is hidden one by one.
--   private.patch_hides_target_field replaces the newest (20261122100000_k22_unidentified_face.sql): a patch that
--                               changes a hidden label, or the whole `fields` block of an entry hiding one, is the
--                               GM's (its value would tell players the hidden field), as a patch on a gmOnly key is.
--                               A patch on another field of that entry reads as before.
--
-- Data: entries imported before this migration with a dotted label still hold that field in their readable part
-- (their gmOnly list is already in the hidden part, so a plain re-save would not split them again). They are split
-- here, quietly (no log line: the split is no change anyone made): the hidden part gains the whole `fields` block,
-- the readable part loses the hidden labels, and the seen stamp of every campaign using such a pack is bumped so
-- devices read them again. Nothing is removed: what leaves the readable part is kept, whole, in the hidden part.
-- Drops, renames and deletes no data.

-- builds on: private.patch_hides_target_field from 20261122100000_k22_unidentified_face.sql

-- 1. Which labels are hidden one by one -------------------------------------------------------------------------------

create function private.one_hidden_labels(data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select distinct substr(g.v, 8)
    from jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end) g(v)
    where g.v like 'fields.%' and length(g.v) > 7
      and jsonb_typeof(data -> 'fields') = 'object'
      and (data -> 'fields') ? substr(g.v, 8)
      and not ((data -> 'gmOnly') ? 'fields')
    order by 1
  ), '{}');
$$;
revoke execute on function private.one_hidden_labels(jsonb) from public, anon;
grant execute on function private.one_hidden_labels(jsonb) to authenticated, service_role;

-- The paths a patch changes, each step trimmed ("fields . Where" -> "fields.Where"), as the app reads them.
create function private.patch_paths(data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select distinct array_to_string(array(
      select btrim(s.step) from unnest(string_to_array(btrim(p.path), '.')) with ordinality s(step, n) order by s.n
    ), '.')
    from jsonb_object_keys(case when jsonb_typeof(data -> 'change') = 'object' then data -> 'change' else '{}'::jsonb end) p(path)
  ), '{}');
$$;
revoke execute on function private.patch_paths(jsonb) from public, anon;
grant execute on function private.patch_paths(jsonb) to authenticated, service_role;

-- 2. What a player may see of an entry --------------------------------------------------------------------------------

-- As in 20261022200000_m3_cleanup.sql, plus: the labels hidden one by one leave `fields`.
create or replace function private.visible_part(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(data -> 'gmOnly') = 'array'
      then (data - array(select jsonb_array_elements_text(data -> 'gmOnly')) - 'gmOnly')
        || case when cardinality(private.one_hidden_labels(data)) > 0
             then jsonb_build_object('fields', (data -> 'fields') - private.one_hidden_labels(data)) else '{}'::jsonb end
    else data
  end;
$$;

-- As in 20261030160000_m5_weather_tags.sql, plus: the labels hidden one by one leave `fields`.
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
         when kind = 'rulesSet' and 'specialSeasons' = any (private.hidden_keys(kind, data))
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

-- 3. The split --------------------------------------------------------------------------------------------------------

-- As in 20261023160000_m4_rules_sets_readable.sql, plus: the hidden part holds the whole `fields` block when a label
-- is hidden one by one (private.visible_of leaves that label out of the readable part).
create or replace function private.split_hidden_fields() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hidden jsonb;
  keys text[] := private.hidden_keys(new.kind, new.data);
begin
  -- An import's insert that meets an existing entry becomes an update (on conflict): that update splits it.
  if tg_op = 'INSERT' and exists (
    select 1 from public.library_entries x
    where x.pack_id = new.pack_id and x.kind = new.kind and x.pack_entry_id = new.pack_entry_id
  ) then
    return new;
  end if;
  if cardinality(keys) > 0 or jsonb_typeof(new.data -> 'gmOnly') = 'array' then
    select (case when new.data ? 'gmOnly' then jsonb_build_object('gmOnly', new.data -> 'gmOnly') else '{}'::jsonb end)
        || coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into hidden
      from jsonb_each(new.data) e
      where e.key = any (keys);
    if cardinality(private.one_hidden_labels(new.data)) > 0 and not ('fields' = any (keys)) then
      hidden := hidden || jsonb_build_object('fields', new.data -> 'fields');
    end if;
    new.data := private.visible_of(new.kind, new.data);
    insert into public.library_entry_secrets as s (id, pack_id, data) values (new.id, new.pack_id, hidden)
      on conflict (id) do update set data = excluded.data where s.data is distinct from excluded.data;
  elsif tg_op = 'UPDATE' and new.data is distinct from old.data
    and nullif(current_setting('grimoire.reverting', true), '') is null then
    delete from public.library_entry_secrets s where s.id = new.id;
  end if;
  return new;
end;
$$;

-- 4. Who reads a patch ------------------------------------------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus: a patch is the GM's when a path it changes is a label an entry
-- it may match hides one by one (or under it), or that entry's whole `fields` block.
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
  -- K22a: a patch on an unidentified item's untold truth, when it targets that item (by id, or by an unidentified
  -- category).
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
          and case
            when cardinality(target.ids) > 0 then private.is_masked(w.whole, private.unidentified_categories(cp.campaign_id))
            else target.category = any (private.unidentified_categories(cp.campaign_id))
          end
          and not private.patch_told_in(cp.campaign_id, e.pack_id, e.pack_entry_id, patch, w.whole))
  );
$$;

-- 5. Entries imported before this migration ----------------------------------------------------------------------------
-- Split quietly: the hidden part gains the whole `fields` block, the readable part loses the hidden labels. Worked out
-- on the whole entry (its hidden part laid over); nothing is removed.

create temporary table g70_split as
  select e.id, e.pack_id, w.whole, private.one_hidden_labels(w.whole) as labels
  from public.library_entries e
  join public.library_entry_secrets s on s.id = e.id
  cross join lateral (select e.data || s.data as whole) w
  where cardinality(private.one_hidden_labels(w.whole)) > 0
    and not ('fields' = any (private.hidden_keys(e.kind, w.whole)))
    and (e.data -> 'fields') ?| private.one_hidden_labels(w.whole);

alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;
alter table public.library_entry_secrets disable trigger log_change;

update public.library_entry_secrets s
  set data = s.data || jsonb_build_object('fields', g.whole -> 'fields')
  from g70_split g
  where s.id = g.id;

update public.library_entries e
  set data = e.data || jsonb_build_object('fields', (g.whole -> 'fields') - g.labels)
  from g70_split g
  where e.id = g.id;

set constraints all immediate;

alter table public.library_entry_secrets enable trigger log_change;
alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

-- Devices that stored such an entry read it again (and the patches it now keeps from players).
select private.bump_seen_revs(array(
  select distinct cp.campaign_id from public.campaign_packs cp where cp.pack_id in (select g.pack_id from g70_split g)
));

drop table g70_split;
