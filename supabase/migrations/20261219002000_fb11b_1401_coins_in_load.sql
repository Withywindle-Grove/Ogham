-- Ticket #1401 (FB-11b, F-086; Francis, 18 Dec 2026: carried coins count toward the load, "one coin = one coin weight").
-- The app counts them since FB-11 (#1399; src/modules/inventory/encumbrance.ts, carriedLoad). This makes the load word the
-- database keeps (carrier_loads.tier: travel's speed, and the log's "<name> is now <level>") count them by the same rule:
--   coin mode: each coin in the carrier's own purse weighs one, every kind alike (the pack's coinsPerUnit is not read);
--   armour mode: the coins are in the treasure load, whatever the GM's Carrying treasure switch says; they don't turn the
--     treasure move on by themselves;
--   slot mode and no tracking: no coin. The Party stash's coin is nobody's load.
--   1. private.load_tier_words: its newest body (20261104220500) plus the coins. Same signature, security and grants.
--   2. A trigger on public.purses, so the word is worked out again when a character's coin changes, once at the end of
--      the change, as for items (settle_load_tier).
--   3. The kept words of the characters who hold coin now, worked out again quietly (no log line). It changes
--      carrier_loads.tier only (a word the database works out itself), or adds that row for a character with coin who
--      never carried an item. Retired campaigns are left as they are.
-- Drops, renames and deletes nothing.
-- builds on: private.load_tier_words from 20261104220500_m5b_area_3_treasure_on_fill.sql

-- 1. The load word, coins counted -------------------------------------------------------------------------------------

create or replace function private.load_tier_words(campaign uuid, actor uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  raw jsonb := private.campaign_encumbrance(campaign);
  enc_mode text;
  separate text[];
  adds boolean := raw ->> 'containers' = 'add';
  total numeric;
  added numeric := 0;
  bonus numeric := 0;
  hard_max numeric;
  last_max numeric;
  tier_label text;
  is_over boolean;
  over_words text;
  coin jsonb := raw -> 'coin';
  slot jsonb := raw -> 'slot';
  armour jsonb := raw -> 'armour';
  misc boolean;
  worn text;
  carries boolean;
  movement text;
  coins numeric := 0;
begin
  select case when c.settings -> 'encumbrance' ->> 'mode' in ('none', 'armour', 'coin', 'slot')
    then c.settings -> 'encumbrance' ->> 'mode' else 'none' end
  into enc_mode from public.campaigns c where c.id = campaign;
  if enc_mode is null or enc_mode = 'none' then
    return '';
  end if;
  select coalesce(array_agg(s.value #>> '{}'), '{}') into separate
  from jsonb_array_elements(case when jsonb_typeof(raw -> 'separateCategories') = 'array' then raw -> 'separateCategories' else '[]'::jsonb end) s
  where jsonb_typeof(s.value) = 'string';
  -- Worn or held items that raise the limit (eq-6), each once.
  select coalesce(sum(l.carry_bonus), 0) into bonus from private.load_lines_by_fill(actor, separate, enc_mode) l where l.equipped and l.carry_bonus is not null;
  -- The carrier's own coins, every kind alike, one weight a coin (FB-11). No actor (an empty pack) has none.
  if actor is not null and enc_mode in ('coin', 'armour') then
    select coalesce(sum((c.value #>> '{}')::bigint), 0) into coins
    from public.purses p cross join lateral jsonb_each(p.coins) c where p.actor_id = actor;
  end if;

  if enc_mode = 'slot' and jsonb_typeof(slot) = 'object' then
    select coalesce(sum(coalesce(l.scaled, coalesce(l.slots, 0) * ceil(l.qty / greatest(1, l.stack)))), 0) into total
    from private.load_lines_by_fill(actor, separate, 'slot') l where l.counted;
    if adds then
      select coalesce(sum(coalesce(l.cap_slots, 0) * l.qty), 0) into added from private.load_lines_by_fill(actor, separate, 'slot') l
      where l.counted and l.is_container and l.fixed is null and l.scaled is null;
    end if;
    added := added + bonus;
    select max(t.max_value) into last_max from private.load_tiers(slot -> 'tiers', 'maxSlots') t;
    hard_max := last_max + added;
    over_words := case when jsonb_typeof(slot -> 'overMax') = 'string' then slot ->> 'overMax' else '' end;
    select t.label into tier_label from private.load_tiers(slot -> 'tiers', 'maxSlots') t
    where total <= t.max_value + added order by t.max_value, t.at limit 1;
    is_over := hard_max is not null and total > hard_max;
  elsif enc_mode = 'coin' and jsonb_typeof(coin) = 'object' then
    select exists (
      select 1 from private.load_lines_by_fill(actor, separate, 'coin') l
      where l.counted and l.weight is null and l.fixed is null and l.scaled is null
        and l.category in (select jsonb_array_elements_text(
          case when jsonb_typeof(coin -> 'miscGearCategories') = 'array' then coin -> 'miscGearCategories' else '[]'::jsonb end))
    ) into misc;
    select coalesce(sum(case when l.scaled is not null then l.scaled
      when l.fixed is not null then l.fixed * l.qty
      else round(coalesce(l.weight, 0) * l.qty / greatest(1, l.per_units)) end), 0)
    into total from private.load_lines_by_fill(actor, separate, 'coin') l where l.counted;
    if misc then
      total := total + coalesce(private.whole_or_null(coin -> 'miscGearCoin'), 0);
    end if;
    total := total + coins;
    if adds then
      select coalesce(sum(coalesce(l.cap_coin, 0) * l.qty), 0) into added from private.load_lines_by_fill(actor, separate, 'coin') l
      where l.counted and l.is_container and l.fixed is null and l.scaled is null;
    end if;
    added := added + bonus;
    hard_max := private.whole_or_null(coin -> 'maxLoadCoin') + added;
    over_words := case when jsonb_typeof(coin -> 'overMax') = 'string' then coin ->> 'overMax' else '' end;
    select t.label into tier_label from private.load_tiers(coin -> 'tiers', 'max') t
    where total <= t.max_value + added order by t.max_value, t.at limit 1;
    is_over := case when hard_max is not null then total > hard_max
      else tier_label is null and exists (select 1 from private.load_tiers(coin -> 'tiers', 'max')) end;
  elsif enc_mode = 'armour' and jsonb_typeof(armour) = 'object' then
    select coalesce(sum(coalesce(l.weight, private.whole_or_null(raw -> 'treasureWeights' -> l.category), 0) * l.qty), 0),
      count(*) > 0
    into total, carries
    from private.load_lines_by_fill(actor, separate, 'coin') l
    where l.counted and (l.treasure or (jsonb_typeof(raw -> 'treasureWeights') = 'object' and (raw -> 'treasureWeights') ? l.category));
    -- Carried coins are treasure by weight (FB-11), whatever the switch; alone they don't turn the treasure move on.
    total := total + coins;
    -- The GM's switch (eq-3, 20261104220000): their word when set; null follows the pack.
    if actor is not null then
      select coalesce(a.carrying_treasure, carries) into carries from public.actors a where a.id = actor;
    end if;
    -- The heaviest armour worn, through the pack's map ("none" when nothing maps).
    select coalesce((
      select r.row_name from (
        select case when jsonb_typeof(armour -> 'armourTypes' -> l.armour_type) = 'string' then armour -> 'armourTypes' ->> l.armour_type else '' end as row_name
        from private.load_lines_by_fill(actor, separate, 'coin') l where l.equipped and l.armour_type is not null
      ) r
      where r.row_name in ('light', 'heavy')
      order by array_position(array['none', 'light', 'heavy'], r.row_name) desc limit 1
    ), 'none') into worn;
    select case when carries then
        case when jsonb_typeof(m.value -> 'withTreasure') = 'string' then m.value ->> 'withTreasure' else '' end
      else case when jsonb_typeof(m.value -> 'withoutTreasure') = 'string' then m.value ->> 'withoutTreasure' else '' end end
    into movement
    from jsonb_array_elements(case when jsonb_typeof(armour -> 'movement') = 'array' then armour -> 'movement' else '[]'::jsonb end)
      with ordinality as m(value, at)
    where jsonb_typeof(m.value) = 'object'
      and (case when jsonb_typeof(m.value -> 'armour') = 'string' then m.value ->> 'armour' else '' end) = worn
    order by m.at limit 1;
    hard_max := private.whole_or_null(armour -> 'maxLoadCoin') + bonus;
    is_over := hard_max is not null and total > hard_max;
    if is_over then
      return 'Over the limit';
    end if;
    return case when coalesce(movement, '') <> '' then 'Move ' || movement else '' end;
  else
    return '';
  end if;

  if is_over then
    return coalesce(nullif(over_words, ''), 'Over the limit');
  end if;
  return coalesce(tier_label, '');
end;
$$;
revoke execute on function private.load_tier_words(uuid, uuid) from public, anon, authenticated;

-- 2. Worked out again when a purse changes ----------------------------------------------------------------------------

create function private.settle_load_tier_on_coin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A fault here must never stop coin moving: the change stands, without its tier line (as settle_load_tier).
  begin
    perform private.record_load_tier(new.actor_id);
  exception when others then
    raise warning 'The tier line was skipped: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function private.settle_load_tier_on_coin() from public, anon, authenticated;

-- A purse is made empty and goes with its character, so only a change of its coin matters. The stash's is nobody's.
create constraint trigger settle_load_tier_on_coin after update on public.purses
  deferrable initially deferred
  for each row when (new.actor_id is not null and new.coins is distinct from old.coins)
  execute function private.settle_load_tier_on_coin();

-- 3. The characters who hold coin now, quietly ------------------------------------------------------------------------

do $$
declare
  a record;
  word text;
begin
  for a in
    select p.actor_id, p.campaign_id, c.settings -> 'encumbrance' ->> 'mode' as enc_mode
    from public.purses p join public.campaigns c on c.id = p.campaign_id
    where p.actor_id is not null and p.coins <> '{}'::jsonb
      and c.settings -> 'encumbrance' ->> 'mode' in ('coin', 'armour')
    order by p.actor_id
  loop
    begin
      word := left(private.load_tier_words(a.campaign_id, a.actor_id), 60);
      -- An empty word clears the kept one only when the load is in a level with no name (#791); else the last word stays.
      if word <> '' or (a.enc_mode = 'coin' and exists (
        select 1 from private.load_tiers(private.campaign_encumbrance(a.campaign_id) -> 'coin' -> 'tiers', 'max') t where t.label = ''
      )) then
        insert into public.carrier_loads as l (actor_id, campaign_id, tier) values (a.actor_id, a.campaign_id, word)
        on conflict (actor_id) do update set tier = excluded.tier where l.tier is distinct from excluded.tier;
      end if;
    exception when others then
      raise notice 'No tier for %: %', a.actor_id, sqlerrm;
    end;
  end loop;
end;
$$;
