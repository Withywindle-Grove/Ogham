-- The eye of a place's map goes by the level the place is on, whatever map the pack names (final review of the Scene, N1;
-- scene-build SB5; sfm-3, reading 5; hard rule 5).
-- builds on: private.labelled_map_stays_gm from 20261226021636_scene_2044_labelled_map_stays_gm.sql
-- As there, with two changes:
--   1. The level is asked also where the pack names a map for the place or for a place over it. The copy may be the level's
--      map file's all the same: nothing kept with it says which picture it is. Two copies are not judged by the level:
--      that of a map the pack names for a place inside the level (a room's own), and that of the level's blank picture on a
--      level with no map file, which has no other picture to be mistaken for.
--   2. The places over a place, for its map and its level, are read from the whole entry (private.place_chain_whole), so a
--      `parentId` that the pack keeps for the GM counts.
-- The app says the same (src/modules/expedition/levelTile.ts). Replaces one function; the trigger, the grants and every row
-- stay. Drops, renames and deletes nothing.

create or replace function private.labelled_map_stays_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here record;
  named text;
  named_depth integer;
  level jsonb;
  level_depth integer;
begin
  for here in
    -- Under the id the place has in the pack now: an update may have renamed it (`replaces`).
    select distinct p.pack_id, coalesce(
      (select e.pack_entry_id from public.library_entries e where e.pack_id = p.pack_id and e.kind = 'location' and e.pack_entry_id = p.pack_entry_id and not e.removed),
      (select e.pack_entry_id from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
       where e.pack_id = p.pack_id and e.kind = 'location' and not e.removed and p.pack_entry_id = any (private.replaces_of(e.data || coalesce(s.data, '{}'::jsonb)))
       order by e.pack_entry_id limit 1),
      p.pack_entry_id) as pack_entry_id
    from public.places p
    where p.map_asset_id = new.id and p.campaign_id = new.campaign_id and not p.undone and p.pack_id is not null and p.pack_entry_id is not null
  loop
    -- The pack's map for the place, as private.pack_place_map picks it, and how far up the place that it names is.
    named := null;
    named_depth := null;
    select m.pack_entry_id, c.depth into named, named_depth
    from private.place_chain_whole(here.pack_id, here.pack_entry_id) c
    join public.library_entries m on m.pack_id = here.pack_id and m.kind = 'map'
      and jsonb_typeof(m.data -> 'locationIds') = 'array'
      and (m.data -> 'locationIds') ? (c.entry).pack_entry_id
    order by c.depth, m.pack_entry_id
    limit 1;
    -- 1. A labelled picture. A path as the app reads it (samePath): "./Maps\Hall.PNG" is "maps/hall.png".
    if named is not null and exists (
      with files as (
        select private.stock_trim(m.pack_entry_id) as id,
          lower(regexp_replace(replace(private.stock_trim(m.data ->> 'file'), '\', '/'), '^(\./)+', '')) as file
        from public.library_entries m where m.pack_id = here.pack_id and m.kind = 'map'
      ),
      labelled as (
        select private.stock_trim(w.whole #>> '{vtt,gmPicture,image}') as id
        from public.library_entries e
        left join public.library_entry_secrets s on s.id = e.id
        cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
        where e.pack_id = here.pack_id and e.kind = 'location' and not e.removed
      )
      select 1 from labelled l
      where l.id = private.stock_trim(named)
        or (select f.file from files f where f.id = l.id limit 1) = (select f.file from files f where f.id = private.stock_trim(named) limit 1)
    ) then
      raise exception 'This map has the names of its rooms on it, so it stays the GM''s.';
    end if;
    -- 2. The level: the nearest place up with a `vtt` block.
    level := null;
    level_depth := null;
    select w.whole -> 'vtt', c.depth into level, level_depth
    from private.place_chain_whole(here.pack_id, here.pack_entry_id) c
    left join public.library_entry_secrets s on s.id = (c.entry).id
    cross join lateral (select (c.entry).data || coalesce(s.data, '{}'::jsonb) as whole) w
    where jsonb_typeof(w.whole -> 'vtt') = 'object'
    order by c.depth
    limit 1;
    -- The map of a place inside the level is that place's own.
    continue when named_depth < level_depth;
    -- With no map file, the level's blank picture is the only picture its copy can be.
    continue when named is not null and private.stock_trim(coalesce(level ->> 'file', '')) = '' and level -> 'draw' is distinct from 'true'::jsonb
      and private.stock_trim(level #>> '{playersPicture,image}') = private.stock_trim(named);
    if coalesce(jsonb_typeof(level -> 'gmPicture'), 'null') <> 'null' or jsonb_typeof(level -> 'playersPicture') = 'object' or level -> 'draw' = 'true'::jsonb then
      raise exception 'Players don''t get this level''s map file: the pack keeps it for the GM.';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.labelled_map_stays_gm() from public, anon, authenticated;
