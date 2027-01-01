-- Where each player's own characters are in a town, and what is open to them there, in the players' reads (#2247, TWN 4;
-- docs/specs/town.md, "What each player may read"; L1, L5; twn-55).
-- Naming the places of a large town is the slow part. So the small read that each change sends first (#2336) names only the
-- place where a character is now, and the rest is a part that it leaves out, worked out once in the two larger reads.
--   1. private.town_reader: whose read it is.
--   2. private.town_places_here: where the reader's own characters are now, if a row is open to everyone there (#2244).
--      private.town_places_known: that, and the places they were at (#2245), each while its name is the reader's to read.
--      One who stays while the party is away has them too.
--   3. private.town_rows: the open rows of such places, beside those of public.scene_place_rows, which reads what the groups
--      visited. public.visited_place_names has the places too, so they stay in What we know after the character left.
--   4. private.rules_of_place: the rules of a place and of those around it, out of public.place_rules_for_players.
--   5. private.scene_part_town: the `town` part, small. private.scene_parts_town_known: the `town_known` part (who is where,
--      the names, the open words of the places left) with the visited places. private.town_mark says in both whether what is
--      kept of the second is still the reader's to read. The shops, orders, rooms and the arrival have a function each,
--      empty until its own ticket. public.town_whereabouts answers as before.
--   6. public.scene_for_players sends both parts, public.scene_now_for_players the small one, public.scene_ways_for_players
--      the other.
-- Nothing says that more exists: a place with nothing open has no id here, as one that the pack has no text for.
-- Adds seventeen functions and replaces six (same signatures, settings and rights). Changes no table and no stored row.
-- Drops, renames and deletes nothing.
-- The helpers are plpgsql, which keeps its query plans for the session: planning was most of their time.
-- no-canary: nothing new is in public; the new parts and the rows are swept in the reads that carry them (secrets 86 to 91).

-- 1. --------------------------------------------------------------------------------------------------------------------

-- Whose read it is: the reader themselves, or the member that the campaign's GM reads as (private.group_read_as's rule).
-- Null: nobody whose read this may be.
create function private.town_reader(campaign uuid, as_player uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select case
    when town_reader.as_player is null then case when private.is_member(town_reader.campaign) then (select auth.uid()) end
    when private.is_gm(town_reader.campaign) and exists (
      select 1 from public.members m where m.campaign_id = town_reader.campaign and m.user_id = town_reader.as_player
    ) then town_reader.as_player
  end;
$$;
revoke execute on function private.town_reader(uuid, uuid) from public, anon, authenticated;

-- 2. --------------------------------------------------------------------------------------------------------------------

-- The campaign's places with a row open to everyone, each with its key in a town's list.
create function private.town_places_open(campaign uuid) returns table (place_id uuid, pack_id uuid, now_key text, said text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select p.id, p.pack_id, 'place:' || coalesce(private.place_id_now(p.pack_id, p.pack_entry_id), p.pack_entry_id),
    private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))
  from public.places p
  where p.campaign_id = town_places_open.campaign and not p.undone and p.id in (
    select s.place_id from public.place_row_shows s
    where s.campaign_id = town_places_open.campaign and s.group_number = 0 and s.shown and not s.undone and not s.replaced and s.row_id not like 'service:%'
  );
end;
$$;
revoke execute on function private.town_places_open(uuid) from public, anon, authenticated;

-- What a reader can name in these towns, as private.town_names_to gives it, with the town's id. Worked out once in a read.
create function private.town_names_in(towns uuid[], reader uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select coalesce(jsonb_agg(jsonb_build_object('town_id', t.id) || to_jsonb(n) order by t.id, n.common, lower(n.name), n.entry_key), '[]'::jsonb)
  from public.places t
  cross join lateral private.town_names_to(t, town_names_in.reader) n
  where t.id = any (town_names_in.towns)
  );
end;
$$;
revoke execute on function private.town_names_in(uuid[], uuid) from public, anon, authenticated;

-- Every character in a town (private.characters_in_towns), as one value that the parts below share.
create function private.town_cast(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from private.characters_in_towns(town_cast.campaign) c;
$$;
revoke execute on function private.town_cast(uuid) from public, anon, authenticated;

-- Where each of the reader's own characters in a town is now, where a row is open to everyone. The place where a character
-- is has a name for its own player whatever its eye (private.town_names_to), so that one place is named here, by the same
-- function as there, and not the whole town. `cast_in`: private.town_cast, worked out once in a read.
create function private.town_places_here(campaign uuid, reader uuid, cast_in jsonb)
returns table (actor_id uuid, group_number integer, place_id uuid, place_name text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with stands as materialized (
    select c.actor_id, c.town_id, c.spot
    from jsonb_to_recordset(town_places_here.cast_in) c(actor_id uuid, owner_user_id uuid, town_id uuid, spot text)
    where c.owner_user_id = town_places_here.reader
  ), open_places as materialized (
    select o.* from private.town_places_open(town_places_here.campaign) o where exists (select 1 from stands)
  ), found as (
    select w.actor_id, o.place_id, o.said from stands w join open_places o on o.place_id = w.town_id
    where w.spot is null
    union all
    select w.actor_id, o.place_id, private.plain_link_text(n.name)
    from stands w
    join public.places t on t.id = w.town_id and not t.undone
    cross join lateral (select private.town_key_now(t, w.spot) as now_key) k
    join open_places o on o.pack_id = t.pack_id and o.now_key = k.now_key and o.place_id <> t.id
    left join lateral private.location_now(t.pack_id, substr(k.now_key, 7)) e on true
    cross join lateral private.town_place_name(t, substr(k.now_key, 7), coalesce(t.town -> k.now_key ->> 'name', e.data ->> 'name')) n
    where left(w.spot, 6) = 'place:' and n.name is not null
  )
  select f.actor_id, coalesce(min(m.group_number), 1), f.place_id, min(f.said)
  from found f
  left join public.party_group_members m on m.campaign_id = town_places_here.campaign and m.actor_id = f.actor_id
  group by 1, 3;
end;
$$;
revoke execute on function private.town_places_here(uuid, uuid, jsonb) from public, anon, authenticated;

-- Those, and the places they were at. `came`: when it first moved there; infinity for one who came with the party. `names`:
-- private.town_names_in for these towns at least, where the read has them already.
-- Asked from the open rows, so a campaign with none open in a town pays one look.
create function private.town_places_known(campaign uuid, reader uuid, names jsonb default null)
returns table (actor_id uuid, group_number integer, place_id uuid, place_name text, came timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if town_places_known.reader is null or not exists (
    select 1 from public.place_row_shows s
    where s.campaign_id = town_places_known.campaign and s.group_number = 0 and s.shown and not s.undone and not s.replaced and s.row_id not like 'service:%'
  ) then
    return;
  end if;
  return query
  with mine as materialized (
    select a.id, coalesce(m.group_number, 1) as number
    from public.actors a
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    where a.campaign_id = town_places_known.campaign and a.owner_type = 'user' and a.owner_user_id = town_places_known.reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ), stood as materialized (
    select c.actor_id, c.town_id, c.spot, null::timestamptz as came
    from private.characters_in_towns(town_places_known.campaign) c where c.owner_user_id = town_places_known.reader
    union all
    select s.actor_id, s.place_id, s.spot, s.created_at
    from public.character_settlements s
    where s.actor_id in (select m.id from mine m) and not s.undone
      and not exists (select 1 from public.expeditions x where x.id = s.expedition_id and x.undone)
  ), open_places as materialized (
    select o.* from private.town_places_open(town_places_known.campaign) o
  ), keys as materialized (
    select d.town_id, d.spot, t.pack_id, private.town_key_now(t, d.spot) as now_key
    from (select distinct s.town_id, s.spot from stood s where left(s.spot, 6) = 'place:') d
    join public.places t on t.id = d.town_id and not t.undone
  ), spots as materialized (
    select w.actor_id, w.came, k.town_id, o.place_id, o.now_key
    from keys k
    join open_places o on o.pack_id = k.pack_id and o.now_key = k.now_key and o.place_id <> k.town_id
    join stood w on w.town_id = k.town_id and w.spot = k.spot
  ), named as materialized (
    -- A place whose name is shut again is not the reader's any more, nor are its words.
    select (n.value ->> 'town_id')::uuid as town_id, n.value ->> 'entry_key' as entry_key, n.value ->> 'name' as name
    from jsonb_array_elements(coalesce(town_places_known.names, private.town_names_in(array(select distinct s.town_id from spots s), town_places_known.reader))) n
    where n.value -> 'common' = 'false'::jsonb
  ), found as (
    -- Whoever is in a town is or was on its page.
    select w.actor_id, o.place_id, o.said, w.came
    from stood w join open_places o on o.place_id = w.town_id
    union all
    select s.actor_id, s.place_id, n.name, s.came
    from spots s join named n on n.town_id = s.town_id and n.entry_key = s.now_key
  )
  select f.actor_id, m.number, f.place_id, min(f.said), coalesce(min(f.came), 'infinity')
  from found f join mine m on m.id = f.actor_id
  group by 1, 2, 3;
end;
$$;
revoke execute on function private.town_places_known(uuid, uuid, jsonb) from public, anon, authenticated;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- The places a group visited, as public.visited_place_names gave them, and the places in towns that the reader's own
-- characters are or were at (`known`: private.town_places_known's rows), by the name that the reader may read. What such a
-- place sits in is named by what the group knows, so never for one who stays while the party is away.
create function private.visited_places(campaign uuid, as_player uuid, known jsonb)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with visited as materialized (
    select v.group_number, (row_number() over (partition by v.group_number order by v.came, p.id))::integer as at, p.id as place_id,
      coalesce(v.town_name, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))) as place_name, p.pack_id, p.pack_entry_id, k.format_version
    from (
      select c.group_number, c.place_id, min(c.came) as came, max(c.place_name) as town_name
      from (
        select gp.group_number, gp.place_id, gp.created_at as came, null::text as place_name
        from public.party_groups g
        cross join lateral private.group_visits(visited_places.campaign, g.number) gp
        where g.campaign_id = visited_places.campaign
          and private.group_read_as(visited_places.campaign, g.number, as_player)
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
    where v.format_version is not null and private.place_shown(visited_places.campaign, v.group_number, v.place_id)
  ),
  known as materialized (
    select d.group_number, d.pack_id, d.entry_id, private.known_entry_name(visited_places.campaign, d.group_number, d.pack_id, d.entry_id) as name
    from (
      select distinct c.group_number, c.pack_id, c.entry_id from chains c
      join shown s on s.group_number = c.group_number and s.at = c.at
      where exists (select 1 from chains a where a.group_number = c.group_number and a.pack_id = c.pack_id and a.entry_id = c.entry_id and a.depth > 0)
    ) d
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
revoke execute on function private.visited_places(uuid, uuid, jsonb) from public, anon, authenticated;

-- As there, and with those places too.
-- builds on: public.visited_place_names from 20261226021642_scene_2045_no_room_numbers.sql
create or replace function public.visited_place_names(campaign uuid, as_player uuid default null)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language sql stable security definer set search_path = '' as $$
  select v.* from private.visited_places(visited_place_names.campaign, as_player, (
    select jsonb_agg(to_jsonb(k)) from private.town_places_known(visited_place_names.campaign, private.town_reader(visited_place_names.campaign, as_player)) k
  )) v
  order by v.group_number, v.at;
$$;

-- The open rows of these places in towns (`places`: rows with a group_number, a place_id and a place_name), in the shape and
-- the order of public.scene_place_rows. Without the places that the group itself visited, whose rows that read gives; and
-- without a row that the group has as its own, from before the town's eyes.
create function private.town_rows(campaign uuid, as_player uuid, places jsonb)
returns table (group_number integer, place_id uuid, place_name text, show_id uuid, words jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with at_places as materialized (
    select k.group_number, k.place_id, min(k.place_name) as place_name
    from jsonb_to_recordset(coalesce(town_rows.places, '[]'::jsonb)) k(group_number integer, place_id uuid, place_name text)
    where not (private.group_read_as(town_rows.campaign, k.group_number, town_rows.as_player)
        and exists (select 1 from private.record_visits(town_rows.campaign, k.group_number, k.place_id) v where v.place_id = k.place_id))
    group by 1, 2
  ), book as (
    select o.id as place_id, private.stock_trim(b.value ->> 'id') as row_id, min(b.ord) as ord
    from public.places o
    cross join lateral private.location_now(o.pack_id, o.pack_entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where o.id in (select l.place_id from at_places l) and jsonb_typeof(b.value -> 'id') = 'string'
    group by 1, 2
  )
  select l.group_number, l.place_id, l.place_name, r.id, private.place_words_read(r.words)
  from at_places l
  join public.place_row_shows r on r.campaign_id = town_rows.campaign and r.place_id = l.place_id and r.group_number = 0
    and r.shown and not r.undone and not r.replaced and r.row_id not like 'service:%'
  left join book on book.place_id = r.place_id and book.row_id = r.row_id
  where not exists (
    select 1 from public.place_row_shows z
    where z.campaign_id = r.campaign_id and z.place_id = r.place_id and z.group_number = l.group_number and z.row_id = r.row_id
      and coalesce(z.table_row, -1) = coalesce(r.table_row, -1) and z.shown and not z.undone and not z.replaced
  )
  order by l.group_number, l.place_id, coalesce(book.ord, r.book_order), r.table_row, r.shown_at, r.id;
end;
$$;
revoke execute on function private.town_rows(uuid, uuid, jsonb) from public, anon, authenticated;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- The rules that players may read at a place, its own and those of the places around it, narrowest first: the text of
-- public.place_rules_for_players for one place. `by_group`: the reader reads by that group, so a wider place has the name
-- the group knows; else the place's own name stands there. `known_as`: the name by which this reader knows the place, where
-- that is not the campaign's name of it (private.town_names_to).
create function private.rules_of_place(campaign uuid, group_no integer, the_place uuid, by_group boolean, known_as text default null)
returns table (place_name text, name text, body jsonb, button text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with levels as materialized (
    select p.pack_id, coalesce(known_as, nullif(p.players_name, ''), p.name) as own_name, c.depth, c.entry, w.marks,
      -- The narrowest level with a marked rule or a check of its own, the GM's part and the GM's own rules counted:
      -- its encounter rules hold, every wider level's are replaced (srp-9; the same rule as levelsAt, placeLevels.ts).
      min(c.depth) filter (where cardinality(w.marks) > 0 or w.has_check) over () as winner
    from public.places p
    join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id
    cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
    left join public.library_entry_secrets h on h.id = (c.entry).id
    cross join lateral (select (c.entry).data || coalesce(h.data, '{}'::jsonb) as whole) d
    cross join lateral (select private.encounter_marks(d.whole) as marks, coalesce(jsonb_typeof(d.whole -> 'encounterCheck') = 'object', false) as has_check) w
    where p.id = rules_of_place.the_place and p.campaign_id = rules_of_place.campaign and not p.undone and p.pack_id is not null
  )
  select case when l.depth = 0 or not by_group then private.plain_link_text(l.own_name)
      else private.shown_place_name(campaign, group_no, l.pack_id, (l.entry).pack_entry_id, l.own_name) end,
    private.plain_link_text(r.value ->> 'name'), private.plain_link_marks(r.value -> 'text'), private.plain_link_text(coalesce(r.value ->> 'button', ''))
  from levels l
  -- Only from the part of the entry players may read.
  cross join lateral jsonb_array_elements(case when jsonb_typeof((l.entry).data -> 'rules') = 'array' then (l.entry).data -> 'rules' else '[]'::jsonb end) with ordinality r(value, at)
  where jsonb_typeof(r.value) = 'object'
    and coalesce(private.stock_trim(r.value ->> 'id'), '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- A replaced encounter rule is left out whole, and nothing says so.
    and not (l.depth > coalesce(l.winner, l.depth)
      and (coalesce(r.value -> 'encounter' = 'true'::jsonb, false) or private.stock_trim(r.value ->> 'id') = any (l.marks)))
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = l.pack_id
         and private.switch_names_place(s.entry_id, l.entry)
         and s.rule_id = private.stock_trim(r.value ->> 'id') and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by l.depth, r.at;
end;
$$;
revoke execute on function private.rules_of_place(uuid, integer, uuid, boolean, text) from public, anon, authenticated;

-- As there, by private.rules_of_place.
-- builds on: public.place_rules_for_players(uuid, uuid) from 20261226021625_fix_2064_switch_after_rename.sql
create or replace function public.place_rules_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, name text, body jsonb, button text)
language sql stable security definer set search_path = '' as $$
  select g.number, r.place_name, r.name, r.body, r.button
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  cross join lateral private.rules_of_place(place_rules_for_players.campaign, g.number, gp.place_id, true) with ordinality r
  where g.campaign_id = place_rules_for_players.campaign and private.group_read_as(place_rules_for_players.campaign, g.number, place_rules_for_players.as_player)
    and private.place_shown(place_rules_for_players.campaign, g.number, gp.place_id)
  order by g.number, r.ordinality;
$$;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- The parts of later tickets. Each is empty for everybody until its ticket replaces it, and a reader who may not know a
-- thing gets that same empty list then. `reader` is private.town_reader's answer: never null here.
create function private.town_part_shops(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select '[]'::jsonb; $$;
create function private.town_part_orders(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select '[]'::jsonb; $$;
create function private.town_part_rooms(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select '[]'::jsonb; $$;
create function private.town_part_arrival(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select '[]'::jsonb; $$;
revoke execute on function private.town_part_shops(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.town_part_orders(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.town_part_rooms(uuid, uuid) from public, anon, authenticated;
revoke execute on function private.town_part_arrival(uuid, uuid) from public, anon, authenticated;

-- Whether what a page keeps of the `town_known` part is still the reader's to read: the page drops it when this mark is
-- another one, at the first small answer after the change. A hash of what the reader may read and of nothing else: who is in
-- the towns where a character of theirs is, the places their own characters are and were at, the names that are open there,
-- and the open rows of those places. What changes at a place they never were at leaves it as it is, but for its open name.
create function private.town_mark(campaign uuid, reader uuid, cast_in jsonb) returns text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  with in_town as materialized (
    select c.actor_id, c.town_id, c.spot, coalesce(c.owner_user_id = town_mark.reader, false) as own
    from jsonb_to_recordset(town_mark.cast_in) c(actor_id uuid, owner_user_id uuid, town_id uuid, spot text)
  ), stood as materialized (
    select c.actor_id, c.town_id, c.spot from in_town c where c.own
    union
    select s.actor_id, s.place_id, s.spot
    from public.character_settlements s
    join public.actors a on a.id = s.actor_id and a.owner_type = 'user' and a.owner_user_id = town_mark.reader
    where a.campaign_id = town_mark.campaign and not s.undone
      and not exists (select 1 from public.expeditions x where x.id = s.expedition_id and x.undone)
  ), towns as materialized (
    select t.id, t.key_shown, t.pack_id, t.town, t as place from public.places t where t.id in (select s.town_id from stood s) and not t.undone
  ), keys as materialized (
    select t.pack_id, private.town_key_now(t.place, d.spot) as now_key
    from (select distinct s.town_id, s.spot from stood s where left(s.spot, 6) = 'place:') d
    join towns t on t.id = d.town_id
  ), known as (
    select t.id as place_id from towns t
    union
    select o.place_id
    from keys d
    join private.town_places_open(town_mark.campaign) o on o.pack_id = d.pack_id and o.now_key = d.now_key
  ), said (line) as (
    select 'in ' || c.actor_id || c.town_id from in_town c where c.town_id in (select o.town_id from in_town o where o.own)
    union all select 'at ' || s.actor_id || s.town_id || coalesce(s.spot, '') from stood s
    union all select 'key ' || t.id from towns t where t.key_shown
    union all select 'open ' || t.id || e.key || coalesce(e.value ->> 'name', '') from towns t cross join lateral jsonb_each(t.town) e where e.value ->> 'shown' = 'true'
    union all select 'row ' || r.id from public.place_row_shows r
      where r.campaign_id = town_mark.campaign and r.group_number = 0 and r.shown and not r.undone and not r.replaced
        and r.row_id not like 'service:%' and r.place_id in (select k.place_id from known k)
  )
  select md5(coalesce(string_agg(s.line, '|' order by s.line collate "C"), '')) from said s
  );
end;
$$;
revoke execute on function private.town_mark(uuid, uuid, jsonb) from public, anon, authenticated;

-- The town where the reader's own characters are now, in every read. `here`: for each of them, the campaign's place where it
-- is, and its rules, both only once something of that place is open to the reader. `rows`: the open rows there (private.town_rows). `mark`: private.town_mark.
create function private.scene_part_town(campaign uuid, as_player uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reader uuid := private.town_reader(scene_part_town.campaign, scene_part_town.as_player);
  cast_in jsonb;
  places jsonb;
  here jsonb;
begin
  if reader is null then
    return null;
  end if;
  cast_in := private.town_cast(scene_part_town.campaign);
  select jsonb_agg(to_jsonb(k)) into places from private.town_places_here(scene_part_town.campaign, reader, cast_in) k;
  with known as materialized (
    select k.* from jsonb_to_recordset(coalesce(places, '[]'::jsonb)) k(actor_id uuid, place_id uuid, place_name text)
  ), stands as (
    select c.actor_id, a.created_at, g.number, r.by_group, o.place_name as known_as, coalesce(o.place_id,
      -- The town's own page, shown to the group in a way from before the town's eyes.
      case when c.spot is null and r.by_group and private.place_shown(scene_part_town.campaign, g.number, c.town_id) then c.town_id end
    ) as place_id
    from jsonb_to_recordset(cast_in) c(actor_id uuid, owner_user_id uuid, town_id uuid, spot text)
    join public.actors a on a.id = c.actor_id
    left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
    cross join lateral (select coalesce(m.group_number, 1) as number) g
    cross join lateral (select not private.stays_behind(c.actor_id) as by_group) r
    left join lateral (select k.place_id, k.place_name from known k where k.actor_id = c.actor_id order by k.place_id limit 1) o on true
    where c.owner_user_id = reader
  )
  select jsonb_agg(jsonb_build_object('actor_id', s.actor_id, 'place_id', s.place_id, 'rules', coalesce((
    select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality)
    from private.rules_of_place(scene_part_town.campaign, s.number, s.place_id, s.by_group, s.known_as) with ordinality r
  ), '[]'::jsonb)) order by s.created_at, s.actor_id) into here
  from stands s;
  return jsonb_build_object(
    'mark', private.town_mark(scene_part_town.campaign, reader, cast_in),
    'here', coalesce(here, '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from private.town_rows(scene_part_town.campaign, scene_part_town.as_player, places) with ordinality r
    ), '[]'::jsonb),
    'shops', private.town_part_shops(scene_part_town.campaign, reader),
    'orders', private.town_part_orders(scene_part_town.campaign, reader),
    'rooms', private.town_part_rooms(scene_part_town.campaign, reader),
    'arrival', private.town_part_arrival(scene_part_town.campaign, reader)
  );
end;
$$;
revoke execute on function private.scene_part_town(uuid, uuid) from public, anon;
grant execute on function private.scene_part_town(uuid, uuid) to authenticated, service_role;

-- public.town_whereabouts as a player reads it (#2245). `names`: private.town_names_in for these towns at least, where the
-- read has them already.
create function private.town_whereabouts_to(campaign uuid, reader uuid, names jsonb default null)
returns table (actor_id uuid, town_id uuid, town_name text, entry_key text, place_name text, map_number text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with everyone as materialized (
    select * from private.characters_in_towns(town_whereabouts_to.campaign)
  ), towns as materialized (
    select t as town, exists (select 1 from everyone c where c.town_id = t.id and c.spot is not null) as has_places
    from public.places t
    where t.id in (select c.town_id from everyone c where c.owner_user_id = town_whereabouts_to.reader)
  ), named as materialized (
    select (n.value ->> 'town_id')::uuid as town_id, n.value ->> 'entry_key' as entry_key, n.value ->> 'name' as name, n.value ->> 'map_number' as map_number
    from jsonb_array_elements(coalesce(town_whereabouts_to.names,
      private.town_names_in(array(select (w.town).id from towns w where w.has_places), town_whereabouts_to.reader))) n
    where n.value -> 'common' = 'false'::jsonb
  )
  select c.actor_id, c.town_id,
    case when exists (
      select 1 from public.group_places gp
      join public.expeditions x on x.id = gp.expedition_id and not x.undone
      where gp.place_id = c.town_id and not gp.undone and private.visit_shown(gp.id)
    ) then private.plain_link_text(coalesce(nullif((w.town).players_name, ''), (w.town).name)) end,
    n.entry_key, n.name, n.map_number
  from everyone c
  join towns w on (w.town).id = c.town_id
  left join named n on n.town_id = c.town_id and n.entry_key = private.town_key_now(w.town, c.spot);
end;
$$;
revoke execute on function private.town_whereabouts_to(uuid, uuid, jsonb) from public, anon, authenticated;

-- As there: the same answers, a player's from the function above.
-- builds on: public.town_whereabouts from 20270102001740_town_2245_who_is_where.sql
create or replace function public.town_whereabouts(campaign uuid, as_player uuid default null)
returns table (actor_id uuid, town_id uuid, town_name text, entry_key text, place_name text, map_number text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  gm boolean := private.is_gm(town_whereabouts.campaign);
  reader uuid := coalesce(town_whereabouts.as_player, (select auth.uid()));
begin
  if not private.is_member(town_whereabouts.campaign) or (town_whereabouts.as_player is not null and not (gm and exists (
    select 1 from public.members m where m.campaign_id = town_whereabouts.campaign and m.user_id = town_whereabouts.as_player
  ))) then
    return;
  end if;
  if gm and town_whereabouts.as_player is null then
    return query
    select c.actor_id, t.id, t.name, k.now_key, coalesce(e.data ->> 'name', h.data ->> 'name', t.town -> k.now_key ->> 'name'),
      coalesce(e.data ->> 'key', h.data ->> 'key')
    from private.characters_in_towns(town_whereabouts.campaign) c
    join public.places t on t.id = c.town_id
    cross join lateral (select private.town_key_now(t, c.spot) as now_key) k
    left join lateral private.location_now(t.pack_id, substr(k.now_key, 7)) e on left(k.now_key, 6) = 'place:'
    left join public.library_entry_secrets h on h.id = e.id;
    return;
  end if;
  return query select w.* from private.town_whereabouts_to(town_whereabouts.campaign, reader) w;
end;
$$;

-- What a read has of the town beside the small part: the `town_known` part, and the `visited_place_names` part with it, as
-- both ask what the town's places are called and that is worked out once here. `where`: public.town_whereabouts as a player
-- reads it, the GM's own read too. `names`: private.town_names_to for each town where a character of the reader is. `rows`:
-- the open rows of the places left. `mark`: as in the small part.
create function private.scene_parts_town_known(campaign uuid, as_player uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reader uuid := private.town_reader(scene_parts_town_known.campaign, scene_parts_town_known.as_player);
  cast_in jsonb;
  now_in uuid[];
  names jsonb;
  known jsonb;
begin
  if reader is null then
    return jsonb_build_object('town_known', null, 'visited_place_names', '[]'::jsonb);
  end if;
  cast_in := private.town_cast(scene_parts_town_known.campaign);
  now_in := array(select distinct c.town_id from jsonb_to_recordset(cast_in) c(owner_user_id uuid, town_id uuid) where c.owner_user_id = reader);
  names := private.town_names_in(now_in || array(
    -- The towns they were in, once, for the places left there.
    select distinct s.place_id
    from public.character_settlements s
    join public.actors a on a.id = s.actor_id and a.owner_type = 'user' and a.owner_user_id = reader
    where a.campaign_id = scene_parts_town_known.campaign and not s.undone and s.spot is not null
  ), reader);
  select jsonb_agg(to_jsonb(k)) into known from private.town_places_known(scene_parts_town_known.campaign, reader, names) k;
  return jsonb_build_object(
    'town_known', jsonb_build_object(
      'mark', private.town_mark(scene_parts_town_known.campaign, reader, cast_in),
      'where', coalesce((
        select jsonb_agg(to_jsonb(w) order by a.created_at, a.id)
        from private.town_whereabouts_to(scene_parts_town_known.campaign, reader, names) w join public.actors a on a.id = w.actor_id
      ), '[]'::jsonb),
      'names', coalesce((
        select jsonb_agg(n.value order by n.ord) from jsonb_array_elements(names) with ordinality n(value, ord)
        where (n.value ->> 'town_id')::uuid = any (now_in)
      ), '[]'::jsonb),
      'rows', coalesce((
        select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality)
        from private.town_rows(scene_parts_town_known.campaign, scene_parts_town_known.as_player, (
          select jsonb_agg(to_jsonb(k)) from jsonb_to_recordset(coalesce(known, '[]'::jsonb)) k(group_number integer, place_id uuid, place_name text)
          where not exists (select 1 from private.town_places_here(scene_parts_town_known.campaign, reader, cast_in) h where h.group_number = k.group_number and h.place_id = k.place_id)
        )) with ordinality r
      ), '[]'::jsonb)
    ),
    'visited_place_names', coalesce((
      select jsonb_agg(to_jsonb(v) order by v.group_number, v.at)
      from private.visited_places(scene_parts_town_known.campaign, scene_parts_town_known.as_player, known) v
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function private.scene_parts_town_known(uuid, uuid) from public, anon;
grant execute on function private.scene_parts_town_known(uuid, uuid) to authenticated, service_role;

-- 6. --------------------------------------------------------------------------------------------------------------------

-- As there, with the small part of the town.
-- builds on: public.scene_now_for_players from 20270102000050_speed_2336_skip_when_unchanged.sql
create or replace function public.scene_now_for_players(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = (select auth.uid());
  -- Refused: someone outside the campaign.
  if my_role is null then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the numbers and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'rest_at', coalesce((select t.rest_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'place_at', coalesce((select t.place_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object(
        'mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day,
        'season_not_now_at', c.season_not_now_at, 'name', c.name, 'sigil_asset_id', c.sigil_asset_id
      )
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, null) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_town_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_pieces(campaign, null) with ordinality r), '[]'::jsonb),
      'town', private.scene_part_town(campaign, null),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.group_exploration(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_place_rows', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_place_rows(campaign, null) with ordinality r), '[]'::jsonb),
      'revealed_words', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.revealed_words(campaign) with ordinality r), '[]'::jsonb)
    ) || jsonb_build_object(
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'hook_sends', private.scene_part_hook_sends(campaign),
      'calls_seen', private.scene_part_calls_seen(campaign),
      'trap_alerts', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.trap_alerts_for_me(campaign) with ordinality r), '[]'::jsonb)
    ) || jsonb_build_object(
      'messages', private.scene_part_messages(campaign),
      'actors', private.scene_part_actors(campaign),
      'character_play', private.scene_part_character_play(campaign),
      'finds_seen', private.scene_part_finds_seen(campaign),
      'members', private.scene_part_members(campaign),
      'purses', private.scene_part_purses(campaign),
      'requests', private.scene_part_requests(campaign),
      'marching_orders', private.scene_part_marching_orders(campaign),
      'my_characters', private.scene_part_my_characters(campaign),
      'my_member', private.scene_part_my_member(campaign),
      'my_alignments', private.player_tab_part_alignments(campaign),
      'party', private.scene_part_party(campaign)
    )
  );
end;
$$;

-- As there, with both parts of the town.
-- builds on: public.scene_for_players from 20261226021624_scene_1953_shown_rows_in_scene.sql
create or replace function public.scene_for_players(campaign uuid, as_player uuid default null) returns jsonb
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
      select jsonb_build_object(
        'mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day,
        'season_not_now_at', c.season_not_now_at, 'name', c.name, 'sigil_asset_id', c.sigil_asset_id
      )
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'town', private.scene_part_town(campaign, reader),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, reader) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.group_exploration(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_place_rows', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_place_rows(campaign, reader) with ordinality r), '[]'::jsonb),
      'revealed_words', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.revealed_words(campaign) with ordinality r), '[]'::jsonb)
    ) || private.scene_parts_town_known(campaign, reader)
    || case when reader is not null then '{}'::jsonb else jsonb_build_object(
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'hook_sends', private.scene_part_hook_sends(campaign),
      'calls_seen', private.scene_part_calls_seen(campaign),
      'trap_alerts', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.trap_alerts_for_me(campaign) with ordinality r), '[]'::jsonb)
    ) || jsonb_build_object(
      'messages', private.scene_part_messages(campaign),
      'actors', private.scene_part_actors(campaign),
      'character_play', private.scene_part_character_play(campaign),
      'inventory_lines', private.scene_part_inventory_lines(campaign),
      'stashes', private.scene_part_stashes(campaign),
      'item_truths', private.scene_part_item_truths(campaign),
      'magic_rows_shown', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.magic_rows_shown(campaign) with ordinality r), '[]'::jsonb),
      'finds_seen', private.scene_part_finds_seen(campaign),
      'members', private.scene_part_members(campaign),
      'purses', private.scene_part_purses(campaign)
    ) || jsonb_build_object(
      'requests', private.scene_part_requests(campaign),
      'marching_orders', private.scene_part_marching_orders(campaign)
    ) || jsonb_build_object(
      'my_characters', private.scene_part_my_characters(campaign),
      'my_member', private.scene_part_my_member(campaign),
      'my_alignments', private.player_tab_part_alignments(campaign),
      'field_definitions', private.player_tab_part_field_definitions(campaign),
      'companies', private.player_tab_part_companies(campaign),
      'party', private.scene_part_party(campaign)
    ) end
  );
end;
$$;

-- As there, with what a move in a town changes and the small read leaves out.
-- builds on: public.scene_ways_for_players from 20270102000050_speed_2336_skip_when_unchanged.sql
create or replace function public.scene_ways_for_players(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = (select auth.uid());
  -- Refused: someone outside the campaign.
  if my_role is null then
    return jsonb_build_object('refused', true);
  end if;
  return jsonb_build_object(
    'role', my_role,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'rest_at', coalesce((select t.rest_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'place_at', coalesce((select t.place_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'parts', jsonb_build_object(
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, null) with ordinality r), '[]'::jsonb)
    ) || private.scene_parts_town_known(campaign, null)
  );
end;
$$;
