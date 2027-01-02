-- A cast and a copied spell follow a rule change (a patch) that names an entry's old id, as the app does (#2877).
--
-- When a pack renames an entry, the entry lists its old id in `replaces`. The app (src/modules/library/patches.ts,
-- readPatches and idNow) puts a patch that names the old id on the entry that claims it now. These two compared the
-- patch's ids with the new id alone, so a cast was refused, or a scroll used up, against what the app shows.
--   private.entry_forms     what a cast reads of an entry.
--   private.entry_now       what a copy reads of an entry.
-- Whose an old id is now: private.claimant_of (an id that an entry still has is that entry's; one that two claim is
-- nobody's). It is asked only for an id that the entry itself lists, so an entry with no old id costs nothing more.
-- Each call of private.patch_open_in stands: a patch that players are not sent still changes no answer (hard rule 5).
-- builds on: private.entry_forms from 20270102002340_fix_2668_cast_reads_patches_as_app.sql
-- builds on: private.entry_now from 20270102002340_fix_2668_cast_reads_patches_as_app.sql
-- Same names, arguments, answers' shape and grants. Drops, renames and deletes nothing; writes no row.
-- Tests: src/testing/scenarios/patchReading.scenario.ts, on both databases.

-- 1. What a cast reads ------------------------------------------------------------------------------------------------

-- As there, but for the old ids.
create or replace function private.entry_forms(campaign uuid, of_kind text, ref text, path text[]) returns table (plain boolean, value jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  whole jsonb := private.entry_of_ref(campaign, of_kind, ref);
  -- As players may read them: a rename that the pack keeps for the GM opens nothing.
  old_ids text[] := private.old_ids_of(whole);
  change record;
  steps text[];
  shared integer;
  set_to jsonb;
begin
  if whole is null then
    return;
  end if;
  return query select f.plain, f.value from private.forms_at(whole, path, true) f;
  for change in
    select c.key, c.value as to_value, p.pack_id, p.data as patch
    from public.campaign_packs cp
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
    cross join lateral jsonb_each(case when jsonb_typeof(p.data -> 'change') = 'object' then p.data -> 'change' else '{}'::jsonb end) c
    where cp.campaign_id = entry_forms.campaign and p.data -> 'match' ->> 'kind' = of_kind
      and (private.patch_names_no_id(p.data) or exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p.data -> 'match' -> 'ids') = 'array' then p.data -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
        cross join lateral (select private.stock_trim(i.id #>> '{}') as id) named
        where jsonb_typeof(i.id) = 'string' and (named.id = ref
          or (named.id = any (old_ids) and private.claimant_of(entry_forms.campaign, of_kind, named.id, null) = ref))))
      and (jsonb_typeof(p.data -> 'match' -> 'category') is distinct from 'string' or private.stock_trim(p.data -> 'match' ->> 'category') in ('',
        case when jsonb_typeof(whole -> 'category') = 'string' then private.stock_trim(whole ->> 'category') else '' end))
      and private.player_facing_entry('patch', p.data)
  loop
    if jsonb_typeof(change.to_value) = 'object' and change.to_value ?| array['delta', 'times', 'append', 'remove'] then
      continue;
    end if;
    steps := string_to_array(change.key, '.');
    shared := least(cardinality(steps), cardinality(path));
    if steps[1:shared] is distinct from path[1:shared] then
      continue;
    end if;
    -- Asked last, as it is costly: only for a patch on this entry that sets what is read.
    if not private.patch_open_in(campaign, change.pack_id, change.patch) then
      continue;
    end if;
    -- A path that goes deeper than asked ("conditionId.reed-mage"): its value under the steps that are left.
    set_to := change.to_value;
    for i in reverse cardinality(steps)..shared + 1 loop
      set_to := jsonb_build_object(steps[i], set_to);
    end loop;
    return query select f.plain, f.value from private.forms_at(set_to, path[shared + 1:], false) f;
  end loop;
end;
$$;

-- 2. What a copy reads ------------------------------------------------------------------------------------------------

-- As there, but for the old ids.
create or replace function private.entry_now(campaign uuid, of_kind text, ref text, fields text[], base jsonb default null, out data jsonb, out sure boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  own jsonb := private.entry_of_ref(campaign, of_kind, ref);
  -- As players may read them: a rename that the pack keeps for the GM opens nothing. Of the pack's entry, never of `base`.
  old_ids text[] := private.old_ids_of(own);
  change record;
  steps text[];
  is_on boolean;
begin
  data := coalesce(base, own,
    (select e.data from private.entries_named(campaign, of_kind, ref) e order by e.pack_id::text limit 1));
  sure := data is not null;
  if data is null then
    return;
  end if;
  for change in
    select o.key, (select jsonb_object_agg(f.key, f.value) from jsonb_each(case when jsonb_typeof(o.value) = 'object' then o.value else '{}'::jsonb end) f where f.key = any (fields)) as over
    from jsonb_each(case when jsonb_typeof(data -> 'byOption') = 'object' then data -> 'byOption' else '{}'::jsonb end) o
  loop
    if change.over is null then
      continue;
    end if;
    is_on := private.choice_key_on(campaign, change.key);
    if is_on then
      data := private.jsonb_deep_merge(data, change.over);
    elsif is_on is null then
      sure := false;
    end if;
  end loop;
  for change in
    select c.key, c.value as to_value, p.data ->> 'byOption' as spec, p.pack_id, p.data as patch
    from public.campaign_packs cp
    join public.packs k on k.id = cp.pack_id
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
    cross join lateral jsonb_each(case when jsonb_typeof(p.data -> 'change') = 'object' then p.data -> 'change' else '{}'::jsonb end) c
    where cp.campaign_id = entry_now.campaign and p.data -> 'match' ->> 'kind' = of_kind
      and (private.patch_names_no_id(p.data) or exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(p.data -> 'match' -> 'ids') = 'array' then p.data -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
        cross join lateral (select private.stock_trim(i.id #>> '{}') as id) named
        where jsonb_typeof(i.id) = 'string' and (named.id = ref
          or (named.id = any (old_ids) and private.claimant_of(entry_now.campaign, of_kind, named.id, null) = ref))))
      and (jsonb_typeof(p.data -> 'match' -> 'category') is distinct from 'string' or private.stock_trim(p.data -> 'match' ->> 'category') in ('',
        case when jsonb_typeof(entry_now.data -> 'category') = 'string' then private.stock_trim(entry_now.data ->> 'category') else '' end))
      and private.player_facing_entry('patch', p.data)
      and private.stock_trim(split_part(split_part(c.key, '.', 1), '[', 1)) = any (fields)
    -- The lowest pack in the stack first: the top one has the last word.
    order by (k.kind = 'homebrew'), cp.priority, cp.pack_id::text desc, p.pack_entry_id
  loop
    is_on := private.choice_key_on(campaign, change.spec);
    if not is_on then
      continue;
    end if;
    -- Asked last, as it is costly: only for a patch on this entry and these fields that may be on.
    if not private.patch_open_in(campaign, change.pack_id, change.patch) then
      continue;
    end if;
    steps := string_to_array(private.stock_trim(change.key), '.');
    if is_on is null or change.key like '%[%' or (jsonb_typeof(change.to_value) = 'object' and change.to_value ?| array['delta', 'times', 'append', 'remove']) then
      sure := false;
    elsif change.to_value = 'null'::jsonb then
      data := data #- steps;
    else
      for i in 1..cardinality(steps) - 1 loop
        if jsonb_typeof(data #> steps[1:i]) is null or data #> steps[1:i] = 'null'::jsonb then
          data := jsonb_set(data, steps[1:i], '{}'::jsonb, true);
        end if;
      end loop;
      if cardinality(steps) > 1 and jsonb_typeof(data #> steps[1:cardinality(steps) - 1]) <> 'object' then
        sure := false;
      else
        data := jsonb_set(data, steps, change.to_value, true);
      end if;
    end if;
  end loop;
end;
$$;

revoke execute on function private.entry_forms(uuid, text, text, text[]) from public, anon, authenticated;
revoke execute on function private.entry_now(uuid, text, text, text[], jsonb) from public, anon, authenticated;
