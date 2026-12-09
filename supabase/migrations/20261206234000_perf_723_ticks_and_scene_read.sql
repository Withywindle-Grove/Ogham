-- Perf P1 (#723; spec docs/specs/performance-store.md, The tick and The read functions; rulings pa-1 and pa-2 of
-- docs/design/rulings/performance-architecture-2026-12-06.md; sitting B ⚑ 2, ⚑ 6, ⚑ 14, ⚑ 15, ⚑ 17): the tick and
-- the players' Scene in one read. No screen uses either yet (P2, #725, builds the store on them).
--   1. public.campaign_ticks: one row per campaign that its members read, and one row per person that only that
--      person reads (member or not). Each holds its keys and a number, nothing else: a device learns that something
--      changed, and nothing more (pa-1). Rows are made on the first tick; none are written here. Added to Realtime.
--   2. The tick: one deferred row trigger, `tick_campaign`, on every stored table of a campaign (each public table with
--      a campaign_id column, the campaigns themselves, actor_secrets through its character, and packs: a pack's change,
--      its entries' included, ticks every campaign it is attached to, since the players' reads read them), so any change ticks
--      the campaign's row once per transaction (a transaction-local list of the campaigns ticked so far); and one,
--      `tick_person`, on members, so a person whose membership or role changes hears their own row (⚑ 2): without it
--      Realtime's read check after commit would hide the campaign's tick from a removed member. Deferred, so the tick
--      row is locked last and two commands cannot deadlock on it (the precedent: group_place_signals,
--      20261031180000_m5_places_review.sql). It adds no log line and no row stamp. It skips a campaign being deleted,
--      and a person's row when their account is being deleted.
--   3. public.map_for_players(campaign, as_player) and public.campaign_ways_on(campaign, as_player): the "as this
--      player" form of each (as 20261122150000_c15f_reads_as_player.sql gave the other Scene reads). Each takes its
--      one-argument form's newest body with the group test swapped for private.group_read_as when a player is named;
--      with nobody named the test is exactly as before. The one-argument forms stay, now one line calling the new form
--      with nobody named, so each read keeps one body.
--   4. public.scene_for_players(campaign, as_player): the players' Scene in one read, under the reader's own rights
--      (security invoker). It calls the existing player functions and keeps no copy of their rules; it adds the
--      campaign's clock and expedition columns (⚑ 15: not its name, settings or sigil), the reader's role, whose
--      reading it is, and the campaign's tick as it read it. Pictures' ids come as the player functions send them; the
--      files and their signed links stay outside (⚑ 14). On a refusal it answers {"refused": true} and nothing else
--      (⚑ 6): someone outside the campaign, a player naming anyone but themselves, the GM naming someone not in it.
-- builds on: public.campaign_ways_on from 20261203235500_renamed_route_ends_465.sql
-- builds on: public.map_for_players from 20261122140000_p5_players_map.sql
-- builds on (calls, replaces nothing): private.is_member and private.is_gm from 20261019120000_m1_core_tables.sql;
-- private.group_read_as from 20261122150000_c15f_reads_as_player.sql; the newest forms of public.groups_meeting,
-- scene_pieces, scene_pictures, known_places_campaign, scene_town, scene_town_here, place_rules_for_players,
-- place_card_for_players and knowledge_for_players.
-- Adds one table, its two indexes and its read rule, ten functions, a trigger on each stored table of a campaign and
-- one more on members, and the table to Realtime; replaces the bodies of two functions (same signatures, columns, settings and grants). Drops,
-- renames and deletes nothing, and writes no existing row.

-- 1. The tick table --------------------------------------------------------------------------------------------------

create table public.campaign_ticks (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Empty on the campaign's own row; the person's on a personal row.
  user_id uuid references public.profiles (id) on delete cascade,
  tick bigint not null default 1 check (tick >= 1),
  -- One personal row per person and campaign.
  constraint campaign_ticks_one_per_person unique (campaign_id, user_id)
);
-- One campaign's row per campaign.
create unique index campaign_ticks_one_per_campaign on public.campaign_ticks (campaign_id) where user_id is null;
-- An account's rows, found when the account is deleted.
create index campaign_ticks_user_id on public.campaign_ticks (user_id);
alter table public.campaign_ticks enable row level security;
revoke all on public.campaign_ticks from anon, authenticated;
grant select on public.campaign_ticks to authenticated;
grant select, insert, update, delete on public.campaign_ticks to service_role;
create policy "campaign ticks: members the campaign's, each person their own" on public.campaign_ticks
  for select to authenticated using (
    (user_id is null and private.is_member(campaign_id)) or user_id = (select auth.uid())
  );

-- 2. The tick --------------------------------------------------------------------------------------------------------

-- The campaign's row, once per transaction. Skipped for a campaign being deleted (its rows go with it).
create function private.tick_campaign(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ticked text := coalesce(current_setting('ogham.ticked_campaigns', true), '');
begin
  if campaign is null or position(campaign::text in ticked) > 0 then
    return;
  end if;
  perform set_config('ogham.ticked_campaigns', ticked || campaign::text || ' ', true);
  if not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  insert into public.campaign_ticks (campaign_id, user_id) values (campaign, null)
  on conflict (campaign_id) where user_id is null do update set tick = public.campaign_ticks.tick + 1;
end;
$$;
revoke execute on function private.tick_campaign(uuid) from public, anon, authenticated;

-- A person's own row in a campaign, once per transaction. Skipped for a campaign or an account being deleted.
create function private.tick_person(campaign uuid, person uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ticked text := coalesce(current_setting('ogham.ticked_people', true), '');
  pair text := campaign::text || ':' || person::text;
begin
  if campaign is null or person is null or position(pair in ticked) > 0 then
    return;
  end if;
  perform set_config('ogham.ticked_people', ticked || pair || ' ', true);
  if not exists (select 1 from public.campaigns c where c.id = campaign)
    or not exists (select 1 from public.profiles p where p.id = person) then
    return;
  end if;
  insert into public.campaign_ticks (campaign_id, user_id) values (campaign, person)
  on conflict (campaign_id, user_id) do update set tick = public.campaign_ticks.tick + 1;
end;
$$;
revoke execute on function private.tick_person(uuid, uuid) from public, anon, authenticated;

-- A row of a table with a campaign_id column changed: tick its campaign (both, if a row ever moved between two).
create function private.tick_campaign_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.tick_campaign(old.campaign_id);
  else
    perform private.tick_campaign(new.campaign_id);
    if tg_op = 'UPDATE' and old.campaign_id is distinct from new.campaign_id then
      perform private.tick_campaign(old.campaign_id);
    end if;
  end if;
  return null;
end;
$$;
revoke execute on function private.tick_campaign_row() from public, anon, authenticated;

-- The campaign itself changed (its clock and expedition columns are parts of the players' reads).
create function private.tick_campaign_itself() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform private.tick_campaign(old.id);
  else
    perform private.tick_campaign(new.id);
  end if;
  return null;
end;
$$;
revoke execute on function private.tick_campaign_itself() from public, anon, authenticated;

-- A character's hidden part changed: tick the character's campaign.
create function private.tick_campaign_of_actor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
begin
  if tg_op = 'DELETE' then
    actor := old.actor_id;
  else
    actor := new.actor_id;
  end if;
  perform private.tick_campaign((select a.campaign_id from public.actors a where a.id = actor));
  return null;
end;
$$;
revoke execute on function private.tick_campaign_of_actor() from public, anon, authenticated;

-- A pack changed (its own row, or its entries or hidden fields: private.bump_pack_content_rev bumps the pack's row once
-- per statement that changes them): tick the campaign that owns it, if any, and every campaign it is attached to,
-- since the players' reads read its entries. A pack deleted leaves its campaigns through campaign_packs, which ticks.
create function private.tick_campaigns_of_pack() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  attached uuid;
begin
  if tg_op = 'DELETE' then
    perform private.tick_campaign(old.campaign_id);
    return null;
  end if;
  perform private.tick_campaign(new.campaign_id);
  if tg_op = 'UPDATE' and old.campaign_id is distinct from new.campaign_id then
    perform private.tick_campaign(old.campaign_id);
  end if;
  for attached in select cp.campaign_id from public.campaign_packs cp where cp.pack_id = new.id loop
    perform private.tick_campaign(attached);
  end loop;
  return null;
end;
$$;
revoke execute on function private.tick_campaigns_of_pack() from public, anon, authenticated;

-- A membership made, ended or its role changed: that person's own row ticks (the campaign's row ticks too, through
-- tick_campaign on members).
create function private.tick_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.tick_person(new.campaign_id, new.user_id);
  elsif tg_op = 'DELETE' then
    perform private.tick_person(old.campaign_id, old.user_id);
  elsif old.base_role is distinct from new.base_role
    or old.user_id is distinct from new.user_id
    or old.campaign_id is distinct from new.campaign_id then
    perform private.tick_person(old.campaign_id, old.user_id);
    perform private.tick_person(new.campaign_id, new.user_id);
  end if;
  return null;
end;
$$;
revoke execute on function private.tick_member() from public, anon, authenticated;

-- The triggers: every public table with a campaign_id column (but the tick table itself, and packs, below), then the
-- campaigns, the characters' hidden parts, the packs and the members.
do $$
declare
  t record;
begin
  for t in
    select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and c.relname not in ('campaign_ticks', 'packs')
      and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'campaign_id' and not a.attisdropped)
    order by c.relname
  loop
    execute format(
      'create constraint trigger tick_campaign after insert or update or delete on public.%I deferrable initially deferred for each row execute function private.tick_campaign_row()',
      t.relname
    );
  end loop;
end;
$$;
create constraint trigger tick_campaign after insert or update or delete on public.campaigns
  deferrable initially deferred for each row execute function private.tick_campaign_itself();
create constraint trigger tick_campaign after insert or update or delete on public.actor_secrets
  deferrable initially deferred for each row execute function private.tick_campaign_of_actor();
create constraint trigger tick_campaign after insert or update or delete on public.packs
  deferrable initially deferred for each row execute function private.tick_campaigns_of_pack();
create constraint trigger tick_person after insert or update or delete on public.members
  deferrable initially deferred for each row execute function private.tick_member();

alter publication supabase_realtime add table public.campaign_ticks;

-- 3. The two reads' "as this player" forms ---------------------------------------------------------------------------

-- builds on: public.map_for_players from 20261122140000_p5_players_map.sql
create function public.map_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, asset_id uuid, title text)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.id as place_id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from public.group_places gp
    join mine on mine.number = gp.group_number
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null and not x.undone
    join public.places p on p.id = gp.place_id and not p.undone
    where gp.campaign_id = campaign and not gp.undone and private.visit_shown(gp.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- Its copy: the one tied to it, else the copy another place of the campaign holds for the same pack map.
  held as (
    select l.group_number, coalesce(
      l.map_asset_id,
      (select q.map_asset_id from public.places q
       where l.pack_id is not null and q.campaign_id = campaign and not q.undone and q.id <> l.place_id
         and q.map_asset_id is not null and q.pack_id = l.pack_id and q.pack_entry_id is not null
         and private.pack_place_map(q.pack_id, q.pack_entry_id) = private.pack_place_map(l.pack_id, l.pack_entry_id)
       order by q.created_at, q.id
       limit 1)
    ) as asset_id
    from last_shown l
  )
  select c.group_number, a.id, a.name
  from held c
  join public.assets a on a.id = c.asset_id and a.campaign_id = campaign and a.kind = 'map' and a.visibility = 'all'
  order by c.group_number;
$$;
revoke execute on function public.map_for_players(uuid, uuid) from public, anon;
grant execute on function public.map_for_players(uuid, uuid) to authenticated, service_role;

-- The reader's own form, as before, now through the form above with nobody named.
create or replace function public.map_for_players(campaign uuid)
returns table (group_number integer, asset_id uuid, title text)
language sql stable security definer set search_path = '' as $$
  select * from public.map_for_players(campaign, null::uuid);
$$;

-- builds on: public.campaign_ways_on from 20261203235500_renamed_route_ends_465.sql
create function public.campaign_ways_on(campaign uuid, as_player uuid)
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
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
revoke execute on function public.campaign_ways_on(uuid, uuid) from public, anon;
grant execute on function public.campaign_ways_on(uuid, uuid) to authenticated, service_role;

-- The reader's own form, as before, now through the form above with nobody named.
create or replace function public.campaign_ways_on(campaign uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  select * from public.campaign_ways_on(campaign, null::uuid);
$$;

-- 4. The players' Scene in one read ----------------------------------------------------------------------------------

-- Each part: a player function's rows, in the order it sends them, as a JSON array ([] when it sends none).
create function public.scene_for_players(campaign uuid, as_player uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  -- A player naming themselves reads as themselves: nobody named.
  reader uuid := case when as_player = me then null else as_player end;
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = me;
  -- Refused (⚑ 6): someone outside the campaign; anyone but its GM naming a player; the GM naming someone not in it.
  if my_role is null
    or (reader is not null and (
      my_role <> 'gm'
      or not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = reader)
    )) then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the tick and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'as_player', reader,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object('mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day, 'season_not_now_at', c.season_not_now_at)
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_pictures', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pictures(campaign, reader) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, reader) with ordinality r), '[]'::jsonb)
    )
  );
end;
$$;
revoke execute on function public.scene_for_players(uuid, uuid) from public, anon;
grant execute on function public.scene_for_players(uuid, uuid) to authenticated, service_role;
