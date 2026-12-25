-- The Magic tab, MM5 (#2140; spec docs/specs/magic-tab.md, "MGT2: spell books, stored", "Copy is one change"; rulings
-- mgt-11 and mgt-17; hard rules 3, 4 and 5): a character copies a spell from a scroll or a book that it carries into one
-- of its spell books. The player rolls at the table and taps Copied or Failed; the database stores that word and rolls
-- nothing.
--   public.copy_spell   new, the command spellBook.copy: the GM, or the player of an approved character. One change with
--                       one Undo: the spell joins the book, or the failure is kept, and the scroll is used up.
--   What it reads for itself, and never takes from the device: the spells that the thing holds, whether the scroll is
--   used up, what a failure does, whether the campaign's rule has a roll, and how many spells the book holds.
--   Hidden means hidden: a thing that is not carried, one with any part still hidden (a player's copy of it then has no
--   `spells`, #2047), one that waits for the GM and one without that spell are one reading and one refusal, for the GM
--   too, so the words tell nothing.
--   How the pack is read:
--        private.entry_now         an entry's fields with the campaign's options and patches made, and whether that is sure
--        private.table_range       a table row's range ("9-12", "13+")
--        private.spell_level_of    a spell's level on a class's list
--        private.copy_rules        what the campaign says of a copy, for one character
--        private.is_spell_book     whether a thing is a book, which a copy never uses up
--   Where the database cannot be sure what the campaign's options make of a rule (a key on another pack's option, an
--   add-on, slots from a formula), it does not refuse for that rule: a wrong refusal would stop the table.
--   The player's Undo. private.undo_body writes as the person who undoes, and a player may write neither the old list
--   (guard_spell_book) nor these two tables. So, for the lines of the player's own copy only:
--        the trigger copy_undo_in_hand on actors   puts a book of the character in hand while that line is put back, which
--                                                  guard_spell_book lets through, and takes it out of hand after
--        two update rules, and the grants they need, on spell_books (`spells`) and spell_failures (`undone`,
--        `again_at_level`); the trigger copy_undo_only refuses every other write by a signed-in person.
--   Lock order (#2183): the character's row, then its books, then the thing's line.
-- Undo of a scroll used up is as item.use has it: a stack goes up by one while nothing else changed it, and the last one
-- comes back as it was.
-- Builds on 20261228000010 (the books, the failures, grimoire.book_in_hand) and 20261228000020 (private.entry_in_play).
-- Tests: supabase/tests/mgt2-2140-copy-spell.test.ts, src/testing/scenarios/copySpell.scenario.ts.
-- Adds functions, triggers, two update rules with their column grants, one read rule, and rows in logged_commands,
-- undoable_makings and undoable_deletions. Replaces no function. Drops, renames and deletes nothing.

-- 1. What a pack says now --------------------------------------------------------------------------------------------------

-- An entry's fields as the campaign's options (`byOption`) and patches make them, for the top fields asked alone. `base`
-- is read in place of the entry's own data (a carried thing's copy). `sure` is false when an option in the way cannot be
-- read here, or a change is of a kind this does not make. The app reads the same in optionGate.ts and patches.ts.
create function private.entry_now(campaign uuid, of_kind text, ref text, fields text[], base jsonb default null, out data jsonb, out sure boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  change record;
  steps text[];
  is_on boolean;
begin
  data := coalesce(base, private.entry_in_play(campaign, of_kind, ref),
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
    select c.key, c.value as to_value, p.data ->> 'byOption' as spec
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

-- Whether a `byOption` key is on: false for one with a part that names no choice (07), null when it cannot be read here.
create function private.choice_key_on(campaign uuid, spec text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when private.stock_trim(coalesce(spec, '')) = '' or exists (
      select 1 from unnest(string_to_array(spec, ',')) p(part) where private.stock_trim(p.part) <> '' and p.part !~ '[=:]\s*\S'
    ) then false
    else private.option_spec_on(campaign, spec)
  end;
$$;

-- "9", "9-12", "13+", "≤8" or a whole number, as rangeOf reads it (tables.ts); null for anything else.
create function private.table_range(said jsonb) returns int4range
language plpgsql immutable set search_path = '' as $$
declare
  words text := private.stock_trim(said #>> '{}');
  parts text[];
begin
  if jsonb_typeof(said) not in ('string', 'number') then
    return null;
  end if;
  parts := regexp_match(words, '^(\d{1,6})\s*[-–—]\s*(\d{1,6})$');
  if parts is not null then
    return case when parts[1]::integer <= parts[2]::integer then int4range(parts[1]::integer, parts[2]::integer, '[]') end;
  end if;
  parts := regexp_match(words, '^(\d{1,6})\s*\+$');
  if parts is not null then
    return int4range(parts[1]::integer, null);
  end if;
  parts := regexp_match(words, '^≤\s*(\d{1,6})$');
  if parts is not null then
    return int4range(null, parts[1]::integer, '(]');
  end if;
  return case when words ~ '^\d{1,6}$' then int4range(words::integer, words::integer, '[]') end;
end;
$$;

-- A spell's level for a class: where the class's list has it, else the spell's own `lists`, else its own `level`; null
-- when nothing says (classSpellList, firstSpells.ts).
create function private.spell_level_of(campaign uuid, list_levels jsonb, list_keys text[], spell text) returns integer
language sql stable security definer set search_path = '' as $$
  select l.said::integer from (
    select coalesce(
      (select r.value ->> 'level'
       from jsonb_array_elements(case when jsonb_typeof(list_levels) = 'array' then list_levels else '[]'::jsonb end) with ordinality r(value, n)
       where jsonb_typeof(r.value -> 'level') = 'number' and r.value -> 'spells' ? spell order by r.n limit 1),
      (select case when jsonb_typeof(e.data -> 'lists') = 'object' then (
          select e.data -> 'lists' ->> k.key from unnest(list_keys) with ordinality k(key, n)
          where jsonb_typeof(e.data -> 'lists' -> k.key) = 'number' order by k.n limit 1) end
        from (select private.entry_in_play(campaign, 'spell', spell) as data) e),
      (select case when jsonb_typeof(e.data -> 'level') = 'number' then e.data ->> 'level' end
        from (select private.entry_in_play(campaign, 'spell', spell) as data) e)
    ) as said
  ) l where l.said ~ '^\d{1,3}$';
$$;

-- What the campaign says of a copy, for one character: from the class that casts from a book (else its first class that
-- casts) and from the option with `ruleKey` "spell-books" (spellBookRule.ts). Null in `rolls` and `book_rule`: not sure.
create function private.copy_rules(hero public.actors, out on_failure text, out at_once boolean, out uses_up boolean,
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
  -- Its table, in the option's own pack. One that an option or a patch may change is not read here.
  select e.data into table_data from public.library_entries e
  where e.pack_id = option.pack_id and e.kind = 'table'
    and (e.pack_entry_id = private.stock_trim(choice ->> 'tableId') or private.stock_trim(choice ->> 'tableId') = any (private.replaces_of(e.data)))
  order by e.pack_entry_id = private.stock_trim(choice ->> 'tableId') desc limit 1;
  if private.key_may_move(hero.campaign_id, 'table', table_data, 'rows') or private.key_may_move(hero.campaign_id, 'table', table_data, 'columns') then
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

-- A score as a whole number; null for anything else.
create function private.score_of(value jsonb) returns integer
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'number' and (value #>> '{}') ~ '^\d{1,6}$' then (value #>> '{}')::integer end;
$$;

-- A book, not a scroll: its category says which, else its name. Copying uses a scroll up, never a book.
create function private.is_spell_book(category text, name text) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when category ~* 'scroll' then false
    when category ~* 'book' then true
    when name ~* 'scroll' then false
    else coalesce(name ~* '\m(spell-?)?books?\M|\m(grimoire|tome)s?\M', false)
  end;
$$;

revoke execute on function private.entry_now(uuid, text, text, text[], jsonb) from public, anon, authenticated;
revoke execute on function private.choice_key_on(uuid, text) from public, anon, authenticated;
revoke execute on function private.table_range(jsonb) from public, anon, authenticated;
revoke execute on function private.spell_level_of(uuid, jsonb, text[], text) from public, anon, authenticated;
revoke execute on function private.copy_rules(public.actors) from public, anon, authenticated;
revoke execute on function private.score_of(jsonb) from public, anon, authenticated;
revoke execute on function private.is_spell_book(text, text) from public, anon, authenticated;

-- 2. The copy --------------------------------------------------------------------------------------------------------------

-- spellBook.copy. `copied` is the player's word: true Copied, false Failed. Gives back whether the scroll was used up.
create function public.copy_spell(actor uuid, line uuid, spell text, book uuid, copied boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  hero public.actors;
  thing public.inventory_lines;
  target public.spell_books;
  failure public.spell_failures;
  said text := private.stock_trim(copy_spell.spell);
  rules record;
  at_level integer;
  room integer;
  again integer;
begin
  select a.* into hero from public.actors a
  where a.id = copy_spell.actor and a.status <> 'archived' and private.may_play(a.campaign_id, a.id)
  for update;
  if hero.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- The same request again: it changed something the first time, and changes nothing now.
  if cardinality(private.request_targets('actors') || private.request_targets('spell_books') || private.request_targets('spell_failures')
    || private.request_targets('inventory_lines')) > 0 then
    return cardinality(private.request_targets('inventory_lines')) > 0;
  end if;
  if copy_spell.copied is null then
    raise exception 'Copied or Failed?';
  end if;
  perform 1 from public.spell_books b where b.actor_id = hero.id order by b.place for update;

  -- The thing. Nothing here says why: not carried, not known, not approved, or without that spell. A copy with a part
  -- still hidden has no `spells` (#2047).
  select l.* into thing from public.inventory_lines l
  where l.id = copy_spell.line and l.actor_id = hero.id and l.approval = 'approved' and l.identified
    and jsonb_typeof(l.item_data -> 'spells') = 'array' and char_length(said) between 1 and 80
    and exists (
      select 1 from private.entry_now(l.campaign_id, 'item', l.source_entry_id, array['spells'], l.item_data) n
      cross join lateral jsonb_array_elements_text(case when jsonb_typeof(n.data -> 'spells') = 'array' then n.data -> 'spells' else '[]'::jsonb end) s(id)
      where private.stock_trim(s.id) = said
    )
  for update;
  if thing.id is null then
    raise exception 'This character carries nothing that holds that spell.';
  end if;

  -- The book.
  select b.* into target from public.spell_books b where b.id = copy_spell.book and b.actor_id = hero.id and not b.undone;
  if target.id is null then
    raise exception 'That spell book isn''t there any more.';
  end if;
  if target.state is not null then
    raise exception 'That spell book is lost or destroyed.';
  end if;
  -- Copied from another device a moment ago, or known before: no second copy, and no second scroll used up.
  if exists (select 1 from public.spell_books b where b.actor_id = hero.id and not b.undone and b.state is null and b.spells ? said) then
    raise exception 'That spell is in a spell book already.';
  end if;
  select f.* into failure from public.spell_failures f where f.actor_id = hero.id and f.spell = said and not f.undone for update;
  if failure.id is not null and failure.again_at_level is null then
    raise exception 'That spell failed before, and can''t be learned.';
  end if;
  if failure.again_at_level > hero.level then
    raise exception 'That spell failed before. Try again at level %.', failure.again_at_level;
  end if;

  select * into rules from private.copy_rules(hero);
  if not rules.at_once then
    raise exception 'Copying a spell takes downtime in this campaign.';
  end if;
  if not copied and not rules.rolls then
    raise exception 'A copy has no roll in this campaign, so it can''t fail.';
  end if;
  -- Room in the book at the spell's level. Level 0 has no limit, nor has a spell whose level nothing says.
  at_level := private.spell_level_of(hero.campaign_id, rules.list_levels, rules.list_keys, said);
  room := case rules.book_rule
    when 'standard' then case when rules.slots is not null then coalesce(private.whole_of(rules.slots -> (at_level - 1)), 0) end
    when 'advanced' then rules.cap
  end;
  if at_level >= 1 and room is not null and (
    select count(*) from jsonb_array_elements_text(target.spells) s(id)
    where private.spell_level_of(hero.campaign_id, rules.list_levels, rules.list_keys, s.id) = at_level
  ) >= room then
    raise exception 'That spell book is full at this spell''s level.';
  end if;

  if copied then
    if hero.spell_book ? said then
      -- Known, but only from a book that is lost or destroyed: into this one too, and the list stays.
      update public.spell_books b set spells = b.spells || to_jsonb(said) where b.id = target.id;
    else
      if jsonb_array_length(hero.spell_book) >= 200 then
        raise exception 'A character''s spell books hold at most 200 different spells.';
      end if;
      perform set_config('grimoire.book_in_hand', target.id::text, true);
      update public.actors a set spell_book = a.spell_book || to_jsonb(said) where a.id = hero.id;
      perform set_config('grimoire.book_in_hand', '', true);
    end if;
  elsif rules.on_failure <> 'again' then
    again := case when rules.on_failure = 'nextLevel' then least(hero.level + 1, 100) end;
    if failure.id is null then
      insert into public.spell_failures (campaign_id, actor_id, spell, again_at_level) values (hero.campaign_id, hero.id, said, again);
    else
      update public.spell_failures f set again_at_level = again where f.id = failure.id;
    end if;
  end if;

  if not rules.uses_up or private.is_spell_book(thing.category, thing.name) then
    return false;
  end if;
  if thing.qty > 1 then
    update public.inventory_lines l set qty = l.qty - 1 where l.id = thing.id;
  else
    delete from public.inventory_lines l where l.id = thing.id;
  end if;
  return true;
end;
$$;
revoke execute on function public.copy_spell(uuid, uuid, text, uuid, boolean) from public, anon;
grant execute on function public.copy_spell(uuid, uuid, text, uuid, boolean) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('spellBook.copy', 'simple', false);
insert into public.undoable_makings (name) values ('spellBook.copy');
insert into public.undoable_deletions (name) values ('spellBook.copy');

-- 3. The player's Undo of a copy -------------------------------------------------------------------------------------------

-- Whether this person's own copy wrote that row; `undoing`: only while the line that did is being put back.
create function private.row_of_my_copy(of_table text, row_id uuid, undoing boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.target_id = row_id and e.target_table = of_table and e.type = 'spellBook.copy' and e.reverts_event_id is null
      and e.actor_user_id = (select auth.uid()) and private.is_member(e.campaign_id)
      and (not undoing or e.id::text = current_setting('grimoire.reverting', true))
  );
$$;
revoke execute on function private.row_of_my_copy(text, uuid, boolean) from public, anon;
grant execute on function private.row_of_my_copy(text, uuid, boolean) to authenticated, service_role;

grant update (spells) on public.spell_books to authenticated;
grant update (undone, again_at_level) on public.spell_failures to authenticated;
create policy "spell books: a copy's Undo, by who made it" on public.spell_books
  for update to authenticated using (private.row_of_my_copy('spell_books', id, false)) with check (private.row_of_my_copy('spell_books', id, true));
create policy "spell failures: a copy's Undo, by who made it" on public.spell_failures
  for update to authenticated using (private.row_of_my_copy('spell_failures', id, false)) with check (private.row_of_my_copy('spell_failures', id, true));
-- An update's new row must be one its writer may read: the failure marked undone, for the length of that Undo.
create policy "spell failures: read while a copy's Undo marks it" on public.spell_failures
  for select to authenticated using (undone and private.row_of_my_copy('spell_failures', id, true));

-- Any other direct write is refused, with or without a rule that would let it through. The database's own functions
-- write as their owner, not as a signed-in person.
create function private.copy_undo_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and not private.row_of_my_copy(tg_table_name, old.id, true) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.copy_undo_only() from public, anon;
create trigger copy_undo_only before update on public.spell_books
  for each row execute function private.copy_undo_only();
create trigger copy_undo_only before update on public.spell_failures
  for each row execute function private.copy_undo_only();

-- The old list put back by the Undo of this person's own copy: a book of the character is in hand for that write alone
-- (a trigger's name sets its turn: before guard_spell_book, and after spell_books_follow).
create function private.copy_undo_in_hand() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.row_of_my_copy('actors', new.id, true) then
    perform set_config('grimoire.book_in_hand', case when tg_when = 'BEFORE' then coalesce(
      (select b.id::text from public.spell_books b where b.actor_id = new.id and not b.undone order by b.place limit 1), '') else '' end, true);
  end if;
  return case when tg_when = 'BEFORE' then new end;
end;
$$;
revoke execute on function private.copy_undo_in_hand() from public, anon, authenticated;
create trigger copy_undo_in_hand before update of spell_book on public.actors
  for each row execute function private.copy_undo_in_hand();
create trigger undo_of_copy_done after update of spell_book on public.actors
  for each row execute function private.copy_undo_in_hand();
