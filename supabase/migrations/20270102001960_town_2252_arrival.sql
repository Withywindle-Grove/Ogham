-- The arrival in a town (#2252, first half; parent #2238; docs/specs/town.md, TWN6 and L11). Data and logic only.
--   1. private.town_arrivals: one row for each group that a move brought to a town, written by the move itself
--      (private.note_town_arrival, a trigger on public.group_places). A row, and not a look at the visits at each read:
--      * the players' small read asks at every change, and one look at an index answers it when nothing waits;
--      * only the move knows that a start is Fast travel: a start in a town is no arrival, and leaves the same rows;
--      * a town that the campaign or the pack gets later makes no arrival out of an old visit.
--      It holds what no other row tells: that the GM said Not now, and when. "Ended here" is the expedition's own end.
--      The Undo of the move marks its visit undone, and the arrival is gone with it: no Undo writes this table.
--      NO ARRIVAL: a start in a town, a move inside the town, a group split off there (`came_at`), a group that joins
--      there (no visit is made).
--   2. private.arrivals_waiting: those the GM has not answered, while the group is still there on an open expedition.
--   3. private.gm_scene_town_arrival and private.town_part_arrival: the GM's part of public.scene_for_gm, and the
--      player's part of the small read. A player's goes only to one whose character is in that group and did not stay
--      behind, and holds five keys: `id` (this arrival's own), `name` (the town's, for players), `region` (only one the
--      group knows), `size` (one of the skyline's four words, or null) and `picture` (the players' copy, or null).
--   4. The town's art is the entry's `settlement.arrival`, a file of `pack-files`, which no player reads: its path holds
--      the pack's id and the image's. Players get a copy in campaign-files, as for public.show_picture:
--      public.add_arrival_picture (arrival.addPicture) ties it to the arrival, and a later arrival in that town has it
--      from the start while the pack's file is the same. private.can_read_arrival_picture opens it to those who are
--      there, while the arrival waits.
--   5. public.arrival_not_now (arrival.notNow): the GM's Not now, for every device.
-- builds on: private.gm_scene_town_arrival from 20270102001910_town_2246_gm_page.sql
-- builds on: private.town_part_arrival from 20270102001750_town_2247_players_read.sql
-- calls, unchanged: private.town_of_group, private.town_place_name, private.known_entry_name, private.stays_behind
-- Adds one table, a trigger on public.group_places and one more select policy on storage.objects; replaces the two empty
-- functions (same signatures and rights). Drops, renames and deletes nothing; changes no stored row, so a party that
-- stands in a town when this is applied has no arrival.

-- 1. The record --------------------------------------------------------------------------------------------------------

create table private.town_arrivals (
  id uuid primary key default gen_random_uuid(),
  -- The arrival: its own id, or that of the group that came in the same step. The one id a device is told.
  arrival_id uuid not null,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  visit_id uuid not null unique references public.group_places (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  -- The players' copy of the town's art, and the file of pack-files it was made from.
  players_copy uuid references public.assets (id) on delete set null,
  picture_path text,
  -- When the GM said Not now.
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index town_arrivals_waiting on private.town_arrivals (campaign_id) where answered_at is null;
create index town_arrivals_campaign on private.town_arrivals (campaign_id);
create index town_arrivals_arrival on private.town_arrivals (arrival_id);
create index town_arrivals_town on private.town_arrivals (town_id);
create index town_arrivals_copy on private.town_arrivals (players_copy) where players_copy is not null;
alter table private.town_arrivals enable row level security;
revoke all on private.town_arrivals from public, anon, authenticated;
grant select, insert, update, delete on private.town_arrivals to service_role;

-- Whether a place is this town or stands in it, by the pack's own nesting, under the ids the places have now.
create function private.stands_in_town(place public.places, town public.places) returns boolean
language sql stable security definer set search_path = '' as $$
  select (place).id = (town).id or ((place).pack_id = (town).pack_id and exists (
    select 1 from private.place_chain_whole((place).pack_id, (place).pack_entry_id) c
    where (c.entry).pack_entry_id in ((town).pack_entry_id, private.place_id_now((town).pack_id, (town).pack_entry_id))
  ));
$$;
revoke execute on function private.stands_in_town(public.places, public.places) from public, anon, authenticated;

-- The town's art, as the pack keeps it: its path in pack-files, or null. Only a file kept as art, never a map or a crop (the
-- rules of private.entry_picture).
create function private.arrival_picture(campaign uuid, town public.places) returns text
language sql stable security definer set search_path = '' as $$
  select f.name
  from private.location_now((town).pack_id, (town).pack_entry_id) e
  cross join lateral (select private.stock_trim(e.data #>> '{settlement,arrival}') as id where jsonb_typeof(e.data #> '{settlement,arrival}') = 'string') image
  join storage.objects f on f.bucket_id = 'pack-files' and f.name = (town).pack_id::text || '/' || image.id
  where image.id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = arrival_picture.campaign and cp.pack_id = (town).pack_id)
    and coalesce(f.user_metadata ->> 'imageType', case when exists (select 1 from private.pack_gm_images g where g.pack_id = (town).pack_id and g.image_id = image.id) then 'crop' else 'art' end) = 'art'
    and not exists (select 1 from public.library_entries m where m.pack_id = (town).pack_id and m.kind = 'map' and not m.removed and private.stock_trim(m.pack_entry_id) = image.id)
    and not exists (select 1 from public.library_entries c where c.pack_id = (town).pack_id and c.kind = 'location' and not c.removed and c.data -> 'bookPictures' @> jsonb_build_array(jsonb_build_object('id', image.id, 'type', 'crop')));
$$;
revoke execute on function private.arrival_picture(uuid, public.places) from public, anon, authenticated;

create function private.note_town_arrival() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  trip public.expeditions;
  town public.places;
  was public.places;
  made uuid := gen_random_uuid();
  art text;
  kept uuid;
begin
  if new.place_id is null or new.came_at is not null then
    return null;
  end if;
  select * into trip from public.expeditions x where x.id = new.expedition_id;
  if trip.ended_at is not null
    -- The start itself: only Fast travel (#2255) brings the party somewhere.
    or (trip.created_at = now() and (private.request_tag() ->> 'type') is distinct from 'expedition.fastTravel') then
    return null;
  end if;
  town := private.town_of_group(new.campaign_id, new.group_number);
  if town.id is null then
    return null;
  end if;
  select p.* into was
  from public.group_places v
  left join public.places p on p.id = v.place_id
  where v.expedition_id = new.expedition_id and v.group_number = new.group_number and v.id <> new.id and not v.undone
  order by v.created_at desc, v.id desc
  limit 1;
  if was.id is not null and private.stands_in_town(was, town) then
    return null;
  end if;
  art := private.arrival_picture(new.campaign_id, town);
  if art is not null then
    -- The copy that players had at the last arrival here, while the pack's file is the one it was made from.
    select t.players_copy into kept
    from private.town_arrivals t
    join public.assets a on a.id = t.players_copy
    join storage.objects f on f.bucket_id = 'pack-files' and f.name = t.picture_path
    where t.town_id = town.id and t.picture_path = art and f.updated_at <= a.created_at
    order by t.created_at desc, t.id desc
    limit 1;
  end if;
  insert into private.town_arrivals (id, arrival_id, campaign_id, visit_id, town_id, players_copy, picture_path)
  values (made, coalesce((
    select t.arrival_id from private.town_arrivals t
    where t.campaign_id = new.campaign_id and t.town_id = town.id and t.created_at = now()
    limit 1
  ), made), new.campaign_id, new.id, town.id, kept, case when kept is not null then art end);
  return null;
end;
$$;
revoke execute on function private.note_town_arrival() from public, anon, authenticated;
-- No tick of its own: the move's visit has told every device.
create trigger note_town_arrival after insert on public.group_places
  for each row execute function private.note_town_arrival();

-- 2. What waits --------------------------------------------------------------------------------------------------------

-- One row for each group of an arrival, the oldest arrival first.
create function private.arrivals_waiting(campaign uuid)
returns table (arrival_id uuid, group_number integer, town_id uuid, players_copy uuid, came timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select t.arrival_id, v.group_number, t.town_id, t.players_copy, t.created_at
  from private.town_arrivals t
  join public.group_places v on v.id = t.visit_id and not v.undone and not v.moved_on
  join public.expeditions x on x.id = v.expedition_id and x.ended_at is null and not x.undone
  join public.places p on p.id = t.town_id and not p.undone
  where t.campaign_id = arrivals_waiting.campaign and t.answered_at is null
  order by t.created_at, t.arrival_id, v.group_number;
end;
$$;
revoke execute on function private.arrivals_waiting(uuid) from public, anon, authenticated;

-- Whether a character of this reader came with that group. One who stays behind has the same group number, and did not.
create function private.came_with_group(campaign uuid, group_no integer, reader uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return exists (
    select 1 from public.actors a
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    where a.campaign_id = came_with_group.campaign and a.owner_type = 'user' and a.owner_user_id = came_with_group.reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and coalesce(m.group_number, 1) = came_with_group.group_no and not private.stays_behind(a.id)
  );
end;
$$;
revoke execute on function private.came_with_group(uuid, integer, uuid) from public, anon, authenticated;

-- 3. The two parts -----------------------------------------------------------------------------------------------------

-- The town's name as players may read it; null when they have none: its name is in doubt, or the pack keeps it for the GM.
create function private.town_name_told(town public.places) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  entry public.library_entries;
  own text := nullif(private.stock_trim((town).players_name), '');
  told text;
begin
  if own is null and (town).pack_id is not null then
    -- By the rule for a place in a town: nothing for a name in doubt.
    select n.name into told from private.town_place_name(town, (town).pack_entry_id, (town).name) n;
    if told is null then
      return null;
    end if;
    select * into entry from private.location_now((town).pack_id, (town).pack_entry_id);
    own := nullif(private.stock_trim(case when jsonb_typeof(entry.data #> '{playerView,name}') = 'string' then entry.data #>> '{playerView,name}' end), '');
    if own is null and exists (select 1 from public.library_entry_secrets h where h.id = entry.id and h.data ? 'name') then
      return null;
    end if;
  end if;
  return nullif(private.plain_link_text(coalesce(own, told, (town).name)), '');
end;
$$;
revoke execute on function private.town_name_told(public.places) from public, anon, authenticated;

-- One arrival, the oldest that waits, or null for none; the GM's own names. `picture`: the pack's own file, which the GM's
-- device reads; `copied`: players have a copy of it.
create or replace function private.gm_scene_town_arrival(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  found jsonb;
begin
  if not private.is_gm(gm_scene_town_arrival.campaign) then
    return 'null'::jsonb;
  end if;
  select jsonb_build_object(
    'id', w.arrival_id, 'groups', w.groups, 'town_id', t.id, 'name', t.name,
    'region', (
      select coalesce((c.entry).data ->> 'name', h.data ->> 'name')
      from private.place_chain_whole(t.pack_id, t.pack_entry_id) c
      join public.packs k on k.id = t.pack_id
      left join public.library_entry_secrets h on h.id = (c.entry).id
      where c.depth > 0 and private.place_type(private.stock_trim((c.entry).data ->> 'type'), k.format_version) = 'region'
      order by c.depth
      limit 1
    ),
    'size', t.settlement ->> 'size',
    'picture', private.arrival_picture(gm_scene_town_arrival.campaign, t),
    'copied', w.players_copy is not null
  ) into found
  from (
    select a.arrival_id, a.town_id, a.players_copy, a.came, jsonb_agg(a.group_number order by a.group_number) as groups
    from private.arrivals_waiting(gm_scene_town_arrival.campaign) a
    group by 1, 2, 3, 4
    order by a.came, a.arrival_id
    limit 1
  ) w
  join public.places t on t.id = w.town_id;
  return coalesce(found, 'null'::jsonb);
end;
$$;

-- `size`: the word by which the skyline is drawn (skylineSizeOf, src/ui/skyline.ts), so it tells what the picture shows.
create or replace function private.town_part_arrival(campaign uuid, reader uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  -- Asked at each change: one look at an index, and no more, while nothing waits.
  if not exists (select 1 from private.town_arrivals t where t.campaign_id = town_part_arrival.campaign and t.answered_at is null) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', w.arrival_id, 'name', n.name, 'region', r.name, 'size', s.word, 'picture', w.players_copy
    ) order by w.came, w.arrival_id)
    from (
      select distinct on (a.arrival_id) a.* from private.arrivals_waiting(town_part_arrival.campaign) a
      where private.came_with_group(town_part_arrival.campaign, a.group_number, town_part_arrival.reader)
      order by a.arrival_id, a.group_number
    ) w
    join public.places t on t.id = w.town_id
    cross join lateral (select private.town_name_told(t) as name) n
    left join lateral (
      -- By the part of each entry that players may read, and only a region that the group knows.
      select nullif(private.known_entry_name(town_part_arrival.campaign, w.group_number, t.pack_id, (c.entry).pack_entry_id), '') as name
      from private.place_chain(t.pack_id, t.pack_entry_id) c
      join public.packs k on k.id = t.pack_id
      where c.depth > 0 and private.place_type(private.stock_trim((c.entry).data ->> 'type'), k.format_version) = 'region'
      order by c.depth
      limit 1
    ) r on true
    left join lateral (
      select substring(lower(private.stock_trim(t.settlement ->> 'size')) from '(?:^|\s)(hamlet|village|town|city)$') as word
    ) s on true
    where n.name is not null
  ), '[]'::jsonb);
end;
$$;

-- 4. The players' copy of the art ----------------------------------------------------------------------------------------

create function private.can_read_arrival_picture(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    join private.town_arrivals t on t.players_copy = a.id and t.answered_at is null
    join private.arrivals_waiting(t.campaign_id) w on w.arrival_id = t.arrival_id
    where a.storage_path = path and private.is_member(t.campaign_id) and private.came_with_group(t.campaign_id, w.group_number, (select auth.uid()))
      and private.town_name_told((select p from public.places p where p.id = t.town_id)) is not null
  );
$$;
revoke execute on function private.can_read_arrival_picture(text) from public, anon;
grant execute on function private.can_read_arrival_picture(text) to authenticated;
create policy "campaign-files: the art of a town the reader arrived in" on storage.objects
  for select to authenticated using (bucket_id = 'campaign-files' and private.can_read_arrival_picture(name));

-- arrival.addPicture: the copy that the GM's device made (picture.addCopy), for every group of the arrival. An arrival that
-- has one keeps it, so a repeat and a second device change nothing.
create function public.add_arrival_picture(campaign uuid, arrival uuid, players_copy uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  here private.town_arrivals;
  art text;
begin
  if not private.is_gm(add_arrival_picture.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform 1 from private.town_arrivals t
  where t.campaign_id = add_arrival_picture.campaign and t.arrival_id = add_arrival_picture.arrival
  order by t.id for update;
  select t.* into here from private.town_arrivals t
  where t.campaign_id = add_arrival_picture.campaign and t.arrival_id = add_arrival_picture.arrival
  order by t.id limit 1;
  if here.id is null then
    raise exception 'That arrival isn''t there any more.';
  end if;
  if here.players_copy is not null then
    return here.players_copy;
  end if;
  select private.arrival_picture(add_arrival_picture.campaign, p) into art from public.places p where p.id = here.town_id;
  if art is null then
    raise exception 'There''s no picture of that to show.';
  end if;
  -- A copy made for this and nothing else, as public.show_picture asks.
  if not exists (
    select 1 from public.assets a
    join storage.objects f on f.bucket_id = 'campaign-files' and f.name = a.storage_path
    where a.id = add_arrival_picture.players_copy and a.campaign_id = add_arrival_picture.campaign
      and a.kind = 'mapView' and a.visibility = 'gm' and a.name = ''
      and not exists (select 1 from public.picture_shows s where s.asset_id = a.id)
      and not exists (select 1 from private.town_arrivals t where t.players_copy = a.id)
  ) then
    raise exception 'The picture didn''t arrive. Try again.';
  end if;
  update private.town_arrivals t set players_copy = add_arrival_picture.players_copy, picture_path = art
  where t.campaign_id = add_arrival_picture.campaign and t.arrival_id = add_arrival_picture.arrival;
  return add_arrival_picture.players_copy;
end;
$$;
revoke execute on function public.add_arrival_picture(uuid, uuid, uuid) from public, anon;
grant execute on function public.add_arrival_picture(uuid, uuid, uuid) to authenticated, service_role;

-- 5. Not now -----------------------------------------------------------------------------------------------------------

-- arrival.notNow: answered for all, once. An arrival that is over (the party left, or the expedition ended) is answered too
-- and changes nothing on a screen. Not undone: it changes no place and no time, and End expedition stays in the menu.
create function public.arrival_not_now(campaign uuid, arrival uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not private.is_gm(arrival_not_now.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from private.town_arrivals t where t.campaign_id = arrival_not_now.campaign and t.arrival_id = arrival_not_now.arrival
  ) then
    raise exception 'That arrival isn''t there any more.';
  end if;
  update private.town_arrivals t set answered_at = clock_timestamp()
  where t.campaign_id = arrival_not_now.campaign and t.arrival_id = arrival_not_now.arrival and t.answered_at is null;
end;
$$;
revoke execute on function public.arrival_not_now(uuid, uuid) from public, anon;
grant execute on function public.arrival_not_now(uuid, uuid) to authenticated, service_role;

-- The GM's own line, one for each arrival. Written as a line of its own (no `before`), so the log offers no Undo on it:
-- neither answer has one, and End expedition is the way back from Not now.
create function private.log_town_arrival() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  answered boolean := old.answered_at is null and new.answered_at is not null;
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  if new.id <> new.arrival_id or not (answered or (old.players_copy is null and new.players_copy is not null)) then
    return null;
  end if;
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    request := null;
    part := null;
  end;
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, audience, request_id, request_part)
  values (new.campaign_id, case when answered then 'arrival.notNow' else 'arrival.addPicture' end, 'verbose', (select auth.uid()), 'town_arrivals', new.id,
    jsonb_build_object('answered', answered), 'gm', coalesce(request, gen_random_uuid()), part);
  return null;
end;
$$;
revoke execute on function private.log_town_arrival() from public, anon, authenticated;
create trigger log_town_arrival after update on private.town_arrivals
  for each row execute function private.log_town_arrival();
-- The arrival is in the small read, which every kind of change sends: "the clock" is the kind that brings no other read.
create function private.tick_town_arrival() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick_campaign_as(new.campaign_id, 'clock');
  return null;
end;
$$;
revoke execute on function private.tick_town_arrival() from public, anon, authenticated;
create constraint trigger tick_campaign after update on private.town_arrivals
  deferrable initially deferred for each row execute function private.tick_town_arrival();

insert into public.logged_commands (name, level, gm_only) values
  ('arrival.notNow', 'verbose', true),
  ('arrival.addPicture', 'verbose', true);
