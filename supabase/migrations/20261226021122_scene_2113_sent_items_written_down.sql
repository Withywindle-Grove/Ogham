-- A send writes down which magic item each row was (#2113), and a record finds its item again only when it surely is that
-- one (#2112). Hard rule 5. Data and logic only: no screen.
--   1. public.give_find: each thing may say where the device read it (`from`: { row, pack, rev }, the row's key, the pack
--      and its packs.content_rev as it was then; no words). If the pack is still that version, the database reads the
--      magic item from the pack itself, ties the line to its record there and then, and writes it on the send's GM-only
--      line: `after.items`, [{ row, line, item, pack, name, properties }]. A thing it is not sure of is not in it, and is
--      tied to nothing. A send with no `from` (an app from before) is as it was, with no `items`.
--   2. private.tie_sent_magic leaves a send with `items` alone: what it was is written down, so nothing is worked out later.
--      Sends made before keep #2097's test.
--   3. private.magic_spot asked for the real name, or for one property id in common and the face or the place in the list.
--      So a record, with what was shown of it and the lines that are it, could move to another item of the list. Now the
--      name and the face both agree (wherever the line stands and whatever its properties are), or one of the two and
--      all the properties' ids do, at the same place of a list that is as long as it was, where no other magic line of
--      the list read alike. Any other line gets a record of its own. A row more or less in the list with a new name in the
--      same update is not taken for the same item. Of two records that could be a line, the one that agrees in both wins.
--   4. public.magic_items.list_length and .twin, new columns: how long the list was when the record was last brought up to
--      the pack, and whether another magic line there had its face or its name. Null and false in the rows from before,
--      and then neither is asked: they are not rewritten.
-- New: private.packs_held, private.write_down_sent. Replaces public.give_find, private.tie_sent_magic, private.magic_spot,
-- private.magic_item_for and private.keep_magic_item, same arguments and answers, each copied whole from its newest
-- definition. Drops, renames and deletes nothing.
-- builds on: public.give_find from 20261226010316_scene_2075_book_name.sql
-- builds on: private.tie_sent_magic from 20261226020816_scene_2097_which_of_two.sql
-- builds on: private.magic_spot from 20261223120000_m2_1665_magic_rows_shown.sql
-- builds on: private.magic_item_for from 20261223120000_m2_1665_magic_rows_shown.sql
-- builds on: private.keep_magic_item from 20261223120000_m2_1665_magic_rows_shown.sql

-- 1. A record finds its item again --------------------------------------------------------------------------------------

alter table public.magic_items add column list_length integer check (list_length > 0),
  add column twin boolean not null default false;

-- Where an item is in its list now (counted from 0), however the pack's next version ordered it. Its real name and its
-- face both agree; or one of them changed, and its place, the length of its list and its rows' ids are what they were,
-- unless another line read alike: an update that takes one away leaves the other looking like it.
-- Null: no line surely is it.
create or replace function private.magic_spot(item public.magic_items, list jsonb) returns integer
language sql stable security definer set search_path = '' as $$
  select x.at from (
    select (l.ord - 1)::integer as at,
      private.book_words(l.value #> '{magicItem,name}') = item.name as same_name,
      private.magic_face(l.value, item.pack_id) = item.face as same_face,
      array(select r.row_id from private.magic_rows(l.value) r where r.row_id <> '') as ids
    from jsonb_array_elements(list) with ordinality l(value, ord)
    where private.book_words(l.value #> '{magicItem,name}') is not null
  ) x
  where (x.same_name and x.same_face)
    or ((x.same_name or x.same_face) and x.at = item.spot and not item.twin
      and coalesce(item.list_length, jsonb_array_length(list)) = jsonb_array_length(list)
      and cardinality(x.ids) > 0 and x.ids @> item.property_ids and x.ids <@ item.property_ids)
  order by (x.same_name and x.same_face) desc, (x.ids @> item.property_ids and x.ids <@ item.property_ids) desc,
    (x.at = item.spot) desc, x.at
  limit 1;
$$;

-- The item the campaign already has on record at that spot of the list; null when none. One whose name and face both are
-- the line's comes before one that agrees in part.
create or replace function private.magic_item_for(campaign uuid, the_source text, pack uuid, place uuid, list jsonb, at integer) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.id from public.magic_items m
  where m.campaign_id = campaign and m.source = the_source and m.pack_id = pack
    and m.place_id is not distinct from case when the_source = 'place' then place end
    and private.magic_spot(m, list) = at
  order by (m.name = private.book_words(list -> at #> '{magicItem,name}') and m.face = private.magic_face(list -> at, pack)) desc,
    (m.spot = at) desc, m.created_at, m.id limit 1;
$$;

-- The item on record at that spot, made when there is none, and brought up to the pack's version of it. Call it after
-- private.lock_treasure.
create or replace function private.keep_magic_item(campaign uuid, the_source text, pack uuid, place uuid, list jsonb, at integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  line jsonb := list -> at;
  kept uuid := private.magic_item_for(campaign, the_source, pack, place, list, at);
  its_name text := private.book_words(line #> '{magicItem,name}');
  its_face text := private.magic_face(line, pack);
  ids text[] := array(select r.row_id from private.magic_rows(line) r where r.row_id <> '' order by r.book_order);
  long integer := jsonb_array_length(list);
  alike boolean := exists (
    select 1 from jsonb_array_elements(list) with ordinality l(value, ord)
    where l.ord <> at + 1 and private.book_words(l.value #> '{magicItem,name}') is not null
      and (private.magic_face(l.value, pack) = its_face or private.book_words(l.value #> '{magicItem,name}') = its_name)
  );
begin
  if its_name is null then
    return null;
  end if;
  if kept is null then
    insert into public.magic_items (campaign_id, source, place_id, pack_id, spot, face, name, property_ids, list_length, twin)
    values (campaign, the_source, case when the_source = 'place' then place end, pack, at, its_face, its_name, ids, long, alike)
    returning id into kept;
  else
    update public.magic_items m set spot = at, face = its_face, name = its_name, property_ids = ids, list_length = long, twin = alike, updated_at = now()
    where m.id = kept and (m.spot, m.face, m.name, m.property_ids, m.list_length, m.twin) is distinct from (at, its_face, its_name, ids, long, alike);
  end if;
  return kept;
end;
$$;

-- 2. What a send writes down -----------------------------------------------------------------------------------------------

-- The campaign's packs and the version of each ({ pack: content_rev }), held as they are until this send is done: a pack
-- update waits for it. One that is being changed right now is left out, so nothing waits here.
create function private.packs_held(campaign uuid) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(h.id, h.content_rev), '{}'::jsonb) from (
    select p.id, p.content_rev from public.packs p
    where p.id in (select a.pack_id from public.campaign_packs a where a.campaign_id = campaign)
    order by p.id for share skip locked
  ) h;
$$;
revoke execute on function private.packs_held(uuid) from public, anon, authenticated;

-- Which magic item the thing a send made `line` of is, as [{ row, line, item, pack, name, properties }], with the line tied to
-- its record; none when it is no magic item or that is not sure. `thing.from` says the row, and the version of the pack
-- the device read it in, which must be the pack's now (`held`, private.packs_held). The thing must be that row's: by its
-- words, or by its item where the row has none (a device lays the changes of other packs over a list, and a row may stand
-- elsewhere in it), and the pack read here is the one it named. Where two packs have the person or the table, private.magic_key answers only if they have one thing.
create function private.write_down_sent(campaign uuid, place uuid, thing jsonb, line uuid, sent_rows text[], held jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  said jsonb := thing -> 'from';
  spot record;
  list jsonb;
  book jsonb;
  words text;
  kept uuid;
  item public.magic_items;
begin
  if not coalesce(said ->> 'row' = any (sent_rows) and held -> (said ->> 'pack') = said -> 'rev', false) then
    return '[]'::jsonb;
  end if;
  select k.source, k.pack, k.at into spot from private.magic_key(campaign, place, said ->> 'row') k;
  if spot.at is null or spot.pack::text <> said ->> 'pack' then
    return '[]'::jsonb;
  end if;
  list := private.magic_list(spot.source, spot.pack, place);
  book := list -> spot.at;
  -- Cut and trimmed as the app cuts a line's name.
  words := coalesce(private.stock_trim(left(private.book_words(book -> 'text'), 200)), '');
  if private.book_words(book #> '{magicItem,name}') is null
    or (words <> '' and private.stock_trim(thing ->> 'name') is distinct from words)
    or (words = '' and not exists (
      select 1 from public.inventory_lines l
      where l.id = line and l.source_entry_id = coalesce(nullif(private.stock_trim(book ->> 'itemId'), ''), private.stock_trim(regexp_replace(book ->> 'itemRef', '^[^:]*:', ''))))) then
    return '[]'::jsonb;
  end if;
  -- In two steps: a record made in a statement can't be read in the same one.
  kept := private.keep_magic_item(campaign, spot.source, spot.pack, place, list, spot.at);
  select * into item from public.magic_items m where m.id = kept;
  perform private.tie_magic_line(item.id, line);
  return jsonb_build_array(jsonb_build_object('row', said ->> 'row', 'line', line, 'item', item.id, 'pack', item.pack_id, 'name', item.name, 'properties', to_jsonb(item.property_ids)));
end;
$$;
revoke execute on function private.write_down_sent(uuid, uuid, jsonb, uuid, text[], jsonb) from public, anon, authenticated;

create or replace function public.give_find(campaign uuid, to_actor uuid, place uuid, things jsonb, coins jsonb, rows jsonb default '[]'::jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  stash uuid;
  coin_keys text[];
  wanted jsonb := '{}'::jsonb;
  coin record;
  thing jsonb;
  amount text;
  entry uuid;
  what text;
  request uuid;
  first_event uuid;
  reason jsonb;
  gm_reason jsonb;
  target public.purses;
  made uuid[] := '{}';
  made_one uuid;
  made_from text;
  known_before text[];
  learned text[];
  keys text[];
  units jsonb := '[]'::jsonb;
  whole_rows text[];
  kept jsonb;
  -- Which magic item each thing is (#2113), and the packs' versions it is read by; null for a send that says no `from`.
  items jsonb;
  held jsonb;
begin
  if who is null or campaign is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Where it goes: an approved character, hireling or animal companion of this campaign, or its party stash.
  if to_actor is not null then
    if not exists (
      select 1 from public.actors a
      where a.id = to_actor and a.campaign_id = campaign and a.kind in ('pc', 'hireling', 'animal') and a.approval = 'approved'
    ) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
  else
    select l.id into stash from public.locations l where l.campaign_id = campaign and l.kind = 'stash';
    if stash is null then
      raise exception 'This campaign has no party stash.' using errcode = '22023';
    end if;
  end if;
  if place is null or not exists (select 1 from public.places p where p.id = place and p.campaign_id = campaign and not p.undone) then
    raise exception 'That place isn''t in this campaign.' using errcode = '22023';
  end if;

  -- The shape, all of it before anything is written.
  things := coalesce(things, '[]'::jsonb);
  rows := coalesce(rows, '[]'::jsonb);
  if jsonb_typeof(things) <> 'array' or jsonb_array_length(things) > 100 then
    raise exception 'Send at most 100 things, as a list.' using errcode = '22023';
  end if;
  if coins is not null and jsonb_typeof(coins) <> 'object' then
    raise exception 'Say the coin as whole numbers, 0 or more.' using errcode = '22023';
  end if;
  coin_keys := private.campaign_coin_keys(campaign);
  for coin in select c.key, c.value from jsonb_each(coalesce(coins, '{}'::jsonb)) c loop
    if not (coin.key = any (coin_keys)) then
      raise exception '% isn''t a coin of this setting.', coin.key using errcode = '22023';
    end if;
    if jsonb_typeof(coin.value) <> 'number' or (coin.value #>> '{}') !~ '^\d{1,9}$' then
      raise exception 'Say how many: a whole number, 0 or more.' using errcode = '22023';
    end if;
    if (coin.value #>> '{}')::bigint > 0 then
      wanted := wanted || jsonb_build_object(coin.key, (coin.value #>> '{}')::bigint);
    end if;
  end loop;
  if jsonb_typeof(rows) <> 'array'
    or exists (
      select 1 from jsonb_array_elements(rows) r
      where jsonb_typeof(r.value) <> 'object' and (jsonb_typeof(r.value) <> 'string' or (r.value #>> '{}') !~ '^(\d{1,4}:(thing|coin)|held:[a-z0-9][a-z0-9_.-]{0,79}:[a-z0-9][a-z0-9_.-]{0,79})$')
    ) then
    raise exception 'Send at most 25 rows of a hoard at once.' using errcode = '22023';
  end if;
  -- M5: the counted rows, the rows named whole, and every row's key once, in order.
  select coalesce(jsonb_agg(r.value order by r.at) filter (where jsonb_typeof(r.value) = 'object'), '[]'::jsonb),
    coalesce(array_agg(r.value #>> '{}') filter (where jsonb_typeof(r.value) = 'string'), '{}')
  into units, whole_rows from jsonb_array_elements(rows) with ordinality r(value, at);
  select coalesce(array_agg(k.key order by k.at), '{}') into keys from (
    select coalesce(r.value ->> 'key', r.value #>> '{}') as key, min(r.at) as at
    from jsonb_array_elements(rows) with ordinality r(value, at) group by 1
  ) k;
  if units = '[]'::jsonb and jsonb_array_length(rows) > 25 then
    raise exception 'Send at most 25 rows of a hoard at once.' using errcode = '22023';
  elsif jsonb_array_length(rows) > 100 then
    raise exception 'Send at most 100 things, as a list.' using errcode = '22023';
  end if;
  -- A row counted twice in one send would hide what is left.
  if exists (select 1 from jsonb_array_elements(units) u where not private.is_row_units(u.value, coin_keys))
    or exists (select 1 from jsonb_array_elements(units) u group by u.value ->> 'key', u.value ->> 'coin' having count(*) > 1) then
    raise exception 'How many must be a whole number, 1 or more.' using errcode = '22023';
  end if;
  for thing in select t.value from jsonb_array_elements(things) t loop
    amount := case when jsonb_typeof(thing) = 'object' and jsonb_typeof(thing -> 'qty') = 'number' then thing ->> 'qty' end;
    if amount is null or amount !~ '^\d{1,6}$' or amount::integer < 1 or amount::integer > 100000 then
      raise exception 'How many must be a whole number, 1 or more.' using errcode = '22023';
    end if;
    if jsonb_typeof(thing -> 'libraryEntryId') = 'string' then
      -- An item of the setting rules this campaign uses (inventory_lines.library_entry_id has no foreign key, and a
      -- line naming an entry that isn't there would keep no item's words): checked here, before anything is written.
      if (thing ->> 'libraryEntryId') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
        or not exists (
          select 1 from public.library_entries e join public.campaign_packs cp on cp.pack_id = e.pack_id
          where e.id = (thing ->> 'libraryEntryId')::uuid and e.kind = 'item' and cp.campaign_id = campaign
        ) then
        raise exception 'That item isn''t in this campaign''s setting rules.' using errcode = '22023';
      end if;
    end if;
    -- Its words: needed without an item; beside an item, the plain name the book gives it (#2075).
    if (jsonb_typeof(thing -> 'libraryEntryId') is distinct from 'string' or thing ? 'name')
      and (jsonb_typeof(thing -> 'name') is distinct from 'string' or length(private.stock_trim(thing ->> 'name')) not between 1 and 200) then
      raise exception 'A thing needs its words or its item.' using errcode = '22023';
    end if;
  end loop;
  if jsonb_array_length(things) = 0 and wanted = '{}'::jsonb then
    raise exception 'Choose something to send.' using errcode = '22023';
  end if;
  -- An animal has no purse (dec-6a).
  if wanted <> '{}'::jsonb and exists (select 1 from public.actors a where a.id = to_actor and a.kind = 'animal') then
    raise exception 'An animal can''t carry coin. Give it to someone else.' using errcode = '22023';
  end if;

  -- The request's own name and id (as every purse function), then its one reason.
  perform private.begin_coin_action('find.give');
  request := (private.request_tag() ->> 'requestId')::uuid;
  -- M5: one give or destroy at a time in a campaign, so each counts what the one before took. A repeat of this request
  -- waits here too, and then answers its first line below.
  perform private.lock_treasure(campaign);
  select e.id into first_event from public.events e
  where e.campaign_id = campaign and e.request_id = request and e.type = 'find.give' and e.actor_user_id = who
  order by e.seq limit 1;
  if first_event is not null then
    perform private.end_coin_action();
    return first_event;
  end if;
  perform private.check_units_left(campaign, place, units, whole_rows);
  if exists (select 1 from jsonb_array_elements(things) t where t.value ? 'from') then
    items := '[]'::jsonb;
    held := private.packs_held(campaign);
  end if;
  -- Hidden means hidden (rp-4; the lead, 2026-11-14, on #828): the lines the party reads (the things', and the purse's)
  -- carry who it went to and whether coin went, never the place or the hoard's rows, which may name or count something
  -- a player was never shown. Where it was found and which rows went are on one GM-only line of the same request.
  reason := jsonb_build_object('find',
    jsonb_build_object('to', to_actor)
    || case when wanted <> '{}'::jsonb then jsonb_build_object('coin', true) else '{}'::jsonb end);
  gm_reason := jsonb_build_object('find',
    jsonb_build_object('to', to_actor, 'placeId', place)
    || case when wanted <> '{}'::jsonb then jsonb_build_object('coin', true) else '{}'::jsonb end
    || case when cardinality(keys) > 0 then jsonb_build_object('rows', to_jsonb(keys)) else '{}'::jsonb end);
  -- M5: a counted send keeps its rows and their units in the line's `after`, which has no limit; its reason names the
  -- rows too while they fit.
  if units <> '[]'::jsonb then
    kept := jsonb_build_object('rows', to_jsonb(keys), 'units', units);
    if length(gm_reason::text) > 500 then
      gm_reason := gm_reason #- '{find,rows}';
    end if;
  end if;
  -- private.log_change keeps at most 500 characters of a reason: a cut one wouldn't read, so it is refused instead.
  if length(gm_reason::text) > 500 then
    raise exception 'Send at most 25 rows of a hoard at once.' using errcode = '22023';
  end if;
  perform set_config('grimoire.event_reason', reason::text, true);

  -- The things: new lines, loose (pk-2), found. A line from the setting rules is filled from its entry by
  -- private.copy_item_details, which also refuses an item that isn't in the campaign's setting rules; the name the send
  -- gives it is then put on by private.keep_book_name (#2075).
  -- What the party knew before (private.learn_item adds an item the party holds to known_items as each line lands).
  known_before := array(select k.item_id from public.known_items k where k.campaign_id = campaign);
  for thing in select t.value from jsonb_array_elements(things) t loop
    entry := case when jsonb_typeof(thing -> 'libraryEntryId') = 'string' then (thing ->> 'libraryEntryId')::uuid end;
    what := coalesce(nullif(private.stock_trim(thing ->> 'name'), ''), 'Item');
    perform set_config('grimoire.book_name', case when entry is not null and thing ? 'name' then what else '' end, true);
    insert into public.inventory_lines (campaign_id, actor_id, location_id, library_entry_id, name, qty, how_got, item_data)
    values (campaign, to_actor, stash, entry, what, (thing ->> 'qty')::integer, 'found', '{}'::jsonb)
    returning id, source_entry_id into made_one, made_from;
    -- The item was there when the shape was checked, and gone since (this send waited for another): its line would have
    -- none of its facts, and the name of a thing whose face nothing makes any more.
    if entry is not null and made_from is null then
      raise exception 'That item isn''t in this campaign''s setting rules.' using errcode = '22023';
    end if;
    made := made || made_one;
    if items is not null then
      items := items || private.write_down_sent(campaign, place, thing, made_one, keys, held);
    end if;
  end loop;
  perform set_config('grimoire.book_name', '', true);
  -- The items this send taught the party (known now, not before, and held by a line it made): kept on the GM's line
  -- below, so the Undo knows which knowledge came with the find and never has to guess (uf-2).
  learned := array(
    select distinct l.source_entry_id from public.inventory_lines l
    where l.id = any (made) and l.source_entry_id is not null and not (l.source_entry_id = any (known_before))
      and exists (select 1 from public.known_items k where k.campaign_id = campaign and k.item_id = l.source_entry_id)
  );
  -- The coin: into the target's purse, its line read only by the purse's readers.
  if wanted <> '{}'::jsonb then
    target := private.purse_of(campaign, to_actor, stash);
    if target.id is null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    perform private.lock_purses(array[target.id]);
    perform private.change_purse(private.purse_now(target.id), wanted, 1);
  end if;
  -- The GM's line: the place and the rows, read by the GM alone (audience 'gm', as public.note_rule_skipped writes
  -- its line), in the same request so the log reads it with the send.
  -- Its `after` keeps the items the send taught the party ({"learned": [<item id>, …]}), counted (M5) its rows and units,
  -- and which magic item each thing was (`items`, #2113).
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, reason, audience, request_id, request_part)
  values (campaign, 'find.give', 'simple', who, 'places', place,
    jsonb_build_object('learned', to_jsonb(learned)) || coalesce(kept, '{}'::jsonb) || case when items is null then '{}'::jsonb else jsonb_build_object('items', items) end,
    gm_reason::text, 'gm', request, (private.request_tag() ->> 'part')::integer);

  select e.id into first_event from public.events e
  where e.campaign_id = campaign and e.request_id = request and e.type = 'find.give'
  order by e.seq limit 1;
  perform private.end_coin_action();
  return first_event;
end;
$$;

-- 3. A send from before ----------------------------------------------------------------------------------------------------

-- Ties the lines one send of the GM's made (find.give) to the magic items on record. One that wrote down its items
-- (`after.items`, #2113) tied them itself, and nothing is worked out for it here. For any other, `sent` is the send's
-- GM-only line, which names the hoard's rows. A row's line is known by the thing itself, as public.give_find logged it: the library
-- item it names (`itemId`, or `itemRef` with its pack dropped), else its words. Several of the same thing in one send go
-- by their order, and only when the send made exactly as many lines of it as it names rows: otherwise which is which
-- would be a guess, and a guess could give players another item's name, so none is tied (the GM can name the line). Nor is
-- a line of an item in a pack changed since, unless its name is its row's own words (20261226020816, 1). A row with no line
-- of its thing (coin, a pack reordered since) ties nothing.
create or replace function private.tie_sent_magic(sent public.events) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pair record;
begin
  if jsonb_typeof(sent.after -> 'items') = 'array' then
    return;
  end if;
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
    -- Whether its name is the row's own words, and whether another line of the list would give the same name.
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
