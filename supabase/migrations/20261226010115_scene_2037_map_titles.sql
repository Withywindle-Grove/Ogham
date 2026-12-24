-- The title of a map as players read it (#2037; pn-1, rp-11, docs/03-roles-permissions.md). Data and logic only.
--
-- A map's stored title is the GM's to write and may hold a name players do not read. #1924 tells it as players read the
-- place on the players' map; here every other read follows the same rule, from one function.
--
-- What it changes, plainly:
--   * private.told_title says a map's title as some groups may read it;
--   * public.map_for_players takes it from there; a title that names another place than the one it is about now follows the
--     rule too;
--   * public.shown_images is the app's one read of the maps and handouts a person may see, each with its title told;
--   * the policy "assets: read by visibility" gives a player the row of a map only while its stored title is the one they
--     are told, and no row of a place's picture (no player's device reads one). An app still open from before then leaves
--     such a map out of its list until it is loaded again, and keeps every other one. A picture's file follows its own
--     rule (private.can_read_file, storage), unchanged.
-- Adds three private functions and one public one; replaces one body and one policy, each from its newest definition. No
-- table, column or trigger changes; writes no row and deletes no data.

-- 1. The title told ------------------------------------------------------------------------------------------------------

-- Whether one of these groups knows a place by name: it came there on a visit that stands (the name comes on arrival,
-- #1924), or something of it is shown to it.
create function private.place_known(campaign uuid, groups integer[], place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from unnest(groups) n
    where exists (select 1 from private.group_visits(campaign, n, place_known.place)) or private.place_shown(campaign, n, place_known.place)
  );
$$;
revoke execute on function private.place_known(uuid, integer[], uuid) from public, anon, authenticated;

-- What these groups read as the map's title; `here`: the place they are at, where the read is about one. Its own title, as
-- its plain words, unless that holds a name they may not read:
--   * the GM's name of a place it belongs to, when players have another name for it or they do not know the place;
--   * the GM's name of any other place that players have another name for, or the pack's of such a place the GM has not made;
--   * a title that is the name of a place they do not know (its map taken off since, or the place undone), unless they know
--     a place of that same name; a pack's place that the GM has not made counts (private.known_entry_name).
-- Then what they call the place they are at, else the place of it they came to last; '' for none.
create function private.told_title(campaign uuid, asset uuid, groups integer[], here uuid default null) returns text
language sql stable security definer set search_path = '' as $$
  with map as (
    select a.name from public.assets a where a.id = asset and a.campaign_id = campaign and a.kind = 'map'
  ),
  of_it as (
    select p.id, p.pack_id, private.stock_trim(p.name) as own, private.stock_trim(coalesce(p.players_name, '')) as told,
      p.id is not distinct from here as at_it,
      private.place_known(campaign, groups, p.id) as known,
      (select max(gp.created_at) from unnest(groups) n cross join lateral private.group_visits(campaign, n, p.id) gp) as last_at
    from public.places p
    where p.campaign_id = campaign and not p.undone and (p.id = here or p.map_asset_id = asset)
  ),
  -- The places of the campaign's packs, and of its places' packs, that the GM has not made and whose name the title holds.
  -- The names are searched as the pack has them, with plain blanks off: this runs for each map a player may see.
  unmade as (
    select e.pack_id, e.pack_entry_id, btrim(e.name, E' \t\n\r') as own, private.stock_trim(coalesce(e.data #>> '{playerView,name}', '')) as told
    from map a
    join public.library_entries e on e.kind = 'location' and btrim(e.name, E' \t\n\r') <> ''
      and strpos(lower(a.name), lower(btrim(e.name, E' \t\n\r'))) > 0
      and (e.pack_id in (select cp.pack_id from public.campaign_packs cp where cp.campaign_id = campaign) or e.pack_id in (select o.pack_id from of_it o))
    where not exists (
      select 1 from public.places m
      where m.campaign_id = campaign and not m.undone and m.pack_id = e.pack_id and m.pack_entry_id = e.pack_entry_id
    )
  )
  select private.plain_link_text(case
    when exists (
      select 1 from of_it o
      where o.own <> '' and strpos(lower(a.name), lower(o.own)) > 0 and ((o.told <> '' and lower(o.told) <> lower(o.own)) or not (o.at_it or o.known))
    ) or exists (
      select 1 from public.places p
      where p.campaign_id = campaign and private.stock_trim(p.name) <> '' and private.stock_trim(coalesce(p.players_name, '')) <> ''
        and lower(private.stock_trim(p.players_name)) <> lower(private.stock_trim(p.name))
        and strpos(lower(a.name), lower(private.stock_trim(p.name))) > 0
    ) or exists (
      select 1 from unmade u where u.told <> '' and lower(u.told) <> lower(u.own)
    ) or (
      select count(*) > 0 and not bool_or(named.known)
      from (
        select p.id is not distinct from here or private.place_known(campaign, groups, p.id) as known
        from public.places p
        where p.campaign_id = campaign and lower(private.stock_trim(p.name)) = lower(private.stock_trim(a.name))
        union all
        select exists (select 1 from unnest(groups) n where private.known_entry_name(campaign, n, u.pack_id, u.pack_entry_id) is not null)
        from unmade u
        where lower(u.own) = lower(private.stock_trim(a.name))
      ) named
    ) then coalesce((select coalesce(nullif(o.told, ''), o.own) from of_it o where o.at_it or o.known order by o.at_it desc, o.last_at desc nulls last, o.id limit 1), '')
    else a.name end)
  from map a;
$$;
revoke execute on function private.told_title(uuid, uuid, integer[], uuid) from public, anon, authenticated;

-- Whether the map's stored title is the one the reader is told: a yes or no, for the policy below.
create function private.title_is_told(campaign uuid, asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.told_title(campaign, asset, array(
    select g.number from public.party_groups g where g.campaign_id = campaign and private.group_read_as(campaign, g.number, null)
  )) is not distinct from (select a.name from public.assets a where a.id = asset and a.campaign_id = campaign);
$$;
revoke execute on function private.title_is_told(uuid, uuid) from public, anon;
grant execute on function private.title_is_told(uuid, uuid) to authenticated, service_role;

-- 2. The players' map ----------------------------------------------------------------------------------------------------

-- builds on: public.map_for_players from 20261223235000_reads_1924_new_eyes.sql
-- As there, the title from private.told_title.
create or replace function public.map_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, asset_id uuid, title text)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.id as place_id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- Its copy: the one tied to it, else the copy another place of the campaign holds for the same pack map.
  held as (
    select l.group_number, l.place_id, coalesce(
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
  -- The title as players read the place they are at (pn-1, rp-11).
  select c.group_number, a.id, private.told_title(campaign, a.id, array[c.group_number], c.place_id)
  from held c
  join public.assets a on a.id = c.asset_id and a.campaign_id = campaign and a.kind = 'map' and a.visibility = 'all'
  order by c.group_number;
$$;
revoke execute on function public.map_for_players(uuid, uuid) from public, anon;
grant execute on function public.map_for_players(uuid, uuid) to authenticated, service_role;

-- 3. The maps and handouts a person may see ------------------------------------------------------------------------------

-- The GM: every one, under its stored title. A player, or the player the GM reads as (`as_player`): those shown to them, a
-- map under the title they are told ('' for none), a handout under the title the GM gave it, as its plain words.
create function public.shown_images(campaign uuid, as_player uuid default null)
returns table (id uuid, name text, kind text)
language sql stable security definer set search_path = '' as $$
  with reader as (
    select coalesce(as_player, (select auth.uid())) as person,
      as_player is null and private.is_gm(campaign) as gm,
      array(select g.number from public.party_groups g where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)) as groups
    where case when as_player is null then private.is_member(campaign)
      else private.is_gm(campaign) and exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = as_player) end
  )
  select a.id, case when r.gm then a.name when a.kind = 'map' then private.told_title(campaign, a.id, r.groups) else private.plain_link_text(a.name) end, a.kind
  from reader r
  join public.assets a on a.campaign_id = campaign and a.kind in ('map', 'handout')
    and (r.gm or a.visibility = 'all' or (a.visibility = 'users' and r.person = any (a.visible_to)))
  order by a.created_at, a.id;
$$;
revoke execute on function public.shown_images(uuid, uuid) from public, anon;
grant execute on function public.shown_images(uuid, uuid) to authenticated, service_role;

-- 4. The row itself --------------------------------------------------------------------------------------------------------

-- As in 20261218110000_ho2_dm_copy_per_group.sql (dropped and made again at once), but a map's row waits for its title,
-- and a place's picture gives a player its file alone.
drop policy "assets: read by visibility" on public.assets;
create policy "assets: read by visibility" on public.assets
  for select to authenticated
  using (
    private.is_gm(campaign_id)
    or (
      private.is_member(campaign_id)
      and (
        (kind not in ('place', 'mapView') and (visibility = 'all' or (visibility = 'users' and (select auth.uid()) = any (visible_to)))
          and (kind <> 'map' or private.title_is_told(campaign_id, id)))
        or (kind = 'mapView' and visibility <> 'gm' and private.group_copy_mine(id))
      )
    )
  );
