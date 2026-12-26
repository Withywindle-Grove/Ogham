-- Fix A of the Magic tab's review (PR 2182; docs/specs/magic-tab.md, MGT2 and MGT3; hard rule 5): what a cast or a copy
-- accepts tells a player nothing of a patch or a table that players are not sent.
--   private.entry_forms   a patch counts only where private.library_read sends it to the campaign's players: it asks
--   private.entry_now     private.patch_open_in too, last, for a patch that would change the answer.
--   private.copy_rules    the advanced rule's table is read only where players are sent it. A closed one, a missing one
--                         and one whose own options may change it are one answer: no roll and no limit are known here, so
--                         neither Copied nor Failed is refused for them. A patch on a table is always the GM's: it no
--                         longer changes the answer.
-- One rule for every reader, the GM too, as before. private.cast_statuses still asks about every patch that hides a
-- condition, on purpose: it refuses such a condition in the words for one that the spell doesn't give.
-- builds on: private.entry_forms from 20261228000020_mgt3_1002_cast_statuses.sql
-- builds on: private.entry_now from 20261228000030_mgt2_2140_copy_spell.sql
-- builds on: private.copy_rules from 20261228000030_mgt2_2140_copy_spell.sql
-- Same names, arguments, answers' shape and grants. Drops, renames and deletes nothing; writes no row.
-- Tests: supabase/tests/mgt3-1002-cast-statuses.test.ts, supabase/tests/mgt2-2140-copy-spell.test.ts,
-- supabase/tests/hidden-canary.test.ts (secrets 69 to 71).

-- 1. What a cast reads ---------------------------------------------------------------------------------------------------

-- The same for an entry in play, with what each attached patch sets on it. A patch that players can't read is left out:
-- it must not be told by what a cast accepts. A patch that adds, multiplies, or changes a list sets no value to read.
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
      and (cardinality(private.patch_ids(p.data)) = 0 or ref = any (private.patch_ids(p.data)))
      and (p.data -> 'match' ->> 'category' is null or p.data -> 'match' ->> 'category' = whole ->> 'category')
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

-- 2. What a copy reads ---------------------------------------------------------------------------------------------------

-- An entry's fields as the campaign's options and the patches that players can read make them; `sure` as before.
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
      and (cardinality(private.patch_ids(p.data)) = 0 or ref = any (private.patch_ids(p.data)))
      and (coalesce(p.data -> 'match' ->> 'category', '') = '' or p.data -> 'match' ->> 'category' = entry_now.data ->> 'category')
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

-- What the campaign says of a copy, for one character. Null in `rolls` and `book_rule`: not sure.
create or replace function private.copy_rules(hero public.actors, out on_failure text, out at_once boolean, out uses_up boolean,
  out book_rule text, out rolls boolean, out cap integer, out slots jsonb, out list_levels jsonb, out list_keys text[])
language plpgsql stable security definer set search_path = '' as $$
declare
  held record;
  now_says record;
  klass jsonb;
  class_ref text;
  class_sure boolean := false;
  class_level integer;
  list_id text;
  option record;
  choice_id text;
  choice jsonb;
  table_data jsonb;
  score integer;
  chance_words text;
  cap_words text;
begin
  -- The class: one that casts from a book is the one that copies.
  for held in
    select c.value ->> 'classRef' as ref, c.n
    from jsonb_array_elements(case when jsonb_typeof(hero.classes) = 'array' then hero.classes else '[]'::jsonb end) with ordinality c(value, n)
    where c.value ->> 'classRef' is not null order by c.n
  loop
    select * into now_says from private.entry_now(hero.campaign_id, 'class', held.ref, array['spellcasting', 'progression']);
    if jsonb_typeof(now_says.data -> 'spellcasting') = 'object' and (klass is null or now_says.data #>> '{spellcasting,type}' = 'book') then
      klass := now_says.data;
      class_sure := now_says.sure;
      class_ref := held.ref;
      class_level := private.class_level_of(hero, held.n::integer - 1);
      exit when klass #>> '{spellcasting,type}' = 'book';
    end if;
  end loop;
  on_failure := case when klass #>> '{spellcasting,scrollCopy,onFailure}' in ('never', 'nextLevel') then klass #>> '{spellcasting,scrollCopy,onFailure}' else 'again' end;
  at_once := klass #>> '{spellcasting,scrollCopy,when}' is distinct from 'downtime';
  uses_up := klass #> '{spellcasting,scrollCopy,consumesScroll}' is distinct from 'false'::jsonb;

  -- Its list: the one picked at creation where the class offers several (cl-4).
  list_id := case jsonb_typeof(klass #> '{spellcasting,listId}')
    when 'string' then private.stock_trim(klass #>> '{spellcasting,listId}')
    when 'array' then case
      when jsonb_array_length(klass #> '{spellcasting,listId}') = 1 then private.stock_trim(klass #>> '{spellcasting,listId,0}')
      when klass #> '{spellcasting,listId}' ? (hero.creation ->> 'spellList') then hero.creation ->> 'spellList' end
  end;
  list_keys := array_remove(array[list_id, class_ref], null);
  if list_id is not null then
    select n.data -> 'levels' into list_levels from private.entry_now(hero.campaign_id, 'spellList', list_id, array['levels']) n;
  end if;

  -- Its spells a day at its level; null when a formula of the pack may give them.
  if class_sure and not exists (
    select 1 from public.campaign_packs cp
    join public.library_entries h on h.pack_id = cp.pack_id and h.kind = 'hook'
    where cp.campaign_id = hero.campaign_id and h.data ->> 'from' is distinct from 'classProgression'
      and (h.data -> 'target' = '"spellSlots"'::jsonb or h.data -> 'target' @> '["spellSlots"]'::jsonb)
  ) then
    select r.value -> 'spellSlots' into slots
    from jsonb_array_elements(case when jsonb_typeof(klass -> 'progression') = 'array' then klass -> 'progression' else '[]'::jsonb end) r
    where jsonb_typeof(r.value -> 'level') = 'number' and r.value -> 'level' <= to_jsonb(class_level)
    order by r.value -> 'level' desc limit 1;
    slots := case when jsonb_typeof(slots) = 'array' then slots else '[]'::jsonb end;
  end if;

  -- The rule for spell books: the pack the GM picked for the topic, else the one on top; its option's choice in play.
  book_rule := 'none';
  rolls := false;
  select o.pack_entry_id as id, o.data, o.pack_id, ch.choices ->> o.pack_entry_id as chosen into option
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  join public.campaigns c on c.id = cp.campaign_id
  join public.library_entries o on o.pack_id = cp.pack_id and o.kind = 'option' and private.stock_trim(o.data ->> 'ruleKey') = 'spell-books'
    and private.stock_trim(coalesce(o.data ->> 'extends', '')) = ''
  left join private.campaign_choices(hero.campaign_id) ch on ch.pack_id = o.pack_id
  where cp.campaign_id = hero.campaign_id
  order by coalesce(cp.pack_id::text = c.settings #>> '{ruleGroups,spell-books}', false) desc, (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text, o.id
  limit 1;
  if option.id is null then
    return;
  end if;
  if option.data ?| array['requires', 'part'] then
    book_rule := null;
    rolls := null;
    return;
  end if;
  choice_id := case
    when option.data -> 'choices' @> jsonb_build_array(jsonb_build_object('id', option.chosen)) or exists (
      select 1 from public.campaign_packs cp join public.library_entries x on x.pack_id = cp.pack_id and x.kind = 'option'
      where cp.campaign_id = hero.campaign_id and private.stock_trim(x.data ->> 'extends') = any (option.id || private.replaces_of(option.data))
        and x.data -> 'choices' @> jsonb_build_array(jsonb_build_object('id', option.chosen))
    ) then option.chosen
    else coalesce(option.data ->> 'default', option.data #>> '{choices,0,id}')
  end;
  book_rule := case
    when 'advanced' = any (regexp_split_to_array(lower(choice_id), '[-_\s]+')) then 'advanced'
    when 'standard' = any (regexp_split_to_array(lower(choice_id), '[-_\s]+')) then 'standard'
    else 'none'
  end;
  if book_rule <> 'advanced' then
    return;
  end if;
  select c.value into choice
  from jsonb_array_elements(case when jsonb_typeof(option.data -> 'choices') = 'array' then option.data -> 'choices' else '[]'::jsonb end) c
  where c.value ->> 'id' = choice_id limit 1;
  -- A choice that an add-on gives keeps its table in the add-on: not read here.
  if choice is null then
    rolls := null;
    return;
  end if;
  -- Its table, in the option's own pack, where players are sent it (the read rule of public.library_entries). One that
  -- they are not sent, one that isn't there and one that an option may change are not read here, all with one answer:
  -- the player's app offers Copied and Failed for each. A patch on a table is never a player's, so none is asked about.
  select e.data into table_data from public.library_entries e
  where e.pack_id = option.pack_id and e.kind = 'table' and e.data -> 'gmOnly' = 'false'::jsonb and not private.is_rumours_table(e.data)
    and (e.pack_entry_id = private.stock_trim(choice ->> 'tableId') or private.stock_trim(choice ->> 'tableId') = any (private.replaces_of(e.data)))
  order by e.pack_entry_id = private.stock_trim(choice ->> 'tableId') desc limit 1;
  if table_data is null or exists (
    select 1 from jsonb_each(case when jsonb_typeof(table_data -> 'byOption') = 'object' then table_data -> 'byOption' else '{}'::jsonb end) o
    where jsonb_typeof(o.value) = 'object' and o.value ?| array['rows', 'columns']
  ) then
    rolls := null;
    return;
  end if;
  -- The score: the character's field of that name (as written, or as the app keys a field), else the one its creation
  -- kept (scoresOf, fromSetting.ts).
  select private.score_of(f.value) into score
  from jsonb_each(case when jsonb_typeof(hero.fields) = 'object' then hero.fields else '{}'::jsonb end) f
  where private.score_of(f.value) is not null and f.key in (private.stock_trim(choice ->> 'ability'),
    left(trim(both '_' from regexp_replace(normalize(lower(private.stock_trim(choice ->> 'ability')), NFKD), '[^a-z0-9]+', '_', 'g')), 36))
  limit 1;
  score := coalesce(score, private.score_of(hero.creation -> 'scores' -> private.stock_trim(choice ->> 'ability')));
  select private.stock_trim(row_at.cells ->> col.chance_at), private.stock_trim(row_at.cells ->> col.cap_at) into chance_words, cap_words
  from (
    select case when jsonb_typeof(r.value -> 'cells') = 'array' then r.value -> 'cells' else r.value -> 'values' end as cells
    from jsonb_array_elements(case when jsonb_typeof(table_data -> 'rows') = 'array' then table_data -> 'rows' else '[]'::jsonb end) with ordinality r(value, n)
    where score <@ case
      when private.score_of(r.value -> 'min') is not null then
        case when private.score_of(r.value -> 'min') <= coalesce(private.score_of(r.value -> 'max'), private.score_of(r.value -> 'min'))
          then int4range(private.score_of(r.value -> 'min'), coalesce(private.score_of(r.value -> 'max'), private.score_of(r.value -> 'min')), '[]') end
      else coalesce(private.table_range(r.value -> 'roll'), private.table_range(r.value -> 'level'), private.table_range(r.value -> 'key'))
    end
    order by r.n limit 1
  ) row_at
  cross join (
    select max(k.at) filter (where k.label = lower(private.stock_trim(choice ->> 'chanceColumn'))) as chance_at,
      max(k.at) filter (where k.label = lower(private.stock_trim(choice ->> 'capColumn'))) as cap_at
    from (
      select lower(private.stock_trim(c.value #>> '{}')) as label, (row_number() over (order by c.n) - 1)::integer as at
      from jsonb_array_elements(case when jsonb_typeof(table_data -> 'columns') = 'array' then table_data -> 'columns' else '[]'::jsonb end) with ordinality c(value, n)
      where private.stock_trim(c.value #>> '{}') <> ''
    ) k
  ) col;
  rolls := case when chance_words ~ '^\d{1,3}\s*%?$' then rtrim(chance_words, ' %')::integer <= 100 else false end;
  cap := case when cap_words ~ '^\d{1,4}$' then cap_words::integer end;
end;
$$;

revoke execute on function private.entry_forms(uuid, text, text, text[]) from public, anon, authenticated;
revoke execute on function private.entry_now(uuid, text, text, text[], jsonb) from public, anon, authenticated;
revoke execute on function private.copy_rules(public.actors) from public, anon, authenticated;
