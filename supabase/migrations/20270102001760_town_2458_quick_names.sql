-- #2458 (docs/specs/town.md, TWN4): the names of a large town are read faster. The rules are the same: who may read which
-- name does not change.
--
-- private.town_names asks private.town_place_name once for each place that it names. For 30 places that took about 20 ms of
-- its 36, on a throwaway database; it takes about 7 now. Two things cost the time:
--   1. In SQL the function was one large query, and most of what it calls was planned again for each place. In plpgsql each
--      of its small queries keeps its plan.
--   2. The older ids of the town and of the place (private.place_claims) were worked out for each place, and nearly no
--      entry has any. They are asked for only where the pack writes some.
-- `plan_cache_mode`: on a small or new database, one question it asks (private.named_in_doubt) was planned again at each call
-- all the same, 0.2 ms a place. With this mark the plans are kept while this function runs, there and in what it calls.
-- Each of those looks up a few rows by campaign, pack and id, so one plan fits them all.
-- A repair goes with it: who is where in a town is always read in the same order (the last function; its reason is there).
-- It changes three private functions, which nobody signed in can run, and it drops, renames and deletes nothing.
-- `#variable_conflict use_column`: a name that is a column and also an input or an output stays the column, as in SQL.
-- A later migration that replaces one of the first two keeps plpgsql (supabase/tests/town-2458-quick-names.test.ts checks it).
--
-- builds on: private.town_place_name from 20270102001710_town_2243_names.sql
create or replace function private.town_place_name(the_town public.places, entry_id text, listed text) returns table (name text, map_number text)
language plpgsql stable security definer set search_path = '' set plan_cache_mode = 'force_generic_plan' as $$
#variable_conflict use_column
declare
  asked text := town_place_name.entry_id;
  town public.library_entries;
  town_ids text[];
  o public.library_entries;
  old_ids text[];
  one record;
  q record;
  given text;
begin
  select * into town from private.location_now((the_town).pack_id, (the_town).pack_entry_id);
  select * into o from private.location_now((the_town).pack_id, asked);
  -- Empty, never null: a null would make the query below ask for the present id of every place of the campaign.
  town_ids := case when town.data ? 'replaces' or exists (select 1 from public.library_entry_secrets h where h.id = town.id and h.data ? 'replaces')
    then private.place_claims(town) else '{}' end;
  old_ids := case when o.data ? 'replaces' or exists (select 1 from public.library_entry_secrets h where h.id = o.id and h.data ? 'replaces')
    then private.place_claims(o) else '{}' end;
  -- The campaign's rows of the place, one that sits in the town first. The first row is the place's; the first name for
  -- players on any of them is its name.
  for one in
    select m.id, m.name, m.players_name, m.pack_id, m.pack_entry_id, m.pack_key, i.inside
    from public.places m
    cross join lateral (
      select coalesce(m.pack_parent_id in ((the_town).pack_entry_id, town.pack_entry_id)
        or (m.pack_parent_id = any (town_ids) and town.pack_entry_id = private.place_id_now(m.pack_id, m.pack_parent_id)), false) as inside
    ) i
    where m.campaign_id = (the_town).campaign_id and not m.undone and m.pack_id = (the_town).pack_id
      and (m.pack_entry_id in (asked, o.pack_entry_id)
        or (m.pack_entry_id = any (old_ids) and o.pack_entry_id = private.place_id_now(m.pack_id, m.pack_entry_id)))
    order by i.inside desc, (m.pack_entry_id = asked) desc, m.created_at, m.id
  loop
    if given is null then
      q := one;
    end if;
    given := private.stock_trim(one.players_name);
    exit when given <> '';
  end loop;
  -- `given` is null: the campaign has no row of it. Not found, or its name is in doubt: nothing, and nothing says which.
  if (given is null and o.id is null)
    or (coalesce(given, '') = '' and private.named_in_doubt((the_town).campaign_id, (the_town).pack_id, coalesce(o.pack_entry_id, asked))) then
    return;
  end if;
  if given is not null then
    name := coalesce(nullif(given, ''), q.name);
    map_number := case when q.inside then private.place_number(q.pack_id, q.pack_entry_id, q.pack_key) end;
  else
    name := coalesce(nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'playerView' -> 'name') = 'string' then o.data -> 'playerView' ->> 'name' end), ''), town_place_name.listed);
    map_number := case when (o.data ->> 'parentId') in ((the_town).pack_entry_id, town.pack_entry_id)
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = (the_town).campaign_id and cp.pack_id = (the_town).pack_id)
      then nullif(private.stock_trim(case when jsonb_typeof(o.data -> 'key') = 'string' then o.data ->> 'key' end), '') end;
  end if;
  return next;
end;
$$;

-- The other half of the time went to one question for each place in the map's key: is it in play (private.entry_in_play)?
-- That asks private.spec_in_play, which is in plpgsql now too, its body word for word. The town's 30 names take about
-- 17 ms with both. It is asked wherever a pack's options are read, with the same answers.
--
-- builds on: private.spec_in_play from 20261226021631_ways_2086_switched_off.sql
create or replace function private.spec_in_play(settled jsonb, spec text, of_patch boolean, doubt boolean) returns boolean
language plpgsql immutable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  with named as (
    select private.stock_trim(coalesce(other.m[1], '')) as pack, other.m is not null as of_pack,
      private.stock_trim(coalesce(other.m[2], own.m[1])) as option, private.stock_trim(coalesce(other.m[3], own.m[2])) as choice
    from unnest(string_to_array(coalesce(spec_in_play.spec, ''), ',')) w(piece)
    cross join lateral (select regexp_match(w.piece, '^([^=:]*):([^=]*)=(.*)$') as m) other
    cross join lateral (select regexp_match(w.piece, '^([^=:]*)[=:]?(.*)$') as m) own
  ), kept as (
    select n.choice, spec_in_play.settled -> (case when n.of_pack then n.pack || ':' else '' end || n.option) as may, to_jsonb(coalesce(nullif(n.choice, ''), 'on')) as wanted
    from named n where n.option <> '' and (n.pack <> '' or not n.of_pack)
  )
  select case
    when not exists (select 1 from kept) then not spec_in_play.of_patch
    when spec_in_play.of_patch and exists (select 1 from kept where choice = '') then false
    when spec_in_play.doubt then exists (select 1 from kept where may @> wanted)
    else exists (select 1 from kept where may = jsonb_build_array(wanted))
  end
  );
end;
$$;

-- A repair of #2247. The last query below had no order, so its rows could come in another order once a character stood at a
-- place that the reader has no name for: a device could tell that somebody moved. Only the order changes: the characters
-- by when they were made, as private.characters_in_towns and private.scene_parts_town_known give them.
--
-- builds on: private.town_whereabouts_to from 20270102001750_town_2247_players_read.sql
create or replace function private.town_whereabouts_to(campaign uuid, reader uuid, names jsonb default null)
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
  left join named n on n.town_id = c.town_id and n.entry_key = private.town_key_now(w.town, c.spot)
  -- The same wherever a character is: the order of the rows must not tell that somebody moved (L3).
  order by (select a.created_at from public.actors a where a.id = c.actor_id), c.actor_id;
end;
$$;
