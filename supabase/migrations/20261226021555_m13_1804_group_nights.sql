-- M13 of the Scene build (#1804; docs/specs/scene-build.md, SB26): a group's open night. Data and logic only: no screen.
--   * The GM starts it, marks it broken, or puts it away. None of the three moves the clock.
--   * public.end_night ends it as a part of the clock's own request, all of it or none: the clock to the night's end (or
--     nowhere, when it is there already), then everyone's rest, then what each character got. One Undo opens it again.
--   * READERS (hard rule 5): the GM alone, by every door. A player is refused by one answer, a night there or not. The
--     players' lines of its end are the clock's and the rests'; neither holds a result. What a character got is a line
--     for its player and the GM.
--   * WHICH NIGHT STANDS is one reading, private.standing_night: no write has to end an old one, so none can be forgotten.
--
-- What it adds:
--   1. public.group_nights, written by the functions below alone; after that only an Undo changes a row.
--   2. private.night_rewound, private.standing_night, and public.group_nights_now, the GM's read.
--   3. public.start_night, public.break_night and public.put_night_away.
--   4. public.end_night, which calls the built functions: public.advance_clock, private.apply_rest_flow, public.set_spells
--      and public.add_status. It copies none of them.
--   5. private.undo_check_night: no Undo of a night once a spell of the new day is cast.
-- What it replaces, each only to add to it (nothing is dropped, renamed or deleted; no stored row changes):
--   6. private.apply_rest_flow: during a night's end everyone it is given has rested, whatever they answered. Every other
--      caller's answer is as before.
--   7. private.log_audience: a line of what a character got in a night, and every Undo of it, is its player's and the GM's.
--   8. private.undo_as_gm: asks (5) first.
--   9. private.gm_scene_part_clock_moves: a night is a move of the clock too (play.ts, CLOCK_MOVES).

-- 1. The nights -----------------------------------------------------------------------------------------------------------

create table public.group_nights (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  expedition_id uuid not null references public.expeditions (id) on delete cascade,
  group_number integer not null check (group_number between 1 and 50),
  -- On the campaign clock. The end is worked out by the GM's device and fixed at the start; seven days at most.
  began_at bigint not null check (began_at >= 0),
  ends_at bigint not null,
  -- An encounter broke it. No link to the encounter is kept.
  broken boolean not null default false,
  -- How it was closed: its morning came, or the GM put it away and no night happened. Null: open.
  closed text check (closed in ('morning', 'putAway')),
  undone boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  constraint group_nights_length check (ends_at > began_at and ends_at - began_at <= 604800)
);
create index group_nights_group on public.group_nights (campaign_id, group_number, created_at);
create index group_nights_expedition on public.group_nights (expedition_id);
create index group_nights_created_by on public.group_nights (created_by);

alter table public.group_nights enable row level security;
revoke all on public.group_nights from anon, authenticated;
grant select, update on public.group_nights to authenticated;
grant select, insert, update, delete on public.group_nights to service_role;

create policy "group nights: the GM reads" on public.group_nights
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing).
create policy "group nights: an undo by the GM" on public.group_nights
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- 2. The night that stands ------------------------------------------------------------------------------------------------

-- Whether the clock is before a night's start, or was put back before it since. Such a night is gone for good: time that
-- comes round to its start again brings nobody's old night back. (An Undo of the change that put the clock back does.)
-- Security invoker, as the next: the clock's lines and the nights are the GM's to read, so it answers nobody else.
create function private.night_rewound(campaign uuid, began bigint, made timestamptz) returns boolean
language sql stable security invoker set search_path = '' as $$
  select private.clock_now(campaign) < began or exists (
    select 1 from public.campaign_clocks c
    join public.events e on e.target_id = c.id and e.target_table = 'campaign_clocks'
    where c.campaign_id = campaign and e.created_at >= made and (e.after ->> 'seconds')::bigint < began
      and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
  );
$$;
revoke execute on function private.night_rewound(uuid, bigint, timestamptz) from public, anon;
grant execute on function private.night_rewound(uuid, bigint, timestamptz) to authenticated, service_role;

-- A group's open night, or null: its newest one of the expedition under way that is neither undone, put away nor gone with
-- the clock, while its morning has not come and somebody who was in the group then has been in it since. The last keeps an
-- old night from a new group of the same number, as private.standing_plan does.
create function private.standing_night(campaign uuid, group_no integer) returns public.group_nights
language sql stable security invoker set search_path = '' as $$
  select n.* from (
    select g.* from public.group_nights g
    where g.campaign_id = campaign and g.group_number = group_no and not g.undone and g.closed is distinct from 'putAway'
      and g.expedition_id = private.expedition_under_way(campaign)
      and not private.night_rewound(campaign, g.began_at, g.created_at)
    order by g.created_at desc, g.id desc
    limit 1
  ) n
  where n.closed is null and exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = campaign and m.group_number = group_no and a.approval = 'approved' and a.status = 'active'
      and m.updated_at <= n.created_at
  );
$$;
revoke execute on function private.standing_night(uuid, integer) from public, anon;
grant execute on function private.standing_night(uuid, integer) to authenticated, service_role;

-- The GM's read: each group's open night. A player's answer is empty (the policy above).
create function public.group_nights_now(campaign uuid)
returns table (id uuid, group_number integer, began_at bigint, ends_at bigint, broken boolean)
language sql stable security invoker set search_path = '' as $$
  select n.id, n.group_number, n.began_at, n.ends_at, n.broken
  from public.party_groups g
  cross join lateral private.standing_night(campaign, g.number) n
  where g.campaign_id = campaign and n.id is not null
  order by n.group_number;
$$;
revoke execute on function public.group_nights_now(uuid) from public, anon;
grant execute on function public.group_nights_now(uuid) to authenticated, service_role;

-- One start, change or end of a campaign's nights at a time; what follows reads what the one before wrote.
create function private.lock_nights(campaign uuid) returns void
language sql security invoker set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('group-nights:' || campaign::text, 0));
$$;
revoke execute on function private.lock_nights(uuid) from public, anon;
grant execute on function private.lock_nights(uuid) to authenticated, service_role;

-- A row goes one way: open, broken, closed. Only an Undo turns it back, and never into a second night beside a later one.
create function private.group_night_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  free text[] := array['broken', 'closed', 'undone', 'updated_at'];
begin
  if to_jsonb(new) - free is distinct from to_jsonb(old) - free then
    raise exception 'That can''t be changed.';
  end if;
  if nullif(current_setting('grimoire.reverting', true), '') is null then
    if old.undone or new.undone or old.closed is not null or (old.broken and not new.broken) then
      raise exception 'That can''t be changed.';
    end if;
  else
    -- An encounter taken back from a night that is over changes nothing of what the night did.
    if new.broken <> old.broken and old.closed is not null then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
    if (new.closed is null and not new.undone) and (old.closed is not null or old.undone) then
      perform private.lock_nights(new.campaign_id);
      if coalesce((private.standing_night(new.campaign_id, new.group_number)).id, new.id) <> new.id or exists (
        select 1 from public.group_nights n
        where n.expedition_id = new.expedition_id and n.group_number = new.group_number and not n.undone
          and n.closed is distinct from 'putAway' and n.created_at > new.created_at and not private.night_rewound(n.campaign_id, n.began_at, n.created_at)
      ) then
        raise exception 'That''s changed since. Undo the later change first.';
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.group_night_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.group_plans_by_functions): a direct write through the API is refused unless it
-- is an undo putting things back; the functions below write as the database.
create function private.group_nights_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- The guard skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger group_night_rules before update on public.group_nights for each row
  when (not private.gone_account_cleared('public.group_nights', to_jsonb(old), to_jsonb(new))) execute function private.group_night_rules();
create trigger group_nights_by_functions before insert or update on public.group_nights
  for each row execute function private.group_nights_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.group_nights
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.group_nights
  for each row execute function private.log_change();
-- The campaign's tick (perf_723), so the GM's other device reads the night again. It says nothing of what changed.
create constraint trigger tick_campaign after insert or update or delete on public.group_nights
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('group_nights');
-- A night started, and a bad night's condition, are marked undone; a light the night burnt out comes back.
insert into public.undoable_makings (name) values ('night.start'), ('night.end');
insert into public.undoable_deletions (name) values ('night.end');
-- night.rested and night.slept are lines inside night.end's request: everyone's rest, and what one character got.
insert into public.logged_commands (name, level, gm_only) values
  ('night.start', 'simple', true), ('night.break', 'simple', true), ('night.putAway', 'simple', true),
  ('night.end', 'simple', true), ('night.rested', 'simple', true), ('night.slept', 'simple', true);

-- 3. Start it, mark it broken, put it away ----------------------------------------------------------------------------------

-- Everyone in play in a group, as public.answer_group_rest reads it: the characters and hirelings, approved and active.
create function private.night_members(campaign uuid, group_no integer) returns uuid[]
language sql stable security invoker set search_path = '' as $$
  select coalesce(array_agg(a.id order by a.id), '{}') from public.actors a
  where a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
    and coalesce((select m.group_number from public.party_group_members m where m.actor_id = a.id), 1) = group_no;
$$;
revoke execute on function private.night_members(uuid, integer) from public, anon;
grant execute on function private.night_members(uuid, integer) to authenticated, service_role;

-- night.start: the group lies down now and gets up at `ends_at`. A repeat of the request gives back its row.
create function public.start_night(campaign uuid, party_group integer, ends_at bigint) returns public.group_nights
language plpgsql security definer set search_path = '' as $$
declare
  found public.group_nights;
  trip uuid;
  now_at bigint;
begin
  if (select auth.uid()) is null or not private.is_gm(start_night.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_nights(start_night.campaign);
  select * into found from public.group_nights n
  where n.id = private.made_by_request('group_nights') and n.campaign_id = start_night.campaign;
  if found.id is not null then
    return found;
  end if;
  trip := private.expedition_under_way(start_night.campaign);
  if trip is null then
    raise exception 'Start an expedition first.';
  end if;
  if cardinality(private.night_members(start_night.campaign, start_night.party_group)) = 0 then
    raise exception 'That group isn''t there any more.';
  end if;
  -- Two ways to end one night would heal twice: an open camp's own sleep step gives the morning.
  if exists (
    select 1 from public.camps c
    where c.expedition_id = trip and c.group_number = start_night.party_group and c.applied_at is null and not c.undone
  ) then
    raise exception 'The party has made camp. The camp''s own night gives the morning.';
  end if;
  if (private.standing_night(start_night.campaign, start_night.party_group)).id is not null then
    raise exception 'The party rests until morning already.';
  end if;
  now_at := private.clock_now(start_night.campaign);
  if start_night.ends_at is null or start_night.ends_at <= now_at or start_night.ends_at - now_at > 604800 then
    raise exception 'A night ends after it begins, within seven days.';
  end if;
  insert into public.group_nights (campaign_id, expedition_id, group_number, began_at, ends_at)
  values (start_night.campaign, trip, start_night.party_group, now_at, start_night.ends_at)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.start_night(uuid, integer, bigint) from public, anon;
grant execute on function public.start_night(uuid, integer, bigint) to authenticated, service_role;

-- What the functions below write on the night `night`: only on the one that stands. The GM's.
create function private.change_night(campaign uuid, night uuid, breaks boolean, closes text) returns public.group_nights
language plpgsql security definer set search_path = '' as $$
declare
  found public.group_nights;
begin
  if (select auth.uid()) is null or not private.is_gm(change_night.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_nights(change_night.campaign);
  select * into found from public.group_nights n where n.id = change_night.night and n.campaign_id = change_night.campaign;
  if private.repeated_request('group_nights', found.id) then
    return found;
  end if;
  if found.id is null or found.id is distinct from (private.standing_night(found.campaign_id, found.group_number)).id then
    raise exception 'That night is over.';
  end if;
  update public.group_nights n set broken = n.broken or change_night.breaks, closed = change_night.closes
  where n.id = found.id returning * into found;
  return found;
end;
$$;
revoke execute on function private.change_night(uuid, uuid, boolean, text) from public, anon;
grant execute on function private.change_night(uuid, uuid, boolean, text) to authenticated, service_role;

-- night.break: an encounter broke it. Broken already: nothing changes.
create function public.break_night(campaign uuid, night uuid) returns public.group_nights
language sql security invoker set search_path = '' as $$
  select private.change_night(break_night.campaign, break_night.night, true, null);
$$;
revoke execute on function public.break_night(uuid, uuid) from public, anon;
grant execute on function public.break_night(uuid, uuid) to authenticated, service_role;

-- night.putAway: no night happened.
create function public.put_night_away(campaign uuid, night uuid) returns public.group_nights
language sql security invoker set search_path = '' as $$
  select private.change_night(put_night_away.campaign, put_night_away.night, false, 'putAway');
$$;
revoke execute on function public.put_night_away(uuid, uuid) from public, anon;
grant execute on function public.put_night_away(uuid, uuid) to authenticated, service_role;

-- 4. The morning ------------------------------------------------------------------------------------------------------------

-- Everyone in the flow has rested during a night's end (grimoire.night_rest, set by public.end_night alone), whatever they
-- answered: an answer written first and then applied would be two changes to the same columns in one request, which no
-- Undo can put back (private.start_travel_days). Its lines are then night.rested.
-- builds on: private.apply_rest_flow from 20261206030000_pp_bonus_hit_points.sql
create or replace function private.apply_rest_flow(campaign uuid, from_at bigint, rest jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  row_now public.character_rests;
  pushers uuid[] := '{}';
  wanted uuid[];
  cond jsonb := rest -> 'condition';
  due jsonb := rest -> 'nextDue';
  due_next jsonb;
  night boolean := coalesce(current_setting('grimoire.night_rest', true), '') = 'on';
begin
  if from_at is null or rest is null or jsonb_typeof(rest -> 'actors') <> 'array' then
    return;
  end if;
  select coalesce(array_agg(value::uuid), '{}') into wanted from jsonb_array_elements_text(rest -> 'actors');
  if cardinality(wanted) = 0 then
    return;
  end if;
  if jsonb_typeof(due) = 'object'
    and jsonb_typeof(due -> 'at') = 'number' and (due ->> 'at') ~ '^[0-9]{1,15}$'
    and jsonb_typeof(due -> 'number') = 'number' and (due ->> 'number') ~ '^[0-9]{1,9}$'
    and jsonb_typeof(due -> 'unit') = 'string' and char_length(trim(due ->> 'unit')) between 1 and 40 then
    due_next := jsonb_build_object('at', (due ->> 'at')::bigint, 'unit', trim(due ->> 'unit'), 'number', (due ->> 'number')::integer);
  end if;
  perform set_config('grimoire.event_type', case when night then 'night.rested' else 'rest.applied' end, true);
  for row_now in
    select * from public.character_rests r where r.campaign_id = campaign and r.actor_id = any (wanted) order by r.actor_id for update
  loop
    if row_now.chosen_at is not null or night then
      update public.character_rests r
      set rested_at = from_at, chosen_at = null, pushing_at = null, pushed_on_at = null, period_from = from_at, called_at = null, called_by = null,
          next_due = due_next
      where r.id = row_now.id;
      update public.character_statuses s set ended_at = from_at, end_reason = 'rested'
      where s.actor_id = row_now.actor_id and (s.source = 'rest' or s.until_rest) and s.ended_at is null and not s.undone;
      -- The new step (pp-32): until-rest bonus hit points end with the rest, quietly (no toast; the rest's own line).
      update public.actors a
      set bonus_hp = null, bonus_hp_source = null, bonus_hp_until_rest = false, bonus_hp_ends_at = null
      where a.id = row_now.actor_id and a.bonus_hp_until_rest;
    else
      update public.character_rests r
      set pushed_on_at = coalesce(r.pushed_on_at, from_at), pushing_at = null, period_from = from_at, called_at = null, called_by = null,
          next_due = due_next
      where r.id = row_now.id;
      pushers := pushers || row_now.actor_id;
    end if;
  end loop;
  if cardinality(pushers) > 0 and jsonb_typeof(cond) = 'object' and coalesce(trim(cond ->> 'name'), '') <> '' then
    perform public.add_status(
      campaign, pushers, cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
      coalesce((cond ->> 'stacks')::boolean, false),
      case when jsonb_typeof(cond -> 'levels') = 'array' then cond -> 'levels' end,
      null, null, false, cond ->> 'note', 'rest'
    );
  end if;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
revoke execute on function private.apply_rest_flow(uuid, bigint, jsonb) from public, anon;
grant execute on function private.apply_rest_flow(uuid, bigint, jsonb) to authenticated, service_role;

-- Whether a list of spells is one the app writes: each {spell, level} with at most `reversed`, 200 at most.
create function private.night_spells_ok(spells jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(spells) is distinct from 'array' or jsonb_array_length(spells) > 200 then false else not exists (
    select 1 from jsonb_array_elements(spells) s
    where case when jsonb_typeof(s) <> 'object' then true else
      s - array['spell', 'level', 'reversed'] <> '{}'::jsonb
      or jsonb_typeof(s -> 'spell') is distinct from 'string' or char_length(s ->> 'spell') not between 1 and 200
      or jsonb_typeof(s -> 'level') is distinct from 'number' or (s ->> 'level') !~ '^[0-9]{1,2}$'
      or (s ? 'reversed' and s -> 'reversed' <> 'true'::jsonb) end
  ) end;
$$;
revoke execute on function private.night_spells_ok(jsonb) from public, anon;
grant execute on function private.night_spells_ok(jsonb) to authenticated, service_role;

-- Whether one character's part of a night is one public.end_night reads whole: every key known and used, every value of
-- its kind. Healing is a good night's alone (SB26, 3); spells, uses and conditions may come with either, as the setting has it.
create function private.night_result_ok(part jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(part) is distinct from 'object' then false else
    part - array['actor', 'well', 'spells', 'uses', 'heal', 'conditions'] = '{}'::jsonb
    and coalesce(part ->> 'actor', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and jsonb_typeof(part -> 'well') is not distinct from 'boolean'
    and (not part ? 'spells' or case when jsonb_typeof(part -> 'spells') <> 'object' then false else
      (part -> 'spells') - array['ready', 'chosen'] = '{}'::jsonb
      and private.night_spells_ok(part #> '{spells,ready}')
      and (not (part -> 'spells') ? 'chosen' or private.night_spells_ok(part #> '{spells,chosen}')) end)
    and (not part ? 'uses' or case when jsonb_typeof(part -> 'uses') <> 'array' then false else
      jsonb_array_length(part -> 'uses') between 1 and 200 and not exists (
        select 1 from jsonb_array_elements(part -> 'uses') u where jsonb_typeof(u) <> 'string' or char_length(u #>> '{}') not between 1 and 200
      ) end)
    and (not part ? 'heal' or (
      part -> 'well' = 'true'::jsonb and jsonb_typeof(part -> 'heal') = 'number' and (part ->> 'heal') ~ '^[1-9][0-9]{0,3}$'
    ))
    and (not part ? 'conditions' or case when jsonb_typeof(part -> 'conditions') <> 'array' then false else
      jsonb_array_length(part -> 'conditions') between 1 and 5 and not exists (
        select 1 from jsonb_array_elements(part -> 'conditions') c
        where case when jsonb_typeof(c) <> 'object' then true else
          c - array['name', 'conditionId', 'icon', 'stacks', 'levels', 'note'] <> '{}'::jsonb
          or jsonb_typeof(c -> 'name') is distinct from 'string'
          or coalesce(jsonb_typeof(c -> 'conditionId'), 'null') not in ('string', 'null') or char_length(c ->> 'conditionId') > 200
          or coalesce(jsonb_typeof(c -> 'icon'), 'null') not in ('string', 'null') or char_length(c ->> 'icon') > 40
          or coalesce(jsonb_typeof(c -> 'stacks'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(c -> 'levels'), 'null') not in ('array', 'null')
          or coalesce(jsonb_typeof(c -> 'note'), 'null') not in ('string', 'null') or char_length(c ->> 'note') > 2000 end
      ) end)
  end;
$$;
revoke execute on function private.night_result_ok(jsonb) from public, anon;
grant execute on function private.night_result_ok(jsonb) to authenticated, service_role;

-- night.end: the morning. In this order (SB26, "What the end of a night does"):
--   1. the clock goes to the night's end, through public.advance_clock: lights burn and timed statuses end on the way.
--      When it is there already (another group's morning, or a group awake that played on) it moves nothing. `days`: the
--      travel days that begin, as public.advance_clock takes them; started in both cases, and one begun already is left.
--   2. everyone in the group, read here and not from the device, has rested at that time: "until rest" statuses and the
--      push-on condition end, and the countdown to the next rest starts there. `next_due`: when it falls due, for the log.
--   3. `results`: a list with one part for each character the night gave something:
--        actor       its id, one of the group's
--        well        whether it slept well
--        spells      {ready, chosen?}: the spells ready, with no casts; and those still chosen (left out: none)
--        uses        the names of the abilities whose uses come back
--        heal        hit points back, a whole number; never past the most, never lower than they were
--        conditions  what it now has, each {name, conditionId?, icon?, stacks?, levels?, note?}: put on after the rest, so
--                    this rest does not end it, and not as a rest's own, so the next rest does not take it for a push-on
--   4. the night is closed, last, so its Undo opens it first: before the clock is back, a later night still counts.
-- `seen_version`: the clock's, always. A repeat of the request changes nothing and answers the clock. Security invoker, as
-- public.take_turn: each built function checks what it checks today.
create function public.end_night(campaign uuid, night uuid, seen_version integer, results jsonb, next_due jsonb default null, days jsonb default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  found public.group_nights;
  members uuid[];
  part jsonb;
  cond jsonb;
  who uuid;
  seen uuid[] := '{}';
  put_on uuid[];
  one uuid;
  uses text[];
begin
  if (select auth.uid()) is null or not private.is_gm(end_night.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_nights(end_night.campaign);
  select * into clock from public.campaign_clocks c where c.campaign_id = end_night.campaign for update;
  -- Asked of the night, which every end closes: the clock may not have moved.
  if private.repeated_request('group_nights', end_night.night) then
    return clock;
  end if;
  if end_night.seen_version is distinct from clock.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  select * into found from public.group_nights n where n.id = end_night.night and n.campaign_id = end_night.campaign;
  if found.id is null or found.id is distinct from (private.standing_night(found.campaign_id, found.group_number)).id then
    raise exception 'That night is over.';
  end if;
  members := private.night_members(end_night.campaign, found.group_number);
  if jsonb_typeof(end_night.results) is distinct from 'array'
    or coalesce(jsonb_typeof(end_night.days), 'array') <> 'array'
    or (end_night.next_due is not null and (
      jsonb_typeof(end_night.next_due) <> 'object' or end_night.next_due - array['at', 'unit', 'number'] <> '{}'::jsonb
      or coalesce(end_night.next_due ->> 'at', '') !~ '^[0-9]{1,15}$' or coalesce(end_night.next_due ->> 'number', '') !~ '^[0-9]{1,9}$'
      or char_length(trim(coalesce(end_night.next_due ->> 'unit', ''))) not between 1 and 40
    )) then
    raise exception 'That night can''t be read.';
  end if;
  for part in select e from jsonb_array_elements(end_night.results) e loop
    if not private.night_result_ok(part) then
      raise exception 'That night can''t be read.';
    end if;
    who := (part ->> 'actor')::uuid;
    if who = any (seen) or not who = any (members) then
      raise exception 'Somebody in that night isn''t in the group. Look at the Scene and try again.';
    end if;
    seen := seen || who;
  end loop;

  if found.ends_at > clock.seconds then
    clock := public.advance_clock(end_night.campaign, found.ends_at - clock.seconds, end_night.seen_version, null, end_night.days);
  else
    perform private.start_travel_days(end_night.campaign, end_night.days);
  end if;

  perform set_config('grimoire.night_rest', 'on', true);
  perform private.apply_rest_flow(end_night.campaign, clock.seconds, jsonb_build_object('actors', to_jsonb(members), 'nextDue', end_night.next_due));
  perform set_config('grimoire.night_rest', '', true);

  perform set_config('grimoire.event_type', 'night.slept', true);
  for part in select e from jsonb_array_elements(end_night.results) e order by e ->> 'actor' loop
    who := (part ->> 'actor')::uuid;
    if part ? 'spells' then
      -- No play row yet: made empty on a line of its own (a request of the database's own, no command's name), so the
      -- night's lines are changes only and its Undo puts them back (as public.cast_spell does). That line, too, is its
      -- player's and the GM's (private.log_audience reads grimoire.night_rest).
      if not exists (select 1 from public.character_play p where p.actor_id = who) then
        perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
        perform set_config('grimoire.event_type', 'character_play.insert', true);
        perform set_config('grimoire.night_rest', 'on', true);
        insert into public.character_play (actor_id, campaign_id) values (who, end_night.campaign) on conflict (actor_id) do nothing;
        perform set_config('grimoire.night_rest', '', true);
        perform set_config('grimoire.event_type', 'night.slept', true);
        perform set_config('grimoire.request_id', '', true);
      end if;
      perform public.set_spells(who, part #> '{spells,ready}', part #> '{spells,chosen}', '{}'::jsonb);
    end if;
    if part ? 'uses' then
      select array_agg(u.value) into uses from jsonb_array_elements_text(part -> 'uses') u;
      update public.character_play p set uses_spent = p.uses_spent - uses where p.actor_id = who and p.uses_spent ?| uses;
    end if;
    if part ? 'heal' then
      -- The one rule of healing (splitHpChange, src/modules/characters/hp.ts): with no most, the whole amount.
      update public.actors a set hp_current = least(a.hp_current + (part ->> 'heal')::integer, coalesce(a.hp_max, a.hp_current + (part ->> 'heal')::integer))
      where a.id = who and a.hp_current is not null and (a.hp_max is null or a.hp_current < a.hp_max);
    end if;
    put_on := '{}';
    for cond in select c from jsonb_array_elements(coalesce(part -> 'conditions', '[]'::jsonb)) c loop
      select s.id into one from public.add_status(
        end_night.campaign, array[who], cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
        coalesce((cond ->> 'stacks')::boolean, false),
        case when jsonb_typeof(cond -> 'levels') = 'array' then cond -> 'levels' end,
        null, null, false, cond ->> 'note', case when nullif(trim(coalesce(cond ->> 'conditionId', '')), '') is null then 'typed' else 'condition' end
      ) s;
      -- One status put on twice in one night would be two changes of it, which no Undo can put back.
      if one = any (put_on) then
        raise exception 'That night can''t be read.';
      end if;
      put_on := put_on || one;
    end loop;
  end loop;
  perform set_config('grimoire.event_type', '', true);

  perform private.change_night(end_night.campaign, found.id, false, 'morning');
  return clock;
end;
$$;
revoke execute on function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) to authenticated, service_role;

-- 5. Who reads what a character got -------------------------------------------------------------------------------------------

-- Whether an event is what a character got in a night, or an Undo of it, however many Undos deep.
create function private.is_night_result(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive back as (
    select e.type, e.reverts_event_id from public.events e where e.id = event
    union all
    select e.type, e.reverts_event_id from back b join public.events e on e.id = b.reverts_event_id
  )
  select exists (select 1 from back where type = 'night.slept');
$$;
revoke execute on function private.is_night_result(uuid) from public, anon, authenticated;

-- As before, and: what a character got in a night (its spells, uses, hit points and conditions) would be everyone's line,
-- as any change of a character's is, and would tell a co-player who slept badly. It is its player's and the GM's, and so is
-- the Undo's. Narrower only: a line that is the GM's or its owner's already stays so.
-- builds on: private.log_audience from 20261029160000_m5_intents.sql
create or replace function private.log_audience(table_name text, old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regprocedure(format('private.%I(jsonb, jsonb)', 'log_audience_' || table_name)) is null then
    who_sees := 'gm';
    owner := null;
    return;
  end if;
  execute format('select a.who_sees, a.owner from private.%I($1, $2) a', 'log_audience_' || table_name)
    into who_sees, owner using old_row, new_row;
  if who_sees = 'all' and table_name in ('character_play', 'actors', 'character_statuses') and (
    current_setting('grimoire.event_type', true) = 'night.slept'
    -- The empty row a night makes for one who had none (public.end_night).
    or (table_name = 'character_play' and current_setting('grimoire.night_rest', true) = 'on')
    or private.is_night_result(nullif(current_setting('grimoire.reverting', true), '')::uuid)
  ) then
    select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
    where a.id = coalesce(coalesce(new_row, old_row) ->> 'actor_id', coalesce(new_row, old_row) ->> 'id')::uuid;
    who_sees := case when owner is null then 'gm' else 'owner' end;
  end if;
end;
$$;
revoke execute on function private.log_audience(text, jsonb, jsonb) from public, anon, authenticated;

-- 6. Undo -----------------------------------------------------------------------------------------------------------------

-- The Undo of a night is refused, with the reason, once a spell of the new day is cast. The built check can't see every
-- cast: where nothing was cast before the night, the night's line holds no count of casts to compare.
create function private.undo_check_night(event_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.events picked
    join public.events e on e.campaign_id = picked.campaign_id and e.request_id = picked.request_id
      and e.actor_user_id is not distinct from picked.actor_user_id
    join public.character_play p on p.actor_id = e.target_id
    cross join lateral jsonb_object_keys(p.spells_cast) k(key)
    where picked.id = undo_check_night.event_id and e.type = 'night.slept' and e.target_table = 'character_play'
      and e.after ?| array['prepared', 'chosen', 'spells_cast', 'rested_once']
      and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
      -- A cantrip that is always ready is no spell of the new day, unless the night cleared its casts.
      and (e.after ? 'spells_cast' or exists (
        select 1 from jsonb_array_elements(p.prepared) r
        where case when coalesce(r -> 'reversed' = 'true'::jsonb, false) then '~' else '' end || (r ->> 'level') || ':' || (r ->> 'spell') = k.key
      ))
  ) then
    raise exception 'A spell of the new day is cast already, so the night can''t be undone.';
  end if;
end;
$$;
revoke execute on function private.undo_check_night(uuid) from public, anon, authenticated;

-- As before, and: a night whose spells are cast since stays (above).
-- builds on: private.undo_as_gm from 20261114090000_dec_6b_purse_commands.sql
create or replace function private.undo_as_gm(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
begin
  if not exists (select 1 from public.events e where e.id = event_id and private.is_gm(e.campaign_id)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into picked from public.events e where e.id = event_id;
  if picked.target_table = 'purses' or exists (
    select 1 from public.events e
    where e.campaign_id = picked.campaign_id and picked.request_id is not null and e.request_id = picked.request_id
      and e.actor_user_id is not distinct from picked.actor_user_id and e.target_table = 'purses'
  ) then
    perform private.undo_coin_checked(event_id, private.coin_action_lines(picked, true));
    return;
  end if;
  perform private.undo_check_night(event_id);
  perform private.undo_body(event_id);
end;
$$;

-- 7. The clock's moves ------------------------------------------------------------------------------------------------------

-- As before, with night.end among the clock's moves (play.ts, CLOCK_MOVES).
-- builds on: private.gm_scene_part_clock_moves from 20261212120000_st3a_1200_scene_for_gm.sql
create or replace function private.gm_scene_part_clock_moves(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'expedition', exists (select 1 from public.expeditions e where e.campaign_id = campaign and not e.undone),
    'move', exists (
      select 1 from public.events v
      where v.campaign_id = campaign
        and v.type in ('time.advance', 'time.advanceBy', 'time.partOfDay', 'time.downtime', 'time.set', 'place.moveOn', 'night.end')
        and not exists (select 1 from public.events r where r.reverts_event_id = v.id)
    )
  );
$$;
