-- The price words that the database writes in a request get the comma between thousands ("1,200 herons"), as the app
-- writes them since #571 (priceText, src/modules/inventory/coinWords.ts). Goes live with #571 or after it.
--
-- As in the app, a whole number from 0 gets the comma. Any other amount (prices are whole numbers, hard rule 8, but an
-- old pack may hold one) is printed as written, never rounded.
--
-- Same signature and settings, still immutable. A request already stored keeps its words. Drops, renames and deletes no
-- data.
-- builds on: private.price_words from 20261126100000_dec16_tc12_ask_only_offered_shop.sql
create or replace function private.price_words(value jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(
    case when n.amount ~ '^\d+$' then regexp_replace(n.amount, '(\d)(?=(\d{3})+$)', '\1,', 'g') else n.amount end || ' ' || v.coin,
    ' ' order by v.n), '')
  from jsonb_each(case when jsonb_typeof(value) = 'object' then value else '{}'::jsonb end) with ordinality as v(coin, amount, n)
  cross join lateral (select trim_scale((v.amount #>> '{}')::numeric)::text as amount where jsonb_typeof(v.amount) = 'number') n;
$$;
