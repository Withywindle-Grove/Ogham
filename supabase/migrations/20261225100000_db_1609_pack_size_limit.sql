-- Ticket #1609 (hardening study S10, database half): public.import_pack refuses a pack that is too large, before it
-- writes anything. Until now it asked only for a list that is not empty, so one import could fill the database and
-- freeze the device of each member who downloads it.
--
-- What it changes, plainly.
--   public.import_pack: three limits (Francis, 22 Dec 2026), asked on a new import and on every save over a stored pack:
--   the whole pack at most 25 MB, at most 20,000 entries, one entry at most 256 KB. An entry of kind `rulesSet` has no
--   limit of its own (23 Dec 2026): a pack may write all its reference panels inside it (07 `gmReference`), and the
--   largest real one is 1,027 KB. It counts in the 25 MB as every entry does. Over any of the limits: code GR413, and
--   nothing is saved. Sizes are of the data as the database holds it, before any compression (pg_column_size of the
--   call's own values); 1 MB is 1,048,576 bytes, as in the picture buckets' limits.
--   What a save adds of its own is not the file's, so it is held to the same limits apart: the entries an Update's Undo
--   writes back as kept (`meta.restore_kept`), and the lists `keep`, `restore_kept`, `places` and `undo_places_of`.
--   Counted with the file, they would refuse an Update, or its Undo, of a pack close to a limit (hard rule 4).
-- Same signature, same security settings and grants; nothing else in the function differs.
-- Adds no table, column or policy. Drops, renames and deletes no data. A pack already stored over a limit stays, and
-- is refused at its next save.

-- builds on: public.import_pack from 20261222121000_fix_1584_log_follows_mask.sql

create or replace function public.import_pack(meta jsonb, entries jsonb, replace_pack_id uuid default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  max_pack_bytes constant bigint := 25 * 1024 * 1024;
  max_entries constant bigint := 20000;
  max_entry_bytes constant bigint := 256 * 1024;
  -- What the app adds to `meta` for a save over a stored pack: no part of the file.
  save_keys constant text[] := array['keep', 'restore_kept', 'places', 'undo_places_of'];
  size record;
  pack uuid;
  was public.packs;
  diff jsonb;
  seen jsonb;
  unidentified text[];
  keep jsonb := case when jsonb_typeof(meta -> 'keep') = 'array' then meta -> 'keep' else '[]'::jsonb end;
  restore_kept jsonb := case
    when replace_pack_id is not null and jsonb_typeof(meta -> 'restore_kept') = 'array' then meta -> 'restore_kept'
    else '[]'::jsonb end;
begin
  if jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) = 0 then
    raise exception 'A pack needs at least one entry.';
  end if;
  -- The limits (#1609), before anything is read or written.
  select count(*) filter (where not e.kept) as file_entries,
         count(*) filter (where e.kept) as kept_entries,
         coalesce(sum(e.bytes) filter (where not e.kept), 0) as file_bytes,
         coalesce(sum(e.bytes) filter (where e.kept), 0) as kept_bytes,
         -- A rules set holds the pack's reference panels, so only the whole pack's limit is asked of it.
         max(e.bytes) filter (where e.kind is distinct from 'rulesSet') as largest
    into size
  from (
    select n ->> 'kind' as kind, pg_column_size(n) as bytes,
      exists (
        select 1 from jsonb_array_elements(restore_kept) k
        where k ->> 'kind' = n ->> 'kind' and k ->> 'pack_entry_id' = n ->> 'pack_entry_id'
      ) as kept
    from jsonb_array_elements(entries) n
  ) e;
  if size.file_entries > max_entries or size.kept_entries > max_entries then
    raise exception 'A pack can hold at most 20,000 entries.' using errcode = 'GR413';
  end if;
  if size.largest > max_entry_bytes then
    raise exception 'One entry of a pack can be at most 256 KB.' using errcode = 'GR413';
  end if;
  if size.file_bytes + pg_column_size(meta - save_keys) > max_pack_bytes
    or size.kept_bytes + pg_column_size(meta) - pg_column_size(meta - save_keys) > max_pack_bytes then
    raise exception 'A pack can be at most 25 MB.' using errcode = 'GR413';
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
    -- An item is the GM's when it is masked in any campaign that uses the pack, before the Update or after it (#1584):
    -- asked here with the categories as they are, on the entry that comes and the one stored, and again once written.
    unidentified := private.unidentified_where_used(replace_pack_id);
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
          when i.kind = 'item' then private.for_sale(i.data) and not private.is_masked(i.data, unidentified) and not private.is_masked(c.whole, unidentified)
          when i.kind = 'patch' then private.patch_open_to_all(replace_pack_id, i.data)
          else true
        end as for_players,
        case
          when c.entry_id is null then 'added'
          when c.name is distinct from i.name or c.visible is distinct from private.visible_of(i.kind, i.data) then 'changed'
          when c.whole is distinct from i.data then 'changed-hidden'
        end as what,
        i.data as now_data, c.whole as was_data
      from incoming i left join current_entries c on c.kind = i.kind and c.entry_id = i.entry_id
      union all
      select c.kind, c.name, 1000000,
        case
          when not private.player_facing_entry(c.kind, c.visible) then false
          when c.kind = 'item' then private.for_sale(c.visible) and not private.is_masked(c.whole, unidentified)
          when c.kind = 'patch' then private.patch_open_to_all(replace_pack_id, c.whole)
            and not private.patch_names_unknown_target(replace_pack_id, c.whole)
          else true
        end,
        'removed', null::jsonb, c.whole
      from current_entries c
      where not exists (select 1 from incoming i where i.kind = c.kind and i.entry_id = c.entry_id)
    )
    -- An item's or a patch's data is kept only where it is asked about again.
    select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'name', name, 'at', at, 'what', what, 'for_players', for_players)
        || case when for_players and kind in ('item', 'patch') then jsonb_build_object('now_data', now_data, 'was_data', was_data) else '{}'::jsonb end), '[]')
      into seen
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
    -- Asked again now the entries are written: this Update may bring the category's mark (#1584), or the secret condition
    -- a patch names (#1232). An item is asked about as it was and as it is. A patch that went is asked only whether what
    -- it names is hidden now: the plain item it named may have gone with it.
    unidentified := private.unidentified_where_used(pack);
    with judged as (
      select x.name, x.at, x.what, x.for_players and case x.kind
          when 'item' then not private.is_masked(x.now_data, unidentified) and not private.is_masked(x.was_data, unidentified)
          when 'patch' then case when x.what = 'removed' then not private.patch_hides_target_field(pack, x.was_data)
            else private.patch_open_to_all(pack, x.now_data)
              and not private.patch_names_unknown_target(pack, x.now_data) end
          else true
        end as for_players
      from jsonb_to_recordset(seen) as x(kind text, name text, at bigint, what text, for_players boolean, now_data jsonb, was_data jsonb)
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
    from judged;
    perform private.log_pack_update(pack, was.version, coalesce(meta ->> 'version', ''), meta ->> 'name', diff);
    perform private.refresh_places(pack, meta -> 'places', meta ->> 'undo_places_of');
  end if;
  return pack;
end;
$$;
