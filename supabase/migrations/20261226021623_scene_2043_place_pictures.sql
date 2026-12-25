-- A picture in a place's text, shown to a group (#2043; docs/design/rulings/scene-folds-and-map-labels-2026-12-23.md,
-- sfm-1; hard rule 5). Data and logic only: no screen, and no row changes.
--   1. A show may be of a third kind of picture, `image`: one a place's text holds (#2046), named by its own id, which is
--      unique in its pack. The entry of a place holds several pictures, so the place's id can't name one.
--   2. private.entry_picture finds it, from the place's entry as the import stored it (`bookPictures`): art alone. A crop
--      (a diagram) is the GM's alone and is refused here, not only on the screen, whatever names it: a place's text, or a
--      creature or a person whose words were written by hand.
-- Everything else stays as it is: public.show_picture, public.hide_picture and public.picture_eye pass the kind on, and the
-- players' read, the copy's file, a player's ✕, a group's start and Undo name no kind.
-- Drops nothing but the check it widens.

-- 1. The kinds ------------------------------------------------------------------------------------------------------------

alter table public.picture_shows drop constraint picture_shows_entry_kind_check;
alter table public.picture_shows add constraint picture_shows_entry_kind_check check (entry_kind in ('statBlock', 'npc', 'image'));

-- 2. The picture ----------------------------------------------------------------------------------------------------------

-- builds on: private.entry_picture from 20261226021551_m3_1664_shown_picture.sql
-- As there, and: `image`, the picture of that id in the text of any place of the pack; its name in the GM's log is its own
-- title, else the place's name. No kind gives a picture that some place's text holds as a crop.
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
    and not exists (select 1 from public.library_entries m where m.pack_id = pack and m.kind = 'map' and private.stock_trim(m.pack_entry_id) = named.id)
    and not exists (select 1 from public.library_entries c where c.pack_id = pack and c.kind = 'location' and c.data -> 'bookPictures' @> jsonb_build_array(jsonb_build_object('id', named.id, 'type', 'crop')));
$$;
revoke execute on function private.entry_picture(uuid, uuid, text, text) from public, anon, authenticated;
