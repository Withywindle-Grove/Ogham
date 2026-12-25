-- Link marks in the copies of a pack's words that players read (#2157, after #2103; hard rule 5; docs/07-content-packs.md,
-- Links).
--
-- The rule is #2103's: a player keeps a mark (`[[kind:id|label]]`) only where they may open what it names; any other
-- mark is its label. An item line, a status and some log lines hold their own copy of a pack's words. They follow it too.
--
-- What it changes, plainly.
--   1. Item lines. A new last trigger, words_for_players, makes a line's words follow the rule when they are written: its
--      name, look and "noticed" are plain words, and its item keeps the marks a player may open (none while the line is
--      unidentified). The log's line follows, because it is written after the row. Which marks stay is one function,
--      private.line_links_open: to keep none, it answers '{}'.
--   2. Statuses. The same trigger name on public.character_statuses: the name, the note and the levels are plain words.
--      What the GM alone reads (public.status_hidden_parts) stays as the pack wrote it. The same for a check's name, note
--      and row (public.check_results) and for the words shown for it (public.check_reveals).
--   3. What compares a line's or a status's words with the pack's now reads both as plain words, or a told part would
--      read as hidden and a hidden one as told: private.hidden_facts, public.tell_item, public.untell_item,
--      private.status_line_hidden, private.same_face and private.same_stack_name (a stack made before this and a line
--      made after it still join).
--   4. The log. A change of a homebrew entry whose old or new words hold a mark is the GM's line
--      (private.log_audience_library_entries, as #1584 did for unidentified items): Undo writes the line's words back, so
--      they stay as written. The names in a pack's Update line are plain words (private.log_pack_update).
--
-- Rows written before stay as they are, and an Undo puts back what its log line holds. No row is written here, and
-- nothing is dropped, renamed or deleted. Same names, arguments, answers and grants for every function that was there;
-- three functions that only read their own arguments may now be called by a signed-in person's own functions.

-- builds on: private.hidden_facts from 20261217040000_pack10b_1066_hidden_facts_both_rules.sql
-- builds on: public.tell_item from 20261226020620_fix_2047_face_parts.sql
-- builds on: public.untell_item from 20261226020620_fix_2047_face_parts.sql
-- builds on: private.status_line_hidden from 20261212050000_kpg_review_secret_fixes.sql
-- builds on: private.same_face from 20261122100000_k22_unidentified_face.sql
-- builds on: private.same_stack_name from 20261121120000_q2_stacks_join.sql
-- builds on: private.log_audience_library_entries from 20261222121000_fix_1584_log_follows_mask.sql
-- builds on: private.log_pack_update from 20261203220000_update_at_scale_382_refresh_places.sql

-- The functions below that run with the caller's rights call these. Each reads only what it is given.
grant execute on function private.plain_link_text(text) to authenticated, service_role;
grant execute on function private.player_link_text(text, text[]) to authenticated, service_role;
grant execute on function private.player_link_marks(jsonb, text[]) to authenticated, service_role;

-- 1. Item lines ------------------------------------------------------------------------------------------------------------

-- Which marks in an item line's words stay: those the campaign's players may open now. The one place that decides it.
create function private.line_links_open(campaign uuid, body text) returns text[]
language sql stable security definer set search_path = '' as $$
  -- Only a mark to an item can stay, so words with none never read the campaign's items.
  select case when body ~ '\[\[item:'
    then private.links_open_to_players(campaign, private.link_targets(body), array(select private.items_open_in(campaign)))
    else '{}' end;
$$;
revoke execute on function private.line_links_open(uuid, text) from public, anon, authenticated;

-- Only words this write changes: a line from before keeps its own until they change, so using up one of a stack is not
-- logged as a new name. An Undo writes back what its log line holds, so the line and the log say the same.
create function private.line_words_for_players() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return new;
  end if;
  if strpos(new.name, '[[') > 0 and (tg_op = 'INSERT' or new.name is distinct from old.name) then
    new.name := coalesce(nullif(private.stock_trim(private.player_link_text(new.name, '{}')), ''), private.face_name(new.campaign_id, '', new.category));
  end if;
  if strpos(new.appears_as, '[[') > 0 and (tg_op = 'INSERT' or new.appears_as is distinct from old.appears_as) then
    new.appears_as := private.player_link_text(new.appears_as, '{}');
  end if;
  if strpos(new.noticed, '[[') > 0 and (tg_op = 'INSERT' or new.noticed is distinct from old.noticed) then
    new.noticed := private.player_link_text(new.noticed, '{}');
  end if;
  -- Its item's words also when the name is hidden again: an unidentified line keeps no mark.
  if new.item_data::text ~ '\[\[[A-Za-z]+:'
    and (tg_op = 'INSERT' or new.item_data is distinct from old.item_data or (old.identified and not new.identified)) then
    new.item_data := private.player_link_marks(new.item_data,
      case when new.identified then private.line_links_open(new.campaign_id, new.item_data::text) else '{}' end);
  end if;
  -- A told field is named by its label, which is the pack's own word too.
  if tg_op = 'INSERT' or new.revealed_fields is distinct from old.revealed_fields then
    if strpos(array_to_string(new.revealed_fields, ' '), '[[') > 0 then
      new.revealed_fields := array(select private.player_link_text(f.fact, '{}') from unnest(new.revealed_fields) with ordinality f(fact, at) order by f.at);
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.line_words_for_players() from public, anon, authenticated;

-- Last by name, after every trigger that writes a line's words or checks who changes them.
create trigger words_for_players before insert or update on public.inventory_lines
  for each row execute function private.line_words_for_players();

-- 2. Statuses --------------------------------------------------------------------------------------------------------------

create function private.status_words_for_players() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return new;
  end if;
  if strpos(new.name, '[[') > 0 and (tg_op = 'INSERT' or new.name is distinct from old.name) then
    new.name := coalesce(nullif(private.stock_trim(private.player_link_text(new.name, '{}')), ''), 'Status');
  end if;
  if strpos(new.note, '[[') > 0 and (tg_op = 'INSERT' or new.note is distinct from old.note) then
    new.note := private.player_link_text(new.note, '{}');
  end if;
  if strpos(new.levels::text, '[[') > 0 and (tg_op = 'INSERT' or new.levels is distinct from old.levels) then
    new.levels := private.player_link_marks(new.levels, '{}');
  end if;
  return new;
end;
$$;
revoke execute on function private.status_words_for_players() from public, anon, authenticated;

create trigger words_for_players before insert or update on public.character_statuses
  for each row execute function private.status_words_for_players();

-- 2b. Checks ---------------------------------------------------------------------------------------------------------------

-- A check's record holds the row its table read, sent by the GM's device. No screen opens a mark in it, the GM's neither.
create function private.check_words_for_players() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    return new;
  end if;
  if strpos(new.name, '[[') > 0 and (tg_op = 'INSERT' or new.name is distinct from old.name) then
    new.name := coalesce(nullif(private.stock_trim(private.player_link_text(new.name, '{}')), ''), 'Check');
  end if;
  if strpos(new.note, '[[') > 0 and (tg_op = 'INSERT' or new.note is distinct from old.note) then
    new.note := private.player_link_text(new.note, '{}');
  end if;
  if strpos(new.row_text, '[[') > 0 and (tg_op = 'INSERT' or new.row_text is distinct from old.row_text) then
    new.row_text := private.player_link_text(new.row_text, '{}');
  end if;
  return new;
end;
$$;
revoke execute on function private.check_words_for_players() from public, anon, authenticated;

create trigger words_for_players before insert or update on public.check_results
  for each row execute function private.check_words_for_players();

-- The words the GM shows the players for a check. Words of nothing but a blank label are refused by the table, as before.
create function private.shown_words_for_players() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if strpos(new.words, '[[') > 0 then
    new.words := private.player_link_text(new.words, '{}');
  end if;
  return new;
end;
$$;
revoke execute on function private.shown_words_for_players() from public, anon, authenticated;

create trigger words_for_players before insert on public.check_reveals
  for each row execute function private.shown_words_for_players();

-- 3. What compares a copy with the pack's words --------------------------------------------------------------------------------

-- As in 20261212050000_kpg_review_secret_fixes.sql, the names compared as plain words.
create or replace function private.status_line_hidden(campaign uuid, status uuid, before jsonb, after jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.status_hidden_parts h
    cross join lateral (select v from (values (before), (after)) as t(v) where jsonb_typeof(v) = 'object') snap
    where h.id = status and h.campaign_id = campaign
      and not private.is_gm(campaign)
      and (
        ('name' = any (h.parts) and not ('name' = any (h.shown))
          and private.player_link_text(h.name, '{}') <> private.player_link_text(h.players_name, '{}')
          and private.player_link_text(snap.v ->> 'name', '{}') = private.player_link_text(h.name, '{}'))
        or ('notes' = any (h.parts) and not ('notes' = any (h.shown)) and snap.v ->> 'note' is not null)
        or ('duration' = any (h.parts) and not ('duration' = any (h.shown)) and (
          snap.v ->> 'ends_at' is not null or snap.v ->> 'total_seconds' is not null
          or snap.v ->> 'unit' is not null or snap.v ->> 'length_figures' is not null))
        or ('levels' = any (h.parts) and jsonb_typeof(snap.v -> 'levels') = 'array' and exists (
          select 1 from jsonb_array_elements(snap.v -> 'levels') with ordinality as l(x, o)
          where l.x <> '{}'::jsonb and not (('level:' || (l.o - 1)) = any (h.shown))))
        or (snap.v ->> 'condition_id' is not null and not private.status_all_shown(h.parts, h.shown, h.levels))
      )
  );
$$;

-- As in 20261122100000_k22_unidentified_face.sql, the look, "noticed" and the told facts compared as plain words.
create or replace function private.same_face(a public.inventory_lines, b public.inventory_lines) returns boolean
language sql immutable set search_path = '' as $$
  select (a.identified and b.identified and cardinality(a.revealed_fields) = 0 and cardinality(b.revealed_fields) = 0)
    or (a.source_pack_id is not distinct from b.source_pack_id and a.source_entry_id is not distinct from b.source_entry_id
        and a.source_entry_id is not null
        and a.identified = b.identified
        and array(select distinct private.player_link_text(f, '{}') as told from unnest(a.revealed_fields) f order by told)
          = array(select distinct private.player_link_text(f, '{}') as told from unnest(b.revealed_fields) f order by told)
        and private.player_link_text(a.appears_as, '{}') = private.player_link_text(b.appears_as, '{}')
        and private.player_link_text(a.noticed, '{}') = private.player_link_text(b.noticed, '{}'));
$$;

-- As in 20261121120000_q2_stacks_join.sql, the names compared as plain words.
create or replace function private.same_stack_name(a text, b text) returns boolean
language sql immutable set search_path = '' as $$
  select n.x <> '' and (
    n.x = n.y
    or n.x || 's' = n.y or n.y || 's' = n.x
    or n.x || 'es' = n.y or n.y || 'es' = n.x
    or (n.x ~ '[^aeiou]y$' and left(n.x, -1) || 'ies' = n.y)
    or (n.y ~ '[^aeiou]y$' and left(n.y, -1) || 'ies' = n.x))
  from (
    select regexp_replace(lower(private.stock_trim(private.player_link_text(coalesce(a, ''), '{}'))), '\s+', ' ', 'g') as x,
           regexp_replace(lower(private.stock_trim(private.player_link_text(coalesce(b, ''), '{}'))), '\s+', ' ', 'g') as y
  ) n
$$;

-- As in 20261217040000_pack10b_1066_hidden_facts_both_rules.sql, a power, an ability and a field's label found on the
-- line by their plain words.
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
      where not coalesce(jsonb_typeof(data -> 'properties') = 'array'
        and private.player_link_marks(data -> 'properties', '{}') @> private.player_link_marks(jsonb_build_array(p.v), '{}'), false)
      union all
      select 5, a.i, 'ability:' || (a.i - 1)
      from jsonb_array_elements(case when jsonb_typeof(whole -> 'abilities') = 'array' then whole -> 'abilities' else '[]'::jsonb end)
        with ordinality a(v, i)
      where not exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(data -> 'abilities') = 'array' then data -> 'abilities' else '[]'::jsonb end) own(v)
        where private.player_link_marks(own.v, '{}') = private.player_link_marks(a.v, '{}'))
      union all
      select 6, 0, 'cursed'
      where ((whole -> 'cursed') = 'true'::jsonb and (data -> 'cursed') is distinct from 'true'::jsonb)
        or exists (select 1 from private.fact_fields(whole) ff where ff.fact = 'cursed' and not coalesce(data -> 'fields' ? ff.label, false))
      union all
      select 7, 0, 'charges' where charges_hidden
      union all
      select 8, h.i, 'fields.' || h.label
      from unnest(private.hidden_labels(whole)) with ordinality h(label, i)
      where coalesce(whole -> 'fields' ? h.label, false)
        and not coalesce(private.player_link_marks(data -> 'fields', '{}') ? private.player_link_text(h.label, '{}'), false)
    ) x
    order by x.o, x.i
  );
$$;

-- As in 20261226020620_fix_2047_face_parts.sql, a power or an ability told before found on the line by its plain words.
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
        or coalesce(jsonb_typeof(data -> 'properties') = 'array'
          and private.player_link_marks(data -> 'properties', '{}') @> private.player_link_marks(jsonb_build_array(p.v), '{}'), false)));
  end if;
  if exists (select 1 from unnest(told) t where t like 'ability:%') then
    -- RC-10: the entry's abilities that are told now or were on the line whole, in the entry's order (one fact each).
    data := data || jsonb_build_object('abilities', (
      select coalesce(jsonb_agg(a.v order by a.i), '[]'::jsonb)
      from jsonb_array_elements(whole -> 'abilities') with ordinality a(v, i)
      where ('ability:' || (a.i - 1)) = any (told)
        or exists (
          select 1 from jsonb_array_elements(case when jsonb_typeof(data -> 'abilities') = 'array' then data -> 'abilities' else '[]'::jsonb end) own(v)
          where private.player_link_marks(own.v, '{}') = private.player_link_marks(a.v, '{}'))));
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

-- As in 20261226020620_fix_2047_face_parts.sql, a hidden power or ability found on the line by its plain words, and a
-- told field by its label's.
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

-- 4. The log ---------------------------------------------------------------------------------------------------------------

-- As in 20261222121000_fix_1584_log_follows_mask.sql, plus: a line whose old or new words hold a mark is the GM's.
create or replace function private.log_audience_library_entries(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable set search_path = '' as $$
  select case
    when exists (
      select 1 from (values (old_row), (new_row)) v(r)
      where v.r is not null
        and (not private.player_facing_entry(v.r ->> 'kind', v.r -> 'data')
          or v.r ->> 'name' ~ '\[\[[A-Za-z]+:' or (v.r -> 'data')::text ~ '\[\[[A-Za-z]+:'
          or (v.r ->> 'kind' = 'patch' and (not private.patch_open_to_all((v.r ->> 'pack_id')::uuid, v.r -> 'data')
            or private.patch_names_unknown_target((v.r ->> 'pack_id')::uuid, v.r -> 'data')))))
      then 'gm'
    when r ->> 'kind' = 'item' and not private.for_sale(r -> 'data') then 'gm'
    when r ->> 'kind' = 'item' and private.item_line_masked(old_row, new_row) then 'gm'
    else 'all'
  end, null::uuid
  from (select coalesce(new_row, old_row) as r) x;
$$;

-- As in 20261203220000_update_at_scale_382_refresh_places.sql, the names on the players' line plain words.
create or replace function private.log_pack_update(pack uuid, from_version text, to_version text, pack_name text, diff jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  link record;
  tagged uuid;
  request uuid;
  for_players boolean := from_version is distinct from to_version
    or jsonb_array_length(diff -> 'added') + jsonb_array_length(diff -> 'changed') + jsonb_array_length(diff -> 'removed') > 0;
  for_gm boolean := jsonb_array_length(diff -> 'gm_added') + jsonb_array_length(diff -> 'gm_changed') + jsonb_array_length(diff -> 'gm_removed') > 0;
begin
  if not exists (select 1 from public.packs p where p.id = pack and p.owner_user_id = (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  begin
    tagged := (private.request_tag() ->> 'requestId')::uuid;
  exception when others then
    tagged := null;
  end;
  for link in select cp.id, cp.campaign_id from public.campaign_packs cp where cp.pack_id = pack loop
    request := coalesce(tagged, gen_random_uuid());
    if for_players then
      insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, request_id)
      values (link.campaign_id, 'library.update', 'simple', (select auth.uid()), 'campaign_packs', link.id, null,
        private.player_link_marks(jsonb_build_object('pack_name', pack_name, 'from_version', from_version, 'to_version', to_version,
          'added', diff -> 'added', 'changed', diff -> 'changed', 'removed', diff -> 'removed'), '{}'),
        'all', request);
    end if;
    if for_gm then
      insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, request_id)
      values (link.campaign_id, 'library.update', 'simple', (select auth.uid()), 'campaign_packs', link.id, null,
        jsonb_build_object('pack_name', pack_name, 'from_version', from_version, 'to_version', to_version,
          'added', diff -> 'gm_added', 'changed', diff -> 'gm_changed', 'removed', diff -> 'gm_removed'),
        'gm', request);
    end if;
  end loop;
end;
$$;
