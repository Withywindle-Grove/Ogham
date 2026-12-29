-- Players read a small-arrow row, and a lead with no mark at its end, as the book prints them (#2415; findings F2 and F8 of
-- 28 Dec 2026).
-- When the GM shows a row, private.book_block copies the keys it knows. It now copies two more, each only where the pack
-- wrote exactly true: `sub` on a paragraph or a lead (the book's small arrow), and `asPrinted` on a lead (the app adds no
-- full stop). Any other value is left out, so no words of a pack can travel in them (hard rule 5). Which rows players read
-- is unchanged. Rows shown before this keep their look until the GM hides them and shows them again.
-- Replaces one function, same argument and answer. Writes no row; drops, renames and deletes nothing.
-- builds on: private.book_block(jsonb) from 20270102000320_text_2367_marks_for_players.sql

create or replace function private.book_block(raw jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  markers text[];
  marker text;
  inner_blocks jsonb;
  body jsonb;
begin
  if jsonb_typeof(raw) is distinct from 'object' then
    return null;
  end if;
  select array_agg(k) into markers from jsonb_object_keys(raw) k
  where k = any (array['p', 'h', 'lead', 'list', 'table', 'tableRef', 'box', 'source', 'statLine']);
  if coalesce(cardinality(markers), 0) <> 1 then
    return null;
  end if;
  marker := markers[1];
  body := raw -> marker;
  if marker in ('p', 'h') then
    return case when private.book_text(body) is not null then jsonb_build_object(marker, private.book_text(body))
      || case when marker = 'p' and raw -> 'sub' = 'true'::jsonb then '{"sub": true}'::jsonb else '{}'::jsonb end end;
  elsif marker in ('source', 'statLine', 'tableRef') then
    return case when private.book_words(body) is not null then jsonb_build_object(marker, private.book_words(body)) end;
  elsif marker = 'lead' then
    if private.book_words(body) is null or private.book_text(raw -> 'text') is null then
      return null;
    end if;
    return jsonb_build_object('lead', private.book_words(body), 'text', private.book_text(raw -> 'text'))
      || case when raw -> 'sub' = 'true'::jsonb then '{"sub": true}'::jsonb else '{}'::jsonb end
      || case when raw -> 'asPrinted' = 'true'::jsonb then '{"asPrinted": true}'::jsonb else '{}'::jsonb end;
  elsif marker = 'list' then
    if jsonb_typeof(body) <> 'array' then
      return null;
    end if;
    select jsonb_agg(private.book_text(i.value) order by i.at) into inner_blocks
    from jsonb_array_elements(body) with ordinality i(value, at) where private.book_text(i.value) is not null;
    if inner_blocks is null then
      return null;
    end if;
    return jsonb_build_object('list', inner_blocks) || case when raw -> 'numbered' = 'true'::jsonb then '{"numbered": true}'::jsonb else '{}'::jsonb end;
  elsif marker = 'table' then
    if jsonb_typeof(body) <> 'object' or jsonb_typeof(body -> 'title') is distinct from 'string'
      or jsonb_typeof(body -> 'columns') is distinct from 'array' or jsonb_typeof(body -> 'rows') is distinct from 'array' then
      return null;
    end if;
    if exists (select 1 from jsonb_array_elements(body -> 'columns') c where jsonb_typeof(c.value) not in ('string', 'number'))
      or exists (select 1 from jsonb_array_elements(body -> 'rows') r where jsonb_typeof(r.value) <> 'array'
        or exists (select 1 from jsonb_array_elements(case when jsonb_typeof(r.value) = 'array' then r.value else '[]'::jsonb end) c where jsonb_typeof(c.value) not in ('string', 'number'))) then
      return null;
    end if;
    return jsonb_build_object('table', private.plain_link_marks(
      jsonb_build_object('title', body -> 'title', 'columns', body -> 'columns', 'rows', body -> 'rows')
      || case when private.book_words(body -> 'die') is not null then jsonb_build_object('die', body -> 'die') else '{}'::jsonb end));
  end if;
  -- A box: blocks, never another box.
  if jsonb_typeof(body) <> 'array' then
    return null;
  end if;
  select jsonb_agg(private.book_block(b.value) order by b.at) into inner_blocks
  from jsonb_array_elements(body) with ordinality b(value, at)
  where jsonb_typeof(b.value) = 'object' and not (b.value ? 'box') and private.book_block(b.value) is not null;
  if inner_blocks is null then
    return null;
  end if;
  return jsonb_build_object('box', inner_blocks)
    || case when private.book_words(raw -> 'title') is not null then jsonb_build_object('title', private.book_words(raw -> 'title')) else '{}'::jsonb end;
end;
$$;
