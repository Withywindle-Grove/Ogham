-- Pack 10b fix round 3 (second delta review of PR 1060, findings 1 and 2; spec docs/specs/pack-tab-make-give-reveal.md;
-- hard rules 4 and 5; Francis's ruling (a) of 2026-12-20, with his 2026-12-19 answers: rewrite the stored rows, yes; a
-- category that is only "magic" shows no word).
--   Finding 1: a hidden magic item still named its magic category to a player. With no "appears as" its name was the
--     true category's word ("Wand of power"), at its making, at a hide, at the look's edit and in the player's read of
--     the entry; a category whose magic word is not first ("misc-magic") was not counted magic; and a line whose
--     setting entry is gone kept its true category on its row, its copy and its log lines.
--   Finding 2: private.gm_only_event left a tell the GM undid (rather than hid), and the lines of a part merged back
--     into a stack, readable by the players.
--
-- What it changes, plainly.
--   1a. private.is_magic: a magic category has "magic" as any of its words, `(^|-)magic(-|$)`, the app's rule
--       (src/modules/inventory/packView.ts; isMagicItem in src/modules/inventory/hiddenFacts.ts changes with it).
--   1b. The face's name with no "appears as" is the word of the category the line shows (the face's while "magic" is
--       hidden; "magic" alone shows none, so the word is "Item"): private.copy_item_details (a line made),
--       public.untell_item (the true name hidden, or "magic" hidden on an unidentified line named by its true
--       category's word), public.edit_item_look (the line's own category, which is the one it shows) and
--       private.library_read (a player's read of an entry that starts unidentified).
--   1c. Adds the table private.kept_true_categories, the GM's alone (no read rule, no grant but the database's own; read
--       only through private.line_true_category, which public.line_true_categories gives the GM alone): a setting
--       entry's true magic category, kept when the entry is deleted or its category changes (a new trigger on
--       public.library_entries), and kept once below for each line whose entry is already gone. private.
--       line_true_category reads it when the entry is gone or no longer carries the line's category.
--       public.tell_item leaves the category of a line whose entry is gone as it is (nothing of it can be told there).
--   1d. Rewrites once, quietly (no new log line, no version moved), the stored rows that still name a hidden magic
--       item's category to a player (ruling (a)): each line in play or thrown away whose "magic" is hidden, its entry
--       there (read by the new rule, so "misc-magic" too) or gone. Its `category` column and the `category` in its
--       copy become the face's; a name that is the true category's word (no "appears as", not identified) becomes the
--       face's word; each of its log lines' snapshots likewise, except a snapshot that shows "magic" told then (its
--       true category was right). The true category of a line whose entry is gone is kept first (1c). One bump of the
--       seen stamp of each campaign touched, or using an item that starts unidentified in a magic category.
--   2.  private.gm_only_event: a log line on a line that holds its name, its copy or its told charges is the GM's while
--       a hide stands after it (as before) or while a tell or reveal made before it is undone after it (new), on that
--       line or on any stack it was merged into (new: private.lines_absorbing follows a whole line moved onto a stack,
--       its removal and the stack's raised count being one request as private.undo_body pairs them, chains included).
-- Read rules that change: through private.gm_only_event, a player no longer reads those log lines. The new table has
-- no read rule (row-level security on, no policy): no device reads it.
-- Drops, renames or deletes no table, column, row or log line.
--
-- builds on: private.is_magic from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: private.line_true_category from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: private.copy_item_details from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: public.tell_item from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: public.untell_item from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: public.edit_item_look from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql
-- builds on: private.library_read from 20261217120000_sb3c_1314_rules_read_one_pass.sql
-- builds on: private.gm_only_event from 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql

-- 1a. A magic category has "magic" as any of its words -----------------------------------------------------------------

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, with the app's rule for a magic category.
create or replace function private.is_magic(whole jsonb, category text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(category, '') ~ '(^|-)magic(-|$)'
    or coalesce(whole ->> 'category', '') ~ '(^|-)magic(-|$)'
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

-- 1c. The true category, kept for the GM --------------------------------------------------------------------------------

-- A setting entry's true magic category, by its setting rules and its id, kept when the entry goes or its category
-- changes, so the GM's device still reads the truth of a line made from it. No read rule: only the database's own
-- functions read it (private.line_true_category). No reference to the pack: its truth outlives it, as its lines do.
create table private.kept_true_categories (
  pack_id uuid not null,
  pack_entry_id text not null,
  category text not null check (char_length(category) between 1 and 60),
  created_at timestamptz not null default now(),
  primary key (pack_id, pack_entry_id, category)
);
alter table private.kept_true_categories enable row level security;
revoke all on private.kept_true_categories from public, anon, authenticated;
grant select, insert, update, delete on private.kept_true_categories to service_role;

-- An item entry in a magic category, deleted or given another category: its category is kept.
create function private.keep_true_category() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if left(coalesce(new.data ->> 'category', ''), 60) is not distinct from left(coalesce(old.data ->> 'category', ''), 60) then
      return null;
    end if;
  end if;
  insert into private.kept_true_categories (pack_id, pack_entry_id, category)
  values (old.pack_id, old.pack_entry_id, left(old.data ->> 'category', 60))
  on conflict do nothing;
  return null;
end;
$$;
revoke execute on function private.keep_true_category() from public, anon, authenticated;
create trigger library_entries_keep_true_category
  after delete or update of data on public.library_entries
  for each row when (old.kind = 'item' and coalesce(old.data ->> 'category', '') ~ '(^|-)magic(-|$)')
  execute function private.keep_true_category();

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql: a line's true category is its entry's, when
-- the line carries that category or its face; else (the entry gone, or no longer in that category) the one kept for
-- that entry whose face the line carries; else the line's own.
create or replace function private.line_true_category(l public.inventory_lines) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when x.category is not null and (x.category = l.category or private.face_category(x.category) = l.category) then x.category
    else coalesce((
      select k.category from private.kept_true_categories k
      where k.pack_id = l.source_pack_id and k.pack_entry_id = l.source_entry_id
        and k.category <> l.category and private.face_category(k.category) = l.category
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
revoke execute on function private.line_true_category(public.inventory_lines) from public, anon;
grant execute on function private.line_true_category(public.inventory_lines) to authenticated, service_role;

-- 1b. The face's name is the word of the category it shows --------------------------------------------------------------

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, with the face's name read after the face's
-- category is put on the line.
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

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, with a line whose entry is gone keeping its
-- category.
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

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, with the face's name read from the category
-- the line shows after the hide.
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
    -- The uses counted from the told count, so the GM's total still marks it spent at the right use.
    charges_used = case when charges_back and total is not null and x.charges_left is not null
                        then greatest(total - x.charges_left, 0) else x.charges_used end
  where x.id = l.id;
  return cardinality(hiding);
end;
$$;
revoke execute on function public.untell_item(uuid, text[], integer) from public, anon;
grant execute on function public.untell_item(uuid, text[], integer) to authenticated, service_role;

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, with the face's name read from the line's own
-- category (the one it shows), as in 20261122110000_k22_tell.sql.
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
    -- While unidentified the name is the face (k22-3: empty falls back to the singular name of the category the line
    -- shows, the face's while "magic" is hidden; fix 3, finding 1).
    name = case when x.identified then x.name else private.face_name(x.campaign_id, appears, x.category) end
  where x.id = l.id;
end;
$$;
revoke execute on function public.edit_item_look(uuid, text, text, integer) from public, anon;
grant execute on function public.edit_item_look(uuid, text, text, integer) to authenticated, service_role;

-- As in 20261217120000_sb3c_1314_rules_read_one_pass.sql, with a masked item's name read from the word of the category
-- its face shows (its magic word taken off while it is magic, as private.item_face_data does).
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
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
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
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    -- Each category read and its face (fix 3: a hidden magic item is named by its face's word).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (
      select distinct x.category
      from rows_read r
      cross join lateral (values (r.data ->> 'category'), (private.face_category(r.data ->> 'category'))) x(category)
      where r.kind = 'item'
    ) c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else the word of the category its face shows (the face's
    -- of a magic item, fix 3).
    case when f.masked then left(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from f.name_category)), 200)
         else r.name end,
    case when f.masked then private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed'))
         else r.data end,
    r.removed
  from rows_read r
  left join lateral (
    select w.whole, k.masked,
      -- The category the face shows: its magic word taken off while the item is magic, as private.item_face_data does.
      case when k.masked and private.is_magic(w.whole, r.data ->> 'category') then private.face_category(r.data ->> 'category')
           else r.data ->> 'category' end as name_category
    from masking m
    cross join lateral (
      select r.data || coalesce((select s.data from public.library_entry_secrets s where s.id = r.id), '{}'::jsonb) as whole
    ) w
    cross join lateral (select private.is_masked(w.whole, m.categories) as masked) k
    where r.kind = 'item'
  ) f on true
  order by r.id;
$$;
revoke execute on function private.library_read(uuid, uuid[], uuid, integer) from public, anon;
grant execute on function private.library_read(uuid, uuid[], uuid, integer) to authenticated, service_role;

-- 2. A hide, or an undone tell, also hides the lines of a part merged into the stack ------------------------------------

-- The line, then each stack it was merged into: a whole line moved onto a same-name stack is removed in the same request
-- that raises the stack's count (public.move_into_stack; private.undo_body pairs them by that request), and the stack
-- may itself be merged on. Reads the log as the database owner.
create function private.lines_absorbing(line uuid) returns table (line_id uuid)
language sql stable security definer set search_path = '' as $$
  with recursive into_stack(line_id) as (
    select line
    union
    select j.target_id
    from into_stack s
    join public.events d on d.target_id = s.line_id
    join public.events j on j.request_id = d.request_id and j.campaign_id = d.campaign_id
    where d.target_table = 'inventory_lines' and d.after is null and d.request_id is not null
      and j.target_id <> d.target_id and j.actor_user_id is not distinct from d.actor_user_id
      and private.is_join_event(j)
  )
  select s.line_id from into_stack s;
$$;
revoke execute on function private.lines_absorbing(uuid) from public, anon;
grant execute on function private.lines_absorbing(uuid) to authenticated, service_role;

-- As in 20261219200000_pack10b_1034_1033_category_and_sent_back_word.sql, with its last clause keyed on a hide that
-- stands or a tell undone, on the line or a stack it was merged into.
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
    -- Fix 3 (finding 2): on the line, or on any stack it was merged into, a hide that stands after this log line, or a
    -- tell or reveal made before it and undone after it (an Undo of it that stands).
    or exists (
      select 1
      from public.events t
      where t.id = event_id and t.target_table = 'inventory_lines'
        and (coalesce(t.before, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']
          or coalesce(t.after, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left'])
        and exists (
          select 1
          from private.lines_absorbing(t.target_id) s
          join public.events u on u.target_id = s.line_id
          where u.campaign_id = t.campaign_id and u.target_table = 'inventory_lines'
            and (
              (u.type = 'inventory.untell' and u.seq > t.seq and not private.event_undone(u.id))
              or (u.type in ('inventory.tell', 'inventory.reveal') and u.seq < t.seq and exists (
                select 1 from public.events r
                where r.reverts_event_id = u.id and r.seq > t.seq
                  and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))))
  );
$$;

-- 1d. The rewrite of the stored rows -------------------------------------------------------------------------------------
-- supabase/tests/pack10b-fix3.test.ts replays the block from the next line to "The rewrite ends".
-- The rewrite (fix 3)
do $rewrite$
declare
  touched uuid[];
  logged uuid[];
begin
  -- A snapshot of a line (a whole row, or what one change changed), with the true category, and a name that is the true
  -- category's word, put as the face's; left as it is where it shows "magic" told then (its true category was right).
  create or replace function pg_temp.pack10b_fix3_face(
    s jsonb, true_category text, face text, true_word text, face_word text, identified_now boolean
  ) returns jsonb
  language sql immutable as $face$
    select case
      when jsonb_typeof(s) is distinct from 'object' then s
      when s ? 'revealed_fields' and (
        jsonb_typeof(s -> 'revealed_fields') is distinct from 'array' or (s -> 'revealed_fields') ? 'magic'
        or not (coalesce((s ->> 'identified')::boolean, identified_now) = false or (s -> 'revealed_fields') ? 'name')) then s
      else s
        || case when s ->> 'category' = true_category then jsonb_build_object('category', face) else '{}'::jsonb end
        || case when jsonb_typeof(s -> 'item_data') = 'object' and s #>> '{item_data,category}' = true_category
                then jsonb_build_object('item_data', (s -> 'item_data') || jsonb_build_object('category', face)) else '{}'::jsonb end
        || case when true_word <> face_word and s ->> 'name' = true_word and (s ->> 'identified') is distinct from 'true'
                then jsonb_build_object('name', face_word) else '{}'::jsonb end
    end
  $face$;

  -- The lines: in play, or thrown away (their last removal's snapshot, the whole row), whose "magic" is hidden; each
  -- with its true category, its face, the words a name with no "appears as" takes from each, and whether it is
  -- identified. With its entry: "magic" read as private.hidden_facts reads it. With its entry gone: read from the line
  -- as private.hidden_facts would (not identified, or its true name told; "magic" not told; a magic category).
  create temporary table pack10b_fix3 (
    id uuid primary key, campaign_id uuid, pack_id uuid, entry_id text, gone boolean, identified boolean,
    true_category text, face text, true_word text, face_word text
  );
  insert into pack10b_fix3
  select l.id, l.campaign_id, l.source_pack_id, l.source_entry_id, false, l.identified, t.true_category, t.face,
    private.face_name(l.campaign_id, '', t.true_category), private.face_name(l.campaign_id, '', t.face)
  from public.inventory_lines l
  cross join lateral (
    select v.whole, v.true_category, private.face_category(v.true_category) as face
    from (
      select w.whole, left(coalesce(w.whole ->> 'category', ''), 60) as true_category
      from (
        select private.entry_whole(e.id) as whole
        from public.library_entries e
        where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id
        limit 1
      ) w
    ) v
  ) t
  where t.face <> t.true_category and l.category in (t.true_category, t.face)
    and 'magic' = any (private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, t.true_category, t.whole));
  insert into pack10b_fix3
  select l.id, l.campaign_id, l.source_pack_id, l.source_entry_id, true, l.identified, l.category, private.face_category(l.category),
    private.face_name(l.campaign_id, '', l.category), private.face_name(l.campaign_id, '', private.face_category(l.category))
  from public.inventory_lines l
  where l.source_pack_id is not null and l.source_entry_id is not null
    and not exists (
      select 1 from public.library_entries e
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id)
    and l.category ~ '(^|-)magic(-|$)'
    and (not l.identified or 'name' = any (l.revealed_fields)) and not ('magic' = any (l.revealed_fields))
  on conflict (id) do nothing;
  insert into pack10b_fix3
  select g.target_id, g.campaign_id, g.pack_id, g.entry_id, t.whole is null, g.identified,
    coalesce(t.true_category, g.category), private.face_category(coalesce(t.true_category, g.category)),
    private.face_name(g.campaign_id, '', coalesce(t.true_category, g.category)),
    private.face_name(g.campaign_id, '', private.face_category(coalesce(t.true_category, g.category)))
  from (
    select distinct on (e.target_id) e.target_id, e.campaign_id,
      nullif(e.before ->> 'source_pack_id', '')::uuid as pack_id, nullif(e.before ->> 'source_entry_id', '') as entry_id,
      coalesce((e.before ->> 'identified')::boolean, true) as identified,
      array(select jsonb_array_elements_text(case when jsonb_typeof(e.before -> 'revealed_fields') = 'array' then e.before -> 'revealed_fields' else '[]'::jsonb end)) as revealed,
      case when jsonb_typeof(e.before -> 'item_data') = 'object' then e.before -> 'item_data' else '{}'::jsonb end as item_data,
      coalesce((e.before ->> 'charges_hidden')::boolean, false) as charges_hidden,
      coalesce(e.before ->> 'category', '') as category
    from public.events e
    where e.target_table = 'inventory_lines' and e.after is null and jsonb_typeof(e.before) = 'object'
      and not exists (select 1 from public.inventory_lines l where l.id = e.target_id)
    order by e.target_id, e.seq desc
  ) g
  left join lateral (
    select w.whole, left(coalesce(w.whole ->> 'category', ''), 60) as true_category
    from (
      select private.entry_whole(e.id) as whole
      from public.library_entries e
      where e.kind = 'item' and e.pack_id = g.pack_id and e.pack_entry_id = g.entry_id
      limit 1
    ) w
  ) t on true
  where g.pack_id is not null and g.entry_id is not null
    and case
      when t.whole is not null then
        private.face_category(t.true_category) <> t.true_category
        and g.category in (t.true_category, private.face_category(t.true_category))
        and 'magic' = any (private.hidden_facts(g.identified, g.revealed, g.item_data, g.charges_hidden, t.true_category, t.whole))
      else
        g.category ~ '(^|-)magic(-|$)'
        and (not g.identified or 'name' = any (g.revealed)) and not ('magic' = any (g.revealed))
    end
  on conflict (id) do nothing;

  -- The truth of a line whose entry is gone, kept first (a second run finds it kept, and the face on the line).
  insert into private.kept_true_categories (pack_id, pack_entry_id, category)
  select distinct r.pack_id, r.entry_id, r.true_category from pack10b_fix3 r
  where r.gone and r.true_category <> r.face
  on conflict do nothing;

  alter table public.inventory_lines disable trigger user;
  -- The lines in play: the column, the copy where it says the true category, and a name that is the true category's word.
  with changed as (
    update public.inventory_lines l set
      category = case when l.category = r.true_category then r.face else l.category end,
      item_data = case when l.item_data ->> 'category' = r.true_category
                       then l.item_data || jsonb_build_object('category', r.face) else l.item_data end,
      name = case when not l.identified and r.true_word <> r.face_word and l.name = r.true_word then r.face_word else l.name end
    from pack10b_fix3 r
    where l.id = r.id
      and (l.category = r.true_category or l.item_data ->> 'category' = r.true_category
        or (not l.identified and r.true_word <> r.face_word and l.name = r.true_word))
    returning l.campaign_id
  )
  select coalesce(array_agg(distinct c.campaign_id), '{}') into touched from changed c;
  -- Their log lines, in play or thrown away: each snapshot, as above.
  -- realtime-ok: few rows (only the log lines of hidden magic items whose category or name still says magic, a handful per campaign at most); a listening device reads the face in them, which is what it should hold.
  with fixed as (
    select e.id, e.campaign_id,
      pg_temp.pack10b_fix3_face(e.before, r.true_category, r.face, r.true_word, r.face_word, r.identified) as before,
      pg_temp.pack10b_fix3_face(e.after, r.true_category, r.face, r.true_word, r.face_word, r.identified) as after
    from public.events e
    join pack10b_fix3 r on e.target_id = r.id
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

  -- Devices that stored the lines, or the face of an item that starts unidentified in a magic category (its name now the
  -- face's word), read them again.
  touched := array(
    select unnest(touched)
    union
    select unnest(logged)
    union
    select distinct cp.campaign_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where coalesce(e.data ->> 'category', '') ~ '(^|-)magic(-|$)'
      and private.starts_unidentified(cp.campaign_id, private.entry_whole(e.id))
  );
  -- realtime-ok: few campaigns (only those with a hidden magic item); their devices must fetch the face once (fix 3).
  perform private.bump_seen_revs(touched);
  drop table pack10b_fix3;
  drop function pg_temp.pack10b_fix3_face(jsonb, text, text, text, text, boolean);
end
$rewrite$;
-- The rewrite ends.
