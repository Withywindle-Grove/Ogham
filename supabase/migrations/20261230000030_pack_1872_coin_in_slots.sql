-- Ticket #1872 (spec docs/specs/pack-tab.md, PKT11 and KM4; pkb-40, Francis, 22 Dec 2026): in a setting that counts slots,
-- coin takes slots, and a score can move the limit. The app counts both (src/modules/inventory/encumbrance.ts, carriedLoad).
-- This makes the load word the database keeps (carrier_loads.tier) say the same:
--   slot mode: `coinsPerSlot` coins take one slot, all kinds together, a part of that number a whole slot; without the
--     field coin takes none. A setting with two bands has no level's word here, as before: travel reads the bands in the app.
--   every mode: the row of `scoreLimit.table` with the highest `min` that the character's score reaches moves every level
--     and the most by its `add` (below 0 too), as a carry bonus does.
--   coin mode and armour mode count coin as before.
--   1. private.stored_score: a character's score, as the app reads it (src/modules/characters/scores.ts, storedScore).
--   2. private.score_limit_add: what that score does to the limit (encumbrance.ts, readScoreLimit and limitFromScore).
--   3. private.load_tier_words: its newest body (20261219143000) with those two changes. Same signature, security, search
--      path and grants.
--   4. A trigger on public.actors: a change of the score the rule names works the word out again as the change commits,
--      with its "is now" line, as a change of a purse does (settle_load_tier_on_coin, which covers slot mode already).
--   5. The kept words that these rules change, worked out again quietly (no log line). It changes carrier_loads.tier only
--      (a word the database works out itself), or adds that row for a character with coin who never carried an item.
--      Retired campaigns are left as they are.
-- Drops, renames and deletes nothing.
-- builds on: private.load_tier_words from 20261219143000_fb13_1411_coins_alone_treasure.sql
-- Calls private.record_load_tier (it takes the campaign's tick before any load, #2183) and private.campaign_encumbrance.
-- Test: supabase/tests/pack-1872-coin-in-slots.test.ts, and src/testing/scenarios/coinInSlots.scenario.ts.

-- 1. A character's score -----------------------------------------------------------------------------------------------

create function private.stored_score(ability text, fields jsonb, creation jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce(
    -- The first field that holds the ability with a number: its own key, or the key a sheet layout makes from it.
    (select f.value::text::numeric
      from jsonb_each(case when jsonb_typeof(fields) = 'object' then fields else '{}'::jsonb end) with ordinality as f(key, value, at)
      where jsonb_typeof(f.value) = 'number'
        and f.key in (ability, left(regexp_replace(regexp_replace(normalize(lower(ability), nfkd), '[^a-z0-9]+', '_', 'g'), '^_+|_+$', '', 'g'), 36))
      order by f.at limit 1),
    case when jsonb_typeof(creation -> 'scores' -> ability) = 'number' then (creation -> 'scores' ->> ability)::numeric end);
$$;
revoke execute on function private.stored_score(text, jsonb, jsonb) from public, anon, authenticated;

-- 2. What the score does to the limit ----------------------------------------------------------------------------------

create function private.score_limit_add(raw jsonb, actor uuid) returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  rule jsonb := raw -> 'scoreLimit';
  ability text;
  score numeric;
  add_value numeric;
begin
  if actor is null or jsonb_typeof(rule) is distinct from 'object' or jsonb_typeof(rule -> 'table') is distinct from 'array'
    or jsonb_typeof(rule -> 'ability') is distinct from 'string' then
    return 0;
  end if;
  ability := private.stock_trim(rule ->> 'ability');
  if ability = '' then
    return 0;
  end if;
  select private.stored_score(ability, a.fields, a.creation) into score from public.actors a where a.id = actor;
  if score is null then
    return 0;
  end if;
  -- A row with a part that is not whole is left out; of two rows with one `min`, the first the pack lists counts.
  select r.add_part into add_value
  from (
    select t.at,
      case when jsonb_typeof(t.line -> 'min') = 'number' then (t.line ->> 'min')::numeric end as min_part,
      case when jsonb_typeof(t.line -> 'add') = 'number' then (t.line ->> 'add')::numeric end as add_part
    from jsonb_array_elements(rule -> 'table') with ordinality as t(line, at)
    where jsonb_typeof(t.line) = 'object'
  ) r
  where r.min_part = trunc(r.min_part) and r.add_part = trunc(r.add_part) and r.min_part <= score
  order by r.min_part desc, r.at limit 1;
  return coalesce(add_value, 0);
end;
$$;
revoke execute on function private.score_limit_add(jsonb, uuid) from public, anon, authenticated;

-- 3. The load word, coin in slots and the score counted ----------------------------------------------------------------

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
  per_slot numeric;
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
  -- The score that moves the limit (`scoreLimit`, #1872), in every mode as a carry bonus does. No actor has no score.
  bonus := bonus + private.score_limit_add(raw, actor);
  -- The carrier's own coins, every kind alike, one weight a coin (FB-11); in slot mode, `coinsPerSlot` of them a slot
  -- (#1872). No actor (an empty pack) has none.
  if actor is not null then
    select coalesce(sum((c.value #>> '{}')::bigint), 0) into coins
    from public.purses p cross join lateral jsonb_each(p.coins) c where p.actor_id = actor;
  end if;

  if enc_mode = 'slot' and jsonb_typeof(slot) = 'object' then
    select coalesce(sum(coalesce(l.scaled, coalesce(l.slots, 0) * ceil(l.qty / greatest(1, l.stack)))), 0) into total
    from private.load_lines_by_fill(actor, separate, 'slot') l where l.counted;
    -- All coins together, a part of a slot a whole one; without the field coin takes none.
    per_slot := private.whole_or_null(slot -> 'coinsPerSlot');
    if per_slot > 0 then
      total := total + div(coins + per_slot - 1, per_slot);
    end if;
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
    total := total + coins;
    -- Carried coins are treasure (FB-11) and, alone, turn the treasure move on (FB-13); the GM's switch still wins when set.
    carries := carries or coins > 0;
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

-- 4. Worked out again when the score changes ---------------------------------------------------------------------------

create function private.settle_load_tier_on_score() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ability text;
begin
  -- A fault here must never stop the change itself: it stands, without its tier line (as settle_load_tier_on_coin).
  begin
    -- A character with no word kept carries nothing to weigh.
    if not exists (select 1 from public.carrier_loads c where c.actor_id = new.id) then
      return null;
    end if;
    ability := private.stock_trim(private.campaign_encumbrance(new.campaign_id) -> 'scoreLimit' ->> 'ability');
    if ability = '' or private.stored_score(ability, new.fields, new.creation) is not distinct from private.stored_score(ability, old.fields, old.creation) then
      return null;
    end if;
    perform private.record_load_tier(new.id);
  exception when others then
    raise warning 'The tier line was skipped: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke execute on function private.settle_load_tier_on_score() from public, anon, authenticated;

-- As the change commits, like the coin's: the campaign's tick, taken before the load (#2183), is then held over no other work.
create constraint trigger settle_load_tier_on_score after update on public.actors
  deferrable initially deferred
  for each row when (new.fields is distinct from old.fields or new.creation is distinct from old.creation)
  execute function private.settle_load_tier_on_score();

-- 5. The words these rules change, quietly -----------------------------------------------------------------------------

do $$
declare
  c record;
  a record;
  raw jsonb;
  by_coin boolean;
  by_score boolean;
  word text;
begin
  for c in
    select x.id, x.settings -> 'encumbrance' ->> 'mode' as enc_mode from public.campaigns x
    where x.settings -> 'encumbrance' ->> 'mode' in ('armour', 'coin', 'slot') and not private.campaign_is_retired(x.id)
    order by x.id
  loop
    raw := private.campaign_encumbrance(c.id);
    by_coin := c.enc_mode = 'slot' and coalesce(private.whole_or_null(raw -> 'slot' -> 'coinsPerSlot') > 0, false);
    by_score := coalesce(jsonb_typeof(raw -> 'scoreLimit') = 'object', false);
    if not (by_coin or by_score) then
      continue;
    end if;
    for a in
      select x.id from public.actors x
      where x.campaign_id = c.id
        and ((by_coin and exists (select 1 from public.purses p where p.actor_id = x.id and p.coins <> '{}'::jsonb))
          or (by_score and exists (select 1 from public.carrier_loads l where l.actor_id = x.id)))
      order by x.id
    loop
      begin
        word := left(private.load_tier_words(c.id, a.id), 60);
        -- An empty word clears the kept one only when the load is in a level with no name (#791); else the last word stays.
        if word <> '' or (c.enc_mode in ('coin', 'slot') and exists (
          select 1 from private.load_tiers(raw -> c.enc_mode -> 'tiers', case when c.enc_mode = 'coin' then 'max' else 'maxSlots' end) t where t.label = ''
        )) then
          insert into public.carrier_loads as l (actor_id, campaign_id, tier) values (a.id, c.id, word)
          on conflict (actor_id) do update set tier = excluded.tier where l.tier is distinct from excluded.tier;
        end if;
      exception when others then
        raise notice 'No tier for %: %', a.id, sqlerrm;
      end;
    end loop;
  end loop;
end;
$$;
