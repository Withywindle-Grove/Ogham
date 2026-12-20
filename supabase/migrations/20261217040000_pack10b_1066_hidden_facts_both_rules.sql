-- Pack 10b fix-forward (#1066; spec docs/specs/pack-tab-make-give-reveal.md, Further Notes B5, B6; spec
-- magic-tab-read-and-cast, B2; hard rules 4 and 5). Two migrations each replaced private.hidden_facts and each dropped the
-- other's rule: 20261211060000_mg1c_1066_spark_eye_opens.sql (the spark shut while the true name stays told is hidden
-- again) and 20261213090000_rc10a_988_item_abilities_hidden.sql (each entry ability the line lacks is a fact,
-- "ability:<n>"). Whichever ran last won. This one, newer than both, holds both rules, whatever order they ran in.
-- What it changes, plainly.
--   Replaces private.hidden_facts: RC-10a's body, with MG-1c's spark rule on its first row ("magic" hidden on an
--     unidentified magic item not told it, and on one whose true name was told but whose spark is not).
--   Replaces public.untell_item: MG-1c's body, plus "ability:<n>": hiding a told ability takes that ability, and only
--     it, off the line's copy (as a power comes off "properties"; the list goes when it is empty and the item's untold
--     copy has none). "Everything" so takes every told ability off too, so no player reads a hidden one (hard rule 5).
-- public.tell_item and private.is_magic stay as 20261213090000_rc10a_988_item_abilities_hidden.sql has them.
-- Adds, drops, renames and deletes nothing; changes no stored row, grant or access rule.
--
-- builds on: private.hidden_facts from 20261213090000_rc10a_988_item_abilities_hidden.sql
-- builds on: private.hidden_facts from 20261211060000_mg1c_1066_spark_eye_opens.sql (its spark rule, B6)
-- builds on: public.untell_item from 20261211060000_mg1c_1066_spark_eye_opens.sql

-- 1. The facts still hidden ----------------------------------------------------------------------------------------------

-- As in 20261213090000_rc10a_988_item_abilities_hidden.sql (mirrored by src/modules/inventory/hiddenFacts.ts), plus (B6,
-- 20261211060000_mg1c_1066_spark_eye_opens.sql): "magic" also while the true name is told and the spark is not.
create or replace function private.hidden_facts(
  identified boolean, revealed text[], data jsonb, charges_hidden boolean, category text, whole jsonb
) returns text[]
language sql immutable set search_path = '' as $$
  select array(
    select x.fact from (
      select 1 as o, 0::bigint as i, 'magic' as fact
      where (not identified or 'name' = any (coalesce(revealed, '{}')))
        and whole is not null and private.is_magic(whole, category)
        and not ('magic' = any (coalesce(revealed, '{}')))
      union all
      select 2, 0, 'name' where not identified
      union all
      select 3, 0, 'bonus'
      where whole is not null and (exists (
        select 1 from (values (array['bonus']), (array['weapon', 'magicBonus']), (array['weapon', 'bonusVs']),
                              (array['armour', 'magicBonus']), (array['armour', 'bonusVs'])) p(path)
        where whole #> p.path is not null and coalesce(data, '{}'::jsonb) #> p.path is null)
        or exists (select 1 from private.fact_fields(whole) ff where ff.fact = 'bonus' and not coalesce(data -> 'fields' ? ff.label, false)))
      union all
      select 4, p.i, 'power:' || (p.i - 1)
      from jsonb_array_elements(case when jsonb_typeof(whole -> 'properties') = 'array' then whole -> 'properties' else '[]'::jsonb end)
        with ordinality p(v, i)
      where not coalesce(jsonb_typeof(data -> 'properties') = 'array' and (data -> 'properties') @> jsonb_build_array(p.v), false)
      union all
      select 5, a.i, 'ability:' || (a.i - 1)
      from jsonb_array_elements(case when jsonb_typeof(whole -> 'abilities') = 'array' then whole -> 'abilities' else '[]'::jsonb end)
        with ordinality a(v, i)
      where not exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(data -> 'abilities') = 'array' then data -> 'abilities' else '[]'::jsonb end) own(v)
        where own.v = a.v)
      union all
      select 6, 0, 'cursed'
      where ((whole -> 'cursed') = 'true'::jsonb and (data -> 'cursed') is distinct from 'true'::jsonb)
        or exists (select 1 from private.fact_fields(whole) ff where ff.fact = 'cursed' and not coalesce(data -> 'fields' ? ff.label, false))
      union all
      select 7, 0, 'charges' where charges_hidden
      union all
      select 8, h.i, 'fields.' || h.label
      from unnest(private.hidden_labels(whole)) with ordinality h(label, i)
      where coalesce(whole -> 'fields' ? h.label, false) and not coalesce(data -> 'fields' ? h.label, false)
    ) x
    order by x.o, x.i
  );
$$;
revoke execute on function private.hidden_facts(boolean, text[], jsonb, boolean, text, jsonb) from public, anon;
grant execute on function private.hidden_facts(boolean, text[], jsonb, boolean, text, jsonb) to authenticated, service_role;

-- 2. Hide a told fact again --------------------------------------------------------------------------------------------

-- As in 20261211060000_mg1c_1066_spark_eye_opens.sql, plus "ability:<n>" (RC-10a): a hidden ability comes off the copy.
-- Returns how many facts it hid (0: none of those asked was told, and nothing changed).
-- `facts`: ids as public.tell_item takes them, or ["everything"]; "magic" hides only the spark (B5).
create or replace function public.untell_item(line uuid, facts text[], seen_version integer default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  l public.inventory_lines;
  entry public.library_entries;
  whole jsonb;
  base jsonb;
  hiding text[];
  fact text;
  new_revealed text[];
  data jsonb;
  new_name text;
  new_identified boolean;
  path text[];
  label text;
  charges_back boolean := false;
  total integer;
  remaining text[];
  powers_left boolean;
begin
  select * into l from public.inventory_lines x where x.id = untell_item.line for update;
  if l.id is null or not private.is_gm(l.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> l.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if facts is null or cardinality(facts) = 0 or cardinality(facts) > 200 then
    raise exception 'There''s nothing like that to hide.';
  end if;
  foreach fact in array facts loop
    if coalesce(fact, '') !~ '^(everything|magic|name|bonus|cursed|charges|power:[0-9]+|ability:[0-9]+|fields\..+)$' then
      raise exception 'There''s nothing like that to hide.';
    end if;
  end loop;
  if 'everything' = any (facts) then
    hiding := array(select distinct f from unnest(l.revealed_fields) f);
  else
    -- B5: "magic" hides only the spark, the other told facts staying told. Not told (or hidden already by a retry of this same request): nothing changes twice.
    hiding := array(select distinct f from unnest(l.revealed_fields) f where f = any (facts));
  end if;
  if cardinality(hiding) = 0 then
    return 0;
  end if;
  select e.* into entry from public.library_entries e
  where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id;
  if entry.id is null then
    raise exception 'Its setting rules are gone, so what was told can''t be hidden again.';
  end if;
  whole := private.entry_whole(entry.id);
  -- The copy with nothing told: the face, for an item that started unidentified (as private.copy_item_details made
  -- it); else the entry's visible part.
  base := case when not l.identified or 'name' = any (l.revealed_fields) then private.item_face_data(whole) else entry.data end;
  new_revealed := array(select f from unnest(l.revealed_fields) f where not (f = any (hiding)));

  data := l.item_data;
  new_name := l.name;
  new_identified := l.identified;
  if 'name' = any (hiding) then
    new_identified := false;
    new_name := private.face_name(l.campaign_id, l.appears_as, l.category);
    foreach label in array array['unitName', 'pluralName', 'value'] loop
      data := private.untold_value(data, base, array[label]);
    end loop;
  end if;
  if 'bonus' = any (hiding) then
    foreach path slice 1 in array array[array['bonus', ''], array['weapon', 'magicBonus'], array['weapon', 'bonusVs'],
                                       array['armour', 'magicBonus'], array['armour', 'bonusVs']] loop
      data := private.untold_value(data, base, array_remove(path, ''));
    end loop;
  end if;
  if 'cursed' = any (hiding) then
    data := private.untold_value(data, base, array['cursed']);
  end if;
  if exists (select 1 from unnest(hiding) h where h like 'power:%') and jsonb_typeof(data -> 'properties') = 'array' then
    -- The entry's powers hidden now come off the copy's list (pick 9: one fact per power).
    data := data || jsonb_build_object('properties', (
      select coalesce(jsonb_agg(p.v order by p.i), '[]'::jsonb)
      from jsonb_array_elements(data -> 'properties') with ordinality p(v, i)
      where not exists (
        select 1
        from jsonb_array_elements(case when jsonb_typeof(whole -> 'properties') = 'array' then whole -> 'properties' else '[]'::jsonb end)
          with ordinality w(v, i)
        where ('power:' || (w.i - 1)) = any (hiding) and w.v = p.v)));
    if data -> 'properties' = '[]'::jsonb and not (base ? 'properties') then
      data := data - 'properties';
    end if;
  end if;
  if exists (select 1 from unnest(hiding) h where h like 'ability:%') and jsonb_typeof(data -> 'abilities') = 'array' then
    -- RC-10a: the entry's abilities hidden now come off the copy's list, each held whole (one fact per ability).
    data := data || jsonb_build_object('abilities', (
      select coalesce(jsonb_agg(a.v order by a.i), '[]'::jsonb)
      from jsonb_array_elements(data -> 'abilities') with ordinality a(v, i)
      where not exists (
        select 1
        from jsonb_array_elements(case when jsonb_typeof(whole -> 'abilities') = 'array' then whole -> 'abilities' else '[]'::jsonb end)
          with ordinality w(v, i)
        where ('ability:' || (w.i - 1)) = any (hiding) and w.v = a.v)));
    if data -> 'abilities' = '[]'::jsonb and not (base ? 'abilities') then
      data := data - 'abilities';
    end if;
  end if;
  for label in select substr(h, 8) from unnest(hiding) h where h like 'fields.%' loop
    data := private.untold_value(data, base, array['fields', label]);
  end loop;
  if 'charges' = any (hiding) then
    charges_back := true;
    select s.charges_total into total from public.inventory_line_secrets s where s.id = l.id;
  end if;
  -- dec5-gaps D (dg-7): the count's unit came with the charges or the true name; it goes once neither is told.
  if jsonb_typeof(data -> 'charges') = 'object' and ('charges' = any (hiding) or 'name' = any (hiding))
    and not ('charges' = any (new_revealed) or 'name' = any (new_revealed)) then
    data := private.untold_value(private.untold_value(data, base, array['charges', 'unit']), base, array['charges', 'units']);
  end if;
  -- A field that says a fact in words (Bonus, Curse…) stays only while its fact is told; Power and Powers while every
  -- power is (review of #40, finding 4).
  powers_left := exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(whole -> 'properties') = 'array' then whole -> 'properties' else '[]'::jsonb end)
      with ordinality w(v, i)
    where not (('power:' || (w.i - 1)) = any (new_revealed)));
  for label in
    select ff.label from private.fact_fields(whole) ff
    where not (ff.fact = any (new_revealed) or (ff.fact = 'powers' and not powers_left))
  loop
    data := private.untold_value(data, base, array['fields', label]);
  end loop;
  -- Something hidden again: the item's own words, source and notes, which come only once nothing is left hidden (pick 11).
  -- B5 (MG-1c): the shut spark is not counted here, so shutting only the spark leaves the words. On an unidentified line
  -- "name" is still hidden, so leaving "magic" out changes nothing there.
  remaining := array_remove(
    private.hidden_facts(new_identified, new_revealed, data, l.charges_hidden or charges_back, l.category, whole), 'magic');
  if cardinality(remaining) > 0 then
    foreach label in array array['description', 'source', 'notes'] loop
      data := private.untold_value(data, base, array[label]);
    end loop;
  end if;

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    item_data = data,
    revealed_fields = new_revealed,
    charges_hidden = case when charges_back then true else x.charges_hidden end,
    charges_left = case when charges_back then null else x.charges_left end,
    -- The uses counted from the told count, so the GM's total still marks it spent at the right use.
    charges_used = case when charges_back and total is not null and x.charges_left is not null
                        then greatest(total - x.charges_left, 0) else x.charges_used end
  where x.id = l.id;
  return cardinality(hiding);
end;
$$;
revoke execute on function public.untell_item(uuid, text[], integer) from public, anon;
grant execute on function public.untell_item(uuid, text[], integer) to authenticated, service_role;
