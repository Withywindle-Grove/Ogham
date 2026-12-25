-- M11 of the Scene build (#1791, with #1802 and #1810; docs/specs/scene-build.md, SB21; hard rule 5): a dungeon's six
-- door states, and doors as players see them.
--   1. public.door_states also takes `blocked` and `broken`, and keeps the state under a block (`under`). A door of the
--      map file that no way of the pack names is kept by its grid and its number in the file. A stored `spiked` stays and
--      reads as open.
--   2. public.level_door_ties: which of the file's doors is which way of the pack, one row a grid, sent by the GM's
--      device (public.send_door_ties, unlogged). `ways` keeps every hidden way of the pack that the device looked at,
--      with its door point: a hidden way that is not there, or whose point has moved, has not been looked at, and until
--      it has, players are sent no door and no painted copy of the level (private.level_unsafe).
--   3. public.group_sights: the doors a group had in sight, each open or shut as it was then (never its state), and the
--      rooms it entered. Made with a move, a door's change, a way shown or a room shown, and taken back by the same Undo.
--      The device says which doors; the database works out open or shut.
--   4. public.set_door_state, public.reveal_way, public.step_party, public.place_party and public.reveal_grid keep those
--      sights; the first holds the ruled table of changes when it is told the state the GM saw. public.take_turn
--      hands each part's doors and rooms on.
--   5. "The whole level" is always a list of squares: public.reveal_grid refuses none, no row with none comes live again,
--      and each live one from before is hidden, as the GM's own Hide does (its painted copies are held back with it).
--   6. public.level_for_players: no `whole`; a hidden door reads as the wall beside it; `looks`, the doors as last seen;
--      `rooms`, the numbers of the rooms entered.
-- builds on: private.hide_level_copies from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: private.group_copy_mine from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: public.level_for_players from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: private.add_grid_move, public.step_party, public.place_party, public.reveal_grid and private.grid_reveal_rules
-- from 20261211180000_dm_c_955_dungeon_maps.sql
-- builds on: public.set_door_state, private.door_state_rules and public.reveal_way from 20261211130000_dt_a_944_dungeon_turn.sql
-- builds on: public.take_turn from 20261226021552_m10_1790_group_plans.sql
-- What it changes, plainly. Adds two tables with their policies and triggers, three columns to door_states and the
-- functions below; replaces those named above (four are dropped and made again at once, to take one more argument).
-- Drops, renames and deletes no data. One change of existing rows: each live reveal of a whole level with no squares is
-- hidden (5); the GM shows the level again when wanted.

-- 1. A door's state ----------------------------------------------------------------------------------------------------

alter table public.door_states drop constraint door_states_state_check;
alter table public.door_states
  alter column pack_id drop not null,
  alter column route_entry_id drop not null,
  -- What a blocked door is under the block: Unblock gives it back.
  add column under text check (under in ('stuck', 'locked', 'open', 'spiked', 'broken')),
  -- A door no way of the pack names: its grid, and its number in the grid's doors (from 0).
  add column grid_id uuid references public.level_grids (id) on delete cascade,
  add column door_number integer check (door_number between 0 and 1999),
  add constraint door_states_state_check check (state in ('stuck', 'locked', 'open', 'spiked', 'blocked', 'broken')),
  add constraint door_states_under_a_block check ((state = 'blocked') = (under is not null)),
  add constraint door_states_a_way_or_a_door check (
    case when grid_id is null then door_number is null and pack_id is not null and route_entry_id is not null
    else door_number is not null and pack_id is null and route_entry_id is null end
  );
create unique index door_states_one_a_grid_door on public.door_states (grid_id, door_number) where grid_id is not null and not undone;

-- As in 20261211130000_dt_a_944_dungeon_turn.sql, plus: a row keeps its grid and its door.
create or replace function private.door_state_rules() returns trigger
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
    or new.route_entry_id is distinct from old.route_entry_id or new.grid_id is distinct from old.grid_id
    or new.door_number is distinct from old.door_number or new.created_by is distinct from old.created_by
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

-- What a way is in this campaign: hidden in the pack (its `type` or `hidden` says so, or the pack keeps for the GM a field
-- the map reads of it: the app's `keptAsHidden`), and shown by the GM since (way.reveal).
create function private.way_hidden(pack uuid, route text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select w.whole ->> 'type' = 'secret' or w.whole -> 'hidden' = 'true'::jsonb
      or coalesce(s.data ?| array['from', 'to', 'type', 'hidden', 'oneWay', 'door', 'fromSquare', 'toSquare'], false)
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
    where e.pack_id = way_hidden.pack and e.kind = 'route' and e.pack_entry_id = way_hidden.route
    order by e.id limit 1
  ), false);
$$;
create function private.way_shown(campaign uuid, pack uuid, route text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.way_reveals r
    where r.campaign_id = way_shown.campaign and r.pack_id = way_shown.pack and r.route_entry_id = way_shown.route and r.shown and not r.undone
  );
$$;
-- A way's door now: the state kept (an old `spiked` is open), else open once Move on let the party through its lock, else
-- as the pack has it: locked, stuck, or open where it says nothing (pts-19).
create function private.door_now(campaign uuid, pack uuid, route text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select case d.state when 'spiked' then 'open' else d.state end from public.door_states d
     where d.campaign_id = door_now.campaign and d.pack_id = door_now.pack and d.route_entry_id = door_now.route and not d.undone),
    (select 'open' from public.way_states w
     where w.campaign_id = door_now.campaign and w.pack_id = door_now.pack and w.route_entry_id = door_now.route and w.state = 'open' and not w.undone),
    (select case when jsonb_typeof(r.whole -> 'locked') = 'object' then 'locked' when r.whole -> 'stuck' = 'true'::jsonb then 'stuck' end
     from (select private.route_whole(door_now.pack, door_now.route) as whole) r),
    'open'
  );
$$;
revoke execute on function private.way_hidden(uuid, text) from public, anon, authenticated;
revoke execute on function private.way_shown(uuid, uuid, text) from public, anon, authenticated;
revoke execute on function private.door_now(uuid, uuid, text) from public, anon, authenticated;

-- 2. Which door is which way -------------------------------------------------------------------------------------------

create table public.level_door_ties (
  grid_id uuid primary key references public.level_grids (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The pack the level's place came from; none: a level of no pack, with nothing to tie.
  pack_id uuid,
  -- [{ door, route, hidden }]: the door's number in the grid's doors, the way's id in the pack, and whether the pack hides it.
  ties jsonb not null default '[]' check (jsonb_typeof(ties) = 'array'),
  -- { route: its door point, or null }: every hidden way of the pack that the ties were worked out from.
  ways jsonb not null default '{}' check (jsonb_typeof(ways) = 'object'),
  updated_at timestamptz not null default now()
);
create index level_door_ties_campaign on public.level_door_ties (campaign_id);
alter table public.level_door_ties enable row level security;
grant select on public.level_door_ties to authenticated;
grant select, insert, update, delete on public.level_door_ties to service_role;
create policy "level door ties: the GM reads" on public.level_door_ties
  for select to authenticated using (private.is_gm(campaign_id));
create trigger refuse_when_retired before insert or update or delete on public.level_door_ties
  for each row execute function private.refuse_when_retired();
-- Not logged: nothing in the game changes. Players read again: their doors do.
create constraint trigger tick_campaign after insert or update or delete on public.level_door_ties
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- Whether a place of the pack is a level's own place or under it, or may be: the pack lacks a place on the way up. A way
-- of a smaller level inside it counts too: this only ever withholds more, and only until the ties are sent.
create function private.place_under(pack uuid, place text, level_entry text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  at text := private.stock_trim(coalesce(place_under.place, ''));
  entry_id text;
  whole jsonb;
begin
  for step in 1 .. 20 loop
    entry_id := null;
    select n.pack_entry_id, n.data || coalesce(s.data, '{}'::jsonb) into entry_id, whole
    from private.location_now(place_under.pack, at) n
    left join public.library_entry_secrets s on s.id = n.id;
    if entry_id is null or entry_id = place_under.level_entry then return true; end if;
    at := private.stock_trim(coalesce(whole ->> 'parentId', ''));
    if at = '' then return false; end if;
  end loop;
  return true;
end;
$$;
revoke execute on function private.place_under(uuid, text, text) from public, anon, authenticated;

-- A level players may not be sent the doors of yet: a hidden way, not shown, that touches it (or may) and that the GM's
-- device has not looked at as it is now.
create function private.level_unsafe(level public.level_grids) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  pack uuid;
  entry_id text;
  looked jsonb;
  way record;
begin
  select p.pack_id, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id)
  into pack, entry_id from public.places p where p.id = level.place_id;
  if pack is null then return false; end if;
  select t.ways into looked from public.level_door_ties t where t.grid_id = level.id and t.pack_id = pack;
  for way in
    select w.whole ->> 'from' as from_place, w.whole ->> 'to' as to_place
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
    where e.pack_id = pack and e.kind = 'route' and not e.removed
      and private.way_hidden(pack, e.pack_entry_id)
      and not (coalesce(looked, '{}'::jsonb) ? e.pack_entry_id
        and looked -> e.pack_entry_id is not distinct from coalesce(w.whole -> 'door', 'null'::jsonb))
      and not private.way_shown(level.campaign_id, pack, e.pack_entry_id)
  loop
    if private.place_under(pack, way.from_place, entry_id) or private.place_under(pack, way.to_place, entry_id) then
      return true;
    end if;
  end loop;
  return false;
end;
$$;
revoke execute on function private.level_unsafe(public.level_grids) from public, anon, authenticated;

-- The doors of a level that no player may know of: marked secret in the file or tied to a way the pack hides, until that
-- way is shown.
create function private.hidden_doors(level public.level_grids) returns integer[]
language sql stable security definer set search_path = '' as $$
  with tied as (
    select (x ->> 'door')::integer as door, private.way_shown(level.campaign_id, t.pack_id, x ->> 'route') as shown,
      x -> 'hidden' = 'true'::jsonb or private.way_hidden(t.pack_id, x ->> 'route') as hides
    from public.level_door_ties t, jsonb_array_elements(t.ties) x where t.grid_id = level.id
  )
  select coalesce(array_agg(n - 1 order by n), '{}')
  from (select d.value as door, d.ordinality::integer as n from jsonb_array_elements(level.doors) with ordinality d) d
  where exists (select 1 from tied where tied.door = n - 1 and tied.hides and not tied.shown)
    or (d.door -> 'secret' = 'true'::jsonb and not exists (select 1 from tied where tied.door = n - 1 and tied.hides and tied.shown));
$$;
revoke execute on function private.hidden_doors(public.level_grids) from public, anon, authenticated;

-- Whether a door of a level stands open now: its way's, a plain one before a hidden one; else its own; else open.
create function private.door_open(level public.level_grids, door integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select private.door_now(level.campaign_id, t.pack_id, x ->> 'route')
     from public.level_door_ties t, jsonb_array_elements(t.ties) with ordinality e(x, i)
     where t.grid_id = level.id and (x ->> 'door')::integer = door_open.door
     order by x -> 'hidden' = 'true'::jsonb, i limit 1),
    (select d.state from public.door_states d where d.grid_id = level.id and d.door_number = door_open.door and not d.undone),
    'open'
  ) in ('open', 'spiked', 'broken');
$$;
revoke execute on function private.door_open(public.level_grids, integer) from public, anon, authenticated;

-- 3. What each group saw -----------------------------------------------------------------------------------------------

create table public.group_sights (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The group that saw it (1 is the party); none: the GM showed it to every player.
  group_number integer check (group_number between 1 and 50),
  grid_id uuid not null references public.level_grids (id) on delete cascade,
  -- [{ door, open }]: each door in sight, and whether it stood open. Never its state (pts-24).
  looks jsonb not null default '[]' check (jsonb_typeof(looks) = 'array' and jsonb_array_length(looks) <= 2000),
  -- [{ number, at }]: each room entered, and the square its number stands on.
  rooms jsonb not null default '[]' check (jsonb_typeof(rooms) = 'array' and jsonb_array_length(rooms) <= 500),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  -- The clock's own time: several made in one call keep their order.
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create index group_sights_grid on public.group_sights (grid_id, group_number, created_at);
create index group_sights_campaign on public.group_sights (campaign_id);

alter table public.group_sights enable row level security;
grant select, update on public.group_sights to authenticated;
grant select, insert, update, delete on public.group_sights to service_role;
create policy "group sights: the GM reads" on public.group_sights
  for select to authenticated using (private.is_gm(campaign_id));
create policy "group sights: an undo by the GM" on public.group_sights
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Written once by the functions below; after that only an undo changes it. Never removed (hard rule 4).
create function private.group_sight_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['undone', 'version', 'updated_at']) is distinct from (to_jsonb(old) - array['undone', 'version', 'updated_at'])
    or (new.undone <> old.undone and nullif(current_setting('grimoire.reverting', true), '') is null) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.group_sight_rules() from public, anon, authenticated;
create function private.group_sights_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.group_sights
  for each row execute function private.check_copy_version();
create trigger group_sight_rules before update on public.group_sights for each row
  when (not private.gone_account_cleared('public.group_sights', to_jsonb(old), to_jsonb(new))) execute function private.group_sight_rules();
create trigger group_sight_rules_on_insert before insert on public.group_sights
  for each row execute function private.group_sight_rules();
create trigger group_sights_by_functions before insert or update on public.group_sights
  for each row execute function private.group_sights_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.group_sights
  for each row execute function private.refuse_when_retired();
-- The GM's alone (private.log_audience's default). Not logged when the GM only opened the map (`grimoire.sight_quiet`):
-- nothing in the game changed, and there is nothing to undo.
create trigger log_change after insert or update on public.group_sights
  for each row when (coalesce(current_setting('grimoire.sight_quiet', true), '') = '') execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.group_sights
  deferrable initially deferred for each row execute function private.tick_campaign_row();
insert into public.undoable_tables (name) values ('group_sights');

-- A door's look as the reader's groups last had it: theirs before the GM's own showing; none kept: shut.
create function private.door_look(grid uuid, door integer, groups integer[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select (l ->> 'open')::boolean from public.group_sights s, jsonb_array_elements(s.looks) l
    where s.grid_id = door_look.grid and not s.undone and (s.group_number is null or s.group_number = any (door_look.groups))
      and (l ->> 'door')::integer = door_look.door
    order by s.group_number is null, s.created_at desc, s.id desc limit 1
  ), false);
$$;
revoke execute on function private.door_look(uuid, integer, integer[]) from public, anon, authenticated;

-- Keeps what a group had in sight on a level: `doors` by number (one players may not know of is left out, and none is
-- kept before the level's ties are sent), and the rooms it entered. `fresh`: only what differs from what is kept.
create function private.keep_sight(level public.level_grids, party_group integer, doors jsonb, rooms jsonb, fresh boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  seen jsonb := '[]';
  entered jsonb := coalesce(keep_sight.rooms, '[]'::jsonb);
begin
  if jsonb_typeof(coalesce(keep_sight.doors, '[]'::jsonb)) <> 'array' or exists (
    select 1 from jsonb_array_elements(keep_sight.doors) d
    where case when jsonb_typeof(d) = 'number' and d #>> '{}' ~ '^[0-9]{1,4}$' then (d #>> '{}')::integer >= jsonb_array_length(level.doors) else true end
  ) then
    raise exception 'Those doors aren''t on this map.';
  end if;
  if jsonb_typeof(entered) <> 'array' or exists (
    select 1 from jsonb_array_elements(entered) r
    where case when jsonb_typeof(r) = 'object' and jsonb_typeof(r -> 'number') = 'string'
      then length(private.stock_trim(r ->> 'number')) not between 1 and 40 or not coalesce(private.grid_square_ok(r -> 'at', level.width, level.height), false)
      else true end
  ) then
    raise exception 'Those rooms aren''t on this map.';
  end if;
  if exists (select 1 from public.level_door_ties t where t.grid_id = level.id) and not private.level_unsafe(level) then
    select coalesce(jsonb_agg(jsonb_build_object('door', n, 'open', private.door_open(level, n)) order by n), '[]'::jsonb) into seen
    from (
      select distinct (d #>> '{}')::integer as n from jsonb_array_elements(coalesce(keep_sight.doors, '[]'::jsonb)) d
    ) q
    where n <> all (private.hidden_doors(level));
  end if;
  if fresh then
    select coalesce(jsonb_agg(l), '[]'::jsonb) into seen from jsonb_array_elements(seen) l
    where not exists (
      select 1 from public.group_sights s, jsonb_array_elements(s.looks) k
      where s.grid_id = level.id and not s.undone and s.group_number = keep_sight.party_group and k -> 'door' = l -> 'door'
    ) or private.door_look(level.id, (l ->> 'door')::integer, array[keep_sight.party_group]) <> (l ->> 'open')::boolean;
  end if;
  if seen = '[]'::jsonb and entered = '[]'::jsonb then return; end if;
  insert into public.group_sights (campaign_id, group_number, grid_id, looks, rooms)
  values (level.campaign_id, keep_sight.party_group, level.id, seen,
    (select coalesce(jsonb_agg(jsonb_build_object('number', private.stock_trim(r ->> 'number'), 'at', r -> 'at')), '[]'::jsonb) from jsonb_array_elements(entered) r));
end;
$$;
revoke execute on function private.keep_sight(public.level_grids, integer, jsonb, jsonb, boolean) from public, anon, authenticated;

-- What several groups have in sight now: [{ group, grid, doors }], as the GM's device sends it with a door's change.
create function private.keep_sights(campaign uuid, sights jsonb, fresh boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  one jsonb;
  level public.level_grids;
begin
  if keep_sights.sights is null then return; end if;
  if jsonb_typeof(keep_sights.sights) <> 'array' or jsonb_array_length(keep_sights.sights) > 50 then
    raise exception 'Those doors aren''t on this map.';
  end if;
  for one in select e from jsonb_array_elements(keep_sights.sights) e loop
    if jsonb_typeof(one) <> 'object' or one - array['group', 'grid', 'doors'] <> '{}'::jsonb
      or not exists (select 1 from public.party_groups g where g.campaign_id = keep_sights.campaign and g.number::text = one ->> 'group') then
      raise exception 'That group isn''t in this campaign.';
    end if;
    select * into level from public.level_grids g
    where g.id::text = one ->> 'grid' and g.campaign_id = keep_sights.campaign and not g.replaced and not g.undone;
    if level.id is null then
      raise exception 'That map has changed since.';
    end if;
    perform private.keep_sight(level, (one ->> 'group')::integer, one -> 'doors', null, keep_sights.fresh);
  end loop;
end;
$$;
revoke execute on function private.keep_sights(uuid, jsonb, boolean) from public, anon, authenticated;

-- map.sendDoors: the GM's device tells which of a level's doors is which way of the pack, the hidden ways it looked at,
-- and what each group has in sight now. The GM's alone; unlogged; the same again changes nothing. A door hidden from now
-- on may be in a painted copy sent before: those are held back until the device sends them again.
create function public.send_door_ties(grid uuid, ties jsonb, ways jsonb, sights jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  level public.level_grids;
  pack uuid;
  hid integer[];
begin
  select * into level from public.level_grids g where g.id = send_door_ties.grid;
  if (select auth.uid()) is null or level.id is null or not private.is_gm(level.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if level.replaced or level.undone then
    raise exception 'That map has changed since.';
  end if;
  select p.pack_id into pack from public.places p where p.id = level.place_id;
  if jsonb_typeof(send_door_ties.ties) is distinct from 'array' or jsonb_array_length(send_door_ties.ties) > 10000
    or jsonb_typeof(send_door_ties.ways) is distinct from 'object'
    or (pack is null and (send_door_ties.ties <> '[]'::jsonb or send_door_ties.ways <> '{}'::jsonb))
    or exists (
      select 1 from jsonb_array_elements(send_door_ties.ties) t
      where case when jsonb_typeof(t) = 'object' and jsonb_typeof(t -> 'door') = 'number' and t ->> 'door' ~ '^[0-9]{1,4}$'
          and jsonb_typeof(t -> 'route') = 'string' and jsonb_typeof(t -> 'hidden') = 'boolean' and t - array['door', 'route', 'hidden'] = '{}'::jsonb
        then (t ->> 'door')::integer >= jsonb_array_length(level.doors)
          or not exists (select 1 from public.library_entries e where e.pack_id = pack and e.kind = 'route' and e.pack_entry_id = t ->> 'route')
        else true end
    ) then
    raise exception 'Those doors aren''t on this map.';
  end if;
  perform 1 from public.level_grids g where g.id = level.id for update;
  -- What the painted copies already leave out: the doors hidden before, or, before the first ties, the file's own marks.
  hid := private.hidden_doors(level);
  insert into public.level_door_ties as t (grid_id, campaign_id, pack_id, ties, ways)
  values (level.id, level.campaign_id, pack, send_door_ties.ties, send_door_ties.ways)
  on conflict (grid_id) do update set pack_id = excluded.pack_id, ties = excluded.ties, ways = excluded.ways, updated_at = now()
  where (t.pack_id, t.ties, t.ways) is distinct from (excluded.pack_id, excluded.ties, excluded.ways);
  if not (private.hidden_doors(level) <@ hid) then
    perform private.hide_level_copies(level.id, null);
  end if;
  perform set_config('grimoire.sight_quiet', 'on', true);
  perform private.keep_sights(level.campaign_id, send_door_ties.sights, true);
  perform set_config('grimoire.sight_quiet', '', true);
end;
$$;
revoke execute on function public.send_door_ties(uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.send_door_ties(uuid, jsonb, jsonb, jsonb) to authenticated, service_role;

-- A way hidden again (way.reveal's Hide again, or its Undo): its door may be in a painted copy.
create function private.hide_copies_of_way() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.hide_level_copies(t.grid_id, null) from public.level_door_ties t
  where t.campaign_id = new.campaign_id and t.pack_id = new.pack_id
    and t.ties @> jsonb_build_array(jsonb_build_object('route', new.route_entry_id));
  return null;
end;
$$;
revoke execute on function private.hide_copies_of_way() from public, anon, authenticated;
create trigger hide_players_copy after update on public.way_reveals
  for each row when (old.shown and not old.undone and (new.undone or not new.shown)) execute function private.hide_copies_of_way();

-- As in 20261218110000_ho2_dm_copy_per_group.sql, but not on a level whose hidden ways the GM's device has not looked at.
create or replace function private.group_copy_mine(asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.level_grid_views v
    join public.level_grids g on g.id = v.grid_id and not g.replaced and not g.undone
    where v.asset_id = group_copy_mine.asset and not v.undone
      and private.in_my_group(v.campaign_id, v.group_number)
      and not private.level_unsafe(g)
  );
$$;

-- 4. The commands that change what is seen -----------------------------------------------------------------------------

-- Whether someone in the party carries a key: an approved line of that item (the adventure's own item first, as the app's
-- `loadKeysHeld` finds it) on a character, hireling, animal or vehicle in play.
create function private.key_carried(campaign uuid, pack uuid, key text) returns boolean
language sql stable security definer set search_path = '' as $$
  with packs as (
    select e.pack_id from public.library_entries e
    where e.kind = 'item' and e.pack_entry_id = key_carried.key
      and (e.pack_id = key_carried.pack or e.pack_id in (select cp.pack_id from public.campaign_packs cp where cp.campaign_id = key_carried.campaign))
  )
  select exists (
    select 1 from public.inventory_lines l
    join public.actors a on a.id = l.actor_id and a.campaign_id = l.campaign_id
      and a.kind in ('pc', 'hireling', 'animal', 'vehicle') and a.approval = 'approved' and a.status = 'active'
    where l.campaign_id = key_carried.campaign and l.approval = 'approved' and l.qty > 0 and l.source_entry_id = key_carried.key
      and case when exists (select 1 from packs where pack_id = key_carried.pack) then l.source_pack_id = key_carried.pack
        else l.source_pack_id in (select pack_id from packs) end
  );
$$;
revoke execute on function private.key_carried(uuid, uuid, text) from public, anon, authenticated;

-- door.setState: as in 20261211130000_dt_a_944_dungeon_turn.sql, plus: `blocked` and `broken`, and the state under a
-- block; a door of the file that no way names (`grid` and `door`, with no `route`); `seen`, the state the GM's pop-up
-- showed: with it the change must be one of SB21's table, from the state the door is still in; `sights`, what each group has
-- in sight now. Without `seen` (the app before M11) a door with nothing kept is locked or stuck, as it was.
drop function public.set_door_state(uuid, uuid, text, text, text);
create function public.set_door_state(
  campaign uuid, pack uuid, route text, state text, label text default null,
  seen text default null, grid uuid default null, door integer default null, sights jsonb default null
)
returns public.door_states
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('door_states');
  route_said text := private.stock_trim(coalesce(set_door_state.route, ''));
  state_said text := private.stock_trim(coalesce(set_door_state.state, ''));
  named text := nullif(left(private.stock_trim(coalesce(set_door_state.label, '')), 200), '');
  whole jsonb;
  level public.level_grids;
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
  if state_said not in ('stuck', 'locked', 'open', 'spiked', 'blocked', 'broken') then
    raise exception 'A door is open, stuck, locked, blocked or broken.';
  end if;
  if set_door_state.grid is not null then
    select * into level from public.level_grids g where g.id = set_door_state.grid and g.campaign_id = set_door_state.campaign;
    if level.id is null or level.replaced or level.undone then
      raise exception 'That map has changed since.';
    end if;
    -- Only a door that no way of the pack names keeps a state of its own: the ties must be known, and this door in none.
    if route_said <> '' or set_door_state.door is null or set_door_state.door not between 0 and jsonb_array_length(level.doors) - 1
      or not exists (select 1 from public.level_door_ties t where t.grid_id = level.id)
      or exists (select 1 from public.level_door_ties t, jsonb_array_elements(t.ties) x where t.grid_id = level.id and (x ->> 'door')::integer = set_door_state.door) then
      raise exception 'That door isn''t on this map.';
    end if;
    select * into standing from public.door_states d where d.grid_id = level.id and d.door_number = set_door_state.door and not d.undone for update;
    was := coalesce(standing.state, 'open');
  else
    if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = set_door_state.campaign and cp.pack_id = set_door_state.pack) then
      raise exception 'That adventure isn''t in this campaign.';
    end if;
    whole := case when route_said <> '' and length(route_said) <= 200 then private.route_whole(set_door_state.pack, route_said) end;
    if whole is null then
      raise exception 'That isn''t a way of this adventure.';
    end if;
    if coalesce(whole ->> 'type', '') not in ('door', 'secret') and set_door_state.seen is null then
      raise exception 'That way isn''t a door.';
    end if;
    select * into standing from public.door_states d
    where d.campaign_id = set_door_state.campaign and d.pack_id = set_door_state.pack and d.route_entry_id = route_said and not d.undone
    for update;
    was := case when set_door_state.seen is not null then private.door_now(set_door_state.campaign, set_door_state.pack, route_said)
      else coalesce(standing.state, case when jsonb_typeof(whole -> 'locked') = 'object' then 'locked' else 'stuck' end) end;
  end if;
  -- A repeat of this request (it changed the row it names): the row as it left it.
  if standing.id is not null and standing.state = state_said and private.repeated_request('door_states', standing.id) then
    return standing;
  end if;
  if set_door_state.seen is not null then
    if set_door_state.grid is null and private.way_hidden(set_door_state.pack, route_said)
      and not private.way_shown(set_door_state.campaign, set_door_state.pack, route_said) then
      raise exception 'That door is still secret. Reveal it first.';
    end if;
    if was <> private.stock_trim(set_door_state.seen) then
      raise exception 'That door has changed since. Tap it again.';
    end if;
    if not (case was
      when 'open' then state_said in ('stuck', 'blocked') or (state_said = 'locked' and coalesce(jsonb_typeof(whole -> 'locked'), '') = 'object')
      when 'stuck' then state_said in ('broken', 'blocked')
      when 'locked' then state_said in ('open', 'broken', 'blocked')
      when 'broken' then state_said = 'blocked'
      -- Unblock gives back what was under the block; an old `spiked` is open.
      when 'blocked' then state_said = case standing.under when 'spiked' then 'open' else coalesce(standing.under, 'open') end
      else false end) then
      raise exception 'That can''t be done to this door now.';
    end if;
    if state_said = 'locked' and not private.key_carried(set_door_state.campaign, set_door_state.pack, private.stock_trim(coalesce(whole #>> '{locked,keyItemId}', ''))) then
      raise exception 'Nobody in the party carries the key to this door.';
    end if;
  elsif was in ('blocked', 'broken') or state_said in ('blocked', 'broken') then
    raise exception 'That door has changed since. Tap it again.';
  elsif was = state_said then
    raise exception 'The door is % already.', state_said;
  end if;
  if standing.id is not null then
    update public.door_states d set state = state_said, label = coalesce(named, d.label),
      under = case when state_said = 'blocked' then standing.state end
    where d.id = standing.id returning * into found;
  else
    insert into public.door_states (campaign_id, pack_id, route_entry_id, grid_id, door_number, label, state, under)
    values (set_door_state.campaign, case when set_door_state.grid is null then set_door_state.pack end, nullif(route_said, ''),
      set_door_state.grid, set_door_state.door, named, state_said, case when state_said = 'blocked' then was end)
    returning * into found;
  end if;
  perform private.keep_sights(set_door_state.campaign, set_door_state.sights, false);
  return found;
end;
$$;
revoke execute on function public.set_door_state(uuid, uuid, text, text, text, text, uuid, integer, jsonb) from public, anon;
grant execute on function public.set_door_state(uuid, uuid, text, text, text, text, uuid, integer, jsonb) to authenticated, service_role;

-- way.reveal: as in 20261211130000_dt_a_944_dungeon_turn.sql, plus: every way the pack hides (`type: "secret"`, or a field
-- kept for the GM, not only `hidden: true`), and `sights`.
drop function public.reveal_way(uuid, uuid, text, text, boolean);
create function public.reveal_way(campaign uuid, pack uuid, route text, label text default null, shown boolean default true, sights jsonb default null)
returns public.way_reveals
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('way_reveals');
  route_said text := private.stock_trim(coalesce(reveal_way.route, ''));
  named text := nullif(left(private.stock_trim(coalesce(reveal_way.label, '')), 200), '');
  showing boolean := coalesce(reveal_way.shown, true);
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
  if route_said = '' or length(route_said) > 200 or private.route_whole(reveal_way.pack, route_said) is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if not private.way_hidden(reveal_way.pack, route_said) then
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
  else
    insert into public.way_reveals (campaign_id, pack_id, route_entry_id, label)
    values (reveal_way.campaign, reveal_way.pack, route_said, named)
    returning * into found;
  end if;
  perform private.keep_sights(reveal_way.campaign, reveal_way.sights, false);
  return found;
end;
$$;
revoke execute on function public.reveal_way(uuid, uuid, text, text, boolean, jsonb) from public, anon;
grant execute on function public.reveal_way(uuid, uuid, text, text, boolean, jsonb) to authenticated, service_role;

-- The move, as in 20261211180000_dm_c_955_dungeon_maps.sql, plus `sight`: { doors, rooms }, what the group has in sight
-- where it stops, and the rooms it entered on the way.
drop function public.step_party(uuid, integer, uuid, jsonb, jsonb);
drop function public.place_party(uuid, integer, uuid, integer, integer, jsonb);
drop function private.add_grid_move(uuid, integer, uuid, text, jsonb, jsonb);
create function private.add_grid_move(campaign uuid, party_group integer, grid uuid, move_kind text, path jsonb, explored jsonb, sight jsonb)
returns public.grid_moves
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('grid_moves');
  level public.level_grids;
  found public.grid_moves;
  last_square jsonb;
  seconds bigint;
begin
  if made is not null then
    select * into found from public.grid_moves m where m.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(add_grid_move.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into level from public.level_grids g where g.id = add_grid_move.grid;
  if level.id is null or level.campaign_id <> add_grid_move.campaign or level.replaced or level.undone then
    raise exception 'That map isn''t in this campaign.';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = add_grid_move.campaign and g.number = add_grid_move.party_group) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if not private.grid_path_ok(add_grid_move.path, level.width, level.height) then
    raise exception 'That path isn''t on this map.';
  end if;
  if not private.grid_squares_ok(coalesce(add_grid_move.explored, '[]'::jsonb), level.width, level.height, 19500) then
    raise exception 'Those squares aren''t on this map.';
  end if;
  last_square := add_grid_move.path -> (jsonb_array_length(add_grid_move.path) - 1);
  select c.seconds into seconds from public.campaign_clocks c where c.campaign_id = add_grid_move.campaign;
  insert into public.grid_moves (campaign_id, group_number, grid_id, kind, path, at_col, at_row, feet, clock_seconds, explored)
  values (
    add_grid_move.campaign, add_grid_move.party_group, level.id, move_kind, add_grid_move.path,
    (last_square ->> 0)::integer, (last_square ->> 1)::integer,
    case when move_kind = 'step' then jsonb_array_length(add_grid_move.path) * level.feet else 0 end,
    coalesce(seconds, 0),
    private.grid_squares_union(add_grid_move.path, add_grid_move.explored)
  )
  returning * into found;
  if add_grid_move.sight is not null then
    if jsonb_typeof(add_grid_move.sight) <> 'object' or add_grid_move.sight - array['doors', 'rooms'] <> '{}'::jsonb then
      raise exception 'Those doors aren''t on this map.';
    end if;
    perform private.keep_sight(level, add_grid_move.party_group, add_grid_move.sight -> 'doors', add_grid_move.sight -> 'rooms', false);
  end if;
  return found;
end;
$$;
revoke execute on function private.add_grid_move(uuid, integer, uuid, text, jsonb, jsonb, jsonb) from public, anon, authenticated;

create function public.step_party(campaign uuid, party_group integer, grid uuid, path jsonb, explored jsonb default '[]'::jsonb, sight jsonb default null)
returns public.grid_moves
language sql security definer set search_path = '' as $$
  select * from private.add_grid_move(campaign, party_group, grid, 'step', path, explored, sight);
$$;
revoke execute on function public.step_party(uuid, integer, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.step_party(uuid, integer, uuid, jsonb, jsonb, jsonb) to authenticated, service_role;

create function public.place_party(campaign uuid, party_group integer, grid uuid, x integer, y integer, explored jsonb default '[]'::jsonb, sight jsonb default null)
returns public.grid_moves
language sql security definer set search_path = '' as $$
  select * from private.add_grid_move(campaign, party_group, grid, 'place', jsonb_build_array(jsonb_build_array(x, y)), explored, sight);
$$;
revoke execute on function public.place_party(uuid, integer, uuid, integer, integer, jsonb, jsonb) from public, anon;
grant execute on function public.place_party(uuid, integer, uuid, integer, integer, jsonb, jsonb) to authenticated, service_role;

-- The sight a part of a turn, or its arrival, brings: its `doors` and `rooms` as public.step_party takes them; null: none sent.
create function private.sight_of(part jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when part ?| array['doors', 'rooms'] then
    jsonb_build_object('doors', coalesce(part -> 'doors', '[]'::jsonb), 'rooms', coalesce(part -> 'rooms', '[]'::jsonb)) end;
$$;
revoke execute on function private.sight_of(jsonb) from public, anon;
grant execute on function private.sight_of(jsonb) to authenticated, service_role;

-- As in 20261226021552_m10_1790_group_plans.sql, plus: a part and its `arrives` also take
--   doors   the numbers of the doors in the group's sight where that walk (or the way) ends
--   rooms   [{ number, at }]: the rooms it entered on it
-- each kept with the move it came with, so the turn's Undo takes it back. Nobody walked: nothing new was seen.
create or replace function public.take_turn(campaign uuid, by_seconds bigint, plans jsonb, seen_version integer, rest jsonb default null, days jsonb default null)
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
      or part - array['group', 'walked', 'explored', 'doors', 'rooms', 'place', 'way', 'arrives'] <> '{}'::jsonb then
      raise exception 'That turn can''t be read.';
    end if;
    group_no := (part ->> 'group')::integer;
    walked := coalesce(part -> 'walked', '[]'::jsonb);
    if group_no = any (groups_done) or jsonb_typeof(walked) <> 'array'
      or (walked = '[]'::jsonb and (part ?| array['explored', 'doors', 'rooms'] or not part ? 'way'))
      or (part ? 'way' and (jsonb_typeof(part -> 'way') <> 'string' or coalesce(part ->> 'place', '') = ''))
      or (part ? 'arrives' and (
        not part ? 'way' or jsonb_typeof(part -> 'arrives') <> 'object'
        or (part -> 'arrives') - array['grid', 'at', 'explored', 'doors', 'rooms'] <> '{}'::jsonb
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
      perform public.step_party(take_turn.campaign, group_no, plan.grid_id, walked, coalesce(part -> 'explored', '[]'::jsonb),
        private.sight_of(part));
    end if;
    if part ? 'arrives' then
      perform public.step_party(take_turn.campaign, group_no, (part #>> '{arrives,grid}')::uuid,
        jsonb_build_array(part #> '{arrives,at}'), coalesce(part #> '{arrives,explored}', '[]'::jsonb),
        private.sight_of(part -> 'arrives'));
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

-- 5. The whole level is a list of squares ------------------------------------------------------------------------------

-- As in 20261211180000_dm_c_955_dungeon_maps.sql, plus: a row with no squares never comes live again (the Undo of an old
-- Hide again), for it shows the rooms behind secret doors too.
create or replace function private.grid_reveal_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.hidden := false;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.grid_id is distinct from old.grid_id
    or new.label is distinct from old.label or new.squares is distinct from old.squares
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and (new.undone <> old.undone or (old.hidden and not new.hidden)) then
    raise exception 'That can''t be changed.';
  end if;
  if new.squares is null and not new.hidden and not new.undone and (old.hidden or old.undone) then
    raise exception 'That level was shown before its secret doors were kept hidden. Show it again on the map.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- As in 20261211180000_dm_c_955_dungeon_maps.sql, but the squares are always given, and each door on them is kept as it
-- stands now, for a group that never had it in sight.
create or replace function public.reveal_grid(grid uuid, label text default null, squares jsonb default null)
returns public.grid_reveals
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('grid_reveals');
  level public.level_grids;
  named text := nullif(left(private.stock_trim(coalesce(reveal_grid.label, '')), 200), '');
  outline jsonb;
  found public.grid_reveals;
begin
  if made is not null then
    select * into found from public.grid_reveals r where r.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into level from public.level_grids g where g.id = reveal_grid.grid;
  if (select auth.uid()) is null or level.id is null or not private.is_gm(level.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if level.replaced or level.undone then
    raise exception 'That map has changed since.';
  end if;
  if jsonb_typeof(reveal_grid.squares) is distinct from 'array' or jsonb_array_length(reveal_grid.squares) = 0
    or not private.grid_squares_ok(reveal_grid.squares, level.width, level.height, 20000) then
    raise exception 'Those squares aren''t on this map.';
  end if;
  outline := private.grid_squares_union(reveal_grid.squares, null);
  if exists (
    select 1 from public.grid_reveals r where r.grid_id = level.id and not r.hidden and not r.undone and r.squares = outline
  ) then
    raise exception 'That room is shown already.';
  end if;
  insert into public.grid_reveals (campaign_id, grid_id, label, squares)
  values (level.campaign_id, level.id, named, outline)
  returning * into found;
  perform private.keep_sight(level, null, (
    select coalesce(jsonb_agg(n - 1), '[]'::jsonb) from jsonb_array_elements(level.doors) with ordinality d(door, n)
    where exists (
      select 1 from jsonb_array_elements(d.door -> 'squares') s
      where private.grid_key(s) in (select private.grid_key(o) from jsonb_array_elements(outline) o)
    )
  ), null, false);
  return found;
end;
$$;

-- The levels shown whole before: hidden, as the GM's own Hide does, so that the painted copies are held back with them.
-- Not logged (nobody did it); a retired campaign's too.
create function private.hide_whole_levels() returns void
language sql security definer set search_path = '' as $$
  update public.grid_reveals r set hidden = true where r.squares is null and not r.hidden and not r.undone;
$$;
revoke execute on function private.hide_whole_levels() from public, anon, authenticated;
alter table public.grid_reveals disable trigger refuse_when_retired;
alter table public.assets disable trigger refuse_when_retired;
alter table public.grid_reveals disable trigger log_change;
select private.hide_whole_levels();
set constraints all immediate;
alter table public.grid_reveals enable trigger log_change;
alter table public.grid_reveals enable trigger refuse_when_retired;
alter table public.assets enable trigger refuse_when_retired;

-- 6. What players read -------------------------------------------------------------------------------------------------

-- A door as the walls beside it would be kept: its line cut at every grid line it crosses, each piece with the squares it
-- touches (the app's `wallPieces`, src/modules/expedition/levelFile.ts, in the same double arithmetic).
create function private.door_wall_pieces(door jsonb, width integer, height integer) returns setof jsonb
language plpgsql immutable set search_path = '' as $$
declare
  eps constant float8 := 1e-9;
  x0 float8; y0 float8; dx float8; dy float8; mx float8; my float8;
  cuts float8[];
  squares jsonb;
begin
  for i in 1 .. jsonb_array_length(door -> 'line') - 1 loop
    x0 := (door #>> array['line', (i - 1)::text, '0'])::float8;
    y0 := (door #>> array['line', (i - 1)::text, '1'])::float8;
    dx := (door #>> array['line', i::text, '0'])::float8 - x0;
    dy := (door #>> array['line', i::text, '1'])::float8 - y0;
    continue when abs(dx) < eps and abs(dy) < eps;
    select array_agg(t order by t) into cuts from (
      select 0::float8 as t
      union all select 1
      union all
      select (k - x0) / dx from generate_series(floor(least(x0, x0 + dx))::integer + 1, ceil(greatest(x0, x0 + dx))::integer) k
      where abs(dx) >= eps and k > least(x0, x0 + dx) + eps and k < greatest(x0, x0 + dx) - eps
      union all
      select (k - y0) / dy from generate_series(floor(least(y0, y0 + dy))::integer + 1, ceil(greatest(y0, y0 + dy))::integer) k
      where abs(dy) >= eps and k > least(y0, y0 + dy) + eps and k < greatest(y0, y0 + dy) - eps
    ) q;
    for j in 2 .. array_length(cuts, 1) loop
      continue when cuts[j] - cuts[j - 1] <= eps;
      mx := (x0 + dx * cuts[j - 1] + (x0 + dx * cuts[j])) / 2;
      my := (y0 + dy * cuts[j - 1] + (y0 + dy * cuts[j])) / 2;
      select jsonb_agg(jsonb_build_array(c, r) order by c, r) into squares
      from generate_series(case when abs(mx - round(mx)) < eps then round(mx)::integer - 1 else floor(mx)::integer end,
          case when abs(mx - round(mx)) < eps then round(mx)::integer else floor(mx)::integer end) c,
        generate_series(case when abs(my - round(my)) < eps then round(my)::integer - 1 else floor(my)::integer end,
          case when abs(my - round(my)) < eps then round(my)::integer else floor(my)::integer end) r
      where c between 0 and door_wall_pieces.width - 1 and r between 0 and door_wall_pieces.height - 1;
      if squares is not null then
        return next jsonb_build_object(
          'line', jsonb_build_array(jsonb_build_array(x0 + dx * cuts[j - 1], y0 + dy * cuts[j - 1]), jsonb_build_array(x0 + dx * cuts[j], y0 + dy * cuts[j])),
          'squares', squares);
      end if;
    end loop;
  end loop;
end;
$$;
revoke execute on function private.door_wall_pieces(jsonb, integer, integer) from public, anon, authenticated;

-- Walls as players are sent them: pieces of one straight line on the same squares that touch or overlap become one, each
-- written from its lower end, to a millionth of a square, in the order of its numbers. So a wall that a hidden door closes
-- can't be told from a plain one: not by where it is cut, by a piece laid on another, or by its place in the list.
create function private.walls_joined(walls jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  with ends as (
    select least(a, b) as lo, greatest(a, b) as hi, squares
    from (
      select array[round((w #>> '{line,0,0}')::numeric, 6), round((w #>> '{line,0,1}')::numeric, 6)] as a,
        array[round((w #>> '{line,1,0}')::numeric, 6), round((w #>> '{line,1,1}')::numeric, 6)] as b,
        (select jsonb_agg(q order by q) from jsonb_array_elements(w -> 'squares') q) as squares
      from jsonb_array_elements(walls) w
    ) e
    where a <> b
  ),
  -- The line each lies on: its direction (x grows, or y where x does not), and how far it passes from the corner.
  placed as (
    select lo, hi, squares, round(dx / len, 4) as ux, round(dy / len, 4) as uy, round((lo[1] * dy - lo[2] * dx) / len, 4) as off
    from (select *, hi[1] - lo[1] as dx, hi[2] - lo[2] as dy, sqrt((hi[1] - lo[1]) ^ 2 + (hi[2] - lo[2]) ^ 2) as len from ends) v
  ),
  marked as (
    select *, case when lo <= max(hi) over (partition by squares, ux, uy, off order by lo, hi rows between unbounded preceding and 1 preceding)
      then 0 else 1 end as starts
    from placed
  ),
  runs as (select *, sum(starts) over (partition by squares, ux, uy, off order by lo, hi rows unbounded preceding) as run from marked),
  joined as (select squares, min(lo) as lo, max(hi) as hi from runs group by squares, ux, uy, off, run)
  select coalesce(jsonb_agg(jsonb_build_object(
      'line', jsonb_build_array(jsonb_build_array(trim_scale(lo[1]), trim_scale(lo[2])), jsonb_build_array(trim_scale(hi[1]), trim_scale(hi[2]))),
      'squares', squares
    ) order by lo, hi, squares), '[]'::jsonb)
  from joined;
$$;
revoke execute on function private.walls_joined(jsonb) from public, anon, authenticated;

-- As in 20261218110000_ho2_dm_copy_per_group.sql, but:
--   * no `whole`: a level shown whole is a list of squares like any other;
--   * a hidden door is left out of `doors` and reads as part of the wall beside it; on a level
--     whose hidden ways the GM's device has not looked at yet every door does, and its painted copies are held back;
--   * `looks`: each door touching what they know, open or shut as their group last had it in sight (else as the GM showed
--     it, else shut); empty until the level's ties are sent. A secret door that was found is one of them;
--   * `rooms`: the number of each room their group entered, and the square it stands on.
create or replace function public.level_for_players(grid uuid, party_group integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  level public.level_grids;
  groups integer[];
  seen jsonb;
  seen_keys text[];
  copies jsonb;
  unsafe boolean;
  tied boolean;
  hid integer[];
begin
  select * into level from public.level_grids g where g.id = level_for_players.grid;
  if level.id is null or not private.grid_known(level, level_for_players.party_group) then
    return null;
  end if;
  groups := array(select private.grid_readers_groups(level.campaign_id, level_for_players.party_group));
  unsafe := private.level_unsafe(level);
  tied := exists (select 1 from public.level_door_ties t where t.grid_id = level.id);
  hid := case when unsafe then array(select generate_series(0, jsonb_array_length(level.doors) - 1)) else private.hidden_doors(level) end;
  select coalesce(jsonb_agg(jsonb_build_array(c, r) order by r, c), '[]'::jsonb) into seen
  from (
    select distinct (s ->> 0)::integer as c, (s ->> 1)::integer as r
    from (
      select m.explored as squares from public.grid_moves m
      where m.grid_id = level.id and not m.undone and m.group_number = any (groups)
      union all
      select r.squares from public.grid_reveals r
      where r.grid_id = level.id and r.squares is not null and not r.hidden and not r.undone
    ) lists, jsonb_array_elements(lists.squares) s
  ) q;
  select coalesce(array_agg(private.grid_key(s)), '{}') into seen_keys from jsonb_array_elements(seen) s;
  -- Each of the reader's groups' own copy, shown or held back (HO-2).
  select coalesce(jsonb_agg(jsonb_build_object(
      'group', v.group_number,
      'view', case when a.visibility <> 'gm' and not unsafe then a.id end,
      'held', a.visibility = 'gm' or unsafe
    ) order by v.group_number), '[]'::jsonb) into copies
  from public.level_grid_views v
  join public.assets a on a.id = v.asset_id
  where v.grid_id = level.id and not v.undone and v.group_number = any (groups);
  return jsonb_build_object(
    'grid', level.id,
    'place', level.place_id,
    'width', level.width,
    'height', level.height,
    'feet', level.feet,
    'pixels', level.pixels,
    'view', copies -> 0 -> 'view',
    'held', coalesce((copies -> 0 -> 'held')::boolean, false),
    'views', copies,
    'squares', seen,
    'walls', (
      select private.walls_joined(coalesce(jsonb_agg(piece), '[]'::jsonb))
      from (
        select w as piece from jsonb_array_elements(level.walls) w
        union all
        select p from jsonb_array_elements(level.doors) with ordinality d(door, n), private.door_wall_pieces(d.door, level.width, level.height) p
        where n - 1 = any (hid)
      ) pieces
      where exists (select 1 from jsonb_array_elements(piece -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    'doors', (
      select coalesce(jsonb_agg(jsonb_build_object('line', d -> 'line', 'squares', d -> 'squares', 'closed', coalesce(d -> 'closed', 'true'::jsonb)) order by n), '[]'::jsonb)
      from jsonb_array_elements(level.doors) with ordinality as t(d, n)
      where coalesce(d -> 'secret', 'false'::jsonb) <> 'true'::jsonb and n - 1 <> all (hid)
        and exists (select 1 from jsonb_array_elements(d -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    'looks', (
      select coalesce(jsonb_agg(jsonb_build_object('line', d -> 'line', 'squares', d -> 'squares', 'open', private.door_look(level.id, (n - 1)::integer, groups)) order by n), '[]'::jsonb)
      from jsonb_array_elements(level.doors) with ordinality as t(d, n)
      where tied and n - 1 <> all (hid)
        and exists (select 1 from jsonb_array_elements(d -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    'rooms', (
      select coalesce(jsonb_agg(jsonb_build_object('number', number, 'at', at) order by number), '[]'::jsonb)
      from (
        select distinct on (r ->> 'number') r ->> 'number' as number, r -> 'at' as at
        from public.group_sights s, jsonb_array_elements(s.rooms) r
        where s.grid_id = level.id and not s.undone and s.group_number = any (groups)
        order by r ->> 'number', s.created_at desc, s.id desc
      ) entered
    ),
    'markers', (
      select coalesce(jsonb_agg(jsonb_build_object('group', newest.group_number, 'col', newest.at_col, 'row', newest.at_row) order by newest.group_number), '[]'::jsonb)
      from (
        select distinct on (m.group_number) m.group_number, m.grid_id, m.at_col, m.at_row
        from public.grid_moves m
        where m.campaign_id = level.campaign_id and not m.undone and m.group_number = any (groups)
        order by m.group_number, m.created_at desc, m.id desc
      ) newest
      where newest.grid_id = level.id
    )
  );
end;
$$;

-- 7. The log -----------------------------------------------------------------------------------------------------------
-- No new logged command: door.setState, way.reveal, party.step, party.place and map.reveal are logged already, and
-- public.undoable_makings holds each of them. map.sendDoors is unlogged.
