-- Tiredness after a bad night (#2425; docs/specs/big-test-repairs.md, BT11; tsr-29).
--   * A condition that a bad night put on ends at that character's next good night, only where the pack's condition says
--     `"untilGoodRest": true`. A pack that does not say so: the condition stays until somebody takes it off.
--   * What is ended is what the nights put on, read from the log's own lines (night.slept), so no row says that it came
--     from a bad night (hard rule 5: a status row is read by all players). What the GM put on by hand stays.
--   * For who slept badly the GM says which effects "until rest" stay on. Without a word they end, as before.
--   * One Undo of the night puts all of it back, as before.
--
-- What it adds: private.night_marks.
-- What it replaces, each only to add to it, with the same arguments, answers and grants (nothing is dropped, renamed or
-- deleted; no stored row changes): private.night_result_ok, private.apply_rest_flow and public.end_night.

-- How many marks of a status the group's nights put on and have not taken off: 1 for putting it on, 1 for each stack or
-- level added, less what a good night or an Undo took back. 0 for one put on by hand, by a rest or by a spell. The GM's:
-- the lines are read past their own readers, so it answers nobody else.
create function private.night_marks(status uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, coalesce(sum(
    case when e.before is null then 1 else
      coalesce((e.after ->> 'stacks')::integer - (e.before ->> 'stacks')::integer, 0)
      + coalesce((e.after ->> 'level')::integer - (e.before ->> 'level')::integer, 0) end
  ), 0))::integer
  from public.events e
  where e.target_id = night_marks.status and e.target_table = 'character_statuses' and private.is_gm(e.campaign_id)
    and private.is_night_result(e.id);
$$;
revoke execute on function private.night_marks(uuid) from public, anon;
grant execute on function private.night_marks(uuid) to authenticated, service_role;

-- As there, and: `stays`, the ids of the statuses "until rest" that stay on for one who slept badly, and `bonusStays`,
-- true when their bonus hit points "until rest" stay.
-- builds on: private.night_result_ok from 20261226021555_m13_1804_group_nights.sql
create or replace function private.night_result_ok(part jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(part) is distinct from 'object' then false else
    part - array['actor', 'well', 'spells', 'uses', 'heal', 'conditions', 'stays', 'bonusStays'] = '{}'::jsonb
    and coalesce(part ->> 'actor', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and jsonb_typeof(part -> 'well') is not distinct from 'boolean'
    and (not part ? 'spells' or case when jsonb_typeof(part -> 'spells') <> 'object' then false else
      (part -> 'spells') - array['ready', 'chosen'] = '{}'::jsonb
      and private.night_spells_ok(part #> '{spells,ready}')
      and (not (part -> 'spells') ? 'chosen' or private.night_spells_ok(part #> '{spells,chosen}')) end)
    and (not part ? 'uses' or case when jsonb_typeof(part -> 'uses') <> 'array' then false else
      jsonb_array_length(part -> 'uses') between 1 and 200 and not exists (
        select 1 from jsonb_array_elements(part -> 'uses') u where jsonb_typeof(u) <> 'string' or char_length(u #>> '{}') not between 1 and 200
      ) end)
    and (not part ? 'heal' or (
      part -> 'well' = 'true'::jsonb and jsonb_typeof(part -> 'heal') = 'number' and (part ->> 'heal') ~ '^[1-9][0-9]{0,3}$'
    ))
    -- What stays on is a question for a bad sleeper alone.
    and (not part ? 'stays' or case when part -> 'well' <> 'false'::jsonb or jsonb_typeof(part -> 'stays') <> 'array' then false else
      jsonb_array_length(part -> 'stays') between 1 and 200 and not exists (
        select 1 from jsonb_array_elements(part -> 'stays') s where jsonb_typeof(s) <> 'string' or (s #>> '{}') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      ) end)
    and (not part ? 'bonusStays' or (part -> 'well' = 'false'::jsonb and part -> 'bonusStays' = 'true'::jsonb))
    and (not part ? 'conditions' or case when jsonb_typeof(part -> 'conditions') <> 'array' then false else
      jsonb_array_length(part -> 'conditions') between 1 and 5 and not exists (
        select 1 from jsonb_array_elements(part -> 'conditions') c
        where case when jsonb_typeof(c) <> 'object' then true else
          c - array['name', 'conditionId', 'icon', 'stacks', 'levels', 'note'] <> '{}'::jsonb
          or jsonb_typeof(c -> 'name') is distinct from 'string'
          or coalesce(jsonb_typeof(c -> 'conditionId'), 'null') not in ('string', 'null') or char_length(c ->> 'conditionId') > 200
          or coalesce(jsonb_typeof(c -> 'icon'), 'null') not in ('string', 'null') or char_length(c ->> 'icon') > 40
          or coalesce(jsonb_typeof(c -> 'stacks'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(c -> 'levels'), 'null') not in ('array', 'null')
          or coalesce(jsonb_typeof(c -> 'note'), 'null') not in ('string', 'null') or char_length(c ->> 'note') > 2000 end
      ) end)
  end;
$$;
revoke execute on function private.night_result_ok(jsonb) from public, anon;
grant execute on function private.night_result_ok(jsonb) to authenticated, service_role;

-- As there, and: during a night's end, what the GM said stays on is not ended.
-- builds on: private.apply_rest_flow from 20261226021634_scene_2106_night_keeps_rest_day.sql
create or replace function private.apply_rest_flow(campaign uuid, from_at bigint, rest jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  row_now public.character_rests;
  pushers uuid[] := '{}';
  wanted uuid[];
  cond jsonb := rest -> 'condition';
  due jsonb := rest -> 'nextDue';
  due_next jsonb;
  night boolean := coalesce(current_setting('grimoire.night_rest', true), '') = 'on';
  -- A night's end that names no next rest: the way of exploring goes by days, or has no rest rule. The countdown stands,
  -- with a called rest and its answer.
  counts_on boolean;
  -- What stays on for one who slept badly, as the GM answered: statuses by their id, bonus hit points by their character.
  stays jsonb := case when night and jsonb_typeof(rest -> 'stays') = 'array' then rest -> 'stays' else '[]'::jsonb end;
  bonus_stays jsonb := case when night and jsonb_typeof(rest -> 'bonusStays') = 'array' then rest -> 'bonusStays' else '[]'::jsonb end;
begin
  if from_at is null or rest is null or jsonb_typeof(rest -> 'actors') <> 'array' then
    return;
  end if;
  select coalesce(array_agg(value::uuid), '{}') into wanted from jsonb_array_elements_text(rest -> 'actors');
  if cardinality(wanted) = 0 then
    return;
  end if;
  if jsonb_typeof(due) = 'object'
    and jsonb_typeof(due -> 'at') = 'number' and (due ->> 'at') ~ '^[0-9]{1,15}$'
    and jsonb_typeof(due -> 'number') = 'number' and (due ->> 'number') ~ '^[0-9]{1,9}$'
    and jsonb_typeof(due -> 'unit') = 'string' and char_length(trim(due ->> 'unit')) between 1 and 40 then
    due_next := jsonb_build_object('at', (due ->> 'at')::bigint, 'unit', trim(due ->> 'unit'), 'number', (due ->> 'number')::integer);
  end if;
  counts_on := night and due_next is null;
  perform set_config('grimoire.event_type', case when night then 'night.rested' else 'rest.applied' end, true);
  for row_now in
    select * from public.character_rests r where r.campaign_id = campaign and r.actor_id = any (wanted) order by r.actor_id for update
  loop
    if row_now.chosen_at is not null or night then
      update public.character_rests r
      set rested_at = from_at, pushed_on_at = null,
          chosen_at = case when counts_on then r.chosen_at end, pushing_at = case when counts_on then r.pushing_at end,
          called_at = case when counts_on then r.called_at end, called_by = case when counts_on then r.called_by end,
          period_from = case when counts_on then r.period_from else from_at end, next_due = case when counts_on then r.next_due else due_next end
      where r.id = row_now.id;
      update public.character_statuses s set ended_at = from_at, end_reason = 'rested'
      where s.actor_id = row_now.actor_id and (s.source = 'rest' or s.until_rest) and s.ended_at is null and not s.undone
        and not stays ? s.id::text;
      -- The new step (pp-32): until-rest bonus hit points end with the rest, quietly (no toast; the rest's own line).
      update public.actors a
      set bonus_hp = null, bonus_hp_source = null, bonus_hp_until_rest = false, bonus_hp_ends_at = null
      where a.id = row_now.actor_id and a.bonus_hp_until_rest and not bonus_stays ? a.id::text;
    else
      update public.character_rests r
      set pushed_on_at = coalesce(r.pushed_on_at, from_at), pushing_at = null, period_from = from_at, called_at = null, called_by = null,
          next_due = due_next
      where r.id = row_now.id;
      pushers := pushers || row_now.actor_id;
    end if;
  end loop;
  if cardinality(pushers) > 0 and jsonb_typeof(cond) = 'object' and coalesce(trim(cond ->> 'name'), '') <> '' then
    perform public.add_status(
      campaign, pushers, cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
      coalesce((cond ->> 'stacks')::boolean, false),
      case when jsonb_typeof(cond -> 'levels') = 'array' then cond -> 'levels' end,
      null, null, false, cond ->> 'note', 'rest'
    );
  end if;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
revoke execute on function private.apply_rest_flow(uuid, bigint, jsonb) from public, anon;
grant execute on function private.apply_rest_flow(uuid, bigint, jsonb) to authenticated, service_role;

-- As there, and: `results` may say what stays on for a bad sleeper, and one who slept well loses what bad nights put on,
-- where the pack says so. Those lines are night.slept, so they are its player's and the GM's: another player is not told
-- who had slept badly.
-- builds on: public.end_night from 20261226021555_m13_1804_group_nights.sql
create or replace function public.end_night(campaign uuid, night uuid, seen_version integer, results jsonb, next_due jsonb default null, days jsonb default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  found public.group_nights;
  members uuid[];
  part jsonb;
  cond jsonb;
  who uuid;
  seen uuid[] := '{}';
  put_on uuid[];
  one uuid;
  uses text[];
  tired record;
begin
  if (select auth.uid()) is null or not private.is_gm(end_night.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_nights(end_night.campaign);
  select * into clock from public.campaign_clocks c where c.campaign_id = end_night.campaign for update;
  -- Asked of the night, which every end closes: the clock may not have moved.
  if private.repeated_request('group_nights', end_night.night) then
    return clock;
  end if;
  if end_night.seen_version is distinct from clock.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  select * into found from public.group_nights n where n.id = end_night.night and n.campaign_id = end_night.campaign;
  if found.id is null or found.id is distinct from (private.standing_night(found.campaign_id, found.group_number)).id then
    raise exception 'That night is over.';
  end if;
  members := private.night_members(end_night.campaign, found.group_number);
  if jsonb_typeof(end_night.results) is distinct from 'array'
    or coalesce(jsonb_typeof(end_night.days), 'array') <> 'array'
    or (end_night.next_due is not null and (
      jsonb_typeof(end_night.next_due) <> 'object' or end_night.next_due - array['at', 'unit', 'number'] <> '{}'::jsonb
      or coalesce(end_night.next_due ->> 'at', '') !~ '^[0-9]{1,15}$' or coalesce(end_night.next_due ->> 'number', '') !~ '^[0-9]{1,9}$'
      or char_length(trim(coalesce(end_night.next_due ->> 'unit', ''))) not between 1 and 40
    )) then
    raise exception 'That night can''t be read.';
  end if;
  for part in select e from jsonb_array_elements(end_night.results) e loop
    if not private.night_result_ok(part) then
      raise exception 'That night can''t be read.';
    end if;
    who := (part ->> 'actor')::uuid;
    if who = any (seen) or not who = any (members) then
      raise exception 'Somebody in that night isn''t in the group. Look at the Scene and try again.';
    end if;
    seen := seen || who;
  end loop;

  if found.ends_at > clock.seconds then
    clock := public.advance_clock(end_night.campaign, found.ends_at - clock.seconds, end_night.seen_version, null, end_night.days);
  else
    perform private.start_travel_days(end_night.campaign, end_night.days);
  end if;

  perform set_config('grimoire.night_rest', 'on', true);
  perform private.apply_rest_flow(end_night.campaign, clock.seconds, jsonb_build_object(
    'actors', to_jsonb(members), 'nextDue', end_night.next_due,
    'stays', (select coalesce(jsonb_agg(s), '[]'::jsonb) from jsonb_array_elements(end_night.results) e, jsonb_array_elements(e -> 'stays') s),
    'bonusStays', (select coalesce(jsonb_agg(e -> 'actor'), '[]'::jsonb) from jsonb_array_elements(end_night.results) e where e ? 'bonusStays')
  ));
  perform set_config('grimoire.night_rest', '', true);

  perform set_config('grimoire.event_type', 'night.slept', true);
  for part in select e from jsonb_array_elements(end_night.results) e order by e ->> 'actor' loop
    who := (part ->> 'actor')::uuid;
    if part ? 'spells' then
      -- No play row yet: made empty on a line of its own (a request of the database's own, no command's name), so the
      -- night's lines are changes only and its Undo puts them back (as public.cast_spell does). That line, too, is its
      -- player's and the GM's (private.log_audience reads grimoire.night_rest).
      if not exists (select 1 from public.character_play p where p.actor_id = who) then
        perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
        perform set_config('grimoire.event_type', 'character_play.insert', true);
        perform set_config('grimoire.night_rest', 'on', true);
        insert into public.character_play (actor_id, campaign_id) values (who, end_night.campaign) on conflict (actor_id) do nothing;
        perform set_config('grimoire.night_rest', '', true);
        perform set_config('grimoire.event_type', 'night.slept', true);
        perform set_config('grimoire.request_id', '', true);
      end if;
      perform public.set_spells(who, part #> '{spells,ready}', part #> '{spells,chosen}', '{}'::jsonb);
    end if;
    if part ? 'uses' then
      select array_agg(u.value) into uses from jsonb_array_elements_text(part -> 'uses') u;
      update public.character_play p set uses_spent = p.uses_spent - uses where p.actor_id = who and p.uses_spent ?| uses;
    end if;
    if part ? 'heal' then
      -- The one rule of healing (splitHpChange, src/modules/characters/hp.ts): with no most, the whole amount.
      update public.actors a set hp_current = least(a.hp_current + (part ->> 'heal')::integer, coalesce(a.hp_max, a.hp_current + (part ->> 'heal')::integer))
      where a.id = who and a.hp_current is not null and (a.hp_max is null or a.hp_current < a.hp_max);
    end if;
    put_on := '{}';
    if (part ->> 'well')::boolean then
      -- What bad nights put on, where the pack says that a good night ends it. The GM's own marks on the same status stay.
      for tired in
        select s.id, s.stacking, s.stacks, s.level, private.night_marks(s.id) as marks,
          case when s.stacking then s.stacks when s.levels is not null then coalesce(s.level, 0) + 1 else 1 end as held
        from public.character_statuses s
        left join public.status_hidden_parts h on h.id = s.id
        where s.actor_id = who and s.campaign_id = end_night.campaign and s.ended_at is null and not s.undone
          and private.condition_whole_in(end_night.campaign, coalesce(s.condition_id, h.condition_id)) -> 'untilGoodRest' = 'true'::jsonb
        order by s.id
      loop
        continue when tired.marks = 0;
        if tired.held <= tired.marks then
          update public.character_statuses s set ended_at = clock.seconds, end_reason = 'rested' where s.id = tired.id;
        elsif tired.stacking then
          update public.character_statuses s set stacks = tired.held - tired.marks where s.id = tired.id;
        else
          update public.character_statuses s set level = tired.held - tired.marks - 1 where s.id = tired.id;
        end if;
        put_on := put_on || tired.id;
      end loop;
    end if;
    for cond in select c from jsonb_array_elements(coalesce(part -> 'conditions', '[]'::jsonb)) c loop
      select s.id into one from public.add_status(
        end_night.campaign, array[who], cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
        coalesce((cond ->> 'stacks')::boolean, false),
        case when jsonb_typeof(cond -> 'levels') = 'array' then cond -> 'levels' end,
        null, null, false, cond ->> 'note', case when nullif(trim(coalesce(cond ->> 'conditionId', '')), '') is null then 'typed' else 'condition' end
      ) s;
      -- One status put on twice in one night would be two changes of it, which no Undo can put back.
      if one = any (put_on) then
        raise exception 'That night can''t be read.';
      end if;
      put_on := put_on || one;
    end loop;
  end loop;
  perform set_config('grimoire.event_type', '', true);

  perform private.change_night(end_night.campaign, found.id, false, 'morning');
  return clock;
end;
$$;
revoke execute on function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) to authenticated, service_role;
