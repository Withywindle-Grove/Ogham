-- M5 of the Scene build (#1659; docs/specs/scene-build.md, SB9, "Part of a stack" and "Migration M5"). Data and logic
-- only: no screen. The GM gives some units of a treasure row to one person and the rest to another, an animal companion
-- too, and destroys a thing found at a place.
--   * The hoard's record stays where it is: the send's one GM-only line (find.give on the place, rp-4). A send now may
--     count: each row as {"key", "qty", "of", "coin"?}: which row, how many units went, how many the row has in all (as
--     the pack counts them, src/modules/expedition/hoard.ts), and for coin which coin. They are kept in the line's
--     `after`, so the send's Undo (public.undo_find, unchanged) gives them back with the things: what is live is read
--     from the log, never stored twice.
--   * What is left is `of` less the units of the live sends and the live destroys. Asking for more is refused with how
--     many are left. Gives and destroys of a campaign wait for each other (private.lock_treasure), so of two GM devices
--     the second is refused. The server never reads a row's total from the pack: as before, it does not check a row
--     against the place's treasure (dec5-gaps E: the GM may give anything), so the GM's device says it.
--   * A row named without a count (every send before this, and an app not yet updated) means the whole row: such a row
--     has nothing left for a counted send. Sending it again without a count stays as today, unless units of it were
--     counted out or destroyed since; then it is refused, or those units would be given twice.
--   * A held thing's units count at every place she appears (dg-12); a hoard row's at its place.
--
-- What it adds:
--   1. public.place_units_gone (the store): units destroyed at a place, the GM's alone; made by public.destroy_treasure,
--      marked undone by Undo. No link to an account (the log says who).
--   2. private.lock_treasure, private.is_row_units, private.check_units_left.
--   3. public.destroy_treasure (find.destroy), the GM's.
--   4. Rows in logged_commands, undoable_tables and undoable_makings.
-- Replaces public.give_find, same arguments and answer, copied whole from its newest definition: a row may be counted, an
-- animal may be given things (coin it can't: it has no purse), a counted send may name up to 100 rows (one stack for each
-- kind, srp-8). A send with no count behaves as before. Drops, renames and deletes nothing; changes no existing row and
-- no read rule. A thing's own words are trimmed by private.stock_trim now (the check refuses a one-argument btrim).
-- builds on: public.give_find from 20261128160000_dec5_e_held_send.sql

-- 1. What was destroyed at a place ------------------------------------------------------------------------------------

create table public.place_units_gone (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  place_id uuid not null references public.places (id) on delete cascade,
  -- The row, as a send names it: a hoard's thing, or a thing a person holds.
  row_key text not null check (row_key ~ '^(\d{1,4}:thing|held:[a-z0-9][a-z0-9_.-]{0,79}:[a-z0-9][a-z0-9_.-]{0,79})$'),
  qty integer not null check (qty between 1 and 999999999),
  -- The thing's words, for the GM's log.
  name text not null check (length(name) between 1 and 200),
  undone boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index place_units_gone_campaign on public.place_units_gone (campaign_id);
create index place_units_gone_place on public.place_units_gone (place_id);

alter table public.place_units_gone enable row level security;
revoke all on public.place_units_gone from anon, authenticated;
grant select on public.place_units_gone to authenticated;
grant select, insert, update, delete on public.place_units_gone to service_role;
create policy "place units gone: the GM reads" on public.place_units_gone
  for select to authenticated using (private.is_gm(campaign_id));

-- Never changed, but for Undo's mark, once: an undone destroy never comes back, as its units may be given since.
create function private.place_units_gone_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.undone or (to_jsonb(new) - array['undone', 'updated_at']) is distinct from (to_jsonb(old) - array['undone', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.place_units_gone_rules() from public, anon, authenticated;
create trigger place_units_gone_rules before update on public.place_units_gone
  for each row execute function private.place_units_gone_rules();
create trigger refuse_when_retired before insert or update or delete on public.place_units_gone
  for each row execute function private.refuse_when_retired();
-- The GM's lines alone (private.log_audience's default: this table has no audience function).
create trigger log_change after insert or update on public.place_units_gone
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.place_units_gone
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- 2. Counting -----------------------------------------------------------------------------------------------------------

-- Gives and destroys in one campaign, one at a time, until the request ends.
create function private.lock_treasure(campaign uuid) returns void
language sql security definer set search_path = '' as $$
  select pg_advisory_xact_lock(hashtextextended('treasure:' || campaign::text, 0));
$$;
revoke execute on function private.lock_treasure(uuid) from public, anon, authenticated;

-- One counted row's shape: its key, 1 or more of its units, at most all of them; a coin row says which coin, a hoard's
-- thing none.
create function private.is_row_units(value jsonb, coin_keys text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_typeof(value -> 'key') = 'string'
    and (value ->> 'key') ~ '^(\d{1,4}:(thing|coin)|held:[a-z0-9][a-z0-9_.-]{0,79}:[a-z0-9][a-z0-9_.-]{0,79})$'
    and case when value -> 'coin' is null then (value ->> 'key') !~ '^\d+:coin$'
      else jsonb_typeof(value -> 'coin') = 'string' and (value ->> 'coin') = any (coin_keys) and (value ->> 'key') !~ '^\d+:thing$' end
    and jsonb_typeof(value -> 'qty') = 'number' and jsonb_typeof(value -> 'of') = 'number'
    -- Compared only once both are known to be whole numbers.
    and case when (value ->> 'qty') ~ '^\d{1,9}$' and (value ->> 'of') ~ '^\d{1,9}$'
      then (value ->> 'qty')::integer between 1 and (value ->> 'of')::integer else false end, false);
$$;
revoke execute on function private.is_row_units(jsonb, text[]) from public, anon, authenticated;

-- Refuses when fewer units are left than `asked` (a list of counted rows) wants, or when a row named whole has units
-- gone. Call it after private.lock_treasure. A send is live until any line of it is undone, as findSend.ts reads it.
create function private.check_units_left(campaign uuid, place uuid, asked jsonb, whole_rows text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  any_held boolean := exists (select 1 from jsonb_array_elements(asked) a where a.value ->> 'key' like 'held:%')
    or exists (select 1 from unnest(whole_rows) w(key) where w.key like 'held:%');
  short bigint;
begin
  if asked = '[]'::jsonb and cardinality(whole_rows) = 0 then
    return;
  end if;
  with live as materialized (
    select e.target_id as at,
      case when jsonb_typeof(e.after -> 'units') = 'array' then e.after -> 'units' else '[]'::jsonb end as units,
      coalesce(e.after -> 'rows', case when e.reason like '{%' then e.reason::jsonb -> 'find' -> 'rows' end, '[]'::jsonb) as keys
    from public.events e
    where e.campaign_id = campaign and e.type = 'find.give' and e.audience = 'gm' and e.target_table = 'places'
      and e.reverts_event_id is null and (any_held or e.target_id = place)
      and not exists (
        select 1 from public.events s join public.events r on r.reverts_event_id = s.id
        where s.campaign_id = e.campaign_id and s.request_id = e.request_id
      )
  ), gone (key, coin, qty) as (
    select u.value ->> 'key', u.value ->> 'coin', (u.value ->> 'qty')::bigint
    from live l cross join jsonb_array_elements(l.units) u
    where l.at = place or u.value ->> 'key' like 'held:%'
    union all
    select g.row_key, null, g.qty from public.place_units_gone g
    where g.campaign_id = campaign and not g.undone and (g.place_id = place or g.row_key like 'held:%')
  ), whole (key) as (
    select k.key from live l cross join jsonb_array_elements_text(l.keys) k(key)
    where (l.at = place or k.key like 'held:%')
      and not exists (select 1 from jsonb_array_elements(l.units) u where u.value ->> 'key' = k.key)
  )
  select left_now into short from (
    select a.at,
      case when exists (select 1 from whole w where w.key = a.value ->> 'key') then 0
        else greatest(0, (a.value ->> 'of')::bigint - coalesce((
          select sum(g.qty) from gone g where g.key = a.value ->> 'key' and g.coin is not distinct from a.value ->> 'coin'
        ), 0)) end as left_now,
      (a.value ->> 'qty')::bigint as wanted
    from jsonb_array_elements(asked) with ordinality a(value, at)
    union all
    select 1000 + w.at, 0, 1 from unnest(whole_rows) with ordinality w(key, at)
    where exists (select 1 from gone g where g.key = w.key)
  ) counted
  where wanted > left_now order by at limit 1;
  if short = 0 then
    raise exception 'None left. It was given or destroyed already.' using errcode = '22023';
  elsif short > 0 then
    raise exception 'Only % left.', short using errcode = '22023';
  end if;
end;
$$;
revoke execute on function private.check_units_left(uuid, uuid, jsonb, text[]) from public, anon, authenticated;

-- 3. The GM's send, counted ---------------------------------------------------------------------------------------------

-- find.give: the GM sends things and coin, to a character, a hireling or an animal companion (to_actor) or, with none, to
-- the party stash. `things` is a list of at most 100: { "libraryEntryId": <an item of the campaign's setting rules>,
-- "qty" } or a one-off { "name", "qty" }; `coins` a map of the setting's coins to whole numbers of 0 or more (0 leaves
-- that coin out); `rows` what it takes from a hoard or a person: a counted row (private.is_row_units; at most 100), or a
-- row's key alone for all of it ("<entry>:thing", "<entry>:coin", "held:<person id>:<item id>"; at most 25). Returns the
-- send's first log line, for the GM's Undo. The same request sent again changes nothing and answers the same line.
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
    elsif jsonb_typeof(thing -> 'name') <> 'string' or length(private.stock_trim(thing ->> 'name')) not between 1 and 200 then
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
  -- private.copy_item_details, which also refuses an item that isn't in the campaign's setting rules.
  -- What the party knew before (private.learn_item adds an item the party holds to known_items as each line lands).
  known_before := array(select k.item_id from public.known_items k where k.campaign_id = campaign);
  for thing in select t.value from jsonb_array_elements(things) t loop
    entry := case when jsonb_typeof(thing -> 'libraryEntryId') = 'string' then (thing ->> 'libraryEntryId')::uuid end;
    what := case when entry is null then private.stock_trim(thing ->> 'name') else 'Item' end;
    insert into public.inventory_lines (campaign_id, actor_id, location_id, library_entry_id, name, qty, how_got, item_data)
    values (campaign, to_actor, stash, entry, what, (thing ->> 'qty')::integer, 'found', '{}'::jsonb)
    returning id into made_one;
    made := made || made_one;
  end loop;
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

-- 4. Destroy ------------------------------------------------------------------------------------------------------------

-- find.destroy: the GM marks `how_many` of a thing's units at a place as gone. `of_all` is how many the row has in all.
-- A repeat of the request answers the same row. A carried item is removed as built (inventory.remove).
create function public.destroy_treasure(campaign uuid, the_place uuid, the_key text, how_many integer, of_all integer, thing_name text)
returns public.place_units_gone
language plpgsql security definer set search_path = '' as $$
declare
  made uuid;
  kept public.place_units_gone;
begin
  if campaign is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if the_place is null or not exists (select 1 from public.places p where p.id = the_place and p.campaign_id = campaign and not p.undone) then
    raise exception 'That place isn''t in this campaign.' using errcode = '22023';
  end if;
  if how_many is null or of_all is null or how_many < 1 or how_many > of_all then
    raise exception 'How many must be a whole number, 1 or more.' using errcode = '22023';
  end if;
  if not private.is_row_units(jsonb_build_object('key', the_key, 'qty', how_many, 'of', of_all), '{}') then
    raise exception 'Only a thing found here can be destroyed.' using errcode = '22023';
  end if;
  if length(private.stock_trim(coalesce(thing_name, ''))) not between 1 and 200 then
    raise exception 'A thing needs its words or its item.' using errcode = '22023';
  end if;
  perform private.lock_treasure(campaign);
  made := private.made_by_request('place_units_gone');
  if made is not null then
    select * into kept from public.place_units_gone g where g.id = made;
    return kept;
  end if;
  perform private.check_units_left(campaign, the_place, jsonb_build_array(jsonb_build_object('key', the_key, 'qty', how_many, 'of', of_all)), '{}');
  insert into public.place_units_gone (campaign_id, place_id, row_key, qty, name)
  values (campaign, the_place, the_key, how_many, private.stock_trim(thing_name)) returning * into kept;
  return kept;
end;
$$;
revoke execute on function public.destroy_treasure(uuid, uuid, text, integer, integer, text) from public, anon;
grant execute on function public.destroy_treasure(uuid, uuid, text, integer, integer, text) to authenticated, service_role;

-- 5. The log and Undo ---------------------------------------------------------------------------------------------------

insert into public.undoable_tables (name) values ('place_units_gone');
insert into public.undoable_makings (name) values ('find.destroy');
insert into public.logged_commands (name, level, gm_only) values ('find.destroy', 'simple', true);
