-- DT-A (#944; docs/specs/dungeon-turn.md, Implementation Decisions DT1, DT2, DT3 and DT4, Testing Decisions "Seam 2";
-- sitting B, sb-1 and sb-2): the database of the dungeon turn. No screen reads it yet (DT-C to DT-G build them).
--   1. public.turn_actions: a character's Player Action for the turn (DT2). One live line a character: a new choice
--      closes the old line ("replaced") and makes a new one; Clear closes it ("cleared"); the clock moving on closes
--      every live line of the campaign ("turn", below). Nothing is erased (hard rule 4): a line is closed, or marked
--      undone by an Undo, never removed. A line holds the character, the group it acts for, the clock when chosen (the
--      turn), the party's place then (its id only), the action's id and the name shown for it, the player's words for
--      Something else…, and who set it. Never a chance: an action's chance is the pack's, read by the GM's sheet.
--      Every member of the campaign reads every line (sb-2, replacing P-11's "their own"), and every member reads its
--      log lines; a player writes only their own characters' lines, the GM any character's.
--      public.set_turn_action (turnAction.set) and public.clear_turn_action (turnAction.clear).
--   2. public.turn_states: the group's turn state (DT1): the familiar mark, set by the GM's switch
--      (public.set_turn_familiar, turn.setFamiliar), closed when the clock moves on. The GM's alone.
--   3. The clock moving on (Next turn, Advance by…, Move on, a rest, a travel day, Set time…: any change of the clock's
--      seconds) closes the campaign's live lines and familiar marks in the same request (private.close_turn, a trigger on
--      public.campaign_clocks), so the clock's one Undo opens them again. An Undo's own put-back of the clock closes
--      nothing. A Set time… correction therefore closes the turn's lines too: what is chosen after it is a new line at the
--      new clock (the spec's "Fragile" note).
--   4. public.way_reveals: a `hidden` route revealed for the campaign (DT3, way.reveal): one standing row a way, shown or
--      hidden again; public.reveal_way, the GM's alone. The players' ways on (public.campaign_ways_on) send a hidden
--      route once it is shown, never before (hard rule 5). The rows are the GM's alone.
--   5. public.door_states: a door's state for the campaign (DT4, door.setState): stuck, locked, open or spiked; one
--      standing row a door, made at its first change; with none the door is as the pack has it (locked when the route
--      has `locked`, else stuck). public.set_door_state, the GM's alone. The rows are the GM's alone. Move on's lock
--      (way_states, elb-6) is not read or changed here.
--   6. The five commands' rows in logged_commands, their makings in undoable_makings (src/core/undo.ts keeps the same
--      list) and the four tables in undoable_tables; each table has the campaign's tick (perf_723).
-- builds on: public.campaign_ways_on from 20261210170000_fx3_932_ways_on_left_landing_group.sql
-- What it changes, plainly. Adds four tables with their rules, policies and triggers, one trigger on campaign_clocks,
-- seven functions, and rows in logged_commands, undoable_makings and undoable_tables; replaces one function
-- (public.campaign_ways_on: a revealed hidden route is sent). Drops, renames and deletes no data; changes no existing row.

-- 0. Whose character ---------------------------------------------------------------------------------------------------

-- The signed-in player owns this character (a player's own, any approval). Security definer: read inside policies.
create function private.plays_character(actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.actors a
    where a.id = actor and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
  );
$$;
revoke execute on function private.plays_character(uuid) from public, anon;
grant execute on function private.plays_character(uuid) to authenticated, service_role;

-- 1. Player Actions ---------------------------------------------------------------------------------------------------

create table public.turn_actions (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The group the character acts for when it chose (a split party: its own group's turn).
  group_number integer not null check (group_number between 1 and 50),
  -- The clock when it chose: the turn (DT2). Read with the campaign's turn length for "turn <n>".
  clock_seconds bigint not null,
  -- The party's place then (the group's visit's place); its id only, never a name.
  place_id uuid references public.places (id) on delete set null,
  -- A common player action's id (07 `exploration.playerActions[].id`), a place's activity's, `talk`, or `other`.
  action_id text not null check (length(btrim(action_id)) between 1 and 200),
  -- The name the line shows ("Search", "Ring the drowned bell", "Talk and plan", "Something else").
  action_name text not null check (length(btrim(action_name)) between 1 and 200),
  -- The player's words (Something else…), else none.
  words text check (words is null or length(btrim(words)) between 1 and 1000),
  -- Live (null), or closed: replaced by a new choice, cleared, or ended by the clock moving on.
  closed text check (closed is null or closed in ('replaced', 'cleared', 'turn')),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  -- Who set it: the character's player, or the GM ("Set for <name>").
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live line a character.
create unique index turn_actions_one_live on public.turn_actions (actor_id) where closed is null and not undone;
create index turn_actions_campaign on public.turn_actions (campaign_id, clock_seconds, created_at);

alter table public.turn_actions enable row level security;
grant select, update on public.turn_actions to authenticated;
grant select, insert, update, delete on public.turn_actions to service_role;

-- sb-2: every member of the campaign reads every line (the GM too: the GM is a member).
create policy "turn actions: members read" on public.turn_actions
  for select to authenticated using (private.is_member(campaign_id));
-- An undo by the GM or the character's player (the log's undo runs as the person undoing); the guard below lets
-- nothing else through.
create policy "turn actions: an undo by the GM or the player" on public.turn_actions
  for update to authenticated using (private.is_gm(campaign_id) or private.plays_character(actor_id))
  with check (private.is_gm(campaign_id) or private.plays_character(actor_id));

-- Written by the functions below; after that only `closed` changes (by them), and an undo puts it or `undone` back.
create function private.turn_action_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.closed := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.actor_id is distinct from old.actor_id
    or new.group_number is distinct from old.group_number or new.clock_seconds is distinct from old.clock_seconds
    or new.place_id is distinct from old.place_id or new.action_id is distinct from old.action_id
    or new.action_name is distinct from old.action_name or new.words is distinct from old.words
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and old.closed is not null and new.closed is distinct from old.closed then
    raise exception 'That can''t be changed.';
  end if;
  -- An undo opening a line again while the character has chosen since: the later choice is undone first.
  if reverting and new.closed is null and not new.undone and (old.closed is not null or old.undone) and exists (
    select 1 from public.turn_actions t
    where t.actor_id = new.actor_id and t.id <> new.id and t.closed is null and not t.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.turn_action_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.way_states_by_functions): a direct write through the API is refused unless
-- it is an undo putting things back; the functions below run as the database, so their writes pass.
create function private.turn_actions_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.turn_actions
  for each row execute function private.check_copy_version();
create trigger turn_action_rules before update on public.turn_actions for each row
  when (not private.gone_account_cleared('public.turn_actions', to_jsonb(old), to_jsonb(new))) execute function private.turn_action_rules();
create trigger turn_action_rules_on_insert before insert on public.turn_actions
  for each row execute function private.turn_action_rules();
create trigger turn_actions_by_functions before insert or update on public.turn_actions
  for each row execute function private.turn_actions_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.turn_actions
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.turn_actions
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.turn_actions
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- The lines are every member's, as the rows are (sb-2).
create function private.log_audience_turn_actions(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  who_sees := 'all';
  owner := null;
end;
$$;
revoke execute on function private.log_audience_turn_actions(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('turn_actions');

-- turnAction.set: the character's action for the turn. Its player, or the GM, for an approved character in play while
-- an expedition is under way (the group's place is where it stands). A new choice closes the live line (replaced) and
-- makes a new one, in one request: one Undo puts the old one back. The same choice again changes nothing. A repeat of
-- the request gives back its line.
create function public.set_turn_action(actor uuid, action_id text, action_name text, words text default null)
returns public.turn_actions
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('turn_actions');
  who public.actors;
  acting integer;
  visit public.group_places;
  now_seconds bigint;
  action_said text := btrim(coalesce(set_turn_action.action_id, ''));
  name_said text := btrim(coalesce(set_turn_action.action_name, ''));
  words_said text := nullif(btrim(coalesce(set_turn_action.words, '')), '');
  live public.turn_actions;
  found public.turn_actions;
begin
  if made is not null then
    select * into found from public.turn_actions t where t.id = made;
    if found.id is null or not (private.is_gm(found.campaign_id) or private.plays_character(found.actor_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into who from public.actors a where a.id = set_turn_action.actor;
  if (select auth.uid()) is null or who.id is null
    or not (private.is_gm(who.campaign_id) or (private.is_member(who.campaign_id) and private.plays_character(who.id))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if who.kind <> 'pc' or who.approval <> 'approved' or who.status <> 'active' then
    raise exception 'Only a character in play chooses an action.';
  end if;
  if action_said = '' or length(action_said) > 200 then
    raise exception 'Pick an action first.';
  end if;
  if name_said = '' or length(name_said) > 200 then
    raise exception 'Pick an action first.';
  end if;
  if words_said is not null and length(words_said) > 1000 then
    raise exception 'That''s more than 1000 characters.';
  end if;
  if action_said = 'other' and words_said is null then
    raise exception 'Say what they do first.';
  end if;
  select coalesce((select m.group_number from public.party_group_members m where m.actor_id = who.id), 1) into acting;
  visit := private.current_group_place(who.campaign_id, acting);
  if visit.id is null then
    raise exception 'There''s no expedition under way.';
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = who.campaign_id;
  select * into live from public.turn_actions t where t.actor_id = who.id and t.closed is null and not t.undone for update;
  if live.id is not null and live.action_id = action_said and live.action_name = name_said
    and live.words is not distinct from words_said and live.group_number = acting
    and live.clock_seconds = coalesce(now_seconds, 0) and live.place_id is not distinct from visit.place_id then
    return live;
  end if;
  if live.id is not null then
    update public.turn_actions t set closed = 'replaced' where t.id = live.id;
  end if;
  insert into public.turn_actions (campaign_id, actor_id, group_number, clock_seconds, place_id, action_id, action_name, words)
  values (who.campaign_id, who.id, acting, coalesce(now_seconds, 0), visit.place_id, action_said, name_said, words_said)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.set_turn_action(uuid, text, text, text) from public, anon;
grant execute on function public.set_turn_action(uuid, text, text, text) to authenticated, service_role;

-- turnAction.clear: the character's live line closes (cleared); the Ready toast's Undo. Its player, or the GM. Refused
-- when the character has no live line. A repeat of the request changes nothing more.
create function public.clear_turn_action(actor uuid) returns public.turn_actions
language plpgsql security definer set search_path = '' as $$
declare
  who public.actors;
  live public.turn_actions;
begin
  select * into who from public.actors a where a.id = clear_turn_action.actor;
  if (select auth.uid()) is null or who.id is null
    or not (private.is_gm(who.campaign_id) or (private.is_member(who.campaign_id) and private.plays_character(who.id))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into live from public.turn_actions t where t.actor_id = who.id and t.closed is null and not t.undone for update;
  if live.id is null then
    -- A repeat of this request: the line it cleared.
    select * into live from public.turn_actions t
    where t.actor_id = who.id and t.closed = 'cleared' and not t.undone
    order by t.updated_at desc, t.id limit 1;
    if live.id is not null and private.repeated_request('turn_actions', live.id) then
      return live;
    end if;
    raise exception 'There''s no choice to clear.';
  end if;
  update public.turn_actions t set closed = 'cleared' where t.id = live.id returning * into live;
  return live;
end;
$$;
revoke execute on function public.clear_turn_action(uuid) from public, anon;
grant execute on function public.clear_turn_action(uuid) to authenticated, service_role;

-- 2. The turn's state: the familiar mark ------------------------------------------------------------------------------

create table public.turn_states (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  group_number integer not null check (group_number between 1 and 50),
  -- The clock when it was first set this turn.
  clock_seconds bigint not null,
  -- The GM's Familiar ground switch for this turn (DT1).
  familiar boolean not null,
  -- Ended by the clock moving on.
  closed boolean not null default false,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live state a group.
create unique index turn_states_one_live on public.turn_states (campaign_id, group_number) where not closed and not undone;

alter table public.turn_states enable row level security;
grant select, update on public.turn_states to authenticated;
grant select, insert, update, delete on public.turn_states to service_role;

-- The GM's alone: the players' turn tile is unchanged (DT1).
create policy "turn states: the GM reads" on public.turn_states
  for select to authenticated using (private.is_gm(campaign_id));
create policy "turn states: an undo by the GM" on public.turn_states
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.turn_state_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.closed := false;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.group_number is distinct from old.group_number
    or new.clock_seconds is distinct from old.clock_seconds or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and (new.undone <> old.undone or (old.closed and new.closed <> old.closed)) then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and old.closed and new.familiar <> old.familiar then
    raise exception 'That can''t be changed.';
  end if;
  if reverting and not new.closed and not new.undone and (old.closed or old.undone) and exists (
    select 1 from public.turn_states s
    where s.campaign_id = new.campaign_id and s.group_number = new.group_number and s.id <> new.id and not s.closed and not s.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.turn_state_rules() from public, anon, authenticated;

create function private.turn_states_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.turn_states
  for each row execute function private.check_copy_version();
create trigger turn_state_rules before update on public.turn_states for each row
  when (not private.gone_account_cleared('public.turn_states', to_jsonb(old), to_jsonb(new))) execute function private.turn_state_rules();
create trigger turn_state_rules_on_insert before insert on public.turn_states
  for each row execute function private.turn_state_rules();
create trigger turn_states_by_functions before insert or update on public.turn_states
  for each row execute function private.turn_states_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.turn_states
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.turn_states
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.turn_states
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('turn_states');

-- turn.setFamiliar: the GM's Familiar ground switch for a group's turn. On makes the turn's state (or turns it on
-- again); off turns it off. Refused when it is that way already. A repeat of the request gives back its row.
create function public.set_turn_familiar(campaign uuid, party_group integer, familiar boolean) returns public.turn_states
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('turn_states');
  now_seconds bigint;
  live public.turn_states;
  found public.turn_states;
begin
  if made is not null then
    select * into found from public.turn_states s where s.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(set_turn_familiar.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if set_turn_familiar.familiar is null then
    raise exception 'Say whether the ground is familiar.';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = set_turn_familiar.campaign and g.number = set_turn_familiar.party_group) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  select * into live from public.turn_states s
  where s.campaign_id = set_turn_familiar.campaign and s.group_number = set_turn_familiar.party_group and not s.closed and not s.undone
  for update;
  if coalesce(live.familiar, false) = set_turn_familiar.familiar then
    -- A repeat of this request (it changed the row it names): the row as it left it.
    if live.id is not null and private.repeated_request('turn_states', live.id) then
      return live;
    end if;
    raise exception '%', case when set_turn_familiar.familiar then 'This turn is on familiar ground already.' else 'This turn isn''t on familiar ground.' end;
  end if;
  if live.id is not null then
    update public.turn_states s set familiar = set_turn_familiar.familiar where s.id = live.id returning * into found;
    return found;
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = set_turn_familiar.campaign;
  insert into public.turn_states (campaign_id, group_number, clock_seconds, familiar)
  values (set_turn_familiar.campaign, set_turn_familiar.party_group, coalesce(now_seconds, 0), true)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.set_turn_familiar(uuid, integer, boolean) from public, anon;
grant execute on function public.set_turn_familiar(uuid, integer, boolean) to authenticated, service_role;

-- 3. The clock moving on closes the turn --------------------------------------------------------------------------------

-- Any change of the clock's seconds ends the turn: the campaign's live lines close ("turn") and its familiar marks close,
-- in the clock's own request, so its one Undo opens them again. The undo's put-back of the clock closes nothing.
create function private.close_turn() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return null;
  end if;
  update public.turn_actions t set closed = 'turn'
  where t.campaign_id = new.campaign_id and t.closed is null and not t.undone;
  update public.turn_states s set closed = true
  where s.campaign_id = new.campaign_id and not s.closed and not s.undone;
  return null;
end;
$$;
revoke execute on function private.close_turn() from public, anon, authenticated;

create trigger close_turn after update of seconds on public.campaign_clocks
  for each row when (old.seconds is distinct from new.seconds) execute function private.close_turn();

-- 4. A hidden way revealed --------------------------------------------------------------------------------------------

create table public.way_reveals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The adventure pack the route is in, and the route's own id in it (as way_states).
  pack_id uuid not null,
  route_entry_id text not null check (length(btrim(route_entry_id)) between 1 and 200),
  -- What the GM's line says: where the way leads ("3. The Bolt Hole").
  label text check (label is null or length(btrim(label)) between 1 and 200),
  -- Shown to the players, or hidden again.
  shown boolean not null default true,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One standing row a way (an Undo of its first reveal frees it again).
create unique index way_reveals_one_a_way on public.way_reveals (campaign_id, pack_id, route_entry_id) where not undone;

alter table public.way_reveals enable row level security;
grant select, update on public.way_reveals to authenticated;
grant select, insert, update, delete on public.way_reveals to service_role;

-- The GM's alone: players learn of a revealed way only from their ways on.
create policy "way reveals: the GM reads" on public.way_reveals
  for select to authenticated using (private.is_gm(campaign_id));
create policy "way reveals: an undo by the GM" on public.way_reveals
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.way_reveal_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.shown := true;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.pack_id is distinct from old.pack_id
    or new.route_entry_id is distinct from old.route_entry_id or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.way_reveal_rules() from public, anon, authenticated;

create function private.way_reveals_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.way_reveals
  for each row execute function private.check_copy_version();
create trigger way_reveal_rules before update on public.way_reveals for each row
  when (not private.gone_account_cleared('public.way_reveals', to_jsonb(old), to_jsonb(new))) execute function private.way_reveal_rules();
create trigger way_reveal_rules_on_insert before insert on public.way_reveals
  for each row execute function private.way_reveal_rules();
create trigger way_reveals_by_functions before insert or update on public.way_reveals
  for each row execute function private.way_reveals_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.way_reveals
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.way_reveals
  for each row execute function private.log_change();
-- The campaign's tick (perf_723): the players' ways on change when a way is shown or hidden again.
create constraint trigger tick_campaign after insert or update or delete on public.way_reveals
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('way_reveals');

-- way.reveal: the GM shows a `hidden` route to the players for this campaign (`shown` true), or hides it again (false).
-- `label` is where it leads, as the GM's row names it, for the line. Refused for anyone but the campaign's GM, for a
-- route that isn't hidden in the pack, and when the way is that way already. A repeat of the request gives back its row.
create function public.reveal_way(campaign uuid, pack uuid, route text, label text default null, shown boolean default true)
returns public.way_reveals
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('way_reveals');
  route_said text := btrim(coalesce(reveal_way.route, ''));
  named text := nullif(left(btrim(coalesce(reveal_way.label, '')), 200), '');
  showing boolean := coalesce(reveal_way.shown, true);
  whole jsonb;
  standing public.way_reveals;
  found public.way_reveals;
begin
  if made is not null then
    select * into found from public.way_reveals w where w.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(reveal_way.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = reveal_way.campaign and cp.pack_id = reveal_way.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  if route_said = '' or length(route_said) > 200 then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  whole := private.route_whole(reveal_way.pack, route_said);
  if whole is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if coalesce(whole -> 'hidden', 'false'::jsonb) <> 'true'::jsonb then
    raise exception 'That way isn''t hidden.';
  end if;
  select * into standing from public.way_reveals w
  where w.campaign_id = reveal_way.campaign and w.pack_id = reveal_way.pack and w.route_entry_id = route_said and not w.undone
  for update;
  if coalesce(standing.shown, false) = showing then
    -- A repeat of this request (it changed the row it names): the row as it left it.
    if standing.id is not null and private.repeated_request('way_reveals', standing.id) then
      return standing;
    end if;
    raise exception '%', case when showing then 'That way is shown already.' else 'That way is hidden already.' end;
  end if;
  if standing.id is not null then
    update public.way_reveals w set shown = showing, label = coalesce(named, w.label) where w.id = standing.id returning * into found;
    return found;
  end if;
  insert into public.way_reveals (campaign_id, pack_id, route_entry_id, label)
  values (reveal_way.campaign, reveal_way.pack, route_said, named)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.reveal_way(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.reveal_way(uuid, uuid, text, text, boolean) to authenticated, service_role;

-- 5. A door's state ---------------------------------------------------------------------------------------------------

create table public.door_states (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  pack_id uuid not null,
  route_entry_id text not null check (length(btrim(route_entry_id)) between 1 and 200),
  -- What the GM's line says: the door's name ("The strongroom door"), or where it leads.
  label text check (label is null or length(btrim(label)) between 1 and 200),
  state text not null check (state in ('stuck', 'locked', 'open', 'spiked')),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One standing row a door (an Undo of its first change frees it again).
create unique index door_states_one_a_door on public.door_states (campaign_id, pack_id, route_entry_id) where not undone;

alter table public.door_states enable row level security;
grant select, update on public.door_states to authenticated;
grant select, insert, update, delete on public.door_states to service_role;

create policy "door states: the GM reads" on public.door_states
  for select to authenticated using (private.is_gm(campaign_id));
create policy "door states: an undo by the GM" on public.door_states
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.door_state_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.pack_id is distinct from old.pack_id
    or new.route_entry_id is distinct from old.route_entry_id or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.door_state_rules() from public, anon, authenticated;

create function private.door_states_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.door_states
  for each row execute function private.check_copy_version();
create trigger door_state_rules before update on public.door_states for each row
  when (not private.gone_account_cleared('public.door_states', to_jsonb(old), to_jsonb(new))) execute function private.door_state_rules();
create trigger door_state_rules_on_insert before insert on public.door_states
  for each row execute function private.door_state_rules();
create trigger door_states_by_functions before insert or update on public.door_states
  for each row execute function private.door_states_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.door_states
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.door_states
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.door_states
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('door_states');

-- door.setState: the GM sets a door's state for the campaign (Opens / Stays shut, Spike; DT4). A door is a route of
-- `type` "door" or "secret". With no row yet, the door is as the pack has it: locked when the route has `locked`, else
-- stuck. Refused for anyone but the GM, for a route that isn't a door, and for the state it has already. `label` is the
-- door's name for the line. A repeat of the request gives back its row.
create function public.set_door_state(campaign uuid, pack uuid, route text, state text, label text default null)
returns public.door_states
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('door_states');
  route_said text := btrim(coalesce(set_door_state.route, ''));
  state_said text := btrim(coalesce(set_door_state.state, ''));
  named text := nullif(left(btrim(coalesce(set_door_state.label, '')), 200), '');
  whole jsonb;
  standing public.door_states;
  was text;
  found public.door_states;
begin
  if made is not null then
    select * into found from public.door_states d where d.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(set_door_state.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = set_door_state.campaign and cp.pack_id = set_door_state.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  if state_said not in ('stuck', 'locked', 'open', 'spiked') then
    raise exception 'A door is stuck, locked, open or spiked.';
  end if;
  if route_said = '' or length(route_said) > 200 then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  whole := private.route_whole(set_door_state.pack, route_said);
  if whole is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if coalesce(whole ->> 'type', '') not in ('door', 'secret') then
    raise exception 'That way isn''t a door.';
  end if;
  select * into standing from public.door_states d
  where d.campaign_id = set_door_state.campaign and d.pack_id = set_door_state.pack and d.route_entry_id = route_said and not d.undone
  for update;
  was := coalesce(standing.state, case when jsonb_typeof(whole -> 'locked') = 'object' then 'locked' else 'stuck' end);
  if was = state_said then
    -- A repeat of this request (it changed the row it names): the row as it left it.
    if standing.id is not null and private.repeated_request('door_states', standing.id) then
      return standing;
    end if;
    raise exception 'The door is % already.', state_said;
  end if;
  if standing.id is not null then
    update public.door_states d set state = state_said, label = coalesce(named, d.label) where d.id = standing.id returning * into found;
    return found;
  end if;
  insert into public.door_states (campaign_id, pack_id, route_entry_id, label, state)
  values (set_door_state.campaign, set_door_state.pack, route_said, named, state_said)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.set_door_state(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.set_door_state(uuid, uuid, text, text, text) to authenticated, service_role;

-- 6. The players' ways on: a hidden way once revealed ------------------------------------------------------------------

-- builds on: public.campaign_ways_on from 20261210170000_fx3_932_ways_on_left_landing_group.sql
-- As the newest copy, but a `hidden` route the GM has shown in this campaign (way_reveals, shown, not undone) is sent
-- like any other (DT3, way.reveal); hidden again or its reveal undone, it is unsent. Same columns, same grants.

create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  )
  select g.number, r.id, far.id, case when far.id is not null then coalesce(nullif(far.players_name, ''), far.name) end,
    private.route_ways(w.whole -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
    not reach.known,
    -- The Area's players' name (#122's ⚑ 1): only for a way that does not lead elsewhere, only for an Area or a place
    -- the group has explored (far_area), and only a name given for players; never the Area's own name.
    case when reach.known and far_in.container <> '' and far_area.nameable then coalesce(
      (select nullif(btrim(a.players_name, E' \t\n\r'), '') from made a
       where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
       order by (a.pack_entry_id = far_in.container) desc, a.created_at, a.id
       limit 1),
      (select case when jsonb_typeof(ae.data #> '{playerView,name}') = 'string'
         then nullif(left(btrim(ae.data #>> '{playerView,name}', E' \t\n\r'), 200), '') end
       from public.library_entries ae
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container)
    ) end
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join made here on here.id = gp.place_id and not here.undone
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends
  -- The far end, as the route names it.
  cross join lateral (
    select case when ends.from_entry in (here.entry_now, here.pack_entry_id) then ends.to_entry else ends.from_entry end as named
  ) e
  -- The far place as the pack has it (sf-9): its map number and the place it sits in. Read here, never sent as
  -- written; one row at most. Found by the id the route names, else by the id that replaced it.
  left join lateral private.location_now(here.pack_id, e.named) fe on true
  cross join lateral (select coalesce(fe.pack_entry_id, e.named) as far_entry) f
  -- Whether a piece of the place the group is at now has been shown to it, on any visit (mc-28b, mc-28c): the
  -- far end's own test below, asked of this place. Without it the group gets no row (the filter at the end).
  cross join lateral (
    select exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where v.campaign_id = g.campaign_id and v.place_id = here.id and v.group_number = g.number and not v.undone
    ) as shown
  ) here_now
  -- One place at most, as before: the one made under the entry's own id, else the oldest made under an id it had.
  left join lateral (
    select m.* from made m
    where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone
      and exists (
        select 1
        from public.group_places v
        join public.expeditions x on x.id = v.expedition_id and not x.undone
        join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
        join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
        where v.campaign_id = g.campaign_id and v.place_id = m.id and v.group_number = g.number and not v.undone
      )
    order by (m.pack_entry_id = f.far_entry) desc, m.created_at, m.id
    limit 1
  ) far on true
  -- The far place's GM-only part, read for one thing only: whether the pack hides where the place sits (one row at most).
  left join public.library_entry_secrets fes on fes.id = fe.id
  cross join lateral (
    select
      case when jsonb_typeof(fe.data -> 'key') = 'string' then nullif(left(btrim(fe.data ->> 'key', E' \t\n\r'), 200), '') end as number,
      case when coalesce(fes.data ? 'parentId', false) then ''
        when jsonb_typeof(fe.data -> 'parentId') = 'string' then btrim(fe.data ->> 'parentId', E' \t\n\r') else '' end as container,
      coalesce(fes.data ? 'parentId', false) as container_hidden
  ) far_in
  -- Whether the group knows the far place or where it sits (sf-19): explored, or one of its visits stood at the far
  -- place's container or inside it; with no container, at a place that has none either.
  cross join lateral (
    select far.id is not null or (
      fe.id is not null
      and not far_in.container_hidden
      and exists (
        select 1
        from public.places q
        cross join lateral private.place_chain(q.pack_id, q.pack_entry_id) c
        cross join lateral (
          select case when jsonb_typeof((c.entry).data -> 'parentId') = 'string' then btrim((c.entry).data ->> 'parentId', E' \t\n\r') else '' end as container
        ) up
        where q.campaign_id = g.campaign_id and q.pack_id = here.pack_id and q.pack_entry_id is not null and not q.undone
          and exists (
            select 1
            from public.group_places v
            join public.expeditions x on x.id = v.expedition_id and not x.undone
            where v.campaign_id = g.campaign_id and v.place_id = q.id and v.group_number = g.number and not v.undone
          )
          and case
            when far_in.container = '' then c.depth = 0 and up.container = ''
              and not exists (select 1 from public.library_entry_secrets cs where cs.id = (c.entry).id and cs.data ? 'parentId')
            else far_in.container in ((c.entry).pack_entry_id, up.container)
          end
      )
    ) as known
  ) reach
  -- Whether the far place's container may be named to this group: it is an Area as the pack has it, read by the pack's
  -- format version (lb-18, E-D8), or a place the group has itself explored (a piece of it shown on some visit: the far
  -- end's own test above).
  cross join lateral (
    select exists (
      select 1 from public.library_entries ae
      join public.packs ap on ap.id = ae.pack_id
      where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
        and jsonb_typeof(ae.data -> 'type') = 'string'
        and private.place_type(btrim(ae.data ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
    ) or exists (
      select 1
      from made a
      join public.group_places v on v.campaign_id = g.campaign_id and v.place_id = a.id and v.group_number = g.number and not v.undone
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
    ) as nameable
  ) far_area
  -- Whether the route is open yet (#311; F5, G-229): a route whose `opensAfter` (read from the whole entry, as the GM's
  -- readers read it, when it is text, trimmed) names a place is open only once a visit by ANY group of the campaign
  -- (not this group alone: ruled A, 2026-11-30) stood at the campaign's place made from that entry of this pack, the
  -- visit not undone, in an expedition not undone; it stays open. `opensAfter` that is absent, blank or not text: open.
  -- The same test as src/modules/expedition/moveOnWays.ts, `openRoutes` (no test of the place's own `undone` there
  -- either), but that the place the route names is found through a rename too.
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'opensAfter') = 'string' then btrim(w.whole ->> 'opensAfter', E' \t\n\r') else '' end as entry
  ) gate
  left join lateral private.location_now(here.pack_id, gate.entry) gate_now on true
  cross join lateral (
    select gate.entry = '' or exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join made q on q.id = v.place_id and q.pack_id = here.pack_id and q.entry_now = coalesce(gate_now.pack_entry_id, gate.entry)
      where v.campaign_id = g.campaign_id and not v.undone
    ) as is_open
  ) opens_after
  -- EB8 (G-177, elb-7 A): a route with `onlyAfter` (an object on the whole entry, as the app's readRoute reads it) is
  -- open only once the GM has opened it in this campaign (way_states, "opened", not undone); any other route is as before.
  cross join lateral (
    select coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') <> 'object' or exists (
      select 1 from public.way_states ws
      where ws.campaign_id = g.campaign_id and ws.pack_id = here.pack_id and ws.route_entry_id = r.pack_entry_id
        and ws.state = 'opened' and not ws.undone
    ) as is_open
  ) only_after
  -- FX3-2 (#932, fx3-1): whether the far end is its Area's arrival place and this group has left it, by the GM's rule
  -- (`leftLanding`, areas.ts; `loadLeftPlaces`, leftLandings.ts). The far end's chain is climbed by each entry read whole
  -- (open part and hidden part, as the GM's device reads it), through renames; only tested here, never sent.
  cross join lateral (
    select coalesce((
      with recursive up as (
        select 0 as depth, n.data || coalesce(s.data, '{}'::jsonb) as whole
        from private.location_now(here.pack_id, f.far_entry) n
        left join public.library_entry_secrets s on s.id = n.id
        union all
        select up.depth + 1, n.data || coalesce(s.data, '{}'::jsonb)
        from up
        cross join lateral private.location_now(here.pack_id, btrim(up.whole ->> 'parentId', E' \t\n\r')) n
        left join public.library_entry_secrets s on s.id = n.id
        where up.depth < 11 and jsonb_typeof(up.whole -> 'parentId') = 'string'
      ),
      -- The nearest Area up the chain, the far end itself included, by the pack's format version; its arrival place.
      area as (
        select case when jsonb_typeof(a.whole -> 'arrivalId') = 'string' then btrim(a.whole ->> 'arrivalId', E' \t\n\r') else '' end as arrival
        from up a
        join public.packs ap on ap.id = here.pack_id
        where jsonb_typeof(a.whole -> 'type') = 'string'
          and private.place_type(btrim(a.whole ->> 'type', E' \t\n\r'), ap.format_version) = 'area'
        order by a.depth
        limit 1
      )
      select ar.arrival <> ''
        and coalesce((select n.pack_entry_id from private.location_now(here.pack_id, ar.arrival) n), ar.arrival) = f.far_entry
        -- Left: the campaign's place for the far end has a visit not undone and moved on, by this group (#932's review,
        -- Important 3: a group that never stood there keeps its way in, story 9).
        and exists (
          select 1
          from made m
          join public.group_places v on v.place_id = m.id
          where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone
            and v.campaign_id = g.campaign_id and v.group_number = g.number and not v.undone and v.moved_on
        )
      from area ar
    ), false) as is_left
  ) left_landing
  -- DT3 (#944, way.reveal): whether the GM has shown this `hidden` route in this campaign (way_reveals, shown, not undone).
  cross join lateral (
    select exists (
      select 1 from public.way_reveals wr
      where wr.campaign_id = g.campaign_id and wr.pack_id = here.pack_id and wr.route_entry_id = r.pack_entry_id
        and wr.shown and not wr.undone
    ) as is_shown
  ) revealed
  where g.campaign_id = campaign
    -- With nobody named: the GM every group, a player their own groups, as before. With a player named: only the
    -- campaign's GM, for that player's groups (private.group_read_as, C15f).
    and case
      when as_player is null then private.is_gm(campaign) or private.in_my_group(campaign, g.number)
      else private.group_read_as(campaign, g.number, as_player)
    end
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    -- #805's ⚑ 1, ruled A: a `hidden` route is unsent, but an `onlyAfter` way the GM has opened (only_after below).
    and (
      coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb
      or (coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') = 'object' and only_after.is_open)
      -- DT3 (#944): a `hidden` route the GM has revealed (revealed above); an `onlyAfter` one still waits to be opened.
      or revealed.is_shown
    )
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    -- EB8 (elb-7 A): an `onlyAfter` route only once opened, then sent even when `hidden` (#805's ⚑ 1, ruled A, above).
    and only_after.is_open
    -- FX3-2 (#932): no way back to a landing place this group has left (left_landing above).
    and not left_landing.is_left
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
revoke execute on function public.campaign_ways_on(uuid, uuid) from public, anon;
grant execute on function public.campaign_ways_on(uuid, uuid) to authenticated, service_role;

-- 7. The commands ----------------------------------------------------------------------------------------------------

-- Player Actions are every member's (a player's own, the GM's for any); the other three the GM's alone.
insert into public.logged_commands (name, level, gm_only) values
  ('turnAction.set', 'simple', false),
  ('turnAction.clear', 'simple', false),
  ('turn.setFamiliar', 'simple', true),
  ('way.reveal', 'simple', true),
  ('door.setState', 'simple', true);
-- A choice, a familiar mark, a reveal and a door's first change each make a row (Undo marks it undone).
insert into public.undoable_makings (name) values ('turnAction.set'), ('turn.setFamiliar'), ('way.reveal'), ('door.setState');
