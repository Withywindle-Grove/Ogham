-- The prices and the stock of a town's shop (#2257; docs/specs/town.md, TWN7; rulings twn-20, twn-25, twn-27). Data and
-- logic only: no screen.
--   A shop is a merchant of the town's pack (`shop:<entry id>`) or a common shop of the setting, a `buy` service
-- (`service:<id>`), in one town: the same common shop in two towns keeps two sets of prices.
--   1. public.town_shop_marks: what the GM set in a shop, one row for each thing set: an item's stock, an item's price, a
--      make's eye, whether the shop buys used items, the share it pays, an item added. No row: what the pack says.
--      WHO MAY READ IT: the GM alone. No player reads a row, a count or a line of the log. A write moves the
--      campaign's tick, as on every table: a bare number that says that something changed, never what.
--   2. private.town_price: a price is the pack's price, times the make, times the town's rule, in whole smallest coins,
--      rounded up. The readers of the app (src/modules/library/packShops.ts) say which price is an Ask, and this follows:
--      src/testing/townPriceCases.ts holds both to one table of cases.
--   3. private.town_shop: the whole shop, worked out here: its trades, makes, rows, prices and stock. Every read of a shop
--      takes from it.
--   4. public.town_shop_for_gm, the GM's read; public.set_in_town_shop and public.add_to_town_shop, the GM's writes.
--   5. public.town_shop_for_players: what a player reads of a shop that is open to them, by the names of the town. Never a
--      closed make, a chance, the share, or that the GM set a thing.
-- builds on (calls, replaces nothing): private.town_of_group and private.town_names from 20270102001710_town_2243_names.sql
-- The old stock of the day (public.shop_stock) and its functions stay as they are, and nothing of it is carried over.
-- Adds one table with its rules, and functions. Replaces, drops, renames and deletes nothing; changes no row.

-- 1. What the GM set ------------------------------------------------------------------------------------------------------

create table public.town_shop_marks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The settlement (its places row), and the shop in it.
  town_id uuid not null references public.places (id) on delete cascade,
  shop text not null check (length(shop) between 1 and 220),
  -- The trade, the make ('' in a trade with none) and the item: its pack id, or `made:<uuid>` for one the GM wrote.
  trade text not null default '' check (length(trade) <= 200),
  make text not null default '' check (length(make) <= 200),
  item text not null default '' check (length(item) <= 200),
  what text not null check (what in ('stock', 'price', 'shown', 'buys', 'share', 'added')),
  -- stock, shown, buys: true or false. price: coins, as a purse holds them. share: a whole percentage. added: true, or the
  -- item as the GM wrote it. Null: cleared, so the pack's own counts again.
  value jsonb check (length(value::text) <= 20000),
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_shop_marks_place check (case
    when what in ('buys', 'share') then trade = '' and make = '' and item = ''
    when what = 'shown' then trade <> '' and make <> '' and item = ''
    else trade <> '' and item <> ''
  end)
);
create unique index town_shop_marks_once on public.town_shop_marks (campaign_id, town_id, shop, trade, make, item, what) where not undone;
create index town_shop_marks_town on public.town_shop_marks (town_id);
create index town_shop_marks_author on public.town_shop_marks (created_by);

alter table public.town_shop_marks enable row level security;
revoke all on public.town_shop_marks from anon, authenticated;
grant select, update on public.town_shop_marks to authenticated;
grant select, insert, update, delete on public.town_shop_marks to service_role;
create policy "town shop marks: the GM reads" on public.town_shop_marks
  for select to authenticated using (private.is_gm(campaign_id));
create policy "town shop marks: an undo by the GM" on public.town_shop_marks
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- After a row is made only its value may change, and its undone mark by an Undo.
create function private.town_shop_mark_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  -- Here and not in a check of the table: private.is_coin_map is nobody's to call, the service role neither.
  if new.value is not null and not coalesce(case
    when new.what in ('stock', 'shown', 'buys') then jsonb_typeof(new.value) = 'boolean'
    when new.what = 'price' then private.is_coin_map(new.value) and new.value <> '{}'::jsonb
    when new.what = 'share' then new.value::text ~ '^(\d|[1-9]\d|100)$'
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
revoke execute on function private.town_shop_mark_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.shop_stock_by_functions): a write straight through the API is refused, unless it
-- is an Undo that puts things back.
create function private.town_shop_mark_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger town_shop_mark_rules before insert or update on public.town_shop_marks
  for each row execute function private.town_shop_mark_rules();
create trigger town_shop_mark_by_functions before insert or update on public.town_shop_marks
  for each row execute function private.town_shop_mark_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_shop_marks
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.town_shop_marks
  deferrable initially deferred for each row execute function private.tick_campaign_row();
-- No audience function, so its lines are the GM's alone (private.log_audience).
create trigger log_change after insert or update on public.town_shop_marks
  for each row execute function private.log_change();

insert into public.undoable_tables (name) values ('town_shop_marks');
insert into public.logged_commands (name, level, gm_only) values
  ('shop.setStock', 'simple', true),
  ('shop.setPrice', 'simple', true),
  ('shop.showMake', 'verbose', true),
  ('shop.setBuying', 'simple', true),
  ('shop.addItem', 'simple', true);
insert into public.undoable_makings (name) values
  ('shop.setStock'), ('shop.setPrice'), ('shop.showMake'), ('shop.setBuying'), ('shop.addItem');

-- 2. The price ------------------------------------------------------------------------------------------------------------

-- A whole number from 0 as a pack writes it, or null. In plpgsql, which keeps its plan: a large shop asks it about six
-- times for each item, and in SQL that was a third of the whole read (measured with 2,000 items).
create function private.whole_number(value jsonb) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  n numeric := case when jsonb_typeof(value) = 'number' then (value #>> '{}')::numeric end;
begin
  return case when n >= 0 and n % 1 = 0 then trunc(n) end;
end;
$$;
revoke execute on function private.whole_number(jsonb) from public, anon, authenticated;

-- An item's bare id: what follows the first ':' of `<pack>:<item id>`, or the whole (stockItemId, packShops.ts).
create function private.bare_item_id(ref text) returns text
language sql immutable set search_path = '' as $$
  select private.stock_trim(case when strpos(ref, ':') > 0 then substr(ref, strpos(ref, ':') + 1) else ref end);
$$;
revoke execute on function private.bare_item_id(text) from public, anon, authenticated;

-- A list of items as bare ids; null when it is no list.
create function private.bare_item_ids(value jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(value) = 'array' then array(
    select private.bare_item_id(i.value #>> '{}') from jsonb_array_elements(value) i(value)
    where jsonb_typeof(i.value) = 'string' and private.bare_item_id(i.value #>> '{}') <> ''
  ) end;
$$;
revoke execute on function private.bare_item_ids(jsonb) from public, anon, authenticated;

-- The price of a thing, or null: the GM names it (the row shows Ask).
--   `price`: the pack's, coins by key. Words, two ends, no coins, or a coin the setting does not name: null.
--   `make`: its own `price` wins over its `factor`; a factor that is no whole percentage: null; neither: the price as it is.
--   `town_factor`: the town's own whole percentage, on top.
--   `worths`: each coin's worth (private.campaign_coin_worths).
-- With both factors at 100 the price stays as the pack wrote it. Else the sum is rounded up once, to the setting's least
-- coin, and written in the price's dearest coin and smaller ones.
create function private.town_price(price jsonb, make jsonb, town_factor numeric, worths jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  asked jsonb := case when make ? 'price' then make -> 'price' else price end;
  factor numeric := case when make ? 'price' or not coalesce(make ? 'factor', false) then 100 else private.whole_number(make -> 'factor') end;
  total numeric;
  top numeric;
  least_coin text;
  least_worth numeric;
  owed numeric;
  coin record;
  said jsonb := '{}'::jsonb;
begin
  if factor is null or town_factor is null or jsonb_typeof(asked) is distinct from 'object' or asked = '{}'::jsonb
    or exists (select 1 from jsonb_each(asked) c where not worths ? c.key or private.whole_number(c.value) is null) then
    return null;
  end if;
  if factor = 100 and town_factor = 100 then
    return (select jsonb_object_agg(c.key, private.whole_number(c.value)) from jsonb_each(asked) c);
  end if;
  select sum(private.whole_number(c.value) * (worths ->> c.key)::numeric),
    coalesce(max((worths ->> c.key)::numeric) filter (where private.whole_number(c.value) > 0), max((worths ->> c.key)::numeric))
  into total, top from jsonb_each(asked) c;
  select w.key, w.value::numeric into least_coin, least_worth from jsonb_each_text(worths) w order by w.value::numeric, w.key limit 1;
  owed := ceil(total * factor * town_factor / 10000 / least_worth) * least_worth;
  if owed = 0 then
    return (select jsonb_build_object(w.key, 0) from jsonb_each_text(worths) w where asked ? w.key and w.value::numeric = top order by w.key limit 1);
  end if;
  total := owed;
  for coin in select w.key, w.value::numeric as worth from jsonb_each_text(worths) w where w.value::numeric <= top order by w.value::numeric desc, w.key loop
    if owed >= coin.worth then
      said := said || jsonb_build_object(coin.key, floor(owed / coin.worth));
      owed := owed % coin.worth;
    end if;
  end loop;
  -- Only in a setting whose least coin does not divide the others.
  return case when owed = 0 then said else jsonb_build_object(least_coin, total / least_worth) end;
end;
$$;
revoke execute on function private.town_price(jsonb, jsonb, numeric, jsonb) from public, anon, authenticated;

-- 3. The shop -------------------------------------------------------------------------------------------------------------

-- The campaign's items by id (`only_items` null: all), each in the version that wins there, as private.stock_answer_for
-- picks it, with the campaign's choices, and none that they switch off. `price` is the one players may read: null for a
-- thing that starts unidentified, or whose price its pack keeps for the GM. `at_inn`: a room or a dish of an inn's list.
-- `face`: what players call a thing whose name they may not read; null where they may. `entry`: its row.
create function private.town_items(campaign uuid, only_items text[])
returns table (item text, name text, category text, price jsonb, availability jsonb, for_sale boolean, at_inn boolean, face text, entry uuid)
language sql stable security definer set search_path = '' as $$
  with winners as materialized (
    select distinct on (e.pack_entry_id) e.id, e.pack_id, e.pack_entry_id, e.data, e.data || coalesce(h.data, '{}'::jsonb) as whole
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets s on s.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and not e.removed
    left join public.library_entry_secrets h on h.id = e.id
    where cp.campaign_id = town_items.campaign and (only_items is null or e.pack_entry_id = any (only_items))
    order by e.pack_entry_id, coalesce(s.overrides ? ('item:' || e.pack_entry_id), false) desc, (p.kind = 'homebrew') desc,
      cp.priority desc, cp.pack_id::text
  ), choices as materialized (
    select c.pack_id, c.choices from private.campaign_choices(town_items.campaign) c
  ), turned as (
    select w.id, w.pack_entry_id, private.rules_with_choices(w.data, c.choices) as seen, private.rules_with_choices(w.whole, c.choices) as whole
    from winners w
    left join choices c on c.pack_id = w.pack_id
    where case
      -- What can switch an entry off (private.entry_in_play): its own marks, or a patch that takes entries out.
      when w.whole ?| array['option', 'onlyWithOption', 'part'] or (
        select exists (
          select 1 from public.campaign_packs cp
          join public.library_entries t on t.pack_id = cp.pack_id and t.kind = 'patch' and not t.removed
          left join public.library_entry_secrets h on h.id = t.id
          where cp.campaign_id = town_items.campaign and (t.data || coalesce(h.data, '{}'::jsonb)) -> 'option' = 'null'::jsonb
        )
      ) then private.entry_in_play(town_items.campaign, w.id, (select private.choices_in_play(town_items.campaign)), false, false)
      else true
    end
  )
  select t.pack_entry_id, coalesce(private.book_words(t.whole -> 'name'), t.pack_entry_id), coalesce(private.book_words(t.whole -> 'category'), ''),
    case when m.masked then null else v.part -> 'value' end,
    t.whole -> 'availability', private.for_sale(t.whole),
    coalesce(private.book_words(t.whole -> 'establishment') in ('poor', 'common', 'fancy') and private.book_words(t.whole -> 'innList') in ('lodging', 'food'), false),
    case when m.masked or private.book_words(v.part -> 'name') is null
      then private.face_name(town_items.campaign, private.book_words(t.whole -> 'appearsAs'), private.face_category(private.book_words(t.whole -> 'category'))) end,
    t.id
  from turned t
  cross join lateral (select private.is_masked(t.whole, (select private.unidentified_categories(town_items.campaign))) as masked) m
  cross join lateral (select private.visible_part(t.seen) as part) v;
$$;
revoke execute on function private.town_items(uuid, text[]) from public, anon, authenticated;

-- A common shop: the setting's service of this id, when it sells (kind `buy`), as the town's lists are read
-- (src/modules/expedition/townFields.ts, stackedList): a list on top replaces the ones below, but an overlay's is laid over
-- them by id. Null: none, or its option is off.
create function private.common_shop(campaign uuid, service text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  i integer;
  found jsonb;
  spec text;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    continue when jsonb_typeof(sets -> i -> 'settlement' -> 'services') is distinct from 'array';
    select s.value into found from jsonb_array_elements(sets -> i -> 'settlement' -> 'services') with ordinality s(value, at)
    where jsonb_typeof(s.value) = 'object' and private.book_words(s.value -> 'id') = service order by s.at limit 1;
    exit when found is not null or not exists (
      select 1 from jsonb_array_elements(sets) with ordinality b(value, at)
      where b.at <= i and private.book_words(b.value -> 'id') = private.book_words(sets -> i -> 'extends')
    );
  end loop;
  if found is null or found ->> 'kind' is distinct from 'buy' or private.book_words(found -> 'name') is null then
    return null;
  end if;
  select string_agg(private.stock_trim(o.value #>> '{}'), ',') into spec
  from jsonb_array_elements(case jsonb_typeof(found -> 'option') when 'array' then found -> 'option' when 'string' then jsonb_build_array(found -> 'option') else '[]'::jsonb end) o(value)
  where jsonb_typeof(o.value) = 'string' and private.stock_trim(o.value #>> '{}') <> '';
  return case when spec is null or private.spec_in_play(private.choices_in_play(campaign), spec, false, false) then found end;
end;
$$;
revoke execute on function private.common_shop(uuid, text) from public, anon, authenticated;

-- The share of a price that the setting says a buyer pays, in whole percent (saleShare, townRequests.ts): by the service,
-- then the service's own rate, then the setting's; null when nothing says.
create function private.setting_sale_share(campaign uuid, service text, rate numeric) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  sale jsonb;
  i integer;
  share numeric;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    sale := sets -> i -> 'settlement' -> 'salePrice';
    continue when jsonb_typeof(sale) is distinct from 'object';
    share := coalesce(private.whole_number(sale -> 'byService' -> service), rate, private.whole_number(sale -> 'default'));
    exit when share is not null;
  end loop;
  return coalesce(share, rate);
end;
$$;
revoke execute on function private.setting_sale_share(uuid, text, numeric) from public, anon, authenticated;

-- A shop of a town, whole; null when the town has no such shop. `only_item`: the rows of that item alone.
--   { shop, name, rule, buys, share, share_usual,
--     trades: [{ id, name, icon, special_work, makes: [{ id, name, note, condition_id, shown }],
--       rows: [{ item, name, make, note, price, price_usual, price_set, in_stock, stock_usual, stock_set, sold, availability,
--                added, made, face, ref }] }] }
--   * A price that is null is an Ask. The GM's own price wins until it is cleared.
--   * Stock: the town's rule first (a kind it does not sell is out); then the make's word, then the merchant's; where the
--     pack does not say, the item's availability in a town of this size, and only what is surely sold is in: a thing with a
--     chance starts out. The GM's switch wins over all.
--   * `sold` false: the town's rule or its size keeps the thing away.
--   * A common shop has every thing for sale, but the rooms and dishes of inns.
--   * A make starts closed (`shown`), and the GM opens it.
--   * `face`: what players call a thing whose name they may not read, else null. `ref`: how a player names the row: the
--     item's id, but for a thing with a face its entry's row, as its id would tell its name.
--   * An item the GM wrote has the value the GM gave it: no rule of the town changes it.
-- For the GM's eyes: a players' read takes its own parts out of it, and never sends it whole.
create function private.town_shop(campaign uuid, town uuid, shop text, only_item text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  tw public.places;
  town_size text;
  rule jsonb;
  all_factor numeric;
  worths jsonb;
  common jsonb;
  seller jsonb;
  trades jsonb;
  wanted text[];
  usual_share numeric;
  gm_buys jsonb;
  gm_share jsonb;
  built jsonb;
begin
  select * into tw from public.places p
  where p.id = town_shop.town and p.campaign_id = town_shop.campaign and not p.undone and (p.settlement is not null or p.safety is not null);
  if tw.id is null then
    return null;
  end if;
  town_size := case when jsonb_typeof(tw.settlement -> 'size') = 'string' then tw.settlement ->> 'size' end;
  if tw.pack_id is not null then
    select (e.data || coalesce(h.data, '{}'::jsonb)) -> 'settlement' -> 'prices' into rule
    from private.location_now(tw.pack_id, tw.pack_entry_id) e
    left join public.library_entry_secrets h on h.id = e.id
    limit 1;
  end if;
  rule := case when jsonb_typeof(rule) = 'object' then rule else '{}'::jsonb end;
  all_factor := coalesce(private.whole_number(rule -> 'factor'), 100);
  worths := private.campaign_coin_worths(campaign);

  if starts_with(shop, 'service:') then
    common := private.common_shop(campaign, substr(shop, 9));
    if common is null then
      return null;
    end if;
    trades := '[{"id": "goods", "name": "Goods"}]'::jsonb;
    usual_share := private.setting_sale_share(campaign, substr(shop, 9), private.whole_number(common -> 'rate'));
  elsif starts_with(shop, 'shop:') then
    select e.data || coalesce(h.data, '{}'::jsonb) into seller
    from public.library_entries e
    left join public.library_entry_secrets h on h.id = e.id
    where e.pack_id = tw.pack_id and e.kind = 'shop' and e.pack_entry_id = substr(shop, 6) and not e.removed
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = town_shop.campaign and cp.pack_id = tw.pack_id)
      -- At the town, or at a place in it.
      and exists (
        select 1 from private.place_chain(e.pack_id, private.stock_trim((e.data || coalesce(h.data, '{}'::jsonb)) ->> 'locationId')) c
        join private.location_now(tw.pack_id, tw.pack_entry_id) here on here.id = (c.entry).id
      );
    if seller is null then
      return null;
    end if;
    select jsonb_agg(t.value order by t.at) into trades
    from jsonb_array_elements(case when jsonb_typeof(seller -> 'trades') = 'array' then seller -> 'trades' else '[]'::jsonb end) with ordinality t(value, at)
    where jsonb_typeof(t.value) = 'object' and private.book_words(t.value -> 'name') is not null;
    trades := coalesce(trades, jsonb_build_array(jsonb_build_object('id', 'goods', 'name', 'Goods', 'goods', seller -> 'stock')));
    usual_share := coalesce(private.whole_number(seller -> 'buys' -> 'share'), private.setting_sale_share(campaign, null, null));
    -- The items it names; a common shop asks for them all.
    select coalesce(array_agg(distinct i.id), '{}') into wanted
    from (
      select private.bare_item_id(l.value ->> f.field) as id
      from jsonb_array_elements(trades) t(value)
      cross join lateral jsonb_array_elements(case when jsonb_typeof(t.value -> 'goods') = 'array' then t.value -> 'goods' else '[]'::jsonb end) l(value)
      cross join (values ('itemRef'), ('itemId')) f(field)
      where jsonb_typeof(l.value) = 'object' and jsonb_typeof(l.value -> f.field) = 'string'
      union all
      select m.item from public.town_shop_marks m
      where m.campaign_id = town_shop.campaign and m.town_id = tw.id and m.shop = town_shop.shop and m.what = 'added' and not m.undone
    ) i;
  else
    return null;
  end if;
  if only_item is not null then
    wanted := array[only_item];
  end if;

  with marks as materialized (
    select m.* from public.town_shop_marks m
    where m.campaign_id = town_shop.campaign and m.town_id = tw.id and m.shop = town_shop.shop and not m.undone and m.value is not null
  ), trade as materialized (
    -- Two trades with one id: the first (as two makes, or two lines of one thing).
    select distinct on (n.id) n.id, t.value, t.at
    from jsonb_array_elements(trades) with ordinality t(value, at)
    cross join lateral (select coalesce(private.book_words(t.value -> 'id'), lower(private.book_words(t.value -> 'name'))) as id) n
    order by n.id, t.at
  ), make as materialized (
    select distinct on (t.id, n.id) t.id as trade, n.id, k.value, k.at
    from trade t
    cross join lateral jsonb_array_elements(case when jsonb_typeof(t.value -> 'makes') = 'array' then t.value -> 'makes' else '[]'::jsonb end) with ordinality k(value, at)
    cross join lateral (select coalesce(private.book_words(k.value -> 'id'), lower(private.book_words(k.value -> 'name'))) as id) n
    where jsonb_typeof(k.value) = 'object' and private.book_words(k.value -> 'name') is not null
    order by t.id, n.id, k.at
  ), item as materialized (
    select i.* from private.town_items(town_shop.campaign, wanted) i
  ), good as (
    select t.id as trade, n.id as item, l.value as line, l.at
    from trade t
    cross join lateral jsonb_array_elements(case when jsonb_typeof(t.value -> 'goods') = 'array' then t.value -> 'goods' else '[]'::jsonb end) with ordinality l(value, at)
    cross join lateral (
      select coalesce(
        nullif(case when jsonb_typeof(l.value -> 'itemRef') = 'string' then private.bare_item_id(l.value ->> 'itemRef') end, ''),
        nullif(case when jsonb_typeof(l.value -> 'itemId') = 'string' then private.stock_trim(l.value ->> 'itemId') end, '')
      ) as id
    ) n
    where jsonb_typeof(l.value) = 'object'
    union all
    select 'goods', i.item, '{}'::jsonb, row_number() over (order by lower(i.name), i.item)
    from item i where common is not null and i.for_sale and not i.at_inn
  ), line as (
    -- With makes, each thing is sold in one of them.
    select g.trade, coalesce(k.id, '') as make, k.value as made_as, g.item, g.line, g.at, null::jsonb as added
    from good g
    left join make k on k.trade = g.trade
    where k.id is null or private.bare_item_ids(k.value -> 'items') is null or g.item = any (private.bare_item_ids(k.value -> 'items'))
    union all
    select m.trade, m.make, k.value, m.item, '{}'::jsonb, 1000000 + row_number() over (order by m.created_at, m.id), m.value
    from marks m
    join trade t on t.id = m.trade
    left join make k on k.trade = m.trade and k.id = m.make
    where m.what = 'added' and (k.id is not null or m.make = '')
  ), row_of as (
    select distinct on (l.trade, l.make, l.item) l.*, i.name, i.category, i.price, i.availability, i.face, i.entry,
      case when l.added is not null and l.added <> 'true'::jsonb then l.added end as made
    from line l
    left join item i on i.item = l.item
    where (i.item is not null or l.added <> 'true'::jsonb) and (only_item is null or l.item = only_item)
    order by l.trade, l.make, l.item, l.at
  ), told as (
    select r.*,
      case when r.made is not null
        then private.town_price(coalesce(r.made -> 'details' -> 'madeValue', r.made -> 'madeValue'), null, 100, worths)
        else private.town_price(case when r.line ? 'price' then r.line -> 'price' else r.price end, r.made_as,
          coalesce(private.whole_number(rule -> 'factors' -> r.category), all_factor), worths) end as price_usual,
      stock.sold, stock.usual,
      coalesce(r.line -> 'availability', r.availability) as available
    from row_of r
    cross join lateral (
      select
        case
          when jsonb_typeof(r.made_as -> 'inStock') = 'boolean' then (r.made_as ->> 'inStock')::boolean
          when jsonb_typeof(r.made_as -> 'inStock') = 'array' then r.item = any (private.bare_item_ids(r.made_as -> 'inStock'))
          when jsonb_typeof(r.line -> 'inStock') = 'boolean' then (r.line ->> 'inStock')::boolean
        end as said,
        private.stock_default(coalesce(r.line -> 'availability', r.availability), town_size) as by_size,
        exists (select 1 from jsonb_array_elements(case when jsonb_typeof(rule -> 'notSold') = 'array' then rule -> 'notSold' else '[]'::jsonb end) k(value) where private.book_words(k.value) = r.category)
          or coalesce(not r.item = any (private.bare_item_ids(rule -> 'onlySold' -> r.category)), false) as refused
    ) pack
    cross join lateral (
      select
        r.added is not null or (not pack.refused and (pack.said is not null or pack.by_size <> 'out')) as sold,
        r.added is not null or (not pack.refused and coalesce(pack.said, pack.by_size = 'in')) as usual
    ) stock
  )
  select jsonb_agg(jsonb_build_object(
    'id', t.id, 'name', private.book_words(t.value -> 'name'), 'icon', coalesce(private.book_words(t.value -> 'icon'), ''),
    'special_work', coalesce(private.book_words(t.value -> 'specialWork'), ''),
    'makes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', k.id, 'name', private.book_words(k.value -> 'name'), 'note', coalesce(private.book_words(k.value -> 'note'), ''),
        'condition_id', coalesce(private.book_words(k.value -> 'conditionId'), ''),
        'shown', coalesce((select m.value = 'true'::jsonb from marks m where m.what = 'shown' and m.trade = t.id and m.make = k.id), false)
      ) order by k.at)
      from make k where k.trade = t.id
    ), '[]'::jsonb),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'item', o.item, 'name', coalesce(private.book_words(o.made -> 'name'), o.name), 'make', o.make, 'note', coalesce(private.book_words(o.line -> 'note'), ''),
        'price', coalesce(own.price, o.price_usual), 'price_usual', o.price_usual, 'price_set', own.price is not null,
        'in_stock', coalesce(own.stock, o.usual), 'stock_usual', o.usual, 'stock_set', own.stock is not null,
        'sold', o.sold, 'availability', o.available, 'added', o.added is not null, 'made', o.made,
        'face', case when o.made is null then o.face
          when o.made -> 'identified' = 'false'::jsonb or private.is_masked(o.made || case when jsonb_typeof(o.made -> 'details') = 'object' then o.made -> 'details' else '{}'::jsonb end, private.unidentified_categories(town_shop.campaign))
            then private.face_name(town_shop.campaign, coalesce(private.book_words(o.made -> 'details' -> 'appearsAs'), private.book_words(o.made -> 'appearsAs')), private.face_category(private.book_words(o.made -> 'category'))) end,
        'ref', case when o.made is null and o.face is not null then 'entry:' || o.entry else o.item end
      ) order by k.at nulls first, o.at)
      from told o
      left join make k on k.trade = o.trade and k.id = o.make
      cross join lateral (
        select (select m.value from marks m where m.what = 'price' and m.trade = o.trade and m.make = o.make and m.item = o.item) as price,
          (select (m.value #>> '{}')::boolean from marks m where m.what = 'stock' and m.trade = o.trade and m.make = o.make and m.item = o.item) as stock
      ) own
      where o.trade = t.id
    ), '[]'::jsonb)
  ) order by t.at) into built from trade t;

  select max(m.value::text) filter (where m.what = 'buys'), max(m.value::text) filter (where m.what = 'share') into gm_buys, gm_share
  from public.town_shop_marks m
  where m.campaign_id = town_shop.campaign and m.town_id = tw.id and m.shop = town_shop.shop and not m.undone and m.what in ('buys', 'share');
  return jsonb_build_object(
    'shop', shop, 'name', private.book_words(coalesce(common, seller) -> 'name'), 'rule', coalesce(private.book_words(rule -> 'text'), ''),
    'buys', coalesce(gm_buys, to_jsonb(seller -> 'buys' is distinct from 'false'::jsonb)),
    'share', coalesce(gm_share, to_jsonb(usual_share)), 'share_usual', usual_share,
    'trades', built
  );
end;
$$;
revoke execute on function private.town_shop(uuid, uuid, text, text) from public, anon, authenticated;

-- 4. The GM's read and writes ---------------------------------------------------------------------------------------------

-- A shop as its GM reads it; null when the town has no such shop, and null for anyone who is not the GM: the two read alike.
create function public.town_shop_for_gm(campaign uuid, town uuid, shop text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  return private.town_shop(campaign, town, shop, null);
end;
$$;
revoke execute on function public.town_shop_for_gm(uuid, uuid, text) from public, anon;
grant execute on function public.town_shop_for_gm(uuid, uuid, text) to authenticated, service_role;

-- shop.setStock, shop.setPrice, shop.showMake, shop.setBuying: the GM sets one thing in a shop; `value` null clears it.
-- Answers its row, or null when there was nothing to clear. The same request again changes nothing.
create function public.set_in_town_shop(campaign uuid, town uuid, shop text, what text, value jsonb, trade text default '', make text default '', item text default '')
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
    select * into kept from public.town_shop_marks m where m.id = made;
    return kept;
  end if;
  if what is null or what not in ('stock', 'price', 'shown', 'buys', 'share') then
    raise exception 'That can''t be set in a shop.';
  end if;
  here := private.town_shop(campaign, town, shop, coalesce(item, ''));
  if here is null then
    raise exception 'That shop isn''t in this town.';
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
revoke execute on function public.set_in_town_shop(uuid, uuid, text, text, jsonb, text, text, text) from public, anon;
grant execute on function public.set_in_town_shop(uuid, uuid, text, text, jsonb, text, text, text) to authenticated, service_role;

-- shop.addItem: an item the shop sells from now on, in stock: one of the campaign's (`item`), or one the GM wrote (`made`,
-- as the Pack tab's form makes it), which gets an id of its own.
create function public.add_to_town_shop(campaign uuid, town uuid, shop text, trade text, make text default '', item text default null, made jsonb default null)
returns public.town_shop_marks
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  before uuid;
  kept public.town_shop_marks;
  here jsonb;
  the_trade jsonb;
  wants jsonb := coalesce(nullif(made, 'null'::jsonb), 'true'::jsonb);
  id_of text := case when nullif(made, 'null'::jsonb) is null then item else 'made:' || gen_random_uuid()::text end;
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  before := private.made_by_request('town_shop_marks');
  if before is not null then
    select * into kept from public.town_shop_marks m where m.id = before and m.campaign_id = campaign;
    return kept;
  end if;
  if wants <> 'true'::jsonb and (jsonb_typeof(wants) <> 'object' or jsonb_typeof(wants -> 'name') is distinct from 'string'
    or length(private.stock_trim(wants ->> 'name')) not between 1 and 200) then
    raise exception 'The item needs a name.';
  end if;
  if length(wants::text) > 20000 then
    raise exception 'That item is too long.';
  end if;
  here := private.town_shop(campaign, town, shop, coalesce(id_of, ''));
  if here is null then
    raise exception 'That shop isn''t in this town.';
  end if;
  select t.value into the_trade from jsonb_array_elements(here -> 'trades') t where t.value ->> 'id' = trade;
  -- In a trade with makes, a thing is sold in one of them.
  if the_trade is null or (case when jsonb_array_length(the_trade -> 'makes') = 0 then make <> ''
    else not exists (select 1 from jsonb_array_elements(the_trade -> 'makes') k where k.value ->> 'id' = make) end) then
    raise exception 'That make isn''t sold here.';
  end if;
  if wants = 'true'::jsonb and not exists (select 1 from private.town_items(campaign, array[id_of])) then
    raise exception 'That item isn''t in this campaign.';
  end if;
  if exists (select 1 from jsonb_array_elements(the_trade -> 'rows') r where r.value ->> 'make' = make) then
    raise exception 'This shop has that item already.';
  end if;
  insert into public.town_shop_marks (campaign_id, town_id, shop, trade, make, item, what, value)
  values (campaign, town, shop, trade, make, id_of, 'added', wants)
  on conflict do nothing
  returning * into kept;
  if kept.id is null then
    raise exception 'This shop has that item already.';
  end if;
  return kept;
end;
$$;
revoke execute on function public.add_to_town_shop(uuid, uuid, text, text, text, text, jsonb) from public, anon;
grant execute on function public.add_to_town_shop(uuid, uuid, text, text, text, text, jsonb) to authenticated, service_role;

-- 5. The players' read ----------------------------------------------------------------------------------------------------

-- A shop as a player of this group reads it; `as_player`: the GM reads as one (C15f). `entry_key` is its row in the town's
-- names: `place:<id>` for a merchant's place, `service:<id>` for a common shop. Whether it is open is the answer of
-- private.town_names alone. Null, and nothing says which: it is shut, it is no shop, or the group is not in its town.
--   { name, rule, buys, trades: [{ id, name, icon, special_work, makes: [{ id, name, note, condition_id }],
--     rows: [{ ref, name, make, note, price, in_stock }] }] }
--   * A closed make takes its rows with it, and a trade with no row left is not there.
--   * A thing whose name players may not read has its face and no note. A common shop's list stands by the names as they
--     are read, so that neither such a thing nor one the GM added has a place that tells of it.
--   * Two merchants at one place: the first, by the pack's id.
create function public.town_shop_for_players(campaign uuid, group_no integer, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  tw public.places;
  called text;
  seller text;
  common boolean := starts_with(entry_key, 'service:');
  whole jsonb;
begin
  if (select auth.uid()) is null or not coalesce(private.group_read_as(campaign, group_no, as_player), false) then
    return null;
  end if;
  select * into tw from private.town_of_group(campaign, group_no);
  if tw.id is null then
    return null;
  end if;
  select n.name into called from private.town_names(tw) n where n.entry_key = town_shop_for_players.entry_key and n.listed and n.shop limit 1;
  if called is null then
    return null;
  end if;
  if common then
    seller := entry_key;
  else
    select 'shop:' || e.pack_entry_id into seller
    from public.library_entries e
    left join public.library_entry_secrets h on h.id = e.id
    cross join lateral private.location_now(e.pack_id, private.stock_trim((e.data || coalesce(h.data, '{}'::jsonb)) ->> 'locationId')) stands
    where e.pack_id = tw.pack_id and e.kind = 'shop' and not e.removed and 'place:' || stands.pack_entry_id = town_shop_for_players.entry_key
    order by e.pack_entry_id limit 1;
  end if;
  whole := private.town_shop(campaign, tw.id, seller, null);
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
        'price', o.value -> 'price', 'in_stock', o.value -> 'in_stock'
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
revoke execute on function public.town_shop_for_players(uuid, integer, text, uuid) from public, anon;
grant execute on function public.town_shop_for_players(uuid, integer, text, uuid) to authenticated, service_role;
