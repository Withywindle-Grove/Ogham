-- Coins that a character stores at a town's money changer (#2268; docs/specs/town.md, TWN10, "Stored", "Deposit" and
-- "Withdraw"; L8, L9, L15; twn-42, twn-49, twn-68, twn-77). Data and logic only: the screens come in a thread of their own.
--   1. public.town_deposits: one row for each deposit: whose, in which town, the coin, the count, what is still there, the
--      time. The coins are in no purse, so nothing that weighs or counts a purse has them. public.town_coin_asks: one row
--      for each withdrawal that a fee makes wait for the GM; one open row a character in a town.
--      WHO MAY READ THEM: the character's player and the GM. Only an Undo writes to them through the API.
--   2. The rules of the setting's stored place (private.stored_rule), the day from which a deposit is free
--      (private.stored_free_at, by the campaign's calendar), and the sums. src/testing/storedCoinsCases.ts holds
--      private.stored_fee and private.stored_get, and the app's own, to one table of cases.
--   3. The reads: public.stored_coins_for_players, public.stored_coins_for_gm. A pop-up asks when it opens; nothing goes into
--      the page's one read.
--   4. The commands: shop.storeCoins, shop.takeCoins (no fee due), shop.askCoins, shop.cancelCoins, shop.giveCoins (the GM
--      confirms). Each is the character's own trade (L8), and so is its Undo.
-- builds on (calls, replaces nothing): private.setting_list, private.money_changer, private.coins_worth, private.inn_guest,
-- private.town_where, private.town_names_to, private.campaign_units, private.change_purse, private.left_item_told,
-- private.own_room_undone, private.town_rooms_by_functions.
-- Replaces no function. Drops, renames and deletes no data; changes no stored row and no read rule.
-- Codes for the app: GR422 more than the purse, or the store, holds; GR423 more than the purse can hold; GR426 another fee
-- than the person read (detail: the sum now).

-- 1. --------------------------------------------------------------------------------------------------------------------

create table public.town_deposits (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  coin text not null check (length(coin) between 1 and 40),
  count integer not null check (count between 1 and 999999999),
  -- What is still there of it.
  count_left integer not null,
  -- The clock when it was stored: its free time counts from that day.
  stored_seconds bigint not null check (stored_seconds >= 0),
  undone boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  constraint town_deposits_left check (count_left between 0 and count)
);
create index town_deposits_actor on public.town_deposits (actor_id, town_id) where count_left > 0 and not undone;
create index town_deposits_actors on public.town_deposits (actor_id);
create index town_deposits_campaign on public.town_deposits (campaign_id);
create index town_deposits_town on public.town_deposits (town_id);
create index town_deposits_author on public.town_deposits (created_by);
comment on table public.town_deposits is 'Coins that a character stored in a town (#2268), one row a deposit. Read by the character''s player and the GM.';

create table public.town_coin_asks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  coin text not null check (length(coin) between 1 and 40),
  count integer not null check (count between 1 and 999999999),
  asked_seconds bigint not null,
  -- It waits (null), or how it ended; the fee that was taken.
  ended_by text check (ended_by in ('given', 'cancelled')),
  ended_seconds bigint,
  fee jsonb,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  constraint town_coin_asks_ended check ((ended_by is null) = (ended_seconds is null) and (ended_by is not distinct from 'given') = (fee is not null))
);
create unique index town_coin_asks_one_open on public.town_coin_asks (actor_id, town_id) where ended_by is null;
create index town_coin_asks_actor on public.town_coin_asks (actor_id);
create index town_coin_asks_campaign on public.town_coin_asks (campaign_id);
create index town_coin_asks_town on public.town_coin_asks (town_id);
create index town_coin_asks_author on public.town_coin_asks (created_by);
comment on table public.town_coin_asks is 'A withdrawal of stored coins that waits for the GM, or waited (#2268). Read by the character''s player and the GM.';

alter table public.town_deposits enable row level security;
alter table public.town_coin_asks enable row level security;
revoke all on public.town_deposits, public.town_coin_asks from anon, authenticated;
grant select, update on public.town_deposits, public.town_coin_asks to authenticated;
grant select, insert, update, delete on public.town_deposits, public.town_coin_asks to service_role;
create policy "town deposits: the GM, and each player their own" on public.town_deposits
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
create policy "town coin asks: the GM, and each player their own" on public.town_coin_asks
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through these two (private.town_rooms_by_functions).
create policy "town deposits: an undo" on public.town_deposits
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));
create policy "town coin asks: an undo" on public.town_coin_asks
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

-- An Undo that opens a request again, while the character has asked anew.
create function private.town_coin_ask_opened() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.town_coin_asks t where t.actor_id = new.actor_id and t.town_id = new.town_id and t.id <> new.id and t.ended_by is null) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return new;
end;
$$;
revoke execute on function private.town_coin_ask_opened() from public, anon, authenticated;

-- The devices of the character's player and of the GMs read again; the campaign's own signal says no more than the clock.
-- The campaign's tick before any person's (#2183).
create function private.stored_coins_told() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('grimoire.own_trade', true), '') = 'on' then
    perform private.tick_campaign(new.campaign_id);
    perform private.left_item_told(new.campaign_id, new.actor_id);
  end if;
  return null;
end;
$$;
revoke execute on function private.stored_coins_told() from public, anon, authenticated;

create function private.log_audience_town_deposits(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_town_left_items(old_row, new_row) a;
$$;
create function private.log_audience_town_coin_asks(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_town_left_items(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_town_deposits(jsonb, jsonb), private.log_audience_town_coin_asks(jsonb, jsonb) from public, anon, authenticated;

create trigger own_room_undone before update on public.town_deposits
  for each row execute function private.own_room_undone();
create trigger own_room_undone before update on public.town_coin_asks
  for each row execute function private.own_room_undone();
create trigger town_deposits_by_functions before insert or update on public.town_deposits
  for each row execute function private.town_rooms_by_functions();
create trigger town_coin_asks_by_functions before insert or update on public.town_coin_asks
  for each row execute function private.town_rooms_by_functions();
create trigger town_coin_ask_opened before update on public.town_coin_asks
  for each row when (old.ended_by is not null and new.ended_by is null) execute function private.town_coin_ask_opened();
create trigger refuse_when_retired before insert or update or delete on public.town_deposits
  for each row execute function private.refuse_when_retired();
create trigger refuse_when_retired before insert or update or delete on public.town_coin_asks
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_deposits
  for each row execute function private.log_change();
create trigger log_change after insert or update on public.town_coin_asks
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.town_deposits
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger tick_campaign after insert or update or delete on public.town_coin_asks
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger stored_coins_told after insert or update on public.town_deposits
  deferrable initially deferred for each row execute function private.stored_coins_told();
create constraint trigger stored_coins_told after insert or update on public.town_coin_asks
  deferrable initially deferred for each row execute function private.stored_coins_told();

insert into public.undoable_tables (name) values ('town_deposits'), ('town_coin_asks');
insert into public.undoable_makings (name) values ('shop.storeCoins');
insert into public.logged_commands (name, level, gm_only) values
  ('shop.storeCoins', 'simple', false), ('shop.takeCoins', 'simple', false), ('shop.askCoins', 'simple', false), ('shop.cancelCoins', 'simple', false), ('shop.giveCoins', 'simple', true);
-- A cancel, and a fee that is all of the coins, move no purse: their row here makes their Undo the character's own.
insert into private.payment_commands (name, own_trade) values
  ('shop.storeCoins', true), ('shop.takeCoins', true), ('shop.askCoins', true), ('shop.cancelCoins', true), ('shop.giveCoins', true);

-- 2. --------------------------------------------------------------------------------------------------------------------

-- The setting's place to store coins, the first with a name: { fee, after }; null: none. `fee`: { share } in percent (one
-- with no unit is a percent too) or { coins }, an amount that the pack writes as words or as coins; null: none, or none
-- that names the setting's coins. `after`: { amount, unit }, the time past which a deposit is free (a number is of days);
-- null: it never is.
create function private.stored_rule(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  place jsonb := (select s.entry from private.setting_list(campaign, 'downtime', 'storedPlaces') with ordinality s(entry, at) where private.book_words(s.entry -> 'name') is not null order by s.at limit 1);
  asked jsonb;
  after jsonb;
  words text;
  sum jsonb;
  fee jsonb;
begin
  if place is null then
    return null;
  end if;
  asked := place -> 'fee';
  if jsonb_typeof(asked) = 'object' then
    after := nullif(asked -> 'freeAfter', 'null'::jsonb);
    asked := asked - 'freeAfter';
  end if;
  after := coalesce(after, nullif(place -> 'freeAfter', 'null'::jsonb));
  if jsonb_typeof(after) <> 'object' then
    after := jsonb_build_object('amount', after, 'unit', 'day');
  end if;
  after := jsonb_build_object('amount', least(private.whole_number(after -> 'amount'), 999999), 'unit', regexp_replace(lower(private.stock_trim(after ->> 'unit')), 's$', ''));

  if jsonb_typeof(asked) = 'object' and asked ? 'share' then
    if coalesce(asked ->> 'unit', 'percent') = 'percent' and jsonb_typeof(asked -> 'share') = 'number' and (asked ->> 'share')::numeric >= 0 then
      fee := jsonb_build_object('share', asked -> 'share');
    end if;
  else
    words := case jsonb_typeof(asked)
      when 'string' then private.stock_trim(asked #>> '{}')
      when 'object' then (select string_agg((c.value #>> '{}') || ' ' || c.key, ' ') from jsonb_each(asked) c where jsonb_typeof(c.value) = 'number' and c.value <> '0'::jsonb)
    end;
    if words ~ '^\d{1,9}\s+\S+(\s+\d{1,9}\s+\S+)*$' then
      select jsonb_object_agg(w.found[2], w.found[1]::bigint) into sum from regexp_matches(regexp_replace(words, ',(?=\s)', '', 'g'), '(\d+)\s+(\S+)', 'g') w(found);
      if not exists (select 1 from jsonb_object_keys(sum) k where not private.campaign_coin_worths(campaign) ? k) then
        fee := jsonb_build_object('coins', sum);
      end if;
    end if;
  end if;
  return jsonb_build_object('fee', fee, 'after', case when jsonb_typeof(after -> 'amount') = 'number' and after ->> 'unit' in ('day', 'week', 'month') then after end);
end;
$$;
revoke execute on function private.stored_rule(uuid) from public, anon, authenticated;

-- The day that is `months` months after `from_day` (both counted in whole days of the clock) in the campaign's calendar: the
-- same day of that month, or its last one where it is shorter (ours). A month's extra days are its last days, as the app
-- counts them (src/modules/expedition/clock.ts, dateAfter). With no calendar, or no date for the start of the clock, a
-- month is 30 days (ours).
create function private.months_on(campaign uuid, from_day bigint, months integer) returns bigint
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  calendar jsonb;
  lengths bigint[];
  first jsonb;
  year bigint;
  place bigint;
  whole_years bigint;
  at integer := 1;
  target bigint;
  start_day bigint;
begin
  select e.data into calendar
  from public.campaign_packs cp join public.packs p on p.id = cp.pack_id join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'calendar'
  where cp.campaign_id = campaign order by (p.kind = 'homebrew') desc, cp.priority desc, p.id, e.id limit 1;
  select array_agg(private.whole_of(m.value -> 'days') + (
    select count(*) from jsonb_array_elements(case when jsonb_typeof(m.value -> 'extraDays') = 'array' then m.value -> 'extraDays' else '[]'::jsonb end) x(value)
    where jsonb_typeof(x.value -> 'id') = 'string' and jsonb_typeof(x.value -> 'name') = 'string'
  ) order by m.at) into lengths
  from jsonb_array_elements(case when jsonb_typeof(calendar -> 'months') = 'array' then calendar -> 'months' else '[]'::jsonb end) with ordinality m(value, at)
  where jsonb_typeof(m.value -> 'name') = 'string' and private.whole_of(m.value -> 'days') is not null;
  first := (select c.settings -> 'calendarStart' from public.campaigns c where c.id = campaign);
  if private.whole_of(first -> 'month') is null or private.whole_of(first -> 'day') is null then
    first := calendar -> 'defaultStart';
  end if;
  start_day := private.whole_of(first -> 'day');
  if lengths is null or private.whole_of(first -> 'month') is null or start_day is null
    or private.whole_of(first -> 'month') > cardinality(lengths) or start_day > lengths[private.whole_of(first -> 'month')] then
    return from_day + 30 * months::bigint;
  end if;
  select sum(l) into year from unnest(lengths) l;
  -- Days since the first day of the first year: of the clock's start, then of the day asked about.
  start_day := start_day - 1 + (select coalesce(sum(lengths[i]), 0) from generate_series(1, private.whole_of(first -> 'month') - 1) i);
  place := (start_day + from_day) % year;
  whole_years := (start_day + from_day) / year;
  while place >= lengths[at] loop
    place := place - lengths[at];
    at := at + 1;
  end loop;
  target := at - 1 + months::bigint;
  whole_years := whole_years + target / cardinality(lengths);
  at := (target % cardinality(lengths))::integer + 1;
  return whole_years * year + (select coalesce(sum(lengths[i]), 0) from generate_series(1, at - 1) i) + least(place, lengths[at] - 1) - start_day;
end;
$$;
revoke execute on function private.months_on(uuid, bigint, integer) from public, anon, authenticated;

-- When a deposit of that time is free: the start of a day, in the clock's seconds; null: never.
create function private.stored_free_at(campaign uuid, stored bigint, after jsonb) returns bigint
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  units jsonb;
  day bigint;
  amount integer := (after ->> 'amount')::integer;
begin
  if amount is null then
    return null;
  end if;
  units := private.campaign_units(campaign, private.campaign_rules_sets(campaign));
  day := (units ->> 'day')::bigint;
  return day * case after ->> 'unit'
    when 'month' then private.months_on(campaign, stored / day, amount)
    when 'week' then stored / day + amount * ((units ->> 'week')::bigint / day)
    else stored / day + amount
  end;
end;
$$;
revoke execute on function private.stored_free_at(uuid, bigint, jsonb) from public, anon, authenticated;

create function private.coins_total(worths jsonb, sum jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce(sum(c.value::numeric * (coins_total.worths ->> c.key)::numeric), 0) from jsonb_each_text(coins_total.sum) c;
$$;
revoke execute on function private.coins_total(jsonb, jsonb) from public, anon, authenticated;

-- The fee on `owing` coins that are not free yet, in coins no dearer than theirs; {} for none. A share is rounded up to whole
-- least coins, as the money changer's (private.change_sum). An amount is due once. No fee is more than those coins.
create function private.stored_fee(worths jsonb, coin text, owing numeric, fee jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
#variable_conflict use_variable
declare
  base numeric := owing * (worths ->> coin)::numeric;
  least_worth numeric;
  least_coin text;
  due numeric;
  said jsonb;
begin
  if base = 0 or coalesce(jsonb_typeof(fee), 'null') = 'null' then
    return '{}'::jsonb;
  end if;
  select w.key, w.value::numeric into least_coin, least_worth from jsonb_each_text(worths) w order by w.value::numeric, w.key limit 1;
  if fee ? 'share' then
    due := ceil(base * round((fee ->> 'share')::numeric, 6) / 100 / least_worth) * least_worth;
  else
    due := private.coins_total(worths, fee -> 'coins');
    if due <= base then
      return fee -> 'coins';
    end if;
  end if;
  due := least(due, base);
  said := private.coins_worth(worths, due, coin);
  return case when (said ->> 'left')::numeric = 0 then said -> 'coins' else jsonb_build_object(least_coin, div(due, least_worth)) end;
end;
$$;
revoke execute on function private.stored_fee(jsonb, text, numeric, jsonb) from public, anon, authenticated;

-- What `how_many` coins come to once `fee` (coins) is taken out of them: { get }, or { no }: `much`, the fee is more than
-- they are; `rest`, no coins make it.
create function private.stored_get(worths jsonb, coin text, how_many numeric, fee jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
#variable_conflict use_variable
declare
  over numeric := how_many * (worths ->> coin)::numeric - private.coins_total(worths, fee);
  said jsonb;
begin
  if over < 0 then
    return '{"no": "much"}'::jsonb;
  end if;
  said := private.coins_worth(worths, over, coin);
  return case when (said ->> 'left')::numeric = 0 then jsonb_build_object('get', said -> 'coins') else '{"no": "rest"}'::jsonb end;
end;
$$;
revoke execute on function private.stored_get(jsonb, text, numeric, jsonb) from public, anon, authenticated;

-- A withdrawal as it would be now: { has, left, fee, get }, or `no` for `get`; only { has } when there are fewer. `left`:
-- what stays of each deposit that it takes from, the oldest first.
create function private.stored_out(campaign uuid, actor uuid, town uuid, coin text, how_many integer, rule jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  worths jsonb := private.campaign_coin_worths(campaign);
  now_seconds bigint := private.clock_now(campaign);
  has bigint := 0;
  wanted bigint := how_many;
  owing bigint := 0;
  taken bigint;
  stays jsonb := '{}'::jsonb;
  d public.town_deposits;
  fee jsonb;
begin
  for d in
    select * from public.town_deposits t
    where t.campaign_id = campaign and t.actor_id = actor and t.town_id = town and t.coin = stored_out.coin and t.count_left > 0 and not t.undone
    order by t.stored_seconds, t.created_at, t.id
  loop
    has := has + d.count_left;
    continue when wanted = 0;
    taken := least(wanted, d.count_left);
    wanted := wanted - taken;
    stays := stays || jsonb_build_object(d.id, d.count_left - taken);
    if coalesce(private.stored_free_at(campaign, d.stored_seconds, rule -> 'after') > now_seconds, true) then
      owing := owing + taken;
    end if;
  end loop;
  if wanted > 0 or not worths ? coin then
    return jsonb_build_object('has', has);
  end if;
  fee := private.stored_fee(worths, coin, owing, rule -> 'fee');
  return jsonb_build_object('has', has, 'left', stays, 'fee', fee) || private.stored_get(worths, coin, how_many, fee);
end;
$$;
revoke execute on function private.stored_out(uuid, uuid, uuid, text, integer, jsonb) from public, anon, authenticated;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- The town where the character is, when it has the money changer behind `entry_key` and the setting has a place to store
-- coins; null for none, or for one that `reader` may not know of (null: the GM, for whom it may be shut).
create function private.coin_store_town(campaign uuid, actor uuid, entry_key text, reader uuid) returns uuid
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  tw public.places;
begin
  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  if tw.id is null or private.money_changer(tw, entry_key) is null or not private.has_stored_place(campaign)
    or (reader is not null and not exists (
      select 1 from private.town_names_to(tw, reader) n where n.entry_key = coin_store_town.entry_key and n.listed and n.service
    )) then
    return null;
  end if;
  return tw.id;
end;
$$;
revoke execute on function private.coin_store_town(uuid, uuid, text, uuid) from public, anon, authenticated;

-- What one character has stored in one town: { coins: { "<coin>": [{ count, since, free_at, free }] }, request }. The oldest
-- deposit first. `request`: { id, coin, count, fee, get }, the sum as it is now, without `get` when it can't be made.
create function private.stored_there(campaign uuid, actor uuid, town uuid, rule jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  now_seconds bigint := private.clock_now(campaign);
  found jsonb;
  ask public.town_coin_asks;
begin
  select coalesce(jsonb_object_agg(c.coin, c.deposits), '{}'::jsonb) into found from (
    select t.coin, jsonb_agg(jsonb_build_object('count', t.count_left, 'since', t.stored_seconds, 'free_at', f.at, 'free', coalesce(f.at <= now_seconds, false))
      order by t.stored_seconds, t.created_at, t.id) as deposits
    from public.town_deposits t cross join lateral private.stored_free_at(campaign, t.stored_seconds, rule -> 'after') f(at)
    where t.campaign_id = campaign and t.actor_id = actor and t.town_id = town and t.count_left > 0 and not t.undone
    group by t.coin
  ) c;
  select * into ask from public.town_coin_asks t where t.campaign_id = campaign and t.actor_id = actor and t.town_id = town and t.ended_by is null;
  return jsonb_build_object('coins', found, 'request', case when ask.id is not null then
    jsonb_build_object('id', ask.id, 'coin', ask.coin, 'count', ask.count) || (private.stored_out(campaign, actor, town, ask.coin, ask.count, rule) - array['has', 'left', 'no']) end);
end;
$$;
revoke execute on function private.stored_there(uuid, uuid, uuid, jsonb) from public, anon, authenticated;

-- What the character `who` has stored in the town that they are in, as their player reads it: private.stored_there with `fee`
-- (private.stored_rule) and `worths`; null when coins are stored at no money changer that they may know of, and the answer
-- does not tell why. The GM reads it as that player (`as_player`).
create function public.stored_coins_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  town uuid;
  rule jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  town := private.coin_store_town(campaign, who, entry_key, reader);
  if town is null then
    return null;
  end if;
  rule := private.stored_rule(campaign);
  return private.stored_there(campaign, who, town, rule) || jsonb_build_object('fee', rule -> 'fee', 'worths', private.campaign_coin_worths(campaign));
end;
$$;
revoke execute on function public.stored_coins_for_players(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.stored_coins_for_players(uuid, uuid, text, uuid) to authenticated, service_role;

-- All that is stored in the campaign, by town: { open, fee, worths, held: [{ town_id, actor_id, coins, request }] }. `open`:
-- the setting has a stored place now. Null for anyone who is not the GM.
create function public.stored_coins_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  rule jsonb;
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  rule := private.stored_rule(campaign);
  return jsonb_build_object('open', rule is not null, 'fee', rule -> 'fee', 'worths', private.campaign_coin_worths(campaign), 'held', coalesce((
    select jsonb_agg(private.stored_there(campaign, h.actor_id, h.town_id, rule) || jsonb_build_object('town_id', h.town_id, 'actor_id', h.actor_id) order by p.name, h.town_id, a.name, h.actor_id)
    from (
      select t.town_id, t.actor_id from public.town_deposits t where t.campaign_id = campaign and t.count_left > 0 and not t.undone
      union
      select t.town_id, t.actor_id from public.town_coin_asks t where t.campaign_id = campaign and t.ended_by is null
    ) h join public.places p on p.id = h.town_id join public.actors a on a.id = h.actor_id
  ), '[]'::jsonb));
end;
$$;
revoke execute on function public.stored_coins_for_gm(uuid) from public, anon;
grant execute on function public.stored_coins_for_gm(uuid) to authenticated, service_role;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- The character of the person asking, or any for the GM (private.inn_guest), with their purse locked: every command here
-- waits on it before it reads the coins, the store or the request.
create function private.store_guest(campaign uuid, actor uuid) returns public.actors
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
begin
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = actor and p.campaign_id = campaign));
  return who;
end;
$$;
revoke execute on function private.store_guest(uuid, uuid) from public, anon, authenticated;

-- That town, for a command, or a refusal in one answer for every reason (L15).
create function private.store_visit(campaign uuid, actor uuid, entry_key text, coin text, how_many integer) returns uuid
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  town uuid := private.coin_store_town(campaign, actor, entry_key, case when not private.is_gm(campaign) then (select auth.uid()) end);
begin
  if how_many is null or how_many not between 1 and 999999999 then
    raise exception 'Say how many: a whole number, 1 or more.' using errcode = '22023';
  elsif town is null then
    raise exception 'Nobody stores coins there.';
  elsif not coalesce(private.campaign_coin_worths(campaign) ? coin, false) then
    raise exception 'Those coins can''t be stored.';
  end if;
  return town;
end;
$$;
revoke execute on function private.store_visit(uuid, uuid, text, text, integer) from public, anon, authenticated;

-- private.stored_out, or the refusal that there are fewer, or that no coins make the rest.
create function private.stored_out_now(who public.actors, town uuid, coin text, how_many integer, rule jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  said jsonb := private.stored_out((who).campaign_id, (who).id, town, coin, how_many, rule);
begin
  if not said ? 'fee' then
    raise exception '% has % % stored.', (who).name, said ->> 'has', coin using errcode = 'GR422',
      detail = jsonb_build_object('name', (who).name, 'coin', coin, 'has', said -> 'has')::text;
  elsif not said ? 'get' then
    raise exception 'No coins make the rest of that. Take out another number.';
  end if;
  return said;
end;
$$;
revoke execute on function private.stored_out_now(public.actors, uuid, text, integer, jsonb) from public, anon, authenticated;

create function private.refuse_other_fee(said jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception 'The fee is different now. No coins were moved.' using errcode = 'GR426', detail = jsonb_build_object('fee', said -> 'fee', 'get', said -> 'get')::text;
end;
$$;
revoke execute on function private.refuse_other_fee(jsonb) from public, anon, authenticated;

-- Opens the work of one command: the lines that follow are the character's own trade, and say what it was.
create function private.begin_stored(command text, actor uuid, coin text, how_many integer, more jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action(command);
  perform set_config('grimoire.event_reason', jsonb_build_object('stored', jsonb_build_object('who', actor, 'coin', coin, 'count', how_many) || more)::text, true);
end;
$$;
revoke execute on function private.begin_stored(text, uuid, text, integer, jsonb) from public, anon, authenticated;

-- The coins of private.stored_out leave the store, and `get` goes in the purse ({}: the fee took them all).
create function private.move_stored(actor uuid, said jsonb, get jsonb) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  purse public.purses;
begin
  update public.town_deposits t set count_left = (said -> 'left' ->> t.id::text)::integer where t.actor_id = actor and said -> 'left' ? t.id::text;
  if get <> '{}'::jsonb then
    select * into purse from public.purses p where p.actor_id = actor;
    perform private.change_purse(purse, get, 1);
  end if;
end;
$$;
revoke execute on function private.move_stored(uuid, jsonb, jsonb) from public, anon, authenticated;

-- `actor` stores `how_many` of `coin` at the money changer behind `entry_key`. Answers the deposit; the same request twice
-- stores once, and gives a deposit back only for the character it names.
-- no-canary: its only answer is the id of the character's own deposit, and a refusal holds a sum of their own coins.
create function public.store_coins_in_town(campaign uuid, actor uuid, entry_key text, coin text, how_many integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.store_guest(campaign, actor);
  made uuid := private.made_by_request('town_deposits');
  town uuid;
  purse public.purses;
begin
  if made is not null then
    return (select t.id from public.town_deposits t where t.id = made and t.campaign_id = campaign and t.actor_id = actor);
  end if;
  town := private.store_visit(campaign, actor, entry_key, coin, how_many);
  perform private.begin_stored('shop.storeCoins', actor, coin, how_many);
  select * into purse from public.purses p where p.actor_id = actor;
  perform private.change_purse(purse, jsonb_build_object(coin, how_many), -1);
  insert into public.town_deposits (campaign_id, actor_id, town_id, coin, count, count_left, stored_seconds)
  values (campaign, actor, town, coin, how_many, how_many, private.clock_now(campaign)) returning id into made;
  perform private.end_coin_action();
  return made;
end;
$$;

-- Takes coins out with no fee due; while one is due, nothing moves and the answer gives the sum (GR426). Answers the purse.
-- no-canary: its only answer is the id of the character's own purse, and a refusal holds a sum of their own coins.
create function public.take_stored_coins(campaign uuid, actor uuid, entry_key text, coin text, how_many integer) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.store_guest(campaign, actor);
  purse uuid := (select p.id from public.purses p where p.actor_id = actor and p.campaign_id = campaign);
  town uuid;
  said jsonb;
begin
  if private.repeated_request('purses', purse) then
    return purse;
  end if;
  town := private.store_visit(campaign, actor, entry_key, coin, how_many);
  said := private.stored_out_now(who, town, coin, how_many, private.stored_rule(campaign));
  if said -> 'fee' <> '{}'::jsonb then
    perform private.refuse_other_fee(said);
  end if;
  perform private.begin_stored('shop.takeCoins', actor, coin, how_many);
  perform private.move_stored(actor, said, said -> 'get');
  perform private.end_coin_action();
  return purse;
end;
$$;

-- Asks the GM to take out coins while a fee is due. `seen_fee`: the fee that the person read; another one, or none, asks
-- nothing (GR426). Answers the request.
-- no-canary: its only answer is the id of the character's own request, and a refusal holds a sum of their own coins.
create function public.ask_stored_coins(campaign uuid, actor uuid, entry_key text, coin text, how_many integer, seen_fee jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.store_guest(campaign, actor);
  made uuid := private.made_by_request('town_coin_asks');
  town uuid;
  said jsonb;
begin
  if made is not null then
    return (select t.id from public.town_coin_asks t where t.id = made and t.campaign_id = campaign and t.actor_id = actor);
  end if;
  town := private.store_visit(campaign, actor, entry_key, coin, how_many);
  if exists (select 1 from public.town_coin_asks t where t.actor_id = actor and t.town_id = town and t.ended_by is null) then
    raise exception 'Stored coins wait for the GM already. Cancel that first.';
  end if;
  said := private.stored_out_now(who, town, coin, how_many, private.stored_rule(campaign));
  if said -> 'fee' = '{}'::jsonb or said -> 'fee' is distinct from seen_fee then
    perform private.refuse_other_fee(said);
  end if;
  perform private.begin_stored('shop.askCoins', actor, coin, how_many, jsonb_build_object('fee', said -> 'fee'));
  insert into public.town_coin_asks (campaign_id, actor_id, town_id, coin, count, asked_seconds)
  values (campaign, actor, town, coin, how_many, private.clock_now(campaign)) returning id into made;
  perform private.end_coin_action();
  return made;
end;
$$;

-- A request that waits, for its character's player or the GM (`gm_only`: the GM alone), with the purse locked and then the
-- row. One that this person may not touch and one that is not there get one answer.
create function private.stored_ask_for(ask uuid, gm_only boolean) returns public.town_coin_asks
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.town_coin_asks;
begin
  select * into found from public.town_coin_asks t where t.id = ask;
  if found.id is null or not (private.is_gm(found.campaign_id) or (not gm_only and private.is_member(found.campaign_id) and exists (
    select 1 from public.actors a
    where a.id = found.actor_id and a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and a.approval = 'approved' and a.status = 'active'
  ))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = found.actor_id));
  select * into found from public.town_coin_asks t where t.id = ask for update;
  return found;
end;
$$;
revoke execute on function private.stored_ask_for(uuid, boolean) from public, anon, authenticated;

-- no-canary: its only answer is the id that the caller named.
create function public.cancel_stored_coins(ask uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  waits public.town_coin_asks := private.stored_ask_for(ask, false);
begin
  if private.repeated_request('town_coin_asks', ask) then
    return ask;
  elsif waits.ended_by is not null then
    raise exception 'That request doesn''t wait any more.';
  end if;
  perform private.begin_stored('shop.cancelCoins', waits.actor_id, waits.coin, waits.count);
  update public.town_coin_asks t set ended_by = 'cancelled', ended_seconds = private.clock_now(waits.campaign_id) where t.id = ask;
  perform private.end_coin_action();
  return ask;
end;
$$;

-- The GM confirms: the coins move now. `seen_fee`: the fee worked out, as the GM read it; another one now moves nothing
-- (GR426). `fee`: the one to take, {} for none, never more than the coins taken out.
-- no-canary: its only answer is the id that the GM named.
create function public.give_stored_coins(ask uuid, seen_fee jsonb, fee jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  waits public.town_coin_asks := private.stored_ask_for(ask, true);
  who public.actors;
  rule jsonb;
  worths jsonb;
  said jsonb;
  last jsonb;
begin
  if private.repeated_request('town_coin_asks', ask) then
    return ask;
  elsif waits.ended_by is not null then
    raise exception 'That request doesn''t wait any more.';
  end if;
  select * into who from public.actors a where a.id = waits.actor_id;
  if who.status <> 'active' or not exists (select 1 from private.town_where(waits.campaign_id, waits.actor_id) w where w.town = waits.town_id) then
    raise exception '% isn''t in that town. The coins stay there.', who.name;
  end if;
  rule := private.stored_rule(waits.campaign_id);
  if rule is null then
    raise exception 'Nobody stores coins there.';
  end if;
  said := private.stored_out_now(who, waits.town_id, waits.coin, waits.count, rule);
  if said -> 'fee' is distinct from seen_fee then
    perform private.refuse_other_fee(said);
  end if;
  worths := private.campaign_coin_worths(waits.campaign_id);
  if not coalesce(private.is_coin_map(fee), false) or exists (select 1 from jsonb_object_keys(fee) k where not worths ? k) then
    raise exception 'A fee is a whole number of the setting''s coins, 0 or more.';
  end if;
  fee := coalesce((select jsonb_object_agg(c.key, c.value) from jsonb_each(fee) c where c.value <> '0'::jsonb), '{}'::jsonb);
  last := private.stored_get(worths, waits.coin, waits.count, fee);
  if last ? 'no' then
    raise exception '%', case last ->> 'no' when 'much' then 'The fee is more than the coins taken out.' else 'No coins make the rest of that. Take another fee.' end;
  end if;
  perform private.begin_stored('shop.giveCoins', waits.actor_id, waits.coin, waits.count, jsonb_build_object('fee', fee));
  update public.town_coin_asks t set ended_by = 'given', ended_seconds = private.clock_now(waits.campaign_id), fee = give_stored_coins.fee where t.id = ask;
  perform private.move_stored(waits.actor_id, said, last -> 'get');
  perform private.end_coin_action();
  return ask;
end;
$$;

revoke execute on function public.store_coins_in_town(uuid, uuid, text, text, integer), public.take_stored_coins(uuid, uuid, text, text, integer),
  public.ask_stored_coins(uuid, uuid, text, text, integer, jsonb), public.cancel_stored_coins(uuid), public.give_stored_coins(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.store_coins_in_town(uuid, uuid, text, text, integer), public.take_stored_coins(uuid, uuid, text, text, integer),
  public.ask_stored_coins(uuid, uuid, text, text, integer, jsonb), public.cancel_stored_coins(uuid), public.give_stored_coins(uuid, jsonb, jsonb) to authenticated, service_role;
