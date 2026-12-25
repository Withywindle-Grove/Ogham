-- Opening a place in a town opens the town, and nothing more of it (#2098; review finding 2, ruled B).
-- The first place the GM shows in a town shows the town too. Until now the tap did that by marking the town's
-- description as shown, and a town with no description could not be opened. Now the visit says it by itself:
--   1. public.group_places.town_shown_at: when the town was opened on this visit by its first place (null: not so).
--      A group split off there keeps it, and when its members came to the place (came_at).
--   2. public.show_town_place writes the town's list and opens the town with it, both or neither, and only when players
--      do not see the town yet.
--   3. private.town_open counts it, and private.visit_shown says the same as town_open of a town, so that every read
--      that asks whether a place is shown to a group gives one answer.
-- Adds two columns that may be null; drops, renames and deletes nothing, and changes no stored row: what a tap marked as
-- shown before stays.

alter table public.group_places add column town_shown_at timestamptz, add column came_at timestamptz;
comment on column public.group_places.town_shown_at is 'When the first place in this town shown to players opened the town on this visit; null: it did not. The GM''s, like the row.';
comment on column public.group_places.came_at is 'When the members came to this place, on a row made because they split off there; null: when the row was made.';

-- The town is open to the group on this visit: a piece of it is shown or its first place opened it, on this visit or on
-- one before it, by any group, when the members came: a group split off in a closed town did not come to it anew.
-- builds on: private.town_open from 20261226021639_scene_2019_return_visits.sql
create or replace function private.town_open(visit public.group_places) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_places b
    join public.expeditions x on x.id = b.expedition_id
    cross join lateral (select coalesce(visit.came_at, visit.created_at) as at) came
    where b.campaign_id = visit.campaign_id and b.place_id = visit.place_id
      and (b.id = visit.id or (not b.undone and not x.undone and b.created_at < came.at))
      and ((b.town_shown_at is not null and (b.id = visit.id or b.town_shown_at <= came.at)) or exists (
        select 1 from public.piece_shows s
        join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
        where s.group_place_id = b.id and s.shown and not s.undone and (b.id = visit.id or s.shown_at <= came.at)
      ))
  );
$$;

-- A place is shown on a visit: a piece of it is, or it is a town and open.
-- builds on: private.visit_shown from 20261113120000_dec_7_3_place_check_and_rules.sql
create or replace function private.visit_shown(visit uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.piece_shows s
    join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
    where s.group_place_id = visit and s.shown and not s.undone
  ) or exists (
    select 1 from public.group_places gp
    join public.places p on p.id = gp.place_id and (p.safety is not null or p.settlement is not null)
    where gp.id = visit and private.town_open(gp)
  );
$$;

-- A place in town shown to players at the group's visit (town.showPlace and a part's eye): the town's list as it is now,
-- and the town opened with it when players do not see it yet, both or neither. The GM. Answers the town's row and
-- whether this tap opened it.
create function public.show_town_place(visit uuid, list jsonb, seen_version integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  here public.group_places;
  town public.places;
  opened boolean := false;
begin
  select * into here from public.group_places gp where gp.id = visit for update;
  if here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  update public.places p set town = list, version = seen_version where p.id = here.place_id and not p.undone returning * into town;
  if town.id is null or (town.safety is null and town.settlement is null) then
    raise exception 'That place isn''t a town.';
  end if;
  -- Open already: nothing more to do, on a visit that has ended too.
  if private.repeated_request('group_places', here.id) then
    opened := true;
  elsif not private.town_open(here) then
    if here.undone or here.moved_on or (private.current_group_place(here.campaign_id, here.group_number)).id is distinct from here.id then
      raise exception 'That group has moved on from there.';
    end if;
    update public.group_places gp set town_shown_at = now() where gp.id = here.id;
    opened := true;
  end if;
  return jsonb_build_object('town', to_jsonb(town), 'opened', opened);
end;
$$;
revoke execute on function public.show_town_place(uuid, jsonb, integer) from public, anon;
grant execute on function public.show_town_place(uuid, jsonb, integer) to authenticated, service_role;

-- A split keeps what its members saw: an open town stays open and a closed one closed, whatever another group was
-- shown there; also in a used group number whose last place is that town.
-- builds on: private.follow_into_group from 20261102100000_m5b_g2_place_pieces.sql
create or replace function private.follow_into_group() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  was public.group_places;
  there public.group_places;
  trip uuid;
  visit uuid;
begin
  if new.group_number = old.group_number or nullif(current_setting('grimoire.reverting', true), '') is not null then
    return null;
  end if;
  if exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = new.campaign_id and m.group_number = new.group_number and m.actor_id <> new.actor_id
      and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select x.id into trip from public.expeditions x where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone;
  if trip is null then
    return null;
  end if;
  was := private.current_group_place(new.campaign_id, old.group_number);
  there := private.current_group_place(new.campaign_id, new.group_number);
  if (there.id is null and was.id is null)
    or (there.id is not null and there.place_id is not distinct from was.place_id and there.shown = coalesce(was.shown, false)
      and private.shown_pieces(there.id) = private.shown_pieces(was.id)
      and private.visit_shown(there.id) = private.visit_shown(was.id)) then
    return null;
  end if;
  if there.id is not null then
    update public.group_places gp set moved_on = true where gp.id = there.id;
  end if;
  insert into public.group_places (campaign_id, expedition_id, group_number, place_id, shown, town_shown_at, came_at)
  values (new.campaign_id, trip, new.group_number, was.place_id, coalesce(was.shown, false), was.town_shown_at, coalesce(was.came_at, was.created_at))
  returning id into visit;
  if was.id is not null then
    insert into public.piece_shows (campaign_id, group_place_id, piece_id, group_number, shown, shown_at)
    select new.campaign_id, visit, s.piece_id, new.group_number, true, s.shown_at
    from public.piece_shows s
    join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
    where s.group_place_id = was.id and s.shown and not s.undone
    order by s.shown_at, s.id;
  end if;
  return null;
end;
$$;

-- Undo of an arrival works after a tap opened the town there, as it did when the tap marked a piece: the mark goes with
-- the visit.
-- builds on: private.undo_check_made from 20261124140000_account_deletion_keeps_calls.sql
create or replace function private.undo_check_made(change public.events) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  current_row jsonb;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  execute format('select to_jsonb(t) from public.%I t where t.id = $1 for update', change.target_table)
    into current_row using change.target_id;
  if current_row is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (current_row ->> 'undone')::boolean then
    raise exception 'That was already undone.';
  end if;
  if current_row ->> 'ended_at' is not null then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if exists (
    select 1 from public.events l
    where l.campaign_id = change.campaign_id and l.target_table = change.target_table and l.target_id = change.target_id
      and l.seq > change.seq and l.reverts_event_id is null
      and (change.request_id is null or l.request_id is distinct from change.request_id)
      and not exists (select 1 from public.events r where r.reverts_event_id = l.id)
      and not private.is_gone_account_line(l)
      and not (l.target_table = 'group_places' and l.before is not null and l.after ? 'town_shown_at')
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
end;
$$;

-- And the tap can be undone after its visit was: the place in town closes, and the mark of the undone visit goes.
-- builds on: private.group_place_rules from 20261031170000_m5_places_messages.sql
create or replace function private.group_place_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.expeditions x where x.id = new.expedition_id and x.campaign_id = new.campaign_id) then
      raise exception 'That expedition isn''t in this campaign.';
    end if;
    if new.place_id is not null and not exists (select 1 from public.places p where p.id = new.place_id and p.campaign_id = new.campaign_id) then
      raise exception 'That place isn''t in this campaign.';
    end if;
    new.undone := false;
    new.moved_on := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if old.undone and new.town_shown_at is not distinct from old.town_shown_at then
    raise exception 'That place was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.group_number is distinct from old.group_number or new.place_id is distinct from old.place_id
    or new.created_by is distinct from old.created_by then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- The group's signal: a town opened or closed, and an open town entered or left.
-- builds on: private.tick_group_place_signal from 20261102100000_m5b_g2_place_pieces.sql
create or replace function private.tick_group_place_signal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and (new.shown or private.visit_shown(new.id)))
    or (tg_op = 'UPDATE' and (
      old.shown is distinct from new.shown
      or old.town_shown_at is distinct from new.town_shown_at
      or ((old.shown or private.visit_shown(old.id))
        and (old.moved_on is distinct from new.moved_on or old.undone is distinct from new.undone)))) then
    perform private.tick_group(new.campaign_id, new.group_number);
  end if;
  return null;
end;
$$;

-- The three reads that asked it by themselves ask private.visit_shown now.
-- builds on: private.entering_name_for_players from 20261216220000_fix_1302c_entering_name_blank.sql
create or replace function private.entering_name_for_players(campaign uuid, group_no integer, place uuid, place_name text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  which uuid := place;
  said text;
begin
  if which is null then
    if place_name is null or length(trim(place_name)) = 0 then
      return null;
    end if;
    select p.id into which from public.places p
    where p.campaign_id = campaign and lower(p.name) = lower(trim(place_name)) and not p.undone and p.pack_entry_id is null
    limit 1;
    if which is null then
      select min(p.id::text)::uuid into which from public.places p
      where p.campaign_id = campaign and lower(p.name) = lower(trim(place_name)) and not p.undone and p.pack_entry_id is not null
      having count(*) = 1;
    end if;
  end if;
  if which is null then
    return null;
  end if;
  select nullif(private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), '') into said
  from public.places p
  where p.id = which and p.campaign_id = campaign and not p.undone
    and exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      where gp.place_id = p.id and gp.campaign_id = campaign and gp.group_number = group_no and not gp.undone
        and private.visit_shown(gp.id)
    );
  return said;
end;
$$;

-- builds on: private.place_name_for_me from 20261216210000_fix_1302b_more_place_names_plain.sql
create or replace function private.place_name_for_me(campaign uuid, place uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when private.is_gm(campaign) then p.name
    when exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      where gp.campaign_id = campaign and gp.place_id = p.id and not gp.undone and private.in_my_group(campaign, gp.group_number)
        and private.visit_shown(gp.id)
    ) then private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))
  end
  from public.places p
  where p.id = place and p.campaign_id = campaign and not p.undone;
$$;

-- builds on: public.campaign_ways_on from 20261226021631_ways_2086_switched_off.sql
create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
  ),
  -- The campaign's choices, settled once (#2086).
  choices as materialized (
    select private.choices_in_play(campaign) as settled
  )
  select g.number, r.id, far.id, case when far.id is not null then private.plain_link_text(coalesce(nullif(far.players_name, ''), far.name)) end,
    -- The part players may read, not the whole route: a `travel` the pack keeps for the GM is never sent (#2025).
    private.route_ways(r.data -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
    not reach.known,
    -- The Area's players' name (#122's ⚑ 1): only for a way that does not lead elsewhere, only for an Area or a place
    -- the group has explored (far_area), and only a name given for players; never the Area's own name.
    private.plain_link_text(case when reach.known and far_in.container <> '' and far_area.nameable then coalesce(
      (select nullif(btrim(a.players_name, E' \t\n\r'), '') from made a
       where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
       order by (a.pack_entry_id = far_in.container) desc, a.created_at, a.id
       limit 1),
      (select case when jsonb_typeof(ae.data #> '{playerView,name}') = 'string'
         then nullif(left(btrim(ae.data #>> '{playerView,name}', E' \t\n\r'), 200), '') end
       from public.library_entries ae
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container
         and not private.named_in_doubt(g.campaign_id, ae.pack_id, ae.pack_entry_id))
    ) end)
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join made here on here.id = gp.place_id and not here.undone
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, -- btrim-ok: copied unchanged from 20261216210000_fix_1302b_more_place_names_plain.sql.
    btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends -- btrim-ok: copied unchanged from 20261216210000_fix_1302b_more_place_names_plain.sql.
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
      where v.campaign_id = g.campaign_id and v.place_id = here.id and v.group_number = g.number and not v.undone
        and private.visit_shown(v.id)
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
        where v.campaign_id = g.campaign_id and v.place_id = m.id and v.group_number = g.number and not v.undone
          and private.visit_shown(v.id)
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
      where a.pack_id = here.pack_id and a.entry_now = far_in.container and not a.undone
        and private.visit_shown(v.id)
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
  -- open only once the GM has opened it in this campaign (way_states, "opened", not undone; through a rename, #1822);
  -- any other route is as before.
  cross join lateral (
    select coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') <> 'object'
      or private.way_state_kept(g.campaign_id, here.pack_id, r.pack_entry_id, 'opened') as is_open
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
  -- DT3 (#944, way.reveal): whether the GM has shown this `hidden` route in this campaign (way_reveals, shown, not
  -- undone; through a rename, #1822).
  cross join lateral (
    select private.way_shown(g.campaign_id, here.pack_id, r.pack_entry_id) as is_shown
  ) revealed
  -- Whether the place the group is at is itself off in the campaign (#2086): it then keeps all its ways. A place whose entry
  -- is not found is not, nor is one that only may be off.
  cross join lateral (
    select coalesce((select not private.entry_in_play(g.campaign_id, n.id, (select c.settled from choices c), false, true) from private.location_now(here.pack_id, here.pack_entry_id) n), false) as is_off
  ) here_off
  where g.campaign_id = campaign
    -- With nobody named: the GM every group, a player their own groups, as before. With a player named: only the
    -- campaign's GM, for that player's groups (private.group_read_as, C15f).
    and case
      when as_player is null then private.is_gm(campaign) or private.in_my_group(campaign, g.number)
      else private.group_read_as(campaign, g.number, as_player)
    end
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    -- #805's ⚑ 1, ruled A: a hidden route is unsent, but an `onlyAfter` way the GM has opened (only_after below). Hidden:
    -- as the pack hides it (private.way_hidden, #2025).
    and (
      not private.way_hidden(here.pack_id, r.pack_entry_id)
      or (coalesce(jsonb_typeof(w.whole -> 'onlyAfter'), '') = 'object' and only_after.is_open)
      -- DT3 (#944): a hidden route the GM has revealed (revealed above); an `onlyAfter` one still waits to be opened.
      or revealed.is_shown
    )
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    -- EB8 (elb-7 A): an `onlyAfter` route only once opened, then sent even when `hidden` (#805's ⚑ 1, ruled A, above).
    and only_after.is_open
    -- FX3-2 (#932): no way back to a landing place this group has left (left_landing above).
    and not left_landing.is_left
    -- #2086: neither a way that is off nor one to a place that is off, but from a place that is off itself. To a place the
    -- campaign has already, a way whose part alone is off stays.
    and (
      here_off.is_off
      or case
        when exists (select 1 from made m where m.pack_id = here.pack_id and m.entry_now = f.far_entry and not m.undone) then private.entry_in_play(g.campaign_id, r.id, (select c.settled from choices c), true, false)
        else private.entry_in_play(g.campaign_id, r.id, (select c.settled from choices c), false, false) and (fe.id is null or private.entry_in_play(g.campaign_id, fe.id, (select c.settled from choices c), false, false))
      end
    )
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
