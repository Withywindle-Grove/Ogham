-- After a pack's Update, players are only shown the new version's own pictures (#2082; scene-build SB4; hard rule 5).
-- Data and logic only: no screen, and no row that is there changes.
--   1. The app sends each picture of a pack with what it is in that version (`imageType` in the file's own metadata: a
--      map, a crop or art), and private.entry_picture gives a file only where it is art.
--   2. private.pack_gm_images is for the files that say nothing, sent before this: the images of a pack that are, or
--      were in an earlier version, a map or a diagram in a place's text. For no role of the app: the function alone
--      reads it.
--   3. Two statement triggers on public.library_entries keep it, from the rows as they were. public.import_pack, a
--      homebrew save and an entry's edit stay as they are.
-- Drops, renames and deletes nothing.

-- 1. The images that were the GM's ----------------------------------------------------------------------------------------

create table private.pack_gm_images (
  pack_id uuid not null references public.packs (id) on delete cascade,
  -- The image's id, which is its file's name in the pack's folder of `pack-files`.
  image_id text not null,
  created_at timestamptz not null default now(),
  primary key (pack_id, image_id)
);
alter table private.pack_gm_images enable row level security;
revoke all on private.pack_gm_images from public, anon, authenticated;
grant select, insert, update, delete on private.pack_gm_images to service_role;

-- An entry's images that are the GM's: a map's own, and each crop of a place's text.
create function private.gm_images_of(kind text, pack_entry_id text, data jsonb) returns setof text
language sql immutable set search_path = '' as $$
  select private.stock_trim(pack_entry_id) where kind = 'map'
  union
  select private.stock_trim(p.value ->> 'id')
  from jsonb_array_elements(case when kind = 'location' and jsonb_typeof(data -> 'bookPictures') = 'array' then data -> 'bookPictures' else '[]'::jsonb end) p(value)
  where p.value -> 'type' = '"crop"'::jsonb and jsonb_typeof(p.value -> 'id') = 'string';
$$;
revoke execute on function private.gm_images_of(text, text, jsonb) from public, anon, authenticated;

-- Those the packs hold today.
insert into private.pack_gm_images (pack_id, image_id)
select distinct e.pack_id, g.id from public.library_entries e cross join lateral private.gm_images_of(e.kind, e.pack_entry_id, e.data) g(id) where e.kind in ('map', 'location');

-- And each file that no entry of its pack has as a picture: an entry that is gone no longer says what its file was.
insert into private.pack_gm_images (pack_id, image_id)
with pictures as (
  select e.pack_id, private.stock_trim(e.data ->> 'imageId') as id from public.library_entries e where e.kind in ('statBlock', 'npc') and e.data ? 'imageAlt' and e.data ->> 'imageId' is not null
  union
  select e.pack_id, p.value ->> 'id'
  from public.library_entries e
  cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data -> 'bookPictures') = 'array' then e.data -> 'bookPictures' else '[]'::jsonb end) p(value)
  where e.kind = 'location' and p.value -> 'type' = '"art"'::jsonb
)
select k.id, split_part(f.name, '/', 2)
from storage.objects f
join public.packs k on k.id::text = split_part(f.name, '/', 1)
where f.bucket_id = 'pack-files' and split_part(f.name, '/', 2) <> ''
  and not exists (select 1 from pictures p where p.pack_id = k.id and p.id = split_part(f.name, '/', 2))
on conflict (pack_id, image_id) do nothing;

-- 2. Kept from the rows as they were ----------------------------------------------------------------------------------------

-- One write for a whole Update (a transition table, as private.bump_pack_content_rev). A pack deleted with its entries
-- is gone by then and gets no row.
create function private.keep_pack_gm_images() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.pack_gm_images (pack_id, image_id)
  select distinct w.pack_id, g.id
  from was w cross join lateral private.gm_images_of(w.kind, w.pack_entry_id, w.data) g(id)
  where w.kind in ('map', 'location') and exists (select 1 from public.packs k where k.id = w.pack_id)
  on conflict (pack_id, image_id) do nothing;
  return null;
end;
$$;
revoke execute on function private.keep_pack_gm_images() from public, anon, authenticated;

create trigger keep_pack_gm_images_update after update on public.library_entries
  referencing old table as was for each statement execute function private.keep_pack_gm_images();
create trigger keep_pack_gm_images_delete after delete on public.library_entries
  referencing old table as was for each statement execute function private.keep_pack_gm_images();

-- 3. The picture ----------------------------------------------------------------------------------------------------------------

-- builds on: private.entry_picture from 20261226021623_scene_2043_place_pictures.sql
-- As there, but: the image's file must be a picture for players, as the app says when it sends it (addPackPicture; the
-- files sent before that say nothing: one is taken for a picture unless its image was the GM's). And an entry that the
-- pack has dropped and a campaign still uses (`removed`) makes no image the GM's any more: the file's own word does.
create or replace function private.entry_picture(campaign uuid, pack uuid, the_kind text, the_entry text)
returns table (picture_path text, alt text, entry_name text)
language sql stable security definer set search_path = '' as $$
  select f.name, named.alt, named.entry_name
  from (
    select case when jsonb_typeof(e.data -> 'imageId') = 'string' then private.stock_trim(e.data ->> 'imageId') end as id, private.book_words(e.data -> 'imageAlt') as alt, e.name as entry_name
    from public.library_entries e
    where e.pack_id = pack and e.kind = the_kind and e.pack_entry_id = the_entry and the_kind in ('statBlock', 'npc')
    union all
    (
      select the_entry, private.book_words(p.value -> 'alt'), coalesce(private.book_words(p.value -> 'title'), e.name)
      from public.library_entries e
      cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data -> 'bookPictures') = 'array' then e.data -> 'bookPictures' else '[]'::jsonb end) p(value)
      where e.pack_id = pack and e.kind = 'location' and the_kind = 'image'
        and p.value -> 'id' = to_jsonb(the_entry) and p.value -> 'type' = '"art"'::jsonb and private.book_words(p.value -> 'alt') is not null
      order by e.pack_entry_id
      limit 1
    )
  ) named
  join storage.objects f on f.bucket_id = 'pack-files' and f.name = pack::text || '/' || named.id
  where named.alt is not null
    and named.id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack)
    and coalesce(f.user_metadata ->> 'imageType', case when exists (select 1 from private.pack_gm_images g where g.pack_id = pack and g.image_id = named.id) then 'crop' else 'art' end) = 'art'
    and not exists (select 1 from public.library_entries m where m.pack_id = pack and m.kind = 'map' and not m.removed and private.stock_trim(m.pack_entry_id) = named.id)
    and not exists (select 1 from public.library_entries c where c.pack_id = pack and c.kind = 'location' and not c.removed and c.data -> 'bookPictures' @> jsonb_build_array(jsonb_build_object('id', named.id, 'type', 'crop')));
$$;
revoke execute on function private.entry_picture(uuid, uuid, text, text) from public, anon, authenticated;
