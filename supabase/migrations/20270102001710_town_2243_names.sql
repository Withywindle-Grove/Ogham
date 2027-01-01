-- The names of a town (#2243, TWN 3; docs/specs/town.md, TWN4; L2, L4, L5). What a player reads of the places in a town is
-- decided here, by eyes that have one state for the whole campaign:
--   1. places.key_shown: the eye of the map's key. places.common_shut: a town from before the eyes, where a common shop
--      or service that nobody showed stays shut. A row's own eye is places.town, as before (`shown`).
--   2. What the GM had shown stays shown, and nothing that was hidden opens: a place marked as shown in a town that no
--      group ever saw open is shut, for no player read it.
--   3. private.town_of_group: the town a group is in, at the town itself or at a place inside it.
--   4. private.town_place_name, private.town_common_rows, private.town_names: the names of one town.
--   5. public.town_names_for_players: the players' read. It never says that something is left out: a town with no shop and
--      one with a hidden shop give the same rows.
--   6. An eye tells the devices of the groups in the town.
--   7. The logged command town.showKey.
--   8. private.gm_scene_part_places_here and private.gm_scene_part_recent_places carry the two new columns to the GM.
-- Replaces the two functions of step 8, and drops, renames and deletes nothing. It adds two columns, and step 2 changes stored rows.

-- 1. --------------------------------------------------------------------------------------------------------------------

alter table public.places add column key_shown boolean not null default false, add column common_shut boolean not null default false;
comment on column public.places.key_shown is 'The eye of the key of this town''s map (#2243): players read the names of the places in the key. The GM''s, like the row.';
comment on column public.places.common_shut is 'A town from before the eyes (#2243): a common shop or service that the GM never touched is shut here, not open. The GM''s, like the row.';

-- 2. --------------------------------------------------------------------------------------------------------------------

-- The players' reads of today ask private.town_open for each group; the new read does not. The version moves on, so that a
-- tap from a page read before is refused.
alter table public.places disable trigger place_rules;
alter table public.places disable trigger refuse_when_retired;
alter table public.places disable trigger check_copy_version;
alter table public.places disable trigger log_change;
alter table public.places disable trigger tick_town;
-- The towns from before (#2243).
-- realtime-ok: only a campaign's few towns are written, once, and the access rules send a row of places to its GM alone.
update public.places p set common_shut = true
where (p.safety is not null or p.settlement is not null)
  and (p.town <> '{}'::jsonb or exists (select 1 from public.group_places gp where gp.place_id = p.id and not gp.undone));
-- realtime-ok: only a campaign's few towns are written, once, and the access rules send a row of places to its GM alone.
update public.places p set version = p.version + 1,
  town = (select jsonb_object_agg(e.key, e.value || '{"shown": false}'::jsonb) from jsonb_each(p.town) e)
where exists (select 1 from jsonb_each(p.town) e where e.value ->> 'shown' = 'true')
  and not exists (
    select 1 from public.group_places gp
    join public.expeditions x on x.id = gp.expedition_id and not x.undone
    where gp.place_id = p.id and not gp.undone and private.town_open(gp)
  );
-- The towns from before end.
-- Checks put off to the end run now, before the triggers come back.
set constraints all immediate;
alter table public.places enable trigger tick_town;
alter table public.places enable trigger log_change;
alter table public.places enable trigger check_copy_version;
alter table public.places enable trigger refuse_when_retired;
alter table public.places enable trigger place_rules;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- The town a group is in: the place where it is, or the nearest one around it, that the pack marks a settlement; else one
-- that the GM marked Safe or Hostile (bq3-1). A row of nulls: none. A place around it is read through a rename.
create function private.town_of_group(campaign uuid, group_no integer) returns public.places
language sql stable security definer set search_path = '' as $$
  with here as materialized (
    select p from private.town_visit(town_of_group.campaign, town_of_group.group_no) v
    join public.places p on p.id = v.place_id and not p.undone
  ), towns as (
    select 0 as depth, h.p as town from here h
    union all
    select c.depth, t from here h
    cross join lateral private.place_chain_whole((h.p).pack_id, (h.p).pack_entry_id) c
    join public.places t on t.campaign_id = town_of_group.campaign and t.pack_id = (h.p).pack_id and not t.undone and t.id <> (h.p).id
      and (t.pack_entry_id = (c.entry).pack_entry_id
        or (t.pack_entry_id = any (private.place_claims(c.entry)) and private.place_id_now(t.pack_id, t.pack_entry_id) = (c.entry).pack_entry_id))
    where c.depth > 0
  )
  select (w.town).* from towns w
  where (w.town).settlement is not null or (w.town).safety is not null
  order by ((w.town).settlement is not null) desc, w.depth, (w.town).created_at, (w.town).id
  limit 1;
$$;
revoke execute on function private.town_of_group(uuid, integer) from public, anon, authenticated;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- The name and the number by which players know one place of a town's pack, as public.scene_town reads a line (#533, #2077):
-- the campaign's row of the place, one that sits in the town first, else the pack's entry; `listed` where the pack gives
-- players no other name. No row: the place is not found, or its name is in doubt.
create function private.town_place_name(the_town public.places, entry_id text, listed text) returns table (name text, map_number text)
language sql stable security definer set search_path = '' as $$
  select
    case when q.id is not null then coalesce(nullif(q.given, ''), q.name)
      else coalesce(nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'playerView' -> 'name') = 'string' then o.data -> 'playerView' ->> 'name' end), ''), town_place_name.listed) end,
    case when q.id is not null then case when q.inside then private.place_number(q.pack_id, q.pack_entry_id, q.pack_key) end
      when (o.data ->> 'parentId') in ((the_town).pack_entry_id, t.pack_entry_id)
        and exists (select 1 from public.campaign_packs cp where cp.campaign_id = (the_town).campaign_id and cp.pack_id = (the_town).pack_id)
        then nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'key') = 'string' then o.data ->> 'key' end), '') end
  from (select 1) one
  left join lateral private.location_now((the_town).pack_id, (the_town).pack_entry_id) t on true
  cross join lateral (select private.place_claims(t) as ids offset 0) t_old
  left join lateral private.location_now((the_town).pack_id, town_place_name.entry_id) o on true
  cross join lateral (select private.place_claims(o) as ids offset 0) o_old
  left join lateral (
    select m.*, i.inside,
      first_value(private.stock_trim(coalesce(m.players_name, ''))) over (order by (private.stock_trim(coalesce(m.players_name, '')) = ''),
        i.inside desc, (m.pack_entry_id = town_place_name.entry_id) desc, m.created_at, m.id) as given
    from public.places m
    cross join lateral (
      select coalesce(m.pack_parent_id in ((the_town).pack_entry_id, t.pack_entry_id)
        or (m.pack_parent_id = any (t_old.ids) and t.pack_entry_id = private.place_id_now(m.pack_id, m.pack_parent_id)), false) as inside
    ) i
    where m.campaign_id = (the_town).campaign_id and not m.undone and m.pack_id = (the_town).pack_id
      and (m.pack_entry_id in (town_place_name.entry_id, o.pack_entry_id)
        or (m.pack_entry_id = any (o_old.ids) and o.pack_entry_id = private.place_id_now(m.pack_id, m.pack_entry_id)))
    order by i.inside desc, (m.pack_entry_id = town_place_name.entry_id) desc, m.created_at, m.id
    limit 1
  ) q on true
  where (q.id is not null or o.id is not null)
    and (nullif(q.given, '') is not null or not private.named_in_doubt((the_town).campaign_id, (the_town).pack_id, coalesce(o.pack_entry_id, town_place_name.entry_id)))
  limit 1;
$$;
revoke execute on function private.town_place_name(public.places, text, text) from public, anon, authenticated;

-- The common shops and services open in a town: the setting's `settlement.services`, read across the campaign's rules sets
-- as the app reads them (`stackedList`, `readTown`): the set on top wins, a set that `extends` one below merges by id; each
-- only while its choice is on and where a town of this size has it. Not a thing to do (`other`). One that the pack keeps for
-- the GM is not sent.
create function private.town_common_rows(the_town public.places) returns table (entry_key text, name text, shop boolean, service boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  settled jsonb;
  entries jsonb := '[]'::jsonb;
  below text[] := '{}';
  part jsonb;
  base text;
  rules record;
  one jsonb;
  o record;
  spec text;
  size text := lower(private.stock_trim((the_town).settlement ->> 'size'));
  kept_in text;
begin
  for rules in
    select private.rules_with_choices(e.data || coalesce(h.data, '{}'::jsonb), c.choices) as whole, coalesce(h.data ? 'settlement', false) as kept
    from public.campaign_packs cp
    join private.campaign_choices((the_town).campaign_id) c on c.pack_id = cp.pack_id
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets h on h.id = e.id
    where cp.campaign_id = (the_town).campaign_id
      and private.rules_set_option_on((the_town).campaign_id, e.data || coalesce(h.data, '{}'::jsonb)) is not false
    order by (p.kind = 'homebrew'), cp.priority, p.id desc, e.id
  loop
    part := rules.whole #> '{settlement,services}';
    if jsonb_typeof(part) = 'array' then
      base := case when jsonb_typeof(rules.whole -> 'extends') = 'string' then private.stock_trim(rules.whole ->> 'extends') else '' end;
      part := coalesce((
        select jsonb_agg(jsonb_build_object('entry', s.value, 'kept', rules.kept,
          'is', coalesce(nullif(private.stock_trim(s.value ->> 'id'), ''), lower(private.stock_trim(s.value ->> 'name')))) order by s.at)
        from jsonb_array_elements(part) with ordinality s(value, at) where jsonb_typeof(s.value) = 'object'
      ), '[]'::jsonb);
      if base <> '' and base = any (below) then
        entries := coalesce((select jsonb_agg(b.value) from jsonb_array_elements(entries) b(value)
          where b.value ->> 'is' = '' or not exists (select 1 from jsonb_array_elements(part) n(value) where n.value -> 'is' = b.value -> 'is')), '[]'::jsonb) || part;
      else
        entries := part;
      end if;
    end if;
    if private.stock_trim(rules.whole ->> 'id') <> '' then
      below := below || private.stock_trim(rules.whole ->> 'id');
    end if;
  end loop;
  if entries = '[]'::jsonb then
    return;
  end if;

  settled := private.choices_in_play((the_town).campaign_id);
  for one in select e.value from jsonb_array_elements(entries) e(value) where e.value -> 'kept' = 'false'::jsonb loop
    one := one -> 'entry';
    -- Its option, else the older `onlyWithOption`, as private.entry_in_play reads them.
    spec := null;
    foreach kept_in in array array['option', 'onlyWithOption'] loop
      spec := coalesce(nullif(spec, ''), (
        select string_agg(private.stock_trim(i.value #>> '{}'), ',')
        from jsonb_array_elements(case jsonb_typeof(one -> kept_in) when 'array' then one -> kept_in when 'string' then jsonb_build_array(one -> kept_in) else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''
      ));
    end loop;
    continue when not private.spec_in_play(settled, coalesce(spec, ''), false, false);
    if jsonb_typeof(one -> 'byOption') = 'object' then
      for o in select b.key, b.value from jsonb_each(one -> 'byOption') b where jsonb_typeof(b.value) = 'object' loop
        if private.spec_in_play(settled, o.key, true, false) then
          one := private.jsonb_deep_merge(one, o.value);
        end if;
      end loop;
    end if;
    entry_key := 'service:' || private.stock_trim(one ->> 'id');
    name := private.plain_link_text(private.stock_trim(one ->> 'name'));
    shop := coalesce(one ->> 'kind' in ('buy', 'sell'), false);
    service := coalesce(one ->> 'kind' in ('identify', 'store', 'loan', 'change'), false);
    continue when entry_key = 'service:' or name = '' or not (shop or service);
    continue when size <> '' and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(one -> 'sizes') = 'array' then one -> 'sizes' else '[]'::jsonb end) z(value) where private.stock_trim(z.value #>> '{}') <> '')
      and not exists (select 1 from jsonb_array_elements(one -> 'sizes') z(value) where lower(private.stock_trim(z.value #>> '{}')) = size);
    continue when not coalesce(((the_town).town -> entry_key ->> 'shown')::boolean, not (the_town).common_shut);
    return next;
  end loop;
end;
$$;
revoke execute on function private.town_common_rows(public.places) from public, anon, authenticated;

-- The names of one town that its players may read. A place is here for its own eye (`listed`: in Places, and in Shops or
-- Services as it offers), or for the key's (`in_key`). A place that the pack hides, or whose name it keeps for the GM, is
-- in the key only once its own eye is open. A place nobody named has no row, and nothing says so.
create function private.town_names(the_town public.places)
returns table (entry_key text, name text, map_number text, in_key boolean, listed boolean, shop boolean, service boolean, common boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  here public.library_entries;
  own_ids text[] := '{}';
  key_open boolean := (the_town).key_shown and (the_town).pack_id is not null
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = (the_town).campaign_id and cp.pack_id = (the_town).pack_id);
  settled jsonb;
begin
  if (the_town).pack_id is not null then
    select * into here from private.location_now((the_town).pack_id, (the_town).pack_entry_id);
    own_ids := array_remove(array[(the_town).pack_entry_id, here.pack_entry_id] || private.place_claims(here), null);
  end if;
  if key_open then
    settled := private.choices_in_play((the_town).campaign_id);
  end if;
  return query
  -- The eyes that are open, each place once, by the id it has now.
  with eyes as materialized (
    select distinct on (coalesce(i.entry_id, e.key)) e.key, e.value, i.entry_id
    from jsonb_each((the_town).town) e
    cross join lateral (
      select case when left(e.key, 6) = 'place:' and (the_town).pack_id is not null
        then coalesce(private.place_id_now((the_town).pack_id, substr(e.key, 7)), substr(e.key, 7)) end as entry_id
    ) i
    where e.value ->> 'shown' = 'true'
    order by coalesce(i.entry_id, e.key), (e.key = 'place:' || i.entry_id) desc, e.key
  ), places_in_pack as materialized (
    -- Read only for the key: every place of the pack, with what it hides of it.
    select e.id, e.pack_entry_id as entry_id, e.data, w.whole,
      private.stock_trim(w.whole ->> 'parentId') = any (own_ids) as child,
      exists (select 1 from eyes y where y.entry_id = e.pack_entry_id) as own_eye,
      private.stock_trim(w.whole ->> 'key') as any_number,
      coalesce(w.whole -> 'hiddenUntilSearched', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb)
        or coalesce(w.whole -> 'hidden', 'false'::jsonb) not in ('false'::jsonb, 'null'::jsonb)
        or (coalesce(s.data ? 'name', false) and private.stock_trim(case when jsonb_typeof(e.data -> 'playerView' -> 'name') = 'string' then e.data -> 'playerView' ->> 'name' end) = ''
          and not exists (select 1 from public.places m where m.campaign_id = (the_town).campaign_id and m.pack_id = e.pack_id and not m.undone and m.pack_entry_id = e.pack_entry_id and private.stock_trim(m.players_name) <> '')) as hidden
    from public.library_entries e
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
    where key_open and e.pack_id = (the_town).pack_id and e.kind = 'location' and not (e.pack_entry_id = any (own_ids))
  ), printed as materialized (
    -- The lines of the key as the map of this very town prints them, in the part of the map that players may read.
    select distinct on (private.stock_trim(l.value ->> 'mark'), lower(private.stock_trim(l.value ->> 'name')))
      private.stock_trim(l.value ->> 'mark') as mark, private.stock_trim(l.value ->> 'name') as name
    from public.library_entries m
    cross join lateral jsonb_array_elements(case when jsonb_typeof(m.data -> 'key') = 'array' then m.data -> 'key' else '[]'::jsonb end) l(value)
    where key_open and m.pack_id = (the_town).pack_id and m.kind = 'map'
      and jsonb_typeof(m.data -> 'locationIds') = 'array' and m.data -> 'locationIds' ?| own_ids
      and private.entry_in_play((the_town).campaign_id, m.id, settled, false, false)
      and jsonb_typeof(l.value) = 'object' and jsonb_typeof(l.value -> 'mark') in ('string', 'number') and jsonb_typeof(l.value -> 'name') = 'string'
      and private.stock_trim(l.value ->> 'mark') <> '' and private.stock_trim(l.value ->> 'name') <> ''
  ), met as materialized (
    -- The places a printed line stands for: by its mark, or by its name anywhere in the pack.
    select l.mark, l.name, e.entry_id, e.child, e.any_number,
      first_value(e.entry_id) over (partition by l.mark, l.name order by e.child desc, e.entry_id) = e.entry_id as first
    from printed l
    join places_in_pack e on (e.child and e.any_number = l.mark)
      or lower(l.name) in (lower(private.stock_trim(e.whole ->> 'name')), lower(private.stock_trim(e.whole -> 'playerView' ->> 'name')))
  ), asked as materialized (
    -- Whole here, so that what follows is asked of these places alone and not of the whole pack.
    select e.id, e.entry_id, e.own_eye, e.hidden, e.child, case when e.child and e.any_number <> '' then null else (select min(t.mark) from met t where t.entry_id = e.entry_id and t.first) end as mark
    from places_in_pack e
    where (e.child and e.any_number <> '') or exists (select 1 from met t where t.entry_id = e.entry_id and t.first)
  ), may as materialized (
    -- Of those, the ones that the key's eye names: not hidden, nor inside a hidden place, but by their own eye; and in play.
    select e.entry_id, e.mark
    from asked e
    where case when e.own_eye then true when e.hidden then false when e.child then true
        else not exists (
          select 1 from private.place_chain_whole((the_town).pack_id, e.entry_id) c
          join places_in_pack up on up.entry_id = (c.entry).pack_entry_id and up.hidden and not up.own_eye
          where c.depth > 0
        ) end
      and private.entry_in_play((the_town).campaign_id, e.id, settled, exists (
        select 1 from public.places m where m.campaign_id = (the_town).campaign_id and m.pack_id = (the_town).pack_id and not m.undone and m.pack_entry_id = e.entry_id), false)
  )
  select 'place:' || i.entry_id, private.plain_link_text(n.name), k.number, k.number is not null and k.asked, y.key is not null,
    y.key is not null and case when o.whole ? 'offers' then o.offers ? 'shop' else coalesce(y.value ->> 'kind' = 'shop', false) end,
    y.key is not null and coalesce(o.offers ? 'service', false), false
  from (select y.entry_id from eyes y where y.entry_id is not null union select a.entry_id from may a) i
  left join eyes y on y.entry_id = i.entry_id
  left join may a on a.entry_id = i.entry_id
  left join lateral (
    select e.data || coalesce(s.data, '{}'::jsonb) as whole, e.data ->> 'name' as printed_name, (
      select coalesce(jsonb_agg(private.stock_trim(v.value #>> '{}')), '[]'::jsonb)
      from jsonb_array_elements(case jsonb_typeof(e.data -> 'offers') when 'array' then e.data -> 'offers' when 'string' then jsonb_build_array(e.data -> 'offers') else '[]'::jsonb end) v(value)
      where jsonb_typeof(v.value) = 'string'
    ) as offers
    from private.location_now((the_town).pack_id, i.entry_id) e
    left join public.library_entry_secrets s on s.id = e.id
  ) o on true
  -- The words that the GM's list holds, else the entry's own, for a place with no name for players.
  cross join lateral private.town_place_name(the_town, i.entry_id, coalesce(y.value ->> 'name', o.printed_name)) n
  cross join lateral (select coalesce(n.map_number, a.mark) as number, a.entry_id is not null as asked) k
  where n.name is not null and (y.key is not null or k.number is not null)
  union all
  -- A printed line that stands for no place of the pack: its own words are all there is of it.
  select 'key:' || l.mark || ':' || lower(l.name), private.plain_link_text(l.name), l.mark, true, false, false, false, false
  from printed l
  where not exists (select 1 from met t where t.mark = l.mark and t.name = l.name)
  union all
  -- A place in town with no place of the pack behind it, as the GM showed it.
  select y.key, private.plain_link_text(y.value ->> 'name'), null, false, true, coalesce(y.value ->> 'kind' = 'shop', false), false, false
  from eyes y where y.entry_id is null and y.key !~ '^(service|lodging):'
  union all
  select c.entry_key, c.name, null, false, true, c.shop, c.service, true from private.town_common_rows(the_town) c;
end;
$$;
revoke execute on function private.town_names(public.places) from public, anon, authenticated;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- What a player reads of the names of the town that each of their groups is in; `as_player`: the GM reads as one (C15f). A
-- group with no row: it is in no town, or nothing there is named to them, and the read does not tell which.
create function public.town_names_for_players(campaign uuid, as_player uuid default null)
returns table (group_number integer, entry_key text, name text, map_number text, in_key boolean, listed boolean, shop boolean, service boolean, common boolean)
language sql stable security definer set search_path = '' as $$
  select g.number, n.*
  from public.party_groups g
  cross join lateral private.town_of_group(g.campaign_id, g.number) t
  cross join lateral private.town_names(t) n
  where g.campaign_id = town_names_for_players.campaign and private.group_read_as(town_names_for_players.campaign, g.number, town_names_for_players.as_player)
    and t.id is not null
  order by g.number, n.common, lower(n.name), n.entry_key;
$$;
revoke execute on function public.town_names_for_players(uuid, uuid) from public, anon;
grant execute on function public.town_names_for_players(uuid, uuid) to authenticated, service_role;

-- 6. --------------------------------------------------------------------------------------------------------------------

-- An eye of a town reaches the devices of every group in it. private.tick_town tells the groups at the town itself of a
-- change of its list; this one tells them of the key's eye, and tells the groups at a place inside the town of both.
create function private.tick_town_names() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  g record;
begin
  if old.town is distinct from new.town or old.key_shown is distinct from new.key_shown then
    for g in select pg.campaign_id, pg.number from public.party_groups pg where pg.campaign_id = new.campaign_id loop
      if (private.town_of_group(g.campaign_id, g.number)).id is not distinct from new.id
        and (old.key_shown is distinct from new.key_shown or (private.town_visit(g.campaign_id, g.number)).place_id is distinct from new.id) then
        perform private.tick_group(g.campaign_id, g.number);
      end if;
    end loop;
  end if;
  return null;
end;
$$;
revoke execute on function private.tick_town_names() from public, anon, authenticated;
create trigger tick_town_names after update of town, key_shown on public.places
  for each row execute function private.tick_town_names();

-- 7. --------------------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('town.showKey', 'verbose', true);

-- 8. --------------------------------------------------------------------------------------------------------------------

-- The GM's one read of the Scene names the columns of a place one by one (placePlay.ts's PLACE_COLUMNS), so the two new
-- ones join both lists. The rest is word for word as before; the grants stay as they were.
-- builds on: private.gm_scene_part_places_here from 20261212120000_st3a_1200_scene_for_gm.sql
create or replace function private.gm_scene_part_places_here(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'campaign_id', p.campaign_id, 'name', p.name, 'description', p.description, 'version', p.version,
    'safety', p.safety, 'town', p.town, 'pack_id', p.pack_id, 'pack_entry_id', p.pack_entry_id, 'pack_type', p.pack_type,
    'pack_parent_id', p.pack_parent_id, 'pack_key', p.pack_key, 'players_name', p.players_name, 'region_id', p.region_id,
    'terrain_id', p.terrain_id, 'settlement', p.settlement, 'key_shown', p.key_shown, 'common_shut', p.common_shut
  )), '[]'::jsonb)
  from public.places p
  where p.campaign_id = campaign and p.id in (
    select g.place_id from public.group_places g
    where g.campaign_id = campaign and g.expedition_id = private.gm_scene_part_newest_expedition(campaign)
      and not g.undone and not g.moved_on
  );
$$;

-- builds on: private.gm_scene_part_recent_places from 20261212120000_st3a_1200_scene_for_gm.sql
create or replace function private.gm_scene_part_recent_places(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.updated_at desc), '[]'::jsonb)
  from (
    select p.id, p.campaign_id, p.name, p.description, p.version, p.safety, p.town, p.pack_id, p.pack_entry_id,
      p.pack_type, p.pack_parent_id, p.pack_key, p.players_name, p.region_id, p.terrain_id, p.settlement, p.key_shown,
      p.common_shut, p.updated_at
    from public.places p where p.campaign_id = campaign and not p.undone order by p.updated_at desc limit 8
  ) r;
$$;
