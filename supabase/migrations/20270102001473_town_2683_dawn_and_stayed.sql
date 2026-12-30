-- A town's dawn, and the one who stayed (#2683; docs/specs/town.md, TWN13, TWN14; twn-83, twn-84). Data and logic only.
--   1. twn-84. One who stayed in a town is with the group again when its expedition has ended in that town. Nothing is written
--      at the end: private.went_without answers it from the visits, so the Undo of End expedition takes it back by itself.
--   2. While the party is away, the trail over a place's name works for one who stays, with what the group knew when it left:
--      visits and rows from before that time. What the group finds later comes with its return.
--   3. The lines of a trip (its days, its encounters, its votes, and the notes on them) name who was in the group when they
--      were written. private.trip_told opens them to one who stayed, after the return: the lines of the group that came
--      back to that town (private.trip_group). A note written since the next start waits again. The stored lists stay as they are, so nobody gains the right to undo. What was one player's own, a suggestion
--      and who shares a room stay with those they name.
--   4. The result of a check of a trip waits, for one who stays, until the group is back: also one that is open to the
--      others, with the words that the GM shows for it (public.revealed_words). The dawn that opens a result tells only the
--      devices of those who may read it.
--   5. twn-83. A dawn in a town opens the waiting secret results of the characters in towns: private.dawn_results, called by
--      private.town_dawn as the other three. A result belongs to those who went on its expedition (to everyone in play, for one
--      made between two). It opens when all of them are in a town: one on the road keeps it shut. A town's own encounter
--      check (`town:…`) stays the GM's.
--      THE WAY BACK: a clock that goes back, by "Set the time" or by the Undo of its advance, closes nothing: players have read
--      the result. private.dawn_openings remembers what a dawn opened, so the Undo of a later Start downtime leaves it open
--      too. An Undo that moves the clock on opens nothing (#1589).
--   6. A level that waits for downtime can be taken in a town after a dawn there: public.level_phase tells the app and
--      private.level_needs_met the same. Out of a town the time between expeditions counts as downtime (#1462); the database
--      asked for the stored mode there until now, and refused what the app offered.
-- WHO MAY READ IT: public.level_phase answers for the player's own characters and for the GM; for another's it tells only
-- whether an expedition is under way, which every member reads. private.dawn_openings: nobody but these functions.
-- Adds one table, one index and functions. Replaces nine functions (same signature, settings and rights) and the read rules of
-- check results and notes, and makes the signal of check results anew (4). Drops, renames and deletes no data; changes no row.

-- 1. Who is with the group ---------------------------------------------------------------------------------------------------

-- Whether that expedition's last place is in that town: for the character's group, when some who went are in it now, else for
-- another such group. A number that others used on the way, and that is used again since, says nothing of the return.
create function private.trip_ends_in(trip uuid, actor uuid, town uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select private.stands_in_town(p, t)
    from public.group_places v
    join public.places p on p.id = v.place_id and not p.undone
    join public.places t on t.id = trip_ends_in.town and not t.undone
    where v.expedition_id = trip_ends_in.trip and not v.undone and not v.moved_on
    order by
      exists (
        select 1 from public.expeditions x join public.actors a on a.id = any (x.who_went) left join public.party_group_members m on m.actor_id = a.id
        where x.id = v.expedition_id and coalesce(m.group_number, 1) = v.group_number
      ) desc,
      (v.group_number = coalesce((select m.group_number from public.party_group_members m where m.actor_id = trip_ends_in.actor), 1)) desc, v.created_at desc, v.id desc
    limit 1
  ), false);
$$;
revoke execute on function private.trip_ends_in(uuid, uuid, uuid) from public, anon, authenticated;

-- builds on: private.went_without from 20270102000180_town_2245_who_is_where.sql
create or replace function private.went_without(here public.character_settlements) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select x.id is distinct from (here).expedition_id and not ((here).actor_id = any (x.who_went))
      and not (x.ended_at is not null and private.trip_ends_in(x.id, (here).actor_id, (here).place_id))
    from public.expeditions x
    where x.campaign_id = (here).campaign_id and not x.undone
    order by x.created_at desc, x.id desc
    limit 1
  ), false);
$$;

-- 2. What one who stays knew ---------------------------------------------------------------------------------------------------

-- When the party left without a character who stays: the start of the first expedition that it has not heard of. Null for one
-- who is with the group. A hireling stays with its player's characters, so it knows what they know.
create function private.parted_since(actor uuid) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  here public.character_settlements;
  trip record;
  since timestamptz;
begin
  select * into here from public.character_settlements s where s.actor_id = parted_since.actor and s.left_by is null and not s.undone limit 1;
  if here.id is null then
    if private.hireling_stays(parted_since.actor) then
      select max(private.parted_since(a.id)) into since
      from public.actors h
      join public.actors a on a.campaign_id = h.campaign_id and a.owner_type = 'user' and a.owner_user_id = h.owner_user_id
        and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      where h.id = parted_since.actor;
    end if;
    return since;
  end if;
  if not private.went_without(here) then
    return null;
  end if;
  for trip in
    select x.id, x.created_at, x.ended_at, x.who_went from public.expeditions x
    where x.campaign_id = here.campaign_id and not x.undone
    order by x.created_at desc, x.id desc
  loop
    exit when trip.id = here.expedition_id or here.actor_id = any (trip.who_went)
      or (trip.ended_at is not null and private.trip_ends_in(trip.id, here.actor_id, here.place_id));
    since := trip.created_at;
  end loop;
  return since;
end;
$$;
revoke execute on function private.parted_since(uuid) from public, anon, authenticated;

-- Until when a reader knows a group's places, when their own characters of that group all stay; null for no such character.
create function private.trail_until(campaign uuid, group_no integer, reader uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select max(private.parted_since(a.id))
  from public.actors a left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
  where a.campaign_id = trail_until.campaign and coalesce(m.group_number, 1) = trail_until.group_no
    and a.owner_type = 'user' and a.owner_user_id = trail_until.reader and a.approval = 'approved' and a.status = 'active';
$$;
revoke execute on function private.trail_until(uuid, integer, uuid) from public, anon, authenticated;

-- private.place_shown, as it was at that time: by a row shown before it, or by a piece or the town's own page on a visit
-- before it.
create function private.place_shown_before(campaign uuid, group_no integer, place uuid, until timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
    exists (
      select 1 from public.place_row_shows s
      where s.place_id = place_shown_before.place and s.campaign_id = place_shown_before.campaign and s.group_number in (0, place_shown_before.group_no)
        and s.shown and not s.undone and not s.replaced and s.row_id not like 'service:%' and s.shown_at < place_shown_before.until
    ) and exists (
      select 1 from private.record_visits(place_shown_before.campaign, place_shown_before.group_no, place_shown_before.place) v
      where v.place_id = place_shown_before.place and v.created_at < place_shown_before.until
    )
  ) or exists (
    select 1 from private.group_visits(place_shown_before.campaign, place_shown_before.group_no, place_shown_before.place) v
    where v.created_at < place_shown_before.until and private.visit_shown(v.id)
  );
end;
$$;
revoke execute on function private.place_shown_before(uuid, integer, uuid, timestamptz) from public, anon, authenticated;

-- A place's name for players, as it was at that time: a name that the GM gave it since is news of the trip. By the log: the
-- first change after that time says what stood before it.
create function private.place_called(place public.places, until timestamptz) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  players text := (place).players_name;
  own text := (place).name;
  was jsonb;
begin
  if place_called.until <> 'infinity' then
    select e.before into was from public.events e
    where e.campaign_id = (place).campaign_id and e.target_table = 'places' and e.target_id = (place).id and e.created_at >= place_called.until and e.before ? 'players_name'
    order by e.seq limit 1;
    if found then
      players := was ->> 'players_name';
    end if;
    select e.before into was from public.events e
    where e.campaign_id = (place).campaign_id and e.target_table = 'places' and e.target_id = (place).id and e.created_at >= place_called.until and e.before ? 'name'
    order by e.seq limit 1;
    if found then
      own := was ->> 'name';
    end if;
  end if;
  return coalesce(nullif(players, ''), own);
end;
$$;
revoke execute on function private.place_called(public.places, timestamptz) from public, anon, authenticated;

-- Whether a place of the campaign got a name for players, or another one, for that entry since that time.
create function private.entry_named_since(campaign uuid, pack uuid, entry_id text, since timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places p
    where p.campaign_id = entry_named_since.campaign and p.pack_id = entry_named_since.pack
      and entry_named_since.entry_id = (select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n)
      and ((p.created_at >= entry_named_since.since and private.stock_trim(coalesce(p.players_name, '')) <> '')
        or private.place_called(p, entry_named_since.since) is distinct from private.place_called(p, 'infinity'))
  );
$$;
revoke execute on function private.entry_named_since(uuid, uuid, text, timestamptz) from public, anon, authenticated;

-- builds on: private.visited_places from 20270102001260_town_middle_repairs.sql
create or replace function private.visited_places(campaign uuid, as_player uuid, known jsonb)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reader uuid := private.town_reader(visited_places.campaign, visited_places.as_player);
begin
  return query
  -- The groups that the reader reads: all of it, or, for one who stays, what the group knew before it left (twn-84).
  with reads as materialized (
    select g.number, case when now_in.it then 'infinity'::timestamptz else private.trail_until(visited_places.campaign, g.number, reader) end as until
    from public.party_groups g
    cross join lateral (select private.group_read_as(visited_places.campaign, g.number, as_player) as it) now_in
    where g.campaign_id = visited_places.campaign
  ), visited as materialized (
    select v.group_number, (row_number() over (partition by v.group_number order by v.came, p.id))::integer as at, p.id as place_id,
      coalesce(v.town_name, private.plain_link_text(private.place_called(p, coalesce((select g.until from reads g where g.number = v.group_number), 'infinity')))) as place_name, p.pack_id, p.pack_entry_id, k.format_version
    from (
      select c.group_number, c.place_id, min(c.came) as came, max(c.place_name) as town_name
      from (
        select gp.group_number, gp.place_id, gp.created_at as came, null::text as place_name
        from reads g
        cross join lateral private.group_visits(visited_places.campaign, g.number) gp
        where g.until is not null and gp.created_at < g.until
        union all
        -- The places in towns that the reader's own characters are or were at, where something is open (#2247).
        select k.group_number, k.place_id, k.came, k.place_name
        from jsonb_to_recordset(coalesce(visited_places.known, '[]'::jsonb)) k(group_number integer, place_id uuid, place_name text, came timestamptz)
      ) c
      group by c.group_number, c.place_id
    ) v
    join public.places p on p.id = v.place_id and not p.undone
    -- The pack, while it is attached.
    left join public.packs k on k.id = p.pack_id
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = visited_places.campaign and cp.pack_id = p.pack_id)
  ),
  -- Each place of a pack with the places it sits in: the part of each entry players may read.
  chains as materialized (
    select v.group_number, v.at, v.place_id, v.pack_id, c.depth, (c.entry).pack_entry_id as entry_id,
      nullif(private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then private.stock_trim((c.entry).data ->> 'type') end, v.format_version), '') as kind
    from visited v
    cross join lateral private.place_chain(v.pack_id, v.pack_entry_id) c
    where v.format_version is not null
  ),
  -- The places above whose names the group may know: those above a place shown to it, or shown to it themselves. Named
  -- once each, however many places sit in them.
  shown as materialized (
    select v.group_number, v.at from visited v
    join reads g on g.number = v.group_number and g.until is not null
    where v.format_version is not null and private.place_shown(visited_places.campaign, v.group_number, v.place_id)
      and (g.until = 'infinity' or private.place_shown_before(visited_places.campaign, v.group_number, v.place_id, g.until))
  ),
  known as materialized (
    select d.group_number, d.pack_id, d.entry_id, private.known_entry_name(visited_places.campaign, d.group_number, d.pack_id, d.entry_id) as name
    from (
      select distinct c.group_number, c.pack_id, c.entry_id from chains c
      join shown s on s.group_number = c.group_number and s.at = c.at
      where exists (select 1 from chains a where a.group_number = c.group_number and a.pack_id = c.pack_id and a.entry_id = c.entry_id and a.depth > 0)
    ) d
    join reads g on g.number = d.group_number
    -- For one who stays, a name that came or changed since is left out: what it was is not kept.
    where g.until = 'infinity' or not private.entry_named_since(visited_places.campaign, d.pack_id, d.entry_id, g.until)
  ),
  above as (
    select c.group_number, c.at as holds, c.depth, c.kind, c.pack_id, c.entry_id, k.name
    from chains c
    join known k on k.group_number = c.group_number and k.pack_id = c.pack_id and k.entry_id = c.entry_id and k.name <> ''
    where c.depth > 0
  ),
  -- Each place above, with the number it has as a place visited, if it is one.
  held as (
    select a.group_number, a.pack_id, a.entry_id, min(array[a.holds, -a.depth]) as met,
      (select min(o.at) from chains o where o.group_number = a.group_number and o.pack_id = a.pack_id and o.entry_id = a.entry_id and o.depth = 0) as own_at
    from above a
    group by a.group_number, a.pack_id, a.entry_id
  ),
  numbered as (
    select h.group_number, h.pack_id, h.entry_id, coalesce(h.own_at,
      (select count(*) from visited v where v.group_number = h.group_number)::integer
        + (row_number() over (partition by h.group_number, h.own_at is null order by h.met))::integer) as at
    from held h
  )
  select v.group_number, v.at, v.place_id, v.place_name,
    null::text, -- place_number: the GM's (sfm-3, #2045).
    (select c.kind from chains c where c.group_number = v.group_number and c.at = v.at and c.depth = 0),
    coalesce((
      select jsonb_agg(jsonb_build_object('at', n.at, 'name', a.name, 'kind', a.kind) order by a.depth desc)
      from above a
      join numbered n on n.group_number = a.group_number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
      where a.group_number = v.group_number and a.holds = v.at
    ), '[]'::jsonb)
  from visited v
  order by v.group_number, v.at;
end;
$$;

-- builds on: public.places_to_suggest from 20270102001150_town_2255_known_road.sql
create or replace function public.places_to_suggest(campaign uuid, as_player uuid default null)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language sql stable security definer set search_path = '' as $$
  select v.* from private.visited_places(places_to_suggest.campaign, as_player, null) v
  -- One who stays suggests nothing (as before): the places that the group knew are for the trail alone.
  where private.group_read_as(places_to_suggest.campaign, v.group_number, as_player)
  order by v.group_number, v.at;
$$;

-- builds on: public.scene_place_rows from 20270102000170_town_2244_eyes.sql
create or replace function public.scene_place_rows(campaign uuid, as_player uuid default null)
returns table (group_number integer, place_id uuid, place_name text, show_id uuid, words jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reader uuid := private.town_reader(scene_place_rows.campaign, scene_place_rows.as_player);
begin
  return query
  with mine as materialized (
    -- As the trail (private.visited_places): one who stays reads what was open to the group before it left (twn-84).
    select r.number, r.until from (
      select g.number, case when private.group_read_as(scene_place_rows.campaign, g.number, scene_place_rows.as_player) then 'infinity'::timestamptz
        else private.trail_until(scene_place_rows.campaign, g.number, reader) end as until
      from public.party_groups g where g.campaign_id = scene_place_rows.campaign
    ) r where r.until is not null
  ),
  in_towns as materialized (
    -- Rows open to everyone at these places come to one who stays by private.town_rows, but for a row that the group has too.
    select k.group_number, k.place_id from private.town_places_known(scene_place_rows.campaign, (select reader where exists (select 1 from mine m where m.until <> 'infinity'))) k
  ),
  live as materialized (
    select s.id, s.place_id, s.group_number, s.row_id, s.table_row, s.words, s.book_order, s.shown_at
    from public.place_row_shows s
    where s.campaign_id = scene_place_rows.campaign and s.shown and not s.undone and not s.replaced
      and (s.group_number = 0 or s.group_number in (select m.number from mine m)) and s.row_id not like 'service:%'
  ),
  open_at as materialized (
    select a.number, p.id as place_id, p.pack_id, p.pack_entry_id, private.place_called(p, a.until) as said, seen.here, a.until
    from (select distinct m.number, m.until, l.place_id from live l join mine m on l.group_number in (0, m.number)) a
    join public.places p on p.id = a.place_id and not p.undone
    cross join lateral (
      select bool_or(v.place_id = p.id) as here, bool_or(v.place_id = p.id or t.town -> ('place:' || p.pack_entry_id) ->> 'shown' = 'true') as told
      from private.record_visits(scene_place_rows.campaign, a.number, p.id) v
      join public.places t on t.id = v.place_id
      where v.created_at < a.until
    ) seen
    where seen.told
  ),
  book as (
    select o.place_id, private.stock_trim(b.value ->> 'id') as row_id, min(b.ord) as ord
    from (select distinct r.place_id, r.pack_id, r.pack_entry_id from open_at r) o
    cross join lateral private.location_now(o.pack_id, o.pack_entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where jsonb_typeof(b.value -> 'id') = 'string'
    group by 1, 2
  )
  select o.number, o.place_id, private.plain_link_text(o.said), r.id, private.place_words_read(r.words)
  from open_at o
  join live r on r.place_id = o.place_id and (r.group_number = o.number or (r.group_number = 0 and o.here))
  left join book on book.place_id = r.place_id and book.row_id = r.row_id
  -- A row of the group's own that is open to everyone too, at a place where it reads that one. Joined, not asked row by row.
  left join live z on z.group_number = 0 and r.group_number > 0 and z.place_id = r.place_id and z.row_id = r.row_id
    and coalesce(z.table_row, -1) = coalesce(r.table_row, -1)
  where (z.id is null or not o.here)
    and (o.until = 'infinity' or case
      when r.group_number = 0 and exists (select 1 from in_towns k where k.group_number = o.number and k.place_id = o.place_id)
        then exists (select 1 from live w where w.group_number = o.number and w.place_id = r.place_id and w.row_id = r.row_id and coalesce(w.table_row, -1) = coalesce(r.table_row, -1))
      else r.shown_at < o.until end)
  order by o.number, o.place_id, coalesce(book.ord, r.book_order), r.table_row, r.shown_at, r.id;
end;
$$;

-- 3. The lines of a trip -------------------------------------------------------------------------------------------------------

-- The group of that expedition whose lines one who stayed in that town hears: the one that came back there, by its last
-- place; the lowest number of several, and of all when none did. Not by the group a character is in today: a number is used
-- again for others.
create function private.trip_group(trip uuid, town uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select v.group_number
  from (
    select distinct on (g.group_number) g.group_number, g.place_id from public.group_places g
    where g.expedition_id = trip_group.trip and not g.undone and not g.moved_on
    order by g.group_number, g.created_at desc, g.id desc
  ) v
  left join public.places p on p.id = v.place_id and not p.undone
  left join public.places t on t.id = trip_group.town and not t.undone
  order by coalesce(p.id is not null and t.id is not null and private.stands_in_town(p, t), false) desc, v.group_number
  limit 1;
$$;
revoke execute on function private.trip_group(uuid, uuid) from public, anon, authenticated;

-- Whether a group's line is of a trip that the reader has heard of since: a character of theirs, in that group now, stayed in a
-- town when that expedition left, and the group is back from it: the group that came back to that town. `at`: when the thing
-- that is read was written, when that is not the line itself (a note on it). Never of a table whose lines name their own few
-- readers.
create function private.trip_told(campaign uuid, line bigint, at timestamptz default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  told record;
  trip record;
  one record;
  since timestamptz;
begin
  -- Most readers never stayed anywhere.
  if not exists (
    select 1 from public.actors a join public.character_settlements s on s.actor_id = a.id and not s.undone
    where a.campaign_id = trip_told.campaign and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
  ) then
    return false;
  end if;
  select e.target_table, e.audience, e.group_number, e.created_at into told from public.events e where e.campaign_id = trip_told.campaign and e.seq = trip_told.line;
  -- A line with no group's number names its own few readers (a fight in a town, #2278): it is of no trip.
  if told.audience is distinct from 'group' or told.group_number is null or told.target_table not in ('travel_groups', 'encounter_answers', 'scene_votes') then
    return false;
  end if;
  -- A start that was undone counts here: nobody comes back from that trip, so its lines stay with those who went.
  select x.id, x.created_at, x.who_went, x.undone into trip from public.expeditions x
  where x.campaign_id = trip_told.campaign and x.created_at <= told.created_at
  order by x.created_at desc, x.id desc limit 1;
  if trip.created_at is null or trip.undone then
    return false;
  end if;
  for one in
    select a.id, stay.place_id from public.actors a
    cross join lateral (
      select s.place_id from public.character_settlements s
      where s.actor_id = a.id and not s.undone and s.created_at <= trip.created_at
      order by s.created_at desc, s.id desc limit 1
    ) stay
    where a.campaign_id = trip_told.campaign and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and not (a.id = any (trip.who_went))
  loop
    continue when private.trip_group(trip.id, one.place_id) is distinct from told.group_number;
    since := private.parted_since(one.id);
    if since is null or greatest(told.created_at, trip_told.at) < since then
      return true;
    end if;
  end loop;
  return false;
end;
$$;
revoke execute on function private.trip_told(uuid, bigint, timestamptz) from public, anon;
grant execute on function private.trip_told(uuid, bigint, timestamptz) to authenticated, service_role;

-- The same for a group's note: by the line at the bottom that it stands on, and by when the note was last written.
create function private.trip_note_told(line uuid, at timestamptz) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return line is not null and coalesce((select private.trip_told(e.campaign_id, e.seq, trip_note_told.at) from public.events e where e.id = private.note_ground(line)), false);
end;
$$;
revoke execute on function private.trip_note_told(uuid, timestamptz) from public, anon;
grant execute on function private.trip_note_told(uuid, timestamptz) to authenticated, service_role;

-- Whether a check's result is of a trip that this reader has not heard of yet: each of their characters stays in a town, and
-- the party left without them on that trip or before it. One of no expedition goes by its own time: the party may be back
-- from the road in another town. The results of a trip whose start was undone stay with those who went.
create function private.check_result_untold_to(result uuid, reader uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  trip record;
  stays boolean;
begin
  select r.campaign_id, coalesce(x.created_at, r.created_at) as created_at, x.who_went, coalesce(x.undone, false) as undone into trip
  from public.check_results r left join public.expeditions x on x.id = r.expedition_id
  where r.id = check_result_untold_to.result;
  if trip.undone and cardinality(trip.who_went) > 0 then
    select not bool_or(a.id = any (trip.who_went)) into stays
    from public.actors a
    where a.campaign_id = trip.campaign_id and a.owner_type = 'user' and a.owner_user_id = check_result_untold_to.reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
    return coalesce(stays, false);
  end if;
  if trip.campaign_id is null or not exists (
    select 1 from public.actors a join public.character_settlements s on s.actor_id = a.id and s.left_by is null and not s.undone
    where a.campaign_id = trip.campaign_id and a.owner_type = 'user' and a.owner_user_id = check_result_untold_to.reader
  ) then
    return false;
  end if;
  select bool_and(coalesce(trip.created_at >= private.parted_since(a.id), false)) into stays
  from public.actors a
  where a.campaign_id = trip.campaign_id and a.owner_type = 'user' and a.owner_user_id = check_result_untold_to.reader
    and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
  return coalesce(stays, false);
end;
$$;
revoke execute on function private.check_result_untold_to(uuid, uuid) from public, anon, authenticated;

create function private.check_result_untold(result uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.check_result_untold_to(check_result_untold.result, (select auth.uid()));
$$;
revoke execute on function private.check_result_untold(uuid) from public, anon;
grant execute on function private.check_result_untold(uuid) to authenticated, service_role;

-- The words that the GM shows for a check's hit follow its result. A later change of this function keeps that test.
-- builds on: public.revealed_words from 20261126200000_sf_7a_reveal_words.sql
create or replace function public.revealed_words(campaign uuid)
returns table (id uuid, words text, shown_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.words, r.shown_at
  from public.check_reveals r
  join public.check_results c on c.id = r.check_result_id and not c.undone
  where r.campaign_id = revealed_words.campaign and not r.taken_back and private.is_member(revealed_words.campaign)
    and (private.is_gm(revealed_words.campaign) or not private.check_result_untold(c.id))
  order by r.shown_at desc, r.id;
$$;

-- builds on: the policy "check results: the GM reads, members once revealed" from 20261222131000_fix_1193_trap_answer_hidden.sql
alter policy "check results: the GM reads, members once revealed" on public.check_results
  using (
    private.is_gm(campaign_id)
    or (
      private.is_member(campaign_id) and revealed and not undone
      and case when check_key like 'trap:%' then private.trap_revealed(campaign_id, check_key, name) else true end
      and not private.check_result_untold(id)
    )
  );

-- builds on: the policy "notes: read what you may see" from 20261222122000_fix_1585_note_follows_line.sql
alter policy "notes: read what you may see" on public.notes
  using (
    (
      private.is_gm(campaign_id)
      or (
        private.is_member(campaign_id)
        and (
          audience = 'all'
          or (audience = 'owner' and owner_user_id = (select auth.uid()))
          or (audience = 'group' and (coalesce((select auth.uid()) = any (group_user_ids), false) or private.trip_note_told(annotates_event_id, updated_at)))
        )
        and (reveal_at = 'now' or private.event_revealed(annotates_event_id))
      )
    )
    and case when annotates_event_id is not null then private.note_line_readable(annotates_event_id) else true end
  );

-- 4. The dawn ------------------------------------------------------------------------------------------------------------------

create table private.dawn_openings (
  check_result_id uuid primary key references public.check_results (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The dawn.
  at_seconds bigint not null
);
create index dawn_openings_campaign on private.dawn_openings (campaign_id);
alter table private.dawn_openings enable row level security;
revoke all on private.dawn_openings from public, anon, authenticated;

-- The signal of a result that opens by itself is not the campaign's: private.dawn_results tells those who may read it. (Start
-- downtime writes the campaign's own row, so everyone hears of that as before.) The same trigger, in two: a condition on what
-- a row was can't stand on an insert.
drop trigger tick_campaign on public.check_results;
create constraint trigger tick_campaign after insert or delete on public.check_results
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger tick_campaign_changed after update on public.check_results
  deferrable initially deferred for each row when (not (new.revealed and not old.revealed and not new.revealed_by_hand)) execute function private.tick_campaign_row();

-- Asked at each step of the clock: only what still waits.
create index check_results_waiting on public.check_results (campaign_id, at_seconds) where not revealed and not undone and secret;

-- The line of a note on a result that a dawn opened comes with it, as at a Start downtime.
create function private.note_opened_by_dawn(note uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.notes n
    join public.events e on e.id = private.note_ground(n.annotates_event_id) and e.target_table = 'check_results'
    join private.dawn_openings d on d.check_result_id = e.target_id
    where n.id = note_opened_by_dawn.note
  );
$$;
revoke execute on function private.note_opened_by_dawn(uuid) from public, anon;
grant execute on function private.note_opened_by_dawn(uuid) to authenticated, service_role;

-- builds on: private.event_readable from 20270102000020_speed_2311_log_access_check.sql
create or replace function private.event_readable(campaign uuid, target_table text, target_id uuid, after jsonb, before jsonb, reveal_at text, seq bigint, audience text, owner_user_id uuid, group_user_ids uuid[])
returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  readable boolean;
begin
  if not private.is_member(campaign) then
    return false; -- The GM is a member, so this is neither.
  end if;

  -- Is it for this reader? Then: is it told by now? Then: is it a trap's answer whose trap is still hidden?
  readable := audience = 'all'
    or (audience = 'owner' and owner_user_id = auth.uid())
    or (audience = 'group' and coalesce(auth.uid() = any (group_user_ids), false));
  -- A line of a trip, for one who stayed and is with the group again (twn-84).
  if readable is not true and audience = 'group' and not private.is_gm(campaign) then
    readable := case when target_table = 'notes' then private.trip_note_told((coalesce(after, before) ->> 'annotates_event_id')::uuid,
        (select e.created_at from public.events e where e.campaign_id = event_readable.campaign and e.seq = event_readable.seq))
      else private.trip_told(campaign, seq) end;
  end if;
  if readable is distinct from false and reveal_at is distinct from 'now' then
    readable := readable and (
      reveal_at = 'now'
      or private.revealed_by_downtime(campaign, seq)
      or (target_table = 'check_results' and private.check_result_revealed(target_id))
      or (target_table = 'notes' and private.note_opened_by_dawn(target_id)));
  end if;
  if readable is distinct from false and target_table = 'check_results' then
    readable := readable and not private.check_result_hidden_trap(target_id) and not private.check_result_untold(target_id);
  end if;
  -- The words that the GM showed for a check: as its result.
  if readable is distinct from false and target_table = 'check_reveals' then
    readable := readable and not coalesce((select private.check_result_untold(w.check_result_id) from public.check_reveals w where w.id = event_readable.target_id), false);
  end if;
  if readable then
    return true;
  end if;

  -- What the member's part does not give, the GM reads, except a line about another person's draft.
  if private.is_gm(campaign) then
    return readable or not private.is_others_draft_event(target_table, target_id, coalesce(after, before));
  end if;
  return readable;
end;
$$;

-- builds on: private.opened_by_downtime from 20261225030000_fix_1589_downtime_undo_checks.sql
create or replace function private.opened_by_downtime(campaign uuid, result uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  -- What a town's dawn opened stays open, as what a Downtime that stands opened (twn-83).
  return exists (select 1 from private.dawn_openings d where d.check_result_id = result) or exists (
    select 1 from public.events l
    where l.campaign_id = campaign and l.target_table = 'check_results' and l.target_id = result
      and l.after ->> 'undone' = 'false'
      and private.downtime_since(campaign, l.seq, (
        select min(u.seq) from public.events u
        where u.campaign_id = campaign and u.target_table = 'check_results' and u.target_id = result
          and u.seq > l.seq and u.after ->> 'undone' = 'true'
      ))
  );
end;
$$;

-- What a dawn does to the results that wait, in the shape of the other three. An Undo opens nothing; a way back closes nothing.
create function private.dawn_results(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  waits uuid[];
begin
  if undo or step not in ('ask', 'dawn') or not exists (
    select 1 from public.check_results r
    where r.campaign_id = campaign and not r.revealed and not r.undone and r.secret and r.at_seconds < at and r.check_key not like 'town:%'
  ) then
    return false;
  end if;
  if step = 'ask' then
    -- With everyone on the road there is nothing to do: said before the hours of the day are worked out.
    return not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone)
      or exists (select 1 from public.character_settlements s where s.campaign_id = campaign and s.left_by is null and not s.undone)
      or exists (select 1 from public.party_groups g cross join lateral private.town_of_group(campaign, g.number) t where g.campaign_id = campaign and t.id is not null);
  end if;
  with cast_now as materialized (
    select a.id from public.actors a where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ), trips as materialized (
    -- Each trip with a result that waits, and those of it who are in play; everyone in play for none, or when nobody of it is.
    select w.expedition_id, coalesce(nullif(array(select c.id from cast_now c where c.id = any (x.who_went)), '{}'), array(select c.id from cast_now c)) as people
    from (
      select distinct r.expedition_id from public.check_results r
      where r.campaign_id = campaign and not r.revealed and not r.undone and r.secret and r.at_seconds < at and r.check_key not like 'town:%'
    ) w left join public.expeditions x on x.id = w.expedition_id
  )
  select array_agg(r.id order by r.id) into waits
  from public.check_results r join trips t on t.expedition_id is not distinct from r.expedition_id
  where r.campaign_id = campaign and not r.revealed and not r.undone and r.secret and r.at_seconds < at and r.check_key not like 'town:%'
    and cardinality(t.people) > 0 and not exists (select 1 from unnest(t.people) p(id) where not here ? p.id::text);
  if waits is null then
    return true;
  end if;
  perform set_config('grimoire.revealing', 'on', true);
  perform 1 from public.check_results r where r.id = any (waits) order by r.id for no key update;
  with opened as (
    update public.check_results r set revealed = true where r.id = any (waits) and not r.revealed and not r.undone returning r.id
  )
  insert into private.dawn_openings (check_result_id, campaign_id, at_seconds) select o.id, campaign, at from opened o on conflict do nothing;
  perform set_config('grimoire.revealing', '', true);
  -- The devices of those who may read one of them now, each by its own signal: the campaign's would tell one who stays that
  -- something opened.
  perform private.tick_person(campaign, m.user_id) from (
    select m.user_id from public.members m
    where m.campaign_id = campaign and exists (select 1 from unnest(waits) w(id) where m.base_role = 'gm' or not private.check_result_untold_to(w.id, m.user_id))
    order by m.user_id
  ) m;
  return true;
end;
$$;
revoke execute on function private.dawn_results(uuid, text, bigint, jsonb, boolean) from public, anon, authenticated;

-- builds on: private.town_dawn from 20270102001120_town_2273_rest.sql
create or replace function private.town_dawn() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid := new.campaign_id;
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting', 'grimoire.own_trade', 'grimoire.own_dawn'];
  kept text[];
  undo boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  back boolean := new.seconds < old.seconds;
  hours record;
  here jsonb := '{}'::jsonb;
  passed record;
begin
  if not back and not (
    private.dawn_lodging(campaign, 'ask', new.seconds, here, undo) or private.dawn_rest(campaign, 'ask', new.seconds, here, undo) or private.dawn_lifestyle(campaign, 'ask', new.seconds, here, undo)
    or private.dawn_results(campaign, 'ask', new.seconds, here, undo)
  ) then
    return null;
  end if;
  select array_agg(coalesce(current_setting(s.name, true), '') order by s.at) into kept from unnest(settings) with ordinality s(name, at);
  perform set_config('grimoire.own_trade', 'on', true), set_config('grimoire.own_dawn', 'on', true), set_config('grimoire.reverting', '', true);
  if back then
    perform private.dawn_lifestyle(campaign, 'back', new.seconds, here, undo);
    perform private.dawn_rest(campaign, 'back', new.seconds, here, undo);
    perform private.dawn_lodging(campaign, 'back', new.seconds, here, undo);
  else
    select * into hours from private.dawn_and_dusk(campaign);
    perform set_config('ogham.dawn_rests', '', true);
    for passed in
      select t.at, t.what
      from generate_series(old.seconds / hours.day, new.seconds / hours.day) d(day)
      cross join lateral (values
        (d.day * hours.day + case when d.day = hours.first_day then hours.first_dawn else hours.dawn end, 'dawn'),
        (d.day * hours.day + case when d.day = hours.first_day then hours.first_dusk else hours.dusk end, 'dusk')
      ) t(at, what)
      where t.at > old.seconds and t.at <= new.seconds
      union
      select r.ends_seconds, 'rest' from public.town_rests r
      where r.campaign_id = campaign and r.ended_by is null and not r.undone and r.ends_seconds > old.seconds and r.ends_seconds <= new.seconds
      order by 1, 2
    loop
      if here = '{}'::jsonb then
        select jsonb_build_object('day', hours.day) || coalesce(jsonb_object_agg(a.id, w.town), '{}'::jsonb) into here
        from public.actors a cross join lateral private.town_where(campaign, a.id) w
        where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and w.town is not null;
      end if;
      exit when not (
        private.dawn_lodging(campaign, 'ask', passed.at, here, undo) or private.dawn_rest(campaign, 'ask', passed.at, here, undo) or private.dawn_lifestyle(campaign, 'ask', passed.at, here, undo)
        or private.dawn_results(campaign, 'ask', passed.at, here, undo)
      );
      if passed.what = 'rest' then
        perform private.dawn_rest(campaign, passed.what, passed.at, here, undo);
        continue;
      end if;
      perform private.dawn_lodging(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_rest(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_lifestyle(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_results(campaign, passed.what, passed.at, here, undo);
    end loop;
  end if;
  perform set_config(s.name, kept[s.at], true) from unnest(settings) with ordinality s(name, at);
  return null;
end;
$$;

-- 5. A new level ---------------------------------------------------------------------------------------------------------------

-- The clock when a character's group came to the town where the character is now: at the first of the visits there that ended
-- the expedition that brought it. What the clock said then stands in the log; for want of a line, the expedition's start.
create function private.came_to_town_at(campaign uuid, actor uuid, town uuid) returns bigint
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  trip public.expeditions;
  brought uuid;
  group_no integer;
  visit record;
  came timestamptz;
begin
  select c.expedition_id into brought from private.characters_in_towns(campaign) c where c.actor_id = actor;
  select * into trip from public.expeditions x
  where x.campaign_id = campaign and not x.undone and (brought is null or x.id = brought)
  order by x.created_at desc, x.id desc limit 1;
  if trip.id is null then
    return 0;
  end if;
  select v.group_number into group_no from public.group_places v
  where v.expedition_id = trip.id and not v.undone
  order by (v.group_number = coalesce((select m.group_number from public.party_group_members m where m.actor_id = actor), 1)) desc, v.created_at desc, v.id desc limit 1;
  for visit in
    select v.created_at, private.stands_in_town(p, t) as there
    from public.group_places v join public.places p on p.id = v.place_id join public.places t on t.id = town
    where v.expedition_id = trip.id and v.group_number = group_no and not v.undone
    order by v.created_at desc, v.id desc
  loop
    exit when not visit.there;
    came := visit.created_at;
  end loop;
  return coalesce((
    select (e.after ->> 'seconds')::bigint
    from public.campaign_clocks c join public.events e on e.campaign_id = campaign and e.target_table = 'campaign_clocks' and e.target_id = c.id
    where c.campaign_id = campaign and e.created_at <= came and e.after ? 'seconds'
    order by e.seq desc limit 1
  ), trip.started_at);
end;
$$;
revoke execute on function private.came_to_town_at(uuid, uuid, uuid) from public, anon, authenticated;

-- What the time gate of a level reads for a character. In a town, downtime comes with the first dawn there (twn-83), also
-- while an expedition is under way. Anywhere else it is an adventure while one is under way, and downtime between two (#1462).
create function private.level_phase(campaign uuid, actor uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  under_way boolean := exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone);
  town uuid;
begin
  if not under_way and exists (select 1 from public.campaigns c where c.id = campaign and c.mode = 'downtime') then
    return 'downtime';
  end if;
  select w.town into town from private.town_where(campaign, actor) w;
  if town is null then
    return case when under_way then 'adventure' else 'downtime' end;
  end if;
  return case when private.next_dawn_or_dusk(campaign, private.came_to_town_at(campaign, actor, town), 'dawn') <= private.clock_now(campaign) then 'downtime' else 'adventure' end;
end;
$$;
revoke execute on function private.level_phase(uuid, uuid) from public, anon, authenticated;

-- The same for the app: the player's own characters and the GM's any. For another's, for one that is not there and in another
-- campaign it tells no more than a member reads of the expeditions.
create function public.level_phase(campaign uuid, actor uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not private.is_member(campaign) then
    return null;
  end if;
  if exists (
    select 1 from public.actors a
    where a.id = actor and a.campaign_id = campaign and (private.is_gm(campaign) or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())))
  ) then
    return private.level_phase(campaign, actor);
  end if;
  return case when exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then 'adventure' else 'downtime' end;
end;
$$;
revoke execute on function public.level_phase(uuid, uuid) from public, anon;
grant execute on function public.level_phase(uuid, uuid) to authenticated, service_role;

-- builds on: private.level_needs_met from 20261226000000_fix_1994_rules_set_option_off.sql
create or replace function private.level_needs_met(hero public.actors, class_at integer, to_level integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  class_ref text := hero.classes -> class_at ->> 'classRef';
  xp numeric := case when jsonb_typeof(hero.classes -> class_at -> 'xp') = 'number' then (hero.classes -> class_at ->> 'xp')::numeric else 0 end;
  starts numeric;
  moves boolean;
  in_adventure boolean;
  level_when text;
  sets jsonb;
  level_up jsonb;
  gates jsonb := '[]'::jsonb;
  gate jsonb;
  spec text;
  units jsonb;
  week bigint;
  i integer;
begin
  if exists (
    select 1 from public.given_levels g
    where g.actor_id = hero.id and g.class_index = level_needs_met.class_at and g.level = level_needs_met.to_level and not g.undone
  ) then
    return true;
  end if;

  select min(r.xp), bool_or(private.key_may_move(hero.campaign_id, 'class', c.data, 'xpTableId') or private.key_may_move(hero.campaign_id, 'xpTable', t.data, 'levels'))
  into starts, moves
  from private.entries_named(hero.campaign_id, 'class', class_ref) c
  cross join lateral private.entries_named(hero.campaign_id, 'xpTable', c.data ->> 'xpTableId') t
  left join lateral (
    select (l.value ->> 'xp')::numeric as xp
    from jsonb_array_elements(case when jsonb_typeof(t.data -> 'levels') = 'array' then t.data -> 'levels' else '[]'::jsonb end) with ordinality l(value, n)
    where l.value -> 'level' = to_jsonb(level_needs_met.to_level) and jsonb_typeof(l.value -> 'xp') = 'number'
    order by l.n
    limit 1
  ) r on true;
  if starts is not null and not moves and xp < starts then
    return false;
  end if;

  select private.level_phase(hero.campaign_id, hero.id) = 'adventure', c.settings ->> 'levelUpWhen' into in_adventure, level_when from public.campaigns c where c.id = hero.campaign_id;
  -- The campaign's own switch: levels in downtime only, whatever the setting rules say.
  if level_when = 'downtime' and in_adventure then
    return false;
  end if;

  -- A rules set that speaks of gates in a way not surely read here (a part, an id two packs have, a hidden section, a
  -- patch, a choice that can't be told, its own option among them): its gates hold nothing. One its option switches off
  -- has none.
  if exists (
    select 1
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    cross join lateral (select private.entry_whole(e.id) as data) w
    left join lateral jsonb_each(case when jsonb_typeof(w.data -> 'byOption') = 'object' then w.data -> 'byOption' else '{}'::jsonb end) o
      on jsonb_typeof(o.value) = 'object' and o.value ? 'levelUp'
    where cp.campaign_id = hero.campaign_id
      and (o.key is not null or w.data -> 'levelUp' ?| array['gates', 'when', 'byOption'])
      and private.rules_set_option_on(hero.campaign_id, w.data) is not false
      and (private.rules_set_option_on(hero.campaign_id, w.data) is null
        or w.data ? 'part'
        or w.data -> 'levelUp' is distinct from e.data -> 'levelUp'
        or w.data -> 'levelUp' ? 'byOption'
        or jsonb_typeof(w.data #> '{levelUp,when}') = 'object'
        or (o.key is not null and (o.key ~ '[,:]' or w.data -> 'byOption' is distinct from e.data -> 'byOption' or private.option_spec_on(hero.campaign_id, o.key) is null))
        or exists (
          select 1 from public.campaign_packs other
          join public.library_entries x on x.pack_id = other.pack_id and x.kind = 'rulesSet' and x.pack_entry_id = e.pack_entry_id
          where other.campaign_id = cp.campaign_id and other.pack_id <> cp.pack_id
        )
        or private.key_may_move(hero.campaign_id, 'rulesSet', '{}'::jsonb, 'levelUp'))
  ) then
    return true;
  end if;

  -- The top rules set that says (the app's levelGatesOf): its gates, or the older `when`.
  sets := private.campaign_rules_sets(hero.campaign_id);
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    level_up := sets -> i -> 'levelUp';
    if jsonb_typeof(level_up -> 'gates') = 'array' then
      gates := level_up -> 'gates';
      exit;
    elsif level_up ->> 'when' in ('downtime', 'anyTime') then
      gates := case when level_up ->> 'when' = 'downtime' then '[{"kind": "time"}]'::jsonb else '[]'::jsonb end;
      exit;
    end if;
  end loop;

  for gate in select g.value from jsonb_array_elements(gates) g loop
    spec := case jsonb_typeof(gate -> 'option')
      when 'array' then (select string_agg(o.value #>> '{}', ',') from jsonb_array_elements(gate -> 'option') o where jsonb_typeof(o.value) = 'string')
      when 'string' then gate ->> 'option' end;
    if private.stock_trim(coalesce(spec, '')) <> '' and private.option_spec_on(hero.campaign_id, spec) is not true then
      continue;
    end if;
    if gate ->> 'kind' = 'time' and in_adventure and level_when is distinct from 'anyTime' then
      return false;
    end if;
    if gate ->> 'kind' = 'requirement' then
      -- Training: done, or allowed and its weeks run on the campaign's clock. A week as the app may count it: the
      -- calendar's, never longer than seven days.
      units := private.campaign_units(hero.campaign_id, sets);
      week := least((units ->> 'week')::bigint, 7 * (units ->> 'day')::bigint);
      if not exists (
        select 1 from public.trainings t
        where t.actor_id = hero.id and t.level = level_needs_met.to_level and not t.undone
          and (t.state = 'done' or (t.state = 'allowed' and private.clock_now(hero.campaign_id) - t.started_clock >= t.weeks * week))
      ) then
        return false;
      end if;
    end if;
  end loop;
  return true;
end;
$$;
