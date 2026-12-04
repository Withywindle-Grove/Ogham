-- Spec update-at-scale, D2, ticket #382: an Update refreshes the places a campaign made from the pack, in its own request.
--
-- What it changes, plainly. Applied, it rewrites no stored row: only a later Update does.
--   1. public.import_pack: an Update also writes the new words of the places the app names (`meta.places`: the places
--      made from this pack whose words the GM has not edited; src/modules/expedition/placeRefresh.ts decides). An
--      Update's Undo names the Update it undoes (`meta.undo_places_of`), and the old words come back from that Update's
--      events. Same signature, same security settings and grants; nothing else differs.
--   2. private.refresh_places (new): writes both, and checks for itself that each place is in a campaign of the GM who
--      is updating, that the campaign uses this pack and is not retired, and that the place came from this pack; any
--      other is left as it is. A piece any group has been shown (piece_shows, town_piece_shows; hidden again or not)
--      keeps its words; no show row is ever written, so an unshown one stays unshown. Nothing is deleted: a piece the
--      new words leave out is marked undone, and every old word stays in its event. One changed since the app read it
--      refuses the whole Update (GR409), which then saves nothing.
--   3. private.place_rules and private.place_piece_rules: a place's name, and a piece's lead-in, position and GM-only
--      facts, may change inside private.refresh_places only (the setting grimoire.refreshing_places, set and cleared
--      there, as grimoire.reverting). Everywhere else they are refused, as before.
--   4. private.log_pack_update: its lines carry the command's request id when it has one, so the refreshed places' lines
--      are part of the Update's one logged change. Without one (an entry edit), an id of its own, as before.
-- Drops, renames and deletes no data; no table, column, read rule or grant changes.

-- 1. The rules a refresh may pass -------------------------------------------------------------------------------------

-- builds on: private.place_rules from 20261106150000_m8b_0_places_settlement.sql
create or replace function private.place_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  refreshing boolean := coalesce(current_setting('grimoire.refreshing_places', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    new.name := trim(new.name);
    new.players_name := trim(coalesce(new.players_name, ''));
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if old.undone then
    raise exception 'That place was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or (new.name is distinct from old.name and not refreshing) or new.created_by is distinct from old.created_by
    or new.pack_id is distinct from old.pack_id or new.pack_entry_id is distinct from old.pack_entry_id
    or new.pack_type is distinct from old.pack_type or new.pack_parent_id is distinct from old.pack_parent_id
    or new.pack_key is distinct from old.pack_key or new.settlement is distinct from old.settlement then
    raise exception 'That can''t be changed.';
  end if;
  new.name := trim(new.name);
  new.players_name := trim(coalesce(new.players_name, ''));
  new.updated_at := now();
  return new;
end;
$$;

-- builds on: private.place_piece_rules from 20261102320000_m5b_g2b_pieces_follow_up.sql
create or replace function private.place_piece_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  may_change text[] := array['kind', 'body', 'version', 'undone', 'updated_at']
    || case when coalesce(current_setting('grimoire.refreshing_places', true), '') = 'on'
         then array['lead', 'position', 'gm_value', 'gm_trigger', 'gm_stat_line'] else '{}'::text[] end;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.places p where p.id = new.place_id and p.campaign_id = new.campaign_id) then
      raise exception 'That place isn''t in this campaign.';
    end if;
    new.body := trim(new.body);
    new.undone := false;
    new.version := 1;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if old.undone and not reverting then
    raise exception 'That piece was removed.';
  end if;
  if (to_jsonb(new) - may_change) is distinct from (to_jsonb(old) - may_change) then
    raise exception 'That can''t be changed.';
  end if;
  new.body := trim(new.body);
  if new.kind is distinct from old.kind or new.body is distinct from old.body then
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 2. The Update's line and its places share one request id ------------------------------------------------------------

-- builds on: private.log_pack_update from 20261022200000_m3_cleanup.sql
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
        jsonb_build_object('pack_name', pack_name, 'from_version', from_version, 'to_version', to_version,
          'added', diff -> 'added', 'changed', diff -> 'changed', 'removed', diff -> 'removed'),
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

-- 3. The places an Update refreshes, and its Undo ---------------------------------------------------------------------

-- Runs as the person updating: the access rules on places, notes and pieces (the campaign's GM alone) hold here too.
create function private.refresh_places(pack uuid, refreshes jsonb, undo_of text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  one jsonb;
  piece jsonb;
  place public.places;
  stored public.place_pieces;
  change public.events;
  now_row jsonb;
  put_back jsonb;
  shown boolean;
  assignments text;
begin
  perform set_config('grimoire.refreshing_places', 'on', true);
  -- Logged as plain verbose lines under the Update's request id: the campaign's log keeps its one "library.update" line.
  perform set_config('grimoire.event_type', 'library.refreshPlace', true);

  for one in select * from jsonb_array_elements(case when jsonb_typeof(refreshes) = 'array' then refreshes else '[]'::jsonb end) loop
    select p.* into place from public.places p
    join public.campaigns c on c.id = p.campaign_id and c.retired_at is null
    join public.campaign_packs cp on cp.campaign_id = p.campaign_id and cp.pack_id = refresh_places.pack
    where p.id = (one ->> 'id')::uuid and p.pack_id = refresh_places.pack and p.pack_entry_id is not null and not p.undone
      and private.is_gm(p.campaign_id);
    continue when place.id is null;
    -- A version read before someone else's change is refused by the version rule (check_copy_version).
    update public.places p
    set name = one ->> 'name', players_name = one ->> 'players_name', version = (one ->> 'version')::integer
    where p.id = place.id;
    update public.place_notes n
    set traps = one -> 'notes' ->> 'traps', puzzles = one -> 'notes' ->> 'puzzles', encounters = one -> 'notes' ->> 'encounters',
        treasure = one -> 'notes' ->> 'treasure', doors = one -> 'notes' ->> 'doors', version = (one ->> 'notes_version')::integer
    where n.id = place.id;
    for piece in select * from jsonb_array_elements(one -> 'pieces') loop
      if piece ->> 'id' is null then
        insert into public.place_pieces (campaign_id, place_id, kind, body, lead, position, gm_value, gm_trigger, gm_stat_line)
        values (place.campaign_id, place.id, piece ->> 'kind', piece ->> 'body', nullif(trim(coalesce(piece ->> 'lead', '')), ''),
          (piece ->> 'position')::integer, piece ->> 'gm_value', piece ->> 'gm_trigger', piece ->> 'gm_stat_line');
        continue;
      end if;
      select pc.* into stored from public.place_pieces pc
      where pc.id = (piece ->> 'id')::uuid and pc.place_id = place.id and pc.kind <> 'picture' and not pc.undone
      for update;
      if stored.id is null or stored.version is distinct from (piece ->> 'version')::integer then
        raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
      end if;
      if exists (select 1 from public.piece_shows s where s.piece_id = stored.id and not s.undone)
        or exists (select 1 from public.town_piece_shows s where s.piece_id = stored.id and not s.undone) then
        -- What players were shown stays the record (D-1 A): only its place in the GM's list may move.
        update public.place_pieces pc set position = coalesce((piece ->> 'position')::integer, pc.position) where pc.id = stored.id;
      elsif piece -> 'drop' = 'true'::jsonb then
        update public.place_pieces pc set undone = true where pc.id = stored.id;
      else
        update public.place_pieces pc
        set kind = piece ->> 'kind', body = piece ->> 'body', lead = nullif(trim(coalesce(piece ->> 'lead', '')), ''),
            position = (piece ->> 'position')::integer, gm_value = piece ->> 'gm_value', gm_trigger = piece ->> 'gm_trigger',
            gm_stat_line = piece ->> 'gm_stat_line'
        where pc.id = stored.id;
      end if;
    end loop;
  end loop;

  -- Undo: each row that Update changed goes back to the words its event kept, unless it changed since (the GM's words
  -- stay) or was undone since. A piece players have been shown keeps its words; only its place in the list goes back.
  -- Each event of the Undo names the one it reverses.
  for change in
    select e.* from public.events e
    join public.campaigns c on c.id = e.campaign_id and c.retired_at is null
    where undo_of is not null and e.request_id = undo_of::uuid and e.actor_user_id = (select auth.uid())
      and e.target_table in ('places', 'place_notes', 'place_pieces') and e.reverts_event_id is null
      and private.is_gm(e.campaign_id)
      and exists (
        select 1 from public.events u join public.campaign_packs cp on cp.id = u.target_id and cp.pack_id = refresh_places.pack
        where u.request_id = e.request_id and u.campaign_id = e.campaign_id and u.type = 'library.update' and u.target_table = 'campaign_packs'
      )
      and not exists (select 1 from public.events r where r.reverts_event_id = e.id)
    order by e.seq desc
  loop
    execute format('select to_jsonb(t) from public.%I t where t.id = $1 for update', change.target_table) into now_row using change.target_id;
    continue when now_row is null or not now_row @> (change.after - 'updated_at')
      or (now_row -> 'undone' = 'true'::jsonb and change.after -> 'undone' is distinct from 'true'::jsonb);
    shown := exists (select 1 from public.piece_shows s where s.piece_id = change.target_id and not s.undone)
      or exists (select 1 from public.town_piece_shows s where s.piece_id = change.target_id and not s.undone);
    put_back := change.before;
    if shown then
      continue when change.before is null or not change.before ? 'position';
      put_back := jsonb_build_object('position', change.before -> 'position');
    end if;
    perform set_config('grimoire.reverting', change.id::text, true);
    if change.before is null then
      update public.place_pieces pc set undone = true where pc.id = change.target_id;
    else
      select string_agg(format('%I = r.%I', k, k), ', ') into assignments from jsonb_object_keys(put_back) k;
      execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) r where t.id = $2',
        change.target_table, assignments, change.target_table) using put_back, change.target_id;
    end if;
    perform set_config('grimoire.reverting', '', true);
  end loop;

  perform set_config('grimoire.event_type', '', true);
  perform set_config('grimoire.refreshing_places', '', true);
end;
$$;
-- import_pack runs as the person updating and calls it; the private schema isn't exposed to the API.
revoke execute on function private.refresh_places(uuid, jsonb, text) from public, anon;
grant execute on function private.refresh_places(uuid, jsonb, text) to authenticated, service_role;

-- 4. The Update -------------------------------------------------------------------------------------------------------

-- builds on: public.import_pack from 20261203140000_supplement_review_fixes_db.sql
-- As there, plus one line at its end: the places refreshed, or put back by the Update's Undo.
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
    perform private.refresh_places(pack, meta -> 'places', meta ->> 'undo_places_of');
  end if;
  return pack;
end;
$$;
