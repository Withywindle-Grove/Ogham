-- What a player's device gets keeps the book's bold, italic and underline marks, and no link (#2367; findings F10 and
-- F16 of 28 Dec 2026; hard rule 5). Data and logic only: no screen.
-- The mark (#2365): `[[mark:<letters>|words]]`, the letters any of b, i and u, each once, in that order.
--   1. private.marked_text(text), new: a text as players may read it, its marks kept. Each link becomes its label, also
--      one inside a mark or round one. A mark with other letters, one that holds a `]` or a `|`, and one that nobody
--      closed become their words; so does a mark inside another mark or inside a link. A text with no such mark reads as private.player_link_text gives it.
--   2. private.book_text(jsonb), new: the same for a value of a pack, trimmed; null when it isn't words.
--      private.book_words stays plain: it reads names and titles, and the mask below looks for those names.
--   3. private.book_block: a paragraph, a list's items and the text after a lead go through (2). A heading, a lead, a
--      title, a source and an id stay plain.
--   4. private.plain_link_marks: each string goes through (1), so a place's rules, a shared section, a place's activity
--      and a table's cells keep the marks. What is under a name, a title, a heading, a lead, an id, a source or a table's
--      column heads stays plain (private.place_row_words finds the roll's column by its head, "d6").
--   5. private.words_masked: a hidden name that a mark cuts, or that stands in a mark with other words, is found too: the
--      words are searched without their marks. On a find the whole text goes out as plain words, the name masked. A name
--      is never looked for in the mark's own letters.
-- The shape of each read is unchanged: the same fields, the same strings. Rows shown before this keep their words.
-- Replaces three functions, same arguments and answers. Writes no row; drops, renames and deletes nothing.
-- builds on: private.book_block(jsonb) from 20261226021542_m1_1657_place_rows_shown.sql
-- builds on: private.plain_link_marks(jsonb) from 20261113200000_players_never_get_link_ids.sql
-- builds on: private.words_masked(jsonb, text, text) from 20261226021549_m2_1665_magic_rows_shown.sql

-- 1. A text with its marks and no link ------------------------------------------------------------------------------------

create function private.marked_text(body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  done text := body;
  -- A kept mark is set aside as chr(3) letters chr(5) words chr(4) while the rest is read.
  aside constant text := '[' || chr(3) || chr(4) || chr(5) || ']';
  piece text;
  words text;
  parts text[];
begin
  if done is null or strpos(done, '[[mark:') = 0 then
    return private.player_link_text(done, '{}');
  end if;
  done := regexp_replace(done, aside, '', 'g');
  -- Most texts end here: each link closed, with a label, and each mark well written. The rest below reads any text.
  done := regexp_replace(done, '\[\[(?!mark:)[A-Za-z]+:[^][|]+\|[ \t\r\n]*([^][|]*[^][| \t\r\n])[ \t\r\n]*\]\]', '\1', 'g');
  if strpos(regexp_replace(done, '\[\[mark:(?:bi?u?|iu?|u)\|[^][|]*[^][|[:space:]][^][|]*\]\]', '', 'g'), '[[') = 0 then
    return done;
  end if;
  -- The innermost first: from a start to its `]]`, with no other start between. Each turn makes the text shorter.
  loop
    piece := substring(done from '\[\[[A-Za-z]+:(?:(?!\[\[|\]\]).)*\]\]');
    exit when piece is null;
    -- As the app's reader (linkMarks.ts): of a mark in a mark the outer's look stays; a mark in a link is the link's words.
    words := regexp_replace(piece, chr(3) || '[biu]*' || chr(5) || '|' || aside, '', 'g');
    parts := regexp_match(words, '^\[\[mark:(b?i?u?)\|([^][|]+)\]\]$');
    if parts[1] <> '' and parts[2] ~ '[^[:space:]]' then
      done := replace(done, piece, chr(3) || parts[1] || chr(5) || parts[2] || chr(4));
    elsif strpos(piece, '[[mark:') = 1 then
      done := replace(done, piece, coalesce(substring(words from '^[^|]*\|(.*)\]\]$'), ''));
    else
      done := replace(done, piece, private.player_link_text(words, '{}'));
    end if;
  end loop;
  -- A mark nobody closed: its start goes, its words stay. What is left of a link goes as in any other text.
  done := regexp_replace(done, '\[\[mark:[A-Za-z]*\|', '', 'g');
  while done ~ '\[\[[A-Za-z]+:' loop
    done := private.player_link_text(done, '{}');
  end loop;
  done := regexp_replace(done, chr(3) || '(b?i?u?)' || chr(5) || '([^' || chr(3) || chr(4) || chr(5) || ']*)' || chr(4), '[[mark:\1|\2]]', 'g');
  return regexp_replace(done, aside, '', 'g');
end;
$$;
revoke execute on function private.marked_text(text) from public, anon, authenticated;

-- 2. A pack's text as players may read it -----------------------------------------------------------------------------------

create function private.book_text(value jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'string'
    then nullif(private.stock_trim(private.marked_text(value #>> '{}')), '') end;
$$;
revoke execute on function private.book_text(jsonb) from public, anon, authenticated;

-- 3. One block of a place's book text ---------------------------------------------------------------------------------------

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
  if marker = 'p' then
    return case when private.book_text(body) is not null then jsonb_build_object(marker, private.book_text(body)) end;
  elsif marker in ('h', 'source', 'statLine', 'tableRef') then
    return case when private.book_words(body) is not null then jsonb_build_object(marker, private.book_words(body)) end;
  elsif marker = 'lead' then
    if private.book_words(body) is null or private.book_text(raw -> 'text') is null then
      return null;
    end if;
    return jsonb_build_object('lead', private.book_words(body), 'text', private.book_text(raw -> 'text'));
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

-- 4. The walk over a rule's JSON --------------------------------------------------------------------------------------------

create or replace function private.plain_link_marks(body jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  walked jsonb;
begin
  if body is null then
    return null;
  end if;
  if jsonb_typeof(body) = 'string' then
    return to_jsonb(private.marked_text(body #>> '{}'));
  elsif jsonb_typeof(body) = 'array' then
    select coalesce(jsonb_agg(private.plain_link_marks(e.value) order by e.at), '[]'::jsonb) into walked
    from jsonb_array_elements(body) with ordinality e(value, at);
    return walked;
  elsif jsonb_typeof(body) = 'object' then
    -- Names, titles, headings, leads and ids are plain words, whatever a pack wrote; so are a table's column heads and die.
    select coalesce(jsonb_object_agg(e.key, case
      when e.key = any (array['id', 'name', 'title', 'h', 'heading', 'lead', 'group', 'source', 'columns', 'die', 'tableRef', 'statBlockId'])
        then private.player_link_marks(e.value, '{}')
      else private.plain_link_marks(e.value) end), '{}'::jsonb) into walked
    from jsonb_each(body) e;
    return walked;
  end if;
  return body;
end;
$$;

-- 5. The mask over a hidden name ----------------------------------------------------------------------------------------------

-- Every string of `value` with the pattern's finds replaced. One that holds a mark is searched twice: with each mark's two
-- ends as a word's end ("[[mark:i|Red Tree]]s"), then as plain words, where a mark no longer cuts a name in two
-- ("the [[mark:b|Red]] Tree"). With no find it keeps its marks; with one it is plain words.
create or replace function private.words_masked(value jsonb, pattern text, face text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  said text;
  ends text;
  once text;
  plain text;
  twice text;
begin
  if jsonb_typeof(value) = 'string' then
    said := value #>> '{}';
    if strpos(said, '[[mark:') = 0 then
      return to_jsonb(regexp_replace(said, pattern, replace(face, '\', '\\'), 'gi'));
    end if;
    ends := regexp_replace(said, '\[\[mark:[biu]+\|([^][|]*)\]\]', chr(3) || '\1' || chr(3), 'g');
    once := regexp_replace(ends, pattern, replace(face, '\', '\\'), 'gi');
    plain := replace(once, chr(3), '');
    twice := regexp_replace(plain, pattern, replace(face, '\', '\\'), 'gi');
    return case when once = ends and twice = plain then value else to_jsonb(twice) end;
  end if;
  return case jsonb_typeof(value)
    when 'array' then (select coalesce(jsonb_agg(private.words_masked(v.value, pattern, face) order by v.ord), '[]'::jsonb) from jsonb_array_elements(value) with ordinality v(value, ord))
    when 'object' then (select coalesce(jsonb_object_agg(v.key, private.words_masked(v.value, pattern, face)), '{}'::jsonb) from jsonb_each(value) v)
    else value end;
end;
$$;
