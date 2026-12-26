-- Fix A of the Magic tab's review (PR 2182; docs/specs/magic-tab.md, MGT2 and MGT3; hard rule 5): what a cast or a copy
-- accepts tells a player nothing of a patch or a table that players are not sent.
--   private.entry_forms   a patch counts only where private.library_read sends it to the campaign's players: it asks
--   private.entry_now     private.patch_open_in too, last, for a patch that would change the answer.
--   private.copy_rules    the advanced rule's table is read only where players are sent it. A closed one, a missing one
--                         and one whose own options may change it are one answer: no roll and no limit are known here, so
--                         neither Copied nor Failed is refused for them. A patch on a table is always the GM's: it no
--                         longer changes the answer.
--   private.cast_statuses          the refusal for a condition that a patch hides also sees a patch that names the
--                                  condition's old id (its `replaces`).
--   private.power_of               a power is none before the first level of its own `usage`.
--   public.take_spell_from_book    trims the spell's id, as put_spell_in_book does.
-- One rule for every reader, the GM too, as before. private.cast_statuses still asks about every patch that hides a
-- condition, on purpose: it refuses such a condition in the words for one that the spell doesn't give.
-- builds on: private.entry_forms from 20261228000020_mgt3_1002_cast_statuses.sql
-- builds on: private.entry_now from 20261228000030_mgt2_2140_copy_spell.sql
-- builds on: private.copy_rules from 20261228000030_mgt2_2140_copy_spell.sql
-- builds on: private.cast_statuses from 20261228000020_mgt3_1002_cast_statuses.sql
-- builds on: private.power_of from 20261228000020_mgt3_1002_cast_statuses.sql
-- builds on: public.take_spell_from_book from 20261228000010_mgt2_996_spell_books.sql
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

-- 3. The small findings --------------------------------------------------------------------------------------------------

-- Whether a spell of the book is a power, and its uses a day: as before, and not before its first level.
create or replace function private.power_of(caster uuid, spell text, spell_level integer, out is_power boolean, out per_day integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  hero public.actors;
  held jsonb;
  known jsonb;
  row_memorise jsonb;
  at_level integer;
  level_word text := spell_level::text;
  lists text[];
  listed_at text[];
  usages jsonb;
begin
  is_power := false;
  select * into hero from public.actors a where a.id = caster;
  if hero.id is null or spell_level < 1 or jsonb_typeof(hero.spell_book) is distinct from 'array' or not (hero.spell_book ? spell) then
    return;
  end if;
  for held in select c.value from jsonb_array_elements(case when jsonb_typeof(hero.classes) = 'array' then hero.classes else '[]'::jsonb end) c loop
    at_level := coalesce(private.whole_of(held -> 'level'), hero.level);
    for known in
      select f.value from private.entry_forms(hero.campaign_id, 'class', held ->> 'classRef', array['spellcasting', 'known']) f
      where jsonb_typeof(f.value) = 'object' and f.value ->> 'listLevel' = level_word
    loop
      -- The highest row at or under the level that says how its picks are ready; a number is a count to prepare.
      select r.value -> 'memorise' into row_memorise
      from jsonb_array_elements(case when jsonb_typeof(known -> 'byLevel') = 'array' then known -> 'byLevel' else '[]'::jsonb end) r
      where private.whole_of(r.value -> 'level') <= at_level and (r.value ->> 'memorise' = 'all' or private.whole_of(r.value -> 'memorise') is not null)
      order by private.whole_of(r.value -> 'level') desc limit 1;
      if private.whole_of(coalesce(row_memorise, known -> 'memorise')) is null then
        is_power := true;
      end if;
    end loop;
    if not is_power then
      continue;
    end if;
    lists := array(
      select f.value #>> '{}' from private.entry_forms(hero.campaign_id, 'class', held ->> 'classRef', array['spellcasting', 'known', 'listId']) f
      union select k.key from unnest(private.caster_keys(caster)) k(key));
    listed_at := array(
      select f.value #>> '{}' from unnest(lists) l(id)
        cross join lateral private.entry_forms(hero.campaign_id, 'spell', spell, array['lists', l.id]) f
      union
      select r.value ->> 'level' from unnest(lists) l(id)
        cross join lateral private.entry_forms(hero.campaign_id, 'spellList', l.id, array['levels']) f
        cross join lateral jsonb_array_elements(case when jsonb_typeof(f.value) = 'array' then f.value else '[]'::jsonb end) r
      where r.value -> 'spells' ? spell);
    if cardinality(listed_at) > 0 and not (level_word = any (listed_at)) then
      is_power := false;
      return;
    end if;
    -- Before the first level of its own `usage` it is no power yet, as the app's powerStarted says. A form without such a
    -- level lets it through, and so does a `usage` that only an option or a patch gives: which one is on is not known here.
    select jsonb_agg(jsonb_build_object('plain', f.plain, 'value', private.for_class_keys(f.value, private.caster_keys(caster)))) into usages
    from private.entry_forms(hero.campaign_id, 'spell', spell, array['usage']) f;
    if usages @> '[{"plain": true}]'::jsonb and not exists (
      select 1 from jsonb_array_elements(usages) u
      cross join lateral (
        select min(private.whole_of(r.value -> 'level')) as first_level
        from jsonb_array_elements(case when jsonb_typeof(u.value #> '{value,byLevel}') = 'array' then u.value #> '{value,byLevel}' else '[]'::jsonb end) r
        where private.whole_of(r.value -> 'times') is not null
      ) l
      where private.whole_of(u.value #> '{value,times}') is not null or l.first_level is null or l.first_level <= at_level
    ) then
      is_power := false;
      continue;
    end if;
    select max(coalesce(private.whole_of(u.value -> 'times'), (
      select private.whole_of(r.value -> 'times')
      from jsonb_array_elements(case when jsonb_typeof(u.value -> 'byLevel') = 'array' then u.value -> 'byLevel' else '[]'::jsonb end) r
      where private.whole_of(r.value -> 'level') <= at_level and private.whole_of(r.value -> 'times') is not null
      order by private.whole_of(r.value -> 'level') desc limit 1)))
    into per_day
    from (
      select f.value -> 'value' as value from jsonb_array_elements(usages) f
    ) u where jsonb_typeof(u.value) = 'object' and u.value ? 'per';
    if per_day is null then
      select max(private.whole_of(f.value)) into per_day
      from private.entry_forms(hero.campaign_id, 'class', held ->> 'classRef', array['spellcasting', 'known', 'usesPerDay']) f;
    end if;
    per_day := least(per_day, 999);
    return;
  end loop;
end;
$$;

-- Writes what a cast puts on people, and what it ends. Called by public.cast_spell alone, after its own checks and with
-- the people locked. `ring`: the caster's new ring for a concentration spell, else null.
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
    -- of its own, so it goes with either. One answer for everyone else, so that it tells nothing of them.
    select coalesce(max(m.group_number), 1) into my_group from public.party_group_members m where m.actor_id = caster;
    if exists (
      select 1 from unnest(targets) t(id)
      where t.id is distinct from caster and not exists (
        select 1 from public.actors a left join public.party_group_members m on m.actor_id = a.id
        where a.id = t.id and a.campaign_id = campaign and a.approval = 'approved' and a.status = 'active'
          and (a.kind = 'animal' or (a.kind in ('pc', 'hireling') and coalesce(m.group_number, 1) = my_group))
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
          and (cardinality(private.patch_ids(p.data)) = 0 or condition = any (private.patch_ids(p.data)) or exists (
            -- An old id of the condition (its `replaces`), where no entry has that id now (as patches.ts reads one).
            select 1 from unnest(private.patch_ids(p.data)) old(id)
            where old.id = any (private.replaces_of(whole))
              and private.entry_of_ref(cast_statuses.campaign, 'condition', old.id) is null))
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

-- spellBook.takeSpell: a spell out of one book. In another book too: it stays on the old list; else it leaves the list,
-- and the book follows.
create or replace function public.take_spell_from_book(book uuid, spell text) returns public.spell_books
language plpgsql security definer set search_path = '' as $$
declare
  held public.spell_books := private.hold_spell_book(take_spell_from_book.book);
  id_said text := private.stock_trim(take_spell_from_book.spell);
begin
  if id_said = '' then
    raise exception 'Which spell?';
  end if;
  if not held.spells ? id_said or private.repeated_request('spell_books', held.id)
    or private.repeated_request('actors', held.actor_id) then
    return held;
  end if;
  if exists (
    select 1 from public.spell_books b
    where b.actor_id = held.actor_id and b.id <> held.id and not b.undone and b.spells ? id_said
  ) then
    update public.spell_books b set spells = b.spells - id_said where b.id = held.id;
  else
    update public.actors a set spell_book = a.spell_book - id_said where a.id = held.actor_id;
  end if;
  select b.* into held from public.spell_books b where b.id = held.id;
  return held;
end;
$$;

revoke execute on function private.entry_forms(uuid, text, text, text[]) from public, anon, authenticated;
revoke execute on function private.entry_now(uuid, text, text, text[], jsonb) from public, anon, authenticated;
revoke execute on function private.copy_rules(public.actors) from public, anon, authenticated;
revoke execute on function private.power_of(uuid, text, integer) from public, anon, authenticated;
revoke execute on function private.cast_statuses(uuid, uuid, text, text[], uuid[], text, text, jsonb, boolean) from public, anon, authenticated;
revoke execute on function public.take_spell_from_book(uuid, text) from public, anon;
grant execute on function public.take_spell_from_book(uuid, text) to authenticated, service_role;
