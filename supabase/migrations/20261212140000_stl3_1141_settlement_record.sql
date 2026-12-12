-- STL3 (#1141; docs/specs/town-settlement.md, Implementation Decisions SM2 and Testing Decisions "Seam 2"; rulings
-- ts-3, ts-5, ts-7, ts-9, ts-14, ts-43, ts-45, ts-57 in docs/design/rulings/town-settlement-a-2026-12-11.md): where a
-- character is. No screen reads it yet (SM3 to SM5 build them).
--   1. public.character_settlements: the settlement a character is in (a place of the campaign) and its place there
--      (`spot`: a town entry's key; empty until a later ticket's "Go here" sets it, SM4/SM5). One live row a
--      character. A row closes when the character arrives somewhere else ("moved") or goes on an expedition
--      ("expedition"); an Undo marks a row undone or opens it again; nothing is removed (hard rule 4). The GM alone
--      reads the rows; every member reads where each character is through public.campaign_whereabouts (hard rule 5;
--      ts-14: everyone sees where each character is, ts-57: never more). Written only by the functions here.
--   2. campaigns.asynchronous: the GM's Asynchronous toggle (ts-7, ts-45). Off by default. Every member reads it
--      ("campaigns: members read"), only the GM changes it ("campaigns: GM edits"; command settlement.asynchronous).
--   3. public.end_expedition_at(expedition, place, place_name, transit_seconds, asynchronous_on, seen_version)
--      (expedition.endAt; ts-5): the GM's End expedition at a place. In one request: the clock moves by the transit time
--      as Advance by… moves it (public.advance_clock: lights burn, statuses end), the expedition ends, the place is
--      the one picked or, from a typed name ("Other"), made (private.place_named), each character who went (and is
--      still in play) is put into that settlement, and Asynchronous is set to what the GM chose (off unless set).
--      One Undo puts all of it back.
--   4. Start expedition takes who goes (SM2): public.start_expedition_taking(campaign, mode_id, who, place,
--      place_name), through private.begin_expedition_taking, a copy of private.begin_expedition that passes `who` to
--      the new expedition and closes the settlement rows of those who went, in the same request (one Undo). The
--      characters not taken keep their row: they stay. private.begin_expedition (so public.start_expedition and
--      public.start_expedition_at, as the app calls them today) now runs through it with everyone going.
--      private.expedition_rules keeps a given `who_went` (each one an approved character in play), else everyone,
--      as before.
--   5. The two commands' logged_commands rows, expedition.endAt in undoable_makings (src/core/undo.ts keeps the same
--      list) and character_settlements in undoable_tables; the table has the campaign's tick (perf_723).
-- builds on: private.expedition_rules from 20261106130000_m8b_0_safe_place_answer.sql
-- builds on: private.begin_expedition from 20261106140000_m8b_0_places_from_packs.sql
-- What it changes, plainly. Adds one table with its rules, policies and triggers, one column on campaigns (default
-- off), five functions, and rows in logged_commands, undoable_makings and undoable_tables; replaces two functions
-- (private.expedition_rules: a given who_went is kept; private.begin_expedition: runs through the new body). Drops,
-- renames and deletes no data; changes no existing row.

-- 1. Where a character is ----------------------------------------------------------------------------------------------

create table public.character_settlements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The settlement: a place of the campaign (one picked, or made from a typed name).
  place_id uuid not null references public.places (id) on delete cascade,
  -- The character's place in the settlement: a town entry's key (places.town), or none yet.
  spot text check (spot is null or length(btrim(spot)) between 1 and 200),
  -- The clock when the character arrived.
  arrived_seconds bigint not null,
  -- The expedition it arrived from (End expedition at a place), else none.
  expedition_id uuid references public.expeditions (id) on delete set null,
  -- Live (null), or closed: arrived somewhere else, or gone on an expedition.
  left_by text check (left_by is null or left_by in ('moved', 'expedition')),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live row a character.
create unique index character_settlements_one_live on public.character_settlements (actor_id) where left_by is null and not undone;
create index character_settlements_campaign on public.character_settlements (campaign_id, created_at);

alter table public.character_settlements enable row level security;
grant select, update on public.character_settlements to authenticated;
grant select, insert, update, delete on public.character_settlements to service_role;

-- The GM reads the rows; players read where each character is through public.campaign_whereabouts (hard rule 5).
create policy "character settlements: the GM reads" on public.character_settlements
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (only the GM's commands write these rows); the guards below let nothing else through.
create policy "character settlements: an undo by the GM" on public.character_settlements
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Written by the functions below; after that only `left_by` and `spot` change (by them), and an undo puts them or
-- `undone` back.
create function private.character_settlement_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.left_by := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.actor_id is distinct from old.actor_id
    or new.place_id is distinct from old.place_id or new.arrived_seconds is distinct from old.arrived_seconds
    or new.expedition_id is distinct from old.expedition_id
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and old.left_by is not null and new.left_by is distinct from old.left_by then
    raise exception 'That can''t be changed.';
  end if;
  -- An undo opening a row again while the character has arrived somewhere since: the later change is undone first.
  if reverting and new.left_by is null and not new.undone and (old.left_by is not null or old.undone) and exists (
    select 1 from public.character_settlements s
    where s.actor_id = new.actor_id and s.id <> new.id and s.left_by is null and not s.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.character_settlement_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.turn_actions_by_functions): a direct write through the API is refused unless
-- it is an undo putting things back; the functions below run as the database, so their writes pass.
create function private.character_settlements_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.character_settlements
  for each row execute function private.check_copy_version();
create trigger character_settlement_rules before update on public.character_settlements for each row
  when (not private.gone_account_cleared('public.character_settlements', to_jsonb(old), to_jsonb(new))) execute function private.character_settlement_rules();
create trigger character_settlement_rules_on_insert before insert on public.character_settlements
  for each row execute function private.character_settlement_rules();
create trigger character_settlements_by_functions before insert or update on public.character_settlements
  for each row execute function private.character_settlements_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.character_settlements
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.character_settlements
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.character_settlements
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- Where each character is, every member's (ts-14): the lines are too. They say only where, never more (ts-57).
create function private.log_audience_character_settlements(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  who_sees := 'all';
  owner := null;
end;
$$;
revoke execute on function private.log_audience_character_settlements(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('character_settlements');

-- Each named character arrives at the settlement `there`: its live row elsewhere closes ("moved") and a new one opens;
-- one already live there stays as it is. Only approved characters in play of the campaign. The GM's (checked here
-- too). Security definer: the rows are written only through these functions.
create function private.settle_characters(campaign uuid, there uuid, who uuid[], trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  now_seconds bigint;
  one uuid;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = campaign;
  now_seconds := coalesce(now_seconds, 0);
  for one in
    select a.id from public.actors a
    where a.campaign_id = campaign and a.id = any (coalesce(who, '{}')) and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
    order by a.created_at, a.id
  loop
    if exists (
      select 1 from public.character_settlements s
      where s.actor_id = one and s.place_id = there and s.left_by is null and not s.undone
    ) then
      continue;
    end if;
    update public.character_settlements s set left_by = 'moved'
    where s.actor_id = one and s.left_by is null and not s.undone;
    insert into public.character_settlements (campaign_id, actor_id, place_id, arrived_seconds, expedition_id)
    values (campaign, one, there, now_seconds, trip);
  end loop;
end;
$$;
revoke execute on function private.settle_characters(uuid, uuid, uuid[], uuid) from public, anon;
grant execute on function private.settle_characters(uuid, uuid, uuid[], uuid) to authenticated, service_role;

-- The named characters leave their settlement for an expedition: their live rows close ("expedition"). The GM's.
create function private.leave_settlements(campaign uuid, who uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  update public.character_settlements s set left_by = 'expedition'
  where s.campaign_id = campaign and s.actor_id = any (coalesce(who, '{}')) and s.left_by is null and not s.undone;
end;
$$;
revoke execute on function private.leave_settlements(uuid, uuid[]) from public, anon;
grant execute on function private.leave_settlements(uuid, uuid[]) to authenticated, service_role;

-- Where each character of the campaign is (ts-14): the settlement, its name, the place there and when it arrived.
-- Every member reads it; an outsider reads nothing. Never who bought or paid what (ts-57).
create function public.campaign_whereabouts(campaign uuid)
returns table (actor_id uuid, place_id uuid, place_name text, spot text, arrived_seconds bigint)
language sql stable security definer set search_path = '' as $$
  select s.actor_id, s.place_id, p.name, s.spot, s.arrived_seconds
  from public.character_settlements s
  join public.places p on p.id = s.place_id
  join public.actors a on a.id = s.actor_id and a.status = 'active'
  where s.campaign_id = campaign and s.left_by is null and not s.undone and private.is_member(campaign)
  order by a.created_at, a.id;
$$;
revoke execute on function public.campaign_whereabouts(uuid) from public, anon;
grant execute on function public.campaign_whereabouts(uuid) to authenticated, service_role;

-- 2. Asynchronous -----------------------------------------------------------------------------------------------------

alter table public.campaigns add column asynchronous boolean not null default false;
comment on column public.campaigns.asynchronous is
  'Asynchronous (ts-7, ts-45): the GM''s toggle; off: one shared clock in a settlement, on: each character fills its own time.';

-- 3. End expedition at a place ------------------------------------------------------------------------------------------

-- expedition.endAt (ts-5): the GM ends the expedition at a settlement, `place` (a place of the campaign) or
-- `place_name` (a typed name, made when new: "Other"). The clock first moves by `transit_seconds` (0: the travel
-- skipped), as Advance by… moves it; then the expedition ends, each character who went (still in play) is put into
-- the settlement, and Asynchronous is set to `asynchronous_on` (off unless the GM set it). One request: one line and
-- one Undo. A repeat of the request gives back the ended expedition.
create function public.end_expedition_at(
  expedition uuid,
  place uuid default null,
  place_name text default null,
  transit_seconds bigint default 0,
  asynchronous_on boolean default false,
  seen_version integer default null
) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
declare
  found public.expeditions;
  there uuid;
  name_said text := nullif(btrim(coalesce(end_expedition_at.place_name, '')), '');
  transit bigint := coalesce(end_expedition_at.transit_seconds, 0);
begin
  select * into found from public.expeditions x where x.id = end_expedition_at.expedition;
  if found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone then
    raise exception 'That expedition was undone.';
  end if;
  if found.ended_at is not null then
    if private.repeated_request('expeditions', found.id) then
      return found;
    end if;
    raise exception 'That expedition has already ended.';
  end if;
  if end_expedition_at.place is null and name_said is null then
    raise exception 'Pick where the party is.';
  end if;
  if end_expedition_at.place is not null then
    there := private.place_in_campaign(found.campaign_id, end_expedition_at.place);
  elsif length(name_said) > 200 then
    raise exception 'A place''s name is at most 200 characters.';
  end if;
  if transit < 0 then
    raise exception 'The transit time can''t be below 0.';
  end if;
  if transit > 0 then
    perform public.advance_clock(found.campaign_id, transit, null);
  end if;
  found := public.end_expedition(found.id, end_expedition_at.seen_version);
  if there is null then
    there := private.place_named(found.campaign_id, name_said);
  end if;
  perform private.settle_characters(found.campaign_id, there, found.who_went, found.id);
  update public.campaigns c set asynchronous = coalesce(end_expedition_at.asynchronous_on, false)
  where c.id = found.campaign_id and c.asynchronous is distinct from coalesce(end_expedition_at.asynchronous_on, false);
  return found;
end;
$$;
revoke execute on function public.end_expedition_at(uuid, uuid, text, bigint, boolean, integer) from public, anon;
grant execute on function public.end_expedition_at(uuid, uuid, text, bigint, boolean, integer) to authenticated, service_role;

-- 4. Start expedition takes who goes ------------------------------------------------------------------------------------

-- As in 20261106130000_m8b_0_safe_place_answer.sql, plus: a new expedition given its `who_went` keeps it (each one an
-- approved character in play of the campaign, in the campaign's order); given none, everyone goes, as before.
create or replace function private.expedition_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  given uuid[];
begin
  if tg_op = 'INSERT' then
    given := coalesce(new.who_went, '{}');
    select c.seconds into new.started_at from public.campaign_clocks c where c.campaign_id = new.campaign_id;
    new.started_at := coalesce(new.started_at, 0);
    new.ended_at := null;
    new.summary := null;
    new.ended_safe := null;
    new.undone := false;
    new.started_by := (select auth.uid());
    select s.id into new.session_id from public.sessions s
    where s.campaign_id = new.campaign_id and s.ended_at is null and not s.undone;
    if cardinality(given) > 0 and exists (
      select 1 from unnest(given) g(id)
      where not exists (
        select 1 from public.actors a
        where a.id = g.id and a.campaign_id = new.campaign_id and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      )
    ) then
      raise exception 'Only characters in play can go.';
    end if;
    select coalesce(array_agg(a.id order by a.created_at, a.id), '{}') into new.who_went from public.actors a
    where a.campaign_id = new.campaign_id and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and (cardinality(given) = 0 or a.id = any (given));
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
  -- An expedition under way has no answer: Undo of End forgets it with the same change.
  if new.ended_at is null then
    new.ended_safe := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.expedition_rules() from public, anon, authenticated;

-- The body of Start expedition, as private.begin_expedition in 20261106140000_m8b_0_places_from_packs.sql, plus:
-- `who` (null: everyone in play) goes, and those who went leave their settlement in the same request. Security
-- invoker: the GM's rules.
create function private.begin_expedition_taking(campaign uuid, mode_id text, place_name text, place uuid, who uuid[]) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('expeditions');
  expedition public.expeditions;
  there uuid := place;
  there_name text;
begin
  if made is not null then
    select * into expedition from public.expeditions x where x.id = made;
    return expedition;
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'An expedition is already under way. End it first.';
  end if;
  if who is not null and cardinality(who) = 0 then
    raise exception 'Pick who goes.';
  end if;
  if place is not null then
    select p.name into there_name from public.places p where p.id = private.place_in_campaign(campaign, place);
  elsif place_name is not null and length(trim(place_name)) > 200 then
    raise exception 'A place''s name is at most 200 characters.';
  elsif place_name is not null and length(trim(place_name)) > 0 then
    there_name := trim(place_name);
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
    where exists (select 1 from public.party_groups pg where pg.campaign_id = campaign and pg.number = g.n);
  end if;
  update public.campaigns c set mode = 'adventure' where c.id = campaign and c.mode <> 'adventure';
  perform private.leave_settlements(campaign, expedition.who_went);
  return expedition;
end;
$$;
revoke execute on function private.begin_expedition_taking(uuid, text, text, uuid, uuid[]) from public, anon;
grant execute on function private.begin_expedition_taking(uuid, text, text, uuid, uuid[]) to authenticated, service_role;

-- As in 20261106140000_m8b_0_places_from_packs.sql (public.start_expedition and public.start_expedition_at call it):
-- now through private.begin_expedition_taking, with everyone going.
create or replace function private.begin_expedition(campaign uuid, mode_id text, place_name text, place uuid) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
begin
  return private.begin_expedition_taking(campaign, mode_id, place_name, place, null);
end;
$$;
revoke execute on function private.begin_expedition(uuid, text, text, uuid) from public, anon;
grant execute on function private.begin_expedition(uuid, text, text, uuid) to authenticated, service_role;

-- expedition.start with who goes (SM2): the GM's; `who` the characters taken (at least one); `place` a place of the
-- campaign or `place_name` a typed name, as Start expedition. The characters not taken stay where they are.
create function public.start_expedition_taking(campaign uuid, mode_id text, who uuid[], place uuid default null, place_name text default null)
returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
begin
  if who is null or cardinality(who) = 0 then
    raise exception 'Pick who goes.';
  end if;
  return private.begin_expedition_taking(campaign, mode_id, case when place is null then place_name end, place, who);
end;
$$;
revoke execute on function public.start_expedition_taking(uuid, text, uuid[], uuid, text) from public, anon;
grant execute on function public.start_expedition_taking(uuid, text, uuid[], uuid, text) to authenticated, service_role;

-- 5. The commands ----------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('expedition.endAt', 'simple', true),
  ('settlement.asynchronous', 'simple', true);
-- End expedition at a place makes the characters' rows (and, for "Other", the place): Undo marks them undone.
insert into public.undoable_makings (name) values ('expedition.endAt');
