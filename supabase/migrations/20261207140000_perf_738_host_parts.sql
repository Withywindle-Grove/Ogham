-- Perf P3d (#738; spec docs/specs/performance-store.md, The store (How many readers; the border) and What counts;
-- rulings pa-5, pa-6, pa-9; sitting B ⚑ 14, ⚑ 17): the Player screen's host (PlayerCampaign, src/app/Characters.tsx),
-- which mounts on every tab of a player, and the status book's casters (src/app/Statuses.tsx) read the campaign store.
-- The host's own characters (and so the vitals' hit points), their alignments, the player's active character, the
-- campaign's character fields and companies, and the characters in play the casters count are new parts of the
-- players' Scene; the names the casters use are already in it (the time part's actor_names).
--   1. Three private part functions, each its read exactly as the screen made it (the same table, columns, filters and
--      order), under the reader's own rights (security invoker): a player gets the rows their read rules give them and
--      nothing more. Each returns its rows as a JSON array ([] when none). The alignments, the fields and the companies
--      are P4's parts (20261207120000_perf_728_player_tab_parts.sql), called as they are: one copy of each read.
--   2. A new body of public.scene_for_players that adds those six parts to the ones only someone reading as themselves
--      gets (the reader's own rows: the GM reading as a player gets none, ⚑ 17). Not here, on purpose: the campaign's
--      settings column and the setting rules (outside, pa-9), the log (the "From your GM" line's hand-overs, pa-9) and
--      the portraits' files (⚑ 14: their ids are in the characters' rows).
-- Replaces one body (same signature, result, security settings and grants) and adds functions. No table, column, policy
-- or grant on a table changes; drops, renames and deletes nothing, and writes no stored row.
-- builds on: public.scene_for_players from 20261207110000_perf_733_player_reader_parts.sql
-- builds on (calls, replaces nothing): private.player_tab_part_alignments, private.player_tab_part_field_definitions and
-- private.player_tab_part_companies from 20261207120000_perf_728_player_tab_parts.sql, and the part functions and
-- player functions the body before called.

-- 1. The part functions ----------------------------------------------------------------------------------------------

-- loadMyCharacters (src/core/myCharacters.ts): the reader's own player characters in the campaign, every status,
-- oldest first, with the columns its card and the Player screen read.
create function private.scene_part_my_characters(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'owner_type', a.owner_type, 'owner_user_id', a.owner_user_id,
    'approval', a.approval, 'status', a.status, 'name', a.name, 'level', a.level, 'hp_current', a.hp_current,
    'hp_max', a.hp_max, 'backstory', a.backstory, 'review_note', a.review_note, 'review_sections', a.review_sections,
    'fields', a.fields, 'portrait_asset_id', a.portrait_asset_id, 'company_id', a.company_id, 'created_at', a.created_at,
    'classes', a.classes, 'race_ref', a.race_ref, 'creation', a.creation, 'edited_fields', a.edited_fields,
    'spell_book', a.spell_book, 'weapon_skills', a.weapon_skills, 'expertise', a.expertise, 'bonus_hp', a.bonus_hp,
    'bonus_hp_source', a.bonus_hp_source, 'bonus_hp_until_rest', a.bonus_hp_until_rest, 'bonus_hp_ends_at', a.bonus_hp_ends_at
  ) order by a.created_at), '[]'::jsonb)
  from public.actors a
  where a.campaign_id = campaign and a.kind = 'pc' and a.owner_user_id = (select auth.uid());
$$;

-- loadMyCharacters' member row: the reader's active character in the campaign.
create function private.scene_part_my_member(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('active_actor_id', m.active_actor_id)), '[]'::jsonb)
  from public.members m where m.campaign_id = campaign and m.user_id = (select auth.uid());
$$;

-- loadParty (src/modules/expedition/play.ts), as the status book's casters read it: the campaign's approved, active
-- player characters, oldest first, with loadWhoWent's columns.
create function private.scene_part_party(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'owner_type', a.owner_type, 'owner_user_id', a.owner_user_id,
    'approval', a.approval, 'status', a.status, 'name', a.name, 'level', a.level, 'classes', a.classes,
    'race_ref', a.race_ref, 'hp_current', a.hp_current, 'hp_max', a.hp_max
  ) order by a.created_at), '[]'::jsonb)
  from public.actors a
  where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
$$;

-- Each is called by the read function under the reader's rights, so the reader runs it; anon never.
do $$
declare
  part text;
begin
  foreach part in array array['scene_part_my_characters', 'scene_part_my_member', 'scene_part_party'] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function -----------------------------------------------------------------------------------------------

-- As 20261207110000_perf_733_player_reader_parts.sql's, with the host's parts and the casters' characters beside the
-- other readers' parts (to someone reading as themselves only).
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
    ) || jsonb_build_object(
      'messages', private.scene_part_messages(campaign),
      'actors', private.scene_part_actors(campaign),
      'character_play', private.scene_part_character_play(campaign),
      'inventory_lines', private.scene_part_inventory_lines(campaign),
      'stashes', private.scene_part_stashes(campaign),
      'item_truths', private.scene_part_item_truths(campaign),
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
