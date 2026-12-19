-- HO-2 (dungeon-maps fix round; review of PR 972, finding 2; hard rule 5): one players' copy a group. One copy a level
-- held every group's explored squares, and every member could read it: a group 2 player had group 1's squares in the
-- picture, hidden only by the app's overlay. Now each group of a level has its own copy, and only that group's players
-- read it (row and file), checked by the database at read time.
--   1. public.level_grid_views: a group's players' copy of a level (the grid, the group, the copy's asset), written
--      only by the functions below and Undo. The brief's three columns, plus what a logged, undoable row needs: an id
--      (the log names a row by it), the campaign (the log's and the tick's), `undone` (the first tie is a making: Undo
--      marks it undone), `version`, `created_by` and the times. One live row a grid and group. Read: the GM all of them,
--      a player those of their own groups. Logged (the GM's lines alone, private.log_audience's default), ticked.
--   2. Who reads a copy (the review's step 2, picked: the read checks the group at read time). A copy (kind `mapView`)
--      is read, row and file, by a member only while it is shown (any visibility but `gm`) and a live row ties it, on a
--      live grid, to a group the reader is in now (private.in_my_group, the same rule level_for_players uses for the
--      explored squares, so the picture and the read can't disagree). Not `visible_to`: a group's players change by
--      many roads (a character moved between groups, given to another player, retired, a player leaving), each would
--      need a trigger to keep every copy's list right, and one missed would show a group's squares to another group or
--      hide them from their own. A copy shown is now visibility `users` (with no names: the group decides); `gm` is
--      held back (HO-1). private.can_read_file and the policy "assets: read by visibility" are replaced with that arm.
--      The one copy a level of before (level_grids.view_asset_id) is tied to no group: players stop reading it, row
--      and file (no row changes; who may read them does).
--   3. public.set_level_group_view(grid, party_group, asset) (map.setView, the GM's, logged, Undo): ties the group's
--      copy (an asset of kind `mapView` of the campaign, tied to no other live row) to the grid, or takes it off (null).
--      The first tie for a grid and group makes a row (Undo marks it undone, map.setView joins undoable_makings); a
--      later one changes it (Undo puts the one before back).
--   4. HO-1's hide and send, for each group: a move undone holds back its own group's copy; a reveal hidden or undone,
--      or a grid replaced or undone, every group's; a copy untied from its group (a later tie, or the tie's Undo) is
--      held back too. public.send_level_view shows a group's copy again (visibility `users`), quietly as before.
--   5. public.level_for_players: `view` and `held` are the reader's group's copy (the group asked for, else the reader's
--      first group with one), and `views` lists, for each of the reader's groups with a copy, the group, its copy (null
--      while held) and `held`. Revealed squares go in every group's copy and each group's explored squares only in its
--      own: the GM's device paints them so (the app's half of this ticket).
-- builds on: private.can_read_file from 20261103200000_m5b_1b_place_picture.sql
-- builds on: private.hide_level_copies from 20261218100000_ho1_dm_copy_take_back.sql
-- builds on: private.hide_players_copy from 20261218100000_ho1_dm_copy_take_back.sql
-- builds on: public.send_level_view from 20261218100000_ho1_dm_copy_take_back.sql
-- builds on: public.level_for_players from 20261218100000_ho1_dm_copy_take_back.sql
-- The policy "assets: read by visibility" as in 20261103200000_m5b_1b_place_picture.sql (dropped and made again at
-- once, with the copy's arm).
-- What it changes, plainly. Adds one table with its policies and triggers, three functions and two triggers, rows in
-- undoable_tables and undoable_makings; replaces five functions and one policy. Drops, renames and deletes no data;
-- changes no existing row. Players stop reading the one copy a level made before it (finding 2's leak).

-- 1. A group's copy of a level -------------------------------------------------------------------------------------

create table public.level_grid_views (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  grid_id uuid not null references public.level_grids (id) on delete cascade,
  -- The group whose copy it is (1 is the party).
  group_number integer not null check (group_number between 1 and 50),
  -- The copy (kind `mapView`); none: the group's copy taken off.
  asset_id uuid references public.assets (id) on delete set null,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One live copy a grid and group.
create unique index level_grid_views_one_live on public.level_grid_views (grid_id, group_number) where not undone;
create index level_grid_views_asset on public.level_grid_views (asset_id);
create index level_grid_views_campaign on public.level_grid_views (campaign_id);

alter table public.level_grid_views enable row level security;
grant select, update on public.level_grid_views to authenticated;
grant select, insert, update, delete on public.level_grid_views to service_role;

create policy "level grid views: the GM, and a group's players" on public.level_grid_views
  for select to authenticated using (private.is_gm(campaign_id) or private.in_my_group(campaign_id, group_number));
create policy "level grid views: an undo by the GM" on public.level_grid_views
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

create function private.level_grid_view_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.grid_id is distinct from old.grid_id
    or new.group_number is distinct from old.group_number
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.level_grid_view_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.level_grids_by_functions): a direct write through the API is refused unless
-- it is an undo putting things back; the functions below run as the database, so their writes pass.
create function private.level_grid_views_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger check_copy_version before insert or update on public.level_grid_views
  for each row execute function private.check_copy_version();
create trigger level_grid_view_rules before update on public.level_grid_views for each row
  when (not private.gone_account_cleared('public.level_grid_views', to_jsonb(old), to_jsonb(new))) execute function private.level_grid_view_rules();
create trigger level_grid_view_rules_on_insert before insert on public.level_grid_views
  for each row execute function private.level_grid_view_rules();
create trigger level_grid_views_by_functions before insert or update on public.level_grid_views
  for each row execute function private.level_grid_views_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.level_grid_views
  for each row execute function private.refuse_when_retired();
-- No audience function: the GM's lines alone (private.log_audience's default).
create trigger log_change after insert or update on public.level_grid_views
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.level_grid_views
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('level_grid_views');
-- map.setView's first tie for a grid and group makes a row (Undo marks it undone; a later tie is a change).
insert into public.undoable_makings (name) values ('map.setView');

-- 2. Who reads a copy ----------------------------------------------------------------------------------------------

-- A copy tied, by a live row on a live grid, to a group the reader is in now.
create function private.group_copy_mine(asset uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.level_grid_views v
    join public.level_grids g on g.id = v.grid_id and not g.replaced and not g.undone
    where v.asset_id = group_copy_mine.asset and not v.undone
      and private.in_my_group(v.campaign_id, v.group_number)
  );
$$;
revoke execute on function private.group_copy_mine(uuid) from public, anon;
grant execute on function private.group_copy_mine(uuid) to authenticated, service_role;

-- As in 20261103200000_m5b_1b_place_picture.sql, plus: a players' copy (kind `mapView`) while shown and tied to one of
-- the reader's groups (HO-2), never by its visibility alone.
create or replace function private.can_read_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where a.storage_path = path
      and (
        private.is_gm(a.campaign_id)
        or (
          private.is_member(a.campaign_id)
          and (
            (a.kind not in ('place', 'mapView') and (a.visibility = 'all' or (a.visibility = 'users' and (select auth.uid()) = any (a.visible_to))))
            or (a.kind = 'place' and private.place_picture_shown_to_me(a.id))
            or (a.kind = 'mapView' and a.visibility <> 'gm' and private.group_copy_mine(a.id))
          )
        )
      )
  );
$$;

drop policy "assets: read by visibility" on public.assets;
create policy "assets: read by visibility" on public.assets
  for select to authenticated
  using (
    private.is_gm(campaign_id)
    or (
      private.is_member(campaign_id)
      and (
        (kind not in ('place', 'mapView') and (visibility = 'all' or (visibility = 'users' and (select auth.uid()) = any (visible_to))))
        or (kind = 'place' and private.place_picture_shown_to_me(id))
        or (kind = 'mapView' and visibility <> 'gm' and private.group_copy_mine(id))
      )
    )
  );

-- 3. map.setView for a group ---------------------------------------------------------------------------------------

create function public.set_level_group_view(grid uuid, party_group integer, asset uuid) returns public.level_grid_views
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
  select * into standing from public.level_grids g where g.id = set_level_group_view.grid for update;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.';
  end if;
  if not exists (
    select 1 from public.party_groups g where g.campaign_id = standing.campaign_id and g.number = set_level_group_view.party_group
  ) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if set_level_group_view.asset is not null and (
    not exists (
      select 1 from public.assets a
      where a.id = set_level_group_view.asset and a.campaign_id = standing.campaign_id and a.kind = 'mapView'
    )
    or exists (
      select 1 from public.level_grid_views v
      where v.asset_id = set_level_group_view.asset and not v.undone
        and (v.grid_id <> standing.id or v.group_number <> set_level_group_view.party_group)
    )
    or exists (select 1 from public.level_grids g where g.view_asset_id = set_level_group_view.asset)
  ) then
    raise exception 'That isn''t the players'' copy of this map.';
  end if;
  select * into found from public.level_grid_views v
  where v.grid_id = standing.id and v.group_number = set_level_group_view.party_group and not v.undone
  for update;
  if found.id is null then
    insert into public.level_grid_views (campaign_id, grid_id, group_number, asset_id)
    values (standing.campaign_id, standing.id, set_level_group_view.party_group, set_level_group_view.asset)
    returning * into found;
    return found;
  end if;
  if found.asset_id is not distinct from set_level_group_view.asset then
    return found;
  end if;
  update public.level_grid_views v set asset_id = set_level_group_view.asset where v.id = found.id returning * into found;
  return found;
end;
$$;
revoke execute on function public.set_level_group_view(uuid, integer, uuid) from public, anon;
grant execute on function public.set_level_group_view(uuid, integer, uuid) to authenticated, service_role;

-- 4. HO-1's hide and send, for each group ----------------------------------------------------------------------------

-- As in 20261218100000_ho1_dm_copy_take_back.sql, plus: each group's copy of the grid (only `party_group`'s when one
-- is named: a move's own group).
create or replace function private.hide_level_copies(grid uuid, party_group integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.hold_copy(g.view_asset_id) from public.level_grids g where g.id = hide_level_copies.grid and g.view_asset_id is not null;
  perform private.hold_copy(v.asset_id) from public.level_grid_views v
  where v.grid_id = hide_level_copies.grid and not v.undone and v.asset_id is not null
    and (hide_level_copies.party_group is null or v.group_number = hide_level_copies.party_group);
end;
$$;

-- As in 20261218100000_ho1_dm_copy_take_back.sql, plus: a group's copy untied (a later tie, the tie's Undo) is held back.
create or replace function private.hide_players_copy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'grid_moves' then
    if new.undone and not old.undone then
      perform private.hide_level_copies(new.grid_id, new.group_number);
    end if;
  elsif tg_table_name = 'grid_reveals' then
    if (new.undone and not old.undone) or (new.hidden and not old.hidden) then
      perform private.hide_level_copies(new.grid_id, null);
    end if;
  elsif tg_table_name = 'level_grids' then
    -- A copy untied from its grid (map.setView's Undo, or another copy tied) is no grid's: held back too.
    if old.view_asset_id is not null and old.view_asset_id is distinct from new.view_asset_id then
      perform private.hold_copy(old.view_asset_id);
    end if;
    if (new.replaced and not old.replaced) or (new.undone and not old.undone) then
      perform private.hide_level_copies(new.id, null);
    end if;
  elsif tg_table_name = 'level_grid_views' then
    -- Changed (HO-2): a group's copy untied (another copy tied, or the tie undone) is no group's: held back.
    if old.asset_id is not null and (old.asset_id is distinct from new.asset_id or (new.undone and not old.undone)) then
      perform private.hold_copy(old.asset_id);
    end if;
  end if;
  return null;
end;
$$;

create trigger hide_players_copy after update on public.level_grid_views
  for each row when (old.asset_id is not null and (old.asset_id is distinct from new.asset_id or (new.undone and not old.undone)))
  execute function private.hide_players_copy();

-- As in 20261218100000_ho1_dm_copy_take_back.sql, but for a group's copy: the asset is a live group's copy of the
-- grid (or the grid's one copy of before), and shown is visibility `users` (the group decides who reads it).
create or replace function public.send_level_view(grid uuid, asset uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  standing public.level_grids;
begin
  select * into standing from public.level_grids g where g.id = send_level_view.grid;
  if (select auth.uid()) is null or standing.id is null or not private.is_gm(standing.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if standing.replaced or standing.undone then
    raise exception 'That map has changed since.';
  end if;
  if send_level_view.asset is null or (
    standing.view_asset_id is distinct from send_level_view.asset
    and not exists (
      select 1 from public.level_grid_views v where v.grid_id = standing.id and v.asset_id = send_level_view.asset and not v.undone
    )
  ) then
    raise exception 'That isn''t the players'' copy of this map.';
  end if;
  perform set_config('grimoire.copy_quiet', 'on', true);
  update public.assets a set visibility = 'users'
  where a.id = send_level_view.asset and a.kind = 'mapView' and a.visibility <> 'users';
  perform set_config('grimoire.copy_quiet', '', true);
end;
$$;

-- 5. What players read ----------------------------------------------------------------------------------------------

-- As in 20261218100000_ho1_dm_copy_take_back.sql, but the copy is the reader's group's: `view` and `held` for the group
-- asked for (else the reader's first group with a copy), and `views` for each of the reader's groups with one.
create or replace function public.level_for_players(grid uuid, party_group integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  level public.level_grids;
  whole boolean;
  seen jsonb;
  seen_keys text[];
  copies jsonb;
begin
  select * into level from public.level_grids g where g.id = level_for_players.grid;
  if level.id is null or not private.grid_known(level, level_for_players.party_group) then
    return null;
  end if;
  whole := exists (
    select 1 from public.grid_reveals r where r.grid_id = level.id and r.squares is null and not r.hidden and not r.undone
  );
  select coalesce(jsonb_agg(jsonb_build_array(c, r) order by r, c), '[]'::jsonb) into seen
  from (
    select distinct (s ->> 0)::integer as c, (s ->> 1)::integer as r
    from (
      select m.explored as squares from public.grid_moves m
      where m.grid_id = level.id and not m.undone
        and m.group_number in (select private.grid_readers_groups(level.campaign_id, level_for_players.party_group))
      union all
      select r.squares from public.grid_reveals r
      where r.grid_id = level.id and r.squares is not null and not r.hidden and not r.undone
    ) lists, jsonb_array_elements(lists.squares) s
  ) q;
  select coalesce(array_agg(private.grid_key(s)), '{}') into seen_keys from jsonb_array_elements(seen) s;
  -- Changed (HO-2): each of the reader's groups' own copy, shown or held back.
  select coalesce(jsonb_agg(jsonb_build_object(
      'group', v.group_number,
      'view', case when a.visibility <> 'gm' then a.id end,
      'held', a.visibility = 'gm'
    ) order by v.group_number), '[]'::jsonb) into copies
  from public.level_grid_views v
  join public.assets a on a.id = v.asset_id
  where v.grid_id = level.id and not v.undone
    and v.group_number in (select private.grid_readers_groups(level.campaign_id, level_for_players.party_group));
  return jsonb_build_object(
    'grid', level.id,
    'place', level.place_id,
    'width', level.width,
    'height', level.height,
    'feet', level.feet,
    'pixels', level.pixels,
    'view', copies -> 0 -> 'view',
    'held', coalesce((copies -> 0 -> 'held')::boolean, false),
    'views', copies,
    'whole', whole,
    'squares', case when whole then '[]'::jsonb else seen end,
    'walls', (
      select coalesce(jsonb_agg(jsonb_build_object('line', w -> 'line', 'squares', w -> 'squares') order by n), '[]'::jsonb)
      from jsonb_array_elements(level.walls) with ordinality as t(w, n)
      where whole or exists (select 1 from jsonb_array_elements(w -> 'squares') s where private.grid_key(s) = any (seen_keys))
    ),
    'doors', (
      select coalesce(jsonb_agg(jsonb_build_object('line', d -> 'line', 'squares', d -> 'squares', 'closed', coalesce(d -> 'closed', 'true'::jsonb)) order by n), '[]'::jsonb)
      from jsonb_array_elements(level.doors) with ordinality as t(d, n)
      where coalesce(d -> 'secret', 'false'::jsonb) <> 'true'::jsonb
        and (whole or exists (select 1 from jsonb_array_elements(d -> 'squares') s where private.grid_key(s) = any (seen_keys)))
    ),
    'markers', (
      select coalesce(jsonb_agg(jsonb_build_object('group', newest.group_number, 'col', newest.at_col, 'row', newest.at_row) order by newest.group_number), '[]'::jsonb)
      from (
        select distinct on (m.group_number) m.group_number, m.grid_id, m.at_col, m.at_row
        from public.grid_moves m
        where m.campaign_id = level.campaign_id and not m.undone
          and m.group_number in (select private.grid_readers_groups(level.campaign_id, level_for_players.party_group))
        order by m.group_number, m.created_at desc, m.id desc
      ) newest
      where newest.grid_id = level.id
    )
  );
end;
$$;
