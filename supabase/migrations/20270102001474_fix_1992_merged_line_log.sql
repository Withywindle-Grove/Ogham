-- #1992 (hard rule 5): the log lines of a line that was merged into a stack follow what the GM takes back of that stack.
--
-- What it changes, plainly. When the GM takes back what was told of a stack, no log line about a line merged into that
-- stack gives it to a player. The GM reads every line, and the Undo of that Undo gives the lines back.
--   1. private.undone_at (new): whether a change is undone now, also after an Undo of an Undo of an Undo, and since when.
--   2. private.lines_absorbing: a part whose condition ended, and that went back into its stack, counts as merged too.
--   3. private.gm_only_event: its last question, on an item's log lines, and every question that asks for an Undo now counts
--      the whole chain of Undos. The rest stays as it is.
--   4. private.names_follow: the same for the log lines of the rows that name the item (#1592): used powers and pins, the
--      party's XP, meals. An older line of these three stays with the GM once the name is taken back.
--   5. private.copy_item_details: a line that leaves the stack again by an Undo comes back as the stack stands (#1510), also
--      a part that was split off, and one that joined when its condition ended.
-- What more was told of a stack after the merge, and then taken back, does not close the merged line's older log lines on
-- the item: they never held it.
-- The four functions made again keep their rights. It changes no stored row, no policy and no trigger.
-- Drops, renames and deletes no table, column, row or log line.
--
-- builds on: private.lines_absorbing from 20261223040000_fix_1726_log_read_cost.sql
-- builds on: private.gm_only_event from 20270102001040_fix_1592_hide_everywhere.sql
-- builds on: private.copy_item_details from 20270102001380_batch1_2669_1636_unidentified_items.sql
-- builds on: private.names_follow from 20270102001040_fix_1592_hide_everywhere.sql

-- 1. Whether a change is undone, and what was merged --------------------------------------------------------------------------

-- The place in the log of the last Undo in a change's chain (its Undo, the Undo of that, and so on), when the change is
-- undone now; null when it stands.
create function private.undone_at(change uuid) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  link uuid := change;
  at_seq bigint;
  last_seq bigint;
  undone boolean := false;
begin
  loop
    select r.id, r.seq into link, at_seq from public.events r where r.reverts_event_id = link order by r.seq desc limit 1;
    exit when not found;
    undone := not undone;
    last_seq := at_seq;
  end loop;
  return case when undone then last_seq end;
end;
$$;
revoke execute on function private.undone_at(uuid) from public, anon, authenticated;

create or replace function private.lines_absorbing(line uuid) returns table (line_id uuid)
language plpgsql stable security definer rows 2 set search_path = '' as $$
begin
  return query
  with recursive into_stack(line_id) as (
    select line
    union
    select j.target_id
    from into_stack s
    join public.events d on d.target_id = s.line_id
    join public.events j on j.request_id = d.request_id and j.campaign_id = d.campaign_id
    where d.target_table = 'inventory_lines' and d.after is null and d.request_id is not null
      and j.target_id <> d.target_id and j.actor_user_id is not distinct from d.actor_user_id
      and (
        private.is_join_event(j)
        -- A part whose condition ended goes back into its stack (public.end_condition; #1992).
        or (j.type = 'inventory.endCondition' and j.target_table = 'inventory_lines'
          and j.before ? 'qty' and j.after ? 'qty' and (j.after ->> 'qty')::integer > (j.before ->> 'qty')::integer)
        -- Fix 4 (finding 1): the Undo of the split that made the part.
        or (j.target_table = 'inventory_lines' and j.reverts_event_id is not null
          and j.before ? 'qty' and j.after ? 'qty' and (j.after ->> 'qty')::integer > (j.before ->> 'qty')::integer
          and exists (
            select 1
            from public.events m
            join public.events k on k.request_id = m.request_id and k.campaign_id = m.campaign_id
            where m.id = d.reverts_event_id and m.target_id = d.target_id and m.before is null and m.request_id is not null
              and k.id = j.reverts_event_id and k.target_id = j.target_id))
      )
  )
  select s.line_id from into_stack s;
end;
$$;

-- 2. The log lines of an item ----------------------------------------------------------------------------------------------

create or replace function private.gm_only_event(campaign uuid, event_type text, event_id uuid, reverts uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  line_campaign uuid;
  line_table text;
  line_target uuid;
  line_seq bigint;
  root uuid := reverts;
  above uuid;
  root_type text;
begin
  if private.is_gm(campaign) then
    return false;
  end if;
  if event_type in ('inventory.editLook', 'inventory.untell') then
    return true;
  end if;

  -- A tell that was undone, or that a hide which stands came after.
  if event_type in ('inventory.tell', 'inventory.reveal') and (
    private.undone_at(event_id) is not null
    or exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and private.undone_at(u.id) is null))
  then
    return true;
  end if;

  -- The Undo of one of the four, or an Undo further up its chain.
  while root is not null loop
    select o.type, o.reverts_event_id into root_type, above from public.events o where o.id = root;
    if root_type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell') then
      return true;
    end if;
    root := above;
  end loop;

  -- Fix 3 (finding 2) of PR 1060: on the line, or on any stack it was merged into, a hide that stands after this log
  -- line, or a tell or reveal made before it and undone after it (an Undo of it that stands). Only a log line on an item
  -- that holds its name, its copy or its told charges can be such a line; every other one stops here, but for a line of
  -- the three tables that a hide wrote down (#1592). On a stack, also a tell made before the merge and undone after it
  -- (#1992): the stack's told facts were then the merged line's too. The undone tell is looked for first, so a log with
  -- none looks for no merge.
  select t.campaign_id, t.target_table, t.target_id, t.seq into line_campaign, line_table, line_target, line_seq
  from public.events t
  where t.id = event_id and (
    t.target_table in ('character_play', 'party_xp_lines', 'camp_entries')
    or (t.target_table = 'inventory_lines'
      and (coalesce(t.before, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']
        or coalesce(t.after, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left'])));
  if not found then
    return false;
  end if;
  if line_table <> 'inventory_lines' then
    return exists (select 1 from private.hidden_name_lines h where h.event_id = gm_only_event.event_id);
  end if;
  return exists (
    select 1
    from private.lines_absorbing(line_target) s
    join public.events u on u.target_id = s.line_id
    where u.campaign_id = line_campaign and u.target_table = 'inventory_lines'
      and (
        (u.type = 'inventory.untell' and u.seq > line_seq and private.undone_at(u.id) is null)
        or (u.type in ('inventory.tell', 'inventory.reveal') and private.undone_at(u.id) > line_seq
          and (u.seq < line_seq
            or (s.line_id <> line_target and exists (
              select 1
              from private.lines_absorbing(line_target) m
              join public.events d on d.target_id = m.line_id
              where m.line_id <> s.line_id and d.campaign_id = line_campaign and d.target_table = 'inventory_lines'
                and d.after is null and d.seq > u.seq and d.seq < private.undone_at(u.id)))))));
end;
$$;

-- 3. The log lines of the rows that name it --------------------------------------------------------------------------------

create or replace function private.names_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  hiding boolean := not (old.revealed_fields <@ new.revealed_fields);
  this_event uuid;
  after_seq bigint := 0;
  old_name text := private.stock_trim(old.name);
  new_name text := private.stock_trim(new.name);
  old_powers text[] := private.shown_powers(old.item_data);
  new_powers text[] := private.shown_powers(new.item_data);
  names text[];
  hidden_keys text[] := '{}';
  hidden_powers text[] := '{}';
  pattern text;
  play record;
  power text;
  shown_as text;
  old_key text;
  new_key text;
  uses jsonb;
  pinned jsonb;
  spent_now integer;
  pin_now integer;
  i integer;
  kept private.kept_names;
  part record;
  renamed text;
begin
  -- The Undo of a hide, or of the Undo of a tell: the log lines it closed are the players' again.
  if reverting is not null then
    delete from private.hidden_name_lines h where h.hide_event = reverting;
  end if;
  -- A tell with no hide before it changes no other row.
  if not hiding and reverting is null and not exists (
    select 1 from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.type = 'inventory.untell'
      and new.id in (select a.line_id from private.lines_absorbing(e.target_id) a)
  ) and not exists (
    -- A tell that was undone, and is now told anew.
    select 1 from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.type in ('inventory.tell', 'inventory.reveal')
      and new.id in (select a.line_id from private.lines_absorbing(e.target_id) a)
      and exists (select 1 from public.events r where r.reverts_event_id = e.id)
  ) then
    return null;
  end if;
  if hiding then
    -- The log line of this change: log_change wrote it just before (triggers run in name order).
    select e.id into this_event from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.target_id = new.id
    order by e.seq desc limit 1;
    -- The Undo of a tell closes what was logged since that tell, as private.gm_only_event does on the line itself.
    select e.seq into after_seq from public.events e where e.id = reverting and e.type in ('inventory.tell', 'inventory.reveal');
    after_seq := coalesce(after_seq, 0);
    -- With a line merged into this one (#1992), no older log line is left out: it follows the stack.
    if after_seq > 0 and exists (
      select 1 from public.events d
      where d.campaign_id = new.campaign_id and d.target_table = 'inventory_lines' and d.after is null and d.target_id <> new.id
        and d.request_id is not null
        and exists (
          select 1 from public.events j
          where j.request_id = d.request_id and j.target_table = 'inventory_lines' and j.target_id <> d.target_id
            and j.before ? 'qty' and j.after ? 'qty')
        and new.id in (select a.line_id from private.lines_absorbing(d.target_id) a)
    ) then
      after_seq := 0;
    end if;
  end if;

  perform set_config('grimoire.names_follow', 'on', true);

  if hiding then
    -- The keys that no longer show: a power that stays goes by the new name; a hidden one goes under each name the line
    -- has had (it may have been used before the true name was told).
    select array_agg(distinct private.stock_trim(n.word)) into names
    from (
      select unnest(array[old.name, new.name]) as word
      union all
      select v.word from public.events e cross join lateral (values (e.before ->> 'name'), (e.after ->> 'name')) v(word)
      where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.target_id = new.id
    ) n
    where private.stock_trim(n.word) <> '';
    foreach power in array old_powers loop
      foreach shown_as in array case when power = any (new_powers) then array[old_name] else names end loop
        continue when power = any (new_powers) and shown_as = new_name;
        hidden_keys := hidden_keys || (shown_as || ': ' || power);
        hidden_powers := hidden_powers || power;
      end loop;
    end loop;
    insert into private.hidden_use_keys (line_id, key, campaign_id)
    select new.id, k, new.campaign_id from unnest(hidden_keys) k on conflict do nothing;
  else
    delete from private.hidden_use_keys h
    where h.campaign_id = new.campaign_id
      -- With the true name told, a told power hides under none of the line's names; else under the two that show it.
      and exists (
        select 1 from unnest(new_powers) p
        where h.key in (old_name || ': ' || p, new_name || ': ' || p)
          or ('name' = any (new.revealed_fields) and right(h.key, length(p) + 2) = ': ' || p))
      and new.id in (select a.line_id from private.lines_absorbing(h.line_id) a);
    if old_name <> new_name then
      select coalesce(array_agg(old_name || ': ' || p), '{}'), coalesce(array_agg(p), '{}') into hidden_keys, hidden_powers
      from unnest(old_powers) p where p = any (new_powers);
    end if;
  end if;

  -- Each character's uses and pins.
  for play in select p.actor_id, p.uses_spent, p.pins from public.character_play p where p.campaign_id = new.campaign_id order by p.actor_id for update loop
    uses := play.uses_spent;
    pinned := play.pins;
    for i in 1 .. cardinality(hidden_keys) loop
      old_key := hidden_keys[i];
      power := hidden_powers[i];
      continue when private.key_shown_elsewhere(new, play.actor_id, old_key);
      if hiding then
        insert into private.hidden_name_lines (event_id, hide_event, campaign_id)
        select e.id, this_event, e.campaign_id from public.events e
        where e.campaign_id = new.campaign_id and e.target_table = 'character_play' and e.target_id = play.actor_id and e.seq > after_seq
          and (e.before -> 'uses_spent' ? old_key or e.after -> 'uses_spent' ? old_key
            or e.before -> 'pins' @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', old_key))
            or e.after -> 'pins' @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', old_key)))
        on conflict do nothing;
      end if;
      select x.i - 1 into pin_now from jsonb_array_elements(pinned) with ordinality x(v, i)
      where x.v = jsonb_build_object('kind', 'trait', 'key', old_key);
      continue when not uses ? old_key and pin_now is null;
      spent_now := private.spent_count(uses, old_key);
      uses := uses - old_key;
      -- A key too long for a use or a pin (200 letters, 320 bytes), or for the room left in the row (4,000 bytes), can't
      -- be renamed: it is kept, as a hidden power's. A player can fill the row, and that must not stop the GM's hide.
      new_key := new_name || ': ' || power;
      if power = any (new_powers) and length(new_key) <= 200 and octet_length(new_key) <= 320
        and pg_column_size(uses || jsonb_build_object(new_key, coalesce(spent_now, 0))) <= 4000 then
        if spent_now is not null then
          uses := uses || jsonb_build_object(new_key, greatest(spent_now, private.spent_count(uses, new_key)));
        end if;
        if pin_now is not null then
          pinned := case when pinned @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', new_key))
            then pinned - pin_now else jsonb_set(pinned, array[pin_now::text, 'key'], to_jsonb(new_key)) end;
        end if;
      else
        -- The pin's place is the one it had before this change.
        insert into private.kept_names (campaign_id, line_id, kind, row_id, entry_id, was, spent, pin_at)
        select new.campaign_id, new.id, 'power', play.actor_id, new.library_entry_id, power, spent_now,
          (select x.i - 1 from jsonb_array_elements(play.pins) with ordinality x(v, i)
            where x.v = jsonb_build_object('kind', 'trait', 'key', old_key));
        if pin_now is not null then
          pinned := pinned - pin_now;
        end if;
      end if;
    end loop;

    -- Told again: what was kept of its powers, from this line, one merged into it since, or another copy that the
    -- character holds. The pins in their old order; not twice, and never a 25th (private.valid_pins).
    if not hiding then
      for kept in
        select k.* from private.kept_names k
        where k.campaign_id = new.campaign_id and k.kind = 'power' and k.row_id = play.actor_id and k.was = any (new_powers)
          and length(new_name || ': ' || k.was) <= 200 and octet_length(new_name || ': ' || k.was) <= 320
          and ((k.entry_id = new.library_entry_id and new.actor_id = play.actor_id)
            or new.id in (select a.line_id from private.lines_absorbing(k.line_id) a))
        order by k.pin_at, k.id
      loop
        new_key := new_name || ': ' || kept.was;
        -- No room in the row: it stays kept.
        continue when pg_column_size(uses || jsonb_build_object(new_key, coalesce(kept.spent, 0))) > 4000;
        delete from private.kept_names k where k.id = kept.id;
        if kept.spent is not null then
          uses := uses || jsonb_build_object(new_key, greatest(kept.spent, private.spent_count(uses, new_key)));
        end if;
        if kept.pin_at is not null and jsonb_array_length(pinned) < 24
          and not pinned @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', new_key)) then
          pinned := case when kept.pin_at >= jsonb_array_length(pinned)
            then pinned || jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', new_key))
            else jsonb_insert(pinned, array[kept.pin_at::text], jsonb_build_object('kind', 'trait', 'key', new_key)) end;
        end if;
      end loop;
    end if;
    if uses is distinct from play.uses_spent or pinned is distinct from play.pins then
      update public.character_play p set uses_spent = uses, pins = pinned, updated_at = now() where p.actor_id = play.actor_id;
    end if;
  end loop;

  -- The party XP counted from the line, and what was eaten or burnt of it: by the row's own link to the line, or to one
  -- merged into it since.
  pattern := private.names_pattern(old.name, old.item_data, new.name);
  if hiding and old_name <> new_name and pattern is not null then
    for part in
      select 'party_xp_lines' as kind, l.id, l.what as words
      from public.party_xp_lines l
      where l.campaign_id = new.campaign_id and l.from_kind = 'inventory_line'
        and case when l.from_ref ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(#[0-9]+)?$'
          then new.id in (select a.line_id from private.lines_absorbing(split_part(l.from_ref, '#', 1)::uuid) a) else false end
      union all
      select 'camp_entries', c.id, c.food_name
      from public.camp_entries c
      where c.campaign_id = new.campaign_id and c.line_id is not null
        and new.id in (select a.line_id from private.lines_absorbing(c.line_id) a)
      order by 1, 2
    loop
      insert into private.hidden_name_lines (event_id, hide_event, campaign_id)
      select e.id, this_event, e.campaign_id from public.events e
      where e.campaign_id = new.campaign_id and e.target_table = part.kind and e.target_id = part.id and e.seq > after_seq
        and concat_ws(E'\n', e.before ->> 'what', e.after ->> 'what', e.before ->> 'food_name', e.after ->> 'food_name') ~* pattern
      on conflict do nothing;
      continue when part.words is null or part.words !~* pattern;
      renamed := left(regexp_replace(part.words, pattern, replace(new_name, '\', '\\'), 'gi'), 200);
      insert into private.kept_names (campaign_id, line_id, kind, row_id, was, became)
      values (new.campaign_id, new.id, part.kind, part.id, part.words, renamed);
      if part.kind = 'party_xp_lines' then
        update public.party_xp_lines l set what = renamed, updated_at = now() where l.id = part.id;
      else
        update public.camp_entries c set food_name = renamed, version = c.version + 1, updated_at = now() where c.id = part.id;
      end if;
    end loop;
  elsif not hiding and old_name <> new_name then
    pattern := private.names_pattern(new.name, new.item_data, old.name);
    -- The name is told again: the words as they were, unless the GM wrote others since.
    for kept in
      delete from private.kept_names k
      where k.campaign_id = new.campaign_id and k.kind <> 'power' and k.was ~* pattern
        and new.id in (select a.line_id from private.lines_absorbing(k.line_id) a)
      returning *
    loop
      if kept.kind = 'party_xp_lines' then
        update public.party_xp_lines l set what = kept.was, updated_at = now() where l.id = kept.row_id and l.what = kept.became;
      else
        update public.camp_entries c set food_name = kept.was, version = c.version + 1, updated_at = now() where c.id = kept.row_id and c.food_name = kept.became;
      end if;
    end loop;
  end if;

  perform set_config('grimoire.names_follow', '', true);
  return null;
end;
$$;

-- 4. A merged line made again ---------------------------------------------------------------------------------------------------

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
  -- #1992: a part split off a stack holds no entry's id, so the item's own ids say what it is; and a part goes back into
  -- its stack in one more way, when its condition ends.
  if undoing and new.source_entry_id is not null then
    select l.* into stack
    from public.events gone
    join public.events j on j.campaign_id = gone.campaign_id and j.request_id = gone.request_id
      and j.actor_user_id is not distinct from gone.actor_user_id and j.target_table = 'inventory_lines' and j.target_id <> gone.target_id
      and j.before ? 'qty' and j.after ? 'qty' and (j.after ->> 'qty')::integer > (j.before ->> 'qty')::integer
    join public.inventory_lines l on l.id = j.target_id
      and l.source_entry_id = new.source_entry_id and l.source_pack_id is not distinct from new.source_pack_id
    where gone.id = current_setting('grimoire.reverting', true)::uuid
      and gone.type in ('inventory.move', 'inventory.endCondition')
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
