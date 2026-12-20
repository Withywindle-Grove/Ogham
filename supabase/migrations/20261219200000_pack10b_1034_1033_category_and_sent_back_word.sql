-- Pack 10b database fixes (spec docs/specs/pack-tab-make-give-reveal.md; hard rules 4 and 5).
--   A. MG-4 (#1034), its ⚑ 1, a hard rule 5 leak: a hidden magic item's line kept its true category ("magic-ring") on
--      every reader's copy, so a player who read the raw row could tell it is magic before the GM told "That it's magic".
--   B. MG-3 (#1033), ruling B1: Send back's optional word, read by the line's owner and the GM only.
--   C. Review of PR 1060, finding 2 (hard rule 5): a fact hidden again stayed readable in the line's other log lines.
--
-- What it changes, plainly.
--   A1. Adds private.face_category: a category with its magic word taken off ("magic-ring" → "ring", "misc-magic" →
--       "misc"; "magic" alone → "", no category). A category with no magic word is its own face.
--   A2. Adds private.line_true_category: a line's true category (its entry's, when the line carries that category's
--       face; else the line's own), and private.shown_category: the face while "magic" is among the hidden facts, else
--       the true one.
--   A3. Replaces private.is_magic: an item also counts as magic by its entry's own category (`whole ->> 'category'`),
--       so "That it's magic" stays a fact of a line whose copy carries the face's category.
--   A4. Replaces private.item_face_data: the face of a magic item carries the face's category, so the line's copy made
--       from it and a player's read of the entry through public.campaign_library never name the magic category.
--   A5. Replaces private.copy_item_details: a line made from an entry that starts unidentified and is magic carries the
--       face's category in its `category` column. Its face's name is still read from the true category, as before.
--   A6. Replaces public.tell_item and public.untell_item: the line's category (the column, and `category` in its copy)
--       is the face's while "magic" stays hidden after the change, and the true one once it is told; hiding "magic"
--       again (MG-1c) puts the face's back. The face's name, put back when the true name is hidden again, is still read
--       from the true category. Each step is one update, so its Undo puts back exactly what it changed.
--   A7. Replaces public.edit_item_look: an unidentified line's name with no "appears as" falls back to the true
--       category's singular name, as before (the line's column may now hold the face's category).
--   A8. Adds public.line_true_categories(campaign): the GM's own read of the true category of each line whose copy
--       carries a face's category (none for anyone else), which the GM's device lays over the line.
--   A9. Lines and log lines already in play are left as they are (no stored row is rewritten): see the pull request's ⚑.
--   B1. Adds the table private.sent_back_words (the word, keyed by the decline's log line; its campaign and owner): read
--       by the line's owner and the GM only (read rule below); never written by a device.
--   B2. Adds public.decline_item(line, seen_version, word): the GM only. Removes the line in one step, logged as
--       inventory.decline with its full copy, as the built Decline does; a word (trimmed with private.stock_trim, at most
--       200 letters) is kept in private.sent_back_words under that log line; an empty word keeps none. The line's log
--       lines keep no word. The same request sent again changes nothing twice.
--   B3. Adds public.sent_back_words(campaign): the words the reader may read (their own lines' and, for the GM, all),
--       leaving out a decline that was undone. Undo is the built one: the line comes back with no word.
--   C1. Replaces private.gm_only_event (read by the read rule on public.events): while a hide stands on a line, each
--       earlier log line on that line whose before or after holds its name, its copy or its told charges is the GM's.
-- Read rules that change: one new, "sent back words: the line's owner and the GM read" on private.sent_back_words; and,
-- through private.gm_only_event, a player no longer reads those earlier lines of a line while a hide on it stands.
-- Drops, renames or deletes no table, column or row.
--
-- builds on: private.is_magic from 20261213090000_rc10a_988_item_abilities_hidden.sql
-- builds on: private.item_face_data from 20261213090000_rc10a_988_item_abilities_hidden.sql
-- builds on: private.copy_item_details from 20261122100000_k22_unidentified_face.sql
-- builds on: public.tell_item from 20261213090000_rc10a_988_item_abilities_hidden.sql
-- builds on: public.untell_item from 20261217040000_pack10b_1066_hidden_facts_both_rules.sql
-- builds on: public.edit_item_look from 20261122110000_k22_tell.sql
-- builds on: private.gm_only_event from 20261211000000_mg1_1031_divide_and_hide_again.sql

-- A1, A2. The face's category ----------------------------------------------------------------------------------------------

create function private.face_category(category text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(t.word, '-' order by t.i), '')
  from unnest(string_to_array(coalesce(category, ''), '-')) with ordinality t(word, i)
  where t.word <> '' and t.word <> 'magic';
$$;
revoke execute on function private.face_category(text) from public, anon;
grant execute on function private.face_category(text) to authenticated, service_role;

-- A line's true category: its entry's, when the line carries that category's face; else the line's own (a line told
-- "magic", a plain line, a one-off, a line whose entry is gone).
create function private.line_true_category(l public.inventory_lines) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select x.category
    from (
      select left(coalesce(private.entry_whole(e.id) ->> 'category', ''), 60) as category
      from public.library_entries e
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id
      limit 1
    ) x
    where x.category <> l.category and private.face_category(x.category) = l.category
  ), l.category);
$$;
revoke execute on function private.line_true_category(public.inventory_lines) from public, anon;
grant execute on function private.line_true_category(public.inventory_lines) to authenticated, service_role;

-- The category a line's copy carries: the face's while "magic" is among its hidden facts, else the true one.
create function private.shown_category(true_category text, hidden text[]) returns text
language sql immutable set search_path = '' as $$
  select case when 'magic' = any (coalesce(hidden, '{}')) then private.face_category(true_category) else coalesce(true_category, '') end;
$$;
revoke execute on function private.shown_category(text, text[]) from public, anon;
grant execute on function private.shown_category(text, text[]) to authenticated, service_role;

-- A3. Magic by the entry's own category too ---------------------------------------------------------------------------------

-- As in 20261213090000_rc10a_988_item_abilities_hidden.sql, plus the entry's own category (`whole ->> 'category'`): a line
-- whose copy carries the face's category is still magic by its entry's.
create or replace function private.is_magic(whole jsonb, category text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(category, '') ~ '^magic(-|$)'
    or coalesce(whole ->> 'category', '') ~ '^magic(-|$)'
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

-- A4. The face carries the face's category -----------------------------------------------------------------------------------

-- As in 20261213090000_rc10a_988_item_abilities_hidden.sql, plus: a magic item's face carries its category's face.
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

-- A5. A line made as a magic face carries the face's category ------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus the face's category on a line that starts unidentified and is magic.
create or replace function private.copy_item_details() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  entry public.library_entries;
  whole jsonb;
  whole_number constant text := '^[0-9]+$';
begin
  -- Once made, only the GM changes what a line says about its item (revealing a hidden field to its holder).
  if tg_op = 'UPDATE' and new.item_data is distinct from old.item_data
    and new.library_entry_id is not distinct from old.library_entry_id
    and (select auth.uid()) is not null and not private.is_gm(new.campaign_id) then
    raise exception 'Only the GM can change what an item says about itself.' using errcode = '42501';
  end if;
  if new.library_entry_id is not null
    and (tg_op = 'INSERT' or new.library_entry_id is distinct from old.library_entry_id) then
    select e.* into entry from public.library_entries e where e.id = new.library_entry_id;
    if entry.id is not null then
      -- Only an item, and only from setting rules this campaign uses.
      if entry.kind <> 'item' or not exists (
        select 1 from public.campaign_packs cp where cp.campaign_id = new.campaign_id and cp.pack_id = entry.pack_id
      ) then
        raise exception 'That item isn''t in this campaign''s setting rules.';
      end if;
      new.item_data := entry.data;
      new.name := entry.name;
      new.category := left(coalesce(entry.data ->> 'category', ''), 60);
      new.weight_coin := case when entry.data ->> 'weightCoin' ~ whole_number then (entry.data ->> 'weightCoin')::integer end;
      new.slots := case when entry.data ->> 'slots' ~ whole_number then (entry.data ->> 'slots')::integer end;
      new.stack := case when entry.data ->> 'stack' ~ whole_number and (entry.data ->> 'stack')::integer >= 1 then (entry.data ->> 'stack')::integer else 1 end;
      -- A bundle ("Torches (6)") arrives as its units ("Torch"); its weight is for the whole bundle.
      if entry.data ->> 'bundle' ~ whole_number and (entry.data ->> 'bundle')::integer > 1 then
        new.per_units := (entry.data ->> 'bundle')::integer;
        new.name := coalesce(nullif(trim(entry.data ->> 'unitName'), ''), entry.name);
      end if;
      new.source_pack_id := entry.pack_id;
      new.source_entry_id := entry.pack_entry_id;
      -- K22a: an item that starts unidentified arrives as its face; nothing of its truth is on the line.
      whole := entry.data || coalesce((select s.data from public.library_entry_secrets s where s.id = entry.id), '{}'::jsonb);
      new.revealed_fields := '{}';
      if private.starts_unidentified(new.campaign_id, whole) then
        new.identified := false;
        new.appears_as := left(btrim(coalesce(whole ->> 'appearsAs', '')), 200); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql.
        new.noticed := left(btrim(coalesce(whole ->> 'noticed', '')), 2000); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql.
        new.item_data := private.item_face_data(whole);
        new.name := private.face_name(new.campaign_id, new.appears_as, new.category);
        -- MG-4 ⚑ 1 (#1034): "That it's magic" is hidden, so the line carries the face's category, never the true one.
        if private.is_magic(whole, new.category) then
          new.category := private.face_category(new.category);
        end if;
      else
        new.identified := true;
        new.appears_as := '';
        new.noticed := '';
      end if;
      return new;
    end if;
    -- The entry is gone (its setting rules were updated or deleted): the line keeps the copy it carries. A
    -- player's device never names an entry that isn't there.
    if (select auth.uid()) is not null and not private.is_gm(new.campaign_id)
      and nullif(current_setting('grimoire.reverting', true), '') is null then
      raise exception 'That item isn''t in this campaign''s setting rules.';
    end if;
  end if;
  -- A one-off, or a copy carried over: never anything its own gmOnly list hides.
  new.item_data := private.visible_part(new.item_data);
  if new.library_entry_id is null and tg_op = 'INSERT' and new.source_pack_id is null then
    new.source_entry_id := null;
  end if;
  return new;
end;
$$;

-- A6. The tell, and the hide, move the category with "magic" --------------------------------------------------------------

-- As in 20261213090000_rc10a_988_item_abilities_hidden.sql, plus the line's category: the true one once "magic" is
-- told, the face's while it stays hidden.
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
  -- MG-4 ⚑ 1 (#1034): the true category once "magic" is told; the face's while it stays hidden.
  new_category := private.shown_category(true_category, remaining);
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

-- As in 20261217040000_pack10b_1066_hidden_facts_both_rules.sql, plus the line's category: the face's again once
-- "magic" is hidden (by itself, B5, or with everything), and the face's name read from the true category.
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
  -- The copy with nothing told: the face, for an item that started unidentified (as private.copy_item_details made
  -- it); else the entry's visible part.
  base := case when not l.identified or 'name' = any (l.revealed_fields) then private.item_face_data(whole) else entry.data end;
  new_revealed := array(select f from unnest(l.revealed_fields) f where not (f = any (hiding)));

  data := l.item_data;
  new_name := l.name;
  new_identified := l.identified;
  if 'name' = any (hiding) then
    new_identified := false;
    new_name := private.face_name(l.campaign_id, l.appears_as, true_category);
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

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    category = new_category,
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

-- A7. The look's edit reads the face's name from the true category ---------------------------------------------------

-- As in 20261122110000_k22_tell.sql, with the true category for the name an empty "appears as" falls back to.
create or replace function public.edit_item_look(line uuid, appears_as text, noticed text, seen_version integer default null) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  l public.inventory_lines;
  appears text := left(btrim(coalesce(edit_item_look.appears_as, '')), 200); -- btrim-ok: copied unchanged from 20261122110000_k22_tell.sql.
  notice text := left(btrim(coalesce(edit_item_look.noticed, '')), 2000); -- btrim-ok: copied unchanged from 20261122110000_k22_tell.sql.
begin
  select * into l from public.inventory_lines x where x.id = edit_item_look.line for update;
  if l.id is null or not private.is_gm(l.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> l.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  update public.inventory_lines x set
    appears_as = appears,
    noticed = notice,
    -- While unidentified the name is the face (k22-3: empty falls back to the category's singular name).
    name = case when x.identified then x.name else private.face_name(x.campaign_id, appears, private.line_true_category(l)) end
  where x.id = l.id;
end;
$$;
revoke execute on function public.edit_item_look(uuid, text, text, integer) from public, anon;
grant execute on function public.edit_item_look(uuid, text, text, integer) to authenticated, service_role;

-- A8. The GM's own read of the true category ----------------------------------------------------------------------------

-- The lines of a campaign whose copy carries a face's category, with the true one: the GM's alone (anyone else gets no
-- row). Only a line not identified, or whose true name was told, can carry one.
create function public.line_true_categories(campaign uuid) returns table (line_id uuid, category text)
language sql stable security invoker set search_path = '' as $$
  select l.id, t.category
  from public.inventory_lines l
  cross join lateral (select private.line_true_category(l) as category) t
  where (select private.is_gm(campaign)) and l.campaign_id = campaign
    and (not l.identified or 'name' = any (l.revealed_fields))
    and t.category <> l.category;
$$;
revoke execute on function public.line_true_categories(uuid) from public, anon;
grant execute on function public.line_true_categories(uuid) to authenticated, service_role;

-- B1. Send back's word ---------------------------------------------------------------------------------------------------

create table private.sent_back_words (
  -- The decline's log line (inventory.decline, the line's removal).
  event_id uuid primary key references public.events (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The player of the character that held the line when it was sent back (null: the stash's, or a character no player owns).
  owner_user_id uuid,
  word text not null check (char_length(word) between 1 and 200),
  created_at timestamptz not null default now()
);
create index sent_back_words_campaign_idx on private.sent_back_words (campaign_id);
alter table private.sent_back_words enable row level security;
revoke all on private.sent_back_words from public, anon, authenticated;
grant select on private.sent_back_words to authenticated;
grant select, insert, update, delete on private.sent_back_words to service_role;
create policy "sent back words: the line's owner and the GM read" on private.sent_back_words
  for select to authenticated
  using ((select private.is_gm(campaign_id)) or owner_user_id = (select auth.uid()));

-- Keeps a word under its decline's log line: only for the GM who sent it back, on that log line (made by this request).
create function private.keep_sent_back_word(event uuid, word text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  e public.events;
  owner uuid;
begin
  select * into e from public.events x where x.id = keep_sent_back_word.event;
  if e.id is null or e.type <> 'inventory.decline' or e.target_table <> 'inventory_lines' or e.after is not null
    or e.actor_user_id is distinct from (select auth.uid()) or not private.is_gm(e.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select a.owner_user_id into owner from public.actors a
  where a.id = nullif(e.before ->> 'actor_id', '')::uuid and a.campaign_id = e.campaign_id;
  insert into private.sent_back_words (event_id, campaign_id, owner_user_id, word)
  values (e.id, e.campaign_id, owner, word)
  on conflict (event_id) do nothing;
end;
$$;
revoke execute on function private.keep_sent_back_word(uuid, text) from public, anon;
grant execute on function private.keep_sent_back_word(uuid, text) to authenticated, service_role;

-- B2. Send back, with its word ---------------------------------------------------------------------------------------------

-- The GM sends a line back (B1): it goes in one step, logged as inventory.decline with its full copy (Undo puts it back,
-- public.undoable_deletions); the word, if any, is kept apart (B1 above), never on the line or its log lines.
create function public.decline_item(line uuid, seen_version integer default null, word text default '') returns void
language plpgsql security invoker set search_path = '' as $$
declare
  l public.inventory_lines;
  said text := left(coalesce(private.stock_trim(decline_item.word), ''), 200);
  request text;
  gone uuid;
begin
  select * into l from public.inventory_lines x where x.id = decline_item.line for update;
  if l.id is null then
    -- Sent back already by this same request (a retry): nothing changes twice. Else it went since, or was never theirs.
    request := nullif(private.request_tag() ->> 'requestId', '');
    if request is not null and exists (
      select 1 from public.events e
      where e.target_table = 'inventory_lines' and e.target_id = decline_item.line and e.after is null
        and e.request_id::text = request and e.actor_user_id is not distinct from (select auth.uid())
    ) then
      return;
    end if;
    if exists (select 1 from public.events e where e.target_table = 'inventory_lines' and e.target_id = decline_item.line and e.after is null) then
      raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
    end if;
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not private.is_gm(l.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> l.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  perform set_config('grimoire.event_type', 'inventory.decline', true);
  delete from public.inventory_lines x where x.id = l.id;
  perform set_config('grimoire.event_type', '', true);
  if said <> '' then
    select e.id into gone from public.events e
    where e.campaign_id = l.campaign_id and e.target_table = 'inventory_lines' and e.target_id = l.id and e.after is null
    order by e.seq desc
    limit 1;
    perform private.keep_sent_back_word(gone, said);
  end if;
end;
$$;
revoke execute on function public.decline_item(uuid, integer, text) from public, anon;
grant execute on function public.decline_item(uuid, integer, text) to authenticated, service_role;

-- B3. The words a reader may read ---------------------------------------------------------------------------------------

-- Whether a log line was undone (an Undo of it stands: not itself undone). Reads the log as the database owner.
create function private.event_undone(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events r
    where r.reverts_event_id = event
      and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)
  );
$$;
revoke execute on function private.event_undone(uuid) from public, anon;
grant execute on function private.event_undone(uuid) to authenticated, service_role;

-- The words sent back in a campaign that the reader may read (the read rule above: their own lines', and the GM all),
-- oldest first, leaving out a decline that was undone (the line came back with no word).
create function public.sent_back_words(campaign uuid) returns table (event_id uuid, word text)
language sql stable security invoker set search_path = '' as $$
  select w.event_id, w.word
  from private.sent_back_words w
  where w.campaign_id = campaign and not private.event_undone(w.event_id)
  order by w.created_at, w.event_id;
$$;
revoke execute on function public.sent_back_words(uuid) from public, anon;
grant execute on function public.sent_back_words(uuid) to authenticated, service_role;

-- C. A hide also hides the line's earlier log lines that held what was told ---------------------------------------------
-- As in 20261211000000_mg1_1031_divide_and_hide_again.sql, plus (review of PR 1060, finding 2; hard rule 5): while a hide
-- (inventory.untell) stands on a line, every earlier log line on that same line whose `before` or `after` holds its name,
-- its copy (`item_data`) or its told charges (`charges_left`) is the GM's alone: a removal while told and its Undo (the
-- whole row), a rewrite of the copy (a truth shown on it), a charge used, and a part's own insert line once that part is
-- hidden. Its earlier lines that hold none of the three (a move, a pin) stay the players'.
create or replace function private.gm_only_event(campaign uuid, event_type text, event_id uuid, reverts uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_gm(campaign) and (
    event_type in ('inventory.editLook', 'inventory.untell')
    or (event_type in ('inventory.tell', 'inventory.reveal') and exists (
      select 1 from public.events r
      where r.reverts_event_id = event_id
        and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)))
    or (event_type in ('inventory.tell', 'inventory.reveal') and exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and not exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))
    or (reverts is not null and exists (
      select 1 from public.events o
      where o.id = reverts and (
        o.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')
        or (o.reverts_event_id is not null and exists (
          select 1 from public.events oo
          where oo.id = o.reverts_event_id and oo.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell'))))))
    or exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and t.target_table = 'inventory_lines'
        and (coalesce(t.before, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']
          or coalesce(t.after, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left'])
        and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and not exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)))
  );
$$;
