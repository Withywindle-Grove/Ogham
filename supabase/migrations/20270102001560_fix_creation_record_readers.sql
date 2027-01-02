-- Hard rule 5: the coin and the shopping of a character's creation are its player's and the GM's.
--   Creation keeps them in actors.creation. Once the character is approved every member may read that row, and each later
--   log line on the record; so a player's app could read what another character started with, spent and bought.
--   Now these parts leave the row when the character is approved, as its alignment did (20261102200000):
--     startingMoney, traitMoney, moneyCoin, moneyTouched, moneyRecorded, spentBase, bought, gearOwed (what was paid for gear
--     that is not in the pack yet), and each of specialApprovals that is about the gear (one names the coin).
--   The scores, the picks and the spell list stay: other players' pages work with them.
--   1. private.creation_kept holds the parts while the character is approved. No role of the app reads it.
--   2. When a character becomes approved, after its starting coin is paid (pay_starting_coin, 20270102001530), its parts
--      go there. When it stops being approved (sent back, or the Undo of the approval) they come back into the record, so
--      that its player and the GM see the Gear step and the review as before. The moves write no log line.
--   3. A record saved on a character that is approved (made so by the GM, or saved by the GM's page opened before) loses the
--      parts before the row is stored. The GM's save adds to what is kept or changes it, and takes nothing out. A player's
--      can only add the one-time spend, as before.
--   4. The characters approved before, and the old log lines: the part at the end, with its counts.
-- What it changes, plainly. Adds two private tables, six private functions and two triggers. Makes two triggers of
-- public.actors again as they were but for a condition: log_change and guard_creation_record do not run on the moves of
-- point 2. Replaces no function, drops no data. At the end it moves those parts out of stored rows, and out of the old log
-- lines that every member reads. Such a line keeps its place, its time, its readers and its Undo; private.creation_lines_kept
-- holds its record as it was. A line that only the player and the GM read stays whole, as it was.
-- Runs after 20270102001555, which reads the coin in the row: it stops when that file has not run.
-- A "Download a copy" of an approved character no longer holds these parts.
--
-- The way back: the parts and the old lines as they were (an allowance on the gear comes back as the last of its list). The
-- tables stay, empty. A line written between this file and the way back holds the open record, so its Undo is refused then.
--   do $back$ begin
--     drop trigger settle_creation_record on public.actors;
--     drop trigger strip_creation_private on public.actors;
--     alter table public.actors disable trigger user;
--     alter table public.events disable trigger user;
--     update public.actors a set creation = private.creation_whole(a.creation, k.parts)
--       from private.creation_kept k where k.actor_id = a.id;
--     update public.events e set before = case when k.before is null then e.before else e.before || jsonb_build_object('creation', k.before) end,
--         after = case when k.after is null then e.after else e.after || jsonb_build_object('creation', k.after) end
--       from private.creation_lines_kept k where k.event_id = e.id;
--     alter table public.events enable trigger user;
--     alter table public.actors enable trigger user;
--     delete from private.creation_kept;
--     delete from private.creation_lines_kept;
--   end $back$;

-- Both tables first, before anything holds one of them alone: an app write that waits on the other could stop this file
-- half way. Not free within 5 seconds: this file stops, not the player's write. Run it again then.
do $lock$
begin
  perform set_config('lock_timeout', '5s', true);
  lock table public.events, public.actors in access exclusive mode;
end;
$lock$;

-- 1. The tables and what is private --------------------------------------------------------------------------------------------

create table private.creation_kept (
  -- Deferred: a character made approved at once keeps its parts before its own row is stored.
  actor_id uuid primary key references public.actors (id) on delete cascade deferrable initially deferred,
  parts jsonb not null check (jsonb_typeof(parts) = 'object')
);
alter table private.creation_kept enable row level security;
revoke all on private.creation_kept from public, anon, authenticated;
grant select, insert, update, delete on private.creation_kept to service_role;

-- The record in an old log line as it was, before and after the change; only the part at the end writes here.
create table private.creation_lines_kept (
  event_id uuid primary key references public.events (id) on delete cascade,
  before jsonb,
  after jsonb
);
alter table private.creation_lines_kept enable row level security;
revoke all on private.creation_lines_kept from public, anon, authenticated;
grant select, insert, update, delete on private.creation_lines_kept to service_role;

-- Whether one of the record's special approvals is about the gear.
create function private.is_gear_approval(entry jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(entry) = 'object' and entry ->> 'step' = 'gear', false);
$$;
revoke execute on function private.is_gear_approval(jsonb) from public, anon, authenticated;

-- The private parts of a creation record; {} when it has none.
create function private.creation_private(record jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce((
      select jsonb_object_agg(r.key, r.value) from jsonb_each(case when jsonb_typeof(record) = 'object' then record else '{}'::jsonb end) r
      where r.key in ('startingMoney', 'traitMoney', 'moneyCoin', 'moneyTouched', 'moneyRecorded', 'spentBase', 'bought', 'gearOwed')
    ), '{}'::jsonb)
    || coalesce((
      select jsonb_build_object('specialApprovals', jsonb_agg(s.value order by s.place))
      from jsonb_array_elements(case when jsonb_typeof(record -> 'specialApprovals') = 'array' then record -> 'specialApprovals' else '[]'::jsonb end) with ordinality s(value, place)
      where private.is_gear_approval(s.value)
      having count(*) > 0
    ), '{}'::jsonb);
$$;
revoke execute on function private.creation_private(jsonb) from public, anon, authenticated;

-- The record without them.
create function private.creation_open(record jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when private.creation_private(record) ? 'specialApprovals' then
      (o.rest - 'specialApprovals') || coalesce((
        select jsonb_build_object('specialApprovals', jsonb_agg(s.value order by s.place))
        from jsonb_array_elements(record -> 'specialApprovals') with ordinality s(value, place)
        where not private.is_gear_approval(s.value)
        having count(*) > 0
      ), '{}'::jsonb)
    else o.rest end
  from (select record - array['startingMoney', 'traitMoney', 'moneyCoin', 'moneyTouched', 'moneyRecorded', 'spentBase', 'bought', 'gearOwed'] as rest) o;
$$;
revoke execute on function private.creation_open(jsonb) from public, anon, authenticated;

-- The two together again.
create function private.creation_whole(record jsonb, parts jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select record || parts || case
    when parts ? 'specialApprovals' and jsonb_typeof(record -> 'specialApprovals') = 'array'
      then jsonb_build_object('specialApprovals', (record -> 'specialApprovals') || (parts -> 'specialApprovals'))
    else '{}'::jsonb end;
$$;
revoke execute on function private.creation_whole(jsonb, jsonb) from public, anon, authenticated;

-- 2. The moves --------------------------------------------------------------------------------------------------------------

create function private.settle_creation_record() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kept jsonb;
  whole jsonb;
  was text := coalesce(current_setting('grimoire.record_moves', true), '');
begin
  if new.approval = 'approved' then
    kept := private.creation_private(new.creation);
    if kept = '{}'::jsonb then
      return null;
    end if;
    insert into private.creation_kept (actor_id, parts) values (new.id, kept)
      on conflict (actor_id) do update set parts = excluded.parts;
    whole := private.creation_open(new.creation);
  else
    delete from private.creation_kept k where k.actor_id = new.id returning k.parts into kept;
    if kept is null then
      return null;
    end if;
    whole := private.creation_whole(new.creation, kept);
  end if;
  perform set_config('grimoire.record_moves', 'on', true);
  update public.actors a set creation = whole where a.id = new.id;
  perform set_config('grimoire.record_moves', was, true);
  return null;
end;
$$;
revoke execute on function private.settle_creation_record() from public, anon, authenticated;

-- By name after log_change and pay_starting_coin: the line and the payment come first.
create trigger settle_creation_record after update of approval on public.actors
  for each row when ((old.approval = 'approved') is distinct from (new.approval = 'approved'))
  execute function private.settle_creation_record();

-- 3. A record saved on an approved character ----------------------------------------------------------------------------------

create function private.strip_creation_private() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  sent jsonb;
  kept jsonb;
  -- The GM's word wins over what was kept, and so does the database's own work; a player's never does.
  gm boolean := (select auth.uid()) is null or private.is_gm(new.campaign_id);
begin
  -- The approval itself: settle_creation_record, once the coin is paid.
  if tg_op = 'UPDATE' and old.approval <> 'approved' then
    return new;
  end if;
  sent := private.creation_private(new.creation);
  if sent = '{}'::jsonb then
    return new;
  end if;
  select k.parts into kept from private.creation_kept k where k.actor_id = new.id for update;
  kept := coalesce(kept, '{}'::jsonb);
  -- guard_creation_record lets a player record the starting-gear spend once; it can't see what is kept, so this looks.
  if not gm and tg_op = 'UPDATE' and ((kept ? 'spentBase' and not kept @> sent) or (kept ? 'moneyCoin' and sent ? 'moneyCoin' and kept -> 'moneyCoin' <> sent -> 'moneyCoin')) then
    raise exception 'Only the GM can change how an approved character was made.' using errcode = '42501';
  end if;
  insert into private.creation_kept as k (actor_id, parts)
    values (new.id, case when gm then kept || sent else sent || kept end
      -- A pick finished after the approval adds its coin beside the others'.
      || case when jsonb_typeof(sent -> 'traitMoney') = 'object' and jsonb_typeof(kept -> 'traitMoney') = 'object'
        then jsonb_build_object('traitMoney', case when gm then (kept -> 'traitMoney') || (sent -> 'traitMoney') else (sent -> 'traitMoney') || (kept -> 'traitMoney') end)
        else '{}'::jsonb end)
    on conflict (actor_id) do update set parts = excluded.parts;
  new.creation := private.creation_open(new.creation);
  return new;
end;
$$;
revoke execute on function private.strip_creation_private() from public, anon, authenticated;

-- By name after guard_creation_record, which looks at the record as it was sent, and new_character_rules, which may settle
-- the approval.
create trigger strip_creation_private before insert or update of creation on public.actors
  for each row when (new.approval = 'approved') execute function private.strip_creation_private();

-- Made again as they were, but for the condition, which only private.settle_creation_record meets.
drop trigger log_change on public.actors;
create trigger log_change after insert or update or delete on public.actors
  for each row when (coalesce(current_setting('grimoire.record_moves', true), '') = '') execute function private.log_change();
drop trigger guard_creation_record on public.actors;
create trigger guard_creation_record before update on public.actors
  for each row when (coalesce(current_setting('grimoire.record_moves', true), '') = '') execute function private.guard_creation_record();

-- 4. The characters approved before, and the old log lines --------------------------------------------------------------------
-- Moves the parts of each approved character's record into private.creation_kept, and those in the log lines that every
-- member reads into private.creation_lines_kept. It writes no log line, moves no version and no time, and reaches a retired
-- campaign, whose players still read it. A second run changes nothing. It prints what it found and what it changed, and
-- stops, changing nothing, if a part is left or lost.

do $move$
declare
  holding integer;
  moved integer;
  open_lines integer;
  lines_moved integer;
  left_over integer;
  lost integer;
begin
  if not exists (select 1 from supabase_migrations.schema_migrations m where m.version = '20270102001555') then
    raise exception 'Run 20270102001555 first: it reads the starting coin in the row.';
  end if;
  -- Nobody saves a character or writes a line between the look and the move.
  lock table public.events, public.actors in share row exclusive mode;

  create temporary table creation_before on commit drop as
    select a.id, a.creation from public.actors a where a.approval = 'approved' and private.creation_private(a.creation) <> '{}'::jsonb;
  create temporary table lines_before on commit drop as
    select e.id, e.before, e.after from public.events e
    where e.target_table = 'actors' and e.audience not in ('gm', 'owner')
      and (private.creation_private(e.before -> 'creation') <> '{}'::jsonb or private.creation_private(e.after -> 'creation') <> '{}'::jsonb);
  select count(*) into holding from creation_before;
  select count(*) into open_lines from lines_before;
  raise notice 'Creation records, before: % approved characters with private parts in the row, % log lines for everyone with them.', holding, open_lines;

  alter table public.actors disable trigger user;
  alter table public.events disable trigger user;
  insert into private.creation_kept as k (actor_id, parts)
    select b.id, private.creation_private(b.creation) from creation_before b
    on conflict (actor_id) do update set parts = excluded.parts || k.parts;
  -- realtime-ok: only the approved characters whose record holds such parts, and no device listens to this table.
  update public.actors a set creation = private.creation_open(b.creation) from creation_before b where a.id = b.id;
  get diagnostics moved = row_count;
  insert into private.creation_lines_kept (event_id, before, after)
    select b.id, b.before -> 'creation', b.after -> 'creation' from lines_before b;
  -- realtime-ok: only the log lines for everyone that hold such parts, once; a player who hears of one reads less than before.
  update public.events e set
    before = case when jsonb_typeof(b.before -> 'creation') = 'object' then b.before || jsonb_build_object('creation', private.creation_open(b.before -> 'creation')) else b.before end,
    after = case when jsonb_typeof(b.after -> 'creation') = 'object' then b.after || jsonb_build_object('creation', private.creation_open(b.after -> 'creation')) else b.after end
  from lines_before b where e.id = b.id;
  get diagnostics lines_moved = row_count;
  set constraints all immediate;
  alter table public.events enable trigger user;
  alter table public.actors enable trigger user;

  select (select count(*) from public.actors a where a.approval = 'approved' and private.creation_private(a.creation) <> '{}'::jsonb)
    + (select count(*) from public.events e where e.target_table = 'actors' and e.audience not in ('gm', 'owner')
      and (private.creation_private(e.before -> 'creation') <> '{}'::jsonb or private.creation_private(e.after -> 'creation') <> '{}'::jsonb)) into left_over;
  -- Every part of every record and line is there or kept.
  select (select count(*) from creation_before b
      join public.actors a on a.id = b.id left join private.creation_kept k on k.actor_id = b.id
      where private.creation_private(b.creation) is distinct from k.parts or private.creation_open(b.creation) is distinct from a.creation)
    + (select count(*) from lines_before b
      join public.events e on e.id = b.id left join private.creation_lines_kept k on k.event_id = b.id
      where b.before -> 'creation' is distinct from k.before or b.after -> 'creation' is distinct from k.after
        or b.before - 'creation' is distinct from e.before - 'creation' or b.after - 'creation' is distinct from e.after - 'creation') into lost;
  if left_over > 0 or lost > 0 or moved <> holding or lines_moved <> open_lines then
    raise exception 'Creation records: % left open, % not whole, % of % characters and % of % lines moved. Nothing was changed.', left_over, lost, moved, holding, lines_moved, open_lines;
  end if;
  raise notice 'Creation records, after: % characters and % log lines moved, none left.', moved, lines_moved;
end;
$move$;
