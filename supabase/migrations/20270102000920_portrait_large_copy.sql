-- A larger copy of a portrait (Francis, 29 Dec 2026: "Let's size up the copy kept of the image").
--
-- A portrait's file stays at its asset's storage_path, 512 px, for the small circles. Beside it the app keeps a second
-- file, "<storage_path>-large", up to 1600 px, which only the Portrait pop-up reads. The storage rules knew one file for
-- each asset; now a portrait's large file follows the rule of its asset, word for word: who may read, replace or delete
-- the one may do the same with the other, and nobody else. No other kind of asset has a large file.
--
-- Replaces two functions, with nothing else changed in either. Touches no table, no row and no file.
-- builds on: private.can_read_file from 20261218110000_ho2_dm_copy_per_group.sql
-- builds on: private.can_write_file from 20261224010000_fix_1925_send_after_take_back.sql

create or replace function private.can_read_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where (a.storage_path = path or (a.kind = 'portrait' and a.storage_path || '-large' = path))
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

create or replace function private.can_write_file(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.assets a
    where (a.storage_path = path or (a.kind = 'portrait' and a.storage_path || '-large' = path))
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
