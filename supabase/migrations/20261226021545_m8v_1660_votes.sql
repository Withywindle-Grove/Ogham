-- M8 of the Scene build, part 1 (#1660; docs/specs/scene-build.md, SB15): votes and secret ballots. Data and logic
-- only: no screen. Charter votes (docs/04, Vote and Ballot: planned, not built) are not these and are not touched. The
-- vote's pause and its length set by the GM come with M9 (#1666).
--   * The caller calls a vote; the question is spoken at the table, so no words are kept. The caller's ballot is yay
--     from the start. Each other player answers yay, nay or abstain, and may change it until the vote ends.
--   * It ends when each player has voted, or when its time is over by this database's clock. The result is worked out
--     once: more yays than nays, fewer, or a tie. Abstain, and no ballot given, count for neither side.
--   * SECRET (standing ruling): a ballot is read by its own player alone, never by the GM. What else could tell one, and
--     what is done about it:
--       - the log and the events: a ballot writes no event at all (the GM reads every event);
--       - the live signal: a changed ballot does not tick the campaign, so no device hears that somebody voted;
--       - the vote's own row: a ballot never touches it (its lock is one no reader can see), and it holds no count;
--       - who ended it: the result's line names nobody, for the last voter's own request ends the vote;
--       - a refusal: its words are the same whatever anybody else did;
--       - an Undo: nothing of a ballot is logged, so an Undo of the call holds none.
--     What the result itself tells when few vote is for Francis (the ticket's status).
--
-- What it adds (all new; add-only):
--   1. public.scene_votes: a vote of a group: who called it, when it ends, its state and its result. Read by the GM and
--      by the players who vote in it: group numbers are used again after a split, so "who is in group 2 now" would hand
--      an earlier group's vote to other people.
--   2. public.scene_ballots: one row for each player who votes in it, made at the call, its choice empty until given.
--   3. public.call_scene_vote (sceneVote.call), public.cast_scene_ballot (sceneVote.cast, not logged),
--      public.end_scene_vote (sceneVote.end), and public.scene_votes_now, the read.
--   4. Who reads a vote's line: the players who vote in it, and the GM. Rows in logged_commands, undoable_tables and
--      undoable_makings: the caller alone takes a call back, and only while the vote is open.
-- A deleted account's ballot stays, its link emptied: nobody reads it then.
-- Replaces, drops, renames and deletes nothing.

-- 1. The votes -----------------------------------------------------------------------------------------------------------

create table public.scene_votes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  group_number integer not null default 1 check (group_number >= 1),
  -- The caller who called it; empty once that account is deleted.
  called_by uuid references public.profiles (id) on delete set null,
  -- By this database's clock; a device counts down to it.
  ends_at timestamptz not null,
  state text not null default 'open' check (state in ('open', 'ended')),
  result text check (result in ('yays', 'nays', 'tie')),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((state = 'ended') = (result is not null))
);
create index scene_votes_campaign on public.scene_votes (campaign_id, created_at);
create index scene_votes_called_by on public.scene_votes (called_by);

-- 2. The ballots -----------------------------------------------------------------------------------------------------------

create table public.scene_ballots (
  id uuid primary key default gen_random_uuid(),
  vote_id uuid not null references public.scene_votes (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Whose ballot it is; empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  -- Empty: not given yet.
  choice text check (choice in ('yay', 'nay', 'abstain')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vote_id, player_user_id)
);
create index scene_ballots_campaign on public.scene_ballots (campaign_id);
create index scene_ballots_player on public.scene_ballots (player_user_id);

alter table public.scene_votes enable row level security;
alter table public.scene_ballots enable row level security;
revoke all on public.scene_votes, public.scene_ballots from anon, authenticated;
-- Update on a vote for Undo alone, which runs as the person undoing (private.scene_vote_rules).
grant select, update on public.scene_votes to authenticated;
grant select on public.scene_ballots to authenticated;
grant select, insert, update, delete on public.scene_votes, public.scene_ballots to service_role;

create policy "scene ballots: their own player reads" on public.scene_ballots
  for select to authenticated using (player_user_id = (select auth.uid()) and private.is_member(campaign_id));
-- The ballots are read here under the rule above, so a player finds their own alone.
create policy "scene votes: who votes in it and the GM read" on public.scene_votes
  for select to authenticated using (
    private.is_gm(campaign_id)
    or exists (select 1 from public.scene_ballots b where b.vote_id = scene_votes.id and b.player_user_id = (select auth.uid()))
  );
create policy "scene votes: an undo by the caller" on public.scene_votes
  for update to authenticated
  using (called_by = (select auth.uid()) and private.is_member(campaign_id))
  with check (called_by = (select auth.uid()) and private.is_member(campaign_id));

-- Security invoker on purpose (as private.player_note_rules): a direct write through the API is refused. An Undo is the
-- caller's alone, and only while the vote is open: the GM's Undo runs as the database (private.undo_as_gm), past the
-- policies above, so it is refused here (the GM can't end a vote, SB19). An ended vote never changes.
create function private.scene_vote_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if (current_user = 'authenticated' and not reverting) or (reverting and old.called_by is distinct from (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if old.state = 'ended' or (reverting and clock_timestamp() >= old.ends_at) then
    raise exception 'That vote has ended.';
  end if;
  if (to_jsonb(new) - array['ends_at', 'state', 'result', 'undone', 'updated_at']) is distinct from (to_jsonb(old) - array['ends_at', 'state', 'result', 'undone', 'updated_at'])
    or (reverting and (new.ends_at, new.state, new.result) is distinct from (old.ends_at, old.state, old.result))
    or old.undone or (new.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.scene_vote_rules() from public, anon, authenticated;

-- A ballot's vote and player never change, nor its choice once the vote is over.
create function private.scene_ballot_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (to_jsonb(new) - array['choice', 'updated_at']) is distinct from (to_jsonb(old) - array['choice', 'updated_at'])
    or not exists (select 1 from public.scene_votes v where v.id = old.vote_id and v.state = 'open' and not v.undone) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.scene_ballot_rules() from public, anon, authenticated;

create trigger scene_vote_rules before update on public.scene_votes for each row
  when (not private.gone_account_cleared('public.scene_votes', to_jsonb(old), to_jsonb(new))) execute function private.scene_vote_rules();
create trigger scene_ballot_rules before update on public.scene_ballots for each row
  when (not private.gone_account_cleared('public.scene_ballots', to_jsonb(old), to_jsonb(new))) execute function private.scene_ballot_rules();
create trigger refuse_when_retired before insert or update or delete on public.scene_votes
  for each row execute function private.refuse_when_retired();
create trigger refuse_when_retired before insert or update or delete on public.scene_ballots
  for each row execute function private.refuse_when_retired();
-- The call and its Undo. The end's line is private.finish_scene_vote's own: written here it would name whoever's
-- request ended the vote, the last voter's among them.
create trigger log_made after insert on public.scene_votes
  for each row execute function private.log_change();
create trigger log_change after update on public.scene_votes
  for each row when (old.state = new.state) execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.scene_votes
  deferrable initially deferred for each row execute function private.tick_campaign_row();
-- On purpose never on an update: a tick reaches every device in the campaign, the GM's too, so one for each ballot given
-- or changed would count them out loud while the vote is open. The ballots are made with their vote, whose call ticks
-- anyway. So a player's second device learns of a changed ballot at its next read.
create constraint trigger tick_campaign after insert or delete on public.scene_ballots
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- 3. Calling, voting and ending --------------------------------------------------------------------------------------------

-- Who votes in a group: each player of the campaign (never its GM) with an approved, active character of their own in it.
create function private.scene_voters(campaign uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.owner_user_id), '{}'::uuid[])
  from public.actors a
  join public.members b on b.campaign_id = a.campaign_id and b.user_id = a.owner_user_id and b.base_role = 'player'
  left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
  where a.campaign_id = campaign and coalesce(m.group_number, 1) = group_no
    and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active';
$$;
revoke execute on function private.scene_voters(uuid, integer) from public, anon, authenticated;

-- How long a vote lasts: 3 minutes (scn-6). The GM's own length comes with M9 (#1666), which replaces this function.
create function private.scene_vote_seconds(campaign uuid) returns integer
language sql stable security definer set search_path = '' as $$ select 180; $$;
revoke execute on function private.scene_vote_seconds(uuid) from public, anon, authenticated;

-- One at a time in a campaign: calling, voting and ending wait for each other. Not a lock on the vote's row, which a
-- reader could see on it (its xmax) and so learn that somebody voted.
create function private.lock_scene_votes(campaign uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('scene-vote:' || campaign::text, 0));
$$;
revoke execute on function private.lock_scene_votes(uuid) from public, anon, authenticated;

-- Works out an open vote's result, once, and writes its line: no author, no counts. Its callers hold the lock above and
-- have just read the vote as open. The line has no `before`, so no Undo takes it back (it is no making of Undo's list).
-- `request` is the id of a device's own request for the end (a random number, no name); a vote that its last ballot ends
-- has none, so its line is not tied to a ballot.
create function private.finish_scene_vote(vote uuid, request uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ended public.scene_votes;
begin
  update public.scene_votes v set state = 'ended', result = (
    select case sign(count(*) filter (where b.choice = 'yay') - count(*) filter (where b.choice = 'nay')) when 1 then 'yays' when -1 then 'nays' else 'tie' end
    from public.scene_ballots b where b.vote_id = v.id
  )
  where v.id = vote and v.state = 'open' and not v.undone
  returning * into ended;
  if ended.id is null then
    return;
  end if;
  insert into public.events (campaign_id, type, level, target_table, target_id, after, audience, group_number, group_user_ids, request_id)
  select ended.campaign_id, 'sceneVote.end', 'simple', 'scene_votes', ended.id, jsonb_build_object('state', ended.state, 'result', ended.result), 'group',
    ended.group_number, coalesce(array_agg(b.player_user_id) filter (where b.player_user_id is not null), '{}'::uuid[]), finish_scene_vote.request
  from public.scene_ballots b where b.vote_id = ended.id;
end;
$$;
revoke execute on function private.finish_scene_vote(uuid, uuid) from public, anon, authenticated;

-- Each player still in the campaign has voted. One who left it, or whose account is gone, holds nothing back.
create function private.all_voted(vote uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.scene_ballots b join public.members m on m.campaign_id = b.campaign_id and m.user_id = b.player_user_id
    where b.vote_id = vote and b.choice is null
  );
$$;
revoke execute on function private.all_voted(uuid) from public, anon, authenticated;

-- sceneVote.call: the caller's alone (campaigns.settings.caller, mc-76), for the group their character is in. Refused
-- while a vote is open that one of its players votes in; one whose time is over is ended first.
create function public.call_scene_vote(campaign uuid) returns public.scene_votes
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  group_no integer;
  voters uuid[];
  made uuid;
  other public.scene_votes;
  called public.scene_votes;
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
    if clock_timestamp() < other.ends_at then
      raise exception 'A vote is open already.';
    end if;
    perform private.finish_scene_vote(other.id);
  end loop;
  insert into public.scene_votes (campaign_id, group_number, called_by, ends_at)
  values (campaign, group_no, who, clock_timestamp() + make_interval(secs => private.scene_vote_seconds(campaign)))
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
revoke execute on function public.call_scene_vote(uuid) from public, anon;
grant execute on function public.call_scene_vote(uuid) to authenticated, service_role;

-- sceneVote.cast: the signed-in player's own ballot, given or changed. Not logged. Answers the vote as it now stands:
-- open, or ended with its result when this was the last ballot.
create function public.cast_scene_ballot(vote uuid, choice text) returns public.scene_votes
language plpgsql security definer set search_path = '' as $$
declare
  mine public.scene_ballots;
  now_vote public.scene_votes;
begin
  select * into mine from public.scene_ballots b where b.vote_id = vote and b.player_user_id = (select auth.uid());
  if mine.id is null or not private.is_member(mine.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if cast_scene_ballot.choice is null or cast_scene_ballot.choice not in ('yay', 'nay', 'abstain') then
    raise exception 'A vote is Yay, Nay or Abstain.';
  end if;
  perform private.lock_scene_votes(mine.campaign_id);
  select * into now_vote from public.scene_votes v where v.id = vote;
  -- The clock is read after the wait for the lock.
  if now_vote.undone or now_vote.state = 'ended' or clock_timestamp() >= now_vote.ends_at then
    raise exception 'That vote has ended.';
  end if;
  update public.scene_ballots b set choice = cast_scene_ballot.choice where b.id = mine.id;
  if private.all_voted(vote) then
    perform private.finish_scene_vote(vote);
    select * into now_vote from public.scene_votes v where v.id = vote;
  end if;
  return now_vote;
end;
$$;
revoke execute on function public.cast_scene_ballot(uuid, text) from public, anon;
grant execute on function public.cast_scene_ballot(uuid, text) to authenticated, service_role;

-- sceneVote.end: any device that reads the vote asks, once its time is over. Refused before that by this database's
-- clock. The first to ask works out the result; everyone after is answered the same.
create function public.end_scene_vote(vote uuid) returns public.scene_votes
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
  if clock_timestamp() < now_vote.ends_at then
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
revoke execute on function public.end_scene_vote(uuid) from public, anon;
grant execute on function public.end_scene_vote(uuid) to authenticated, service_role;

-- The newest vote of each group the reader may read, with the seconds left by this database's clock (a device's own may
-- be wrong) and the reader's own ballot. Runs as the reader, so the read rules above decide; the GM's `my_choice` is
-- always empty. It says nothing of who has voted.
create function public.scene_votes_now(campaign uuid)
returns table (vote_id uuid, group_number integer, called_by uuid, state text, result text, ends_at timestamptz, seconds_left integer, my_choice text)
language sql stable security invoker set search_path = '' as $$
  select distinct on (v.group_number) v.id, v.group_number, v.called_by, v.state, v.result, v.ends_at,
    case when v.state = 'open' then greatest(0, ceil(extract(epoch from v.ends_at - now())))::integer else 0 end,
    (select b.choice from public.scene_ballots b where b.vote_id = v.id and b.player_user_id = (select auth.uid()))
  from public.scene_votes v
  where v.campaign_id = campaign and not v.undone
  order by v.group_number, v.created_at desc, v.id;
$$;
revoke execute on function public.scene_votes_now(uuid) from public, anon;
grant execute on function public.scene_votes_now(uuid) to authenticated, service_role;

-- 4. The log ---------------------------------------------------------------------------------------------------------------

-- The players who vote in it, and the GM; at the call, before the ballots are made, the group's voters.
create function private.log_audience_scene_votes(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare
  this_row jsonb := coalesce(new_row, old_row);
begin
  who_sees := 'group';
  group_no := (this_row ->> 'group_number')::integer;
  select array_agg(b.player_user_id) into readers from public.scene_ballots b
  where b.vote_id = (this_row ->> 'id')::uuid and b.player_user_id is not null;
  if readers is null then
    readers := private.scene_voters((this_row ->> 'campaign_id')::uuid, group_no);
  end if;
end;
$$;
revoke execute on function private.log_audience_scene_votes(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('scene_votes');
insert into public.undoable_makings (name) values ('sceneVote.call');
insert into public.logged_commands (name, level, gm_only) values
  ('sceneVote.call', 'simple', false),
  ('sceneVote.end', 'simple', false);
