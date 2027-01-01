-- A player asks a shop of a town in their own words, and the GM makes the thing (#2262; docs/specs/town.md, TWN8; L7, L8;
-- twn-44, twn-60, twn-61). Data and logic only: the pop-ups come in a thread of their own.
--   1. A second kind of request of a town, `shopAskWords`: the words are the request's own text. Its steps, its rules and
--      its Undo are those of `shopAsk` (#2261).
--   2. private.shop_made: each thing that the GM made for an answer, whole, and as players read it. The answer names its row
--      by an id that tells nothing, so an Undo of an answer brings back the thing of the answer before it.
--      WHO MAY READ IT: nobody; the reads give the player the second, and the GM both.
--   3. A LEAK CLOSED: a thing that the GM wrote, and that starts unidentified, came into the pack under its true name when it
--      was ordered and bought (#2261): private.copy_item_details gives a line its look from an entry of a pack alone.
--      private.land_bought now lands it as players read it (private.made_line). Such a thing has no price to buy it at
--      plainly (#2259), so that way in was shut already; it lands by the same code. No line stored before is changed.
--   4. The commands: public.ask_town_shop_in_words (shop.ask); public.answer_shop_ask takes the thing (`made`).
-- builds on (calls, replaces nothing): private.town_names_to, private.town_where, private.inn_guest, private.item_face_data,
-- private.face_name, private.with_modifiers, private.line_links_open, private.player_link_marks.
-- Replaces nine functions (same rights): private.is_town_request, private.begin_shop_step, private.shop_ask_for,
-- private.shop_asks_read, private.land_bought, private.check_face, public.answer_shop_ask (dropped and made with one argument
-- more), public.buy_shop_ask, public.shop_asks_for_gm. Makes two checks and one index of public.requests again. Drops, renames
-- and deletes no data; changes no row.

-- 1. The kind ---------------------------------------------------------------------------------------------------------------

-- builds on: private.is_town_request from 20270102001880_town_2261_orders.sql
create or replace function private.is_town_request(kind text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(kind in ('shopAsk', 'shopAskWords'), false); $$;

alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check
  check (kind in ('describe', 'escapeRoll', 'secretActivity', 'buy', 'sell', 'lodging', 'askGm', 'moveOn', 'training', 'shopAsk', 'shopAskWords')) not valid;
alter table public.requests drop constraint requests_town_steps;
alter table public.requests add constraint requests_town_steps
  check ((ready_seconds is null and closed is null) or kind in ('shopAsk', 'shopAskWords'));
drop index public.requests_shop_asks;
create index requests_shop_asks on public.requests (actor_id) where kind in ('shopAsk', 'shopAskWords') and not undone and closed is null;

-- The steps are those of an ask for a row of the shop.
create function private.request_rules_shop_ask_words(was public.requests, said public.requests) returns public.requests
language sql stable security definer set search_path = '' as $$ select r.* from private.request_rules_shop_ask(was, said) r; $$;
revoke execute on function private.request_rules_shop_ask_words(public.requests, public.requests) from public, anon, authenticated;

-- 2. What the GM made -------------------------------------------------------------------------------------------------------

create table private.shop_made (
  id uuid primary key,
  ask uuid not null references public.requests (id) on delete cascade,
  -- The thing as the Pack tab's form made it, and as its player may read it.
  made jsonb not null,
  shown jsonb not null,
  created_at timestamptz not null default now()
);
create index shop_made_ask on private.shop_made (ask);
comment on table private.shop_made is 'What the GM made for an ask at a shop in words (#2262), one row for each answer. Nobody reads it: it holds what players may not know.';
revoke all on private.shop_made from public, anon, authenticated;

-- A thing that the GM wrote (`made`: name, category, weightCoin, slots, stack, details), as the line of a pack that a player
-- has of it: with its look, its look's category and its look's details when it starts unidentified (as the setting's rules
-- say now, or `identified` false on it), and never a field that is kept for the GM. Its name is the one of private.town_shop.
create function private.made_line(campaign uuid, made jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  details jsonb := case when jsonb_typeof(made -> 'details') = 'object' then made -> 'details' else '{}'::jsonb end;
  whole jsonb := made || details;
  category text := coalesce(left(private.book_words(made -> 'category'), 60), '');
  looks text := '';
  noticed text := '';
  called text := left(private.book_words(made -> 'name'), 200);
  hidden boolean := made -> 'identified' is not distinct from 'false'::jsonb or private.is_masked(whole, private.unidentified_categories(campaign));
begin
  if hidden then
    looks := left(coalesce(private.book_words(details -> 'appearsAs'), private.book_words(made -> 'appearsAs'), ''), 200);
    noticed := left(coalesce(private.book_words(details -> 'noticed'), private.book_words(made -> 'noticed'), ''), 2000);
    category := case when private.is_magic(whole, category) then private.face_category(category) else category end;
    called := private.face_name(campaign, looks, private.face_category(category));
    -- The figures of the item itself have columns of their own.
    details := private.item_face_data(whole) - array['id', 'category', 'weightCoin', 'slots', 'stack'];
  else
    details := private.visible_part(details);
  end if;
  return jsonb_build_object('identified', not hidden, 'name', called, 'appears_as', looks, 'noticed', noticed, 'category', category,
    'weight_coin', private.whole_number(made -> 'weightCoin'), 'slots', private.whole_number(made -> 'slots'),
    'stack', greatest(coalesce(private.whole_number(made -> 'stack'), 1), 1), 'item_data', details);
end;
$$;
revoke execute on function private.made_line(uuid, jsonb) from public, anon, authenticated;

-- That line as it reads once it is in the pack, before it is: its link marks and its modifiers as the rules of a line leave
-- them (private.line_words_for_players, private.guard_conditions). A modifier that no line takes is refused here, and not at
-- the purchase.
create function private.made_line_shown(campaign uuid, made jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  line jsonb := private.made_line(campaign, made);
  open_links text[] := '{}';
  worn jsonb := private.with_modifiers(campaign, '[]'::jsonb, line -> 'item_data' -> 'modifiers', true);
begin
  if line -> 'identified' = 'true'::jsonb then
    open_links := private.line_links_open(campaign, (line -> 'item_data')::text);
  end if;
  return line || jsonb_build_object(
    'name', coalesce(nullif(private.stock_trim(private.player_link_text(line ->> 'name', '{}')), ''), private.face_name(campaign, '', line ->> 'category')),
    'appears_as', private.player_link_text(line ->> 'appears_as', '{}'), 'noticed', private.player_link_text(line ->> 'noticed', '{}'),
    'item_data', private.player_link_marks((line -> 'item_data') - 'modifiers', open_links), 'conditions', worn);
end;
$$;
revoke execute on function private.made_line_shown(uuid, jsonb) from public, anon, authenticated;

-- 3. What lands -------------------------------------------------------------------------------------------------------------

-- As there, and: private.land_bought brings a line in by its face (grimoire.landed_face names that one line).
-- builds on: private.check_face from 20261122100000_k22_unidentified_face.sql
create or replace function private.check_face() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  told public.events;
begin
  new.identified := coalesce(new.identified, true);
  new.appears_as := coalesce(new.appears_as, '');
  new.noticed := coalesce(new.noticed, '');
  new.revealed_fields := coalesce(new.revealed_fields, '{}');
  if tg_op = 'UPDATE' and nullif(current_setting('grimoire.reverting', true), '') is not null
    and not (old.revealed_fields <@ new.revealed_fields) then
    select * into told from public.events e where e.id = current_setting('grimoire.reverting', true)::uuid;
    if told.type in ('inventory.tell', 'inventory.reveal') and told.target_id = new.id and exists (
      select 1 from public.events s
      where s.campaign_id = new.campaign_id and s.target_table = 'inventory_lines' and s.target_id = new.id
        and s.seq > told.seq and s.request_id is not null
        and s.before ? 'qty' and s.after ? 'qty' and (s.after ->> 'qty')::integer < (s.before ->> 'qty')::integer
        and exists (
          select 1 from public.events p
          where p.campaign_id = s.campaign_id and p.request_id = s.request_id and p.target_table = 'inventory_lines'
            and p.before is null and p.target_id is distinct from new.id)
    ) then
      raise exception 'Some of it was split off and handed on since, so what was told can''t be hidden again.';
    end if;
  end if;
  if (select auth.uid()) is null or private.is_gm(new.campaign_id)
    or nullif(current_setting('grimoire.reverting', true), '') is not null
    or nullif(current_setting('grimoire.splitting', true), '') is not null
    or (tg_op = 'INSERT' and coalesce(current_setting('grimoire.landed_face', true) = new.id::text, false)) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not new.identified or new.appears_as <> '' or new.noticed <> '' or cardinality(new.revealed_fields) > 0 then
      raise exception 'Only the GM changes what players see of an item.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.identified is distinct from old.identified or new.appears_as is distinct from old.appears_as
    or new.noticed is distinct from old.noticed or new.revealed_fields is distinct from old.revealed_fields then
    raise exception 'Only the GM changes what players see of an item.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- As there, but for what the GM wrote: it lands as players read it.
-- builds on: private.land_bought from 20270102001820_town_2264_services.sql
create or replace function private.land_bought(campaign uuid, actor uuid, item text, written jsonb, condition_id text, how_many integer, container uuid, equipped boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  entry public.library_entries;
  entry_all jsonb;
  made jsonb;
  worn jsonb := '[]'::jsonb;
  units integer;
  line uuid;
begin
  if coalesce(condition_id, '') <> '' then
    worn := private.with_modifiers(campaign, worn, jsonb_build_array(jsonb_build_object('id', condition_id)), false);
  end if;
  if written is null then
    select e.* into entry from private.town_items(campaign, array[item]) i join public.library_entries e on e.id = i.entry;
    entry_all := entry.data || coalesce((select h.data from public.library_entry_secrets h where h.id = entry.id), '{}'::jsonb);
    units := how_many * case when entry.data ->> 'bundle' ~ '^[1-9][0-9]{0,5}$' then (entry.data ->> 'bundle')::integer else 1 end;
    -- As Add item: only a plain thing that is not made ready joins a stack.
    if worn = '[]'::jsonb and not equipped and not entry_all ? 'modifiers' then
      line := public.join_added_line(campaign, actor, null, container, entry.id, units, null);
    end if;
  else
    units := how_many;
    made := private.made_line(campaign, written);
  end if;
  if line is null then
    line := gen_random_uuid();
    perform set_config('grimoire.conditions', line::text, true);
    perform set_config('grimoire.landed_face', line::text, true);
    insert into public.inventory_lines (id, campaign_id, actor_id, library_entry_id, name, category, weight_coin, slots, stack, item_data, qty,
      container_line_id, equipped, charges_hidden, how_got, conditions, identified, appears_as, noticed)
    values (
      line, campaign, actor, entry.id,
      coalesce(entry.name, made ->> 'name'), coalesce(made ->> 'category', ''),
      (made ->> 'weight_coin')::integer, (made ->> 'slots')::integer, coalesce((made ->> 'stack')::integer, 1), coalesce(made -> 'item_data', '{}'::jsonb),
      units, container, coalesce(equipped, false),
      -- A player's line gets this from private.guard_charges; the GM's device says it when it adds one.
      private.is_gm(campaign) and private.charges_hidden_for(campaign, coalesce(entry.data ->> 'category', made ->> 'category'), coalesce(entry.data, made -> 'item_data')),
      'found', worn, coalesce((made ->> 'identified')::boolean, true), coalesce(made ->> 'appears_as', ''), coalesce(made ->> 'noticed', '')
    );
    perform set_config('grimoire.conditions', '', true);
    perform set_config('grimoire.landed_face', '', true);
  end if;
  return line;
end;
$$;

-- 4. The commands -----------------------------------------------------------------------------------------------------------

-- As there, for both kinds.
-- builds on: private.shop_ask_for from 20270102001880_town_2261_orders.sql
create or replace function private.shop_ask_for(ask uuid, gm_only boolean) returns public.requests
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  select * into found from public.requests r where r.id = ask and r.kind in ('shopAsk', 'shopAskWords');
  if found.id is null or not (private.is_gm(found.campaign_id) or (not gm_only and private.is_member(found.campaign_id) and exists (
    select 1 from public.actors a
    where a.id = found.actor_id and a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and a.approval = 'approved' and a.status = 'active'
  ))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into found from public.requests r where r.id = ask for update;
  return found;
end;
$$;

-- As there; a thing that was asked for in words has the name of the answer, and none before it.
-- builds on: private.begin_shop_step from 20270102001880_town_2261_orders.sql
create or replace function private.begin_shop_step(ask public.requests, command text, step text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.begin_coin_action(command);
  perform set_config('grimoire.event_reason', jsonb_build_object('asked', jsonb_build_object('who', ask.actor_id, 'name', coalesce(ask.prompt -> 'name', ask.answer -> 'name'), 'count', ask.prompt -> 'count',
    'sum', ask.answer -> 'price', 'days', ask.answer -> 'days', 'step', step))::text, true);
end;
$$;

-- The player of `actor` asks the shop at `entry_key` for a thing in their own `words`, 1 to 500 characters. Answers the ask;
-- the same request twice asks once. A shop that the player can't read is not there (L15).
-- no-canary: its only answer is the id of the asker's own request.
create function public.ask_town_shop_in_words(campaign uuid, actor uuid, entry_key text, words text) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  tw public.places;
  spot text;
  called text;
  made public.requests;
begin
  if who.owner_type is distinct from 'user' or who.owner_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- First the wait for a copy of this call, then the look, on its own: one statement would read what stood before the wait.
  before_now := private.request_targets('requests');
  select r.* into made from public.requests r where r.id = any (before_now) and r.campaign_id = campaign and r.actor_id = actor and r.kind = 'shopAskWords';
  if made.id is not null then
    return made.id;
  end if;
  words := private.stock_trim(coalesce(words, ''));
  if char_length(words) not between 1 and 500 then
    raise exception 'Write what you ask for, in 1 to 500 characters.';
  end if;
  select w.spot into spot from private.town_where(campaign, actor) w;
  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  if tw.id is not null then
    select n.name into called from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = ask_town_shop_in_words.entry_key and n.listed and n.shop limit 1;
  end if;
  if called is null then
    raise exception 'That shop isn''t open here.';
  elsif not starts_with(entry_key, 'service:') and spot is distinct from entry_key then
    raise exception '% isn''t at that shop.', who.name;
  end if;
  made.id := gen_random_uuid();
  made.actor_id := actor;
  made.prompt := '{"count": 1}'::jsonb;
  perform private.begin_shop_step(made, 'shop.ask', 'ask');
  insert into public.requests (id, campaign_id, group_number, requester_id, actor_id, kind, direction, text, prompt)
  values (made.id, campaign, (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1),
    who.owner_user_id, actor, 'shopAskWords', 'playerAsks', words, made.prompt);
  insert into private.shop_asks (id, town_id, entry_key, shop_name, trade, make, make_name, ref, item)
  values (made.id, tw.id, entry_key, called, '', '', '', '', '');
  perform private.end_coin_action();
  return made.id;
end;
$$;
revoke execute on function public.ask_town_shop_in_words(uuid, uuid, text, text) from public, anon;
grant execute on function public.ask_town_shop_in_words(uuid, uuid, text, text) to authenticated, service_role;

-- As there, and: what was asked for in words needs the thing (`made`, as the Pack tab's form makes it) with its price.
-- no-canary: the GM's alone; it answers the id that it was given.
drop function public.answer_shop_ask(uuid, jsonb, integer, integer);
-- builds on: public.answer_shop_ask from 20270102001880_town_2261_orders.sql
create function public.answer_shop_ask(ask uuid, price jsonb, days integer default 0, seen_version integer default null, made jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  worths jsonb;
  thing jsonb;
  kept uuid;
begin
  perform private.hold_request();
  found := private.shop_ask_for(ask, true);
  if private.repeated_request('requests', ask) then
    return ask;
  end if;
  if found.reply is not null then
    raise exception 'The player has answered already.';
  elsif not private.shop_ask_open(found) then
    raise exception 'Nobody asks for that any more.';
  elsif seen_version is not null and seen_version <> found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  price := nullif(price, 'null'::jsonb);
  if price is not null then
    worths := private.campaign_coin_worths(found.campaign_id);
    if not private.is_coin_map(price) or price = '{}'::jsonb or exists (select 1 from jsonb_object_keys(price) c where not worths ? c) then
      raise exception 'Write the price in whole coins.';
    elsif days is null or days not between 0 and 999 then
      raise exception 'The days are a whole number from 0 to 999.';
    end if;
  end if;
  made := nullif(made, 'null'::jsonb);
  if made is not null and (found.kind <> 'shopAskWords' or price is null) then
    raise exception 'That needs no item of your own.';
  elsif found.kind = 'shopAskWords' and price is not null then
    if made is null or jsonb_typeof(made) <> 'object' or jsonb_typeof(made -> 'name') is distinct from 'string'
      or length(private.stock_trim(made ->> 'name')) not between 1 and 200 then
      raise exception 'The item needs a name.';
    elsif length(made::text) > 20000 then
      raise exception 'That item is too long.';
    end if;
    thing := private.made_line_shown(found.campaign_id, made);
    kept := gen_random_uuid();
    insert into private.shop_made (id, ask, made, shown) values (kept, ask, made, thing);
  end if;
  found.answer := jsonb_build_object('kind', found.kind, 'price', price, 'days', case when price is not null then days end)
    || case when kept is not null then jsonb_build_object('made', kept, 'name', left(private.plain_link_text(thing ->> 'name'), 120)) else '{}'::jsonb end;
  perform private.begin_shop_step(found, 'shop.answer', 'answer');
  update public.requests r set status = 'answered', answer = found.answer, answered_by = (select auth.uid()), answered_at = now() where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.answer_shop_ask(uuid, jsonb, integer, integer, jsonb) from public, anon;
grant execute on function public.answer_shop_ask(uuid, jsonb, integer, integer, jsonb) to authenticated, service_role;

-- As there, and: what the GM made for the answer lands.
-- no-canary: its only answer is the id of the buyer's own line.
-- builds on: public.buy_shop_ask from 20270102001880_town_2261_orders.sql
create or replace function public.buy_shop_ask(ask uuid, seen_price jsonb, container uuid default null, equipped boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  who public.actors;
  asked private.shop_asks;
  written jsonb;
  before_now uuid[];
  purse uuid;
  price jsonb;
  line uuid;
begin
  before_now := private.request_targets('inventory_lines');
  -- The purse, then the ask: the order of its Undo.
  select p.id into purse from public.requests r join public.purses p on p.actor_id = r.actor_id
  where r.id = ask and r.kind in ('shopAsk', 'shopAskWords') and private.town_request_for_me(r.campaign_id, r.actor_id);
  perform private.lock_purses(array[purse]);
  found := private.shop_ask_for(ask, false);
  who := private.inn_guest(found.campaign_id, found.actor_id);
  if cardinality(before_now) > 0 and private.repeated_request('requests', ask) then
    return before_now[1];
  end if;
  select * into asked from private.shop_asks s where s.id = ask;
  -- What the GM wrote into the shop, or made for this answer. What was offered by its face comes by its face, whatever the
  -- setting's rules say of such things by now.
  written := asked.written || case when asked.true_name is not null then '{"identified": false}'::jsonb else '{}'::jsonb end;
  if found.kind = 'shopAskWords' then
    select m.made || jsonb_build_object('identified', m.shown -> 'identified') into written from private.shop_made m where m.ask = found.id and m.id::text = found.answer ->> 'made';
  end if;
  price := nullif(found.answer -> 'price', 'null'::jsonb);
  if not private.shop_ask_open(found) then
    raise exception 'That was closed already. You paid nothing.';
  elsif price is null then
    raise exception 'Your GM names the price of this. You paid nothing.' using errcode = 'GR426', detail = '{"price": null}';
  elsif price is distinct from seen_price then
    raise exception 'The price is different now. You paid nothing.' using errcode = 'GR426', detail = jsonb_build_object('price', price)::text;
  elsif found.reply is null and (found.answer ->> 'days')::integer > 0 then
    raise exception 'Order this first. You paid nothing.';
  elsif found.ready_seconds > private.clock_now(found.campaign_id) then
    raise exception 'It isn''t ready yet. You paid nothing.';
  elsif not private.at_shop_ask(found.campaign_id, who.id, asked) then
    raise exception '% isn''t at that shop.', who.name;
  elsif written is null and not exists (select 1 from private.town_items(found.campaign_id, array[asked.item])) then
    raise exception 'That isn''t there any more. You paid nothing.' using errcode = 'GR427';
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('shop.buy');
  perform set_config('grimoire.event_reason', jsonb_build_object('bought', jsonb_build_object('who', who.id, 'count', found.prompt -> 'count', 'name', coalesce(found.prompt -> 'name', found.answer -> 'name'), 'sum', price))::text, true);
  perform private.pay_price(purse, price);
  line := private.land_bought(found.campaign_id, who.id, asked.item, written, asked.condition_id, (found.prompt ->> 'count')::integer, container, equipped);
  update public.requests r set reply = 'accept', replied_at = coalesce(r.replied_at, now()),
    ready_seconds = coalesce(r.ready_seconds, private.clock_now(r.campaign_id)), closed = 'bought' where r.id = ask;
  perform private.end_coin_action();
  return line;
end;
$$;

-- 5. The reads --------------------------------------------------------------------------------------------------------------

-- As there, and, of an ask in words: `words`, its player's own, and `thing`, what the GM made, as the line of a pack would
-- have it (private.made_line_shown). Its `name` is null until there is one.
-- builds on: private.shop_asks_read from 20270102001880_town_2261_orders.sql
create or replace function private.shop_asks_read(campaign uuid, reader uuid, only_actor uuid, only_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  now_at bigint;
begin
  -- Most of the time there is none, and this runs at each change.
  if not exists (
    select 1 from public.actors a join public.requests r on r.actor_id = a.id and r.kind in ('shopAsk', 'shopAskWords') and not r.undone and r.closed is null
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
  ) then
    return '[]'::jsonb;
  end if;
  now_at := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = shop_asks_read.campaign), 0);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'key', n.entry_key, 'shop', n.name,
      'trade', case when n.entry_key is not null then s.trade end, 'ref', case when n.entry_key is not null then s.ref end,
      'make', case when m.open then jsonb_build_object('id', s.make, 'name', s.make_name) end,
      'name', coalesce(r.prompt -> 'name', r.answer -> 'name'), 'words', case when r.kind = 'shopAskWords' then r.text end,
      'thing', (select g.shown from private.shop_made g where g.ask = r.id and g.id::text = r.answer ->> 'made'), 'count', r.prompt -> 'count', 'state', t.state, 'price', nullif(r.answer -> 'price', 'null'::jsonb),
      'days', nullif(r.answer -> 'days', 'null'::jsonb), 'ready_at', t.ready_at, 'ready', coalesce(t.ready_at <= now_at, false),
      'here', private.at_shop_ask(r.campaign_id, r.actor_id, s)) order by r.created_at, r.id)
    from public.actors a
    join public.requests r on r.actor_id = a.id and r.kind in ('shopAsk', 'shopAskWords') and private.shop_ask_open(r)
    join private.shop_asks s on s.id = r.id
    cross join lateral private.town_where(a.campaign_id, a.id) w
    join public.places tw on tw.id = w.town and tw.id = s.town_id
    cross join lateral (select private.town_key_now(tw, s.entry_key) as key) k
    left join lateral (
      select o.entry_key, o.name from private.town_names_to(tw, reader) o where o.entry_key = k.key and o.listed and o.shop limit 1
    ) n on true
    cross join lateral (select n.entry_key is not null and s.make <> '' and exists (
      select 1 from public.town_shop_marks o
      where o.campaign_id = r.campaign_id and o.town_id = tw.id and o.shop = private.town_seller(tw, k.key) and o.trade = s.trade and o.make = s.make
        and o.what = 'shown' and o.value = 'true'::jsonb and not o.undone
    ) as open) m
    cross join lateral (select
      case when r.status = 'waiting' then 'waiting' when r.reply = 'accept' then 'order' when coalesce(r.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then 'notAvailable' else 'offer' end as state,
      coalesce(r.ready_seconds, private.shop_ready_at(r.campaign_id, now_at, (r.answer ->> 'days')::integer)) as ready_at) t
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and (only_actor is null or a.id = only_actor) and (only_key is null or n.entry_key = only_key)
  ), '[]'::jsonb);
end;
$$;

-- As there, and: `words` and `thing`, as its player reads them, and `made`, the thing as the GM made it.
-- builds on: public.shop_asks_for_gm from 20270102001880_town_2261_orders.sql
create or replace function public.shop_asks_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  now_at bigint;
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  now_at := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = shop_asks_for_gm.campaign), 0);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'town_id', s.town_id, 'key', k.key, 'shop', s.shop_name,
      'trade', s.trade, 'ref', s.ref, 'make', case when s.make <> '' then jsonb_build_object('id', s.make, 'name', s.make_name) end,
      'name', coalesce(r.prompt -> 'name', r.answer -> 'name'), 'words', case when r.kind = 'shopAskWords' then r.text end, 'thing', g.shown, 'made', g.made,
      'count', r.prompt -> 'count', 'item', s.item, 'true_name', coalesce(s.true_name, case when g.shown -> 'identified' = 'false'::jsonb then private.plain_link_text(g.made ->> 'name') end),
      'special_work', coalesce(now_there.special_work, ''),
      'usual', (select jsonb_object_agg(c.key, c.value::numeric * (r.prompt ->> 'count')::integer) from jsonb_each_text(now_there.price) c),
      'state', t.state, 'price', nullif(r.answer -> 'price', 'null'::jsonb), 'days', nullif(r.answer -> 'days', 'null'::jsonb),
      'ready_at', t.ready_at, 'ready', coalesce(t.ready_at <= now_at, false)) order by r.created_at, r.id)
    from public.requests r
    join private.shop_asks s on s.id = r.id
    left join private.shop_made g on g.ask = r.id and g.id::text = r.answer ->> 'made'
    join public.actors a on a.id = r.actor_id and a.approval = 'approved' and a.status = 'active'
    join public.places tw on tw.id = s.town_id
    cross join lateral (select private.town_key_now(tw, s.entry_key) as key) k
    left join lateral (
      select g.value ->> 'special_work' as special_work, case when jsonb_typeof(o.value -> 'price') = 'object' then o.value -> 'price' else '{}'::jsonb end as price
      from jsonb_array_elements(private.town_shop(campaign, tw.id, private.town_seller(tw, k.key), s.item) -> 'trades') g(value)
      left join lateral jsonb_array_elements(g.value -> 'rows') o(value) on o.value ->> 'make' = s.make and o.value ->> 'item' = s.item
      where g.value ->> 'id' = s.trade limit 1
    ) now_there on true
    cross join lateral (select
      case when r.status = 'waiting' then 'waiting' when r.reply = 'accept' then 'order' when coalesce(r.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then 'notAvailable' else 'offer' end as state,
      coalesce(r.ready_seconds, private.shop_ready_at(r.campaign_id, now_at, (r.answer ->> 'days')::integer)) as ready_at) t
    where r.campaign_id = campaign and r.kind in ('shopAsk', 'shopAskWords') and private.shop_ask_open(r)
  ), '[]'::jsonb);
end;
$$;
