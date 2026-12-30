-- Ticket #2462 (spec big-test-repairs; Francis, 2026-12-29): the pack says what a night does to an effect.
--
-- What it changes, plainly.
-- 1. An effect "until dawn" ends at the next dawn, slept or not, also when the party walks through it. Its end is kept as
--    any timer's is, so each move of the clock that passes it ends it (private.end_statuses), and one Undo puts it back.
--    The device cannot know the clock for certain, so the database works out the dawn itself, whoever puts the effect on.
-- 2. The condition of pressing on without rest stays through a rest, where the pack says that it does.
-- An effect that is on when this runs stays as it is. If the hour of dawn changes while an effect is on, its end stays.
-- Makes two private functions and two triggers, and replaces one body. Nothing is dropped; no table, column, policy or
-- row changes.

-- The first dawn after a second of the campaign's clock. The app's: `nextDawn` (src/modules/expedition/clock.ts).
-- src/testing/nextDawnCases.ts is the one list of cases for both.
create function private.next_dawn(campaign uuid, at bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select d.dawn + (floor((next_dawn.at - d.dawn)::numeric / d.day)::bigint + 1) * d.day
  from (
    select private.day_dawn(next_dawn.campaign) as dawn,
      (private.campaign_units(next_dawn.campaign, private.campaign_rules_sets(next_dawn.campaign)) ->> 'day')::bigint as day
  ) d;
$$;
revoke execute on function private.next_dawn(uuid, bigint) from public, anon, authenticated;

-- A status whose unit is `dawn` ends at the next dawn from now, whatever seconds came with it: when it is put on, when a
-- cast renews it, and when the clock goes back past its start (private.clock_went_back). A status that still runs has
-- passed no dawn, so the next one from now is its own. An Undo puts the end back as it was, so it is left alone there.
-- Runs as its owner, so that nobody needs private.next_dawn for themselves.
create function private.status_until_dawn() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  began bigint := new.ends_at - new.total_seconds;
begin
  if coalesce(current_setting('grimoire.reverting', true), '') = '' then
    new.ends_at := private.next_dawn(new.campaign_id, private.clock_now(new.campaign_id));
    new.total_seconds := new.ends_at - began;
  end if;
  return new;
end;
$$;
revoke execute on function private.status_until_dawn() from public, anon, authenticated;

create trigger until_dawn before insert or update of ends_at on public.character_statuses
  for each row when (new.unit = 'dawn' and new.ends_at is not null and new.total_seconds is not null)
  execute function private.status_until_dawn();
create trigger until_dawn before insert or update of ends_at on public.status_secrets
  for each row when (new.unit = 'dawn')
  execute function private.status_until_dawn();

-- As there, and: the condition of pressing on may stay through a rest (`outlastsRest`).
-- builds on: private.apply_rest_flow from 20270102000940_scene_2425_until_good_rest.sql
create or replace function private.apply_rest_flow(campaign uuid, from_at bigint, rest jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  row_now public.character_rests;
  pushers uuid[] := '{}';
  wanted uuid[];
  cond jsonb := rest -> 'condition';
  -- Where the book says that no rest ends the condition of pressing on, it goes on as one of the setting's: a rest ends
  -- only what came `rest`. One that the setting's rules lack goes on by its name, as before, and a rest ends it.
  outlasts boolean := cond -> 'outlastsRest' is not distinct from 'true'::jsonb and private.condition_whole_in(campaign, cond ->> 'conditionId') is not null;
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
      null, null, false, cond ->> 'note', case when outlasts then 'condition' else 'rest' end
    );
  end if;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
revoke execute on function private.apply_rest_flow(uuid, bigint, jsonb) from public, anon;
grant execute on function private.apply_rest_flow(uuid, bigint, jsonb) to authenticated, service_role;
