-- A magic item's real name stays covered (#1960; the early review of the Scene build, A3, A4 and B4; hard rule 5; Francis:
-- a magic item reads by its plain name until it is named). Data and logic only: no screen.
--   1. A shown property that says its item's name gave players the real name before the name row was shown. The name is
--      covered now with the thing's plain name, in the property's lead and its words, as private.place_words_read does
--      for a place's book text, until the name row or the whole item is shown.
--   2. The words of a property are a copy, and a pack update can rename the item after it. So public.magic_items keeps
--      each name its shown words were copied under: a new column, `names`, the GM's alone as the rest of that table, and
--      a new trigger that fills it. A row from before gets the one name it has.
--   3. After a pack update renamed a place, a person there was not found by the place's new id, and the real name of what
--      they hold stood in the book text. The place is known now by every id its entry has or had.
--   4. A treasure or held line that names its item by `itemRef` alone was not tied to its item, so what the GM showed
--      never reached its holder. It is tied now, by the item's bare id, as private.magic_key finds it.
-- Replaces public.magic_rows_shown, private.keep_names_in_place_row and private.tie_sent_magic, same arguments and
-- answers, each copied whole from its newest definition. Drops, renames and deletes nothing.
-- builds on: public.magic_rows_shown from 20261223120000_m2_1665_magic_rows_shown.sql
-- builds on: private.keep_names_in_place_row from 20261223120000_m2_1665_magic_rows_shown.sql
-- builds on: private.tie_sent_magic from 20261223120000_m2_1665_magic_rows_shown.sql

-- 1. The names an item's shown words were copied under ------------------------------------------------------------------

alter table public.magic_items add column names text[] not null default '{}';
-- Not logged and no tick (nothing a device reads changes); a retired campaign's too.
alter table public.magic_items disable trigger user;
update public.magic_items m set names = array[m.name];
set constraints all immediate;
alter table public.magic_items enable trigger user;

-- As a row's words are copied from the pack: the item's name on record, and its name in the pack now (a row shown by its
-- line leaves the record as it was). Names are only added. An Undo puts back words copied before, so it adds none.
create function private.keep_magic_names() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  item public.magic_items;
  list jsonb;
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return null;
  end if;
  select * into item from public.magic_items m where m.id = new.magic_item_id;
  list := private.magic_list(item.source, item.pack_id, item.place_id);
  update public.magic_items m set names = m.names || array(
    select distinct n.word from unnest(array[m.name, private.book_words(list -> private.magic_spot(item, list) #> '{magicItem,name}')]) n(word)
    where n.word is not null and n.word <> all (m.names))
  where m.id = item.id;
  return null;
end;
$$;
revoke execute on function private.keep_magic_names() from public, anon, authenticated;
create trigger keep_magic_names after insert or update of lead, words on public.magic_row_shows
  for each row execute function private.keep_magic_names();

-- 2. What a player reads of an item ---------------------------------------------------------------------------------------

-- For each line the caller may read (the lines' own rule, as public.item_truths asks it) that has a row shown: the real
-- name once its row is shown, else null, and the properties shown, in the pack's order when they were shown, the item's
-- real name covered in them while it is not shown. No row id, no number, nothing that would say another row exists. A
-- line with nothing shown isn't in it.
create or replace function public.magic_rows_shown(campaign uuid) returns table (line_id uuid, name text, properties jsonb)
language sql stable security definer set search_path = '' as $$
  with items as (
    -- `secret`: the names to cover; none once the name row or the whole item is shown.
    select m.id, m.line_ids,
      case when not private.magic_in_full(m)
        and not exists (select 1 from public.magic_row_shows n where n.magic_item_id = m.id and n.row_id = '' and n.shown and not n.undone)
        then m.names || m.name end as secret
    from public.magic_items m
    where m.campaign_id = campaign
      and exists (select 1 from public.magic_row_shows n where n.magic_item_id = m.id and n.shown and not n.undone)
  ),
  rows_shown as (
    select s.id, s.campaign_id, s.row_id, s.words, s.book_order, s.shown_at, i.line_ids,
      case when cover.pattern is null then plain.said else private.words_masked(plain.said, cover.pattern, s.face) end as said
    from items i
    join public.magic_row_shows s on s.magic_item_id = i.id and s.campaign_id = campaign and s.shown and not s.undone
    cross join lateral (select jsonb_build_object('lead', s.lead, 'text', s.words) as said) plain
    -- All the names in one pass, the longest first: one may hold another. A name in the thing's plain name is no secret.
    cross join lateral (
      select string_agg(private.name_pattern(n.word), '|' order by length(n.word) desc) as pattern
      from unnest(i.secret) n(word) where s.face !~* private.name_pattern(n.word)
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

-- 3. A magic item's name in a place's book text -----------------------------------------------------------------------------

-- As M1 copies a row's words, which magic items' real names are in them: the place's own treasure, and what its people
-- hold. Its people are those whose place is this one by any id its entry has or had (private.location_now, `replaces`):
-- a pack update may rename a place, and the campaign's place keeps the id it was made with. Kept beside the words
-- (`words.magic`, read by the GM alone) with the names as they were then, so a pack update can't uncover one. A name that
-- is part of the thing's face name is no secret.
create or replace function private.keep_names_in_place_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  found_names jsonb := '[]'::jsonb;
  each_item record;
begin
  if new.words ? 'magic' then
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
  if found_names <> '[]'::jsonb then
    new.words := new.words || jsonb_build_object('magic', found_names);
  end if;
  return new;
end;
$$;

-- 4. Which line is which item ---------------------------------------------------------------------------------------------

-- Ties the lines one send of the GM's made (find.give) to the magic items on record. `sent` is the send's GM-only line,
-- which names the hoard's rows. A row's line is known by the thing itself, as public.give_find logged it: the library
-- item it names (`itemId`, or `itemRef` with its pack dropped), else its words. Several of the same thing in one send go
-- by their order, and only when the send made exactly as many lines of it as it names rows: otherwise which is which
-- would be a guess, and a guess could give players another item's name, so none is tied (the GM can name the line). A row
-- with no line of its thing (coin, a pack reordered since) ties nothing.
create or replace function private.tie_sent_magic(sent public.events) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pair record;
begin
  for pair in
    with keys as (
      select k.key, min(k.ord) as ord
      from jsonb_array_elements_text(coalesce(sent.after -> 'rows', case when sent.reason like '{%' then sent.reason::jsonb -> 'find' -> 'rows' end, '[]'::jsonb))
        with ordinality k(key, ord)
      where k.key !~ ':coin$' group by k.key
    ), wanted as (
      select x.*, row_number() over same as nth, count(*) over (partition by coalesce(x.item_id, x.words)) as of_it from (
        select k.ord, m.source, m.pack, m.at, l.list,
          coalesce(nullif(private.stock_trim(l.list -> m.at ->> 'itemId'), ''), nullif(private.stock_trim(regexp_replace(l.list -> m.at ->> 'itemRef', '^[^:]*:', '')), '')) as item_id,
          left(private.book_words(l.list -> m.at -> 'text'), 200) as words
        from keys k
        cross join lateral private.magic_key(sent.campaign_id, sent.target_id, k.key) m
        cross join lateral (select private.magic_list(m.source, m.pack, sent.target_id) as list) l
        where l.list -> m.at is not null
      ) x
      window same as (partition by coalesce(x.item_id, x.words) order by x.ord)
    ), made as (
      select e.target_id as id, e.after ->> 'name' as name, e.after ->> 'source_entry_id' as source_entry_id, e.seq
      from public.events e
      where e.campaign_id = sent.campaign_id and e.request_id = sent.request_id and e.type = 'find.give'
        and e.target_table = 'inventory_lines' and e.before is null and e.reverts_event_id is null
    )
    select w.*, got.id as line from wanted w
    cross join lateral (
      select d.id, row_number() over (order by d.seq) as nth, count(*) over () as of_it from made d
      where d.source_entry_id = w.item_id or (d.source_entry_id is null and d.name = w.words)
    ) got
    where got.nth = w.nth and got.of_it = w.of_it
      and private.book_words(w.list -> w.at #> '{magicItem,name}') is not null
    order by w.ord
  loop
    perform private.tie_magic_line(m.id, pair.line)
    from private.magic_item_for(sent.campaign_id, pair.source, pair.pack, sent.target_id, pair.list, pair.at) m(id)
    where m.id is not null;
  end loop;
end;
$$;
