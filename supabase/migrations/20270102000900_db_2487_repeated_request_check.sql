-- #2487: a repeated request gets the same access check as the first.
--   Each function here looks first whether the same request came before, and then gives back the earlier answer. That
--   answer now gets the check of who calls too, asked of the row it holds. Only who calls is asked again, never the
--   state: a late repeat still gets its answer.
-- Only the repeated answer changes. The first answer, what is saved, the signatures and the grants stay as they were.
-- Adds one private function. Drops, renames and deletes nothing; changes no row of play and no read rule.
-- builds on: public.open_camp from 20261227000035_scene_n10_no_camp_beside_night.sql
-- builds on: public.add_camp_fuel from 20261103160000_m5b_4_camp.sql
-- builds on: public.cook_at_camp from 20261103160000_m5b_4_camp.sql
-- builds on: public.camp_talk from 20261103160000_m5b_4_camp.sql
-- builds on: public.eat_at_camp from 20261103160000_m5b_4_camp.sql
-- builds on: public.set_camp_watches from 20261103170000_m5b_4_camp_night.sql
-- builds on: public.camp_sleep from 20261103173000_m5b_4_camp_sleep_permission.sql
-- builds on: public.apply_activity from 20261225020000_fix_1588_find_shown_name.sql
-- builds on: public.request_sheet_change from 20261108210000_m5b_sheet_changes_guard.sql
-- builds on: public.answer_group_rest from 20261226021553_m6_1662_group_rest.sql
-- builds on: public.call_rest from 20261102330000_m5b_g6_rest_flow.sql
-- builds on: public.enter_lost_roll from 20261103110000_m5b_1_travel.sql
-- builds on: public.force_march from 20261103180000_m5b_4_force_march_rest_at_camp.sql
-- builds on: public.send_hook from 20261113230000_dec_12b_send_hook_same_words.sql
-- builds on: public.give_rumour from 20261226021628_scene_2087_rumours_of_every_pack.sql
-- builds on: public.set_shop_stock from 20261115110000_dec_3_w12_shop_stock.sql
-- builds on: public.call_scene_vote from 20270102000560_votes_2495_any_player_calls.sql
-- builds on: public.send_scene_suggestion from 20261226021606_fix_2018_suggestion_readers_and_times.sql
-- builds on: public.switch_character from 20261229000050_player_1827_switch_request.sql
-- builds on: public.put_picture_away from 20261226021551_m3_1664_shown_picture.sql
-- builds on: public.write_player_notes from 20261226021543_m7_1658_put_away_archive_notes.sql
-- builds on: private.mark_for_me from 20261226021607_m12_1796_trap_state.sql

-- 1. Camp --------------------------------------------------------------------------------------------------------------

create or replace function public.open_camp(campaign uuid, group_no integer, day integer, quick boolean default false,
  fire_type_id text default null, fire_name text default null, fuel_item text default null)
returns public.camps
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camps');
  trip uuid;
  cmp public.camps;
begin
  if made is not null then
    select * into cmp from public.camps c where c.id = made;
    if cmp.id is null or not (private.is_gm(cmp.campaign_id) or private.in_my_group(cmp.campaign_id, cmp.group_number)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return cmp;
  end if;
  if not (private.is_gm(campaign) or private.in_my_group(campaign, group_no)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  trip := private.expedition_under_way(campaign);
  if trip is null then
    raise exception 'Start an expedition first.';
  end if;
  if day is null or day < 0 then
    raise exception 'Which day is it?';
  end if;
  perform private.lock_nights(campaign);
  select * into cmp from public.camps c
  where c.expedition_id = trip and c.group_number = group_no and c.day = open_camp.day and not c.undone;
  if cmp.id is not null then
    return cmp;
  end if;
  if private.is_gm(campaign) and (private.standing_night(campaign, group_no)).id is not null then
    raise exception 'The party rests until morning. End the night, or put it away.';
  end if;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camps (campaign_id, expedition_id, group_number, day, quick, fire_type_id, fire_name, fuel_item)
  values (campaign, trip, group_no, day, coalesce(quick, false), nullif(left(trim(fire_type_id), 200), ''),
    nullif(left(trim(fire_name), 200), ''), nullif(left(trim(fuel_item), 200), ''))
  returning * into cmp;
  perform set_config('grimoire.camp_write', '', true);
  return cmp;
end;
$$;

-- The entry an earlier copy of this request made, for whoever may still act for its character in its camp's group.
create function private.camp_entry_again(made uuid) returns public.camp_entries
language plpgsql volatile security definer set search_path = '' as $$
declare
  entry public.camp_entries;
begin
  select * into entry from public.camp_entries e where e.id = made;
  if entry.id is null or not (
    private.is_gm(entry.campaign_id)
    or (private.in_my_group(entry.campaign_id, entry.group_number) and private.may_play(entry.campaign_id, entry.actor_id))
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return entry;
end;
$$;
revoke execute on function private.camp_entry_again(uuid) from public, anon, authenticated;

create or replace function public.add_camp_fuel(camp uuid, actor uuid, line uuid, qty integer, seconds_each bigint)
returns public.camp_entries
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camp_entries');
  cmp public.camps;
  wood public.inventory_lines;
  entry public.camp_entries;
begin
  if made is not null then
    return private.camp_entry_again(made);
  end if;
  cmp := private.camp_for_me(camp);
  perform private.camp_actor(cmp, actor);
  if cmp.fuel_item is null then
    raise exception 'This camp has no campfire.';
  end if;
  if seconds_each is null or seconds_each < 0 or seconds_each > 100000000 then
    raise exception 'How long a bundle burns must be a whole number of seconds.';
  end if;
  select * into wood from public.inventory_lines l where l.id = line;
  if wood.id is null or wood.source_entry_id is distinct from cmp.fuel_item then
    raise exception 'That isn''t firewood.';
  end if;
  wood := private.use_up_line(actor, line, qty);
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camp_entries (camp_id, campaign_id, group_number, kind, actor_id, qty, seconds, at, line_id, food_name)
  values (cmp.id, cmp.campaign_id, cmp.group_number, 'fuel', actor, qty, qty * seconds_each, private.clock_now(cmp.campaign_id),
    wood.id, left(wood.name, 200))
  returning * into entry;
  perform set_config('grimoire.camp_write', '', true);
  return entry;
end;
$$;

create or replace function public.cook_at_camp(camp uuid, cook uuid, ingredients jsonb, portions integer)
returns public.camp_entries
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camp_entries');
  cmp public.camps;
  used public.inventory_lines;
  item jsonb;
  said jsonb := '[]'::jsonb;
  entry public.camp_entries;
begin
  if made is not null then
    return private.camp_entry_again(made);
  end if;
  cmp := private.camp_for_me(camp);
  perform private.camp_actor(cmp, cook);
  if portions is null or portions < 0 or portions > 1000 then
    raise exception 'How many portions must be a whole number, 0 or more.';
  end if;
  if ingredients is null or jsonb_typeof(ingredients) <> 'array' or jsonb_array_length(ingredients) = 0 then
    raise exception 'Pick what to cook.';
  end if;
  for item in select * from jsonb_array_elements(ingredients) loop
    used := private.use_up_line(cook, (item ->> 'line')::uuid, (item ->> 'qty')::integer);
    said := said || jsonb_build_object('line', used.id, 'name', used.name, 'qty', (item ->> 'qty')::integer);
  end loop;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camp_entries (camp_id, campaign_id, group_number, kind, actor_id, qty, at, detail)
  values (cmp.id, cmp.campaign_id, cmp.group_number, 'cook', cook, portions, private.clock_now(cmp.campaign_id), said)
  returning * into entry;
  perform set_config('grimoire.camp_write', '', true);
  return entry;
end;
$$;

create or replace function public.camp_talk(camp uuid, actor uuid, outcome text)
returns public.camp_entries
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camp_entries');
  cmp public.camps;
  entry public.camp_entries;
begin
  if made is not null then
    return private.camp_entry_again(made);
  end if;
  cmp := private.camp_for_me(camp);
  perform private.camp_actor(cmp, actor);
  if outcome is null or outcome not in ('worked', 'failed') then
    raise exception 'Say how it went.';
  end if;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camp_entries (camp_id, campaign_id, group_number, kind, actor_id, at, outcome)
  values (cmp.id, cmp.campaign_id, cmp.group_number, 'talk', actor, private.clock_now(cmp.campaign_id), outcome)
  returning * into entry;
  perform set_config('grimoire.camp_write', '', true);
  return entry;
end;
$$;

create or replace function public.eat_at_camp(camp uuid, actor uuid, from_pot boolean, line uuid default null)
returns public.camp_entries
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camp_entries');
  cmp public.camps;
  food public.inventory_lines;
  kind_of text;
  entry public.camp_entries;
begin
  if made is not null then
    return private.camp_entry_again(made);
  end if;
  cmp := private.camp_for_me(camp);
  perform private.camp_actor(cmp, actor);
  if exists (select 1 from public.camp_entries e where e.camp_id = cmp.id and e.kind = 'meal' and e.actor_id = actor and not e.undone) then
    raise exception 'They have eaten already.';
  end if;
  if coalesce(from_pot, false) then
    if (select coalesce(sum(e.qty), 0) from public.camp_entries e where e.camp_id = cmp.id and e.kind = 'cook' and not e.undone)
      <= (select count(*) from public.camp_entries e where e.camp_id = cmp.id and e.kind = 'meal' and e.from_pot and not e.undone) then
      raise exception 'The pot is empty.';
    end if;
  else
    if line is null then
      raise exception 'Pick what they eat.';
    end if;
    food := private.use_up_line(actor, line, 1);
    kind_of := case when food.item_data ->> 'food' in ('cooked', 'fresh', 'preserved') then food.item_data ->> 'food' end;
  end if;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camp_entries (camp_id, campaign_id, group_number, kind, actor_id, qty, at, line_id, food_name, food_kind, from_pot)
  values (cmp.id, cmp.campaign_id, cmp.group_number, 'meal', actor, 1, private.clock_now(cmp.campaign_id),
    food.id, case when food.id is null then null else left(food.name, 200) end,
    case when coalesce(from_pot, false) then 'cooked' else kind_of end, coalesce(from_pot, false))
  returning * into entry;
  perform set_config('grimoire.camp_write', '', true);
  return entry;
end;
$$;

create or replace function public.set_camp_watches(camp uuid, actor uuid, watches jsonb)
returns public.camp_entries
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camp_entries');
  cmp public.camps;
  one jsonb;
  who text;
  seen uuid[] := '{}';
  entry public.camp_entries;
begin
  if made is not null then
    return private.camp_entry_again(made);
  end if;
  cmp := private.camp_for_me(camp);
  perform private.camp_actor(cmp, actor);
  if watches is null or jsonb_typeof(watches) <> 'array' or jsonb_array_length(watches) > 24 then
    raise exception 'The watches must be a list.';
  end if;
  for one in select * from jsonb_array_elements(watches) loop
    if jsonb_typeof(one) <> 'array' or jsonb_array_length(one) not between 1 and 3 then
      raise exception 'Each watch holds 1 to 3 characters.';
    end if;
    for who in select * from jsonb_array_elements_text(one) loop
      if not private.actor_in_group(cmp.campaign_id, cmp.group_number, who::uuid) or who::uuid = any (seen) then
        raise exception 'Each watch is the group''s own characters, each once.';
      end if;
      seen := seen || who::uuid;
    end loop;
  end loop;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camp_entries (camp_id, campaign_id, group_number, kind, actor_id, at, detail)
  values (cmp.id, cmp.campaign_id, cmp.group_number, 'watches', actor, private.clock_now(cmp.campaign_id), watches)
  returning * into entry;
  perform set_config('grimoire.camp_write', '', true);
  return entry;
end;
$$;

create or replace function public.camp_sleep(camp uuid, actor uuid, difficulty text default null, roll text default null, outcome text default null)
returns public.camp_entries
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('camp_entries');
  cmp public.camps;
  entry public.camp_entries;
begin
  if made is not null then
    return private.camp_entry_again(made);
  end if;
  cmp := private.camp_for_me(camp);
  perform private.camp_actor(cmp, actor);
  if nullif(trim(coalesce(difficulty, '')), '') is not null and not private.is_gm(cmp.campaign_id) then
    raise exception 'Only the GM changes how hard sleep is.' using errcode = '42501';
  end if;
  if outcome is not null and outcome not in ('good', 'bad') then
    raise exception 'Say how they slept.';
  end if;
  if nullif(trim(coalesce(difficulty, '')), '') is null and outcome is null then
    raise exception 'Say how they slept.';
  end if;
  perform set_config('grimoire.camp_write', 'on', true);
  insert into public.camp_entries (camp_id, campaign_id, group_number, kind, actor_id, at, outcome, detail)
  values (cmp.id, cmp.campaign_id, cmp.group_number, 'sleep', actor, private.clock_now(cmp.campaign_id), outcome,
    jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('difficulty', nullif(left(trim(coalesce(difficulty, '')), 200), ''),
      'roll', nullif(left(trim(coalesce(roll, '')), 40), '')))))
  returning * into entry;
  perform set_config('grimoire.camp_write', '', true);
  return entry;
end;
$$;

-- 2. Activities, travel and rest ----------------------------------------------------------------------------------------

create or replace function public.apply_activity(
  campaign uuid, group_no integer, activity_id text, activity_name text, actors uuid[], finder uuid,
  rolls jsonb, outcome text, spend integer,
  yield_entry uuid default null, yield_name text default null, yield_category text default '', yield_weight integer default null,
  yield_slots integer default null, yield_stack integer default 1, yield_qty integer default 0
)
returns public.activity_runs
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('activity_runs');
  run public.activity_runs;
  trip uuid;
  row_now public.travel_groups;
  line_id uuid;
  shown_name text;
  who uuid;
begin
  if made is not null then
    select * into run from public.activity_runs r where r.id = made;
    -- ac-1 with it: an activity one character does is asked of their player.
    if run.id is null or not (private.is_gm(run.campaign_id) or (
      private.in_my_group(run.campaign_id, run.group_number)
      and (private.activity_who(run.campaign_id, run.activity_id) <> 'one'
        or not exists (select 1 from unnest(run.actor_ids || run.finder_id) w where w is not null and not private.actor_is_mine(w)))
    )) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return run;
  end if;
  if not (private.is_gm(campaign) or private.in_my_group(campaign, group_no)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  trip := private.expedition_under_way(campaign);
  if trip is null then
    raise exception 'Start an expedition first.';
  end if;
  if actors is null or cardinality(actors) = 0 then
    raise exception 'Pick who''s acting.';
  end if;
  foreach who in array actors loop
    if not private.actor_in_group(campaign, group_no, who) then
      raise exception 'Everyone acting must be in the group.';
    end if;
  end loop;
  -- ac-1: in an activity one character does, a player acts and finds only with their own characters and hirelings.
  if not private.is_gm(campaign) and private.activity_who(campaign, activity_id) = 'one' then
    foreach who in array actors loop
      if not private.actor_is_mine(who) then
        raise exception 'You don''t have permission to do that.' using errcode = '42501';
      end if;
    end loop;
    if finder is not null and not private.actor_is_mine(finder) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
  end if;
  if outcome is null or outcome not in ('worked', 'failed', 'done') then
    raise exception 'Say how it went.';
  end if;
  if spend is null or spend < 0 or spend > 100000 then
    raise exception 'A whole number of points, 0 or more, is needed.';
  end if;
  if coalesce(yield_qty, 0) < 0 or coalesce(yield_qty, 0) > 100000 then
    raise exception 'How many must be a whole number, 0 or more.';
  end if;
  if coalesce(yield_qty, 0) > 0 then
    if finder is null or not (finder = any (actors)) then
      raise exception 'The finder must be one of those acting.';
    end if;
    if yield_entry is null or yield_name is null or length(trim(yield_name)) = 0 then
      raise exception 'That item isn''t in the setting rules.';
    end if;
    -- #1588: an entry that is gone has no face to name the find by, only the device's word for it.
    if not exists (select 1 from public.library_entries e where e.id = yield_entry) then
      raise exception 'That item isn''t in the setting rules.';
    end if;
    line_id := gen_random_uuid();
  end if;
  if spend > 0 then
    row_now := private.travel_row(campaign, group_no);
  end if;

  -- #1588: the find first. The line's own rule (private.copy_item_details) names it as the pack shows it, and the run
  -- takes that name, never the one the device sent.
  if line_id is not null then
    insert into public.inventory_lines (id, campaign_id, actor_id, library_entry_id, name, category, weight_coin, slots, stack, item_data, qty, how_got)
    values (line_id, campaign, finder, yield_entry, left(trim(yield_name), 200), coalesce(yield_category, ''), yield_weight, yield_slots,
      greatest(1, coalesce(yield_stack, 1)), '{}'::jsonb, yield_qty, 'found')
    returning name into shown_name;
  end if;

  insert into public.activity_runs (
    campaign_id, expedition_id, group_number, travel_group_id, day, activity_id, activity_name, actor_ids, rolls, outcome,
    spent, finder_id, yield_line_id, yield_name, yield_qty
  ) values (
    campaign, trip, group_no, row_now.id, row_now.day, left(trim(activity_id), 200), left(trim(activity_name), 200), actors,
    coalesce(rolls, '[]'::jsonb), outcome, spend, case when line_id is null then null else finder end, line_id,
    shown_name, case when line_id is null then 0 else yield_qty end
  ) returning * into run;

  if spend > 0 then
    update public.travel_groups t set spent = least(100000, t.spent + spend) where t.id = row_now.id;
  end if;
  return run;
end;
$$;

create or replace function public.force_march(campaign uuid, group_no integer, added integer, seen_version integer default null)
returns public.travel_groups
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('travel_groups');
  row_now public.travel_groups;
begin
  if cardinality(done) > 0 then
    select * into row_now from public.travel_groups t where t.id = done[1];
    if row_now.id is null or not (private.is_gm(row_now.campaign_id) or private.in_my_group(row_now.campaign_id, row_now.group_number)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return row_now;
  end if;
  if not (private.is_gm(campaign) or private.in_my_group(campaign, group_no)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if added is null or added < 0 or added > 100000 then
    raise exception 'A whole number of points, 0 or more, is needed.';
  end if;
  row_now := private.travel_row(campaign, group_no);
  update public.travel_groups t
  set total = t.total + added, forced = t.forced + 1, version = coalesce(seen_version, t.version)
  where t.id = row_now.id returning * into row_now;
  row_now := private.pay_owed(row_now, added);
  return row_now;
end;
$$;

create or replace function public.enter_lost_roll(lost uuid, roll text, seen_version integer default null)
returns public.group_lost
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('group_lost');
  row_now public.group_lost;
  roll_now text := nullif(trim(coalesce(roll, '')), '');
begin
  if cardinality(done) > 0 then
    select * into row_now from public.group_lost l where l.id = done[1];
    if row_now.id is null
      or not (private.is_gm(row_now.campaign_id) or (private.getting_lost_open(row_now.campaign_id) and private.in_my_group(row_now.campaign_id, row_now.group_number))) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return row_now;
  end if;
  select * into row_now from public.group_lost l where l.id = lost for update;
  if row_now.id is null
    or not (private.is_gm(row_now.campaign_id) or (private.getting_lost_open(row_now.campaign_id) and private.in_my_group(row_now.campaign_id, row_now.group_number))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if row_now.found_day is not null or row_now.undone then
    raise exception 'The group already found the way.';
  end if;
  if roll_now is null or length(roll_now) > 20 then
    raise exception 'What did the dice show?';
  end if;
  update public.group_lost l set roll = roll_now, roll_by = (select auth.uid()), version = coalesce(seen_version, l.version)
  where l.id = lost returning * into row_now;
  return row_now;
end;
$$;

create or replace function public.call_rest(actor uuid) returns setof public.character_rests
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('character_rests');
  campaign uuid;
  group_of integer;
  now_at bigint;
  touched uuid[];
begin
  if cardinality(done) > 0 then
    return query select r.* from public.character_rests r where r.id = any (done) and private.may_play(r.campaign_id, call_rest.actor);
    if not found then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return;
  end if;
  select a.campaign_id into campaign from public.actors a where a.id = actor and a.kind in ('pc', 'hireling');
  if campaign is null or not private.may_play(campaign, actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'Resting counts during an expedition. Start one first.';
  end if;
  now_at := private.clock_now(campaign);
  select coalesce((select m.group_number from public.party_group_members m where m.actor_id = actor), 1) into group_of;
  perform set_config('grimoire.rest_call', 'on', true);
  with mates as (
    select a.id from public.actors a
    left join public.party_group_members m on m.actor_id = a.id
    where a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
      and coalesce(m.group_number, 1) = group_of
  ), marked as (
    update public.character_rests r
    set called_at = now_at, called_by = actor,
        chosen_at = case when r.actor_id = actor then now_at else r.chosen_at end,
        pushing_at = case when r.actor_id = actor then null else r.pushing_at end
    where r.campaign_id = campaign and r.actor_id in (select id from mates)
    returning r.id
  )
  select coalesce(array_agg(id), '{}') into touched from marked;
  perform set_config('grimoire.rest_call', '', true);
  return query select r.* from public.character_rests r where r.id = any (touched);
end;
$$;

create or replace function public.answer_group_rest(campaign uuid, group_no integer, answer text) returns setof public.character_rests
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('character_rests');
  now_at bigint;
  mates uuid[];
  touched uuid[];
begin
  if cardinality(done) > 0 then
    -- The group's caller can change between two sends, so the repeat asks for the GM or someone of the group.
    return query select r.* from public.character_rests r
      where r.id = any (done) and (private.is_gm(r.campaign_id) or private.in_my_group(r.campaign_id, answer_group_rest.group_no));
    if not found then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return;
  end if;
  if not coalesce(
    private.is_gm(campaign) or (private.is_member(campaign) and private.scene_caller(campaign, group_no) = (select auth.uid())), false
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if answer is null or answer not in ('rest', 'push') then
    raise exception 'Rest, or push on?';
  end if;
  if not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'Resting counts during an expedition. Start one first.';
  end if;
  -- Locked in the order Next turn takes them, so two answers at once leave one, whole.
  select coalesce(array_agg(l.id), '{}') into mates from (
    select r.id from public.character_rests r
    join public.actors a on a.id = r.actor_id
    where r.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
      and coalesce((select m.group_number from public.party_group_members m where m.actor_id = a.id), 1) = group_no
    order by r.actor_id for update of r
  ) l;
  if cardinality(mates) = 0 then
    raise exception 'Nobody is in that group.';
  end if;
  now_at := private.clock_now(campaign);
  with answered as (
    update public.character_rests r
    set chosen_at = case when answer = 'rest' then now_at end,
        pushing_at = case when answer = 'push' then now_at end
    where r.id = any (mates) and case answer when 'rest' then r.chosen_at else r.pushing_at end is null
    returning r.id
  )
  select coalesce(array_agg(id), '{}') into touched from answered;
  return query select r.* from public.character_rests r where r.id = any (touched) order by r.actor_id;
end;
$$;

-- 3. The character sheet, and what the GM sends ---------------------------------------------------------------------------

create or replace function public.request_sheet_change(actor uuid, field text, label text, to_value integer)
returns public.sheet_changes
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('sheet_changes');
  change public.sheet_changes;
  who public.actors;
  before integer;
  raw jsonb;
begin
  if made is not null then
    select * into change from public.sheet_changes s where s.id = made;
    if change.id is null or not private.owns_actor_of(change.campaign_id, change.actor_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return change;
  end if;
  select * into who from public.actors a where a.id = actor;
  if who.id is null or who.owner_type <> 'user' or who.owner_user_id is distinct from (select auth.uid())
    or not private.is_member(who.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if who.approval <> 'approved' or who.status <> 'active' then
    raise exception 'Only a character in play asks the GM for a change.';
  end if;
  if to_value is null or to_value < 1 or to_value > 9999 then
    raise exception 'Ask for a whole number from 1 to 9999.';
  end if;
  if label is null or length(trim(label)) = 0 or length(trim(label)) > 80 then
    raise exception 'Say what the change is to.';
  end if;
  -- Changed: Max HP, the level, or one of the pack's scores whose field is in use (not hidden).
  if request_sheet_change.field = 'hpMax' then
    before := who.hp_max;
  elsif request_sheet_change.field = 'level' then
    before := who.level;
  elsif request_sheet_change.field = any (private.score_keys(who.campaign_id)) and exists (
    select 1 from public.field_definitions f
    where f.campaign_id = who.campaign_id and f.key = request_sheet_change.field and f.type = 'number' and not f.hidden
  ) then
    raw := who.fields -> request_sheet_change.field;
    before := case when jsonb_typeof(raw) = 'number' then (raw #>> '{}')::numeric::integer end;
  else
    raise exception 'That figure saves at once: only a score, Max HP or the level waits for the GM.';
  end if;
  if before is not distinct from to_value then
    raise exception 'That''s the figure already.';
  end if;
  update public.sheet_changes s set status = 'withdrawn'
  where s.actor_id = actor and s.field = request_sheet_change.field and s.status = 'waiting' and not s.undone;
  insert into public.sheet_changes (campaign_id, actor_id, requester_id, field, label, from_value, to_value)
  values (who.campaign_id, who.id, who.owner_user_id, request_sheet_change.field, trim(request_sheet_change.label), before, request_sheet_change.to_value)
  returning * into change;
  return change;
end;
$$;

create or replace function public.send_hook(campaign uuid, pack uuid, hook_key text, body text, pays text, to_actor uuid default null)
returns public.hook_sends
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('hook_sends');
  sent public.hook_sends;
  hook public.library_entries;
  who public.actors;
  -- A link's code never reaches a player (rp-11): the words and pays are kept with each link mark as its words only
  -- (private.plain_link_text, 20261113200000_players_never_get_link_ids.sql), whatever the device sent.
  words text := trim(private.plain_link_text(coalesce(send_hook.body, '')));
  paid text := trim(private.plain_link_text(coalesce(send_hook.pays, '')));
  named text;
  now_seconds bigint;
begin
  if made is not null then
    select * into sent from public.hook_sends s where s.id = made;
    if sent.id is null or not private.is_gm(sent.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return sent;
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select e.* into hook from public.library_entries e
  where e.pack_id = send_hook.pack and e.pack_entry_id = send_hook.hook_key and e.kind = 'adventureHook'
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = send_hook.campaign and cp.pack_id = e.pack_id);
  if hook.id is null then
    raise exception 'That call to adventure isn''t in an adventure this campaign uses.';
  end if;
  -- (a) and (b): the name as players will read it, its link marks as words.
  named := trim(private.plain_link_text(coalesce(hook.name, '')));
  if length(named) = 0 then
    raise exception 'This call to adventure has no name the players can read. It needs fixing in its pack.';
  end if;
  if length(named) > 200 then
    raise exception 'A call to adventure''s name is at most 200 characters.';
  end if;
  if to_actor is not null then
    select * into who from public.actors a where a.id = to_actor and a.campaign_id = send_hook.campaign;
    if who.id is null or who.kind <> 'pc' or who.approval <> 'approved' or who.status <> 'active'
      or who.owner_type <> 'user' or who.owner_user_id is null then
      raise exception 'Send it to a player''s character in play, or to the party.';
    end if;
  end if;
  if length(words) = 0 then
    raise exception 'Write the words to send.';
  end if;
  if length(words) > 4000 then
    raise exception 'The words are at most 4000 characters.';
  end if;
  if length(paid) > 500 then
    raise exception 'What it pays is at most 500 characters.';
  end if;
  if exists (
    select 1 from public.hook_sends s
    where s.campaign_id = send_hook.campaign and s.pack_id = send_hook.pack and s.hook_key = send_hook.hook_key
      and s.actor_id is not distinct from to_actor and not s.undone
  ) then
    raise exception 'It wasn''t sent again: % already has it. Nothing changed.',
      case when to_actor is null then 'the party' else who.name end;
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = send_hook.campaign;
  begin
    insert into public.hook_sends (campaign_id, pack_id, hook_key, actor_id, player_user_id, name, body, pays, clock_seconds)
    values (send_hook.campaign, send_hook.pack, send_hook.hook_key, to_actor, who.owner_user_id, named, words, paid, coalesce(now_seconds, 0))
    returning * into sent;
  exception when unique_violation then
    -- (c) A send of the same hook to the same hearer was written in the same moment: the same words as the check above.
    raise exception 'It wasn''t sent again: % already has it. Nothing changed.', case when to_actor is null then 'the party' else who.name end;
  end;
  return sent;
end;
$$;

create or replace function public.give_rumour(campaign uuid, pack uuid, table_key text, row_min integer, row_max integer, to_actor uuid default null)
returns public.hook_sends
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('hook_sends');
  sent public.hook_sends;
  tbl public.library_entries;
  found jsonb;
  who public.actors;
  words text;
  named text;
  row_key text;
  now_seconds bigint;
begin
  if made is not null then
    select * into sent from public.hook_sends s where s.id = made;
    if sent.id is null or not private.is_gm(sent.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return sent;
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select e.* into tbl from public.library_entries e
  where e.pack_id = give_rumour.pack and e.pack_entry_id = give_rumour.table_key and e.kind = 'table'
    and private.is_rumours_table(e.data)
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = give_rumour.campaign and cp.pack_id = e.pack_id);
  if tbl.id is null then
    raise exception 'That table of rumours isn''t in this campaign.';
  end if;
  -- The row by its range. Only its words are read: `truth` and `note` never are.
  select r into found
  from jsonb_array_elements(case when jsonb_typeof(tbl.data -> 'rows') = 'array' then tbl.data -> 'rows' else '[]'::jsonb end) r
  where jsonb_typeof(r) = 'object' and (r -> 'min') = to_jsonb(give_rumour.row_min) and (r -> 'max') = to_jsonb(give_rumour.row_max)
  limit 1;
  if found is null then
    raise exception 'That rumour isn''t in its table any more.';
  end if;
  words := trim(private.plain_link_text(coalesce(
    case when jsonb_typeof(found -> 'result') = 'string' then found ->> 'result' end,
    case when jsonb_typeof(found -> 'value') = 'string' then found ->> 'value' end,
    '')));
  if length(words) = 0 then
    raise exception 'This rumour has no words the players can read. It needs fixing in its pack.';
  end if;
  if length(words) > 4000 then
    raise exception 'The words are at most 4000 characters.';
  end if;
  named := 'A rumour';
  row_key := give_rumour.table_key || '#' || give_rumour.row_min || '-' || give_rumour.row_max;
  if length(row_key) > 200 then
    raise exception 'That table of rumours isn''t in this campaign.';
  end if;
  if to_actor is not null then
    select * into who from public.actors a where a.id = to_actor and a.campaign_id = give_rumour.campaign;
    if who.id is null or who.kind <> 'pc' or who.approval <> 'approved' or who.status <> 'active'
      or who.owner_type <> 'user' or who.owner_user_id is null then
      raise exception 'Send it to a player''s character in play, or to the party.';
    end if;
  end if;
  if exists (
    select 1 from public.hook_sends s
    where s.campaign_id = give_rumour.campaign and s.pack_id = give_rumour.pack and s.hook_key = row_key
      and s.actor_id is not distinct from to_actor and not s.undone
  ) then
    raise exception 'It wasn''t sent again: % already has it. Nothing changed.',
      case when to_actor is null then 'the party' else who.name end;
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = give_rumour.campaign;
  begin
    insert into public.hook_sends (campaign_id, pack_id, hook_key, actor_id, player_user_id, name, body, pays, clock_seconds, kind)
    values (give_rumour.campaign, give_rumour.pack, row_key, to_actor, who.owner_user_id, named, words, '', coalesce(now_seconds, 0), 'rumour')
    returning * into sent;
  exception when unique_violation then
    -- Two gives of the row to one hearer in the same moment: the same words as the check above.
    raise exception 'It wasn''t sent again: % already has it. Nothing changed.', case when to_actor is null then 'the party' else who.name end;
  end;
  return sent;
end;
$$;

create or replace function public.set_shop_stock(campaign uuid, service text, item text, on_day integer, answer text)
returns public.shop_stock
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('shop_stock');
  kept public.shop_stock;
begin
  if made is not null then
    select * into kept from public.shop_stock s where s.id = made;
    if kept.id is null or not private.is_gm(kept.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return kept;
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if set_shop_stock.answer is null or set_shop_stock.answer not in ('in', 'out') then
    raise exception 'Set it in stock or not in stock.';
  end if;
  if length(coalesce(service, '')) not between 1 and 200 or length(coalesce(item, '')) not between 1 and 200 then
    raise exception 'That shop or thing isn''t known.';
  end if;
  if on_day is null or on_day < 1 then
    raise exception 'That day isn''t on the campaign''s clock.';
  end if;
  update public.shop_stock s
  set answer = set_shop_stock.answer
  where s.campaign_id = campaign and s.service_id = service and s.item_id = item and s.day = on_day and not s.undone
  returning * into kept;
  if kept.id is not null then
    return kept;
  end if;
  begin
    insert into public.shop_stock (campaign_id, service_id, item_id, day, answer)
    values (campaign, service, item, on_day, set_shop_stock.answer)
    returning * into kept;
  exception when unique_violation then
    -- Two sets of the thing in the same moment: the later one changes the row the first made.
    update public.shop_stock s
    set answer = set_shop_stock.answer
    where s.campaign_id = campaign and s.service_id = service and s.item_id = item and s.day = on_day and not s.undone
    returning * into kept;
  end;
  return kept;
end;
$$;

-- 4. Votes, suggestions, the character in play, and a player's own marks and Notes ------------------------------------------

create or replace function public.call_scene_vote(campaign uuid, actor uuid default null) returns public.scene_votes
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  group_no integer;
  voters uuid[];
  made uuid;
  other public.scene_votes;
  called public.scene_votes;
  seconds integer := private.scene_vote_seconds(campaign);
begin
  select coalesce(m.group_number, 1) into group_no
  from public.campaigns c
  join public.actors a on a.campaign_id = c.id and a.id::text = coalesce(call_scene_vote.actor::text, c.settings ->> 'caller')
  left join public.party_group_members m on m.campaign_id = c.id and m.actor_id = a.id
  where c.id = campaign and a.owner_user_id = who
    and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active';
  if who is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception '%', case when call_scene_vote.actor is null then 'Only the caller can call a vote.' else 'You don''t have permission to do that.' end
      using errcode = '42501';
  end if;
  perform private.lock_scene_votes(campaign);
  made := private.made_by_request('scene_votes');
  if made is not null then
    select * into called from public.scene_votes v where v.id = made;
    if called.campaign_id is distinct from call_scene_vote.campaign then
      raise exception '%', case when call_scene_vote.actor is null then 'Only the caller can call a vote.' else 'You don''t have permission to do that.' end
        using errcode = '42501';
    end if;
    return called;
  end if;
  voters := private.scene_voters(campaign, group_no);
  for other in
    select * from public.scene_votes v
    where v.campaign_id = campaign and v.state = 'open' and not v.undone
      and (v.group_number = group_no or exists (select 1 from public.scene_ballots b where b.vote_id = v.id and b.player_user_id = who))
    order by v.created_at
  loop
    if other.paused_seconds is not null or clock_timestamp() < other.ends_at then
      raise exception 'A vote is open already.';
    end if;
    perform private.finish_scene_vote(other.id);
  end loop;
  insert into public.scene_votes (campaign_id, group_number, called_by, ends_at, length_seconds)
  values (campaign, group_no, who, clock_timestamp() + make_interval(secs => seconds), seconds)
  returning * into called;
  insert into public.scene_ballots (vote_id, campaign_id, player_user_id, choice)
  select called.id, campaign, v.voter, case when v.voter = who then 'yay' end from unnest(voters) v(voter);
  -- A player with nobody else to ask has voted already.
  if private.all_voted(called.id) then
    perform private.finish_scene_vote(called.id);
    select * into called from public.scene_votes v where v.id = called.id;
  end if;
  return called;
end;
$$;

create or replace function public.send_scene_suggestion(actor uuid, what jsonb) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  campaign uuid;
  group_no integer := private.scene_player_group(actor);
  calls uuid;
  kind text := what ->> 'kind';
  travel jsonb := '{}'::jsonb;
  made uuid;
  sent public.scene_suggestions;
  said_at timestamptz;
begin
  select a.campaign_id into campaign from public.actors a where a.id = send_scene_suggestion.actor and a.owner_user_id = who;
  if who is null or campaign is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_scene_suggestions(campaign);
  made := private.made_by_request('scene_suggestions');
  if made is not null then
    select * into sent from public.scene_suggestions s where s.id = made;
    if sent.campaign_id is distinct from campaign then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return sent;
  end if;
  if kind is null or kind not in ('rest', 'wait', 'travel')
    or (kind = 'rest' and coalesce(what ->> 'rest', '') not in ('due', 'morning'))
    or (kind = 'wait' and coalesce(what ->> 'wait', '') not in ('turn', 'hour', 'dusk', 'dawn')) then
    raise exception 'Suggest a rest, a wait or a way on.';
  end if;
  if kind = 'rest' and not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'You can suggest a rest only on an expedition.';
  end if;
  if kind = 'travel' then
    travel := private.suggested_travel(campaign, group_no, what);
  end if;
  said_at := clock_timestamp();
  update public.scene_suggestions s set ended_at = said_at, ended_by = 'replaced'
  where s.campaign_id = campaign and s.player_user_id = who and s.ended_at is null and not s.undone;
  calls := private.scene_caller(campaign, group_no);
  insert into public.scene_suggestions (campaign_id, player_user_id, actor_id, kind, rest_length, wait_for, route_id, way_by, grid_id, path, doors, feet, to_gm,
    created_at, updated_at)
  values (campaign, who, send_scene_suggestion.actor, kind, case when kind = 'rest' then what ->> 'rest' end, case when kind = 'wait' then what ->> 'wait' end,
    (travel ->> 'route')::uuid, travel ->> 'by', (travel ->> 'grid')::uuid, travel -> 'path', travel -> 'doors', (travel ->> 'feet')::integer,
    calls is null or calls = who, said_at, said_at)
  returning * into sent;
  return sent;
end;
$$;

create or replace function public.switch_character(campaign uuid, actor uuid) returns setof public.character_switches
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  mine public.members;
  who public.actors;
  trip public.expeditions;
  made uuid;
begin
  select * into mine from public.members m where m.campaign_id = campaign and m.user_id = me;
  if me is null or mine.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('character_switches');
  if made is not null then
    return query select * from public.character_switches s where s.id = made and s.campaign_id = switch_character.campaign;
    if not found then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return;
  end if;
  -- An expedition that is ending is waited for: then there is none, and the switch is at once.
  if mine.base_role = 'player' then
    select * into trip from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone for share;
  end if;
  if actor is not null then
    select * into who from public.actors a where a.id = switch_character.actor and a.campaign_id = campaign for share;
    if who.id is null or who.owner_type <> 'user' or who.owner_user_id is distinct from me or who.approval <> 'approved' or who.status = 'archived' then
      raise exception 'You can only switch to one of your own approved characters.' using errcode = '42501';
    end if;
  end if;
  perform private.lock_character_switches(campaign);
  select * into mine from public.members m where m.id = mine.id;
  if mine.active_actor_id is not distinct from actor then
    return;
  end if;
  if trip.id is null or (mine.active_actor_id is null and exists (
    -- The GM's own approval of this character since the expedition began, not undone.
    select 1 from public.events e
    join public.members g on g.campaign_id = e.campaign_id and g.user_id = e.actor_user_id and g.base_role = 'gm'
    where e.campaign_id = campaign and e.target_table = 'actors' and e.target_id = who.id and e.created_at >= trip.created_at
      and e.before is not null and e.after ->> 'approval' = 'approved' and e.reverts_event_id is null
      and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
  )) then
    update public.members m set active_actor_id = switch_character.actor where m.id = mine.id;
    return;
  end if;
  if actor is null then
    raise exception 'You keep your character until the expedition ends.';
  end if;
  if who.status = 'dead' then
    raise exception 'That character is dead.';
  end if;
  update public.character_switches s set status = 'replaced'
  where s.campaign_id = campaign and s.player_user_id = me and s.status = 'waiting' and not s.undone and s.actor_id <> who.id;
  -- Asked for already: that request goes on waiting.
  return query select * from public.character_switches s
    where s.campaign_id = campaign and s.player_user_id = me and s.status = 'waiting' and not s.undone;
  if found then
    return;
  end if;
  return query insert into public.character_switches (campaign_id, player_user_id, actor_id, expedition_id)
    values (campaign, me, who.id, trip.id) returning *;
end;
$$;

create or replace function public.put_picture_away(campaign uuid, players_copy uuid) returns public.picture_put_aways
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  made uuid;
  kept public.picture_put_aways;
begin
  if who is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('picture_put_aways');
  if made is not null then
    select * into kept from public.picture_put_aways p where p.id = made;
    if kept.campaign_id is distinct from put_picture_away.campaign then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return kept;
  end if;
  if not exists (
    select 1 from public.picture_shows s
    where s.campaign_id = campaign and s.asset_id = players_copy and s.shown and not s.undone and not s.replaced
      and private.in_my_group(campaign, s.group_number)
  ) then
    raise exception 'That picture isn''t shown to you now.';
  end if;
  insert into public.picture_put_aways (campaign_id, player_user_id, asset_id) values (campaign, who, players_copy)
  on conflict (asset_id, player_user_id) where not undone do nothing
  returning * into kept;
  if kept.id is null then
    select * into kept from public.picture_put_aways p where p.asset_id = players_copy and p.player_user_id = who and not p.undone;
  end if;
  return kept;
end;
$$;

create or replace function public.write_player_notes(campaign uuid, body text, was_version integer default null) returns public.player_notes
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  made uuid := private.made_by_request('player_notes');
  typed text := coalesce(write_player_notes.body, '');
  kept public.player_notes;
begin
  if who is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if length(typed) > 20000 then
    raise exception 'Your Notes are at most 20000 characters.';
  end if;
  if made is not null then
    select * into kept from public.player_notes n where n.id = made;
    if kept.campaign_id is distinct from write_player_notes.campaign then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return kept;
  end if;
  select * into kept from public.player_notes n
  where n.campaign_id = campaign and n.player_user_id = who and not n.undone for update;
  if kept.id is null then
    if was_version is not null then
      raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
    end if;
    begin
      insert into public.player_notes (campaign_id, player_user_id, body) values (campaign, who, typed) returning * into kept;
    exception when unique_violation then
      raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
    end;
    return kept;
  end if;
  if kept.body <> typed then
    update public.player_notes n set body = typed, version = was_version where n.id = kept.id returning * into kept;
  end if;
  return kept;
end;
$$;

create or replace function private.mark_for_me(campaign uuid, the_mark text, the_kind text, the_about text) returns public.player_marks
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  made uuid := private.made_by_request('player_marks');
  kept public.player_marks;
begin
  if who is null or not private.is_member(campaign) or private.is_gm(campaign)
    or (the_kind in ('hook', 'rumour') and not exists (
      select 1 from public.hook_sends s
      where s.id::text = the_about and s.campaign_id = campaign and s.kind = the_kind and not s.undone
        and (s.actor_id is null or s.player_user_id = who)
    ))
    or (the_kind = 'trap' and not exists (
      select 1 from public.trap_alerts a
      join public.trap_changes c on c.id = a.change_id and not c.undone
      where a.id::text = the_about and a.campaign_id = campaign and a.player_user_id = who
    )) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if made is not null then
    select * into kept from public.player_marks m where m.id = made;
    if kept.campaign_id is distinct from mark_for_me.campaign then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return kept;
  end if;
  insert into public.player_marks (campaign_id, player_user_id, mark, kind, about)
  values (campaign, who, the_mark, the_kind, the_about)
  on conflict (campaign_id, player_user_id, mark, kind, about) where not undone do nothing
  returning * into kept;
  if kept.id is null then
    select * into kept from public.player_marks m
    where m.campaign_id = campaign and m.player_user_id = who and m.mark = the_mark and m.kind = the_kind and m.about = the_about and not m.undone;
  end if;
  return kept;
end;
$$;
