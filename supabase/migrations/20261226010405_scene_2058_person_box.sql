-- What a person's box gives players (#2058; Francis, 23 Dec 2026, "Yes": when the GM shows a person's box, players get
-- only the name and the description the pack wrote for them; hard rule 5). Before, a shown box of a person gave its title,
-- its words and its traits. The GM's own box is unchanged. Data and logic only.
--   1. A person may have a name for players in the pack (`playerView.name`), for one whose printed name is itself a
--      secret. private.players_alias reads it; private.person_for_players gives a person in the words players may read.
--      The GM reads the plain name as before. A stat block may have one too, for a creature that is one secret being.
--   2. private.place_row_words: a box whose tap names a person gives those words, and none of its own. A creature's box
--      gives its words as before, its title the name for players where the pack wrote one. Every other row is as before.
--   3. The same function marks a box whose title is an entry's name with `named`: a person's, an item's (its tap opens
--      one) and a creature's (it holds a stat line), so the players' card can set the name as the picture draws it
--      (97-P2, #1688). It says no kind. Never on a rule's box, a read-aloud box or a stat line that names no creature. It
--      depends on the box alone: a row that a trap (a hazard's `row`) points at gets the same words as any other, or the
--      look would tell a player which row is the trap.
--   4. The other ways such a name reaches players give the name for players too: a sent hook's giver
--      (private.keep_send_giver), a mentor shown to players (a trigger on public.mentors), an encounter's other side (a
--      trigger on public.encounter_answers) and the party XP of foes (a trigger on public.party_xp_lines).
-- Replaces private.place_row_words and private.keep_send_giver, same arguments and answer, each from its newest
-- definition. Drops, renames and deletes nothing, and changes no stored row: a row shown, a giver, a mentor, an
-- answer or a line of party XP stored before keeps its words.
-- builds on: private.place_row_words from 20261223010000_m1_1657_place_rows_shown.sql
-- builds on: private.keep_send_giver from 20261225110000_hook_1951_giver_guard.sql

-- 1. A person, or a creature, as players read them --------------------------------------------------------------------------

-- The name the pack wrote for players of a person or a stat block (`playerView.name`). Null: it wrote none (blank is
-- none). Empty: it wrote one that players can't be given (hidden by `gmOnly`, not words, or over 200 characters), or wrote
-- none and keeps the plain name for the GM; a reader must not fall back on the plain name then.
create function private.players_alias(entry public.library_entries) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when said.words is null or said.words = 'null'::jsonb or (jsonb_typeof(said.words) = 'string' and private.stock_trim(said.words #>> '{}') = '') then case when said.nameless then '' end
    when said.hidden or length(private.book_words(said.words)) > 200 then ''
    else coalesce(private.book_words(said.words), '') end
  from (
    select coalesce(x.data #> '{playerView,name}', (entry).data #> '{playerView,name}') as words, x.data #> '{playerView,name}' is not null as hidden, coalesce(x.data ? 'name', false) as nameless
    from (select 1) one left join public.library_entry_secrets x on x.id = (entry).id
  ) said;
$$;
revoke execute on function private.players_alias(public.library_entries) from public, anon, authenticated;

-- The pack's person ('npc') or creature ('statBlock') with this id: its own, else the one that replaced it, as
-- private.location_now. No row: none.
create function private.pack_being(pack uuid, the_kind text, being text) returns setof public.library_entries
language sql stable security definer set search_path = '' as $$
  with asked as (
    select nullif(private.stock_trim(being), '') as id
  ), claimed as (
    select e.id from asked a, public.library_entries e
    where e.pack_id = pack and e.kind = the_kind and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? a.id
      and not exists (select 1 from public.library_entries o where o.pack_id = pack and o.kind = the_kind and o.pack_entry_id = a.id)
  )
  select e.* from asked a, public.library_entries e
  where e.pack_id = pack and e.kind = the_kind
    and (e.pack_entry_id = a.id or (e.id in (select c.id from claimed c) and (select count(*) from claimed) = 1));
$$;
revoke execute on function private.pack_being(uuid, text, text) from public, anon, authenticated;

-- A person's name as players read it: the name for players, else the plain name. Null: the pack keeps the person, the
-- name, or the name for players it wrote, for the GM.
create function private.person_shown_name(person public.library_entries) returns text
language sql stable security definer set search_path = '' as $$
  select case
    -- As private.keep_send_giver: any mark but a list or `false` keeps the whole person for the GM.
    when (person).data ? 'gmOnly' and jsonb_typeof((person).data -> 'gmOnly') <> 'array' and (person).data -> 'gmOnly' <> 'false'::jsonb then null
    when said.alias is not null then nullif(said.alias, '')
    when exists (select 1 from public.library_entry_secrets x where x.id = (person).id and x.data ? 'name') then null
    else private.book_words(to_jsonb((person).name)) end
  from (select private.players_alias(person) as alias) said;
$$;
revoke execute on function private.person_shown_name(public.library_entries) from public, anon, authenticated;

-- A person as a shown row holds them: the name, and `playerView.description` under it; with no description, the name as a
-- heading. Null: the pack has no such person, or players can't be given a name for them.
create function private.person_for_players(pack uuid, person_id jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when said.looks is null then jsonb_build_object('h', said.name)
    else jsonb_build_object('title', said.name, 'box', jsonb_build_array(jsonb_build_object('p', said.looks))) end
  from (
    select private.person_shown_name(p) as name, private.book_words(p.data #> '{playerView,description}') as looks
    from private.pack_being(pack, 'npc', case when jsonb_typeof(person_id) = 'string' then person_id #>> '{}' end) p
  ) said where said.name is not null;
$$;
revoke execute on function private.person_for_players(uuid, jsonb) from public, anon, authenticated;

-- 2. A shown row's words ---------------------------------------------------------------------------------------------------

-- As in M1, but for a person's box (any tap that names one, whatever else a badly written tap holds): never the box's
-- title, which may say more than the name, nor its words, and never as read-aloud text.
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
      table_name := private.book_words(the_table -> 'title');
      heads := the_table -> 'columns';
      cells := case when tapped_row >= 0 then the_table -> 'rows' -> tapped_row end;
      -- The roll's column: named by the table's die, or headed by one (or by "Roll").
      if the_table ? 'die' or private.stock_trim(heads ->> 0) ~* '^(roll|\d*d\d+%?)$' then
        heads := heads - 0;
        cells := cells - 0;
      end if;
    else
      -- By id, as written (private.book_block turned its marks into words).
      select e.data, private.book_words(to_jsonb(e.name)) into the_table, table_name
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

-- 3. A sent hook's giver --------------------------------------------------------------------------------------------------

-- As in #1951, but a person with a name for players gives the hook under that one.
create or replace function private.keep_send_giver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hook jsonb;
  person public.library_entries;
  hidden jsonb;
  unknown_person boolean;
  alias text;
  named text;
  part text := '';
begin
  select e.data into hook from public.library_entries e
  where e.pack_id = new.pack_id and e.kind = 'adventureHook' and e.pack_entry_id = new.hook_key;
  if jsonb_typeof(hook -> 'giver' -> 'name') is distinct from 'string' then
    return null;
  end if;
  select p.* into person from public.library_entries p
  where p.pack_id = new.pack_id and p.kind = 'npc' and p.pack_entry_id = hook ->> 'giverNpcId';
  unknown_person := person.id is null and hook ->> 'giverNpcId' is not null;
  select x.data into hidden from public.library_entry_secrets x where x.id = person.id;
  -- The whole person is the GM's. A JSON null is a mark too; no `gmOnly` at all is none.
  if person.data ? 'gmOnly' and jsonb_typeof(person.data -> 'gmOnly') <> 'array' and person.data -> 'gmOnly' <> 'false'::jsonb then
    return null;
  end if;
  alias := private.players_alias(person);
  named := coalesce(alias, private.stock_trim(private.plain_link_text(hook -> 'giver' ->> 'name')));
  if length(named) not between 1 and 200 or (alias is null and coalesce(hidden ? 'name', false)) then
    return null;
  end if;
  if jsonb_typeof(hook -> 'giver' -> 'role') = 'string' and not coalesce(hidden ? 'role', false) and not unknown_person then
    part := private.stock_trim(private.plain_link_text(hook -> 'giver' ->> 'role'));
  end if;
  insert into public.hook_send_givers (send_id, campaign_id, name, role)
  values (new.id, new.campaign_id, named, case when length(part) <= 200 then part else '' end);
  return null;
end;
$$;
revoke execute on function private.keep_send_giver() from public, anon, authenticated;

-- 4. A mentor, and an encounter's other side ------------------------------------------------------------------------------

-- The GM's device sends a mentor's name. For a pack's person with a name for players the row holds that one, whatever was
-- sent; a training and a level-up copy it from the row. A person whose name players can't be given is refused, as their
-- box is; the GM may still mark them, which players are not sent. An Undo puts back the name the row had.
create function private.mentor_players_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  person public.library_entries;
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return new;
  end if;
  select p.* into person from private.pack_being(new.pack_id, 'npc', new.entry_id) p;
  if person.id is null then
    return new;
  end if;
  if private.person_shown_name(person) is null then
    if new.shown then
      raise exception 'The pack keeps this person''s name from players.';
    end if;
    return new;
  end if;
  new.name := coalesce(private.players_alias(person), new.name);
  return new;
end;
$$;
revoke execute on function private.mentor_players_name() from public, anon, authenticated;
create trigger mentor_players_name before insert or update of name on public.mentors
  for each row execute function private.mentor_players_name();

-- An encounter with one person or one creature is answered under its name, and players read three of the answers
-- (docs/03). A card made at a place says who is met: the place's own pack is asked first, then the others: the one with
-- that id before one that replaced it, then in the packs' order. Where the card names nobody (a check's: the table's row does, on the GM's device), or more than one (the device
-- leaves out whom it doesn't find), the name sent is looked up: whoever in the campaign's packs goes by it, with a name for
-- players or a name kept from them (where another pack has a plain being of that name, the kept one still counts). One whose name players can't be given is "The others", as two kinds are: the answer is
-- still kept.
create function private.encounter_players_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  card public.waiting_encounters;
  met_kind text;
  met_id text;
  being public.library_entries;
begin
  select * into card from public.waiting_encounters w where w.id = new.encounter_id;
  select min(k.kind), min(k.id) into met_kind, met_id
  from (
    select distinct case when b.creature <> '' then 'statBlock' else 'npc' end as kind, coalesce(nullif(b.creature, ''), b.person) as id
    from jsonb_array_elements(card.pieces) m(value)
    cross join lateral (select private.stock_trim(m.value ->> 'statBlockId') as creature, private.stock_trim(m.value ->> 'npcId') as person) b
    where b.creature <> '' or b.person <> ''
  ) k
  having count(*) = 1;
  if met_id is not null then
    select e.* into being
    from public.campaign_packs cp
    left join public.places p on p.id = card.place_id
    cross join lateral private.pack_being(cp.pack_id, met_kind, met_id) e
    where cp.campaign_id = card.campaign_id
    order by (e.pack_id = p.pack_id) desc nulls last, (e.pack_entry_id = met_id) desc, cp.priority desc, e.pack_id::text
    limit 1;
  end if;
  if being.id is null then
    select e.* into being
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind in ('npc', 'statBlock')
    left join public.library_entry_secrets x on x.id = e.id
    where cp.campaign_id = card.campaign_id
      -- A name or a short name kept by `gmOnly` counts too: the GM's device reads it, and sends it.
      and lower(private.stock_trim(new.other_name)) in (lower(private.stock_trim(e.name)), lower(private.stock_trim(e.data ->> 'shortName')),
        lower(private.stock_trim(x.data ->> 'name')), lower(private.stock_trim(x.data ->> 'shortName')))
      and (private.players_alias(e) is not null or (e.kind = 'npc' and private.person_shown_name(e) is null))
    order by cp.priority desc, e.pack_id::text, e.id
    limit 1;
  end if;
  if being.id is not null then
    new.other_name := case
      when private.players_alias(being) = '' or (being.kind = 'npc' and private.person_shown_name(being) is null) then 'The others'
      else coalesce(private.players_alias(being), new.other_name) end;
  end if;
  return new;
end;
$$;
revoke execute on function private.encounter_players_name() from public, anon, authenticated;
create trigger encounter_players_name before insert on public.encounter_answers
  for each row execute function private.encounter_players_name();

-- 5. The party XP of foes -------------------------------------------------------------------------------------------------

-- The GM's device words a line of foes' XP by their names, "Bog lurker ×2, Weir hound" (lu-35; foesXpWhat in
-- src/modules/characters/foesXp.ts), and every member reads it, in the row and in the log. A creature with a name for
-- players stands there under that one, or as "The others" where players can't be given it. The device cuts a long line
-- with "…": a printed name cut short goes out of the line.
create function private.foes_players_names() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  foe record;
  cut integer;
begin
  for foe in
    select distinct n.printed, coalesce(nullif(private.players_alias(e), ''), 'The others') as alias, length(n.printed) as long
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'statBlock'
    left join public.library_entry_secrets x on x.id = e.id
    cross join lateral (select private.stock_trim(v.name) as printed from (values (e.name), (x.data ->> 'name')) v(name)) n
    where cp.campaign_id = new.campaign_id and (e.data ? 'playerView' or x.data ?| array['playerView', 'name'])
      and n.printed <> '' and private.players_alias(e) is not null
    order by long desc, n.printed, alias
  loop
    new.what := regexp_replace(new.what, '(^|, )' || regexp_replace(foe.printed, '([^[:alnum:][:space:]])', '\\\1', 'g') || '\s*(?=$|, | ×|,…$)',
      '\1' || replace(foe.alias, '\', '\\'), 'g');
    if new.what like '%…' then
      select max(k.k) into cut from generate_series(1, foe.long) k(k)
      where right(new.what, k.k + 1) = left(foe.printed, k.k) || '…'
        and (length(new.what) = k.k + 1 or right(left(new.what, length(new.what) - k.k - 1), 2) = ', ');
      if cut is not null then
        new.what := left(new.what, length(new.what) - cut - 1) || '…';
      end if;
    end if;
  end loop;
  if length(new.what) > 200 then
    new.what := left(new.what, 199) || '…';
  end if;
  return new;
end;
$$;
revoke execute on function private.foes_players_names() from public, anon, authenticated;
create trigger players_names_of_foes before insert on public.party_xp_lines
  for each row when (new.source = 'foes') execute function private.foes_players_names();
