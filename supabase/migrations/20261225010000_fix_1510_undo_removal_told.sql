-- #1510 (hard rules 4 and 5; Francis, 22 Dec 2026, "Both rules"): the Undo of a removal gives the item back as it was
-- before the removal, what was told of it included; an item hidden again before it was removed comes back hidden.
--
-- The fault: the Undo of a removal puts the line back with an insert (private.undo_restore_drops, private.undo_unjoin),
-- and private.copy_item_details copied the item from the setting rules again on that insert. The told facts and an
-- edited look were lost, so the line read as hidden, while the log's lines of the removal and of its Undo still gave
-- both players the true name, the true category, the powers and the copy.
--
-- What it changes, plainly.
--   private.copy_item_details: on an insert an Undo makes (grimoire.reverting is set), the line keeps the row the log
--   holds. The check before it stays: the entry must be an item of setting rules this campaign uses. A line that a move
--   merged into a stack of the same item comes back as that stack stands now, where the two differ: a tell the GM undid
--   on the stack since is not brought back, also when the setting rules no longer hold the item.
--   Everything else is unchanged, word for word.
-- Read rules that change: none.
-- Drops, renames or deletes no table, column, row or log line. Lines already in play are not touched.
--
-- builds on: private.copy_item_details from 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql

-- As in 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, plus the Undo's insert (#1510).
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
          new.category := private.face_category(new.category);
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
