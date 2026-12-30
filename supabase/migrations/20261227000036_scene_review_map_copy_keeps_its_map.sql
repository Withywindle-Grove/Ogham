-- A campaign's copy of a map keeps which map of the pack it is, and the eye of a dungeon level's map goes by that (final
-- review of the Scene, a follow-up of N1; scene-build SB5; sfm-3, reading 5; hard rule 5).
-- builds on: private.labelled_map_stays_gm from 20261227000030_scene_review_level_copy_stays_gm.sql
--   1. public.assets gets `map_entry_id`: the row of the pack's map (public.library_entries.id) that the copy is a picture
--      of. The app writes it with the copy (place.addMap). It is empty for a level's map file, for a map with no pack, and
--      for every copy made before this. No foreign key: a map that leaves its pack leaves the id behind, which then names
--      nothing, and that is the safe side. A member who is shown the map can read the id; it says nothing of the pack.
--   2. private.labelled_map_stays_gm, as there, with three changes:
--      a. a copy that is itself a labelled picture is refused, whatever map the pack names for its place now;
--      b. a room's own map keeps the eye only where the copy is that map;
--      c. so does the level's blank picture, now also beside a map file.
--      On a level that gives players another picture or none, a copy that keeps no map stays the GM's.
-- The app says the same (src/modules/expedition/levelTile.ts). Adds one empty column and replaces one function; the
-- trigger, the grants and every value stay. Drops, renames and deletes nothing.

alter table public.assets add column map_entry_id uuid;
comment on column public.assets.map_entry_id is
  'A campaign''s copy of a pack''s map: the map''s row in library_entries. Empty: a level''s map file, a map with no pack, or an older copy.';

create or replace function private.labelled_map_stays_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here record;
  named text;
  named_depth integer;
  level jsonb;
  level_depth integer;
  copy_of text;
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
    -- The map of this pack that the copy keeps as its own; null: none.
    copy_of := (select private.stock_trim(m.pack_entry_id) from public.library_entries m where m.id = new.map_entry_id and m.pack_id = here.pack_id and m.kind = 'map');
    -- 1. A labelled picture: the pack's map for the place, or the copy's own. A path as the app reads it
    --    (samePath): "./Maps\Hall.PNG" is "maps/hall.png".
    if exists (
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
      cross join (values (private.stock_trim(named)), (copy_of)) own (id)
      -- No map is no labelled one (stock_trim gives '' for null).
      where own.id <> '' and (l.id = own.id
        or (select f.file from files f where f.id = l.id limit 1) = (select f.file from files f where f.id = own.id limit 1))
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
    -- Two copies are not judged by the level, once the copy says that it is the pack's map: the own map of a place inside
    -- the level, and the level's blank picture.
    continue when copy_of = private.stock_trim(named) and (
      named_depth < level_depth
      or (level -> 'draw' is distinct from 'true'::jsonb and private.stock_trim(level #>> '{playersPicture,image}') = copy_of));
    if coalesce(jsonb_typeof(level -> 'gmPicture'), 'null') <> 'null' or jsonb_typeof(level -> 'playersPicture') = 'object' or level -> 'draw' = 'true'::jsonb then
      raise exception 'Players don''t get this level''s map file: the pack keeps it for the GM.';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.labelled_map_stays_gm() from public, anon, authenticated;
