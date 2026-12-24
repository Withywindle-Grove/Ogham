-- Ticket #1995 (hard rule 5; dg-7): an unidentified item's own `charges` stay the GM's until its charges or its true name
-- are told.
--
-- What it changes, plainly.
--   Replaces private.item_face_data: the face of an item that starts unidentified (the line's copy, and a player's read
--     of the library entry) keeps `charges` as an empty block. The GM's and the pack owner's reads of the entry keep all.
--   A new trigger, hide_face_charges, on public.inventory_lines (before insert): the count of such a line is the GM's from
--     its making, in every setting, so its holder reads "Charges: ?" and can use one (dg-7), and the GM is asked for the
--     count. A second one, refuse_rolled_untell (before update): the Undo of a tell waits for the Undo of a count
--     rolled since, which would else stay on the line. A third, empty_undone_charges (before update): the Undo of a tell
--     from before this migration leaves the block empty.
--   Replaces public.tell_item: a tell of the charges, or of the true name, lays the entry's `charges` back on the line.
--     Where the setting shows charges to their holder, the true name tells the count too, set or not.
--   Replaces public.untell_item: the entry's `charges` come off again once neither fact is told, and where the setting
--     shows charges the count goes with the name, as it came. A count only the line held is kept for the GM.
--     The roll of its charges becomes the GM's (a new helper, private.hide_charge_roll).
--     The empty GM-only row it is kept in is made without a log line (the log_change trigger of
--     public.inventory_line_secrets is made again to allow it), so the hide can still be undone.
--   Replaces private.patch_touches_face and private.patch_told_in: a patch on such an item's `charges` is the GM's until
--     they are told.
--   Adds inventory_line_secrets.charges (jsonb, may be empty): the GM-only home of the `charges` of an unidentified line
--     whose setting rules entry is gone, as `value` has one (pp-21), or changed before this ran. Two new triggers, keep_face_charges
--     (before delete) and keep_changed_charges (before update), on public.library_entries copy them there when an entry
--     goes or loses its charges.
--   Cleans lines and log lines made before this, as pp-21 did for the value: the copy of an unidentified line whose
--     charges are not told keeps `charges` as an empty block, and so does each log line's snapshot of such a line. The
--     words of a roll of its charges ("2d7 → 5", the item's own dice) go the same way: off the line to its GM-only part,
--     off its log lines, and the roll itself becomes the GM's. Where the line's entry is gone, or holds other charges or none by
--     now, the line's own are first copied to its GM-only part. A count not set yet becomes the GM's to set. Done quietly: no new log line, no
--     version moved.
--   The stored log lines of a homebrew patch players may not read, a patch on such charges now among them, become the
--     GM's (public.events.audience only), as in 20261222121000_fix_1584_log_follows_mask.sql.
--   One bump of the seen stamp of every campaign using such an item or patch, so a device's pack cache fetches the face
--     again.
-- Drops or renames no table, column or row. The clean-up empties the key `charges` and the words of a charge roll on the
-- stored rows named above only.
--
-- builds on: private.item_face_data from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: public.tell_item from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
-- builds on: public.untell_item from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
-- builds on: private.patch_touches_face from 20261213090000_rc10a_988_item_abilities_hidden.sql
-- builds on: private.patch_told_in from 20261205210000_pp1_value_off_face.sql

-- 1. The face says that it has charges, never which ----------------------------------------------------------------------

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, but `charges` is left empty, where
-- only its `unit` and `units` came off. The empty block says what the holder's screens say ("Charges: ?", dg-7).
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
    select private.visible_part(coalesce(whole, '{}'::jsonb))
      - array['name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs',
              'noticed', 'unitName', 'pluralName', 'replaces', 'value'] as d
  ) f;
$$;
revoke execute on function private.item_face_data(jsonb) from public, anon;
grant execute on function private.item_face_data(jsonb) to authenticated, service_role;

-- The count of a line that starts unidentified with charges is the GM's from its making, whatever the setting says of
-- charges: its holder reads "Charges: ?" and can use one (dg-7). A removed line that an Undo puts back unidentified
-- brings no words of a roll ("2d7 → 5", the item's own dice); the log keeps them for the GM. After copy_item_details and
-- guard_charges, by its name.
create function private.hide_face_charges() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.charges_hidden := new.charges_hidden or new.charges_left is null;
  new.last_roll := null;
  return new;
end;
$$;
revoke execute on function private.hide_face_charges() from public, anon, authenticated;
create trigger hide_face_charges before insert on public.inventory_lines
  for each row when (not new.identified and new.item_data -> 'charges' = '{}'::jsonb and not ('charges' = any (new.revealed_fields)))
  execute function private.hide_face_charges();

-- An Undo of a tell puts back only what the tell changed: a count its holder rolled since, with the item's own dice in
-- its words, would stay on the line. So that Undo waits for the Undo of the roll, as every Undo of an older change does.
create function private.refuse_rolled_untell() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'That''s changed since. Undo the later change first.';
end;
$$;
revoke execute on function private.refuse_rolled_untell() from public, anon, authenticated;
create trigger refuse_rolled_untell before update on public.inventory_lines
  for each row when (not new.identified and new.item_data -> 'charges' = '{}'::jsonb
    and (new.charges_left is not null or new.last_roll is not null)
    and ((new.charges_hidden and not old.charges_hidden)
      -- A tell made before this migration left the count as it was: its Undo is known by the name it takes off. Only a
      -- roll's words stop it, as the count itself was shown before that tell too.
      or (old.identified and new.last_roll is not null and not ('charges' = any (new.revealed_fields))
        and nullif(current_setting('grimoire.reverting', true), '') is not null)))
  execute function private.refuse_rolled_untell();

-- The Undo of a tell made before this migration may put back the name alone, as its log line held no more: the block is
-- then emptied here, and kept for the GM where the entry has none to give back. Before refuse_rolled_untell, by its name.
create function private.empty_undone_charges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.library_entries e
    where e.kind = 'item' and e.pack_id = new.source_pack_id and e.pack_entry_id = new.source_entry_id
      and jsonb_typeof(private.entry_whole(e.id) -> 'charges') = 'object'
  ) then
    perform set_config('grimoire.secret_quiet', 'on', true);
    insert into public.inventory_line_secrets as s (id, campaign_id, charges) values (new.id, new.campaign_id, new.item_data -> 'charges')
      on conflict (id) do update set charges = coalesce(s.charges, excluded.charges);
    perform set_config('grimoire.secret_quiet', '', true);
  end if;
  new.item_data := jsonb_set(new.item_data, '{charges}', '{}'::jsonb);
  new.charges_hidden := new.charges_hidden or new.charges_left is null;
  return new;
end;
$$;
revoke execute on function private.empty_undone_charges() from public, anon, authenticated;
create trigger empty_undone_charges before update on public.inventory_lines
  for each row when (old.identified and not new.identified and not ('charges' = any (new.revealed_fields))
    and jsonb_typeof(new.item_data -> 'charges') = 'object' and new.item_data -> 'charges' <> '{}'::jsonb
    and nullif(current_setting('grimoire.reverting', true), '') is not null)
  execute function private.empty_undone_charges();

-- 2. A tell of the charges, or of the true name, brings them back ----------------------------------------------------------

-- As in 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, but for the charges.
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

-- 3. Hidden again, they go again --------------------------------------------------------------------------------------------

-- A row untell_item makes empty, only to hold what it keeps next (`grimoire.secret_quiet` set), is not logged; every other
-- write to the table is, as before (the assets' log_change is made the same way, 20261218100000).
drop trigger log_change on public.inventory_line_secrets;
create trigger log_change after insert or update or delete on public.inventory_line_secrets
  for each row when (coalesce(current_setting('grimoire.secret_quiet', true), '') = '')
  execute function private.log_change();

-- The roll itself, written on its own ("2d7", 5), becomes the GM's: found by its words, as no roll names its item.
-- Security definer: nobody may change a roll through the API. Only the campaign's GM gets past the check.
create function private.hide_charge_roll(campaign uuid, words text) returns void
language sql security definer set search_path = '' as $$
  update public.rolls r set gm_only = true
  where r.campaign_id = campaign and private.is_gm(campaign) and r.purpose = 'charges' and not r.gm_only
    and words = r.expression || ' → ' || r.result;
$$;
revoke execute on function private.hide_charge_roll(uuid, text) from public, anon;
grant execute on function private.hide_charge_roll(uuid, text) to authenticated, service_role;

-- As in 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, but for the charges.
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

-- 4. A patch on the charges is the GM's ------------------------------------------------------------------------------------

-- As in 20261213090000_rc10a_988_item_abilities_hidden.sql, plus `charges` among the facts of the face, and trimmed as the app
-- trims (private.stock_trim).
create or replace function private.patch_touches_face(patch jsonb, whole jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_object_keys(case when jsonb_typeof(patch -> 'change') = 'object' then patch -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (select private.stock_trim(p.path) as path, private.stock_trim(split_part(private.stock_trim(p.path), '.', 1)) as head) k
    where k.head in ('name', 'bonus', 'cursed', 'properties', 'abilities', 'description', 'source', 'notes', 'appearsAs', 'noticed',
                     'unitName', 'pluralName', 'value', 'charges')
      or k.path in ('weapon', 'armour', 'fields')
      or k.path ~ '^(weapon|armour)\.(magicBonus|bonusVs)(\.|$)'
      or (k.head = 'fields' and (
        substr(k.path, 8) = any (private.hidden_labels(whole))
        or exists (select 1 from private.fact_fields(whole) ff where k.path = 'fields.' || ff.label or k.path like 'fields.' || ff.label || '.%')))
  );
$$;
revoke execute on function private.patch_touches_face(jsonb, jsonb) from public, anon;
grant execute on function private.patch_touches_face(jsonb, jsonb) to authenticated, service_role;

-- As in 20261205210000_pp1_value_off_face.sql, plus `charges`, told with the true name or by themselves, and trimmed as
-- the app trims.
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
            when private.stock_trim(split_part(private.stock_trim(p.path), '.', 1)) = 'charges' then not (l.identified or 'charges' = any (l.revealed_fields))
            else l.item_data #> string_to_array(private.stock_trim(p.path), '.') is null
          end)
  );
$$;
revoke execute on function private.patch_told_in(uuid, uuid, text, jsonb, jsonb) from public, anon;
grant execute on function private.patch_told_in(uuid, uuid, text, jsonb, jsonb) to authenticated, service_role;

-- 5. The GM-only home of the charges of a line whose entry is gone ---------------------------------------------------------

alter table public.inventory_line_secrets add column charges jsonb;

-- When an entry goes (its pack, or a homebrew item, deleted), or a change of it takes its charges away, the unidentified
-- lines made from it keep its charges for the GM alone. Never for a line or a campaign on its way out in the same step,
-- nor for a retired campaign (nothing of it changes any more).
create function private.keep_face_charges() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.inventory_line_secrets as s (id, campaign_id, charges)
  select l.id, l.campaign_id, w.data -> 'charges'
  from (select private.entry_whole(old.id) as data offset 0) w
  cross join public.inventory_lines l
  join public.campaigns c on c.id = l.campaign_id and c.retired_at is null
  where l.source_pack_id = old.pack_id and l.source_entry_id = old.pack_entry_id
    and not l.identified and not ('charges' = any (l.revealed_fields)) and l.item_data -> 'charges' = '{}'::jsonb
    and jsonb_typeof(w.data -> 'charges') = 'object' and w.data -> 'charges' <> '{}'::jsonb
  on conflict (id) do update set charges = excluded.charges;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function private.keep_face_charges() from public, anon, authenticated;
create trigger keep_face_charges before delete on public.library_entries
  for each row when (old.kind = 'item') execute function private.keep_face_charges();
-- Before split_hidden_fields, by its name: the change still holds the parts the pack keeps the GM's.
create trigger keep_changed_charges before update of data on public.library_entries
  for each row when (old.kind = 'item' and new.data is distinct from old.data and jsonb_typeof(new.data -> 'charges') is distinct from 'object')
  execute function private.keep_face_charges();

-- 6. Lines and log lines made before this ----------------------------------------------------------------------------------
-- supabase/tests/fix-1995-face-charges.test.ts replays the block from the next line to "The clean-up ends".
-- The clean-up (#1995)
do $cleanup$
begin
  -- One snapshot of a line without its charges and the words of their roll.
  create or replace function private.without_face_charges(line jsonb) returns jsonb
  language sql immutable set search_path = '' as $f$
    select case when jsonb_typeof(line #> '{item_data,charges}') = 'object' then jsonb_set(line, '{item_data,charges}', '{}'::jsonb) else line end
      || case when line ->> 'last_roll' is not null then '{"last_roll": null}'::jsonb else '{}'::jsonb end;
  $f$;
  alter table public.inventory_lines disable trigger user;
  alter table public.inventory_line_secrets disable trigger user;
  alter table public.rolls disable trigger user;
  -- An unidentified line whose entry is gone, or holds other charges or none by now, keeps its own for the GM alone (a
  -- line never held the entry's `unit` and `units`, so they don't count as a difference).
  insert into public.inventory_line_secrets as s (id, campaign_id, charges)
  select l.id, l.campaign_id, l.item_data -> 'charges'
  from public.inventory_lines l
  where not l.identified and not ('charges' = any (l.revealed_fields))
    and jsonb_typeof(l.item_data -> 'charges') = 'object' and l.item_data -> 'charges' <> '{}'::jsonb
    and not exists (
      select 1 from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = l.campaign_id
      cross join lateral (select private.entry_whole(e.id) -> 'charges' as charges offset 0) w
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id
        and case when jsonb_typeof(w.charges) = 'object' then w.charges - 'unit' - 'units' = (l.item_data -> 'charges') - 'unit' - 'units' else false end)
  on conflict (id) do update set charges = excluded.charges where s.charges is null;
  -- The words of a roll of its charges ("2d7 → 5") hold the item's dice: the GM keeps them.
  insert into public.inventory_line_secrets as s (id, campaign_id, last_roll)
  select l.id, l.campaign_id, l.last_roll
  from public.inventory_lines l
  where not l.identified and not ('charges' = any (l.revealed_fields))
    and jsonb_typeof(l.item_data -> 'charges') = 'object' and l.last_roll is not null
  on conflict (id) do update set last_roll = coalesce(s.last_roll, excluded.last_roll);
  -- The log first, while the lines still say what they are. A log line keeps only the columns that changed, so whether
  -- its line was unidentified, and its charges told, is read from the snapshot, else from the line's history (as in
  -- 20261205230000_pp1_value_log_clean_up.sql): the newest earlier log line that says it, the next later one's "before",
  -- the line as it is now. A gone line whose history never says it was unidentified is left as it is.
  with held as (
    select e.id, e.seq, e.target_id
    from public.events e
    where e.target_table = 'inventory_lines'
      and ((jsonb_typeof(e.before #> '{item_data,charges}') = 'object' and e.before #> '{item_data,charges}' <> '{}'::jsonb)
        or (jsonb_typeof(e.after #> '{item_data,charges}') = 'object' and e.after #> '{item_data,charges}' <> '{}'::jsonb)
        -- The words of a roll, on a line whose item has charges of its own.
        or ((e.before ->> 'last_roll' is not null or e.after ->> 'last_roll' is not null) and (
          exists (select 1 from public.inventory_lines l where l.id = e.target_id and jsonb_typeof(l.item_data -> 'charges') = 'object')
          or exists (
            select 1 from public.events o where o.target_table = 'inventory_lines' and o.target_id = e.target_id
              and (jsonb_typeof(o.before #> '{item_data,charges}') = 'object' or jsonb_typeof(o.after #> '{item_data,charges}') = 'object')))))
  ), state_at as materialized (
    select h.id,
      coalesce(
        (select p.after ->> 'identified' from public.events p
          where p.target_table = 'inventory_lines' and p.target_id = h.target_id and p.seq < h.seq and p.after ? 'identified'
          order by p.seq desc limit 1),
        (select n.before ->> 'identified' from public.events n
          where n.target_table = 'inventory_lines' and n.target_id = h.target_id and n.seq > h.seq and n.before ? 'identified'
          order by n.seq limit 1),
        (select l.identified::text from public.inventory_lines l where l.id = h.target_id)) as identified,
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
    -- Each side of the log line whose line was unidentified then, its charges not told.
    select e.id, e.campaign_id, e.before ->> 'last_roll' as was, e.after ->> 'last_roll' as became,
      e.before is not null and coalesce(e.before ->> 'identified', s.identified) = 'false'
        and not coalesce(e.before -> 'revealed_fields', s.told) ? 'charges' as before_kept,
      e.after is not null and coalesce(e.after ->> 'identified', s.identified) = 'false'
        and not coalesce(e.after -> 'revealed_fields', s.told) ? 'charges' as after_kept
    from state_at s join public.events e on e.id = s.id
  ), rolled as (
    -- The roll itself, written on its own ("2d7", 5): the GM's too.
    update public.rolls r set gm_only = true
    from (
      select x.campaign_id, x.was as words from sides x where x.before_kept and x.was is not null
      union
      select x.campaign_id, x.became from sides x where x.after_kept and x.became is not null
    ) w
    where r.campaign_id = w.campaign_id and r.purpose = 'charges' and not r.gm_only and w.words = r.expression || ' → ' || r.result
  )
  -- realtime-ok: few rows (only the log lines of unidentified items with charges of their own, a handful per campaign at
  -- most); a listening device reads the empty block in them, which is the fix.
  update public.events e set
    before = case when x.before_kept then private.without_face_charges(e.before) else e.before end,
    after = case when x.after_kept then private.without_face_charges(e.after) else e.after end
  from sides x
  where e.id = x.id and (x.before_kept or x.after_kept);
  -- Every unidentified line's copy keeps the block empty until its charges are told.
  -- realtime-ok: few rows (only unidentified items with charges of their own, a handful per campaign at most); a
  -- listening device reads the empty block, which is the fix.
  -- A count not set yet is the GM's to set, as on a line made from now on; one its holder has set stays shown.
  update public.inventory_lines l set item_data = jsonb_set(l.item_data, '{charges}', '{}'::jsonb), last_roll = null,
    charges_hidden = l.charges_hidden or l.charges_left is null
  where not l.identified and not ('charges' = any (l.revealed_fields)) and jsonb_typeof(l.item_data -> 'charges') = 'object';
  drop function private.without_face_charges(jsonb);
  set constraints all immediate;
  alter table public.inventory_line_secrets enable trigger user;
  alter table public.inventory_lines enable trigger user;
  alter table public.rolls enable trigger user;
  -- A homebrew patch's stored log lines become the GM's when players may not read the patch, as
  -- 20261222121000_fix_1584_log_follows_mask.sql made them: the same question, which now counts a patch on such charges.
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
  -- realtime-ok: few campaigns (only those using an item with charges that starts unidentified); their devices must
  -- fetch its face again.
  perform private.bump_seen_revs(array(
    select distinct cp.campaign_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where private.starts_unidentified(cp.campaign_id, private.entry_whole(e.id))
      and (private.entry_whole(e.id) ? 'charges' or exists (
        select 1
        from public.campaign_packs its
        join public.library_entries patch on patch.pack_id = its.pack_id and patch.kind = 'patch'
        cross join lateral jsonb_object_keys(case when jsonb_typeof(patch.data -> 'change') = 'object' then patch.data -> 'change' else '{}'::jsonb end) k(path)
        where its.campaign_id = cp.campaign_id and private.stock_trim(split_part(private.stock_trim(k.path), '.', 1)) = 'charges'))
  ));
end
$cleanup$;
-- The clean-up ends.
