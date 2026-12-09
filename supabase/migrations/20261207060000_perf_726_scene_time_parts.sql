-- Perf P3a (#726; spec docs/specs/performance-store.md, The read functions and Moving the screens; rulings pa-1, pa-5,
-- pa-9; sitting B ⚑ 6, ⚑ 14, ⚑ 15, ⚑ 17): the Scene's time part (SceneTime) and the party groups part read a player's
-- own Scene from public.scene_for_players. Each read they made on their own for a player becomes a part of the answer:
--   1. One private part function per read moved, each its read exactly as the screen made it (the same table, filters
--      and order), under the reader's own rights (security invoker): a player gets the rows their read rules give them
--      and nothing more. Each returns its rows as a JSON array ([] when none); the scene's own reads come as one object.
--      Not here, on purpose: the secret tables (travel_group_secrets, status_secrets: a player's device reads none),
--      the setting rules and the campaign's settings column (outside the store, pa-9), pictures (⚑ 14).
--   2. A new body of public.scene_for_players that adds those parts, read in the same one statement as the tick and the
--      parts before (one snapshot). The table parts are the reader's own rows, so they come only to someone reading as
--      themselves: with a player named (the GM's view as a player, off the store in this loop, ⚑ 17) they are left out,
--      as the GM's rows are not that player's. encounter_check_for_players and revealed_words are player functions:
--      they come with the player named, as the parts before do.
-- Replaces one body (same signature, result, security settings and grants) and adds functions. No table, column, policy
-- or grant on a table changes; drops, renames and deletes nothing, and writes no stored row.
-- builds on: public.scene_for_players from 20261207015100_perf_723_scene_read_no_pictures.sql
-- builds on (calls, replaces nothing): the newest forms of public.encounter_check_for_players and public.revealed_words.

-- 1. The part functions ----------------------------------------------------------------------------------------------

-- loadScene (src/modules/expedition/play.ts): the clock, the running session, the expedition under way, the newest
-- session's start and number, and the newest expedition's mode. (The campaign's mode and "Not now" are the answer's
-- `campaign`.)
create function private.scene_part_time(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'clock', (select to_jsonb(c) from public.campaign_clocks c where c.campaign_id = campaign),
    'session', (select to_jsonb(s) from public.sessions s where s.campaign_id = campaign and s.ended_at is null and not s.undone),
    'expedition', (select to_jsonb(e) from public.expeditions e where e.campaign_id = campaign and e.ended_at is null and not e.undone),
    'latest_session', (
      select jsonb_build_object('started_at', s.started_at, 'number', s.number)
      from public.sessions s where s.campaign_id = campaign and not s.undone order by s.started_at desc limit 1
    ),
    'last_expedition', (
      select jsonb_build_object('mode', e.mode)
      from public.expeditions e where e.campaign_id = campaign and not e.undone order by e.created_at desc limit 1
    )
  );
$$;

-- The expedition under way, for the parts that belong to it (as loadScene finds it).
create function private.scene_part_open_expedition(campaign uuid) returns uuid
language sql stable security invoker set search_path = '' as $$
  select e.id from public.expeditions e where e.campaign_id = campaign and e.ended_at is null and not e.undone;
$$;

-- loadReminders (reminderPlay.ts).
create function private.scene_part_reminders(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]'::jsonb)
  from public.reminders r where r.campaign_id = campaign and not r.undone;
$$;

-- loadLights (lightPlay.ts), for loadPartyLights.
create function private.scene_part_lights(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) from public.character_lights l where l.campaign_id = campaign;
$$;

-- The actors' names the reader sees (loadPartyLights names the lights with them; loadPlayerCalls the calls).
create function private.scene_part_actor_names(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name)), '[]'::jsonb) from public.actors a where a.campaign_id = campaign;
$$;

-- loadGroupMembers (groupPlay.ts).
create function private.scene_part_group_members(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('actor_id', m.actor_id, 'group_number', m.group_number)), '[]'::jsonb)
  from public.party_group_members m where m.campaign_id = campaign;
$$;

-- loadMarchers (marchingPlay.ts): its columns; the screen keeps the active ones.
create function private.scene_part_marchers(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'name', a.name, 'kind', a.kind, 'owner_user_id', a.owner_user_id, 'approval', a.approval,
    'status', a.status, 'level', a.level, 'hp_current', a.hp_current, 'hp_max', a.hp_max, 'classes', a.classes,
    'portrait_asset_id', a.portrait_asset_id, 'bonus_hp', a.bonus_hp, 'bonus_hp_source', a.bonus_hp_source,
    'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at
  )), '[]'::jsonb)
  from public.actors a where a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved';
$$;

-- loadRests (statusPlay.ts).
create function private.scene_part_rests(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r)), '[]'::jsonb) from public.character_rests r where r.campaign_id = campaign;
$$;

-- loadOpenCamps and loadCamps (campPlay.ts): every camp of the expedition under way not undone (the screen picks the
-- open ones, or one evening's) ...
create function private.scene_part_camps(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb)
  from public.camps c where c.campaign_id = campaign and c.expedition_id = private.scene_part_open_expedition(campaign) and not c.undone;
$$;

-- ... and their entries not undone, oldest first.
create function private.scene_part_camp_entries(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(ce) order by ce.created_at), '[]'::jsonb)
  from public.camp_entries ce
  where not ce.undone and ce.camp_id in (
    select c.id from public.camps c where c.campaign_id = campaign and c.expedition_id = private.scene_part_open_expedition(campaign) and not c.undone
  );
$$;

-- loadTravelGroups (travelPlay.ts): the expedition's travel rows; never their secret part.
create function private.scene_part_travel_groups(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb)
  from public.travel_groups t where t.campaign_id = campaign and t.expedition_id = private.scene_part_open_expedition(campaign) and not t.undone;
$$;

-- loadLost (travelPlay.ts): the groups lost and not yet found.
create function private.scene_part_group_lost(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(g)), '[]'::jsonb)
  from public.group_lost g
  where g.campaign_id = campaign and g.expedition_id = private.scene_part_open_expedition(campaign) and not g.undone and g.found_day is null;
$$;

-- loadWeather (weatherPlay.ts): the expedition's weather, every step's (the screen picks the step it is in).
create function private.scene_part_weather_rolls(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(w)), '[]'::jsonb)
  from public.weather_rolls w where w.expedition_id = private.scene_part_open_expedition(campaign) and not w.undone;
$$;

-- loadLoadTiers (travelPlay.ts): the load tier of each character of the campaign the reader sees.
create function private.scene_part_carrier_loads(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('actor_id', l.actor_id, 'tier', l.tier)), '[]'::jsonb)
  from public.carrier_loads l where l.campaign_id = campaign;
$$;

-- loadStatuses (statusPlay.ts): the statuses on now, oldest first.
create function private.scene_part_statuses(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at), '[]'::jsonb)
  from public.character_statuses s where s.campaign_id = campaign and s.ended_at is null and not s.undone;
$$;

-- loadPlayerCalls (src/modules/library/callCards.ts): the live sends the reader reads ...
create function private.scene_part_hook_sends(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', h.id, 'campaign_id', h.campaign_id, 'actor_id', h.actor_id, 'player_user_id', h.player_user_id, 'body', h.body,
    'pays', h.pays, 'kind', h.kind, 'created_at', h.created_at
  )), '[]'::jsonb)
  from public.hook_sends h where h.campaign_id = campaign and not h.undone;
$$;

-- ... and their own marks.
create function private.scene_part_calls_seen(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('send_id', s.send_id, 'seen_at', s.seen_at)), '[]'::jsonb)
  from public.calls_seen s where s.campaign_id = campaign and s.player_user_id = (select auth.uid());
$$;

-- Each is called by the read function under the reader's rights, so the reader runs it; anon never.
do $$
declare
  part text;
begin
  foreach part in array array[
    'scene_part_time', 'scene_part_open_expedition', 'scene_part_reminders', 'scene_part_lights', 'scene_part_actor_names',
    'scene_part_group_members', 'scene_part_marchers', 'scene_part_rests', 'scene_part_camps', 'scene_part_camp_entries',
    'scene_part_travel_groups', 'scene_part_group_lost', 'scene_part_weather_rolls', 'scene_part_carrier_loads',
    'scene_part_statuses', 'scene_part_hook_sends', 'scene_part_calls_seen'
  ] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function -----------------------------------------------------------------------------------------------

-- Each part: a player function's rows, in the order it sends them, as a JSON array ([] when it sends none); the time
-- part's own reads (P3a) as their part functions send them, to someone reading as themselves only.
create or replace function public.scene_for_players(campaign uuid, as_player uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  -- A player naming themselves reads as themselves: nobody named.
  reader uuid := case when as_player = me then null else as_player end;
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = me;
  -- Refused (⚑ 6): someone outside the campaign; anyone but its GM naming a player; the GM naming someone not in it.
  if my_role is null
    or (reader is not null and (
      my_role <> 'gm'
      or not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = reader)
    )) then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the tick and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'as_player', reader,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object('mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day, 'season_not_now_at', c.season_not_now_at)
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, reader) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'revealed_words', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.revealed_words(campaign) with ordinality r), '[]'::jsonb)
    ) || case when reader is not null then '{}'::jsonb else jsonb_build_object(
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'hook_sends', private.scene_part_hook_sends(campaign),
      'calls_seen', private.scene_part_calls_seen(campaign)
    ) end
  );
end;
$$;
