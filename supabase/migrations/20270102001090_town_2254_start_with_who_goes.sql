-- Start expedition with who goes, from a town (#2254, TWN14; docs/specs/town.md, "TWN14: Start expedition, and those who
-- stay"; L3).
--   1. `who`, a new last argument of public.start_expedition and public.start_expedition_at: the characters who go. Without
--      it everybody goes, so the app that is live goes on as it does. An empty list is refused.
--   2. private.stay_in_towns: each character in play who is not in that list keeps their town and their place there. One with
--      no row that counts in public.character_settlements gets one before the expedition is made: without it they would
--      count as one who travels, and their player would read the party. Undo of Start marks those rows undone with the
--      expedition. A character who is in no town cannot stay: there is no place to keep.
--   3. private.expedition_rules: a given list is who went; none is everybody, as before.
--   4. private.follow_into_group: one who stayed is no member of the group that travels.
--   5. public.call_scene_vote: no vote for the party from one who stayed.
--   6. private.stays_behind, private.in_my_group, private.group_read_as: a player's hireling stays where the player's
--      characters in play all stay. It has the party's group number and no row in a town, so through it the player read the
--      party that left.
-- A new question "who is in this group" asks private.stays_behind.
-- Adds two functions (private.stay_in_towns, private.hireling_stays). Replaces six with the same signatures, settings and
-- rights. Three get the new argument: their old versions are dropped here, so that a call without `who` finds one function.
-- Changes no table and no stored row.

-- 6. --------------------------------------------------------------------------------------------------------------------

-- Whether a player's hireling stays behind: at least one of the player's characters in play does, and none is with the party.
create function private.hireling_stays(hireling uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(exists (
    select 1 from public.character_settlements s
    where s.actor_id = a.id and s.left_by is null and not s.undone and private.went_without(s)
  )), false)
  from public.actors h
  join public.actors a on a.campaign_id = h.campaign_id and a.owner_type = 'user' and a.owner_user_id = h.owner_user_id
    and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  where h.id = hireling_stays.hireling and h.kind = 'hireling' and h.owner_type = 'user';
$$;
revoke execute on function private.hireling_stays(uuid) from public, anon, authenticated;

-- builds on: private.stays_behind from 20270102000180_town_2245_who_is_where.sql
create or replace function private.stays_behind(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.character_settlements s
    where s.actor_id = stays_behind.actor and s.left_by is null and not s.undone and private.went_without(s)
  ) or private.hireling_stays(stays_behind.actor);
$$;

-- builds on: private.in_my_group from 20270102000180_town_2245_who_is_where.sql
create or replace function private.in_my_group(campaign uuid, group_no integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select private.is_member(campaign) and exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = campaign and m.group_number = group_no
      and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
      and a.approval = 'approved' and a.status = 'active'
      and not exists (
        select 1 from public.character_settlements s
        where s.actor_id = a.id and s.left_by is null and not s.undone and private.went_without(s)
      )
      and (a.kind <> 'hireling' or not private.hireling_stays(a.id))
  )
  );
end;
$$;

-- builds on: private.group_read_as from 20270102000180_town_2245_who_is_where.sql
create or replace function private.group_read_as(campaign uuid, group_no integer, as_player uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when as_player is null then private.in_my_group(campaign, group_no)
    else private.is_gm(campaign)
      and exists (select 1 from public.members mb where mb.campaign_id = campaign and mb.user_id = as_player)
      and exists (
        select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
        where m.campaign_id = campaign and m.group_number = group_no
          and a.owner_type = 'user' and a.owner_user_id = as_player
          and a.approval = 'approved' and a.status = 'active'
          and not exists (
            select 1 from public.character_settlements s
            where s.actor_id = a.id and s.left_by is null and not s.undone and private.went_without(s)
          )
          and (a.kind <> 'hireling' or not private.hireling_stays(a.id))
      )
  end;
$$;

-- 1 and 2. ---------------------------------------------------------------------------------------------------------------

-- Those in play who are not `going` keep their town. The GM's; private.begin_expedition calls it before the expedition is
-- made. Security definer: nobody writes public.character_settlements but a function.
create function private.stay_in_towns(campaign uuid, going uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  one record;
begin
  if not private.is_gm(stay_in_towns.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- As public.move_in_town, in the same order: a move and a start of one moment wait for each other.
  perform 1 from public.actors a where a.campaign_id = stay_in_towns.campaign and a.kind = 'pc' order by a.id for no key update;
  -- Asked again: another start may have finished while this one waited.
  if exists (select 1 from public.expeditions x where x.campaign_id = stay_in_towns.campaign and x.ended_at is null and not x.undone) then
    raise exception 'An expedition is already under way. End it first.';
  end if;
  if exists (
    select 1 from unnest(stay_in_towns.going) g(id)
    where not exists (
      select 1 from public.actors a
      where a.id = g.id and a.campaign_id = stay_in_towns.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
    )
  ) then
    raise exception 'Only a character in play can go.';
  end if;
  for one in
    select a.id, c.town_id, c.expedition_id, x.ended_at
    from public.actors a
    left join private.characters_in_towns(stay_in_towns.campaign) c on c.actor_id = a.id
    left join public.expeditions x on x.id = c.expedition_id
    where a.campaign_id = stay_in_towns.campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and not (a.id = any (stay_in_towns.going))
    order by a.created_at, a.id
  loop
    if one.town_id is null then
      raise exception 'Only a character in a town can stay behind.';
    end if;
    continue when exists (
      select 1 from public.character_settlements s
      where s.actor_id = one.id and s.left_by is null and not s.undone
        and s.place_id = one.town_id and s.expedition_id is not distinct from one.expedition_id
    );
    -- A row from before an expedition that took the character along closes here, as at a move.
    update public.character_settlements s set left_by = 'expedition' where s.actor_id = one.id and s.left_by is null and not s.undone;
    insert into public.character_settlements (campaign_id, actor_id, place_id, arrived_seconds, expedition_id)
    values (stay_in_towns.campaign, one.id, one.town_id, coalesce(one.ended_at, 0), one.expedition_id);
  end loop;
end;
$$;
revoke execute on function private.stay_in_towns(uuid, uuid[]) from public, anon;
grant execute on function private.stay_in_towns(uuid, uuid[]) to authenticated, service_role;

drop function public.start_expedition(uuid, text, text);
drop function public.start_expedition_at(uuid, text, uuid);
drop function private.begin_expedition(uuid, text, text, uuid);

-- As there, and `who` goes (null: everybody). A repeated request asks for the GM first, as the first did, and gives back an
-- expedition of this campaign alone (#2487).
-- builds on: private.begin_expedition from 20261106140000_m8b_0_places_from_packs.sql
create function private.begin_expedition(campaign uuid, mode_id text, place_name text, place uuid, who uuid[]) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid;
  expedition public.expeditions;
  there uuid := place;
  there_name text;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('expeditions');
  if made is not null then
    select * into expedition from public.expeditions x where x.id = made and x.campaign_id = campaign;
    if expedition.id is null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return expedition;
  end if;
  if cardinality(who) = 0 then
    raise exception 'Pick who goes first.';
  end if;
  if exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'An expedition is already under way. End it first.';
  end if;
  if place is not null then
    select p.name into there_name from public.places p where p.id = private.place_in_campaign(campaign, place);
  elsif place_name is not null and length(trim(place_name)) > 200 then
    raise exception 'A place''s name is at most 200 characters.';
  elsif place_name is not null and length(trim(place_name)) > 0 then
    there_name := trim(place_name);
  end if;
  if who is not null then
    perform private.stay_in_towns(campaign, who);
  end if;
  insert into public.expeditions (campaign_id, mode, who_went) values (campaign, trim(mode_id), coalesce(who, '{}')) returning * into expedition;
  if there_name is not null then
    insert into public.expedition_places (campaign_id, expedition_id, name, mode)
    values (campaign, expedition.id, there_name, expedition.mode);
    if there is null then
      there := private.place_named(campaign, there_name);
    end if;
    insert into public.group_places (campaign_id, expedition_id, group_number, place_id)
    select campaign, expedition.id, g.n, there
    from (
      select distinct m.group_number as n from public.party_group_members m
      where m.campaign_id = campaign
      union select 1
    ) g
    where exists (select 1 from public.party_groups pg where pg.campaign_id = campaign and pg.number = g.n)
      -- A group whose characters all stay is not on the way.
      and (who is null or g.n in (select private.travelling_groups(campaign)));
  end if;
  update public.campaigns c set mode = 'adventure' where c.id = campaign and c.mode <> 'adventure';
  return expedition;
end;
$$;
revoke execute on function private.begin_expedition(uuid, text, text, uuid, uuid[]) from public, anon;
grant execute on function private.begin_expedition(uuid, text, text, uuid, uuid[]) to authenticated, service_role;

-- builds on: public.start_expedition from 20261106140000_m8b_0_places_from_packs.sql
create function public.start_expedition(campaign uuid, mode_id text, place_name text default null, who uuid[] default null) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
begin
  return private.begin_expedition(campaign, mode_id, place_name, null, who);
end;
$$;
revoke execute on function public.start_expedition(uuid, text, text, uuid[]) from public, anon;
grant execute on function public.start_expedition(uuid, text, text, uuid[]) to authenticated, service_role;

-- builds on: public.start_expedition_at from 20261106140000_m8b_0_places_from_packs.sql
create function public.start_expedition_at(campaign uuid, mode_id text, place uuid, who uuid[] default null) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
begin
  if place is null then
    raise exception 'That place isn''t in this campaign.';
  end if;
  return private.begin_expedition(campaign, mode_id, null, place, who);
end;
$$;
revoke execute on function public.start_expedition_at(uuid, text, uuid, uuid[]) from public, anon;
grant execute on function public.start_expedition_at(uuid, text, uuid, uuid[]) to authenticated, service_role;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- As there, and a list of who goes is kept, less anybody who is not in play.
-- builds on: private.expedition_rules from 20261225030000_fix_1589_downtime_undo_checks.sql
create or replace function private.expedition_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select c.seconds into new.started_at from public.campaign_clocks c where c.campaign_id = new.campaign_id;
    new.started_at := coalesce(new.started_at, 0);
    new.ended_at := null;
    new.summary := null;
    new.ended_safe := null;
    new.undone := false;
    new.started_by := (select auth.uid());
    select s.id into new.session_id from public.sessions s
    where s.campaign_id = new.campaign_id and s.ended_at is null and not s.undone;
    select coalesce(array_agg(a.id order by a.created_at, a.id), '{}') into new.who_went from public.actors a
    where a.campaign_id = new.campaign_id and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and (coalesce(cardinality(new.who_went), 0) = 0 or a.id = any (new.who_went));
    return new;
  end if;
  if old.undone then
    raise exception 'That expedition was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.started_at is distinct from old.started_at
    or new.who_went is distinct from old.who_went or new.session_id is distinct from old.session_id
    or new.started_by is distinct from old.started_by then
    raise exception 'That can''t be changed.';
  end if;
  -- #1589: Downtime has started since the End, so its Undo comes after the Undo of that.
  if nullif(current_setting('grimoire.reverting', true), '') is not null
    and old.ended_at is not null and new.ended_at is null and not new.undone
    and exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.mode = 'downtime') then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  -- An expedition under way has no answer: Undo of End forgets it with the same change.
  if new.ended_at is null then
    new.ended_safe := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- As there, and one who stayed in a town takes no group to the party's place, and holds none back from it.
-- builds on: private.follow_into_group from 20261226021641_scene_2098_town_opens.sql
create or replace function private.follow_into_group() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was public.group_places;
  there public.group_places;
  trip uuid;
  visit uuid;
begin
  if new.group_number = old.group_number or nullif(current_setting('grimoire.reverting', true), '') is not null
    or private.stays_behind(new.actor_id) then
    return null;
  end if;
  if exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = new.campaign_id and m.group_number = new.group_number and m.actor_id <> new.actor_id
      and a.approval = 'approved' and a.status = 'active' and not private.stays_behind(a.id)
  ) then
    return null;
  end if;
  select x.id into trip from public.expeditions x where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone;
  if trip is null then
    return null;
  end if;
  was := private.current_group_place(new.campaign_id, old.group_number);
  there := private.current_group_place(new.campaign_id, new.group_number);
  if (there.id is null and was.id is null)
    or (there.id is not null and there.place_id is not distinct from was.place_id and there.shown = coalesce(was.shown, false)
      and private.shown_pieces(there.id) = private.shown_pieces(was.id)
      and private.visit_shown(there.id) = private.visit_shown(was.id)) then
    return null;
  end if;
  if there.id is not null then
    update public.group_places gp set moved_on = true where gp.id = there.id;
  end if;
  insert into public.group_places (campaign_id, expedition_id, group_number, place_id, shown, town_shown_at, came_at)
  values (new.campaign_id, trip, new.group_number, was.place_id, coalesce(was.shown, false), was.town_shown_at, coalesce(was.came_at, was.created_at))
  returning id into visit;
  if was.id is not null then
    insert into public.piece_shows (campaign_id, group_place_id, piece_id, group_number, shown, shown_at)
    select new.campaign_id, visit, s.piece_id, new.group_number, true, s.shown_at
    from public.piece_shows s
    join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
    where s.group_place_id = was.id and s.shown and not s.undone
    order by s.shown_at, s.id;
  end if;
  return null;
end;
$$;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- As there, and one who stayed in a town calls no vote: the party that left is not theirs to ask.
-- builds on: public.call_scene_vote from 20270102000900_db_2487_repeated_request_check.sql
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
    and a.kind = 'pc' and a.owner_type = 'user' and a.approval = 'approved' and a.status = 'active' and not private.stays_behind(a.id);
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
