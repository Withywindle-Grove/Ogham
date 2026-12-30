-- #1977 (spec print-sheets, PRS3; prs-7): a player's device may load the empty pages of the setting's printed sheet from
-- the pack. Asked: "may a player's device load the empty sheet pages from your private pack? This is an exception to your
-- rule that players never read a pack's pictures." Francis, 2026-12-23: "Yes to all 1-6".
--
-- What it changes, plainly. A member of a campaign that uses a pack reads a file of that pack in `pack-files` when both
-- are true:
--   * the file is `<pack id>/sheet!<image id>`, a name the app gives to a printed sheet's page only (`library.addPicture`
--     builds it, and no pack id can hold a `!`), so a map or a person's picture can never have it;
--   * a character layout of that same pack names the image now, in `printed.pages`. A page that an Update took out of the
--     sheet closes again, and so does one whose layout is only kept as removed (#316).
-- Every other file of the pack stays closed to players (Francis, 2026-11-22). The name is compared whole and exactly:
-- never `ilike`, never after a trim. The owner's and the GM's reads, and who may write, are unchanged.
-- One function is replaced. No table, no row and no policy changes.
--
-- builds on: private.can_read_pack_file from 20261122160000_b14_pack_files.sql

-- Before anything opens: no file may already have such a name. The app never wrote one before this loop, so a file there
-- was put there by hand, and nobody has said that players may see it.
do $$
declare
  found text;
begin
  select string_agg(distinct split_part(o.name, '/', 1), ', ') into found
  from storage.objects o
  where o.bucket_id = 'pack-files' and split_part(o.name, '/', 2) like 'sheet!%';
  if found is not null then
    raise exception 'pack-files already holds a file whose name starts with "sheet!", in the pack(s) %. Look at each before players may read it.', found;
  end if;
end;
$$;

create or replace function private.can_read_pack_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.can_write_pack_file(path) or exists (
    select 1 from public.campaign_packs cp
    where cp.pack_id::text = split_part(path, '/', 1) and private.is_gm(cp.campaign_id)
  ) or (path like '%/sheet!%' and exists (
    select 1
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'fieldTemplate' and not e.removed
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(e.data #> '{printed,pages}') = 'array' then e.data #> '{printed,pages}' else '[]'::jsonb end
    ) as page
    where cp.pack_id::text = split_part(path, '/', 1)
      and jsonb_typeof(page -> 'imageId') = 'string'
      and path = cp.pack_id::text || '/sheet!' || (page ->> 'imageId')
      and private.is_member(cp.campaign_id)
  ));
$$;
