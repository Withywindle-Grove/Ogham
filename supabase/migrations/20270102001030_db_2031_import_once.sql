-- Issue #2031: an import whose request arrives twice makes one pack. public.import_pack did not look for a pack an earlier
-- copy of its request had made, so two copies made two packs with the same name in the library. Now a new import first
-- waits for any other copy of its call (private.hold_request, #1092), then answers with the pack that copy made.
--   - Which pack a request made is written down in a table of its own, private.pack_requests: a pack in a library belongs
--     to no campaign, so no line of the log names it. The row goes with its pack: a copy that arrives after the pack was
--     deleted makes it anew, and never answers with a pack that is gone.
--   - Its key is the person, the request id and the part of the request, as the lock's. Another person's request, another
--     part of one request, and an import with no request id make their own packs, as before.
--   - A save over a stored pack (`replace_pack_id`) is as it was.
-- public.give_find, also named in #2031, needs nothing: private.lock_treasure (#1659) already holds up the second copy.
-- Tests: supabase/tests/db-2031-pack-and-find-once.test.ts.
--
-- builds on: public.import_pack from 20261225150000_db_1966_update_speed.sql
-- Adds the table private.pack_requests and the functions private.pack_of_request and private.note_pack_request. Replaces
-- public.import_pack, word for word but for its two calls; the same signature, security setting and grants. Drops,
-- renames and deletes nothing; changes no row and no access rule.
-- no-canary: the table and both functions are in `private`, which the API does not serve; no signed-in person may read
-- the table, and private.pack_of_request answers only with the caller's own pack.

create table private.pack_requests (
  pack_id uuid primary key references public.packs (id) on delete cascade,
  user_id uuid not null,
  request_id uuid not null,
  request_part integer not null,
  created_at timestamptz not null default now(),
  unique (user_id, request_id, request_part)
);
alter table private.pack_requests enable row level security;
revoke all on table private.pack_requests from public, anon, authenticated;

-- The pack another copy of this call made; null when there is none. Waits until no other copy is at work.
create function private.pack_of_request() returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  made uuid;
begin
  perform private.hold_request();
  begin
    select r.pack_id into made from private.pack_requests r
    where r.user_id = (select auth.uid()) and r.request_id = (tag ->> 'requestId')::uuid and r.request_part = (tag ->> 'part')::integer;
  exception when others then
    made := null;
  end;
  return made;
end;
$$;
revoke execute on function private.pack_of_request() from public, anon;
grant execute on function private.pack_of_request() to authenticated, service_role;

-- Writes down that this call made this pack of the caller's; nothing for a call with no request id or part.
create function private.note_pack_request(pack uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
begin
  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    return;
  end;
  if request is null or part is null then
    return;
  end if;
  insert into private.pack_requests (pack_id, user_id, request_id, request_part)
  select p.id, p.owner_user_id, request, part from public.packs p
  where p.id = note_pack_request.pack and p.owner_user_id = (select auth.uid());
end;
$$;
revoke execute on function private.note_pack_request(uuid) from public, anon;
grant execute on function private.note_pack_request(uuid) to authenticated, service_role;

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
    -- A copy of an import that is done answers with the pack it made (#2031).
    pack := private.pack_of_request();
    if pack is not null then
      return pack;
    end if;
    insert into public.packs (name, version, kind, format_version, source, notes, extra_meta)
    values (meta ->> 'name', coalesce(meta ->> 'version', ''), coalesce(meta ->> 'kind', 'setting'),
            coalesce((meta ->> 'format_version')::integer, 1), coalesce(meta ->> 'source', ''), coalesce(meta ->> 'notes', ''),
            coalesce(meta -> 'extra', '{}'::jsonb))
    returning id into pack;
    perform private.note_pack_request(pack);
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
