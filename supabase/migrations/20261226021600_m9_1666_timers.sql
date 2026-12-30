-- M9 of the Scene build (#1666; docs/specs/scene-build.md, SB19): the GM's timer for the table, the pause of a vote, and
-- how long a vote lasts. Data and logic only: no screen.
--   * One timer for the campaign. The GM starts, pauses, goes on with and stops it; every member reads it. It counts by this
--     database's clock: running, it keeps its end time; paused, the whole seconds left. It changes nothing in the game.
--   * The GM pauses a running vote and goes on with it, and can't end one. A paused vote keeps the seconds left instead of
--     its end time, still takes ballots, and still ends when all have voted.
--   * Lengths are whole minutes, 1 to 60. A new vote length counts from the next vote.
--   * Each command writes an event, the GM's alone. The app's log shows no line of it, and there is no Undo: the opposite
--     button is on the tile.
--
-- What it adds:
--   1. public.campaign_timers, at most one row for each campaign, written by the functions below alone.
--   2. public.scene_votes.paused_seconds. A vote holds its end time or this, never both, so `ends_at` may now be empty.
--      And public.scene_votes.length_seconds: how long the vote was called for, which never changes.
--   3. public.start_timer (timer.start), public.stop_timer (timer.stop), public.set_vote_minutes (timer.setVoteLength);
--      timer.pause and timer.goOn: public.pause_timer and public.go_on_timer, public.pause_scene_vote and
--      public.go_on_scene_vote. And public.campaign_timer_now, the read.
-- What it replaces, each from 20261226021545_m8v_1660_votes.sql:
--   4. private.scene_vote_seconds, private.scene_vote_rules, public.call_scene_vote, public.end_scene_vote,
--      public.scene_votes_now (dropped and made again: it gives one field more), and the condition of the trigger
--      log_change on public.scene_votes.
--      public.cast_scene_ballot stays as it is: it refuses a vote whose end time has passed, and a paused one has none.
-- Drops, renames and deletes no data.

-- 1. The timer -------------------------------------------------------------------------------------------------------------

create table public.campaign_timers (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null unique references public.campaigns (id) on delete cascade,
  -- The length it was last started with, for the next time.
  minutes integer not null default 5 check (minutes between 1 and 60),
  -- Running: when it ends (past: its time is up). Paused: the seconds left. Neither: there is no timer.
  ends_at timestamptz,
  paused_seconds integer check (paused_seconds between 1 and 3600),
  -- How long the next vote lasts.
  vote_minutes integer not null default 3 check (vote_minutes between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or paused_seconds is null)
);

alter table public.campaign_timers enable row level security;
revoke all on public.campaign_timers from anon, authenticated;
grant select on public.campaign_timers to authenticated;
grant select, insert, update, delete on public.campaign_timers to service_role;
create policy "campaign timers: members read" on public.campaign_timers
  for select to authenticated using (private.is_member(campaign_id));

create trigger refuse_when_retired before insert or update or delete on public.campaign_timers
  for each row execute function private.refuse_when_retired();
-- No audience function, so its lines are the GM's alone (private.log_audience's default). A row is made with the default
-- lengths and no timer, which is no change, so only updates are kept.
create trigger log_change after update on public.campaign_timers
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.campaign_timers
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.logged_commands (name, level, gm_only) values
  ('timer.start', 'verbose', true),
  ('timer.pause', 'verbose', true),
  ('timer.goOn', 'verbose', true),
  ('timer.stop', 'verbose', true),
  ('timer.setVoteLength', 'verbose', true);

-- 2. A vote's pause --------------------------------------------------------------------------------------------------------

alter table public.scene_votes add column paused_seconds integer check (paused_seconds between 1 and 3600);
alter table public.scene_votes alter column ends_at drop not null;
-- The whole length, for the runes that go dark each after its share of the time (SB15): the end time moves with a pause,
-- and the GM's length is the next vote's. A vote called before this had 3 minutes.
alter table public.scene_votes add column length_seconds integer not null default 180 check (length_seconds between 60 and 3600);
-- A vote that its last ballot ended while it was paused keeps the seconds.
alter table public.scene_votes add constraint scene_votes_end_or_pause check (num_nonnulls(ends_at, paused_seconds) = 1);

-- As built, and the pause is one of the things the database's own functions may change and an Undo may not.
create or replace function private.scene_vote_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if (current_user = 'authenticated' and not reverting) or (reverting and old.called_by is distinct from (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- A paused vote has no end time, so its time is never over.
  if old.state = 'ended' or (reverting and old.paused_seconds is null and clock_timestamp() >= old.ends_at) then
    raise exception 'That vote has ended.';
  end if;
  if (to_jsonb(new) - array['ends_at', 'paused_seconds', 'state', 'result', 'undone', 'updated_at']) is distinct from (to_jsonb(old) - array['ends_at', 'paused_seconds', 'state', 'result', 'undone', 'updated_at'])
    or (reverting and (new.ends_at, new.paused_seconds, new.state, new.result) is distinct from (old.ends_at, old.paused_seconds, old.state, old.result))
    or old.undone or (new.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- A pause's event is private.log_vote_pause's own: written here it would be a later change to the vote, and the caller
-- could no longer take the call back while the vote is open.
create or replace trigger log_change after update on public.scene_votes
  for each row when (old.state = new.state and old.paused_seconds is not distinct from new.paused_seconds) execute function private.log_change();

-- 3. The votes' functions, with a pause and the GM's length -----------------------------------------------------------------

-- How long the next vote lasts: the GM's length, or 3 minutes (scn-6).
create or replace function private.scene_vote_seconds(campaign uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select t.vote_minutes from public.campaign_timers t where t.campaign_id = campaign), 3) * 60;
$$;

-- As built; a paused vote is open, whatever the clock says.
create or replace function public.call_scene_vote(campaign uuid) returns public.scene_votes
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
  join public.actors a on a.campaign_id = c.id and a.id::text = c.settings ->> 'caller'
  left join public.party_group_members m on m.campaign_id = c.id and m.actor_id = a.id
  where c.id = campaign and a.owner_user_id = who
    and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active';
  if who is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'Only the caller can call a vote.' using errcode = '42501';
  end if;
  perform private.lock_scene_votes(campaign);
  made := private.made_by_request('scene_votes');
  if made is not null then
    select * into called from public.scene_votes v where v.id = made;
    return called;
  end if;
  voters := private.scene_voters(campaign, group_no);
  for other in
    select * from public.scene_votes v
    where v.campaign_id = campaign and v.state = 'open' and not v.undone
      and exists (select 1 from public.scene_ballots b where b.vote_id = v.id and b.player_user_id = any (voters))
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
  -- A caller with nobody else to ask has voted already.
  if private.all_voted(called.id) then
    perform private.finish_scene_vote(called.id);
    select * into called from public.scene_votes v where v.id = called.id;
  end if;
  return called;
end;
$$;

-- As built; the clock never ends a paused vote.
create or replace function public.end_scene_vote(vote uuid) returns public.scene_votes
language plpgsql security definer set search_path = '' as $$
declare
  now_vote public.scene_votes;
  request uuid;
begin
  select * into now_vote from public.scene_votes v where v.id = vote;
  if now_vote.id is null or not (private.is_gm(now_vote.campaign_id) or (private.is_member(now_vote.campaign_id)
    and exists (select 1 from public.scene_ballots b where b.vote_id = vote and b.player_user_id = (select auth.uid())))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_scene_votes(now_vote.campaign_id);
  select * into now_vote from public.scene_votes v where v.id = vote;
  if now_vote.undone or now_vote.state = 'ended' then
    return now_vote;
  end if;
  if now_vote.paused_seconds is not null or clock_timestamp() < now_vote.ends_at then
    raise exception 'The vote isn''t over yet.';
  end if;
  begin
    request := (private.request_tag() ->> 'requestId')::uuid;
  exception when others then
    request := null;
  end;
  perform private.finish_scene_vote(vote, request);
  select * into now_vote from public.scene_votes v where v.id = vote;
  return now_vote;
end;
$$;

-- As built, with the vote's whole length; `ends_at` is empty for a paused vote, whose `seconds_left` stand still. Made
-- again, for a function's answer can't gain a field in place; still run as the reader, with the same grants.
drop function public.scene_votes_now(uuid);
create function public.scene_votes_now(campaign uuid)
returns table (vote_id uuid, group_number integer, called_by uuid, state text, result text, ends_at timestamptz, seconds_left integer, my_choice text, length_seconds integer)
language sql stable security invoker set search_path = '' as $$
  select distinct on (v.group_number) v.id, v.group_number, v.called_by, v.state, v.result, v.ends_at,
    case when v.state = 'open' then coalesce(v.paused_seconds, greatest(0, ceil(extract(epoch from v.ends_at - now())))::integer) else 0 end,
    (select b.choice from public.scene_ballots b where b.vote_id = v.id and b.player_user_id = (select auth.uid())),
    v.length_seconds
  from public.scene_votes v
  where v.campaign_id = campaign and not v.undone
  order by v.group_number, v.created_at desc, v.id;
$$;
revoke execute on function public.scene_votes_now(uuid) from public, anon;
grant execute on function public.scene_votes_now(uuid) to authenticated, service_role;

-- 4. The GM's commands -----------------------------------------------------------------------------------------------------

-- The campaign's row, made with the default lengths if there is none, and locked; for its GM alone. Each command
-- then asks private.repeated_request: one sent again after a lost answer changes nothing, whatever was done since.
create function private.gm_timer(campaign uuid) returns public.campaign_timers
language plpgsql security definer set search_path = '' as $$
declare
  found public.campaign_timers;
begin
  if (select auth.uid()) is null or not private.is_gm(gm_timer.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  insert into public.campaign_timers (campaign_id) values (gm_timer.campaign) on conflict (campaign_id) do nothing;
  select * into found from public.campaign_timers t where t.campaign_id = gm_timer.campaign for update;
  return found;
end;
$$;
revoke execute on function private.gm_timer(uuid) from public, anon, authenticated;

-- timer.start: one timer at a time; one whose time is up gives way. Its length is kept for the next time.
create function public.start_timer(campaign uuid, minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  timer public.campaign_timers := private.gm_timer(campaign);
begin
  if private.repeated_request('campaign_timers', timer.id) then
    return;
  end if;
  if start_timer.minutes is null or start_timer.minutes not between 1 and 60 then
    raise exception 'A timer lasts from 1 to 60 minutes.';
  end if;
  if timer.paused_seconds is not null or clock_timestamp() < timer.ends_at then
    raise exception 'A timer is running. Stop it first.';
  end if;
  update public.campaign_timers t
  set minutes = start_timer.minutes, ends_at = clock_timestamp() + make_interval(mins => start_timer.minutes), updated_at = now()
  where t.id = timer.id;
end;
$$;

-- timer.pause, of the timer. Paused already: nothing changes.
create function public.pause_timer(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  timer public.campaign_timers := private.gm_timer(campaign);
begin
  if private.repeated_request('campaign_timers', timer.id) then
    return;
  end if;
  if timer.paused_seconds is not null then
    return;
  end if;
  if timer.ends_at is null or clock_timestamp() >= timer.ends_at then
    raise exception 'No timer is running.';
  end if;
  update public.campaign_timers t
  set ends_at = null, paused_seconds = greatest(1, ceil(extract(epoch from timer.ends_at - clock_timestamp())))::integer, updated_at = now()
  where t.id = timer.id;
end;
$$;

-- timer.goOn, of the timer. Running already: nothing changes.
create function public.go_on_timer(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  timer public.campaign_timers := private.gm_timer(campaign);
begin
  if private.repeated_request('campaign_timers', timer.id) then
    return;
  end if;
  if timer.paused_seconds is null then
    if timer.ends_at is null or clock_timestamp() >= timer.ends_at then
      raise exception 'No timer is running.';
    end if;
    return;
  end if;
  update public.campaign_timers t
  set ends_at = clock_timestamp() + make_interval(secs => timer.paused_seconds), paused_seconds = null, updated_at = now()
  where t.id = timer.id;
end;
$$;

-- timer.stop: the timer leaves every screen. One that is stopped already, or whose time is up (each person closes that
-- for themselves), stays as it is.
create function public.stop_timer(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  timer public.campaign_timers := private.gm_timer(campaign);
begin
  if private.repeated_request('campaign_timers', timer.id) then
    return;
  end if;
  if timer.paused_seconds is null and (timer.ends_at is null or clock_timestamp() >= timer.ends_at) then
    return;
  end if;
  update public.campaign_timers t set ends_at = null, paused_seconds = null, updated_at = now() where t.id = timer.id;
end;
$$;

-- timer.setVoteLength: from the next vote on. The same length again changes nothing.
create function public.set_vote_minutes(campaign uuid, minutes integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  timer public.campaign_timers := private.gm_timer(campaign);
begin
  if private.repeated_request('campaign_timers', timer.id) then
    return;
  end if;
  if set_vote_minutes.minutes is null or set_vote_minutes.minutes not between 1 and 60 then
    raise exception 'A vote lasts from 1 to 60 minutes.';
  end if;
  update public.campaign_timers t set vote_minutes = set_vote_minutes.minutes, updated_at = now()
  where t.id = timer.id and t.vote_minutes <> set_vote_minutes.minutes;
end;
$$;

-- The event of a vote's pause (or of its end), the GM's alone, kept on the campaign's timers and not on the vote (see the
-- trigger log_change above).
create function private.log_vote_pause(command text, timer uuid, was public.scene_votes, paused integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    request := null;
    part := null;
  end;
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, request_id, request_part)
  values (was.campaign_id, command, 'verbose', (select auth.uid()), 'campaign_timers', timer,
    jsonb_build_object('paused_seconds', was.paused_seconds), jsonb_build_object('vote', was.id, 'paused_seconds', paused),
    'gm', request, part);
end;
$$;
revoke execute on function private.log_vote_pause(text, uuid, public.scene_votes, integer) from public, anon, authenticated;

-- timer.pause (`pause` true) and timer.goOn, of a vote; the two functions below are its doors.
create function private.set_vote_pause(vote uuid, pause boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  now_vote public.scene_votes;
  timer public.campaign_timers;
  paused integer;
begin
  select * into now_vote from public.scene_votes v where v.id = vote;
  -- Refuses whoever is not the GM of the vote's campaign; a vote that isn't there has none.
  timer := private.gm_timer(now_vote.campaign_id);
  if private.repeated_request('campaign_timers', timer.id) then
    return;
  end if;
  -- As a ballot and an end: one at a time, and the vote is read after the wait.
  perform private.lock_scene_votes(now_vote.campaign_id);
  select * into now_vote from public.scene_votes v where v.id = vote;
  if now_vote.undone or now_vote.state = 'ended' or (now_vote.paused_seconds is null and clock_timestamp() >= now_vote.ends_at) then
    raise exception 'That vote has ended.';
  end if;
  if pause = (now_vote.paused_seconds is not null) then
    return;
  end if;
  if pause then
    paused := greatest(1, ceil(extract(epoch from now_vote.ends_at - clock_timestamp())))::integer;
  end if;
  update public.scene_votes v
  set paused_seconds = paused, ends_at = case when not pause then clock_timestamp() + make_interval(secs => now_vote.paused_seconds) end
  where v.id = vote;
  perform private.log_vote_pause(case when pause then 'timer.pause' else 'timer.goOn' end, timer.id, now_vote, paused);
end;
$$;
revoke execute on function private.set_vote_pause(uuid, boolean) from public, anon, authenticated;

create function public.pause_scene_vote(vote uuid) returns void
language sql security definer set search_path = '' as $$ select private.set_vote_pause(vote, true); $$;
create function public.go_on_scene_vote(vote uuid) returns void
language sql security definer set search_path = '' as $$ select private.set_vote_pause(vote, false); $$;

-- The timer as each member reads it, with the seconds left by this database's clock (a device's own may be wrong): empty
-- with no timer, 0 once its time is up. Runs as the reader. No row for whoever is not a member; the default lengths for a
-- campaign with none set.
create function public.campaign_timer_now(campaign uuid)
returns table (minutes integer, vote_minutes integer, ends_at timestamptz, paused boolean, seconds_left integer)
language sql stable security invoker set search_path = '' as $$
  select coalesce(t.minutes, 5), coalesce(t.vote_minutes, 3), t.ends_at, t.paused_seconds is not null,
    case when t.ends_at is null then t.paused_seconds else greatest(0, ceil(extract(epoch from t.ends_at - now())))::integer end
  from (select 1) one
  left join public.campaign_timers t on t.campaign_id = campaign
  where private.is_member(campaign);
$$;

revoke execute on function public.start_timer(uuid, integer), public.pause_timer(uuid), public.go_on_timer(uuid), public.stop_timer(uuid),
  public.set_vote_minutes(uuid, integer), public.pause_scene_vote(uuid), public.go_on_scene_vote(uuid), public.campaign_timer_now(uuid) from public, anon;
grant execute on function public.start_timer(uuid, integer), public.pause_timer(uuid), public.go_on_timer(uuid), public.stop_timer(uuid),
  public.set_vote_minutes(uuid, integer), public.pause_scene_vote(uuid), public.go_on_scene_vote(uuid), public.campaign_timer_now(uuid) to authenticated, service_role;
