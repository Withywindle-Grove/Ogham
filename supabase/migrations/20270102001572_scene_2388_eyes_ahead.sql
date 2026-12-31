-- The eyes of a place's book text while the GM reads the place ahead (#2388; mbm-5; Francis, 2026-12-28: "this gives GM a
-- chance to read the information and pre-reveal information just before the party arrives";
-- docs/design/rulings/move-by-map-2026-12-28.md). An eye opened there waits: players get the words at the group's arrival.
--   1. public.place_rows_ahead (new): which rows wait, for which group, at which place of a pack. It holds no words. The GM
--      alone reads it; only the functions here and Undo write it. Its lines are the GM's alone (private.log_audience's default).
--   2. public.ready_place_row (new; place.readyRow, place.unreadyRow) and public.place_rows_ready (new; the eyes), the GM's.
--   3. private.show_rows_ahead (new), a trigger on public.group_places: at an arrival, however it is made, the rows that wait
--      become rows of public.place_row_shows, their words copied from the pack then, and the hidden ways they describe are
--      shown. A row the pack no longer has is passed over; only a deadlock stops an arrival.
--   4. private.take_rows_ahead_back (new), a trigger on the same table: an Undo of the arrival takes the rows that it showed
--      from the players, and they wait again.
--   5. private.put_place_rows_aside replaced, from its only text: a group number that empties leaves nothing waiting.
--   6. private.keep_names_in_place_row replaced, from its newest text: a row an arrival shows is searched for the real names
--      of magic items, as a row shown by the eye is, so players read an item's plain name.
-- The rows an arrival shows are `carried`: they have no log line, so an eye tapped since never holds up the Undo of the
-- arrival. A way shown has its line, as each change of public.way_reveals has.
-- Players learn nothing before the arrival: the table's change moves no group's signal, only the campaign's number.
-- Changes no stored row and deletes none.

-- 1. What waits -----------------------------------------------------------------------------------------------------------

create table public.place_rows_ahead (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The place, by its entry in its pack: the campaign may have no place of it yet.
  pack_id uuid not null references public.packs (id) on delete cascade,
  pack_entry_id text not null,
  group_number integer not null check (group_number between 1 and 50),
  -- The row, and the row of a table, as in public.place_row_shows.
  row_id text not null check (row_id ~ '^[a-z0-9-]+$'),
  table_row integer check (table_row >= 0),
  -- The eye is open and the group has not arrived since.
  waiting boolean not null default true,
  -- The arrival that last took it along, and the row it showed; no row when players had the words already.
  arrival_id uuid references public.group_places (id) on delete set null,
  show_id uuid references public.place_row_shows (id) on delete set null,
  undone boolean not null default false,
  -- The group number emptied: whoever has it next may be others.
  replaced boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create unique index place_rows_ahead_one on public.place_rows_ahead (campaign_id, group_number, pack_id, pack_entry_id, row_id, coalesce(table_row, -1)) where not undone and not replaced;
create index place_rows_ahead_arrival on public.place_rows_ahead (arrival_id) where arrival_id is not null;
create index place_rows_ahead_show on public.place_rows_ahead (show_id) where show_id is not null;
create index place_rows_ahead_pack on public.place_rows_ahead (pack_id);

alter table public.place_rows_ahead enable row level security;
-- Read alone: the functions write it, and a GM's Undo runs as the database (private.undo_as_gm).
revoke all on public.place_rows_ahead from anon, authenticated;
grant select on public.place_rows_ahead to authenticated;
grant select, insert, update, delete on public.place_rows_ahead to service_role;
create policy "place rows ahead: the GM reads" on public.place_rows_ahead
  for select to authenticated using (private.is_gm(campaign_id));

create function private.place_row_ahead_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    if old.replaced then
      raise exception 'That group has changed since.';
    end if;
    if new.undone and not old.undone and old.arrival_id is not null then
      raise exception 'That group has arrived there since.';
    end if;
    -- The Undo of a shut eye, with the group there by now. The Undo of an arrival (private.take_rows_ahead_back) clears the
    -- arrival, so it is not this.
    if new.waiting and not old.waiting and new.arrival_id is not distinct from old.arrival_id and exists (
      select 1 from private.current_group_place(new.campaign_id, new.group_number) v
      join public.places p on p.id = v.place_id and p.pack_id = new.pack_id
      where private.entry_id_now(p.pack_id, p.pack_entry_id) = private.entry_id_now(new.pack_id, new.pack_entry_id)
    ) then
      raise exception 'That group has arrived there since.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.place_row_ahead_rules() from public, anon, authenticated;

create trigger place_row_ahead_rules before update on public.place_rows_ahead
  for each row execute function private.place_row_ahead_rules();
create trigger refuse_when_retired before insert or update or delete on public.place_rows_ahead
  for each row execute function private.refuse_when_retired();
-- The GM's taps and their Undo; what an arrival, its Undo or an emptied group number does to a row is no one's change of it.
create trigger log_change_made after insert on public.place_rows_ahead
  for each row execute function private.log_change();
create trigger log_change after update on public.place_rows_ahead
  for each row when (old.replaced = new.replaced and old.arrival_id is not distinct from new.arrival_id and old.show_id is not distinct from new.show_id)
  execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.place_rows_ahead
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('place_rows_ahead');
insert into public.undoable_makings (name) values ('place.readyRow');
insert into public.logged_commands (name, level, gm_only) values
  ('place.readyRow', 'verbose', true),
  ('place.unreadyRow', 'verbose', true);

-- One at a time for a group: a tap on an eye and the group's arrival. Held until the transaction ends.
create function private.hold_rows_ahead(campaign uuid, group_no integer) returns void
language sql volatile set search_path = '' as $$
  select pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('rows ahead:' || campaign::text || ':' || group_no::text, 0));
$$;
revoke execute on function private.hold_rows_ahead(uuid, integer) from public, anon, authenticated;

-- The id a place's entry has now; the id as given when the pack has no such place.
create function private.entry_id_now(pack uuid, entry_id text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select n.pack_entry_id from private.location_now(entry_id_now.pack, entry_id_now.entry_id) n), entry_id_now.entry_id);
$$;
revoke execute on function private.entry_id_now(uuid, text) from public, anon, authenticated;

-- 2. The GM's eye while reading ahead ---------------------------------------------------------------------------------------

-- What a group is shown now of a place's text, whichever row of public.places the place has.
create function private.rows_shown_at(campaign uuid, pack uuid, place_entry text, party_group integer) returns setof public.place_row_shows
language sql stable security definer set search_path = '' as $$
  select s.* from public.place_row_shows s
  join public.places p on p.id = s.place_id and not p.undone and p.pack_id = rows_shown_at.pack
  where s.campaign_id = rows_shown_at.campaign and s.group_number = rows_shown_at.party_group and s.shown and not s.undone and not s.replaced
    and private.entry_id_now(p.pack_id, p.pack_entry_id) = private.entry_id_now(rows_shown_at.pack, rows_shown_at.place_entry);
$$;
revoke execute on function private.rows_shown_at(uuid, uuid, text, integer) from public, anon, authenticated;

-- The eyes that stand open for a group at a place the GM reads ahead: the rows that wait, and those the group was shown on
-- an earlier visit (`waits` false). Nothing for anyone but the campaign's GM.
create function public.place_rows_ready(campaign uuid, pack uuid, place_entry text, party_group integer)
returns table (row_id text, table_row integer, waits boolean)
language sql stable security definer set search_path = '' as $$
  select s.row_id, s.table_row, false from private.rows_shown_at(campaign, pack, private.stock_trim(place_entry), party_group) s
  where private.is_gm(campaign)
  union
  select a.row_id, a.table_row, true from public.place_rows_ahead a
  where private.is_gm(campaign) and a.campaign_id = campaign and a.group_number = party_group and a.pack_id = pack and a.waiting and not a.undone and not a.replaced
    and private.entry_id_now(a.pack_id, a.pack_entry_id) = private.entry_id_now(pack, private.stock_trim(place_entry));
$$;
revoke execute on function public.place_rows_ready(uuid, uuid, text, integer) from public, anon;
grant execute on function public.place_rows_ready(uuid, uuid, text, integer) to authenticated, service_role;

-- Opens or shuts the eye of one row for one group that is not there. Opened, the row waits for the group's arrival, unless
-- the group reads it already; what players never see is refused as at the group's own place (private.place_row_words).
-- Shut, it waits no more, and a row the group was shown on an earlier visit is hidden. A repeat changes nothing. Answers the
-- record; null where there is none.
create function public.ready_place_row(campaign uuid, pack uuid, place_entry text, party_group integer, book_row text, ready_it boolean, tapped_row integer default null)
returns public.place_rows_ahead
language plpgsql security definer set search_path = '' as $$
declare
  entry_now text;
  made uuid;
  row_now public.place_rows_ahead;
begin
  if not coalesce(private.is_gm(ready_place_row.campaign), false) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('place_rows_ahead');
  if made is not null then
    select * into row_now from public.place_rows_ahead a where a.id = made and a.campaign_id = ready_place_row.campaign;
    return row_now;
  end if;
  perform private.hold_rows_ahead(ready_place_row.campaign, party_group);
  entry_now := private.entry_id_now(pack, private.stock_trim(place_entry));
  select * into row_now from public.place_rows_ahead a
  where a.campaign_id = ready_place_row.campaign and a.group_number = party_group and a.pack_id = ready_place_row.pack
    and private.entry_id_now(a.pack_id, a.pack_entry_id) = entry_now
    and a.row_id = book_row and a.table_row is not distinct from tapped_row and not a.undone and not a.replaced
  order by a.waiting desc, a.updated_at desc limit 1
  for update;
  if not coalesce(ready_it, false) then
    if row_now.waiting then
      update public.place_rows_ahead a set waiting = false where a.id = row_now.id returning * into row_now;
    end if;
    update public.place_row_shows s set shown = false
    where s.id in (select r.id from private.rows_shown_at(ready_place_row.campaign, ready_place_row.pack, entry_now, party_group) r where r.row_id = book_row and r.table_row is not distinct from tapped_row);
    return row_now;
  end if;
  if row_now.waiting or exists (
    select 1 from private.rows_shown_at(ready_place_row.campaign, ready_place_row.pack, entry_now, party_group) r where r.row_id = book_row and r.table_row is not distinct from tapped_row
  ) then
    return row_now;
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = ready_place_row.campaign and cp.pack_id = ready_place_row.pack) then
    raise exception 'That adventure isn''t in this campaign.';
  end if;
  -- The group came while the GM read: the row would wait for the next time.
  if exists (
    select 1 from private.current_group_place(ready_place_row.campaign, party_group) v
    join public.places p on p.id = v.place_id and p.pack_id = ready_place_row.pack
    where private.entry_id_now(p.pack_id, p.pack_entry_id) = entry_now
  ) then
    raise exception 'That group is there now. Go back to the Scene and tap the eye there.';
  end if;
  -- Refuses a row that can't be shown; its words are copied at the arrival.
  perform private.place_row_words(ready_place_row.campaign, ready_place_row.pack, entry_now, book_row, tapped_row);
  if row_now.id is null then
    insert into public.place_rows_ahead (campaign_id, pack_id, pack_entry_id, group_number, row_id, table_row)
    values (ready_place_row.campaign, ready_place_row.pack, entry_now, party_group, book_row, tapped_row)
    returning * into row_now;
  else
    update public.place_rows_ahead a set waiting = true where a.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.ready_place_row(uuid, uuid, text, integer, text, boolean, integer) from public, anon;
grant execute on function public.ready_place_row(uuid, uuid, text, integer, text, boolean, integer) to authenticated, service_role;

-- 3. The arrival -------------------------------------------------------------------------------------------------------------

-- Shows the hidden ways that a row of a place's text describes (07 §3 `rows`; #2437), as the eye does at the party's own
-- place (src/app/lineWays.ts): those not shown yet and in play, by the rule of public.campaign_ways_on.
create function private.show_ways_of_row(campaign uuid, pack uuid, place_entry text, book_row text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  settled jsonb;
  here_off boolean;
  way record;
begin
  for way in
    select r.id, r.pack_entry_id as route, far.id as far_id, far.pack_entry_id as far_entry,
      nullif(left(private.stock_trim(case
        when far.key = '' or far.name = far.key or starts_with(far.name, far.key || '. ') then far.name
        when starts_with(far.name, far.key || ' ') then far.key || '. ' || substr(far.name, length(far.key) + 2)
        else far.key || '. ' || far.name end), 200), '') as label
    from public.library_entries r
    cross join lateral (select private.route_whole(r.pack_id, r.pack_entry_id) as whole) w
    cross join lateral (
      select private.entry_id_now(r.pack_id, private.stock_trim(w.whole ->> 'from')) as from_entry, private.entry_id_now(r.pack_id, private.stock_trim(w.whole ->> 'to')) as to_entry
    ) ends
    left join lateral (
      select n.id, n.pack_entry_id, n.name, case when jsonb_typeof(n.data -> 'key') = 'string' then private.stock_trim(n.data ->> 'key') else '' end as key
      from private.location_now(r.pack_id, case when ends.from_entry = place_entry then ends.to_entry else ends.from_entry end) n
    ) far on true
    where r.pack_id = show_ways_of_row.pack and r.kind = 'route' and not r.removed and jsonb_typeof(w.whole -> 'rows') = 'object'
      and ((ends.from_entry = place_entry and private.stock_trim(w.whole #>> '{rows,from}') = book_row)
        or (ends.to_entry = place_entry and private.stock_trim(w.whole #>> '{rows,to}') = book_row))
      and private.way_hidden(r.pack_id, r.pack_entry_id) and not private.way_shown(show_ways_of_row.campaign, r.pack_id, r.pack_entry_id)
    order by r.pack_entry_id
  loop
    if settled is null then
      settled := private.choices_in_play(show_ways_of_row.campaign);
      here_off := coalesce((select not private.entry_in_play(show_ways_of_row.campaign, n.id, settled, false, true) from private.location_now(show_ways_of_row.pack, place_entry) n), false);
    end if;
    if not here_off and not (case
      when exists (
        select 1 from public.places p
        where p.campaign_id = show_ways_of_row.campaign and p.pack_id = show_ways_of_row.pack and not p.undone and private.entry_id_now(p.pack_id, p.pack_entry_id) = way.far_entry
      ) then private.entry_in_play(show_ways_of_row.campaign, way.id, settled, true, false)
      else private.entry_in_play(show_ways_of_row.campaign, way.id, settled, false, false) and (way.far_id is null or private.entry_in_play(show_ways_of_row.campaign, way.far_id, settled, false, false))
    end) then
      continue;
    end if;
    update public.way_reveals v set shown = true, label = coalesce(way.label, v.label)
    where v.campaign_id = show_ways_of_row.campaign and v.pack_id = show_ways_of_row.pack and v.route_entry_id = way.route and not v.undone;
    if not found then
      insert into public.way_reveals (campaign_id, pack_id, route_entry_id, label) values (show_ways_of_row.campaign, show_ways_of_row.pack, way.route, way.label);
    end if;
  end loop;
end;
$$;
revoke execute on function private.show_ways_of_row(uuid, uuid, text, text) from public, anon, authenticated;

-- A group arrives at a place: what waits for it there is shown to it, in the same transaction.
create function private.show_rows_ahead() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  entry_now text;
  ahead public.place_rows_ahead;
  standing public.place_row_shows;
  copied record;
  made uuid;
  moment timestamptz;
begin
  if new.undone or new.place_id is null then
    return null;
  end if;
  select * into here from public.places p where p.id = new.place_id;
  if here.pack_id is null or here.pack_entry_id is null then
    return null;
  end if;
  perform private.hold_rows_ahead(new.campaign_id, new.group_number);
  if not exists (
    select 1 from public.place_rows_ahead a
    where a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id and a.waiting and not a.undone and not a.replaced
  ) then
    return null;
  end if;
  entry_now := private.entry_id_now(here.pack_id, here.pack_entry_id);
  for ahead in
    select * from public.place_rows_ahead a
    where a.campaign_id = new.campaign_id and a.group_number = new.group_number and a.pack_id = here.pack_id and a.waiting and not a.undone and not a.replaced
      and private.entry_id_now(a.pack_id, a.pack_entry_id) = entry_now
    order by a.created_at, a.id
    for update
  loop
    begin
      made := null;
      select * into standing from public.place_row_shows s
      where s.place_id = here.id and s.group_number = new.group_number and s.row_id = ahead.row_id and s.table_row is not distinct from ahead.table_row
        and not s.undone and not s.replaced
      for update;
      if standing.shown is distinct from true then
        select w.words, w.at into copied from private.place_row_words(new.campaign_id, here.pack_id, here.pack_entry_id, ahead.row_id, ahead.table_row) w;
        -- One hidden before is put aside and kept; both rows hold the one moment, by which an Undo finds it.
        moment := clock_timestamp();
        if standing.id is not null then
          update public.place_row_shows s set replaced = true, replaced_at = moment where s.id = standing.id;
        end if;
        -- The words are new from the pack: private.keep_names_in_place_row searches them for the names players don't know.
        perform set_config('grimoire.rows_ahead', 'on', true);
        insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, carried, created_at, shown_at)
        values (new.campaign_id, here.id, new.group_number, ahead.row_id, ahead.table_row, copied.words, copied.at, true, moment, moment)
        returning id into made;
        perform set_config('grimoire.rows_ahead', '', true);
      end if;
      update public.place_rows_ahead a set waiting = false, arrival_id = new.id, show_id = made where a.id = ahead.id;
    -- A deadlock is no fault of the row: it stops the whole call, which is then asked again.
    exception when deadlock_detected then
      raise;
    when others then
      -- The pack no longer has the row, or it can't be shown now: it goes on waiting, and the arrival stands.
      raise warning 'A row read ahead was not shown at the arrival: %', sqlerrm;
      continue;
    end;
    if ahead.table_row is null then
      begin
        perform private.show_ways_of_row(new.campaign_id, here.pack_id, entry_now, ahead.row_id);
      exception when deadlock_detected then
        raise;
      when others then
        -- The words stand; the GM shows the way by the eye.
        raise warning 'The way of a row read ahead was not shown at the arrival: %', sqlerrm;
      end;
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.show_rows_ahead() from public, anon, authenticated;
create trigger show_rows_ahead after insert on public.group_places
  for each row execute function private.show_rows_ahead();

-- 4. The Undo of an arrival ----------------------------------------------------------------------------------------------------

-- The rows that the arrival showed, and that still stand shown, are taken from the players, also where an earlier visit
-- would let them be read; a row hidden before stands hidden again. They wait for the next arrival. A row the GM hid since
-- stays as the GM left it.
create function private.take_rows_ahead_back() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ahead record;
begin
  perform private.hold_rows_ahead(new.campaign_id, new.group_number);
  for ahead in
    select a.id, s.id as show_id, s.place_id, s.group_number, s.row_id, s.table_row, s.created_at as moment
    from public.place_rows_ahead a
    join public.place_row_shows s on s.id = a.show_id
    where a.arrival_id = new.id and not a.undone and not a.replaced and s.shown and not s.undone and not s.replaced
    order by a.created_at, a.id
    for update of a, s
  loop
    update public.place_row_shows s set replaced = true, replaced_at = clock_timestamp() where s.id = ahead.show_id;
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, shown, shown_at, carried, created_by, stands_on)
    select s.campaign_id, s.place_id, s.group_number, s.row_id, s.table_row, s.words, s.book_order, false, s.shown_at, true, s.created_by, s.stands_on
    from public.place_row_shows s
    where s.place_id = ahead.place_id and s.group_number = ahead.group_number and s.row_id = ahead.row_id and s.table_row is not distinct from ahead.table_row
      and s.replaced_at = ahead.moment and not s.shown and not s.undone
    limit 1;
    update public.place_rows_ahead a set waiting = true, arrival_id = null, show_id = null where a.id = ahead.id;
  end loop;
  return null;
end;
$$;
revoke execute on function private.take_rows_ahead_back() from public, anon, authenticated;
create trigger take_rows_ahead_back after update of undone on public.group_places
  for each row when (new.undone and not old.undone) execute function private.take_rows_ahead_back();

-- 5. A group number that empties -------------------------------------------------------------------------------------------------

-- builds on: private.put_place_rows_aside from 20261226021542_m1_1657_place_rows_shown.sql
-- As there, and what waits for that number waits no more. It holds what waits first, as an arrival does.
create or replace function private.put_place_rows_aside(campaign uuid, group_no integer) returns void
language sql security definer set search_path = '' as $$
  select private.hold_rows_ahead(campaign, group_no);
  update public.place_row_shows s set replaced = true, replaced_at = clock_timestamp()
  where s.campaign_id = campaign and s.group_number = group_no and not s.undone and not s.replaced;
  update public.place_rows_ahead a set replaced = true
  where a.campaign_id = campaign and a.group_number = group_no and not a.undone and not a.replaced;
$$;
revoke execute on function private.put_place_rows_aside(uuid, integer) from public, anon, authenticated;

-- 6. The names in a row's words ----------------------------------------------------------------------------------------------------

-- builds on: private.keep_names_in_place_row from 20261226021608_fix_2027_names_in_shown_rows.sql
create or replace function private.keep_names_in_place_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  found_names jsonb := '[]'::jsonb;
  each_item record;
begin
  -- A row as it is carried to another group (private.carry_place_rows) was searched when it was shown; shown again there,
  -- its words are the pack's own once more. A row that an arrival shows (private.show_rows_ahead) has the pack's words, new.
  if new.words ? 'magic' or (tg_op = 'INSERT' and new.carried and nullif(current_setting('grimoire.rows_ahead', true), '') is null) then
    return new;
  end if;
  select * into here from public.places p where p.id = new.place_id;
  for each_item in
    with here_ids as (
      select private.stock_trim(here.pack_entry_id) as id
      union
      select private.stock_trim(i.id) from private.location_now(here.pack_id, here.pack_entry_id) n
      cross join lateral (
        select n.pack_entry_id as id
        union all
        select r.value from jsonb_array_elements_text(case when jsonb_typeof(n.data -> 'replaces') = 'array' then n.data -> 'replaces' else '[]'::jsonb end) r(value)
      ) i
    ), lists as (
      select 'place'::text as source, here.pack_id as pack, private.magic_list('place', here.pack_id, here.id) as list
      union all
      select 'npc:' || e.pack_entry_id, e.pack_id, e.data -> 'holds'
      from public.library_entries e
      where e.pack_id = here.pack_id and e.kind = 'npc' and jsonb_typeof(e.data -> 'holds') = 'array'
        and private.stock_trim(e.data ->> 'locationId') <> '' and private.stock_trim(e.data ->> 'locationId') in (select h.id from here_ids h)
    )
    select l.source, l.pack, l.list, (i.ord - 1)::integer as at,
      private.book_words(i.value #> '{magicItem,name}') as name, private.magic_face(i.value, l.pack) as face
    from lists l cross join lateral jsonb_array_elements(l.list) with ordinality i(value, ord)
    where private.book_words(i.value #> '{magicItem,name}') is not null
  loop
    if private.words_masked(new.words, private.name_pattern(each_item.name), '') = new.words or each_item.face ~* private.name_pattern(each_item.name) then
      continue;
    end if;
    perform private.lock_treasure(new.campaign_id);
    found_names := found_names || jsonb_build_object('name', each_item.name, 'face', each_item.face,
      'item', private.keep_magic_item(new.campaign_id, each_item.source, each_item.pack, here.id, each_item.list, each_item.at));
  end loop;
  found_names := found_names || (
    select coalesce(jsonb_agg(o.value), '[]'::jsonb) from jsonb_array_elements(private.magic_names_in(new.campaign_id, here.pack_id, new.words)) o
    where not exists (select 1 from jsonb_array_elements(found_names) f where lower(f.value ->> 'name') = lower(o.value ->> 'name')));
  if found_names <> '[]'::jsonb then
    new.words := new.words || jsonb_build_object('magic', found_names);
  end if;
  return new;
end;
$$;
revoke execute on function private.keep_names_in_place_row() from public, anon, authenticated;
