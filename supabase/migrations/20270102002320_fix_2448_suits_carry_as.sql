-- Ticket #2448 (al-1, docs/design/rulings/m5b-armour-load-type-2026-11-05.md; G-145): in the armour mode the load word the
-- database keeps (carrier_loads.tier, "Move 60 ft") follows what a suit carries as, as the app now does
-- (src/modules/inventory/encumbrance.ts, suitRows):
--   the suit's own `armour.type`, else its base's, when it is a suit with a chosen base; `light` and `heavy` are their own
--   rows, `medium` goes through the pack's map, and a category that finds no row falls back to the row of `armourType`.
--   Only the word `none` makes a suit carry as no armour. A suit that is not identified counts as it is worn, so that its
--   wearer's speed does not tell that it is magic. Only a thing in the armour's place (`slot`) is a suit. A base whose id
--   its pack changed in an update is found by its old id (private.claimant_of).
--   1. private.worn_armour_row: one worn line's row.
--   2. private.load_tier_words: its newest body (20261230000030) with that one change. Same signature, security, search
--      path and grants.
--   3. The kept words that this changes, worked out again quietly (no log line), with the count as a notice. It changes
--      carrier_loads.tier only, a word the database works out itself. Retired campaigns are left as they are.
-- Drops, renames and deletes nothing.
-- builds on: private.load_tier_words from 20261230000030_pack_1872_coin_in_slots.sql
-- Test: supabase/tests/fix-2448-suits-carry-as.test.ts.

-- 1. One worn suit's row -----------------------------------------------------------------------------------------------

create function private.worn_armour_row(campaign uuid, types jsonb, line uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  data jsonb;
  known boolean;
  base_id text;
  base jsonb;
  worn_type text;
  carries text;
  worn_row text;
  mapped text;
begin
  select case when jsonb_typeof(l.item_data) = 'object' then l.item_data else '{}'::jsonb end, l.identified, l.base_armour_id
  into data, known, base_id from public.inventory_lines l where l.id = line;
  worn_type := case when jsonb_typeof(data -> 'armourType') = 'string' then data ->> 'armourType' end;
  -- "chosen": worn as the base that was picked. Of two packs that have it, the one the app reads (stack.ts): the GM's pick,
  -- the homebrew pack, the higher pack. A base its pack no longer has is kept, marked removed (#316), and comes last.
  if worn_type = 'chosen' then
    worn_type := null;
    if base_id is not null and data ->> 'slot' = 'armour' then
      -- An id that no pack has now is the one entry's that had it before its pack's update (`replaces`).
      if not exists (
        select 1 from public.campaign_packs cp join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = base_id
        where cp.campaign_id = campaign
      ) then
        base_id := private.claimant_of(campaign, 'item', base_id, null);
      end if;
      select e.data into base
      from public.campaign_packs cp
      join public.packs p on p.id = cp.pack_id
      left join public.campaign_pack_secrets s on s.id = cp.id
      join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = base_id
      where cp.campaign_id = campaign
      order by e.removed, (not e.removed and coalesce(s.overrides ? ('item:' || base_id), false)) desc, (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text limit 1;
      if jsonb_typeof(base -> 'armourType') = 'string' and base ->> 'armourType' not in ('', 'chosen') then
        worn_type := base ->> 'armourType';
      else
        base := null;
      end if;
    end if;
  end if;
  if known is not false and data ->> 'slot' = 'armour' and jsonb_typeof(data #> '{armour,type}') = 'string' then
    carries := nullif(lower(private.stock_trim(data #>> '{armour,type}')), '');
  end if;
  if carries is null and jsonb_typeof(base #> '{armour,type}') = 'string' then
    carries := nullif(lower(private.stock_trim(base #>> '{armour,type}')), '');
  end if;
  if carries in ('none', 'light', 'heavy') then
    return carries;
  end if;
  worn_row := case when jsonb_typeof(types -> worn_type) = 'string' then types ->> worn_type else '' end;
  mapped := case when carries = 'medium' and jsonb_typeof(types -> 'medium') = 'string' then types ->> 'medium' end;
  return case when mapped in ('light', 'heavy') then mapped else worn_row end;
end;
$$;
revoke execute on function private.worn_armour_row(uuid, jsonb, uuid) from public, anon, authenticated;

-- 2. The load word -----------------------------------------------------------------------------------------------------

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
  -- any order: these categories are only looked up (`= any`), so their order changes nothing.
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
    -- The heaviest row of the suits worn (private.worn_armour_row, #2448); "none" when nothing maps.
    select coalesce((
      select r.row_name from (
        select private.worn_armour_row(campaign, armour -> 'armourTypes', l.id) as row_name
        from private.load_lines_by_fill(actor, separate, 'coin') l where l.equipped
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

-- 3. The words this changes, quietly -----------------------------------------------------------------------------------

do $$
declare
  a record;
  word text;
  changed integer := 0;
begin
  for a in
    select x.id, x.campaign_id from public.actors x
    join public.campaigns c on c.id = x.campaign_id
    join public.carrier_loads k on k.actor_id = x.id
    where c.settings -> 'encumbrance' ->> 'mode' = 'armour' and not private.campaign_is_retired(c.id)
      and exists (
        select 1 from public.inventory_lines l
        where l.actor_id = x.id and l.equipped and l.approval = 'approved'
          and (jsonb_typeof(l.item_data #> '{armour,type}') = 'string' or l.base_armour_id is not null))
    order by x.campaign_id, x.id
  loop
    begin
      word := left(private.load_tier_words(a.campaign_id, a.id), 60);
      -- An empty word says nothing, and the last word stays (private.record_load_tier).
      if word <> '' then
        update public.carrier_loads l set tier = word where l.actor_id = a.id and l.tier is distinct from word;
        if found then
          changed := changed + 1;
        end if;
      end if;
    exception when others then
      raise notice 'No load word for %: %', a.id, sqlerrm;
    end;
  end loop;
  raise notice 'Load words worked out again (#2448): % changed.', changed;
end;
$$;
