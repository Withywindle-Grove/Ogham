-- A player asks for a service of a town that has no one price, or for one in their own words, and the GM names the price
-- (#2680; docs/specs/town.md, TWN9; L7, L8, L15; twn-85).
--   1. A kind of request of a town, `serviceAsk`. Its text is the player's own words, or empty for a line of the list. Its
--      steps: waiting; answered with a price, or not available; then left (`reply` decline), or paid (`reply` accept and
--      `closed` paid, in one step). There are no days: a service is done when it is paid. The rules of the steps are those of
--      an ask to sell (private.request_rules_shop_sell).
--      private.service_asks: where it was asked, and what the line does. WHO MAY READ IT: nobody; the functions of 4 take
--      their own parts out of it.
--   2. The commands: service.ask, service.answer and service.drop. A line that the player can't read is not there, and the
--      refusal never says more (L15).
--   3. The agreed price is paid as the list's own: service.pay (public.pay_service_ask); shop.buy for a line that sells a
--      thing (public.buy_service_ask); service.leaveItem for one that works on an item (public.leave_for_service_ask). Each
--      closes the ask in the same step, and its Undo opens it again. What the place offers by now changes nothing.
--   4. The reads: a part of the services' own read and of the Scene's town for the player; public.service_asks_for_gm, and
--      the requests of the GM's Scene.
-- builds on (calls, replaces nothing): private.town_where, private.town_names_to, private.town_service_rows,
-- private.inn_guest, private.pay_service, private.land_bought, private.at_left_item, private.shop_ask_open,
-- private.begin_shop_step.
-- Replaces six functions (same signatures, settings and rights): private.is_town_request, private.shop_ask_said,
-- private.town_part_orders, public.town_services_for_players, public.leave_at_town_service (its body is now
-- private.leave_for_service), private.undo_left_item. Makes three checks of public.requests again, each wider. Drops, renames
-- and deletes no data; changes no row.
-- Codes for the app, as a service has them: GR425 too little coin, GR426 another price, or none; GR427 what is not there now;
-- GR409 the ask changed.

-- 1. The kind, and its rules ----------------------------------------------------------------------------------------------

-- builds on: private.is_town_request from 20270102001970_town_2263_sell.sql
create or replace function private.is_town_request(kind text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(kind in ('shopAsk', 'shopAskWords', 'shopSell', 'serviceAsk'), false); $$;

alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check
  check (kind in ('describe', 'escapeRoll', 'secretActivity', 'buy', 'sell', 'lodging', 'askGm', 'moveOn', 'training', 'shopAsk', 'shopAskWords', 'shopSell', 'serviceAsk')) not valid;
alter table public.requests drop constraint requests_closed_check;
alter table public.requests add constraint requests_closed_check check (closed in ('bought', 'cancelled', 'sold', 'paid'));
alter table public.requests drop constraint requests_town_steps;
alter table public.requests add constraint requests_town_steps
  check ((ready_seconds is null and closed is null) or (kind in ('shopAsk', 'shopAskWords') and closed is distinct from 'sold' and closed is distinct from 'paid')
    or (kind = 'shopSell' and ready_seconds is null and closed = 'sold') or (kind = 'serviceAsk' and ready_seconds is null and closed = 'paid'));
comment on column public.requests.closed is 'An ask at a shop of a town: bought, or cancelled after it was ordered (#2261); a thing offered to a shop: sold (#2263); an ask for a service: paid (#2680). Null while it is open.';
create index requests_service_asks on public.requests (actor_id) where kind = 'serviceAsk' and not undone and closed is null;

create function private.request_rules_service_ask(was public.requests, said public.requests) returns public.requests
language sql stable security definer set search_path = '' as $$ select r.* from private.request_rules_shop_sell(was, said) r; $$;
revoke execute on function private.request_rules_service_ask(public.requests, public.requests) from public, anon, authenticated;

create table private.service_asks (
  id uuid primary key references public.requests (id) on delete cascade,
  -- The settlement, the place's row there (a key of private.town_names, by the id it had then), and its name then.
  town_id uuid not null references public.places (id) on delete cascade,
  entry_key text not null,
  place_name text not null,
  -- The line (ServiceRow.ref); '' for the player's own words.
  ref text not null,
  -- The item that the line sells, when it sells one; and whether it works on an item handed over.
  item text,
  on_item boolean not null
);
create index service_asks_town on private.service_asks (town_id);
comment on table private.service_asks is 'Where a player asked for a service of a town (#2680), one row beside its request. Nobody reads it: the place or the line may be shut to players since.';
revoke all on private.service_asks from public, anon, authenticated;

insert into public.logged_commands (name, level, gm_only) values
  ('service.ask', 'simple', false), ('service.answer', 'simple', true), ('service.drop', 'simple', false);
insert into public.undoable_makings (name) values ('service.ask');

-- 2. The commands ---------------------------------------------------------------------------------------------------------

-- An ask for a service in a campaign of the person asking, for the GM, or also for its character's player. Locked.
create function private.service_ask_for(ask uuid, gm_only boolean) returns public.requests
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  select * into found from public.requests r where r.id = ask and r.kind = 'serviceAsk';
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
revoke execute on function private.service_ask_for(uuid, boolean) from public, anon, authenticated;

-- The player of `actor` asks, at the services behind `entry_key`, for the line `ref` that has no one price, or for a service in
-- their own `words`, 1 to 500 characters: one of the two. What they can't read there is not there, in one refusal (L15).
-- Answers the ask; the same request twice asks once.
-- no-canary: its only answer is the id of the asker's own request.
create function public.ask_town_service(campaign uuid, actor uuid, entry_key text, ref text default null, words text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  tw public.places;
  open_here jsonb;
  line jsonb;
  made public.requests;
begin
  if who.owner_type is distinct from 'user' or who.owner_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- First the wait for a copy of this call, then the look, on its own: one statement would read what stood before the wait.
  before_now := private.request_targets('requests');
  select r.* into made from public.requests r where r.id = any (before_now) and r.campaign_id = campaign and r.actor_id = actor and r.kind = 'serviceAsk';
  if made.id is not null then
    return made.id;
  end if;
  words := private.stock_trim(coalesce(words, ''));
  if ref is null and char_length(words) not between 1 and 500 then
    raise exception 'Write what you ask for, in 1 to 500 characters.';
  elsif ref is not null and words <> '' then
    raise exception 'Ask for a service of the list, or in your own words.';
  end if;
  -- What the player reads there is all that they can ask for.
  open_here := public.town_services_for_players(campaign, actor, entry_key);
  if ref is not null then
    select r.value into line from jsonb_array_elements(open_here -> 'rows') r(value) where r.value ->> 'ref' = ref;
  end if;
  if open_here is null or (ref is not null and line is null) then
    raise exception 'That isn''t here now.' using errcode = 'GR427';
  elsif line -> 'price' <> 'null'::jsonb then
    raise exception 'This has a price. You can pay for it now.';
  end if;
  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  made.id := gen_random_uuid();
  made.actor_id := actor;
  made.prompt := jsonb_strip_nulls(jsonb_build_object('name', left(line ->> 'name', 120), 'count', 1));
  perform private.begin_shop_step(made, 'service.ask', 'ask');
  insert into public.requests (id, campaign_id, group_number, requester_id, actor_id, kind, direction, text, prompt)
  values (made.id, campaign, (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1),
    who.owner_user_id, actor, 'serviceAsk', 'playerAsks', words, made.prompt);
  insert into private.service_asks (id, town_id, entry_key, place_name, ref, item, on_item)
  values (made.id, tw.id, entry_key, open_here ->> 'name', coalesce(ref, ''),
    case when line -> 'thing' = 'true'::jsonb then (
      select r.value ->> 'item' from jsonb_array_elements(private.town_service_rows(tw, entry_key) -> 'rows') r(value) where r.value ->> 'ref' = ref
    ) end, coalesce((line ->> 'on_item')::boolean, false));
  perform private.end_coin_action();
  return made.id;
end;
$$;
revoke execute on function public.ask_town_service(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.ask_town_service(uuid, uuid, text, text, text) to authenticated, service_role;

-- The GM answers: a `price`, 0 for free; or null: not available. Another answer takes the place of the first until the player
-- has answered it.
-- no-canary: the GM's alone; it answers the id that it was given.
create function public.answer_service_ask(ask uuid, price jsonb, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  worths jsonb;
begin
  perform private.hold_request();
  found := private.service_ask_for(ask, true);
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
    end if;
  end if;
  found.answer := jsonb_build_object('kind', 'serviceAsk', 'price', price);
  perform private.begin_shop_step(found, 'service.answer', 'answer');
  update public.requests r set status = 'answered', answer = found.answer, answered_by = (select auth.uid()), answered_at = now() where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.answer_service_ask(uuid, jsonb, integer) from public, anon;
grant execute on function public.answer_service_ask(uuid, jsonb, integer) to authenticated, service_role;

-- What was read is let go: an ask that waits is taken back; an offer (or Not available) is left.
-- no-canary: it answers the id that it was given.
create function public.drop_service_ask(ask uuid, seen_version integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  perform private.hold_request();
  found := private.service_ask_for(ask, false);
  if private.repeated_request('requests', ask) then
    return ask;
  end if;
  if seen_version is distinct from found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  elsif not private.shop_ask_open(found) then
    raise exception 'That was closed already.';
  end if;
  perform private.begin_shop_step(found, 'service.drop', case when found.status = 'waiting' then 'takeBack' else 'leave' end);
  update public.requests r set
    status = case when r.status = 'waiting' then 'withdrawn' else r.status end,
    reply = case when r.status = 'answered' then 'decline' end,
    replied_at = case when r.status = 'answered' then now() end
  where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.drop_service_ask(uuid, integer) from public, anon;
grant execute on function public.drop_service_ask(uuid, integer) to authenticated, service_role;

-- 3. The agreed price is paid ---------------------------------------------------------------------------------------------

-- The ask, locked after its character's purse (the order of the Undo of a payment), for the GM or its player.
create function private.service_ask_to_pay(ask uuid) returns public.requests
language plpgsql security definer set search_path = '' as $$
begin
  perform private.lock_purses(array(
    select p.id from public.requests r join public.purses p on p.actor_id = r.actor_id
    where r.id = service_ask_to_pay.ask and r.kind = 'serviceAsk' and private.town_request_for_me(r.campaign_id, r.actor_id)
  ));
  return private.service_ask_for(service_ask_to_pay.ask, false);
end;
$$;
revoke execute on function private.service_ask_to_pay(uuid) from public, anon, authenticated;

-- Where it was asked, when the ask is open, `who` stands there, and it is paid this `way` (`service`, `thing` or `item`). The
-- price is private.pay_service's to check.
create function private.service_ask_due(the_ask public.requests, who public.actors, way text) returns private.service_asks
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  asked private.service_asks;
begin
  select * into asked from private.service_asks s where s.id = the_ask.id;
  if not private.shop_ask_open(the_ask) then
    raise exception 'That was closed already. You paid nothing.';
  elsif way <> (case when asked.on_item then 'item' when asked.item is not null then 'thing' else 'service' end) then
    raise exception '%', case when asked.on_item then 'This works on an item. Pick the item to leave. You paid nothing.' else 'This service takes no item. You paid nothing.' end;
  elsif not private.at_left_item(jsonb_populate_record(null::public.town_left_items,
    jsonb_build_object('campaign_id', the_ask.campaign_id, 'actor_id', who.id, 'town_id', asked.town_id, 'place_key', asked.entry_key))) then
    raise exception '% isn''t at that place.', who.name;
  end if;
  return asked;
end;
$$;
revoke execute on function private.service_ask_due(public.requests, public.actors, text) from public, anon, authenticated;

-- A service that was asked for is paid at the agreed price (`seen_price`, as it was read), and closed in the same step.
-- Answers the ask, for a free one moves no coin; the same request twice pays once.
-- no-canary: it answers the id that it was given, and a refusal holds a price that they may read.
create function public.pay_service_ask(ask uuid, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  who public.actors;
begin
  perform private.hold_request();
  found := private.service_ask_to_pay(ask);
  who := private.inn_guest(found.campaign_id, found.actor_id);
  if private.repeated_request('requests', ask) then
    return ask;
  end if;
  perform private.service_ask_due(found, who, 'service');
  perform private.pay_service(who.id, 'service.pay', found.answer -> 'price', seen_price, 1, jsonb_build_object('name', coalesce(found.prompt ->> 'name', '')));
  update public.requests r set reply = 'accept', replied_at = now(), closed = 'paid' where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.pay_service_ask(uuid, jsonb) from public, anon;
grant execute on function public.pay_service_ask(uuid, jsonb) to authenticated, service_role;

-- The same for a line that sells a thing: a purchase in all, as public.buy_service_thing. Answers the line of the pack.
-- no-canary: its only answer is the id of the buyer's own line, and a refusal holds a price that they may read.
create function public.buy_service_ask(ask uuid, seen_price jsonb, container uuid default null, equipped boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  before_now uuid[];
  found public.requests;
  who public.actors;
  asked private.service_asks;
  landed uuid;
begin
  before_now := private.request_targets('inventory_lines');
  found := private.service_ask_to_pay(ask);
  who := private.inn_guest(found.campaign_id, found.actor_id);
  if cardinality(before_now) > 0 and private.repeated_request('requests', ask) then
    return before_now[1];
  end if;
  asked := private.service_ask_due(found, who, 'thing');
  if not exists (select 1 from private.town_items(found.campaign_id, array[asked.item])) then
    raise exception 'That isn''t there any more. You paid nothing.' using errcode = 'GR427';
  end if;
  perform private.pay_service(who.id, 'shop.buy', found.answer -> 'price', seen_price, 1, jsonb_build_object('name', found.prompt ->> 'name'));
  landed := private.land_bought(found.campaign_id, who.id, asked.item, null, null, 1, container, equipped);
  update public.requests r set reply = 'accept', replied_at = now(), closed = 'paid' where r.id = ask;
  perform private.end_coin_action();
  return landed;
end;
$$;
revoke execute on function public.buy_service_ask(uuid, jsonb, uuid, boolean) from public, anon;
grant execute on function public.buy_service_ask(uuid, jsonb, uuid, boolean) to authenticated, service_role;

-- `who` pays for a service on an item (`service`: its name and its price) and leaves the item `line` at `entry_key`; of a stack,
-- one. Answers the row. The caller asks who may, and ends the coin action. It is the body that public.leave_at_town_service had.
create function private.leave_for_service(who public.actors, town uuid, entry_key text, ref text, service jsonb, line uuid, seen_price jsonb, seen_version integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  thing public.inventory_lines;
  made public.town_left_items;
begin
  -- The purse, then the item: the order of public.character_dies.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = who.id));
  select l.* into thing from public.inventory_lines l where l.id = line and l.campaign_id = who.campaign_id for update;
  if thing.id is null or thing.actor_id is distinct from who.id or thing.approval <> 'approved' or thing.qty < 1 then
    raise exception 'That item isn''t there any more. You paid nothing.';
  elsif seen_version is not null and seen_version <> thing.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  elsif exists (select 1 from public.inventory_lines l where l.container_line_id = thing.id) then
    raise exception 'There are things in it. Take them out first. You paid nothing.';
  elsif exists (select 1 from public.character_lights c where c.line_id = thing.id and c.lit_at is not null) then
    raise exception 'It''s lit. Put it out first. You paid nothing.';
  end if;

  made.actor_id := who.id;
  made.service := left(service ->> 'name', 200);
  perform private.pay_service(who.id, 'service.leaveItem', service -> 'price', seen_price, 1,
    jsonb_build_object('name', left(service ->> 'name', 120)) || (private.left_item_said(made, thing.name)::jsonb));
  insert into public.town_left_items (campaign_id, actor_id, town_id, place_key, service_ref, service, price, left_seconds, created_by)
  values (who.campaign_id, who.id, town, entry_key, ref, made.service,
    (select coalesce(jsonb_object_agg(c.key, c.value), '{}'::jsonb) from jsonb_each(service -> 'price') c where (c.value #>> '{}')::numeric > 0),
    private.clock_now(who.campaign_id), (select auth.uid()))
  returning * into made;
  insert into public.town_left_answers (id, campaign_id) values (made.id, who.campaign_id);
  perform set_config('grimoire.left_item', made.id::text, true);
  if thing.qty > 1 then
    perform public.split_inventory_line(thing.id, 1);
  else
    update public.inventory_lines l set actor_id = null, container_line_id = null, equipped = false, left_item_id = made.id where l.id = thing.id;
  end if;
  perform set_config('grimoire.left_item', '', true);
  return made.id;
end;
$$;
revoke execute on function private.leave_for_service(public.actors, uuid, text, text, jsonb, uuid, jsonb, integer) from public, anon, authenticated;

-- As there; the leaving is the function's above.
-- no-canary: its only answer is the id of the new row, and a refusal holds a price that they may read.
-- builds on: public.leave_at_town_service from 20270102001850_town_2265_left_items.sql
create or replace function public.leave_at_town_service(campaign uuid, actor uuid, entry_key text, ref text, line uuid, seen_price jsonb, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  service jsonb;
  made uuid;
begin
  before_now := private.request_targets('town_left_items');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  service := private.service_row_for(campaign, actor, entry_key, ref, false);
  if service -> 'on_item' is distinct from 'true'::jsonb then
    raise exception 'This service takes no item. You paid nothing.';
  end if;
  made := private.leave_for_service(who, (select w.town from private.town_where(campaign, actor) w), entry_key, ref, service, line, seen_price, seen_version);
  perform private.end_coin_action();
  perform private.left_item_told(campaign, actor);
  return made;
end;
$$;

-- The same for a service on an item that was asked for, at the agreed price; the ask is closed in the same step.
-- no-canary: its only answer is the id of the new row, and a refusal holds a price that they may read.
create function public.leave_for_service_ask(ask uuid, line uuid, seen_price jsonb, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  before_now uuid[];
  found public.requests;
  who public.actors;
  asked private.service_asks;
  made uuid;
begin
  before_now := private.request_targets('town_left_items');
  found := private.service_ask_to_pay(ask);
  who := private.inn_guest(found.campaign_id, found.actor_id);
  if cardinality(before_now) > 0 and private.repeated_request('requests', ask) then
    return before_now[1];
  end if;
  asked := private.service_ask_due(found, who, 'item');
  made := private.leave_for_service(who, asked.town_id, asked.entry_key, asked.ref, jsonb_build_object('name', found.prompt ->> 'name', 'price', found.answer -> 'price'), line, seen_price, seen_version);
  update public.requests r set reply = 'accept', replied_at = now(), closed = 'paid' where r.id = ask;
  perform private.end_coin_action();
  return made;
end;
$$;
revoke execute on function public.leave_for_service_ask(uuid, uuid, jsonb, integer) from public, anon;
grant execute on function public.leave_for_service_ask(uuid, uuid, jsonb, integer) to authenticated, service_role;

-- As there, and: an ask that was closed by leaving the item is open again.
-- builds on: private.undo_left_item from 20270102001850_town_2265_left_items.sql
create or replace function private.undo_left_item(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  item public.town_left_items;
  lines uuid[];
  change public.events;
  now_row jsonb;
  was public.inventory_lines;
  words_alone boolean := true;
  to_stash boolean := false;
begin
  select * into picked from public.events e where e.id = event_id;
  select t.* into item from public.town_left_items t
  join public.events e on e.target_id = t.id and e.target_table in ('town_left_items', 'town_left_answers')
  where e.campaign_id = picked.campaign_id and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id))
  limit 1;
  if item.id is null or not (private.is_gm(picked.campaign_id) or (
    private.is_member(picked.campaign_id) and picked.actor_user_id = (select auth.uid()) and exists (
      select 1 from public.actors a where a.id = item.actor_id and a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and a.approval = 'approved'
    )
  )) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  elsif picked.reverts_event_id is not null then
    raise exception 'That Undo can''t be undone. Do it again instead.';
  end if;
  select array_agg(e.id order by e.seq desc) into lines from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id and e.reverts_event_id is null;

  -- Locked in the order of the commands: the purse, the row, the lines.
  perform private.lock_purses(array(select e.target_id from public.events e where e.id = any (lines) and e.target_table = 'purses'));
  select * into item from public.town_left_items t where t.id = item.id for update;
  perform 1 from public.requests r where r.id in (select e.target_id from public.events e where e.id = any (lines) and e.target_table = 'requests') for update;
  perform 1 from public.inventory_lines l
  where l.id in (select e.target_id from public.events e where e.id = any (lines) and e.target_table = 'inventory_lines') order by l.id for update;
  if exists (select 1 from public.events r where r.reverts_event_id = any (lines)) then
    raise exception 'That was already undone.';
  end if;
  for change in select * from public.events e where e.id = any (lines) loop
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', change.target_table) into now_row using change.target_id;
    if now_row is null or item.undone
      or exists (select 1 from jsonb_each(change.after) a where a.key not in ('updated_at', 'created_at', 'created_by') and now_row -> a.key is distinct from a.value)
      or (change.target_table = 'inventory_lines' and (
        exists (select 1 from public.inventory_lines c where c.container_line_id = change.target_id)
        or exists (select 1 from public.character_lights c where c.line_id = change.target_id and c.lit_at is not null)
        or exists (
          select 1 from public.events e
          where e.campaign_id = change.campaign_id and e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = change.target_id
            and e.seq > change.seq and not (e.id = any (lines)) and e.reverts_event_id is null and not private.event_undone(e.id)
        )
      ))
      or (picked.type = 'service.setReady' and item.ended_by is not null) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
    words_alone := words_alone and change.target_table = 'town_left_answers';
    to_stash := to_stash or change.after ->> 'location_id' is not null;
  end loop;

  if not words_alone then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'event.undo', true),
    set_config('grimoire.left_item', item.id::text, true);
  for change in select * from public.events e where e.id = any (lines) order by e.seq desc loop
    perform set_config('grimoire.reverting', change.id::text, true);
    if change.target_table = 'town_left_answers' then
      perform private.write_left_answer(item, change.before ->> 'answer');
    elsif change.target_table = 'inventory_lines' and change.before is null then
      delete from public.inventory_lines l where l.id = change.target_id;
    elsif change.target_table = 'inventory_lines' then
      select r.* into was from public.inventory_lines l cross join lateral jsonb_populate_record(l, change.before) r where l.id = change.target_id;
      -- The bag it was in is no longer there.
      if was.container_line_id is not null and not exists (
        select 1 from public.inventory_lines c where c.id = was.container_line_id and c.actor_id is not distinct from was.actor_id and c.location_id is not distinct from was.location_id
      ) then
        raise exception 'That''s changed since. Undo the later change first.';
      end if;
      update public.inventory_lines l set actor_id = was.actor_id, location_id = was.location_id, left_item_id = was.left_item_id, container_line_id = was.container_line_id,
        equipped = was.equipped, mode_id = was.mode_id, qty = was.qty
      where l.id = change.target_id;
    elsif change.target_table = 'purses' then
      update public.purses p set coins = change.before -> 'coins' where p.id = change.target_id;
    elsif change.target_table = 'requests' then
      update public.requests r set reply = change.before ->> 'reply', replied_at = (change.before ->> 'replied_at')::timestamptz, closed = change.before ->> 'closed' where r.id = change.target_id;
    elsif change.before is null then
      update public.town_left_items t set undone = true, updated_at = now() where t.id = item.id;
    else
      update public.town_left_items t set
        ready_days = case when change.before ? 'ready_days' then (change.before ->> 'ready_days')::integer else t.ready_days end,
        ended_by = case when change.before ? 'ended_by' then change.before ->> 'ended_by' else t.ended_by end,
        ended_seconds = case when change.before ? 'ended_seconds' then (change.before ->> 'ended_seconds')::bigint else t.ended_seconds end,
        line_id = case when change.before ? 'line_id' then (change.before ->> 'line_id')::uuid else t.line_id end,
        updated_at = now()
      where t.id = item.id;
    end if;
  end loop;
  perform set_config('grimoire.reverting', '', true), set_config('grimoire.request_id', '', true), set_config('grimoire.event_type', '', true), set_config('grimoire.left_item', '', true);
  if to_stash then
    perform set_config('grimoire.own_trade', '', true);
    perform private.tick_campaign(item.campaign_id);
  end if;
  if not words_alone then
    perform private.left_item_told(item.campaign_id, item.actor_id);
  end if;
end;
$$;

-- 4. The reads ------------------------------------------------------------------------------------------------------------

-- The open asks for a service of the reader's own characters in the town where each stands now, the first asked first:
-- { id, version, actor_id, key, place, ref, name, words, state, price, thing, on_item, here }.
--   `state`: waiting, offer or notAvailable. `name`: the line's, as they read it when they asked; null for their own `words`.
--   `here`: it can be paid where they stand. A place that is closed to players since is not named: `key`, `place` and `ref`
--   are then null.
-- `only_actor`: of that character alone. `only_key`: at that place alone, and those at a place that is closed since: with no
-- place of their own to be drawn at, they stand at each one, or an offer could be neither paid nor left.
create function private.service_asks_read(campaign uuid, reader uuid, only_actor uuid, only_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  -- Most of the time there is none, and this runs at each change.
  if not exists (
    select 1 from public.actors a join public.requests r on r.actor_id = a.id and r.kind = 'serviceAsk' and not r.undone and r.closed is null
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
  ) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'key', n.entry_key, 'place', n.name, 'ref', case when n.entry_key is not null then s.ref end,
      'name', r.prompt -> 'name', 'words', case when s.ref = '' then r.text end, 'price', nullif(r.answer -> 'price', 'null'::jsonb),
      'state', case when r.status = 'waiting' then 'waiting' when coalesce(r.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then 'notAvailable' else 'offer' end,
      'thing', s.item is not null, 'on_item', s.on_item,
      'here', private.at_left_item(jsonb_populate_record(null::public.town_left_items,
        jsonb_build_object('campaign_id', r.campaign_id, 'actor_id', r.actor_id, 'town_id', s.town_id, 'place_key', s.entry_key)))) order by r.created_at, r.id)
    from public.actors a
    join public.requests r on r.actor_id = a.id and r.kind = 'serviceAsk' and private.shop_ask_open(r)
    join private.service_asks s on s.id = r.id
    cross join lateral private.town_where(a.campaign_id, a.id) w
    join public.places tw on tw.id = w.town and tw.id = s.town_id
    cross join lateral (select private.town_key_now(tw, s.entry_key) as key) k
    left join lateral (
      select o.entry_key, o.name from private.town_names_to(tw, reader) o where o.entry_key = k.key and o.listed limit 1
    ) n on true
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and (only_actor is null or a.id = only_actor) and (only_key is null or n.entry_key is null or n.entry_key = only_key)
  ), '[]'::jsonb);
end;
$$;
revoke execute on function private.service_asks_read(uuid, uuid, uuid, text) from public, anon, authenticated;

-- As there, and: `asks`, the character's own open asks at this place, or at one that is closed since.
-- builds on: public.town_services_for_players from 20270102001820_town_2264_services.sql
create or replace function public.town_services_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  spot text;
  named record;
  rows jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select w.spot into spot from private.town_where(campaign, who) w;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  if tw.id is null or (not starts_with(entry_key, 'service:') and spot is distinct from entry_key) then
    return null;
  end if;
  select n.name, n.service into named from private.town_names_to(tw, reader) n where n.entry_key = town_services_for_players.entry_key and n.listed limit 1;
  if named.name is null then
    return null;
  end if;
  select jsonb_agg(jsonb_build_object('ref', r.value -> 'ref', 'item', case when r.value -> 'face' = 'null'::jsonb then r.value -> 'item' end, 'name', r.value -> 'name', 'note', r.value -> 'note',
    'per', r.value -> 'per', 'price', r.value -> 'price', 'ask', r.value -> 'ask', 'thing', r.value -> 'thing', 'on_item', r.value -> 'on_item') order by r.at) into rows
  from jsonb_array_elements(private.town_service_rows(tw, entry_key) -> 'rows') with ordinality r(value, at)
  where r.value -> 'shown' = 'true'::jsonb and private.line_may_open(r.value);
  if rows is null and (not named.service or private.town_service_rows(tw, entry_key) is null) then
    return null;
  end if;
  return jsonb_build_object('name', named.name, 'rows', coalesce(rows, '[]'::jsonb), 'asks', private.service_asks_read(campaign, reader, who, entry_key));
end;
$$;

-- As there, and: the asks for a service, each with `service` true, last.
-- builds on: private.town_part_orders from 20270102001970_town_2263_sell.sql
create or replace function private.town_part_orders(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.shop_asks_read(campaign, reader, null, null)
    || coalesce((select jsonb_agg(s.value || '{"sale": true}'::jsonb order by s.at) from jsonb_array_elements(private.shop_sales_read(campaign, reader, null, null)) with ordinality s(value, at)), '[]'::jsonb)
    || coalesce((select jsonb_agg(s.value || '{"service": true}'::jsonb order by s.at) from jsonb_array_elements(private.service_asks_read(campaign, reader, null, null)) with ordinality s(value, at)), '[]'::jsonb);
$$;

-- As there, and: the place of an ask for a service, as its shop.
-- builds on: private.shop_ask_said from 20270102001970_town_2263_sell.sql
create or replace function private.shop_ask_said(ask uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop', s.shop_name, 'make', s.make_name)
  from (
    select a.id, a.shop_name, a.make_name from private.shop_asks a where a.id = ask
    union all
    select b.id, b.shop_name, '' from private.shop_sales b where b.id = ask
    union all
    select c.id, c.place_name, '' from private.service_asks c where c.id = ask
  ) s join public.requests r on r.id = s.id where private.is_gm(r.campaign_id);
$$;

-- Every open ask for a service of the campaign, for its GM, the first asked first: as a player reads it (without `here`), with
-- town_id, and the book's own of the line as it is now: `note`, `per` and `ask`, its price as the book writes it
-- (private.price_as_written). Empty where the line is gone, and for the player's own words.
create function public.service_asks_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'town_id', s.town_id, 'key', k.key, 'place', s.place_name, 'ref', s.ref,
      'name', r.prompt -> 'name', 'words', case when s.ref = '' then r.text end, 'price', nullif(r.answer -> 'price', 'null'::jsonb),
      'state', case when r.status = 'waiting' then 'waiting' when coalesce(r.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then 'notAvailable' else 'offer' end,
      'thing', s.item is not null, 'on_item', s.on_item, 'note', coalesce(b.value ->> 'note', ''), 'per', coalesce(b.value ->> 'per', ''), 'ask', b.value -> 'ask') order by r.created_at, r.id)
    from public.requests r
    join private.service_asks s on s.id = r.id
    join public.actors a on a.id = r.actor_id and a.approval = 'approved' and a.status = 'active'
    join public.places tw on tw.id = s.town_id
    cross join lateral (select private.town_key_now(tw, s.entry_key) as key) k
    left join lateral (
      select o.value from jsonb_array_elements(private.town_service_rows(tw, k.key) -> 'rows') o(value) where s.ref <> '' and o.value ->> 'ref' = s.ref limit 1
    ) b on true
    where r.campaign_id = campaign and r.kind = 'serviceAsk' and private.shop_ask_open(r)
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.service_asks_for_gm(uuid) from public, anon;
grant execute on function public.service_asks_for_gm(uuid) to authenticated, service_role;
