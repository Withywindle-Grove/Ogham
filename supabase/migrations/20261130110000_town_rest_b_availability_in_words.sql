-- The town, the rest: piece B (ticket #267; docs/specs/town-rest.md, "Piece B"; tac-6, tac-12). Data and logic only.
-- An item's `availability` written as plain words (a JSON string that is not empty once trimmed, "towns only") reads
-- "undecided": the GM decides, the app never says "In stock" for it. Before, a string was read as no availability at
-- all, so "in". Unchanged: no availability at all (and a string of white space only) reads "in" (w12-2); the written
-- forms (`where`, `chance`, `rarity`, `note`) read as they did. The device's rule (stockDefault,
-- src/modules/requests/shopStock.ts) changes in the same commit; supabase/tests/dec-3-w12-shop-stock.test.ts keeps the
-- two in step.
-- What follows, with nothing more to change: the at-once answer (private.stock_answer_for) leaves such a thing for the
-- GM at a setting's shop; the players' reader (public.shop_stock_in) no longer counts it in.
-- Replaces one function, same arguments and return type (grants kept by `create or replace`). Nothing is dropped,
-- renamed or deleted; no row is written.

-- builds on: private.stock_default from 20261115110000_dec_3_w12_shop_stock.sql
create or replace function private.stock_default(availability jsonb, town_size text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  a jsonb := case when jsonb_typeof(availability) = 'object' then availability end;
  sizes text[];
  chance text;
  rarity text;
  note text;
  size text := lower(private.stock_trim(coalesce(town_size, '')));
begin
  -- Plain words (tac-6): the GM decides.
  if jsonb_typeof(availability) = 'string' and private.stock_trim(availability #>> '{}') <> '' then
    return 'undecided';
  end if;
  if a is null then
    return 'in';
  end if;
  sizes := array(
    select lower(private.stock_trim(w #>> '{}'))
    from jsonb_array_elements(case when jsonb_typeof(a -> 'where') = 'array' then a -> 'where' else '[]'::jsonb end) w
    where jsonb_typeof(w) = 'string' and private.stock_trim(w #>> '{}') <> ''
  );
  chance := case when jsonb_typeof(a -> 'chance') = 'string' then private.stock_trim(a ->> 'chance') else '' end;
  rarity := case when jsonb_typeof(a -> 'rarity') = 'string' then private.stock_trim(a ->> 'rarity') else '' end;
  note := case when jsonb_typeof(a -> 'note') = 'string' then private.stock_trim(a ->> 'note') else '' end;
  if cardinality(sizes) = 0 and chance = '' and rarity = '' and note = '' then
    return 'in';
  end if;
  if cardinality(sizes) > 0 then
    if size = '' then
      return 'undecided';
    end if;
    if not (size = any (sizes)) then
      return 'out';
    end if;
    if chance = '' then
      return 'in';
    end if;
  end if;
  if chance <> '' then
    return case when lower(chance) = 'always' then 'in' else 'undecided' end;
  end if;
  return 'undecided';
end;
$$;
