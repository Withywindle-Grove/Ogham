-- A cast that puts its status on people (MM2 of docs/specs/magic-tab.md, MGT3; ticket #1002; rulings mgt-71, mgt-72).
-- One change holds the cast, the status on each person and the ring of a concentration spell on the caster. One Undo in
-- the Log takes all of it back.
--   1. public.character_statuses gains `concentration_id`: the ring a status hangs on. A ring names itself. Null for
--      every other status, and for every row there today.
--   2. private.cast_openings, new: the one opening in private.status_rules. private.cast_statuses writes the id of the
--      status it is about to write, writes it, and takes the id out again. The rules read the table for that id and this
--      transaction. No role that signs in has any right on the table or on the function that fills it, so no setting, no
--      argument and no second call opens the rules to a player.
--   3. Readers of what a pack says of a spell, a class or a condition: private.entry_in_play, private.forms_at,
--      private.entry_forms, private.for_class_keys, private.spell_says. The database does not know which options are on,
--      so an entry has forms: as written, under each `byOption`, and as each patch players can read sets it. A status is
--      the spell's when one form gives it. A yes or no that differs between forms is the device's to pick, among them.
--   4. private.power_of: whether a spell above level 0 is a power picked from a list, and its limit a day, both read from
--      the packs, never from the device.
--   5. private.cast_statuses, which writes the statuses, and private.hold_people, which locks.
--   6. public.cast_spell takes the people, the condition and its length, last and with defaults, so a call of today works
--      as before. The 10-argument function is dropped first (a function, not data) so that the two can't be confused. It
--      now runs with the owner's rights, because a player writes a status on another's character through it alone; it
--      keeps its own check (private.may_play) before it reads or writes anything.
--   7. private.status_rules: the opening; and a player who is not the person's own changes a status only through that
--      opening or an Undo.
--   8. A policy: a caster may write a status that their own cast wrote, so that their Undo in the Log can. Rule 7 holds it
--      to Undo: public.remove_status and public.step_status stay refused to them, as today.
-- LOCK ORDER (#2183): the people first (public.actors: the caster, the targets, and those with a status of the ring that
-- ends), by id; then the caster's play row and light; then the statuses, person by person in the same order, by id within
-- a person. The statuses are written in that order too, so an Undo, which locks in the order written, agrees.
-- THE NEW SCENE: neither function is replaced on scene-2175-group17. Its public.add_status
-- (20261227000037_scene_review_table_and_rest_kept.sql) says "a rest ends it" only where the condition's length is not
-- kept from players; private.cast_statuses holds the same rule.
-- builds on: public.cast_spell from 20261226010240_db_2030_xp_and_spells_once.sql
-- builds on: private.status_rules from 20261226000110_audit_10_status_rules_every_column.sql
-- Adds one column, one table (private, empty but inside a cast), one policy, functions and one row of
-- public.undoable_makings. Drops one function signature, replaced at once. Renames and deletes no data; writes no row.
-- Tests: supabase/tests/mgt3-1002-cast-statuses.test.ts, src/testing/scenarios/castStatuses.scenario.ts.

-- 1. The ring a status hangs on --------------------------------------------------------------------------------------

-- A plain id with no foreign key, as caster_id and ended_for: a key's "on delete" would run as an update of the status.
alter table public.character_statuses add column concentration_id uuid;
comment on column public.character_statuses.concentration_id is 'The caster''s ring of the concentration spell that this status hangs on (MGT3, #1002); a ring names itself. Null for every other status.';

-- 2. The opening ------------------------------------------------------------------------------------------------------

create table private.cast_openings (
  status_id uuid primary key,
  opened_in xid8 not null default pg_current_xact_id()
);
alter table private.cast_openings enable row level security;
revoke all on private.cast_openings from public, anon, authenticated;
comment on table private.cast_openings is 'The status that a cast is writing at this moment (MGT3, #1002); private.cast_statuses alone writes it, and leaves it empty.';

-- 3. What a pack says -------------------------------------------------------------------------------------------------

-- The entry of a kind and id that the campaign plays with: what players can read of it, or with `whole` the GM's hidden
-- part too. A spell and a class are read as players read them, so that a cast never tells what a pack keeps for the GM.
-- The order is private.condition_whole_in's: the GM's exception, an entry still in its pack, homebrew, the stack.
create function private.entry_in_play(campaign uuid, of_kind text, ref text, whole boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when whole then e.data || coalesce(x.data, '{}'::jsonb) else e.data end
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  left join public.campaign_pack_secrets s on s.id = cp.id
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = of_kind and e.pack_entry_id = ref
  left join public.library_entry_secrets x on x.id = e.id
  where cp.campaign_id = campaign
  order by coalesce(s.overrides ? (of_kind || ':' || ref), false) desc, e.removed, (p.kind = 'homebrew') desc,
    cp.priority desc, cp.pack_id::text
  limit 1;
$$;
revoke execute on function private.entry_in_play(uuid, text, text, boolean) from public, anon, authenticated;

-- Each value found at a path in what a pack wrote: as written (`plain`), and under each `byOption` on the way.
create function private.forms_at(data jsonb, path text[], is_plain boolean) returns table (plain boolean, value jsonb)
language plpgsql immutable set search_path = '' as $$
declare
  variant jsonb;
  has_options boolean := jsonb_typeof(data) = 'object' and jsonb_typeof(data -> 'byOption') = 'object';
begin
  if data is null or data = 'null'::jsonb then
    return;
  end if;
  if has_options then
    for variant in select e.value from jsonb_each(data -> 'byOption') e loop
      return query select f.plain, f.value from private.forms_at(variant, path, false) f;
    end loop;
    if data ? 'default' then
      return query select f.plain, f.value from private.forms_at(data -> 'default', path, is_plain) f;
      return;
    end if;
  end if;
  if cardinality(path) = 0 then
    plain := is_plain;
    value := case when has_options then data - 'byOption' else data end;
    return next;
  elsif jsonb_typeof(data) = 'object' then
    return query select f.plain, f.value from private.forms_at(data -> path[1], path[2:], is_plain) f;
  end if;
end;
$$;
revoke execute on function private.forms_at(jsonb, text[], boolean) from public, anon, authenticated;

-- The same for an entry in play, with what each attached patch sets on it. A patch that players can't read is left out:
-- it must not be told by what a cast accepts. A patch that adds, multiplies, or changes a list sets no value to read.
create function private.entry_forms(campaign uuid, of_kind text, ref text, path text[]) returns table (plain boolean, value jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  whole jsonb := private.entry_in_play(campaign, of_kind, ref);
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
    select c.key, c.value as to_value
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
    -- A path that goes deeper than asked ("conditionId.reed-mage"): its value under the steps that are left.
    set_to := change.to_value;
    for i in reverse cardinality(steps)..shared + 1 loop
      set_to := jsonb_build_object(steps[i], set_to);
    end loop;
    return query select f.plain, f.value from private.forms_at(set_to, path[shared + 1:], false) f;
  end loop;
end;
$$;
revoke execute on function private.entry_forms(uuid, text, text, text[]) from public, anon, authenticated;

-- A spell's field may be keyed by class or list (07). The app's twin is forClass (firstSpells.ts).
create function private.for_class_keys(value jsonb, keys text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(
    (select value -> k.key from unnest(keys) with ordinality k(key, place)
     where jsonb_typeof(value) = 'object' and value ? k.key order by k.place limit 1),
    value);
$$;
revoke execute on function private.for_class_keys(jsonb, text[]) from public, anon, authenticated;

-- A yes or no of a spell: as the pack writes it; or the device's word (`hint`), only where another form of the spell (an
-- option's, a patch's, the reversed way's) says that. Null when the pack says nothing.
create function private.spell_says(campaign uuid, spell text, keys text[], field text, hint boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  with said as (
    select f.plain, private.for_class_keys(f.value, keys) as value from private.entry_forms(campaign, 'spell', spell, array[field]) f
    union all
    select false, private.for_class_keys(f.value, keys) from private.entry_forms(campaign, 'spell', spell, array['reversed', field]) f
  )
  select case
    when exists (select 1 from said s where not s.plain and s.value = to_jsonb(hint)) then hint
    else (select (s.value #>> '{}')::boolean from said s where s.plain and jsonb_typeof(s.value) = 'boolean' limit 1)
  end;
$$;
revoke execute on function private.spell_says(uuid, text, text[], text, boolean) from public, anon, authenticated;

-- The keys a spell's fields are read by for a caster: its classes, then their spell lists (the app's `classKeys`).
create function private.caster_keys(caster uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  with held as (
    select a.campaign_id, c.value ->> 'classRef' as ref, c.ordinality as place
    from public.actors a
    cross join lateral jsonb_array_elements(case when jsonb_typeof(a.classes) = 'array' then a.classes else '[]'::jsonb end) with ordinality c
    where a.id = caster and c.value ->> 'classRef' is not null
  ), keys as (
    select h.ref as key, 0 as kind, h.place from held h
    union all
    select f.value #>> '{}', 1, h.place
    from held h cross join lateral private.entry_forms(h.campaign_id, 'class', h.ref, array['spellcasting', 'listId']) f
    where jsonb_typeof(f.value) = 'string'
  )
  select coalesce(array_agg(k.key order by k.kind, k.place), '{}') from keys k;
$$;
revoke execute on function private.caster_keys(uuid) from public, anon, authenticated;

-- 4. A power picked from a list ---------------------------------------------------------------------------------------

-- Whether a spell of the character's book, above level 0, is a power: a pick of its class's `spellcasting.known` at that
-- list level, ready without being prepared. And its uses a day: the spell's `usage` at the class level, else
-- `known.usesPerDay`, else null (no limit). Where forms of the pack differ, the highest limit (which option is on is not
-- known here). A spell that its lists hold at other levels only is no power, whatever level the device names.
create function private.power_of(caster uuid, spell text, spell_level integer, out is_power boolean, out per_day integer)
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
    select max(coalesce(private.whole_of(u.value -> 'times'), (
      select private.whole_of(r.value -> 'times')
      from jsonb_array_elements(case when jsonb_typeof(u.value -> 'byLevel') = 'array' then u.value -> 'byLevel' else '[]'::jsonb end) r
      where private.whole_of(r.value -> 'level') <= at_level and private.whole_of(r.value -> 'times') is not null
      order by private.whole_of(r.value -> 'level') desc limit 1)))
    into per_day
    from (
      select private.for_class_keys(f.value, private.caster_keys(caster)) as value
      from private.entry_forms(hero.campaign_id, 'spell', spell, array['usage']) f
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
revoke execute on function private.power_of(uuid, text, integer) from public, anon, authenticated;

-- 5. The statuses of a cast -------------------------------------------------------------------------------------------

-- The rings that are on a caster now.
create function private.rings_of(caster uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(s.id), '{}') from public.character_statuses s
  where s.actor_id = caster and s.concentration_id = s.id and s.ended_at is null and not s.undone;
$$;
revoke execute on function private.rings_of(uuid) from public, anon, authenticated;

-- The people a cast writes a status on: the caster, its targets, and with `ending` those of the rings it ends. In order.
create function private.cast_people(caster uuid, targets uuid[], ending boolean) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select array(
    select caster
    union select unnest(targets)
    union select s.actor_id from public.character_statuses s
      where ending and s.concentration_id = any (private.rings_of(caster)) and s.ended_at is null and not s.undone
    order by 1);
$$;
revoke execute on function private.cast_people(uuid, uuid[], boolean) from public, anon, authenticated;

-- Locks people's rows by id, so that two casts that cross wait for one another and never lock each other out. It also
-- holds each target in the party until the cast is written.
create function private.hold_people(people uuid[]) returns void
language sql volatile security definer set search_path = '' as $$
  select 1 from public.actors a where a.id = any (people) order by a.id for no key update;
$$;
revoke execute on function private.hold_people(uuid[]) from public, anon, authenticated;

-- Writes what a cast puts on people, and what it ends. Called by public.cast_spell alone, after its own checks and with
-- the people locked. `ring`: the caster's new ring for a concentration spell, else null.
create function private.cast_statuses(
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
    whole := private.entry_in_play(campaign, 'condition', condition, true);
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
          and (cardinality(private.patch_ids(p.data)) = 0 or condition = any (private.patch_ids(p.data)))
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
revoke execute on function private.cast_statuses(uuid, uuid, text, text[], uuid[], text, text, jsonb, boolean) from public, anon, authenticated;

-- 6. The cast ---------------------------------------------------------------------------------------------------------

drop function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean);

-- As in 20261226010240_db_2030_xp_and_spells_once.sql, plus:
--   * `targets` (people of the caster's party) and `condition_id` (the status the spell puts on them), with its length in
--     the form public.add_status takes; `cumulative`, `concentration` and `spell_name` are the device's reading of the
--     pack, taken only where the pack says so in one of its forms (options, patches, the reversed way);
--   * a concentration spell puts its ring on the caster, with nobody marked too, and ends the ring before it with its
--     statuses;
--   * a power picked from a list, above level 0, is cast up to the pack's own limit;
--   * a cast that put a status on someone is taken back in the Log alone, whole: giving back only the casting is refused;
--   * the owner's rights, after the same check of who may play the caster.
create function public.cast_spell(
  actor uuid,
  spell text,
  spell_level integer,
  change integer,
  uses_per_day integer default null,
  light_type text default null,
  light_name text default null,
  burn_seconds bigint default null,
  warn_seconds bigint default null,
  reversed boolean default false,
  targets uuid[] default null,
  condition_id text default null,
  timer_seconds bigint default null,
  timer_unit text default null,
  until_rest boolean default false,
  length_figures jsonb default null,
  cumulative boolean default null,
  concentration boolean default null,
  spell_name text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid;
  has_row boolean;
  ready jsonb;
  spent jsonb;
  cast_key text;
  times integer;
  at_will boolean := false;
  was integer;
  now_cast integer;
  light public.character_lights;
  kept bigint;
  snapshot jsonb;
  given public.character_lights;
  own_request text;
  own_type text;
  power record;
  campaign_of uuid;
  people uuid[] := array(select distinct t.id from unnest(cast_spell.targets) t(id) where t.id is not null);
  condition text := private.stock_trim(cast_spell.condition_id);
  figures jsonb := case when cast_spell.length_figures <> '{}'::jsonb then cast_spell.length_figures end;
  keys text[];
  ring_name text;
begin
  if spell is null or char_length(spell) not between 1 and 200 then
    raise exception 'Which spell?';
  end if;
  if spell_level is null or spell_level not between 0 and 99 then
    raise exception 'Which spell level?';
  end if;
  if cast_spell.reversed is null then
    raise exception 'Which way is the spell cast?';
  end if;
  if change is null or change not in (-1, 1) then
    raise exception 'A spell is cast, or given back, one at a time.';
  end if;
  if uses_per_day is not null and uses_per_day not between 1 and 99 then
    raise exception 'Uses a day must be a whole number from 1 to 99.';
  end if;
  if light_type is not null and (
    length(trim(light_type)) not between 1 and 200 or light_name is null or length(trim(light_name)) not between 1 and 200
  ) then
    raise exception 'Which light?';
  end if;
  if (cast_spell.burn_seconds is not null and cast_spell.burn_seconds < 1) or (cast_spell.warn_seconds is not null and cast_spell.warn_seconds < 0) then
    raise exception 'A light burns for a whole amount of time above 0.';
  end if;
  if cardinality(people) > 0 and change = -1 then
    raise exception 'Who a spell goes on is said when it is cast.';
  end if;
  if cardinality(people) > 50 then
    raise exception 'Who is it on?';
  end if;
  -- The length, in the shape public.add_status takes.
  if cast_spell.timer_seconds is not null and (cast_spell.timer_seconds < 1 or cast_spell.timer_seconds > 3153600000) then
    raise exception 'A timer runs for a whole amount of time above 0.';
  end if;
  if char_length(private.stock_trim(cast_spell.timer_unit)) > 40 then
    raise exception 'A timer''s unit is a word of up to 40 characters.';
  end if;
  if cast_spell.length_figures is not null and (
    jsonb_typeof(cast_spell.length_figures) <> 'object'
    or exists (
      select 1 from jsonb_each(case when jsonb_typeof(cast_spell.length_figures) = 'object' then cast_spell.length_figures else '{}'::jsonb end) f
      where f.key not in ('level', 'spellLevel', 'roll')
        or case
          when jsonb_typeof(f.value) = 'number' then (f.value)::numeric <> trunc((f.value)::numeric) or (f.value)::numeric not between 1 and 9999
          else true
        end
    )
  ) then
    raise exception 'The length''s figures are whole numbers from 1 to 9999.';
  end if;
  if figures is not null and cast_spell.timer_seconds is null then
    raise exception 'Only a timed status keeps the figures of its length.';
  end if;
  select a.campaign_id into campaign from public.actors a where a.id = actor;
  if campaign is null or not private.may_play(campaign, actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  campaign_of := campaign;
  -- A repeat of this call changes nothing and gives back the castings as they are.
  if cardinality(private.request_targets('character_play')) > 0 or cardinality(private.request_targets('character_statuses')) > 0 then
    select p.spells_cast into spent from public.character_play p where p.actor_id = actor;
    return spent;
  end if;
  if change = 1 then
    keys := private.caster_keys(actor);
    if coalesce(private.spell_says(campaign, spell, keys, 'concentration', cast_spell.concentration), false)
      or exists (
        select 1 from private.entry_forms(campaign, 'spell', spell, array['duration']) f
        where private.for_class_keys(f.value, keys) = '"concentration"'::jsonb and (f.plain or cast_spell.concentration)
      ) then
      -- The ring is named after the spell: the device's name only where it is the reversed way's own.
      select left(coalesce(
        (select n.name from (
          select private.for_class_keys(f.value, keys) #>> '{}' as name from private.entry_forms(campaign, 'spell', spell, array['reversedName']) f
          union all
          select private.for_class_keys(f.value, keys) #>> '{}' from private.entry_forms(campaign, 'spell', spell, array['reversed', 'name']) f
        ) n where trim(n.name) = trim(cast_spell.spell_name) limit 1),
        nullif(trim(private.entry_in_play(campaign, 'spell', spell) ->> 'name'), ''),
        spell), 80) into ring_name;
    end if;
    -- The lock order: the people first, by id. A cast that puts nothing on anyone locks as before.
    if cardinality(people) > 0 or ring_name is not null then
      perform private.hold_people(private.cast_people(actor, people, ring_name is not null));
    end if;
  elsif exists (
    -- The newest cast of this spell that still stands put a status on someone that is still on.
    select 1 from (
      select e.request_id, e.actor_user_id from public.events e
      where e.campaign_id = campaign_of and e.target_table = 'character_play' and e.target_id = actor
        and e.type = 'character.castSpell' and e.request_id is not null and not private.event_undone(e.id)
        and coalesce((e.after -> 'spells_cast' ->> ((case when cast_spell.reversed then '~' else '' end) || spell_level || ':' || spell))::integer, 0)
          > coalesce((e.before -> 'spells_cast' ->> ((case when cast_spell.reversed then '~' else '' end) || spell_level || ':' || spell))::integer, 0)
      order by e.seq desc limit 1
    ) c
    join public.events x on x.request_id = c.request_id and x.actor_user_id is not distinct from c.actor_user_id
      and x.target_table = 'character_statuses' and x.type = 'character.castSpell'
    join public.character_statuses s on s.id = x.target_id and s.ended_at is null and not s.undone
  ) then
    raise exception 'That spell put a status on someone. Take the cast back in the Log.';
  end if;
  select true, p.prepared, p.spells_cast into has_row, ready, spent from public.character_play p where p.actor_id = actor for update;
  -- The reversed way's castings are kept apart, under "~<level>:<spell>" (MP-1, ruling of 17 Dec 2026).
  cast_key := case when cast_spell.reversed then '~' else '' end || spell_level::text || ':' || spell;
  select count(*) into times from jsonb_array_elements(coalesce(ready, '[]'::jsonb)) r
    where r ->> 'spell' = spell and r -> 'level' = to_jsonb(spell_level)
      and coalesce(r -> 'reversed' = 'true'::jsonb, false) = cast_spell.reversed;
  -- Not ready, at level 0, and in the book: an always-ready cantrip (SB-1).
  if times = 0 and spell_level = 0 and not cast_spell.reversed and exists (
    select 1 from public.actors a where a.id = actor and jsonb_typeof(a.spell_book) = 'array' and a.spell_book ? spell
  ) then
    at_will := true;
    times := coalesce(uses_per_day, 999);
  end if;
  -- Not ready, above level 0: a power picked from a list, up to the limit its pack gives (MGT3). The device's is not read.
  if times = 0 and spell_level > 0 and not cast_spell.reversed then
    select * into power from private.power_of(actor, spell, spell_level);
    if power.is_power then
      at_will := true;
      uses_per_day := power.per_day;
      times := coalesce(power.per_day, 999);
    end if;
  end if;
  if uses_per_day is not null and spell_level <> 0 and not at_will then
    raise exception 'Only a level 0 spell has uses a day.';
  end if;
  if times = 0 then
    raise exception 'That spell isn''t ready.';
  end if;
  -- A count left over from a ready list (or a limit) that has since shrunk counts as all of them spent.
  was := least(coalesce((spent ->> cast_key)::integer, 0), times);
  now_cast := was + change;
  -- At will with no uses a day: never refused for a count.
  if at_will and uses_per_day is null then
    now_cast := least(now_cast, 999);
  end if;
  if now_cast > times then
    raise exception 'Every casting of that spell is spent.';
  end if;
  if now_cast < 0 then
    raise exception 'That spell hasn''t been cast.';
  end if;
  -- No play row yet (an always-ready caster who never prepared): made empty, apart from the cast, on a line of its own
  -- (a request of the database's own, no command's name), so the cast's own lines are changes only and its Undo from
  -- the log puts them back (fix 1). The settings are put back as they were before the cast is written.
  if has_row is null then
    own_request := coalesce(current_setting('grimoire.request_id', true), '');
    own_type := coalesce(current_setting('grimoire.event_type', true), '');
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    perform set_config('grimoire.event_type', 'character_play.insert', true);
    insert into public.character_play (actor_id, campaign_id) values (actor, campaign) on conflict (actor_id) do nothing;
    perform set_config('grimoire.request_id', own_request, true);
    perform set_config('grimoire.event_type', own_type, true);
  end if;
  update public.character_play p
    set spells_cast = case when now_cast = 0 then p.spells_cast - cast_key else jsonb_set(p.spells_cast, array[cast_key], to_jsonb(now_cast)) end
    where p.actor_id = actor
    returning p.spells_cast into spent;

  -- The light (MG6). A cast with a light lights the caster's light from the spell.
  if change = 1 and light_type is not null then
    light := private.light_of(actor);
    select * into light from public.character_lights l where l.id = light.id for update;
    -- The light lit before keeps its time: what it had left when lit, else the time a put-out light kept.
    kept := case
      when light.lit_at is not null then
        case when light.burn_seconds is null then null
          else greatest(1, light.lit_at + light.burn_seconds - private.clock_now(light.campaign_id)) end
      else light.left_seconds end;
    if light.line_id is not null and kept is not null then
      update public.inventory_lines l set fuel_left_seconds = kept
      where l.id = light.line_id and l.fuel_left_seconds is distinct from kept;
    end if;
    -- The light as it was, for the cast's Undo: one cast back, and the one before it (no deeper).
    snapshot := to_jsonb(light) - array['id', 'actor_id', 'campaign_id', 'version', 'created_at', 'updated_at', 'before_cast'];
    snapshot := snapshot || jsonb_build_object('kept', kept, 'before_cast', light.before_cast - 'before_cast');
    update public.character_lights l
    set line_id = null, spell_id = spell, type_id = trim(light_type), name = trim(light_name),
      lit_at = private.clock_now(l.campaign_id), burn_seconds = cast_spell.burn_seconds, full_seconds = cast_spell.burn_seconds,
      warn_seconds = cast_spell.warn_seconds, left_seconds = null, consumed = false, fuel_item = null, keep_lit = false,
      out_at = null, before_cast = snapshot
    where l.id = light.id;
  end if;

  -- Its Undo: while the light is still that spell's, the light before it comes back (if still carried, fix 7).
  if change = -1 then
    select * into light from public.character_lights l where l.actor_id = actor for update;
    if light.id is not null and light.spell_id = spell and light.line_id is null and light.before_cast is not null then
      given := private.light_given_back(light, light.before_cast);
      update public.character_lights l
      set line_id = given.line_id, spell_id = given.spell_id, type_id = given.type_id, name = given.name,
        lit_at = given.lit_at, burn_seconds = given.burn_seconds, full_seconds = given.full_seconds,
        warn_seconds = given.warn_seconds, left_seconds = given.left_seconds, consumed = given.consumed,
        fuel_item = given.fuel_item, keep_lit = given.keep_lit, out_at = given.out_at, before_cast = given.before_cast
      where l.id = light.id;
      -- The row holds the light's time again: its line keeps none. A light that did not come back leaves its line's
      -- kept time where the cast put it.
      if given.line_id is not null then
        update public.inventory_lines l set fuel_left_seconds = null
        where l.id = given.line_id and l.fuel_left_seconds is not null;
      end if;
    end if;
  end if;
  -- The statuses, last: nothing above waits for a lock on them.
  if change = 1 and (cardinality(people) > 0 or ring_name is not null) then
    perform private.cast_statuses(campaign, actor, spell, keys, people, condition, ring_name,
      jsonb_build_object('seconds', cast_spell.timer_seconds,
        'unit', case when cast_spell.timer_seconds is not null then nullif(private.stock_trim(cast_spell.timer_unit), '') end,
        'figures', figures, 'untilRest', coalesce(cast_spell.until_rest, false)),
      private.spell_says(campaign, spell, keys, 'cumulative', cast_spell.cumulative));
  end if;
  return spent;
end;
$$;

revoke execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean, uuid[], text, bigint, text, boolean, jsonb, boolean, boolean, text) from public, anon;
grant execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean, uuid[], text, bigint, text, boolean, jsonb, boolean, boolean, text) to authenticated, service_role;

-- 7. The rules of a status, with the one opening ----------------------------------------------------------------------

-- As in 20261226000110_audit_10_status_rules_every_column.sql, plus the opening and the line before it.
create or replace function private.status_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  as_gm boolean := private.is_gm(new.campaign_id);
  by_command boolean := nullif(current_setting('grimoire.status_command', true), '') is not null
    or nullif(current_setting('grimoire.reverting', true), '') is not null;
  -- What a direct write may change: the row's own bookkeeping.
  free constant text[] := array['updated_at', 'version'];
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  -- The one opening (MGT3): this very status, being written by a cast in this transaction. Not a setting: a row that no
  -- signed-in role can write or read.
  by_cast boolean := not as_gm and exists (
    select 1 from private.cast_openings o where o.status_id = new.id and o.opened_in = pg_current_xact_id()
  );
begin
  if tg_op = 'UPDATE' and (new.actor_id is distinct from old.actor_id or new.campaign_id is distinct from old.campaign_id) then
    raise exception 'That can''t be changed.';
  end if;
  if tg_op = 'INSERT' and not as_gm and (select auth.uid()) is not null and not reverting and not by_cast then
    raise exception 'Only the GM gives a status.' using errcode = '42501';
  end if;
  -- A player reaches another's status through that opening or an Undo of their own cast, and by no command.
  if tg_op = 'UPDATE' and not as_gm and (select auth.uid()) is not null and not reverting and not by_cast
    and not private.may_play(new.campaign_id, new.actor_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not as_gm and not by_cast and (
    (new.secret and (tg_op = 'INSERT' or not old.secret))
    or (new.source = 'rest' and (tg_op = 'INSERT' or old.source <> 'rest'))
  ) then
    raise exception 'Only the GM can do that.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and not as_gm and not by_command and not by_cast and (to_jsonb(new) - free) is distinct from (to_jsonb(old) - free) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.status_rules() from public, anon, authenticated;

-- 8. The Undo of a cast, by its caster -------------------------------------------------------------------------------

-- Whether a cast of this person wrote the status (put it on, started it again or ended it).
create function private.status_of_my_cast(status uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.target_id = status and e.target_table = 'character_statuses' and e.type = 'character.castSpell'
      and e.actor_user_id = (select auth.uid()) and private.is_member(e.campaign_id)
  );
$$;
revoke execute on function private.status_of_my_cast(uuid) from public, anon;
grant execute on function private.status_of_my_cast(uuid) to authenticated, service_role;

create policy "character statuses: a cast's Undo, by its caster" on public.character_statuses
  for update to authenticated using (private.status_of_my_cast(id)) with check (private.status_of_my_cast(id));

-- The statuses a cast made are marked undone by its Undo, never removed (hard rule 4).
insert into public.undoable_makings (name) values ('character.castSpell');
