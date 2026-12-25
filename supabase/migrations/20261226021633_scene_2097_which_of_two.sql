-- Which of two magic things on one item (#2097; hard rule 5). Data and logic only: no screen.
-- A send names what it gave by a key: a place's treasure by its place in the list, what a person holds by its item, and
-- from #2097 on a second line of an item by its place in her list ("held:<person>:holds-2"). The book can change after
-- the send, so a line is tied to the magic item its key names only when it surely is that one:
--   1. A line is tied when its name is the row's own words and no other line of the list has them (a thing made from an
--      item is given under them since #2075; there the other line must be of that item too).
--      Under any other name (the item's own, or its look), and where two lines have the same words, its key alone tells,
--      and only while the book is as it was at the send: the pack was not saved since (packs.updated_at, stamped on every
--      save of the pack or of its entries). A line called by another line's words is not this one, whatever the key says.
--      Of what a person holds, a line with an `itemId` names an item of her own pack, so the thing must be of that pack;
--      a place's and a table's item is found in any pack.
--      The key of what a person holds, or of a table's row that an encounter gives (#2090), finds the first pack that has
--      it, so it tells only while no pack of the campaign was saved, attached, detached or moved since. A choice of an
--      option is no such change, nor is the campaign's own homebrew for a person: it has none.
--      Else none is tied, for it would be a guess; while the send can still be taken back, the GM can give the thing
--      again under the pack as it is now.
--   2. The words of a row are cut to 200 letters and then trimmed, as the app and public.give_find keep a line's name: a
--      long line in words alone, cut just after a space, was tied to nothing (found in the review of #2073).
-- What is tied already stays tied. Replaces private.tie_sent_magic, same argument and answer, copied whole from its newest
-- definition. Drops, renames and deletes nothing.
-- builds on: private.tie_sent_magic from 20261226021604_fix_1960_magic_item_names.sql

-- Ties the lines one send of the GM's made (find.give) to the magic items on record. `sent` is the send's GM-only line,
-- which names the hoard's rows. A row's line is known by the thing itself, as public.give_find logged it: the library
-- item it names (`itemId`, or `itemRef` with its pack dropped), else its words. Several of the same thing in one send go
-- by their order, and only when the send made exactly as many lines of it as it names rows: otherwise which is which
-- would be a guess, and a guess could give players another item's name, so none is tied (the GM can name the line). Nor is
-- a line of an item in a pack changed since, unless its name is its row's own words (1 above). A row with no line of its
-- thing (coin, a pack reordered since) ties nothing.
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
          private.stock_trim(left(private.book_words(l.list -> m.at -> 'text'), 200)) as words,
          coalesce(private.stock_trim(l.list -> m.at ->> 'itemId'), '') = '' as by_ref
        from keys k
        cross join lateral private.magic_key(sent.campaign_id, sent.target_id, k.key) m
        cross join lateral (select private.magic_list(m.source, m.pack, sent.target_id) as list) l
        where l.list -> m.at is not null
      ) x
      window same as (partition by coalesce(x.item_id, x.words) order by x.ord)
    ), made as (
      select e.target_id as id, e.after ->> 'name' as name, e.after ->> 'source_entry_id' as source_entry_id,
        e.after ->> 'source_pack_id' as source_pack_id, e.seq
      from public.events e
      where e.campaign_id = sent.campaign_id and e.request_id = sent.request_id and e.type = 'find.give'
        and e.target_table = 'inventory_lines' and e.before is null and e.reverts_event_id is null
    )
    select w.*, got.id as line from wanted w
    cross join lateral (
      select d.*, row_number() over (order by d.seq) as nth, count(*) over () as of_it from made d
      where d.source_entry_id = w.item_id or (d.source_entry_id is null and d.name = w.words)
    ) got
    -- Whether its name is the row's own words, and whether another line of the list would give the same name (1 above).
    cross join lateral (
      select w.words <> '' and got.name = w.words as own, exists (
        select 1 from jsonb_array_elements(w.list) with ordinality o(value, ord)
        where o.ord <> w.at + 1 and private.stock_trim(left(private.book_words(o.value -> 'text'), 200)) = got.name
          and (got.source_entry_id is null
            or w.item_id = coalesce(nullif(private.stock_trim(o.value ->> 'itemId'), ''), private.stock_trim(regexp_replace(o.value ->> 'itemRef', '^[^:]*:', ''))))) as twin
    ) called
    where got.nth = w.nth and got.of_it = w.of_it
      and private.book_words(w.list -> w.at #> '{magicItem,name}') is not null
      and (got.source_entry_id is null or w.source not like 'npc:%' or w.by_ref or got.source_pack_id = w.pack::text)
      and (called.own or not called.twin)
      and ((called.own and not called.twin) or (
        sent.created_at > (select p.updated_at from public.packs p where p.id = w.pack)
        and (w.source = 'place' or not exists (
          select 1 from public.campaign_packs a join public.packs p on p.id = a.pack_id
          where a.campaign_id = sent.campaign_id and (p.campaign_id is null or w.source like 'table:%') and p.updated_at >= sent.created_at))
        -- An Update that ran while the GM gave is stamped with its start, before the send: its line in the log is after it.
        and not exists (
          select 1 from public.events c where c.campaign_id = sent.campaign_id and c.target_table = 'campaign_packs' and c.seq > sent.seq
            and case when w.source = 'place'
              then c.type = 'library.update' and c.target_id in (select a.id from public.campaign_packs a where a.campaign_id = sent.campaign_id and a.pack_id = w.pack)
              else c.type not in ('rules.setOptions', 'rules.homebrew', 'homebrew.save') end)))
    order by w.ord
  loop
    perform private.tie_magic_line(m.id, pair.line)
    from private.magic_item_for(sent.campaign_id, pair.source, pair.pack, sent.target_id, pair.list, pair.at) m(id)
    where m.id is not null;
  end loop;
end;
$$;
