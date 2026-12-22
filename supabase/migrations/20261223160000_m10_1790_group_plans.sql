-- M10 of the Scene build (#1790; docs/specs/scene-build.md, SB20 and SB22): one plan for each group on a dungeon map,
-- and the one call that carries a whole turn out. Data and logic only: no screen.
--   * A plan is the squares in order from the group's marker, and the way it takes at their end (a stair), or one of the
--     two. The marker does not move and no time passes when the GM draws it.
--   * READERS (hard rule 5): the GM alone, by every door. A player is refused by one answer, a plan there or not.
--   * Next turn carries out every group's plan on one clock, all of it or none: the marker along its squares, the dark
--     cleared, the place, the way at its end, the clock with its lights, rests and timers, and what is left of the plan.
--   * A PLAN IS NEVER ENDED BY A WRITE. It holds the marker's move and the group's visit it was drawn from, and it
--     stands only while both are still the group's own (private.standing_plan). So Put anywhere, Relocate party, any
--     arrival, a grid replaced or undone, the end of the expedition and joining another group all take the plan away,
--     and no function that does one of them, now or later, can forget to. One Undo of such a change gives the plan back
--     by the same reading; so does the Undo of a turn.
--
-- What it adds:
--   1. public.group_plans, written by the functions below alone; after that only an Undo changes a row (`undone`).
--   2. private.standing_plan (the one reading of "this group's plan"), and public.group_plans_now, the GM's read.
--   3. public.set_group_plan (plan.set) and public.clear_group_plan (plan.clear). Each writes an event the GM alone
--      reads; the app's log shows no line of it and offers no Undo.
--   4. public.take_turn: the turn, carried out by the built functions: public.step_party, public.set_group_place_at,
--      public.back_at_place and public.advance_clock. It copies none of them.
-- What it changes (nothing is dropped, renamed or deleted):
--   5. The default of public.grid_moves.created_at: the moment the row is written, not the moment the request began. A
--      group that walks to a stair and takes it makes two moves in one request, and its marker is the newest.
--
-- For #1791 (M11: rooms entered, doors in sight): replace public.take_turn, add the two keys to the lists of keys it
-- takes, and write their rows in the loop, with the id of the move they came with (public.step_party answers its row; it is
-- not kept today). Until then a part with a key it does not know is refused, so nothing sent is left out in silence.

-- 1. The plans ------------------------------------------------------------------------------------------------------------

create table public.group_plans (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  group_number integer not null check (group_number between 1 and 50),
  grid_id uuid not null references public.level_grids (id) on delete cascade,
  -- What it was drawn from: the group's marker (its newest move then) and the group's visit then.
  from_move_id uuid not null references public.grid_moves (id) on delete cascade,
  visit_id uuid not null references public.group_places (id) on delete cascade,
  -- The squares to move into, in order, the marker's own left out; empty: only the way is left, or (with no way) the GM
  -- cleared the plan.
  path jsonb not null check (jsonb_typeof(path) = 'array' and jsonb_array_length(path) <= 500),
  -- The way taken at the end: the route's id in the level's pack.
  way text check (length(way) between 1 and 200),
  undone boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create index group_plans_group on public.group_plans (campaign_id, group_number, created_at);
create index group_plans_grid on public.group_plans (grid_id);
create index group_plans_from_move on public.group_plans (from_move_id);
create index group_plans_visit on public.group_plans (visit_id);
create index group_plans_created_by on public.group_plans (created_by);

alter table public.group_plans enable row level security;
revoke all on public.group_plans from anon, authenticated;
grant select, update on public.group_plans to authenticated;
grant select, insert, update, delete on public.group_plans to service_role;

create policy "group plans: the GM reads" on public.group_plans
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing).
create policy "group plans: an undo by the GM" on public.group_plans
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- A row is never changed: only an Undo marks it undone (a turn's, for what the turn left of a plan).
create function private.group_plan_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if to_jsonb(new) - 'undone' - 'updated_at' is distinct from to_jsonb(old) - 'undone' - 'updated_at'
    or (new.undone <> old.undone and nullif(current_setting('grimoire.reverting', true), '') is null) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.group_plan_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.exploration_choices_by_functions): a direct write through the API is refused
-- unless it is an undo putting things back; the functions below write as the database.
create function private.group_plans_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- The guard skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger group_plan_rules before update on public.group_plans for each row
  when (not private.gone_account_cleared('public.group_plans', to_jsonb(old), to_jsonb(new))) execute function private.group_plan_rules();
create trigger group_plans_by_functions before insert or update on public.group_plans
  for each row execute function private.group_plans_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.group_plans
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines hold squares, so they are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.group_plans
  for each row execute function private.log_change();
-- The campaign's tick (perf_723), so the GM's other device reads the plan again. It says nothing of what changed.
create constraint trigger tick_campaign after insert or update or delete on public.group_plans
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- What a turn left of a plan goes back with the turn. The two commands are not among public.undoable_makings.
insert into public.undoable_tables (name) values ('group_plans');
insert into public.logged_commands (name, level, gm_only) values ('plan.set', 'verbose', true), ('plan.clear', 'verbose', true);

-- 2. The plan that stands -------------------------------------------------------------------------------------------------

-- A group's marker: its newest live move, as the app reads it (`markersOf`, src/modules/expedition/bigMap.ts). Security
-- invoker, as the next: the moves and the plans are the GM's alone to read, so it answers nobody else.
create function private.group_marker(campaign uuid, group_no integer) returns public.grid_moves
language sql stable security invoker set search_path = '' as $$
  select m.* from public.grid_moves m
  where m.campaign_id = campaign and m.group_number = group_no and not m.undone
  order by m.created_at desc, m.id desc
  limit 1;
$$;
revoke execute on function private.group_marker(uuid, integer) from public, anon;
grant execute on function private.group_marker(uuid, integer) to authenticated, service_role;

-- A group's plan, or null: the newest row drawn from the marker and the visit the group has now, on a grid that is still
-- the level's, while somebody who was in the group then has been in it since. The last keeps an old plan from a new group
-- of the same number: a group that joins another leaves its number, its marker and its visit behind for the next split.
create function private.standing_plan(campaign uuid, group_no integer) returns public.group_plans
language sql stable security invoker set search_path = '' as $$
  select p.* from (
    select g.* from public.group_plans g
    where g.campaign_id = campaign and g.group_number = group_no and not g.undone
      and g.from_move_id = (private.group_marker(campaign, group_no)).id
      and g.visit_id = (private.current_group_place(campaign, group_no)).id
    order by g.created_at desc, g.id desc
    limit 1
  ) p
  where (jsonb_array_length(p.path) > 0 or p.way is not null)
    and exists (select 1 from public.level_grids l where l.id = p.grid_id and not l.replaced and not l.undone)
    and exists (
      select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
      where m.campaign_id = campaign and m.group_number = group_no and a.approval = 'approved' and a.status = 'active'
        and m.updated_at <= p.created_at
    );
$$;
revoke execute on function private.standing_plan(uuid, integer) from public, anon;
grant execute on function private.standing_plan(uuid, integer) to authenticated, service_role;

-- The GM's read: each group's plan that stands. A player's answer is empty (the policy above).
create function public.group_plans_now(campaign uuid)
returns table (group_number integer, grid_id uuid, path jsonb, way text)
language sql stable security invoker set search_path = '' as $$
  select p.group_number, p.grid_id, p.path, p.way
  from public.party_groups g
  cross join lateral private.standing_plan(campaign, g.number) p
  where g.campaign_id = campaign and p.id is not null
  order by p.group_number;
$$;
revoke execute on function public.group_plans_now(uuid) from public, anon;
grant execute on function public.group_plans_now(uuid) to authenticated, service_role;

-- 3. Draw it, clear it ----------------------------------------------------------------------------------------------------

-- The plan row the functions below write, drawn from where the group is now. The GM's.
create function private.add_group_plan(campaign uuid, group_no integer, grid uuid, path jsonb, way text) returns public.group_plans
language plpgsql security definer set search_path = '' as $$
declare
  found public.group_plans;
begin
  if (select auth.uid()) is null or not private.is_gm(add_group_plan.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  insert into public.group_plans (campaign_id, group_number, grid_id, from_move_id, visit_id, path, way)
  values (
    add_group_plan.campaign, add_group_plan.group_no, add_group_plan.grid,
    (private.group_marker(add_group_plan.campaign, add_group_plan.group_no)).id,
    (private.current_group_place(add_group_plan.campaign, add_group_plan.group_no)).id,
    add_group_plan.path, add_group_plan.way
  )
  returning * into found;
  return found;
end;
$$;
revoke execute on function private.add_group_plan(uuid, integer, uuid, jsonb, text) from public, anon;
grant execute on function private.add_group_plan(uuid, integer, uuid, jsonb, text) to authenticated, service_role;

-- plan.set: the GM draws a group's plan; the one before gives way to it. `path`: the squares from the marker, the
-- marker's own left out, each next to the one before and on the map; `way`: the route it takes at their end, by its id in
-- the level's pack. A repeat of the request gives back its row.
create function public.set_group_plan(campaign uuid, party_group integer, grid uuid, path jsonb, way text default null)
returns public.group_plans
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
  found public.group_plans;
  level public.level_grids;
  marker public.grid_moves;
  squares jsonb := coalesce(set_group_plan.path, '[]'::jsonb);
  way_said text := nullif(private.stock_trim(coalesce(set_group_plan.way, '')), '');
begin
  if (select auth.uid()) is null or not private.is_gm(set_group_plan.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- One plan or turn of a campaign at a time; what follows reads what the one before wrote.
  perform pg_advisory_xact_lock(hashtextextended('group-plans:' || set_group_plan.campaign::text, 0));
  made := private.made_by_request('group_plans');
  if made is not null then
    select * into found from public.group_plans p where p.id = made and p.campaign_id = set_group_plan.campaign;
    return found;
  end if;
  select * into level from public.level_grids g
  where g.id = set_group_plan.grid and g.campaign_id = set_group_plan.campaign and not g.replaced and not g.undone;
  if level.id is null then
    raise exception 'That map isn''t in this campaign.';
  end if;
  if not exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = set_group_plan.campaign and m.group_number = set_group_plan.party_group and a.approval = 'approved' and a.status = 'active'
  ) then
    raise exception 'That group isn''t there any more.';
  end if;
  if (private.current_group_place(set_group_plan.campaign, set_group_plan.party_group)).id is null then
    raise exception 'Start an expedition first.';
  end if;
  marker := private.group_marker(set_group_plan.campaign, set_group_plan.party_group);
  if marker.grid_id is distinct from level.id then
    raise exception 'That group isn''t on this map.';
  end if;
  if squares = '[]'::jsonb then
    if way_said is null then
      raise exception 'That path isn''t on this map.';
    end if;
  elsif not private.grid_path_ok(squares, level.width, level.height) then
    raise exception 'That path isn''t on this map.';
  elsif greatest(abs((squares -> 0 ->> 0)::integer - marker.at_col), abs((squares -> 0 ->> 1)::integer - marker.at_row)) <> 1 then
    raise exception 'That path doesn''t start at the group.';
  end if;
  if way_said is not null and (length(way_said) > 200 or not exists (
    select 1 from public.places p
    join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
    where p.id = level.place_id and private.route_whole(p.pack_id, way_said) is not null
  )) then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  return private.add_group_plan(set_group_plan.campaign, set_group_plan.party_group, level.id, squares, way_said);
end;
$$;
revoke execute on function public.set_group_plan(uuid, integer, uuid, jsonb, text) from public, anon;
grant execute on function public.set_group_plan(uuid, integer, uuid, jsonb, text) to authenticated, service_role;

-- plan.clear: the GM takes a group's plan away, by a newer row with no squares and no way (hard rule 4). With no plan
-- there it writes nothing and answers null.
create function public.clear_group_plan(campaign uuid, party_group integer) returns public.group_plans
language plpgsql security definer set search_path = '' as $$
declare
  found public.group_plans;
begin
  if (select auth.uid()) is null or not private.is_gm(clear_group_plan.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('group-plans:' || clear_group_plan.campaign::text, 0));
  select * into found from public.group_plans p
  where p.id = private.made_by_request('group_plans') and p.campaign_id = clear_group_plan.campaign;
  if found.id is not null then
    return found;
  end if;
  found := private.standing_plan(clear_group_plan.campaign, clear_group_plan.party_group);
  if found.id is null then
    return null;
  end if;
  return private.add_group_plan(clear_group_plan.campaign, clear_group_plan.party_group, found.grid_id, '[]'::jsonb, null);
end;
$$;
revoke execute on function public.clear_group_plan(uuid, integer) from public, anon;
grant execute on function public.clear_group_plan(uuid, integer) to authenticated, service_role;

-- 4. The whole turn -------------------------------------------------------------------------------------------------------

alter table public.grid_moves alter column created_at set default clock_timestamp();

-- Next turn with a plan waiting (time.advance): every group's part and the clock's step, in one transaction: any refusal
-- undoes all of it. Security invoker, as public.move_between_places: each built function checks what it checks today.
-- `plans`: a list with one part for each group that does something:
--   group     its number
--   walked    the squares it moves into now: the first squares of its plan, in order (left out: none)
--   explored  the squares that walk clears
--   place     where it is then, a place of this campaign; left out, it stays where it is
--   way       the way at its plan's end, taken now: only once every square of the plan is walked, and with a `place`
--   arrives   {grid, at, explored}: the square it comes out on, when the far level has a map; one square of moving
-- The rest of each plan is worked out here, not sent. `by_seconds`: whole turns, as Move on checks them; `seen_version`:
-- the clock's, always: of two taps the second is refused as an old copy. A repeat of the request changes nothing and
-- answers the clock.
-- builds on: public.move_between_places in 20261209150000_eb8_805_way_states.sql (the turn's length; nothing replaced)
create function public.take_turn(campaign uuid, by_seconds bigint, plans jsonb, seen_version integer, rest jsonb default null, days jsonb default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  turn_minutes text;
  turn_seconds bigint;
  part jsonb;
  group_no integer;
  groups_done integer[] := '{}';
  walked jsonb;
  steps integer;
  plan public.group_plans;
  left_path jsonb;
  visit public.group_places;
begin
  if (select auth.uid()) is null or not private.is_gm(take_turn.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('group-plans:' || take_turn.campaign::text, 0));
  select * into clock from public.campaign_clocks c where c.campaign_id = take_turn.campaign;
  -- Asked of the clock, which every turn moves: asked of the moves, a repeat would answer each group with the first's.
  if private.repeated_request('campaign_clocks', clock.id) then
    return clock;
  end if;
  if take_turn.seen_version is distinct from clock.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  select c.settings #>> '{time,turnMinutes}' into turn_minutes from public.campaigns c where c.id = take_turn.campaign;
  turn_seconds := (case when turn_minutes ~ '^[0-9]{1,6}$' and turn_minutes::integer > 0 then turn_minutes::integer else 10 end) * 60;
  if take_turn.by_seconds is null or take_turn.by_seconds % turn_seconds <> 0 or take_turn.by_seconds / turn_seconds not between 1 and 1000 then
    raise exception 'That time doesn''t match the turns: a turn is % minutes in this campaign.', turn_seconds / 60;
  end if;
  if jsonb_typeof(take_turn.plans) is distinct from 'array' then
    raise exception 'That turn can''t be read.';
  end if;

  for part in select e from jsonb_array_elements(take_turn.plans) with ordinality t(e, i) order by i loop
    -- Every key is one of these and is used, or the turn is refused.
    if jsonb_typeof(part) <> 'object' or coalesce(part ->> 'group', '') !~ '^[1-9][0-9]?$'
      or part - array['group', 'walked', 'explored', 'place', 'way', 'arrives'] <> '{}'::jsonb then
      raise exception 'That turn can''t be read.';
    end if;
    group_no := (part ->> 'group')::integer;
    walked := coalesce(part -> 'walked', '[]'::jsonb);
    if group_no = any (groups_done) or jsonb_typeof(walked) <> 'array'
      or (walked = '[]'::jsonb and (part ? 'explored' or not part ? 'way'))
      or (part ? 'way' and (jsonb_typeof(part -> 'way') <> 'string' or coalesce(part ->> 'place', '') = ''))
      or (part ? 'arrives' and (
        not part ? 'way' or jsonb_typeof(part -> 'arrives') <> 'object'
        or (part -> 'arrives') - array['grid', 'at', 'explored'] <> '{}'::jsonb
      )) then
      raise exception 'That turn can''t be read.';
    end if;
    groups_done := groups_done || group_no;

    -- The squares walked must begin the plan that stands now: a device with an old plan can't move the party.
    plan := private.standing_plan(take_turn.campaign, group_no);
    steps := jsonb_array_length(walked);
    if plan.id is null
      or walked <> coalesce((select jsonb_agg(e order by i) from jsonb_array_elements(plan.path) with ordinality t(e, i) where i <= steps), '[]'::jsonb)
      or (part ? 'way' and (steps <> jsonb_array_length(plan.path) or part ->> 'way' is distinct from plan.way)) then
      raise exception 'A plan has changed since, so nobody moved. Look at the map and tap Next turn again.';
    end if;

    if steps > 0 then
      perform public.step_party(take_turn.campaign, group_no, plan.grid_id, walked, coalesce(part -> 'explored', '[]'::jsonb));
    end if;
    if part ? 'arrives' then
      perform public.step_party(take_turn.campaign, group_no, (part #>> '{arrives,grid}')::uuid,
        jsonb_build_array(part #> '{arrives,at}'), coalesce(part #> '{arrives,explored}', '[]'::jsonb));
    end if;
    -- A visit starts only where the group was not already.
    if coalesce(part ->> 'place', '') <> ''
      and (part ->> 'place')::uuid is distinct from (private.current_group_place(take_turn.campaign, group_no)).place_id then
      visit := public.set_group_place_at(take_turn.campaign, group_no, (part ->> 'place')::uuid);
      perform public.back_at_place(visit.id);
    end if;
    -- What is left waits for the next turn; a way taken ends the plan.
    if not part ? 'way' then
      left_path := coalesce((select jsonb_agg(e order by i) from jsonb_array_elements(plan.path) with ordinality t(e, i) where i > steps), '[]'::jsonb);
      if left_path <> '[]'::jsonb or plan.way is not null then
        perform private.add_group_plan(take_turn.campaign, group_no, plan.grid_id, left_path, plan.way);
      end if;
    end if;
  end loop;

  return public.advance_clock(take_turn.campaign, take_turn.by_seconds, take_turn.seen_version, take_turn.rest, take_turn.days);
end;
$$;
revoke execute on function public.take_turn(uuid, bigint, jsonb, integer, jsonb, jsonb) from public, anon;
grant execute on function public.take_turn(uuid, bigint, jsonb, integer, jsonb, jsonb) to authenticated, service_role;
