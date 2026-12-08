-- Perf P3b (#727; spec docs/specs/performance-store.md, The store (the five shared readers) and The read functions;
-- rulings pa-1, pa-5, pa-9; sitting B ⚑ 6, ⚑ 14, ⚑ 15, ⚑ 17, ⚑ 18): the readers every tab of a player mounts read the
-- campaign store. Messaging (messages, the characters in play), the top row's heading (the campaign's name and sigil),
-- the Player screen's own reads (the play row, the carried and worn lines, the light's lines, the casting status's
-- lines) and the store half of what is new on the pack (the character, its finds mark, the campaign's people, its
-- purse, the carriers' names) each read the store; the stash toast reads only the log and stays outside (pa-9).
--   1. One private part function per table read moved, each its read exactly as the screen made it (the same table,
--      columns, filters and order), under the reader's own rights (security invoker): a player gets the rows their read
--      rules give them and nothing more. Each returns its rows as a JSON array ([] when none). A table several readers
--      read is one part (the store keys by table, not by reader): the screens pick their rows from it as their own
--      reads filtered them. Not here, on purpose: the secret tables (inventory_line_secrets: a player's device reads
--      none), the log (events: the finds' log half and the stash toast keep their own path, pa-9), the campaign's
--      settings column and the setting rules (outside, pa-9), pictures (the sigil's file, ⚑ 14: its id is a text).
--   2. A new body of public.scene_for_players that adds those parts to the ones only someone reading as themselves
--      gets (the reader's own rows: the GM reading as a player gets none, ⚑ 17), the item truths (a player function,
--      called only when a line points at one, as the screen does), and the campaign's name and sigil id beside its mode.
-- Replaces one body (same signature, result, security settings and grants) and adds functions. No table, column, policy
-- or grant on a table changes; drops, renames and deletes nothing, and writes no stored row.
-- builds on: public.scene_for_players from 20261207060000_perf_726_scene_time_parts.sql
-- builds on (calls, replaces nothing): public.item_truths from 20261120210000_p2p_b15_item_truth.sql, and the part
-- functions and player functions the body before called.

-- 1. The part functions ----------------------------------------------------------------------------------------------

-- loadMessages (src/modules/messages/messages.ts): the messages this person may read, oldest first, the first 500.
create function private.scene_part_messages(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at), '[]'::jsonb)
  from (
    select x.id, x.campaign_id, x.actor_id, x.player_user_id, x.from_gm, x.sender_user_id, x.body, x.attachment_name,
      x.attachment_type, x.attachment_size, x.disappears, x.read_at, x.created_at
    from public.messages x where x.campaign_id = campaign and not x.undone order by x.created_at limit 500
  ) m;
$$;

-- The campaign's characters the reader sees, by name: loadCharactersInPlay (messages.ts), loadCarriers' characters
-- (inventory.ts) and loadFindsRead's character (findsSeen.ts) each pick theirs from it, with their own filters.
create function private.scene_part_actors(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', a.id, 'campaign_id', a.campaign_id, 'name', a.name, 'kind', a.kind, 'owner_type', a.owner_type,
    'owner_user_id', a.owner_user_id, 'approval', a.approval, 'status', a.status
  ) order by a.name), '[]'::jsonb)
  from public.actors a where a.campaign_id = campaign;
$$;

-- loadCharacterPlay (src/modules/characters/playState.ts): each play row the reader sees (the screen picks its
-- character's).
create function private.scene_part_character_play(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'actor_id', p.actor_id, 'pins', p.pins, 'prepared', p.prepared, 'uses_spent', p.uses_spent, 'ac_override', p.ac_override,
    'form_id', p.form_id, 'chosen', p.chosen, 'spells_cast', p.spells_cast, 'rested_once', p.rested_once
  )), '[]'::jsonb)
  from public.character_play p where p.campaign_id = campaign;
$$;

-- loadInventory (src/modules/inventory/inventory.ts): the campaign's lines, oldest first (loadCarriedItemIds, the worn
-- gear, the light's and the casting status's lines pick theirs from it).
create function private.scene_part_inventory_lines(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'campaign_id', l.campaign_id, 'actor_id', l.actor_id, 'location_id', l.location_id,
    'library_entry_id', l.library_entry_id, 'name', l.name, 'category', l.category, 'weight_coin', l.weight_coin,
    'slots', l.slots, 'stack', l.stack, 'qty', l.qty, 'container_line_id', l.container_line_id, 'equipped', l.equipped,
    'how_got', l.how_got, 'cost', l.cost, 'notes', l.notes, 'item_data', l.item_data, 'source_pack_id', l.source_pack_id,
    'source_entry_id', l.source_entry_id, 'charges_left', l.charges_left, 'charges_hidden', l.charges_hidden,
    'charges_used', l.charges_used, 'spent_shown', l.spent_shown, 'pinned', l.pinned, 'at_hand_hidden', l.at_hand_hidden,
    'approval', l.approval, 'per_units', l.per_units, 'version', l.version, 'base_armour_id', l.base_armour_id,
    'needs_fuel', l.needs_fuel, 'fuel_left_seconds', l.fuel_left_seconds, 'mode_id', l.mode_id, 'identified', l.identified,
    'appears_as', l.appears_as, 'noticed', l.noticed, 'revealed_fields', l.revealed_fields
  ) order by l.created_at), '[]'::jsonb)
  from public.inventory_lines l where l.campaign_id = campaign;
$$;

-- The campaign's stashes (loadInventory's stash and loadCarriers' places).
create function private.scene_part_stashes(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name)), '[]'::jsonb)
  from public.locations l where l.campaign_id = campaign and l.kind = 'stash';
$$;

-- loadFindsSeen (src/modules/characters/findsSeen.ts): each character's finds mark the reader sees.
create function private.scene_part_finds_seen(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('actor_id', f.actor_id, 'seen_at', f.seen_at)), '[]'::jsonb)
  from public.finds_seen f where f.campaign_id = campaign;
$$;

-- loadFindsRead's members (who is a GM).
create function private.scene_part_members(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', m.user_id, 'base_role', m.base_role)), '[]'::jsonb)
  from public.members m where m.campaign_id = campaign;
$$;

-- loadFindsRead's purse: each purse the reader sees, with its character (the screen picks its character's).
create function private.scene_part_purses(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'actor_id', p.actor_id)), '[]'::jsonb)
  from public.purses p where p.campaign_id = campaign;
$$;

-- loadInventory's item truths: public.item_truths, called only when a line the reader sees points at a truth (as the
-- screen calls it only then).
create function private.scene_part_item_truths(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case
    when exists (select 1 from public.inventory_lines l where l.campaign_id = campaign and jsonb_typeof(l.item_data -> 'truthPiece') = 'string')
      then coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.item_truths(campaign) with ordinality r), '[]'::jsonb)
    else '[]'::jsonb
  end;
$$;

-- Each is called by the read function under the reader's rights, so the reader runs it; anon never.
do $$
declare
  part text;
begin
  foreach part in array array[
    'scene_part_messages', 'scene_part_actors', 'scene_part_character_play', 'scene_part_inventory_lines', 'scene_part_stashes',
    'scene_part_finds_seen', 'scene_part_members', 'scene_part_purses', 'scene_part_item_truths'
  ] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function -----------------------------------------------------------------------------------------------

-- As 20261207060000_perf_726_scene_time_parts.sql's, with the shared readers' parts beside the time part's (to someone
-- reading as themselves only) and the campaign's name and sigil id in `campaign`.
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
    ) end
  );
end;
$$;
