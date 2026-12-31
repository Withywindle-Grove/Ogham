-- Batch 3 of the open tickets: a thing that a pack's Update renamed is found by its old id (#1858, #2129, #483), and a camp
-- is written by its commands alone (#1727). Data and logic only.
--
-- An entry of a pack may list the ids it had before in `replaces`. The app reads an old id one way
-- (src/modules/library/replaces.ts, stack.ts): blanks around it do not count; what is not an id is no claim; an id that an
-- entry still has is that entry's; of two packs' copies of one entry, the copy on top speaks for it; and an old id that
-- two entries claim is nobody's.
--
-- What it changes, plainly:
--   1. Two private functions say that rule in the database: private.old_ids_of and private.claimant_of.
--   2. The weather's optional rule finds the choice kept under an old id that the pack wrote with a blank beside it.
--   3. So do a person, a creature, a table and a magic item that a row names by an old id.
--   4. A patch that takes out a place or a way by an old id means the same entry for the players as for the GM (#2129).
--   5. A player's device is sent an item that a patron's holy garb or a starting kit names by its old id, though it is not
--      for sale (#1858). This WIDENS what players read, by that item alone. One that starts unidentified comes as its face, as
--      any other does (private.library_read). An item that neither names stays closed, whatever ids it had. An item that
--      keeps its `replaces` for the GM is not opened by it.
--   6. private.camp_rules refuses a row that no camp command writes, also where none has run on the connection.
-- Not changed: private.switch_names_place reads the id as written on purpose (#2077), and private.replaces_of still gives
-- what is not an id, for the reads that hide more by it.
-- Adds three private functions and replaces nine bodies, each from its newest definition, with the same signatures, settings
-- and grants. No table, column, trigger or policy changes, and no stored row of a campaign's play is written. It raises the
-- seen stamp of each campaign whose players gain an item, once, so their devices read the setting rules again.
-- no-canary: no new table, column or function that a signed-in person may read or run; the wider read of items has its sequence in the canary.

create temporary table open_before on commit drop as
  select c.id, array(select o.item from private.items_open_in(c.id) o(item) order by 1) as items from public.campaigns c;

-- 1. The rule ----------------------------------------------------------------------------------------------------------

-- An entry's old ids as the app takes them (replaces.ts): private.replaces_of, and only what is written as an id.
create function private.old_ids_of(whole jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select array(
    select r.id from unnest(private.replaces_of(whole)) with ordinality r(id, at)
    where r.id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    order by r.at
  );
$$;
revoke execute on function private.old_ids_of(jsonb) from public, anon, authenticated;

-- The id of the entry that an old id means now in a campaign (stack.ts, resolveStack and resolveReplaced), null when an entry
-- still has it, or none or more than one claims it. Each entry claims by its copy on top alone: one in a part that is on
-- before one in a part that is off, then the GM's exception, then the packs' order. A copy its pack no longer has (#316) is
-- not there. `allowed`: an entry looked at as if its part were on. In plpgsql, as private.entry_in_play (#2310): a sql function
-- called inside another is planned again at each outer call.
create function private.claimant_of(campaign uuid, of_kind text, old_id text, allowed uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  with claiming as materialized (
    select o.id, o.pack_entry_id
    from public.campaign_packs cp
    join public.library_entries o on o.pack_id = cp.pack_id and o.kind = claimant_of.of_kind and not o.removed
    left join public.library_entry_secrets h on h.id = o.id
    where cp.campaign_id = claimant_of.campaign and (o.data ? 'replaces' or h.data ? 'replaces')
      and claimant_of.old_id = any (private.old_ids_of(o.data || coalesce(h.data, '{}'::jsonb)))
  )
  select case when count(*) = 1 then min(c.pack_entry_id) end
  from (select distinct n.pack_entry_id from claiming n) c
  where not exists (
      select 1 from public.campaign_packs cp
      join public.library_entries o on o.pack_id = cp.pack_id and o.kind = claimant_of.of_kind and o.pack_entry_id = claimant_of.old_id and not o.removed
      where cp.campaign_id = claimant_of.campaign
    )
    and (
      select o.id
      from public.campaign_packs cp
      join public.packs p on p.id = cp.pack_id
      left join public.campaign_pack_secrets s on s.id = cp.id
      join public.library_entries o on o.pack_id = cp.pack_id and o.kind = claimant_of.of_kind and o.pack_entry_id = c.pack_entry_id and not o.removed
      left join public.library_entry_secrets h on h.id = o.id
      cross join lateral (select coalesce(h.data -> 'part', o.data -> 'part') as part) w
      where cp.campaign_id = claimant_of.campaign
      order by (o.id is not distinct from claimant_of.allowed
          or private.part_in_play(claimant_of.campaign, o.pack_id, case when jsonb_typeof(w.part) = 'string' then private.stock_trim(w.part #>> '{}') else '' end)) desc,
        coalesce(s.overrides ? (claimant_of.of_kind || ':' || c.pack_entry_id), false) desc, (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text
      limit 1
    ) in (select n.id from claiming n)
  );
end;
$$;
revoke execute on function private.claimant_of(uuid, text, text, uuid) from public, anon, authenticated;

-- The ids that an item had before, as players may read them on it, for what opens an item to players: a rename that any copy
-- of the item keeps for the GM opens nothing. Whether an old id is the item's alone now is private.claimant_of's to say.
create function private.item_old_ids(campaign uuid, item text) returns text[]
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  with copies as materialized (
    select private.old_ids_of(e.data) as open, private.old_ids_of(h.data) as kept
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = item_old_ids.item and not e.removed
    left join public.library_entry_secrets h on h.id = e.id
    where cp.campaign_id = item_old_ids.campaign and (e.data ? 'replaces' or h.data ? 'replaces')
  )
  select array(
    select distinct old.id from copies c cross join lateral unnest(c.open) old(id)
    where not exists (select 1 from copies k where old.id = any (k.kept))
  )
  );
end;
$$;
revoke execute on function private.item_old_ids(uuid, text) from public, anon, authenticated;

-- 2. The weather (#483) ---------------------------------------------------------------------------------------------------

-- As it was, but an optional rule's old ids are read as the app reads them.
-- builds on: private.weather_every from 20270102000930_scene_2416_weather_any_pack.sql
create or replace function private.weather_every(campaign uuid, mode_id text, way text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  n integer := jsonb_array_length(sets);
  modes jsonb := '[]'::jsonb;
  mode jsonb;
  in_dungeon boolean;
  explored text := weather_every.way;
  one jsonb;
  below text[] := '{}';
  general jsonb;
  weather jsonb;
  spec text;
  piece text;
  switched_on boolean := false;
  choices jsonb;
  option_id text;
  chosen text;
  units jsonb;
  every bigint;
  i integer;
begin
  -- The rules set whose modes the campaign uses: the top one with modes (modes.ts, readExploration).
  for i in reverse n - 1 .. 0 loop
    if exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'exploration' -> 'modes') = 'array' then sets -> i -> 'exploration' -> 'modes' else '[]'::jsonb end) m
      where private.mode_readable(m.value)
    ) then
      modes := sets -> i -> 'exploration' -> 'modes';
      exit;
    end if;
  end loop;
  -- The weather block of all the rules sets, joined (joinedRules.ts). Its tables and tags are not joined here: only how
  -- often it is rolled and its option are read below.
  for i in 0 .. n - 1 loop
    one := sets -> i;
    continue when exists (
      select 1 from jsonb_array_elements(sets) with ordinality higher(value, at)
      where higher.at > i + 1 and higher.value ->> 'id' = one ->> 'id'
    );
    if jsonb_typeof(one -> 'weather') = 'object' then
      if general is not null and jsonb_typeof(one -> 'extends') = 'string' and private.stock_trim(one ->> 'extends') = any (below) then
        if private.option_spec_text(one -> 'weather' -> 'option') <> '' or private.option_spec_text(one -> 'weather' -> 'onlyWithOption') <> '' then
          general := general - 'option' - 'onlyWithOption';
        end if;
        general := general || (one -> 'weather');
      else
        general := one -> 'weather';
      end if;
    end if;
    if jsonb_typeof(one -> 'id') = 'string' and private.stock_trim(one ->> 'id') <> '' then
      below := below || private.stock_trim(one ->> 'id');
    end if;
  end loop;
  -- The mode by id; "dungeon" is the first turn-by-turn mode and "wilderness" the first day-by-day one (modeById);
  -- else the plain fallbacks.
  select m.value into mode from jsonb_array_elements(modes) with ordinality m
  where private.mode_readable(m.value) and m.value ->> 'id' = mode_id order by m.ordinality limit 1;
  if mode is null and mode_id in ('dungeon', 'wilderness') then
    select m.value into mode from jsonb_array_elements(modes) with ordinality m
    where private.mode_readable(m.value)
      and (lower(m.value -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes')) = (mode_id = 'dungeon')
    order by m.ordinality limit 1;
  end if;
  if mode is null then
    mode := case when mode_id = 'wilderness'
      then '{"id": "wilderness", "step": {"value": 1, "unit": "day"}}'::jsonb
      else '{"id": "dungeon", "step": {"value": 1, "unit": "turn"}}'::jsonb end;
  end if;
  -- Point to point, the app's own method (modes.ts, pointToPoint): never a rules set's mode, with no weather block
  -- and no weather step of its own. For the weather it goes by the day (flag 10, ruled 2026-11-18), whatever unit
  -- its ways are counted in, so the lines below give it the setting's day weather.
  if mode_id = 'app:point-to-point' then
    mode := '{"id": "app:point-to-point", "step": {"value": 1, "unit": "day"}}'::jsonb;
  end if;
  -- The way of exploring (wayOfExploring.ts): what the party's place says, else the method, where one stepped by turns is
  -- a dungeon, unless it is a mode for point-to-point Areas. A dungeon has only a dungeon mode's own weather (weatherBlock).
  in_dungeon := lower(mode -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes')
    and (mode -> 'forArea') is distinct from '"pointToPoint"'::jsonb;
  explored := coalesce(explored, case when in_dungeon then 'dungeon' else 'wilderness' end);
  weather := case
    when jsonb_typeof(mode -> 'weather') = 'object' and (explored <> 'dungeon' or in_dungeon) then mode -> 'weather'
    when explored <> 'dungeon' then general
  end;
  units := private.campaign_units(campaign, sets);
  if weather is null then
    -- A weather roll step of the procedure, every step; none: no weather.
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(mode -> 'procedure') = 'array' then mode -> 'procedure' else '[]'::jsonb end) s
      where s.value ->> 'kind' = 'roll' and s.value ->> 'icon' = 'weather'
    ) then
      return null;
    end if;
    every := private.amount_seconds(mode -> 'step', units);
  else
    -- Its optional rule ("option" or "option:choice", or a list: any of them), off: the weather is skipped entirely
    -- (engine ruling 4). `option` is the name and `onlyWithOption` its older one (modes.ts, optionSpecOf).
    spec := replace(coalesce(nullif(private.option_spec_text(weather -> 'option'), ''), private.option_spec_text(weather -> 'onlyWithOption')), '=', ':');
    if spec <> '' then
      select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) into choices
      from public.campaign_packs cp, jsonb_each(cp.option_choices) k where cp.campaign_id = campaign;
      foreach piece in array string_to_array(spec, ',') loop
        option_id := private.stock_trim(split_part(piece, ':', 1));
        continue when option_id = '';
        chosen := choices ->> option_id;
        -- Read through a rename (spec supplement-import, finding 6; renamedChoices.ts, madeChoice): with no choice under
        -- the option's own id, the one its pack stores under an old id the option's `replaces` lists, in the order
        -- listed. As replaces.ts (replacedBy) reads a claim: the option's own id, an old id still one of the pack's
        -- options, or one two of the pack's options claim, is no rename.
        if chosen is null then
          select cp.option_choices ->> r.old_id into chosen
          from public.campaign_packs cp
          join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'option' and e.pack_entry_id = option_id
          cross join lateral unnest(private.old_ids_of(e.data)) with ordinality r(old_id, at)
          where cp.campaign_id = campaign
            and cp.option_choices ? r.old_id
            and r.old_id <> option_id
            and not exists (
              select 1 from public.library_entries x
              where x.pack_id = e.pack_id and x.kind = 'option' and x.pack_entry_id = r.old_id
            )
            and not exists (
              select 1 from public.library_entries y
              where y.pack_id = e.pack_id and y.kind = 'option' and y.id <> e.id
                and r.old_id = any (private.old_ids_of(y.data))
            )
          order by r.at, cp.priority desc, cp.pack_id
          limit 1;
        end if;
        -- None stored: the option's own default, as the app reads it (campaignSetting.ts, choiceInPlay). An option that
        -- declares none has no choice, and neither has one that extends another; of two packs' options with this id, the
        -- app reads the first by entry id.
        if chosen is null then
          select case
              when not coalesce(jsonb_typeof(e.data -> 'extends') = 'string' and private.stock_trim(e.data ->> 'extends') <> '', false)
                and jsonb_typeof(e.data -> 'default') = 'string' then e.data ->> 'default'
            end into chosen
          from public.campaign_packs cp
          join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'option' and e.pack_entry_id = option_id
          where cp.campaign_id = campaign
          order by e.id
          limit 1;
        end if;
        if chosen = coalesce(nullif(private.stock_trim(split_part(piece, ':', 2)), ''), 'on') then
          switched_on := true;
          exit;
        end if;
      end loop;
      if not switched_on then
        return null;
      end if;
    end if;
    every := private.amount_seconds(
      case when private.whole_of(weather -> 'rollEvery' -> 'value') is not null or (weather -> 'rollEvery' ->> 'value') = '0'
        then weather -> 'rollEvery' else '{"value": 1, "unit": "day"}'::jsonb end,
      units);
  end if;
  return case when every > 0 then every end;
end;
$$;

-- 3. Persons, creatures and tables by an old id (#483) ------------------------------------------------------------------

-- As it was, but for the reading of the old ids.
-- builds on: private.pack_being from 20261226021621_scene_2058_person_box.sql
create or replace function private.pack_being(pack uuid, the_kind text, being text) returns setof public.library_entries
language sql stable security definer set search_path = '' as $$
  with asked as (
    select nullif(private.stock_trim(being), '') as id
  ), claimed as (
    select e.id from asked a, public.library_entries e
    where e.pack_id = pack and e.kind = the_kind and e.data ? 'replaces' and a.id = any (private.old_ids_of(e.data))
      and not exists (select 1 from public.library_entries o where o.pack_id = pack and o.kind = the_kind and o.pack_entry_id = a.id)
  )
  select e.* from asked a, public.library_entries e
  where e.pack_id = pack and e.kind = the_kind
    and (e.pack_entry_id = a.id or (e.id in (select c.id from claimed c) and (select count(*) from claimed) = 1));
$$;

-- As it was, but for the reading of the old ids (three times).
-- builds on: private.magic_key from 20261226021629_scene_2090_encounter_magic.sql
create or replace function private.magic_key(campaign uuid, place uuid, item_key text) returns table (source text, pack uuid, at integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  part text[];
  own uuid := (select p.pack_id from public.places p where p.id = place and p.campaign_id = campaign);
  entry public.library_entries;
begin
  if item_key ~ '^\d{1,4}:thing$' then
    if own is not null then
      return query select 'place'::text, own, split_part(item_key, ':', 1)::integer;
    end if;
    return;
  end if;
  -- An encounter's treasure: its log key is its own, so that one row met twice gives twice; the item is the table's.
  part := regexp_match(item_key, '^held:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}):(\d{1,4})\.(\d{1,4})\.thing\.([a-z0-9][a-z0-9_.-]*)$');
  if part is not null and char_length(split_part(item_key, ':', 3)) < 80 and exists (select 1 from public.waiting_encounters w where w.id = part[1]::uuid and w.campaign_id = campaign) then
    -- Only where every table that answers to this id gives the same thing there. The tables are one then, so the place's
    -- own pack does not matter: a row shown for one encounter is shown for all.
    if (
      select count(distinct jsonb_build_array(t.thing -> 'itemId', t.thing -> 'itemRef', t.thing -> 'text', t.thing -> 'magicItem')) from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
      cross join lateral (select e.data #> array['rows', part[2], 'treasure', part[3]] as thing) t
      where e.kind = 'table' and (e.pack_entry_id = part[4] or (e.data ? 'replaces' and part[4] = any (private.old_ids_of(e.data))))
    ) = 1 then
      return query select k.source, k.pack, k.at from private.magic_key(campaign, null, 'table:' || part[4] || ':' || part[2] || ':' || part[3]) k;
    end if;
    return;
  end if;
  part := regexp_match(item_key, '^(held|table):([a-z0-9][a-z0-9_.-]{0,79}):([a-z0-9][a-z0-9_.-]{0,79})(?::(\d{1,4}))?$');
  if part is null or (part[1] = 'table') <> (part[4] is not null) or (part[1] = 'table' and part[3] !~ '^\d{1,4}$') then
    return;
  end if;
  select e.* into entry from public.library_entries e
  join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
  where e.kind = case part[1] when 'held' then 'npc' else 'table' end
    and (e.pack_entry_id = part[2] or (e.data ? 'replaces' and part[2] = any (private.old_ids_of(e.data))))
  order by (e.pack_id = own) desc nulls last, (e.pack_entry_id = part[2]) desc, cp.priority desc, e.pack_id::text
  limit 1;
  if entry.id is null then
    return;
  end if;
  if part[1] = 'table' then
    return query select 'table:' || entry.pack_entry_id, entry.pack_id,
      part[4]::integer + coalesce(sum(case when jsonb_typeof(r.value -> 'treasure') = 'array' then jsonb_array_length(r.value -> 'treasure') else 0 end), 0)::integer
    from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'rows') = 'array' then entry.data -> 'rows' else '[]'::jsonb end) with ordinality r(value, ord)
    where r.ord <= part[3]::integer
    -- Only a treasure line the row has: never the next row's.
    having part[4]::integer < coalesce(jsonb_array_length(case when jsonb_typeof(entry.data -> 'rows' -> part[3]::integer -> 'treasure') = 'array'
      then entry.data -> 'rows' -> part[3]::integer -> 'treasure' end), 0);
    return;
  end if;
  -- Only where everyone who answers to this id and holds the thing holds the same one, in the item, the words and the magic.
  if (
    select count(distinct held.thing) from public.library_entries e
    join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
    cross join lateral (
      select jsonb_build_array(h.value -> 'itemId', h.value -> 'itemRef', h.value -> 'text', h.value -> 'magicItem') as thing
      from jsonb_array_elements(case when jsonb_typeof(e.data -> 'holds') = 'array' then e.data -> 'holds' else '[]'::jsonb end) with ordinality h(value, ord)
      where case when part[3] ~ '^holds-\d{1,4}$' then h.ord = substr(part[3], 7)::integer
        else part[3] = coalesce(nullif(private.stock_trim(h.value ->> 'itemId'), ''), private.stock_trim(regexp_replace(h.value ->> 'itemRef', '^[^:]*:', ''))) end
      order by h.ord limit 1
    ) held
    where e.kind = 'npc' and (e.pack_entry_id = part[2] or (e.data ? 'replaces' and part[2] = any (private.old_ids_of(e.data))))
  ) > 1 then
    return;
  end if;
  return query select 'npc:' || entry.pack_entry_id, entry.pack_id, (h.ord - 1)::integer
  from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'holds') = 'array' then entry.data -> 'holds' else '[]'::jsonb end) with ordinality h(value, ord)
  where case when part[3] ~ '^holds-\d{1,4}$' then h.ord = substr(part[3], 7)::integer
    else part[3] = coalesce(nullif(private.stock_trim(h.value ->> 'itemId'), ''), private.stock_trim(regexp_replace(h.value ->> 'itemRef', '^[^:]*:', ''))) end
  order by h.ord limit 1;
end;
$$;

-- As it was, but for the reading of the old ids.
-- builds on: private.place_row_words from 20261226021635_scene_2092_table_titles.sql
create or replace function private.place_row_words(campaign uuid, pack uuid, entry_id text, book_row text, tapped_row integer, out words jsonb, out at integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  raw jsonb;
  block jsonb;
  tap jsonb;
  creature boolean;
  beings integer;
  alias text;
  named boolean;
  the_table jsonb;
  table_name text;
  players_title jsonb;
  players_view jsonb;
  heads jsonb;
  cells jsonb;
begin
  if book_row ~ '^[a-z0-9-]+$' then
    select b.value, b.ord into raw, at
    from private.location_now(pack, entry_id) e
    cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data #> '{gm,text,blocks}') = 'array' then e.data #> '{gm,text,blocks}' else '[]'::jsonb end) with ordinality b(value, ord)
    where jsonb_typeof(b.value -> 'id') = 'string' and private.stock_trim(b.value ->> 'id') = book_row
      and private.book_block(b.value) is not null
    order by b.ord limit 1;
  end if;
  block := private.book_block(raw);
  if block is null or block ? 'source' or block ? 'statLine' then
    raise exception 'That row isn''t in the book''s text any more.';
  end if;
  tap := case when jsonb_typeof(raw -> 'tap') = 'object' then raw -> 'tap' else '{}'::jsonb end;
  if tap ? 'fight' then
    raise exception 'Players never see a Danger box.';
  end if;

  if block ? 'table' or block ? 'tableRef' then
    if tapped_row is null then
      raise exception 'Pick a row of the table first.';
    end if;
    if block ? 'table' then
      the_table := block -> 'table';
      -- The title the pack wrote for players, from the raw block (private.book_block keeps only what it knows). None, or
      -- a blank one: the printed title. One that isn't words, or is over 200 characters: no title, never the printed one.
      players_title := raw #> '{table,playerView,title}';
      table_name := case
        when players_title is null or players_title = 'null'::jsonb or (jsonb_typeof(players_title) = 'string' and private.stock_trim(players_title #>> '{}') = '') then private.book_words(the_table -> 'title')
        when length(private.book_words(players_title)) <= 200 then private.book_words(players_title)
        else '' end;
      heads := the_table -> 'columns';
      cells := case when tapped_row >= 0 then the_table -> 'rows' -> tapped_row end;
      -- The roll's column: named by the table's die, or headed by one (or by "Roll").
      if the_table ? 'die' or private.stock_trim(heads ->> 0) ~* '^(roll|\d*d\d+%?)$' then
        heads := heads - 0;
        cells := cells - 0;
      end if;
    else
      -- By id, as written (private.book_block turned its marks into words). Its name for players, as a person's
      -- (private.players_alias): null when the pack wrote none, '' when players can't be given one. The
      -- importer names a table with no name by its id, which players never read.
      select e.data, coalesce(private.players_alias(e), private.book_words(to_jsonb(nullif(e.name, e.pack_entry_id)))) into the_table, table_name
      from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
      where e.kind = 'table' and (e.pack_entry_id = private.stock_trim(raw ->> 'tableRef')
        or (e.data ? 'replaces' and private.stock_trim(raw ->> 'tableRef') = any (private.old_ids_of(e.data))))
      order by (e.pack_id = pack) desc, (e.pack_entry_id = private.stock_trim(raw ->> 'tableRef')) desc, cp.priority desc, e.pack_id::text
      limit 1;
      cells := case when tapped_row >= 0 and jsonb_typeof(the_table -> 'rows') = 'array' then the_table -> 'rows' -> tapped_row end;
      heads := '[]'::jsonb;
      -- What the row says, as the app's table reader takes it (tables.ts): a cell a column, or its one result.
      if jsonb_typeof(coalesce(cells -> 'results', cells -> 'cells', cells -> 'values')) = 'array' then
        heads := case when jsonb_typeof(the_table -> 'columns') = 'array' then the_table -> 'columns' else heads end;
        cells := coalesce(cells -> 'results', cells -> 'cells', cells -> 'values');
      else
        cells := coalesce(cells -> 'result', cells -> 'value');
        cells := case when jsonb_typeof(cells) = 'number' or private.book_words(cells) is not null then jsonb_build_array(cells) end;
      end if;
    end if;
    -- A `playerView` that isn't an object, or that holds only the key of the other kind of table, is one that can't be
    -- used: no title, never the printed one.
    players_view := case when block ? 'table' then raw #> '{table,playerView}' else the_table -> 'playerView' end;
    if jsonb_typeof(players_view) <> 'null' and (jsonb_typeof(players_view) <> 'object'
      or (players_view ?| array['title', 'name'] and not players_view ? case when block ? 'table' then 'title' else 'name' end)) then
      table_name := '';
    end if;
    -- Only words and numbers, whatever the pack wrote.
    select jsonb_agg(case when jsonb_typeof(c.value) in ('string', 'number') then c.value else '""'::jsonb end order by c.ord) into cells
    from jsonb_array_elements(case when jsonb_typeof(cells) = 'array' then cells else '[]'::jsonb end) with ordinality c(value, ord);
    if cells is null then
      raise exception 'That row isn''t in the table any more.';
    end if;
    select coalesce(jsonb_agg(case when jsonb_typeof(c.value) in ('string', 'number') then c.value else '""'::jsonb end order by c.ord), '[]'::jsonb) into heads
    from jsonb_array_elements(heads) with ordinality c(value, ord);
    block := jsonb_build_object('table', private.plain_link_marks(
      jsonb_build_object('title', coalesce(table_name, ''), 'columns', heads, 'rows', jsonb_build_array(cells))));
  elsif tapped_row is not null then
    raise exception 'That row isn''t a table.';
  elsif block ? 'box' then
    if tap ? 'npc' then
      block := private.person_for_players(pack, tap -> 'npc');
      if block is null then
        raise exception 'The pack doesn''t have this person, or keeps their name from players.';
      end if;
      words := jsonb_build_object('blocks', jsonb_build_array(block || '{"named": true}'::jsonb));
      return;
    end if;
    creature := exists (select 1 from jsonb_array_elements(block -> 'box') b where b.value ? 'statLine');
    -- A box that names a creature (a stat line's `statBlockId`, whatever the line says; the place's own pack's, else an
    -- attached pack's: the one with that id before one that replaced it, then in the packs' order) with a name for
    -- players: that one is the title. With two creatures, or one whose name for players can't be given, no title: it may
    -- hold the printed name.
    if block ? 'title' then
      select count(distinct k.id), max(k.alias) into beings, alias
      from jsonb_array_elements(raw -> 'box') b(value)
      cross join lateral (
        select e.id, private.players_alias(e) as alias
        from (select pack as id, null::integer as priority union all select cp.pack_id, cp.priority from public.campaign_packs cp where cp.campaign_id = campaign) p
        cross join lateral private.pack_being(p.id, 'statBlock', b.value ->> 'statBlockId') e
        order by (p.id = pack) desc, (e.pack_entry_id = private.stock_trim(b.value ->> 'statBlockId')) desc, p.priority desc, p.id::text
        limit 1
      ) k
      where jsonb_typeof(b.value) = 'object';
      if beings = 1 and alias <> '' then
        block := block || jsonb_build_object('title', alias);
      elsif alias is not null then
        block := block - 'title';
      end if;
    end if;
    named := block ? 'title' and raw -> 'aloud' is distinct from 'true'::jsonb
      and ((tap = '{}'::jsonb and exists (
        select 1 from jsonb_array_elements(raw -> 'box') b(value)
        where jsonb_typeof(b.value) = 'object' and b.value ? 'statLine' and jsonb_typeof(b.value -> 'statBlockId') = 'string' and private.stock_trim(b.value ->> 'statBlockId') <> ''
      )) or ((select count(*) from jsonb_object_keys(tap)) = 1 and private.book_words(tap -> 'item') is not null));
    select coalesce(jsonb_agg(b.value order by b.ord), '[]'::jsonb) into cells
    from jsonb_array_elements(block -> 'box') with ordinality b(value, ord)
    where b.value ?| case when creature then array['p', 'h'] else array['p', 'h', 'lead', 'list'] end;
    if jsonb_array_length(cells) = 0 and not (block ? 'title') then
      raise exception 'That row has no words players may read.';
    end if;
    -- Only a name left: a heading, since a box with no blocks is no block to the reader.
    block := case when jsonb_array_length(cells) = 0 then jsonb_build_object('h', block -> 'title') else block || jsonb_build_object('box', cells) end
      || case when named then '{"named": true}'::jsonb else '{}'::jsonb end;
  end if;
  if raw -> 'aloud' = 'true'::jsonb and block ?| array['p', 'box'] then
    block := block || '{"aloud": true}'::jsonb;
  end if;
  words := jsonb_build_object('blocks', jsonb_build_array(block));
end;
$$;

-- 4. What a patch takes out by an old id (#2129) ------------------------------------------------------------------------

-- As it was, but for the last part of "By id". A copy that claims nothing itself may be named by the claim of the copy on
-- top, so the old ids of each pack's copy of the entry are looked at, and the early way out for an entry with no `replaces` is gone.
-- builds on: private.entry_in_play from 20270102000005_speed_2310_players_scene_plans.sql
create or replace function private.entry_in_play(campaign uuid, entry uuid, settled jsonb, any_part boolean, doubt boolean) returns boolean
language plpgsql stable security definer cost 1000 set search_path = '' as $$
#variable_conflict use_column
begin
  return (
  select not e.removed
    and (entry_in_play.any_part or private.part_in_play(entry_in_play.campaign, e.pack_id, case when jsonb_typeof(w.whole -> 'part') = 'string' then private.stock_trim(w.whole ->> 'part') else '' end))
    and private.spec_in_play(entry_in_play.settled, coalesce(nullif(spec.of_option, ''), spec.of_older), false, entry_in_play.doubt)
    and not exists (
      -- A patch that takes entries out (patches.ts: `option: null`). The cheap tests come first: a pack may have many patches,
      -- and nearly none is about this entry.
      select 1
      from public.campaign_packs cp
      join public.library_entries t on t.pack_id = cp.pack_id and t.kind = 'patch' and not t.removed
      left join public.library_entry_secrets h on h.id = t.id
      cross join lateral (select t.data || coalesce(h.data, '{}'::jsonb) as whole) patch
      -- What it matches by; anything that isn't words is left out.
      cross join lateral (
        select case when jsonb_typeof(patch.whole -> 'match' -> 'category') = 'string' then private.stock_trim(patch.whole -> 'match' ->> 'category') else '' end as category,
          case when patch.whole -> 'match' ? 'ids' then array(
            select private.stock_trim(i.value #>> '{}') from jsonb_array_elements(case when jsonb_typeof(patch.whole -> 'match' -> 'ids') = 'array' then patch.whole -> 'match' -> 'ids' else '[]'::jsonb end) i(value)
            where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''
          ) else '{}' end as ids
      ) named
      where cp.campaign_id = entry_in_play.campaign
        and case
          when patch.whole -> 'option' is distinct from 'null'::jsonb or strpos(coalesce(patch.whole -> 'match' ->> 'kind', ''), e.kind) = 0 then false
          else private.stock_trim(patch.whole -> 'match' ->> 'kind') = e.kind
            -- By category: as written, or as a choice of the entry's own may make it (`byOption`), which can't be told.
            and (named.category = '' or case
              when not exists (select 1 from jsonb_each(turns.by_option) b where jsonb_typeof(b.value) = 'object' and b.value ? 'category') then named.category = turns.category
              else not entry_in_play.doubt and (named.category = turns.category or exists (select 1 from jsonb_each(turns.by_option) b where private.stock_trim(b.value ->> 'category') = named.category))
            end)
            -- By id: its own, or an old one that is its alone now.
            and (named.ids = '{}' or e.pack_entry_id = any (named.ids) or exists (
              select 1 from public.campaign_packs op
              join public.library_entries o on o.pack_id = op.pack_id and o.kind = e.kind and o.pack_entry_id = e.pack_entry_id and not o.removed
              left join public.library_entry_secrets oh on oh.id = o.id
              cross join lateral unnest(private.old_ids_of(o.data || coalesce(oh.data, '{}'::jsonb))) r(id)
              where op.campaign_id = entry_in_play.campaign and (o.data ? 'replaces' or oh.data ? 'replaces') and r.id = any (named.ids)
                and private.claimant_of(entry_in_play.campaign, e.kind, r.id, case when entry_in_play.any_part then e.id end) = e.pack_entry_id
            ))
            and private.part_in_play(entry_in_play.campaign, t.pack_id, case when jsonb_typeof(patch.whole -> 'part') = 'string' then private.stock_trim(patch.whole ->> 'part') else '' end)
            and private.spec_in_play(entry_in_play.settled, patch.whole ->> 'byOption', true, not entry_in_play.doubt)
        end
    )
  from public.library_entries e
  left join public.library_entry_secrets s on s.id = e.id
  cross join lateral (select e.data || coalesce(s.data, '{}'::jsonb) as whole) w
  -- A list of specs is any of them.
  cross join lateral (
    select
      coalesce((select string_agg(private.stock_trim(i.value #>> '{}'), ',') from jsonb_array_elements(case jsonb_typeof(w.whole -> 'option') when 'array' then w.whole -> 'option' when 'string' then jsonb_build_array(w.whole -> 'option') else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''), '') as of_option,
      coalesce((select string_agg(private.stock_trim(i.value #>> '{}'), ',') from jsonb_array_elements(case jsonb_typeof(w.whole -> 'onlyWithOption') when 'array' then w.whole -> 'onlyWithOption' when 'string' then jsonb_build_array(w.whole -> 'onlyWithOption') else '[]'::jsonb end) i(value)
        where jsonb_typeof(i.value) = 'string' and private.stock_trim(i.value #>> '{}') <> ''), '') as of_older
  ) spec
  cross join lateral (
    select case when jsonb_typeof(w.whole -> 'category') = 'string' then private.stock_trim(w.whole ->> 'category') else '' end as category,
      case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end as by_option
  ) turns
  where e.id = entry_in_play.entry
  );
end;
$$;

-- 5. The things players may read (#1858) --------------------------------------------------------------------------------

-- As it was, and by an old id that is the item's alone now.
-- builds on: private.item_in_kit from 20261029090000_m4b_rulings_fixes.sql
create or replace function private.item_in_kit(campaign uuid, item text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.campaign_packs cp
    join public.library_entries k on k.pack_id = cp.pack_id and k.kind = 'startingKit'
    where cp.campaign_id = campaign
      and (
        jsonb_path_exists(k.data, '$.items[*] ? (@.itemId == $id)', jsonb_build_object('id', item))
        or jsonb_path_exists(k.data, '$.rolls[*].rows[*].items[*] ? (@.itemId == $id)', jsonb_build_object('id', item))
      )
  ) or exists (
    -- Whose the old id is now is asked last, and only of an id that is named: it looks through every item with an old id.
    select 1 from unnest(private.item_old_ids(campaign, item)) old(id)
    where case when exists (
      select 1 from public.campaign_packs cp
      join public.library_entries k on k.pack_id = cp.pack_id and k.kind = 'startingKit'
      where cp.campaign_id = campaign and (
        jsonb_path_exists(k.data, '$.items[*] ? (@.itemId == $id)', jsonb_build_object('id', old.id))
        or jsonb_path_exists(k.data, '$.rolls[*].rows[*].items[*] ? (@.itemId == $id)', jsonb_build_object('id', old.id))
      )
    ) then private.claimant_of(campaign, 'item', old.id, null) = item else false end
  );
$$;

-- As it was, and by an old id that is the item's alone now.
-- builds on: private.item_in_patron_garb from 20261111190000_dec_hd2_ways_on_read.sql
create or replace function private.item_in_patron_garb(campaign uuid, item text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.campaign_packs cp
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patron'
    where cp.campaign_id = campaign
      and jsonb_path_exists(p.data, '$.holyGarb[*].itemIds[*] ? (@ == $id)', jsonb_build_object('id', item))
  ) or exists (
    -- Whose the old id is now is asked last, and only of an id that is named: it looks through every item with an old id.
    select 1 from unnest(private.item_old_ids(campaign, item)) old(id)
    where case when exists (
      select 1 from public.campaign_packs cp
      join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patron'
      where cp.campaign_id = campaign and jsonb_path_exists(p.data, '$.holyGarb[*].itemIds[*] ? (@ == $id)', jsonb_build_object('id', old.id))
    ) then private.claimant_of(campaign, 'item', old.id, null) = item else false end
  );
$$;

-- As it was, and the same two reasons by an old id: in step with private.item_in_kit and private.item_in_patron_garb.
-- builds on: private.items_open_in from 20261226020110_fix_2066_live_copy_opens.sql
create or replace function private.items_open_in(campaign uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  -- What a starting kit or a patron's holy garb names.
  with named as materialized (
    select v.id #>> '{}' as id
    from public.campaign_packs cp
    join public.library_entries k on k.pack_id = cp.pack_id and k.kind = 'startingKit'
    cross join lateral (
      select jsonb_path_query(k.data, '$.items[*].itemId') as id
      union all
      select jsonb_path_query(k.data, '$.rolls[*].rows[*].items[*].itemId')
    ) v
    where cp.campaign_id = campaign and jsonb_typeof(v.id) = 'string'
    union
    select v.id #>> '{}'
    from public.campaign_packs cp
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patron'
    cross join lateral (select jsonb_path_query(p.data, '$.holyGarb[*].itemIds[*]') as id) v
    where cp.campaign_id = campaign and jsonb_typeof(v.id) = 'string'
  )
  select k.item_id from public.known_items k where k.campaign_id = campaign
  union
  select w.item
  from (
    select distinct on (e.pack_entry_id) e.pack_entry_id as item, private.for_sale(e.data) as on_sale
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets s on s.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where cp.campaign_id = campaign
    order by e.pack_entry_id, e.removed, coalesce(s.overrides ? ('item:' || e.pack_entry_id), false) desc,
      (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text
  ) w
  where w.on_sale
  union
  select n.id from named n
  union
  -- An id that no entry has now: the item that had it before an Update, when it is that item's alone.
  select c.now_id
  from named n
  cross join lateral (select case when not exists (
    select 1 from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = n.id and not e.removed
    where cp.campaign_id = campaign
  ) then private.claimant_of(campaign, 'item', n.id, null) end as now_id) c
  where case when c.now_id is not null then n.id = any (private.item_old_ids(campaign, c.now_id)) else false end;
$$;

-- 6. A camp is written by its commands alone (#1727) --------------------------------------------------------------------

-- As it was, but `writing` is never null: on a connection where no camp command had run, the setting was null, and neither
-- refusal below fired.
-- builds on: private.camp_rules from 20261103172000_m5b_4_camp_rules_fix_2.sql
create or replace function private.camp_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  writing boolean := coalesce(current_setting('grimoire.camp_write', true), '') = 'on';
  free text[] := array['undone', 'version', 'updated_at'];
begin
  if tg_op = 'INSERT' then
    if not writing then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    new.undone := false;
    new.created_by := (select auth.uid());
    if tg_table_name = 'camps' then
      new.applied_at := null;
    end if;
    return new;
  end if;
  if tg_table_name = 'camps' and (writing or reverting) then
    free := array_append(free, 'applied_at');
  end if;
  if not (reverting or (writing and tg_table_name = 'camps'))
    or (to_jsonb(new) - free) is distinct from (to_jsonb(old) - free)
    or (writing and not reverting and new.undone is distinct from old.undone) then
    raise exception 'That can''t be changed.';
  end if;
  if tg_table_name = 'camps' and new.undone and not old.undone
    and exists (select 1 from public.camp_entries e where e.camp_id = new.id and not e.undone) then
    raise exception 'Undo the camp''s steps first.';
  end if;
  -- Nested: a camps row has no `kind` (plpgsql resolves every field in one condition).
  if tg_table_name = 'camp_entries' and new.undone and not old.undone then
    if (to_jsonb(old) ->> 'kind') = 'cook'
      and (select coalesce(sum(e.qty), 0) from public.camp_entries e where e.camp_id = (to_jsonb(old) ->> 'camp_id')::uuid and e.kind = 'cook' and not e.undone and e.id <> old.id)
        < (select count(*) from public.camp_entries e where e.camp_id = (to_jsonb(old) ->> 'camp_id')::uuid and e.kind = 'meal' and e.from_pot and not e.undone) then
      raise exception 'Some of those portions were eaten: undo the meals first.';
    end if;
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

-- realtime-ok: only the campaigns whose players gain an item (a garb or a kit names it by its old id), once.
select private.bump_seen_revs(array(
  select b.id from open_before b
  where b.items is distinct from array(select o.item from private.items_open_in(b.id) o(item) order by 1)
));
