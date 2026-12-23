-- #1925 (hard rule 5; found by the review of #1910): a picture painted before a take-back can't be shown after it.
-- A take-back (an Undo of a move, Hide again, a replaced grid) holds the players' copy of a level's picture back (HO-1).
-- The GM's device then sends a new one, and the database could not tell what that one was painted from: a picture
-- painted before the take-back and sent after it was shown to players, with the squares they had lost. The file had the
-- same fault: a send wrote over the file of the copy players were reading, before the database was asked. Now:
--   1. private.level_take_backs counts each level's take-backs. private.hide_level_copies raises the count in the
--      take-back's own transaction, so every caller of it counts. A count, never a time: a take-back still open when the
--      device reads is not in the count it reads, so its picture is refused once the take-back is there. No player can
--      read the count, nor learn from any answer that something was taken back. A hidden way that was shown and is hidden
--      again (way.reveal, or its Undo) is a take-back too, which it was not before: its secret door is painted in the copy.
--   2. public.level_take_backs(campaign), the GM's alone: the counts, read by the device before it reads what it paints
--      from ("as of").
--   3. public.start_level_copy(grid, name): a new copy for each send, the GM's own (visibility `gm`) until it is shown,
--      unlogged. Its file is written before it is tied, never after; private.can_write_file refuses any write to the file of a
--      copy that is shown or tied. So a late upload lands on a file no player reads. A copy made by an app of
--      before, shown from its making, is refused by a new policy, and another refuses any change of one by hand: only 4 and 5
--      show a copy, and never one whose file is not there.
--   4. public.send_level_view(grid, replaces, asset, as_of) puts the new copy in the place of the group's copy the device
--      knew, shows it and holds the old one back, unlogged. Refused (GR409, "stale") when a take-back came since `as_of`,
--      or when another device has sent since (the group's copy is not `replaces` any more). The level's count is locked
--      first, so a send and a take-back at once wait for each other.
--   5. public.set_level_group_view(grid, party_group, asset, as_of) (map.setView, a group's first copy) asks the same and
--      shows the copy itself; a group that has a copy already is refused the same way (its next one is a send).
--   6. A copy that a newer one took the place of is deleted, row and file (Francis, 2026-12-23; hard rule 4's list, 15):
--      private.replaced_copies names it at the send, and public.delete_spare_copies deletes only a copy named there
--      (or by 7), held back, tied to no level and whose file is gone (the device removes the file first, through Storage). So the
--      copy players have, a copy still tied and the GM's own map can never be deleted by it. Unlogged, as a send is.
--   7. A copy made for players and never shown to them (a send refused, or one that failed) is deleted the same way
--      (Francis, 2026-12-23; hard rule 4's list, 15). private.unshown_copies names each copy from its making, and a
--      trigger takes it off the moment it is shown, whatever shows it. So one shown once and then taken back is not in
--      it, nor a copy of before this migration, of which nobody can say it. Named at a send, and
--      deleted, once an hour old: a younger one may still be on its way. From 50 minutes on it is not shown any more, so
--      none is shown while it is being deleted.
-- The two functions of before go: an app of before is refused, and players keep the copy they have, or none.
-- builds on: private.hide_level_copies from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: public.set_level_group_view from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: public.send_level_view from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: private.can_write_file from 20261022190000_m3_review_fixes.sql
-- The log_change trigger of level_grid_views as in 20261218110000_ho2_dm_copy_per_group.sql (dropped and made again at
-- once, with a `when`, as HO-1 did for the assets).
-- What it changes, plainly. Adds three private tables, seven functions, two triggers and two policies; replaces two
-- functions; drops two functions and makes them again with more arguments; makes one trigger again. Drops, renames and
-- deletes no data by itself; changes no existing row. From then on a copy is deleted as 6 and 7 say.

-- 1. The take-backs counted ------------------------------------------------------------------------------------------

-- No row: none yet (0). Read and written by the functions below alone.
create table private.level_take_backs (
  grid_id uuid primary key references public.level_grids (id) on delete cascade,
  take_backs bigint not null default 0
);
alter table private.level_take_backs enable row level security;
revoke all on private.level_take_backs from public, anon, authenticated;

-- As in 20261218110000_ho2_dm_copy_per_group.sql, plus: the take-back counted, first, so a send at the same moment has
-- either ended (its copy is held back below) or waits and is refused. The level's row is locked before the count's, the
-- order every caller keeps.
create or replace function private.hide_level_copies(grid uuid, party_group integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.level_grids g where g.id = hide_level_copies.grid for key share;
  insert into private.level_take_backs as t (grid_id, take_backs) values (hide_level_copies.grid, 1)
  on conflict (grid_id) do update set take_backs = t.take_backs + 1;
  perform private.hold_copy(g.view_asset_id) from public.level_grids g where g.id = hide_level_copies.grid and g.view_asset_id is not null;
  perform private.hold_copy(v.asset_id) from public.level_grid_views v
  where v.grid_id = hide_level_copies.grid and not v.undone and v.asset_id is not null
    and (hide_level_copies.party_group is null or v.group_number = hide_level_copies.party_group);
end;
$$;

-- A hidden way that was shown is hidden again (way.reveal's Hide again, an Undo of its reveal): the copy may show its
-- secret door. The database does not know which level the door is on, so this counts, and holds the copies back, on every
-- live level of the way's adventure that has a secret door; a level without one is painted the same either way. In the
-- levels' order, so two of these at once wait for each other.
create function private.hide_copies_when_way_hidden() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  level uuid;
begin
  for level in
    select g.id from public.level_grids g
    join public.places p on p.id = g.place_id
    where g.campaign_id = new.campaign_id and p.pack_id = new.pack_id and not g.replaced and not g.undone
      and g.doors @> '[{"secret": true}]'::jsonb
    order by g.id
  loop
    perform private.hide_level_copies(level, null);
  end loop;
  return null;
end;
$$;
revoke execute on function private.hide_copies_when_way_hidden() from public, anon, authenticated;
create trigger hide_copies_when_way_hidden after update on public.way_reveals
  for each row when (old.shown and not old.undone and (new.undone or not new.shown)) execute function private.hide_copies_when_way_hidden();

-- The copies a newer one took the place of, until they are deleted (6). Written by a send alone.
create table private.replaced_copies (
  asset_id uuid primary key references public.assets (id) on delete cascade
);
alter table private.replaced_copies enable row level security;
revoke all on private.replaced_copies from public, anon, authenticated;

-- The copies made for players and never shown, until they are shown or deleted (7). Written by public.start_level_copy
-- alone; whatever shows a copy takes it off, by the trigger, so no function that shows one can forget to.
create table private.unshown_copies (
  asset_id uuid primary key references public.assets (id) on delete cascade,
  made_at timestamptz not null default now()
);
alter table private.unshown_copies enable row level security;
revoke all on private.unshown_copies from public, anon, authenticated;

create function private.copy_was_shown() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.unshown_copies u where u.asset_id = new.id;
  return null;
end;
$$;
revoke execute on function private.copy_was_shown() from public, anon, authenticated;
create trigger copy_was_shown after update on public.assets
  for each row when (new.kind = 'mapView' and new.visibility <> 'gm') execute function private.copy_was_shown();

-- 2. What a device paints from, "as of" ------------------------------------------------------------------------------

create function public.level_take_backs(campaign uuid) returns table (grid_id uuid, take_backs bigint)
language sql stable security definer set search_path = '' as $$
  select t.grid_id, t.take_backs
  from private.level_take_backs t
  join public.level_grids g on g.id = t.grid_id
  where g.campaign_id = level_take_backs.campaign and private.is_gm(level_take_backs.campaign);
$$;
revoke execute on function public.level_take_backs(uuid) from public, anon;
grant execute on function public.level_take_backs(uuid) to authenticated, service_role;

-- Refuses (GR409) a picture painted before a take-back on its level, or by a device that did not say (an app of before).
-- Holds the level's count until the send is done.
create function private.painted_since_take_back(grid uuid, as_of bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  counted bigint;
begin
  perform 1 from public.level_grids g where g.id = painted_since_take_back.grid for key share;
  insert into private.level_take_backs (grid_id) values (painted_since_take_back.grid) on conflict (grid_id) do nothing;
  select t.take_backs into counted from private.level_take_backs t where t.grid_id = painted_since_take_back.grid for update;
  if painted_since_take_back.as_of is distinct from counted then
    raise exception 'That map has changed since.' using errcode = 'GR409';
  end if;
end;
$$;
revoke execute on function private.painted_since_take_back(uuid, bigint) from public, anon, authenticated;

-- 3. A copy of its own for each send ---------------------------------------------------------------------------------

create function public.start_level_copy(grid uuid, copy_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  standing public.level_grids;
  made uuid;
begin
  select * into standing from public.level_grids g where g.id = start_level_copy.grid;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform set_config('grimoire.copy_quiet', 'on', true);
  insert into public.assets (campaign_id, kind, name, visibility)
  values (standing.campaign_id, 'mapView', left(coalesce(start_level_copy.copy_name, ''), 200), 'gm')
  returning id into made;
  perform set_config('grimoire.copy_quiet', '', true);
  insert into private.unshown_copies (asset_id) values (made);
  return made;
end;
$$;
revoke execute on function public.start_level_copy(uuid, text) from public, anon;
grant execute on function public.start_level_copy(uuid, text) to authenticated, service_role;

create policy "assets: a players' copy starts the GM's" on public.assets
  as restrictive for insert to authenticated with check (kind <> 'mapView' or visibility = 'gm');
-- No app changes such a row itself: the functions below do. Both halves, so a copy can't be made something else either.
create policy "assets: a players' copy is changed by the database alone" on public.assets
  as restrictive for update to authenticated using (kind <> 'mapView') with check (kind <> 'mapView');

-- Whether a copy may be shown: a players' copy of the campaign, the GM's still, whose file is there (its upload has
-- ended, so no late one can land on it: the file of a copy that is shown is not written). Never one that is soon an hour
-- old and was never shown: another device's send may be deleting it (7), so its device starts a new one.
create function private.copy_ready(asset uuid, campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    join storage.objects o on o.bucket_id = 'campaign-files' and o.name = a.storage_path
    where a.id = copy_ready.asset and a.campaign_id = copy_ready.campaign and a.kind = 'mapView' and a.visibility = 'gm'
      and not exists (select 1 from private.unshown_copies u where u.asset_id = a.id and u.made_at < now() - interval '50 minutes')
  );
$$;
revoke execute on function private.copy_ready(uuid, uuid) from public, anon, authenticated;

-- As in 20261022190000_m3_review_fixes.sql, plus: never the file of a players' copy that is shown, or that is tied to a
-- group (or to a grid, before HO-2). Storage asks the same before it removes a file.
create or replace function private.can_write_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.storage_path = path
      and not private.campaign_is_retired(a.campaign_id)
      and (
        private.is_gm(a.campaign_id)
        or (a.kind = 'portrait' and a.uploaded_by = (select auth.uid()) and private.is_member(a.campaign_id))
      )
      and (
        a.kind <> 'mapView'
        or (
          a.visibility = 'gm'
          and not exists (select 1 from public.level_grid_views v where v.asset_id = a.id)
          and not exists (select 1 from public.level_grids g where g.view_asset_id = a.id)
        )
      )
  );
$$;

-- 4. Sent again ------------------------------------------------------------------------------------------------------

-- A send's change of the group's copy (`grimoire.copy_quiet` set) is not logged: the move or the reveal that asked for it is.
drop trigger log_change on public.level_grid_views;
create trigger log_change after insert or update on public.level_grid_views
  for each row when (coalesce(current_setting('grimoire.copy_quiet', true), '') = '')
  execute function private.log_change();

drop function public.send_level_view(uuid, uuid);
-- Gives back the campaign's copies still to delete: the one just replaced, any an earlier device left, and those an
-- hour old that were never shown (7).
create function public.send_level_view(grid uuid, replaces uuid, asset uuid, as_of bigint) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  standing public.level_grids;
  held public.level_grid_views;
begin
  select * into standing from public.level_grids g where g.id = send_level_view.grid;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.' using errcode = 'GR409';
  end if;
  perform private.painted_since_take_back(standing.id, send_level_view.as_of);
  select * into held from public.level_grid_views v
  where v.grid_id = standing.id and v.asset_id = send_level_view.replaces and not v.undone
  for update;
  if held.id is null then
    raise exception 'That map has changed since.' using errcode = 'GR409';
  end if;
  if not private.copy_ready(send_level_view.asset, standing.campaign_id)
    or exists (select 1 from public.level_grid_views v where v.asset_id = send_level_view.asset)
    or exists (select 1 from public.level_grids g where g.view_asset_id = send_level_view.asset)
    or exists (select 1 from private.replaced_copies r where r.asset_id = send_level_view.asset)
  then
    raise exception 'That isn''t the players'' copy of this map.';
  end if;
  -- The old copy is held back by the row's own trigger (private.hide_players_copy), which ends the quiet: set again.
  perform set_config('grimoire.copy_quiet', 'on', true);
  update public.level_grid_views v set asset_id = send_level_view.asset where v.id = held.id;
  perform set_config('grimoire.copy_quiet', 'on', true);
  update public.assets a set visibility = 'users' where a.id = send_level_view.asset;
  perform set_config('grimoire.copy_quiet', '', true);
  insert into private.replaced_copies (asset_id) values (send_level_view.replaces) on conflict (asset_id) do nothing;
  return array(
    select a.id from public.assets a
    where a.campaign_id = standing.campaign_id
      and (
        exists (select 1 from private.replaced_copies r where r.asset_id = a.id)
        or exists (select 1 from private.unshown_copies u where u.asset_id = a.id and u.made_at < now() - interval '1 hour')
      )
    order by a.created_at, a.id
    limit 50
  );
end;
$$;
revoke execute on function public.send_level_view(uuid, uuid, uuid, bigint) from public, anon;
grant execute on function public.send_level_view(uuid, uuid, uuid, bigint) to authenticated, service_role;

-- 5. A group's first copy --------------------------------------------------------------------------------------------

-- As in 20261218110000_ho2_dm_copy_per_group.sql, plus: `as_of` asked as a send's is (not for a copy taken off), the copy
-- shown here (one never shown whose file is there, or the group's own already: a repeated tie), and a group that has
-- another copy already refused. The level's row is locked for its own key alone, so a take-back that waits for the count
-- can still read it.
drop function public.set_level_group_view(uuid, integer, uuid);
create function public.set_level_group_view(grid uuid, party_group integer, asset uuid, as_of bigint default null) returns public.level_grid_views
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('level_grid_views');
  standing public.level_grids;
  found public.level_grid_views;
begin
  if made is not null then
    select * into found from public.level_grid_views v where v.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  select * into standing from public.level_grids g where g.id = set_level_group_view.grid for no key update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.' using errcode = 'GR409';
  end if;
  if not exists (
    select 1 from public.party_groups g where g.campaign_id = standing.campaign_id and g.number = set_level_group_view.party_group
  ) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if set_level_group_view.asset is not null and (
    not (
      private.copy_ready(set_level_group_view.asset, standing.campaign_id)
      or exists (
        select 1 from public.level_grid_views v
        where v.asset_id = set_level_group_view.asset and v.grid_id = standing.id
          and v.group_number = set_level_group_view.party_group and not v.undone
      )
    )
    or exists (
      select 1 from public.level_grid_views v
      where v.asset_id = set_level_group_view.asset and not v.undone
        and (v.grid_id <> standing.id or v.group_number <> set_level_group_view.party_group)
    )
    or exists (select 1 from public.level_grids g where g.view_asset_id = set_level_group_view.asset)
    or exists (select 1 from private.replaced_copies r where r.asset_id = set_level_group_view.asset)
  ) then
    raise exception 'That isn''t the players'' copy of this map.';
  end if;
  if set_level_group_view.asset is not null then
    perform private.painted_since_take_back(standing.id, set_level_group_view.as_of);
  end if;
  select * into found from public.level_grid_views v
  where v.grid_id = standing.id and v.group_number = set_level_group_view.party_group and not v.undone
  for update;
  if found.id is not null and found.asset_id is not distinct from set_level_group_view.asset then
    return found;
  end if;
  if found.asset_id is not null and set_level_group_view.asset is not null then
    raise exception 'That map has changed since.' using errcode = 'GR409';
  end if;
  if found.id is null then
    insert into public.level_grid_views (campaign_id, grid_id, group_number, asset_id)
    values (standing.campaign_id, standing.id, set_level_group_view.party_group, set_level_group_view.asset)
    returning * into found;
  else
    update public.level_grid_views v set asset_id = set_level_group_view.asset where v.id = found.id returning * into found;
  end if;
  if set_level_group_view.asset is not null then
    perform set_config('grimoire.copy_quiet', 'on', true);
    update public.assets a set visibility = 'users' where a.id = set_level_group_view.asset and a.visibility <> 'users';
    perform set_config('grimoire.copy_quiet', '', true);
  end if;
  return found;
end;
$$;
revoke execute on function public.set_level_group_view(uuid, integer, uuid, bigint) from public, anon;
grant execute on function public.set_level_group_view(uuid, integer, uuid, bigint) to authenticated, service_role;

-- 6 and 7. A replaced copy, and one never shown, deleted --------------------------------------------------------------

-- Of `copies`, those a newer one took the place of and those an hour old that were never shown, once their file is gone;
-- every other id is left alone. Gives back how many went.
create function public.delete_spare_copies(campaign uuid, copies uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  gone integer;
begin
  if (select auth.uid()) is null or not private.is_gm(delete_spare_copies.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform set_config('grimoire.copy_quiet', 'on', true);
  delete from public.assets a
  where a.id = any (delete_spare_copies.copies)
    and (
      exists (select 1 from private.replaced_copies r where r.asset_id = a.id)
      or exists (select 1 from private.unshown_copies u where u.asset_id = a.id and u.made_at < now() - interval '1 hour')
    )
    and a.campaign_id = delete_spare_copies.campaign and a.kind = 'mapView' and a.visibility = 'gm'
    and not exists (select 1 from public.level_grid_views v where v.asset_id = a.id)
    and not exists (select 1 from public.level_grids g where g.view_asset_id = a.id)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'campaign-files' and o.name = a.storage_path);
  get diagnostics gone = row_count;
  perform set_config('grimoire.copy_quiet', '', true);
  return gone;
end;
$$;
revoke execute on function public.delete_spare_copies(uuid, uuid[]) from public, anon;
grant execute on function public.delete_spare_copies(uuid, uuid[]) to authenticated, service_role;
