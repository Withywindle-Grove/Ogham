-- Spec magic-tab-read-and-cast, ticket #988 (RC-10, the database part; sitting B, B2; hard rule 5): an item's
-- spell-like powers (`abilities`, each `{ name, note, uses }`) stay off the face of an item that starts unidentified or
-- cursed until the GM tells them, one by one.
--
-- What it changes, plainly.
--   Replaces private.item_face_data: the face of an item that starts unidentified (the line's copy, and a player's read
--     of the library entry through public.campaign_library) also leaves out `abilities`. A plain item's copy, and the
--     GM's and the pack owner's reads of the entry, keep them.
--   Replaces private.hidden_facts: each of the entry's abilities the line hasn't is a fact, "ability:<n>" (from 0, in the
--     entry's order), listed right after the powers ("power:<n>"). Mirrored by src/modules/inventory/hiddenFacts.ts.
--   Replaces private.is_magic: an item with abilities is magic (Francis's ⚑ on #988, 2026-12-13), so "That it's magic"
--     is a fact of an unidentified one in a plain category, and telling any of its facts tells it too.
--   Replaces public.tell_item: "ability:<n>" may be told; it lays that ability (and those told before) back onto the
--     line, in the entry's order. "Tell them everything" tells them too. Only the line told gets it.
--   Replaces private.patch_touches_face: a patch that changes `abilities` touches the face, so a patch on such an item's
--     abilities is the GM's (in the library, a player's plain read, the log and a pack update's line) until it is told.
--   One bump of the seen stamp of every campaign using a pack with an item that has `abilities`, so a device holding an
--     old copy of such an entry's face fetches it again.
-- No table, column, grant, read rule or stored row changes: a line already made keeps the copy it carries (a hidden
-- item's line made before this from an entry with `abilities` keeps them). Drops, renames or deletes no data.
--
-- builds on: private.item_face_data from 20261205210000_pp1_value_off_face.sql
-- builds on: private.hidden_facts from 20261122100000_k22_unidentified_face.sql
-- builds on: private.is_magic from 20261122100000_k22_unidentified_face.sql
-- builds on: public.tell_item from 20261205210000_pp1_value_off_face.sql
-- builds on: private.patch_touches_face from 20261205210000_pp1_value_off_face.sql

-- 1. The face leaves the abilities out ----------------------------------------------------------------------------------

-- As in 20261205210000_pp1_value_off_face.sql, plus `abilities` among the keys left out.
create or replace function private.item_face_data(whole jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select f.d
    || case when jsonb_typeof(f.d -> 'weapon') = 'object'
         then jsonb_build_object('weapon', (f.d -> 'weapon') - 'magicBonus' - 'bonusVs') else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'armour') = 'object'
         then jsonb_build_object('armour', (f.d -> 'armour') - 'magicBonus' - 'bonusVs') else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'fields') = 'object'
         then jsonb_build_object('fields', (f.d -> 'fields') - private.hidden_labels(whole)
           - array(select ff.label from private.fact_fields(whole) ff)) else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'charges') = 'object'
         then jsonb_build_object('charges', (f.d -> 'charges') - 'unit' - 'units') else '{}'::jsonb end
  from (
    select private.visible_part(coalesce(whole, '{}'::jsonb))
      - array['name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs',
              'noticed', 'unitName', 'pluralName', 'replaces', 'value'] as d
  ) f;
$$;
revoke execute on function private.item_face_data(jsonb) from public, anon;
grant execute on function private.item_face_data(jsonb) to authenticated, service_role;

-- 2. Each ability is a fact the GM can tell -------------------------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus "ability:<n>" after the powers. An ability counts as on the line
-- only when the line holds that same ability whole (not a part of it), as the app's same() reads it.
create or replace function private.hidden_facts(
  identified boolean, revealed text[], data jsonb, charges_hidden boolean, category text, whole jsonb
) returns text[]
language sql immutable set search_path = '' as $$
  select array(
    select x.fact from (
      select 1 as o, 0::bigint as i, 'magic' as fact
      where not identified and whole is not null and private.is_magic(whole, category)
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

-- 2b. An item with abilities is magic -------------------------------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus an item with abilities (Francis's ⚑ on #988, 2026-12-13: an item
-- whose only magic is its abilities counts as magic, so "That it's magic" is a fact of it, told with any other).
create or replace function private.is_magic(whole jsonb, category text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(category, '') ~ '^magic(-|$)'
    or whole ? 'bonus'
    or coalesce(whole -> 'weapon' ? 'magicBonus' or whole -> 'weapon' ? 'bonusVs', false)
    or coalesce(whole -> 'armour' ? 'magicBonus' or whole -> 'armour' ? 'bonusVs', false)
    or coalesce(jsonb_typeof(whole -> 'properties') = 'array' and jsonb_array_length(whole -> 'properties') > 0, false)
    or coalesce(jsonb_typeof(whole -> 'abilities') = 'array' and jsonb_array_length(whole -> 'abilities') > 0, false)
    -- A bonus, magic or powers said in a visible field's words (review of #40, finding 4).
    or exists (select 1 from private.fact_fields(whole) ff where ff.fact in ('bonus', 'magic', 'powers'));
$$;
revoke execute on function private.is_magic(jsonb, text) from public, anon;
grant execute on function private.is_magic(jsonb, text) to authenticated, service_role;

-- 3. The tell brings an ability back ----------------------------------------------------------------------------------------

-- As in 20261205210000_pp1_value_off_face.sql, plus "ability:<n>": told, the ability is laid onto the line with those
-- told before, in the entry's order (as a power is).
create or replace function public.tell_item(line uuid, facts text[], seen_version integer default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  l public.inventory_lines;
  entry public.library_entries;
  whole jsonb;
  true_name text;
  hidden text[];
  told text[];
  remaining text[];
  data jsonb;
  block text;
  part jsonb;
  label text;
  fact text;
  total integer;
  new_name text;
  new_identified boolean;
  new_revealed text[];
  charges_shown boolean := false;
  left_now integer;
begin
  select * into l from public.inventory_lines x where x.id = tell_item.line for update;
  if l.id is null or not private.is_gm(l.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> l.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  -- The line's own entry, as the GM has it: its visible part with its hidden part laid over.
  select e.* into entry from public.library_entries e
  where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id;
  if entry.id is not null then
    whole := private.entry_whole(entry.id);
    true_name := entry.name;
    if l.per_units > 1 then
      true_name := coalesce(nullif(btrim(whole ->> 'unitName'), ''), entry.name);
    end if;
  end if;
  hidden := private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, l.category, whole);
  if facts is null or cardinality(facts) = 0 or cardinality(facts) > 200 then
    raise exception 'There''s nothing like that to tell.';
  end if;
  foreach fact in array facts loop
    if coalesce(fact, '') !~ '^(everything|magic|name|bonus|cursed|charges|power:[0-9]+|ability:[0-9]+|fields\..+)$' then
      raise exception 'There''s nothing like that to tell.';
    end if;
  end loop;
  if 'everything' = any (facts) then
    told := hidden;
  else
    -- Told already (or by a retry of this same request): nothing changes twice.
    told := array(select h from unnest(hidden) h where h = any (facts));
  end if;
  if cardinality(told) = 0 then
    return 0;
  end if;
  -- Pick 6: on a magic item, telling any fact tells "That it's magic" too.
  if 'magic' = any (hidden) and not ('magic' = any (told)) then
    told := array['magic'] || told;
  end if;

  data := l.item_data;
  new_name := l.name;
  new_identified := l.identified;
  if 'name' = any (told) then
    if true_name is null then
      raise exception 'Its setting rules are gone, so its name can''t be told.';
    end if;
    new_name := left(true_name, 200);
    new_identified := true;
    -- pp-3: the value comes with the name, unless the pack keeps it GM-only (then no line of it ever shows it).
    data := data || jsonb_strip_nulls(jsonb_build_object('unitName', whole -> 'unitName', 'pluralName', whole -> 'pluralName',
      'value', case when coalesce(whole -> 'gmOnly' ? 'value', false) then null else whole -> 'value' end));
  end if;
  if 'bonus' = any (told) then
    if whole ? 'bonus' then
      data := data || jsonb_build_object('bonus', whole -> 'bonus');
    end if;
    foreach block in array array['weapon', 'armour'] loop
      select coalesce(jsonb_object_agg(k, whole -> block -> k), '{}'::jsonb) into part
      from unnest(array['magicBonus', 'bonusVs']) k
      where jsonb_typeof(whole -> block) = 'object' and (whole -> block) ? k;
      if part <> '{}'::jsonb then
        data := data || jsonb_build_object(block,
          (case when jsonb_typeof(data -> block) = 'object' then data -> block else '{}'::jsonb end) || part);
      end if;
    end loop;
  end if;
  if 'cursed' = any (told) and whole ? 'cursed' then
    data := data || jsonb_build_object('cursed', whole -> 'cursed');
  end if;
  if exists (select 1 from unnest(told) t where t like 'power:%') then
    -- The entry's powers that are told now or were on the line, in the entry's order (pick 9: one fact per power).
    data := data || jsonb_build_object('properties', (
      select coalesce(jsonb_agg(p.v order by p.i), '[]'::jsonb)
      from jsonb_array_elements(whole -> 'properties') with ordinality p(v, i)
      where ('power:' || (p.i - 1)) = any (told)
        or coalesce(jsonb_typeof(data -> 'properties') = 'array' and (data -> 'properties') @> jsonb_build_array(p.v), false)));
  end if;
  if exists (select 1 from unnest(told) t where t like 'ability:%') then
    -- RC-10: the entry's abilities that are told now or were on the line whole, in the entry's order (one fact each).
    data := data || jsonb_build_object('abilities', (
      select coalesce(jsonb_agg(a.v order by a.i), '[]'::jsonb)
      from jsonb_array_elements(whole -> 'abilities') with ordinality a(v, i)
      where ('ability:' || (a.i - 1)) = any (told)
        or exists (
          select 1 from jsonb_array_elements(case when jsonb_typeof(data -> 'abilities') = 'array' then data -> 'abilities' else '[]'::jsonb end) own(v)
          where own.v = a.v)));
  end if;
  for label in select substr(t, 8) from unnest(told) t where t like 'fields.%' loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  if 'charges' = any (told) then
    select s.charges_total into total from public.inventory_line_secrets s where s.id = l.id;
    if total is null then
      raise exception 'Set its charges first, then tell them.';
    end if;
    charges_shown := true;
    left_now := greatest(total - l.charges_used, 0);
  end if;
  -- dec5-gaps D (dg-7): a tell of the charges, or of the true name while the line's copy keeps its charges, brings the
  -- count's unit back from the entry.
  if jsonb_typeof(whole -> 'charges') = 'object'
    and ('charges' = any (told) or ('name' = any (told) and jsonb_typeof(data -> 'charges') = 'object')) then
    part := jsonb_strip_nulls(jsonb_build_object('unit', whole -> 'charges' -> 'unit', 'units', whole -> 'charges' -> 'units'));
    if part <> '{}'::jsonb then
      data := data || jsonb_build_object('charges',
        (case when jsonb_typeof(data -> 'charges') = 'object' then data -> 'charges' else '{}'::jsonb end) || part);
    end if;
  end if;
  new_revealed := l.revealed_fields || array(select t from unnest(told) t where not (t = any (l.revealed_fields)));
  -- A visible field that carries a fact in words (Bonus, Curse…) comes back with its fact (review of #40, finding 4).
  for label in select ff.label from private.fact_fields(whole) ff where ff.fact = any (told) loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  remaining := private.hidden_facts(new_identified, new_revealed, data, l.charges_hidden and not charges_shown, l.category, whole);
  -- Power and Powers once every power is told; every such field once nothing is left hidden.
  for label in
    select ff.label from private.fact_fields(whole) ff
    where cardinality(remaining) = 0 or (ff.fact = 'powers' and not exists (select 1 from unnest(remaining) r where r like 'power:%'))
  loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  -- Nothing left hidden: the item's own words, notes (unless they are the GM's) and source follow (pick 11).
  if cardinality(remaining) = 0 and whole is not null then
    data := data || jsonb_strip_nulls(jsonb_build_object(
      'description', whole -> 'description',
      'source', whole -> 'source',
      'notes', case when coalesce(whole -> 'gmOnly' ? 'notes', false) then null else whole -> 'notes' end));
  end if;

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    item_data = data,
    revealed_fields = new_revealed,
    charges_hidden = case when charges_shown then false else x.charges_hidden end,
    charges_left = case when charges_shown then left_now else x.charges_left end,
    spent_shown = case when charges_shown then false else x.spent_shown end
  where x.id = l.id;
  return cardinality(told);
end;
$$;
revoke execute on function public.tell_item(uuid, text[], integer) from public, anon;
grant execute on function public.tell_item(uuid, text[], integer) to authenticated, service_role;

-- 4. A patch on the abilities is the GM's ------------------------------------------------------------------------------

-- As in 20261205210000_pp1_value_off_face.sql, plus `abilities` among the facts of the face.
create or replace function private.patch_touches_face(patch jsonb, whole jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_object_keys(case when jsonb_typeof(patch -> 'change') = 'object' then patch -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (select btrim(p.path) as path, btrim(split_part(btrim(p.path), '.', 1)) as head) k
    where k.head in ('name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs', 'noticed',
                     'unitName', 'pluralName', 'value')
      or k.path in ('weapon', 'armour', 'fields')
      or k.path ~ '^(weapon|armour)\.(magicBonus|bonusVs)(\.|$)'
      or (k.head = 'fields' and (
        substr(k.path, 8) = any (private.hidden_labels(whole))
        or exists (select 1 from private.fact_fields(whole) ff where k.path = 'fields.' || ff.label or k.path like 'fields.' || ff.label || '.%')))
  );
$$;
revoke execute on function private.patch_touches_face(jsonb, jsonb) from public, anon;
grant execute on function private.patch_touches_face(jsonb, jsonb) to authenticated, service_role;

-- 5. Devices read the face again ------------------------------------------------------------------------------------------

-- Devices that stored the face of an entry with `abilities` (in its visible part or its hidden part) read it again,
-- without them.
-- realtime-ok: few campaigns (only those using a pack with an item that has `abilities`, a field new in this loop, so likely none); their devices must refetch the face (the brief, step 3).
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from public.campaign_packs cp
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
  where private.entry_whole(e.id) ? 'abilities'
));
