-- A night outdoors is not the rest day (#2106; docs/specs/scene-build.md, SB26, "What the end of a night does", 2). Until now
-- the end of a night (M13, #1804) set the start of everyone's countdown to the morning, so a party that sleeps each night
-- in a way of exploring that goes by days was never due its rest day.
--
-- What it replaces, to narrow one thing (nothing is dropped, renamed or deleted; no stored row changes):
--   private.apply_rest_flow: a night's end that names no next due point leaves the countdown's start and the due point as
--   they are, and with them a rest that was called and the group's answer to it: a rest day answered in the evening is
--   still answered in the morning. The app names none in a way of exploring that goes by days (stepPlan.ts, nightPlanOf).
--   All else is as before: the push-on condition and what lasts until a rest end.

-- builds on: private.apply_rest_flow from 20261223210000_m13_1804_group_nights.sql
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
      where s.actor_id = row_now.actor_id and (s.source = 'rest' or s.until_rest) and s.ended_at is null and not s.undone;
      -- The new step (pp-32): until-rest bonus hit points end with the rest, quietly (no toast; the rest's own line).
      update public.actors a
      set bonus_hp = null, bonus_hp_source = null, bonus_hp_until_rest = false, bonus_hp_ends_at = null
      where a.id = row_now.actor_id and a.bonus_hp_until_rest;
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
