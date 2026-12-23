-- M2 of the Scene build (#1665; docs/specs/scene-build.md, SB4, "Magic item"). Data and logic only: no screen. The GM
-- shows or hides a magic item's real name and each of its properties one by one (07, "A magic item as rows"). Once a
-- row is shown, everyone who may read the item reads it, wherever the item is and whoever holds it (Francis,
-- 2026-11-21: "Once it's revealed it's revealed to everyone."). Hidden means hidden (hard rule 5): before that no
-- player reads the name, a property's words, its lead, or that another row exists.
--   * The words are copied by the database from the pack's entry, never sent by the GM's device, and kept, as M1 does:
--     a pack update changes nothing shown; hiding and showing again copies the new words; a row the pack no longer has
--     stays shown.
--   * An item shown in full before (public.show_item_truth) stays in full. Its rows can't be shown or hidden one by one
--     while it is: both are refused in plain words. An item with no `properties` (an older pack) has no rows, and the
--     whole truth's eye works for it as before.
--   * Which item is which is kept apart from the item a player holds (public.magic_items, the GM's alone), never on the
--     line itself: a mark on a line would tell its holder that the thing is magic. The lines handed out from a place are
--     tied by reading the GM's own record of each send (find.give), and a part split off a tied line is tied too.
--
-- What it adds (all new):
--   1. The readers of a pack's magic items: private.magic_rows, private.magic_list, private.magic_key.
--   2. public.magic_items (which item, and the lines that are it) and public.magic_row_shows (the rows shown, with
--      their words). The GM alone reads both; only the functions below and Undo write them.
--   3. private.magic_spot, private.magic_item_for, private.magic_in_full, private.tie_magic_line, private.tie_sent_magic,
--      and two triggers: a send (events), a split (inventory_lines).
--   4. public.show_magic_row (item.showRow, item.hideRow) and public.magic_item_rows (the GM's eyes).
--   5. public.magic_rows_shown: what a player reads of the items they may read.
--   6. A magic item's name in a place's book text (the hand-off of #1657): a trigger on place_row_shows keeps, beside
--      the words M1 copied, which magic item's name is in them; private.place_words_read then gives players the face
--      name in its place until the name is shown.
-- Replaces public.scene_place_rows, same arguments and answer, copied whole from its newest definition: a row's words go
-- through private.place_words_read. No screen reads it yet. Drops, renames and deletes nothing, changes no existing row.
-- builds on: public.scene_place_rows from 20261223010000_m1_1657_place_rows_shown.sql

-- 1. A pack's magic items ---------------------------------------------------------------------------------------------

-- The rows of the magic item a line of a pack carries, as magicRowsOf (src/modules/library/magicRows.ts): the name row
-- (row_id ''), then each property with an id and words, the first of a repeated id. None for a line with no magic item,
-- no name or no property.
create function private.magic_rows(line jsonb) returns table (row_id text, lead text, words text, book_order integer)
language sql immutable set search_path = '' as $$
  with properties as (
    select distinct on (private.stock_trim(p.value ->> 'id'))
      private.stock_trim(p.value ->> 'id') as id, coalesce(private.book_words(p.value -> 'lead'), '') as lead,
      private.book_words(p.value -> 'text') as words, p.ord::integer as ord
    from jsonb_array_elements(case when jsonb_typeof(line #> '{magicItem,properties}') = 'array' then line #> '{magicItem,properties}' else '[]'::jsonb end)
      with ordinality p(value, ord)
    where jsonb_typeof(p.value -> 'id') = 'string' and private.stock_trim(p.value ->> 'id') <> ''
      and private.book_words(p.value -> 'text') is not null
    order by private.stock_trim(p.value ->> 'id'), p.ord
  )
  select x.id, x.lead, x.words, x.ord from (
    select '' as id, '' as lead, private.book_words(line #> '{magicItem,name}') as words, 0 as ord
    union all
    select p.id, p.lead, p.words, p.ord from properties p
  ) x
  where private.book_words(line #> '{magicItem,name}') is not null and exists (select 1 from properties)
  order by x.ord;
$$;
revoke execute on function private.magic_rows(jsonb) from public, anon, authenticated;

-- The list a magic item sits in, from the pack as it is now: a place's treasure ('place'), a person's held lines
-- ('npc:<id>'), or every row's treasure of a table, one after another ('table:<id>').
create function private.magic_list(source text, pack uuid, place uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(case
    when source = 'place' then (
      select e.data -> 'treasure' from public.places p cross join lateral private.location_now(p.pack_id, p.pack_entry_id) e
      where p.id = place and jsonb_typeof(e.data -> 'treasure') = 'array' limit 1)
    when source like 'npc:%' then (
      select e.data -> 'holds' from public.library_entries e
      where e.pack_id = pack and e.kind = 'npc' and e.pack_entry_id = substr(source, 5) and jsonb_typeof(e.data -> 'holds') = 'array')
    else (
      select jsonb_agg(t.value order by r.ord, t.ord)
      from public.library_entries e
      cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data -> 'rows') = 'array' then e.data -> 'rows' else '[]'::jsonb end) with ordinality r(value, ord)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(r.value -> 'treasure') = 'array' then r.value -> 'treasure' else '[]'::jsonb end) with ordinality t(value, ord)
      where e.pack_id = pack and e.kind = 'table' and e.pack_entry_id = substr(source, 7))
    end, '[]'::jsonb);
$$;
revoke execute on function private.magic_list(text, uuid, uuid) from public, anon, authenticated;

-- Where a key points in the pack as it is now: `<entry>:thing` (a place's treasure, as a send names it),
-- `held:<person>:<item id, or holds-N>` (as a send names it), `table:<table>:<row>:<n>` (both counted from 0). The
-- place's own pack first, then the campaign's packs in their order. No row: nothing there.
create function private.magic_key(campaign uuid, place uuid, item_key text) returns table (source text, pack uuid, at integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  part text[];
  own uuid := (select p.pack_id from public.places p where p.id = place and p.campaign_id = campaign);
  entry public.library_entries;
begin
  if item_key ~ '^\d{1,4}:thing$' then
    if own is not null then
      return query select 'place'::text, own, split_part(item_key, ':', 1)::integer;
    end if;
    return;
  end if;
  part := regexp_match(item_key, '^(held|table):([a-z0-9][a-z0-9_.-]{0,79}):([a-z0-9][a-z0-9_.-]{0,79})(?::(\d{1,4}))?$');
  if part is null or (part[1] = 'table') <> (part[4] is not null) or (part[1] = 'table' and part[3] !~ '^\d{1,4}$') then
    return;
  end if;
  select e.* into entry from public.library_entries e
  join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
  where e.kind = case part[1] when 'held' then 'npc' else 'table' end
    and (e.pack_entry_id = part[2] or (jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? part[2]))
  order by (e.pack_id = own) desc nulls last, (e.pack_entry_id = part[2]) desc, cp.priority desc, e.pack_id::text
  limit 1;
  if entry.id is null then
    return;
  end if;
  if part[1] = 'table' then
    return query select 'table:' || entry.pack_entry_id, entry.pack_id,
      part[4]::integer + coalesce(sum(case when jsonb_typeof(r.value -> 'treasure') = 'array' then jsonb_array_length(r.value -> 'treasure') else 0 end), 0)::integer
    from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'rows') = 'array' then entry.data -> 'rows' else '[]'::jsonb end) with ordinality r(value, ord)
    where r.ord <= part[3]::integer
    -- Only a treasure line the row has: never the next row's.
    having part[4]::integer < coalesce(jsonb_array_length(case when jsonb_typeof(entry.data -> 'rows' -> part[3]::integer -> 'treasure') = 'array'
      then entry.data -> 'rows' -> part[3]::integer -> 'treasure' end), 0);
    return;
  end if;
  return query select 'npc:' || entry.pack_entry_id, entry.pack_id, (h.ord - 1)::integer
  from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'holds') = 'array' then entry.data -> 'holds' else '[]'::jsonb end) with ordinality h(value, ord)
  where case when part[3] ~ '^holds-\d{1,4}$' then h.ord = substr(part[3], 7)::integer
    else part[3] = coalesce(nullif(private.stock_trim(h.value ->> 'itemId'), ''), private.stock_trim(regexp_replace(h.value ->> 'itemRef', '^[^:]*:', ''))) end
  order by h.ord limit 1;
end;
$$;
revoke execute on function private.magic_key(uuid, uuid, text) from public, anon, authenticated;

-- What players read the thing as while its name is not shown: the line's own words, else the plain item's name.
create function private.magic_face(line jsonb, pack uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(private.book_words(line -> 'text'), (
    select private.book_words(to_jsonb(e.name)) from public.library_entries e
    where e.pack_id = pack and e.kind = 'item' and e.pack_entry_id = private.stock_trim(line ->> 'itemId')), 'an item');
$$;
revoke execute on function private.magic_face(jsonb, uuid) from public, anon, authenticated;

-- 2. The stores ---------------------------------------------------------------------------------------------------------

-- Which item: made when the GM first shows one of its rows, or shows a place's book text that holds its name. Not a
-- change of the game, so it has no log line and no Undo: nothing of it reaches a player while no row is shown.
create table public.magic_items (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Where the pack has it (private.magic_list): a place's treasure, with that place; a person's held lines; a table.
  source text not null check (source ~ '^(place|npc:.+|table:.+)$'),
  place_id uuid references public.places (id) on delete cascade,
  pack_id uuid not null,
  -- How it is found again after a pack update (private.magic_spot): its place in the list, its names, its rows' ids.
  spot integer not null check (spot >= 0),
  face text not null,
  name text not null,
  property_ids text[] not null default '{}',
  -- The lines that are this item: handed out by the GM, or split off one. No foreign key: a line removed and put back by
  -- Undo is the same line.
  line_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((source = 'place') = (place_id is not null))
);
create index magic_items_campaign on public.magic_items (campaign_id);
create index magic_items_place on public.magic_items (place_id);
create index magic_items_lines on public.magic_items using gin (line_ids);

create table public.magic_row_shows (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  magic_item_id uuid not null references public.magic_items (id) on delete cascade,
  -- The property's id in the pack; '' is the name row.
  row_id text not null,
  lead text not null default '',
  words text not null check (words <> ''),
  -- The thing as players first found it, for the GM's log line.
  face text not null,
  -- The row's place in the pack when it was shown (the name first).
  book_order integer not null,
  shown boolean not null default true,
  shown_at timestamptz not null default clock_timestamp(),
  undone boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create unique index magic_row_shows_one on public.magic_row_shows (magic_item_id, row_id) where not undone;
create index magic_row_shows_campaign on public.magic_row_shows (campaign_id);

alter table public.magic_items enable row level security;
alter table public.magic_row_shows enable row level security;
revoke all on public.magic_items, public.magic_row_shows from anon, authenticated;
grant select on public.magic_items to authenticated;
-- No insert or delete policy: the words come from the database, and nothing is erased. Undo runs as the GM.
grant select, update on public.magic_row_shows to authenticated;
grant select, insert, update, delete on public.magic_items, public.magic_row_shows to service_role;
create policy "magic items: the GM reads" on public.magic_items
  for select to authenticated using (private.is_gm(campaign_id));
create policy "magic row shows: the GM reads" on public.magic_row_shows
  for select to authenticated using (private.is_gm(campaign_id));
create policy "magic row shows: an undo by the GM" on public.magic_row_shows
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Security invoker on purpose, as private.place_row_show_rules: a direct write through the API is refused unless it is an
-- Undo putting things back; public.show_magic_row runs as the database.
create function private.magic_row_show_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if (to_jsonb(new) - array['lead', 'words', 'face', 'book_order', 'shown', 'shown_at', 'undone', 'updated_at'])
    is distinct from (to_jsonb(old) - array['lead', 'words', 'face', 'book_order', 'shown', 'shown_at', 'undone', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.magic_row_show_rules() from public, anon, authenticated;
create trigger magic_row_show_rules before update on public.magic_row_shows
  for each row execute function private.magic_row_show_rules();
create trigger refuse_when_retired before insert or update or delete on public.magic_items
  for each row execute function private.refuse_when_retired();
create trigger refuse_when_retired before insert or update or delete on public.magic_row_shows
  for each row execute function private.refuse_when_retired();
-- The GM's lines alone (private.log_audience's default: this table has no audience function).
create trigger log_change after insert or update on public.magic_row_shows
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.magic_items
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger tick_campaign after insert or update or delete on public.magic_row_shows
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('magic_row_shows');
insert into public.undoable_makings (name) values ('item.showRow');
insert into public.logged_commands (name, level, gm_only) values
  ('item.showRow', 'verbose', true),
  ('item.hideRow', 'verbose', true);

-- 3. Which item, and which lines ----------------------------------------------------------------------------------------

-- Where an item is in its list now (counted from 0), however the pack's next version ordered it: by its real name first,
-- then by the rows' ids it has in common, its face name and its old place. Null: the pack no longer has it. Never by a
-- shared row id alone: ids are an item's own, so another item may have the same.
create function private.magic_spot(item public.magic_items, list jsonb) returns integer
language sql stable security definer set search_path = '' as $$
  select x.at from (
    select (l.ord - 1)::integer as at,
      private.book_words(l.value #> '{magicItem,name}') = item.name as same_name,
      private.magic_face(l.value, item.pack_id) = item.face as same_face,
      (select count(*) from private.magic_rows(l.value) r where r.row_id <> '' and r.row_id = any (item.property_ids)) as shared
    from jsonb_array_elements(list) with ordinality l(value, ord)
    where private.book_words(l.value #> '{magicItem,name}') is not null
  ) x
  where x.same_name or (x.shared > 0 and (x.same_face or x.at = item.spot))
  order by x.same_name desc, x.shared desc, x.same_face desc, (x.at = item.spot) desc, x.at
  limit 1;
$$;
revoke execute on function private.magic_spot(public.magic_items, jsonb) from public, anon, authenticated;

-- The item the campaign already has on record at that spot of the list; null when none.
create function private.magic_item_for(campaign uuid, the_source text, pack uuid, place uuid, list jsonb, at integer) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.magic_items m
  where m.campaign_id = campaign and m.source = the_source and m.pack_id = pack
    and m.place_id is not distinct from case when the_source = 'place' then place end
    and private.magic_spot(m, list) = at
  order by (m.spot = at) desc, m.created_at, m.id limit 1;
$$;
revoke execute on function private.magic_item_for(uuid, text, uuid, uuid, jsonb, integer) from public, anon, authenticated;

-- The same, made when there is none, and brought up to the pack's version of it. Call it after private.lock_treasure.
create function private.keep_magic_item(campaign uuid, the_source text, pack uuid, place uuid, list jsonb, at integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  line jsonb := list -> at;
  kept uuid := private.magic_item_for(campaign, the_source, pack, place, list, at);
  its_name text := private.book_words(line #> '{magicItem,name}');
  its_face text := private.magic_face(line, pack);
  ids text[] := array(select r.row_id from private.magic_rows(line) r where r.row_id <> '' order by r.book_order);
begin
  if its_name is null then
    return null;
  end if;
  if kept is null then
    insert into public.magic_items (campaign_id, source, place_id, pack_id, spot, face, name, property_ids)
    values (campaign, the_source, case when the_source = 'place' then place end, pack, at, its_face, its_name, ids)
    returning id into kept;
  else
    update public.magic_items m set spot = at, face = its_face, name = its_name, property_ids = ids, updated_at = now()
    where m.id = kept and (m.spot, m.face, m.name, m.property_ids) is distinct from (at, its_face, its_name, ids);
  end if;
  return kept;
end;
$$;
revoke execute on function private.keep_magic_item(uuid, text, uuid, uuid, jsonb, integer) from public, anon, authenticated;

-- Whether the whole item was shown at once (public.show_item_truth): the place's piece led by its real name, shown to
-- some group by a show not undone (hidden since or not), as public.item_truths counts it.
create function private.magic_in_full(item public.magic_items) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.place_pieces pc
    where pc.place_id = item.place_id and pc.kind = 'other' and not pc.undone
      and private.stock_trim(pc.lead) = private.stock_trim(left(item.name, 200))
      and exists (select 1 from public.piece_shows s where s.piece_id = pc.id and not s.undone));
$$;
revoke execute on function private.magic_in_full(public.magic_items) from public, anon, authenticated;

-- Ties a line to an item, with every part split off it so far: the split's two log lines are read as public.item_truths
-- reads them (one request, one author, the source's count down, a new line of the same thing: as the source is named
-- now, or as it was when made, since it may be gone). A line is one item's: a part that is another's stays so.
create function private.tie_magic_line(item uuid, line uuid) returns void
language sql security definer set search_path = '' as $$
  with recursive parts (id) as (
    select line
    union
    select made.target_id
    from parts p
    join public.magic_items m on m.id = item
    join public.events cut on cut.campaign_id = m.campaign_id and cut.target_table = 'inventory_lines' and cut.target_id = p.id
      and cut.request_id is not null and (cut.before ->> 'qty')::integer > (cut.after ->> 'qty')::integer and cut.reverts_event_id is null
    join public.events made on made.campaign_id = m.campaign_id and made.target_table = 'inventory_lines' and made.target_id is not null
      and made.request_id = cut.request_id and made.request_part is not distinct from cut.request_part
      and made.actor_user_id is not distinct from cut.actor_user_id
      and made.before is null and made.after is not null and made.reverts_event_id is null
    where exists (
      select 1 from public.inventory_lines l
      where l.id = p.id and l.name = made.after ->> 'name' and l.source_entry_id is not distinct from made.after ->> 'source_entry_id'
      union all
      select 1 from public.events born
      where born.campaign_id = m.campaign_id and born.target_table = 'inventory_lines' and born.target_id = p.id and born.before is null
        and born.after ->> 'name' = made.after ->> 'name' and born.after ->> 'source_entry_id' is not distinct from made.after ->> 'source_entry_id')
  ), free as (
    select p.id from parts p where not exists (select 1 from public.magic_items o where o.id <> item and o.line_ids @> array[p.id])
  )
  update public.magic_items m
  set line_ids = array(select distinct x from unnest(m.line_ids || array(select f.id from free f)) x), updated_at = now()
  where m.id = item
    and exists (select 1 from free f where f.id = line)
    and not (m.line_ids @> array(select f.id from free f));
$$;
revoke execute on function private.tie_magic_line(uuid, uuid) from public, anon, authenticated;

-- Ties the lines one send of the GM's made (find.give) to the magic items on record. `sent` is the send's GM-only line,
-- which names the hoard's rows. A row's line is known by the thing itself, as public.give_find logged it: the library
-- item it names, else its words. Several of the same thing in one send go by their order, and only when the send made
-- exactly as many lines of it as it names rows: otherwise which is which would be a guess, and a guess could give
-- players another item's name, so none is tied (the GM can name the line). A row with no line of its thing (coin, a pack
-- reordered since) ties nothing.
create function private.tie_sent_magic(sent public.events) returns void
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
      select x.*, row_number() over same as nth, count(*) over (partition by coalesce(nullif(x.item_id, ''), x.words)) as of_it from (
        select k.ord, m.source, m.pack, m.at, l.list,
          coalesce(private.stock_trim(l.list -> m.at ->> 'itemId'), private.stock_trim(regexp_replace(l.list -> m.at ->> 'itemRef', '^[^:]*:', ''))) as item_id,
          left(private.book_words(l.list -> m.at -> 'text'), 200) as words
        from keys k
        cross join lateral private.magic_key(sent.campaign_id, sent.target_id, k.key) m
        cross join lateral (select private.magic_list(m.source, m.pack, sent.target_id) as list) l
        where l.list -> m.at is not null
      ) x
      window same as (partition by coalesce(nullif(x.item_id, ''), x.words) order by x.ord)
    ), made as (
      select e.target_id as id, e.after ->> 'name' as name, e.after ->> 'source_entry_id' as source_entry_id, e.seq
      from public.events e
      where e.campaign_id = sent.campaign_id and e.request_id = sent.request_id and e.type = 'find.give'
        and e.target_table = 'inventory_lines' and e.before is null and e.reverts_event_id is null
    )
    select w.*, got.id as line from wanted w
    cross join lateral (
      select d.id, row_number() over (order by d.seq) as nth, count(*) over () as of_it from made d
      where d.source_entry_id = nullif(w.item_id, '') or (d.source_entry_id is null and d.name = w.words)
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
revoke execute on function private.tie_sent_magic(public.events) from public, anon, authenticated;

-- A thing sent after its row was shown arrives with it. The GM's line comes last in a send, so its lines are there.
create function private.tie_magic_send() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.magic_items m where m.campaign_id = new.campaign_id) then
    perform private.tie_sent_magic(new);
  end if;
  return null;
end;
$$;
revoke execute on function private.tie_magic_send() from public, anon, authenticated;
create trigger tie_magic_send after insert on public.events
  for each row when (new.type = 'find.give' and new.target_table = 'places' and new.reverts_event_id is null)
  execute function private.tie_magic_send();

-- A part split off a line is the same item (public.split_inventory_line names the line in grimoire.splitting).
create function private.tie_magic_split() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.magic_items m set line_ids = m.line_ids || new.id, updated_at = now()
  where m.campaign_id = new.campaign_id and m.line_ids @> array[current_setting('grimoire.splitting', true)::uuid];
  return null;
end;
$$;
revoke execute on function private.tie_magic_split() from public, anon, authenticated;
create trigger tie_magic_split after insert on public.inventory_lines
  for each row when (nullif(current_setting('grimoire.splitting', true), '') is not null)
  execute function private.tie_magic_split();

-- 4. The GM's eyes (item.showRow, item.hideRow) ---------------------------------------------------------------------------

-- Shows or hides one row of a magic item, to everyone. The GM's alone. The item is named by where the pack has it
-- (`the_place` and `item_key`, private.magic_key), by a line that is it (`the_line`), or by both, which ties that line
-- to it (a thing handed out some other way than a send from a place). A repeat changes nothing and answers the row as
-- it is; hiding what was never shown answers null. Runs as the database: it copies the words, and no signed-in person
-- may write them. Two at once wait for each other, and for a send (private.lock_treasure).
create function public.show_magic_row(
  campaign uuid, magic_row text, show_it boolean, the_place uuid default null, item_key text default null, the_line uuid default null
) returns public.magic_row_shows
language plpgsql security definer set search_path = '' as $$
declare
  found_at record;
  list jsonb;
  item public.magic_items;
  item_id uuid;
  made uuid;
  row_now public.magic_row_shows;
  copied record;
  sent public.events;
begin
  if campaign is null or not private.is_gm(campaign)
    or (the_place is not null and not exists (select 1 from public.places p where p.id = the_place and p.campaign_id = campaign))
    or (the_line is not null and not exists (select 1 from public.inventory_lines l where l.id = the_line and l.campaign_id = campaign)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_treasure(campaign);
  made := private.made_by_request('magic_row_shows');
  if made is not null then
    select * into row_now from public.magic_row_shows s where s.id = made;
    return row_now;
  end if;

  if item_key is not null then
    select k.source, k.pack, k.at into found_at from private.magic_key(campaign, the_place, item_key) k;
    list := private.magic_list(found_at.source, found_at.pack, the_place);
    if found_at.at is null or private.book_words(list -> found_at.at #> '{magicItem,name}') is null then
      raise exception 'That magic item isn''t in the book any more.';
    end if;
    if coalesce(show_it, false) then
      item_id := private.keep_magic_item(campaign, found_at.source, found_at.pack, the_place, list, found_at.at);
      -- What was handed out before this item had a record.
      for sent in
        select e.* from public.events e
        where e.campaign_id = campaign and e.type = 'find.give' and e.target_table = 'places' and e.reverts_event_id is null
          and (e.target_id = the_place or found_at.source <> 'place')
        order by e.seq
      loop
        perform private.tie_sent_magic(sent);
      end loop;
      if the_line is not null then
        perform private.tie_magic_line(item_id, the_line);
        if not exists (select 1 from public.magic_items m where m.id = item_id and m.line_ids @> array[the_line]) then
          raise exception 'That thing is another magic item.';
        end if;
      end if;
    else
      item_id := private.magic_item_for(campaign, found_at.source, found_at.pack, the_place, list, found_at.at);
    end if;
  elsif the_line is not null then
    select m.id into item_id from public.magic_items m where m.campaign_id = show_magic_row.campaign and m.line_ids @> array[the_line];
    if item_id is null and coalesce(show_it, false) then
      raise exception 'The book doesn''t say what that thing is. Show it from the place it was found.';
    end if;
  else
    raise exception 'Say which magic item.';
  end if;
  if item_id is null then
    return null;
  end if;
  select * into item from public.magic_items m where m.id = item_id;

  if private.magic_in_full(item) then
    raise exception 'Players already know all of this item.';
  end if;
  -- The row's id whole, as the GM's read gave it: blanks never stand for the name row ('').
  select * into row_now from public.magic_row_shows s where s.magic_item_id = item.id and s.row_id = magic_row and not s.undone;
  if not coalesce(show_it, false) then
    if row_now.shown then
      update public.magic_row_shows s set shown = false where s.id = row_now.id returning * into row_now;
    end if;
    return row_now;
  end if;
  if row_now.shown then
    return row_now;
  end if;
  list := private.magic_list(item.source, item.pack_id, item.place_id);
  select r.lead, r.words, r.book_order into copied from private.magic_rows(list -> private.magic_spot(item, list)) r where r.row_id = magic_row;
  if copied.words is null then
    raise exception 'That row isn''t in the book any more.';
  end if;
  if row_now.id is null then
    insert into public.magic_row_shows (campaign_id, magic_item_id, row_id, lead, words, face, book_order)
    values (campaign, item.id, magic_row, copied.lead, copied.words, item.face, copied.book_order) returning * into row_now;
  else
    update public.magic_row_shows s
    set shown = true, shown_at = clock_timestamp(), lead = copied.lead, words = copied.words, face = item.face, book_order = copied.book_order
    where s.id = row_now.id returning * into row_now;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.show_magic_row(uuid, text, boolean, uuid, text, uuid) from public, anon;
grant execute on function public.show_magic_row(uuid, text, boolean, uuid, text, uuid) to authenticated, service_role;

-- The GM's own read of an item's rows, by the same ways of naming it: { face, inFull, rows: [{ id, lead, text, shown }] },
-- each row in the pack's words now, or as shown while it is shown, and a shown row the pack no longer has after them.
-- Null: no magic item there, or one with no rows.
create function public.magic_item_rows(campaign uuid, the_place uuid default null, item_key text default null, the_line uuid default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  found_at record;
  list jsonb;
  line jsonb;
  item public.magic_items;
  rows jsonb;
begin
  if campaign is null or not private.is_gm(campaign) then
    return null;
  end if;
  if item_key is not null then
    select k.source, k.pack, k.at into found_at from private.magic_key(campaign, the_place, item_key) k;
    if found_at.at is null then
      return null;
    end if;
    list := private.magic_list(found_at.source, found_at.pack, the_place);
    line := list -> found_at.at;
    select * into item from public.magic_items m
    where m.id = private.magic_item_for(campaign, found_at.source, found_at.pack, the_place, list, found_at.at);
    if item.id is null then
      -- Not on record yet: only whether the whole item was shown is read from this.
      item.place_id := case when found_at.source = 'place' then the_place end;
      item.name := private.book_words(line #> '{magicItem,name}');
      item.face := private.magic_face(line, found_at.pack);
    end if;
  else
    select * into item from public.magic_items m where m.campaign_id = magic_item_rows.campaign and m.line_ids @> array[the_line];
    list := private.magic_list(item.source, item.pack_id, item.place_id);
    line := list -> private.magic_spot(item, list);
  end if;
  select jsonb_agg(jsonb_build_object('id', x.row_id, 'lead', x.lead, 'text', x.words, 'shown', x.shown) order by x.gone, x.ord) into rows
  from (
    select coalesce(s.row_id, b.row_id) as row_id, coalesce(s.lead, b.lead) as lead, coalesce(s.words, b.words) as words,
      s.id is not null as shown, b.row_id is null as gone, coalesce(b.book_order, s.book_order) as ord
    from private.magic_rows(line) b
    full join (select * from public.magic_row_shows r where r.magic_item_id = item.id and r.shown and not r.undone) s on s.row_id = b.row_id
  ) x;
  return case when rows is not null then jsonb_build_object('face', item.face, 'inFull', coalesce(private.magic_in_full(item), false), 'rows', rows) end;
end;
$$;
revoke execute on function public.magic_item_rows(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.magic_item_rows(uuid, uuid, text, uuid) to authenticated, service_role;

-- 5. What a player reads ------------------------------------------------------------------------------------------------

-- For each line the caller may read (the lines' own rule, as public.item_truths asks it) that has a row shown: the real
-- name once its row is shown, else null, and the properties shown, in the pack's order when they were shown. No row id,
-- no number, nothing that would say another row exists. A line with nothing shown isn't in it.
create function public.magic_rows_shown(campaign uuid) returns table (line_id uuid, name text, properties jsonb)
language sql stable security definer set search_path = '' as $$
  select l.id, max(s.words) filter (where s.row_id = ''),
    coalesce(jsonb_agg(jsonb_build_object('lead', s.lead, 'text', s.words) order by s.book_order, s.shown_at, s.id) filter (where s.row_id <> ''), '[]'::jsonb)
  from public.magic_row_shows s
  join public.magic_items m on m.id = s.magic_item_id
  join public.inventory_lines l on l.id = any (m.line_ids) and l.campaign_id = s.campaign_id
  where s.campaign_id = campaign and s.shown and not s.undone
    and (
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
revoke execute on function public.magic_rows_shown(uuid) from public, anon;
grant execute on function public.magic_rows_shown(uuid) to authenticated, service_role;

-- 6. A magic item's name in a place's book text ---------------------------------------------------------------------------

-- A name as a pattern: any case, any spaces, either apostrophe, never inside a longer word.
create function private.name_pattern(name text) returns text
language sql immutable set search_path = '' as $$
  select '(?<!\w)' || regexp_replace(regexp_replace(regexp_replace(private.stock_trim(name), '([^\w\s''’])', '\\\1', 'g'), '[''’]', '[''’]', 'g'), '\s+', '\\s+', 'g') || '(?!\w)';
$$;
revoke execute on function private.name_pattern(text) from public, anon, authenticated;

-- Every string of `value` with the pattern's finds replaced.
create function private.words_masked(value jsonb, pattern text, face text) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  return case jsonb_typeof(value)
    when 'string' then to_jsonb(regexp_replace(value #>> '{}', pattern, replace(face, '\', '\\'), 'gi'))
    when 'array' then (select coalesce(jsonb_agg(private.words_masked(v.value, pattern, face) order by v.ord), '[]'::jsonb) from jsonb_array_elements(value) with ordinality v(value, ord))
    when 'object' then (select coalesce(jsonb_object_agg(v.key, private.words_masked(v.value, pattern, face)), '{}'::jsonb) from jsonb_each(value) v)
    else value end;
end;
$$;
revoke execute on function private.words_masked(jsonb, text, text) from public, anon, authenticated;

-- As M1 copies a row's words, which magic items' real names are in them: the place's own treasure, and what its people
-- hold. Kept beside the words (`words.magic`, read by the GM alone) with the names as they were then, so a pack update
-- can't uncover one. A name that is part of the thing's face name is no secret.
create function private.keep_names_in_place_row() returns trigger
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
    with lists as (
      select 'place'::text as source, here.pack_id as pack, private.magic_list('place', here.pack_id, here.id) as list
      union all
      select 'npc:' || e.pack_entry_id, e.pack_id, e.data -> 'holds'
      from public.library_entries e
      where e.pack_id = here.pack_id and e.kind = 'npc' and jsonb_typeof(e.data -> 'holds') = 'array' and e.data ->> 'locationId' = here.pack_entry_id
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
revoke execute on function private.keep_names_in_place_row() from public, anon, authenticated;
create trigger keep_names_in_place_row before insert or update of words on public.place_row_shows
  for each row execute function private.keep_names_in_place_row();

-- A row's words as players read them now: each magic item's name as its face name, until its name row or the whole item
-- is shown. `spark`: a row of an item named in them is shown. `magic` never leaves the database.
create function private.place_words_read(words jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  said jsonb := words - 'magic';
  one jsonb;
  item public.magic_items;
  spark boolean := false;
begin
  if not words ? 'magic' then
    return words;
  end if;
  -- The longest name first: one item's name may hold another's.
  for one in select n.value from jsonb_array_elements(words -> 'magic') n order by length(n.value ->> 'name') desc loop
    select * into item from public.magic_items m where m.id = (one ->> 'item')::uuid;
    if not coalesce(private.magic_in_full(item), false)
      and not exists (select 1 from public.magic_row_shows s where s.magic_item_id = item.id and s.row_id = '' and s.shown and not s.undone) then
      said := private.words_masked(said, private.name_pattern(one ->> 'name'), one ->> 'face');
    end if;
    spark := spark or exists (select 1 from public.magic_row_shows s where s.magic_item_id = item.id and s.shown and not s.undone);
  end loop;
  return said || case when spark then '{"spark": true}'::jsonb else '{}'::jsonb end;
end;
$$;
revoke execute on function private.place_words_read(jsonb) from public, anon, authenticated;

-- The rows shown to the reader's own groups, as in M1, each row's words through private.place_words_read.
create or replace function public.scene_place_rows(campaign uuid, as_player uuid default null)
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
  select r.group_number, r.place_id, private.plain_link_text(r.said), r.id, private.place_words_read(r.words)
  from rows_shown r
  left join book on book.place_id = r.place_id and book.row_id = r.row_id
  order by r.group_number, r.place_id, coalesce(book.ord, r.book_order), r.table_row, r.shown_at, r.id;
$$;
revoke execute on function public.scene_place_rows(uuid, uuid) from public, anon;
grant execute on function public.scene_place_rows(uuid, uuid) to authenticated, service_role;
