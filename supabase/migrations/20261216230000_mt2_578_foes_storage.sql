-- MT-2 (#578; docs/specs/monsters-at-the-table.md, Implementation Decisions "D. Storage and commands", Testing Decisions
-- seam 2; rulings mdc-5, mdc-15, mdc-22, m63-3): the GM's picked kind on a waiting encounter, the foes added on its card,
-- and the players' reader of the shown foes. No screen reads them yet (MT-3 to MT-7 build them).
--   1. The picked kind is stored with the waiting encounter, never on the check's result (players read parts of a
--      result): the stat block's id and its pack, and the row it was picked for (`kind_row`, as the app names the row:
--      its table and range). A row changed after the pick hides the old pick in the app (its row no longer matches); the
--      pick is not erased. The waiting encounter's rules are replaced from their newest definition
--      (20261205100000_en2_encounter_answers.sql): public.pick_encounter_kind alone writes the three columns
--      (grimoire.set_kind on), as set_encounter_watch writes `watch`; the rest is unchanged. A logged change
--      (encounter.pickKind), undone like any other (its own trigger, as `watch` has log_watch).
--   2. public.encounter_foes: one row a foe, tied to its waiting encounter: the stat block's id and pack, the kind's
--      name as added, its number within the kind (numbering carries on from the highest number of that kind on the
--      card, an undone foe's included: the number is unique on the card for the kind, undone or not), its maximum hit
--      points (empty: "Set max") and its current hit points (empty until a maximum is set, or the Damage pad sets them),
--      `shown` (false when added; mdc-22) and `undone`. Hit points are whole numbers from 0 to 100000. The GM's alone,
--      rows and lines (hard rule 5); written only by the functions below, and an Undo.
--      public.add_encounter_foes (encounter.addFoes), public.set_foe_hp (encounter.foeHp), public.show_foe
--      (encounter.showFoe). An add's Undo marks its foes undone (hard rule 4); the others' Undo puts the value back.
--   3. public.foes_for_players: per shown, not undone foe of the caller's campaign on a card that stands (not undone,
--      on the expedition under way, its hit not undone; waiting, or after the GM's Done or Dismiss, which keep a shown
--      foe on the players' Scene, ruled 17 Dec), the foe's id, its stat block's id, its
--      kind's name, its number and its state word, worked out here from its hit points
--      (private.foe_state_word; the app's foeStateWord is the same rule, src/modules/expedition/encounterFoes.ts, and
--      one table of cases pins both, foeWordCases.ts). Never hit points (hard rule 5; mdc-15). A hidden or undone foe
--      is not returned.
--   4. The four commands' rows in logged_commands (the GM's, Verbose; ruled 17 Dec, though the spec says none is), the add's
--      making in undoable_makings (src/core/undo.ts keeps the same list) and the foes' table in undoable_tables; the
--      foes' table has the campaign's tick (perf_723), so a player's Scene reads the reader again when a foe is shown.
-- What it changes, plainly. Adds one table with its rules, policies and triggers; three columns, one check and one
-- trigger on waiting_encounters; six functions; rows in logged_commands, undoable_makings and undoable_tables. Replaces
-- one function (private.waiting_encounter_rules). Drops, renames and deletes no data; changes no existing row.

-- 1. The picked kind ---------------------------------------------------------------------------------------------------

alter table public.waiting_encounters
  -- The picked kind's stat block id and its pack, and the row it was picked for (the app's name for the row). All
  -- three are set together, or none.
  add column kind_stat_block text check (kind_stat_block is null or length(btrim(kind_stat_block)) between 1 and 200),
  add column kind_pack uuid,
  add column kind_row text check (kind_row is null or length(btrim(kind_row)) between 1 and 300),
  add constraint waiting_encounters_kind_whole check ((kind_stat_block is null) = (kind_row is null));

-- builds on: private.waiting_encounter_rules from 20261205100000_en2_encounter_answers.sql
-- As there, plus: pick_encounter_kind may write the picked kind (grimoire.set_kind on); an insert starts with none.
create or replace function private.waiting_encounter_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  setting_watch boolean := current_setting('grimoire.set_watch', true) = 'on';
  setting_kind boolean := current_setting('grimoire.set_kind', true) = 'on';
  hit public.check_results;
  met public.places;
begin
  if tg_op = 'INSERT' then
    if new.check_result_id is not null then
      select * into hit from public.check_results r where r.id = new.check_result_id;
      if hit.id is null or hit.campaign_id <> new.campaign_id or hit.outcome <> 'hit' or hit.undone then
        raise exception 'Only a hit that stands can wait as an encounter.';
      end if;
      new.expedition_id := hit.expedition_id;
      new.place_id := null;
      new.pieces := null;
      new.group_number := null;
    else
      select * into met from public.places p where p.id = new.place_id;
      if met.id is null or met.campaign_id <> new.campaign_id or met.undone then
        raise exception 'That place isn''t in this campaign.';
      end if;
      select x.id into new.expedition_id from public.expeditions x
      where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone
      order by x.created_at desc limit 1;
    end if;
    new.watch := nullif(trim(coalesce(new.watch, '')), '');
    new.state := 'waiting';
    new.started_at := null;
    new.dismissed_at := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    new.kind_stat_block := null;
    new.kind_pack := null;
    new.kind_row := null;
  else
    new.campaign_id := old.campaign_id;
    new.expedition_id := old.expedition_id;
    new.check_result_id := old.check_result_id;
    new.place_id := old.place_id;
    new.pieces := old.pieces;
    new.group_number := old.group_number;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if not reverting then
      new.undone := old.undone;
      if setting_watch then
        new.watch := nullif(trim(coalesce(new.watch, '')), '');
      else
        new.watch := old.watch;
      end if;
      if not setting_kind then
        new.kind_stat_block := old.kind_stat_block;
        new.kind_pack := old.kind_pack;
        new.kind_row := old.kind_row;
      end if;
      if new.state <> old.state then
        if old.state <> 'waiting' then
          raise exception 'That encounter was already %.', old.state;
        end if;
        if new.state = 'started' then
          new.started_at := now();
          new.dismissed_at := old.dismissed_at;
        else
          new.dismissed_at := now();
          new.started_at := old.started_at;
        end if;
      else
        new.started_at := old.started_at;
        new.dismissed_at := old.dismissed_at;
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.waiting_encounter_rules() from public, anon, authenticated;

-- The pick is a logged change (encounter.pickKind), undone like any other (as `watch`, log_watch).
create trigger log_kind after update of kind_stat_block, kind_pack, kind_row on public.waiting_encounters
  for each row execute function private.log_change();

-- encounter.pickKind: the GM picks one of a row's kinds (statBlockOneOf) for the row now picked on the card. `row_key`
-- names that row as the app does. Refused (42501) for anyone but the campaign's GM; refused for an undone or dismissed
-- card, and for the kind already picked for that row. A repeat of the request gives back the card.
create function public.pick_encounter_kind(encounter uuid, stat_block text, row_key text, pack uuid default null, seen_version integer default null)
returns public.waiting_encounters
language plpgsql security definer set search_path = '' as $$
declare
  block_said text := btrim(coalesce(pick_encounter_kind.stat_block, ''));
  row_said text := btrim(coalesce(pick_encounter_kind.row_key, ''));
  card public.waiting_encounters;
  found public.waiting_encounters;
begin
  select * into card from public.waiting_encounters w where w.id = pick_encounter_kind.encounter for update;
  if (select auth.uid()) is null or card.id is null or not private.is_gm(card.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('waiting_encounters', card.id) then
    return card;
  end if;
  if card.undone then
    raise exception 'That encounter was undone.';
  end if;
  if card.state = 'dismissed' then
    raise exception 'That encounter was dismissed.';
  end if;
  if block_said = '' or length(block_said) > 200 or row_said = '' or length(row_said) > 300 then
    raise exception 'Pick one of the row''s kinds.';
  end if;
  if card.kind_stat_block is not distinct from block_said and card.kind_pack is not distinct from pick_encounter_kind.pack
    and card.kind_row is not distinct from row_said then
    raise exception 'That kind is picked already.';
  end if;
  perform set_config('grimoire.set_kind', 'on', true);
  update public.waiting_encounters w
  set kind_stat_block = block_said, kind_pack = pick_encounter_kind.pack, kind_row = row_said,
    version = coalesce(pick_encounter_kind.seen_version, w.version)
  where w.id = card.id
  returning * into found;
  perform set_config('grimoire.set_kind', '', true);
  return found;
end;
$$;
revoke execute on function public.pick_encounter_kind(uuid, text, text, uuid, integer) from public, anon;
grant execute on function public.pick_encounter_kind(uuid, text, text, uuid, integer) to authenticated, service_role;

-- 2. The foes on a card ------------------------------------------------------------------------------------------------

create table public.encounter_foes (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  encounter_id uuid not null references public.waiting_encounters (id) on delete cascade,
  -- The kind: its stat block's id and pack, and its name as added ("Mudling").
  stat_block_id text not null check (length(btrim(stat_block_id)) between 1 and 200),
  pack_id uuid,
  kind_name text not null check (length(btrim(kind_name)) between 1 and 200),
  -- Its number within the kind on the card (Mudling 1, Mudling 2, …).
  number integer not null check (number between 1 and 10000),
  -- Whole numbers, 0 allowed (hard rule 8). No maximum: "Set max". Current may pass the maximum (the bar past 100).
  hp_max integer check (hp_max is null or hp_max between 0 and 100000),
  hp integer check (hp is null or hp between 0 and 100000),
  -- The eye (mdc-22): shut when added.
  shown boolean not null default false,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index encounter_foes_encounter on public.encounter_foes (encounter_id, stat_block_id, number);
create index encounter_foes_campaign on public.encounter_foes (campaign_id) where shown and not undone;
-- A number is the kind's once on a card, an undone foe's included: numbering carries on past it.
create unique index encounter_foes_one_number on public.encounter_foes (encounter_id, stat_block_id, number);

alter table public.encounter_foes enable row level security;
grant select, update on public.encounter_foes to authenticated;
grant select, insert, update, delete on public.encounter_foes to service_role;

-- The GM's alone (hard rule 5): players read the shown foes' words through public.foes_for_players, never the rows.
create policy "encounter foes: the GM reads" on public.encounter_foes
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing).
create policy "encounter foes: an undo by the GM" on public.encounter_foes
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- A foe keeps its card, kind and number; only its hit points and its eye change (and `undone`, by an Undo).
create function private.encounter_foe_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.shown := false;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.encounter_id is distinct from old.encounter_id
    or new.stat_block_id is distinct from old.stat_block_id or new.pack_id is distinct from old.pack_id
    or new.kind_name is distinct from old.kind_name or new.number is distinct from old.number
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
revoke execute on function private.encounter_foe_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.encounter_answers_by_functions): a direct write through the API is refused
-- unless it is an undo putting things back; the functions below run as the database, so theirs pass.
create function private.encounter_foes_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.encounter_foes
  for each row execute function private.check_copy_version();
create trigger encounter_foe_rules before update on public.encounter_foes for each row
  when (not private.gone_account_cleared('public.encounter_foes', to_jsonb(old), to_jsonb(new))) execute function private.encounter_foe_rules();
create trigger encounter_foe_rules_on_insert before insert on public.encounter_foes
  for each row execute function private.encounter_foe_rules();
create trigger encounter_foes_by_functions before insert or update on public.encounter_foes
  for each row execute function private.encounter_foes_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.encounter_foes
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default); a foe's hit points never reach
-- a player's log.
create trigger log_change after insert or update on public.encounter_foes
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.encounter_foes
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('encounter_foes');

-- A whole number of hit points, 0 to 100000, from a JSON value; null for JSON null. Raises for anything else.
create function private.foe_hp_of(value jsonb) returns integer
language plpgsql immutable set search_path = '' as $$
begin
  if value is null or jsonb_typeof(value) = 'null' then
    return null;
  end if;
  if jsonb_typeof(value) <> 'number' or (value #>> '{}')::numeric <> trunc((value #>> '{}')::numeric)
    or (value #>> '{}')::numeric not between 0 and 100000 then
    raise exception 'Hit points are a whole number, 0 or more.';
  end if;
  return (value #>> '{}')::integer;
end;
$$;
revoke execute on function private.foe_hp_of(jsonb) from public, anon, authenticated;

-- encounter.addFoes: the GM adds foes of one kind to a card. `maxima`: one entry a foe (1 to 100 of them), each its
-- maximum hit points (a whole number, 0 to 100000) or null ("Set max"); a foe's current hit points start at its
-- maximum. Numbering carries on from the highest number of that kind on the card, an undone foe's included. Refused
-- (42501) for anyone but the campaign's GM; refused for an undone or dismissed card. A repeat of the request gives back
-- the foes it added.
create function public.add_encounter_foes(encounter uuid, stat_block text, kind_name text, maxima jsonb, pack uuid default null)
returns setof public.encounter_foes
language plpgsql security definer set search_path = '' as $$
declare
  made uuid[] := private.request_targets('encounter_foes');
  block_said text := btrim(coalesce(add_encounter_foes.stat_block, ''));
  name_said text := btrim(coalesce(add_encounter_foes.kind_name, ''));
  card public.waiting_encounters;
  highest integer;
  entry jsonb;
  most integer;
begin
  select * into card from public.waiting_encounters w where w.id = add_encounter_foes.encounter for update;
  if (select auth.uid()) is null or card.id is null or not private.is_gm(card.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if cardinality(made) > 0 then
    return query select f.* from public.encounter_foes f where f.id = any (made) order by f.number;
    return;
  end if;
  if card.undone then
    raise exception 'That encounter was undone.';
  end if;
  if card.state = 'dismissed' then
    raise exception 'That encounter was dismissed.';
  end if;
  if block_said = '' or length(block_said) > 200 or name_said = '' or length(name_said) > 200 then
    raise exception 'Pick the kind to add first.';
  end if;
  if jsonb_typeof(add_encounter_foes.maxima) is distinct from 'array' or jsonb_array_length(add_encounter_foes.maxima) = 0 then
    raise exception 'Add at least one.';
  end if;
  if jsonb_array_length(add_encounter_foes.maxima) > 100 then
    raise exception 'That''s more than 100 to add at once.';
  end if;
  select coalesce(max(f.number), 0) into highest from public.encounter_foes f
  where f.encounter_id = card.id and f.stat_block_id = block_said;
  if highest + jsonb_array_length(add_encounter_foes.maxima) > 10000 then
    raise exception 'That''s too many of one kind on a card.';
  end if;
  for entry in select value from jsonb_array_elements(add_encounter_foes.maxima) loop
    most := private.foe_hp_of(entry);
    highest := highest + 1;
    insert into public.encounter_foes (campaign_id, encounter_id, stat_block_id, pack_id, kind_name, number, hp_max, hp)
    values (card.campaign_id, card.id, block_said, add_encounter_foes.pack, name_said, highest, most, most);
  end loop;
  return query select f.* from public.encounter_foes f
  where f.encounter_id = card.id and f.stat_block_id = block_said and f.number > highest - jsonb_array_length(add_encounter_foes.maxima)
  order by f.number;
end;
$$;
revoke execute on function public.add_encounter_foes(uuid, text, text, jsonb, uuid) from public, anon;
grant execute on function public.add_encounter_foes(uuid, text, text, jsonb, uuid) to authenticated, service_role;

-- encounter.foeHp: a foe's current hit points (`part` 'current', from the Damage pad) or its maximum ('max', "Set
-- max"), a whole number from 0 to 100000. A maximum set on a foe with no current hit points sets them to it too.
-- Refused (42501) for anyone but the campaign's GM; refused for an undone foe, and for the value it has already. A repeat
-- of the request gives back the foe.
create function public.set_foe_hp(foe uuid, part text, value integer, seen_version integer default null)
returns public.encounter_foes
language plpgsql security definer set search_path = '' as $$
declare
  standing public.encounter_foes;
  found public.encounter_foes;
begin
  select * into standing from public.encounter_foes f where f.id = set_foe_hp.foe for update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('encounter_foes', standing.id) then
    return standing;
  end if;
  if standing.undone then
    raise exception 'That foe was undone.';
  end if;
  if set_foe_hp.part is null or set_foe_hp.part not in ('current', 'max') then
    raise exception 'Say which hit points to set.';
  end if;
  if set_foe_hp.value is null or set_foe_hp.value not between 0 and 100000 then
    raise exception 'Hit points are a whole number, 0 or more.';
  end if;
  if set_foe_hp.part = 'current' then
    if standing.hp is not distinct from set_foe_hp.value then
      raise exception 'That''s its hit points already.';
    end if;
    update public.encounter_foes f set hp = set_foe_hp.value, version = coalesce(set_foe_hp.seen_version, f.version)
    where f.id = standing.id returning * into found;
  else
    if standing.hp_max is not distinct from set_foe_hp.value then
      raise exception 'That''s its maximum already.';
    end if;
    update public.encounter_foes f set hp_max = set_foe_hp.value, hp = coalesce(f.hp, set_foe_hp.value),
      version = coalesce(set_foe_hp.seen_version, f.version)
    where f.id = standing.id returning * into found;
  end if;
  return found;
end;
$$;
revoke execute on function public.set_foe_hp(uuid, text, integer, integer) from public, anon;
grant execute on function public.set_foe_hp(uuid, text, integer, integer) to authenticated, service_role;

-- encounter.showFoe: the foe's eye, open (shown to the players, its word only) or shut. Refused (42501) for anyone but
-- the campaign's GM; refused for an undone foe, and when the eye is that way already. A repeat of the request gives
-- back the foe.
create function public.show_foe(foe uuid, shown boolean)
returns public.encounter_foes
language plpgsql security definer set search_path = '' as $$
declare
  standing public.encounter_foes;
  found public.encounter_foes;
begin
  select * into standing from public.encounter_foes f where f.id = show_foe.foe for update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('encounter_foes', standing.id) then
    return standing;
  end if;
  if standing.undone then
    raise exception 'That foe was undone.';
  end if;
  if show_foe.shown is null then
    raise exception 'Say whether to show it.';
  end if;
  if standing.shown = show_foe.shown then
    raise exception '%', case when show_foe.shown then 'The players see it already.' else 'It''s hidden already.' end;
  end if;
  update public.encounter_foes f set shown = show_foe.shown where f.id = standing.id returning * into found;
  return found;
end;
$$;
revoke execute on function public.show_foe(uuid, boolean) from public, anon;
grant execute on function public.show_foe(uuid, boolean) to authenticated, service_role;

-- 3. The players' reader -----------------------------------------------------------------------------------------------

-- The state word (mdc-15), the same rule as the app's foeStateWord (encounterFoes.ts; one table of cases pins both):
-- no maximum or no current hit points, no word; 0, Down; at or past the maximum, Unhurt; more than half, Hurt; half or
-- less, Badly hurt. Whole numbers only (current × 2 against the maximum).
create function private.foe_state_word(hp integer, hp_max integer) returns text
language sql immutable set search_path = '' as $$
  select case
    when hp_max is null or hp is null then null
    when hp <= 0 then 'Down'
    when hp >= hp_max then 'Unhurt'
    when hp * 2 > hp_max then 'Hurt'
    else 'Badly hurt'
  end;
$$;
revoke execute on function private.foe_state_word(integer, integer) from public, anon;
grant execute on function private.foe_state_word(integer, integer) to authenticated, service_role;

-- What a member reads of the campaign's foes: per shown, not undone foe, its id, its stat block's id, its kind's name,
-- its number and its word. Never hit points (hard rule 5). Only the foes of a card that stands: not undone, on the
-- expedition under way, its hit not undone. Waiting, started (Done) or dismissed alike: a shown foe stays on the
-- players' Scene after the GM's Done or Dismiss until the GM shuts its eye (ruled 17 Dec). Nothing for anyone not in
-- the campaign.
create function public.foes_for_players(campaign uuid)
returns table (id uuid, stat_block_id text, kind_name text, number integer, word text)
language sql stable security definer set search_path = '' as $$
  select f.id, f.stat_block_id, f.kind_name, f.number, private.foe_state_word(f.hp, f.hp_max)
  from public.encounter_foes f
  join public.waiting_encounters w on w.id = f.encounter_id and not w.undone
    and w.expedition_id = private.scene_part_open_expedition(foes_for_players.campaign)
  left join public.check_results h on h.id = w.check_result_id
  where f.campaign_id = foes_for_players.campaign and f.shown and not f.undone
    and (w.check_result_id is null or (h.id is not null and not h.undone))
    and private.is_member(foes_for_players.campaign)
  order by f.kind_name, f.stat_block_id, f.number;
$$;
revoke execute on function public.foes_for_players(uuid) from public, anon;
grant execute on function public.foes_for_players(uuid) to authenticated, service_role;

-- 4. Logged commands and Undo ------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('encounter.pickKind', 'verbose', true),
  ('encounter.addFoes', 'verbose', true),
  ('encounter.foeHp', 'verbose', true),
  ('encounter.showFoe', 'verbose', true);

insert into public.undoable_makings (name) values ('encounter.addFoes');
