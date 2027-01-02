-- Five lists of the Scene come in a fixed order (#2475), as the members (#2469) and the lights (#2414) do. Each was sent in
-- whatever order the database held its rows, and a change stores a row anew: two reads of one state could differ. Now each
-- is in the order of its characters' ids, or of its rows' own. Each of these ids is unique in its table.
-- It replaces five functions: same rows, fields, settings and rights. No table, policy or stored row changes.

-- builds on: private.scene_part_actor_names from 20261207060000_perf_726_scene_time_parts.sql
create or replace function private.scene_part_actor_names(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name) order by a.id), '[]'::jsonb) from public.actors a where a.campaign_id = campaign;
$$;

-- builds on: private.scene_part_group_members from 20261207060000_perf_726_scene_time_parts.sql
create or replace function private.scene_part_group_members(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('actor_id', m.actor_id, 'group_number', m.group_number) order by m.actor_id), '[]'::jsonb)
  from public.party_group_members m where m.campaign_id = campaign;
$$;

-- builds on: private.scene_part_marchers from 20261207060000_perf_726_scene_time_parts.sql
create or replace function private.scene_part_marchers(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'name', a.name, 'kind', a.kind, 'owner_user_id', a.owner_user_id, 'approval', a.approval,
    'status', a.status, 'level', a.level, 'hp_current', a.hp_current, 'hp_max', a.hp_max, 'classes', a.classes,
    'portrait_asset_id', a.portrait_asset_id, 'bonus_hp', a.bonus_hp, 'bonus_hp_source', a.bonus_hp_source,
    'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at
  ) order by a.id), '[]'::jsonb)
  from public.actors a where a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved';
$$;

-- builds on: private.scene_part_rests from 20261207060000_perf_726_scene_time_parts.sql
create or replace function private.scene_part_rests(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb) from public.character_rests r where r.campaign_id = campaign;
$$;

-- builds on: private.scene_part_purses from 20261207083500_perf_727_shared_reader_parts.sql
create or replace function private.scene_part_purses(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'actor_id', p.actor_id) order by p.id), '[]'::jsonb)
  from public.purses p where p.campaign_id = campaign;
$$;
