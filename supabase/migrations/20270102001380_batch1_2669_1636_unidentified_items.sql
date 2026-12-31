-- What a player can tell about an unidentified item (#2669, hard rule 5), and a homebrew item that stayed masked (#1636).
--
-- What it changes, plainly.
--   1. #2669. While "That it's magic" is hidden, a line shows its category without the word "magic". For a thing with
--      attack numbers of its own whose category is then no weapon category, that word told it from a plain weapon. It now
--      shows `weapon`, as an item in `magic-weapon` always did.
--        private.face_category(text, jsonb)          new, beside the old form: reads the item too.
--        private.shown_category(text, text[], jsonb) new, beside the old form: the same.
--        private.item_face_data, private.copy_item_details, public.untell_item, public.join_added_line, private.library_read
--                                                    use it for the category, and for the name of an item with no "appears
--                                                    as" (fix 3: the word of the category it shows); they change in nothing
--                                                    else.
--        private.line_true_category                  finds the true category of a line that shows `weapon` so. A line that
--                                                    still shows the old word is found as before.
--      (public.tell_item needs no change: a tell of any fact tells "magic" too, so it never writes such a word. Nor does
--      public.edit_item_look: it names a line by the category the line has.)
--   2. The stored rows, once, quietly (no new log line, no version moved): each line, in play or thrown away, that still
--      hides such an item from players gets `weapon` in its category and in its copy's, and its name where that is the old
--      category's word; so do its log lines. A line whose magic is told changes in its name alone, where the name is still
--      the old category's word; and so do its log lines from when it was hidden, since an Undo of the tell brings those back. One bump of the seen stamp of each campaign changed
--      or using such an item.
--   3. #1636. private.split_hidden_fields: a save of an entry that takes off everything the pack hid is a change, also
--      when the part players read stays the same; so an item saved without `startsUnidentified` is no longer masked. The
--      trigger runs when a statement writes an entry's data, and no longer when it writes the entry's other columns only (a
--      kept entry marked removed), where the data says nothing about what is hidden.
--      For a later migration that writes library_entries.data: turn this trigger off, as the earlier ones do. Data with
--      nothing hidden in it now removes the hidden part, also when it is the same as before.
-- Drops, renames or deletes no table, column, row or log line. No read rule or grant changes.
--
-- builds on: private.item_face_data from 20261226020620_fix_2047_face_parts.sql
-- builds on: private.copy_item_details from 20261225010000_fix_1510_undo_removal_told.sql
-- builds on: public.join_added_line from 20261219230000_pack10b_fix3b_1034_join_face_word.sql
-- builds on: private.library_read from 20270102000580_text_2505_setting_keeps_marks.sql
-- builds on: public.untell_item from 20261226021541_fix_2157_link_marks_on_lines.sql
-- builds on: private.line_true_category from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql
-- builds on: private.split_hidden_fields from 20261211080000_kg2_968_secret_statuses.sql
-- builds on: private.face_category from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: private.shown_category from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql

-- 1. The category a face shows ------------------------------------------------------------------------------------------

-- The category without its magic word; and `weapon` for a magic thing with a `weapon` block, no `baseId` and another
-- category that is no ammunition: the app reads such a thing as a weapon once its magic is told (isWeaponByKind,
-- src/modules/inventory/packView.ts), so its face says so before. `item`: the parts of it that players may read (a line's
-- own copy, or an entry's readable part). The two word lists are WEAPON_CATEGORY (equipWarnings.ts) and AMMUNITION_CATEGORY
-- (src/core/useWords.ts).
create function private.face_category(category text, item jsonb) returns text
language sql immutable set search_path = '' as $$
  select case
    when coalesce(face_category.category, '') ~ '(^|-)magic(-|$)'
      and jsonb_typeof(item -> 'weapon') = 'object' and jsonb_typeof(item -> 'baseId') is distinct from 'string'
      and f.word <> '' and lower(f.word) !~ '(^|-)weapons?(-|$)'
      and lower(f.word) !~ '(^|-)(ammunition|ammo|arrows?|bolts?|quarrels?|shot|bullets?)(-|$)' then 'weapon'
    else f.word end
  from (select private.face_category(face_category.category) as word) f;
$$;
revoke execute on function private.face_category(text, jsonb) from public, anon;
grant execute on function private.face_category(text, jsonb) to authenticated, service_role;

create function private.shown_category(true_category text, hidden text[], item jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when 'magic' = any (coalesce(hidden, '{}')) then private.face_category(true_category, item) else coalesce(true_category, '') end;
$$;
revoke execute on function private.shown_category(text, text[], jsonb) from public, anon;
grant execute on function private.shown_category(text, text[], jsonb) to authenticated, service_role;

-- As in 20261226020620_fix_2047_face_parts.sql, but for the category, which reads the face's own parts.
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
         then jsonb_build_object('category', private.face_category(f.d ->> 'category', f.d)) else '{}'::jsonb end
  from (
    select coalesce(jsonb_object_agg(v.key, v.value) filter (where v.key = any (private.face_keys())), '{}'::jsonb) as d
    from jsonb_each(private.visible_part(coalesce(whole, '{}'::jsonb))) v
  ) f;
$$;

-- As in 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, with the category that the face shows now beside
-- the one it showed before this migration.
create or replace function private.line_true_category(l public.inventory_lines) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when x.category is not null
      and l.category in (x.category, private.face_category(x.category), private.face_category(x.category, l.item_data)) then x.category
    else coalesce((
      select k.category from private.kept_true_categories k
      where k.pack_id = l.source_pack_id and k.pack_entry_id = l.source_entry_id
        and k.category <> l.category and l.category in (private.face_category(k.category), private.face_category(k.category, l.item_data))
      order by k.created_at, k.category
      limit 1
    ), l.category)
  end
  from (
    select (
      select left(coalesce(private.entry_whole(e.id) ->> 'category', ''), 60)
      from public.library_entries e
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id
      limit 1
    ) as category
  ) x;
$$;

-- As in 20261225010000_fix_1510_undo_removal_told.sql, but for the face's category.
create or replace function private.copy_item_details() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  entry public.library_entries;
  stack public.inventory_lines;
  whole jsonb;
  whole_number constant text := '^[0-9]+$';
  undoing constant boolean := tg_op = 'INSERT' and nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  -- Once made, only the GM changes what a line says about its item (revealing a hidden field to its holder).
  if tg_op = 'UPDATE' and new.item_data is distinct from old.item_data
    and new.library_entry_id is not distinct from old.library_entry_id
    and (select auth.uid()) is not null and not private.is_gm(new.campaign_id) then
    raise exception 'Only the GM can change what an item says about itself.' using errcode = '42501';
  end if;
  -- #1510: a line a move merged into a stack comes back as that stack stands now: what the GM took back on the stack
  -- since (the Undo of its tell) stays taken back, whether or not the setting rules still hold the item. Only the stack
  -- of the same item: another line the same request changed says nothing about this one. A removal that only calls
  -- itself a move comes back the same way; it tells nothing new, since its player already reads that item on the stack.
  if undoing and new.library_entry_id is not null then
    select l.* into stack
    from public.events gone
    join public.events j on j.campaign_id = gone.campaign_id and j.request_id = gone.request_id
      and j.actor_user_id is not distinct from gone.actor_user_id and private.is_join_event(j)
    join public.inventory_lines l on l.id = j.target_id
      and l.source_entry_id = new.source_entry_id and l.source_pack_id is not distinct from new.source_pack_id
    where gone.id = current_setting('grimoire.reverting', true)::uuid and gone.type = 'inventory.move'
      and gone.target_id = new.id and gone.after is null
    limit 1;
    if stack.id is not null and not private.same_face(new, stack) then
      new.name := stack.name;
      new.category := stack.category;
      new.item_data := stack.item_data;
      new.identified := stack.identified;
      new.appears_as := stack.appears_as;
      new.noticed := stack.noticed;
      new.revealed_fields := stack.revealed_fields;
    end if;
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
      -- #1510: an Undo makes a removed line again. It keeps the row it was given (the log's, or the stack's look above),
      -- what was told included, so the line and the log's lines about it say the same.
      if undoing then
        return new;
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
        -- MG-4 ⚑ 1 (#1034): "That it's magic" is hidden, so the line carries the face's category, never the true one;
        -- its name with no "appears as" is then the face's word, never the true category's (fix 3, finding 1).
        if private.is_magic(whole, new.category) then
          new.category := private.face_category(new.category, new.item_data);
        end if;
        new.name := private.face_name(new.campaign_id, new.appears_as, new.category);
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

-- As in 20261226021541_fix_2157_link_marks_on_lines.sql, but for the face's category.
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
    hiding := array(select distinct f from unnest(l.revealed_fields) f
      where private.player_link_text(f, '{}') in (select private.player_link_text(a, '{}') from unnest(facts) a));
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
        where ('power:' || (w.i - 1)) = any (hiding) and private.player_link_marks(w.v, '{}') = private.player_link_marks(p.v, '{}'))));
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
        where ('ability:' || (w.i - 1)) = any (hiding) and private.player_link_marks(w.v, '{}') = private.player_link_marks(a.v, '{}'))));
    if data -> 'abilities' = '[]'::jsonb and not (base ? 'abilities') then
      data := data - 'abilities';
    end if;
  end if;
  -- By the label's plain words: on a line from before, the field's own label and the told fact may differ in a mark.
  for label in
    select substr(h, 8) from unnest(hiding) h where h like 'fields.%'
    union
    select k from jsonb_object_keys(case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end) k
    where exists (select 1 from unnest(hiding) h where h like 'fields.%'
      and private.player_link_text(substr(h, 8), '{}') = private.player_link_text(k, '{}'))
  loop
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
  new_category := private.shown_category(true_category, remaining, data);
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

-- As in 20261219230000_pack10b_fix3b_1034_join_face_word.sql, but for the category that names the face.
create or replace function public.join_added_line(
  campaign uuid, actor uuid, location uuid, container uuid, entry uuid, how_many integer, made_id uuid,
  how_got text default 'found', cost text default '', note text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  done boolean;
  joined uuid;
  item public.library_entries;
  item_name text;
  item_stack integer;
  target public.inventory_lines;
  whole jsonb;
  added public.inventory_lines;
begin
  select r.done, r.line into done, joined from private.request_join_done() r;
  if done then
    return joined;
  end if;
  if how_many is null or how_many < 1 or entry is null
    or coalesce(how_got, '') not in ('bought', 'found', 'given')
    or (how_got = 'given' and not private.is_gm(campaign))
    or exists (select 1 from public.inventory_lines l where l.id = made_id)
    or not private.may_change_carrier(campaign, actor, location) then
    return null;
  end if;
  select e.* into item from public.library_entries e where e.id = entry;
  if item.id is null or item.kind <> 'item' or (item.data ? 'charges')
    or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = item.pack_id) then
    return null;
  end if;
  -- As private.copy_item_details names and counts the new line.
  item_name := item.name;
  if item.data ->> 'bundle' ~ '^[0-9]+$' and (item.data ->> 'bundle')::integer > 1 then
    item_name := coalesce(nullif(trim(item.data ->> 'unitName'), ''), item.name);
  end if;
  item_stack := case when item.data ->> 'stack' ~ '^[0-9]+$' then (item.data ->> 'stack')::integer else 1 end;
  -- Only a thing carried in numbers joins (sw-10): several to a slot (07's stack) or sold in a bundle (07's bundle).
  if item_stack <= 1 and not (item.data ->> 'bundle' ~ '^[0-9]+$' and (item.data ->> 'bundle')::integer > 1) then
    return null;
  end if;
  -- The line it would make, as private.copy_item_details would make it (K22a): its face when it starts unidentified.
  whole := item.data || coalesce((select s.data from public.library_entry_secrets s where s.id = item.id), '{}'::jsonb);
  added.source_pack_id := item.pack_id;
  added.source_entry_id := item.pack_entry_id;
  added.revealed_fields := '{}';
  if private.starts_unidentified(campaign, whole) then
    added.identified := false;
    added.appears_as := left(btrim(coalesce(whole ->> 'appearsAs', '')), 200); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql (as private.copy_item_details trims the same words).
    added.noticed := left(btrim(coalesce(whole ->> 'noticed', '')), 2000); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql (as private.copy_item_details trims the same words).
    -- Fix 3b: named as the line is made (fix 3), by the word of the category its face shows: the face's while it is magic.
    item_name := private.face_name(campaign, added.appears_as, case
      when private.is_magic(whole, left(coalesce(item.data ->> 'category', ''), 60))
        then private.face_category(left(coalesce(item.data ->> 'category', ''), 60), private.item_face_data(whole))
      else left(coalesce(item.data ->> 'category', ''), 60) end);
  else
    added.identified := true;
    added.appears_as := '';
    added.noticed := '';
  end if;
  select l.* into target from public.inventory_lines l
  where l.campaign_id = campaign and l.actor_id is not distinct from actor and l.location_id is not distinct from location
    and l.container_line_id is not distinct from container
    and private.same_stack_name(l.name, item_name)
    and (l.stack > 1 or l.per_units > 1)
    and private.stack_joinable(l)
    and private.same_face(l, added)
    -- A character still waiting for approval keeps its lines apart: creation's records count what each pick added.
    and (actor is null or exists (select 1 from public.actors a where a.id = actor and a.approval = 'approved'))
  order by l.created_at, l.id
  limit 1
  for update;
  if target.id is null then
    return null;
  end if;
  perform set_config('grimoire.event_reason', jsonb_build_object('join', jsonb_build_object(
    'howGot', how_got,
    'cost', case when how_got = 'bought' then left(btrim(coalesce(cost, '')), 100) else '' end, -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql.
    'note', left(btrim(coalesce(note, '')), 300)))::text, true); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql.
  update public.inventory_lines l set qty = target.qty + how_many where l.id = target.id;
  perform set_config('grimoire.event_reason', '', true);
  return target.id;
end;
$$;

-- As in 20270102000580_text_2505_setting_keeps_marks.sql, but for the category that names the face.
create or replace function private.library_read(campaign uuid, packs uuid[], after_id uuid, page_size integer)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with by_entry as materialized (
    -- The kinds whose answer reads the entry's data, so they are asked about entry by entry (keep pack gaps KG-2: a
    -- condition's gmOnly list). A kind whose answer comes to read its data joins this list.
    select b.kind from (values ('patch'), ('condition')) b(kind)
  ), open_items as materialized (
    select o.item
    from private.items_open_in(campaign) o(item)
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), kinds as materialized (
    -- The kinds of the packs read, once (materialized: kept apart, so the next step runs once per kind).
    select distinct e.kind
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign and (packs is null or cp.pack_id = any (packs))
  ), facing as materialized (
    -- The kinds a player may read, asked once per kind: for every kind but those of `by_entry`,
    -- private.player_facing_entry's answer depends on the kind alone.
    select k.kind from kinds k
    where k.kind not in (select b.kind from by_entry b) and private.player_facing_entry(k.kind, null)
  ), masking as materialized (
    select private.unidentified_categories(campaign) as categories
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), marks as materialized (
    -- For a player: the categories that start unidentified, once for each campaign that holds one of the packs read (this
    -- one first), for the rule changes below. No more lists than there are rule changes on items to ask with; a campaign
    -- left out is asked there.
    select jsonb_object_agg(h.campaign_id, to_jsonb(case when h.campaign_id = campaign then (select m.categories from masking m)
      else private.unidentified_categories(h.campaign_id) end)) as lists
    from (
      select held.campaign_id
      from (
        select distinct cp.campaign_id
        from public.campaign_packs mine
        join public.campaign_packs cp on cp.pack_id = mine.pack_id
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
      ) held
      where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
      order by held.campaign_id <> campaign, held.campaign_id
      limit (
        select count(*)
        from public.campaign_packs mine
        join public.library_entries p on p.pack_id = mine.pack_id and p.kind = 'patch'
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
          and p.data -> 'match' ->> 'kind' = 'item'
      )
    ) h
  ), rows_read as materialized (
    select e.id, e.pack_id, e.kind, e.pack_entry_id, e.name, e.data, e.removed
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (select private.is_member(campaign))
      and (packs is null or cp.pack_id = any (packs))
      and (after_id is null or e.id > after_id)
      and (
        (select private.is_gm(campaign))
        or (case when e.kind in (select b.kind from by_entry b) then private.player_facing_entry(e.kind, e.data)
              else e.kind in (select f.kind from facing f) end
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data, (select k.lists from marks k))
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
        -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
        or (e.kind = 'gmReferencePanel' and private.panel_open_to_players(e.data))
      )
    order by e.id
    -- null: every row (the rules read); public.campaign_library holds its own page to 1 to 1,000.
    limit page_size
  ), linked as materialized (
    -- The entries with a link mark, through the index library_entries_with_links. Only for a player, as `masking`.
    select e.id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (packs is null or cp.pack_id = any (packs))
      and e.data::text ~ '\[\[[A-Za-z]+:'
      and exists (select 1 from masking)
  ), open_links as materialized (
    -- What the rows' marks name that a player may open: asked once for the whole read.
    select private.links_open_to_players(campaign,
      (select array_agg(distinct t.target) from rows_read r cross join lateral unnest(private.link_targets(r.data::text)) t(target)
       where r.id in (select k.id from linked k)),
      (select array_agg(o.item) from open_items o)) as targets
    where exists (select 1 from linked)
  ), faces as materialized (
    -- The unidentified items among the rows, for a player: the whole entry its face is made of, put together once for
    -- each item (`offset 0` keeps the planner from writing it out again at each use).
    select w.id, w.whole,
      -- The category the face shows: its magic word taken off while the item is magic, as private.item_face_data does.
      case when private.is_magic(w.whole, w.category) then private.face_category(w.category, private.item_face_data(w.whole)) else w.category end as name_category
    from masking m
    cross join lateral (
      select r.id, r.data ->> 'category' as category, r.data || coalesce(s.data, '{}'::jsonb) as whole
      from rows_read r
      left join public.library_entry_secrets s on s.id = r.id
      where r.kind = 'item'
      offset 0
    ) w
    where private.is_masked(w.whole, m.categories)
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    -- Each category read and its face (fix 3: a hidden magic item is named by its face's word; #2669: that can be `weapon`).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (
      select distinct x.category
      from rows_read r
      cross join lateral (values (r.data ->> 'category'), (private.face_category(r.data ->> 'category')), ('weapon')) x(category)
      where r.kind = 'item'
    ) c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else the word of the category its face shows (the face's
    -- of a magic item, fix 3). A player reads a name as plain words (#2103).
    case when f.id is not null then left(private.player_link_text(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from f.name_category)), '{}'), 200)
         when strpos(r.name, '[[') > 0 and exists (select 1 from masking) then private.player_link_text(r.name, '{}')
         else r.name end,
    case when f.id is not null then private.player_link_marks(private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed')), '{}')
         when r.id in (select k.id from linked k) then private.player_marked_data(r.data, (select l.targets from open_links l))
         else r.data end,
    r.removed
  from rows_read r
  left join faces f on f.id = r.id
  order by r.id;
$$;

-- 2. The stored rows ----------------------------------------------------------------------------------------------------
-- supabase/tests/batch1-2669-face-weapon.test.ts replays the block from the next line to "The rewrite ends".
-- The rewrite (#2669)
do $rewrite$
declare
  touched uuid[];
  logged uuid[];
begin
  -- A snapshot of a line (a whole row, or what one change changed) with the old category put as `weapon`, and a name that is
  -- the old category's word as the new one's. Where it shows "magic" told, the name alone; an identified item only where its
  -- true name is what was told ("magic" hidden again). `look`: the line's "appears as", for a snapshot that does not hold it.
  create or replace function pg_temp.batch1_face(s jsonb, old_face text, old_word text, new_word text, look text) returns jsonb
  language sql immutable as $face$
    select case
      when jsonb_typeof(s) is distinct from 'object' then s
      when s ->> 'identified' = 'true' and not coalesce((s -> 'revealed_fields') ? 'name', false) then s
      when jsonb_typeof(s -> 'revealed_fields') = 'array' and (s -> 'revealed_fields') ? 'magic' then
        s || case when s ->> 'name' = old_word and s ->> 'identified' = 'false' and coalesce(s ->> 'appears_as', look) = ''
                  then jsonb_build_object('name', new_word) else '{}'::jsonb end
      else s
        || case when s ->> 'category' = old_face then '{"category": "weapon"}'::jsonb else '{}'::jsonb end
        || case when jsonb_typeof(s -> 'item_data') = 'object' and s #>> '{item_data,category}' = old_face
                then jsonb_build_object('item_data', (s -> 'item_data') || '{"category": "weapon"}'::jsonb) else '{}'::jsonb end
        || case when s ->> 'name' = old_word and s ->> 'identified' is distinct from 'true' and coalesce(s ->> 'appears_as', look) = ''
                then jsonb_build_object('name', new_word) else '{}'::jsonb end
    end
  $face$;

  -- The lines: in play, or thrown away (their last removal's snapshot, the whole row). `covered`: its magic is hidden from
  -- players now, under the old word. Else its magic is told, and only its name and its old log lines may hold the old word.
  create temporary table batch1_lines (id uuid primary key, covered boolean, old_face text, old_word text, new_word text, look text);
  insert into batch1_lines
  select h.id, v.covered, t.old_face, private.face_name(h.campaign_id, '', t.old_face), private.face_name(h.campaign_id, '', 'weapon'), coalesce(h.appears_as, '')
  from (
    select l.* from public.inventory_lines l
    union all
    select r.* from (
      select distinct on (e.target_id) e.before
      from public.events e
      where e.target_table = 'inventory_lines' and e.after is null and jsonb_typeof(e.before) = 'object'
        and not exists (select 1 from public.inventory_lines l where l.id = e.target_id)
      order by e.target_id, e.seq desc
    ) g
    cross join lateral jsonb_populate_record(null::public.inventory_lines, g.before) r
  ) h
  cross join lateral (select (not h.identified or 'name' = any (h.revealed_fields)) and not ('magic' = any (h.revealed_fields)) as covered) v
  cross join lateral (select private.line_true_category(h::public.inventory_lines) as category offset 0) c
  cross join lateral (select private.face_category(c.category) as old_face) t
  where jsonb_typeof(h.item_data -> 'weapon') = 'object'
    and private.face_category(c.category, h.item_data) <> t.old_face
    and h.category = case when v.covered then t.old_face else c.category end;

  alter table public.inventory_lines disable trigger user;
  with changed as (
    update public.inventory_lines l set
      category = 'weapon',
      item_data = case when l.item_data ->> 'category' = b.old_face then l.item_data || '{"category": "weapon"}'::jsonb else l.item_data end,
      name = case when not l.identified and l.appears_as = '' and l.name = b.old_word then b.new_word else l.name end
    from batch1_lines b
    where l.id = b.id and b.covered and l.category = b.old_face and not ('magic' = any (l.revealed_fields))
    returning l.campaign_id
  )
  select coalesce(array_agg(distinct c.campaign_id), '{}') into touched from changed c;
  -- A line told, still without its true name: a tell of its magic does not name it anew, and an Undo of that tell would
  -- show the old word beside `weapon`.
  with changed as (
    update public.inventory_lines l set name = b.new_word
    from batch1_lines b
    where l.id = b.id and not b.covered and not l.identified and l.appears_as = '' and l.name = b.old_word and b.old_word <> b.new_word
    returning l.campaign_id
  )
  select touched || coalesce(array_agg(distinct c.campaign_id), '{}') into touched from changed c;
  -- realtime-ok: few rows (only the log lines of hidden magic weapons filed under another kind, a handful per campaign at most); a listening device reads the face in them, which is what it should hold.
  with fixed as (
    select e.id, pg_temp.batch1_face(e.before, b.old_face, b.old_word, b.new_word, b.look) as before,
      pg_temp.batch1_face(e.after, b.old_face, b.old_word, b.new_word, b.look) as after
    from public.events e
    join batch1_lines b on e.target_id = b.id
    where e.target_table = 'inventory_lines'
  ), changed as (
    update public.events e set before = f.before, after = f.after
    from fixed f
    where e.id = f.id and (e.before is distinct from f.before or e.after is distinct from f.after)
    returning e.campaign_id
  )
  select coalesce(array_agg(distinct c.campaign_id), '{}') into logged from changed c;
  set constraints all immediate;
  alter table public.inventory_lines enable trigger user;

  -- Devices that stored the lines, or the face of such an item, read them again.
  touched := array(
    select unnest(touched)
    union
    select unnest(logged)
    union
    select distinct cp.campaign_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where jsonb_typeof(e.data -> 'weapon') = 'object'
      and private.face_category(e.data ->> 'category', e.data) <> private.face_category(e.data ->> 'category')
      and private.starts_unidentified(cp.campaign_id, private.entry_whole(e.id))
  );
  -- realtime-ok: few campaigns (only those with such an item); their devices must fetch its face once (#2669).
  perform private.bump_seen_revs(touched);
  drop table batch1_lines;
  drop function pg_temp.batch1_face(jsonb, text, text, text, text);
end
$rewrite$;
-- The rewrite ends.

-- 3. A save that takes off everything the pack hid (#1636) --------------------------------------------------------------

-- As in 20261211080000_kg2_968_secret_statuses.sql, but for the last branch: the whole entry is written and nothing of it is
-- hidden, so what was hidden before goes, whether or not the readable part changes. An Undo writes the readable part back
-- alone, so there the hidden part stays.
create or replace function private.split_hidden_fields() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hidden jsonb;
  keys text[] := private.hidden_keys(new.kind, new.data);
begin
  -- An import's insert that meets an existing entry becomes an update (on conflict): that update splits it.
  if tg_op = 'INSERT' and exists (
    select 1 from public.library_entries x
    where x.pack_id = new.pack_id and x.kind = new.kind and x.pack_entry_id = new.pack_entry_id
  ) then
    return new;
  end if;
  if tg_op = 'UPDATE' and private.secret_condition(new.kind, new.data)
    and (new.data is not distinct from old.data or nullif(current_setting('grimoire.reverting', true), '') is not null) then
    return new;
  end if;
  if cardinality(keys) > 0 or jsonb_typeof(new.data -> 'gmOnly') = 'array' then
    select (case when new.data ? 'gmOnly' then jsonb_build_object('gmOnly', new.data -> 'gmOnly') else '{}'::jsonb end)
        || coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into hidden
      from jsonb_each(new.data) e
      where e.key = any (keys);
    if cardinality(private.one_hidden_labels(new.data)) > 0 and not ('fields' = any (keys)) then
      hidden := hidden || jsonb_build_object('fields', new.data -> 'fields');
    end if;
    -- KG-2: a secret condition's readable part keeps its gmOnly list.
    new.data := private.visible_of(new.kind, new.data)
      || case when private.secret_condition(new.kind, new.data) then jsonb_build_object('gmOnly', new.data -> 'gmOnly') else '{}'::jsonb end;
    insert into public.library_entry_secrets as s (id, pack_id, data) values (new.id, new.pack_id, hidden)
      on conflict (id) do update set data = excluded.data where s.data is distinct from excluded.data;
  elsif tg_op = 'UPDATE'
    and nullif(current_setting('grimoire.reverting', true), '') is null then
    delete from public.library_entry_secrets s where s.id = new.id;
  end if;
  return new;
end;
$$;

-- `of data`: only a statement that writes the data says what is hidden.
create or replace trigger split_hidden_fields before insert or update of data on public.library_entries
  for each row execute function private.split_hidden_fields();
