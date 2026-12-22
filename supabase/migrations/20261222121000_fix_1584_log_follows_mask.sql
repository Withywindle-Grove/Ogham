-- Ticket #1584, and #1232 with it (hard rule 5): the log follows the mask. A player never reads, in the log, the true
-- name or the truth of an item the library shows them masked: cursed, a negative magic bonus, `startsUnidentified`, or
-- a category the campaign's rules mark unidentified (private.is_masked). Until now the log's two writers about setting
-- rules asked only "is it for sale?".
--
-- What it changes, plainly.
--   1. private.unidentified_where_used (new): the categories marked unidentified in any campaign that uses a pack. Both
--      writers ask private.is_masked with it.
--   2. A new trigger, note_masked_before, on public.library_entries (before update or delete, homebrew only). It notes,
--      for the transaction only, whether the entry was masked before the change. It is needed because an entry's hidden
--      part, which may be all that masks it, is already gone when the log is written: a deletion's cascade and
--      split_hidden_fields both run first. Its name sorts before split_hidden_fields, so it fires first; renamed to sort
--      after it, it would note nothing true. It stores nothing.
--   3. private.log_audience_library_entries: an item masked before the change or after it is the GM's to read about.
--   4. public.import_pack: an Update's players' line names no item masked before or after it, in any campaign that uses
--      the pack; and a patch is judged again once the entries that came with it are written (#1232). Same signature,
--      same security settings and grants; nothing else differs. private.log_pack_update is unchanged.
--   5. Lines already stored that name a masked item, a secret condition or a patch players may not read (#1635, #1719)
--      become the GM's, and so do the lines of a homebrew condition with a secret part (#1722) and of a homebrew patch
--      players may not read (#1723): public.events.audience only, no value removed. So do an Update's lines that name
--      something its pack no longer holds under that name, harmless ones too (review of PR 1629, F1).
--   6. private.patch_names_unknown_target (new): a patch that outlives what it names is the GM's to read about, as
--      nothing is left to tell whether that was secret, or the field the patch changes (#1725; review of PR 1629, F3, D1).
--   7. private.patch_open_to_me and private.patch_open_in: the patch's own row follows the same rule, in the library table
--      and through public.campaign_library, a patch on an item included (review of PR 1629, E1 and E2). Same signatures, security settings and grants.
-- "For sale" is read as before, on the row as it is now: an item put on sale is still announced.
-- Drops, renames and deletes no data; no table, column, policy or existing grant changes.

-- builds on: private.log_audience_library_entries from 20261111110000_fix_hidden_data_cache_and_patches.sql
-- builds on: private.patch_open_to_me from 20261111110000_fix_hidden_data_cache_and_patches.sql
-- builds on: private.patch_open_in from 20261111190000_dec_hd2_ways_on_read.sql
-- builds on: public.import_pack from 20261203220000_update_at_scale_382_refresh_places.sql

-- 1. The question both writers ask -------------------------------------------------------------------------------------

-- private.is_masked only grows with more categories, so asked with these it answers "masked in any campaign that uses
-- the pack". A homebrew pack's own campaign counts, attached or not.
create function private.unidentified_where_used(used_pack uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct c.category), '{}')
  from (
    select cp.campaign_id from public.campaign_packs cp where cp.pack_id = used_pack
    union
    select p.campaign_id from public.packs p where p.id = used_pack and p.campaign_id is not null
  ) used
  cross join lateral unnest(private.unidentified_categories(used.campaign_id)) c(category);
$$;
-- import_pack runs as the person updating and calls it; the private schema isn't exposed to the API.
revoke execute on function private.unidentified_where_used(uuid) from public, anon;
grant execute on function private.unidentified_where_used(uuid) to authenticated, service_role;

-- 2. The note of the state before -------------------------------------------------------------------------------------

-- The note, in the setting grimoire.masked_before: {"<entry id>": true | false}, one mark for each entry changed.
-- It can only send a line to the GM: true once is true for the rest of the transaction, so a later change never opens
-- an earlier line; and no mark, or a note that can't be read, counts as masked (private.masked_before). So "was open"
-- is marked too. Library packs are not marked: their entries are not logged one by one. Nor is a homebrew whose pack is
-- itself being deleted: its rows are not logged.
create function private.note_masked_before() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid;
  marks jsonb;
  masked boolean;
begin
  if old.kind = 'item' then
    select p.campaign_id into campaign from public.packs p where p.id = old.pack_id;
  end if;
  if campaign is not null then
    masked := coalesce(private.is_masked(private.entry_whole(old.id), private.unidentified_where_used(old.pack_id)), true);
    begin
      marks := coalesce(nullif(current_setting('grimoire.masked_before', true), '')::jsonb, '{}'::jsonb);
      masked := masked or coalesce((marks ->> old.id::text)::boolean, false);
    exception when others then
      marks := '{}'::jsonb;
      masked := true;
    end;
    perform set_config('grimoire.masked_before', (marks || jsonb_build_object(old.id::text, masked))::text, true);
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke execute on function private.note_masked_before() from public, anon, authenticated;

create trigger note_masked_before before update or delete on public.library_entries
  for each row execute function private.note_masked_before();

create function private.masked_before(entry uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  return coalesce((nullif(current_setting('grimoire.masked_before', true), '')::jsonb ->> entry::text)::boolean, true);
exception when others then
  return true;
end;
$$;
revoke execute on function private.masked_before(uuid) from public, anon, authenticated;

-- 3. A homebrew entry's line -------------------------------------------------------------------------------------------

-- Whether a homebrew item's line is the GM's for the mask: masked before the change (the note), or masked now. Now is
-- read with the hidden part it has. During an Undo it is also read with the hidden parts logged in the request being
-- undone: the Undo puts the entry back before its hidden part, so the one stored at that moment is still the later one.
create function private.item_line_masked(old_row jsonb, new_row jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select (old_row is not null and private.masked_before((old_row ->> 'id')::uuid))
    or (new_row is not null and exists (
      select 1
      from (
        select coalesce((select s.data from public.library_entry_secrets s where s.id = (new_row ->> 'id')::uuid), '{}'::jsonb) as part
        union all
        select v.part
        from public.events undone
        join public.events h on h.campaign_id = undone.campaign_id and h.request_id = undone.request_id
          and h.actor_user_id is not distinct from undone.actor_user_id
          and h.target_table = 'library_entry_secrets' and h.target_id = undone.target_id
        cross join lateral (values (h.before -> 'data'), (h.after -> 'data')) v(part)
        where undone.id = nullif(current_setting('grimoire.reverting', true), '')::uuid
          and undone.target_id = (new_row ->> 'id')::uuid and jsonb_typeof(v.part) = 'object'
      ) hidden
      where private.is_masked((new_row -> 'data') || hidden.part, private.unidentified_where_used((new_row ->> 'pack_id')::uuid))
    ));
$$;
revoke execute on function private.item_line_masked(jsonb, jsonb) from public, anon, authenticated;

-- Whether a patch names, by id, an entry that is in neither its own pack nor any pack used beside it, old ids
-- (`replaces`) included. Such a condition may have been secret, and any such entry may have kept hidden the field the
-- patch changes; only the entry could say so. An item is asked about too: one the players know, or that a starting kit or
-- a patron's garb names, stays open to them after its entry is gone (private.item_open_in; review of PR 1629, E2). For
-- the log it changes nothing: private.patch_open_to_all closes a patch on an item that is gone, as nothing says it is
-- for sale.
create function private.patch_names_unknown_target(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with alongside as materialized (
    select patch_pack as pack_id
    union
    select other.pack_id
    from public.campaign_packs mine
    join public.campaign_packs other on other.campaign_id = mine.campaign_id
    where mine.pack_id = patch_pack
  )
  select exists (
    select 1 from unnest(private.patch_ids(patch)) i(id)
    -- An id an entry has now is found by the index; the old ids, read entry by entry, are asked only when none has it.
    -- (A case, so that the second question is never asked for the others: the library's read runs this for each patch.)
    where case
      when exists (
        select 1 from alongside a
        join public.library_entries c on c.pack_id = a.pack_id and c.kind = patch -> 'match' ->> 'kind' and c.pack_entry_id = i.id
      ) then false
      else not exists (
        select 1 from alongside a
        join public.library_entries c on c.pack_id = a.pack_id and c.kind = patch -> 'match' ->> 'kind'
        left join public.library_entry_secrets s on s.id = c.id
        where (c.data ? 'replaces' or s.data ? 'replaces')
          and i.id = any (private.replaces_of(c.data || coalesce(s.data, '{}'::jsonb)))
      )
    end
  );
$$;
-- import_pack runs as the person updating and calls it, as private.unidentified_where_used above.
revoke execute on function private.patch_names_unknown_target(uuid, jsonb) from public, anon;
grant execute on function private.patch_names_unknown_target(uuid, jsonb) to authenticated, service_role;

-- The patch's own row, for a player (review of PR 1629, E1). Both as in the files named under "builds on", plus: a patch
-- that names something no longer there is the GM's. The read rule of public.library_entries asks the first,
-- public.campaign_library (private.library_read) the second. An item is asked both questions: the first arm answers "may
-- this reader read it", which stays yes for a known, kit or garb item whose entry is gone (E2).
create or replace function private.patch_open_to_me(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when patch -> 'match' ->> 'kind' = 'item'
      and exists (select 1 from unnest(private.patch_ids(patch)) i(id) where not private.item_readable(patch_pack, i.id))
    then false
    else not private.patch_hides_target_field(patch_pack, patch)
      and not private.patch_names_unknown_target(patch_pack, patch)
  end;
$$;

create or replace function private.patch_open_in(campaign uuid, patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when patch -> 'match' ->> 'kind' = 'item'
      and exists (select 1 from unnest(private.patch_ids(patch)) i(id) where not private.item_open_in(campaign, i.id))
    then false
    else not private.patch_hides_target_field(patch_pack, patch)
      and not private.patch_names_unknown_target(patch_pack, patch)
  end;
$$;

-- As in 20261111110000_fix_hidden_data_cache_and_patches.sql, plus: an item masked before the change or now is the GM's,
-- and so is a patch that names something no longer there (#1725; review of PR 1629, D1).
-- An item's sale stays read on the row as it is now (an item put on sale is announced).
create or replace function private.log_audience_library_entries(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable set search_path = '' as $$
  select case
    when exists (
      select 1 from (values (old_row), (new_row)) v(r)
      where v.r is not null
        and (not private.player_facing_entry(v.r ->> 'kind', v.r -> 'data')
          or (v.r ->> 'kind' = 'patch' and (not private.patch_open_to_all((v.r ->> 'pack_id')::uuid, v.r -> 'data')
            or private.patch_names_unknown_target((v.r ->> 'pack_id')::uuid, v.r -> 'data')))))
      then 'gm'
    when r ->> 'kind' = 'item' and not private.for_sale(r -> 'data') then 'gm'
    when r ->> 'kind' = 'item' and private.item_line_masked(old_row, new_row) then 'gm'
    else 'all'
  end, null::uuid
  from (select coalesce(new_row, old_row) as r) x;
$$;

-- 4. The Update --------------------------------------------------------------------------------------------------------

-- As in 20261203220000_update_at_scale_382_refresh_places.sql, plus: whether players may be told of an item or a patch
-- is asked before anything is written and again after, and must be yes both times. A patch whose target an earlier
-- Update removed is the GM's when this one removes it (asked before the write, so a target that goes with its patch
-- still answers for itself), and when it changes or adds it (asked after, so one that comes with the patch does).
create or replace function public.import_pack(meta jsonb, entries jsonb, replace_pack_id uuid default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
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

-- 5. The lines already stored -----------------------------------------------------------------------------------------

-- A homebrew item's lines: all of them become the GM's when any readable part of it (now, or in a line), with any hidden
-- part it has or had, is masked under its campaign's categories today. The bare readable part is tried too, since an
-- entry may once have had no hidden part: an unsure line is closed. Covers an item since deleted.
-- realtime-ok: no device listens for a changed log line (watchLog in src/core/events.ts hears new lines only), and only the lines of masked homebrew items change, once each.
with lines as (
  select e.campaign_id, e.target_id, e.before, e.after from public.events e where e.target_table = 'library_entries'
), items as (
  select l.campaign_id, l.target_id from lines l group by 1, 2
  having bool_or(coalesce(l.after ->> 'kind', l.before ->> 'kind') = 'item')
    or exists (select 1 from public.library_entries x where x.id = l.target_id and x.kind = 'item')
), categories as materialized (
  select c.campaign_id, private.unidentified_categories(c.campaign_id) as ids from (select distinct i.campaign_id from items i) c
), readable as (
  select l.target_id, v.data from lines l cross join lateral (values (l.before -> 'data'), (l.after -> 'data')) v(data)
  where jsonb_typeof(v.data) = 'object'
  union
  select x.id, x.data from public.library_entries x join items i on i.target_id = x.id
), hidden as (
  select i.target_id, '{}'::jsonb as data from items i
  union
  select s.id, s.data from public.library_entry_secrets s join items i on i.target_id = s.id
  union
  select e.target_id, v.data from public.events e cross join lateral (values (e.before -> 'data'), (e.after -> 'data')) v(data)
  where e.target_table = 'library_entry_secrets' and jsonb_typeof(v.data) = 'object'
), masked as materialized (
  select distinct i.campaign_id, i.target_id
  from items i
  join categories c on c.campaign_id = i.campaign_id
  join readable r on r.target_id = i.target_id
  join hidden h on h.target_id = i.target_id
  where private.is_masked(r.data || h.data, c.ids)
)
update public.events e set audience = 'gm'
from masked m
where e.target_table = 'library_entries' and e.audience <> 'gm' and e.campaign_id = m.campaign_id and e.target_id = m.target_id;

-- A homebrew condition's lines, stored before #968 made a secret condition the GM's (#1722): they hold its true name and
-- its id. All of them become the GM's when it has a secret part today, or had one in any line of its entry or of its hidden
-- part, as for an item above: an unsure line is closed. Covers a condition since deleted.
-- realtime-ok: as above, and only the lines of homebrew conditions with a secret part change, once each.
with conditions as (
  select e.campaign_id, e.target_id from public.events e where e.target_table = 'library_entries'
  group by 1, 2
  having bool_or(coalesce(e.after ->> 'kind', e.before ->> 'kind') = 'condition')
    or exists (select 1 from public.library_entries x where x.id = e.target_id and x.kind = 'condition')
), secret as materialized (
  select c.campaign_id, c.target_id from conditions c
  where exists (
      select 1 from public.library_entries x where x.id = c.target_id and private.secret_condition('condition', private.entry_whole(x.id)))
    or exists (
      select 1 from public.events h
      where h.campaign_id = c.campaign_id and h.target_id = c.target_id and h.target_table in ('library_entries', 'library_entry_secrets')
        and (private.secret_condition('condition', h.before -> 'data') or private.secret_condition('condition', h.after -> 'data')))
)
update public.events e set audience = 'gm'
from secret s
where e.target_table = 'library_entries' and e.audience <> 'gm' and e.campaign_id = s.campaign_id and e.target_id = s.target_id;

-- A homebrew patch's lines (#1723): they hold the ids the patch reaches. The log's writer has asked what a patch reaches
-- since 20261111110000, and about a secret condition named by id since 20261212050000; the lines stored before stayed
-- everyone's. All of a patch's lines become the GM's when any version of it, in a line or stored now, is one players may
-- not read by the questions a new line asks, under the campaign's setting rules today; or names a homebrew condition with a
-- line that is the GM's (one that has or had a secret part: the statement above has just closed them), as that condition
-- may be gone or opened since; or names a condition no pack of the campaign holds any more. A line of a change holds only
-- what changed, so the kind and the pack are not read from it.
-- realtime-ok: as above, and only the lines of homebrew patches players may not read change, once each.
with patches as (
  select e.campaign_id, e.target_id from public.events e where e.target_table = 'library_entries'
  group by 1, 2
  having bool_or(coalesce(e.after ->> 'kind', e.before ->> 'kind') = 'patch')
    or exists (select 1 from public.library_entries x where x.id = e.target_id and x.kind = 'patch')
), once_secret as materialized (
  select distinct e.campaign_id, coalesce(x.pack_entry_id, e.after ->> 'pack_entry_id', e.before ->> 'pack_entry_id') as entry_id
  from public.events e left join public.library_entries x on x.id = e.target_id
  where e.target_table = 'library_entries' and e.audience = 'gm'
    and coalesce(x.kind, e.after ->> 'kind', e.before ->> 'kind') = 'condition'
), versions as (
  select p.campaign_id, p.target_id, v.data
  from patches p
  join public.events e on e.campaign_id = p.campaign_id and e.target_id = p.target_id and e.target_table = 'library_entries'
  cross join lateral (values (e.before -> 'data'), (e.after -> 'data')) v(data)
  where jsonb_typeof(v.data) = 'object'
  union
  select p.campaign_id, p.target_id, private.entry_whole(x.id) from patches p join public.library_entries x on x.id = p.target_id
), closed as materialized (
  select distinct v.campaign_id, v.target_id
  from versions v left join public.packs home on home.campaign_id = v.campaign_id
  where not private.player_facing_entry('patch', v.data)
    or not private.patch_open_to_all(home.id, v.data)
    or private.patch_names_unknown_target(home.id, v.data)
    or (v.data -> 'match' ->> 'kind' = 'condition' and exists (
      select 1 from once_secret s where s.campaign_id = v.campaign_id and s.entry_id = any (private.patch_ids(v.data))))
)
update public.events e set audience = 'gm'
from closed c
where e.target_table = 'library_entries' and e.audience <> 'gm' and e.campaign_id = c.campaign_id and e.target_id = c.target_id;

-- A pack Update's players' line becomes the GM's, whole, when it names an item of its pack that is masked. The pack is
-- the one the line's link still points to, or one of the same name and the same owner (a pack taken off a campaign and put
-- back has a new link). A line that names something no longer in the pack is the next statement's.
-- realtime-ok: as above, and only the Update lines that name a masked item change, at most one per Update and campaign.
with named as (
  select e.id, e.campaign_id, e.after, cp.pack_id
  from public.events e join public.campaign_packs cp on cp.id = e.target_id
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
  union
  select e.id, e.campaign_id, e.after, p.id
  from public.events e join public.packs p on p.name = e.after ->> 'pack_name' and p.owner_user_id = e.actor_user_id
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
), categories as materialized (
  select n.campaign_id, n.pack_id, private.unidentified_where_used(n.pack_id) || private.unidentified_categories(n.campaign_id) as ids
  from (select distinct campaign_id, pack_id from named) n
)
update public.events e set audience = 'gm'
where e.id in (
  select n.id
  from named n
  join categories c on c.campaign_id = n.campaign_id and c.pack_id = n.pack_id
  join public.library_entries x on x.pack_id = n.pack_id and x.kind = 'item'
    and (n.after -> 'added' ? x.name or n.after -> 'changed' ? x.name or n.after -> 'removed' ? x.name)
  where private.is_masked(private.entry_whole(x.id), c.ids)
);

-- A pack Update's players' line becomes the GM's, whole, when it names something its pack no longer holds under that name:
-- removed or renamed since, or the pack itself gone (review of PR 1629, F1). A line holds names only, so nothing is left
-- to tell whether that thing was hidden: an unsure line is closed, as for a homebrew item above. This also hides harmless
-- old lines from players; the GM still reads them. The pack is the one the line's link still points to; only when that link is
-- gone, those of the same name and owner, and then every one of them must hold the name (review of PR 1629, D3).
-- realtime-ok: as above, and only the Update lines that name something no longer in their pack change, once each.
with told as (
  select e.id, e.after, e.actor_user_id, e.target_id from public.events e
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
), found as (
  select t.id, cp.pack_id from told t join public.campaign_packs cp on cp.id = t.target_id
  union
  select t.id, p.id from told t join public.packs p on p.name = t.after ->> 'pack_name' and p.owner_user_id = t.actor_user_id
  where not exists (select 1 from public.campaign_packs cp where cp.id = t.target_id)
)
update public.events e set audience = 'gm'
where e.id in (
  select t.id
  from told t
  cross join lateral jsonb_array_elements_text(
    case when jsonb_typeof(t.after -> 'added') = 'array' then t.after -> 'added' else '[]'::jsonb end
    || case when jsonb_typeof(t.after -> 'changed') = 'array' then t.after -> 'changed' else '[]'::jsonb end
    || case when jsonb_typeof(t.after -> 'removed') = 'array' then t.after -> 'removed' else '[]'::jsonb end) n(name)
  where not exists (select 1 from found f where f.id = t.id)
    or exists (select 1 from found f where f.id = t.id and not exists (
      select 1 from public.library_entries x where x.pack_id = f.pack_id and x.name = n.name))
);

-- The same for a pack Update's players' line that names a secret condition (stored before #968), or a patch players may
-- not read, as a patch's name holds the ids it reaches: one on a secret condition (#1635), on a masked item's untold part
-- or on a field its entry keeps hidden (#1719), or on an item not for sale (review of PR 1629, F2). The pack is found as
-- above. Each entry is judged by the questions a new Update asks (private.player_facing_entry,
-- private.patch_open_to_all, private.patch_names_unknown_target), old ids of the target included. For a pack no
-- campaign uses any more, the second closes every patch that names an item by id, as nothing says it is for sale; but it
-- finds a masked item only through a campaign's link to its pack, so for a patch by category the masked items of that
-- pack are asked about here, under the categories of the campaign whose line it is. A name its pack no longer holds is
-- the statement above's.
-- realtime-ok: as above, and only the Update lines that name such a condition or patch change, at most one per Update and campaign.
with named as (
  select e.id, e.campaign_id, e.after, cp.pack_id
  from public.events e join public.campaign_packs cp on cp.id = e.target_id
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
  union
  select e.id, e.campaign_id, e.after, p.id
  from public.events e join public.packs p on p.name = e.after ->> 'pack_name' and p.owner_user_id = e.actor_user_id
  where e.target_table = 'campaign_packs' and e.type = 'library.update' and e.audience <> 'gm'
), entries as materialized (
  -- Only what a line names: the questions below are costly.
  select x.pack_id, x.kind, x.name, private.entry_whole(x.id) as whole
  from public.library_entries x
  where x.kind in ('condition', 'patch') and exists (
    select 1 from named n
    where n.pack_id = x.pack_id and (n.after -> 'added' ? x.name or n.after -> 'changed' ? x.name or n.after -> 'removed' ? x.name))
), unlinked as materialized (
  -- The masked items of the packs no campaign uses any more.
  select distinct n.pack_id, i.pack_entry_id, w.whole
  from (select distinct pack_id, campaign_id from named) n
  join public.library_entries i on i.pack_id = n.pack_id and i.kind = 'item'
  cross join lateral (select private.entry_whole(i.id) as whole) w
  where not exists (select 1 from public.campaign_packs cp where cp.pack_id = n.pack_id)
    and private.is_masked(w.whole, private.unidentified_categories(n.campaign_id))
), secret as materialized (
  select x.pack_id, x.name from entries x
  where case
    when not private.player_facing_entry(x.kind, x.whole) then true
    when x.kind = 'patch' then not private.patch_open_to_all(x.pack_id, x.whole)
      or private.patch_names_unknown_target(x.pack_id, x.whole)
      or (x.whole -> 'match' ->> 'kind' = 'item' and exists (
        select 1 from unlinked u
        where u.pack_id = x.pack_id
          and (u.pack_entry_id = any (private.patch_ids(x.whole))
            or (cardinality(private.patch_ids(x.whole)) = 0 and u.whole ->> 'category' = private.stock_trim(x.whole -> 'match' ->> 'category')))
          and private.patch_touches_face(x.whole, u.whole)))
    else false
  end
)
update public.events e set audience = 'gm'
where e.id in (
  select n.id
  from named n
  join secret s on s.pack_id = n.pack_id
    and (n.after -> 'added' ? s.name or n.after -> 'changed' ? s.name or n.after -> 'removed' ? s.name)
);
