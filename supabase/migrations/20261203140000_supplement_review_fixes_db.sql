-- Spec supplement-import, review fixes, database part (findings 3 and 6, nit 9 of the spec's review on #393).
--
-- What it changes, plainly.
--   1. public.import_pack (finding 3; hard rule 4; ⚑ B-2 ruled A, "Undo updates back to them"): on a save over a stored
--      pack, an entry of the file that `meta.restore_kept` names ([{ kind, pack_entry_id }]) is written as the file
--      has it and marked removed. An Update's Undo uses it to write back the entries kept, marked removed, before the
--      Update (src/modules/library/library.ts, loadBeforeUpdate): one the Update brought back gets its earlier name,
--      data and hidden fields again, marked removed. Before, the Undo marked it removed but left the Update's name and
--      data on it, and the earlier ones were lost. Those entries are left out of what the save logs as the file's, so
--      the Undo logs one the Update brought back as removed. Each row gets one write (the mark rides on the insert). A
--      new import ignores the list, as it ignores `meta.keep`. Same signature, security settings and grants; nothing
--      else differs.
--   2. private.weather_every (finding 6): the weather block's optional rule ("option" or "option:choice") reads the
--      campaign's choice through the option's rename, as the app does (src/modules/library/renamedChoices.ts,
--      madeChoice; replaces.ts, replacedBy): under the option's own id first, as before; with none stored there, under
--      an old id its `replaces` lists, in the order listed, an old id still in the pack or claimed by two of the
--      pack's options read as no rename. Before, a choice stored under the old id was not read after a rename, and the
--      weather stopped. Same signature, security settings and grants; nothing else differs.
--   3. public.campaign_library (nit 9): each row also says whether the entry is kept, marked removed (`removed`). A
--      player's plain read of the entries hides an item that starts unidentified, so the app could not see that mark
--      for its face; it reads it here now. Which rows are sent, and what each holds, is unchanged: hidden fields stay
--      hidden. Postgres cannot add a returned column in place, so the read is dropped and made again with the column
--      added, its grants given again as they were.
-- A function only is dropped (campaign_library, made again at once): no table, column or row is dropped, renamed or
-- deleted, and no stored data is touched. No read rule or grant changes.

-- 1. Import and update ------------------------------------------------------------------------------------------------

-- builds on: public.import_pack from 20261203100000_supplement_316_kept_removed_entries.sql
-- As there, plus `meta.restore_kept` (above): `incoming` leaves those entries out, and the insert marks them removed.
create or replace function public.import_pack(meta jsonb, entries jsonb, replace_pack_id uuid default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  pack uuid;
  was public.packs;
  diff jsonb;
  keep jsonb := case when jsonb_typeof(meta -> 'keep') = 'array' then meta -> 'keep' else '[]'::jsonb end;
  restore_kept jsonb := case
    when replace_pack_id is not null and jsonb_typeof(meta -> 'restore_kept') = 'array' then meta -> 'restore_kept'
    else '[]'::jsonb end;
begin
  if jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) = 0 then
    raise exception 'A pack needs at least one entry.';
  end if;
  if replace_pack_id is null then
    insert into public.packs (name, version, kind, format_version, source, notes, extra_meta)
    values (meta ->> 'name', coalesce(meta ->> 'version', ''), coalesce(meta ->> 'kind', 'setting'),
            coalesce((meta ->> 'format_version')::integer, 1), coalesce(meta ->> 'source', ''), coalesce(meta ->> 'notes', ''),
            coalesce(meta -> 'extra', '{}'::jsonb))
    returning id into pack;
  else
    -- What changes, worked out before anything is written (against whole entries, hidden fields included):
    -- for players, only what they can see; the rest for the GM. Logged in each campaign using the pack. An entry
    -- already kept, marked removed, is not one of the pack's entries any more (#316); nor is one the save writes back
    -- as kept (`restore_kept`).
    select * into was from public.packs p where p.id = replace_pack_id;
    with incoming as (
      select n ->> 'kind' as kind, n ->> 'pack_entry_id' as entry_id, n ->> 'name' as name, coalesce(n -> 'data', '{}'::jsonb) as data, at
      from jsonb_array_elements(entries) with ordinality as t(n, at)
      where not exists (
        select 1 from jsonb_array_elements(restore_kept) k
        where k ->> 'kind' = n ->> 'kind' and k ->> 'pack_entry_id' = n ->> 'pack_entry_id'
      )
    ), current_entries as (
      select e.kind, e.pack_entry_id as entry_id, e.name, e.data as visible, e.data || coalesce(s.data, '{}'::jsonb) as whole
      from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
      where e.pack_id = replace_pack_id and not e.removed
    ), compared as (
      select i.kind, i.name, i.at,
        case
          when not private.player_facing_entry(i.kind, i.data) then false
          when i.kind = 'item' then private.for_sale(i.data)
          when i.kind = 'patch' then private.patch_open_to_all(replace_pack_id, i.data)
          else true
        end as for_players,
        case
          when c.entry_id is null then 'added'
          when c.name is distinct from i.name or c.visible is distinct from private.visible_of(i.kind, i.data) then 'changed'
          when c.whole is distinct from i.data then 'changed-hidden'
        end as what
      from incoming i left join current_entries c on c.kind = i.kind and c.entry_id = i.entry_id
      union all
      select c.kind, c.name, 1000000,
        case
          when not private.player_facing_entry(c.kind, c.visible) then false
          when c.kind = 'item' then private.for_sale(c.visible)
          when c.kind = 'patch' then private.patch_open_to_all(replace_pack_id, c.whole)
          else true
        end,
        'removed'
      from current_entries c
      where not exists (select 1 from incoming i where i.kind = c.kind and i.entry_id = c.entry_id)
    )
    select jsonb_build_object(
      'added', coalesce(jsonb_agg(name order by at, name) filter (where what = 'added' and for_players), '[]'),
      'changed', coalesce(jsonb_agg(name order by at, name) filter (where what = 'changed' and for_players), '[]'),
      'removed', coalesce(jsonb_agg(name order by at, name) filter (where what = 'removed' and for_players), '[]'),
      'gm_added', coalesce(jsonb_agg(name order by at, name) filter (where what = 'added' and not for_players), '[]'),
      'gm_changed', coalesce(jsonb_agg(name order by at, name)
        filter (where what = 'changed-hidden' or (what = 'changed' and not for_players)), '[]'),
      'gm_removed', coalesce(jsonb_agg(name order by at, name) filter (where what = 'removed' and not for_players), '[]')
    ) into diff
    from compared where what is not null;

    update public.packs
    set name = meta ->> 'name', version = coalesce(meta ->> 'version', ''), kind = coalesce(meta ->> 'kind', 'setting'),
        format_version = coalesce((meta ->> 'format_version')::integer, 1), source = coalesce(meta ->> 'source', ''),
        notes = coalesce(meta ->> 'notes', ''), extra_meta = coalesce(meta -> 'extra', '{}'::jsonb)
    where id = replace_pack_id
    returning id into pack;
    if pack is null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    -- Entries no longer in the file go, unless something still uses them (the app names those in meta.keep, #316);
    -- the rest are replaced or added below.
    delete from public.library_entries e
    where e.pack_id = pack
      and not exists (
        select 1 from jsonb_array_elements(entries) n
        where n ->> 'kind' = e.kind and n ->> 'pack_entry_id' = e.pack_entry_id
      )
      and not exists (
        select 1 from jsonb_array_elements(keep) k
        where k ->> 'kind' = e.kind and k ->> 'pack_entry_id' = e.pack_entry_id
      );
    -- Those spared are kept, marked removed: the row and its hidden fields as they are (#316).
    update public.library_entries e
    set removed = true
    where e.pack_id = pack
      and not e.removed
      and not exists (
        select 1 from jsonb_array_elements(entries) n
        where n ->> 'kind' = e.kind and n ->> 'pack_entry_id' = e.pack_entry_id
      );
  end if;

  -- Every entry of the file is written; one `restore_kept` names is marked removed, the rest are not (a write clears
  -- the mark, #316).
  insert into public.library_entries (pack_id, kind, pack_entry_id, name, data, removed)
  select pack, n ->> 'kind', n ->> 'pack_entry_id', n ->> 'name', coalesce(n -> 'data', '{}'::jsonb),
    exists (
      select 1 from jsonb_array_elements(restore_kept) k
      where k ->> 'kind' = n ->> 'kind' and k ->> 'pack_entry_id' = n ->> 'pack_entry_id'
    )
  from jsonb_array_elements(entries) n
  on conflict (pack_id, kind, pack_entry_id) do update set name = excluded.name, data = excluded.data, removed = excluded.removed;

  if replace_pack_id is not null and was.campaign_id is null then
    perform private.log_pack_update(pack, was.version, coalesce(meta ->> 'version', ''), meta ->> 'name', diff);
  end if;
  return pack;
end;
$$;

-- 2. The weather's optional rule, read through a rename ---------------------------------------------------------------

-- builds on: private.weather_every from 20261118160000_p2p_b8_weather_by_day.sql
-- As there, but for the optional rule's choice: with none stored under the option's own id, the one stored under an old
-- id its `replaces` lists (the block marked "Read through a rename" below).
create or replace function private.weather_every(campaign uuid, mode_id text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  n integer := jsonb_array_length(sets);
  rules jsonb := '{}'::jsonb;
  modes jsonb := '[]'::jsonb;
  mode jsonb;
  pace text;
  weather jsonb;
  spec text;
  choices jsonb;
  option_id text;
  chosen text;
  units jsonb;
  every bigint;
  i integer;
begin
  -- The rules set whose modes the campaign uses: the top one with modes (modes.ts, readExploration); the top set
  -- without any.
  for i in reverse n - 1 .. 0 loop
    if exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'exploration' -> 'modes') = 'array' then sets -> i -> 'exploration' -> 'modes' else '[]'::jsonb end) m
      where private.mode_readable(m.value)
    ) then
      rules := sets -> i;
      modes := rules -> 'exploration' -> 'modes';
      exit;
    end if;
  end loop;
  if modes = '[]'::jsonb and n > 0 then
    rules := sets -> (n - 1);
  end if;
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
  -- its ways are counted in, so the lines below give it the setting's day weather: the rules set's weather block at
  -- that block's own rollEvery (a day without one), switched off by its optional rule as in any mode; none without
  -- a block.
  if mode_id = 'app:point-to-point' then
    mode := '{"id": "app:point-to-point", "step": {"value": 1, "unit": "day"}}'::jsonb;
  end if;
  pace := case when lower(mode -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes') then 'turn' else 'day' end;
  weather := case
    when jsonb_typeof(mode -> 'weather') = 'object' then mode -> 'weather'
    when pace = 'day' and jsonb_typeof(rules -> 'weather') = 'object' then rules -> 'weather'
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
    -- Its optional rule ("option" or "option:choice"), off: the weather is skipped entirely (engine ruling 4).
    spec := nullif(trim(coalesce(weather ->> 'onlyWithOption', '')), '');
    if spec is not null then
      select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) into choices
      from public.campaign_packs cp, jsonb_each(cp.option_choices) k where cp.campaign_id = campaign;
      option_id := split_part(spec, ':', 1);
      chosen := choices ->> option_id;
      -- Read through a rename (spec supplement-import, finding 6; renamedChoices.ts, madeChoice): with no choice under
      -- the option's own id, the one its pack stores under an old id the option's `replaces` lists, in the order
      -- listed. As replaces.ts (replacedBy) reads a claim: the option's own id, an old id still one of the pack's
      -- options, or one two of the pack's options claim, is no rename.
      if chosen is null then
        select cp.option_choices ->> r.old_id into chosen
        from public.campaign_packs cp
        join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'option' and e.pack_entry_id = option_id
        cross join lateral jsonb_array_elements_text(
          case when jsonb_typeof(e.data -> 'replaces') = 'array' then e.data -> 'replaces' else '[]'::jsonb end
        ) with ordinality r(old_id, at)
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
              and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? r.old_id
          )
        order by r.at, cp.priority desc, cp.pack_id
        limit 1;
      end if;
      if chosen is distinct from coalesce(nullif(split_part(spec, ':', 2), ''), 'on') then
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
-- As before (replacing a function keeps who may run it; said again so it can't drift).
revoke execute on function private.weather_every(uuid, text) from public, anon, authenticated;
grant execute on function private.weather_every(uuid, text) to service_role;

-- 3. The campaign's library, with the kept mark ------------------------------------------------------------------------

drop function public.campaign_library(uuid, uuid[], uuid, integer);

-- builds on: public.campaign_library from 20261122100000_k22_unidentified_face.sql
-- As there, plus the returned column `removed` (the entry's own mark, #316). Which rows are returned, and their name
-- and data, are unchanged.
create function public.campaign_library(campaign uuid, packs uuid[] default null, after_id uuid default null, page_size integer default 1000)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with open_items as materialized (
    select o.item
    from private.items_open_in(campaign) o(item)
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), masking as materialized (
    select private.unidentified_categories(campaign) as categories
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), rows_read as (
    select e.id, e.pack_id, e.kind, e.pack_entry_id, e.name, e.data, e.removed
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (select private.is_member(campaign))
      and (packs is null or cp.pack_id = any (packs))
      and (after_id is null or e.id > after_id)
      and (
        (select private.is_gm(campaign))
        or (private.player_facing_entry(e.kind, e.data)
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
      )
    order by e.id
    limit least(greatest(coalesce(page_size, 1000), 1), 1000)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    case when f.masked then private.face_name(campaign, f.whole ->> 'appearsAs', r.data ->> 'category') else r.name end,
    case when f.masked then private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed'))
         else r.data end,
    r.removed
  from rows_read r
  left join lateral (
    select w.whole, private.is_masked(w.whole, m.categories) as masked
    from masking m
    cross join lateral (
      select r.data || coalesce((select s.data from public.library_entry_secrets s where s.id = r.id), '{}'::jsonb) as whole
    ) w
    where r.kind = 'item'
  ) f on true
  order by r.id;
$$;
revoke execute on function public.campaign_library(uuid, uuid[], uuid, integer) from public, anon;
grant execute on function public.campaign_library(uuid, uuid[], uuid, integer) to authenticated, service_role;
