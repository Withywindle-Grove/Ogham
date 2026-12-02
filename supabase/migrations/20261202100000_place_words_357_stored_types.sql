-- The place words (spec docs/specs/place-words.md, ticket #357: E-D6 to E-D9 and E-D1; lb-18; hard rules 4 and 5).
-- From pack format version 4 a place's type is written in the screen's words: `region`, `area` (an Area), `location`
-- (a Location), `floor`, `room`, `building`. Versions 1 to 3 keep theirs: `site` is the Area, `area` the Location.
--
-- What it rewrites, in plain words, as Francis OK'd it on 2026-12-01 ("Yes"; E-D6): the stored type of every place
-- already saved in campaigns, first `area` to `location`, then `site` to `area`, so no place is renamed twice. It
-- deletes no place, name or text. Screen words do not change. Every pack holding places is rebuilt by the Pack Creator
-- after it.
--
-- In this one file (the Supabase CLI applies a migration file in one transaction; E-D7):
--   1. private.place_type(word, format_version): a place's type in the new words, read by its pack's format version;
--      the database's twin of the app's placeTypeOf (src/modules/expedition/placeTree.ts; E-D8). Its cases are the
--      app's: src/testing/placeTypeCases.ts, checked against both. No trimming and no lower-casing inside, as the app's.
--   2. public.packs.format_version: its check takes 1 to 4 (E-D1), so a version 4 file is stored as 4.
--   3. public.places.pack_type: the check is replaced by one taking the old and the new words; `area` becomes
--      `location`; `site` becomes `area`; the check is replaced by one taking only the six new words. Every row is
--      rewritten, undone ones and those of retired campaigns included, with four of the table's triggers paused around
--      the two updates: place_rules (it refuses any change to a place's pack facts, and any change to an undone place),
--      refuse_when_retired (a retired campaign's rows), check_copy_version (it would raise each row's copy number:
--      nothing else of a row changes) and log_change (it would write an event per row: the rewrite is not a change
--      anyone made, and the events keep what they hold, hard rule 4). The other triggers on places fire only on
--      columns this does not touch.
--   4. public.campaign_ways_on: an Area is named on a visit alone when its type, read through private.place_type with
--      its pack's format version, is `area`, in an old pack and a version 4 one alike (E-D8). Nothing else differs.
--   5. public.make_place_from_pack: the type stored is the one read from the library entry (the whole entry, as the
--      GM's composer reads it) through private.place_type with its pack's format version, never the `pack_type` the
--      app sends, so a device running the app from before the change cannot store a Location as an Area (E-D9).
--      Nothing else differs.
-- It changes nothing else (E-D7): library entries keep the packs' own words (read by version), events and the GM-only
-- tables keep what they hold. It drops, renames and deletes no data; the only rows written are the places' types.
-- builds on: public.campaign_ways_on from 20261201100000_sf_311_ways_on_opens_after.sql
-- builds on: public.make_place_from_pack from 20261111170000_dec_2c_piece_lead.sql

-- 1. The one rule --------------------------------------------------------------------------------------------------

-- A place's type in the new words (lb-18): in versions 1 to 3 `site` is `area` and `area` is `location`, and
-- `location` is no type; in version 4 the six words as written, and `site` is no type. `region`, `floor`, `room` and
-- `building` read alike in every version. Anything else, and null, is '' (no type), as the app's composer reads an
-- unknown word. The callers trim first, as they did before.
create function private.place_type(word text, format_version integer) returns text
language sql immutable set search_path = '' as $$
  select case
    when word is null then ''
    when format_version < 4 and word = 'site' then 'area'
    when format_version < 4 and word = 'area' then 'location'
    when format_version < 4 and word = 'location' then ''
    when word in ('region', 'area', 'location', 'floor', 'room', 'building') then word
    else ''
  end;
$$;
-- make_place_from_pack runs as the GM (security invoker), so the signed-in may run it.
revoke execute on function private.place_type(text, integer) from public, anon;
grant execute on function private.place_type(text, integer) to authenticated, service_role;

-- 2. The stored format version ---------------------------------------------------------------------------------------

alter table public.packs drop constraint packs_format_version_check;
alter table public.packs add constraint packs_format_version_check check (format_version in (1, 2, 3, 4));

-- 3. The places' stored types ----------------------------------------------------------------------------------------

alter table public.places drop constraint places_pack_type_check;
alter table public.places add constraint places_pack_type_check
  check (pack_type is null or pack_type in ('region', 'site', 'area', 'location', 'floor', 'room', 'building'));

alter table public.places disable trigger place_rules;
alter table public.places disable trigger refuse_when_retired;
alter table public.places disable trigger check_copy_version;
alter table public.places disable trigger log_change;
-- The rewrite (E-D6, as OK'd): first area to location, then site to area. supabase/tests/place-words-357-stored-types.test.ts
-- replays the statements between this line and "The rewrite ends".
update public.places set pack_type = 'location' where pack_type = 'area';
update public.places set pack_type = 'area' where pack_type = 'site';
-- The rewrite ends.
set constraints all immediate;
alter table public.places enable trigger log_change;
alter table public.places enable trigger check_copy_version;
alter table public.places enable trigger refuse_when_retired;
alter table public.places enable trigger place_rules;

alter table public.places drop constraint places_pack_type_check;
alter table public.places add constraint places_pack_type_check
  check (pack_type is null or pack_type in ('region', 'area', 'location', 'floor', 'room', 'building'));

-- 4. The players' ways on --------------------------------------------------------------------------------------------

-- As in 20261201100000_sf_311_ways_on_opens_after.sql, but for one test: the far place's container is an Area when its
-- `type`, read from the part of the entry every reader reads (a pack that files `type` among its GM-only fields has no
-- Area here), trimmed, and read through private.place_type with its pack's format version, is `area` (lb-18, E-D8): a
-- version 1 to 3 pack's `site`, a version 4 pack's `area`. Everything else, the rows sent, every column, the order,
-- the other tests and what is never sent, is as it was; the description of what it sends is in that migration.
create or replace function public.campaign_ways_on(campaign uuid)
returns table (group_number integer, route_id uuid, to_place_id uuid, to_name text, ways jsonb, to_number text, elsewhere boolean, to_area_name text)
language sql stable security definer set search_path = '' as $$
  select g.number, r.id, far.id, case when far.id is not null then coalesce(nullif(far.players_name, ''), far.name) end,
    private.route_ways(w.whole -> 'travel'),
    case when reach.known and not far_in.container_hidden then far_in.number end,
    not reach.known,
    -- The Area's players' name (#122's ⚑ 1): only for a way that does not lead elsewhere, only for an Area or a place
    -- the group has explored (far_area), and only a name given for players; never the Area's own name.
    case when reach.known and far_in.container <> '' and far_area.nameable then coalesce(
      (select nullif(btrim(a.players_name, E' \t\n\r'), '') from public.places a
       where a.campaign_id = g.campaign_id and a.pack_id = here.pack_id and a.pack_entry_id = far_in.container and not a.undone),
      (select case when jsonb_typeof(ae.data #> '{playerView,name}') = 'string'
         then nullif(left(btrim(ae.data #>> '{playerView,name}', E' \t\n\r'), 200), '') end
       from public.library_entries ae
       where ae.pack_id = here.pack_id and ae.kind = 'location' and ae.pack_entry_id = far_in.container)
    ) end
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join public.places here on here.id = gp.place_id and not here.undone and here.pack_entry_id is not null
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = here.pack_id
  join public.library_entries r on r.pack_id = here.pack_id and r.kind = 'route'
  left join public.library_entry_secrets rs on rs.id = r.id
  cross join lateral (select r.data || coalesce(rs.data, '{}'::jsonb) as whole) w
  -- The two ends, trimmed as the app reads them (routes.ts).
  cross join lateral (select btrim(coalesce(w.whole ->> 'from', '')) as from_entry, btrim(coalesce(w.whole ->> 'to', '')) as to_entry) ends
  cross join lateral (
    select case when ends.from_entry = here.pack_entry_id then ends.to_entry else ends.from_entry end as far_entry
  ) f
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
  left join public.places far on far.campaign_id = g.campaign_id and far.pack_id = here.pack_id
    and far.pack_entry_id = f.far_entry and not far.undone
    and exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where v.campaign_id = g.campaign_id and v.place_id = far.id and v.group_number = g.number and not v.undone
    )
  -- The far place as the pack has it (sf-9): its map number and the place it sits in. Read here, never sent as
  -- written; one row at most (pack, kind and entry id are unique together).
  left join public.library_entries fe on fe.pack_id = here.pack_id and fe.kind = 'location' and fe.pack_entry_id = f.far_entry
  -- Its GM-only part, read for one thing only: whether the pack hides where the place sits (one row at most).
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
      from public.places a
      join public.group_places v on v.campaign_id = g.campaign_id and v.place_id = a.id and v.group_number = g.number and not v.undone
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
      join public.place_pieces pc on pc.id = s.piece_id and not pc.undone
      where a.campaign_id = g.campaign_id and a.pack_id = here.pack_id and a.pack_entry_id = far_in.container and not a.undone
    ) as nameable
  ) far_area
  -- Whether the route is open yet (#311; F5, G-229): a route whose `opensAfter` (read from the whole entry, as the GM's
  -- readers read it, when it is text, trimmed) names a place is open only once a visit by ANY group of the campaign
  -- (not this group alone: ruled A, 2026-11-30) stood at the campaign's place made from that entry of this pack, the
  -- visit not undone, in an expedition not undone; it stays open. `opensAfter` that is absent, blank or not text: open.
  -- The same test as src/modules/expedition/moveOnWays.ts, `openRoutes` (no test of the place's own `undone` there
  -- either), so the GM and the players see one rule.
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'opensAfter') = 'string' then btrim(w.whole ->> 'opensAfter', E' \t\n\r') else '' end as entry
  ) gate
  cross join lateral (
    select gate.entry = '' or exists (
      select 1
      from public.group_places v
      join public.expeditions x on x.id = v.expedition_id and not x.undone
      join public.places q on q.id = v.place_id and q.pack_id = here.pack_id and q.pack_entry_id = gate.entry
      where v.campaign_id = g.campaign_id and not v.undone
    ) as is_open
  ) opens_after
  where g.campaign_id = campaign
    and (private.is_gm(campaign) or private.in_my_group(campaign, g.number))
    -- mc-28b: no ways at all until something of this place has been shown to the group.
    and here_now.shown
    and coalesce(w.whole -> 'hidden', 'false'::jsonb) = 'false'::jsonb
    -- #311 (F5, G-229, ruled A 2026-11-30): a route with `opensAfter` is sent only once anyone in the campaign has
    -- stood at that place, as the GM's readers decide it (opens_after above).
    and opens_after.is_open
    and (
      ends.from_entry = here.pack_entry_id
      or (ends.to_entry = here.pack_entry_id and coalesce(w.whole -> 'oneWay', 'false'::jsonb) = 'false'::jsonb)
    )
  order by g.number, r.id;
$$;
revoke execute on function public.campaign_ways_on(uuid) from public, anon;
grant execute on function public.campaign_ways_on(uuid) to authenticated, service_role;

-- 5. Made from a pack ------------------------------------------------------------------------------------------------

-- As in 20261111170000_dec_2c_piece_lead.sql, but the stored type: read from the library entry as the GM's composer
-- reads it (the entry with its GM-only part over it, `type` when text, trimmed), through private.place_type with the
-- entry's pack's format version; '' is none. `details ->> 'pack_type'` is no longer read (E-D9): the app keeps sending
-- it, and an app from before the change, sending `area` for a version 1 to 3 pack's Location, stores `location`.
create or replace function public.make_place_from_pack(campaign uuid, pack uuid, entry_id text, details jsonb default '{}'::jsonb,
  notes jsonb default '{}'::jsonb, pieces jsonb default '[]'::jsonb) returns public.places
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('places');
  place public.places;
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
  select e.name,
    private.place_type(
      case when jsonb_typeof((e.data || coalesce(s.data, '{}'::jsonb)) -> 'type') = 'string'
        then btrim((e.data || coalesce(s.data, '{}'::jsonb)) ->> 'type', E' \t\n\r') end,
      k.format_version)
    into entry_name, entry_type
  from public.library_entries e
  join public.packs k on k.id = e.pack_id
  left join public.library_entry_secrets s on s.id = e.id
  where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = entry_id;
  if entry_name is null then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  select * into place from public.places p where p.campaign_id = campaign and p.pack_id = pack and p.pack_entry_id = entry_id and not p.undone;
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
    campaign, entry_name, pack, entry_id,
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
