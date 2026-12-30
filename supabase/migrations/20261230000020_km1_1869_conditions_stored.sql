-- KM1 (#1869, PKT1 of docs/specs/pack-tab.md): a thing keeps its conditions (bent, broken, a hole in it). Data and logic only.
--
-- What it changes, plainly.
--   1. A new column, public.inventory_lines.conditions: a list, oldest first, empty for every line already in play. A
--      condition of the setting rules is {"id", "name"} (the pack's id, and its name for the log and for a pack taken off
--      since); one a person wrote is {"id", "custom": true, "name", "words"}, its id made here. At most 20 on a thing.
--      Whoever reads the line reads it.
--   2. Two functions the app calls. public.mark_condition puts one on a thing: the owner of who carries it, or the GM; in
--      the Party stash the GM alone. On part of a stack, that part becomes a line of its own in the same change. Marked a
--      second time, a condition gives its place to its `next`. public.end_condition takes one away; when the last goes, the
--      thing joins its stack again.
--   3. Nobody writes the column any other way: a trigger lets through those two, a split (the part keeps the stack's
--      conditions) and an Undo.
--   4. A line with a condition joins no stack, and none joins it (private.stack_joinable).
--   5. The Undo of a mark on part of a stack puts the part back (private.undo_marked_part, from public.undo_request). The
--      Undo of an end that joined a stack makes the line again, as a drop's does (public.undoable_deletions).
--   6. The Undo of a split is refused once the conditions of the stack it came from changed (private.split_stack_changed).
--   7. The screens' shared read of the lines carries the column (private.scene_part_inventory_lines).
-- Deletes data: a line whose last condition ends is merged into its stack and removed, and a marked part is removed by its
--   Undo; the log keeps a full copy of each (Deletion exceptions 8 and 4, docs/09-decisions-log.md; the spec's PKT1).
-- Drops and renames nothing. No read rule changes.
--
-- builds on: private.stack_joinable from 20261121120000_q2_stacks_join.sql
-- builds on: public.split_inventory_line from 20261211160000_fix_1047_repeat_overlap_everywhere.sql
-- builds on: private.split_stack_changed from 20261220100000_pack10b_fix5_1034_split_stack_changed.sql
-- builds on: public.undo_request from 20261226021553_m6_1662_group_rest.sql
-- builds on: private.scene_part_inventory_lines from 20261207083500_perf_727_shared_reader_parts.sql

-- 1. The column -----------------------------------------------------------------------------------------------------------

alter table public.inventory_lines add column conditions jsonb not null default '[]'::jsonb;
alter table public.inventory_lines add constraint inventory_lines_conditions_list
  check (case when jsonb_typeof(conditions) = 'array' then jsonb_array_length(conditions) <= 20 else false end);

insert into public.logged_commands (name, level, gm_only) values
  ('inventory.markCondition', 'simple', false),
  ('inventory.endCondition', 'simple', false);
-- A mark may make a line (part of a stack); an end may remove one (it joined its stack).
insert into public.undoable_makings (name) values ('inventory.markCondition');
insert into public.undoable_deletions (name) values ('inventory.endCondition');

-- Who writes the column. `grimoire.conditions` names the one line public.mark_condition or public.end_condition is changing;
-- a device can't set it, as it can't set the marks of a split or an Undo. An Undo of a line logged before this column was
-- there brings none: the line has none.
create function private.guard_conditions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  splitting text := nullif(current_setting('grimoire.splitting', true), '');
begin
  if tg_op = 'INSERT' then
    new.conditions := coalesce(new.conditions, '[]'::jsonb);
    if new.conditions = '[]'::jsonb then
      return new;
    end if;
  elsif new.conditions is not distinct from old.conditions then
    return new;
  end if;
  if (select auth.uid()) is null
    or nullif(current_setting('grimoire.reverting', true), '') is not null
    or nullif(current_setting('grimoire.conditions', true), '') = new.id::text
    or (tg_op = 'INSERT' and splitting is not null
        and new.conditions = (select l.conditions from public.inventory_lines l where l.id::text = splitting)) then
    return new;
  end if;
  raise exception 'You don''t have permission to do that.' using errcode = '42501';
end;
$$;
revoke execute on function private.guard_conditions() from public, anon, authenticated;

create trigger guard_conditions before insert or update on public.inventory_lines
  for each row execute function private.guard_conditions();

-- 2. What stands apart, and what a split keeps ------------------------------------------------------------------------------

-- As in 20261121120000_q2_stacks_join.sql, plus the conditions.
create or replace function private.stack_joinable(line public.inventory_lines, moving boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select line.id is not null
    and line.approval = 'approved'
    and (moving or not line.equipped)
    and line.given_to is null
    and not line.charges_hidden and line.charges_left is null and line.charges_used = 0
    and not (coalesce(line.item_data, '{}'::jsonb) ? 'charges')
    and not line.needs_fuel and line.fuel_left_seconds is null
    -- KM1: a thing with a condition stands by itself.
    and line.conditions = '[]'::jsonb
    and not exists (
      select 1 from public.character_lights c
      where c.line_id = line.id and (c.lit_at is not null or c.left_seconds is not null)
    )
$$;

-- As in 20261211160000_fix_1047_repeat_overlap_everywhere.sql, plus the conditions.
create or replace function public.split_inventory_line(line uuid, how_many integer, seen_version integer default null)
returns uuid
language plpgsql set search_path = '' as $$
declare
  source public.inventory_lines;
  made uuid := private.made_by_request('inventory_lines');
begin
  if made is not null then
    return made;
  end if;
  select * into source from public.inventory_lines l where l.id = line for update;
  if source.id is null then
    raise exception 'That item isn''t there any more.';
  end if;
  if seen_version is not null and seen_version <> source.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if how_many is null or how_many < 1 or how_many >= source.qty then
    raise exception 'How many must be a whole number from 1 to %.', source.qty - 1;
  end if;
  perform set_config('grimoire.splitting', source.id::text, true);
  update public.inventory_lines set qty = source.qty - how_many where id = source.id;
  insert into public.inventory_lines (
    campaign_id, actor_id, location_id, library_entry_id, name, category, weight_coin, slots, stack, per_units,
    qty, how_got, cost, notes, item_data, source_pack_id, source_entry_id, charges_hidden, approval,
    identified, appears_as, noticed, revealed_fields, conditions)
  values (
    source.campaign_id, source.actor_id, source.location_id, null, source.name, source.category, source.weight_coin,
    source.slots, source.stack, source.per_units, how_many,
    case when source.how_got = 'given' and not private.is_gm(source.campaign_id) then 'found' else source.how_got end,
    source.cost, source.notes, source.item_data, source.source_pack_id, source.source_entry_id, source.charges_hidden,
    source.approval, source.identified, source.appears_as, source.noticed, source.revealed_fields, source.conditions)
  returning id into made;
  perform set_config('grimoire.splitting', '', true);
  return made;
end;
$$;

-- As in 20261220100000_pack10b_fix5_1034_split_stack_changed.sql, plus the conditions: a part does not go back into a stack
-- that was marked since.
create or replace function private.split_stack_changed(made_by uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  made public.events;
  split_end bigint;
begin
  select * into made from public.events e where e.id = made_by;
  if made.id is null or made.target_table <> 'inventory_lines' or made.before is not null or made.request_id is null
    or not private.is_member(made.campaign_id)
    or not (private.is_gm(made.campaign_id) or made.actor_user_id = (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select max(e.seq) into split_end from public.events e
  where e.campaign_id = made.campaign_id and e.request_id = made.request_id
    and e.actor_user_id is not distinct from made.actor_user_id;
  return exists (
    select 1
    from public.events s
    join public.events c on c.campaign_id = s.campaign_id and c.target_table = 'inventory_lines' and c.target_id = s.target_id
    where s.campaign_id = made.campaign_id and s.request_id = made.request_id
      and s.actor_user_id is not distinct from made.actor_user_id
      and s.target_table = 'inventory_lines' and s.target_id <> made.target_id
      and s.before ? 'qty' and s.after ? 'qty' and (s.after ->> 'qty')::integer < (s.before ->> 'qty')::integer
      and c.seq > split_end
      and (coalesce(c.before, '{}'::jsonb) ?| array['name', 'identified', 'category', 'item_data', 'revealed_fields',
             'charges_hidden', 'appears_as', 'noticed', 'conditions']
        or coalesce(c.after, '{}'::jsonb) ?| array['name', 'identified', 'category', 'item_data', 'revealed_fields',
             'charges_hidden', 'appears_as', 'noticed', 'conditions'])
      and not private.event_undone(c.id)
      and not (c.reverts_event_id is not null and exists (
        select 1 from public.events o where o.id = c.reverts_event_id and o.seq > split_end))
  );
end;
$$;

-- 3. The two commands -------------------------------------------------------------------------------------------------------

-- Who may mark a thing: the GM, or the owner of the character that carries it. Not a player in the Party stash (B1, 100-P18).
create function private.may_mark_thing(line public.inventory_lines) returns boolean
language sql stable security definer set search_path = '' as $$
  select line.id is not null and (private.is_gm(line.campaign_id)
    or (line.actor_id is not null and private.may_change_carrier(line.campaign_id, line.actor_id, null)))
$$;
revoke execute on function private.may_mark_thing(public.inventory_lines) from public, anon, authenticated;

-- A condition the setting rules offer for things (src/modules/inventory/thingConditions.ts, offeredThingConditions): its id,
-- name and `next`; null when there is none. The top of the stack wins (stack.ts, stackOrder), among those switched on. One
-- with a `gmOnly` list is offered to nobody: whoever reads the line would read it.
create function private.thing_condition(campaign uuid, condition_id text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when top.whole ->> 'appliesTo' = 'item' and top.name <> ''
      and coalesce(top.whole -> 'gmOnly', '[]'::jsonb) in ('[]'::jsonb, 'null'::jsonb, 'false'::jsonb)
    then jsonb_build_object('id', top.pack_entry_id, 'name', top.name,
      'next', case when jsonb_typeof(top.whole -> 'next') = 'string' then nullif(private.stock_trim(top.whole ->> 'next'), '') end) end
  from (
    select e.pack_entry_id, w.whole,
      left(private.stock_trim(private.plain_link_text(case when jsonb_typeof(w.whole -> 'name') = 'string' then w.whole ->> 'name' else '' end)), 200) as name
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'condition' and e.pack_entry_id = thing_condition.condition_id
    cross join lateral (select private.entry_whole(e.id) as whole) w
    where cp.campaign_id = thing_condition.campaign
      and private.entry_in_play(cp.campaign_id, e.id, (select private.choices_in_play(thing_condition.campaign)), false, true)
    order by p.kind = 'homebrew' desc, cp.priority desc, cp.pack_id
    limit 1
  ) top
$$;
revoke execute on function private.thing_condition(uuid, text) from public, anon, authenticated;

-- The stack a marked line was taken from (its mark's own lines in the log); null when it was not made so.
create function private.marked_off_from(line uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.target_id
  from public.events m
  join public.events s on s.campaign_id = m.campaign_id and s.request_id = m.request_id
    and s.actor_user_id is not distinct from m.actor_user_id
  where m.target_table = 'inventory_lines' and m.target_id = marked_off_from.line and m.before is null
    and m.type = 'inventory.markCondition'
    and s.target_table = 'inventory_lines' and s.target_id <> m.target_id
    and s.before ? 'qty' and s.after ? 'qty' and (s.after ->> 'qty')::integer < (s.before ->> 'qty')::integer
  order by m.seq desc
  limit 1
$$;
revoke execute on function private.marked_off_from(uuid) from public, anon, authenticated;

-- Puts a condition on `how_many` of a thing: one of the setting rules (`condition_id`), or one a person wrote (`custom_name`,
-- `custom_words`). Answers the line that has it: the thing, or the part split off it.
create function public.mark_condition(
  line uuid, how_many integer, condition_id text default null, custom_name text default null, custom_words text default null,
  seen_version integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  repeated record;
  thing public.inventory_lines;
  marked uuid := mark_condition.line;
  offered jsonb;
  adding jsonb;
  now_on jsonb;
  own_name text;
  own_words text;
begin
  select r.done, r.line into repeated from private.request_join_done() r;
  if repeated.done then
    return coalesce(private.made_by_request('inventory_lines'), mark_condition.line);
  end if;
  select l.* into thing from public.inventory_lines l where l.id = mark_condition.line for update;
  if not private.may_mark_thing(thing) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> thing.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if how_many is null or how_many < 1 or how_many > thing.qty then
    raise exception 'How many must be a whole number from 1 to %.', thing.qty;
  end if;
  now_on := thing.conditions;
  if condition_id is not null then
    offered := private.thing_condition(thing.campaign_id, condition_id);
    if offered is null then
      raise exception 'That condition isn''t one for things here.';
    end if;
    adding := offered - 'next';
    if exists (select 1 from jsonb_array_elements(now_on) c where c ->> 'id' = condition_id and not c ? 'custom') then
      -- Marked again: the next one takes its place, once.
      adding := case when offered ->> 'next' <> condition_id then private.thing_condition(thing.campaign_id, offered ->> 'next') - 'next' end;
      if adding is null then
        raise exception 'It has that condition already.';
      end if;
      select coalesce(jsonb_agg(case when c.value ->> 'id' = condition_id and not c.value ? 'custom' then adding else c.value end order by c.at), '[]'::jsonb)
      into now_on
      from jsonb_array_elements(now_on) with ordinality c(value, at)
      where c.value ->> 'id' is distinct from adding ->> 'id' or c.value ? 'custom';
    else
      now_on := now_on || jsonb_build_array(adding);
    end if;
  else
    own_name := private.stock_trim(private.plain_link_text(coalesce(custom_name, '')));
    own_words := private.stock_trim(private.plain_link_text(coalesce(custom_words, '')));
    if char_length(own_name) not between 1 and 60 then
      raise exception 'A condition''s name is 1 to 60 characters.';
    end if;
    if char_length(own_words) > 500 then
      raise exception 'A condition''s words are 500 characters at most.';
    end if;
    now_on := now_on || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'custom', true, 'name', own_name, 'words', own_words));
  end if;
  if jsonb_array_length(now_on) > 20 then
    raise exception 'A thing has 20 conditions at most.';
  end if;
  if how_many < thing.qty then
    marked := public.split_inventory_line(thing.id, how_many, seen_version);
  end if;
  perform set_config('grimoire.conditions', marked::text, true);
  update public.inventory_lines l set conditions = now_on where l.id = marked;
  perform set_config('grimoire.conditions', '', true);
  return marked;
end;
$$;
revoke execute on function public.mark_condition(uuid, integer, text, text, text, integer) from public, anon;
grant execute on function public.mark_condition(uuid, integer, text, text, text, integer) to authenticated, service_role;

-- Takes a condition away (`condition_id`: its id on the line). With none left, the thing joins its stack again: the one its
-- mark took it from, else one that would take it if it were moved there (public.move_into_stack), in the same place. It
-- stays by itself while it is worn or in hand, holds something, or is anything else that never joins. Answers the line it
-- is now.
create function public.end_condition(line uuid, condition_id text, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  repeated record;
  thing public.inventory_lines;
  stack public.inventory_lines;
  came_from uuid;
  left_on jsonb;
begin
  select r.done, r.line into repeated from private.request_join_done() r;
  if repeated.done then
    return coalesce(repeated.line, end_condition.line);
  end if;
  select l.* into thing from public.inventory_lines l where l.id = end_condition.line for update;
  if not private.may_mark_thing(thing) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(c.value order by c.at), '[]'::jsonb) into left_on
  from jsonb_array_elements(thing.conditions) with ordinality c(value, at)
  where c.value ->> 'id' is distinct from condition_id;
  if (seen_version is not null and seen_version <> thing.version) or left_on = thing.conditions then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  perform set_config('grimoire.conditions', thing.id::text, true);
  update public.inventory_lines l set conditions = left_on where l.id = thing.id returning l.* into thing;
  perform set_config('grimoire.conditions', '', true);
  if not private.stack_joinable(thing) or exists (select 1 from public.inventory_lines c where c.container_line_id = thing.id) then
    return thing.id;
  end if;
  came_from := private.marked_off_from(thing.id);
  select l.* into stack from public.inventory_lines l
  where l.campaign_id = thing.campaign_id and l.actor_id is not distinct from thing.actor_id
    and l.location_id is not distinct from thing.location_id and l.container_line_id is not distinct from thing.container_line_id
    and l.id <> thing.id
    and private.same_stack_name(l.name, thing.name)
    and l.base_armour_id is not distinct from thing.base_armour_id
    and private.stack_joinable(l)
    and private.same_face(l, thing)
    and (l.id = came_from or (
      (thing.library_entry_id is not null or thing.source_pack_id is not null)
      and (l.stack > 1 or l.per_units > 1) and (thing.stack > 1 or thing.per_units > 1)
      and (l.actor_id is null or exists (select 1 from public.actors a where a.id = l.actor_id and a.approval = 'approved'))
    ))
  order by (l.id = came_from) desc nulls last, l.created_at, l.id
  limit 1
  for update;
  if stack.id is null then
    return thing.id;
  end if;
  update public.inventory_lines l set qty = stack.qty + thing.qty where l.id = stack.id;
  -- The units counted for XP go with the treasure (lu-3).
  perform private.move_counted(thing.id, stack.id, thing.qty);
  delete from public.inventory_lines l where l.id = thing.id;
  return stack.id;
end;
$$;
revoke execute on function public.end_condition(uuid, text, integer) from public, anon;
grant execute on function public.end_condition(uuid, text, integer) to authenticated, service_role;

-- 4. Undo of a mark on part of a stack ---------------------------------------------------------------------------------------

-- The log line that made the part, for any line of the mark's own change; null when the whole thing was marked.
create function private.marked_part_of(event_id uuid) returns uuid
language sql stable security invoker set search_path = '' as $$
  select m.id
  from public.events p
  join public.events m on m.campaign_id = p.campaign_id and m.request_id = p.request_id
    and m.actor_user_id is not distinct from p.actor_user_id
  where p.id = event_id and p.type = 'inventory.markCondition'
    and m.target_table = 'inventory_lines' and m.before is null and m.after is not null
  limit 1
$$;
revoke execute on function private.marked_part_of(uuid) from public, anon;
grant execute on function private.marked_part_of(uuid) to authenticated, service_role;

-- The part goes and its count is the stack's again, while both stand as the mark left them. Security definer, as
-- private.unsplit_line: only the GM or whoever marked it, who may still mark it now.
create function private.undo_marked_part(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  made public.events;
  counted public.events;
  part public.inventory_lines;
  stack public.inventory_lines;
  expected jsonb;
begin
  perform set_config('grimoire.came_back', '', true);
  perform set_config('grimoire.used', '', true);
  select e.* into made from public.events e where e.id = private.marked_part_of(event_id);
  if made.id is null or not private.is_member(made.campaign_id)
    or not (private.is_gm(made.campaign_id) or made.actor_user_id = (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select e.* into counted from public.events e
  where e.campaign_id = made.campaign_id and e.request_id = made.request_id
    and e.actor_user_id is not distinct from made.actor_user_id
    and e.target_table = 'inventory_lines' and e.target_id <> made.target_id and e.before ? 'qty';
  -- Locked in one order, the stack first, as the mark locks them.
  select l.* into stack from public.inventory_lines l where l.id = counted.target_id for update;
  select l.* into part from public.inventory_lines l where l.id = made.target_id for update;
  if exists (select 1 from public.events r where r.reverts_event_id = made.id) then
    raise exception 'That was already undone.';
  end if;
  select jsonb_object_agg(k.key, k.value) into expected from (
    select distinct on (kv.key) kv.key, kv.value
    from public.events e, jsonb_each(e.after) kv
    where e.campaign_id = made.campaign_id and e.request_id = made.request_id
      and e.actor_user_id is not distinct from made.actor_user_id
      and e.target_table = 'inventory_lines' and e.target_id = made.target_id
    order by kv.key, e.seq desc
  ) k;
  if part.id is null or stack.id is null
    or stack.qty <> (counted.after ->> 'qty')::integer
    or stack.actor_id is distinct from part.actor_id or stack.location_id is distinct from part.location_id
    or exists (select 1 from jsonb_each(expected) x where x.key <> 'updated_at' and (to_jsonb(part) -> x.key) is distinct from x.value)
    or exists (select 1 from public.inventory_lines c where c.container_line_id = part.id)
    or exists (select 1 from public.character_lights c where c.line_id = part.id and c.lit_at is not null) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if not private.may_mark_thing(part) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.split_stack_changed(made.id) then
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  perform set_config('grimoire.reverting', made.id::text, true);
  delete from public.inventory_lines l where l.id = part.id;
  perform set_config('grimoire.reverting', counted.id::text, true);
  update public.inventory_lines l set qty = (counted.before ->> 'qty')::integer where l.id = stack.id;
  perform set_config('grimoire.reverting', '', true);
end;
$$;
revoke execute on function private.undo_marked_part(uuid) from public, anon;
grant execute on function private.undo_marked_part(uuid) to authenticated, service_role;

-- As in 20261226021553_m6_1662_group_rest.sql, plus one branch: a mark on part of a stack.
create or replace function public.undo_request(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
begin
  -- Only an entry this person can see (the events reading rule applies here).
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Fix 4: a line of the action is now the GM's (a hide, or a tell undone, since): the player's Undo would act on part
  -- of it, losing or doubling things. The GM reads every line, so the GM's Undo runs as before. Fix 5: a player who is
  -- not the action's author is refused as every branch below refuses one, saying nothing of that line.
  if not private.is_gm(picked.campaign_id) and private.request_has_gm_only_line(event_id) then
    if picked.actor_user_id is distinct from (select auth.uid()) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  if picked.type = 'stash.divide' and picked.reverts_event_id is null then
    perform private.undo_divide(event_id);
  elsif picked.type = 'inventory.markCondition' and picked.reverts_event_id is null and private.marked_part_of(event_id) is not null then
    perform private.undo_marked_part(event_id);
  elsif private.is_gm(picked.campaign_id) then
    perform private.undo_as_gm(event_id);
  elsif picked.type = 'travel.forceMarch' and picked.target_table = 'travel_groups' and picked.audience = 'group' then
    perform private.undo_own_march(event_id);
  elsif picked.type = 'rest.answerGroup' and picked.reverts_event_id is null then
    perform private.undo_group_rest(event_id);
  elsif picked.target_table = 'purses' and picked.type in ('purse.spend', 'purse.give', 'purse.take') then
    perform private.undo_coin_as_author(event_id);
  else
    perform private.undo_body(event_id);
  end if;
end;
$$;

-- 5. The screens' read of the lines ------------------------------------------------------------------------------------------

-- As in 20261207083500_perf_727_shared_reader_parts.sql, plus the conditions.
create or replace function private.scene_part_inventory_lines(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'campaign_id', l.campaign_id, 'actor_id', l.actor_id, 'location_id', l.location_id,
    'library_entry_id', l.library_entry_id, 'name', l.name, 'category', l.category, 'weight_coin', l.weight_coin,
    'slots', l.slots, 'stack', l.stack, 'qty', l.qty, 'container_line_id', l.container_line_id, 'equipped', l.equipped,
    'how_got', l.how_got, 'cost', l.cost, 'notes', l.notes, 'item_data', l.item_data, 'source_pack_id', l.source_pack_id,
    'source_entry_id', l.source_entry_id, 'charges_left', l.charges_left, 'charges_hidden', l.charges_hidden,
    'charges_used', l.charges_used, 'spent_shown', l.spent_shown, 'pinned', l.pinned, 'at_hand_hidden', l.at_hand_hidden,
    'approval', l.approval, 'per_units', l.per_units, 'version', l.version, 'base_armour_id', l.base_armour_id,
    'needs_fuel', l.needs_fuel, 'fuel_left_seconds', l.fuel_left_seconds, 'mode_id', l.mode_id, 'identified', l.identified,
    'appears_as', l.appears_as, 'noticed', l.noticed, 'revealed_fields', l.revealed_fields,
    'conditions', l.conditions
  ) order by l.created_at), '[]'::jsonb)
  from public.inventory_lines l where l.campaign_id = campaign;
$$;
