-- The Scene's lights come in a fixed order (#2414).
-- builds on: private.scene_part_lights(uuid) from 20261207060000_perf_726_scene_time_parts.sql
--
-- The part was sent in whatever order the database held the rows, and a change to a light stores its row anew: two
-- reads of the same state could differ. Now it is in the order of the ids. The rows, the fields and the rights are the
-- same, and nothing is written.
create or replace function private.scene_part_lights(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]'::jsonb) from public.character_lights l where l.campaign_id = campaign;
$$;
