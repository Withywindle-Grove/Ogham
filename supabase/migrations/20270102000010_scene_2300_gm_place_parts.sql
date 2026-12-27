-- The GM's one read holds the words and the eyes of the places where the groups stand (#2300, parent #2298), so that the
-- GM's page no longer reads them by itself after each move. public.scene_for_gm sends four parts more, each the read as
-- loadGroupPlaces and loadMeeting (src/modules/expedition/placePlay.ts) make it:
--   place_notes     the GM's notes of the places in `places_here`;
--   place_pieces    those places' pieces that stand, the picture's too, in the GM's order;
--   piece_shows     what is shown of them on the visits in `group_places`, never on an earlier visit;
--   groups_meeting  each group with someone in it, and the lowest group that shares its place.
-- Anyone but the campaign's GM still gets {"refused": true} and nothing else.
-- builds on: public.scene_for_gm from 20261226021607_m12_1796_trap_state.sql
-- calls, unchanged: private.current_group_place from 20261031180000_m5_places_review.sql
-- Adds four functions and replaces one. Changes no table, column, policy or grant on a table, and no stored row.

-- 1. The parts ------------------------------------------------------------------------------------------------------------

-- Each asks once whether the reader is the campaign's GM, and gives anyone else an empty list. Security definer: under
-- the reader's own rights the tables' rule asks it again for every row, which cost 5 ms on 50 pieces (measured, #2300).
-- That rule, on all three tables, is the same private.is_gm. In plpgsql, which keeps its plans between calls.

-- The GM's notes of the places the groups stand at.
create function private.gm_scene_part_place_notes(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip uuid;
begin
  if not private.is_gm(campaign) then
    return '[]'::jsonb;
  end if;
  trip := private.gm_scene_part_newest_expedition(campaign);
  return (
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id, 'traps', n.traps, 'puzzles', n.puzzles, 'encounters', n.encounters, 'treasure', n.treasure,
    'doors', n.doors, 'version', n.version
  )), '[]'::jsonb)
  from public.place_notes n
  where n.campaign_id = campaign and n.id in (
    select g.place_id from public.group_places g
    where g.campaign_id = campaign and g.expedition_id = trip
      and not g.undone and not g.moved_on
  )
  );
end;
$$;

-- Those places' pieces, in the GM's order.
create function private.gm_scene_part_place_pieces(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip uuid;
begin
  if not private.is_gm(campaign) then
    return '[]'::jsonb;
  end if;
  trip := private.gm_scene_part_newest_expedition(campaign);
  return (
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'place_id', p.place_id, 'kind', p.kind, 'body', p.body, 'lead', p.lead,
    'gm_value', p.gm_value, 'gm_trigger', p.gm_trigger, 'gm_stat_line', p.gm_stat_line, 'version', p.version,
    'asset_id', p.asset_id
  ) order by p.position, p.created_at), '[]'::jsonb)
  from public.place_pieces p
  where p.campaign_id = campaign and not p.undone and p.place_id in (
    select g.place_id from public.group_places g
    where g.campaign_id = campaign and g.expedition_id = trip
      and not g.undone and not g.moved_on
  )
  );
end;
$$;

-- The pieces' eyes on the groups' visits now.
create function private.gm_scene_part_piece_shows(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip uuid;
begin
  if not private.is_gm(campaign) then
    return '[]'::jsonb;
  end if;
  trip := private.gm_scene_part_newest_expedition(campaign);
  return (
  select coalesce(jsonb_agg(jsonb_build_object(
    'group_place_id', s.group_place_id, 'piece_id', s.piece_id, 'shown', s.shown, 'shown_at', s.shown_at
  )), '[]'::jsonb)
  from public.piece_shows s
  where s.campaign_id = campaign and not s.undone and s.group_place_id in (
    select g.id from public.group_places g
    where g.campaign_id = campaign and g.expedition_id = trip
      and not g.undone and not g.moved_on
  )
  );
end;
$$;

-- Which groups are in the same place, as public.groups_meeting answers it (groups at no place are together), with each
-- group's place looked up once, not once for each pair of groups.
create function private.gm_scene_part_groups_meeting(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_gm(campaign) then
    return '[]'::jsonb;
  end if;
  return (
  select coalesce(jsonb_agg(jsonb_build_object('group_number', m.n, 'meets', m.meets) order by m.n), '[]'::jsonb)
  from (
    select h.n, min(h.n) over (partition by h.place_id) as meets
    from (
      select g.n, (select c.place_id from private.current_group_place(campaign, g.n) c) as place_id
      from (
        select distinct m.group_number as n from public.party_group_members m join public.actors a on a.id = m.actor_id
        where m.campaign_id = campaign and a.approval = 'approved' and a.status = 'active'
      ) g
    ) h
  ) m
  );
end;
$$;

do $$
declare
  part text;
begin
  foreach part in array array['gm_scene_part_place_notes', 'gm_scene_part_place_pieces', 'gm_scene_part_piece_shows', 'gm_scene_part_groups_meeting'] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function ----------------------------------------------------------------------------------------------------

-- As before, and: place_notes, place_pieces, piece_shows, groups_meeting.
create or replace function public.scene_for_gm(campaign uuid) returns jsonb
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
      'place_notes', private.gm_scene_part_place_notes(campaign),
      'place_pieces', private.gm_scene_part_place_pieces(campaign),
      'piece_shows', private.gm_scene_part_piece_shows(campaign),
      'groups_meeting', private.gm_scene_part_groups_meeting(campaign),
      'recent_places', private.gm_scene_part_recent_places(campaign),
      'expedition_places', private.gm_scene_part_expedition_places(campaign),
      'start_place', private.gm_scene_part_start_place(campaign),
      'rule_switches', private.gm_scene_part_rule_switches(campaign),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(g) order by g.group_number) from public.group_exploration(campaign) g), '[]'::jsonb),
      'way_states', private.gm_scene_part_way_states(campaign),
      'trap_states', private.gm_scene_part_trap_states(campaign),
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
