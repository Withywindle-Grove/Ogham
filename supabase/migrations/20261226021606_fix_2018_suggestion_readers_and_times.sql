-- Three small faults of the new Scene's data (#2018), found by the review of #1957. No table, column or row changes, and
-- nothing is dropped or deleted.
--   1. HIDDEN MEANS HIDDEN (hard rule 5): the log's line of a suggestion whose writer has no character in play any more was
--      given to the caller of group 1, whichever group it came from. With no group there is no caller: the line is its
--      writer's and the GM's.
--   2. A sent suggestion had the time its request began, not the time it was sent. One that waited its turn behind another
--      act could stand under an earlier word in the GM's list.
--   3. The players' reads of a place walk up by its readable `parentId` as it is written; the GM's device drops blanks
--      around it. Where a pack writes blanks, players were sent less than they may know of. Both now drop them.

-- 1. Who reads a suggestion's line -----------------------------------------------------------------------------------------

-- builds on: private.log_audience_scene_suggestions from 20261226021550_m8s_1661_suggestions.sql
-- As there, and: no character in play, no group, so no caller (private.scene_caller finds none for null).
create or replace function private.log_audience_scene_suggestions(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if array[old_row ->> 'ended_by', new_row ->> 'ended_by'] && private.scene_suggestion_endings() then
    who_sees := 'gm';
    return;
  end if;
  who_sees := 'group';
  group_no := private.scene_player_group((new_row ->> 'actor_id')::uuid);
  select array_agg(distinct r.reader) into readers
  from unnest(array[(new_row ->> 'player_user_id')::uuid, private.scene_caller((new_row ->> 'campaign_id')::uuid, group_no)]) r(reader)
  where r.reader is not null;
end;
$$;
revoke execute on function private.log_audience_scene_suggestions(jsonb, jsonb) from public, anon, authenticated;

-- 2. The time of a suggestion ----------------------------------------------------------------------------------------------

-- builds on: public.send_scene_suggestion from 20261226021550_m8s_1661_suggestions.sql
-- As there, and: its times are the clock's once the campaign's lock is held, as the passing on's and the putting away's are
-- (20261226021603_fix_1957_suggestions_and_hidden_parent.sql); public.scene_suggestions_now orders by them.
create or replace function public.send_scene_suggestion(actor uuid, what jsonb) returns public.scene_suggestions
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  campaign uuid;
  group_no integer := private.scene_player_group(actor);
  calls uuid;
  kind text := what ->> 'kind';
  travel jsonb := '{}'::jsonb;
  made uuid;
  sent public.scene_suggestions;
  said_at timestamptz;
begin
  select a.campaign_id into campaign from public.actors a where a.id = send_scene_suggestion.actor and a.owner_user_id = who;
  if who is null or campaign is null or group_no is null or not private.is_member(campaign) or private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_scene_suggestions(campaign);
  made := private.made_by_request('scene_suggestions');
  if made is not null then
    select * into sent from public.scene_suggestions s where s.id = made;
    return sent;
  end if;
  if kind is null or kind not in ('rest', 'wait', 'travel')
    or (kind = 'rest' and coalesce(what ->> 'rest', '') not in ('due', 'morning'))
    or (kind = 'wait' and coalesce(what ->> 'wait', '') not in ('turn', 'hour', 'dusk', 'dawn')) then
    raise exception 'Suggest a rest, a wait or a way on.';
  end if;
  if kind = 'rest' and not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'You can suggest a rest only on an expedition.';
  end if;
  if kind = 'travel' then
    travel := private.suggested_travel(campaign, group_no, what);
  end if;
  said_at := clock_timestamp();
  update public.scene_suggestions s set ended_at = said_at, ended_by = 'replaced'
  where s.campaign_id = campaign and s.player_user_id = who and s.ended_at is null and not s.undone;
  calls := private.scene_caller(campaign, group_no);
  insert into public.scene_suggestions (campaign_id, player_user_id, actor_id, kind, rest_length, wait_for, route_id, way_by, grid_id, path, doors, feet, to_gm,
    created_at, updated_at)
  values (campaign, who, send_scene_suggestion.actor, kind, case when kind = 'rest' then what ->> 'rest' end, case when kind = 'wait' then what ->> 'wait' end,
    (travel ->> 'route')::uuid, travel ->> 'by', (travel ->> 'grid')::uuid, travel -> 'path', travel -> 'doors', (travel ->> 'feet')::integer,
    calls is null or calls = who, said_at, said_at)
  returning * into sent;
  return sent;
end;
$$;
revoke execute on function public.send_scene_suggestion(uuid, jsonb) from public, anon;
grant execute on function public.send_scene_suggestion(uuid, jsonb) to authenticated, service_role;

-- 3. The places a place sits in, as players may know them ------------------------------------------------------------------

-- builds on: private.place_chain from 20261202180000_supplement_315c_renamed_places.sql
-- As there, and: blanks around the id are dropped, and an empty id is none. Still only the readable link: one the pack
-- keeps for the GM is private.place_chain_whole's alone.
create or replace function private.place_chain(pack uuid, entry_id text)
returns table (depth integer, entry public.library_entries)
language sql stable security definer set search_path = '' as $$
  with recursive up as (
    select 0 as depth, e from private.location_now(pack, entry_id) e
    union all
    select up.depth + 1, p from up
    cross join lateral private.location_now(pack, nullif(private.stock_trim((up.e).data ->> 'parentId'), '')) p
    where up.depth < 11
  )
  select up.depth, up.e from up;
$$;
revoke execute on function private.place_chain(uuid, text) from public, anon, authenticated;
