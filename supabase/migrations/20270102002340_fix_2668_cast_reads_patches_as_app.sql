-- A cast and a copied spell match a rule change (a patch) by its ids and its category as the app does (#2668).
--
-- The app (src/modules/library/patches.ts, readPatches and patchMatches) reads only the ids that are words, each trimmed;
-- with none of those, the patch is on every entry of its kind. It trims the patch's category and the entry's, and a
-- category of blanks is no category. These three still read a number as an id, and two of them compared the categories
-- as written, so a cast or a copy could be refused, or accepted, against what the app shows.
--   private.entry_forms     what a cast reads of an entry: ids and category.
--   private.entry_now       what a copy reads of an entry: ids and category.
--   private.cast_statuses   the refusal for a condition that a patch hides: ids alone. It still asks about no category:
--                           it refuses more, in the words for a condition that the spell doesn't give.
-- Each call of private.patch_open_in stands: a patch that players are not sent still changes no answer (hard rule 5).
-- builds on: private.entry_forms from 20261230000110_mgt_2182_closed_patches_and_tables.sql
-- builds on: private.entry_now from 20261230000110_mgt_2182_closed_patches_and_tables.sql
-- builds on: private.cast_statuses from 20270102001990_town_middle_repairs.sql
-- Same names, arguments, answers' shape and grants. Drops, renames and deletes nothing; writes no row.
-- Tests: src/testing/scenarios/patchReading.scenario.ts, on both databases.

-- 1. What a cast reads ------------------------------------------------------------------------------------------------

-- As there, but for the ids and the categories.
create or replace function private.entry_forms(campaign uuid, of_kind text, ref text, path text[]) returns table (plain boolean, value jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  whole jsonb := private.entry_of_ref(campaign, of_kind, ref);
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
        where jsonb_typeof(i.id) = 'string' and private.stock_trim(i.id #>> '{}') = ref))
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

-- As there, but for the ids and the categories.
create or replace function private.entry_now(campaign uuid, of_kind text, ref text, fields text[], base jsonb default null, out data jsonb, out sure boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  change record;
  steps text[];
  is_on boolean;
begin
  data := coalesce(base, private.entry_of_ref(campaign, of_kind, ref),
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
        where jsonb_typeof(i.id) = 'string' and private.stock_trim(i.id #>> '{}') = ref))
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

-- 3. The statuses of a cast -------------------------------------------------------------------------------------------

-- As there, but for the ids of a patch that hides the condition.
create or replace function private.cast_statuses(
  campaign uuid, caster uuid, spell text, keys text[], targets uuid[], condition text, ring_name text, length jsonb, cumulative boolean
) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  now_at bigint := private.clock_now(campaign);
  seconds bigint := (length ->> 'seconds')::bigint;
  length_unit text := length ->> 'unit';
  figures jsonb := nullif(length -> 'figures', 'null'::jsonb);
  rests boolean := coalesce((length ->> 'untilRest')::boolean, false);
  whole jsonb;
  kept_levels jsonb;
  adds boolean;
  hides boolean := false;
  ring uuid := case when ring_name is not null then gen_random_uuid() end;
  rings uuid[] := case when ring_name is not null then private.rings_of(caster) else '{}'::uuid[] end;
  my_group integer;
  who uuid;
  found public.character_statuses;
  new_id uuid;
begin
  if cardinality(targets) > 0 then
    -- The caster's party: approved, in play, and in the caster's group when the party is split. An animal is in no group
    -- of its own, so it goes with either. One who stays in a town is with those of the same town alone. One answer for everyone else, so that it tells nothing of them.
    select coalesce(max(m.group_number), 1) into my_group from public.party_group_members m where m.actor_id = caster;
    if exists (
      select 1 from unnest(targets) t(id)
      where t.id is distinct from caster and not exists (
        select 1 from public.actors a left join public.party_group_members m on m.actor_id = a.id
        where a.id = t.id and a.campaign_id = campaign and a.approval = 'approved' and a.status = 'active'
          and (a.kind = 'animal' or (a.kind in ('pc', 'hireling') and coalesce(m.group_number, 1) = my_group and private.together(campaign, caster, a.id)))
      )
    ) then
      raise exception 'Someone you chose isn''t in your party now. Choose again.';
    end if;
    whole := private.entry_of_ref(campaign, 'condition', condition, true);
    -- A condition the spell does not give, one the setting lacks, one for things and a secret one: refused in the same
    -- words, so that the answer never tells that a secret one is there.
    if whole is null or coalesce(trim(whole ->> 'name'), '') = '' or whole ->> 'appliesTo' = 'item'
      or not exists (
        select 1 from (
          select f.value from private.entry_forms(campaign, 'spell', spell, array['conditionId']) f
          union all select f.value from private.entry_forms(campaign, 'spell', spell, array['reversed', 'conditionId']) f
        ) c where private.stock_trim(private.for_class_keys(c.value, keys) #>> '{}') = condition)
      or private.secret_condition('condition', whole)
      or exists (
        select 1 from public.campaign_packs cp join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
        where cp.campaign_id = cast_statuses.campaign and p.data -> 'match' ->> 'kind' = 'condition'
          and (private.patch_names_no_id(p.data) or exists (
            select 1 from jsonb_array_elements(case when jsonb_typeof(p.data -> 'match' -> 'ids') = 'array' then p.data -> 'match' -> 'ids' else '[]'::jsonb end) i(id)
            cross join lateral (select private.stock_trim(i.id #>> '{}') as id) named
            where jsonb_typeof(i.id) = 'string' and (named.id = condition
              -- An old id of the condition (its `replaces`), where no entry has that id now (as patches.ts reads one).
              or (named.id = any (private.replaces_of(whole)) and private.entry_of_ref(cast_statuses.campaign, 'condition', named.id) is null))))
          and 'gmOnly' = any (private.patch_heads(p.data)))
    then
      raise exception 'That spell doesn''t put that status on anyone.';
    end if;
    -- A spell on the caster alone, in every form the pack gives it.
    if exists (select 1 from unnest(targets) t(id) where t.id is distinct from caster) and (
      select coalesce(bool_and(lower(private.stock_trim(case when jsonb_typeof(t.value) = 'object' then t.value ->> 'text' else t.value #>> '{}' end)) = 'self'), false)
      from (
        select private.for_class_keys(f.value, keys) as value from private.entry_forms(campaign, 'spell', spell, array['targets']) f
        union all select private.for_class_keys(f.value, keys) from private.entry_forms(campaign, 'spell', spell, array['reversed', 'targets']) f
      ) t
    ) then
      raise exception 'That spell is on the caster alone.';
    end if;
    -- The condition's own words, never the device's. Its levels as public.add_status keeps them.
    if jsonb_typeof(whole -> 'levels') = 'array' then
      select jsonb_agg(jsonb_build_object('id', coalesce(nullif(trim(l.value ->> 'id'), ''), trim(l.value ->> 'name')), 'name', left(trim(l.value ->> 'name'), 80)) order by l.ordinality)
        into kept_levels
      from jsonb_array_elements(whole -> 'levels') with ordinality l
      where coalesce(trim(l.value ->> 'name'), '') <> '' and l.ordinality <= 20;
    end if;
    -- renewOrAdd (spellEffect.ts): `cumulative`, else the condition's own stacking. src/testing/castAgainCases.ts holds
    -- the cases that test both.
    adds := coalesce(cumulative, whole -> 'stacks' = 'true'::jsonb or kept_levels is not null, false);
    -- A condition whose time left is kept from its wearer: the time goes in the GM's table, and no word of a rest.
    hides := coalesce(whole -> 'durationHidden' = 'true'::jsonb, false);
  end if;

  foreach who in array private.cast_people(caster, targets, ring is not null) loop
    for found in
      select s.* from public.character_statuses s
      where s.actor_id = who and s.concentration_id = any (rings) and s.ended_at is null and not s.undone
      order by s.id for update
    loop
      insert into private.cast_openings (status_id) values (found.id);
      update public.character_statuses s set ended_at = now_at, end_reason = 'removed', ended_for = ring where s.id = found.id;
      delete from private.cast_openings o where o.status_id = found.id;
    end loop;
    if who = caster and ring is not null then
      insert into private.cast_openings (status_id) values (ring);
      insert into public.character_statuses (
        id, campaign_id, actor_id, name, source, started_at, ends_at, total_seconds, unit, length_figures, until_rest, caster_id, concentration_id
      ) values (
        ring, campaign, caster, ring_name, 'typed', now_at, now_at + seconds, seconds, length_unit, figures, rests, caster, ring
      );
      delete from private.cast_openings o where o.status_id = ring;
    end if;
    continue when not (who = any (targets));

    select s.* into found from public.character_statuses s
    where s.actor_id = who and s.condition_id = condition and s.ended_at is null and not s.undone
    order by s.created_at, s.id limit 1 for update;
    if found.id is not null and adds then
      insert into private.cast_openings (status_id) values (found.id);
      if found.stacking and found.stacks < 99 then
        update public.character_statuses s set stacks = s.stacks + 1 where s.id = found.id;
      elsif found.levels is not null and coalesce(found.level, 0) < jsonb_array_length(found.levels) - 1 then
        update public.character_statuses s set level = coalesce(s.level, 0) + 1 where s.id = found.id;
      end if;
      delete from private.cast_openings o where o.status_id = found.id;
      continue;
    end if;
    new_id := gen_random_uuid();
    if found.id is not null then
      insert into private.cast_openings (status_id) values (found.id);
      if not found.secret and not (hides and seconds is not null) then
        update public.character_statuses s
        set started_at = now_at, ends_at = now_at + seconds, total_seconds = seconds, unit = length_unit, length_figures = figures,
          until_rest = rests and not hides, caster_id = caster, concentration_id = ring
        where s.id = found.id;
        delete from private.cast_openings o where o.status_id = found.id;
        continue;
      end if;
      -- A time that the GM keeps is not written over: a player's Undo could not put it back. The status ends, and the
      -- same one goes on anew.
      update public.character_statuses s set ended_at = now_at, end_reason = 'removed', ended_for = new_id where s.id = found.id;
      delete from private.cast_openings o where o.status_id = found.id;
    end if;
    insert into private.cast_openings (status_id) values (new_id);
    insert into public.character_statuses (
      id, campaign_id, actor_id, name, condition_id, icon, stacking, levels, level, source, note,
      started_at, ends_at, total_seconds, unit, secret, until_rest, caster_id, length_figures, concentration_id
    ) values (
      new_id, campaign, who, left(trim(whole ->> 'name'), 80), condition, left(nullif(trim(whole ->> 'icon'), ''), 40),
      coalesce(whole -> 'stacks' = 'true'::jsonb, false), kept_levels, case when kept_levels is not null then 0 end, 'condition',
      left(coalesce(nullif(trim(whole ->> 'notes'), ''), nullif(trim(whole ->> 'note'), '')), 2000), now_at,
      case when not hides then now_at + seconds end, case when not hides then seconds end,
      case when not hides then length_unit end, hides and seconds is not null, rests and not hides, caster,
      case when not hides then figures end, ring
    );
    delete from private.cast_openings o where o.status_id = new_id;
    if hides and seconds is not null then
      insert into public.status_secrets (id, campaign_id, ends_at, total_seconds, unit, length_figures)
      values (new_id, campaign, now_at + seconds, seconds, length_unit, figures);
    end if;
  end loop;
end;
$$;

revoke execute on function private.entry_forms(uuid, text, text, text[]) from public, anon, authenticated;
revoke execute on function private.entry_now(uuid, text, text, text[], jsonb) from public, anon, authenticated;
revoke execute on function private.cast_statuses(uuid, uuid, text, text[], uuid[], text, text, jsonb, boolean) from public, anon, authenticated;
