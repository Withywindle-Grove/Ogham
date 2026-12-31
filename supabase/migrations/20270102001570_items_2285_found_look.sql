-- A thing that starts unidentified arrives under the place's own words for its look (#2285; Francis, 2026-12-27). The
-- place says "a tarnished heron brooch", and it arrived as "Necklace", the general name of its item or its category. Data
-- and logic only: no screen. Hard rule 5: the words go on the line only when they tell nothing of the item's secret.
--   1. private.hint_words, private.spaced_words and private.look_tells, new: whether some words share a telling word with
--      a true name, or draw a conclusion (magic, cursed, enchanted, sentient, a bonus). The app's twin is
--      src/modules/inventory/foundLook.ts, which the pack checker reads too.
--   2. private.found_look, new: the words a thing of a send was found under. An ordinary thing says them as `look` (new,
--      optional), a magic item as its `name` (#2075). They count only when they are the words of the pack's own line at the
--      row the send names, while the pack is the version the GM's device read (`from`, #2113): so no other words of the
--      book reach players this way, and the line's magic item is known. Else the thing keeps its general name.
--   3. private.keep_book_name: a line that starts unidentified takes those words as its look (`appears_as`) and its name
--      from that, when they tell nothing; else it keeps its general name, as before. So a stack, a split, an Undo, "Edit
--      what players see" and hiding the true name again all follow the same words.
--   4. public.give_find hands the words over. A send that says no `look` for an ordinary thing is as it was.
-- Items handed over before keep the name they have: no stored line and no log line changes. Drops, renames and deletes
-- nothing. Same arguments, answers and grants.
-- builds on: private.keep_book_name from 20261226021619_scene_2075_book_name.sql
-- builds on: public.give_find from 20261226021638_scene_2113_sent_items_written_down.sql

-- 1. What tells a secret ---------------------------------------------------------------------------------------------------

-- A text as its letters read: lower case, one form for each letter, and without the characters nobody sees (a soft hyphen,
-- a zero-width space), which would cut a word in two. The collation is named, so a letter with an accent is a letter
-- whatever the database's own is.
create function private.read_letters(body text) returns text
language sql immutable set search_path = '' as $$
  select lower(normalize(regexp_replace(body, '[\u00AD\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]', '', 'g'), nfkc) collate "und-x-icu");
$$;
revoke execute on function private.read_letters(text) from public, anon, authenticated;

-- The words of a name: three letters or more, common words aside, each split at its apostrophes and hyphens and with them
-- folded away (hintWords in the app), in one form for one and for more ("herons", "heron").
create function private.hint_words(body text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct regexp_replace(regexp_replace(w.word, '(?:e?s)*e?$', ''), 'y$', 'i')), '{}')
  from (values (body), (regexp_replace(body, '[’''-]+', '', 'g'))) t(said)
  cross join lateral regexp_split_to_table(private.read_letters(t.said), '[^[:alnum:]]+') w(word)
  where char_length(w.word) >= 3
    and w.word not in ('the', 'and', 'for', 'with', 'from', 'into', 'onto', 'its', 'his', 'her', 'their', 'that', 'this', 'not');
$$;
revoke execute on function private.hint_words(text) from public, anon, authenticated;

-- The words of a text, one space between and at each end: a name is in a text when its own are.
create function private.spaced_words(body text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(' ' || private.read_letters(body) || ' ', '[^[:alnum:]]+', ' ', 'g');
$$;
revoke execute on function private.spaced_words(text) from public, anon, authenticated;

-- Whether a look tells the secret of its item: a word it shares with a true name (`truths`) that nothing players read of
-- the item anyway says (`face`), a true name of short or common words held whole, or a conclusion.
create function private.look_tells(look text, truths text[], face text[]) returns boolean
language sql immutable set search_path = '' as $$
  select private.read_letters(look) ~ '\m(magic|magical|cursed|enchanted|sentient)\M|\+\s*[0-9]|(^|[\s(])[-−–][0-9]'
    or exists (
      select h from unnest(private.hint_words(look)) h
      where h in (select t from unnest(truths) n(name) cross join lateral unnest(private.hint_words(n.name)) t)
        and h not in (select s from unnest(face) f(said) cross join lateral unnest(private.hint_words(f.said)) s))
    or exists (
      select 1 from unnest(truths) n(name)
      where private.spaced_words(n.name) <> ' ' and strpos(private.spaced_words(look), private.spaced_words(n.name)) > 0
        and not exists (select 1 from unnest(face) f(said) where strpos(private.spaced_words(f.said), private.spaced_words(n.name)) > 0));
$$;
revoke execute on function private.look_tells(text, text[], text[]) from public, anon, authenticated;

-- 2. The words a thing was found under --------------------------------------------------------------------------------------

-- { words, name }: the words, as plain words cut to what a name holds, and the real name of the magic item the pack's line
-- carries (null: none). Null when the thing says none, or they are not that line's own words, surely.
create function private.found_look(campaign uuid, place uuid, thing jsonb, sent_rows text[], held jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  said jsonb := thing -> 'from';
  words text := private.stock_trim(left(private.book_words(coalesce(thing -> 'name', thing -> 'look')), 200));
  book jsonb;
begin
  if words = '' or jsonb_typeof(thing -> 'libraryEntryId') is distinct from 'string'
    or not coalesce(said ->> 'row' = any (sent_rows) and held -> (said ->> 'pack') = said -> 'rev', false) then
    return null;
  end if;
  select private.magic_list(k.source, k.pack, place) -> k.at into book
  from private.magic_key(campaign, place, said ->> 'row') k where k.pack::text = said ->> 'pack';
  if private.stock_trim(left(private.book_words(book -> 'text'), 200)) is distinct from words then
    return null;
  end if;
  return jsonb_build_object('words', words, 'name', private.book_words(book #> '{magicItem,name}'));
end;
$$;
revoke execute on function private.found_look(uuid, uuid, jsonb, text[], jsonb) from public, anon, authenticated;

-- 3. The name of a line made from an item ----------------------------------------------------------------------------------

-- As in 20261226021619_scene_2075_book_name.sql, plus the look of one that starts unidentified. `grimoire.found_look` is
-- set by public.give_find alone, for the line it makes.
create or replace function private.keep_book_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  putting_back uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  kept text := nullif(current_setting('grimoire.book_name', true), '');
  -- The words its facts had for one and for more; a name from the book has none.
  words jsonb := '{}'::jsonb;
  found_as jsonb := nullif(current_setting('grimoire.found_look', true), '')::jsonb;
  true_names text[];
begin
  if putting_back is not null then
    -- The line as the log kept it. A face is made again from the item, so only the name of an identified line is kept.
    select e.before ->> 'name', coalesce(e.before -> 'item_data', new.item_data) into kept, words from public.events e
    where e.id = putting_back and e.target_table = 'inventory_lines' and e.target_id = new.id
      and coalesce((e.before ->> 'identified')::boolean, true);
  end if;
  if new.identified and kept is not null and (putting_back is not null or kept is distinct from new.name) then
    new.name := kept;
    -- The Pack and the log count a thing by these words before its name ("10 arrows"): the item's own would hide it.
    -- An Undo gives the line the words it had, not those the item has now.
    new.item_data := (new.item_data - array['unitName', 'pluralName'])
      || coalesce((select jsonb_object_agg(w.key, w.value) from jsonb_each(words) w where w.key in ('unitName', 'pluralName')), '{}'::jsonb);
  end if;
  -- #2285: the place's words, unless they tell more than its general name and the category it shows. The face it has
  -- holds none of the item's own words for one and for more.
  if not new.identified and putting_back is null and found_as is not null then
    select array_remove(array[e.name, w.whole ->> 'unitName', w.whole ->> 'pluralName', found_as ->> 'name'], null) into true_names
    from public.library_entries e cross join lateral (select private.entry_whole(e.id) as whole) w
    where e.id = new.library_entry_id;
    if not private.look_tells(found_as ->> 'words', true_names,
      array[new.name, new.category, private.category_singular(new.campaign_id, new.category)]) then
      new.appears_as := found_as ->> 'words';
      new.name := private.face_name(new.campaign_id, new.appears_as, new.category);
    end if;
  end if;
  return new;
end;
$$;

-- 4. The send --------------------------------------------------------------------------------------------------------------

-- As in 20261226021638_scene_2113_sent_items_written_down.sql, plus private.found_look for each line.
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
  -- gives it is then put on by private.keep_book_name (#2075), and the place's words on one that starts unidentified (#2285).
  -- What the party knew before (private.learn_item adds an item the party holds to known_items as each line lands).
  known_before := array(select k.item_id from public.known_items k where k.campaign_id = campaign);
  for thing in select t.value from jsonb_array_elements(things) t loop
    entry := case when jsonb_typeof(thing -> 'libraryEntryId') = 'string' then (thing ->> 'libraryEntryId')::uuid end;
    what := coalesce(nullif(private.stock_trim(thing ->> 'name'), ''), 'Item');
    perform set_config('grimoire.book_name', case when entry is not null and thing ? 'name' then what else '' end, true);
    perform set_config('grimoire.found_look', coalesce(private.found_look(campaign, place, thing, keys, held)::text, ''), true);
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
  perform set_config('grimoire.found_look', '', true);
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
