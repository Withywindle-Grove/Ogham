-- The doors of a campaign's levels in fewer requests (#2105; SB21; hard rule 5).
--
-- When the GM opens a campaign, the GM's device sends the doors of every dungeon whose doors are owed (#1961): one request a
-- level, after four or more to learn which are owed. Two functions, both for the GM alone, make that one and one:
--   1. public.door_levels, new, read only: each level of a campaign with a map file whose place is a pack's, and whether its
--      doors are kept as worked out from the pack as it is now. A player is given no row.
--   2. public.send_doors_of_levels, new: public.send_door_ties for several levels. A level that is refused does not stop the
--      others: its id is given back, and nothing of why. So is that of a level that another request holds, or that is not
--      reached in four seconds: the device sends those again. A person who is not the GM of each level is refused, as there.
-- public.send_door_ties and public.door_shape stay as they are: the GM's map sends with them, and so does an app opened
-- before this. Replaces no function; changes no table and no data.

-- In the order of the grids' ids, so that a device goes through them in the same order each time. The pack's shape is
-- worked out once a pack: it reads all of the pack's ways and places.
create function public.door_levels(campaign uuid) returns table (grid_id uuid, pack_id uuid, pack_entry_id text, sent boolean)
language sql stable security definer set search_path = '' as $$
  with levels as materialized (
    select g.id, p.pack_id, p.pack_entry_id
    from public.level_grids g join public.places p on p.id = g.place_id
    where (select private.is_gm(door_levels.campaign)) and g.campaign_id = door_levels.campaign and not g.replaced and not g.undone
      and not p.undone and p.pack_id is not null and p.pack_entry_id is not null
  ), shapes as materialized (
    select packs.pack_id, private.pack_shape(packs.pack_id) as shape from (select distinct l.pack_id from levels l) packs
  )
  select l.id, l.pack_id, l.pack_entry_id, coalesce(t.pack_id = l.pack_id and t.shape = s.shape, false)
  from levels l join shapes s on s.pack_id = l.pack_id left join public.level_door_ties t on t.grid_id = l.id
  order by l.id;
$$;
revoke execute on function public.door_levels(uuid) from public, anon;
grant execute on function public.door_levels(uuid) to authenticated, service_role;

-- `levels`: at most 50, each { grid, ties, ways, shape } as public.send_door_ties takes them. Gives back the grids that were
-- refused.
--   * It never waits for a level that another request holds (`nowait`): it holds the levels it has done until its end, and a
--     "Hide again" of a way holds several too, so the two could wait for each other.
--   * It stops after four seconds and gives back the levels it did not reach. A person's request is ended at eight, and then
--     none of its levels would be kept. A level begun before the four can still run past the eight: after a request that ended
--     so, the device sends one level a request (src/app/CampaignDoors.tsx).
-- What each group has in sight is not sent here: what was kept of it stays.
create function public.send_doors_of_levels(levels jsonb) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  level jsonb;
  grid_now uuid;
  refused uuid[] := '{}';
begin
  if jsonb_typeof(send_doors_of_levels.levels) is distinct from 'array' then
    raise exception 'Those doors aren''t on this map.';
  end if;
  if jsonb_array_length(send_doors_of_levels.levels) > 50 or exists (
    select 1 from jsonb_array_elements(send_doors_of_levels.levels) l
    where coalesce(l ->> 'grid', '') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  ) then
    raise exception 'Those doors aren''t on this map.';
  end if;
  if (select auth.uid()) is null or exists (
    select 1 from jsonb_array_elements(send_doors_of_levels.levels) l
    where not exists (select 1 from public.level_grids g where g.id = (l ->> 'grid')::uuid and private.is_gm(g.campaign_id))
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  for level in select l from jsonb_array_elements(send_doors_of_levels.levels) l order by (l ->> 'grid')::uuid loop
    grid_now := (level ->> 'grid')::uuid;
    if clock_timestamp() > statement_timestamp() + interval '4 seconds' then
      refused := refused || grid_now;
      continue;
    end if;
    begin
      perform 1 from public.level_grids g where g.id = grid_now for update nowait;
      perform public.send_door_ties(grid => grid_now, ties => level -> 'ties', ways => level -> 'ways', shape => level ->> 'shape');
    exception when others then
      refused := refused || grid_now;
    end;
  end loop;
  return refused;
end;
$$;
revoke execute on function public.send_doors_of_levels(jsonb) from public, anon;
grant execute on function public.send_doors_of_levels(jsonb) to authenticated, service_role;
