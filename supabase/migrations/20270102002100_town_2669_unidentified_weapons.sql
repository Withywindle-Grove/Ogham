-- An unidentified magic thing in a town's shop (#2669, hard rule 5): a thing with attack numbers of its own, whose category
-- is no weapon category without the word "magic", read there by that category's word ("Misc"), and so told itself from a
-- plain weapon. It now reads as `weapon`, as it does in a pack since 20270102001380.
--
-- What it changes: the name that players and the GM read of such a thing among a shop's rows (private.town_items for a
-- pack's, private.town_shop for one that the GM made), and the name and category of the line it becomes (private.made_line).
-- Nothing else in them. A name in words ("appears as") stays first. No table, stored row, read rule or grant changes.
--
-- builds on: private.town_items from 20270102001720_town_2257_prices_and_stock.sql
-- builds on: private.town_shop from 20270102001720_town_2257_prices_and_stock.sql
-- builds on: private.made_line from 20270102001930_town_2262_made.sql
-- builds on: private.face_category from 20270102001380_batch1_2669_1636_unidentified_items.sql

create or replace function private.town_items(campaign uuid, only_items text[])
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
      then private.face_name(town_items.campaign, private.book_words(t.whole -> 'appearsAs'), private.face_category(private.book_words(t.whole -> 'category'), private.item_face_data(t.whole))) end,
    t.id
  from turned t
  cross join lateral (select private.is_masked(t.whole, (select private.unidentified_categories(town_items.campaign))) as masked) m
  cross join lateral (select private.visible_part(t.seen) as part) v;
$$;

create or replace function private.town_shop(campaign uuid, town uuid, shop text, only_item text) returns jsonb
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
            then private.face_name(town_shop.campaign, coalesce(private.book_words(o.made -> 'details' -> 'appearsAs'), private.book_words(o.made -> 'appearsAs')), private.face_category(private.book_words(o.made -> 'category'), private.item_face_data(o.made || case when jsonb_typeof(o.made -> 'details') = 'object' then o.made -> 'details' else '{}'::jsonb end))) end,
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

create or replace function private.made_line(campaign uuid, made jsonb) returns jsonb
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
    category := case when private.is_magic(whole, category) then private.face_category(category, private.item_face_data(whole)) else category end;
    called := private.face_name(campaign, looks, category);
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
