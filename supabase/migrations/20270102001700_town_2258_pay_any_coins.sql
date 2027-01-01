-- A price is paid with any coins, with change (#2258; docs/specs/town.md, TWN8; ruling twn-34). Data and logic only: no
-- screen, and no command uses it yet.
--   1. private.campaign_coin_worths: what each of the setting's coins is worth, by the rule of
--      private.campaign_coin_keys (the top rules set that names a coin wins), which stays as it is.
--   2. private.pay_price: takes a price from one purse. Every payment in a town calls it.
--   3. private.payment_commands: the closed list of commands whose Undo puts back coins and other rows together. It
--      starts empty. A ticket that adds such a command adds its name here, in its own migration.
--   4. private.is_payment, private.undo_payment and private.undo_own_payment: that Undo, whole or refused whole.
--   5. private.undo_as_gm and public.undo_request send a payment there. Every other Undo goes where it went; the plain
--      coin commands keep private.coin_action_lines.
-- Replaces the two functions of (5), with the same signatures, settings and rights. Drops, renames and deletes nothing;
-- changes no row and no read rule.

-- 1. The coins' worth -------------------------------------------------------------------------------------------------------

-- Each coin's key and its worth in the setting's base coin, { "heron": 10, "bit": 1 }; {} when no rules set names one. A
-- key listed twice is read once, the first time (denominationsOf, src/modules/inventory/coinWords.ts).
create function private.campaign_coin_worths(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  i integer;
  worths jsonb;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    select jsonb_object_agg(first.key, first.worth) into worths
    from (
      select distinct on (c.value ->> 'key') c.value ->> 'key' as key, (c.value ->> 'valueInBase')::bigint as worth
      from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'currency') = 'array' then sets -> i -> 'currency' else '[]'::jsonb end)
        with ordinality c(value, place)
      where jsonb_typeof(c.value) = 'object'
        and jsonb_typeof(c.value -> 'key') = 'string' and length(c.value ->> 'key') between 1 and 40
        and c.value ->> 'key' = private.stock_trim(c.value ->> 'key')
        and jsonb_typeof(c.value -> 'valueInBase') = 'number' and (c.value ->> 'valueInBase') ~ '^[1-9][0-9]{0,8}$'
      order by c.value ->> 'key', c.place
    ) first;
    if worths is not null then
      return worths;
    end if;
  end loop;
  return '{}'::jsonb;
end;
$$;
revoke execute on function private.campaign_coin_worths(uuid) from public, anon, authenticated;

-- 2. The payment ------------------------------------------------------------------------------------------------------------

-- Takes a price (coins by key, as a purse holds them) from a purse, in any coins of that worth, and puts the change back.
-- The order is twn-34's: the price's own coins, then smaller ones, the dearest first, then larger ones, the cheapest
-- first. The change is the fewest coins that make it. A coin the setting doesn't name has no known worth: it is never
-- taken for another coin, and a price in it is paid in that coin alone.
--   Answers true when it paid, false when this same request paid already: the caller then changes nothing more. A price
--   of 0 writes no line, so it answers true each time: the caller looks for a repeat on its own rows too.
--   Too little coin is refused with "<Name> needs <n> <coin> more." (code GR425; detail: the name and the missing coins,
--   in the price's coin and smaller ones, for the app's own words), and nothing changes.
-- The caller checks who is asking first, then names the line (private.begin_coin_action). It pays from one purse once in
-- a request: two prices of one tap are one price here, or the Undo is refused.
create function private.pay_price(purse uuid, price jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses;
  worths jsonb;
  left_coins jsonb;
  coin record;
  held numeric;
  taken numeric;
  -- What is still to pay, in the base coin; below 0, the change.
  due numeric := 0;
  -- The dearest coin of the price that the purse ran out of.
  top numeric := 0;
  lacking numeric;
  missing jsonb := '{}'::jsonb;
  whose text;
begin
  if price is null or not private.is_coin_map(price) then
    raise exception 'A price is a whole number of coins, 0 or more.' using errcode = '22023';
  end if;
  -- Locked before the repeat check and before the coins are read, so two payments at once count from what is left.
  perform private.lock_purses(array[purse]);
  p := private.purse_now(purse);
  if p.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('purses', p.id) then
    return false;
  end if;
  worths := private.campaign_coin_worths(p.campaign_id);
  left_coins := p.coins;

  -- The price's own coins.
  for coin in select c.key, c.value::numeric as n, (worths ->> c.key)::numeric as worth from jsonb_each_text(price) c where c.value::numeric > 0 loop
    held := coalesce((left_coins ->> coin.key)::numeric, 0);
    taken := least(held, coin.n);
    left_coins := left_coins || jsonb_build_object(coin.key, held - taken);
    if taken < coin.n then
      if coin.worth is null then
        missing := missing || jsonb_build_object(coin.key, coin.n - taken);
      else
        due := due + (coin.n - taken) * coin.worth;
        top := greatest(top, coin.worth);
      end if;
    end if;
  end loop;

  -- Too little in all: what is missing, rounded up to the setting's least coin.
  select due - coalesce(sum(w.value::numeric * coalesce((left_coins ->> w.key)::numeric, 0)), 0) into lacking from jsonb_each_text(worths) w;
  if lacking > 0 then
    for coin in select w.key, w.value::numeric as worth, row_number() over (order by w.value::numeric, w.key desc) = 1 as least_one
      from jsonb_each_text(worths) w where w.value::numeric <= top order by w.value::numeric desc, w.key
    loop
      taken := case when coin.least_one then ceil(lacking / coin.worth) else floor(lacking / coin.worth) end;
      if taken > 0 then
        missing := missing || jsonb_build_object(coin.key, taken);
        lacking := lacking - taken * coin.worth;
      end if;
    end loop;
  end if;
  if missing <> '{}'::jsonb then
    whose := coalesce((select a.name from public.actors a where a.id = p.actor_id), case when p.location_id is not null then 'The stash' end, 'That purse');
    raise exception '% needs % more.', whose,
      (select string_agg((m.value || ' ' || m.key), ', ' order by (worths ->> m.key)::numeric desc nulls last, m.key) from jsonb_each_text(missing) m)
      using errcode = 'GR425', detail = jsonb_build_object('name', whose, 'missing', missing)::text;
  end if;

  -- Smaller coins, never past what is due.
  for coin in select w.key, w.value::numeric as worth from jsonb_each_text(worths) w where w.value::numeric <= top order by w.value::numeric desc, w.key loop
    held := coalesce((left_coins ->> coin.key)::numeric, 0);
    taken := least(held, floor(due / coin.worth));
    left_coins := left_coins || jsonb_build_object(coin.key, held - taken);
    due := due - taken * coin.worth;
  end loop;
  -- What they can't make up: the cheapest coins that cover it.
  for coin in select w.key, w.value::numeric as worth from jsonb_each_text(worths) w order by w.value::numeric, w.key loop
    exit when due <= 0;
    held := coalesce((left_coins ->> coin.key)::numeric, 0);
    taken := least(held, ceil(due / coin.worth));
    left_coins := left_coins || jsonb_build_object(coin.key, held - taken);
    due := due - taken * coin.worth;
  end loop;
  -- The change.
  for coin in select w.key, w.value::numeric as worth from jsonb_each_text(worths) w order by w.value::numeric desc, w.key loop
    exit when due >= 0;
    taken := floor(-due / coin.worth);
    left_coins := left_coins || jsonb_build_object(coin.key, coalesce((left_coins ->> coin.key)::numeric, 0) + taken);
    due := due + taken * coin.worth;
  end loop;
  if due <> 0 then
    -- Only in a setting whose least coin doesn't divide the others: no coin is ever lost.
    raise exception 'No coins make the change for that. Pay with other coins.';
  end if;

  -- A coin at none leaves the purse, as in private.change_purse. (No coin can pass the most a purse holds, 999,999,999: one
  -- held in such a number is always taken before a dearer coin that would bring it back as change.)
  select coalesce(jsonb_object_agg(c.key, c.value::numeric), '{}'::jsonb) into left_coins from jsonb_each_text(left_coins) c where c.value::numeric > 0;
  if left_coins <> p.coins then
    update public.purses t set coins = left_coins where t.id = p.id;
  end if;
  return true;
end;
$$;
revoke execute on function private.pay_price(uuid, jsonb) from public, anon, authenticated;

-- 3. The closed list --------------------------------------------------------------------------------------------------------

-- The commands whose Undo puts back coins and other rows together. Only a command whose purse line is written by a
-- database function under that name (private.begin_coin_action) may be listed. No one signed in reads or writes it.
create table private.payment_commands (
  name text primary key references public.logged_commands (name) on update cascade
);
alter table private.payment_commands enable row level security;
revoke all on private.payment_commands from public, anon, authenticated;
grant select, insert, update, delete on private.payment_commands to service_role;

-- 4. Its Undo ---------------------------------------------------------------------------------------------------------------

-- Whether a line belongs to a payment (or to the Undo of one): its action holds coins, each of them by a listed command.
create function private.is_payment(event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(bool_and(exists (select 1 from private.payment_commands c where c.name = e.type)), false)
  from public.events asked
  join public.events picked on picked.id = coalesce(asked.reverts_event_id, asked.id)
  join public.events e on e.campaign_id = picked.campaign_id and e.target_table = 'purses'
    and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id))
  where asked.id = is_payment.event_id;
$$;
revoke execute on function private.is_payment(uuid) from public, anon;
grant execute on function private.is_payment(uuid) to authenticated, service_role;

-- Undoes a payment with every other row of its action, or refuses it whole. The rows are checked and put back by
-- private.undo_body, as in every Undo ("That's changed since. Undo the later change first."; "That was already undone.").
-- Refused before that:
--   an action with a reversal among its lines, or with two lines on one purse (two payments under one request id);
--   for a player, a purse no longer their own or no longer in play, and an action whose lines were not all written by one
--   database transaction. A player's Undo runs here with the database's rights, and a device picks its own request id:
--   without that check, a player could add a change of an item to a payment's action, give the item away, and have this
--   Undo change it in another's pack. So a listed command that a player runs writes all its rows in one call, and none
--   of them inside an exception block (a block writes under an id of its own).
create function private.undo_payment(event_id uuid, as_gm boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  own_request uuid := gen_random_uuid();
  ids uuid[];
  purses uuid[];
  purse_lines integer;
  reversals integer;
  writers integer;
  reversed uuid[];
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.reverts_event_id is not null then
    raise exception 'An Undo of a payment can''t be undone. Pay again instead.';
  end if;
  select array_agg(e.id), array_agg(distinct e.target_id) filter (where e.target_table = 'purses'),
         count(*) filter (where e.target_table = 'purses'), count(e.reverts_event_id), count(distinct e.xmin::text)
    into ids, purses, purse_lines, reversals, writers
  from public.events e
  where e.campaign_id = picked.campaign_id
    and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id));
  if reversals > 0 or purse_lines <> cardinality(purses) or (not as_gm and writers > 1) then
    raise exception 'That can''t be undone.';
  end if;
  perform private.lock_purses(purses);
  if not as_gm and exists (select 1 from public.purses p where p.id = any (purses) and not private.owns_purse(p)) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  -- The reversal lines are filed under an id of the database's own, as private.undo_coin_checked files them.
  perform set_config('grimoire.request_id', own_request::text, true);
  perform set_config('grimoire.event_type', 'event.undo', true);
  perform private.undo_body(event_id);
  perform set_config('grimoire.request_id', '', true);
  perform set_config('grimoire.event_type', '', true);
  -- Whole, or nothing stands: each line reversed, once. (A line that reverses nothing is a follow-on of the Undo, such as
  -- what a clock put back brings.)
  select coalesce(array_agg(e.reverts_event_id), '{}') into reversed
  from public.events e where e.request_id = own_request and e.reverts_event_id is not null;
  if not (reversed @> ids and ids @> reversed and cardinality(reversed) = cardinality(ids)) then
    raise exception 'That can''t be undone.';
  end if;
end;
$$;
revoke execute on function private.undo_payment(uuid, boolean) from public, anon, authenticated;

-- A player's Undo of their own payment. private.undo_body then checks that they can see the line they picked.
create function private.undo_own_payment(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_payment(event_id) or not exists (
    select 1 from public.events e where e.id = event_id and private.is_member(e.campaign_id) and e.actor_user_id = (select auth.uid())
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.undo_payment(event_id, false);
end;
$$;
revoke execute on function private.undo_own_payment(uuid) from public, anon;
grant execute on function private.undo_own_payment(uuid) to authenticated, service_role;

-- 5. The two doors ----------------------------------------------------------------------------------------------------------

-- As before, and: a payment goes back whole (above). A night's own check comes before it too, for a night that took coin.
-- builds on: private.undo_as_gm(uuid) from 20261226021555_m13_1804_group_nights.sql
create or replace function private.undo_as_gm(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
begin
  if not exists (select 1 from public.events e where e.id = event_id and private.is_gm(e.campaign_id)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.is_payment(event_id) then
    perform private.undo_check_night(event_id);
    perform private.undo_payment(event_id, true);
    return;
  end if;
  select * into picked from public.events e where e.id = event_id;
  if picked.target_table = 'purses' or exists (
    select 1 from public.events e
    where e.campaign_id = picked.campaign_id and picked.request_id is not null and e.request_id = picked.request_id
      and e.actor_user_id is not distinct from picked.actor_user_id and e.target_table = 'purses'
  ) then
    perform private.undo_coin_checked(event_id, private.coin_action_lines(picked, true));
    return;
  end if;
  perform private.undo_check_night(event_id);
  perform private.undo_body(event_id);
end;
$$;

-- As before, and: a player's own payment goes back whole, whichever of its lines they picked.
-- builds on: public.undo_request(uuid) from 20261230000070_km2_1870_dead_to_stash.sql
create or replace function public.undo_request(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
begin
  -- Only an entry this person can see (the events reading rule applies here).
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Fix 4: a line of the action is now the GM's (a hide, or a tell undone, since): the player's Undo would act on part
  -- of it, losing or doubling things. The GM reads every line, so the GM's Undo runs as before. Fix 5: a player who is
  -- not the action's author is refused as every branch below refuses one, saying nothing of that line.
  if not private.is_gm(picked.campaign_id) and private.request_has_gm_only_line(event_id) then
    if picked.actor_user_id is distinct from (select auth.uid()) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  if picked.type = 'stash.divide' and picked.reverts_event_id is null then
    perform private.undo_divide(event_id);
  elsif picked.type = 'inventory.markCondition' and picked.reverts_event_id is null and private.marked_part_of(event_id) is not null then
    perform private.undo_marked_part(event_id);
  elsif private.is_gm(picked.campaign_id) and picked.type = 'character.die' and picked.reverts_event_id is null then
    perform private.undo_death(event_id);
  elsif private.is_gm(picked.campaign_id) and exists (
    select 1 from public.events d where d.id = picked.reverts_event_id and d.type = 'character.die'
  ) then
    raise exception 'The Undo of a death can''t be undone. Mark the character dead again instead.';
  elsif private.is_gm(picked.campaign_id) then
    perform private.undo_as_gm(event_id);
  elsif private.is_payment(event_id) then
    perform private.undo_own_payment(event_id);
  elsif picked.type = 'travel.forceMarch' and picked.target_table = 'travel_groups' and picked.audience = 'group' then
    perform private.undo_own_march(event_id);
  elsif picked.type = 'rest.answerGroup' and picked.reverts_event_id is null then
    perform private.undo_group_rest(event_id);
  elsif picked.target_table = 'purses' and picked.type in ('purse.spend', 'purse.give', 'purse.take') then
    perform private.undo_coin_as_author(event_id);
  elsif picked.target_table = 'purses' and picked.type = 'purse.add' then
    perform private.undo_own_coin_add(event_id);
  else
    perform private.undo_body(event_id);
  end if;
end;
$$;
