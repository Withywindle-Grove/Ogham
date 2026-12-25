-- A magic item's name is covered in every shown row, by one rule (#2027), and a line with `itemRef` alone has its plain
-- name (#2028; hard rule 5; Francis: a magic item reads by its plain name until it is named). Data and logic only: no
-- screen.
--   1. The rule, for a property of a magic item and for a row of a place's book text alike: as the GM shows it, its words
--      are searched for the real name of every magic item of the same pack (a place's treasure, what a person holds, a
--      table's treasure). Until the GM shows a name, players read the thing's plain name in its place. Before, a property
--      covered its own item's name only, and a book row only the names of what is in its own place.
--   2. The names found are kept beside the words, as they were then: `words.magic` for a book row (as it already was for
--      the things of its place), and a new column, `magic_row_shows.others`, for a property. The GM's alone, both.
--   3. The names a row says are covered one after another, the longest first: one name may hold another.
--   4. private.magic_face reads `itemRef` too: the item's name in the pack the reference names, when that pack is played
--      beside this one. An item that keeps its own name for the GM gives the look the pack gives it, never that name.
-- Replaces public.magic_rows_shown, private.keep_names_in_place_row, private.place_words_read,
-- private.magic_row_show_rules and private.magic_face, same arguments and answers, each from its newest definition.
-- Drops, renames and deletes nothing.
-- builds on: public.magic_rows_shown from 20261226021604_fix_1960_magic_item_names.sql
-- builds on: private.keep_names_in_place_row from 20261226021604_fix_1960_magic_item_names.sql
-- builds on: private.place_words_read from 20261226021549_m2_1665_magic_rows_shown.sql
-- builds on: private.magic_row_show_rules from 20261226021549_m2_1665_magic_rows_shown.sql
-- builds on: private.magic_face from 20261226021549_m2_1665_magic_rows_shown.sql

-- 1. The plain name of a thing ------------------------------------------------------------------------------------------

-- The line's own words, else the name of the plain item it names: `itemId` in its own pack, or `itemRef`
-- ("<pack's meta.id>:<item id>", or a bare id of its own pack) in a pack some campaign plays beside this one. An item
-- that starts unidentified in a campaign that plays its pack (private.is_masked) goes by its `appearsAs`: its name is the
-- GM's.
create or replace function private.magic_face(line jsonb, pack uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(private.book_words(line -> 'text'), (
    select case when private.is_masked(w.whole, private.unidentified_where_used(e.pack_id)) then private.book_words(w.whole -> 'appearsAs')
      else private.book_words(to_jsonb(e.name)) end
    from (
      select private.stock_trim(line ->> 'itemId') as own_id,
        private.stock_trim(regexp_replace(line ->> 'itemRef', '^[^:]*:', '')) as ref_id,
        case when line ->> 'itemRef' like '%:%' then private.stock_trim(split_part(line ->> 'itemRef', ':', 1)) end as ref_pack
    ) n
    cross join lateral (
      select magic_face.pack as id where n.own_id <> '' or n.ref_pack is null
      union all
      select p.id from public.packs p
      where n.own_id = '' and private.stock_trim(p.extra_meta ->> 'id') = n.ref_pack and (p.id = magic_face.pack or exists (
        select 1 from public.campaign_packs a join public.campaign_packs b on b.campaign_id = a.campaign_id
        where a.pack_id = magic_face.pack and b.pack_id = p.id))
    ) home
    join public.library_entries e on e.pack_id = home.id and e.kind = 'item' and e.pack_entry_id = coalesce(nullif(n.own_id, ''), nullif(n.ref_id, ''))
    cross join lateral (select private.entry_whole(e.id) as whole) w
    -- Of two packs with one meta.id, the one that keeps the name for the GM is believed.
    order by (e.pack_id = magic_face.pack) desc, private.is_masked(w.whole, private.unidentified_where_used(e.pack_id)) desc, e.pack_id::text
    limit 1), 'an item');
$$;

-- 2. The names in a shown row's words -------------------------------------------------------------------------------------

-- Whether players know a name: its name row is shown, of any magic item on record that has or had it, or the whole item
-- was shown (private.magic_in_full, asked by the name: an item shown whole may have no record).
create function private.magic_name_known(campaign uuid, pack uuid, its_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.magic_items m join public.magic_row_shows s on s.magic_item_id = m.id
    where m.campaign_id = campaign and m.pack_id = pack and lower(its_name) in (select lower(w.word) from unnest(m.names || m.name) w(word))
      and s.row_id = '' and s.shown and not s.undone
  ) or exists (
    select 1 from public.places p join public.place_pieces pc on pc.place_id = p.id
    where p.campaign_id = campaign and p.pack_id = pack and pc.kind = 'other' and not pc.undone
      and private.stock_trim(pc.lead) = private.stock_trim(left(its_name, 200))
      and exists (select 1 from public.piece_shows s where s.piece_id = pc.id and not s.undone)
  );
$$;
revoke execute on function private.magic_name_known(uuid, uuid, text) from public, anon, authenticated;

-- The magic items of a pack whose real name these words say: [{ name, face, pack, campaign }], each name once. A name in
-- the thing's plain name is no secret. Read when the GM shows a row, never when a player reads one.
create function private.magic_names_in(campaign uuid, pack uuid, said jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'face', x.face, 'pack', magic_names_in.pack, 'campaign', magic_names_in.campaign) order by x.name), '[]'::jsonb)
  from (
    select distinct on (n.name) n.name, f.face
    from public.library_entries e
    cross join lateral jsonb_path_query(e.data, case e.kind when 'location' then '$.treasure[*]' when 'npc' then '$.holds[*]' else '$.rows[*].treasure[*]' end::jsonpath) with ordinality l(line, ord)
    cross join lateral (select private.book_words(l.line #> '{magicItem,name}') as name) n
    cross join lateral (select private.magic_face(l.line, magic_names_in.pack) as face) f
    where e.pack_id = magic_names_in.pack and e.kind in ('location', 'npc', 'table') and n.name is not null
      and private.words_masked(said, private.name_pattern(n.name), '') <> said
      and f.face !~* private.name_pattern(n.name)
    order by n.name, e.kind, e.pack_entry_id, l.ord
  ) x;
$$;
revoke execute on function private.magic_names_in(uuid, uuid, jsonb) from public, anon, authenticated;

-- The words with each of these names ([{ name, face }]) covered by its plain name, the longest first.
create function private.names_covered(said jsonb, hidden jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  one jsonb;
begin
  for one in select n.value from jsonb_array_elements(hidden) n order by length(n.value ->> 'name') desc, n.value ->> 'name' loop
    said := private.words_masked(said, private.name_pattern(one ->> 'name'), one ->> 'face');
  end loop;
  return said;
end;
$$;
revoke execute on function private.names_covered(jsonb, jsonb) from public, anon, authenticated;

-- 3. A property of a magic item ---------------------------------------------------------------------------------------------

alter table public.magic_row_shows add column others jsonb not null default '[]' check (jsonb_typeof(others) = 'array');

-- Its newest definition, with `others` among what a show changes and an Undo puts back.
create or replace function private.magic_row_show_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['lead', 'words', 'face', 'book_order', 'others', 'shown', 'shown_at', 'undone', 'updated_at'])
    is distinct from (to_jsonb(old) - array['lead', 'words', 'face', 'book_order', 'others', 'shown', 'shown_at', 'undone', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- As a property's words are copied from the pack: the magic items they name. The item's own names are kept on its record
-- (private.keep_magic_names) and left to it by the read. The name row says its own name alone. An Undo puts back the
-- names kept with the words it puts back.
create function private.keep_other_names() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is null and new.row_id <> '' then
    new.others := private.magic_names_in(new.campaign_id, (select m.pack_id from public.magic_items m where m.id = new.magic_item_id),
      jsonb_build_object('lead', new.lead, 'text', new.words));
  end if;
  return new;
end;
$$;
revoke execute on function private.keep_other_names() from public, anon, authenticated;
create trigger keep_other_names before insert or update of lead, words on public.magic_row_shows
  for each row execute function private.keep_other_names();

-- For each line the caller may read (the lines' own rule, as public.item_truths asks it) that has a row shown: the real
-- name once its row is shown, else null, and the properties shown, in the pack's order when they were shown, with each
-- magic item's real name covered in them while players don't know it: the item's own by the thing's plain name, and any
-- other's by its own. No row id, no number, nothing that would say another row exists. A line with nothing shown isn't in
-- it.
create or replace function public.magic_rows_shown(campaign uuid) returns table (line_id uuid, name text, properties jsonb)
language sql stable security definer set search_path = '' as $$
  with items as (
    -- `own`: the item's names; `secret` until its name row or the whole item is shown.
    select m.id, m.line_ids, m.names || m.name as own,
      not private.magic_in_full(m)
        and not exists (select 1 from public.magic_row_shows n where n.magic_item_id = m.id and n.row_id = '' and n.shown and not n.undone) as secret
    from public.magic_items m
    where m.campaign_id = campaign
      and exists (select 1 from public.magic_row_shows n where n.magic_item_id = m.id and n.shown and not n.undone)
  ),
  rows_shown as (
    select s.id, s.campaign_id, s.row_id, s.words, s.book_order, s.shown_at, i.line_ids,
      private.names_covered(jsonb_build_object('lead', s.lead, 'text', s.words), cover.hidden) as said
    from items i
    join public.magic_row_shows s on s.magic_item_id = i.id and s.campaign_id = campaign and s.shown and not s.undone
    cross join lateral (
      select coalesce(jsonb_agg(jsonb_build_object('name', n.word, 'face', n.face)), '[]'::jsonb) as hidden
      from (
        -- A name in the thing's plain name is no secret.
        select w.word, s.face from unnest(i.own) w(word) where i.secret and s.face !~* private.name_pattern(w.word)
        union
        select o.value ->> 'name', o.value ->> 'face' from jsonb_array_elements(s.others) o
        where lower(o.value ->> 'name') <> all (select lower(w.word) from unnest(i.own) w(word))
          and not private.magic_name_known((o.value ->> 'campaign')::uuid, (o.value ->> 'pack')::uuid, o.value ->> 'name')
      ) n
    ) cover
  )
  select l.id, max(s.words) filter (where s.row_id = ''),
    coalesce(jsonb_agg(s.said order by s.book_order, s.shown_at, s.id) filter (where s.row_id <> ''), '[]'::jsonb)
  from rows_shown s
  join public.inventory_lines l on l.id = any (s.line_ids) and l.campaign_id = s.campaign_id
  where (
    (private.is_gm(l.campaign_id) and (l.actor_id is null or not private.is_others_draft(l.actor_id)))
    or (
      private.is_member(l.campaign_id)
      and (
        l.location_id is not null
        or exists (
          select 1 from public.actors a
          where a.id = l.actor_id
            and (a.approval = 'approved' or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())))
        )
      )
    )
  )
  group by l.id;
$$;

-- 4. A row of a place's book text -----------------------------------------------------------------------------------------

-- As M1 copies a row's words, which magic items' real names are in them. The things of the place itself, its treasure and
-- what its people hold, go on record with the name (`item`): what is shown of them marks the row. Its people are those
-- whose place is this one by any id its entry has or had (private.location_now, `replaces`): a pack update may rename a
-- place, and the campaign's place keeps the id it was made with. Any other magic item of the pack is kept by its name
-- alone. Kept beside the words (`words.magic`, read by the GM alone) with the names as they were then, so a pack update
-- can't uncover one. A name that is part of the thing's face name is no secret.
create or replace function private.keep_names_in_place_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  found_names jsonb := '[]'::jsonb;
  each_item record;
begin
  -- A row as it is carried to another group (private.carry_place_rows) was searched when it was shown; shown again there,
  -- its words are the pack's own once more.
  if new.words ? 'magic' or (tg_op = 'INSERT' and new.carried) then
    return new;
  end if;
  select * into here from public.places p where p.id = new.place_id;
  for each_item in
    with here_ids as (
      select private.stock_trim(here.pack_entry_id) as id
      union
      select private.stock_trim(i.id) from private.location_now(here.pack_id, here.pack_entry_id) n
      cross join lateral (
        select n.pack_entry_id as id
        union all
        select r.value from jsonb_array_elements_text(case when jsonb_typeof(n.data -> 'replaces') = 'array' then n.data -> 'replaces' else '[]'::jsonb end) r(value)
      ) i
    ), lists as (
      select 'place'::text as source, here.pack_id as pack, private.magic_list('place', here.pack_id, here.id) as list
      union all
      select 'npc:' || e.pack_entry_id, e.pack_id, e.data -> 'holds'
      from public.library_entries e
      where e.pack_id = here.pack_id and e.kind = 'npc' and jsonb_typeof(e.data -> 'holds') = 'array'
        and private.stock_trim(e.data ->> 'locationId') <> '' and private.stock_trim(e.data ->> 'locationId') in (select h.id from here_ids h)
    )
    select l.source, l.pack, l.list, (i.ord - 1)::integer as at,
      private.book_words(i.value #> '{magicItem,name}') as name, private.magic_face(i.value, l.pack) as face
    from lists l cross join lateral jsonb_array_elements(l.list) with ordinality i(value, ord)
    where private.book_words(i.value #> '{magicItem,name}') is not null
  loop
    if private.words_masked(new.words, private.name_pattern(each_item.name), '') = new.words or each_item.face ~* private.name_pattern(each_item.name) then
      continue;
    end if;
    perform private.lock_treasure(new.campaign_id);
    found_names := found_names || jsonb_build_object('name', each_item.name, 'face', each_item.face,
      'item', private.keep_magic_item(new.campaign_id, each_item.source, each_item.pack, here.id, each_item.list, each_item.at));
  end loop;
  found_names := found_names || (
    select coalesce(jsonb_agg(o.value), '[]'::jsonb) from jsonb_array_elements(private.magic_names_in(new.campaign_id, here.pack_id, new.words)) o
    where not exists (select 1 from jsonb_array_elements(found_names) f where lower(f.value ->> 'name') = lower(o.value ->> 'name')));
  if found_names <> '[]'::jsonb then
    new.words := new.words || jsonb_build_object('magic', found_names);
  end if;
  return new;
end;
$$;

-- A row's words as players read them now: without what is kept for the GM (`magic`), and with each name still not known
-- to them in its plain words. `spark`: something of a magic item of this place in it is shown.
create or replace function private.place_words_read(words jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  one jsonb;
  item public.magic_items;
  hidden jsonb := '[]'::jsonb;
  spark boolean := false;
begin
  if not words ? 'magic' then
    return words;
  end if;
  for one in select n.value from jsonb_array_elements(words -> 'magic') n loop
    if not one ? 'item' then
      if not private.magic_name_known((one ->> 'campaign')::uuid, (one ->> 'pack')::uuid, one ->> 'name') then
        hidden := hidden || one;
      end if;
      continue;
    end if;
    select * into item from public.magic_items m where m.id = (one ->> 'item')::uuid;
    if not coalesce(private.magic_in_full(item), false)
      and not exists (select 1 from public.magic_row_shows s where s.magic_item_id = item.id and s.row_id = '' and s.shown and not s.undone) then
      hidden := hidden || one;
    end if;
    spark := spark or exists (select 1 from public.magic_row_shows s where s.magic_item_id = item.id and s.shown and not s.undone);
  end loop;
  return private.names_covered(words - 'magic', hidden) || case when spark then '{"spark": true}'::jsonb else '{}'::jsonb end;
end;
$$;
