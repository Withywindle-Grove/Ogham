-- The GM's page of a town (#2246, parent #2238; docs/specs/town.md, TWN3 and TWN2).
--   1. public.scene_for_gm sends one part more, `town`, with one key for each subject. Each key has a function of its own,
--      so a later ticket replaces that function alone, never public.scene_for_gm:
--        where    who is where in a town: the rows of public.town_whereabouts, as the GM reads them;
--        here     the town each group's place is or stands in, by group (private.town_of_group), so the page is chosen
--                 with no read of the pack: a group at an inn is on the town's page too;
--        shops, orders, rooms, arrival    empty until their tickets fill them. A shop itself never goes here: it is read
--      when its pop-up opens.
--      Anyone but the campaign's GM still gets {"refused": true} and nothing else.
--   2. private.burn_lights: a light burns nothing while its character is in a town, on an expedition too, and goes on when
--      the character leaves. The start of the light moves on with the clock, in the time move's own log line, so the
--      Undo of the move puts it back.
-- builds on: public.scene_for_gm from 20270102000010_scene_2300_gm_place_parts.sql
-- builds on: private.burn_lights from 20261213070000_keep_lit_goes_1132.sql
-- calls, unchanged: public.town_whereabouts, private.characters_in_towns, private.town_of_group, private.town_visit
-- Adds eight functions and replaces two. Changes no table, column, policy or grant on a table, and no stored row.
-- no-canary: the new part goes to the GM alone; what a player reads of who is where is public.town_whereabouts's own.

-- 1. The part ----------------------------------------------------------------------------------------------------------

create function private.gm_scene_town_where(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(w)), '[]'::jsonb) from public.town_whereabouts(campaign) w;
$$;
-- private.town_of_group is no reader's own, so this one is security definer and answers the campaign's GM alone.
create function private.gm_scene_town_here(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('group_number', g.number, 'town_id', t.id) order by g.number), '[]'::jsonb)
  from public.party_groups g
  cross join lateral private.town_of_group(gm_scene_town_here.campaign, g.number) t
  where g.campaign_id = gm_scene_town_here.campaign and t.id is not null
    and exists (select 1 from public.members m where m.campaign_id = gm_scene_town_here.campaign and m.user_id = (select auth.uid()) and m.base_role = 'gm');
$$;
create function private.gm_scene_town_shops(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select '[]'::jsonb;
$$;
create function private.gm_scene_town_orders(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select '[]'::jsonb;
$$;
create function private.gm_scene_town_rooms(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select '[]'::jsonb;
$$;
-- One arrival, or null for none.
create function private.gm_scene_town_arrival(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select 'null'::jsonb;
$$;
create function private.gm_scene_part_town(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'where', private.gm_scene_town_where(campaign),
    'here', private.gm_scene_town_here(campaign),
    'shops', private.gm_scene_town_shops(campaign),
    'orders', private.gm_scene_town_orders(campaign),
    'rooms', private.gm_scene_town_rooms(campaign),
    'arrival', private.gm_scene_town_arrival(campaign)
  );
$$;

do $$
declare
  part text;
begin
  foreach part in array array['gm_scene_town_where', 'gm_scene_town_here', 'gm_scene_town_shops', 'gm_scene_town_orders', 'gm_scene_town_rooms', 'gm_scene_town_arrival', 'gm_scene_part_town'] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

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
      'who_went', private.gm_scene_part_who_went(campaign),
      'town', private.gm_scene_part_town(campaign)
    )
  );
end;
$$;

-- 2. The lights --------------------------------------------------------------------------------------------------------

-- The lit lights that burn nothing: a character's in a town (private.characters_in_towns), and those of a group that
-- stands in one, on an expedition too, its hirelings' with them. One who stays behind stays in a town: also a hireling, which
-- private.characters_in_towns does not list. A move of the party writes its place before it moves the
-- clock, so a group whose place this transaction wrote (its created_at is now()) was on its way there: those lights burn.
create function private.lights_kept_in_town(campaign uuid) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.character_lights l
    where l.campaign_id = lights_kept_in_town.campaign and l.lit_at is not null and l.burn_seconds is not null
  ) then
    return '{}';
  end if;
  return coalesce((
    with lit as materialized (
      select l.id, l.actor_id, coalesce(m.group_number, 1) as group_number
      from public.character_lights l
      left join public.party_group_members m on m.campaign_id = l.campaign_id and m.actor_id = l.actor_id
      where l.campaign_id = lights_kept_in_town.campaign and l.lit_at is not null and l.burn_seconds is not null
    ), in_town as materialized (
      select g.group_number from (select distinct group_number from lit) g
      where (private.town_of_group(lights_kept_in_town.campaign, g.group_number)).id is not null
        and not coalesce((private.town_visit(lights_kept_in_town.campaign, g.group_number)).created_at = now(), false)
    )
    select array_agg(l.id) from lit l
    where exists (select 1 from in_town t where t.group_number = l.group_number)
      or private.stays_behind(l.actor_id)
      or l.actor_id in (select c.actor_id from private.characters_in_towns(lights_kept_in_town.campaign) c)
  ), '{}');
end;
$$;
revoke execute on function private.lights_kept_in_town(uuid) from public, anon;
grant execute on function private.lights_kept_in_town(uuid) to authenticated, service_role;

create or replace function private.burn_lights(campaign uuid, from_at bigint, to_at bigint) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  light public.character_lights;
  ends bigint;
  next_line uuid;
  relit boolean;
  rounds integer;
begin
  if from_at is null or to_at is null or to_at <= from_at then
    return;
  end if;
  -- In a town (#2246): the time that passes is not the light's. In the move's own line, before the burnt-out ones'.
  update public.character_lights l set lit_at = l.lit_at + (to_at - from_at)
  where l.id = any (private.lights_kept_in_town(campaign)) and l.lit_at is not null;
  perform set_config('grimoire.event_type', 'light.burnOut', true);
  for light in
    select * from public.character_lights l
    where l.campaign_id = campaign and l.lit_at is not null and l.burn_seconds is not null
      and l.lit_at + l.burn_seconds <= to_at
    order by l.lit_at + l.burn_seconds, l.actor_id
    for update
  loop
    ends := light.lit_at + light.burn_seconds;
    rounds := 0;
    loop
      rounds := rounds + 1;
      relit := false;
      if light.consumed and light.line_id is not null then
        perform private.use_one(light.line_id);
      end if;
      exit when not relit or ends + light.full_seconds > to_at or rounds >= 1000;
      ends := ends + light.full_seconds;
    end loop;
    if relit then
      update public.character_lights l
      set lit_at = ends, burn_seconds = l.full_seconds, line_id = light.line_id, left_seconds = null, out_at = null
      where l.id = light.id;
    else
      update public.character_lights l set lit_at = null, left_seconds = null, out_at = ends where l.id = light.id;
      if not light.consumed and light.fuel_item is not null and light.line_id is not null then
        update public.inventory_lines l set needs_fuel = true where l.id = light.line_id and not l.needs_fuel;
      end if;
    end if;
  end loop;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
