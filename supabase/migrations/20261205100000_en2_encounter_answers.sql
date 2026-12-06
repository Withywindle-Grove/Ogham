-- The encounter loop, EN2 (#639; docs/specs/encounter-loop.md, Implementation Decisions "EN2"; rulings
-- docs/design/rulings/encounter-loop-a-2026-12-05.md, enc-6, enc-10, enc-19, enc-21; sitting B, SB-1, SB-2, SB-5): the
-- GM's answers to an encounter's steps become logged commands, a place can make a waiting encounter without a check,
-- and Dismiss on a due encounter check leaves a line in the GM's log (G-225).
--   1. waiting_encounters gains a second source. A card is made from a check's hit (encounter.queue, as before) or
--      from a place and the pieces the GM picked there (encounter.meet, new): exactly one of the two is set. Its check
--      result may now be empty, so the "one card per hit" index is reshaped to the cards that have one: it holds as
--      before, and two cards from places are allowed. `group_number` is the group that meets them in a split party (a
--      place's card: the group the GM names, else the one group whose visit is at that place; a hit's card leaves it
--      empty and the hit's own key says it, "@group<N>"). private.waiting_encounter_rules is replaced from its newest
--      definition (20261103170000_m5b_4_camp_night.sql): the insert half takes either source; the rest is unchanged.
--      public.meet_encounter (encounter.meet): GM only, Verbose, the GM's line (SB-5); Undo marks the card undone.
--   2. encounter_answers: one row an answer (hard rule 5: never a field on the waiting encounter). It holds only what
--      its line says: the encounter, the run's number (Again starts the next run, SB-1), the step's kind (surprise,
--      distance, initiative, reaction), the answer, the other side's short name, and for distance the whole number
--      (0 or more) and the unit as shown. Nothing of the check, its table, its row or the reaction's table. The GM
--      alone reads the rows; players read the three open steps' log lines, never the records. Written only by
--      public.answer_encounter (encounter.surprise, encounter.distance, encounter.initiative, encounter.reaction; the
--      database names the line by the step's kind); Undo marks the row undone (Back runs the same Undo).
--      The lines' audience (private.log_audience_encounter_answers): the reaction's is the GM's alone (enc-6); the
--      three open steps' are every member's while the party is one group, and in a split party the encounter's
--      group's (the built group audience, fm-1: the group's number and its players on the event; enc-21). An undo's
--      line follows the line it undoes.
--   3. check_dismissals: one row a dismissed due check (G-225, enc-10): the check's key and its shown name (its own,
--      else its table's, else "Encounter check"; p2p-18), the expedition and the clock. Its own table, never a third
--      outcome of a check result, so no count, reveal or queue reads it as a result. The GM's alone, line and row.
--      public.dismiss_check (check.dismiss); Undo marks it undone. The due check's card line stays the GM's device's
--      (SB-2).
--   4. Six rows in public.logged_commands, the makings in public.undoable_makings and the two tables in
--      public.undoable_tables (src/core/undo.ts keeps the same makings).
-- What it changes, plainly. Adds two tables with their rules, policies and triggers; three columns, one check and one
-- index on waiting_encounters; five functions; rows in logged_commands, undoable_makings and undoable_tables. Loosens
-- one "must be filled" rule (waiting_encounters.check_result_id) and replaces its unique index with one over the
-- cards that have a check (the same rule for every existing card). Replaces one function (private.waiting_encounter_
-- rules). Drops, renames and deletes no data; changes no existing row.

-- 1. A waiting encounter from a place --------------------------------------------------------------------------------

alter table public.waiting_encounters
  alter column check_result_id drop not null,
  -- The place it was met at, and the pieces the GM picked there (each the place's piece by its id, or the pack's
  -- stat block or person by theirs, with a count): the card's Detail rows. Empty for a hit's card.
  add column place_id uuid references public.places (id) on delete cascade,
  add column pieces jsonb,
  -- The group that meets them in a split party (a place's card); empty for a hit's card and for one group.
  add column group_number integer check (group_number is null or group_number between 1 and 50),
  add constraint waiting_encounters_one_source check (
    (check_result_id is null) <> (place_id is null)
    and (place_id is null) = (pieces is null)
    and (pieces is null or (jsonb_typeof(pieces) = 'array' and jsonb_array_length(pieces) between 1 and 50))
  );

-- One card per hit (an undone queue doesn't count); a card from a place has no hit.
drop index public.waiting_encounters_one_per_hit;
create unique index waiting_encounters_one_per_hit on public.waiting_encounters (check_result_id)
  where not undone and check_result_id is not null;

-- As in 20261103170000_m5b_4_camp_night.sql, plus: a card from a place (no hit) names a place of its own campaign that
-- isn't undone, and pieces the GM picked there; it waits on the expedition under way.
create or replace function private.waiting_encounter_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  setting_watch boolean := current_setting('grimoire.set_watch', true) = 'on';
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

-- The party is split: more than one group has a character or hireling in play (as private.tidy_party_groups counts).
create function private.party_split(campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select count(distinct m.group_number) > 1
  from public.party_group_members m join public.actors a on a.id = m.actor_id
  where m.campaign_id = campaign and a.approval = 'approved' and a.status = 'active';
$$;
revoke execute on function private.party_split(uuid) from public, anon, authenticated;

-- encounter.meet: the GM makes a waiting encounter at a place, for the pieces picked there (one, or all of them).
-- `pieces`: a list of 1 to 50, each an object naming the place's piece (`piece`, its id), or the pack's stat block
-- (`statBlockId`) or person (`npcId`), with an optional `count` (1 to 999). `party_group`: the group that meets them
-- in a split party; left out, the one group whose visit is at that place. A repeat of the request gives back its card.
create function public.meet_encounter(place uuid, pieces jsonb, party_group integer default null) returns public.waiting_encounters
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('waiting_encounters');
  found public.waiting_encounters;
  met public.places;
  picked jsonb;
  meeting integer := party_group;
begin
  if made is not null then
    select * into found from public.waiting_encounters w where w.id = made;
    return found;
  end if;
  select * into met from public.places p where p.id = meet_encounter.place;
  if met.id is null or not private.is_gm(met.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if met.undone then
    raise exception 'That place was undone.';
  end if;
  if jsonb_typeof(meet_encounter.pieces) is distinct from 'array' or jsonb_array_length(meet_encounter.pieces) = 0 then
    raise exception 'Pick who they meet first.';
  end if;
  if jsonb_array_length(meet_encounter.pieces) > 50 then
    raise exception 'That''s more than 50 to meet at once.';
  end if;
  for picked in select value from jsonb_array_elements(meet_encounter.pieces) loop
    if jsonb_typeof(picked) <> 'object'
      or (picked ->> 'piece') is null and nullif(trim(coalesce(picked ->> 'statBlockId', '')), '') is null
        and nullif(trim(coalesce(picked ->> 'npcId', '')), '') is null
      or length(coalesce(picked ->> 'statBlockId', '')) > 200 or length(coalesce(picked ->> 'npcId', '')) > 200
      or (picked ? 'count' and case
        when jsonb_typeof(picked -> 'count') = 'number'
          then (picked ->> 'count')::numeric <> trunc((picked ->> 'count')::numeric) or (picked ->> 'count')::numeric not between 1 and 999
        else true end) then
      raise exception 'That isn''t someone at this place.';
    end if;
    if (picked ->> 'piece') is not null and not exists (
      select 1 from public.place_pieces pp
      where pp.id::text = picked ->> 'piece' and pp.place_id = met.id and not pp.undone
    ) then
      raise exception 'That isn''t someone at this place.';
    end if;
  end loop;
  if meeting is not null and not exists (select 1 from public.party_groups g where g.campaign_id = met.campaign_id and g.number = meeting) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if meeting is null and private.party_split(met.campaign_id) then
    select min(g.number) into meeting from public.party_groups g
    where g.campaign_id = met.campaign_id and (private.current_group_place(met.campaign_id, g.number)).place_id = met.id
    having count(*) = 1;
  end if;
  insert into public.waiting_encounters (campaign_id, place_id, pieces, group_number)
  values (met.campaign_id, met.id, meet_encounter.pieces, meeting)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.meet_encounter(uuid, jsonb, integer) from public, anon;
grant execute on function public.meet_encounter(uuid, jsonb, integer) to authenticated, service_role;

-- 2. The answers ---------------------------------------------------------------------------------------------------------

create table public.encounter_answers (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  encounter_id uuid not null references public.waiting_encounters (id) on delete cascade,
  -- Which run of the sequence: Again starts the next (SB-1).
  run integer not null check (run between 1 and 1000),
  kind text not null check (kind in ('surprise', 'distance', 'initiative', 'reaction')),
  -- Surprise: party, others, both or neither. Initiative: party, others or tie. Reaction: the reaction row's result as
  -- the pack words it. Distance: none (the number and the unit say it).
  answer text check (answer is null or length(btrim(answer)) between 1 and 200),
  -- The other side's short name, as the buttons said it ("Lurkers", "The others").
  other_name text not null check (length(btrim(other_name)) between 1 and 200),
  -- Distance: a whole number, 0 or more, and the unit as shown ("feet", "yards", "paces").
  distance integer check (distance is null or distance between 0 and 1000000),
  unit text check (unit is null or length(btrim(unit)) between 1 and 40),
  -- In a split party, the group whose encounter it is (its players read the open lines); empty for one group.
  group_number integer check (group_number is null or group_number between 1 and 50),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint encounter_answers_shape check (
    case kind
      when 'surprise' then answer in ('party', 'others', 'both', 'neither') and distance is null and unit is null
      when 'initiative' then answer in ('party', 'others', 'tie') and distance is null and unit is null
      when 'distance' then answer is null and distance is not null and unit is not null
      else answer is not null and distance is null and unit is null
    end
  )
);
create index encounter_answers_encounter on public.encounter_answers (encounter_id, run, created_at);
-- One standing answer a step in a run (Back undoes it first; Again starts the next run).
create unique index encounter_answers_one_a_step on public.encounter_answers (encounter_id, run, kind) where not undone;

alter table public.encounter_answers enable row level security;
grant select, update on public.encounter_answers to authenticated;
grant select, insert, update, delete on public.encounter_answers to service_role;

-- The GM's alone: players read the open lines, never the records.
create policy "encounter answers: the GM reads" on public.encounter_answers
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing and marks the row undone).
create policy "encounter answers: an undo by the GM" on public.encounter_answers
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Written only by answer_encounter (and marked undone by an undo): nothing changes after the answer but that mark.
create function private.encounter_answer_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.encounter_id is distinct from old.encounter_id
    or new.run is distinct from old.run or new.kind is distinct from old.kind or new.answer is distinct from old.answer
    or new.other_name is distinct from old.other_name or new.distance is distinct from old.distance
    or new.unit is distinct from old.unit or new.group_number is distinct from old.group_number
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
revoke execute on function private.encounter_answer_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.hook_sends_by_functions): a direct write through the API is refused unless
-- it is an undo putting things back; answer_encounter runs as the database, so its insert passes.
create function private.encounter_answers_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.encounter_answers
  for each row execute function private.check_copy_version();
-- The guard's update half skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger encounter_answer_rules before update on public.encounter_answers for each row
  when (not private.gone_account_cleared('public.encounter_answers', to_jsonb(old), to_jsonb(new))) execute function private.encounter_answer_rules();
create trigger encounter_answer_rules_on_insert before insert on public.encounter_answers
  for each row execute function private.encounter_answer_rules();
create trigger encounter_answers_by_functions before insert or update on public.encounter_answers
  for each row execute function private.encounter_answers_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.encounter_answers
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.encounter_answers
  for each row execute function private.log_change();

-- An answer's line: the reaction's is the GM's alone (enc-6); the three open steps' are every member's with one
-- group, and the encounter's group's in a split party (enc-21, fm-1). An undo's line follows the line it undoes.
create function private.log_audience_encounter_answers(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare
  this_row jsonb := coalesce(new_row, old_row);
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  undone_line public.events;
begin
  who_sees := 'gm';
  owner := null;
  group_no := null;
  readers := null;
  if this_row ->> 'kind' = 'reaction' then
    return;
  end if;
  if reverting is not null then
    select * into undone_line from public.events e where e.id = reverting;
    if undone_line.audience = 'all' then
      who_sees := 'all';
    elsif undone_line.audience = 'group' then
      who_sees := 'group';
      group_no := undone_line.group_number;
      readers := undone_line.group_user_ids;
    end if;
    return;
  end if;
  if this_row ->> 'group_number' is null then
    who_sees := 'all';
    return;
  end if;
  who_sees := 'group';
  group_no := (this_row ->> 'group_number')::integer;
  readers := private.group_readers((this_row ->> 'campaign_id')::uuid, group_no);
end;
$$;
revoke execute on function private.log_audience_encounter_answers(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('encounter_answers');

-- encounter.surprise, encounter.distance, encounter.initiative and encounter.reaction: the GM's answer to one step of
-- a waiting encounter, in a run. The line is named by the step's kind, whatever the device's tag says. Refused
-- (42501) for anyone but the campaign's GM. A repeat of the request gives back its answer.
create function public.answer_encounter(encounter uuid, run integer, kind text, answer text, other_name text,
  distance numeric default null, unit text default null)
returns public.encounter_answers
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('encounter_answers');
  card public.waiting_encounters;
  hit_key text;
  meeting integer;
  said text := nullif(btrim(coalesce(answer_encounter.answer, '')), '');
  named text := btrim(coalesce(answer_encounter.other_name, ''));
  measure text := nullif(btrim(coalesce(answer_encounter.unit, '')), '');
  found public.encounter_answers;
begin
  if made is not null then
    select * into found from public.encounter_answers a where a.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into card from public.waiting_encounters w where w.id = answer_encounter.encounter;
  if (select auth.uid()) is null or card.id is null or not private.is_gm(card.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if card.undone then
    raise exception 'That encounter was undone.';
  end if;
  if card.state = 'dismissed' then
    raise exception 'That encounter was dismissed.';
  end if;
  if answer_encounter.kind is null or answer_encounter.kind not in ('surprise', 'distance', 'initiative', 'reaction') then
    raise exception 'That isn''t a step of an encounter.';
  end if;
  if answer_encounter.run is null or answer_encounter.run not between 1 and 1000 then
    raise exception 'That isn''t a run of this encounter.';
  end if;
  if named = '' or length(named) > 200 then
    raise exception 'Name the other side first.';
  end if;
  if answer_encounter.kind = 'distance' then
    if answer_encounter.distance is null or answer_encounter.distance < 0
      or answer_encounter.distance <> trunc(answer_encounter.distance) then
      raise exception 'The distance is a whole number, 0 or more.';
    end if;
    if answer_encounter.distance > 1000000 then
      raise exception 'That distance is too far to log.';
    end if;
    if measure is null or length(measure) > 40 then
      raise exception 'Give the distance''s unit.';
    end if;
    said := null;
  else
    measure := null;
    if answer_encounter.kind = 'surprise' and (said is null or said not in ('party', 'others', 'both', 'neither'))
      or answer_encounter.kind = 'initiative' and (said is null or said not in ('party', 'others', 'tie'))
      or answer_encounter.kind = 'reaction' and (said is null or length(said) > 200) then
      raise exception 'That isn''t an answer to that step.';
    end if;
  end if;
  if exists (
    select 1 from public.encounter_answers a
    where a.encounter_id = card.id and a.run = answer_encounter.run and a.kind = answer_encounter.kind and not a.undone
  ) then
    raise exception 'That step was answered. Undo it first.';
  end if;
  -- In a split party, whose encounter it is: a place's card names its group; a hit's key ends "@group<N>" for a
  -- group's own check; else the party (group 1).
  if private.party_split(card.campaign_id) then
    if card.check_result_id is not null then
      select r.check_key into hit_key from public.check_results r where r.id = card.check_result_id;
    end if;
    meeting := coalesce(card.group_number, (substring(hit_key from '@group(\d+)$'))::integer, 1);
  end if;

  perform set_config('grimoire.event_type', 'encounter.' || answer_encounter.kind, true);
  insert into public.encounter_answers (campaign_id, encounter_id, run, kind, answer, other_name, distance, unit, group_number)
  values (card.campaign_id, card.id, answer_encounter.run, answer_encounter.kind, said, named,
    case when answer_encounter.kind = 'distance' then answer_encounter.distance::integer end, measure, meeting)
  returning * into found;
  perform set_config('grimoire.event_type', '', true);
  return found;
end;
$$;
revoke execute on function public.answer_encounter(uuid, integer, text, text, text, numeric, text) from public, anon;
grant execute on function public.answer_encounter(uuid, integer, text, text, text, numeric, text) to authenticated, service_role;

-- 3. A dismissed due check ----------------------------------------------------------------------------------------------

create table public.check_dismissals (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  expedition_id uuid references public.expeditions (id) on delete set null,
  -- The card line's key (as a check result's), and the check's shown name.
  check_key text not null check (length(check_key) between 1 and 300),
  name text not null check (length(btrim(name)) between 1 and 200),
  -- The campaign clock when it was dismissed.
  clock_seconds bigint not null default 0,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index check_dismissals_campaign on public.check_dismissals (campaign_id, created_at desc);

alter table public.check_dismissals enable row level security;
grant select, update on public.check_dismissals to authenticated;
grant select, insert, update, delete on public.check_dismissals to service_role;

-- The GM's alone, row and line.
create policy "check dismissals: the GM reads" on public.check_dismissals
  for select to authenticated using (private.is_gm(campaign_id));
create policy "check dismissals: an undo by the GM" on public.check_dismissals
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.check_dismissal_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.check_key is distinct from old.check_key or new.name is distinct from old.name
    or new.clock_seconds is distinct from old.clock_seconds or new.created_by is distinct from old.created_by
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
revoke execute on function private.check_dismissal_rules() from public, anon, authenticated;

create function private.check_dismissals_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.check_dismissals
  for each row execute function private.check_copy_version();
create trigger check_dismissal_rules before update on public.check_dismissals for each row
  when (not private.gone_account_cleared('public.check_dismissals', to_jsonb(old), to_jsonb(new))) execute function private.check_dismissal_rules();
create trigger check_dismissal_rules_on_insert before insert on public.check_dismissals
  for each row execute function private.check_dismissal_rules();
create trigger check_dismissals_by_functions before insert or update on public.check_dismissals
  for each row execute function private.check_dismissals_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.check_dismissals
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.check_dismissals
  for each row execute function private.log_change();

insert into public.undoable_tables (name) values ('check_dismissals');

-- check.dismiss: the GM dismisses a due encounter check. `name` is the check's shown name (its own, else its table's);
-- left empty, "Encounter check". Refused (42501) for anyone but the campaign's GM. A repeat of the request gives back
-- its record.
create function public.dismiss_check(campaign uuid, check_key text, name text) returns public.check_dismissals
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('check_dismissals');
  key_said text := btrim(coalesce(dismiss_check.check_key, ''));
  shown text := coalesce(nullif(btrim(coalesce(dismiss_check.name, '')), ''), 'Encounter check');
  under_way uuid;
  now_seconds bigint;
  found public.check_dismissals;
begin
  if made is not null then
    select * into found from public.check_dismissals d where d.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(dismiss_check.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if key_said = '' or length(key_said) > 300 then
    raise exception 'That isn''t a check on the card.';
  end if;
  select x.id into under_way from public.expeditions x
  where x.campaign_id = dismiss_check.campaign and x.ended_at is null and not x.undone
  order by x.created_at desc limit 1;
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = dismiss_check.campaign;
  insert into public.check_dismissals (campaign_id, expedition_id, check_key, name, clock_seconds)
  values (dismiss_check.campaign, under_way, key_said, left(shown, 200), coalesce(now_seconds, 0))
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.dismiss_check(uuid, text, text) from public, anon;
grant execute on function public.dismiss_check(uuid, text, text) to authenticated, service_role;

-- 4. Logged commands and Undo ---------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('encounter.meet', 'verbose', true),
  ('encounter.surprise', 'simple', false),
  ('encounter.distance', 'simple', false),
  ('encounter.initiative', 'simple', false),
  ('encounter.reaction', 'simple', true),
  ('check.dismiss', 'simple', true);

insert into public.undoable_makings (name) values
  ('encounter.meet'), ('encounter.surprise'), ('encounter.distance'), ('encounter.initiative'), ('encounter.reaction'),
  ('check.dismiss');
