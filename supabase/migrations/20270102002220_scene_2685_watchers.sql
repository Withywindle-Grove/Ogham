-- A player whose only character died reads on with the group the character was in, as a watcher, until the player has a
-- character in play again (#2685; docs/design/rulings/small-scene-changes-2026-12-30.md, ssc-1 to ssc-5).
--
-- What it changes, plainly.
--   1. Who watches (private.watch_of): a player of the campaign with no approved character or hireling in play, and with a
--      character who is dead. They watch the group of the one who died last. One who stayed in a town while the party was
--      away was not with the group, so their player watches nobody. Nothing is stored: the Undo of Dies, or a new character
--      in play, ends it at once.
--   2. What a watcher reads: what the group's players read (private.in_my_group and private.group_read_as say yes, and so
--      does every read that asks them), the group's travel lines, and its votes: one that is open now, or was called since
--      the death. Never an older result, and never a ballot.
--   3. What a watcher does: nothing. Each function and rule by which a player acts for the group asks
--      private.plays_in_group now, which is the old private.in_my_group word for word: an activity, the roll to find the
--      way, a forced march and its Undo, a camp, its steps and their Undo. What any member may do for the group asks
--      private.only_watches: the marching order and its saved orders, and the weather's roll and its Undo. A trigger on three
--      tables refuses the rest, by a tap or by an Undo of what they did while their character lived: to move anyone to
--      another group or join groups up (so nobody chooses which group they watch), to take back an activity, and to end or
--      take back a vote. A ballot that waited for the one who died is refused, and no longer holds the vote open.
--   4. The page is told which group its reader watches: in the small and the whole read of the Scene (`my_member`), and for
--      the GM who looks as that player in public.watched_group.
-- It replaces fourteen functions (same signatures, settings and rights) and seven rules of access, and adds eight functions and
-- three triggers.
-- It drops no data and changes no stored row.
-- no-canary: public.watched_group gives a group's number alone, which every member reads (party_group_members).

-- 1. Who plays, and who watches ------------------------------------------------------------------------------------------------

-- Whether a person has a character or a hireling of their own in play in the group, and with it.
create function private.plays_as(campaign uuid, group_no integer, reader uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = plays_as.campaign and m.group_number = plays_as.group_no
      and a.owner_type = 'user' and a.owner_user_id = plays_as.reader
      and a.approval = 'approved' and a.status = 'active'
      and not exists (
        select 1 from public.character_settlements s
        where s.actor_id = a.id and s.left_by is null and not s.undone and private.went_without(s)
      )
      and (a.kind <> 'hireling' or not private.hireling_stays(a.id))
  );
end;
$$;
revoke execute on function private.plays_as(uuid, integer, uuid) from public, anon, authenticated;

-- Who may act for a group: the reader plays in it.
create function private.plays_in_group(campaign uuid, group_no integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return private.is_member(campaign) and private.plays_as(campaign, group_no, (select auth.uid()));
end;
$$;
revoke execute on function private.plays_in_group(uuid, integer) from public, anon;
grant execute on function private.plays_in_group(uuid, integer) to authenticated, service_role;

-- The group a person watches, and since when; nothing for everybody else. The first two tests are the cheap ones: this is
-- asked for each row that a player may not read as one who plays.
create function private.watch_of(campaign uuid, reader uuid, out group_no integer, out since timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  dead record;
  here public.character_settlements;
  trip record;
begin
  if watch_of.reader is null
    or not exists (
      select 1 from public.actors a
      where a.campaign_id = watch_of.campaign and a.owner_type = 'user' and a.owner_user_id = watch_of.reader
        and a.kind = 'pc' and a.approval = 'approved' and a.status = 'dead'
    )
    or exists (
      select 1 from public.actors a
      where a.campaign_id = watch_of.campaign and a.owner_type = 'user' and a.owner_user_id = watch_of.reader
        and a.approval = 'approved' and a.status = 'active'
    )
    or not exists (
      select 1 from public.members b
      where b.campaign_id = watch_of.campaign and b.user_id = watch_of.reader and b.base_role = 'player'
    ) then
    return;
  end if;
  -- The one who died last. A death has its line in the log; one with no line counts from the row's last change.
  select a.id, m.group_number, coalesce(d.at, a.updated_at) as at into dead
  from public.actors a
  join public.party_group_members m on m.actor_id = a.id and m.campaign_id = a.campaign_id
  cross join lateral (
    select max(e.created_at) as at from public.events e
    where e.campaign_id = a.campaign_id and e.target_table = 'actors' and e.target_id = a.id and e.after ->> 'status' = 'dead'
  ) d
  where a.campaign_id = watch_of.campaign and a.owner_type = 'user' and a.owner_user_id = watch_of.reader
    and a.kind = 'pc' and a.approval = 'approved' and a.status = 'dead'
  order by d.at desc nulls last, a.updated_at desc, a.id desc
  limit 1;
  if dead.id is null then
    return;
  end if;
  -- Whether that one had stayed in a town: asked of the trip under way at the death, as private.went_without asks it of
  -- the last one. A trip that began later left no dead behind.
  select * into here from public.character_settlements s where s.actor_id = dead.id and s.left_by is null and not s.undone limit 1;
  if here.id is not null then
    select x.id, x.ended_at, x.who_went into trip from public.expeditions x
    where x.campaign_id = watch_of.campaign and not x.undone and x.created_at <= dead.at
    order by x.created_at desc, x.id desc limit 1;
    if trip.id is not null and trip.id is distinct from here.expedition_id and not (dead.id = any (trip.who_went))
      and not (trip.ended_at is not null and private.trip_ends_in(trip.id, dead.id, here.place_id)) then
      return;
    end if;
  end if;
  group_no := dead.group_number;
  since := dead.at;
end;
$$;
revoke execute on function private.watch_of(uuid, uuid) from public, anon, authenticated;

-- The players who watch a group now.
create function private.group_watchers(campaign uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(b.user_id), '{}'::uuid[])
  from public.members b cross join lateral private.watch_of(b.campaign_id, b.user_id) w
  where b.campaign_id = group_watchers.campaign and b.base_role = 'player' and w.group_no = group_watchers.group_no;
$$;
revoke execute on function private.group_watchers(uuid, integer) from public, anon, authenticated;

-- 2. What a watcher reads -------------------------------------------------------------------------------------------------------

-- Who may read what a group reads. Never ask this before an act: private.plays_in_group is for that.
-- builds on: private.in_my_group from 20270102001870_town_2254_start_with_who_goes.sql
create or replace function private.in_my_group(campaign uuid, group_no integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return private.is_member(campaign) and (
    private.plays_as(campaign, group_no, (select auth.uid()))
    or coalesce((select w.group_no = in_my_group.group_no from private.watch_of(in_my_group.campaign, (select auth.uid())) w), false)
  );
end;
$$;

-- builds on: private.group_read_as from 20270102001870_town_2254_start_with_who_goes.sql
create or replace function private.group_read_as(campaign uuid, group_no integer, as_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when as_player is null then private.in_my_group(campaign, group_no)
    else private.is_gm(campaign)
      and exists (select 1 from public.members mb where mb.campaign_id = campaign and mb.user_id = as_player)
      and (
        private.plays_as(campaign, group_no, as_player)
        or coalesce((select w.group_no = group_read_as.group_no from private.watch_of(group_read_as.campaign, as_player) w), false)
      )
  end;
$$;

-- Who reads a line of the group's (never who acts): its players, and those who watch it.
-- builds on: private.group_readers from 20270102001740_town_2245_who_is_where.sql
create or replace function private.group_readers(campaign uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct a.owner_user_id), '{}'::uuid[]) || private.group_watchers(group_readers.campaign, group_readers.group_no)
  from public.party_group_members m join public.actors a on a.id = m.actor_id
  where m.campaign_id = campaign and m.group_number = group_no
    and a.owner_type = 'user' and a.owner_user_id is not null
    and a.approval = 'approved' and a.status = 'active' and not private.stays_behind(a.id);
$$;

-- A group's vote, to one who watches the group: open now, or called since the death.
create function private.watches_vote(campaign uuid, group_no integer, state text, called timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member(watches_vote.campaign) and coalesce((
    select w.group_no = watches_vote.group_no and (watches_vote.state = 'open' or watches_vote.called >= w.since)
    from private.watch_of(watches_vote.campaign, (select auth.uid())) w
  ), false);
$$;
revoke execute on function private.watches_vote(uuid, integer, text, timestamptz) from public, anon;
grant execute on function private.watches_vote(uuid, integer, text, timestamptz) to authenticated, service_role;

alter policy "scene votes: who votes in it and the GM read" on public.scene_votes
  using (
    private.is_gm(campaign_id)
    or exists (select 1 from public.scene_ballots b where b.vote_id = scene_votes.id and b.player_user_id = (select auth.uid()))
    or private.watches_vote(campaign_id, group_number, state, created_at)
  );

-- builds on: private.log_audience_scene_votes from 20261226021545_m8v_1660_votes.sql
create or replace function private.log_audience_scene_votes(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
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
  select array_agg(distinct r) into readers
  from unnest(readers || private.group_watchers((this_row ->> 'campaign_id')::uuid, group_no)) r;
end;
$$;

-- builds on: private.finish_scene_vote from 20261226021545_m8v_1660_votes.sql
create or replace function private.finish_scene_vote(vote uuid, request uuid default null) returns void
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
    ended.group_number, array(
      select distinct r from unnest(coalesce(array_agg(b.player_user_id) filter (where b.player_user_id is not null), '{}'::uuid[])
        || private.group_watchers(ended.campaign_id, ended.group_number)) r
    ), finish_scene_vote.request
  from public.scene_ballots b where b.vote_id = ended.id;
end;
$$;

-- 3. What a watcher never does ---------------------------------------------------------------------------------------------------

-- Whether the reader only watches a group of the campaign.
create function private.only_watches(campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select w.group_no from private.watch_of(only_watches.campaign, (select auth.uid())) w) is not null;
$$;
revoke execute on function private.only_watches(uuid) from public, anon;
grant execute on function private.only_watches(uuid) to authenticated, service_role;

-- A change that the reader's own request makes, in whatever function or Undo. The GM's changes, and those of a player who
-- plays, pass.
create function private.refuse_a_watcher() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.only_watches(new.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.refuse_a_watcher() from public, anon, authenticated;
create trigger a_watcher_moves_nobody before update on public.party_group_members
  for each row when (old.group_number is distinct from new.group_number) execute function private.refuse_a_watcher();
create trigger a_watcher_takes_back_no_activity before update on public.activity_runs
  for each row execute function private.refuse_a_watcher();
create trigger a_watcher_ends_no_vote before update on public.scene_votes
  for each row execute function private.refuse_a_watcher();

alter policy "marching orders: members change it, as the rules allow" on public.marching_orders
  using (private.is_member(campaign_id) and not private.only_watches(campaign_id))
  with check (private.is_member(campaign_id) and not private.only_watches(campaign_id));
alter policy "weather rolls: a member enters one" on public.weather_rolls
  with check (private.is_member(campaign_id) and not private.only_watches(campaign_id));
alter policy "weather rolls: the GM changes one, the entrant undoes it" on public.weather_rolls
  using (private.is_gm(campaign_id) or (private.is_member(campaign_id) and entered_by = (select auth.uid()) and not private.only_watches(campaign_id)))
  with check (private.is_gm(campaign_id) or (private.is_member(campaign_id) and entered_by = (select auth.uid()) and not private.only_watches(campaign_id)));
alter policy "scene votes: an undo by the caller" on public.scene_votes
  using (called_by = (select auth.uid()) and private.is_member(campaign_id) and not private.only_watches(campaign_id))
  with check (called_by = (select auth.uid()) and private.is_member(campaign_id) and not private.only_watches(campaign_id));

-- builds on: public.apply_activity from 20270102000900_db_2487_repeated_request_check.sql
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
      private.plays_in_group(run.campaign_id, run.group_number)
      and (private.activity_who(run.campaign_id, run.activity_id) <> 'one'
        or not exists (select 1 from unnest(run.actor_ids || run.finder_id) w where w is not null and not private.actor_is_mine(w)))
    )) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return run;
  end if;
  if not (private.is_gm(campaign) or private.plays_in_group(campaign, group_no)) then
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

-- builds on: public.enter_lost_roll from 20270102000900_db_2487_repeated_request_check.sql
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
      or not (private.is_gm(row_now.campaign_id) or (private.getting_lost_open(row_now.campaign_id) and private.plays_in_group(row_now.campaign_id, row_now.group_number))) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return row_now;
  end if;
  select * into row_now from public.group_lost l where l.id = lost for update;
  if row_now.id is null
    or not (private.is_gm(row_now.campaign_id) or (private.getting_lost_open(row_now.campaign_id) and private.plays_in_group(row_now.campaign_id, row_now.group_number))) then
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

-- builds on: public.force_march from 20270102000900_db_2487_repeated_request_check.sql
create or replace function public.force_march(campaign uuid, group_no integer, added integer, seen_version integer default null)
returns public.travel_groups
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('travel_groups');
  row_now public.travel_groups;
begin
  if cardinality(done) > 0 then
    select * into row_now from public.travel_groups t where t.id = done[1];
    if row_now.id is null or not (private.is_gm(row_now.campaign_id) or private.plays_in_group(row_now.campaign_id, row_now.group_number)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return row_now;
  end if;
  if not (private.is_gm(campaign) or private.plays_in_group(campaign, group_no)) then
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

-- builds on: public.open_camp from 20270102000900_db_2487_repeated_request_check.sql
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
    if cmp.id is null or not (private.is_gm(cmp.campaign_id) or private.plays_in_group(cmp.campaign_id, cmp.group_number)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return cmp;
  end if;
  if not (private.is_gm(campaign) or private.plays_in_group(campaign, group_no)) then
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

-- builds on: private.camp_for_me from 20261103170000_m5b_4_camp_night.sql
create or replace function private.camp_for_me(camp uuid) returns public.camps
language plpgsql security definer set search_path = '' as $$
declare
  cmp public.camps;
begin
  select * into cmp from public.camps c where c.id = camp and not c.undone for update;
  if cmp.id is null or not (private.is_gm(cmp.campaign_id) or private.plays_in_group(cmp.campaign_id, cmp.group_number)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if cmp.expedition_id is distinct from private.expedition_under_way(cmp.campaign_id) or cmp.applied_at is not null then
    raise exception 'That camp is over.';
  end if;
  return cmp;
end;
$$;

-- builds on: private.undo_own_march from 20261226021550_m8s_1661_suggestions.sql
create or replace function private.undo_own_march(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null
    or picked.type <> 'travel.forceMarch' or picked.target_table <> 'travel_groups' or picked.audience <> 'group'
    or picked.actor_user_id is distinct from (select auth.uid())
    or not coalesce((select auth.uid()) = any (picked.group_user_ids), false)
    or not coalesce(private.plays_in_group(picked.campaign_id, picked.group_number), false) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.events e
    where e.campaign_id = picked.campaign_id
      and picked.request_id is not null and e.request_id = picked.request_id
      and e.actor_user_id is not distinct from picked.actor_user_id
      and e.target_table not in ('travel_groups', 'travel_group_secrets', 'group_places', 'places', 'place_notes', 'scene_suggestions')
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.undo_body(event_id);
end;
$$;

alter policy "camps: undone by the GM or the group's players" on public.camps
  using (private.is_gm(campaign_id) or private.plays_in_group(campaign_id, group_number))
  with check (private.is_gm(campaign_id) or private.plays_in_group(campaign_id, group_number));
alter policy "camp entries: undone by the GM or the group's players" on public.camp_entries
  using (private.is_gm(campaign_id) or private.plays_in_group(campaign_id, group_number))
  with check (private.is_gm(campaign_id) or private.plays_in_group(campaign_id, group_number));

-- builds on: public.cast_scene_ballot from 20261226021545_m8v_1660_votes.sql
create or replace function public.cast_scene_ballot(vote uuid, choice text) returns public.scene_votes
language plpgsql security definer set search_path = '' as $$
declare
  mine public.scene_ballots;
  now_vote public.scene_votes;
begin
  select * into mine from public.scene_ballots b where b.vote_id = vote and b.player_user_id = (select auth.uid());
  if mine.id is null or not private.is_member(mine.campaign_id)
    or (select w.group_no from private.watch_of(mine.campaign_id, (select auth.uid())) w) is not null then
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

-- builds on: private.all_voted from 20261226021545_m8v_1660_votes.sql
create or replace function private.all_voted(vote uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.scene_ballots b join public.members m on m.campaign_id = b.campaign_id and m.user_id = b.player_user_id
    where b.vote_id = vote and b.choice is null
      and (select w.group_no from private.watch_of(b.campaign_id, b.player_user_id) w) is null
  );
$$;

-- 4. The page is told -------------------------------------------------------------------------------------------------------------

-- The group that the reader watches, or that the named player does (for the GM alone); null for none.
create function public.watched_group(campaign uuid, as_player uuid default null) returns integer
language sql stable security definer set search_path = '' as $$
  select case
    when not private.is_member(watched_group.campaign) then null
    when as_player is null or as_player = (select auth.uid()) then (select w.group_no from private.watch_of(watched_group.campaign, (select auth.uid())) w)
    when private.is_gm(watched_group.campaign) then (select w.group_no from private.watch_of(watched_group.campaign, as_player) w)
  end;
$$;
revoke execute on function public.watched_group(uuid, uuid) from public, anon;
grant execute on function public.watched_group(uuid, uuid) to authenticated, service_role;

-- builds on: private.scene_part_my_member from 20261207140000_perf_738_host_parts.sql
create or replace function private.scene_part_my_member(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('active_actor_id', m.active_actor_id, 'watches', public.watched_group(m.campaign_id))), '[]'::jsonb)
  from public.members m where m.campaign_id = campaign and m.user_id = (select auth.uid());
$$;
