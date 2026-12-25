-- M6 of the Scene build (#1662; docs/specs/scene-build.md, SB11): on an expedition a rest has one answer for the whole
-- group, Rest or Push on. Data and logic only: no screen.
--   * The caller's player gives it for everyone, and the database checks that they play the caller of that group now. The
--     GM may answer too. Another player is refused, and so is everybody while no expedition is open.
--   * It writes each character's own rest as public.answer_rest does, so the GM's Next turn, the statuses, the log and
--     today's rest pop-up read it with no change. It moves no clock and heals nobody.
--   * AN ANSWER LEFT FROM AN EARLIER EXPEDITION IS NEVER APPLIED (#1517): each expedition begins with every answer and
--     every called rest of the campaign cleared. The clock alone can't tell an old answer from a new one: an expedition
--     that ends and the next that starts may share one moment of it. The Undo of the start gives them back.
--
-- What it adds:
--   1. public.answer_group_rest (rest.answerGroup), and its row in public.logged_commands.
--   2. private.undo_group_rest: the caller's own Undo of it. A player's Undo runs under the access rules of
--      character_rests (the owner or the GM), so the caller could not give back the rows of the others.
--   3. private.clear_rest_answers and its trigger on public.expeditions.
-- What it replaces (nothing is dropped, renamed or deleted; no table is added):
--   4. public.undo_request: as before, and the caller's group answer goes to (2).
--
-- For M13 (a night's rest): the night's end calls private.apply_rest_flow itself, as the clock's move does; it does not
-- need this function, whose answer waits for the GM's Next turn.

-- 1. One answer for the group ---------------------------------------------------------------------------------------------

-- `answer`: 'rest' or 'push', for everyone in play in the group (as public.call_rest reads it: characters and hirelings,
-- approved and active). Answers the rows it changed; an answer given already stays as it is. Runs as the database so it
-- can write the others' rows, only after checking who asks.
create function public.answer_group_rest(campaign uuid, group_no integer, answer text) returns setof public.character_rests
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('character_rests');
  now_at bigint;
  mates uuid[];
  touched uuid[];
begin
  if cardinality(done) > 0 then
    return query select r.* from public.character_rests r where r.id = any (done);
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
revoke execute on function public.answer_group_rest(uuid, integer, text) from public, anon;
grant execute on function public.answer_group_rest(uuid, integer, text) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('rest.answerGroup', 'verbose', false);

-- 2. The caller's own Undo --------------------------------------------------------------------------------------------------

-- Only their own answer, whole, and only while they are still the caller of everyone it was for. The checks of every Undo
-- (nothing changed since, not undone already) are private.undo_body's.
create function private.undo_group_rest(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null or picked.type <> 'rest.answerGroup' or picked.reverts_event_id is not null
    or picked.actor_user_id is distinct from (select auth.uid())
    or exists (
      select 1 from public.events e
      left join public.character_rests r on r.id = e.target_id
      where e.campaign_id = picked.campaign_id
        and (e.id = picked.id or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id))
        and (e.type <> 'rest.answerGroup' or e.target_table <> 'character_rests'
          or private.scene_caller(picked.campaign_id,
            coalesce((select m.group_number from public.party_group_members m where m.actor_id = r.actor_id), 1)) is distinct from (select auth.uid()))
    ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.undo_body(event_id);
end;
$$;
-- public.undo_request runs as the person undoing, so they may run it; it checks everything itself.
revoke execute on function private.undo_group_rest(uuid) from public, anon;
grant execute on function private.undo_group_rest(uuid) to authenticated, service_role;

-- As before, and: the caller's answer for their group (above).
-- builds on: public.undo_request from 20261220100000_pack10b_fix5_1034_split_stack_changed.sql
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

-- 3. No answer outlives its expedition (#1517) ----------------------------------------------------------------------------------

create function private.clear_rest_answers() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- private.rest_rules lets a called rest's columns change only with this set.
  perform set_config('grimoire.rest_call', 'on', true);
  update public.character_rests r set chosen_at = null, pushing_at = null, called_at = null, called_by = null
  where r.campaign_id = new.campaign_id and num_nonnulls(r.chosen_at, r.pushing_at, r.called_at, r.called_by) > 0;
  perform set_config('grimoire.rest_call', '', true);
  return null;
end;
$$;
revoke execute on function private.clear_rest_answers() from public, anon, authenticated;
create trigger clear_rest_answers after insert on public.expeditions
  for each row when (new.ended_at is null and not new.undone) execute function private.clear_rest_answers();
