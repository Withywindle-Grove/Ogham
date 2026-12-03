-- Spec supplement-import, ticket #315 part (c): a place made in play from a pack entry keeps its link after Update
-- renames the entry through its `replaces` (sp-16, F4: "A rename carries over"). A rename is read through where an id is
-- looked up; no stored id is rewritten (a place keeps the `pack_entry_id` it was made with, a GM's switch keeps its
-- `entry_id`).
--
-- What it changes, plainly.
--   1. private.location_now(pack, id), new: a pack's location by an id a campaign stored: the entry with that id, else
--      the one entry whose `replaces` lists it. An old id two entries both claim goes to neither, as the app's reader
--      reads it (src/modules/library/replaces.ts, `replacedBy`; src/modules/library/stack.ts, `resolveReplaced`).
--   2. private.place_chain: the place and each place it sits in are found through private.location_now, so a place
--      made from the old id still reads its own entry and its parents (before, it read nothing after a rename, and a
--      group there lost the place's rules and check). Same signature and columns.
--   3. public.make_place_from_pack: an id is read the same way, and the campaign's place for the entry is the one made
--      from its id or from any id its `replaces` lists; opening the renamed entry returns the place made before the
--      rename instead of making a second one (the unique index places_one_per_pack_entry can't see it: the ids differ).
--      A new place stores the entry's id now. Nothing else differs.
--   4. public.place_rules_for_players and public.encounter_check_for_players (the two-argument forms): a GM's switch
--      counts whether it names the entry's id or an id its `replaces` lists, the newest switch first, so a rule the GM
--      closed before the rename stays closed to players once the place reads its entry again (hard rule 5). Nothing
--      else differs; the one-argument forms call these and are unchanged.
-- Adds one function and replaces four bodies, each from its newest definition. Same signatures, same return columns,
-- same security settings and grants. No table, column, policy or grant changes; drops, renames and deletes nothing, and
-- writes no stored row.

-- 1. A location by a stored id ---------------------------------------------------------------------------------------

create function private.location_now(pack uuid, entry_id text) returns setof public.library_entries
language sql stable security definer set search_path = '' as $$
  with own as (
    select e.* from public.library_entries e
    where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = entry_id
  ),
  claimed as (
    select e.* from public.library_entries e
    where e.pack_id = pack and e.kind = 'location'
      and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? entry_id
  )
  select * from own
  union all
  select * from claimed where not exists (select 1 from own) and (select count(*) from claimed) = 1;
$$;
revoke execute on function private.location_now(uuid, text) from public, anon, authenticated;

-- 2. The chain of places ---------------------------------------------------------------------------------------------

-- builds on: private.place_chain from 20261113120000_dec_7_3_place_check_and_rules.sql
-- As there, with each place found through private.location_now (its own id, else the id that replaced it).
create or replace function private.place_chain(pack uuid, entry_id text)
returns table (depth integer, entry public.library_entries)
language sql stable security definer set search_path = '' as $$
  with recursive up as (
    select 0 as depth, e from private.location_now(pack, entry_id) e
    union all
    select up.depth + 1, p from up
    cross join lateral private.location_now(pack, (up.e).data ->> 'parentId') p
    where up.depth < 11
  )
  select up.depth, up.e from up;
$$;
revoke execute on function private.place_chain(uuid, text) from public, anon, authenticated;

-- 3. A place from a pack entry ---------------------------------------------------------------------------------------

-- builds on: public.make_place_from_pack from 20261202100000_place_words_357_stored_types.sql
-- As there, with the entry read by its id or the id that replaced it, and the campaign's place found by the entry's id
-- or any id its `replaces` lists. It runs as the GM (security invoker), so it reads the entries itself rather than
-- through private.location_now; the rule is the same.
create or replace function public.make_place_from_pack(campaign uuid, pack uuid, entry_id text, details jsonb default '{}'::jsonb,
  notes jsonb default '{}'::jsonb, pieces jsonb default '[]'::jsonb) returns public.places
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('places');
  place public.places;
  entry_now text;
  entry_old jsonb;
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
  select e.pack_entry_id into entry_now from public.library_entries e
  where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = make_place_from_pack.entry_id;
  if entry_now is null then
    select min(e.pack_entry_id) into entry_now from public.library_entries e
    where e.pack_id = pack and e.kind = 'location'
      and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? make_place_from_pack.entry_id
    having count(*) = 1;
  end if;
  select e.name,
    private.place_type(
      case when jsonb_typeof((e.data || coalesce(s.data, '{}'::jsonb)) -> 'type') = 'string'
        then btrim((e.data || coalesce(s.data, '{}'::jsonb)) ->> 'type', E' \t\n\r') end,
      k.format_version),
    case when jsonb_typeof(e.data -> 'replaces') = 'array' then e.data -> 'replaces' else '[]'::jsonb end
    into entry_name, entry_type, entry_old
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
    and (p.pack_entry_id = entry_now or entry_old ? p.pack_entry_id)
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

-- 4. The GM's switches, read through a rename ------------------------------------------------------------------------

-- builds on: public.place_rules_for_players from 20261122150000_c15f_reads_as_player.sql
-- As there, but for the switch: one naming the entry's id or an id its `replaces` lists, the newest first.
create or replace function public.place_rules_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, name text, body jsonb, button text)
language sql stable security definer set search_path = '' as $$
  select gp.group_number,
    case when c.depth = 0 then coalesce(nullif(p.players_name, ''), p.name)
      else private.shown_place_name(g.campaign_id, gp.group_number, p.pack_id, (c.entry).pack_entry_id, coalesce(nullif(p.players_name, ''), p.name)) end,
    private.plain_link_text(r.value ->> 'name'), private.plain_link_marks(r.value -> 'text'), private.plain_link_text(coalesce(r.value ->> 'button', ''))
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join public.places p on p.id = gp.place_id and not p.undone and p.pack_id is not null
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id
  cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
  cross join lateral jsonb_array_elements(case when jsonb_typeof((c.entry).data -> 'rules') = 'array' then (c.entry).data -> 'rules' else '[]'::jsonb end) with ordinality r(value, at)
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and private.visit_shown(gp.id)
    and jsonb_typeof(r.value) = 'object'
    and coalesce(r.value ->> 'id', '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = g.campaign_id and s.pack_id = p.pack_id
         and (s.entry_id = (c.entry).pack_entry_id
           or (jsonb_typeof((c.entry).data -> 'replaces') = 'array' and ((c.entry).data -> 'replaces') ? s.entry_id))
         and s.rule_id = r.value ->> 'id' and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by gp.group_number, c.depth, r.at;
$$;
revoke execute on function public.place_rules_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_rules_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.encounter_check_for_players from 20261128141000_dec5_b_none_for_players.sql
-- As there, but for the switch: one naming the entry's id or an id its `replaces` lists, the newest first.
create or replace function public.encounter_check_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, checked jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.pack_id, p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name) as shown_name
    from public.group_places gp
    join mine on mine.number = gp.group_number
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null and not x.undone
    join public.places p on p.id = gp.place_id and not p.undone
    where gp.campaign_id = campaign and not gp.undone and private.visit_shown(gp.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- The nearest place in its chain with an encounter check decides (07: a child's own check wins).
  deciding as (
    select distinct on (l.group_number) l.group_number, l.pack_id, l.shown_name, c.depth, c.entry,
      (c.entry).data -> 'encounterCheck' as ec
    from last_shown l
    cross join lateral private.place_chain(l.pack_id, l.pack_entry_id) c
    where l.pack_id is not null and jsonb_typeof((c.entry).data -> 'encounterCheck') = 'object'
    order by l.group_number, c.depth
  )
  select d.group_number,
    case when d.depth = 0 then d.shown_name else private.shown_place_name(campaign, d.group_number, d.pack_id, (d.entry).pack_entry_id, d.shown_name) end,
    case when (d.ec -> 'none') = 'true'::jsonb then jsonb_build_object('none', true)
    else jsonb_strip_nulls(jsonb_build_object(
      'when', d.ec -> 'when',
      'every', d.ec -> 'every',
      'chance', d.ec -> 'chance')) end
  from deciding d
  where exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = d.pack_id)
    -- G-27 (dg-3): a "none" stands in for the setting's check; any other check only when it says it replaces it. A
    -- `none` that isn't `true` is no check at all.
    and ((d.ec -> 'none') = 'true'::jsonb or (not (d.ec ? 'none') and (d.ec -> 'replacesScheduled') = 'true'::jsonb))
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = d.pack_id
         and (s.entry_id = (d.entry).pack_entry_id
           or (jsonb_typeof((d.entry).data -> 'replaces') = 'array' and ((d.entry).data -> 'replaces') ? s.entry_id))
         and s.rule_id = 'encounterCheck' and s.which = 'inForce' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true)
  order by d.group_number;
$$;
revoke execute on function public.encounter_check_for_players(uuid, uuid) from public, anon;
grant execute on function public.encounter_check_for_players(uuid, uuid) to authenticated, service_role;
