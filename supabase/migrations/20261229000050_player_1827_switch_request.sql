-- PM4 of the Player tab (#1827, #1737; docs/specs/player-tab.md, PLT12; ptb-26): while the party is on an expedition, a
-- player's switch to another of their characters is a request to the GM. Outside one it is at once, as before.
--   * public.switch_character does both, so a device never has to know which: it answers the request, or no row when the
--     switch was made. A direct write of members.active_actor_id by a player on an expedition is refused.
--   * The present character stays while a request waits. A dead one, or none, waits too; a player with none, whose
--     character the GM approved during this expedition, switches at once: that approval was the yes.
--   * One request waits for each player: a second takes the first's place.
--   * The expedition ends (ended, or its start undone): the switch happens then, in the same change. The character asked
--     for dies, is archived, is given on or loses its approval: the request ends, and `end_reason` tells the player why.
--   * READERS (hard rule 5): the player who asked and the GM. Another player reads no request and no line of one; they
--     read the switch itself, as they read every switch today.
--   * The GM answers and never asks: the GM's Undo of what a player did to a request is refused (tfg-5).
--
-- What it adds: the table public.character_switches with its rules; public.switch_character (member.setActiveCharacter),
--   public.take_back_character_switch (characterSwitch.takeBack), public.answer_character_switch
--   (characterSwitch.approve and characterSwitch.refuse); a trigger of its own on public.expeditions and one on
--   public.actors; rows in logged_commands, undoable_tables and undoable_makings.
-- What it replaces: private.guard_member_update. Nothing is dropped, renamed or deleted, and no row is changed.
--
-- Locks, always in this order, so that two of these never wait on each other: the expedition, the character asked for,
-- the campaign's requests (an advisory lock), then the rows. So the GM's Yes and the end of the expedition at the same
-- moment switch once.

-- 1. The requests -----------------------------------------------------------------------------------------------------------

create table public.character_switches (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Who asks, and the character they ask to play. The player is empty once that account is deleted.
  player_user_id uuid references public.profiles (id) on delete set null,
  actor_id uuid not null references public.actors (id) on delete cascade,
  expedition_id uuid not null references public.expeditions (id) on delete cascade,
  -- `switched`: the expedition ended while it waited. `ended`: the character can't be played now (`end_reason`).
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'refused', 'takenBack', 'replaced', 'switched', 'ended')),
  end_reason text check (end_reason in ('died', 'archived', 'gone')),
  answered_by uuid references public.profiles (id) on delete set null,
  answered_at timestamptz,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'ended') = (end_reason is not null))
);
create unique index character_switches_one_waiting on public.character_switches (campaign_id, player_user_id) where status = 'waiting' and not undone;
create index character_switches_campaign on public.character_switches (campaign_id, created_at desc);
create index character_switches_player on public.character_switches (player_user_id);
create index character_switches_actor on public.character_switches (actor_id);
create index character_switches_expedition on public.character_switches (expedition_id);
create index character_switches_answered_by on public.character_switches (answered_by);

alter table public.character_switches enable row level security;
revoke all on public.character_switches from anon, authenticated;
-- Update for Undo alone, which runs as the player undoing (private.character_switch_rules).
grant select, update on public.character_switches to authenticated;
grant select, insert, update, delete on public.character_switches to service_role;

create policy "character switches: who asked and the GM read" on public.character_switches
  for select to authenticated using (
    private.is_gm(campaign_id) or (private.is_member(campaign_id) and player_user_id = (select auth.uid()))
  );
create policy "character switches: an undo by who asked" on public.character_switches
  for update to authenticated
  using (private.is_member(campaign_id) and player_user_id = (select auth.uid()))
  with check (private.is_member(campaign_id) and player_user_id = (select auth.uid()));

-- One at a time in a campaign (see Locks, above).
create function private.lock_character_switches(campaign uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('character-switch:' || campaign::text, 0));
$$;
revoke execute on function private.lock_character_switches(uuid) from public, anon, authenticated;

-- Whether the line being undone is the undoer's to undo: what a person did to a request is theirs alone. What an
-- expedition's end or a character's change did to one goes back with that change, whoever undoes it.
create function private.undoes_own_switch() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid
      and (e.actor_user_id = (select auth.uid()) or (e.before is not null and coalesce(e.after ->> 'status' in ('switched', 'ended'), false)))
  );
$$;
revoke execute on function private.undoes_own_switch() from public, anon;
grant execute on function private.undoes_own_switch() to authenticated, service_role;

-- Whether a request an Undo opens again may still wait, asked of the row as it stands before that: its character can be
-- played by the player who asked, no other request of theirs waits, and the same expedition is under way. An Undo puts
-- the request back before the change that ended it, so what that change took is not asked: the character of an `ended`
-- one (private.end_switch_of_character ends it again if it still can't be played), the expedition of a `switched` one.
create function private.switch_may_wait(switch public.character_switches) returns boolean
language sql stable security definer set search_path = '' as $$
  select (switch.status = 'ended' or exists (
      select 1 from public.actors a
      where a.id = switch.actor_id and a.owner_type = 'user' and a.owner_user_id = switch.player_user_id
        and a.approval = 'approved' and a.status not in ('archived', 'dead')
    ))
    and not exists (
      select 1 from public.character_switches s
      where s.campaign_id = switch.campaign_id and s.player_user_id = switch.player_user_id and s.id <> switch.id
        and s.status = 'waiting' and not s.undone
    )
    and (switch.status = 'switched' or exists (
      select 1 from public.expeditions x where x.id = switch.expedition_id and x.ended_at is null and not x.undone
    ));
$$;
revoke execute on function private.switch_may_wait(public.character_switches) from public, anon;
grant execute on function private.switch_may_wait(public.character_switches) to authenticated, service_role;

-- Security invoker on purpose (as private.scene_suggestion_rules): a direct write through the API is refused.
-- `grimoire.switch_ends` is set while the triggers of part 3 write, which an Undo can start too.
create function private.character_switch_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  ending boolean := coalesce(current_setting('grimoire.switch_ends', true), '') = 'on';
  reverting boolean := not ending and nullif(current_setting('grimoire.reverting', true), '') is not null;
  own_columns text[] := array['status', 'end_reason', 'answered_by', 'answered_at', 'undone', 'version', 'updated_at'];
begin
  if (current_user = 'authenticated' and not reverting) or (reverting and not private.undoes_own_switch()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - own_columns) is distinct from (to_jsonb(old) - own_columns) or old.undone or (new.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and old.status <> 'waiting' then
    raise exception 'That request is over.';
  end if;
  if reverting and new.status = 'waiting' and old.status <> 'waiting' and not private.switch_may_wait(old) then
    -- What a person did goes back whole or not at all. One that ended with another change stays ended, and that change
    -- goes back without it.
    if old.status not in ('replaced', 'ended', 'switched') then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
    new.status := case when old.status = 'switched' then 'ended' else old.status end;
    new.end_reason := case when old.status = 'switched' then 'gone' else old.end_reason end;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.character_switch_rules() from public, anon, authenticated;

create trigger check_copy_version before insert or update on public.character_switches
  for each row execute function private.check_copy_version();
create trigger character_switch_rules before update on public.character_switches for each row
  when (not private.gone_account_cleared('public.character_switches', to_jsonb(old), to_jsonb(new))) execute function private.character_switch_rules();
create trigger refuse_when_retired before insert or update or delete on public.character_switches
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.character_switches
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.character_switches
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- A request's lines are its player's own (the GM reads every line).
create function private.log_audience_character_switches(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  owner := (coalesce(new_row, old_row) ->> 'player_user_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_character_switches(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('character_switches');
insert into public.undoable_makings (name) values ('member.setActiveCharacter');
insert into public.logged_commands (name, level, gm_only) values
  ('characterSwitch.takeBack', 'simple', false),
  ('characterSwitch.approve', 'simple', true),
  ('characterSwitch.refuse', 'simple', true);

-- 2. Switching, taking back and answering ------------------------------------------------------------------------------------

-- builds on: private.guard_member_update from 20261019190000_m1_remove_characters.sql
-- As there, and: a player's own write of who they play is refused on an expedition, an Undo of an old switch included.
-- Security invoker, as before: a change the database makes itself (public.switch_character, a first approved character,
-- an archived or given one, the GM's Undo) runs as its owner, and passes.
create or replace function private.guard_member_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id
    or new.user_id is distinct from old.user_id
    or new.base_role is distinct from old.base_role
    or new.joined_at is distinct from old.joined_at then
    raise exception 'Only the active character can be changed here.' using errcode = '42501';
  end if;
  if new.active_actor_id is not null and new.active_actor_id is distinct from old.active_actor_id
    and not exists (
      select 1 from public.actors a
      where a.id = new.active_actor_id and a.campaign_id = new.campaign_id
        and a.owner_type = 'user' and a.owner_user_id = new.user_id
        and a.approval = 'approved' and a.status <> 'archived'
    ) then
    raise exception 'You can only switch to one of your own approved characters.' using errcode = '42501';
  end if;
  if current_user = 'authenticated' and old.base_role = 'player' and new.active_actor_id is distinct from old.active_actor_id
    and exists (select 1 from public.expeditions x where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone) then
    raise exception 'On an expedition your GM must agree to a switch.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- member.setActiveCharacter: the member's own. Answers the request that now waits, or no row when the switch was made
-- (or there was nothing to change). A null character means none, which waits for nobody and so only between expeditions.
create function public.switch_character(campaign uuid, actor uuid) returns setof public.character_switches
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
    return query select * from public.character_switches s where s.id = made;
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
revoke execute on function public.switch_character(uuid, uuid) from public, anon;
grant execute on function public.switch_character(uuid, uuid) to authenticated, service_role;

-- characterSwitch.takeBack: its player, while it waits. A repeat changes nothing.
create function public.take_back_character_switch(switch uuid, seen_version integer default null) returns public.character_switches
language plpgsql security definer set search_path = '' as $$
declare
  found public.character_switches;
begin
  select * into found from public.character_switches s where s.id = switch;
  if found.id is null or found.player_user_id is distinct from (select auth.uid()) or not private.is_member(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_character_switches(found.campaign_id);
  select * into found from public.character_switches s where s.id = switch;
  if found.status = 'takenBack' or found.undone then
    return found;
  end if;
  if found.status = 'switched' then
    raise exception 'The expedition ended, so you switched already.';
  end if;
  if found.status in ('approved', 'refused') then
    raise exception 'Your GM has answered it already.';
  end if;
  if found.status <> 'waiting' then
    raise exception 'That request is over.';
  end if;
  if seen_version is not null and seen_version <> found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  update public.character_switches s set status = 'takenBack' where s.id = found.id returning * into found;
  return found;
end;
$$;
revoke execute on function public.take_back_character_switch(uuid, integer) from public, anon;
grant execute on function public.take_back_character_switch(uuid, integer) to authenticated, service_role;

-- characterSwitch.approve (approve true) and characterSwitch.refuse (approve false): the GM. A Yes switches in the same
-- change. A repeat changes nothing, and nor does a Yes to a switch the expedition's end has just made.
create function public.answer_character_switch(switch uuid, approve boolean, seen_version integer default null) returns public.character_switches
language plpgsql security definer set search_path = '' as $$
declare
  found public.character_switches;
begin
  select * into found from public.character_switches s where s.id = switch;
  if found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if approve is null then
    raise exception 'Say yes or no.';
  end if;
  perform 1 from public.actors a where a.id = found.actor_id for share;
  perform private.lock_character_switches(found.campaign_id);
  select * into found from public.character_switches s where s.id = switch;
  if (found.status in ('approved', 'refused') and private.repeated_request('character_switches', found.id))
    or (approve and found.status = 'switched') then
    return found;
  end if;
  if found.undone or found.status = 'takenBack' then
    raise exception 'Its player took it back.';
  end if;
  if found.status = 'replaced' then
    raise exception 'Its player has asked for another character since.';
  end if;
  if found.status = 'switched' then
    raise exception 'The expedition ended, so its player switched already.';
  end if;
  if found.status = 'ended' then
    raise exception 'That character can''t be played now.';
  end if;
  if found.status <> 'waiting' then
    raise exception 'You have answered that already.';
  end if;
  if seen_version is not null and seen_version <> found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if approve then
    update public.members m set active_actor_id = found.actor_id
    where m.campaign_id = found.campaign_id and m.user_id = found.player_user_id;
  end if;
  update public.character_switches s
  set status = case when approve then 'approved' else 'refused' end, answered_by = (select auth.uid()), answered_at = now()
  where s.id = found.id returning * into found;
  return found;
end;
$$;
revoke execute on function public.answer_character_switch(uuid, boolean, integer) from public, anon;
grant execute on function public.answer_character_switch(uuid, boolean, integer) to authenticated, service_role;

-- 3. What ends a request by itself ---------------------------------------------------------------------------------------------

-- The expedition ends, or its start is undone: each switch that waits happens now, in the same change, so the Undo of
-- the end takes the switch back with it.
create function private.switch_at_trip_end() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  waiting public.character_switches;
begin
  perform 1 from public.actors a
  where a.id in (select s.actor_id from public.character_switches s where s.expedition_id = new.id and s.status = 'waiting' and not s.undone)
  order by a.id for share;
  perform private.lock_character_switches(new.campaign_id);
  perform set_config('grimoire.switch_ends', 'on', true);
  for waiting in
    select * from public.character_switches s where s.expedition_id = new.id and s.status = 'waiting' and not s.undone order by s.created_at, s.id
  loop
    update public.members m set active_actor_id = waiting.actor_id
    where m.campaign_id = waiting.campaign_id and m.user_id = waiting.player_user_id;
    update public.character_switches s set status = 'switched' where s.id = waiting.id;
  end loop;
  perform set_config('grimoire.switch_ends', '', true);
  return null;
end;
$$;
revoke execute on function private.switch_at_trip_end() from public, anon, authenticated;

-- Named to run after log_change, so that these lines follow the change's own.
create trigger switch_at_trip_end after update of ended_at, undone on public.expeditions
  for each row when (old.ended_at is null and not old.undone and (new.ended_at is not null or new.undone))
  execute function private.switch_at_trip_end();

-- The character asked for can't be played any more: dead, archived, somebody else's, or not approved.
create function private.end_switch_of_character() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_character_switches(new.campaign_id);
  perform set_config('grimoire.switch_ends', 'on', true);
  update public.character_switches s
  set status = 'ended', end_reason = case new.status when 'dead' then 'died' when 'archived' then 'archived' else 'gone' end
  where s.actor_id = new.id and s.status = 'waiting' and not s.undone
    and (new.status in ('dead', 'archived') or new.approval <> 'approved' or new.owner_type <> 'user' or new.owner_user_id is distinct from s.player_user_id);
  perform set_config('grimoire.switch_ends', '', true);
  return null;
end;
$$;
revoke execute on function private.end_switch_of_character() from public, anon, authenticated;

create trigger switch_ends_with_character after update of status, approval, owner_type, owner_user_id on public.actors
  for each row when (new.status is distinct from old.status or new.approval is distinct from old.approval
    or new.owner_type is distinct from old.owner_type or new.owner_user_id is distinct from old.owner_user_id)
  execute function private.end_switch_of_character();
