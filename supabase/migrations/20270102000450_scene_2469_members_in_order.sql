-- The list of members in the Scene read has a fixed order (#2469).
--
-- private.scene_part_members built its list with no `order by`, so the database promised no order: once a member's row was
-- written again, two members could change places, and a test that compares two whole answers failed now and then. They come
-- by user id now. Who may read what: as before. The app reads this list only to know who is a GM.
--
-- builds on: private.scene_part_members from 20261207083500_perf_727_shared_reader_parts.sql
-- Replaces one function (same argument, answer, settings and rights). Drops, renames and deletes nothing; changes no row.

create or replace function private.scene_part_members(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'base_role', m.base_role) order by m.user_id), '[]'::jsonb)
  from public.members m where m.campaign_id = campaign;
$$;
