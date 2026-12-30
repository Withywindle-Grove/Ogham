-- A player sells a thing at a shop of a town and has the coins at once, or asks the GM what the shop gives for it (#2263;
-- docs/specs/town.md, TWN8; L6 to L8, L15; it closes #1642). Data and logic only: the pop-ups come in a thread of their own.
--   1. What a shop pays: its share (private.town_shop, #2257) of the item's own price, for all that is sold at once, rounded
--      down to the setting's least coin. Private.sale_prices is the one place that says which things have such a price. Every
--      other thing is an Ask, and nothing says why: a thing with hidden facts is one of them (L7).
--   2. A kind of request of a town, `shopSell`, for an Ask. Its steps: waiting; answered with a price for all of it, or not
--      available; then left (`reply` decline), or sold (`reply` accept and `closed` sold, in one step). Its rules are
--      private.request_rules_shop_sell. The answer holds how the thing looked then (private.sale_look), so another one is not
--      sold in its place; that is made of what its player reads on the line, and tells nothing.
--      private.shop_sales: which shop it was. WHO MAY READ IT: nobody; the functions of 4 take their own parts out of it.
--   3. The commands: shop.sell (public.sell_in_town_shop, public.sell_shop_offer), shop.askSale, shop.answerSale and
--      shop.dropSale. A sale takes the thing and gives the coins in one request, or does neither. The database works the sum
--      out, or takes the one that the GM named; the device's is only compared. The Undo is a payment's own.
--   4. The reads: public.shop_sale_for_players, and a part of the Scene's town (private.town_part_orders); for the GM
--      public.shop_sales_for_gm, and the requests of the GM's Scene.
-- builds on (calls, replaces nothing): private.town_where, private.town_names_to, private.town_seller, private.town_shop,
-- private.town_items, private.town_price, private.hidden_facts, private.line_true_category, private.entry_whole,
-- private.change_purse, private.inn_guest, private.at_left_item, private.shop_ask_open, private.begin_shop_step.
-- Replaces three functions (same rights): private.is_town_request, private.shop_ask_said, private.town_part_orders. Makes
-- three checks of public.requests again, each wider. Drops, renames and deletes no data; changes no row.
-- Codes for the app, as a purchase has them: GR426 another price, or none; GR427 the thing is not there now, or not as it was;
-- GR409 the ask changed since it was read.

-- 1. The kind, and its rules ----------------------------------------------------------------------------------------------

-- builds on: private.is_town_request from 20270102001170_town_2262_made.sql
create or replace function private.is_town_request(kind text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(kind in ('shopAsk', 'shopAskWords', 'shopSell'), false); $$;

alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check
  check (kind in ('describe', 'escapeRoll', 'secretActivity', 'buy', 'sell', 'lodging', 'askGm', 'moveOn', 'training', 'shopAsk', 'shopAskWords', 'shopSell')) not valid;
alter table public.requests drop constraint requests_closed_check;
alter table public.requests add constraint requests_closed_check check (closed in ('bought', 'cancelled', 'sold'));
alter table public.requests drop constraint requests_town_steps;
alter table public.requests add constraint requests_town_steps
  check ((ready_seconds is null and closed is null) or (kind in ('shopAsk', 'shopAskWords') and closed is distinct from 'sold')
    or (kind = 'shopSell' and ready_seconds is null and closed = 'sold'));
comment on column public.requests.closed is 'An ask at a shop of a town: bought, or cancelled after it was ordered (#2261); a thing offered to a shop: sold (#2263). Null while it is open.';
create index requests_shop_sells on public.requests (actor_id) where kind = 'shopSell' and not undone and closed is null;

-- Each step stands on the one before it, for an Undo too. `was` null: a new row.
create function private.request_rules_shop_sell(was public.requests, said public.requests) returns public.requests
language plpgsql stable security definer set search_path = '' as $$
begin
  if was.id is null then
    said.answer_kind := 'offer';
    said.ready_seconds := null;
    said.closed := null;
    return said;
  end if;
  if (was.reply is not null and said.answer is distinct from was.answer)
    or (said.reply is not null and said.status <> 'answered')
    or (said.reply is not distinct from 'accept') <> (said.closed is not null) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return said;
end;
$$;
revoke execute on function private.request_rules_shop_sell(public.requests, public.requests) from public, anon, authenticated;

create table private.shop_sales (
  id uuid primary key references public.requests (id) on delete cascade,
  -- The settlement, the shop's row there (a key of private.town_names, by the id it had then), and its name then.
  town_id uuid not null references public.places (id) on delete cascade,
  entry_key text not null,
  shop_name text not null
);
create index shop_sales_town on private.shop_sales (town_id);
comment on table private.shop_sales is 'Where a player asked what a shop of a town gives for a thing (#2263), one row beside its request. Nobody reads it: the shop may be shut to players since.';
revoke all on private.shop_sales from public, anon, authenticated;

insert into public.logged_commands (name, level, gm_only) values
  ('shop.sell', 'simple', false), ('shop.askSale', 'simple', false), ('shop.answerSale', 'simple', true), ('shop.dropSale', 'simple', false);
insert into public.undoable_makings (name) values ('shop.askSale');
-- The thing leaves play, as one given to someone outside the party does (deletion exception 3): the log keeps a full copy.
insert into public.undoable_deletions (name) values ('shop.sell');
insert into private.payment_commands (name, own_trade) values ('shop.sell', true);

-- 2. What a shop pays -------------------------------------------------------------------------------------------------------

-- The shop at `entry_key` in the town where `who` is, for one who sells there: { town, name, spot, buys, share, kinds, items }.
-- `kinds` and `items`: the only ones that it buys; both null: any. Null: there is no such shop that the reader can read (L15);
-- `gm`: closed ones too. The share is for the functions below alone (L6).
create function private.sale_shop(campaign uuid, who uuid, entry_key text, reader uuid, gm boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  tw public.places;
  at_spot text;
  called text;
  seller text;
  whole jsonb;
  buys jsonb;
begin
  select w.spot into at_spot from private.town_where(campaign, who) w;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  if tw.id is null then
    return null;
  end if;
  select n.name into called from private.town_names_to(tw, reader) n where n.entry_key = sale_shop.entry_key and n.listed and n.shop limit 1;
  if called is null and not gm then
    return null;
  end if;
  seller := private.town_seller(tw, entry_key);
  whole := private.town_shop(campaign, tw.id, seller, '');
  if whole is null then
    return null;
  end if;
  if starts_with(seller, 'shop:') then
    select (e.data || coalesce(h.data, '{}'::jsonb)) -> 'buys' into buys
    from public.library_entries e left join public.library_entry_secrets h on h.id = e.id
    where e.pack_id = tw.pack_id and e.kind = 'shop' and e.pack_entry_id = substr(seller, 6) and not e.removed;
  end if;
  return jsonb_build_object('town', tw.id, 'name', coalesce(called, whole ->> 'name'), 'spot', at_spot, 'buys', whole -> 'buys', 'share', whole -> 'share',
    'kinds', case when jsonb_typeof(buys -> 'kinds') = 'array' then buys -> 'kinds' end, 'items', to_jsonb(private.bare_item_ids(buys -> 'items')));
end;
$$;
revoke execute on function private.sale_shop(uuid, uuid, text, uuid, boolean) from public, anon, authenticated;

-- Each thing that `actor` carries (one alone: `only_line`), and the price that the shop takes its share of: the item's own, or
-- the value of a made one, as its player reads it. Null: an Ask. The town's price rule and the shop's makes are for what it
-- sells. A price is for a line's whole bundle (`per_units`).
create function private.sale_prices(campaign uuid, actor uuid, shop jsonb, only_line uuid default null) returns table (line public.inventory_lines, price jsonb)
language sql stable security definer set search_path = '' as $$
  with things as materialized (
    select l as line, l.id, l.source_pack_id, l.source_entry_id, l.category, l.item_data, l.conditions, l.identified, l.revealed_fields, l.charges_hidden
    from public.inventory_lines l
    where l.campaign_id = sale_prices.campaign and l.actor_id = sale_prices.actor and l.approval = 'approved' and l.qty >= 1
      and (only_line is null or l.id = only_line)
  ), items as materialized (
    select i.* from private.town_items(campaign, coalesce((select array_agg(distinct t.source_entry_id) from things t where t.source_pack_id is not null and t.source_entry_id is not null), '{}')) i
  ), worths as materialized (
    select private.campaign_coin_worths(campaign) as said
  )
  select t.line, case
    when shop -> 'buys' is distinct from 'true'::jsonb or private.whole_number(shop -> 'share') is null then null
    when t.conditions <> '[]'::jsonb or not t.identified then null
    -- What it is said to be is not all that it is: by its name, by what the pack keeps, or by what the GM took off it.
    when cardinality(private.hidden_facts(t.identified, t.revealed_fields, t.item_data, t.charges_hidden, private.line_true_category(t.line), private.entry_whole(e.id))) > 0
      or exists (select 1 from public.inventory_line_secrets s where s.id = t.id and (s.value is not null or s.kept is not null or s.charges is not null)) then null
    when (jsonb_typeof(shop -> 'kinds') = 'array' or jsonb_typeof(shop -> 'items') = 'array')
      and not coalesce(shop -> 'kinds' ? coalesce(i.category, t.category), false)
      and not coalesce(shop -> 'items' ? t.source_entry_id, false) then null
    else private.town_price(case when jsonb_typeof(t.item_data -> 'madeValue') = 'object' then t.item_data -> 'madeValue' else i.price end, null, 100, (select w.said from worths w))
  end
  from things t
  left join items i on i.item = t.source_entry_id and t.source_pack_id is not null
  left join public.library_entries e on e.kind = 'item' and e.pack_id = t.source_pack_id and e.pack_entry_id = t.source_entry_id;
$$;
revoke execute on function private.sale_prices(uuid, uuid, jsonb, uuid) from public, anon, authenticated;

-- What `how_many` of a thing bring, for a price of `per_units` of them and a share in whole percent: rounded down once, to the
-- least coin, and written in the price's dearest coin and smaller ones. Null: less than one least coin, or no price.
create function private.sale_sum(price jsonb, worths jsonb, share numeric, per_units integer, how_many integer) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  total numeric;
  top numeric;
  least_coin text;
  least_worth numeric;
  owed numeric;
  coin record;
  said jsonb := '{}'::jsonb;
begin
  select sum(c.value::numeric * (worths ->> c.key)::numeric), max((worths ->> c.key)::numeric) filter (where c.value::numeric > 0)
  into total, top from jsonb_each_text(price) c;
  select w.key, w.value::numeric into least_coin, least_worth from jsonb_each_text(worths) w order by w.value::numeric, w.key limit 1;
  total := div(total * how_many * share, 100 * per_units * least_worth);
  if total is null or total < 1 then
    return null;
  end if;
  owed := total * least_worth;
  for coin in select w.key, w.value::numeric as worth from jsonb_each_text(worths) w where w.value::numeric <= top order by w.value::numeric desc, w.key loop
    if owed >= coin.worth then
      said := said || jsonb_build_object(coin.key, div(owed, coin.worth));
      owed := owed % coin.worth;
    end if;
  end loop;
  -- Only in a setting whose least coin does not divide the others.
  return case when owed = 0 then said else jsonb_build_object(least_coin, total) end;
end;
$$;
revoke execute on function private.sale_sum(jsonb, jsonb, numeric, integer, integer) from public, anon, authenticated;

-- 3. The commands -----------------------------------------------------------------------------------------------------------

-- How a thing looks to its player, in a word: another one after a change of what it is, never of where it is or how many.
create function private.sale_look(thing public.inventory_lines) returns text
language sql immutable set search_path = '' as $$
  select md5(jsonb_build_array(thing.name, thing.category, thing.item_data, thing.conditions, thing.identified, thing.charges_left, thing.charges_used, thing.fuel_left_seconds, thing.per_units)::text);
$$;
revoke execute on function private.sale_look(public.inventory_lines) from public, anon, authenticated;

-- The shop where `who` stands and sells; a refusal where there is none.
create function private.sale_shop_here(campaign uuid, who public.actors, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  shop jsonb := private.sale_shop(campaign, who.id, entry_key, (select auth.uid()), private.is_gm(campaign));
begin
  if shop is null then
    raise exception 'That shop isn''t open here.';
  elsif not starts_with(entry_key, 'service:') and shop ->> 'spot' is distinct from entry_key then
    raise exception '% isn''t at that shop.', who.name;
  end if;
  return shop;
end;
$$;
revoke execute on function private.sale_shop_here(uuid, public.actors, text) from public, anon, authenticated;

-- The thing, locked, while `actor` has so many of it. `ending`: what a refusal says last.
create function private.sale_thing(campaign uuid, actor uuid, line uuid, how_many integer, ending text) returns public.inventory_lines
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  thing public.inventory_lines;
begin
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can sell 1 to 99 at a time.';
  end if;
  select l.* into thing from public.inventory_lines l where l.id = line and l.campaign_id = campaign and l.actor_id = actor for update;
  if thing.id is null or thing.approval <> 'approved' or thing.qty < how_many then
    raise exception '%', 'That isn''t there any more.' || ending using errcode = 'GR427';
  end if;
  return thing;
end;
$$;
revoke execute on function private.sale_thing(uuid, uuid, uuid, integer, text) from public, anon, authenticated;

-- The sale itself: the coins into the purse, the thing out of the pack. The caller has locked both and asked who sells. A thing
-- that is worn or held goes as any other; one that holds things, or burns, does not, as at a service (#2265).
create function private.do_sale(who public.actors, purse uuid, thing public.inventory_lines, how_many integer, price jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.inventory_lines l where l.container_line_id = thing.id) then
    raise exception 'There are things in it. Take them out first. You sold nothing.';
  elsif exists (select 1 from public.character_lights c where c.line_id = thing.id and c.lit_at is not null) then
    raise exception 'It''s lit. Put it out first. You sold nothing.';
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('shop.sell');
  perform set_config('grimoire.event_reason', jsonb_build_object('sold', jsonb_build_object(
    'who', who.id, 'count', how_many, 'name', left(private.plain_link_text(thing.name), 120), 'sum', price))::text, true);
  perform private.change_purse(private.purse_now(purse), price, 1);
  if thing.qty > how_many then
    update public.inventory_lines l set qty = l.qty - how_many where l.id = thing.id;
  else
    delete from public.inventory_lines l where l.id = thing.id;
  end if;
end;
$$;
revoke execute on function private.do_sale(public.actors, uuid, public.inventory_lines, integer, jsonb) from public, anon, authenticated;

-- `actor` sells `how_many` of the thing `line` at the shop at `entry_key`, for what it pays now; `seen_price` is what the
-- seller read for so many. Answers the purse; the same request twice sells once.
-- no-canary: its only answer is the id of the seller's own purse.
create function public.sell_in_town_shop(campaign uuid, actor uuid, entry_key text, line uuid, how_many integer, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  purse uuid := (select p.id from public.purses p where p.actor_id = actor and p.campaign_id = campaign);
  shop jsonb;
  thing public.inventory_lines;
  price jsonb;
begin
  before_now := private.request_targets('purses');
  if purse = any (before_now) then
    return purse;
  elsif purse is null or cardinality(before_now) > 0 then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  shop := private.sale_shop_here(campaign, who, entry_key);
  -- The purse, then the thing: the order of public.character_dies.
  perform private.lock_purses(array[purse]);
  thing := private.sale_thing(campaign, actor, line, how_many, ' You sold nothing.');
  select private.sale_sum(s.price, private.campaign_coin_worths(campaign), private.whole_number(shop -> 'share'), thing.per_units, how_many) into price
  from private.sale_prices(campaign, actor, shop, line) s;
  -- One refusal for every Ask: what makes it one is not said (L7).
  if price is null then
    raise exception 'Your GM names the price of this. You sold nothing.' using errcode = 'GR426', detail = '{"price": null}';
  elsif price is distinct from seen_price then
    raise exception 'The price is different now. You sold nothing.' using errcode = 'GR426', detail = jsonb_build_object('price', price)::text;
  end if;
  perform private.do_sale(who, purse, thing, how_many, price);
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when who.owner_type = 'user' then who.owner_user_id end);
  return purse;
end;
$$;
revoke execute on function public.sell_in_town_shop(uuid, uuid, text, uuid, integer, jsonb) from public, anon;
grant execute on function public.sell_in_town_shop(uuid, uuid, text, uuid, integer, jsonb) to authenticated, service_role;

-- An ask to sell in a campaign of the person asking, for the GM, or also for its character's player. Locked.
create function private.shop_sale_for(ask uuid, gm_only boolean) returns public.requests
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  select * into found from public.requests r where r.id = ask and r.kind = 'shopSell';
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
revoke execute on function private.shop_sale_for(uuid, boolean) from public, anon, authenticated;

-- The player of `actor` asks what the shop gives for `how_many` of a thing that it has no price for. The thing stays with
-- them. Answers the ask; the same request twice asks once.
-- no-canary: its only answer is the id of the asker's own request.
create function public.ask_town_shop_to_buy(campaign uuid, actor uuid, entry_key text, line uuid, how_many integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  shop jsonb;
  thing public.inventory_lines;
  made public.requests;
begin
  if who.owner_type is distinct from 'user' or who.owner_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- First the wait for a copy of this call, then the look, on its own: one statement would read what stood before the wait.
  before_now := private.request_targets('requests');
  select r.* into made from public.requests r where r.id = any (before_now) and r.campaign_id = campaign and r.actor_id = actor and r.kind = 'shopSell';
  if made.id is not null then
    return made.id;
  end if;
  shop := private.sale_shop_here(campaign, who, entry_key);
  thing := private.sale_thing(campaign, actor, line, how_many, '');
  if exists (
    select 1 from private.sale_prices(campaign, actor, shop, line) s
    where private.sale_sum(s.price, private.campaign_coin_worths(campaign), private.whole_number(shop -> 'share'), thing.per_units, how_many) is not null
  ) then
    raise exception 'The shop has a price for this. You can sell it now.';
  end if;
  made.id := gen_random_uuid();
  made.actor_id := actor;
  made.prompt := jsonb_build_object('name', left(private.plain_link_text(thing.name), 120), 'count', how_many, 'line', line);
  perform private.begin_shop_step(made, 'shop.askSale', 'ask');
  insert into public.requests (id, campaign_id, group_number, requester_id, actor_id, kind, direction, prompt)
  values (made.id, campaign, (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1),
    who.owner_user_id, actor, 'shopSell', 'playerAsks', made.prompt);
  insert into private.shop_sales (id, town_id, entry_key, shop_name) values (made.id, (shop ->> 'town')::uuid, entry_key, shop ->> 'name');
  perform private.end_coin_action();
  return made.id;
end;
$$;
revoke execute on function public.ask_town_shop_to_buy(uuid, uuid, text, uuid, integer) from public, anon;
grant execute on function public.ask_town_shop_to_buy(uuid, uuid, text, uuid, integer) to authenticated, service_role;

-- The GM answers: a `price` for all that was asked about, as the thing is now; or null: not available. Another answer takes
-- the place of the first until the player has answered it.
-- no-canary: the GM's alone; it answers the id that it was given.
create function public.answer_shop_sale(ask uuid, price jsonb, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  thing public.inventory_lines;
  worths jsonb;
begin
  perform private.hold_request();
  found := private.shop_sale_for(ask, true);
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
    if not private.is_coin_map(price) or exists (select 1 from jsonb_object_keys(price) c where not worths ? c) then
      raise exception 'Write the price in whole coins.';
    end if;
    select jsonb_object_agg(c.key, c.value) into price from jsonb_each(price) c where (c.value #>> '{}')::numeric > 0;
    if price is null then
      raise exception 'Write a price of one coin or more, or say Not available.';
    end if;
    select l.* into thing from public.inventory_lines l
    where l.id::text = found.prompt ->> 'line' and l.campaign_id = found.campaign_id and l.actor_id = found.actor_id and l.approval = 'approved' and l.qty >= (found.prompt ->> 'count')::integer;
    if thing.id is null then
      raise exception 'That isn''t there any more.' using errcode = 'GR427';
    end if;
  end if;
  found.answer := jsonb_build_object('kind', 'shopSell', 'price', price) || case when price is null then '{}'::jsonb else jsonb_build_object('look', private.sale_look(thing)) end;
  perform private.begin_shop_step(found, 'shop.answerSale', 'answer');
  update public.requests r set status = 'answered', answer = found.answer, answered_by = (select auth.uid()), answered_at = now() where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.answer_shop_sale(uuid, jsonb, integer) from public, anon;
grant execute on function public.answer_shop_sale(uuid, jsonb, integer) to authenticated, service_role;

-- What the GM offered is taken: the thing goes and the coins come, at the price that the GM named (`seen_price`, as it was
-- read), and the ask is closed in the same step. Answers the purse; the same request twice sells once.
-- no-canary: its only answer is the id of the seller's own purse.
create function public.sell_shop_offer(ask uuid, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  who public.actors;
  at_shop private.shop_sales;
  before_now uuid[];
  purse uuid;
  thing public.inventory_lines;
  price jsonb;
begin
  before_now := private.request_targets('purses');
  -- The purse, then the ask, then the thing: the order of the Undo of a payment.
  select p.id into purse from public.requests r join public.purses p on p.actor_id = r.actor_id
  where r.id = ask and r.kind = 'shopSell' and private.town_request_for_me(r.campaign_id, r.actor_id);
  perform private.lock_purses(array[purse]);
  found := private.shop_sale_for(ask, false);
  who := private.inn_guest(found.campaign_id, found.actor_id);
  if purse = any (before_now) and private.repeated_request('requests', ask) then
    return purse;
  end if;
  select * into at_shop from private.shop_sales s where s.id = ask;
  price := nullif(found.answer -> 'price', 'null'::jsonb);
  if not private.shop_ask_open(found) then
    raise exception 'That was closed already. You sold nothing.';
  elsif price is null then
    raise exception 'Your GM names the price of this. You sold nothing.' using errcode = 'GR426', detail = '{"price": null}';
  elsif price is distinct from seen_price then
    raise exception 'The price is different now. You sold nothing.' using errcode = 'GR426', detail = jsonb_build_object('price', price)::text;
  elsif not private.at_left_item(jsonb_populate_record(null::public.town_left_items,
    jsonb_build_object('campaign_id', found.campaign_id, 'actor_id', who.id, 'town_id', at_shop.town_id, 'place_key', at_shop.entry_key))) then
    raise exception '% isn''t at that shop.', who.name;
  end if;
  thing := private.sale_thing(found.campaign_id, who.id, (found.prompt ->> 'line')::uuid, (found.prompt ->> 'count')::integer, ' You sold nothing.');
  if private.sale_look(thing) is distinct from found.answer ->> 'look' then
    raise exception 'It has changed since the offer. You sold nothing.' using errcode = 'GR427';
  end if;
  perform private.do_sale(who, purse, thing, (found.prompt ->> 'count')::integer, price);
  update public.requests r set reply = 'accept', replied_at = now(), closed = 'sold' where r.id = ask;
  perform private.end_coin_action();
  return purse;
end;
$$;
revoke execute on function public.sell_shop_offer(uuid, jsonb) from public, anon;
grant execute on function public.sell_shop_offer(uuid, jsonb) to authenticated, service_role;

-- What was read is let go: an ask that waits is taken back; an offer (or Not available) is left, and the thing is kept.
-- no-canary: it answers the id that it was given.
create function public.drop_shop_sale(ask uuid, seen_version integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  perform private.hold_request();
  found := private.shop_sale_for(ask, false);
  if private.repeated_request('requests', ask) then
    return ask;
  end if;
  if seen_version is distinct from found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  elsif not private.shop_ask_open(found) then
    raise exception 'That was closed already.';
  end if;
  perform private.begin_shop_step(found, 'shop.dropSale', case when found.status = 'waiting' then 'takeBack' else 'leave' end);
  update public.requests r set
    status = case when r.status = 'waiting' then 'withdrawn' else r.status end,
    reply = case when r.status = 'answered' then 'decline' end,
    replied_at = case when r.status = 'answered' then now() end
  where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.drop_shop_sale(uuid, integer) from public, anon;
grant execute on function public.drop_shop_sale(uuid, integer) to authenticated, service_role;

-- 4. The reads --------------------------------------------------------------------------------------------------------------

-- The open asks to sell of the reader's own characters in the town where each stands now, the first asked first:
-- { id, version, actor_id, key, shop, line, name, count, state, price, here }.
--   `state`: waiting, offer or notAvailable. `here`: it can be sold where they stand.
--   A shop that is closed to players since is not named: `key` and `shop` are then null.
-- `only_actor`, `only_key`: of that character, at that shop alone.
create function private.shop_sales_read(campaign uuid, reader uuid, only_actor uuid, only_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  -- Most of the time there is none, and this runs at each change.
  if not exists (
    select 1 from public.actors a join public.requests r on r.actor_id = a.id and r.kind = 'shopSell' and not r.undone and r.closed is null
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
  ) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'key', n.entry_key, 'shop', n.name,
      'line', r.prompt -> 'line', 'name', r.prompt -> 'name', 'count', r.prompt -> 'count', 'price', nullif(r.answer -> 'price', 'null'::jsonb),
      'state', case when r.status = 'waiting' then 'waiting' when coalesce(r.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then 'notAvailable' else 'offer' end,
      'here', private.at_left_item(jsonb_populate_record(null::public.town_left_items,
        jsonb_build_object('campaign_id', r.campaign_id, 'actor_id', r.actor_id, 'town_id', s.town_id, 'place_key', s.entry_key)))) order by r.created_at, r.id)
    from public.actors a
    join public.requests r on r.actor_id = a.id and r.kind = 'shopSell' and private.shop_ask_open(r)
    join private.shop_sales s on s.id = r.id
    cross join lateral private.town_where(a.campaign_id, a.id) w
    join public.places tw on tw.id = w.town and tw.id = s.town_id
    cross join lateral (select private.town_key_now(tw, s.entry_key) as key) k
    left join lateral (
      select o.entry_key, o.name from private.town_names_to(tw, reader) o where o.entry_key = k.key and o.listed and o.shop limit 1
    ) n on true
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and (only_actor is null or a.id = only_actor) and (only_key is null or n.entry_key = only_key)
  ), '[]'::jsonb);
end;
$$;
revoke execute on function private.shop_sales_read(uuid, uuid, uuid, text) from public, anon, authenticated;

-- What the shop at `entry_key` gives for each thing that the reader's own character `who` carries: { rows, asks }.
--   rows: { line, name, count, prices }. `prices`: what 1, 2, 3 … of it bring (up to 99), null where that is less than one
--   least coin; null as a whole: an Ask. Nothing else is said of an Ask, and the share is not sent (L6, L7).
--   asks: the character's own open asks at this shop, as private.shop_sales_read has them.
-- Null: no such shop that they can read. `as_player`: for the GM, as that player reads it.
create function public.shop_sale_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  shop jsonb;
  worths jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  shop := private.sale_shop(campaign, who, entry_key, reader, false);
  if shop is null then
    return null;
  end if;
  worths := private.campaign_coin_worths(campaign);
  return jsonb_build_object('rows', coalesce((
    select jsonb_agg(jsonb_build_object('line', (s.line).id, 'name', private.plain_link_text((s.line).name), 'count', (s.line).qty, 'prices', p.said)
      order by lower((s.line).name), (s.line).created_at, (s.line).id)
    from private.sale_prices(campaign, who, shop) s
    cross join lateral (
      select case when count(one.price) > 0 then jsonb_agg(one.price order by one.n) end as said
      from (
        select n, private.sale_sum(s.price, worths, private.whole_number(shop -> 'share'), (s.line).per_units, n) as price
        from generate_series(1, least((s.line).qty, 99)) n
        where s.price is not null
      ) one
    ) p
  ), '[]'::jsonb), 'asks', private.shop_sales_read(campaign, reader, who, entry_key));
end;
$$;
revoke execute on function public.shop_sale_for_players(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.shop_sale_for_players(uuid, uuid, text, uuid) to authenticated, service_role;

-- As there, and: the asks to sell, each with `sale` true, after the asks to buy.
-- builds on: private.town_part_orders from 20270102001100_town_2261_orders.sql
create or replace function private.town_part_orders(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.shop_asks_read(campaign, reader, null, null)
    || coalesce((select jsonb_agg(s.value || '{"sale": true}'::jsonb order by s.at) from jsonb_array_elements(private.shop_sales_read(campaign, reader, null, null)) with ordinality s(value, at)), '[]'::jsonb);
$$;

-- As there, and: the shop of an ask to sell, which has no make.
-- builds on: private.shop_ask_said from 20270102001100_town_2261_orders.sql
create or replace function private.shop_ask_said(ask uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop', s.shop_name, 'make', s.make_name)
  from (
    select a.id, a.shop_name, a.make_name from private.shop_asks a where a.id = ask
    union all
    select b.id, b.shop_name, '' from private.shop_sales b where b.id = ask
  ) s join public.requests r on r.id = s.id where private.is_gm(r.campaign_id);
$$;

-- Every open ask to sell of the campaign, for its GM, the first asked first: as a player reads it, with town_id, true_name (of
-- a thing that players know by its face alone), and usual: the shop's share of the thing's own price, for all of it, whatever
-- made it an Ask; null where there is no such sum.
create function public.shop_sales_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  worths jsonb;
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  worths := private.campaign_coin_worths(campaign);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'town_id', s.town_id, 'key', k.key, 'shop', s.shop_name,
      'line', r.prompt -> 'line', 'name', r.prompt -> 'name', 'count', r.prompt -> 'count', 'price', nullif(r.answer -> 'price', 'null'::jsonb),
      'state', case when r.status = 'waiting' then 'waiting' when coalesce(r.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then 'notAvailable' else 'offer' end,
      'true_name', case when not l.identified then private.plain_link_text(coalesce(e.whole ->> 'name', e.name)) end,
      'usual', private.sale_sum(
        private.town_price(coalesce(case when jsonb_typeof(l.item_data -> 'madeValue') = 'object' then l.item_data -> 'madeValue' end, h.value, e.whole -> 'value'), null, 100, worths), worths,
        private.whole_number(private.town_shop(campaign, tw.id, private.town_seller(tw, k.key), '') -> 'share'), l.per_units, (r.prompt ->> 'count')::integer)
    ) order by r.created_at, r.id)
    from public.requests r
    join private.shop_sales s on s.id = r.id
    join public.actors a on a.id = r.actor_id and a.approval = 'approved' and a.status = 'active'
    join public.places tw on tw.id = s.town_id
    cross join lateral (select private.town_key_now(tw, s.entry_key) as key) k
    left join public.inventory_lines l on l.id::text = r.prompt ->> 'line' and l.actor_id = r.actor_id
    left join public.inventory_line_secrets h on h.id = l.id
    left join lateral (
      select n.name, private.entry_whole(n.id) as whole from public.library_entries n where n.kind = 'item' and n.pack_id = l.source_pack_id and n.pack_entry_id = l.source_entry_id limit 1
    ) e on true
    where r.campaign_id = campaign and r.kind = 'shopSell' and private.shop_ask_open(r)
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.shop_sales_for_gm(uuid) from public, anon;
grant execute on function public.shop_sales_for_gm(uuid) to authenticated, service_role;
