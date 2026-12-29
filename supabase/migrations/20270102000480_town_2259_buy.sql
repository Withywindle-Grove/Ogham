-- A character buys a thing in a shop of a town, and its Undo (#2259; docs/specs/town.md, TWN7 and TWN8; L6 to L8, L15).
-- Data and logic only: the screen comes in a thread of its own.
--   1. private.town_where, private.town_seller: the town a character is in and the place there, also for one who stays
--      behind while the party is away; and the shop behind a key of the town's names.
--   2. public.town_shop_for_players asks for the character who stands there, no longer for a group's number: a player can
--      have one character with the party and one left in a town, both with the same number.
--   3. public.buy_in_town_shop: the coins go and the thing is in the pack, in one request, or nothing changes. A purchase
--      does not change what the shop has in stock.
--   4. A purchase is the buyer's own (L8): its lines in the log, those that follow from it (a load) and those of its Undo
--      are read by the character's player and the GM (private.log_audience); the campaign's signal calls it the clock's, so
--      no other player's device reads the whole again (private.tick_campaign_as); the buyer's own devices do, by their
--      person's row (private.end_own_trade). The new line says "found" and no cost, as another player reads a pack.
--   5. Its Undo: a payment's (private.payment_commands). The line it made goes while it is as it came
--      (private.undo_check_bought; deletion exception 5); a stack it joined loses the bought part, whole or not at all.
-- Drops one function and makes it again with another argument (2); replaces five (same signatures, settings and rights).
-- Renames and deletes nothing else; changes no stored row and no read rule.
-- Codes for the app: GR425 too little coin (private.pay_price), GR426 another price than the buyer saw (detail: `price`,
-- null where the GM names it), GR427 out of stock.

-- 1. --------------------------------------------------------------------------------------------------------------------

-- The town a character in play is in, and the place there as a key of private.town_names (null: the town's own page). In a
-- town by themselves or since the expedition ended there, else where the party stands on its way, if they are with it.
create function private.town_where(campaign uuid, actor uuid, out town uuid, out spot text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  tw public.places;
  at_place public.places;
  group_no integer;
begin
  select c.town_id, c.spot into town, spot from private.characters_in_towns(campaign) c where c.actor_id = actor;
  if town is not null then
    if spot is not null then
      select * into tw from public.places p where p.id = town;
      spot := private.town_key_now(tw, spot);
    end if;
    return;
  end if;
  select coalesce(m.group_number, 1) into group_no
  from public.actors a
  left join public.party_group_members m on m.campaign_id = a.campaign_id and m.actor_id = a.id
  where a.id = actor and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
  if group_no is null or private.stays_behind(actor) then
    return;
  end if;
  select * into tw from private.town_of_group(campaign, group_no);
  town := tw.id;
  select p.* into at_place from private.town_visit(campaign, group_no) v join public.places p on p.id = v.place_id;
  if town is not null and at_place.id <> town and at_place.pack_id = tw.pack_id then
    spot := private.town_key_now(tw, 'place:' || at_place.pack_entry_id);
  end if;
end;
$$;
revoke execute on function private.town_where(uuid, uuid) from public, anon, authenticated;

-- The shop (`shop:<id>` or `service:<id>`, as private.town_shop takes it) behind a key of the town's names: a common shop,
-- or the merchant at that place. It asks nothing about who may read it.
create function private.town_seller(the_town public.places, entry_key text) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if starts_with(entry_key, 'service:') then
    return entry_key;
  end if;
  return (
    select 'shop:' || e.pack_entry_id
    from public.library_entries e
    left join public.library_entry_secrets h on h.id = e.id
    cross join lateral private.location_now(e.pack_id, private.stock_trim((e.data || coalesce(h.data, '{}'::jsonb)) ->> 'locationId')) stands
    where e.pack_id = the_town.pack_id and e.kind = 'shop' and not e.removed and 'place:' || stands.pack_entry_id = town_seller.entry_key
    order by e.pack_entry_id limit 1
  );
end;
$$;
revoke execute on function private.town_seller(public.places, text) from public, anon, authenticated;

-- 2. --------------------------------------------------------------------------------------------------------------------

-- A shop as the player of the character `who` reads it: as before, but for the town, which is that character's own; for
-- the names, which are those of this reader (the GM's move names a place to one player); and for a thing that the GM wrote
-- and that starts unidentified, which has Ask. The GM reads it as that character's player (`as_player`).
-- no-canary: rows 83 and 84 (a closed make, the GM's own item) stand in this read already; a purchase keeps no secret of its own.
-- builds on: public.town_shop_for_players from 20270102000100_town_2257_prices_and_stock.sql
drop function public.town_shop_for_players(uuid, integer, text, uuid);
create function public.town_shop_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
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
  ), '[]'::jsonb));
end;
$$;
revoke execute on function public.town_shop_for_players(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.town_shop_for_players(uuid, uuid, text, uuid) to authenticated, service_role;

-- 3. --------------------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('shop.buy', 'simple', false);
insert into public.undoable_makings (name) values ('shop.buy');
insert into private.payment_commands (name) values ('shop.buy');

-- The end of a purchase and of its Undo: the devices of the character's player read their page whole again, which the
-- campaign's own signal no longer brings (4). Last, after every lock of the work.
create function private.end_own_trade(campaign uuid, owner uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('grimoire.own_trade', true) = 'on' then
    perform private.tick_person(campaign, owner);
  end if;
end;
$$;
revoke execute on function private.end_own_trade(uuid, uuid) from public, anon;
grant execute on function private.end_own_trade(uuid, uuid) to authenticated, service_role;

-- `actor` buys `how_many` of one row of the shop at `entry_key` (a key of the town's names): the thing `ref` in a trade and
-- a make, for `seen_price`, the price of one as the buyer read it. The thing lands as Add item puts it: in `container`, or
-- ready to use (`equipped`), or on a stack of its name. Answers the line it is on; the same request twice buys once.
--   A shop that a player can't read, one that is not there, and a row that is not there get one answer (L15).
--   All its rows are written here, none in a block that catches errors, so one transaction id writes them all
--   (private.undo_payment).
-- no-canary: its only answer is the id of the buyer's own line.
create function public.buy_in_town_shop(
  campaign uuid, actor uuid, entry_key text, trade text, make text, ref text, how_many integer, seen_price jsonb,
  container uuid default null, equipped boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  buyer public.actors;
  before_now uuid[];
  tw public.places;
  spot text;
  whole jsonb;
  goods jsonb;
  made_in jsonb;
  written jsonb;
  item text;
  entry public.library_entries;
  entry_all jsonb;
  price jsonb;
  worn jsonb := '[]'::jsonb;
  units integer;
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
  select w.spot into spot from private.town_where(campaign, actor) w;
  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  if tw.id is not null and (gm or exists (
    select 1 from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = buy_in_town_shop.entry_key and n.listed and n.shop
  )) then
    item := case when starts_with(ref, 'entry:') then (select e.pack_entry_id from public.library_entries e where e.id::text = substr(ref, 7)) else ref end;
    whole := private.town_shop(campaign, tw.id, private.town_seller(tw, entry_key), coalesce(item, ''));
    select r.value, k.value into goods, made_in
    from jsonb_array_elements(whole -> 'trades') t(value)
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
    raise exception '% isn''t at that shop.', buyer.name;
  end if;
  written := case when jsonb_typeof(goods -> 'made') = 'object' then goods -> 'made' end;
  if goods -> 'in_stock' is distinct from 'true'::jsonb then
    raise exception 'This is out of stock now. You paid nothing.' using errcode = 'GR427';
  end if;
  -- What the GM wrote and players know by its face has Ask, as they read it (2): only the GM's hand gives such a thing.
  price := case when written is null or goods ->> 'face' is null then nullif(goods -> 'price', 'null'::jsonb) end;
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

  -- The thing. The condition that its make names comes on it, unless the pack keeps that one for the GM.
  if goods ->> 'make' <> '' and coalesce(made_in ->> 'condition_id', '') <> '' then
    worn := private.with_modifiers(campaign, worn, jsonb_build_array(jsonb_build_object('id', made_in ->> 'condition_id')), false);
  end if;
  if written is null then
    select e.* into entry from private.town_items(campaign, array[goods ->> 'item']) i join public.library_entries e on e.id = i.entry;
    entry_all := entry.data || coalesce((select h.data from public.library_entry_secrets h where h.id = entry.id), '{}'::jsonb);
    units := how_many * case when entry.data ->> 'bundle' ~ '^[1-9][0-9]{0,5}$' then (entry.data ->> 'bundle')::integer else 1 end;
    -- As Add item: only a plain thing that is not made ready joins a stack.
    if worn = '[]'::jsonb and not equipped and not entry_all ? 'modifiers' then
      line := public.join_added_line(campaign, actor, null, container, entry.id, units, null);
    end if;
  else
    units := how_many;
  end if;
  if line is null then
    line := gen_random_uuid();
    perform set_config('grimoire.conditions', line::text, true);
    insert into public.inventory_lines (id, campaign_id, actor_id, library_entry_id, name, category, weight_coin, slots, stack, item_data, qty,
      container_line_id, equipped, charges_hidden, how_got, conditions)
    values (
      line, campaign, actor, entry.id,
      coalesce(entry.name, left(private.book_words(written -> 'name'), 200)),
      coalesce(left(private.book_words(written -> 'category'), 60), ''),
      private.whole_number(written -> 'weightCoin')::integer, private.whole_number(written -> 'slots')::integer,
      greatest(coalesce(private.whole_number(written -> 'stack'), 1), 1)::integer,
      case when jsonb_typeof(written -> 'details') = 'object' then written -> 'details' else '{}'::jsonb end,
      units, container, coalesce(equipped, false),
      -- A player's line gets this from private.guard_charges; the GM's device says it when it adds one.
      gm and private.charges_hidden_for(campaign, coalesce(entry.data, written) ->> 'category', coalesce(entry.data, written -> 'details')),
      'found', worn
    );
    perform set_config('grimoire.conditions', '', true);
  end if;
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when buyer.owner_type = 'user' then buyer.owner_user_id end);
  return line;
end;
$$;
revoke execute on function public.buy_in_town_shop(uuid, uuid, text, text, text, text, integer, jsonb, uuid, boolean) from public, anon;
grant execute on function public.buy_in_town_shop(uuid, uuid, text, text, text, text, integer, jsonb, uuid, boolean) to authenticated, service_role;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- As there, and: every line that a purchase or its Undo writes, a load's too, is the character's player's and the GM's.
-- builds on: private.log_audience from 20261226021555_m13_1804_group_nights.sql
create or replace function private.log_audience(table_name text, old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if to_regprocedure(format('private.%I(jsonb, jsonb)', 'log_audience_' || table_name)) is null then
    who_sees := 'gm';
    owner := null;
    return;
  end if;
  execute format('select a.who_sees, a.owner from private.%I($1, $2) a', 'log_audience_' || table_name)
    into who_sees, owner using old_row, new_row;
  if who_sees = 'all' and table_name in ('character_play', 'actors', 'character_statuses') and (
    current_setting('grimoire.event_type', true) = 'night.slept'
    -- The empty row a night makes for one who had none (public.end_night).
    or (table_name = 'character_play' and current_setting('grimoire.night_rest', true) = 'on')
    or private.is_night_result(nullif(current_setting('grimoire.reverting', true), '')::uuid)
  ) then
    select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
    where a.id = coalesce(coalesce(new_row, old_row) ->> 'actor_id', coalesce(new_row, old_row) ->> 'id')::uuid;
    who_sees := case when owner is null then 'gm' else 'owner' end;
  end if;
  if who_sees = 'all' and current_setting('grimoire.own_trade', true) = 'on' then
    select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
    where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
    who_sees := case when owner is null then 'gm' else 'owner' end;
  end if;
end;
$$;

-- As there, and: a purchase and its Undo are the clock's, whatever they write, so that a player's device reads the small
-- part it reads for any change, and nothing tells it more. The buyer's own reads the whole (private.end_own_trade).
-- builds on: private.tick_campaign_as from 20270102000050_speed_2336_skip_when_unchanged.sql
create or replace function private.tick_campaign_as(campaign uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ticked text := coalesce(current_setting('ogham.ticked_campaigns', true), '');
  kinds text := coalesce(current_setting('ogham.ticked_kinds', true), '');
  known text := case when current_setting('grimoire.own_trade', true) = 'on' then 'clock' when kind in ('clock', 'place') then kind else 'rest' end;
  this text := known || ':' || campaign::text;
  first boolean := position(campaign::text in ticked) = 0;
begin
  if campaign is null or (not first and (known = 'clock' or position(this in kinds) > 0)) then
    return;
  end if;
  if first then
    perform set_config('ogham.ticked_campaigns', ticked || campaign::text || ' ', true);
  end if;
  perform set_config('ogham.ticked_kinds', kinds || this || ' ', true);
  if not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  if first then
    insert into public.campaign_ticks as t (campaign_id, user_id) values (campaign, null)
    on conflict (campaign_id) where user_id is null do update set
      tick = t.tick + 1,
      place_at = case when known = 'place' then t.tick + 1 else t.place_at end,
      rest_at = case when known = 'rest' then t.tick + 1 else t.rest_at end;
  elsif known = 'place' then
    update public.campaign_ticks t set place_at = t.tick where t.campaign_id = campaign and t.user_id is null;
  else
    update public.campaign_ticks t set rest_at = t.tick where t.campaign_id = campaign and t.user_id is null;
  end if;
end;
$$;

-- 5. --------------------------------------------------------------------------------------------------------------------

-- As there, and: a purchase raises a stack's count as an add does.
-- builds on: private.is_join_event from 20261121120000_q2_stacks_join.sql
create or replace function private.is_join_event(e public.events) returns boolean
language sql immutable set search_path = '' as $$
  select e.type in ('inventory.add', 'inventory.move', 'shop.buy') and e.target_table = 'inventory_lines'
    and e.before ? 'qty' and e.after ? 'qty' and (e.after ->> 'qty')::integer > (e.before ->> 'qty')::integer
$$;

-- As there, and: of a purchase all comes off the stack, or nothing: its coins go back whole.
-- builds on: private.undo_check_join from 20261121120000_q2_stacks_join.sql
create or replace function private.undo_check_join(change public.events) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  came_back jsonb;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  came_back := private.joined_left(change.target_id, change.id);
  if change.type = 'shop.buy' and came_back -> 'left' <> came_back -> 'of' then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  perform set_config('grimoire.came_back', came_back::text, true);
  perform set_config('grimoire.used', ((came_back ->> 'of')::integer - (came_back ->> 'left')::integer)::text, true);
end;
$$;

-- The line that a purchase made, asked before its Undo takes it away: it is as it came, nothing is in it, it gave no light,
-- and what changed it since was undone. Reads the GM's lines too, so it asks past the reader's rights and says one thing.
create function private.undo_check_bought(change public.events) returns void
language plpgsql security definer set search_path = '' as $$
declare
  line jsonb;
begin
  if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
    raise exception 'That was already undone.';
  end if;
  select to_jsonb(l) into line from public.inventory_lines l where l.id = change.target_id for update;
  if line is null
    or exists (select 1 from jsonb_each(change.after) was where was.key not in ('created_at', 'updated_at') and line -> was.key is distinct from was.value)
    or exists (select 1 from public.inventory_lines o where o.container_line_id = change.target_id)
    or exists (select 1 from public.character_lights c where c.line_id = change.target_id)
    or exists (
      select 1 from public.events e
      where e.campaign_id = change.campaign_id and e.target_table = 'character_lights'
        and (e.before ->> 'line_id' = change.target_id::text or e.after ->> 'line_id' = change.target_id::text)
    )
    or exists (
      select 1 from public.events e
      where e.campaign_id = change.campaign_id and e.seq > change.seq and e.target_table in ('inventory_lines', 'inventory_line_secrets')
        and e.target_id = change.target_id and e.request_id is distinct from change.request_id and e.reverts_event_id is null
        and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
    ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
end;
$$;
revoke execute on function private.undo_check_bought(public.events) from public, anon;
grant execute on function private.undo_check_bought(public.events) to authenticated, service_role;

-- As there, and: the line that a purchase made goes as a level's garb does, after its own check, and the whole Undo is the
-- buyer's own, as the purchase was (4).
-- builds on: private.undo_body from 20261217180000_lu12a_1329_confirm_garb.sql
create or replace function private.undo_body(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
  change public.events;
  as_gm boolean;
  is_drop boolean;
  dropped uuid[];
  passing uuid[];
  splits uuid[];
  made uuid[];
  joins uuid[];
  merged uuid[];
  garb uuid[];
begin
  perform set_config('grimoire.came_back', '', true);
  perform set_config('grimoire.used', '', true);
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  as_gm := private.is_gm(picked.campaign_id);
  -- Players: only their own change, and only an entry they can see.
  if not as_gm and not (
    private.is_member(picked.campaign_id)
    and picked.actor_user_id = (select auth.uid())
    and picked.reveal_at = 'now'
    and (
      picked.audience = 'all'
      or (picked.audience = 'owner' and picked.owner_user_id = (select auth.uid()))
      or (picked.audience = 'group' and coalesce((select auth.uid()) = any (picked.group_user_ids), false))
    )
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if picked.type = 'shop.buy' then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  -- The deletions that can be undone (ruled 2026-10-25), listed in public.undoable_deletions.
  is_drop := exists (select 1 from public.undoable_deletions d where d.name = picked.type);
  select coalesce(array_agg(e.target_id), '{}') into dropped from public.events e
  where is_drop and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.after is null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- Lines this action both made and removed: nothing to put back.
  select coalesce(array_agg(e.target_id), '{}') into passing from public.events e
  where is_drop and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.before is null
    and e.target_id = any (dropped)
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  dropped := array(select d from unnest(dropped) d where not (d = any (passing)));
  -- Part of a stack moved (given inside the party, or put somewhere): the lines the move made by splitting.
  -- Undo merges them back (ruled 2026-10-26, a named exception to hard rule 4) while they're untouched.
  select coalesce(array_agg(e.target_id), '{}') into splits from public.events e
  where picked.type = 'inventory.move' and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- A record the action made (a session, an expedition, a reminder, a check result, a status…): marked undone, never
  -- removed. Any undoable table whose rows can be marked undone counts (private.made_tables), so a later table
  -- needn't copy this function again.
  select coalesce(array_agg(e.target_id), '{}') into made from public.events e
  where exists (select 1 from public.undoable_makings m where m.name = picked.type)
    and e.campaign_id = picked.campaign_id and e.target_table = any (private.made_tables())
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- Q2: the stacks an add or a move joined (a count raised), and the whole line a move merged into one (removed).
  select coalesce(array_agg(e.target_id), '{}') into joins from public.events e
  where e.campaign_id = picked.campaign_id and private.is_join_event(e)
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  select coalesce(array_agg(e.target_id), '{}') into merged from public.events e
  where picked.type = 'inventory.move' and cardinality(joins) > 0
    and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.after is null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- LU12a (lu-27; deletion exception 5, Francis 17 Dec 2026): the garb lines a level made, removed while untouched. The
  -- line a purchase made (#2259) goes the same way.
  select coalesce(array_agg(e.target_id), '{}') into garb from public.events e
  where picked.type in ('level.confirm', 'shop.buy') and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));

  -- Check everything first: the action's changes are those sharing its request id AND its author.
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id
      and (
        e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id)
      )
  loop
    if change.target_table in ('inventory_lines', 'inventory_line_secrets') and change.target_id = any (garb) then
      if change.target_table = 'inventory_lines' and change.before is null then
        if picked.type = 'shop.buy' then
          perform private.undo_check_bought(change);
        else
          perform private.undo_check_garb(change);
        end if;
      end if;
      continue;
    end if;
    if change.target_table in ('inventory_lines', 'inventory_line_secrets') and change.target_id = any (passing) then
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (splits) then
      if change.before is null then
        perform private.undo_check_split_part(picked, change);
      end if;
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (joins) and private.is_join_event(change) then
      perform private.undo_check_join(change);
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (merged) and change.after is null then
      if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
        raise exception 'That was already undone.';
      end if;
      -- Back only where it was, and only if nothing has taken its place (as a drop).
      perform private.undo_check_drop(change, '{}',
        (select to_jsonb(t) from public.inventory_lines t where t.id = change.target_id));
      continue;
    end if;
    if change.target_id = any (made) and change.before is null then
      perform private.undo_check_made(change);
      continue;
    end if;
    perform private.undo_check_change(picked, change, as_gm, is_drop, dropped);
  end loop;
  -- A forced march whose points were spent since comes after what spent them.
  perform private.undo_check_march(picked);

  -- Then write: dropped lines back, split-off parts merged back, joined stacks' added part off and merged lines made
  -- again, made records marked undone, changed values put back.
  if is_drop then
    perform private.undo_restore_drops(picked, dropped);
  end if;
  perform private.undo_unsplit(picked, splits);
  perform private.undo_unjoin(picked, joins, merged);
  perform private.undo_mark_made(picked, made);
  -- The place rows a split or a Join up made: the GM's lines, so a player's undo must mark them with the owner's rights.
  perform private.undo_follow_places(picked);
  -- A level's garb lines out (LU12a): each delete keeps a full copy, linked to the event that made the line.
  perform private.undo_remove_garb(picked, garb);
  -- The joined stacks and a level's garb lines are left out of the put-back (written above).
  perform private.undo_put_back(picked, passing || joins || garb, splits);
  perform set_config('grimoire.reverting', '', true);
  if picked.type = 'shop.buy' then
    perform private.end_own_trade(picked.campaign_id, picked.owner_user_id);
  end if;
end;
$$;
