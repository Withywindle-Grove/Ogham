-- The player picks what their class or kindred gives since the character was made (Francis, 2027-01-01: "Any feature we've
-- added to a class after creation should send a notification to the existing character to make their new selection", and
-- his card that day, "The player picks"; design/rulings/new-choices-after-creation-2027-01-01.md, nca-1 to nca-7).
--   1. public.pick_owed: the player of a character in play adds spells or powers that the character is owed to its book,
--      or names the spell list that its class asks for. It only adds: nothing in the book is changed or taken out, and a
--      list already picked stays. The character is locked first, so two devices never pick twice; the same request sent
--      again changes nothing. It names its own log line (grimoire.event_type), never trusting the device's header for it.
--   2. private.owed_pick_problem says why a pick does not fit: each spell is in the setting rules and in play, is not in
--      the book, is on the list (or the table) that gives it, and no more are taken than are owed. The app's readers say
--      the same (spellsLeft.ts, kindredPowers.ts). Where the database can't read a rule surely (a change of a kind it
--      does not make, a count from the book table, a patron's swap), it refuses, and the GM picks.
--   3. private.level_confirm_through (the actor guards' narrow way in) also knows the line such a pick wrote, by a record
--      that only public.pick_owed writes (private.owed_picks), so its player's own Undo works: of a list only
--      while no spell was added since, or each list in turn would give its first spells. private.guard_spell_book
--      and private.guard_creation_record are not replaced: the GM's own way and every refusal there stay as they were.
-- What it changes, plainly. Adds one private table, seven functions and one row to the app's command list. Replaces one
-- function (same signature and grants). Drops, renames and deletes no data; changes no existing row, policy or grant.
-- Tests: supabase/tests/new-picks-2803.test.ts, src/testing/scenarios/newPicks.scenario.ts (on both sides).
-- no-canary: pick_owed answers a character's own player alone, with nothing, or with words that hold no id and no name; the record is private.

insert into public.logged_commands (name, level, gm_only) values ('character.pickOwed', 'simple', false);

-- The character's log line that each pick wrote: the proof its Undo rests on. Only public.pick_owed writes here.
create table private.owed_picks (
  event_id uuid primary key references public.events (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- For a spell list: the spell book as it was at the pick. Its player undoes the list only while nothing was added since,
  -- or each list in turn would give its first spells. Null for spells and powers.
  book jsonb
);
create index owed_picks_actor on private.owed_picks (actor_id);
alter table private.owed_picks enable row level security;
revoke all on private.owed_picks from public, anon, authenticated;
grant select, insert, update, delete on private.owed_picks to service_role;

-- builds on: private.level_confirm_through from 20270102001580_level_2569_earlier_rolls.sql
-- As there, word for word, with the third line an Undo may put back.
create or replace function private.level_confirm_through(actor uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
begin
  if nullif(current_setting('grimoire.levelling', true), '') = actor::text then
    return true;
  end if;
  if reverting is null or reverting !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  -- The line being put back is the character's line a level-up record holds (only confirm_level writes one), and the
  -- person undoing it wrote it.
  return exists (
    select 1
    from public.level_ups l
    join public.events e on e.id = l.actor_event_id
    where l.actor_event_id = reverting::uuid and l.actor_id = actor
      and e.target_table = 'actors' and e.target_id = actor
      and e.actor_user_id is not distinct from (select auth.uid())
  ) or exists (
    -- Or the line an earlier level's roll holds (#2569; only public.roll_earlier_level writes one): the spell book or
    -- the details, since an Undo puts back only what the line changed.
    select 1
    from public.earlier_rolls r
    join public.events e on e.id = r.actor_event_id
    where r.actor_event_id = reverting::uuid and r.actor_id = actor
      and e.target_table = 'actors' and e.target_id = actor
      and e.actor_user_id is not distinct from (select auth.uid())
  ) or exists (
    -- Or the line of a pick that was owed (only public.pick_owed writes one): the spell book, or the spell list while no
    -- spell was added since.
    select 1
    from private.owed_picks p
    join public.events e on e.id = p.event_id
    where p.event_id = reverting::uuid and p.actor_id = actor
      and (p.book is null or exists (select 1 from public.actors a where a.id = actor and a.spell_book <@ p.book))
      and e.target_table = 'actors' and e.target_id = actor
      and e.actor_user_id is not distinct from (select auth.uid())
  );
end;
$$;

-- 1. What the setting rules say now ---------------------------------------------------------------------------------------

-- The id a spell has now (a renamed one is found by its old id); the id itself when no attached pack has it.
create function private.spell_id_now(campaign uuid, spell text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select e.pack_entry_id from private.entries_named(campaign, 'spell', private.stock_trim(spell)) e limit 1), private.stock_trim(spell));
$$;
revoke execute on function private.spell_id_now(uuid, text) from public, anon, authenticated;

-- A spell list's levels as the campaign's options and patches make them, with the levels an add-on's patch appends; `sure`
-- is false where a change is of another kind than those read here.
create function private.list_levels_now(campaign uuid, list text, out levels jsonb, out sure boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  change record;
  is_on boolean;
begin
  select n.data -> 'levels', n.sure into levels, sure from private.entry_now(campaign, 'spellList', list, array['levels']) n;
  levels := case when jsonb_typeof(levels) = 'array' then levels else '[]'::jsonb end;
  if sure or not exists (select 1 from private.entries_named(campaign, 'spellList', list)) then
    return;
  end if;
  -- Not sure: it is still, when appended levels are all that stood in the way.
  sure := not exists (
    select 1 from private.entries_named(campaign, 'spellList', list) e
    cross join lateral jsonb_each(case when jsonb_typeof(e.data -> 'byOption') = 'object' then e.data -> 'byOption' else '{}'::jsonb end) o
    where jsonb_typeof(o.value) = 'object' and o.value ? 'levels' and private.choice_key_on(campaign, o.key) is null
  );
  for change in
    select private.stock_trim(c.key) as key, c.value as to_value, p.pack_id, p.data as patch
    from public.campaign_packs cp
    join public.packs k on k.id = cp.pack_id
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
    cross join lateral jsonb_each(case when jsonb_typeof(p.data -> 'change') = 'object' then p.data -> 'change' else '{}'::jsonb end) c
    where cp.campaign_id = list_levels_now.campaign and p.data -> 'match' ->> 'kind' = 'spellList'
      and (cardinality(private.patch_ids(p.data)) = 0 or list = any (private.patch_ids(p.data)))
      and private.player_facing_entry('patch', p.data)
      and split_part(split_part(private.stock_trim(c.key), '.', 1), '[', 1) = 'levels'
    -- The order of private.entry_now: the top pack's rows come last, and the last row of a level counts.
    order by (k.kind = 'homebrew'), cp.priority, cp.pack_id::text desc, p.pack_entry_id
  loop
    is_on := private.choice_key_on(campaign, change.patch ->> 'byOption');
    if not is_on or not private.patch_open_in(campaign, change.pack_id, change.patch) then
      continue;
    end if;
    if is_on and change.key = 'levels' and jsonb_typeof(change.to_value) = 'object' and change.to_value ? 'append' and not change.to_value ? 'remove' then
      levels := levels || case when jsonb_typeof(change.to_value -> 'append') = 'array' then change.to_value -> 'append' else jsonb_build_array(change.to_value -> 'append') end;
    elsif is_on is null or change.key <> 'levels' or jsonb_typeof(change.to_value) <> 'array' then
      sure := false;
    end if;
  end loop;
end;
$$;
revoke execute on function private.list_levels_now(uuid, text) from public, anon, authenticated;

-- The levels a spell stands on, on one list: those the list names it at, else the one its own `lists` gives for the list,
-- or for the class (classSpellList, firstSpells.ts). Empty: it is not on the list.
create function private.levels_on_list(campaign uuid, list_levels jsonb, list_keys text[], spell text) returns integer[]
language sql stable security definer set search_path = '' as $$
  with named as (
    select e.pack_entry_id, e.data from private.entries_named(campaign, 'spell', spell) e
  ), ids as (
    select coalesce(array_agg(distinct i.id), '{}') || spell as all_ids
    from named n cross join lateral unnest(n.pack_entry_id || private.replaces_of(n.data)) i(id)
  ), listed as (
    -- A level that stands twice counts as its last row says, as the app reads it.
    select l.level
    from ids, (
      select distinct on (1) (r.value ->> 'level')::numeric::integer as level, r.value -> 'spells' as spells
      from jsonb_array_elements(case when jsonb_typeof(list_levels) = 'array' then list_levels else '[]'::jsonb end) with ordinality r(value, n)
      where jsonb_typeof(r.value -> 'level') = 'number' and jsonb_typeof(r.value -> 'spells') = 'array'
      order by 1, r.n desc
    ) l
    where l.spells ?| ids.all_ids
  ), own as (
    select (n.data -> 'lists' ->> k.key)::numeric::integer as level
    from named n cross join unnest(list_keys) with ordinality k(key, place)
    where jsonb_typeof(n.data -> 'lists' -> k.key) = 'number'
    order by k.place limit 1
  )
  select coalesce(array_agg(distinct a.level), '{}') from (select level from listed union all select level from own) a;
$$;
revoke execute on function private.levels_on_list(uuid, jsonb, text[], text) from public, anon, authenticated;

-- What a class or a kindred gives with no choice from a list (`firstSpells`): the spells given, and for each table its rows'
-- spells. `readable`: each table is there, players are sent it, and it reads surely. `each_gives`: each row gives one.
create function private.first_grant(campaign uuid, first jsonb, out given text[], out tables jsonb, out readable boolean, out each_gives boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  table_id text;
  said record;
  table_rows jsonb;
begin
  select coalesce(array_agg(distinct private.spell_id_now(campaign, g.id)), '{}') into given
  from jsonb_array_elements_text(case when jsonb_typeof(first -> 'given') = 'array' then first -> 'given' else '[]'::jsonb end) g(id)
  where private.stock_trim(g.id) <> '';
  tables := '[]'::jsonb;
  readable := true;
  each_gives := true;
  for table_id in
    select distinct private.stock_trim(t.id)
    from jsonb_array_elements_text(case jsonb_typeof(first -> 'rollTable') when 'array' then first -> 'rollTable' when 'string' then jsonb_build_array(first -> 'rollTable') else '[]'::jsonb end) t(id)
    where private.stock_trim(t.id) <> ''
  loop
    select * into said from private.entry_now(campaign, 'table', table_id, array['rows']) n;
    if said.data is null or not said.sure or said.data -> 'gmOnly' is distinct from 'false'::jsonb then
      readable := false;
      continue;
    end if;
    select coalesce(jsonb_agg(coalesce((
        select jsonb_agg(private.spell_id_now(campaign, s.id))
        from jsonb_array_elements_text(case when jsonb_typeof(r.value -> 'spells') = 'array' then r.value -> 'spells' else '[]'::jsonb end) s(id)
        where private.stock_trim(s.id) <> ''
      ), '[]'::jsonb)), '[]'::jsonb) into table_rows
    from jsonb_array_elements(case when jsonb_typeof(said.data -> 'rows') = 'array' then said.data -> 'rows' else '[]'::jsonb end) r;
    each_gives := each_gives and not exists (select 1 from jsonb_array_elements(table_rows) r where r.value = '[]'::jsonb);
    tables := tables || jsonb_build_array(table_rows);
  end loop;
end;
$$;
revoke execute on function private.first_grant(uuid, jsonb) from public, anon, authenticated;

-- The picks left once what a grant gives is taken: its given spells, and one row of each table.
create function private.less_grant(picks text[], given text[], tables jsonb) returns text[]
language plpgsql immutable set search_path = '' as $$
declare
  rest text[] := array(select p from unnest(picks) p where p <> all (given));
  one_table jsonb;
  row_spells text[];
begin
  for one_table in select t.value from jsonb_array_elements(tables) t loop
    select array(select jsonb_array_elements_text(r.value)) into row_spells
    from jsonb_array_elements(one_table) with ordinality r(value, n)
    where r.value <> '[]'::jsonb and array(select jsonb_array_elements_text(r.value)) <@ (rest || given)
      and array(select jsonb_array_elements_text(r.value)) && rest
    order by r.n limit 1;
    if row_spells is not null then
      rest := array(select p from unnest(rest) p where p <> all (row_spells));
    end if;
    row_spells := null;
  end loop;
  return rest;
end;
$$;
revoke execute on function private.less_grant(text[], text[], jsonb) from public, anon, authenticated;

-- 2. Whether a pick is owed ------------------------------------------------------------------------------------------------

-- Why these spells are not owed to this character, in words for its player; null when each of them is.
create function private.owed_pick_problem(hero public.actors, spells text[]) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  not_owed constant text := 'That pick isn''t owed to this character now.';
  ask_gm constant text := 'Only your GM can pick this one.';
  settled jsonb := private.choices_in_play(hero.campaign_id);
  by_hand boolean := coalesce(hero.creation -> 'freeform' = 'true'::jsonb, false);
  class_ref text := hero.classes -> 0 ->> 'classRef';
  class_level integer := private.class_level_of(hero, 0);
  rest text[];
  had text[];
  kin record;
  race record;
  race_ref text;
  klass record;
  casting jsonb;
  grants record;
  list_ids text[];
  list_id text;
  list record;
  known jsonb;
  known_on boolean := false;
  known_list text;
  known_says record;
  known_keys text[];
  known_at integer := 0;
  known_count integer := 0;
  known_left integer := 0;
  choose integer := 0;
  first_level integer;
  group_tops integer[] := '{}';
  group_counts integer[] := '{}';
  offered integer[] := '{}';
  learned record;
  castable integer[];
  unmade boolean;
  spell text;
  on_list integer;
  is_known boolean;
  only_known integer := 0;
  both_tops integer[] := '{}';
  list_tops integer[] := '{}';
  spare integer;
  swapped jsonb;
begin
  -- Each is a spell of the setting rules, in play, once, and new to the book.
  if spells is null or cardinality(spells) not between 1 and 30 or exists (select 1 from unnest(spells) s where s is null or length(s) > 80) then
    return not_owed;
  end if;
  rest := array(select private.spell_id_now(hero.campaign_id, s) from unnest(spells) s);
  had := array(select private.spell_id_now(hero.campaign_id, b.id) from jsonb_array_elements_text(case when jsonb_typeof(hero.spell_book) = 'array' then hero.spell_book else '[]'::jsonb end) b(id));
  if (select count(distinct r) from unnest(rest) r) <> cardinality(rest) or rest && had then
    return not_owed;
  end if;
  if exists (
    select 1 from unnest(rest) r(id)
    where not exists (
      select 1 from private.entries_named(hero.campaign_id, 'spell', r.id) e
      where private.entry_in_play(hero.campaign_id, e.id, settled, false, false)
    )
  ) then
    return not_owed;
  end if;

  -- The kindred's part, while the book holds none of it (kindredMagicOf). A kindred that is the class gives nothing beside it.
  select * into kin from private.entry_now(hero.campaign_id, 'class', class_ref, array['race', 'replacesRaceTraits']) n;
  race_ref := coalesce(nullif(private.stock_trim(coalesce(hero.race_ref, '')), ''), private.stock_trim(coalesce(kin.data ->> 'race', '')));
  if not by_hand and kin.sure and race_ref <> '' and not (
    private.stock_trim(coalesce(kin.data ->> 'race', '')) <> '' and kin.data -> 'replacesRaceTraits' is distinct from 'false'::jsonb
    and (private.stock_trim(kin.data ->> 'race') = race_ref or exists (
      select 1 from private.entries_named(hero.campaign_id, 'race', race_ref) a
      join private.entries_named(hero.campaign_id, 'race', private.stock_trim(kin.data ->> 'race')) b on b.pack_entry_id = a.pack_entry_id))
  ) then
    select * into race from private.entry_now(hero.campaign_id, 'race', race_ref, array['firstSpells']) n;
    if race.sure and jsonb_typeof(race.data -> 'firstSpells') = 'object' then
      select * into grants from private.first_grant(hero.campaign_id, race.data -> 'firstSpells');
      if grants.readable and grants.each_gives and not had && (grants.given || array(
        select s.id from jsonb_array_elements(grants.tables) t cross join lateral jsonb_array_elements(t.value) r cross join lateral jsonb_array_elements_text(r.value) s(id)
      )) then
        rest := private.less_grant(rest, grants.given, grants.tables);
      end if;
    end if;
  end if;
  if rest = '{}' then
    return null;
  end if;

  -- The class's part.
  select * into klass from private.entry_now(hero.campaign_id, 'class', class_ref, array['spellcasting', 'progression']) n;
  if klass.data is null then
    return not_owed;
  end if;
  if not klass.sure then
    return ask_gm;
  end if;
  casting := klass.data -> 'spellcasting';
  if jsonb_typeof(casting) is distinct from 'object'
    or (jsonb_typeof(casting -> 'fromLevel') = 'number' and (casting ->> 'fromLevel')::numeric > class_level) then
    return not_owed;
  end if;
  -- A way to give first spells, or spells by level, that is newer than this function: the GM's.
  if exists (
    select 1 from jsonb_object_keys(case when jsonb_typeof(casting -> 'firstSpells') = 'object' then casting -> 'firstSpells' else '{}'::jsonb end) k
    where k not in ('choose', 'given', 'rollTable', 'note')
  ) or exists (
    select 1 from jsonb_array_elements(case when jsonb_typeof(casting -> 'learnByLevel') = 'array' then casting -> 'learnByLevel' when jsonb_typeof(casting -> 'knownByLevel') = 'array' then casting -> 'knownByLevel' else '[]'::jsonb end) l
    cross join lateral jsonb_object_keys(case when jsonb_typeof(l.value) = 'object' then l.value else '{}'::jsonb end) k
    where k not in ('level', 'count', 'note')
  ) then
    return ask_gm;
  end if;
  -- A patron moves spells on and off the class's list: one that it moves is not judged here.
  if private.stock_trim(coalesce(hero.creation #>> '{patron,id}', '')) <> '' then
    select n.data #> '{spells,swap}' into swapped from private.entry_now(hero.campaign_id, 'patron', private.stock_trim(hero.creation #>> '{patron,id}'), array['spells']) n;
    if exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(swapped) = 'array' then swapped else '[]'::jsonb end) s
      where private.spell_id_now(hero.campaign_id, s.value ->> 'with') = any (rest) or private.spell_id_now(hero.campaign_id, s.value ->> 'replaces') = any (rest)
    ) then
      return ask_gm;
    end if;
  end if;
  known := case when jsonb_typeof(casting -> 'known') = 'object' then casting -> 'known' end;
  -- Its list: the one picked where the class offers several; none picked yet, nothing is offered.
  list_ids := array(
    select distinct private.stock_trim(l.id)
    from jsonb_array_elements_text(case jsonb_typeof(casting -> 'listId') when 'array' then casting -> 'listId' when 'string' then jsonb_build_array(casting -> 'listId') else '[]'::jsonb end) l(id)
    where private.stock_trim(l.id) <> '');
  list_id := case
    when cardinality(list_ids) >= 2 then (select l from unnest(list_ids) l where l = private.stock_trim(coalesce(hero.creation ->> 'spellList', '')))
    when cardinality(list_ids) = 1 then list_ids[1]
    else coalesce(private.stock_trim(known ->> 'listId'), '') end;
  if list_id is null then
    return 'Pick the spell list first.';
  end if;
  select * into list from private.list_levels_now(hero.campaign_id, list_id);
  if not list.sure and exists (select 1 from private.entries_named(hero.campaign_id, 'spellList', list_id)) then
    return ask_gm;
  end if;

  -- The powers known by level (`known`): how many at this level, from which level of which list.
  if known is not null then
    known_on := not known ? 'option';
    if not known_on and private.stock_trim(coalesce(known ->> 'option', '')) <> '' then
      known_on := coalesce(private.option_spec_on(hero.campaign_id, known ->> 'option'), private.spec_in_play(settled, known ->> 'option', false, false));
    end if;
  end if;
  if known_on then
    select case when jsonb_typeof(b.value -> 'count') = 'number' and (b.value ->> 'count')::numeric > 0 and (b.value ->> 'count')::numeric % 1 = 0 then (b.value ->> 'count')::numeric::integer end into known_count
    from jsonb_array_elements(case when jsonb_typeof(known -> 'byLevel') = 'array' then known -> 'byLevel' else '[]'::jsonb end) b
    where jsonb_typeof(b.value -> 'level') = 'number' and (b.value ->> 'level')::numeric <= class_level
    order by (b.value ->> 'level')::numeric desc limit 1;
    known_count := coalesce(known_count, 0);
    if jsonb_typeof(known -> 'listLevel') = 'number' and (known ->> 'listLevel')::numeric >= 0 and (known ->> 'listLevel')::numeric % 1 = 0 then
      known_at := (known ->> 'listLevel')::numeric::integer;
    end if;
  end if;
  known_list := coalesce(nullif(private.stock_trim(coalesce(known ->> 'listId', '')), ''), list_id);
  if known_list = list_id then
    known_says := list;
    known_keys := array[list_id, class_ref];
  else
    select * into known_says from private.list_levels_now(hero.campaign_id, known_list);
    known_keys := array[known_list];
    if not known_says.sure and exists (select 1 from private.entries_named(hero.campaign_id, 'spellList', known_list)) then
      return ask_gm;
    end if;
  end if;

  -- The first spells picked, from the list's first level, and those learned at each level passed, from the levels cast then.
  select * into grants from private.first_grant(hero.campaign_id, casting -> 'firstSpells');
  if jsonb_typeof(casting #> '{firstSpells,choose}') = 'number' and (casting #>> '{firstSpells,choose}')::numeric > 0 and (casting #>> '{firstSpells,choose}')::numeric % 1 = 0 then
    choose := (casting #>> '{firstSpells,choose}')::numeric::integer;
  end if;
  select min(a.level) into first_level from (
    select (r.value ->> 'level')::numeric::integer as level from jsonb_array_elements(list.levels) r
    where jsonb_typeof(r.value -> 'level') = 'number' and (r.value ->> 'level')::numeric >= 1
    union all
    -- The lowest level that a spell in play gives itself, for the list or for the class (levels_on_list); each is asked
    -- in turn, lowest first, so few are.
    (select s.level from (
        select o.level::integer as level, e.id
        from public.campaign_packs cp join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'spell'
        cross join lateral (
          select (e.data -> 'lists' ->> k.key)::numeric as level from unnest(array[list_id, class_ref]) with ordinality k(key, place)
          where jsonb_typeof(e.data -> 'lists' -> k.key) = 'number' order by k.place limit 1
        ) o
        where cp.campaign_id = hero.campaign_id and o.level >= 1
        order by 1 offset 0
      ) s
      where private.entry_in_play(hero.campaign_id, s.id, settled, false, false) limit 1)
  ) a;
  if choose > 0 and first_level is not null then
    group_tops := group_tops || first_level;
    group_counts := group_counts || choose;
    offered := offered || first_level;
  end if;
  for learned in
    select (l.value ->> 'level')::numeric::integer as level, sum((l.value ->> 'count')::numeric)::integer as count
    from jsonb_array_elements(case when jsonb_typeof(casting -> 'learnByLevel') = 'array' then casting -> 'learnByLevel' when jsonb_typeof(casting -> 'knownByLevel') = 'array' then casting -> 'knownByLevel' else '[]'::jsonb end) l
    where (jsonb_typeof(casting -> 'firstSpells') = 'object' or known is not null)
      and jsonb_typeof(l.value -> 'level') = 'number' and jsonb_typeof(l.value -> 'count') = 'number'
      and (l.value ->> 'level')::numeric % 1 = 0 and (l.value ->> 'level')::numeric between 2 and class_level
      and (l.value ->> 'level')::numeric >= case when jsonb_typeof(casting -> 'fromLevel') = 'number' then (casting ->> 'fromLevel')::numeric else 1 end
      and (l.value ->> 'count')::numeric > 0 and (l.value ->> 'count')::numeric % 1 = 0
    group by 1
  loop
    select array(
      select c.n::integer from jsonb_array_elements(r.value -> 'spellSlots') with ordinality c(slots, n)
      where jsonb_typeof(c.slots) = 'number' and (c.slots #>> '{}')::numeric > 0
        and (jsonb_typeof(casting -> 'maxSpellLevel') is distinct from 'number' or c.n <= (casting ->> 'maxSpellLevel')::numeric)
    ) into castable
    from jsonb_array_elements(case when jsonb_typeof(klass.data -> 'progression') = 'array' then klass.data -> 'progression' else '[]'::jsonb end) r
    where jsonb_typeof(r.value -> 'level') = 'number' and (r.value ->> 'level')::numeric <= learned.level and jsonb_typeof(r.value -> 'spellSlots') = 'array'
    order by (r.value ->> 'level')::numeric desc limit 1;
    if coalesce(castable, '{}') = '{}' then
      castable := case when first_level is null then '{}' else array[first_level] end;
    end if;
    if castable <> '{}' then
      group_tops := group_tops || (select max(c) from unnest(castable) c);
      group_counts := group_counts || learned.count;
      offered := offered || castable;
    end if;
    castable := null;
  end loop;

  -- The whole part is owed while the book holds nothing that the class gives or offers (classSpellsUnmade). Else only the
  -- powers known by level are, those at level 0 or of a class that picks nothing else from its list (cantripsOwedPlan).
  unmade := not by_hand and grants.readable and not had && (grants.given || array(
    select s.id from jsonb_array_elements(grants.tables) t cross join lateral jsonb_array_elements(t.value) r cross join lateral jsonb_array_elements_text(r.value) s(id)
  )) and not exists (
    select 1 from unnest(had) h(id)
    where private.levels_on_list(hero.campaign_id, list.levels, array[list_id, class_ref], h.id) && offered
      or (known_count > 0 and known_at = any (private.levels_on_list(hero.campaign_id, known_says.levels, known_keys, h.id)))
  );
  if unmade then
    rest := private.less_grant(rest, grants.given, grants.tables);
    known_left := known_count;
  else
    group_tops := '{}';
    group_counts := '{}';
    if known_at = 0 or offered = '{}' then
      select known_count - count(*) into known_left from unnest(had) h(id)
      where h.id <> all (grants.given) and known_at = any (private.levels_on_list(hero.campaign_id, known_says.levels, known_keys, h.id));
    end if;
    -- Powers that the class rolls on a table of its own are rolled, never picked here (knownOnTable).
    if jsonb_path_exists(grants.tables, '$[*][*] ? (@.size() == 1)') and exists (
      select 1 from unnest(rest) p(id) where jsonb_path_exists(grants.tables, '$[*][*][*] ? (@ == $id)', jsonb_build_object('id', p.id))
    ) then
      known_left := 0;
    end if;
  end if;
  if rest = '{}' then
    return null;
  end if;

  -- Each pick left stands on a list and a level that is asked for.
  foreach spell in array rest loop
    select min(l) into on_list from unnest(private.levels_on_list(hero.campaign_id, list.levels, array[list_id, class_ref], spell)) l
    where unmade and l = any (offered);
    is_known := known_left > 0 and known_at = any (private.levels_on_list(hero.campaign_id, known_says.levels, known_keys, spell));
    if is_known and on_list is not null then
      both_tops := both_tops || on_list;
    elsif is_known then
      only_known := only_known + 1;
    elsif on_list is not null then
      list_tops := list_tops || on_list;
    else
      return not_owed;
    end if;
  end loop;
  -- And no more than are owed: of the known powers, and at each level or above of the others.
  spare := known_left - only_known;
  if spare < 0 or exists (
    select 1 from unnest(list_tops || both_tops) at_least(level)
    where (select count(*) from unnest(list_tops) t where t >= at_least.level)
      + greatest(0, (select count(*) from unnest(both_tops) t where t >= at_least.level) - spare)
      > (select coalesce(sum(g.count), 0) from unnest(group_tops, group_counts) g(top, count) where g.top >= at_least.level)
  ) then
    return not_owed;
  end if;
  -- How many first spells a caster from a book learns may come from the book table, by a score: not read here.
  if cardinality(list_tops) > 0 and casting ->> 'type' = 'book' and (select r.book_rule is null or r.book_rule = 'advanced' from private.copy_rules(hero) r) then
    return ask_gm;
  end if;
  return null;
end;
$$;
revoke execute on function private.owed_pick_problem(public.actors, text[]) from public, anon, authenticated;

-- 3. The pick --------------------------------------------------------------------------------------------------------------

create function public.pick_owed(campaign uuid, actor uuid, spells text[] default '{}', list text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  hero public.actors;
  klass record;
  offers text[];
  wanted text := private.stock_trim(coalesce(pick_owed.list, ''));
  problem text;
  line uuid;
  was_type text := coalesce(current_setting('grimoire.event_type', true), '');
begin
  -- The character's own player alone: the GM has the GM's own way (creation.spellBook.set, character.setSpellList).
  if (select auth.uid()) is null or not private.owns_actor_of(pick_owed.campaign, pick_owed.actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Locked to the end: a pick from another device waits here, then finds it made.
  select * into hero from public.actors a where a.id = pick_owed.actor and a.campaign_id = pick_owed.campaign for update;
  if private.repeated_request('actors', hero.id) then
    return;
  end if;
  if hero.id is null or hero.kind <> 'pc' or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  -- One thing at a time: a list, or spells.
  if (wanted <> '') = (cardinality(coalesce(pick_owed.spells, '{}')) > 0) then
    raise exception 'That pick isn''t owed to this character now.';
  end if;
  if wanted <> '' then
    select * into klass from private.entry_now(hero.campaign_id, 'class', hero.classes -> 0 ->> 'classRef', array['spellcasting']) n;
    if klass.data is not null and not klass.sure then
      raise exception 'Only your GM can pick this one.';
    end if;
    offers := array(
      select distinct private.stock_trim(l.id)
      from jsonb_array_elements_text(case when jsonb_typeof(klass.data #> '{spellcasting,listId}') = 'array' then klass.data #> '{spellcasting,listId}' else '[]'::jsonb end) l(id)
      where private.stock_trim(l.id) <> '');
    if private.stock_trim(coalesce(hero.creation ->> 'spellList', '')) = any (offers) then
      raise exception 'This character has a spell list already.';
    end if;
    if hero.creation -> 'freeform' = 'true'::jsonb or cardinality(offers) < 2 or wanted <> all (offers) or not exists (
      select 1 from private.entries_named(hero.campaign_id, 'spellList', wanted) e
      where private.entry_in_play(hero.campaign_id, e.id, private.choices_in_play(hero.campaign_id), false, false)
    ) then
      raise exception 'That pick isn''t owed to this character now.';
    end if;
  else
    problem := private.owed_pick_problem(hero, pick_owed.spells);
    if problem is not null then
      raise exception '%', problem;
    end if;
  end if;

  perform set_config('grimoire.levelling', hero.id::text, true);
  perform set_config('grimoire.event_type', 'character.pickOwed', true);
  if wanted <> '' then
    update public.actors a set creation = coalesce(a.creation, '{}'::jsonb) || jsonb_build_object('spellList', wanted) where a.id = hero.id;
  else
    update public.actors a set spell_book = a.spell_book || (
      select jsonb_agg(private.stock_trim(s.id) order by s.n) from unnest(pick_owed.spells) with ordinality s(id, n)
    ) where a.id = hero.id;
  end if;
  perform set_config('grimoire.event_type', was_type, true);
  perform set_config('grimoire.levelling', '', true);
  -- The character's line the update just wrote (private.log_change), the proof its Undo rests on, as a level's.
  select e.id into line from public.events e
  where e.target_table = 'actors' and e.target_id = hero.id and e.created_at >= now() and e.type = 'character.pickOwed'
    and e.actor_user_id is not distinct from (select auth.uid()) and e.reverts_event_id is null
  order by e.seq desc limit 1;
  insert into private.owed_picks (event_id, actor_id, book) values (line, hero.id, case when wanted <> '' then hero.spell_book end);
end;
$$;
revoke execute on function public.pick_owed(uuid, uuid, text[], text) from public, anon;
grant execute on function public.pick_owed(uuid, uuid, text[], text) to authenticated, service_role;
