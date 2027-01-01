-- The money changer: a character changes coins in a town, and its Undo (#2266; docs/specs/town.md, TWN10; ts-58, ts-60,
-- twn-50, twn-67; L8, L9, L15). Data and logic only: the screens come in a thread of their own.
--   1. private.setting_entry_now, private.setting_list, private.town_services: the lists of a setting, taken out of
--      private.town_common_rows so that the stored places and the money changer are read by the same rules.
--   2. private.coin_changing, private.has_stored_place: what a money changer can do here. With neither, no list of the town
--      names one, though the setting has a service of the kind `change` (private.town_common_rows).
--   3. private.change_sum: the one rule for the sum. src/testing/changeCoinsCases.ts holds it and the app's own
--      (src/modules/requests/moneyChanger.ts, changeSum) to one table of cases.
--   4. public.town_shop_marks takes one more kind of row, `fee`: the percentage that the GM sets where the pack gives none.
--      WHO MAY READ IT: the GM alone, as every row there. A player reads the percentage in force, and not who set it.
--   5. private.money_changer, public.money_changer_for_players, public.money_changer_for_gm: the read for the pop-up, asked
--      when it opens. Nothing goes into the page's one read.
--   6. public.change_coins_in_town: the coins go and come in one write of the purse, or nothing changes. It is the
--      character's own trade (L8), and so is its Undo (20270102001790_town_2266_own_trades.sql).
-- Replaces three functions (private.town_common_rows, private.town_shop_mark_rules, public.set_in_town_shop; same
-- signatures, settings and rights) and makes two checks of public.town_shop_marks wider. Drops, renames and deletes no
-- data; changes no stored row and no read rule.
-- Codes for the app: GR422 more than the purse holds and GR423 more than it can hold (as private.change_purse), GR426
-- another sum than the player saw (detail: the sum now).

-- 1. --------------------------------------------------------------------------------------------------------------------

-- An entry of a setting's list as the campaign's choices make it, its `byOption` laid over it; null while its option, else
-- the older `onlyWithOption`, is off. `settled`: private.choices_in_play.
create function private.setting_entry_now(settled jsonb, entry jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  one jsonb := entry;
  o record;
  spec text;
  kept_in text;
begin
  spec := null;
  foreach kept_in in array array['option', 'onlyWithOption'] loop
    spec := coalesce(nullif(spec, ''), (
      select string_agg(private.stock_trim(i.value #>> '{}'), ',')
      from jsonb_array_elements(case jsonb_typeof(one -> kept_in) when 'array' then one -> kept_in when 'string' then jsonb_build_array(one -> kept_in) else '[]'::jsonb end) i(value)
      where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''
    ));
  end loop;
  if not private.spec_in_play(settled, coalesce(spec, ''), false, false) then
    return null;
  end if;
  if jsonb_typeof(one -> 'byOption') = 'object' then
    for o in select b.key, b.value from jsonb_each(one -> 'byOption') b where jsonb_typeof(b.value) = 'object' loop
      if private.spec_in_play(settled, o.key, true, false) then
        one := private.jsonb_deep_merge(one, o.value);
      end if;
    end loop;
  end if;
  return one;
end;
$$;
revoke execute on function private.setting_entry_now(jsonb, jsonb) from public, anon, authenticated;

-- One of the setting's lists, `section`.`list`, read across the campaign's rules sets as the app reads it (`stackedList`):
-- the set on top wins, a set that `extends` one below merges by id; each entry only while its choice is on. One that the
-- pack keeps for the GM is left out.
create function private.setting_list(campaign uuid, section text, list text) returns table (entry jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  settled jsonb;
  entries jsonb := '[]'::jsonb;
  below text[] := '{}';
  part jsonb;
  base text;
  rules record;
  one jsonb;
begin
  for rules in
    select private.rules_with_choices(e.data || coalesce(h.data, '{}'::jsonb), c.choices) as whole, coalesce(h.data ? section, false) as kept
    from public.campaign_packs cp
    join private.campaign_choices(setting_list.campaign) c on c.pack_id = cp.pack_id
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets h on h.id = e.id
    where cp.campaign_id = setting_list.campaign
      and private.rules_set_option_on(setting_list.campaign, e.data || coalesce(h.data, '{}'::jsonb)) is not false
    order by (p.kind = 'homebrew'), cp.priority, p.id desc, e.id
  loop
    part := rules.whole -> section -> list;
    if jsonb_typeof(part) = 'array' then
      base := case when jsonb_typeof(rules.whole -> 'extends') = 'string' then private.stock_trim(rules.whole ->> 'extends') else '' end;
      part := coalesce((
        select jsonb_agg(jsonb_build_object('entry', s.value, 'kept', rules.kept,
          'is', coalesce(nullif(private.stock_trim(s.value ->> 'id'), ''), lower(private.stock_trim(s.value ->> 'name')))) order by s.at)
        from jsonb_array_elements(part) with ordinality s(value, at) where jsonb_typeof(s.value) = 'object'
      ), '[]'::jsonb);
      if base <> '' and base = any (below) then
        entries := coalesce((select jsonb_agg(b.value) from jsonb_array_elements(entries) b(value)
          where b.value ->> 'is' = '' or not exists (select 1 from jsonb_array_elements(part) n(value) where n.value -> 'is' = b.value -> 'is')), '[]'::jsonb) || part;
      else
        entries := part;
      end if;
    end if;
    if private.stock_trim(rules.whole ->> 'id') <> '' then
      below := below || private.stock_trim(rules.whole ->> 'id');
    end if;
  end loop;
  if entries = '[]'::jsonb then
    return;
  end if;

  settled := private.choices_in_play(campaign);
  for one in select e.value from jsonb_array_elements(entries) e(value) where e.value -> 'kept' = 'false'::jsonb loop
    entry := private.setting_entry_now(settled, one -> 'entry');
    continue when entry is null;
    return next;
  end loop;
end;
$$;
revoke execute on function private.setting_list(uuid, text, text) from public, anon, authenticated;

-- 2. --------------------------------------------------------------------------------------------------------------------

-- Whether coins can be changed (`betweenAdventures.coinChanging`): the top rules set that says so, or says no; no value
-- anywhere is no (ts-58).
create function private.coin_changing(campaign uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  settled jsonb := private.choices_in_play(campaign);
  said jsonb;
  i integer;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    continue when jsonb_typeof(sets -> i -> 'betweenAdventures') is distinct from 'object';
    said := nullif(private.setting_entry_now(settled, sets -> i -> 'betweenAdventures') -> 'coinChanging', 'null'::jsonb);
    exit when said is not null;
  end loop;
  return coalesce(said = 'true'::jsonb, false);
end;
$$;
revoke execute on function private.coin_changing(uuid) from public, anon, authenticated;

-- Whether the setting has a place where a character may store coins (`downtime.storedPlaces`).
create function private.has_stored_place(campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.setting_list(campaign, 'downtime', 'storedPlaces') s where private.book_words(s.entry -> 'name') is not null);
$$;
revoke execute on function private.has_stored_place(uuid) from public, anon, authenticated;

-- The common shops and services of a town (`settlement.services`), each only where a town of this size has it, and `is_open`
-- by its eye. Not a thing to do (`other`), and not a money changer with nothing to do.
create function private.town_services(the_town public.places) returns table (entry_key text, entry jsonb, name text, is_open boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  size text := lower(private.stock_trim((the_town).settlement ->> 'size'));
begin
  for entry in select s.entry from private.setting_list((the_town).campaign_id, 'settlement', 'services') s loop
    entry_key := 'service:' || private.stock_trim(entry ->> 'id');
    name := private.plain_link_text(private.stock_trim(entry ->> 'name'));
    continue when entry_key = 'service:' or name = '' or not coalesce(entry ->> 'kind' in ('buy', 'sell', 'identify', 'store', 'loan', 'change'), false);
    continue when size <> '' and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(entry -> 'sizes') = 'array' then entry -> 'sizes' else '[]'::jsonb end) z(value) where private.stock_trim(z.value #>> '{}') <> '')
      and not exists (select 1 from jsonb_array_elements(entry -> 'sizes') z(value) where lower(private.stock_trim(z.value #>> '{}')) = size);
    continue when entry ->> 'kind' = 'change' and not private.coin_changing((the_town).campaign_id) and not private.has_stored_place((the_town).campaign_id);
    is_open := coalesce(((the_town).town -> entry_key ->> 'shown')::boolean, not (the_town).common_shut);
    return next;
  end loop;
end;
$$;
revoke execute on function private.town_services(public.places) from public, anon, authenticated;

-- As there, by the functions above, and: no money changer where the setting has neither coin changing nor a stored place.
-- builds on: private.town_common_rows from 20270102001710_town_2243_names.sql
create or replace function private.town_common_rows(the_town public.places) returns table (entry_key text, name text, shop boolean, service boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  select s.entry_key, s.name, s.entry ->> 'kind' in ('buy', 'sell'), s.entry ->> 'kind' in ('identify', 'store', 'loan', 'change')
  from private.town_services(the_town) s where s.is_open;
end;
$$;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- Coins worth `owed`, in coins no dearer than `most`, that coin first, then the dearest: { left, coins }. `left` is what no
-- coin makes, only in a setting whose least coin does not divide the others.
create function private.coins_worth(worths jsonb, owed numeric, most text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  coin record;
  said jsonb := '{}'::jsonb;
begin
  for coin in
    select w.key, w.value::numeric as worth from jsonb_each_text(worths) w
    where w.value::numeric <= (worths ->> most)::numeric order by w.value::numeric desc, (w.key = most) desc, w.key
  loop
    if owed >= coin.worth then
      said := said || jsonb_build_object(coin.key, div(owed, coin.worth));
      owed := owed % coin.worth;
    end if;
  end loop;
  return jsonb_build_object('left', owed, 'coins', said);
end;
$$;
revoke execute on function private.coins_worth(jsonb, numeric, text) from public, anon, authenticated;

-- What `how_many` of one coin give in another, for a fee of `share` percent: { give, fee, get }, or { no } with the reason.
--   The fee is rounded up to whole least coins, so that any fee is one of them at least; a share of 0 takes nothing
--   ({}). It comes out of what the character gives: what they give is worth the fee and what they get.
--   They get the coin they asked for, and the rest in the next smaller ones.
--   no: `coin`, one that the setting does not name, or the same coin twice; `small`, not one of the coin they asked for;
--   `rest`, no coins make the rest.
create function private.change_sum(worths jsonb, coin text, how_many numeric, into_coin text, share numeric) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  given numeric := how_many * (worths ->> coin)::numeric;
  least_worth numeric;
  least_coin text;
  fee numeric;
  fee_said jsonb;
  got jsonb;
begin
  if given is null or not worths ? coalesce(into_coin, '') or coin = into_coin then
    return '{"no": "coin"}'::jsonb;
  end if;
  select w.key, w.value::numeric into least_coin, least_worth from jsonb_each_text(worths) w order by w.value::numeric, w.key limit 1;
  -- A share is read to six places, as the app reads it.
  fee := ceil(given * round(share, 6) / 100 / least_worth) * least_worth;
  if given - fee < (worths ->> into_coin)::numeric then
    return '{"no": "small"}'::jsonb;
  end if;
  got := private.coins_worth(worths, given - fee, into_coin);
  if (got ->> 'left')::numeric <> 0 then
    return '{"no": "rest"}'::jsonb;
  end if;
  fee_said := private.coins_worth(worths, fee, into_coin);
  return jsonb_build_object('give', jsonb_build_object(coin, how_many), 'get', got -> 'coins',
    'fee', case when (fee_said ->> 'left')::numeric = 0 then fee_said -> 'coins' else jsonb_build_object(least_coin, div(fee, least_worth)) end);
end;
$$;
revoke execute on function private.change_sum(jsonb, text, numeric, text, numeric) from public, anon, authenticated;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- A wider list of kinds in both checks; every row there passes them as it is.
alter table public.town_shop_marks drop constraint town_shop_marks_what_check;
alter table public.town_shop_marks add constraint town_shop_marks_what_check check (what in ('stock', 'price', 'shown', 'buys', 'share', 'added', 'fee'));
alter table public.town_shop_marks drop constraint town_shop_marks_place;
alter table public.town_shop_marks add constraint town_shop_marks_place check (case
  when what in ('buys', 'share', 'fee') then trade = '' and make = '' and item = ''
  when what = 'shown' then trade <> '' and make <> '' and item = ''
  else trade <> '' and item <> ''
end);

insert into public.logged_commands (name, level, gm_only) values
  ('shop.setChangeFee', 'simple', true),
  ('shop.changeCoins', 'simple', false);
insert into public.undoable_makings (name) values ('shop.setChangeFee');
insert into private.payment_commands (name, own_trade) values ('shop.changeCoins', true);

-- As there, and: a fee is a whole percentage, as a share is.
-- builds on: private.town_shop_mark_rules from 20270102001720_town_2257_prices_and_stock.sql
create or replace function private.town_shop_mark_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  -- Here and not in a check of the table: private.is_coin_map is nobody's to call, the service role neither.
  if new.value is not null and not coalesce(case
    when new.what in ('stock', 'shown', 'buys') then jsonb_typeof(new.value) = 'boolean'
    when new.what = 'price' then private.is_coin_map(new.value) and new.value <> '{}'::jsonb
    when new.what in ('share', 'fee') then new.value::text ~ '^(\d|[1-9]\d|100)$'
    else new.value = 'true'::jsonb or (jsonb_typeof(new.value) = 'object' and jsonb_typeof(new.value -> 'name') = 'string'
      and length(private.stock_trim(new.value ->> 'name')) between 1 and 200)
  end, false) then
    raise exception 'That value doesn''t fit a shop.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.places p where p.id = new.town_id and p.campaign_id = new.campaign_id) then
      raise exception 'That place isn''t in this campaign.';
    end if;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if old.undone and not reverting then
    raise exception 'That was undone.';
  end if;
  if (to_jsonb(new) - array['value', 'undone', 'updated_at', 'created_by']) is distinct from (to_jsonb(old) - array['value', 'undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (new.undone <> old.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- The money changer of a town behind a key of its names, whether players may know of it or not: { changing, fee,
-- fee_from_pack }; null when the town has none. `fee`: the percentage in force. The pack's stands (its service's `fee`,
-- a share in percent); where it gives none, the GM's, and 0 until they set one (twn-50).
create function private.money_changer(the_town public.places, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  service jsonb;
  fee numeric;
  from_pack boolean;
begin
  if (the_town).settlement is null and (the_town).safety is null then
    return null;
  end if;
  select s.entry into service from private.town_services(the_town) s where s.entry_key = money_changer.entry_key and s.entry ->> 'kind' = 'change' limit 1;
  if service is null then
    return null;
  end if;
  if service -> 'fee' ->> 'unit' = 'percent' and jsonb_typeof(service -> 'fee' -> 'share') = 'number' then
    fee := (service -> 'fee' ->> 'share')::numeric;
  end if;
  from_pack := coalesce(fee >= 0, false);
  if not from_pack then
    fee := coalesce((
      select (m.value #>> '{}')::numeric from public.town_shop_marks m
      where m.campaign_id = (the_town).campaign_id and m.town_id = (the_town).id and m.shop = money_changer.entry_key and m.what = 'fee' and not m.undone
    ), 0);
  end if;
  return jsonb_build_object('changing', private.coin_changing((the_town).campaign_id), 'fee', fee, 'fee_from_pack', from_pack);
end;
$$;
revoke execute on function private.money_changer(public.places, text) from public, anon, authenticated;

-- The money changer as the player of the character `who` reads it, in the town that the character is in; null when there is
-- none, or none that they may know of, and the answer does not tell which. { name, changing, fee, worths }: whether coins
-- can be changed (false: there is only a place to store them), the percentage of the fee, and what each coin is worth in
-- the setting's base coin. Never who set the fee. The GM reads it as that player (`as_player`).
create function public.money_changer_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  called text;
  here jsonb;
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
  select n.name into called from private.town_names_to(tw, reader) n where n.entry_key = money_changer_for_players.entry_key and n.listed and n.service limit 1;
  here := case when called is not null then private.money_changer(tw, entry_key) end;
  if here is null then
    return null;
  end if;
  if here -> 'changing' = 'false'::jsonb then
    return jsonb_build_object('name', called, 'changing', false, 'fee', 0, 'worths', '{}'::jsonb);
  end if;
  return jsonb_build_object('name', called, 'changing', true, 'fee', here -> 'fee', 'worths', private.campaign_coin_worths(campaign));
end;
$$;
revoke execute on function public.money_changer_for_players(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.money_changer_for_players(uuid, uuid, text, uuid) to authenticated, service_role;

-- The same as the GM reads it, in any town, its eye open or shut: { changing, fee, fee_from_pack, worths }. The GM can set the
-- fee while `fee_from_pack` is false. Null when the town has none, and null for anyone who is not the GM.
create function public.money_changer_for_gm(campaign uuid, town uuid, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  return (
    select private.money_changer(p, entry_key) || jsonb_build_object('worths', private.campaign_coin_worths(campaign))
    from public.places p where p.id = town and p.campaign_id = money_changer_for_gm.campaign and not p.undone
  );
end;
$$;
revoke execute on function public.money_changer_for_gm(uuid, uuid, text) from public, anon;
grant execute on function public.money_changer_for_gm(uuid, uuid, text) to authenticated, service_role;

-- As there, and: `fee`, the percentage that a money changer takes, where the pack names none. `shop` is its key.
-- builds on: public.set_in_town_shop from 20270102001720_town_2257_prices_and_stock.sql
create or replace function public.set_in_town_shop(campaign uuid, town uuid, shop text, what text, value jsonb, trade text default '', make text default '', item text default '')
returns public.town_shop_marks
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  made uuid;
  kept public.town_shop_marks;
  here jsonb;
  wants jsonb := nullif(value, 'null'::jsonb);
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('town_shop_marks');
  if made is not null then
    select * into kept from public.town_shop_marks m where m.id = made and m.campaign_id = campaign;
    return kept;
  end if;
  if what is null or what not in ('stock', 'price', 'shown', 'buys', 'share', 'fee') then
    raise exception 'That can''t be set in a shop.';
  end if;
  if what = 'fee' then
    here := (select private.money_changer(p, shop) from public.places p where p.id = town and p.campaign_id = campaign and not p.undone);
    if here -> 'changing' is distinct from 'true'::jsonb then
      raise exception 'Nobody changes coins there.';
    elsif here -> 'fee_from_pack' = 'true'::jsonb then
      raise exception 'The setting names this fee, so it can''t be changed.';
    elsif wants is not null and wants::text !~ '^(\d|[1-9]\d|100)$' then
      raise exception 'A fee is a whole number, 0 to 100.';
    end if;
  else
    here := private.town_shop(campaign, town, shop, coalesce(item, ''));
    if here is null then
      raise exception 'That shop isn''t in this town.';
    end if;
  end if;
  if what = 'shown' and not exists (
    select 1 from jsonb_array_elements(here -> 'trades') t cross join lateral jsonb_array_elements(t.value -> 'makes') k
    where t.value ->> 'id' = trade and k.value ->> 'id' = make
  ) then
    raise exception 'That make isn''t sold here.';
  end if;
  if what in ('stock', 'price') and not exists (
    select 1 from jsonb_array_elements(here -> 'trades') t cross join lateral jsonb_array_elements(t.value -> 'rows') r
    where t.value ->> 'id' = trade and r.value ->> 'make' = make
  ) then
    raise exception 'That item isn''t in this shop.';
  end if;
  if what = 'price' and wants is not null and (not private.is_coin_map(wants) or wants = '{}'::jsonb
    or exists (select 1 from jsonb_object_keys(wants) c where not private.campaign_coin_worths(campaign) ? c)) then
    raise exception 'A price is a whole number of the setting''s coins, 0 or more.';
  end if;
  if what = 'share' and wants is not null and wants::text !~ '^(\d|[1-9]\d|100)$' then
    raise exception 'A share is a whole number, 0 to 100.';
  end if;
  if what in ('stock', 'shown', 'buys') and wants is not null and jsonb_typeof(wants) <> 'boolean' then
    raise exception 'That is on or off.';
  end if;
  if wants is not null then
    insert into public.town_shop_marks (campaign_id, town_id, shop, trade, make, item, what, value)
    values (campaign, town, shop, trade, make, item, what, wants)
    on conflict do nothing
    returning * into kept;
    if kept.id is not null then
      return kept;
    end if;
  end if;
  select * into kept from public.town_shop_marks m
  where m.campaign_id = campaign and m.town_id = town and m.shop = shop and m.trade = trade and m.make = make and m.item = item and m.what = what and not m.undone
  for update;
  if kept.id is null or kept.value is not distinct from wants or private.repeated_request('town_shop_marks', kept.id) then
    return kept;
  end if;
  update public.town_shop_marks m set value = wants where m.id = kept.id returning * into kept;
  return kept;
end;
$$;

-- 6. --------------------------------------------------------------------------------------------------------------------

-- `actor` changes `how_many` of `coin` into `into_coin` at the money changer behind `entry_key` (a key of the town's names).
-- `seen`: the sum that the person read, { fee, get } in coins; another sum now changes nothing, and the answer gives it.
-- Answers the character's purse; the same request twice changes the coins once.
--   A money changer that a player can't read, one that is not there, and a setting that changes no coins get one answer
--   (L15). It is open from any place in the town.
--   Its one row is written here, not in a block that catches errors (private.undo_payment).
-- no-canary: its only answer is the id of the character's own purse, and a refusal holds a sum of their own coins.
create function public.change_coins_in_town(campaign uuid, actor uuid, entry_key text, coin text, how_many integer, into_coin text, seen jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  who public.actors;
  purse public.purses;
  tw public.places;
  here jsonb;
  said jsonb;
  held bigint;
  coins_left jsonb;
  too_many text;
begin
  select * into who from public.actors a
  where a.id = actor and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
    and (gm or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())));
  if who.id is null or not private.is_member(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Locked before the repeat check and before the coins are read, so two at once count from what is left.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = actor and p.campaign_id = campaign));
  select * into purse from public.purses p where p.actor_id = actor and p.campaign_id = campaign;
  if purse.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('purses', purse.id) then
    return purse.id;
  end if;
  if how_many is null or how_many not between 1 and 999999999 then
    raise exception 'Say how many: a whole number, 1 or more.' using errcode = '22023';
  end if;

  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  if tw.id is not null and (gm or exists (
    select 1 from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = change_coins_in_town.entry_key and n.listed and n.service
  )) then
    here := private.money_changer(tw, entry_key);
  end if;
  if here -> 'changing' is distinct from 'true'::jsonb then
    raise exception 'Nobody changes coins there.';
  end if;
  said := private.change_sum(private.campaign_coin_worths(campaign), coin, how_many, into_coin, (here ->> 'fee')::numeric);
  if said ? 'no' then
    raise exception '%', case said ->> 'no'
      when 'coin' then 'Those coins can''t be changed.'
      when 'small' then 'That is too little to change into that coin.'
      else 'No coins make the rest of that. Change another number.' end;
  end if;
  if said -> 'fee' is distinct from seen -> 'fee' or said -> 'get' is distinct from seen -> 'get' then
    raise exception 'The fee is different now. No coins were changed.' using errcode = 'GR426',
      detail = jsonb_build_object('share', here -> 'fee', 'fee', said -> 'fee', 'get', said -> 'get')::text;
  end if;
  held := coalesce((purse.coins ->> coin)::bigint, 0);
  if held < how_many then
    raise exception '% has % %.', who.name, held, coin using errcode = 'GR422', detail = jsonb_build_object('name', who.name, 'coin', coin, 'has', held)::text;
  end if;
  -- A coin at none leaves the purse, as in private.change_purse.
  select coalesce(jsonb_object_agg(n.key, n.now) filter (where n.now > 0), '{}'::jsonb), min(n.key) filter (where n.now > 999999999) into coins_left, too_many
  from (
    select k.key, coalesce((purse.coins ->> k.key)::numeric, 0) - case when k.key = coin then how_many else 0 end + coalesce((said -> 'get' ->> k.key)::numeric, 0) as now
    from (select jsonb_object_keys(purse.coins) as key union select jsonb_object_keys(said -> 'get')) k
  ) n;
  if too_many is not null then
    raise exception '% can''t hold more than 999,999,999 %.', who.name, too_many using errcode = 'GR423', detail = jsonb_build_object('name', who.name, 'coin', too_many, 'most', 999999999)::text;
  end if;

  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('shop.changeCoins');
  perform set_config('grimoire.event_reason', jsonb_build_object('changed', said || jsonb_build_object('who', actor))::text, true);
  update public.purses p set coins = coins_left where p.id = purse.id;
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when who.owner_type = 'user' then who.owner_user_id end);
  return purse.id;
end;
$$;
revoke execute on function public.change_coins_in_town(uuid, uuid, text, text, integer, text, jsonb) from public, anon;
grant execute on function public.change_coins_in_town(uuid, uuid, text, text, integer, text, jsonb) to authenticated, service_role;
