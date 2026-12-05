-- Spec player-pack-loop, ticket #619 (PP1; rulings pp-3, pp-21 and pp-29, sitting B's ⚑ B-1 and ⚑ B-8 ruled A on
-- 2026-12-05; hard rule 5): an item that starts unidentified keeps its value from players until its name is told.
--
-- What it changes, plainly.
--   Replaces private.item_face_data: the face of an item that starts unidentified (the line's copy, and a player's read
--     of the library entry through public.campaign_library) also leaves out `value`. A plain item's copy, and the GM's
--     and the pack owner's reads of the entry, keep it.
--   Replaces public.tell_item: telling the true name (or "everything") lays the entry's `value` back onto the line, as
--     `unitName` and `pluralName` come back with it; a value the pack keeps GM-only (`gmOnly` lists `value`) stays off,
--     as on a plain item's line. An Undo of the tell puts the line back as it was, value gone.
--   Replaces private.stock_price_for: the price said at once by public.ask_for_thing, and written on the stored request,
--     is none for an item that starts unidentified in the asker's campaign, so the request waits for the GM, as an "in"
--     thing with no price does today.
--   Replaces private.patch_touches_face: a patch that changes `value` touches the face, so a patch on such an item's
--     value is the GM's (in the library, a player's plain read, the log and a pack update's line) until it is told.
--   Replaces private.patch_told_in: `value` is told with the name (a line whose true name is told reads its value).
--   Adds inventory_line_secrets.value (jsonb, may be empty): the GM-only home of the value of an unidentified line
--     whose setting rules entry is gone (pp-21), read by the GM's item sheet.
--   Cleans lines and log lines made before this (pp-21, as the M3 clean-up of 2026-10-22 did): every unidentified line
--     (identified false) loses `value` from its copy, and so does every log line's snapshot of a line while it was
--     unidentified; a log line's snapshot of an identified line keeps it. When the line's entry is gone from its
--     campaign's setting rules, its value is first copied to the line's GM-only part. Done quietly: no new log line,
--     no version moved.
--   Cleans shop asks made before this (Francis's ⚑ 2 on 2026-12-05, "Clean up"): a buy request for a thing that starts
--     unidentified in its campaign loses the price written on its prompt (now ''), and so do its log lines' snapshots;
--     its answer is left as it is. Done quietly too.
--   Cleans shop asks answered at once with a price before this, then left by the player (Francis's ⚑ 5 "Yes", narrowed by
--     ⚑ 8 "Clean the request", 2026-12-05): the price comes off the answer on the request row (now ''); its log lines
--     keep their words. One still waiting for Buy it or Leave it (⚑ 6) and one bought (⚑ 7) are left ("Leave them").
--     An answer at once is told by the ask's own town.askFor line (made answered), never by an empty answered_by.
--   One bump of the seen stamp of every campaign using an item that starts unidentified, so a device's pack cache
--     fetches the face again, without the value.
-- Drops, renames or deletes no table, column or row; the clean-up removes the key `value`, and empties the asks' `price`,
-- and the left at-once answers' `price`, on the stored rows named above only (Francis's OK on the plain-words list in the
-- ticket, 2026-12-05, "Ok"; ⚑ 2 "Clean up"; ⚑ 8 "Clean the request").
--
-- builds on: private.item_face_data from 20261202130000_sf_409_replaces_off_face.sql
-- builds on: public.tell_item from 20261128120000_dec5_d_face_unit.sql
-- builds on: private.stock_price_for from 20261126100000_dec16_tc12_ask_only_offered_shop.sql
-- builds on: private.patch_touches_face from 20261122100000_k22_unidentified_face.sql
-- builds on: private.patch_told_in from 20261122100000_k22_unidentified_face.sql

-- 1. The face leaves the value out --------------------------------------------------------------------------------------

-- As in 20261202130000_sf_409_replaces_off_face.sql, plus `value` among the keys left out.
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
      - array['name', 'bonus', 'cursed', 'properties', 'description', 'source', 'notes', 'appearsAs', 'noticed',
              'unitName', 'pluralName', 'replaces', 'value'] as d
  ) f;
$$;
revoke execute on function private.item_face_data(jsonb) from public, anon;
grant execute on function private.item_face_data(jsonb) to authenticated, service_role;

-- 2. The tell brings it back with the name --------------------------------------------------------------------------------

-- As in 20261128120000_dec5_d_face_unit.sql, plus `value` with the true name (unless the pack keeps it GM-only).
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
    if coalesce(fact, '') !~ '^(everything|magic|name|bonus|cursed|charges|power:[0-9]+|fields\..+)$' then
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

-- 3. The shop says no price at once ------------------------------------------------------------------------------------

-- As in 20261126100000_dec16_tc12_ask_only_offered_shop.sql, plus: no price when the winning version of the item starts
-- unidentified in the campaign (its value is the GM's until its name is told).
create or replace function private.stock_price_for(campaign uuid, item text) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case when private.starts_unidentified(campaign, w.whole) then ''
             else private.price_words(private.visible_part(w.whole) -> 'value') end
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets sec on sec.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = item
    left join public.library_entry_secrets h on h.id = e.id
    cross join lateral (select e.data || coalesce(h.data, '{}'::jsonb) as whole) w
    where cp.campaign_id = campaign and private.is_member(campaign)
    order by coalesce(sec.overrides ? ('item:' || e.pack_entry_id), false) desc, (p.kind = 'homebrew') desc,
      cp.priority desc, cp.pack_id::text
    limit 1
  ), '');
$$;
revoke execute on function private.stock_price_for(uuid, text) from public, anon;
grant execute on function private.stock_price_for(uuid, text) to authenticated, service_role;

-- 4. A patch on the value is the GM's ----------------------------------------------------------------------------------

-- As in 20261122100000_k22_unidentified_face.sql, plus `value` among the facts of the face.
create or replace function private.patch_touches_face(patch jsonb, whole jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select exists (
    select 1
    from jsonb_object_keys(case when jsonb_typeof(patch -> 'change') = 'object' then patch -> 'change' else '{}'::jsonb end) p(path)
    cross join lateral (select btrim(p.path) as path, btrim(split_part(btrim(p.path), '.', 1)) as head) k
    where k.head in ('name', 'bonus', 'cursed', 'properties', 'description', 'source', 'notes', 'appearsAs', 'noticed', 'unitName', 'pluralName', 'value')
      or k.path in ('weapon', 'armour', 'fields')
      or k.path ~ '^(weapon|armour)\.(magicBonus|bonusVs)(\.|$)'
      or (k.head = 'fields' and (
        substr(k.path, 8) = any (private.hidden_labels(whole))
        or exists (select 1 from private.fact_fields(whole) ff where k.path = 'fields.' || ff.label or k.path like 'fields.' || ff.label || '.%')))
  );
$$;
revoke execute on function private.patch_touches_face(jsonb, jsonb) from public, anon;
grant execute on function private.patch_touches_face(jsonb, jsonb) to authenticated, service_role;

-- As in 20261122100000_k22_unidentified_face.sql, plus `value` told with the true name (pp-3).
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
            when btrim(split_part(btrim(p.path), '.', 1)) in ('name', 'unitName', 'pluralName', 'value') then not l.identified
            else l.item_data #> string_to_array(btrim(p.path), '.') is null
          end)
  );
$$;
revoke execute on function private.patch_told_in(uuid, uuid, text, jsonb, jsonb) from public, anon;
grant execute on function private.patch_told_in(uuid, uuid, text, jsonb, jsonb) to authenticated, service_role;

-- 5. The GM-only home of a value whose entry is gone (pp-21) ---------------------------------------------------------

alter table public.inventory_line_secrets add column value jsonb;

-- 6. Lines and log lines made before this (pp-21) ------------------------------------------------------------------------
-- supabase/tests/pp1-value-off-face.test.ts replays the block from the next line to "The clean-up ends".
-- The clean-up (pp-21)
do $cleanup$
declare
  unidentified uuid[];
  asked uuid[];
  left_at_once uuid[];
begin
  alter table public.inventory_lines disable trigger user;
  alter table public.inventory_line_secrets disable trigger user;
  alter table public.requests disable trigger user;
  -- An unidentified line whose entry is gone from its campaign's setting rules keeps its value for the GM alone.
  insert into public.inventory_line_secrets as s (id, campaign_id, value)
  select l.id, l.campaign_id, l.item_data -> 'value'
  from public.inventory_lines l
  where not l.identified and jsonb_typeof(l.item_data) = 'object' and l.item_data ? 'value'
    and not exists (
      select 1 from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = l.campaign_id
      where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id)
  on conflict (id) do update set value = excluded.value where s.value is null;
  -- Every unidentified line's copy loses the value.
  update public.inventory_lines l set item_data = l.item_data - 'value'
  where not l.identified and jsonb_typeof(l.item_data) = 'object' and l.item_data ? 'value';
  -- Every log line's snapshot of a line while it was unidentified loses it too; a snapshot of an identified line keeps it.
  update public.events e set
    before = case when (e.before ->> 'identified') = 'false' and jsonb_typeof(e.before -> 'item_data') = 'object' and (e.before -> 'item_data') ? 'value'
               then jsonb_set(e.before, '{item_data}', (e.before -> 'item_data') - 'value') else e.before end,
    after = case when (e.after ->> 'identified') = 'false' and jsonb_typeof(e.after -> 'item_data') = 'object' and (e.after -> 'item_data') ? 'value'
              then jsonb_set(e.after, '{item_data}', (e.after -> 'item_data') - 'value') else e.after end
  where e.target_table = 'inventory_lines'
    and (((e.before ->> 'identified') = 'false' and jsonb_typeof(e.before -> 'item_data') = 'object' and (e.before -> 'item_data') ? 'value')
      or ((e.after ->> 'identified') = 'false' and jsonb_typeof(e.after -> 'item_data') = 'object' and (e.after -> 'item_data') ? 'value'));
  -- Shop asks made before this (Francis's ⚑ 2, "Clean up"): an ask for a thing that starts unidentified in the asker's
  -- campaign (its winning version, as private.stock_price_for picks it) loses the price written on it, as an ask now
  -- stores none; so do its log lines. The answer it was given is left as it is, but for ⚑ 8 below.
  select coalesce(array_agg(r.id), '{}') into unidentified
  from public.requests r
  where r.kind = 'buy' and jsonb_typeof(r.prompt) = 'object' and jsonb_typeof(r.prompt -> 'itemId') = 'string'
    and coalesce((
      select private.starts_unidentified(r.campaign_id, e.data || coalesce(h.data, '{}'::jsonb))
      from public.campaign_packs cp
      join public.packs p on p.id = cp.pack_id
      left join public.campaign_pack_secrets sec on sec.id = cp.id
      join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = r.prompt ->> 'itemId'
      left join public.library_entry_secrets h on h.id = e.id
      where cp.campaign_id = r.campaign_id
      order by coalesce(sec.overrides ? ('item:' || e.pack_entry_id), false) desc, (p.kind = 'homebrew') desc,
        cp.priority desc, cp.pack_id::text
      limit 1
    ), false);
  select coalesce(array_agg(r.id), '{}') into asked
  from public.requests r
  where r.id = any (unidentified) and coalesce(r.prompt ->> 'price', '') <> '';
  -- Asks answered at once with a price (their town.askFor line made them answered; one the GM priced later was made
  -- waiting), then left by the player (Francis's ⚑ 8, "Clean the request"): the price comes off the answer on the
  -- request row; its log lines keep their words. One still waiting for Buy it or Leave it (⚑ 6) and one bought (⚑ 7)
  -- keep theirs ("Leave them").
  select coalesce(array_agg(r.id), '{}') into left_at_once
  from public.requests r
  where r.id = any (unidentified) and r.status = 'answered' and r.reply = 'decline'
    and jsonb_typeof(r.answer) = 'object' and coalesce(r.answer ->> 'price', '') <> ''
    and exists (
      select 1 from public.events e
      where e.type = 'town.askFor' and e.target_table = 'requests' and e.target_id = r.id and e.before is null
        and e.after ->> 'status' = 'answered');
  update public.events e set
    before = case when jsonb_typeof(e.before -> 'prompt') = 'object' and coalesce(e.before #>> '{prompt,price}', '') <> ''
               then jsonb_set(e.before, '{prompt,price}', '""'::jsonb) else e.before end,
    after = case when jsonb_typeof(e.after -> 'prompt') = 'object' and coalesce(e.after #>> '{prompt,price}', '') <> ''
              then jsonb_set(e.after, '{prompt,price}', '""'::jsonb) else e.after end
  where e.target_table = 'requests' and e.target_id = any (asked)
    and ((jsonb_typeof(e.before -> 'prompt') = 'object' and coalesce(e.before #>> '{prompt,price}', '') <> '')
      or (jsonb_typeof(e.after -> 'prompt') = 'object' and coalesce(e.after #>> '{prompt,price}', '') <> ''));
  update public.requests r set prompt = jsonb_set(r.prompt, '{price}', '""'::jsonb) where r.id = any (asked);
  update public.requests r set answer = jsonb_set(r.answer, '{price}', '""'::jsonb) where r.id = any (left_at_once);
  set constraints all immediate;
  alter table public.requests enable trigger user;
  alter table public.inventory_line_secrets enable trigger user;
  alter table public.inventory_lines enable trigger user;
  -- Devices that stored the face of an item that starts unidentified read it again, without its value.
  perform private.bump_seen_revs(array(
    select distinct cp.campaign_id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where private.starts_unidentified(cp.campaign_id, private.entry_whole(e.id))
  ));
end
$cleanup$;
-- The clean-up ends.
