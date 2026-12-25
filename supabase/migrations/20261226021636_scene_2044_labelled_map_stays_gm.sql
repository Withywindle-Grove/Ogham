-- A map with the names of its rooms on it stays the GM's (#2044; scene-build SB5; sfm-3, reading 5; hard rule 5).
-- Logic only. The eye of a place's map (place.shareMap) sets the campaign's copy to `all`. This refuses that for a copy
-- that is a level's picture for the GM (`vtt.gmPicture`), as the app does (src/modules/expedition/levelTile.ts):
--   1. the pack's map for the place is an image that a level of the pack names as its `gmPicture`, or has its file;
--   2. or the pack names no map for the place, so the copy is the level's map file's or an old one, and the level it is on
--      gives its players another picture or none (a `gmPicture`, a `playersPicture`, or `"draw": true`).
-- A copy that players see already stays as it is; the GM can hide it, and then it stays hidden (an Undo is refused too).
-- Adds one function and one trigger. Replaces, drops, renames and deletes nothing; changes no row.

create function private.labelled_map_stays_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here record;
  named text;
  level jsonb;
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
    named := private.pack_place_map(here.pack_id, here.pack_entry_id);
    if named is not null then
      -- 1. A path as the app reads it (samePath): "./Maps\Hall.PNG" is "maps/hall.png".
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
        where l.id = private.stock_trim(named)
          or (select f.file from files f where f.id = l.id limit 1) = (select f.file from files f where f.id = private.stock_trim(named) limit 1)
      ) then
        raise exception 'This map has the names of its rooms on it, so it stays the GM''s.';
      end if;
    else
      -- 2. The level: the nearest place up with a `vtt` block.
      select w.whole -> 'vtt' into level
      from private.place_chain(here.pack_id, here.pack_entry_id) c
      left join public.library_entry_secrets s on s.id = (c.entry).id
      cross join lateral (select (c.entry).data || coalesce(s.data, '{}'::jsonb) as whole) w
      where jsonb_typeof(w.whole -> 'vtt') = 'object'
      order by c.depth
      limit 1;
      if coalesce(jsonb_typeof(level -> 'gmPicture'), 'null') <> 'null' or jsonb_typeof(level -> 'playersPicture') = 'object' or level -> 'draw' = 'true'::jsonb then
        raise exception 'Players don''t get this level''s map file: the pack keeps it for the GM.';
      end if;
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.labelled_map_stays_gm() from public, anon, authenticated;

create trigger labelled_map_stays_gm before update of visibility on public.assets
  for each row when (new.kind = 'map' and new.visibility <> 'gm' and new.visibility is distinct from old.visibility)
  execute function private.labelled_map_stays_gm();
