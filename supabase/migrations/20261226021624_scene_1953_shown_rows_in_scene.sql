-- What a player was shown of their magic items, in the players' one read (#1953; scene-build SB4, "Magic item").
--
-- What it adds: public.scene_for_players carries public.magic_rows_shown as one part more, for a player reading as
-- themselves, beside the lines it is laid over. An eye the GM taps ticks the campaign already (the trigger on
-- public.magic_row_shows, 20261226021549_m2_1665_magic_rows_shown.sql), so the real name and the spark reach an open
-- screen with the next answer, and no tap of the GM's makes a device ask for the shown rows by themselves.
--
-- What it does not change: no table, no right and no read rule. Who reads a row, and which, is
-- public.magic_rows_shown's own rule; that function stays, for the reads that are not on the store: the GM's own Pack,
-- a player's Sell sheet and the review of a new character, each as it opens.
--
-- Removes nothing. Nothing is dropped, renamed or deleted.

-- builds on: public.scene_for_players from 20261226021614_1697_trap_alerts_in_scene.sql
-- As there, with one part more: what is shown of the reader's magic items.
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
      select jsonb_build_object(
        'mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day,
        'season_not_now_at', c.season_not_now_at, 'name', c.name, 'sigil_asset_id', c.sigil_asset_id
      )
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, reader) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.group_exploration(campaign, reader) with ordinality r), '[]'::jsonb),
      'visited_place_names', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.visited_place_names(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_place_rows', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_place_rows(campaign, reader) with ordinality r), '[]'::jsonb),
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
      'calls_seen', private.scene_part_calls_seen(campaign),
      'trap_alerts', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.trap_alerts_for_me(campaign) with ordinality r), '[]'::jsonb)
    ) || jsonb_build_object(
      'messages', private.scene_part_messages(campaign),
      'actors', private.scene_part_actors(campaign),
      'character_play', private.scene_part_character_play(campaign),
      'inventory_lines', private.scene_part_inventory_lines(campaign),
      'stashes', private.scene_part_stashes(campaign),
      'item_truths', private.scene_part_item_truths(campaign),
      'magic_rows_shown', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.magic_rows_shown(campaign) with ordinality r), '[]'::jsonb),
      'finds_seen', private.scene_part_finds_seen(campaign),
      'members', private.scene_part_members(campaign),
      'purses', private.scene_part_purses(campaign)
    ) || jsonb_build_object(
      'requests', private.scene_part_requests(campaign),
      'marching_orders', private.scene_part_marching_orders(campaign)
    ) || jsonb_build_object(
      'my_characters', private.scene_part_my_characters(campaign),
      'my_member', private.scene_part_my_member(campaign),
      'my_alignments', private.player_tab_part_alignments(campaign),
      'field_definitions', private.player_tab_part_field_definitions(campaign),
      'companies', private.player_tab_part_companies(campaign),
      'party', private.scene_part_party(campaign)
    ) end
  );
end;
$$;
