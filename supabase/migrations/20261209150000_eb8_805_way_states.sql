-- EB8 (ticket #805; docs/specs/encounter-loop-b.md, "A locked way", "A way that opens after an event" and
-- Implementation Decisions EB8; ruled elb-6 A and elb-7 A, docs/design/rulings/encounter-loop-b-a-2026-12-06.md; page
-- 69's finding 3): a way's state for the campaign. A locked way (the route's `locked`, G-173) stays open once the GM
-- answers Yes to "Do they get through?"; a way that opens after an event (the route's `onlyAfter`, G-177) is opened by
-- the GM's "Open the way". Until now nothing kept either: a lock was asked on every crossing, and such a way never
-- opened.
--   1. public.way_states: one row a way opened in a campaign, by its adventure pack and the route's pack id (never the
--      library row's id, so a pack updated in place keeps its doors): "open" for a locked way after Yes, "opened" for an
--      `onlyAfter` way after Open the way, and the words its line says (the lock's name, or where the way leads). The GM
--      alone reads the rows; players read only what the ways on send them (below). Written only by the two functions
--      here; an Undo marks a row undone, never removes it (hard rule 4). One standing row a way and state.
--   2. public.open_way(campaign, pack, route, label) (way.open): the GM's; refused for a route with no `onlyAfter`, and
--      for one open already. Undo marks the row undone: the way closes again.
--   3. public.move_between_places gains `open_route` and `open_label` (default null): a lock's Yes records the way open
--      in the move's own request (private.open_locked_way), so the move's one Undo puts the party back and locks it
--      again. A way open already writes nothing. The body is otherwise the newest copy's,
--      20261209120000_eb7_804_method_change.sql. The old signature is dropped first, so the app's call names one function.
--   4. public.campaign_ways_on(campaign, as_player): a route with `onlyAfter` (an object, read on the whole entry as the
--      app's readRoute reads it) is sent only once the GM has opened it in this campaign. Before, it was sent as any
--      route (07 told packs to mark it `hidden` too). A `hidden` route stays unsent, opened or not (critique finding 9
--      on page 69: a secret way stays `hidden` in the pack). Nothing of a lock is sent: no key, no note, no state. The
--      body is otherwise the newest copy's, 20261206234000_perf_723_ticks_and_scene_read.sql, same columns and grants.
--   5. The command's logged_commands row (way.open, Simple, the GM's), its making in undoable_makings, the table in
--      undoable_tables, and the campaign's tick on the table (as perf_723 put one on every table with a campaign_id).
-- builds on: public.move_between_places from 20261209120000_eb7_804_method_change.sql
-- builds on: public.campaign_ways_on from 20261206234000_perf_723_ticks_and_scene_read.sql
-- Adds one table with its rules, policies and triggers, three functions, and rows in logged_commands, undoable_makings
-- and undoable_tables; replaces two functions. Drops, renames and deletes no data; no existing row is changed.

-- 1. A way's state ---------------------------------------------------------------------------------------------------

create table public.way_states (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The adventure pack the route is in, and the route's own id in it (07 routes, `id`).
  pack_id uuid not null,
  route_entry_id text not null check (length(btrim(route_entry_id)) between 1 and 200),
  -- open: a locked way the GM let them through (elb-6 A). opened: an `onlyAfter` way the GM opened (elb-7 A).
  state text not null check (state in ('open', 'opened')),
  -- What the GM's line says: the lock's name ("the strongroom door"), or where the way leads ("5. The Reed Gate").
  label text check (label is null or length(btrim(label)) between 1 and 200),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One standing row a way and state (an Undo frees it again).
create unique index way_states_one_a_way on public.way_states (campaign_id, pack_id, route_entry_id, state) where not undone;

alter table public.way_states enable row level security;
grant select, update on public.way_states to authenticated;
grant select, insert, update, delete on public.way_states to service_role;

-- The GM's alone: players learn of an opened way only from their ways on, and of a lock nothing (dp-5).
create policy "way states: the GM reads" on public.way_states
  for select to authenticated using (private.is_gm(campaign_id));
-- An undo by the GM (the log's undo runs as the person undoing and marks the row undone).
create policy "way states: an undo by the GM" on public.way_states
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Written only by the functions below (and marked undone by an undo): nothing changes after it but that mark.
create function private.way_state_rules() returns trigger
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
    or new.route_entry_id is distinct from old.route_entry_id or new.state is distinct from old.state
    or new.label is distinct from old.label or new.created_by is distinct from old.created_by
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
revoke execute on function private.way_state_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.check_dismissals_by_functions): a direct write through the API is refused
-- unless it is an undo putting things back; the functions below run as the database, so their inserts pass.
create function private.way_states_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.way_states
  for each row execute function private.check_copy_version();
-- The guard's update half skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger way_state_rules before update on public.way_states for each row
  when (not private.gone_account_cleared('public.way_states', to_jsonb(old), to_jsonb(new))) execute function private.way_state_rules();
create trigger way_state_rules_on_insert before insert on public.way_states
  for each row execute function private.way_state_rules();
create trigger way_states_by_functions before insert or update on public.way_states
  for each row execute function private.way_states_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.way_states
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.way_states
  for each row execute function private.log_change();
-- The campaign's tick (perf_723): the players' ways on change when a way opens or closes again.
create constraint trigger tick_campaign after insert or update or delete on public.way_states
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('way_states');

-- The whole of a route of an adventure pack, its GM-only part included, as the app's readers read it; null when the
-- pack has no route by that id.
create function private.route_whole(pack uuid, route text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select e.data || coalesce(s.data, '{}'::jsonb)
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  where e.pack_id = pack and e.kind = 'route' and e.pack_entry_id = route
  order by e.id
  limit 1;
$$;
revoke execute on function private.route_whole(uuid, text) from public, anon, authenticated;

-- 2. Open the way ----------------------------------------------------------------------------------------------------

-- way.open: the GM opens a way that waits for an event (`onlyAfter`; elb-7 A). `label` is where it leads, as the GM's
-- row names it ("5. The Reed Gate"), for the line. Refused (42501) for anyone but the campaign's GM. A repeat of the
-- request gives back its row.
create function public.open_way(campaign uuid, pack uuid, route text, label text default null) returns public.way_states
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('way_states');
  route_said text := btrim(coalesce(open_way.route, ''));
  named text := nullif(left(btrim(coalesce(open_way.label, '')), 200), '');
  whole jsonb;
  found public.way_states;
begin
  if made is not null then
    select * into found from public.way_states w where w.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(open_way.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = open_way.campaign and cp.pack_id = open_way.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  if route_said = '' or length(route_said) > 200 then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  whole := private.route_whole(open_way.pack, route_said);
  if whole is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if coalesce(jsonb_typeof(whole -> 'onlyAfter'), '') <> 'object' then
    raise exception 'That way doesn''t wait to be opened.';
  end if;
  if exists (
    select 1 from public.way_states w
    where w.campaign_id = open_way.campaign and w.pack_id = open_way.pack and w.route_entry_id = route_said
      and w.state = 'opened' and not w.undone
  ) then
    raise exception 'That way is open already.';
  end if;
  insert into public.way_states (campaign_id, pack_id, route_entry_id, state, label)
  values (open_way.campaign, open_way.pack, route_said, 'opened', named)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.open_way(uuid, uuid, text, text) from public, anon;
grant execute on function public.open_way(uuid, uuid, text, text) to authenticated, service_role;

-- A lock's Yes, inside Move on's request (below): the locked way to `place` stays open for the campaign. Its pack is
-- the place's. A way open already writes nothing. Security definer, so its insert passes the table's guard; it checks
-- the GM itself.
create function private.open_locked_way(campaign uuid, place uuid, route text, label text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  route_said text := btrim(coalesce(open_locked_way.route, ''));
  named text := nullif(left(btrim(coalesce(open_locked_way.label, '')), 200), '');
  pack uuid;
  whole jsonb;
begin
  if not private.is_gm(open_locked_way.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select p.pack_id into pack from public.places p where p.id = open_locked_way.place and p.campaign_id = open_locked_way.campaign;
  if pack is null or route_said = '' or length(route_said) > 200 then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  whole := private.route_whole(pack, route_said);
  if whole is null then
    raise exception 'That isn''t a way of this adventure.';
  end if;
  if coalesce(jsonb_typeof(whole -> 'locked'), '') <> 'object' then
    raise exception 'That way has no lock.';
  end if;
  if exists (
    select 1 from public.way_states w
    where w.campaign_id = open_locked_way.campaign and w.pack_id = pack and w.route_entry_id = route_said
      and w.state = 'open' and not w.undone
  ) then
    return;
  end if;
  insert into public.way_states (campaign_id, pack_id, route_entry_id, state, label)
  values (open_locked_way.campaign, pack, route_said, 'open', named);
end;
$$;
revoke execute on function private.open_locked_way(uuid, uuid, text, text) from public, anon;
grant execute on function private.open_locked_way(uuid, uuid, text, text) to authenticated, service_role;

-- 3. Move on, with a lock's Yes ---------------------------------------------------------------------------------------

drop function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text);

-- Move on (place.moveOn): the party goes to `place` and the clock moves on `by_seconds` (the way's `turns`, in this
-- campaign's seconds, as Advance by… sends them: exactly its turns at the campaign's turn length), in one request. `way_by` and `way_name` are the way the GM picked
-- (for the log line); `rest` is Advance by…'s (the open rest flows' answers, or null); `mode_id` (EB7) the method of
-- the Area the party crosses into, when it differs from the expedition's (null: no crossing); `open_route` (EB8) the
-- pack id of a locked route the GM let them through, and `open_label` the lock's name for the line (null: no lock).
-- Refused from an old copy of the clock (`seen_version`), and then nothing moves; a repeat of the same request gives
-- back what the first made.
-- Returns {"visit": the new group_places row, "clock": the clock, "back_shown": how many pieces came back shown}.
-- Security invoker: the GM's rules, and those of the functions it calls.
create function public.move_between_places(campaign uuid, place uuid, turns integer, by_seconds bigint,
  way_by text default null, way_name text default null, seen_version integer default null, rest jsonb default null,
  mode_id text default null, open_route text default null, open_label text default null)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('group_places');
  visit public.group_places;
  was public.group_places;
  clock public.campaign_clocks;
  back_shown integer := 0;
  turn_minutes text;
  turn_seconds bigint;
begin
  if made is not null then
    select * into visit from public.group_places gp where gp.id = made;
    select * into clock from public.campaign_clocks c where c.campaign_id = campaign;
    select count(*) into back_shown from public.piece_shows s where s.group_place_id = made and s.shown and not s.undone;
    return jsonb_build_object('visit', to_jsonb(visit), 'clock', to_jsonb(clock), 'back_shown', back_shown);
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- No split party in this cut: someone in play is in a group other than the party's own.
  if exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = campaign and m.group_number <> 1 and a.approval = 'approved' and a.status = 'active'
  ) then
    raise exception 'Join the party up first: for now a move between linked places takes the whole party.';
  end if;
  if turns is null or turns < 1 or turns > 1000 then
    raise exception 'A move takes a whole number of turns, from 1 to 1000.';
  end if;
  if by_seconds is null or by_seconds < 1 then
    raise exception 'Move the clock on by a whole amount above 0.';
  end if;
  -- The line says "N turns" and the clock moves by_seconds: they must be the same length of time. A turn is the
  -- campaign's (settings, time.turnMinutes; 10 minutes without one, as private.campaign_units reads it).
  select c.settings #>> '{time,turnMinutes}' into turn_minutes from public.campaigns c where c.id = campaign;
  turn_seconds := (case when turn_minutes ~ '^[0-9]{1,6}$' and turn_minutes::integer > 0 then turn_minutes::integer else 10 end) * 60;
  if by_seconds <> turns::bigint * turn_seconds then
    raise exception 'That time doesn''t match the turns: a turn is % minutes in this campaign.', turn_seconds / 60;
  end if;
  if length(trim(coalesce(way_by, ''))) > 60 then
    raise exception 'A way''s id is at most 60 characters.';
  end if;
  if length(trim(coalesce(way_name, ''))) > 200 then
    raise exception 'A way''s name is at most 200 characters.';
  end if;
  -- The place first (the GM, an expedition under way, a place of this campaign), then its record, then the clock
  -- with everything Advance by… does, then the crossing's method (its count starts where the party arrives), then the
  -- lock left open (EB8). Any refusal undoes the whole request.
  perform private.place_in_campaign(campaign, place);
  was := private.current_group_place(campaign, 1);
  visit := private.move_group_to(campaign, 1, place);
  perform private.record_place_move(visit.id, was.id, way_by, way_name, turns, by_seconds);
  clock := public.advance_clock(campaign, by_seconds, seen_version, rest);
  back_shown := public.back_at_place(visit.id);
  if length(trim(coalesce(mode_id, ''))) > 0 then
    perform public.change_expedition_method(visit.expedition_id, mode_id);
  end if;
  if length(trim(coalesce(open_route, ''))) > 0 then
    perform private.open_locked_way(campaign, place, open_route, open_label);
  end if;
  return jsonb_build_object('visit', to_jsonb(visit), 'clock', to_jsonb(clock), 'back_shown', back_shown);
end;
$$;
revoke execute on function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text) from public, anon;
grant execute on function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text) to authenticated, service_role;

-- 4. The players' ways on: an `onlyAfter` way once opened -------------------------------------------------------------

-- builds on: public.campaign_ways_on from 20261206234000_perf_723_ticks_and_scene_read.sql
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
  where g.campaign_id = campaign
    -- With nobody named: the GM every group, a player their own groups, as before. With a player named: only the
    -- campaign's GM, for that player's groups (private.group_read_as, C15f).
    and case
      when as_player is null then private.is_gm(campaign) or private.in_my_group(campaign, g.number)
      else private.group_read_as(campaign, g.number, as_player)
    end
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    and coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    -- EB8 (elb-7 A): an `onlyAfter` route only once opened; a `hidden` one stays unsent, opened or not (the filter above).
    and only_after.is_open
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
revoke execute on function public.campaign_ways_on(uuid, uuid) from public, anon;
grant execute on function public.campaign_ways_on(uuid, uuid) to authenticated, service_role;

-- 5. The command ----------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('way.open', 'simple', true);
insert into public.undoable_makings (name) values ('way.open');
