-- What players read when a campaign's place is kept under an old id of its pack entry (#2077; docs/specs/scene-build.md, SB8;
-- hard rule 5; the review of #2064). Data and logic only.
--
-- An old id is one the pack's entry lists in `replaces`. The GM's device reads it from the whole entry, without the blanks
-- around it, and gives an id that two places claim to neither (src/modules/library/replaces.ts). The database read it only
-- as it is written in the part players may read. So the two could differ, and where no place was found, some reads of the
-- players fell back to the stored id or to the pack's own name.
--
-- What it changes, plainly:
--   * private.location_now finds a place by an old id as the GM's device does, for every read that asks it;
--   * where it finds none, or an id is in doubt (private.place_in_doubt), players get less, never more: a level kept
--     under it has every hidden way that is not shown, looked at by the GM's device or not (private.level_unsafe,
--     private.place_under); a place that the GM named for players on a row that only such an id ties to it is not named by
--     the pack (private.named_in_doubt, asked by private.known_entry_name, public.campaign_ways_on and public.scene_town);
--   * a town's line whose place is not found is not sent, and the name the town's list keeps for the GM never stands in for
--     a players' name (public.scene_town);
--   * the reads and commands that matched an old id by themselves now ask private.location_now.
-- Adds five private functions; replaces eleven bodies, each from its newest definition, with the same signatures, settings and
-- grants. No table, column, trigger or policy changes; writes no row and deletes no data.

-- The old ids a place claims: its `replaces`, by the whole entry (the part kept for the GM first) and trimmed. Compared in
-- the database only, never sent.
create function private.place_claims(entry public.library_entries) returns text[]
language sql stable security definer set search_path = '' as $$
  select private.replaces_of(jsonb_build_object('replaces',
    coalesce((select h.data -> 'replaces' from public.library_entry_secrets h where h.id = entry.id), entry.data -> 'replaces')));
$$;
revoke execute on function private.place_claims(public.library_entries) from public, anon, authenticated;

-- builds on: private.location_now from 20261202180000_supplement_315c_renamed_places.sql
-- As there, but an old id is looked for as private.place_claims gives them. Written in plpgsql: the pack's places are looked
-- through only when none has the id itself. A pack may give every place a new id, so the list is first searched as text.
create or replace function private.location_now(pack uuid, entry_id text) returns setof public.library_entries
language plpgsql stable security definer set search_path = '' as $$
declare
  -- The id as jsonb writes it, without its quotes.
  written text := substr(to_jsonb(entry_id)::text, 2, length(to_jsonb(entry_id)::text) - 2);
begin
  return query
    select e.* from public.library_entries e
    where e.pack_id = location_now.pack and e.kind = 'location' and e.pack_entry_id = location_now.entry_id;
  if found or location_now.entry_id is null then
    return;
  end if;
  return query
    with claimed as (
      select e.id
      from public.library_entries e
      left join public.library_entry_secrets h on h.id = e.id
      cross join lateral (select jsonb_build_object('replaces', coalesce(h.data -> 'replaces', e.data -> 'replaces')) as said) r
      where e.pack_id = location_now.pack and e.kind = 'location'
        and strpos(r.said::text, written) > 0
        and location_now.entry_id = any (private.replaces_of(r.said))
    )
    select e.* from public.library_entries e
    where e.id in (select c.id from claimed c) and (select count(*) from claimed) = 1;
end;
$$;

-- The id the entry of a stored place id has now; null when none is found. For the GM's commands, which run as the GM and may
-- not call private.location_now: it gives an id, never an entry.
create function private.place_id_now(pack uuid, stored text) returns text
language sql stable security definer set search_path = '' as $$
  select n.pack_entry_id from private.location_now(place_id_now.pack, place_id_now.stored) n;
$$;
revoke execute on function private.place_id_now(uuid, text) from public, anon;
grant execute on function private.place_id_now(uuid, text) to authenticated, service_role;

-- The ids a place of the pack is found by: its own, and each old id that finds it. For the same commands.
create function private.place_ids(pack uuid, entry_id text) returns text[]
language sql stable security definer set search_path = '' as $$
  select array[place_ids.entry_id] || array(
    select o.id from public.library_entries e
    cross join lateral unnest(private.place_claims(e)) o(id)
    where e.pack_id = place_ids.pack and e.kind = 'location' and e.pack_entry_id = place_ids.entry_id
      and private.place_id_now(place_ids.pack, o.id) = place_ids.entry_id
  );
$$;
revoke execute on function private.place_ids(uuid, text) from public, anon;
grant execute on function private.place_ids(uuid, text) to authenticated, service_role;

-- Whether an id is in doubt: it finds no place that is still in the pack, and another place of the pack claims it, or the
-- place it finds claims the id of one that is (an older file of the pack was put back). A place the pack took out is stored
-- on, marked removed, while a place of a campaign uses it; it is found by its own id, as on the GM's device, but what the
-- pack now says of the place is said of the other entry.
create function private.place_in_doubt(pack uuid, stored text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  found_now public.library_entries;
begin
  select * into found_now from private.location_now(place_in_doubt.pack, place_in_doubt.stored);
  if found_now.id is not null and not found_now.removed then return false; end if;
  return exists (
    select 1 from public.library_entries e
    where e.pack_id = place_in_doubt.pack and e.kind = 'location' and e.id is distinct from found_now.id
      and (place_in_doubt.stored = any (private.place_claims(e)) or (not e.removed and e.pack_entry_id = any (private.place_claims(found_now))))
  );
end;
$$;
revoke execute on function private.place_in_doubt(uuid, text) from public, anon, authenticated;

-- builds on: private.place_under from 20261223200000_m11_1791_dungeon_doors.sql
-- As there, but a way also may touch the level where the climb passes an id in doubt: the pack may mean the level by it.
create or replace function private.place_under(pack uuid, place text, level_entry text) returns boolean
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
    if entry_id is null or entry_id = place_under.level_entry or private.place_in_doubt(place_under.pack, at) then return true; end if;
    at := private.stock_trim(coalesce(whole ->> 'parentId', ''));
    if at = '' then return false; end if;
  end loop;
  return true;
end;
$$;

-- builds on: private.level_unsafe from 20261226020450_doors_1955_updates_and_own_states.sql
-- As there, but every hidden way touches a level whose place is not found, or is in doubt: before, the place's stored id
-- stood in, which no way climbs to. Where it is in doubt no look of the GM's device counts: the device finds the ways on
-- another level. A place the pack simply does not have is not in doubt, and there a look counts, as before.
create or replace function private.level_unsafe(level public.level_grids) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  pack uuid;
  entry_id text;
  doubt boolean;
  looked jsonb;
  way record;
begin
  select p.pack_id, private.place_in_doubt(p.pack_id, p.pack_entry_id), private.place_id_now(p.pack_id, p.pack_entry_id)
  into pack, doubt, entry_id from public.places p where p.id = level.place_id;
  if pack is null then return false; end if;
  for way in
    select e.pack_entry_id as id, coalesce(w.whole -> 'door', 'null'::jsonb) as point, w.whole ->> 'from' as from_place, w.whole ->> 'to' as to_place
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
    where e.pack_id = pack and e.kind = 'route' and not e.removed
      and private.way_hidden(pack, e.pack_entry_id)
      and not private.way_shown(level.campaign_id, pack, e.pack_entry_id)
  loop
    -- Read at the first such way: most packs and levels have none, and the shape takes the longest.
    if looked is null then
      select t.ways into looked from public.level_door_ties t where t.grid_id = level.id and t.pack_id = pack and t.shape = private.pack_shape(pack);
      looked := coalesce(looked, '{}'::jsonb);
    end if;
    -- A look counts only where the device can have found the way on this level: not where the level's place is in doubt, nor
    -- where a room of the way sits under a place in doubt that the pack took out (the device looks for the room there).
    continue when not doubt and looked -> way.id is not distinct from way.point
      and not exists (
        select 1 from unnest(array[way.from_place, way.to_place]) p(id)
        cross join lateral private.place_chain_whole(pack, private.stock_trim(p.id)) c
        where (c.entry).removed and private.place_in_doubt(pack, (c.entry).pack_entry_id)
      );
    if doubt or entry_id is null or private.place_under(pack, way.from_place, entry_id) or private.place_under(pack, way.to_place, entry_id) then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

-- builds on: private.shown_place_name from 20261223235000_reads_1924_new_eyes.sql
-- As there, but the place is found by private.location_now alone; the entry's old ids stand before it, being cheap.
create or replace function private.shown_place_name(campaign uuid, group_no integer, pack uuid, entry_id text, shown_name text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    (select coalesce(nullif(p.players_name, ''), p.name) from public.places p
     cross join lateral private.group_visits(campaign, group_no, p.id) gp
     where p.campaign_id = campaign and p.pack_id = pack and not p.undone
       and (p.pack_entry_id = entry_id
         or (p.pack_entry_id = any ((select private.place_claims(e) from public.library_entries e
              where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = shown_place_name.entry_id)::text[])
           and entry_id = private.place_id_now(pack, p.pack_entry_id)))
       and private.place_shown(campaign, group_no, p.id)
     order by gp.created_at desc limit 1),
    shown_name, ''));
$$;

-- Whether the GM named a place of the pack for players on a row that is of this place by an id in doubt alone: one of the
-- two claims the other's id, and one of them finds no place that is still in the pack. Then no read of the players has the
-- pack's own name, or the GM's, for it. Asked only where the place itself has no players' name.
create function private.named_in_doubt(campaign uuid, pack uuid, entry_id text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  place public.library_entries;
  claims text[];
  in_pack boolean;
begin
  select * into place from private.location_now(named_in_doubt.pack, named_in_doubt.entry_id);
  claims := private.place_claims(place);
  in_pack := place.id is not null and not place.removed;
  return exists (
    select 1 from public.places m
    where m.campaign_id = named_in_doubt.campaign and m.pack_id = named_in_doubt.pack and not m.undone
      and private.stock_trim(coalesce(m.players_name, '')) <> '' and m.pack_entry_id = any (claims)
      and not (in_pack and exists (select 1 from private.location_now(m.pack_id, m.pack_entry_id) n where not n.removed))
  ) or exists (
    -- The row's place claims this id. Where this one is in the pack, only a place that was taken out counts.
    select 1 from public.library_entries e
    cross join lateral (select private.place_claims(e) as ids offset 0) old
    where e.pack_id = named_in_doubt.pack and e.kind = 'location' and (not in_pack or e.removed) and named_in_doubt.entry_id = any (old.ids)
      and exists (
        select 1 from public.places m
        where m.campaign_id = named_in_doubt.campaign and m.pack_id = named_in_doubt.pack and not m.undone
          and private.stock_trim(coalesce(m.players_name, '')) <> '' and (m.pack_entry_id = e.pack_entry_id or m.pack_entry_id = any (old.ids))
          and exists (select 1 from private.location_now(m.pack_id, m.pack_entry_id) n where n.id = e.id)
      )
  );
end;
$$;
revoke execute on function private.named_in_doubt(uuid, uuid, text) from public, anon, authenticated;

-- builds on: private.known_entry_name from 20261226010215_scene_2042_town_list.sql
-- As there, but no name where private.named_in_doubt: the pack's own name would tell what the GM named otherwise.
create or replace function private.known_entry_name(campaign uuid, group_no integer, pack uuid, entry_id text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    nullif(private.shown_place_name(campaign, group_no, pack, entry_id, null), ''),
    (select coalesce(
       (select private.stock_trim(m.players_name) from public.places m
        where m.campaign_id = campaign and m.pack_id = pack and not m.undone and private.stock_trim(coalesce(m.players_name, '')) <> ''
          and e.pack_entry_id = (select n.pack_entry_id from private.location_now(pack, m.pack_entry_id) n)
        order by m.created_at, m.id
        limit 1),
       case when not private.named_in_doubt(campaign, pack, e.pack_entry_id) then coalesce(nullif(private.stock_trim(left(e.data #>> '{playerView,name}', 200)), ''), e.name) end)
     from public.library_entries e
     where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = known_entry_name.entry_id
       and exists (
         select 1 from public.places q
         where q.campaign_id = campaign and q.pack_id = pack and not q.undone and q.pack_entry_id is distinct from known_entry_name.entry_id
           and private.place_shown(campaign, group_no, q.id)
           and exists (select 1 from private.place_chain(pack, q.pack_entry_id) c where c.depth > 0 and (c.entry).pack_entry_id = known_entry_name.entry_id)
       )
     limit 1)));
$$;

-- builds on: public.scene_town from 20261226010215_scene_2042_town_list.sql
-- As there, but the name that the town's list keeps for the GM is told of a `place:` line only where its pack location is
-- found and has no players' name. A line whose place is not found is not sent, unless a row was made under its very id. A
-- row or a location that sits elsewhere, or a location of a pack no longer attached, gives its players' name and no number.
-- Where the place has more than one row, one without a players' name takes another's; with none, and
-- private.named_in_doubt, the line is not sent. An old id is read through the rename also where the list has the new id too: a place shown under any of its ids is shown (town.ts,
-- `entryOf`).
create or replace function public.scene_town(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, entry_key text, name text, kind text, open boolean, map_number text)
language sql stable security definer set search_path = '' as $$
  select v.group_number, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)), e.key, private.plain_link_text(coalesce(n.name, e.value ->> 'name')),
    coalesce(e.value ->> 'kind', ''), (e.value ->> 'open')::boolean, n.map_number
  from public.party_groups g
  cross join lateral private.town_visit(g.campaign_id, g.number) v
  join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null)
  -- The town's own entry, by the id it has now.
  left join lateral private.location_now(p.pack_id, p.pack_entry_id) t on true
  cross join lateral (select private.place_claims(t) as ids offset 0) t_old
  cross join lateral jsonb_each(p.town) e
  -- A `place:` entry of a pack town: its row (`q`), else its pack location (`o`); one row at most, none for any other
  -- entry. The location is read through a rename. The row is the one made from that location, under its own id or one it
  -- had, one that sits in this town first. With both ids shown, both lines tell one place's players' name and number; the
  -- GM's one row hides both (town.ts, `withEntry`).
  left join lateral (
    select
      case when q.id is not null then coalesce(nullif(q.given, ''), q.name)
        else coalesce(nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'playerView' -> 'name') = 'string' then o.data -> 'playerView' ->> 'name' end), ''), e.value ->> 'name') end as name,
      case when q.id is not null then case when q.inside then private.place_number(q.pack_id, q.pack_entry_id, q.pack_key) end
        when (o.data ->> 'parentId') in (p.pack_entry_id, t.pack_entry_id)
          and exists (select 1 from public.campaign_packs cp where cp.campaign_id = p.campaign_id and cp.pack_id = p.pack_id)
          then nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'key') = 'string' then o.data ->> 'key' end), '') end as map_number
    from (select substr(e.key, 7) as entry_id) k
    left join lateral private.location_now(p.pack_id, k.entry_id) o on true
    -- Read once for a line (`offset 0`), not once for each place of the campaign.
    cross join lateral (select private.place_claims(o) as ids offset 0) o_old
    left join lateral (
      select m.*, i.inside,
        -- The players' name: this row's, else another's of the same place.
        first_value(private.stock_trim(coalesce(m.players_name, ''))) over (order by (private.stock_trim(coalesce(m.players_name, '')) = ''),
          i.inside desc, (m.pack_entry_id = k.entry_id) desc, m.created_at, m.id) as given
      from public.places m
      cross join lateral (
        select coalesce(m.pack_parent_id in (p.pack_entry_id, t.pack_entry_id)
          or (m.pack_parent_id = any (t_old.ids) and t.pack_entry_id = private.place_id_now(m.pack_id, m.pack_parent_id)), false) as inside
      ) i
      where m.campaign_id = p.campaign_id and not m.undone and m.pack_id = p.pack_id
        and (m.pack_entry_id in (k.entry_id, o.pack_entry_id)
          or (m.pack_entry_id = any (o_old.ids) and o.pack_entry_id = private.place_id_now(m.pack_id, m.pack_entry_id)))
      order by i.inside desc, (m.pack_entry_id = k.entry_id) desc, m.created_at, m.id
      limit 1
    ) q on true
    where left(e.key, 6) = 'place:' and p.pack_id is not null and (q.id is not null or o.id is not null)
      and (nullif(q.given, '') is not null or not private.named_in_doubt(p.campaign_id, p.pack_id, coalesce(o.pack_entry_id, k.entry_id)))
    limit 1
  ) n on true
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and (e.value ->> 'shown') = 'true'
    and (left(e.key, 6) <> 'place:' or p.pack_id is null or n.name is not null)
    -- The place itself is shown to this group: a piece of it shown on the visit.
    and exists (
      select 1 from public.piece_shows s
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where s.group_place_id = v.id and s.shown and not s.undone
    )
  order by v.group_number, lower(private.plain_link_text(coalesce(n.name, e.value ->> 'name'))), e.key;
$$;

-- builds on: private.switch_names_place from 20261226020325_fix_2064_switch_after_rename.sql
-- As there, but its last test no longer asks private.location_now, which now finds no place by an id in dispute. The old
-- id counts too where this place alone lists it as written in the part players may read: players found the place by it so
-- far, and what the GM closed then stays closed for them.
create or replace function private.switch_names_place(stored text, entry public.library_entries) returns boolean
language sql stable security definer cost 10000 set search_path = '' as $$
  select stored = entry.pack_entry_id
    or (
      not exists (
        select 1 from public.library_entries e
        where e.pack_id = entry.pack_id and e.kind = 'location' and e.pack_entry_id = stored
      )
      and stored = any (private.replaces_of(jsonb_build_object('replaces',
        coalesce((select h.data -> 'replaces' from public.library_entry_secrets h where h.id = entry.id), entry.data -> 'replaces'))))
      and (
        not exists (
          select 1 from public.library_entries e
          left join public.library_entry_secrets h on h.id = e.id
          where e.pack_id = entry.pack_id and e.kind = 'location' and e.id <> entry.id
            and stored = any (private.replaces_of(jsonb_build_object('replaces', coalesce(h.data -> 'replaces', e.data -> 'replaces'))))
        )
        or (
          select count(*) = 1 and bool_or(e.id = entry.id) from public.library_entries e
          where e.pack_id = entry.pack_id and e.kind = 'location'
            and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? stored
        )
      )
    );
$$;

-- builds on: public.set_knowledge_share from 20261223235000_reads_1924_new_eyes.sql
-- As there, but the entry, and the shares kept under an id it had, are found by private.location_now.
create or replace function public.set_knowledge_share(campaign uuid, group_no integer, pack uuid, entry_id text, section_at integer, share boolean)
returns public.knowledge_shares
language plpgsql security invoker set search_path = '' as $$
declare
  entry public.library_entries;
  section jsonb;
  clock_now bigint;
  row_now public.knowledge_shares;
  -- The section's shares, of any group and by any id the place had, newest first; and the one that is open, if any.
  mine uuid[];
  open_id uuid;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if share is null or group_no is null or section_at is null or section_at < 0 then
    raise exception 'That isn''t a section to share.';
  end if;
  -- The entry by its own id, else the one that had this id (two claiming it: neither).
  select * into entry from public.library_entries e
  where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = private.place_id_now(pack, set_knowledge_share.entry_id);
  if entry.id is null or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack) then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = campaign and g.number = group_no) then
    raise exception 'There is no such group.';
  end if;
  section := case when jsonb_typeof(entry.data #> '{gm,sections}') = 'array' then entry.data #> '{gm,sections}' -> section_at end;
  if section is null or jsonb_typeof(section) <> 'object' then
    raise exception 'That section isn''t in that place''s knowledge.';
  end if;
  select c.seconds into clock_now from public.campaign_clocks c where c.campaign_id = campaign;
  select array_agg(s.id order by s.updated_at desc, s.id) into mine from public.knowledge_shares s
  where s.campaign_id = campaign and s.pack_id = pack
    and s.entry_id = any (private.place_ids(pack, entry.pack_entry_id))
    and s.section_at = set_knowledge_share.section_at and not s.undone;
  -- Open as the players' read has it: the newest of a group's rows is shared.
  select k.id into open_id
  from (
    select distinct on (s.group_number) s.* from public.knowledge_shares s
    where s.id = any (mine)
    order by s.group_number, s.updated_at desc, s.id
  ) k
  where k.shared
  order by k.updated_at desc, k.id
  limit 1;
  if share and mine is null then
    insert into public.knowledge_shares (campaign_id, group_number, pack_id, entry_id, section_at, heading, body, shared, shared_clock, place_name)
    values (campaign, group_no, pack, entry.pack_entry_id, section_at, left(coalesce(section ->> 'heading', ''), 1000), section -> 'text', true, coalesce(clock_now, 0), left(coalesce(entry.name, ''), 200))
    returning * into row_now;
    return row_now;
  end if;
  if share and open_id is null then
    update public.knowledge_shares s set shared = true, shared_clock = coalesce(clock_now, 0) where s.id = mine[1];
  elsif not share then
    -- Taking it back keeps the copies (the GM's alone while unshared).
    update public.knowledge_shares s set shared = false where s.id = any (mine) and s.shared;
  end if;
  select * into row_now from public.knowledge_shares s where s.id = coalesce(open_id, mine[1]);
  if row_now.id is null then
    return null;
  end if;
  return row_now;
end;
$$;

-- builds on: public.send_places from 20261226010114_reads_1969_send_places.sql
-- As there, but the GM's own place above is found by private.location_now.
create or replace function public.send_places(campaign uuid, as_player uuid default null)
returns table (send_id uuid, place_name text, area_name text, clock_seconds bigint)
language sql stable security definer set search_path = '' as $$
  with reader as (
    select nullif(as_player, (select auth.uid())) as named, private.is_gm(campaign) as gm
  ),
  sends as materialized (
    select s.id, s.created_at, s.clock_seconds, p.id as place_id
    from reader r
    join public.hook_sends s on s.campaign_id = campaign and not s.undone
    left join public.hook_send_places k on k.send_id = s.id
    left join public.places p on p.id = k.place_id and not p.undone
    where private.is_member(campaign)
      and case
        when r.named is null then r.gm or s.actor_id is null or s.player_user_id = (select auth.uid())
        else r.gm and exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = r.named)
          and (s.actor_id is null or s.player_user_id = r.named)
      end
  ),
  -- The reader's groups; none for the GM's own read, which asks nothing of them.
  mine as materialized (
    select g.number from reader r
    join public.party_groups g on g.campaign_id = campaign
    where not (r.gm and r.named is null) and private.group_read_as(campaign, g.number, r.named)
  ),
  -- The places the sends were given at, each once, however many sends; `attached`: its pack is the campaign's now.
  spots as materialized (
    select p.id, p.name, p.players_name, p.pack_id, p.pack_entry_id,
      exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = p.pack_id) as attached
    from public.places p where p.id in (select s.place_id from sends s)
  ),
  -- The place directly above each, for each of the reader's groups that has been to the send's own place.
  above as materialized (
    select k.id as place_id, m.number, k.pack_id, (c.entry).pack_entry_id as entry_id
    from spots k
    cross join mine m
    cross join lateral private.place_chain(k.pack_id, k.pack_entry_id) c
    where k.attached and c.depth = 1 and exists (select 1 from private.group_visits(campaign, m.number, k.id))
  ),
  -- Its name as that group may know it, asked once however many places sit in it.
  known as materialized (
    select a.number, a.pack_id, a.entry_id, private.known_entry_name(campaign, a.number, a.pack_id, a.entry_id) as name
    from (select distinct b.number, b.pack_id, b.entry_id from above b) a
  ),
  told as materialized (
    select k.id as place_id,
      case
        when r.gm and r.named is null then k.name
        when exists (select 1 from mine m where private.place_shown(campaign, m.number, k.id))
          then private.plain_link_text(coalesce(nullif(k.players_name, ''), k.name))
      end as place_name,
      case
        when r.gm and r.named is null then (
          select coalesce((
            select q.name from public.places q
            where q.campaign_id = campaign and q.pack_id = k.pack_id and not q.undone
              and (q.pack_entry_id = (c.entry).pack_entry_id or (q.pack_entry_id = any (private.place_claims(c.entry)) and private.place_id_now(k.pack_id, q.pack_entry_id) = (c.entry).pack_entry_id))
            order by q.created_at desc, q.id limit 1), (c.entry).name)
          from private.place_chain_whole(k.pack_id, k.pack_entry_id) c
          where c.depth = 1 and k.attached
        )
        else (
          select n.name from above a
          join known n on n.number = a.number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
          where a.place_id = k.id and n.name <> ''
          order by a.number limit 1
        )
      end as area_name
    from reader r cross join spots k
  )
  select s.id, t.place_name, t.area_name, s.clock_seconds
  from sends s
  left join told t on t.place_id = s.place_id
  order by s.created_at, s.id;
$$;

-- builds on: public.make_place_from_pack from 20261202180000_supplement_315c_renamed_places.sql
-- As there, but the entry, and the campaign's place made under an id it had, are found by private.location_now.
create or replace function public.make_place_from_pack(campaign uuid, pack uuid, entry_id text, details jsonb default '{}'::jsonb,
  notes jsonb default '{}'::jsonb, pieces jsonb default '[]'::jsonb) returns public.places
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('places');
  place public.places;
  entry_now text;
  entry_name text;
  entry_type text;
  piece jsonb;
  at integer := 0;
  heading text;
begin
  if made is not null then
    select * into place from public.places p where p.id = made;
    return place;
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  details := coalesce(details, '{}'::jsonb);
  notes := coalesce(notes, '{}'::jsonb);
  pieces := coalesce(pieces, '[]'::jsonb);
  if entry_id is null or entry_id !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  if not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack) then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  -- The entry's id now: its own, else the one entry whose `replaces` lists it (two claiming it: neither).
  entry_now := private.place_id_now(pack, make_place_from_pack.entry_id);
  select e.name,
    private.place_type(
      case when jsonb_typeof((e.data || coalesce(s.data, '{}'::jsonb)) -> 'type') = 'string'
        then btrim((e.data || coalesce(s.data, '{}'::jsonb)) ->> 'type', E' \t\n\r') end,
      k.format_version)
    into entry_name, entry_type
  from public.library_entries e
  join public.packs k on k.id = e.pack_id
  left join public.library_entry_secrets s on s.id = e.id
  where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = entry_now;
  if entry_name is null then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  -- The campaign's place for this entry, made from its id or from an id it had before; its own id first.
  select * into place from public.places p
  where p.campaign_id = campaign and p.pack_id = pack and not p.undone
    and p.pack_entry_id = any (private.place_ids(pack, entry_now))
  order by (p.pack_entry_id = entry_now) desc, p.created_at, p.id
  limit 1;
  if place.id is not null then
    return place;
  end if;
  if jsonb_typeof(details) <> 'object' or jsonb_typeof(notes) <> 'object'
    or jsonb_typeof(pieces) <> 'array' then
    raise exception 'That place isn''t written right.';
  end if;
  if jsonb_array_length(pieces) > 200 then
    raise exception 'A place has at most 200 pieces.';
  end if;
  for heading in select unnest(array['traps', 'puzzles', 'encounters', 'treasure', 'doors']) loop
    if notes ? heading and jsonb_typeof(notes -> heading) <> 'string' then
      raise exception 'That place isn''t written right.';
    end if;
    if length(coalesce(notes ->> heading, '')) > 4000 then
      raise exception 'A note is at most 4000 characters.';
    end if;
  end loop;
  for piece in select * from jsonb_array_elements(pieces) loop
    if jsonb_typeof(piece) <> 'object' or coalesce(piece ->> 'kind', '') not in ('description', 'exit', 'person', 'clue', 'treasure', 'hazard', 'other') then
      raise exception 'Pick what kind of piece it is.';
    end if;
    if length(trim(coalesce(piece ->> 'body', ''))) = 0 then
      raise exception 'Write what players will see.';
    end if;
    if length(trim(piece ->> 'body')) > 4000 then
      raise exception 'A piece is at most 4000 characters.';
    end if;
    if length(coalesce(piece ->> 'gm_value', '')) > 1000 or length(coalesce(piece ->> 'gm_trigger', '')) > 1000 or length(coalesce(piece ->> 'gm_stat_line', '')) > 1000 then
      raise exception 'A piece''s GM note is at most 1000 characters.';
    end if;
    if piece ? 'lead' and jsonb_typeof(piece -> 'lead') not in ('string', 'null') then
      raise exception 'That place isn''t written right.';
    end if;
    if length(trim(coalesce(piece ->> 'lead', ''))) > 200 then
      raise exception 'A piece''s lead-in is at most 200 characters.';
    end if;
  end loop;
  if details ? 'settlement' and jsonb_typeof(details -> 'settlement') not in ('object', 'null') then
    raise exception 'That place isn''t written right.';
  end if;
  insert into public.places (campaign_id, name, pack_id, pack_entry_id, pack_type, pack_parent_id, pack_key, players_name, terrain_id, region_id, settlement)
  values (
    campaign, entry_name, pack, entry_now,
    nullif(entry_type, ''), nullif(details ->> 'pack_parent_id', ''), nullif(details ->> 'pack_key', ''),
    coalesce(details ->> 'players_name', ''), nullif(details ->> 'terrain_id', ''), nullif(details ->> 'region_id', ''),
    case when jsonb_typeof(details -> 'settlement') = 'object' then details -> 'settlement' else null end
  )
  returning * into place;
  insert into public.place_notes (id, campaign_id, traps, puzzles, encounters, treasure, doors)
  values (place.id, campaign, coalesce(notes ->> 'traps', ''), coalesce(notes ->> 'puzzles', ''), coalesce(notes ->> 'encounters', ''),
    coalesce(notes ->> 'treasure', ''), coalesce(notes ->> 'doors', ''));
  for piece in select * from jsonb_array_elements(pieces) loop
    insert into public.place_pieces (campaign_id, place_id, kind, body, position, gm_value, gm_trigger, gm_stat_line, lead)
    values (campaign, place.id, piece ->> 'kind', trim(piece ->> 'body'), at,
      coalesce(piece ->> 'gm_value', ''), coalesce(piece ->> 'gm_trigger', ''), coalesce(piece ->> 'gm_stat_line', ''),
      nullif(trim(coalesce(piece ->> 'lead', '')), ''));
    at := at + 1;
  end loop;
  return place;
end;
$$;

-- builds on: public.campaign_ways_on from 20261226020450_doors_1955_updates_and_own_states.sql
-- As there, but the Area a way leads to has no name where the GM named it for players and that place is not found.
create or replace function public.campaign_ways_on(campaign uuid, as_player uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  -- The campaign's places, each with the id its pack entry has now (one nothing replaced, or two claim: as stored).
  with made as (
    select p.*, coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now
    from public.places p
    where p.campaign_id = campaign and p.pack_id is not null and p.pack_entry_id is not null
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
    and (
      -- A route may still name this place by the id it was made with.
      ends.from_entry in (here.entry_now, here.pack_entry_id)
      or (ends.to_entry in (here.entry_now, here.pack_entry_id) and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
