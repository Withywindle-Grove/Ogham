-- A copy of a spell with a supplement attached beside the setting (docs/specs/magic-tab.md, MGT2; docs/07-content-packs.md,
-- ZS-T3 and "Supplements: parts, groups and pick lists"). Two faults, one cause: private.choice_key_on asked only
-- private.option_spec_on, which answers "can't tell" for another pack's option and for an option in a part.
--   * A supplement's class that follows the setting's rule ("<setting>:<option>=on") lost what a failure does, so a failed
--     copy was not kept.
--   * A supplement's patch on a class whose option sits in a part made the class's spells a day not sure, so a full book
--     refused nothing.
--   private.choice_key_on   where private.option_spec_on can't tell, the campaign's settled choices are read (#2086), as the
--                           app reads them. Null only where two attached packs have an option of one id and disagree.
--   private.copy_rules      the spells a day ask only whether the class's `progression` is sure, not its `spellcasting`.
-- builds on: private.choice_key_on from 20261228000030_mgt2_2140_copy_spell.sql
-- builds on: private.copy_rules from 20261230000130_mgt_spell_book_switch.sql
-- Same names, arguments, answers' shape and grants. Drops, renames and deletes nothing; writes no row.
-- Tests: src/testing/scenarios/copySpell.scenario.ts (on both sides).

-- Whether a `byOption` key is on in the campaign (byOptionKeyOn): one that names an option without a choice never is.
create or replace function private.choice_key_on(campaign uuid, spec text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  is_on boolean;
  settled jsonb;
begin
  if private.stock_trim(coalesce(spec, '')) = '' or exists (
    select 1 from unnest(string_to_array(spec, ',')) p(part) where private.stock_trim(p.part) <> '' and p.part !~ '[=:]\s*\S'
  ) then
    return false;
  end if;
  is_on := private.option_spec_on(campaign, spec);
  if is_on is not null then
    return is_on;
  end if;
  -- Read last, as it is costly.
  settled := private.choices_in_play(campaign);
  return case
    when private.spec_in_play(settled, spec, true, false) then true
    when private.spec_in_play(settled, spec, true, true) then null
    else false
  end;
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
  slots_sure boolean := false;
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
  -- Asked of `progression` alone: a change of the class's `spellcasting` that is not read here moves no spells a day.
  if class_ref is not null then
    select n.sure into slots_sure from private.entry_now(hero.campaign_id, 'class', class_ref, array['progression']) n;
  end if;
  if slots_sure and not exists (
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
    -- Neither word: on and off count only in a plain switch, an option with no choice that names either rule.
    when exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(option.data -> 'choices') = 'array' then option.data -> 'choices' else '[]'::jsonb end) c
      where regexp_split_to_array(lower(c.value ->> 'id'), '[-_\s]+') && array['standard', 'advanced']
    ) then 'none'
    when lower(choice_id) = 'on' then 'advanced'
    when lower(choice_id) = 'off' then 'standard'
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

revoke execute on function private.copy_rules(public.actors) from public, anon, authenticated;
revoke execute on function private.choice_key_on(uuid, text) from public, anon, authenticated;
