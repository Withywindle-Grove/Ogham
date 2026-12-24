-- #2092: the title players read over a shown table row.
--
-- When the GM shows a row of a table in a place's book text, players get the title the pack wrote for them:
-- `playerView.title` on a table in the text, `playerView.name` on a table of a pack (docs/07 §2). Where the pack wrote
-- none, or a blank one, they read the printed title, as before. One that can't be used gives no title.
--
-- One function changes, private.place_row_words, in the two places that name the table. A row already shown keeps its
-- words until the GM hides it and shows it again. No table, column or stored row changes.
--
-- builds on: private.place_row_words from 20261226010405_scene_2058_person_box.sql

create or replace function private.place_row_words(campaign uuid, pack uuid, entry_id text, book_row text, tapped_row integer, out words jsonb, out at integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  raw jsonb;
  block jsonb;
  tap jsonb;
  creature boolean;
  beings integer;
  alias text;
  named boolean;
  the_table jsonb;
  table_name text;
  players_title jsonb;
  players_view jsonb;
  heads jsonb;
  cells jsonb;
begin
  if book_row ~ '^[a-z0-9-]+$' then
    select b.value, b.ord into raw, at
    from private.location_now(pack, entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where jsonb_typeof(b.value -> 'id') = 'string' and private.stock_trim(b.value ->> 'id') = book_row
      and private.book_block(b.value) is not null
    order by b.ord limit 1;
  end if;
  block := private.book_block(raw);
  if block is null or block ? 'source' or block ? 'statLine' then
    raise exception 'That row isn''t in the book''s text any more.';
  end if;
  tap := case when jsonb_typeof(raw -> 'tap') = 'object' then raw -> 'tap' else '{}'::jsonb end;
  if tap ? 'fight' then
    raise exception 'Players never see a Danger box.';
  end if;

  if block ? 'table' or block ? 'tableRef' then
    if tapped_row is null then
      raise exception 'Pick a row of the table first.';
    end if;
    if block ? 'table' then
      the_table := block -> 'table';
      -- The title the pack wrote for players, from the raw block (private.book_block keeps only what it knows). None, or
      -- a blank one: the printed title. One that isn't words, or is over 200 characters: no title, never the printed one.
      players_title := raw #> '{table,playerView,title}';
      table_name := case
        when players_title is null or players_title = 'null'::jsonb or (jsonb_typeof(players_title) = 'string' and private.stock_trim(players_title #>> '{}') = '') then private.book_words(the_table -> 'title')
        when length(private.book_words(players_title)) <= 200 then private.book_words(players_title)
        else '' end;
      heads := the_table -> 'columns';
      cells := case when tapped_row >= 0 then the_table -> 'rows' -> tapped_row end;
      -- The roll's column: named by the table's die, or headed by one (or by "Roll").
      if the_table ? 'die' or private.stock_trim(heads ->> 0) ~* '^(roll|\d*d\d+%?)$' then
        heads := heads - 0;
        cells := cells - 0;
      end if;
    else
      -- By id, as written (private.book_block turned its marks into words). Its name for players, as a person's
      -- (private.players_alias): null when the pack wrote none, '' when players can't be given one. The
      -- importer names a table with no name by its id, which players never read.
      select e.data, coalesce(private.players_alias(e), private.book_words(to_jsonb(nullif(e.name, e.pack_entry_id)))) into the_table, table_name
      from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
      where e.kind = 'table' and (e.pack_entry_id = private.stock_trim(raw ->> 'tableRef')
        or (jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? private.stock_trim(raw ->> 'tableRef')))
      order by (e.pack_id = pack) desc, (e.pack_entry_id = private.stock_trim(raw ->> 'tableRef')) desc, cp.priority desc, e.pack_id::text
      limit 1;
      cells := case when tapped_row >= 0 and jsonb_typeof(the_table -> 'rows') = 'array' then the_table -> 'rows' -> tapped_row end;
      heads := '[]'::jsonb;
      -- What the row says, as the app's table reader takes it (tables.ts): a cell a column, or its one result.
      if jsonb_typeof(coalesce(cells -> 'results', cells -> 'cells', cells -> 'values')) = 'array' then
        heads := case when jsonb_typeof(the_table -> 'columns') = 'array' then the_table -> 'columns' else heads end;
        cells := coalesce(cells -> 'results', cells -> 'cells', cells -> 'values');
      else
        cells := coalesce(cells -> 'result', cells -> 'value');
        cells := case when jsonb_typeof(cells) = 'number' or private.book_words(cells) is not null then jsonb_build_array(cells) end;
      end if;
    end if;
    -- A `playerView` that isn't an object, or that holds only the key of the other kind of table, is one that can't be
    -- used: no title, never the printed one.
    players_view := case when block ? 'table' then raw #> '{table,playerView}' else the_table -> 'playerView' end;
    if jsonb_typeof(players_view) <> 'null' and (jsonb_typeof(players_view) <> 'object'
      or (players_view ?| array['title', 'name'] and not players_view ? case when block ? 'table' then 'title' else 'name' end)) then
      table_name := '';
    end if;
    -- Only words and numbers, whatever the pack wrote.
    select jsonb_agg(case when jsonb_typeof(c.value) in ('string', 'number') then c.value else '""'::jsonb end order by c.ord) into cells
    from jsonb_array_elements(case when jsonb_typeof(cells) = 'array' then cells else '[]'::jsonb end) with ordinality c(value, ord);
    if cells is null then
      raise exception 'That row isn''t in the table any more.';
    end if;
    select coalesce(jsonb_agg(case when jsonb_typeof(c.value) in ('string', 'number') then c.value else '""'::jsonb end order by c.ord), '[]'::jsonb) into heads
    from jsonb_array_elements(heads) with ordinality c(value, ord);
    block := jsonb_build_object('table', private.plain_link_marks(
      jsonb_build_object('title', coalesce(table_name, ''), 'columns', heads, 'rows', jsonb_build_array(cells))));
  elsif tapped_row is not null then
    raise exception 'That row isn''t a table.';
  elsif block ? 'box' then
    if tap ? 'npc' then
      block := private.person_for_players(pack, tap -> 'npc');
      if block is null then
        raise exception 'The pack doesn''t have this person, or keeps their name from players.';
      end if;
      words := jsonb_build_object('blocks', jsonb_build_array(block || '{"named": true}'::jsonb));
      return;
    end if;
    creature := exists (select 1 from jsonb_array_elements(block -> 'box') b where b.value ? 'statLine');
    -- A box that names a creature (a stat line's `statBlockId`, whatever the line says; the place's own pack's, else an
    -- attached pack's: the one with that id before one that replaced it, then in the packs' order) with a name for
    -- players: that one is the title. With two creatures, or one whose name for players can't be given, no title: it may
    -- hold the printed name.
    if block ? 'title' then
      select count(distinct k.id), max(k.alias) into beings, alias
      from jsonb_array_elements(raw -> 'box') b(value)
      cross join lateral (
        select e.id, private.players_alias(e) as alias
        from (select pack as id, null::integer as priority union all select cp.pack_id, cp.priority from public.campaign_packs cp where cp.campaign_id = campaign) p
        cross join lateral private.pack_being(p.id, 'statBlock', b.value ->> 'statBlockId') e
        order by (p.id = pack) desc, (e.pack_entry_id = private.stock_trim(b.value ->> 'statBlockId')) desc, p.priority desc, p.id::text
        limit 1
      ) k
      where jsonb_typeof(b.value) = 'object';
      if beings = 1 and alias <> '' then
        block := block || jsonb_build_object('title', alias);
      elsif alias is not null then
        block := block - 'title';
      end if;
    end if;
    named := block ? 'title' and raw -> 'aloud' is distinct from 'true'::jsonb
      and ((tap = '{}'::jsonb and exists (
        select 1 from jsonb_array_elements(raw -> 'box') b(value)
        where jsonb_typeof(b.value) = 'object' and b.value ? 'statLine' and jsonb_typeof(b.value -> 'statBlockId') = 'string' and private.stock_trim(b.value ->> 'statBlockId') <> ''
      )) or ((select count(*) from jsonb_object_keys(tap)) = 1 and private.book_words(tap -> 'item') is not null));
    select coalesce(jsonb_agg(b.value order by b.ord), '[]'::jsonb) into cells
    from jsonb_array_elements(block -> 'box') with ordinality b(value, ord)
    where b.value ?| case when creature then array['p', 'h'] else array['p', 'h', 'lead', 'list'] end;
    if jsonb_array_length(cells) = 0 and not (block ? 'title') then
      raise exception 'That row has no words players may read.';
    end if;
    -- Only a name left: a heading, since a box with no blocks is no block to the reader.
    block := case when jsonb_array_length(cells) = 0 then jsonb_build_object('h', block -> 'title') else block || jsonb_build_object('box', cells) end
      || case when named then '{"named": true}'::jsonb else '{}'::jsonb end;
  end if;
  if raw -> 'aloud' = 'true'::jsonb and block ?| array['p', 'box'] then
    block := block || '{"aloud": true}'::jsonb;
  end if;
  words := jsonb_build_object('blocks', jsonb_build_array(block));
end;
$$;
revoke execute on function private.place_row_words(uuid, uuid, text, text, integer) from public, anon, authenticated;
