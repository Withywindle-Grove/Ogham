-- A camp gives what a night gives: at Next day whoever slept well gets spells back, and the uses "a rest"; uses "a day"
-- come back for everyone in the camp. Until now the day after a camp gave nothing back (public.apply_camps only marked
-- the camp). Hit points and a bad night's condition stay the camp's own taps.
--
-- What it makes: private.give_night_results, what each one gets from a night, taken out of public.end_night as it stood,
-- so that a night and a camp give by one rule.
-- What it replaces: public.end_night (that part is a call now, no other change) and public.apply_camps, which takes
-- `results` as a third argument with a default: the app of before, which sends two, marks the camps as it did. The function
-- with two arguments is dropped and made again with three, in this file. No stored row changes.
-- no-canary: apply_camps answers the GM alone with the same rows of public.camps as before, and give_night_results is in
-- `private` and answers nothing.
--
-- Each line is a `night.slept`, so it is its player's and the GM's (private.log_audience), and the Undo of the clock's
-- move, whose request it shares, takes it back (and is refused once a spell of the new day is cast).

-- 1. What each one got ------------------------------------------------------------------------------------------------

-- The caller has checked who asks, each result (private.night_result_ok) and who was there.
create function private.give_night_results(campaign uuid, expedition uuid, at_seconds bigint, results jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  part jsonb;
  cond jsonb;
  who uuid;
  put_on uuid[];
  one uuid;
  uses text[];
  tired record;
begin
  perform set_config('grimoire.event_type', 'night.slept', true);
  for part in select e from jsonb_array_elements(give_night_results.results) e order by e ->> 'actor' loop
    who := (part ->> 'actor')::uuid;
    if part ? 'spells' then
      -- No play row yet: made empty on a line of its own (a request of the database's own, no command's name), so the
      -- night's lines are changes only and its Undo puts them back (as public.cast_spell does). That line, too, is its
      -- player's and the GM's (private.log_audience reads grimoire.night_rest).
      if not exists (select 1 from public.character_play p where p.actor_id = who) then
        perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
        perform set_config('grimoire.event_type', 'character_play.insert', true);
        perform set_config('grimoire.night_rest', 'on', true);
        insert into public.character_play (actor_id, campaign_id) values (who, give_night_results.campaign) on conflict (actor_id) do nothing;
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
        where s.actor_id = who and s.campaign_id = give_night_results.campaign and s.ended_at is null and not s.undone
          and private.condition_whole_in(give_night_results.campaign, coalesce(s.condition_id, h.condition_id)) -> 'untilGoodRest' = 'true'::jsonb
        order by s.id
      loop
        continue when tired.marks = 0;
        if tired.held <= tired.marks then
          update public.character_statuses s set ended_at = give_night_results.at_seconds, end_reason = 'rested' where s.id = tired.id;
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
        give_night_results.campaign, array[who], cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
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
    -- A good night with no watch takes the risk away. A bad night that the pack gives none for leaves it as it was.
    if part ? 'spellRisk' or (part ->> 'well')::boolean then
      perform private.set_spell_risk(give_night_results.campaign, who, give_night_results.expedition, part ->> 'spellRisk');
    end if;
  end loop;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
revoke execute on function private.give_night_results(uuid, uuid, bigint, jsonb) from public, anon;
grant execute on function private.give_night_results(uuid, uuid, bigint, jsonb) to authenticated, service_role;

-- 2. A group's night, as it was ----------------------------------------------------------------------------------------

-- As there; what each one got is private.give_night_results.
-- builds on: public.end_night from 20270102000970_scene_2426_spell_risk.sql
create or replace function public.end_night(campaign uuid, night uuid, seen_version integer, results jsonb, next_due jsonb default null, days jsonb default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  found public.group_nights;
  members uuid[];
  part jsonb;
  who uuid;
  seen uuid[] := '{}';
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

  perform private.give_night_results(end_night.campaign, found.expedition_id, clock.seconds, end_night.results);

  perform private.change_night(end_night.campaign, found.id, false, 'morning');
  return clock;
end;
$$;

-- 3. Next day after a camp --------------------------------------------------------------------------------------------

-- As there, and: `results`, what each one in these camps got from the night. Only a camp that this call closes gives, so a
-- request sent again gives nothing twice. One who is in none of them any more is left out, not refused: the clock has
-- moved by then. Hit points, this night's conditions and what stays on are not the camp's to give here; a good night ends what
-- an earlier bad one put on, as after any night.
-- `create or replace` takes off the longer time that 20270102002110_town_last_repairs.sql gives this function (a night in a
-- town can write many dawns), so it is set again.
alter function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) set statement_timeout = '30s';

-- builds on: public.apply_camps from 20261103170000_m5b_4_camp_night.sql
drop function public.apply_camps(uuid, uuid[]);
create function public.apply_camps(campaign uuid, camps uuid[], results jsonb default '[]')
returns setof public.camps
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
  part jsonb;
  seen text[] := '{}';
  closed uuid[];
  given jsonb;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if jsonb_typeof(apply_camps.results) is distinct from 'array' then
    raise exception 'That night can''t be read.';
  end if;
  for part in select e from jsonb_array_elements(apply_camps.results) e loop
    if not private.night_result_ok(part) or part ?| array['heal', 'conditions', 'stays', 'bonusStays'] or part ->> 'actor' = any (seen) then
      raise exception 'That night can''t be read.';
    end if;
    seen := seen || (part ->> 'actor');
  end loop;
  trip := private.expedition_under_way(campaign);
  perform set_config('grimoire.camp_write', 'on', true);
  with applied as (
    update public.camps c set applied_at = private.clock_now(campaign)
    where c.id = any (coalesce(apply_camps.camps, '{}')) and c.campaign_id = campaign and c.expedition_id = trip and not c.undone and c.applied_at is null
    returning c.id
  )
  select coalesce(array_agg(a.id), '{}') into closed from applied a;
  perform set_config('grimoire.camp_write', '', true);

  select jsonb_agg(e) into given from jsonb_array_elements(apply_camps.results) e
  where exists (select 1 from public.camps c where c.id = any (closed) and private.actor_in_group(campaign, c.group_number, (e ->> 'actor')::uuid));
  if given is not null then
    perform private.give_night_results(campaign, trip, private.clock_now(campaign), given);
  end if;
  return query select c.* from public.camps c where c.id = any (closed);
end;
$$;
revoke execute on function public.apply_camps(uuid, uuid[], jsonb) from public, anon;
grant execute on function public.apply_camps(uuid, uuid[], jsonb) to authenticated, service_role;
