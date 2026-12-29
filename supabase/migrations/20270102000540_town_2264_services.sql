-- Services in a town (#2264; docs/specs/town.md, TWN9, its first point; L8, L15; twn-44, twn-46, twn-58, twn-60, twn-64).
-- Data and logic only: the pop-up comes in a thread of its own.
--   1. private.line_item, private.line_may_open: a line of a merchant that the pack hides (`special`) opens only when it
--      names an item. One that names none stays the GM's, also when a stored eye says "open": private.special_line (the
--      eye), private.inn_row_open and private.inn_row_for (an inn) ask it.
--   2. private.land_bought: the end of a purchase, the thing in the pack, taken out of public.buy_in_town_shop, word for
--      word. That function does what it did.
--   3. private.town_service_rows: the lines of a place, or a common service of the setting, whole, for the GM's eyes.
--   4. public.town_services_for_players: what a player reads there. A place that offers no service and has no open line
--      answers as a place with nothing: no read tells that a line is hidden. public.town_services_for_gm: every line.
--      WHO READS THEM: the player of the character who stands there, and the GM. Neither is a part of the Scene's reads:
--      the pop-up asks when it opens.
--   5. public.pay_town_service: the coins go at once and nothing comes into the pack. public.buy_service_thing: a line that
--      sells a thing; it is a purchase (`shop.buy`), with the Undo of one. Each is the character's own trade (L8).
-- A line that works on a thing handed over (`onItem`) is read, and not paid yet (#2265).
-- Replaces four functions (private.special_line, private.inn_row_open, private.inn_row_for, public.buy_in_town_shop; same
-- signatures, settings and rights). Adds functions and one name to two lists. Drops, renames and deletes nothing; changes
-- no stored row and no read rule. No town's rule changes a price here (twn-46).
-- Codes for the app, as an inn has them: GR425 too little coin, GR426 another price than the player saw (detail: `price`,
-- null where the GM names it), GR427 the line is not there now.

-- 1. --------------------------------------------------------------------------------------------------------------------

-- The item that a line of a merchant names, by its bare id: its `itemRef`, else its `itemId` (stockItemOf, packShops.ts).
create function private.line_item(line jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    nullif(case when jsonb_typeof(line -> 'itemRef') = 'string' then private.bare_item_id(line ->> 'itemRef') end, ''),
    nullif(case when jsonb_typeof(line -> 'itemId') = 'string' then private.stock_trim(line ->> 'itemId') end, ''));
$$;
revoke execute on function private.line_item(jsonb) from public, anon, authenticated;

-- As there, and: only a line that names an item has an eye.
-- builds on: private.special_line from 20270102000170_town_2244_eyes.sql
create or replace function private.special_line(pack uuid, place_entry text, asked text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('blocks', jsonb_build_array(jsonb_build_object('p',
    private.book_words(l.value -> 'name') || coalesce('. ' || private.book_words(l.value -> 'note'), ''))))
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
  cross join lateral jsonb_array_elements(case when jsonb_typeof(w.whole -> 'services') = 'array' then w.whole -> 'services' else '[]'::jsonb end) with ordinality l(value, ord)
  where e.pack_id = special_line.pack and e.kind = 'shop' and e.pack_entry_id = split_part(asked, ':', 2)
    and private.place_id_now(special_line.pack, private.stock_trim(w.whole ->> 'locationId')) = private.place_id_now(special_line.pack, special_line.place_entry)
    and jsonb_typeof(l.value) = 'object' and l.value -> 'special' = 'true'::jsonb and private.book_words(l.value -> 'name') is not null
    and private.line_item(l.value) is not null
    and coalesce(nullif(private.stock_trim(case when jsonb_typeof(l.value -> 'id') = 'string' then l.value ->> 'id' end), ''), lower(private.stock_trim(l.value ->> 'name')))
      = substr(asked, length('service:' || split_part(asked, ':', 2) || ':') + 1)
  order by l.ord limit 1;
$$;

-- Whether a row of private.town_inn or private.town_service_rows may ever be opened or sold: any row but a hidden one that
-- names no item of the campaign. It says nothing about the eye.
create function private.line_may_open(line jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select line -> 'special' = 'false'::jsonb or line -> 'item' <> 'null'::jsonb;
$$;
revoke execute on function private.line_may_open(jsonb) from public, anon, authenticated;

-- As there, and: not a hidden row that names no item.
-- builds on: private.inn_row_open from 20270102000520_town_2269_rooms.sql
create or replace function private.inn_row_open(line jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select line -> 'shown' = 'true'::jsonb and line -> 'thing' = 'false'::jsonb and private.line_may_open(line)
    -- An item whose name the players may not read is on no list of theirs. A line has a name of its own.
    and (line -> 'face' = 'null'::jsonb or left(line ->> 'ref', 8) = 'service:');
$$;

-- As there, and: nobody pays for a hidden row that names no item, the GM neither.
-- builds on: private.inn_row_for from 20270102000520_town_2269_rooms.sql
create or replace function private.inn_row_for(campaign uuid, actor uuid, entry_key text, part text, ref text, out town uuid, out line jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  who public.actors := private.inn_guest(campaign, actor);
  tw public.places;
  spot text;
begin
  select w.town, w.spot into town, spot from private.town_where(campaign, actor) w;
  select * into tw from public.places p where p.id = town;
  if tw.id is not null and (gm or exists (
    select 1 from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = inn_row_for.entry_key and n.listed
  )) then
    select r.value into line from jsonb_array_elements(private.town_inn(tw, entry_key) -> part) r(value)
    where r.value ->> 'ref' = ref and r.value -> 'thing' = 'false'::jsonb and private.line_may_open(r.value) and (gm or private.inn_row_open(r.value));
  end if;
  if line is null then
    raise exception 'That isn''t here now. You paid nothing.' using errcode = 'GR427';
  end if;
  if spot is distinct from entry_key then
    raise exception '% isn''t at that inn.', who.name;
  end if;
end;
$$;

-- 2. --------------------------------------------------------------------------------------------------------------------

-- The last part of a purchase: `how_many` of the thing `item`, or of the one that the GM wrote (`written`), comes into the
-- pack of `actor` as Add item puts it: in `container`, or ready to use (`equipped`), or on a stack of its name. The
-- condition `condition_id` comes on it, unless the pack keeps that one for the GM. Answers the line it is on.
--   The caller has checked who buys, has paid, and holds the coin action (private.begin_coin_action): every row here is
--   written under its command and its words, none in a block that catches errors (private.undo_payment).
create function private.land_bought(campaign uuid, actor uuid, item text, written jsonb, condition_id text, how_many integer, container uuid, equipped boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  entry public.library_entries;
  entry_all jsonb;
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
      private.is_gm(campaign) and private.charges_hidden_for(campaign, coalesce(entry.data, written) ->> 'category', coalesce(entry.data, written -> 'details')),
      'found', worn
    );
    perform set_config('grimoire.conditions', '', true);
  end if;
  return line;
end;
$$;
revoke execute on function private.land_bought(uuid, uuid, text, jsonb, text, integer, uuid, boolean) from public, anon, authenticated;

-- As there; its last part is the function above.
-- no-canary: its only answer is the id of the buyer's own line.
-- builds on: public.buy_in_town_shop from 20270102000480_town_2259_buy.sql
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
  tw public.places;
  spot text;
  whole jsonb;
  goods jsonb;
  made_in jsonb;
  written jsonb;
  item text;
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

  -- The thing. A condition that its make names comes on it.
  line := private.land_bought(campaign, actor, goods ->> 'item', written, case when goods ->> 'make' <> '' then made_in ->> 'condition_id' end, how_many, container, equipped);
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when buyer.owner_type = 'user' then buyer.owner_user_id end);
  return line;
end;
$$;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- A price that is an Ask, as the book writes it: its words, or its coins and its two ends (readTownPrice, packShops.ts,
-- makes the words). Anything else that the pack wrote in it is left out.
create function private.price_as_written(price jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case jsonb_typeof(price)
    when 'string' then to_jsonb(private.book_words(price))
    when 'object' then (
      select jsonb_object_agg(p.key, k.said)
      from jsonb_each(price) p
      cross join lateral (select case
        when jsonb_typeof(p.value) = 'number' then p.value
        when p.key in ('from', 'to') and jsonb_typeof(p.value) = 'string' then to_jsonb(private.book_words(p.value))
        when p.key in ('from', 'to') and jsonb_typeof(p.value) = 'object' then (select jsonb_object_agg(c.key, c.value) from jsonb_each(p.value) c where jsonb_typeof(c.value) = 'number')
      end as said) k
      where k.said is not null
    )
  end;
$$;
revoke execute on function private.price_as_written(jsonb) from public, anon, authenticated;

-- What is done for coins behind a key of a town's names, whether players may know of it or not: { own, rows }; null when it
-- is not in this town, and for the money changer (private.money_changer) and a common shop.
--   * `service:<id>`: a common service of the setting, one row, whose `ref` is the key. It never sells a thing.
--   * `place:<id>`: the lines of the merchants there. At an inn, not those that private.town_inn gives as a room or as food.
--   `own`: the place offers services. Without it, it has a shop or an inn alone, and the lines are read there.
--   A row: { ref, item, name, note, per, price, ask, special, shown, face, thing, on_item }
--   * `ref`: a line's own row as its eye has it, `service:<shop>:<line>`. `price`: null is an Ask, and `ask` is then what the
--     book says. The town's rule does not touch it (twn-46).
--   * `special`, and `shown` when its eye is open: always true of any other row. A special row with no `item` has no eye
--     (private.line_may_open).
--   * `item`: the item of the campaign that the line names. `face`: what players call it when they may not read its name.
--   * `thing`: the line sells that item, which goes into the pack: it does not work on a thing handed over (`on_item`), and
--     neither the item nor the line is on an inn's list.
-- For the GM's eyes: a players' read takes its own rows out of it.
create function private.town_service_rows(the_town public.places, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  campaign uuid := (the_town).campaign_id;
  common boolean := starts_with(entry_key, 'service:');
  here public.library_entries;
  whole jsonb;
  own boolean := true;
  inn boolean := false;
  lines jsonb;
  worths jsonb;
  built jsonb;
begin
  if (the_town).settlement is null and (the_town).safety is null then
    return null;
  end if;
  if common then
    select jsonb_build_array(jsonb_build_object('ref', s.entry_key, 'line', s.entry)) into lines
    from private.town_services(the_town) s
    where s.entry_key = town_service_rows.entry_key and s.entry ->> 'kind' in ('identify', 'store', 'loan') limit 1;
  elsif left(entry_key, 6) = 'place:' and (the_town).pack_id is not null
    and exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = (the_town).pack_id) then
    select * into here from private.location_now((the_town).pack_id, substr(entry_key, 7));
    if here.id is null or not exists (
      select 1 from private.place_chain(here.pack_id, here.pack_entry_id) c
      join private.location_now((the_town).pack_id, (the_town).pack_entry_id) t on t.id = (c.entry).id
      where c.depth > 0
    ) then
      return null;
    end if;
    whole := here.data || coalesce((select h.data from public.library_entry_secrets h where h.id = here.id), '{}'::jsonb);
    own := exists (
      select 1 from jsonb_array_elements(case jsonb_typeof(whole -> 'offers') when 'array' then whole -> 'offers' when 'string' then jsonb_build_array(whole -> 'offers') else '[]'::jsonb end) o(value)
      where private.book_words(o.value) = 'service'
    );
    inn := private.town_inn(the_town, entry_key) is not null;
    select coalesce(jsonb_agg(jsonb_build_object('ref', 'service:' || f.shop || ':' || f.id, 'line', f.value) order by f.shop, f.at), '[]'::jsonb) into lines
    from (
      -- Two lines of a merchant with one id: the first, as private.town_inn reads them.
      select distinct on (e.pack_entry_id, n.id) e.pack_entry_id as shop, n.id, l.value, l.at
      from public.library_entries e
      left join public.library_entry_secrets h on h.id = e.id
      cross join lateral (select e.data || coalesce(h.data, '{}'::jsonb) as whole) w
      cross join lateral jsonb_array_elements(case when jsonb_typeof(w.whole -> 'services') = 'array' then w.whole -> 'services' else '[]'::jsonb end) with ordinality l(value, at)
      cross join lateral (select coalesce(private.book_words(l.value -> 'id'), lower(private.book_words(l.value -> 'name'))) as id) n
      where e.pack_id = here.pack_id and e.kind = 'shop' and not e.removed
        and private.place_id_now(e.pack_id, private.stock_trim(w.whole ->> 'locationId')) = here.pack_entry_id
        and jsonb_typeof(l.value) = 'object' and private.book_words(l.value -> 'name') is not null
      order by e.pack_entry_id, n.id, l.at
    ) f;
  end if;
  if lines is null then
    return null;
  end if;
  worths := private.campaign_coin_worths(campaign);

  with line as materialized (
    select l.value ->> 'ref' as ref, l.value -> 'line' as value, l.at, private.line_item(l.value -> 'line') as item
    from jsonb_array_elements(lines) with ordinality l(value, at)
  ), item as materialized (
    -- The unit of an item's price is told as its price is: not of a thing whose name players may not read, nor one the pack keeps.
    select i.*, case when i.face is null then d.data -> 'per' end as per
    from private.town_items(campaign, array(select distinct l.item from line l where l.item is not null)) i
    join public.library_entries e on e.id = i.entry
    join private.campaign_choices(campaign) c on c.pack_id = e.pack_id
    cross join lateral (select private.rules_with_choices(e.data, c.choices) as data) d
  ), row_of as (
    select l.ref, l.at, i.item, private.book_words(l.value -> 'name') as name, coalesce(private.book_words(l.value -> 'note'), '') as note,
      coalesce(private.book_words(l.value -> 'per'), private.book_words(i.per), '') as per, w.price as written, private.town_price(w.price, null, 100, worths) as price,
      not common and l.value -> 'special' is not distinct from 'true'::jsonb as special, i.face, k.on_item,
      not common and not k.on_item and i.item is not null and not i.at_inn and private.book_words(l.value -> 'innList') is null as thing
    from line l
    left join item i on i.item = l.item
    cross join lateral (select l.value -> 'onItem' is not distinct from 'true'::jsonb as on_item) k
    cross join lateral (select case when l.value ? 'price' then l.value -> 'price' else i.price end as price) w
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'ref', r.ref, 'item', r.item, 'name', r.name, 'note', r.note, 'per', r.per, 'price', r.price, 'ask', case when r.price is null then private.price_as_written(r.written) end,
    'special', r.special, 'shown', not r.special or exists (
      select 1 from public.place_row_shows s
      join public.places p on p.id = s.place_id and not p.undone and p.pack_id = here.pack_id and private.place_id_now(p.pack_id, p.pack_entry_id) = here.pack_entry_id
      where s.campaign_id = campaign and s.group_number = 0 and s.row_id = r.ref and s.shown and not s.undone and not s.replaced
    ), 'face', r.face, 'thing', r.thing, 'on_item', r.on_item
  ) order by r.at), '[]'::jsonb) into built
  from row_of r
  where not inn or r.thing or r.on_item;
  return jsonb_build_object('own', own, 'rows', built);
end;
$$;
revoke execute on function private.town_service_rows(public.places, text) from public, anon, authenticated;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- The services behind `entry_key` as the player of the character `who` reads them: { name, rows }, a row
-- { ref, item, name, note, per, price, ask, thing, on_item }. A common service from any place in the town; a place's own
-- where the character stands. Null in every other case, also at a place that offers no service and has no open line, and
-- the answer never says which. The GM reads it as that character's player (`as_player`).
create function public.town_services_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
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
  return jsonb_build_object('name', named.name, 'rows', coalesce(rows, '[]'::jsonb));
end;
$$;
revoke execute on function public.town_services_for_players(uuid, uuid, text, uuid) from public, anon;
grant execute on function public.town_services_for_players(uuid, uuid, text, uuid) to authenticated, service_role;

-- The same for the GM of the town, its eyes open or shut: { own, rows }, whole, as private.town_service_rows has it.
create function public.town_services_for_gm(campaign uuid, town uuid, entry_key text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  return (
    select private.town_service_rows(p, entry_key) from public.places p
    where p.id = town and p.campaign_id = town_services_for_gm.campaign and not p.undone
  );
end;
$$;
revoke execute on function public.town_services_for_gm(uuid, uuid, text) from public, anon;
grant execute on function public.town_services_for_gm(uuid, uuid, text) to authenticated, service_role;

-- 5. --------------------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('service.pay', 'simple', false);
insert into private.payment_commands (name, own_trade) values ('service.pay', true);

-- The line `ref` behind `entry_key`, as the person asking may pay for it on behalf of `actor`; `sells`: it must sell a thing,
-- or must not. A line that they can't read, one that is not there, one of the other sort, and a place that is not named to
-- them get one answer (L15). The GM may pay for a shut one, and nobody for a hidden one that names no item.
create function private.service_row_for(campaign uuid, actor uuid, entry_key text, ref text, sells boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  who public.actors := private.inn_guest(campaign, actor);
  tw public.places;
  spot text;
  line jsonb;
begin
  select w.spot into spot from private.town_where(campaign, actor) w;
  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  if tw.id is not null and (gm or exists (
    select 1 from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = service_row_for.entry_key and n.listed
  )) then
    select r.value into line from jsonb_array_elements(private.town_service_rows(tw, entry_key) -> 'rows') r(value)
    where r.value ->> 'ref' = ref and private.line_may_open(r.value) and (gm or r.value -> 'shown' = 'true'::jsonb) and (r.value -> 'thing' = 'true'::jsonb) = sells;
  end if;
  if line is null then
    raise exception 'That isn''t here now. You paid nothing.' using errcode = 'GR427';
  end if;
  -- A common service is open from any place in the town; a merchant works where the merchant is.
  if not starts_with(entry_key, 'service:') and spot is distinct from entry_key then
    raise exception '% isn''t at that place.', who.name;
  end if;
  if line -> 'on_item' = 'true'::jsonb then
    raise exception 'The app can''t hand over an item for this yet. Nothing was paid.';
  end if;
  return line;
end;
$$;
revoke execute on function private.service_row_for(uuid, uuid, text, text, boolean) from public, anon, authenticated;

-- `actor` pays for a service, `how_many` times its price (1 to 99). The coins go, and nothing comes into the pack. Answers
-- the purse, or null for a price of 0; the same request twice pays once.
-- no-canary: its only answer is the id of the character's own purse, and a refusal holds a price that they may read.
create function public.pay_town_service(campaign uuid, actor uuid, entry_key text, ref text, how_many integer, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  line jsonb;
  purse uuid;
begin
  before_now := private.request_targets('purses');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can pay for 1 to 99 at a time.';
  end if;
  line := private.service_row_for(campaign, actor, entry_key, ref, false);
  purse := private.pay_service(actor, 'service.pay', line -> 'price', seen_price, how_many, jsonb_build_object('name', left(line ->> 'name', 120)));
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when who.owner_type = 'user' then who.owner_user_id end);
  return purse;
end;
$$;
revoke execute on function public.pay_town_service(uuid, uuid, text, text, integer, jsonb) from public, anon;
grant execute on function public.pay_town_service(uuid, uuid, text, text, integer, jsonb) to authenticated, service_role;

-- `actor` buys `how_many` (1 to 99) of a line that sells a thing: the coins go and the thing is in the pack, in one request,
-- or nothing changes. It is a purchase in all: its name in the log, its Undo, and who reads it. The log says the line's own
-- name, never the item's. Answers the line of the pack; the same request twice buys once.
-- no-canary: its only answer is the id of the buyer's own line, and a refusal holds a price that they may read.
create function public.buy_service_thing(
  campaign uuid, actor uuid, entry_key text, ref text, how_many integer, seen_price jsonb, container uuid default null, equipped boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  line jsonb;
  landed uuid;
begin
  before_now := private.request_targets('inventory_lines');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can buy 1 to 99 at a time.';
  end if;
  line := private.service_row_for(campaign, actor, entry_key, ref, true);
  perform private.pay_service(actor, 'shop.buy', line -> 'price', seen_price, how_many, jsonb_build_object('name', left(line ->> 'name', 120)));
  landed := private.land_bought(campaign, actor, line ->> 'item', null, null, how_many, container, equipped);
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when who.owner_type = 'user' then who.owner_user_id end);
  return landed;
end;
$$;
revoke execute on function public.buy_service_thing(uuid, uuid, text, text, integer, jsonb, uuid, boolean) from public, anon;
grant execute on function public.buy_service_thing(uuid, uuid, text, text, integer, jsonb, uuid, boolean) to authenticated, service_role;
