-- Names from every pack: private.magic_names_in reads every pack the campaign plays.
-- Logic only: no screen, no table, no stored row changes. It is read when the GM shows a row, never when a player reads.
--   1. Each name goes out with the pack it was found in, so private.magic_name_known asks about that pack's thing.
--   2. A name in more than one pack, in any capitals, goes out once: the given pack's own first, then the pack with the
--      highest priority. A thing whose plain name holds the name never takes that one place from a thing whose does not.
--   3. Speed: the words are made one plain text once, and only a name found in that text is searched for as before. That
--      first look may find too much, never too little: it knows no word ends, and a name with a letter outside a to z
--      skips it, because lower() and a search without case do not pair every such letter alike.
-- Replaces private.magic_names_in, same arguments, from its newest definition. Drops, renames and deletes nothing.
-- builds on: private.magic_names_in from 20261226021608_fix_2027_names_in_shown_rows.sql

-- The magic items of the campaign's packs, and of this pack, whose real name these words say: [{ name, face, pack,
-- campaign }], each name once. A name in the thing's plain name is no secret.
create or replace function private.magic_names_in(campaign uuid, pack uuid, said jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  with packs as materialized (
    select p.id, max(p.priority) as priority
    from (
      select magic_names_in.pack as id, null::integer as priority
      union all
      select cp.pack_id, cp.priority from public.campaign_packs cp where cp.campaign_id = magic_names_in.campaign
    ) p
    where p.id is not null
    group by p.id
  ), plain as materialized (
    -- As private.words_masked reads them: a mark gives its words. Capitals, spaces and apostrophes as one kind each.
    select lower(regexp_replace(replace(string_agg(
      regexp_replace(s.value #>> '{}', '\[\[mark:[biu]+\|([^][|]*)\]\]', '\1', 'g'), chr(10)), '’', ''''), '\s+', ' ', 'g')) as words
    from jsonb_path_query(said, 'strict $.** ? (@.type() == "string")') s(value)
  ), named as materialized (
    select e.pack_id, e.kind, e.pack_entry_id, l.line, l.ord
    from packs p
    join public.library_entries e on e.pack_id = p.id and e.kind in ('location', 'npc', 'table')
    cross join lateral jsonb_path_query(e.data, case e.kind when 'location' then '$.treasure[*] ? (exists (@.magicItem.name))'
      when 'npc' then '$.holds[*] ? (exists (@.magicItem.name))' else '$.rows[*].treasure[*] ? (exists (@.magicItem.name))' end::jsonpath) with ordinality l(line, ord)
    cross join lateral (
      select regexp_replace(replace(regexp_replace(l.line #>> '{magicItem,name}', '^\W+|\W+$', '', 'g'), '’', ''''), '\s+', ' ', 'g') as short
    ) n
    -- What stands between a name's first and last letter is looked for: private.book_words takes away nothing there, but
    -- for a link, so a name with one is read in full below.
    where l.line #>> '{magicItem,name}' like '%[[%' or n.short ~ '[^\x01-\x7f]' or strpos((select w.words from plain w), lower(n.short)) > 0
  )
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'face', x.face, 'pack', x.pack_id, 'campaign', magic_names_in.campaign) order by x.name), '[]'::jsonb)
  from (
    select distinct on (lower(w.name)) w.name, f.face, n.pack_id
    from named n
    join packs p on p.id = n.pack_id
    cross join lateral (select private.book_words(n.line #> '{magicItem,name}') as name) w
    cross join lateral (select private.magic_face(n.line, n.pack_id) as face) f
    where w.name is not null and private.words_masked(said, private.name_pattern(w.name), '') <> said
      and f.face !~* private.name_pattern(w.name)
    order by lower(w.name), (n.pack_id = magic_names_in.pack) desc nulls last, p.priority desc nulls last, n.pack_id::text, n.kind, n.pack_entry_id, n.ord
  ) x;
$$;
