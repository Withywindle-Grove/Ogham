-- STL9 (#1146; docs/specs/town-settlement.md, Implementation Decisions SM4 and Testing Decisions "Seam 2"; rulings
-- ts-8, ts-11, ts-12, ts-26, ts-40, ts-57 in docs/design/rulings/town-settlement-a-2026-12-11.md, sb-1 in
-- …-b-2026-12-11.md): the record of a character's time in a settlement. No screen reads it yet (STL10, STL11, STL7).
--   1. public.character_time: what a character does with a block of time (a "block": the pack's unit, a word for the
--      pack and the code only, ts-26): a visit to a place (`spot`, a town entry's key, and the name it was shown by), a
--      custom action (the player's words), a pass, or a rest. A row holds the stay it belongs to (the character's
--      settlement row) and the settlement, the block (its start on the clock and its length, both as the app reads them
--      from the pack: the database does not read packs) and the named part it is in ("dusk"), for the story words of
--      its line. Nothing is erased (hard rule 4): an Undo marks a row undone. The GM reads every row; a player reads
--      only their own characters' rows; every other member reads only where each character is, through
--      public.campaign_whereabouts (ts-57; hard rule 5). Written only by the functions here.
--   2. public.spend_time (settlement.act): the character's player, or the GM, for a character in play that is in a
--      settlement. The block is never after the clock's block; with Asynchronous off, and for a character not left
--      behind, it is the clock's block itself; with Asynchronous on, or for a character left behind while an expedition
--      is under way, it may be any block from the one it arrived in (ts-40: the app picks the next free one). A visit
--      past the block's visits (the pack's `block.visits`, 1 unless given, as the app sends it; every visit of the stay
--      whose block overlaps counts) is not refused (ts-12): a player's becomes a
--      request to the GM, kind `askGm`, marked "Second visit at <part>" with the place and the part in its prompt
--      (`settlementVisit`); the GM's own is recorded at once. A second pass in one block changes nothing.
--   3. public.answer_settlement_visit (settlement.answerVisit): the GM's Yes records the visit asked for, in its block;
--      No records nothing. Either way the request is answered (as request.answer answers it), in the same request: one
--      Undo. A plain request.answer on such a request is refused, so a Yes never goes without its visit. The request's
--      facts are checked again (a member may send any askGm request with any prompt): its shape, the stay, and the
--      same bounds as spend_time.
--   4. A visit moves the character to that place: public.campaign_whereabouts reads a character's place from its
--      newest visit of the stay that is not undone. The settlement row itself is not changed, so a player's Undo of a
--      visit needs no right to that row (its Undo stays the GM's).
--   5. The two commands' logged_commands rows, settlement.act and settlement.answerVisit in undoable_makings
--      (src/core/undo.ts keeps the same list) and character_time in undoable_tables; the table has the campaign's tick
--      (perf_723).
-- builds on: public.campaign_whereabouts from 20261212140000_stl3_1141_settlement_record.sql
-- What it changes, plainly. Adds one table with its rules, policies and triggers, one trigger on requests, seven
-- functions (four of them trigger or helper functions), and rows in logged_commands, undoable_makings and undoable_tables; replaces one function
-- (public.campaign_whereabouts: the place is the newest visit's). Drops, renames and deletes no data; changes no
-- existing row.

-- 1. A character's time -------------------------------------------------------------------------------------------------

create table public.character_time (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The stay it belongs to: the character's settlement row then.
  stay_id uuid not null references public.character_settlements (id) on delete cascade,
  -- The settlement it was in (a place of the campaign).
  place_id uuid not null references public.places (id) on delete cascade,
  kind text not null check (kind in ('visit', 'custom', 'pass', 'rest')),
  -- The block: its start on the clock and its length (seconds), as the app reads them from the pack.
  block_start bigint not null,
  block_seconds bigint not null check (block_seconds > 0),
  -- The named part of the day the block is in: its id and the name a line shows ("dusk").
  part_id text not null check (length(btrim(part_id)) between 1 and 100),
  part_name text not null check (length(btrim(part_name)) between 1 and 100),
  -- A visit's (and a rest's, where given) place: a town entry's key, and the name the character saw it by.
  spot text check (spot is null or length(btrim(spot)) between 1 and 200),
  spot_name text check (spot_name is null or length(btrim(spot_name)) between 1 and 200),
  -- A custom action's words.
  words text check (words is null or length(btrim(words)) between 1 and 1000),
  -- The second-visit request the GM said Yes to, when it came from one (its id only).
  request_id uuid,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'visit' or (spot is not null and spot_name is not null)),
  check (kind <> 'custom' or words is not null)
);
create index character_time_actor on public.character_time (actor_id, block_start) where not undone;
create index character_time_stay on public.character_time (stay_id, block_start) where not undone;
create index character_time_campaign on public.character_time (campaign_id, created_at);

alter table public.character_time enable row level security;
grant select, update on public.character_time to authenticated;
grant select, insert, update, delete on public.character_time to service_role;

-- The GM reads every row; a player only their own characters' (ts-57: never what another character did).
create policy "character time: the GM and the character's player read" on public.character_time
  for select to authenticated using (private.is_gm(campaign_id) or private.plays_character(actor_id));
-- An undo by the GM or the character's player (the log's undo runs as the person undoing); the guard below lets
-- nothing else through.
create policy "character time: an undo by the GM or the player" on public.character_time
  for update to authenticated using (private.is_gm(campaign_id) or private.plays_character(actor_id))
  with check (private.is_gm(campaign_id) or private.plays_character(actor_id));

-- Written by the functions below; after that only an undo changes `undone`.
create function private.character_time_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.actor_id is distinct from old.actor_id
    or new.stay_id is distinct from old.stay_id or new.place_id is distinct from old.place_id or new.kind is distinct from old.kind
    or new.block_start is distinct from old.block_start or new.block_seconds is distinct from old.block_seconds
    or new.part_id is distinct from old.part_id or new.part_name is distinct from old.part_name
    or new.spot is distinct from old.spot or new.spot_name is distinct from old.spot_name
    or new.words is distinct from old.words or new.request_id is distinct from old.request_id
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.character_time_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.character_settlements_by_functions): a direct write through the API is
-- refused unless it is an undo putting things back; the functions below run as the database, so their writes pass.
create function private.character_time_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.character_time
  for each row execute function private.check_copy_version();
create trigger character_time_rules before update on public.character_time for each row
  when (not private.gone_account_cleared('public.character_time', to_jsonb(old), to_jsonb(new))) execute function private.character_time_rules();
create trigger character_time_rules_on_insert before insert on public.character_time
  for each row execute function private.character_time_rules();
create trigger character_time_by_functions before insert or update on public.character_time
  for each row execute function private.character_time_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.character_time
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.character_time
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.character_time
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- What a character did is its player's line and the GM's (ts-57); a character with no player's account: the GM's.
create function private.log_audience_character_time(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select a.owner_user_id into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid and a.owner_type = 'user';
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_character_time(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('character_time');

-- 2. Spending a block ------------------------------------------------------------------------------------------------

-- Records one block of a character's time, for the functions below (they check who may). A visit (or a rest at a
-- place) moves the character there: public.campaign_whereabouts reads its place from its newest such row. Security
-- definer: the rows are written only through these functions.
create function private.record_character_time(
  who public.actors, stay public.character_settlements, kind text, block_start bigint, block_seconds bigint, part_id text, part_name text,
  spot text, spot_name text, words text, asked uuid
) returns public.character_time
language plpgsql security definer set search_path = '' as $$
declare
  made public.character_time;
begin
  insert into public.character_time (campaign_id, actor_id, stay_id, place_id, kind, block_start, block_seconds, part_id, part_name, spot, spot_name, words, request_id)
  values (who.campaign_id, who.id, stay.id, stay.place_id, kind, block_start, block_seconds, part_id, part_name, spot, spot_name, words, asked)
  returning * into made;
  return made;
end;
$$;
revoke execute on function private.record_character_time(public.actors, public.character_settlements, text, bigint, bigint, text, text, text, text, text, uuid) from public, anon, authenticated;

-- settlement.act: what a character does with a block (ts-11, ts-12, ts-40). Its player, or the GM. `kind` is visit,
-- custom, pass or rest; `block_start` and `block_seconds` the block as the app reads it from the pack, `part_id` and
-- `part_name` its named part; `visits` the visits a block allows (the pack's `block.visits`); `spot` and `spot_name`
-- the place of a visit (or of a rest, optional); `words` a custom action's. Answers {"action": the row} when it is
-- recorded, or {"request": the request} when a player's visit past the limit goes to the GM. A repeat of the request
-- gives back what it made.
create function public.spend_time(
  actor uuid,
  kind text,
  block_start bigint,
  block_seconds bigint,
  part_id text,
  part_name text,
  visits integer default 1,
  spot text default null,
  spot_name text default null,
  words text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('character_time');
  asked_before uuid := private.made_by_request('requests');
  who public.actors;
  here public.character_settlements;
  now_seconds bigint;
  any_block boolean;
  kind_said text := btrim(coalesce(spend_time.kind, ''));
  part_said text := btrim(coalesce(spend_time.part_id, ''));
  part_name_said text := btrim(coalesce(spend_time.part_name, ''));
  spot_said text := nullif(btrim(coalesce(spend_time.spot, '')), '');
  spot_name_said text := nullif(btrim(coalesce(spend_time.spot_name, '')), '');
  words_said text := nullif(btrim(coalesce(spend_time.words, '')), '');
  allowed integer := greatest(coalesce(spend_time.visits, 1), 1);
  found public.character_time;
  asked public.requests;
begin
  if made is not null then
    select * into found from public.character_time t where t.id = made;
    if found.id is null or not (private.is_gm(found.campaign_id) or private.plays_character(found.actor_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return jsonb_build_object('action', to_jsonb(found));
  end if;
  if asked_before is not null then
    select * into asked from public.requests r where r.id = asked_before;
    if asked.id is null or not (private.is_gm(asked.campaign_id) or asked.requester_id = (select auth.uid())) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return jsonb_build_object('request', to_jsonb(asked));
  end if;
  select * into who from public.actors a where a.id = spend_time.actor;
  if (select auth.uid()) is null or who.id is null
    or not (private.is_gm(who.campaign_id) or (private.is_member(who.campaign_id) and private.plays_character(who.id))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if who.kind <> 'pc' or who.approval <> 'approved' or who.status <> 'active' then
    raise exception 'Only a character in play spends time here.';
  end if;
  if kind_said not in ('visit', 'custom', 'pass', 'rest') then
    raise exception 'Pick what they do first.';
  end if;
  if part_said = '' or length(part_said) > 100 or part_name_said = '' or length(part_name_said) > 100
    or spend_time.block_start is null or coalesce(spend_time.block_seconds, 0) <= 0 then
    raise exception 'Pick a time first.';
  end if;
  if kind_said = 'visit' and (spot_said is null or spot_name_said is null) then
    raise exception 'Pick a place first.';
  end if;
  if (spot_said is null) <> (spot_name_said is null) or length(coalesce(spot_said, '')) > 200 or length(coalesce(spot_name_said, '')) > 200 then
    raise exception 'Pick a place first.';
  end if;
  if kind_said = 'custom' and words_said is null then
    raise exception 'Say what they do first.';
  end if;
  if words_said is not null and length(words_said) > 1000 then
    raise exception 'That''s more than 1000 characters.';
  end if;
  -- The character's settlement, locked so two taps can't both take the block's one visit.
  select * into here from public.character_settlements s
  where s.actor_id = who.id and s.left_by is null and not s.undone for update;
  if here.id is null then
    raise exception 'That character isn''t in a settlement.';
  end if;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = who.campaign_id;
  now_seconds := coalesce(now_seconds, 0);
  if spend_time.block_start > now_seconds then
    raise exception 'That time hasn''t come yet.';
  end if;
  if spend_time.block_start + spend_time.block_seconds <= here.arrived_seconds then
    raise exception 'That was before they arrived.';
  end if;
  -- Asynchronous on, or left behind while the party is away: any block up to the clock's (ts-40, ts-8). Else the
  -- clock's own block.
  any_block := coalesce((select c.asynchronous from public.campaigns c where c.id = who.campaign_id), false)
    or private.expedition_under_way(who.campaign_id) is not null;
  if not any_block and spend_time.block_start + spend_time.block_seconds <= now_seconds then
    raise exception 'That time has passed.';
  end if;
  -- A second pass in one block changes nothing.
  if kind_said = 'pass' then
    select * into found from public.character_time t
    where t.stay_id = here.id and t.kind = 'pass' and t.block_start = spend_time.block_start and not t.undone
    order by t.created_at limit 1;
    if found.id is not null then
      return jsonb_build_object('action', to_jsonb(found));
    end if;
  end if;
  -- A player's visit past the block's visits goes to the GM, marked (ts-12): the app refuses nothing.
  if kind_said = 'visit' and not private.is_gm(who.campaign_id) and (
    select count(*) from public.character_time t
    where t.stay_id = here.id and t.kind = 'visit' and not t.undone
      and t.block_start < spend_time.block_start + spend_time.block_seconds and t.block_start + t.block_seconds > spend_time.block_start
  ) >= allowed then
    insert into public.requests (campaign_id, expedition_id, group_number, requester_id, actor_id, kind, direction, text, prompt)
    values (
      who.campaign_id, private.expedition_under_way(who.campaign_id),
      (select m.group_number from public.party_group_members m where m.campaign_id = who.campaign_id and m.actor_id = who.id limit 1),
      (select auth.uid()), who.id, 'askGm', 'playerAsks',
      'Second visit at ' || part_name_said || ': ' || spot_name_said,
      jsonb_build_object('settlementVisit', jsonb_build_object(
        'stayId', here.id, 'placeId', here.place_id, 'spot', spot_said, 'spotName', spot_name_said, 'partId', part_said,
        'partName', part_name_said, 'blockStart', spend_time.block_start, 'blockSeconds', spend_time.block_seconds))
    )
    returning * into asked;
    return jsonb_build_object('request', to_jsonb(asked));
  end if;
  found := private.record_character_time(who, here, kind_said, spend_time.block_start, spend_time.block_seconds,
    part_said, part_name_said, spot_said, spot_name_said, words_said, null);
  return jsonb_build_object('action', to_jsonb(found));
end;
$$;
revoke execute on function public.spend_time(uuid, text, bigint, bigint, text, text, integer, text, text, text) from public, anon;
grant execute on function public.spend_time(uuid, text, bigint, bigint, text, text, integer, text, text, text) to authenticated, service_role;

-- 3. The GM's answer to a second visit -----------------------------------------------------------------------------------

-- settlement.answerVisit: the GM's Yes records the visit asked for, in its block, and moves the character there; No
-- records nothing. The request is answered as request.answer answers it ({"kind": "yesNo", "yes": …}), in the same
-- request: one line and one Undo. Refused when the character has left that settlement since. A repeat gives back the
-- answered request.
create function public.answer_settlement_visit(request uuid, yes boolean, seen_version integer default null)
returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  found public.requests;
  visit jsonb;
  who public.actors;
  here public.character_settlements;
begin
  select * into found from public.requests r where r.id = answer_settlement_visit.request;
  if found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  visit := found.prompt -> 'settlementVisit';
  -- Its own shape (a member may send any askGm request with any prompt: the visit's facts are checked again below).
  if found.kind <> 'askGm' or found.direction <> 'playerAsks' or jsonb_typeof(visit) is distinct from 'object'
    or jsonb_typeof(visit -> 'blockStart') is distinct from 'number' or jsonb_typeof(visit -> 'blockSeconds') is distinct from 'number'
    or coalesce((visit ->> 'blockSeconds')::numeric, 0) <= 0
    or (visit ->> 'blockSeconds')::numeric <> trunc((visit ->> 'blockSeconds')::numeric)
    or (visit ->> 'blockStart')::numeric <> trunc((visit ->> 'blockStart')::numeric)
    or length(btrim(coalesce(visit ->> 'stayId', ''))) <> 36
    or length(btrim(coalesce(visit ->> 'partId', ''))) not between 1 and 100 or length(btrim(coalesce(visit ->> 'partName', ''))) not between 1 and 100
    or length(btrim(coalesce(visit ->> 'spot', ''))) not between 1 and 200 or length(btrim(coalesce(visit ->> 'spotName', ''))) not between 1 and 200 then
    raise exception 'That isn''t a second visit.';
  end if;
  if private.made_by_request('character_time') is not null
    or (found.status = 'answered' and private.repeated_request('requests', found.id)) then
    return found;
  end if;
  if answer_settlement_visit.yes is null then
    raise exception 'Give an answer.';
  end if;
  if coalesce(answer_settlement_visit.yes, false) then
    select * into who from public.actors a where a.id = found.actor_id;
    select * into here from public.character_settlements s
    where s.id = (visit ->> 'stayId')::uuid and s.actor_id = found.actor_id and s.left_by is null and not s.undone
    for update;
    if who.id is null or here.id is null then
      raise exception 'That character has left that settlement since.';
    end if;
    -- The same bounds as public.spend_time: never after the clock's block, never before the character arrived.
    if (visit ->> 'blockStart')::bigint > coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = found.campaign_id), 0)
      or (visit ->> 'blockStart')::bigint + (visit ->> 'blockSeconds')::bigint <= here.arrived_seconds then
      raise exception 'That isn''t a second visit.';
    end if;
  end if;
  perform set_config('grimoire.answering_visit', found.id::text, true);
  found := public.answer_request(found.id, jsonb_build_object('kind', 'yesNo', 'yes', coalesce(answer_settlement_visit.yes, false), 'note', ''),
    null, null, answer_settlement_visit.seen_version);
  perform set_config('grimoire.answering_visit', '', true);
  if coalesce(answer_settlement_visit.yes, false) then
    perform private.record_character_time(who, here, 'visit', (visit ->> 'blockStart')::bigint,
      (visit ->> 'blockSeconds')::bigint, visit ->> 'partId', visit ->> 'partName', visit ->> 'spot', visit ->> 'spotName', null, found.id);
  end if;
  return found;
end;
$$;
revoke execute on function public.answer_settlement_visit(uuid, boolean, integer) from public, anon;
grant execute on function public.answer_settlement_visit(uuid, boolean, integer) to authenticated, service_role;

-- A second visit is answered only through public.answer_settlement_visit, so a Yes never goes without its visit.
create function private.second_visit_answered_by_its_own() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'waiting' and new.status = 'answered' and new.kind = 'askGm' and new.prompt ? 'settlementVisit'
    and nullif(current_setting('grimoire.answering_visit', true), '') is distinct from new.id::text then
    raise exception 'Answer a second visit with its own Yes or No.';
  end if;
  return new;
end;
$$;
revoke execute on function private.second_visit_answered_by_its_own() from public, anon, authenticated;
create trigger second_visit_answered_by_its_own before update on public.requests
  for each row execute function private.second_visit_answered_by_its_own();

-- 4. Where each character is, after a visit -------------------------------------------------------------------------

-- As in 20261212140000_stl3_1141_settlement_record.sql, plus: a character's place there is its newest visit of this
-- stay that is not undone (or rest at a place), by its block, then the order made; else the row's own `spot`. So a
-- visit moves the character, and its Undo moves it back, with no change to the settlement row (whose Undo stays the
-- GM's). Every member reads it; an outsider reads nothing. Never what the character did there (ts-57).
create or replace function public.campaign_whereabouts(campaign uuid)
returns table (actor_id uuid, place_id uuid, place_name text, spot text, arrived_seconds bigint)
language sql stable security definer set search_path = '' as $$
  select s.actor_id, s.place_id, p.name,
    coalesce((
      select t.spot from public.character_time t
      where t.stay_id = s.id and t.spot is not null and not t.undone
      order by t.block_start desc, t.created_at desc, t.id desc limit 1
    ), s.spot),
    s.arrived_seconds
  from public.character_settlements s
  join public.places p on p.id = s.place_id
  join public.actors a on a.id = s.actor_id and a.status = 'active'
  where s.campaign_id = campaign and s.left_by is null and not s.undone and private.is_member(campaign)
  order by a.created_at, a.id;
$$;
revoke execute on function public.campaign_whereabouts(uuid) from public, anon;
grant execute on function public.campaign_whereabouts(uuid) to authenticated, service_role;

-- 5. The commands ----------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('settlement.act', 'simple', false),
  ('settlement.answerVisit', 'simple', true);
-- Both make rows (a time row, a second-visit request): Undo marks them undone.
insert into public.undoable_makings (name) values ('settlement.act'), ('settlement.answerVisit');
