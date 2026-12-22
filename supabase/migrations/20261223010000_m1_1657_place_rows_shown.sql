-- M1 of the Scene build (#1657; docs/specs/scene-build.md, SB3, "Migration M1: what was shown" and "The players'
-- read"). Data and logic only: no screen. The GM shows or hides one row of a place's own book text (`gm.text`, a block
-- with an `id`: 07 §2, "Marks in a place's book text") to one group, and only that group's players read it.
--   * The words are copied by the database from the pack's entry, never sent by the GM's device, and kept: a pack
--     update changes nothing shown; hiding and showing again copies the new words.
--   * A creature's box gives its name and description, a person's its traits too; never a stat line. A table gives the
--     one row the GM tapped, after the table's name. A Danger box is refused.
--   * A show is kept for the place and the group, not for one visit: it stays when the group comes back. A hide keeps
--     the row (`shown` false); an Undo of its first show marks it `undone`. The trap ticket (#1668) reads the difference.
--   * A place one level under a town the group is or was in counts too. A pack's `public` mark opens no row.
--
-- What it adds (all new; add-only):
--   1. private.book_words, private.book_block: a text and a block of a pack's rule text as players may read them.
--   2. private.place_row_words: a row's words, copied from the pack; refuses what players never see.
--   3. public.place_row_shows (the store): the GM alone reads it; only the functions below and Undo write it. Logged
--      for the GM alone (private.log_audience's default: it has no audience function, so no player reads a line of it),
--      undoable, ticked.
--   4. private.carry_place_rows (a trigger on party_group_members): a group made by a split starts with what the group
--      it came from had been shown, and with nothing an earlier group of that number was shown. Not logged, no Undo:
--      derived state, as public.town_piece_resets.
--   5. public.show_place_row (place.showRow, place.hideRow), the GM's.
--   6. public.scene_place_rows, the players' read: the stored words alone, in the book's order; never a row's id, its
--      place in the book, or that other rows exist.
--   7. Rows in logged_commands, undoable_tables and undoable_makings.
-- Replaces, drops, renames and deletes nothing. The old stores (piece_shows, town_piece_shows, knowledge_shares) and
-- every reader of them stay as they are.

-- 1. A pack's words as players may read them ---------------------------------------------------------------------------

-- A text's words, trimmed, its link marks as plain words (no id is ever sent); null when it isn't words.
create function private.book_words(value jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'string'
    then nullif(private.stock_trim(private.plain_link_text(value #>> '{}')), '') end;
$$;
revoke execute on function private.book_words(jsonb) from public, anon, authenticated;

-- One block of rule text, as src/modules/library/ruleText.ts reads it (pf-18), holding only its own words: the marks
-- (`id`, `aloud`, `tap`) and every other key a pack wrote are left out. Null: a block that reader can't use.
create function private.book_block(raw jsonb) returns jsonb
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
  if marker in ('p', 'h', 'source', 'statLine', 'tableRef') then
    return case when private.book_words(body) is not null then jsonb_build_object(marker, private.book_words(body)) end;
  elsif marker = 'lead' then
    if private.book_words(body) is null or private.book_words(raw -> 'text') is null then
      return null;
    end if;
    return jsonb_build_object('lead', private.book_words(body), 'text', private.book_words(raw -> 'text'));
  elsif marker = 'list' then
    if jsonb_typeof(body) <> 'array' then
      return null;
    end if;
    select jsonb_agg(private.book_words(i.value) order by i.at) into inner_blocks
    from jsonb_array_elements(body) with ordinality i(value, at) where private.book_words(i.value) is not null;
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
revoke execute on function private.book_block(jsonb) from public, anon, authenticated;

-- 2. One row's words, copied from the pack ----------------------------------------------------------------------------

-- The row `book_row` of a place's book text, as players may read it, and its place in the text. The row is the first
-- block the reader can use that carries the id, as bookRowsOf (src/modules/expedition/bookRows.ts): never a source line,
-- a stat line or a Danger box (any `tap` that names a fight, so a badly written one is refused too), and never a block
-- inside a box. Refuses in plain words what can't be shown.
--   * A box: without its stat lines, source lines and tables (a table is shown a row at a time, and the GM can't tap a
--     row of one inside a box). A person's (its tap opens one person) keeps its
--     name, words and traits (lead-ins and lists); any other box that holds a stat line is a creature's: its name and
--     words alone.
--   * A table, in the text or by id (the text's own pack first, then the campaign's stack in its order): the tapped row
--     after the table's name, without its die, its roll column or its range, which would say that other rows exist.
create function private.place_row_words(campaign uuid, pack uuid, entry_id text, book_row text, tapped_row integer, out words jsonb, out at integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  raw jsonb;
  block jsonb;
  tap jsonb;
  person boolean;
  creature boolean;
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
    person := (select count(*) from jsonb_object_keys(tap)) = 1 and private.book_words(tap -> 'npc') is not null;
    creature := not person and exists (select 1 from jsonb_array_elements(block -> 'box') b where b.value ? 'statLine');
    select coalesce(jsonb_agg(b.value order by b.ord), '[]'::jsonb) into cells
    from jsonb_array_elements(block -> 'box') with ordinality b(value, ord)
    where b.value ?| case when creature then array['p', 'h'] else array['p', 'h', 'lead', 'list'] end;
    if jsonb_array_length(cells) = 0 and not (block ? 'title') then
      raise exception 'That row has no words players may read.';
    end if;
    -- Only a name left: a heading, since a box with no blocks is no block to the reader.
    block := case when jsonb_array_length(cells) = 0 then jsonb_build_object('h', block -> 'title') else block || jsonb_build_object('box', cells) end;
  end if;
  if raw -> 'aloud' = 'true'::jsonb and block ?| array['p', 'box'] then
    block := block || '{"aloud": true}'::jsonb;
  end if;
  words := jsonb_build_object('blocks', jsonb_build_array(block));
end;
$$;
revoke execute on function private.place_row_words(uuid, uuid, text, text, integer) from public, anon, authenticated;

-- 3. What was shown -----------------------------------------------------------------------------------------------------

create table public.place_row_shows (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  -- The group it was shown to (1 is the party).
  group_number integer not null check (group_number between 1 and 50),
  -- The row's id in the pack's book text (07 §2), kept across the pack's versions.
  row_id text not null check (row_id ~ '^[a-z0-9-]+$'),
  -- A table's row, counted from 0; none for any other row.
  table_row integer check (table_row >= 0),
  -- The words as players read them: rule text in blocks (07, "Rule text set out like the book").
  words jsonb not null check (jsonb_typeof(words -> 'blocks') = 'array'),
  -- The row's place in the book's text when it was shown: the order when the pack no longer has the row.
  book_order integer not null,
  shown boolean not null default true,
  shown_at timestamptz not null default clock_timestamp(),
  undone boolean not null default false,
  -- What an earlier group of this number was shown, and since when: kept, and read by nobody's players
  -- (private.carry_place_rows).
  replaced boolean not null default false,
  replaced_at timestamptz,
  -- Brought along when the group was made from another; its making isn't a command's, so it has no log line.
  carried boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  -- The moment itself, as a log line's time: private.carry_place_rows sets the two side by side.
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now(),
  check (replaced = (replaced_at is not null))
);
create unique index place_row_shows_one on public.place_row_shows (place_id, group_number, row_id, coalesce(table_row, -1)) where not undone and not replaced;
create index place_row_shows_campaign on public.place_row_shows (campaign_id, group_number);

alter table public.place_row_shows enable row level security;
-- No insert or delete policy, so neither for a signed-in person: the words come from the database, and nothing is erased.
-- Undo runs as the GM and needs select and update.
grant select, update on public.place_row_shows to authenticated;
grant select, insert, update, delete on public.place_row_shows to service_role;

create policy "place row shows: the GM reads" on public.place_row_shows
  for select to authenticated using (private.is_gm(campaign_id));
create policy "place row shows: an undo by the GM" on public.place_row_shows
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Security invoker on purpose (as private.level_grid_views_by_functions): a direct write through the API is refused
-- unless it is an Undo putting things back; the functions below run as the database, so their writes pass.
create function private.place_row_show_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if current_user = 'authenticated' and not reverting then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if reverting and old.replaced then
    raise exception 'That group has changed since.';
  end if;
  if (to_jsonb(new) - array['words', 'book_order', 'shown', 'shown_at', 'undone', 'replaced', 'replaced_at', 'updated_at'])
    is distinct from (to_jsonb(old) - array['words', 'book_order', 'shown', 'shown_at', 'undone', 'replaced', 'replaced_at', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.place_row_show_rules() from public, anon, authenticated;

create trigger place_row_show_rules before update on public.place_row_shows for each row
  when (not private.gone_account_cleared('public.place_row_shows', to_jsonb(old), to_jsonb(new))) execute function private.place_row_show_rules();
create trigger refuse_when_retired before insert or update or delete on public.place_row_shows
  for each row execute function private.refuse_when_retired();
-- The GM's lines alone; a group's start (carried in, or the earlier group's put aside) is no one's change.
create trigger log_change_made after insert on public.place_row_shows
  for each row when (not new.carried) execute function private.log_change();
create trigger log_change after update on public.place_row_shows
  for each row when (old.replaced = new.replaced) execute function private.log_change();

-- A row shown, hidden or undone: the group's players read again (a number only, as the town's parts).
create function private.tick_place_row_show() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick_group(new.campaign_id, new.group_number);
  return null;
end;
$$;
revoke execute on function private.tick_place_row_show() from public, anon, authenticated;
create trigger tick_place_row_show after insert or update of shown, words, undone, replaced on public.place_row_shows
  for each row execute function private.tick_place_row_show();

-- The signal to every screen of the campaign, as on every stored table (P1, #723).
create constraint trigger tick_campaign after insert or update or delete on public.place_row_shows
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('place_row_shows');
insert into public.undoable_makings (name) values ('place.showRow');
insert into public.logged_commands (name, level, gm_only) values
  ('place.showRow', 'verbose', true),
  ('place.hideRow', 'verbose', true);

-- 4. A group made from another, a group left ----------------------------------------------------------------------------

-- Whether anyone plays in that group number, as private.follow_into_group asks it.
create function private.group_in_play(campaign uuid, group_no integer) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.party_group_members m
    join public.actors a on a.id = m.actor_id and a.approval = 'approved' and a.status = 'active'
    where m.campaign_id = campaign and m.group_number = group_no
  );
$$;
revoke execute on function private.group_in_play(uuid, integer) from public, anon, authenticated;

-- A group number's record is put aside: whoever has the number next may be others. Kept, with the moment.
create function private.put_place_rows_aside(campaign uuid, group_no integer) returns void
language sql security definer set search_path = '' as $$
  update public.place_row_shows s set replaced = true, replaced_at = clock_timestamp()
  where s.campaign_id = campaign and s.group_number = group_no and not s.undone and not s.replaced;
$$;
revoke execute on function private.put_place_rows_aside(uuid, integer) from public, anon, authenticated;

-- Characters who move into a group number nobody is in start it with their old group's record, whole, hidden rows too
-- (so what was once shown stays on record). On an Undo of a move they are going back instead: the number gets its own
-- record as it stood when they left it (the log line's moment), and nothing shown to others under that number since.
-- A number left with nobody in it has its record put aside at once. A character who joins a group that has someone reads
-- that group's rows, as today. Once a statement, not once a row: a Join up moves several characters in one statement,
-- and each would see the others there already.
create function private.carry_place_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  moved record;
  back_to timestamptz;
begin
  select e.created_at into back_to from public.events e
  where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid;
  for moved in
    -- One old group for each new one: that of a character in play first.
    select distinct on (n.campaign_id, n.group_number) n.campaign_id, n.group_number as into_group, o.group_number as from_group
    from came n
    join gone o on o.id = n.id and o.group_number <> n.group_number
    left join public.actors a on a.id = n.actor_id
    where not exists (
      select 1 from public.party_group_members m
      join public.actors x on x.id = m.actor_id and x.approval = 'approved' and x.status = 'active'
      where m.campaign_id = n.campaign_id and m.group_number = n.group_number
        and not exists (select 1 from came c join gone g on g.id = c.id and g.group_number <> c.group_number where c.id = m.id)
    )
    order by n.campaign_id, n.group_number, coalesce(a.approval = 'approved' and a.status = 'active', false) desc, o.group_number
  loop
    perform private.put_place_rows_aside(moved.campaign_id, moved.into_group);
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, shown, shown_at, carried, created_by)
    select s.campaign_id, s.place_id, moved.into_group, s.row_id, s.table_row, s.words, s.book_order, s.shown, s.shown_at, true, s.created_by
    from public.place_row_shows s
    where s.campaign_id = moved.campaign_id and not s.undone
      and case when back_to is null then s.group_number = moved.from_group and not s.replaced
        else s.group_number = moved.into_group and s.created_at < back_to and s.replaced_at >= back_to end;
  end loop;
  for moved in
    select distinct o.campaign_id, o.group_number as left_group
    from came n join gone o on o.id = n.id and o.group_number <> n.group_number
  loop
    if not private.group_in_play(moved.campaign_id, moved.left_group) then
      perform private.put_place_rows_aside(moved.campaign_id, moved.left_group);
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.carry_place_rows() from public, anon, authenticated;
create trigger carry_place_rows after update on public.party_group_members
  referencing old table as gone new table as came
  for each statement execute function private.carry_place_rows();

-- A character added to a number nobody else plays in, or the last one taken out of it: the same (as town_piece_reset).
-- While the campaign itself is being deleted, its rows going with it, nothing.
create function private.clear_place_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  member public.party_group_members := case when tg_op = 'DELETE' then old else new end;
begin
  if exists (select 1 from public.campaigns c where c.id = member.campaign_id)
    and not exists (
      select 1 from public.party_group_members m
      join public.actors a on a.id = m.actor_id and a.approval = 'approved' and a.status = 'active'
      where m.campaign_id = member.campaign_id and m.group_number = member.group_number and m.id <> member.id
    ) then
    perform private.put_place_rows_aside(member.campaign_id, member.group_number);
  end if;
  return null;
end;
$$;
revoke execute on function private.clear_place_rows() from public, anon, authenticated;
create trigger clear_place_rows after insert or delete on public.party_group_members
  for each row execute function private.clear_place_rows();

-- 5. The GM's eye (place.showRow, place.hideRow) --------------------------------------------------------------------------

-- Shows or hides one row for one group. The GM's alone. A show needs a place the group has been to (any live visit, not
-- only the one it is on), or one level under a town it has been to (private.town_part_of); a hide needs nothing more
-- than the show. A repeat changes nothing and answers the row as it is; hiding what was never shown answers null.
-- Runs as the database: it copies the words, and no signed-in person may write them.
create function public.show_place_row(the_place uuid, party_group integer, book_row text, show_it boolean, tapped_row integer default null)
returns public.place_row_shows
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  made uuid;
  row_now public.place_row_shows;
  copied record;
  visit uuid;
begin
  select * into here from public.places p where p.id = the_place;
  if here.id is null or not private.is_gm(here.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('place_row_shows');
  if made is not null then
    select * into row_now from public.place_row_shows s where s.id = made;
    return row_now;
  end if;
  if coalesce(show_it, false) then
    -- The newest visit, locked until this is done: two taps at once wait for each other.
    select v.id into visit
    from public.group_places v
    join public.expeditions x on x.id = v.expedition_id and not x.undone
    where v.campaign_id = here.campaign_id and v.group_number = party_group and not v.undone and not here.undone
      and (v.place_id = here.id or private.town_part_of(here.id, v.id))
    order by v.created_at desc, v.id desc limit 1
    for update of v;
    if visit is null then
      raise exception 'That group hasn''t been there.';
    end if;
  end if;
  select * into row_now from public.place_row_shows s
  where s.place_id = here.id and s.group_number = party_group and s.row_id = book_row and s.table_row is not distinct from tapped_row
    and not s.undone and not s.replaced
  for update;
  if not coalesce(show_it, false) then
    if row_now.shown then
      update public.place_row_shows s set shown = false where s.id = row_now.id returning * into row_now;
    end if;
    return row_now;
  end if;
  if row_now.shown then
    return row_now;
  end if;
  select w.words, w.at into copied
  from private.place_row_words(here.campaign_id, here.pack_id, here.pack_entry_id, book_row, tapped_row) w;
  if row_now.id is null then
    insert into public.place_row_shows (campaign_id, place_id, group_number, row_id, table_row, words, book_order, created_by)
    values (here.campaign_id, here.id, party_group, book_row, tapped_row, copied.words, copied.at, (select auth.uid()))
    returning * into row_now;
  else
    update public.place_row_shows s set shown = true, shown_at = clock_timestamp(), words = copied.words, book_order = copied.at
    where s.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.show_place_row(uuid, integer, text, boolean, integer) from public, anon;
grant execute on function public.show_place_row(uuid, integer, text, boolean, integer) to authenticated, service_role;

-- 6. What a player reads --------------------------------------------------------------------------------------------------

-- The rows shown to the reader's own groups (or, for the GM, to a player's: private.group_read_as), at each place the
-- group has been to, in the book's order now (a row the pack no longer has keeps the order it was shown in). A place in
-- a town the group did not visit itself waits for the place's own row in the town's list to be shown, as the town's
-- parts do (private.town_parts_for): a row never arrives ahead of its place. Only the words: no row id, no count, no
-- number that would say another row exists.
create function public.scene_place_rows(campaign uuid, as_player uuid default null)
returns table (group_number integer, place_id uuid, place_name text, show_id uuid, words jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  rows_shown as (
    select s.*, p.pack_id, p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name) as said
    from public.place_row_shows s
    join mine on mine.number = s.group_number
    join public.places p on p.id = s.place_id and not p.undone
    where s.campaign_id = campaign and s.shown and not s.undone and not s.replaced
      and exists (
        select 1 from public.group_places v
        join public.expeditions x on x.id = v.expedition_id and not x.undone
        join public.places t on t.id = v.place_id
        where v.campaign_id = campaign and v.group_number = s.group_number and not v.undone
          and (v.place_id = p.id
            or (t.town -> ('place:' || p.pack_entry_id) ->> 'shown' = 'true' and private.town_part_of(p.id, v.id)))
      )
  ),
  book as (
    select o.place_id, private.stock_trim(b.value ->> 'id') as row_id, min(b.ord) as ord
    from (select distinct r.place_id, r.pack_id, r.pack_entry_id from rows_shown r) o
    cross join lateral private.location_now(o.pack_id, o.pack_entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where jsonb_typeof(b.value -> 'id') = 'string'
    group by 1, 2
  )
  select r.group_number, r.place_id, private.plain_link_text(r.said), r.id, r.words
  from rows_shown r
  left join book on book.place_id = r.place_id and book.row_id = r.row_id
  order by r.group_number, r.place_id, coalesce(book.ord, r.book_order), r.table_row, r.shown_at, r.id;
$$;
revoke execute on function public.scene_place_rows(uuid, uuid) from public, anon;
grant execute on function public.scene_place_rows(uuid, uuid) to authenticated, service_role;
