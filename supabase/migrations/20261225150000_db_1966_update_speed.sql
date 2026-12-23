-- Ticket #1966: an Update of a large pack finishes inside the 8 seconds a signed-in person's call has. Until now an
-- Update of 5,000 entries ran out of time, and nothing was saved. Measured, the time went to six things:
--   a. the file's entries and the stored ones were matched pair by pair, three times in one Update;
--   b. every entry of the file was written, changed or not;
--   c. each hidden part written moved the pack's stamp, and the stamps of the campaigns using it: thousands of changes to
--      one row in one save, each slower to read than the one before;
--   d. each changed row, in every table, first asked the catalogue which columns link to an account, for a rule only a
--      retired campaign needs;
--   e. what players may read of an entry was worked out as one SQL expression, set up anew for each entry;
--   f. that and the other questions about an entry were asked up to three times for each entry that differs.
--
-- What it changes, plainly. What a save leaves behind is the same: supabase/tests/db-1966-update-speed.test.ts runs the
-- functions before this file and the ones in it on the same packs, and compares.
--   1. public.import_pack: matches by looking up, not pair by pair (a), writes only the entries that differ (b), and asks
--      each question once (f). It locks the pack before it compares, so of two saves at once the last one still wins. A
--      file that names one entry twice is still refused.
--   2. private.visible_of: the same answer, worked out in steps (e).
--   3. private.bump_pack_content_rev: during a save of a pack, a hidden part's own bump is left out (c). The entry it
--      belongs to is written in the same save, and that bump, one for all of them, reaches the same pack and campaigns.
--   4. private.refuse_when_retired: asks whether a change only empties a deleted account's link just before it would
--      refuse, not first (d). It refuses and lets through the same changes as before.
-- One thing differs, and no one sees it: a save that changes no entry no longer moves the pack's content stamp or the
-- campaigns' seen stamps, so devices don't download the same entries again.
-- Same signatures, security settings and grants. Adds no table, column or policy. Drops, renames and deletes no data.

-- builds on: public.import_pack from 20261225100000_db_1609_pack_size_limit.sql
-- builds on: private.visible_of from 20261211020000_lr10_1054_open_panels.sql
-- builds on: private.bump_pack_content_rev from 20261111110000_fix_hidden_data_cache_and_patches.sql
-- builds on: private.refuse_when_retired from 20261124160000_account_deletion_keeps_rows.sql

-- 1. The save ---------------------------------------------------------------------------------------------------------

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
  -- An entry's key is "<kind>/<id>"; no kind or id the library takes holds a slash. Each of these is an object with a
  -- member for each key, so a row is looked up in it (#1966). A join would be planned for a list of about 100 entries,
  -- whatever it holds, and then run pair by pair.
  file_keys jsonb;
  keep_keys jsonb;
  restored_keys jsonb;
  changed_keys jsonb;
  stored_keys jsonb := '{}';
  -- The file's entries that differ from the stored ones, each under its key.
  to_write jsonb;
begin
  if jsonb_typeof(entries) <> 'array' or jsonb_array_length(entries) = 0 then
    raise exception 'A pack needs at least one entry.';
  end if;
  select coalesce(jsonb_object_agg(k.key, true) filter (where k.key is not null), '{}') into restored_keys
  from (select (n ->> 'kind') || '/' || (n ->> 'pack_entry_id') as key from jsonb_array_elements(restore_kept) n) k;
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
      coalesce(restored_keys ? ((n ->> 'kind') || '/' || (n ->> 'pack_entry_id')), false) as kept
    from jsonb_array_elements(entries) n
  ) e;
  if size.file_entries > max_entries or size.kept_entries > max_entries then
    raise exception 'A pack can hold at most 20,000 entries.' using errcode = 'GR413';
  end if;
  if size.largest > max_entry_bytes then
    -- Its key goes with the refusal, for the app to name it (#2059): only the database knows its own size of an entry.
    raise exception 'One entry of a pack can be at most 256 KB.' using errcode = 'GR413', detail = coalesce((
      select (n ->> 'kind') || '/' || (n ->> 'pack_entry_id') from jsonb_array_elements(entries) n
      where n ->> 'kind' is distinct from 'rulesSet' order by pg_column_size(n) desc limit 1), '');
  end if;
  if size.file_bytes + pg_column_size(meta - save_keys) > max_pack_bytes
    or size.kept_bytes + pg_column_size(meta) - pg_column_size(meta - save_keys) > max_pack_bytes then
    raise exception 'A pack can be at most 25 MB.' using errcode = 'GR413';
  end if;
  -- An entry named twice: refused, as the insert below refuses it, since only its last copy would be found by its key.
  if exists (
    select 1 from jsonb_array_elements(entries) n
    where n ->> 'kind' is not null and n ->> 'pack_entry_id' is not null
    group by n ->> 'kind', n ->> 'pack_entry_id' having count(*) > 1
  ) then
    raise exception 'A pack can hold an entry only once.' using errcode = '21000';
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
    -- Locked first (#1966): only what differs is written, so a save that waits for another of the same pack must compare
    -- with what that one leaves. (A person who may not change the pack gets no row, and the update below refuses them.)
    -- `no key`: a row that only points at the pack, such as a shared section, does not wait for the save.
    select * into was from public.packs p where p.id = replace_pack_id for no key update;
    -- An item is the GM's when it is masked in any campaign that uses the pack, before the Update or after it (#1584):
    -- asked here with the categories as they are, on the entry that comes and the one stored, and again once written.
    unidentified := private.unidentified_where_used(replace_pack_id);
    with incoming as (
      select n ->> 'kind' as kind, n ->> 'pack_entry_id' as entry_id, n ->> 'name' as name, coalesce(n -> 'data', '{}'::jsonb) as data, at
      from jsonb_array_elements(entries) with ordinality as t(n, at)
      where not coalesce(restored_keys ? ((n ->> 'kind') || '/' || (n ->> 'pack_entry_id')), false)
    ), current_entries as (
      -- The hidden part by its key, not by a join: on a table without fresh statistics a join is run pair by pair (#1966).
      select e.kind, e.pack_entry_id as entry_id, e.name, e.data as visible,
        e.data || coalesce((select s.data from public.library_entry_secrets s where s.id = e.id), '{}'::jsonb) as whole
      from public.library_entries e
      where e.pack_id = replace_pack_id and not e.removed
    ), compared as materialized (
      -- A full join, which is never run pair by pair, and materialized, so each question is asked once for an entry
      -- (#1966). `i.at` is null for a stored entry the file leaves out.
      select i.kind || '/' || i.entry_id as key, coalesce(i.kind, c.kind) as kind,
        case when i.at is null then c.name else i.name end as name, coalesce(i.at, 1000000) as at,
        case
          when i.at is null then
            case
              when not private.player_facing_entry(c.kind, c.visible) then false
              when c.kind = 'item' then private.for_sale(c.visible) and not private.is_masked(c.whole, unidentified)
              when c.kind = 'patch' then private.patch_open_to_all(replace_pack_id, c.whole)
                and not private.patch_names_unknown_target(replace_pack_id, c.whole)
              else true
            end
          when not private.player_facing_entry(i.kind, i.data) then false
          when i.kind = 'item' then private.for_sale(i.data) and not private.is_masked(i.data, unidentified) and not private.is_masked(c.whole, unidentified)
          when i.kind = 'patch' then private.patch_open_to_all(replace_pack_id, i.data)
          else true
        end as for_players,
        case
          when i.at is null then 'removed'
          when c.entry_id is null then 'added'
          when c.name is distinct from i.name or c.visible is distinct from private.visible_of(i.kind, i.data) then 'changed'
          when c.whole is distinct from i.data then 'changed-hidden'
        end as what,
        i.data as now_data, c.whole as was_data
      from incoming i full join current_entries c on c.kind = i.kind and c.entry_id = i.entry_id
    )
    -- An item's or a patch's data is kept only where it is asked about again.
    select coalesce(jsonb_agg(jsonb_build_object('key', key, 'kind', kind, 'name', name, 'at', at, 'what', what, 'for_players', for_players)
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
    select coalesce(jsonb_object_agg(k.key, true) filter (where k.key is not null), '{}') into file_keys
    from (select (n ->> 'kind') || '/' || (n ->> 'pack_entry_id') as key from jsonb_array_elements(entries) n) k;
    select coalesce(jsonb_object_agg(k.key, true) filter (where k.key is not null), '{}') into keep_keys
    from (select (n ->> 'kind') || '/' || (n ->> 'pack_entry_id') as key from jsonb_array_elements(keep) n) k;
    select coalesce(jsonb_object_agg(s ->> 'key', true) filter (where s ->> 'key' is not null), '{}') into changed_keys
    from jsonb_array_elements(seen) s;
    select coalesce(jsonb_object_agg(k.key, k.n) filter (where changed_keys ? k.key or restored_keys ? k.key), '{}') into to_write
    from (select (n ->> 'kind') || '/' || (n ->> 'pack_entry_id') as key, n from jsonb_array_elements(entries) n) k;
  end if;

  -- From here each hidden part is written with its entry, whose own bump moves the pack's stamp once for all of them
  -- (private.bump_pack_content_rev, #1966).
  perform set_config('grimoire.saving_pack', 'on', true);
  if replace_pack_id is not null then
    -- Entries no longer in the file go, unless something still uses them (the app names those in meta.keep, #316);
    -- the rest are replaced or added below.
    delete from public.library_entries e
    where e.pack_id = pack
      and not file_keys ? (e.kind || '/' || e.pack_entry_id)
      and not keep_keys ? (e.kind || '/' || e.pack_entry_id);
    -- Those spared are kept, marked removed: the row and its hidden fields as they are (#316).
    update public.library_entries e
    set removed = true
    where e.pack_id = pack
      and not e.removed
      and not file_keys ? (e.kind || '/' || e.pack_entry_id);
    -- A stored entry the file changes. One `restore_kept` names is marked removed, the rest are not (a write clears the
    -- mark, #316). An entry the file leaves as it is, is not written.
    update public.library_entries e
    set name = to_write -> (e.kind || '/' || e.pack_entry_id) ->> 'name',
        data = coalesce(to_write -> (e.kind || '/' || e.pack_entry_id) -> 'data', '{}'::jsonb),
        removed = restored_keys ? (e.kind || '/' || e.pack_entry_id)
    where e.pack_id = pack
      and to_write ? (e.kind || '/' || e.pack_entry_id);
    select coalesce(jsonb_object_agg(e.kind || '/' || e.pack_entry_id, true), '{}') into stored_keys
    from public.library_entries e where e.pack_id = pack;
  end if;

  -- Every entry of the file the pack does not hold yet, marked as above. (`on conflict`: one saved from elsewhere since.)
  insert into public.library_entries (pack_id, kind, pack_entry_id, name, data, removed)
  select pack, n ->> 'kind', n ->> 'pack_entry_id', n ->> 'name', coalesce(n -> 'data', '{}'::jsonb),
    coalesce(restored_keys ? ((n ->> 'kind') || '/' || (n ->> 'pack_entry_id')), false)
  from jsonb_array_elements(entries) n
  where not coalesce(stored_keys ? ((n ->> 'kind') || '/' || (n ->> 'pack_entry_id')), false)
  on conflict (pack_id, kind, pack_entry_id) do update set name = excluded.name, data = excluded.data, removed = excluded.removed;
  perform set_config('grimoire.saving_pack', '', true);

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

-- 2. What players may read of an entry ------------------------------------------------------------------------------------

-- The same answer as before, in steps: as one SQL expression, each call set up every part of it anew, a rules set's too,
-- for an entry of any kind (0.4 ms an entry, asked of every entry of an Update; #1966).
create or replace function private.visible_of(kind text, data jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  keys text[] := private.hidden_keys(kind, data);
  labels text[] := private.one_hidden_labels(data);
  visible jsonb := data - keys - 'gmOnly';
  listed text[];
begin
  if kind = 'rulesSet' then
    if jsonb_typeof(data -> 'magicItems' -> 'charges') = 'object' then
      visible := visible || jsonb_build_object('magicItems', jsonb_build_object('charges', data -> 'magicItems' -> 'charges'));
    end if;
    if 'byOption' = any (keys) then
      visible := visible || jsonb_build_object('byOption', private.overrides_for_players(data));
    end if;
    -- The parts the rules set's own gmOnly list names stay the GM's whole.
    listed := array(select jsonb_array_elements_text(case when jsonb_typeof(data -> 'gmOnly') = 'array' then data -> 'gmOnly' else '[]'::jsonb end));
    if 'gmReference' = any (keys) and not ('gmReference' = any (listed))
      and coalesce(jsonb_array_length(private.gm_reference_for_players(data -> 'gmReference')), 0) > 0 then
      visible := visible || jsonb_build_object('gmReference', private.gm_reference_for_players(data -> 'gmReference'));
    end if;
    if 'specialSeasons' = any (keys) and not ('specialSeasons' = any (listed)) then
      visible := visible || jsonb_build_object('specialSeasons', private.special_seasons_for_players(data -> 'specialSeasons'));
    end if;
    if 'weather' = any (keys) and (data -> 'weather' -> 'gmOnly') is distinct from 'true'::jsonb and not ('weather' = any (listed)) then
      visible := visible || jsonb_build_object('weather', private.weather_for_players(data -> 'weather'));
    end if;
    if 'exploration' = any (keys) and (data -> 'exploration' -> 'gmOnly') is distinct from 'true'::jsonb and not ('exploration' = any (listed)) then
      visible := visible || jsonb_build_object('exploration', private.exploration_for_players(data -> 'exploration'));
    end if;
  end if;
  if cardinality(labels) > 0 and not ('fields' = any (keys)) then
    visible := visible || jsonb_build_object('fields', (data -> 'fields') - labels);
  end if;
  return visible;
end;
$$;

-- 3. The pack's stamp ---------------------------------------------------------------------------------------------------

-- As before, but for the first lines: a hidden part written during a save of its pack leaves the bump to its entry.
create or replace function private.bump_pack_content_rev() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reached uuid[];
begin
  -- public.import_pack writes (or deletes) the entry of every hidden part it touches in the same statement, and that
  -- entry's bump below reaches the same pack, and the same campaigns by the same kinds (#1966).
  if tg_table_name = 'library_entry_secrets' and current_setting('grimoire.saving_pack', true) = 'on' then
    return null;
  end if;
  perform set_config('grimoire.bump_content_rev', 'on', true);
  update public.packs p set content_rev = p.content_rev + 1
  where p.id in (select distinct c.pack_id from changed c);
  perform set_config('grimoire.bump_content_rev', '', true);

  if tg_table_name = 'library_entries' then
    select array_agg(distinct cp.campaign_id) into reached
    -- A save of a pack writes only what differs, but reaches the campaigns every kind the pack holds would (#1966): the
    -- categories its rules set names, say, decide which items of the other packs a player may see.
    from (
      select c.pack_id, c.kind from changed c
      union
      select e.pack_id, e.kind from public.library_entries e
      where current_setting('grimoire.saving_pack', true) = 'on' and e.pack_id in (select c.pack_id from changed c)
    ) ch
    join public.campaign_packs cp on cp.pack_id = ch.pack_id
    where ch.kind in ('item', 'startingKit')
      or exists (
        select 1 from public.campaign_packs alongside
        join public.library_entries t on t.pack_id = alongside.pack_id and t.kind = 'patch'
        where alongside.campaign_id = cp.campaign_id and t.data -> 'match' ->> 'kind' = ch.kind
      );
  else
    -- The hidden part: its entry says which kind it is (an entry deleted with it bumped through library_entries).
    select array_agg(distinct cp.campaign_id) into reached
    from (select distinct e.pack_id, e.kind from changed c join public.library_entries e on e.id = c.id) ch
    join public.campaign_packs cp on cp.pack_id = ch.pack_id
    where ch.kind in ('item', 'startingKit')
      or exists (
        select 1 from public.campaign_packs alongside
        join public.library_entries t on t.pack_id = alongside.pack_id and t.kind = 'patch'
        where alongside.campaign_id = cp.campaign_id and t.data -> 'match' ->> 'kind' = ch.kind
      );
  end if;
  if reached is not null then
    perform private.bump_seen_revs(private.campaigns_sharing_packs(reached));
  end if;
  return null;
end;
$$;

-- 4. The retired campaign's guard -----------------------------------------------------------------------------------------

-- As before, but the question about a deleted account's link (private.gone_account_cleared, which reads the catalogue) is
-- asked only of a change that would be refused.
create or replace function private.refuse_when_retired() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  this_row jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  campaign uuid;
begin
  if tg_table_name = 'campaigns' then
    if tg_op = 'UPDATE' then
      if old.retired_at is null then
        -- Retiring: the database stamps the time.
        if new.retired_at is not null then
          new.retired_at := now();
        end if;
        return new;
      end if;
      -- Retired: only bringing it back, with nothing else changed.
      if new.retired_at is null
        and (to_jsonb(new) - 'retired_at' - 'updated_at') = (to_jsonb(old) - 'retired_at' - 'updated_at') then
        return new;
      end if;
      -- Or an account deleted while it is linked to the campaign (below).
      if private.gone_account_cleared(tg_relid, to_jsonb(old), to_jsonb(new)) then
        return new;
      end if;
      raise exception 'This campaign is retired, so nothing in it can change.';
    end if;
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  -- Deletes that follow from another change (a cascade) go through.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  if tg_table_name = 'actor_secrets' then
    select a.campaign_id into campaign from public.actors a where a.id = (this_row ->> 'actor_id')::uuid;
  elsif tg_table_name in ('library_entries', 'library_entry_secrets') then
    select p.campaign_id into campaign from public.packs p where p.id = (this_row ->> 'pack_id')::uuid;
  else
    campaign := (this_row ->> 'campaign_id')::uuid;
  end if;
  if private.campaign_is_retired(campaign) then
    -- An account deleted while it is linked to rows in a retired campaign: the row stays, its link emptied (Francis,
    -- 2026-11-24). Nothing else.
    if tg_op = 'UPDATE' and private.gone_account_cleared(tg_relid, to_jsonb(old), to_jsonb(new)) then
      return new;
    end if;
    raise exception 'This campaign is retired, so nothing in it can change.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
