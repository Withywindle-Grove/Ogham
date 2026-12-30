-- A player asks for a thing at a shop of a town, the GM answers, and the thing is ordered and bought (#2261;
-- docs/specs/town.md, TWN8; L6 to L8, L15; twn-60, twn-61). Data and logic only: the pop-ups come in a thread of their own.
--   1. A kind of request of its own, `shopAsk`, in public.requests. A town's kinds (private.is_town_request) have their own
--      rules, one function for each kind, private.request_rules_<kind>, which private.request_rules calls; the kinds from
--      before keep theirs. A later kind of the town adds its name to the two lists of 1 and its own function.
--      The steps of an ask: waiting; answered with a price and days (0: ready now), or not available; then left (`reply`
--      decline), or ordered (`reply` accept, `ready_seconds`); then `closed`: bought or cancelled.
--   2. private.shop_asks: which shop, row and make, and what lands in the pack: what the GM wrote, a condition, a true name.
--      WHO MAY READ IT: nobody; the functions of 5 take their own parts out of it.
--   3. Who reads the request: the character's player as they are now, and the GM; so are its lines of the log. Each step is
--      the character's own trade (L8): the campaign hears of the clock alone, the player's and the GM's devices of a change.
--      Nobody writes such a row but the commands of 4 and an Undo.
--   4. The commands: shop.ask, shop.answer, shop.order, shop.drop (takes back an ask, leaves an offer, cancels an order),
--      and shop.buy, which buys an offer or an order at the agreed price and closes it in the same step. The usual Undo
--      takes each back; what came after it refuses it.
--   5. The reads: a part of the Scene's town (private.town_part_orders) and of the shop's own read, for the player;
--      public.shop_asks_for_gm for the GM, whose Scene has the asks among its requests.
-- builds on (calls, replaces nothing): private.town_where, private.town_names_to, private.town_seller, private.town_shop,
-- private.pay_price, private.land_bought, private.inn_guest, private.at_left_item, private.left_item_told.
-- Replaces six functions (same signatures, settings and rights): private.request_rules, private.log_audience_requests,
-- private.scene_part_requests, private.town_part_orders, public.town_shop_for_players, public.buy_in_town_shop. Adds two
-- columns; makes the check of the kinds and the two rules (read, change) of public.requests again. Drops, renames and
-- deletes no data; changes no row.
-- Codes for the app, as a purchase has them: GR425 too little coin, GR426 another price, GR427 the thing is not there now;
-- GR409 the ask changed since it was read.

-- 1. The kind, and its rules ----------------------------------------------------------------------------------------------

-- The kinds of request of a town.
create function private.is_town_request(kind text) returns boolean
language sql immutable set search_path = '' as $$ select coalesce(kind in ('shopAsk'), false); $$;
revoke execute on function private.is_town_request(text) from public, anon;
grant execute on function private.is_town_request(text) to authenticated, service_role;

alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check
  check (kind in ('describe', 'escapeRoll', 'secretActivity', 'buy', 'sell', 'lodging', 'askGm', 'moveOn', 'training', 'shopAsk')) not valid;
alter table public.requests
  add column ready_seconds bigint,
  add column closed text check (closed in ('bought', 'cancelled'));
alter table public.requests add constraint requests_town_steps
  check ((ready_seconds is null and closed is null) or kind in ('shopAsk'));
comment on column public.requests.ready_seconds is 'An order at a shop of a town (#2261): the clock''s second from which it is ready. Null until it is ordered.';
comment on column public.requests.closed is 'An ask at a shop of a town (#2261): bought, or cancelled after it was ordered. Null while it is open.';
create index requests_shop_asks on public.requests (actor_id) where kind = 'shopAsk' and not undone and closed is null;

-- The rules of an ask at a shop: each step stands on the one before it, for an Undo too. `was` null: a new row. Who may take
-- which step is said by the commands of 4, the only ones that write here.
create function private.request_rules_shop_ask(was public.requests, said public.requests) returns public.requests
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
    or (said.reply is not distinct from 'accept') <> (said.ready_seconds is not null)
    or (said.closed is not null and said.reply is distinct from 'accept') then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return said;
end;
$$;
revoke execute on function private.request_rules_shop_ask(public.requests, public.requests) from public, anon, authenticated;

-- As there, and: a town's kind of request has its own rules, after the ones that every request has.
-- builds on: private.request_rules from 20261106150000_m8b_0_places_settlement.sql
create or replace function private.request_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  as_gm boolean := private.is_gm(new.campaign_id);
  owner uuid;
  state text;
  offered jsonb;
  -- The rules of a town's kind of request, a function of its own (null: one of the kinds from before).
  own_rules regprocedure := case when private.is_town_request(new.kind)
    then format('private.%I(public.requests, public.requests)', 'request_rules_' || lower(regexp_replace(new.kind, '([A-Z])', '_\1', 'g')))::regprocedure end;
begin
  if tg_op = 'INSERT' then
    new.text := trim(coalesce(new.text, ''));
    new.cost_text := trim(coalesce(new.cost_text, ''));
    new.status := 'waiting';
    new.answer := null;
    new.answered_by := null;
    new.answered_at := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    -- 6e (a): the two-turn kinds' answers (05 Requests).
    new.reply := null;
    new.replied_at := null;
    if new.kind = 'buy' then
      new.answer_kind := 'hitMissChoice';
    elsif new.kind = 'sell' then
      new.answer_kind := 'offer';
    end if;
    if new.expedition_id is not null and not exists (select 1 from public.expeditions x where x.id = new.expedition_id and x.campaign_id = new.campaign_id) then
      raise exception 'That expedition isn''t in this campaign.';
    end if;
    if new.actor_id is not null then
      select a.owner_user_id, a.approval || '/' || a.status into owner, state
      from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id and a.owner_type = 'user';
      if owner is null then
        raise exception 'That character isn''t in this campaign.';
      end if;
      if new.direction = 'playerAsks' and owner <> new.requester_id then
        raise exception 'You don''t have permission to do that.' using errcode = '42501';
      end if;
      if new.direction = 'playerAsks' and state <> 'approved/active' then
        raise exception 'Only a character in play can ask.';
      end if;
      if new.direction = 'gmAsks' and new.requester_id is distinct from owner then
        raise exception 'That character''s player is who the GM asks.';
      end if;
    elsif new.direction = 'playerAsks' then
      raise exception 'Pick which character asks.';
    end if;
    -- 6e (b): a lodging from the town's list needs no GM (dt-11, st-3), but only one the GM shows, open, where the
    -- asker's group is.
    if new.kind = 'lodging' and new.direction = 'playerAsks' and coalesce(new.prompt ->> 'listed', '') = 'true' then
      select p.town -> (new.prompt ->> 'key') into offered
      from private.town_visit(new.campaign_id, coalesce(new.group_number, 1)) v
      join public.places p on p.id = v.place_id and not p.undone and (p.safety is not null or p.settlement is not null);
      if offered is null or left(coalesce(new.prompt ->> 'key', ''), 8) <> 'lodging:'
        or (offered ->> 'shown') is distinct from 'true' or (offered ->> 'open') is distinct from 'true' then
        raise exception 'That lodging isn''t offered here.';
      end if;
      new.status := 'answered';
      new.answer := jsonb_build_object('kind', 'stay', 'listed', true);
      new.answered_at := now();
    end if;
    if own_rules is not null then
      execute format('select r.* from %s($1, $2) r', own_rules::oid::regproc) into new using null::public.requests, new;
    end if;
    return new;
  end if;
  if old.undone and not reverting then
    raise exception 'That request was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.group_number is distinct from old.group_number or new.requester_id is distinct from old.requester_id
    or new.actor_id is distinct from old.actor_id or new.kind is distinct from old.kind or new.direction is distinct from old.direction
    or new.text is distinct from old.text or new.prompt is distinct from old.prompt or new.answer_kind is distinct from old.answer_kind
    or new.created_by is distinct from old.created_by then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  if own_rules is not null then
    execute format('select r.* from %s($1, $2) r', own_rules::oid::regproc) into new using old, new;
    return new;
  end if;
  if reverting then
    return new;
  end if;
  if new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  -- 6e (c): the reply to a priced answer: the requester's alone, once; nothing else changes with it.
  if new.reply is distinct from old.reply or new.replied_at is distinct from old.replied_at then
    if old.requester_id is distinct from (select auth.uid()) or old.direction <> 'playerAsks' then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    if old.status <> 'answered' or old.answer_kind not in ('hitMissChoice', 'offer')
      or length(trim(coalesce(old.answer ->> 'price', ''))) = 0 then
      raise exception 'There''s nothing to answer yet.';
    end if;
    if old.reply is not null then
      raise exception 'You''ve answered it already.';
    end if;
    if new.reply is null or new.status is distinct from old.status or new.answer is distinct from old.answer
      or new.cost_text is distinct from old.cost_text or new.entry is distinct from old.entry
      or new.answered_by is distinct from old.answered_by or new.answered_at is distinct from old.answered_at then
      raise exception 'That can''t be changed.';
    end if;
    new.replied_at := now();
    return new;
  end if;
  if old.status <> 'waiting' then
    raise exception 'That request was already %.', old.status;
  end if;
  if as_gm and new.status = 'answered' then
    if new.entry is distinct from old.entry then
      raise exception 'That can''t be changed.';
    end if;
    new.answered_by := (select auth.uid());
    new.answered_at := now();
    new.cost_text := trim(coalesce(new.cost_text, ''));
    return new;
  end if;
  if new.cost_text is distinct from old.cost_text or new.answer is distinct from old.answer
    or new.answered_by is distinct from old.answered_by or new.answered_at is distinct from old.answered_at then
    raise exception 'Only the GM answers.';
  end if;
  -- The GM takes back what the GM asked (an escape roll), while it waits.
  if as_gm and new.status = 'withdrawn' and old.direction = 'gmAsks' then
    if new.entry is distinct from old.entry then
      raise exception 'That can''t be changed.';
    end if;
    return new;
  end if;
  -- C7: the GM enters the roll for a player without a device, on what the GM asked, while it waits.
  if as_gm and new.status = 'waiting' and old.direction = 'gmAsks' then
    return new;
  end if;
  -- From here: the requester's own changes (Cancel, Enter roll); the GM has no part in them.
  if as_gm then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if new.status = 'withdrawn' then
    if new.entry is distinct from old.entry then
      raise exception 'That can''t be changed.';
    end if;
    if old.direction <> 'playerAsks' then
      raise exception 'Only the GM takes back what the GM asked.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.status = 'waiting' then
    return new;
  end if;
  raise exception 'That can''t be changed.';
end;
$$;

-- 2. What was asked for -----------------------------------------------------------------------------------------------------

create table private.shop_asks (
  id uuid primary key references public.requests (id) on delete cascade,
  -- The settlement, the shop's row there (a key of private.town_names, by the id it had then), and its name then.
  town_id uuid not null references public.places (id) on delete cascade,
  entry_key text not null,
  shop_name text not null,
  -- The row as its reader names it, and its make ('' for none).
  trade text not null,
  make text not null,
  make_name text not null,
  ref text not null,
  -- What lands: the item by its bare id, or the one that the GM wrote; and the condition that the make puts on it.
  item text not null,
  written jsonb,
  condition_id text,
  -- What it is, when players know it by its face alone.
  true_name text
);
create index shop_asks_town on private.shop_asks (town_id);
comment on table private.shop_asks is 'What a player asked for at a shop of a town (#2261), one row beside its request. Nobody reads it: it holds what players may not know.';
revoke all on private.shop_asks from public, anon, authenticated;

-- 3. Who reads, and who hears -----------------------------------------------------------------------------------------------

-- Whether the reader may read a town's request: the GM, and the player of its character as they are now.
create function private.town_request_for_me(campaign uuid, actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_gm(campaign) or (private.is_member(campaign) and exists (
    select 1 from public.actors a where a.id = actor and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
  ));
$$;
revoke execute on function private.town_request_for_me(uuid, uuid) from public, anon;
grant execute on function private.town_request_for_me(uuid, uuid) to authenticated, service_role;

-- As in 20261210230000_sl1_909_caller_ask.sql and 20261125150000_account_deletion_orphaned_requests_stay_hidden.sql, but for a
-- town's kinds.
drop policy "requests: the GM, the requester, and everyone for the party's" on public.requests;
create policy "requests: the GM, the requester, and everyone for the party's" on public.requests
  for select to authenticated using (case when private.is_town_request(kind) then private.town_request_for_me(campaign_id, actor_id)
    else private.request_for_me(campaign_id, requester_id, direction, actor_id)
      or (kind = 'moveOn' and private.in_my_group(campaign_id, group_number)) end);
drop policy "requests: the GM answers, the requester withdraws or enters" on public.requests;
create policy "requests: the GM answers, the requester withdraws or enters" on public.requests
  for update to authenticated
  using (case when private.is_town_request(kind) then private.town_request_for_me(campaign_id, actor_id)
    else private.request_for_me(campaign_id, requester_id, direction, actor_id) end)
  with check (case when private.is_town_request(kind) then private.town_request_for_me(campaign_id, actor_id)
    else private.request_for_me(campaign_id, requester_id, direction, actor_id) end);

-- As there, and: a town's request is its character's player's.
-- builds on: private.log_audience_requests from 20261125150000_account_deletion_orphaned_requests_stay_hidden.sql
create or replace function private.log_audience_requests(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  this_row jsonb := coalesce(new_row, old_row);
begin
  if private.is_town_request(this_row ->> 'kind') then
    select a.who_sees, a.owner into who_sees, owner from private.log_audience_town_left_items(null, this_row) a;
    return;
  end if;
  owner := (this_row ->> 'requester_id')::uuid;
  who_sees := case
    when owner is not null then 'owner'
    when private.is_party_request(null, this_row ->> 'direction', (this_row ->> 'actor_id')::uuid) then 'all'
    else 'gm'
  end;
end;
$$;

-- Security invoker on purpose (as private.town_shop_mark_by_functions): a write straight through the API, or by a command of
-- the kinds from before, is refused, unless it is an Undo that puts things back.
create function private.town_request_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger town_request_by_functions before insert or update on public.requests
  for each row when (private.is_town_request(new.kind)) execute function private.town_request_by_functions();

-- Each step, and each Undo of one, is the character's own trade, whoever takes it.
create function private.town_request_told() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.left_item_told(new.campaign_id, new.actor_id);
  return null;
end;
$$;
revoke execute on function private.town_request_told() from public, anon, authenticated;
create trigger town_request_told after insert or update on public.requests
  for each row when (private.is_town_request(new.kind)) execute function private.town_request_told();

insert into public.logged_commands (name, level, gm_only) values
  ('shop.ask', 'simple', false), ('shop.answer', 'simple', true), ('shop.order', 'simple', false), ('shop.drop', 'simple', false);
insert into public.undoable_makings (name) values ('shop.ask');

-- 4. The commands -----------------------------------------------------------------------------------------------------------

-- One row of the shop at `entry_key` in the town where `who` is, as it is now, for who buys or asks there: the row of
-- private.town_shop, with `asked` (its price as that person reads it, null for an Ask), `condition_id` and `make_name` (its
-- make's) and `shop_name`. A shop or a row that the person can't read is not there (L15).
create function private.town_shop_row(campaign uuid, who public.actors, entry_key text, trade text, make text, ref text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  tw public.places;
  spot text;
  called text;
  item text;
  goods jsonb;
begin
  select w.spot into spot from private.town_where(campaign, who.id) w;
  select p.* into tw from private.town_where(campaign, who.id) w join public.places p on p.id = w.town;
  if tw.id is not null then
    select n.name into called from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = town_shop_row.entry_key and n.listed and n.shop limit 1;
  end if;
  if tw.id is not null and (gm or called is not null) then
    item := case when starts_with(ref, 'entry:') then (select e.pack_entry_id from public.library_entries e where e.id::text = substr(ref, 7)) else ref end;
    select r.value || jsonb_build_object('shop_name', coalesce(called, ''), 'make_name', coalesce(k.value ->> 'name', ''),
      'condition_id', case when r.value ->> 'make' <> '' then k.value ->> 'condition_id' end,
      -- What the GM wrote and players know by its face has Ask, as they read it: only the GM's hand gives such a thing.
      'asked', case when jsonb_typeof(r.value -> 'made') is distinct from 'object' or r.value ->> 'face' is null then r.value -> 'price' end)
    into goods
    from jsonb_array_elements(private.town_shop(campaign, tw.id, private.town_seller(tw, entry_key), coalesce(item, '')) -> 'trades') t(value)
    cross join lateral jsonb_array_elements(t.value -> 'rows') r(value)
    left join lateral jsonb_array_elements(t.value -> 'makes') k(value) on k.value ->> 'id' = r.value ->> 'make'
    where t.value ->> 'id' = trade and r.value ->> 'make' = coalesce(make, '') and r.value ->> 'ref' = ref
      and (gm or r.value ->> 'make' = '' or k.value -> 'shown' = 'true'::jsonb);
  end if;
  if goods is null then
    raise exception 'That isn''t for sale here.';
  end if;
  -- A common shop is open from any place in the town; a merchant sells where the merchant is.
  if not starts_with(entry_key, 'service:') and spot is distinct from entry_key then
    raise exception '% isn''t at that shop.', who.name;
  end if;
  return goods;
end;
$$;
revoke execute on function private.town_shop_row(uuid, public.actors, text, text, text, text) from public, anon, authenticated;

-- As there; the row is the function's above.
-- no-canary: its only answer is the id of the buyer's own line.
-- builds on: public.buy_in_town_shop from 20270102000540_town_2264_services.sql
create or replace function public.buy_in_town_shop(
  campaign uuid, actor uuid, entry_key text, trade text, make text, ref text, how_many integer, seen_price jsonb,
  container uuid default null, equipped boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  buyer public.actors;
  before_now uuid[];
  goods jsonb;
  written jsonb;
  price jsonb;
  line uuid;
begin
  select * into buyer from public.actors a
  where a.id = actor and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
    and (gm or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())));
  if buyer.id is null or not private.is_member(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  before_now := private.request_targets('inventory_lines');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can buy 1 to 99 at a time.';
  end if;

  -- The row, as it is now.
  goods := private.town_shop_row(campaign, buyer, entry_key, trade, make, ref);
  written := case when jsonb_typeof(goods -> 'made') = 'object' then goods -> 'made' end;
  if goods -> 'in_stock' is distinct from 'true'::jsonb then
    raise exception 'This is out of stock now. You paid nothing.' using errcode = 'GR427';
  end if;
  price := nullif(goods -> 'asked', 'null'::jsonb);
  if price is null then
    raise exception 'Your GM names the price of this. You paid nothing.' using errcode = 'GR426', detail = '{"price": null}';
  elsif price is distinct from seen_price then
    raise exception 'The price is different now. You paid nothing.' using errcode = 'GR426', detail = jsonb_build_object('price', price)::text;
  end if;
  select jsonb_object_agg(c.key, c.value::numeric * how_many) into price from jsonb_each_text(price) c;

  -- The coins.
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('shop.buy');
  perform set_config('grimoire.event_reason', jsonb_build_object('bought', jsonb_build_object(
    'who', actor, 'count', how_many, 'name', left(private.plain_link_text(coalesce(goods ->> 'face', goods ->> 'name')), 120), 'sum', price))::text, true);
  perform private.pay_price((select p.id from public.purses p where p.actor_id = actor and p.campaign_id = campaign), price);

  -- The thing. A condition that its make names comes on it.
  line := private.land_bought(campaign, actor, goods ->> 'item', written, goods ->> 'condition_id', how_many, container, equipped);
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when buyer.owner_type = 'user' then buyer.owner_user_id end);
  return line;
end;
$$;

-- An ask of a campaign of the person asking, for the GM, or also for its character's player. Locked.
create function private.shop_ask_for(ask uuid, gm_only boolean) returns public.requests
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  select * into found from public.requests r where r.id = ask and r.kind = 'shopAsk';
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
revoke execute on function private.shop_ask_for(uuid, boolean) from public, anon, authenticated;

-- Whether an ask is still open: not taken back, left, cancelled, bought or undone.
create function private.shop_ask_open(ask public.requests) returns boolean
language sql immutable set search_path = '' as $$
  select not ask.undone and ask.status <> 'withdrawn' and ask.closed is null and ask.reply is distinct from 'decline';
$$;
revoke execute on function private.shop_ask_open(public.requests) from public, anon, authenticated;

-- The start of the day, as the header counts days, that is `days` after the day of `at_seconds`; 0 days is that same second.
create function private.shop_ready_at(campaign uuid, at_seconds bigint, days integer) returns bigint
language sql stable security definer set search_path = '' as $$
  select case when shop_ready_at.days = 0 then at_seconds else (div(at_seconds, u.day) + shop_ready_at.days)::bigint * u.day end
  from (select (private.campaign_units(campaign, private.campaign_rules_sets(campaign)) ->> 'day')::bigint as day) u;
$$;
revoke execute on function private.shop_ready_at(uuid, bigint, integer) from public, anon, authenticated;

-- One step begins: its command's name on the lines, and what the log says of it: whose, the thing as players know it, how
-- many, the price and the days of the answer, and the step (`step`).
create function private.begin_shop_step(ask public.requests, command text, step text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.begin_coin_action(command);
  perform set_config('grimoire.event_reason', jsonb_build_object('asked', jsonb_build_object('who', ask.actor_id, 'name', ask.prompt -> 'name', 'count', ask.prompt -> 'count',
    'sum', ask.answer -> 'price', 'days', ask.answer -> 'days', 'step', step))::text, true);
end;
$$;
revoke execute on function private.begin_shop_step(public.requests, text, text) from public, anon, authenticated;

-- The player of `actor` asks for `how_many` of a row of the shop at `entry_key` that is out of stock, or that has no price.
-- Answers the ask; the same request twice asks once.
-- no-canary: its only answer is the id of the asker's own request.
create function public.ask_in_town_shop(campaign uuid, actor uuid, entry_key text, trade text, make text, ref text, how_many integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  goods jsonb;
  called text;
  made public.requests;
begin
  if who.owner_type is distinct from 'user' or who.owner_user_id is distinct from (select auth.uid()) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- First the wait for a copy of this call, then the look, on its own: one statement would read what stood before the wait.
  before_now := private.request_targets('requests');
  select r.* into made from public.requests r where r.id = any (before_now) and r.campaign_id = campaign and r.actor_id = actor and r.kind = 'shopAsk';
  if made.id is not null then
    return made.id;
  end if;
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can ask for 1 to 99 at a time.';
  end if;
  goods := private.town_shop_row(campaign, who, entry_key, trade, make, ref);
  if goods -> 'in_stock' = 'true'::jsonb and goods -> 'asked' <> 'null'::jsonb then
    raise exception 'This is in stock. You can buy it now.';
  end if;
  called := left(private.plain_link_text(coalesce(goods ->> 'face', goods ->> 'name')), 120);
  made.id := gen_random_uuid();
  made.actor_id := actor;
  made.prompt := jsonb_build_object('name', called, 'count', how_many);
  perform private.begin_shop_step(made, 'shop.ask', 'ask');
  insert into public.requests (id, campaign_id, group_number, requester_id, actor_id, kind, direction, prompt)
  values (made.id, campaign, (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1),
    who.owner_user_id, actor, 'shopAsk', 'playerAsks', made.prompt);
  insert into private.shop_asks (id, town_id, entry_key, shop_name, trade, make, make_name, ref, item, written, condition_id, true_name)
  select made.id, w.town, entry_key, goods ->> 'shop_name', trade, goods ->> 'make', private.plain_link_text(goods ->> 'make_name'), ref, goods ->> 'item',
    case when jsonb_typeof(goods -> 'made') = 'object' then goods -> 'made' end, nullif(goods ->> 'condition_id', ''),
    case when goods ->> 'face' is not null then private.plain_link_text(goods ->> 'name') end
  from private.town_where(campaign, actor) w;
  perform private.end_coin_action();
  return made.id;
end;
$$;
revoke execute on function public.ask_in_town_shop(uuid, uuid, text, text, text, text, integer) from public, anon;
grant execute on function public.ask_in_town_shop(uuid, uuid, text, text, text, text, integer) to authenticated, service_role;

-- The GM answers: a `price` for all that was asked, with how many `days` it takes (0: ready now); or null: not available.
-- Another answer takes the place of the first until the player has answered it.
-- no-canary: the GM's alone; it answers the id that it was given.
create function public.answer_shop_ask(ask uuid, price jsonb, days integer default 0, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  worths jsonb;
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
  found.answer := jsonb_build_object('kind', 'shopAsk', 'price', price, 'days', case when price is not null then days end);
  perform private.begin_shop_step(found, 'shop.answer', 'answer');
  update public.requests r set status = 'answered', answer = found.answer, answered_by = (select auth.uid()), answered_at = now() where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.answer_shop_ask(uuid, jsonb, integer, integer) from public, anon;
grant execute on function public.answer_shop_ask(uuid, jsonb, integer, integer) to authenticated, service_role;

-- The offer that was read (`seen_version`) is ordered. It takes no coin. Its days count from now.
-- no-canary: it answers the id that it was given.
create function public.order_shop_ask(ask uuid, seen_version integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  perform private.hold_request();
  found := private.shop_ask_for(ask, false);
  if private.repeated_request('requests', ask) then
    return ask;
  end if;
  if seen_version is distinct from found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  elsif not private.shop_ask_open(found) or found.reply is not null or coalesce(found.answer -> 'price', 'null'::jsonb) = 'null'::jsonb then
    raise exception 'There is no offer to order.';
  end if;
  perform private.begin_shop_step(found, 'shop.order', 'order');
  update public.requests r set reply = 'accept', replied_at = now(),
    ready_seconds = private.shop_ready_at(r.campaign_id, private.clock_now(r.campaign_id), (r.answer ->> 'days')::integer) where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.order_shop_ask(uuid, integer) from public, anon;
grant execute on function public.order_shop_ask(uuid, integer) to authenticated, service_role;

-- What was read is let go: an ask that waits is taken back, an offer (or Not available) is left, an order is cancelled.
-- no-canary: it answers the id that it was given.
create function public.drop_shop_ask(ask uuid, seen_version integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
begin
  perform private.hold_request();
  found := private.shop_ask_for(ask, false);
  if private.repeated_request('requests', ask) then
    return ask;
  end if;
  if seen_version is distinct from found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  elsif not private.shop_ask_open(found) then
    raise exception 'That was closed already.';
  end if;
  perform private.begin_shop_step(found, 'shop.drop', case when found.status = 'waiting' then 'takeBack' when found.reply is null then 'leave' else 'cancel' end);
  update public.requests r set
    status = case when r.status = 'waiting' then 'withdrawn' else r.status end,
    reply = case when r.status = 'answered' and r.reply is null then 'decline' else r.reply end,
    replied_at = case when r.status = 'answered' and r.reply is null then now() else r.replied_at end,
    closed = case when r.reply is not null then 'cancelled' end
  where r.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;
revoke execute on function public.drop_shop_ask(uuid, integer) from public, anon;
grant execute on function public.drop_shop_ask(uuid, integer) to authenticated, service_role;

-- Whether the character stands where an ask was made: a common shop is anywhere in the town, a merchant's at its place. A
-- place that is not named to them now can't be gone to, so the town is enough.
create function private.at_shop_ask(campaign uuid, actor uuid, asked private.shop_asks) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.at_left_item(jsonb_populate_record(null::public.town_left_items,
    jsonb_build_object('campaign_id', campaign, 'actor_id', actor, 'town_id', asked.town_id, 'place_key', asked.entry_key)));
$$;
revoke execute on function private.at_shop_ask(uuid, uuid, private.shop_asks) from public, anon, authenticated;

-- An offer that is ready now, or an order from its day on, is bought at the agreed price (`seen_price`, as it was read), and
-- closed in the same step. What the shop has, sells or asks by now changes nothing. Answers the line it is on.
-- no-canary: its only answer is the id of the buyer's own line.
create function public.buy_shop_ask(ask uuid, seen_price jsonb, container uuid default null, equipped boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.requests;
  who public.actors;
  asked private.shop_asks;
  before_now uuid[];
  purse uuid;
  price jsonb;
  line uuid;
begin
  before_now := private.request_targets('inventory_lines');
  -- The purse, then the ask: the order of its Undo.
  select p.id into purse from public.requests r join public.purses p on p.actor_id = r.actor_id
  where r.id = ask and r.kind = 'shopAsk' and private.town_request_for_me(r.campaign_id, r.actor_id);
  perform private.lock_purses(array[purse]);
  found := private.shop_ask_for(ask, false);
  who := private.inn_guest(found.campaign_id, found.actor_id);
  if cardinality(before_now) > 0 and private.repeated_request('requests', ask) then
    return before_now[1];
  end if;
  select * into asked from private.shop_asks s where s.id = ask;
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
  elsif asked.written is null and not exists (select 1 from private.town_items(found.campaign_id, array[asked.item])) then
    raise exception 'That isn''t there any more. You paid nothing.' using errcode = 'GR427';
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('shop.buy');
  perform set_config('grimoire.event_reason', jsonb_build_object('bought', jsonb_build_object('who', who.id, 'count', found.prompt -> 'count', 'name', found.prompt -> 'name', 'sum', price))::text, true);
  perform private.pay_price(purse, price);
  line := private.land_bought(found.campaign_id, who.id, asked.item, asked.written, asked.condition_id, (found.prompt ->> 'count')::integer, container, equipped);
  update public.requests r set reply = 'accept', replied_at = coalesce(r.replied_at, now()),
    ready_seconds = coalesce(r.ready_seconds, private.clock_now(r.campaign_id)), closed = 'bought' where r.id = ask;
  perform private.end_coin_action();
  return line;
end;
$$;
revoke execute on function public.buy_shop_ask(uuid, jsonb, uuid, boolean) from public, anon;
grant execute on function public.buy_shop_ask(uuid, jsonb, uuid, boolean) to authenticated, service_role;

-- 5. The reads --------------------------------------------------------------------------------------------------------------

-- The open asks, offers and orders of the reader's own characters in the town where each stands now, the first asked first:
-- { id, version, actor_id, key, shop, trade, ref, make, name, count, state, price, days, ready_at, ready, here }.
--   `state`: waiting, offer, notAvailable or order. `ready_at`: an offer's, if it is ordered now; an order's own.
--   `here`: it can be bought where they stand.
--   A shop or a make that is closed to players since is not named: `key`, `shop`, `trade`, `ref` and `make` are then null.
-- `only_actor`, `only_key`: of that character, at that shop alone.
create function private.shop_asks_read(campaign uuid, reader uuid, only_actor uuid, only_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  now_at bigint;
begin
  -- Most of the time there is none, and this runs at each change.
  if not exists (
    select 1 from public.actors a join public.requests r on r.actor_id = a.id and r.kind = 'shopAsk' and not r.undone and r.closed is null
    where a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
  ) then
    return '[]'::jsonb;
  end if;
  now_at := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = shop_asks_read.campaign), 0);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'version', r.version, 'actor_id', r.actor_id, 'key', n.entry_key, 'shop', n.name,
      'trade', case when n.entry_key is not null then s.trade end, 'ref', case when n.entry_key is not null then s.ref end,
      'make', case when m.open then jsonb_build_object('id', s.make, 'name', s.make_name) end,
      'name', r.prompt -> 'name', 'count', r.prompt -> 'count', 'state', t.state, 'price', nullif(r.answer -> 'price', 'null'::jsonb),
      'days', nullif(r.answer -> 'days', 'null'::jsonb), 'ready_at', t.ready_at, 'ready', coalesce(t.ready_at <= now_at, false),
      'here', private.at_shop_ask(r.campaign_id, r.actor_id, s)) order by r.created_at, r.id)
    from public.actors a
    join public.requests r on r.actor_id = a.id and r.kind = 'shopAsk' and private.shop_ask_open(r)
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
revoke execute on function private.shop_asks_read(uuid, uuid, uuid, text) from public, anon, authenticated;

-- In the Scene's town, which each change sends.
-- builds on: private.town_part_orders from 20270102000270_town_2247_players_read.sql
create or replace function private.town_part_orders(campaign uuid, reader uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select private.shop_asks_read(campaign, reader, null, null); $$;

-- As there, and: `orders`, the character's own asks, offers and orders at this shop.
-- builds on: public.town_shop_for_players from 20270102000480_town_2259_buy.sql
create or replace function public.town_shop_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  called text;
  common boolean := starts_with(entry_key, 'service:');
  whole jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  if tw.id is null then
    return null;
  end if;
  select n.name into called from private.town_names_to(tw, reader) n where n.entry_key = town_shop_for_players.entry_key and n.listed and n.shop limit 1;
  if called is null then
    return null;
  end if;
  whole := private.town_shop(campaign, tw.id, private.town_seller(tw, entry_key), null);
  if whole is null then
    return null;
  end if;
  return jsonb_build_object('name', called, 'rule', private.plain_link_text(whole ->> 'rule'), 'buys', whole -> 'buys', 'trades', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', t.value -> 'id', 'name', private.plain_link_text(t.value ->> 'name'), 'icon', t.value -> 'icon', 'special_work', private.plain_link_text(t.value ->> 'special_work'),
      'makes', coalesce((
        select jsonb_agg(jsonb_build_object('id', k.value -> 'id', 'name', private.plain_link_text(k.value ->> 'name'), 'note', private.plain_link_text(k.value ->> 'note'),
          -- A condition that the pack keeps for the GM is not named.
          'condition_id', case when exists (
            select 1 from public.campaign_packs cp
            join public.library_entries c on c.pack_id = cp.pack_id and c.kind = 'condition' and c.pack_entry_id = k.value ->> 'condition_id'
            left join public.library_entry_secrets h on h.id = c.id
            where cp.campaign_id = town_shop_for_players.campaign and private.secret_condition('condition', c.data || coalesce(h.data, '{}'::jsonb))
          ) then '' else k.value ->> 'condition_id' end) order by k.at)
        from jsonb_array_elements(t.value -> 'makes') with ordinality k(value, at) where k.value -> 'shown' = 'true'::jsonb
      ), '[]'::jsonb),
      'rows', goods.sold
    ) order by t.at)
    from jsonb_array_elements(whole -> 'trades') with ordinality t(value, at)
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
        'ref', o.value -> 'ref', 'name', o.name, 'make', o.value -> 'make', 'note', case when o.value ->> 'face' is null then private.plain_link_text(o.value ->> 'note') else '' end,
        'price', case when o.value ->> 'face' is null or o.value -> 'made' = 'null'::jsonb then o.value -> 'price' end, 'in_stock', o.value -> 'in_stock'
      ) order by case when common then lower(o.name) end, case when common then o.value ->> 'ref' end, o.at) as sold
      from (
        select r.value, r.at, private.plain_link_text(coalesce(r.value ->> 'face', r.value ->> 'name')) as name
        from jsonb_array_elements(t.value -> 'rows') with ordinality r(value, at)
        where r.value ->> 'make' = '' or exists (
          select 1 from jsonb_array_elements(t.value -> 'makes') k(value) where k.value -> 'id' = r.value -> 'make' and k.value -> 'shown' = 'true'::jsonb
        )
      ) o
    ) goods
    where goods.sold is not null
  ), '[]'::jsonb), 'orders', private.shop_asks_read(campaign, reader, who, entry_key));
end;
$$;

-- The shop and the make of an ask, for the GM's Scene: { shop, make }.
create function private.shop_ask_said(ask uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop', s.shop_name, 'make', s.make_name)
  from private.shop_asks s join public.requests r on r.id = s.id where s.id = ask and private.is_gm(r.campaign_id);
$$;
revoke execute on function private.shop_ask_said(uuid) from public, anon;
grant execute on function private.shop_ask_said(uuid) to authenticated, service_role;

-- As there, and: a town's requests are the GM's here, while they are open, each with its shop and make (a player reads theirs
-- in the Scene's town).
-- builds on: private.scene_part_requests from 20261207110000_perf_733_player_reader_parts.sql
create or replace function private.scene_part_requests(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  from (
    select x.id, x.campaign_id, x.expedition_id, x.group_number, x.requester_id, x.actor_id, x.kind, x.direction, x.text,
      x.cost_text, case when private.is_town_request(x.kind) then x.prompt || coalesce(private.shop_ask_said(x.id), '{}'::jsonb) else x.prompt end as prompt,
      x.entry, x.status, x.answer_kind, x.answer, x.answered_at, x.reply, x.created_at, x.version
    from public.requests x where x.campaign_id = campaign and not x.undone
      and (not private.is_town_request(x.kind)
        or (private.is_gm(campaign) and x.status <> 'withdrawn' and x.closed is null and x.reply is distinct from 'decline'))
    order by x.created_at desc limit 200
  ) r;
$$;

-- Every open ask, offer and order of the campaign, for its GM, the first asked first: as a player reads it, with town_id, item
-- (its bare id, or the made one's), true_name (of a thing that players know by its face alone), special_work (the pack's words
-- on the trade), and usual: the price of all of it at the shop now, null where the shop has none.
create function public.shop_asks_for_gm(campaign uuid) returns jsonb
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
      'name', r.prompt -> 'name', 'count', r.prompt -> 'count', 'item', s.item, 'true_name', s.true_name,
      'special_work', coalesce(now_there.special_work, ''),
      'usual', (select jsonb_object_agg(c.key, c.value::numeric * (r.prompt ->> 'count')::integer) from jsonb_each_text(now_there.price) c),
      'state', t.state, 'price', nullif(r.answer -> 'price', 'null'::jsonb), 'days', nullif(r.answer -> 'days', 'null'::jsonb),
      'ready_at', t.ready_at, 'ready', coalesce(t.ready_at <= now_at, false)) order by r.created_at, r.id)
    from public.requests r
    join private.shop_asks s on s.id = r.id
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
    where r.campaign_id = campaign and r.kind = 'shopAsk' and private.shop_ask_open(r)
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.shop_asks_for_gm(uuid) from public, anon;
grant execute on function public.shop_asks_for_gm(uuid) to authenticated, service_role;
