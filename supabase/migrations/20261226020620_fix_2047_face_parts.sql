-- Ticket #2047 (hard rule 5; K22a): the face of an item that starts unidentified holds only the parts on a list. Until now it
-- held every part but the ones on a list, so a part nobody had thought of went out with it.
--
-- What it changes, plainly.
--   Adds private.face_keys(), the one list of the parts a face may hold: what the thing looks like, weighs, holds and is
--     carried as. Adds private.late_parts(), every other part that has no rule of its own.
--   Replaces private.item_face_data: the face (the line's copy, and a player's read of the library entry) holds the listed
--     parts only. The GM's and the pack owner's reads of the entry keep everything.
--   Replaces public.tell_item and public.untell_item: how the item recharges comes with its charges or its true name, and
--     goes with them; every other part left out comes once nothing of the item is hidden, as its own words do (pick 11).
--   Replaces private.patch_touches_face and private.patch_told_in: a patch on a part that is not on the list is the GM's
--     until that part may be known.
--   Replaces private.gm_scene_part_recharging: the GM's timed recharges read an unidentified item's own `recharge` from the
--     GM's copy of its entry. Adds public.recharging_lines, the same read for a Scene opened without its one read.
--   Adds inventory_line_secrets.kept (jsonb, may be empty): the GM-only home of those parts of an unidentified line whose
--     setting rules entry is gone. Replaces private.keep_face_charges, which copies them there with the charges.
--   Adds the trigger refuse_recharged_untell on public.inventory_lines: the Undo of a tell waits for the Undo of a recharge
--     by the item's own dice since. It uses private.refuse_rolled_untell (#1995).
--   Cleans lines and log lines made before this, as #1995 did for the charges: an item still partly hidden loses the parts
--     its face leaves out, and so do the log lines from while it was hidden. An item whose entry is gone keeps them for the
--     GM. The words of a recharge by such an item's own dice leave the line and its log lines, and the roll itself becomes
--     the GM's (public.rolls.gm_only); the GM keeps them. Done quietly: no new log line, no version moved.
--   The stored log lines of a homebrew patch players may not read, a patch on such a part now among them, become the GM's
--     (public.events.audience only), as in 20261222121000_fix_1584_log_follows_mask.sql.
--   One bump of the seen stamp of every campaign using such an item, so a device's pack cache fetches the face again.
-- Drops or renames no table, column or row. The clean-up takes parts of `item_data`, and those words, off the stored rows named above only; the
-- item's setting rules entry keeps them all, and a tell brings them back.
--
-- builds on: private.item_face_data from 20261226000420_fix_1995_face_charges.sql
-- builds on: public.tell_item from 20261226000420_fix_1995_face_charges.sql
-- builds on: public.untell_item from 20261226000420_fix_1995_face_charges.sql
-- builds on: private.patch_touches_face from 20261226000420_fix_1995_face_charges.sql
-- builds on: private.patch_told_in from 20261226000420_fix_1995_face_charges.sql
-- builds on: private.keep_face_charges from 20261226000420_fix_1995_face_charges.sql
-- builds on: private.gm_scene_part_recharging from 20261212120000_st3a_1200_scene_for_gm.sql

-- 1. The face holds what is on the list --------------------------------------------------------------------------------------

alter table public.inventory_line_secrets add column kept jsonb;

-- The parts of an item its face may hold. A part not listed is the GM's until the item is known: add one here only when it
-- says nothing a person holding the thing could not see, or a screen needs it while the item is hidden.
create function private.face_keys() returns text[]
language sql immutable set search_path = '' as $$
  select array[
    -- What it is carried as, and what it weighs and holds.
    'id', 'category', 'weightCoin', 'slots', 'stack', 'bundle', 'container', 'fixedWeightCoin', 'weightEmpty', 'weightFull',
    'unencumbering', 'treasure', 'animal', 'vehicle',
    -- How it looks, and how it is worn or held.
    'looks', 'material', 'slot', 'hands', 'wornKind', 'weapon', 'armour', 'armourType', 'baseId', 'weaponTags', 'tags', 'qualities',
    -- Who may use it and where it is sold (07 says players read these), and what a light, a meal or the shop reads.
    'usableBy', 'shareable', 'availability', 'forSale', 'lightTypeId', 'fuelItemId', 'fuel', 'consumed', 'food',
    -- Read with rules of their own: the labelled fields, the empty block of the charges, the pointer to a shown truth.
    'fields', 'charges', 'truthPiece'
  ];
$$;
revoke execute on function private.face_keys() from public, anon;
grant execute on function private.face_keys() to authenticated, service_role;

-- The readable parts of an item (or of a line's copy of one) that its face leaves out and that have no fact of their own:
-- they come once nothing is hidden. The parts named here come by their own rule, or never reach a line.
create function private.late_parts(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select private.visible_part(case when jsonb_typeof(data) = 'object' then data else '{}'::jsonb end) - private.face_keys()
    - array['name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs', 'noticed',
            'unitName', 'pluralName', 'replaces', 'value', 'recharge', 'gmOnly', 'startsUnidentified'];
$$;
revoke execute on function private.late_parts(jsonb) from public, anon;
grant execute on function private.late_parts(jsonb) to authenticated, service_role;

-- As in 20261226000420_fix_1995_face_charges.sql, but from the list of what it may hold.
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
         then jsonb_build_object('charges', '{}'::jsonb) else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'category') = 'string' and private.is_magic(whole, f.d ->> 'category')
         then jsonb_build_object('category', private.face_category(f.d ->> 'category')) else '{}'::jsonb end
  from (
    select coalesce(jsonb_object_agg(v.key, v.value) filter (where v.key = any (private.face_keys())), '{}'::jsonb) as d
    from jsonb_each(private.visible_part(coalesce(whole, '{}'::jsonb))) v
  ) f;
$$;
revoke execute on function private.item_face_data(jsonb) from public, anon;
grant execute on function private.item_face_data(jsonb) to authenticated, service_role;

-- 2. A tell brings `recharge`, and a hide takes it ---------------------------------------------------------------------------

-- As in 20261226000420_fix_1995_face_charges.sql, but for `recharge`.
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
  charges_open boolean := false;
  left_now integer;
  true_category text;
  new_category text;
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
      true_name := coalesce(nullif(btrim(whole ->> 'unitName'), ''), entry.name); -- btrim-ok: copied unchanged from 20261213090000_rc10a_988_item_abilities_hidden.sql.
    end if;
  end if;
  true_category := private.line_true_category(l);
  hidden := private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, true_category, whole);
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
  -- #1995: the count of an unidentified item is the GM's. Where the setting shows charges to their holder, the true name
  -- tells the count too, set or not, so an identified item shows it, or asks its holder for it, as it always did.
  charges_open := coalesce(jsonb_typeof(private.visible_part(whole) -> 'charges') = 'object', false)
    and not private.charges_hidden_for(l.campaign_id, true_category, whole);
  if charges_open and 'name' = any (told) and 'charges' = any (hidden) and not ('charges' = any (told)) then
    told := told || array['charges'];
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
    if total is null and not charges_open then
      raise exception 'Set its charges first, then tell them.';
    end if;
    charges_shown := true;
    left_now := case when total is not null then greatest(total - l.charges_used, 0) end;
  end if;
  -- #1995 (dg-7 before it): a tell of the charges, or of the true name, brings the entry's `charges` back whole. Where
  -- the pack keeps them the GM's (`gmOnly`), a tell of the charges brings the count's unit alone, and the name nothing.
  if jsonb_typeof(whole -> 'charges') = 'object' then
    if jsonb_typeof(private.visible_part(whole) -> 'charges') = 'object' then
      if 'charges' = any (told) or 'name' = any (told) then
        data := data || jsonb_build_object('charges', whole -> 'charges');
      end if;
    elsif 'charges' = any (told) then
      part := jsonb_strip_nulls(jsonb_build_object('unit', whole -> 'charges' -> 'unit', 'units', whole -> 'charges' -> 'units'));
      if part <> '{}'::jsonb then
        data := data || jsonb_build_object('charges',
          (case when jsonb_typeof(data -> 'charges') = 'object' then data -> 'charges' else '{}'::jsonb end) || part);
      end if;
    end if;
  elsif 'charges' = any (told) or 'name' = any (told) then
    -- An entry that is gone, or has no charges any more: the line's own, kept for the GM, come back.
    select jsonb_build_object('charges', s.charges) into part
    from public.inventory_line_secrets s where s.id = l.id and jsonb_typeof(s.charges) = 'object';
    data := data || coalesce(part, '{}'::jsonb);
  end if;
  -- #2047: how it recharges comes the same way, unless the pack keeps it the GM's.
  if ('charges' = any (told) or 'name' = any (told)) and coalesce(private.visible_part(whole) ? 'recharge', false) then
    data := data || jsonb_build_object('recharge', whole -> 'recharge');
  elsif 'charges' = any (told) and whole is null then
    -- An entry that is gone: what the GM kept of it (its name can't be told).
    select jsonb_build_object('recharge', s.kept -> 'recharge') into part
    from public.inventory_line_secrets s where s.id = l.id and s.kept ? 'recharge';
    data := data || coalesce(part, '{}'::jsonb);
  end if;
  new_revealed := l.revealed_fields || array(select t from unnest(told) t where not (t = any (l.revealed_fields)));
  -- A visible field that carries a fact in words (Bonus, Curse…) comes back with its fact (review of #40, finding 4).
  for label in select ff.label from private.fact_fields(whole) ff where ff.fact = any (told) loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  remaining := private.hidden_facts(new_identified, new_revealed, data, l.charges_hidden and not charges_shown, true_category, whole);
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
    -- #2047: so does everything else its face left out.
    if not l.identified or 'name' = any (l.revealed_fields) then
      data := data || private.late_parts(whole);
    end if;
    -- An entry that is gone can't say what else of the item was hidden, so what the line keeps for the GM stays the GM's.
  end if;
  -- MG-4 ⚑ 1 (#1034): the true category once "magic" is told; the face's while it stays hidden. A line whose entry is
  -- gone keeps its own (fix 3: nothing of its magic can be told there, and its truth, kept for the GM, stays the GM's).
  new_category := case when whole is null then l.category else private.shown_category(true_category, remaining) end;
  if data ? 'category' then
    data := data || jsonb_build_object('category', new_category);
  end if;

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    category = new_category,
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

-- As in 20261226000420_fix_1995_face_charges.sql, but for `recharge`.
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
  charges_off boolean := false;
  own_charges jsonb;
  total integer;
  remaining text[];
  powers_left boolean;
  true_category text;
  new_category text;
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
  true_category := private.line_true_category(l);
  -- #1995: where the setting shows charges, the count came with the true name, and goes with it.
  if 'name' = any (hiding) and 'charges' = any (l.revealed_fields) and not ('charges' = any (hiding))
    and jsonb_typeof(private.visible_part(whole) -> 'charges') = 'object' and not private.charges_hidden_for(l.campaign_id, true_category, whole) then
    hiding := hiding || array['charges'];
  end if;
  -- The copy with nothing told: the face, for an item that started unidentified (as private.copy_item_details made
  -- it); else the entry's visible part.
  base := case when not l.identified or 'name' = any (l.revealed_fields) then private.item_face_data(whole) else entry.data end;
  new_revealed := array(select f from unnest(l.revealed_fields) f where not (f = any (hiding)));

  data := l.item_data;
  new_name := l.name;
  new_identified := l.identified;
  if 'name' = any (hiding) then
    new_identified := false;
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
  -- #1995 (dg-7 before it): the item's `charges` came with the charges or the true name; they go once neither is told,
  -- and with them the words of a roll of its dice. A count not set yet is then the GM's to set.
  if jsonb_typeof(data -> 'charges') = 'object' and ('charges' = any (hiding) or 'name' = any (hiding))
    and not ('charges' = any (new_revealed) or 'name' = any (new_revealed)) then
    data := private.untold_value(data, base, array['charges']);
    charges_off := not new_identified;
    -- An entry that has no charges any more: the line still says that its item has some (`charges` of the GM's kept copy).
    -- The line's own are then the only ones there are: kept for the GM too, for a later tell.
    if charges_off and jsonb_typeof(whole -> 'charges') is distinct from 'object' then
      data := data || '{"charges": {}}'::jsonb;
      own_charges := nullif(l.item_data -> 'charges', '{}'::jsonb);
    end if;
    charges_back := charges_back or (charges_off and l.charges_left is null);
  end if;
  -- #2047: how it recharges came the same way, and goes the same way.
  if ('charges' = any (hiding) or 'name' = any (hiding)) and not ('charges' = any (new_revealed) or 'name' = any (new_revealed)) then
    charges_off := charges_off or (data ? 'recharge' and not new_identified);
    data := private.untold_value(data, base, array['recharge']);
  end if;
  -- A count only the line held (its holder rolled it) is kept for the GM, and the roll's words with it.
  if (charges_back and total is null and l.charges_left is not null) or (charges_off and l.last_roll is not null)
    or own_charges is not null then
    -- The empty row is made without a log line, so this change can be undone (a made row can't be); the kept values are a
    -- change of it, logged for the GM, and an Undo takes them off again.
    perform set_config('grimoire.secret_quiet', 'on', true);
    insert into public.inventory_line_secrets (id, campaign_id) values (l.id, l.campaign_id) on conflict (id) do nothing;
    perform set_config('grimoire.secret_quiet', '', true);
    update public.inventory_line_secrets s set
      charges_total = case when charges_back then coalesce(s.charges_total, l.charges_left) else s.charges_total end,
      last_roll = case when charges_off then coalesce(l.last_roll, s.last_roll) else s.last_roll end,
      charges = coalesce(s.charges, own_charges)
    where s.id = l.id;
  end if;
  if charges_off and l.last_roll is not null then
    perform private.hide_charge_roll(l.campaign_id, l.last_roll);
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
  remaining := private.hidden_facts(new_identified, new_revealed, data, l.charges_hidden or charges_back, true_category, whole);
  if cardinality(array_remove(remaining, 'magic')) > 0 then
    foreach label in array array['description', 'source', 'notes'] loop
      data := private.untold_value(data, base, array[label]);
    end loop;
    -- #2047: and everything else its face leaves out (`base` holds it for an item that never was a face).
    for label in select jsonb_object_keys(private.late_parts(data)) loop
      data := private.untold_value(data, base, array[label]);
    end loop;
  end if;
  -- MG-4 ⚑ 1 (#1034): "magic" hidden again puts the face's category back; while it stays told, the true one.
  new_category := private.shown_category(true_category, remaining);
  if data ? 'category' then
    data := data || jsonb_build_object('category', new_category);
  end if;
  -- Fix 3 (finding 1): the face's name with no "appears as" is the word of the category the line shows (the face's while
  -- "magic" is hidden): set when the true name is hidden, and when "magic" is hidden on a line still unidentified whose
  -- name is the true category's word (a name hidden while its spark stayed told).
  if 'name' = any (hiding)
    or (not new_identified and 'magic' = any (hiding)
        and l.name = private.face_name(l.campaign_id, l.appears_as, true_category)) then
    new_name := private.face_name(l.campaign_id, l.appears_as, new_category);
  end if;

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    category = new_category,
    item_data = data,
    revealed_fields = new_revealed,
    charges_hidden = case when charges_back then true else x.charges_hidden end,
    charges_left = case when charges_back then null else x.charges_left end,
    last_roll = case when charges_off then null else x.last_roll end,
    -- The uses counted from the told count, so the GM's total still marks it spent at the right use.
    charges_used = case when charges_back and x.charges_left is not null
                        then greatest(coalesce(total, x.charges_left) - x.charges_left, 0) else x.charges_used end
  where x.id = l.id;
  return cardinality(hiding);
end;
$$;
revoke execute on function public.untell_item(uuid, text[], integer) from public, anon;
grant execute on function public.untell_item(uuid, text[], integer) to authenticated, service_role;

-- 3. A patch on a part the face leaves out is the GM's ----------------------------------------------------------------------

-- As in 20261226000420_fix_1995_face_charges.sql, but every part not on the face's list is a fact of the face.
create or replace function private.patch_touches_face(patch jsonb, whole jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_object_keys(case when jsonb_typeof(patch -> 'change') = 'object' then patch -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (select private.stock_trim(p.path) as path, private.stock_trim(split_part(private.stock_trim(p.path), '.', 1)) as head) k
    where k.head = 'charges' or k.head <> all (private.face_keys())
      or k.path in ('weapon', 'armour', 'fields')
      or k.path ~ '^(weapon|armour)\.(magicBonus|bonusVs)(\.|$)'
      or (k.head = 'fields' and (
        substr(k.path, 8) = any (private.hidden_labels(whole))
        or exists (select 1 from private.fact_fields(whole) ff where k.path = 'fields.' || ff.label or k.path like 'fields.' || ff.label || '.%')))
  );
$$;
revoke execute on function private.patch_touches_face(jsonb, jsonb) from public, anon;
grant execute on function private.patch_touches_face(jsonb, jsonb) to authenticated, service_role;

-- As in 20261226000420_fix_1995_face_charges.sql, plus how it recharges, and the parts that come last.
create or replace function private.patch_told_in(campaign uuid, pack uuid, entry_id text, patch jsonb, whole jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.inventory_lines l
    where l.campaign_id = campaign and l.source_pack_id = pack and l.source_entry_id = entry_id
      and not exists (
        select 1
        from jsonb_object_keys(case when jsonb_typeof(patch -> 'change') = 'object' then patch -> 'change' else '{}'::jsonb end) p(path)
        where private.patch_touches_face(jsonb_build_object('change', jsonb_build_object(p.path, true)), whole)
          and case
            when private.stock_trim(split_part(private.stock_trim(p.path), '.', 1)) in ('name', 'unitName', 'pluralName', 'value') then not l.identified
            -- #1995: a face keeps an empty `charges`, so whether they are told is read from the told facts.
            when private.stock_trim(split_part(private.stock_trim(p.path), '.', 1)) in ('charges', 'recharge') then not (l.identified or 'charges' = any (l.revealed_fields))
            -- #2047: a part its face leaves out comes once nothing is hidden, whether or not the line has it now.
            when private.late_parts(jsonb_build_object(private.stock_trim(split_part(private.stock_trim(p.path), '.', 1)), true)) <> '{}'::jsonb then
              cardinality(array_remove(private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, private.line_true_category(l), whole), 'magic')) > 0
            else l.item_data #> string_to_array(private.stock_trim(p.path), '.') is null
          end)
  );
$$;
revoke execute on function private.patch_told_in(uuid, uuid, text, jsonb, jsonb) from public, anon;
grant execute on function private.patch_told_in(uuid, uuid, text, jsonb, jsonb) to authenticated, service_role;

-- 4. The GM's timed recharges ----------------------------------------------------------------------------------------------

-- loadRecharging (recharging.ts): the item lines that recharge on a timer. As in 20261212120000_st3a_1200_scene_for_gm.sql,
-- but an unidentified line's own `recharge` is read from its entry (else from what is kept for the GM), for the GM alone: the
-- line holds none until it is told. One the pack keeps the GM's is left out, as it always was: no line ever held it.
create or replace function private.gm_scene_part_recharging(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(
    case when jsonb_typeof(l.item_data -> 'recharge') = 'object' then to_jsonb(l)
      else to_jsonb(l) || jsonb_build_object('item_data', l.item_data || jsonb_build_object('recharge', own.recharge)) end), '[]'::jsonb)
  from public.inventory_lines l
  left join lateral (
    select coalesce(
      (select private.visible_part(private.entry_whole(e.id)) -> 'recharge' from public.library_entries e
        where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id),
      (select s.kept -> 'recharge' from public.inventory_line_secrets s where s.id = l.id)) as recharge
    where not l.identified and jsonb_typeof(l.item_data -> 'recharge') is distinct from 'object' and private.is_gm(campaign)
  ) own on true
  where l.campaign_id = campaign
    and (jsonb_typeof(l.item_data -> 'recharge') = 'object' or jsonb_typeof(own.recharge) = 'object');
$$;

create function public.recharging_lines(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when private.is_gm(campaign) then private.gm_scene_part_recharging(campaign) else '[]'::jsonb end;
$$;
revoke execute on function public.recharging_lines(uuid) from public, anon;
grant execute on function public.recharging_lines(uuid) to authenticated, service_role;

-- 5. When an entry goes ----------------------------------------------------------------------------------------------------

-- As in 20261226000420_fix_1995_face_charges.sql, plus, when an entry goes, the parts the face leaves out.
create or replace function private.keep_face_charges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.inventory_line_secrets as s (id, campaign_id, charges, kept)
  select l.id, l.campaign_id, k.charges, k.kept
  from (
    select o.whole -> 'charges' as charges, private.late_parts(o.whole)
      || case when private.visible_part(o.whole) ? 'recharge' then jsonb_build_object('recharge', o.whole -> 'recharge') else '{}'::jsonb end as late
    from (select private.entry_whole(old.id) as whole offset 0) o offset 0
  ) w
  cross join public.inventory_lines l
  join public.campaigns c on c.id = l.campaign_id and c.retired_at is null
  cross join lateral (select
    case when not ('charges' = any (l.revealed_fields)) and l.item_data -> 'charges' = '{}'::jsonb
      and not l.identified and jsonb_typeof(w.charges) = 'object' and w.charges <> '{}'::jsonb then w.charges end as charges,
    -- A line told by name whose late parts still wait keeps for the GM the ones it does not hold.
    nullif(case when tg_op <> 'DELETE' then null when l.identified then w.late - array(select jsonb_object_keys(l.item_data)) else w.late end, '{}'::jsonb) as kept
  ) k
  where l.source_pack_id = old.pack_id and l.source_entry_id = old.pack_entry_id
    and (not l.identified or 'name' = any (l.revealed_fields)) and (k.charges is not null or k.kept is not null)
  on conflict (id) do update set charges = coalesce(excluded.charges, s.charges), kept = coalesce(excluded.kept, s.kept);
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- 6. The Undo of a tell after a recharge ----------------------------------------------------------------------------------

-- As refuse_rolled_untell (20261226000420_fix_1995_face_charges.sql) does for an item with charges of its own: the Undo
-- takes how the item recharges off the line again, but not the words of a recharge by those dice since. It waits for the
-- Undo of that recharge. Another roll of its charges (its category's dice) names nothing of the item and stops nothing.
create trigger refuse_recharged_untell before update on public.inventory_lines
  for each row when (not new.identified and not ('charges' = any (new.revealed_fields)) and new.last_roll is not null
    and old.item_data ? 'recharge' and not (new.item_data ? 'recharge')
    and starts_with(new.last_roll, private.stock_trim(old.item_data #>> '{recharge,amount}') || ' → ')
    and nullif(current_setting('grimoire.reverting', true), '') is not null)
  execute function private.refuse_rolled_untell();

-- 7. Lines and log lines made before this ----------------------------------------------------------------------------------
-- supabase/tests/fix-2047-face-parts.test.ts replays the block from the next line to "The clean-up ends".
-- The clean-up (#2047)
do $cleanup$
begin
  -- What comes off one copy of an item, in the state it had then: the late parts while anything of it was hidden, and how
  -- it recharges while neither its charges nor its name were told. `whole`: its entry, empty when that is gone; what was
  -- hidden is then read from its name and its charges alone.
  create or replace function private.face_cleaned(data jsonb, was_identified boolean, told jsonb, charges_kept boolean, whole jsonb) returns jsonb
  language sql immutable set search_path = '' as $f$
    select data
      - case when not was_identified or (told ? 'name' and cardinality(array_remove(private.hidden_facts(
          was_identified, array(select jsonb_array_elements_text(told)), data, charges_kept, whole ->> 'category', whole), 'magic')) > 0)
        then array(select jsonb_object_keys(private.late_parts(data))) else '{}'::text[] end
      - case when not was_identified and not told ? 'charges' then array['recharge'] else '{}'::text[] end;
  $f$;
  alter table public.inventory_lines disable trigger user;
  -- How a roll of the item's own recharge dice starts ("5d11 → "): from its entry, else from what the GM keeps of it. The
  -- words of any other roll of its charges (its category's dice) say nothing of the item.
  create or replace function private.face_dice(line uuid, pack uuid, entry text) returns text
  language sql stable set search_path = '' as $f$
    select private.stock_trim(coalesce(
      (select private.entry_whole(e.id) #>> '{recharge,amount}' from public.library_entries e
        where e.kind = 'item' and e.pack_id = face_dice.pack and e.pack_entry_id = face_dice.entry),
      (select s.kept #>> '{recharge,amount}' from public.inventory_line_secrets s where s.id = face_dice.line))) || ' → ';
  $f$;
  alter table public.inventory_line_secrets disable trigger user;
  alter table public.rolls disable trigger user;
  -- A line whose entry is gone keeps for the GM what comes off it.
  insert into public.inventory_line_secrets as s (id, campaign_id, kept)
  select l.id, l.campaign_id, k.kept
  from public.inventory_lines l
  cross join lateral (select private.late_parts(l.item_data)
    || case when not l.identified and l.item_data ? 'recharge' then jsonb_build_object('recharge', l.item_data -> 'recharge') else '{}'::jsonb end as kept) k
  where (not l.identified or ('name' = any (l.revealed_fields) and l.charges_hidden)) and k.kept <> '{}'::jsonb
    and not exists (
      select 1 from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = l.campaign_id
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id)
  on conflict (id) do update set kept = excluded.kept where s.kept is null;
  -- The words of a recharge by those dice, on a line whose recharge isn't told: the GM keeps them (#1995 did so where the
  -- item has charges of its own).
  insert into public.inventory_line_secrets as s (id, campaign_id, last_roll)
  select l.id, l.campaign_id, l.last_roll
  from public.inventory_lines l
  where not l.identified and not ('charges' = any (l.revealed_fields)) and l.last_roll is not null
    and starts_with(l.last_roll, private.face_dice(l.id, l.source_pack_id, l.source_entry_id))
  on conflict (id) do update set last_roll = coalesce(s.last_roll, excluded.last_roll);
  -- The log first, while the lines still say what they are. A log line keeps only the columns that changed, so what its
  -- item was then is read from the snapshot, else from the line's history, as in 20261226000420_fix_1995_face_charges.sql.
  with held as (
    select e.id, e.seq, e.target_id, coalesce(l.source_pack_id::text, made.pack) as pack, coalesce(l.source_entry_id, made.entry) as entry,
      -- Charges the GM keeps now, or that were told later, were hidden then unless the log line's own facts say otherwise.
      -- A line that is gone has only its log lines to ask: hidden once, and never told, is hidden.
      coalesce(l.charges_hidden or 'charges' = any (l.revealed_fields), exists (
        select 1 from public.events o
        where o.target_table = 'inventory_lines' and o.target_id = e.target_id
          and (o.before ->> 'charges_hidden' = 'true' or o.after ->> 'charges_hidden' = 'true'))) as charges_kept
    from public.events e
    left join public.inventory_lines l on l.id = e.target_id
    left join lateral (
      select coalesce(o.before, o.after) ->> 'source_pack_id' as pack, coalesce(o.before, o.after) ->> 'source_entry_id' as entry
      from public.events o
      where l.id is null and o.target_table = 'inventory_lines' and o.target_id = e.target_id
        and coalesce(o.before, o.after) ? 'source_entry_id'
      order by o.seq limit 1
    ) made on true
    where e.target_table = 'inventory_lines'
      and (e.before ->> 'last_roll' is not null or e.after ->> 'last_roll' is not null or e.before -> 'item_data' ? 'recharge' or e.after -> 'item_data' ? 'recharge'
        or private.late_parts(e.before -> 'item_data') <> '{}'::jsonb or private.late_parts(e.after -> 'item_data') <> '{}'::jsonb)
  ), state_at as materialized (
    select h.id, h.charges_kept, private.face_dice(h.target_id, h.pack::uuid, h.entry) as dice,
      (select private.entry_whole(x.id) from public.library_entries x
        where x.kind = 'item' and x.pack_id = h.pack::uuid and x.pack_entry_id = h.entry) as whole,
      coalesce(
        (select p.after ->> 'identified' from public.events p
          where p.target_table = 'inventory_lines' and p.target_id = h.target_id and p.seq < h.seq and p.after ? 'identified'
          order by p.seq desc limit 1),
        (select n.before ->> 'identified' from public.events n
          where n.target_table = 'inventory_lines' and n.target_id = h.target_id and n.seq > h.seq and n.before ? 'identified'
          order by n.seq limit 1),
        (select l.identified::text from public.inventory_lines l where l.id = h.target_id),
        'true') as identified,
      coalesce(
        (select p.after -> 'revealed_fields' from public.events p
          where p.target_table = 'inventory_lines' and p.target_id = h.target_id and p.seq < h.seq and p.after ? 'revealed_fields'
          order by p.seq desc limit 1),
        (select n.before -> 'revealed_fields' from public.events n
          where n.target_table = 'inventory_lines' and n.target_id = h.target_id and n.seq > h.seq and n.before ? 'revealed_fields'
          order by n.seq limit 1),
        (select to_jsonb(l.revealed_fields) from public.inventory_lines l where l.id = h.target_id),
        '[]'::jsonb) as told
    from held h
  ), sides as materialized (
    select e.id,
      case when jsonb_typeof(e.before -> 'item_data') = 'object' then jsonb_set(e.before, '{item_data}', private.face_cleaned(
        e.before -> 'item_data', coalesce(e.before ->> 'identified', s.identified)::boolean, coalesce(e.before -> 'revealed_fields', s.told),
        s.charges_kept and not coalesce(e.before -> 'revealed_fields', s.told) ? 'charges', s.whole)) else e.before end as before,
      case when jsonb_typeof(e.after -> 'item_data') = 'object' then jsonb_set(e.after, '{item_data}', private.face_cleaned(
        e.after -> 'item_data', coalesce(e.after ->> 'identified', s.identified)::boolean, coalesce(e.after -> 'revealed_fields', s.told),
        s.charges_kept and not coalesce(e.after -> 'revealed_fields', s.told) ? 'charges', s.whole)) else e.after end as after,
      -- Whether that side holds the words of a recharge by the item's dice, not told then.
      coalesce(starts_with(e.before ->> 'last_roll', s.dice) and coalesce(e.before ->> 'identified', s.identified) = 'false'
        and not coalesce(e.before -> 'revealed_fields', s.told) ? 'charges', false) as before_words,
      coalesce(starts_with(e.after ->> 'last_roll', s.dice) and coalesce(e.after ->> 'identified', s.identified) = 'false'
        and not coalesce(e.after -> 'revealed_fields', s.told) ? 'charges', false) as after_words
    from state_at s join public.events e on e.id = s.id
  ), rolled as (
    -- The roll itself, written on its own ("5d11", 3): the GM's too.
    update public.rolls r set gm_only = true
    from (
      select e.campaign_id, e.before ->> 'last_roll' as words from sides x join public.events e on e.id = x.id where x.before_words
      union
      select e.campaign_id, e.after ->> 'last_roll' from sides x join public.events e on e.id = x.id where x.after_words
    ) w
    where r.campaign_id = w.campaign_id and r.purpose = 'charges' and not r.gm_only and w.words = r.expression || ' → ' || r.result
  )
  -- realtime-ok: only the log lines of items that were unidentified then and carry such a part; a listening device reads
  -- the copy without it, which is the fix.
  update public.events e set before = x.before || case when x.before_words then '{"last_roll": null}'::jsonb else '{}'::jsonb end,
    after = x.after || case when x.after_words then '{"last_roll": null}'::jsonb else '{}'::jsonb end
  from sides x
  where e.id = x.id and (x.before_words or x.after_words or e.before is distinct from x.before or e.after is distinct from x.after);
  -- realtime-ok: only the lines of items still partly hidden; a listening device reads the copy without the part, which is
  -- the fix.
  update public.inventory_lines l set item_data = c.data
  from (
    select x.id, private.face_cleaned(x.item_data, x.identified, to_jsonb(x.revealed_fields), x.charges_hidden, (
      select private.entry_whole(e.id) from public.library_entries e
      where e.kind = 'item' and e.pack_id = x.source_pack_id and e.pack_entry_id = x.source_entry_id)) as data
    from public.inventory_lines x
    where (not x.identified or 'name' = any (x.revealed_fields)) and jsonb_typeof(x.item_data) = 'object'
  ) c
  where l.id = c.id and l.item_data is distinct from c.data;
  -- realtime-ok: only the lines of unidentified items recharged by their own dice; the line without the words is the fix.
  update public.inventory_lines l set last_roll = null
  where not l.identified and not ('charges' = any (l.revealed_fields)) and l.last_roll is not null
    and starts_with(l.last_roll, private.face_dice(l.id, l.source_pack_id, l.source_entry_id));
  drop function private.face_dice(uuid, uuid, text);
  drop function private.face_cleaned(jsonb, boolean, jsonb, boolean, jsonb);
  set constraints all immediate;
  alter table public.inventory_line_secrets enable trigger user;
  alter table public.inventory_lines enable trigger user;
  alter table public.rolls enable trigger user;
  -- A homebrew patch's stored log lines become the GM's when players may not read the patch, as
  -- 20261222121000_fix_1584_log_follows_mask.sql made them: the same question, which now counts a patch on such a part.
  -- realtime-ok: no device listens for a changed log line (watchLog in src/core/events.ts hears new lines only), and only
  -- the lines of homebrew patches players may not read change, once each.
  with patches as (
    select e.campaign_id, e.target_id from public.events e where e.target_table = 'library_entries'
    group by 1, 2
    having bool_or(coalesce(e.after ->> 'kind', e.before ->> 'kind') = 'patch')
      or exists (select 1 from public.library_entries x where x.id = e.target_id and x.kind = 'patch')
  ), once_secret as materialized (
    select distinct e.campaign_id, coalesce(x.pack_entry_id, e.after ->> 'pack_entry_id', e.before ->> 'pack_entry_id') as entry_id
    from public.events e left join public.library_entries x on x.id = e.target_id
    where e.target_table = 'library_entries' and e.audience = 'gm'
      and coalesce(x.kind, e.after ->> 'kind', e.before ->> 'kind') = 'condition'
  ), versions as (
    select p.campaign_id, p.target_id, v.data
    from patches p
    join public.events e on e.campaign_id = p.campaign_id and e.target_id = p.target_id and e.target_table = 'library_entries'
    cross join lateral (values (e.before -> 'data'), (e.after -> 'data')) v(data)
    where jsonb_typeof(v.data) = 'object'
    union
    select p.campaign_id, p.target_id, private.entry_whole(x.id) from patches p join public.library_entries x on x.id = p.target_id
  ), closed as materialized (
    select distinct v.campaign_id, v.target_id
    from versions v left join public.packs home on home.campaign_id = v.campaign_id
    where not private.player_facing_entry('patch', v.data)
      or not private.patch_open_to_all(home.id, v.data)
      or private.patch_names_unknown_target(home.id, v.data)
      or (v.data -> 'match' ->> 'kind' = 'condition' and exists (
        select 1 from once_secret s where s.campaign_id = v.campaign_id and s.entry_id = any (private.patch_ids(v.data))))
  )
  update public.events e set audience = 'gm'
  from closed c
  where e.target_table = 'library_entries' and e.audience <> 'gm' and e.campaign_id = c.campaign_id and e.target_id = c.target_id;
  -- realtime-ok: only the campaigns using such an item that starts unidentified; their devices must fetch its face again.
  perform private.bump_seen_revs(array(
    select distinct cp.campaign_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where private.starts_unidentified(cp.campaign_id, private.entry_whole(e.id))
      and (private.entry_whole(e.id) ? 'recharge' or private.late_parts(private.entry_whole(e.id)) <> '{}'::jsonb or exists (
        select 1
        from public.campaign_packs its
        join public.library_entries patch on patch.pack_id = its.pack_id and patch.kind = 'patch'
        cross join lateral jsonb_object_keys(case when jsonb_typeof(patch.data -> 'change') = 'object' then patch.data -> 'change' else '{}'::jsonb end) k(path)
        where its.campaign_id = cp.campaign_id and private.stock_trim(split_part(private.stock_trim(k.path), '.', 1)) <> all (private.face_keys())))
  ));
end
$cleanup$;
-- The clean-up ends.
