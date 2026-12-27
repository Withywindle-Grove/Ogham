-- #2229 (PKT13 of docs/specs/pack-tab.md): a made thing arrives with its modifiers, and a person's own modifier has effects.
-- Data and logic only.
--
-- What it changes, plainly.
--   1. A thing may be added with a list of modifiers in its item data (`modifiers`): the setting's conditions for things, by
--      id, or ones a person wrote, each with a name, words and effects. The database checks them, moves them to the line's
--      `conditions` (KM1, #1869) and takes the list off the item data, in the same write: one log line, one Undo.
--      A person's own is stored as {"id", "custom": true, "name", "words", "effects"}; `effects` holds only what changes
--      something: attack, damage, ac, weight (whole numbers added) and value (how many times). A condition stored before
--      has no `effects` and reads as it did.
--   2. A list that an item of the setting rules or the homebrew carries comes the same way. An item that starts unidentified
--      arrives as its face, which holds no `modifiers` (private.face_keys), so its players read none; they come with the
--      rest of it once the GM has told all (private.late_parts), and go again when the GM hides something of it again.
--   3. The load counts the weight of a person's own modifiers.
-- Who may write one: whoever may add the thing. No device writes `conditions` itself, as before.
-- Drops, renames and deletes nothing; changes no row already there. No read rule changes.
--
-- builds on: private.guard_conditions from 20261230000020_km1_1869_conditions_stored.sql
-- builds on: private.load_lines_by_fill from 20261104200000_m5b_area_3_bag_fill_carry_bonus.sql

-- 1. The modifiers a thing arrives with ----------------------------------------------------------------------------------------

-- A person's own effects as they are stored: whole numbers within their limits (OWN_EFFECT_LIMITS, thingConditions.ts), less
-- those that change nothing; null when one is not. Any other key is left out.
create function private.own_effects(effects jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when effects is null or jsonb_typeof(effects) = 'null' then '{}'::jsonb
    when jsonb_typeof(effects) <> 'object' then null
    when exists (
      select 1 from (values ('attack', -99, 99), ('damage', -99, 99), ('ac', -99, 99), ('weight', -9999, 9999), ('value', 1, 100)) k(key, least, most)
      where effects ? k.key and not case when jsonb_typeof(effects -> k.key) = 'number' and effects ->> k.key ~ '^-?[0-9]{1,5}$'
        then (effects ->> k.key)::integer between k.least and k.most else false end
    ) then null
    else (
      select coalesce(jsonb_object_agg(k.key, effects -> k.key), '{}'::jsonb)
      from (values ('attack', '0'), ('damage', '0'), ('ac', '0'), ('weight', '0'), ('value', '1')) k(key, nothing)
      where effects ? k.key and (effects ->> k.key)::integer <> k.nothing::integer
    ) end;
$$;
revoke execute on function private.own_effects(jsonb) from public, anon, authenticated;

-- `now_on` with the modifiers of an item's data added, each once. `strict`: a person's own thing, where a wrong one is
-- refused in words; of an item of the setting rules, a wrong one is left out, so the thing can still be had.
create function private.with_modifiers(campaign uuid, now_on jsonb, modifiers jsonb, strict boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  one jsonb;
  adding jsonb;
  own_name text;
  own_words text;
  effects jsonb;
begin
  if jsonb_typeof(modifiers) is distinct from 'array' then
    return now_on;
  end if;
  for one in select m.value from jsonb_array_elements(modifiers) with ordinality m(value, at) order by m.at loop
    if one -> 'custom' = 'true'::jsonb then
      own_name := private.stock_trim(private.plain_link_text(coalesce(one ->> 'name', '')));
      own_words := private.stock_trim(private.plain_link_text(coalesce(one ->> 'words', '')));
      effects := private.own_effects(one -> 'effects');
      if char_length(own_name) not between 1 and 60 or char_length(own_words) > 500 or effects is null then
        if not strict then
          continue;
        elsif effects is null then
          raise exception 'What a modifier changes must be whole numbers.';
        elsif char_length(own_words) > 500 then
          raise exception 'A modifier''s words are 500 characters at most.';
        end if;
        raise exception 'A modifier''s name is 1 to 60 characters.';
      end if;
      adding := jsonb_build_object('custom', true, 'name', own_name, 'words', own_words)
        || case when effects = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('effects', effects) end;
      continue when exists (select 1 from jsonb_array_elements(now_on) c where c.value - 'id' = adding);
      adding := adding || jsonb_build_object('id', gen_random_uuid());
    else
      adding := private.thing_condition(campaign, one ->> 'id') - 'next';
      if adding is null then
        continue when not strict;
        raise exception 'That condition isn''t one for things here.';
      end if;
      continue when exists (select 1 from jsonb_array_elements(now_on) c where c.value ->> 'id' = adding ->> 'id' and not c.value ? 'custom');
    end if;
    now_on := now_on || jsonb_build_array(adding);
    if jsonb_array_length(now_on) > 20 then
      raise exception 'A thing has 20 modifiers at most.';
    end if;
  end loop;
  return now_on;
end;
$$;
revoke execute on function private.with_modifiers(uuid, jsonb, jsonb, boolean) from public, anon, authenticated;

-- As in 20261230000020_km1_1869_conditions_stored.sql, plus the modifiers in the item data. It runs after
-- private.copy_item_details (triggers run by name), so what it reads of an item of the setting rules is the entry's own.
create or replace function private.guard_conditions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  splitting text := nullif(current_setting('grimoire.splitting', true), '');
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
  changed boolean;
  brought jsonb;
begin
  if tg_op = 'INSERT' then
    new.conditions := coalesce(new.conditions, '[]'::jsonb);
    changed := new.conditions <> '[]'::jsonb;
  else
    changed := new.conditions is distinct from old.conditions;
  end if;
  if changed and not ((select auth.uid()) is null
    or reverting is not null
    or coalesce(nullif(current_setting('grimoire.conditions', true), '') = new.id::text, false)
    or (tg_op = 'INSERT' and splitting is not null
        and coalesce(new.conditions = (select l.conditions from public.inventory_lines l where l.id::text = splitting), false))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if jsonb_typeof(new.item_data) = 'object' and new.item_data ? 'modifiers' then
    -- A split and an Undo bring the conditions as they were.
    if splitting is null and reverting is null then
      new.conditions := private.with_modifiers(new.campaign_id, new.conditions, new.item_data -> 'modifiers',
        new.library_entry_id is null and new.source_pack_id is null);
    end if;
    new.item_data := new.item_data - 'modifiers';
  end if;
  -- The GM hides again something of an item that started as its face (public.untell_item; the shut spark is not counted):
  -- the modifiers its entry brought go with the other parts its face leaves out. The next tell of all brings them back.
  if tg_op = 'UPDATE' and reverting is null and new.conditions <> '[]'::jsonb
    and (not new.identified or 'name' = any (old.revealed_fields))
    and exists (select 1 from unnest(old.revealed_fields) f where f <> 'magic' and not (f = any (new.revealed_fields))) then
    select private.with_modifiers(new.campaign_id, '[]'::jsonb, private.entry_whole(e.id) -> 'modifiers', false) into brought
    from public.library_entries e
    where e.kind = 'item' and e.pack_id = new.source_pack_id and e.pack_entry_id = new.source_entry_id;
    if brought <> '[]'::jsonb then
      select coalesce(jsonb_agg(c.value order by c.at), '[]'::jsonb) into new.conditions
      from jsonb_array_elements(new.conditions) with ordinality c(value, at)
      where not exists (select 1 from jsonb_array_elements(brought) b
        where case when c.value ? 'custom' then c.value - 'id' = b.value - 'id' else c.value ->> 'id' = b.value ->> 'id' and not b.value ? 'custom' end);
    end if;
  end if;
  return new;
end;
$$;

-- 2. The load --------------------------------------------------------------------------------------------------------------------

-- What a line's own modifiers add to its weight, or to its slots (thingConditions.ts, `weighed`).
create function private.modifiers_weight(conditions jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select coalesce(sum((c.value -> 'effects' ->> 'weight')::numeric), 0)
  from jsonb_array_elements(case when jsonb_typeof(conditions) = 'array' then conditions else '[]'::jsonb end) c
  where c.value -> 'custom' = 'true'::jsonb and jsonb_typeof(c.value -> 'effects' -> 'weight') = 'number';
$$;
revoke execute on function private.modifiers_weight(jsonb) from public, anon, authenticated;

-- As in 20261104200000_m5b_area_3_bag_fill_carry_bonus.sql, plus the modifiers' weight: never under 0, and a thing with no
-- weight of its own keeps none unless it is made heavier.
create or replace function private.load_lines_by_fill(actor uuid, separate text[], unit text)
returns table (id uuid, category text, qty numeric, weight numeric, slots numeric, stack numeric, per_units numeric,
  equipped boolean, armour_type text, cap_coin numeric, cap_slots numeric, fixed numeric, scaled numeric,
  is_container boolean, counted boolean, carry_bonus numeric, treasure boolean)
language sql stable security definer set search_path = '' as $$
  with recursive lines as (
    select l.id, l.container_line_id as container, l.category, l.qty::numeric as qty,
      case when m.adds = 0 or (l.weight_coin is null and m.adds < 0) then l.weight_coin::numeric
        else greatest(0, coalesce(l.weight_coin, 0) + m.adds) end as weight,
      case when m.adds = 0 or (l.slots is null and m.adds < 0) then l.slots::numeric
        else greatest(0, coalesce(l.slots, 0) + m.adds) end as slots,
      l.stack::numeric as stack, l.per_units::numeric as per_units, l.equipped,
      case when jsonb_typeof(d.data -> 'armourType') = 'string' and d.data ->> 'armourType' <> 'chosen' then d.data ->> 'armourType' end as armour_type,
      private.whole_or_null(b.block -> 'capacityCoin') as cap_coin,
      private.whole_or_null(b.block -> 'capacitySlots') as cap_slots,
      private.whole_or_null(b.block -> 'fixedWeightCoin') as fixed,
      private.whole_or_null(b.block -> 'weightEmpty') as w_empty,
      private.whole_or_null(b.block -> 'weightFull') as w_full,
      case when private.whole_or_null(d.data -> 'carryBonus') > 0 then private.whole_or_null(d.data -> 'carryBonus') end as carry_bonus,
      coalesce(d.data -> 'treasure' = 'true'::jsonb, false) as treasure
    from public.inventory_lines l
    cross join lateral (select private.modifiers_weight(l.conditions) as adds) m
    cross join lateral (select case when jsonb_typeof(l.item_data) = 'object' then l.item_data else '{}'::jsonb end as data) d
    cross join lateral (select
      (case when jsonb_typeof(d.data -> 'container') = 'object' then d.data -> 'container' else '{}'::jsonb end)
      || (case when d.data ? 'fixedWeightCoin' then jsonb_build_object('fixedWeightCoin', d.data -> 'fixedWeightCoin') else '{}'::jsonb end)
      || (case when d.data ? 'weightEmpty' then jsonb_build_object('weightEmpty', d.data -> 'weightEmpty') else '{}'::jsonb end)
      || (case when d.data ? 'weightFull' then jsonb_build_object('weightFull', d.data -> 'weightFull') else '{}'::jsonb end) as block) b
    where actor is not null and l.actor_id = actor and l.approval = 'approved'
      and not (case when cardinality(separate) > 0 then l.category = any (separate)
               else coalesce(jsonb_typeof(d.data -> 'animal') = 'object' or jsonb_typeof(d.data -> 'vehicle') = 'object', false) end)
  ), up as (
    select ln.id as line, ln.container as at, array[ln.id] as seen from lines ln where ln.container is not null
    union all
    select up.line, p.container, up.seen || p.id
    from up join lines p on p.id = up.at
    where p.container is not null and not (p.id = any (up.seen))
  ), bags as (
    select ln.*, (ln.w_empty is not null and ln.w_full is not null) as scales,
      case when unit = 'slot' then coalesce(ln.cap_slots, 0) else coalesce(ln.cap_coin, 0) end as cap,
      greatest(1, ln.qty) as bag_qty,
      (select coalesce(sum(case when unit = 'slot' then coalesce(c.slots, 0) * ceil(c.qty / greatest(1, c.stack))
          else round(coalesce(c.weight, 0) * c.qty / greatest(1, c.per_units)) end), 0)
        from up join lines c on c.id = up.line where up.at = ln.id and c.id <> ln.id) as contents
    from lines ln
  )
  select bg.id, bg.category, bg.qty, bg.weight, bg.slots, bg.stack, bg.per_units, bg.equipped, bg.armour_type,
    bg.cap_coin, bg.cap_slots, bg.fixed,
    case when not bg.scales then null
      when bg.cap <= 0 or bg.w_empty = bg.w_full then bg.bag_qty * bg.w_full
      else bg.bag_qty * bg.w_empty + round((bg.w_full - bg.w_empty) * least(bg.contents, bg.cap * bg.bag_qty) / bg.cap) end,
    coalesce(bg.cap_coin, bg.cap_slots, bg.fixed, bg.w_empty, bg.w_full) is not null,
    not exists (select 1 from up join lines p on p.id = up.at
      where up.line = bg.id and (p.fixed is not null or (p.w_empty is not null and p.w_full is not null))),
    bg.carry_bonus, bg.treasure
  from bags bg;
$$;
