-- A magic item arrives under the book's name (#2075; Francis, 2026-12-23: "The book's name"). A find that the pack ties to
-- one of the setting's items went into the Pack under that item's name ("Glass dagger"), while the place's card said the
-- book's ("Green glass dagger"). Data and logic only: no screen.
--   1. public.give_find: a thing that names its item (`libraryEntryId`) may say its plain name too (`name`, 1 to 200
--      letters), and its line has that name. Its category, weight and other facts stay the item's. A thing with no
--      `name` beside its item is as before.
--   2. private.keep_book_name, a new trigger after private.copy_item_details, which names every line made from an item
--      by the item, and takes the item's own counting words (`unitName`, `pluralName`) off a line the book names, for the
--      Pack and the log say those before the name. An item that starts unidentified keeps its face: the name a send
--      gives it is never on the line. A line that an Undo puts back has the name it had, not the item's.
-- Lines already sent keep their names. Drops, renames and deletes nothing.
-- builds on: public.give_find from 20261226021544_m5_1659_part_of_a_stack.sql

-- 1. The name of a line made from an item ----------------------------------------------------------------------------------

-- By its own name this runs after copy_item_details (triggers run in the order of their names). `grimoire.book_name` is
-- set by public.give_find alone, for the line it makes.
create function private.keep_book_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  putting_back uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  kept text := nullif(current_setting('grimoire.book_name', true), '');
  -- The words its facts had for one and for more; a name from the book has none.
  words jsonb := '{}'::jsonb;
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
  return new;
end;
$$;
revoke execute on function private.keep_book_name() from public, anon, authenticated;
create trigger copy_item_name before insert on public.inventory_lines
  for each row when (new.library_entry_id is not null) execute function private.keep_book_name();

-- 2. The send --------------------------------------------------------------------------------------------------------------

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
  -- Its `after` keeps the items the send taught the party ({"learned": [<item id>, …]}) and, counted (M5), its rows and units.
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, reason, audience, request_id, request_part)
  values (campaign, 'find.give', 'simple', who, 'places', place, jsonb_build_object('learned', to_jsonb(learned)) || coalesce(kept, '{}'::jsonb), gm_reason::text, 'gm',
    request, (private.request_tag() ->> 'part')::integer);

  select e.id into first_event from public.events e
  where e.campaign_id = campaign and e.request_id = request and e.type = 'find.give'
  order by e.seq limit 1;
  perform private.end_coin_action();
  return first_event;
end;
$$;
revoke execute on function public.give_find(uuid, uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.give_find(uuid, uuid, uuid, jsonb, jsonb, jsonb) to authenticated, service_role;
