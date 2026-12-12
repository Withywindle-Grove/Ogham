-- Speed table ST3a (#1200; spec docs/specs/speed-table.md, ST3; rulings spd-0 and spd-5 of
-- docs/design/rulings/speed-table-a-2026-12-12.md, pa-1 and pa-9 of
-- docs/design/rulings/performance-architecture-2026-12-06.md): the GM's Scene in one read. No screen uses it yet (a
-- later step registers it as the GM's store slice and moves the Scene's parts onto it).
--   1. One private part function per read the GM's Scene makes today that no part sends yet, each the read exactly as
--      the screen makes it (the same table, filters and order), under the reader's own rights (security invoker).
--      Each returns its rows as a JSON array ([] when none), or one object.
--   2. public.scene_for_gm(campaign): the tick, the campaign's clock and expedition columns, and every part, read in
--      one statement (one snapshot). It reuses the players' read's own parts (private.scene_part_*, unchanged) for the
--      reads the two Scenes share. Anyone but the campaign's GM gets {"refused": true} and nothing else: row-level
--      security alone would still give a player their own rows.
--   Not here, on purpose (pa-9): the campaign's settings column and the setting rules (pack entries: the place's
--   chain, the routes and far ends of Move on, the packs' places) keep their own paths; pictures; the log.
-- Adds functions only. No table, column, policy or grant on a table changes; replaces no function; drops, renames and
-- deletes nothing, and writes no stored row.
-- builds on (calls, replaces nothing): the private.scene_part_* functions of
-- 20261207060000_perf_726_scene_time_parts.sql, 20261207083500_perf_727_shared_reader_parts.sql,
-- 20261207110000_perf_733_player_reader_parts.sql and 20261207140000_perf_738_host_parts.sql; public.table_pins_now
-- from 20261102110000_m5b_g3_table_pins.sql.

-- 1. The GM's part functions ------------------------------------------------------------------------------------------

-- The GM's newest expedition not undone, under way or ended (the town's last places; who went).
create function private.gm_scene_part_newest_expedition(campaign uuid) returns uuid
language sql stable security invoker set search_path = '' as $$
  select e.id from public.expeditions e where e.campaign_id = campaign and not e.undone order by e.created_at desc limit 1;
$$;

-- useStatusBook's loadStatusSecrets (statusPlay.ts): the statuses' secret timers.
create function private.gm_scene_part_status_secrets(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from public.status_secrets s where s.campaign_id = campaign;
$$;

-- clockHasMoved (play.ts), its two database facts: an expedition started and not undone; a move of the clock in the
-- log that no event reverts (the types are play.ts's CLOCK_MOVES). Past Day 1 is the screen's own test (its units).
create function private.gm_scene_part_clock_moves(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'expedition', exists (select 1 from public.expeditions e where e.campaign_id = campaign and not e.undone),
    'move', exists (
      select 1 from public.events v
      where v.campaign_id = campaign
        and v.type in ('time.advance', 'time.advanceBy', 'time.partOfDay', 'time.downtime', 'time.set', 'place.moveOn')
        and not exists (select 1 from public.events r where r.reverts_event_id = v.id)
    )
  );
$$;

-- readPlaceRulesNow, loadRegionNow and loadMoveOn's first read (placeRules.ts, placePlay.ts, moveOnWays.ts), and
-- loadLastPlaces (townPlaces.ts): the groups' visits in the newest expedition, not undone, not moved on, each group's
-- newest first.
create function private.gm_scene_part_group_places(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', g.id, 'campaign_id', g.campaign_id, 'expedition_id', g.expedition_id, 'group_number', g.group_number,
    'place_id', g.place_id, 'shown', g.shown, 'created_at', g.created_at
  ) order by g.group_number, g.created_at desc), '[]'::jsonb)
  from public.group_places g
  where g.campaign_id = campaign and g.expedition_id = private.gm_scene_part_newest_expedition(campaign)
    and not g.undone and not g.moved_on;
$$;

-- The places those visits stand at (placePlay.ts's PLACE_COLUMNS: the pack ids, the region, the settlement).
create function private.gm_scene_part_places_here(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'campaign_id', p.campaign_id, 'name', p.name, 'description', p.description, 'version', p.version,
    'safety', p.safety, 'town', p.town, 'pack_id', p.pack_id, 'pack_entry_id', p.pack_entry_id, 'pack_type', p.pack_type,
    'pack_parent_id', p.pack_parent_id, 'pack_key', p.pack_key, 'players_name', p.players_name, 'region_id', p.region_id,
    'terrain_id', p.terrain_id, 'settlement', p.settlement
  )), '[]'::jsonb)
  from public.places p
  where p.campaign_id = campaign and p.id in (
    select g.place_id from public.group_places g
    where g.campaign_id = campaign and g.expedition_id = private.gm_scene_part_newest_expedition(campaign)
      and not g.undone and not g.moved_on
  );
$$;

-- loadRecentPlaceRows (placePlay.ts): the places named or picked before, newest first, eight.
create function private.gm_scene_part_recent_places(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.updated_at desc), '[]'::jsonb)
  from (
    select p.id, p.campaign_id, p.name, p.description, p.version, p.safety, p.town, p.pack_id, p.pack_entry_id,
      p.pack_type, p.pack_parent_id, p.pack_key, p.players_name, p.region_id, p.terrain_id, p.settlement, p.updated_at
    from public.places p where p.campaign_id = campaign and not p.undone order by p.updated_at desc limit 8
  ) r;
$$;

-- loadRecentPlaces (play.ts): where earlier expeditions started, newest first, fifty (the screen keeps each name once).
create function private.gm_scene_part_expedition_places(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  from (
    select x.expedition_id, x.name, x.mode, x.created_at
    from public.expedition_places x where x.campaign_id = campaign and not x.undone order by x.created_at desc limit 50
  ) r;
$$;

-- loadStartPlace (play.ts): where the expedition under way started; null when none was given or none is under way.
create function private.gm_scene_part_start_place(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('name', x.name, 'mode', x.mode)
  from public.expedition_places x
  where x.expedition_id = private.scene_part_open_expedition(campaign) and not x.undone;
$$;

-- readPlaceRulesNow's loadRuleSwitches (placeRules.ts): the GM's switches, newest first.
create function private.gm_scene_part_rule_switches(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'pack_id', w.pack_id, 'entry_id', w.entry_id, 'rule_id', w.rule_id, 'which', w.which, 'value', w.value
  ) order by w.updated_at desc, w.id), '[]'::jsonb)
  from public.place_rule_switches w where w.campaign_id = campaign and not w.undone;
$$;

-- loadMoveOn's loadWayStates (wayStates.ts), for every pack (the screen keeps the place's pack).
create function private.gm_scene_part_way_states(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('pack_id', w.pack_id, 'route_entry_id', w.route_entry_id, 'state', w.state)), '[]'::jsonb)
  from public.way_states w where w.campaign_id = campaign and not w.undone;
$$;

-- loadRecharging (reminderPlay.ts): the item lines that recharge on a timer (the screen keeps only those).
create function private.gm_scene_part_recharging(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb)
  from public.inventory_lines l where l.campaign_id = campaign and jsonb_typeof(l.item_data -> 'recharge') = 'object';
$$;

-- loadWaitingEncounters and loadMetEncounters (encounterPlay.ts): the cards waiting on the expedition under way,
-- newest first ...
create function private.gm_scene_part_waiting_encounters(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(w) order by w.created_at desc), '[]'::jsonb)
  from public.waiting_encounters w
  where w.campaign_id = campaign and w.expedition_id = private.scene_part_open_expedition(campaign)
    and w.state = 'waiting' and not w.undone;
$$;

-- ... the hits they were queued by, not undone ...
create function private.gm_scene_part_encounter_hits(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb)
  from public.check_results h
  where not h.undone and h.id in (
    select w.check_result_id from public.waiting_encounters w
    where w.campaign_id = campaign and w.expedition_id = private.scene_part_open_expedition(campaign)
      and w.state = 'waiting' and not w.undone
  );
$$;

-- ... and the places the cards made at a place were met at (their names and keys).
create function private.gm_scene_part_met_places(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'pack_key', p.pack_key)), '[]'::jsonb)
  from public.places p
  where p.id in (
    select w.place_id from public.waiting_encounters w
    where w.campaign_id = campaign and w.expedition_id = private.scene_part_open_expedition(campaign)
      and w.state = 'waiting' and not w.undone and w.check_result_id is null
  );
$$;

-- loadCheckReveals (reminderPlay.ts): the reveals that stand, newest first.
create function private.gm_scene_part_check_reveals(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.shown_at desc), '[]'::jsonb)
  from public.check_reveals r where r.campaign_id = campaign and not r.taken_back;
$$;

-- loadUndoneDismissals (encounterSteps.ts): the device asks after the dismissals it made; here, every one undone.
create function private.gm_scene_part_undone_dismissals(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(d.id), '[]'::jsonb) from public.check_dismissals d where d.campaign_id = campaign and d.undone;
$$;

-- useWeather's loadWeatherPeople (weatherPlay.ts): the members with their names, for who entered the weather.
create function private.gm_scene_part_weather_people(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'base_role', m.base_role, 'display_name', p.display_name)), '[]'::jsonb)
  from public.members m left join public.profiles p on p.id = m.user_id
  where m.campaign_id = campaign;
$$;

-- useStatusBook's loadCasters (campPlay.ts): each character's classes (the screen picks the casters).
create function private.gm_scene_part_actor_classes(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'classes', a.classes)), '[]'::jsonb)
  from public.actors a where a.campaign_id = campaign;
$$;

-- The ended expedition's summary, loadWhoWent (play.ts): the characters who went on the newest expedition.
create function private.gm_scene_part_who_went(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'owner_type', a.owner_type, 'owner_user_id', a.owner_user_id,
    'approval', a.approval, 'status', a.status, 'name', a.name, 'level', a.level, 'classes', a.classes,
    'race_ref', a.race_ref, 'hp_current', a.hp_current, 'hp_max', a.hp_max, 'bonus_hp', a.bonus_hp,
    'bonus_hp_source', a.bonus_hp_source, 'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at
  )), '[]'::jsonb)
  from public.actors a
  where a.campaign_id = campaign and a.id = any (
    select unnest(e.who_went) from public.expeditions e where e.id = private.gm_scene_part_newest_expedition(campaign)
  );
$$;

-- Each is called by the read function under the reader's rights, so the reader runs it; anon never.
do $$
declare
  part text;
begin
  foreach part in array array[
    'gm_scene_part_newest_expedition', 'gm_scene_part_status_secrets', 'gm_scene_part_clock_moves',
    'gm_scene_part_group_places', 'gm_scene_part_places_here', 'gm_scene_part_recent_places',
    'gm_scene_part_expedition_places', 'gm_scene_part_start_place', 'gm_scene_part_rule_switches',
    'gm_scene_part_way_states', 'gm_scene_part_recharging', 'gm_scene_part_waiting_encounters',
    'gm_scene_part_encounter_hits', 'gm_scene_part_met_places', 'gm_scene_part_check_reveals',
    'gm_scene_part_undone_dismissals', 'gm_scene_part_weather_people', 'gm_scene_part_actor_classes',
    'gm_scene_part_who_went'
  ] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function ------------------------------------------------------------------------------------------------

-- The GM's Scene: the tick, the campaign's columns the Scene reads, and every part, from one snapshot.
create function public.scene_for_gm(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  -- Refused: anyone but the campaign's GM (a player, someone outside it).
  if not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = me and m.base_role = 'gm') then
    return jsonb_build_object('refused', true);
  end if;
  return jsonb_build_object(
    'role', 'gm',
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object('mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day, 'season_not_now_at', c.season_not_now_at)
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      -- The reads the players' Scene shares (its own part functions).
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
      'requests', private.scene_part_requests(campaign),
      'party', private.scene_part_party(campaign)
    ) || jsonb_build_object(
      -- The GM's own.
      'status_secrets', private.gm_scene_part_status_secrets(campaign),
      'clock_moves', private.gm_scene_part_clock_moves(campaign),
      'group_places', private.gm_scene_part_group_places(campaign),
      'places_here', private.gm_scene_part_places_here(campaign),
      'recent_places', private.gm_scene_part_recent_places(campaign),
      'expedition_places', private.gm_scene_part_expedition_places(campaign),
      'start_place', private.gm_scene_part_start_place(campaign),
      'rule_switches', private.gm_scene_part_rule_switches(campaign),
      'way_states', private.gm_scene_part_way_states(campaign),
      'recharging', private.gm_scene_part_recharging(campaign),
      'table_pins', coalesce((select jsonb_agg(to_jsonb(p) order by p.pinned_at, p.id) from public.table_pins_now(campaign) p), '[]'::jsonb),
      'waiting_encounters', private.gm_scene_part_waiting_encounters(campaign),
      'encounter_hits', private.gm_scene_part_encounter_hits(campaign),
      'met_places', private.gm_scene_part_met_places(campaign),
      'check_reveals', private.gm_scene_part_check_reveals(campaign),
      'undone_dismissals', private.gm_scene_part_undone_dismissals(campaign),
      'weather_people', private.gm_scene_part_weather_people(campaign),
      'actor_classes', private.gm_scene_part_actor_classes(campaign),
      'who_went', private.gm_scene_part_who_went(campaign)
    )
  );
end;
$$;
revoke execute on function public.scene_for_gm(uuid) from public, anon;
grant execute on function public.scene_for_gm(uuid) to authenticated, service_role;
