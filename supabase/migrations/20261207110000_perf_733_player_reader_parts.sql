-- Perf P3c (#733; spec docs/specs/performance-store.md, The store (How many readers; the border) and What counts;
-- rulings pa-5, pa-6, pa-9; sitting B ⚑ 7, ⚑ 14, ⚑ 17): the other readers that mount on a player's tabs read the
-- campaign store. The requests (the prompt slot's request cards, a wilderness day's secret activities, the town's
-- actions), the marching order's own row and the town's shown pieces (Places you know) are new parts of the players'
-- Scene; the rest those readers need is already in it (the time part's marchers, members, lights, clock and statuses,
-- the shared readers' finds, the shown places of known_places_campaign, the town of scene_town).
--   1. Two private part functions, each its read exactly as the screen made it (the same table, columns, filters and
--      order), under the reader's own rights (security invoker): a player gets the rows their read rules give them
--      and nothing more. Each returns its rows as a JSON array ([] when none). The requests are one part for the three
--      readers (the newest 200, the most any of them read): each picks its own as its read filtered them.
--   2. A new body of public.scene_for_players that adds the town's pieces (public.scene_town_pieces, a player function
--      read as the reader or as the player named, as scene_town is) to the parts everyone gets, and the two table
--      parts to those only someone reading as themselves gets (the GM reading as a player gets none, ⚑ 17). Not here,
--      on purpose: the town's pictures (scene_town_pictures, ⚑ 14: pictures outside) and the revealed maps' files.
-- Replaces one body (same signature, result, security settings and grants) and adds functions. No table, column, policy
-- or grant on a table changes; drops, renames and deletes nothing, and writes no stored row.
-- builds on: public.scene_for_players from 20261207083500_perf_727_shared_reader_parts.sql
-- builds on (calls, replaces nothing): public.scene_town_pieces(uuid, uuid) from 20261122150000_c15f_reads_as_player.sql,
-- and the part functions and player functions the body before called.

-- 1. The part functions ----------------------------------------------------------------------------------------------

-- loadRequests (src/modules/requests/requests.ts): the requests the reader may read, not undone, newest first, the
-- newest 200 (the town's actions read 200; the request cards the first 50; the secret activities the waiting ones).
create function private.scene_part_requests(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc), '[]'::jsonb)
  from (
    select x.id, x.campaign_id, x.expedition_id, x.group_number, x.requester_id, x.actor_id, x.kind, x.direction, x.text,
      x.cost_text, x.prompt, x.entry, x.status, x.answer_kind, x.answer, x.answered_at, x.reply, x.created_at, x.version
    from public.requests x where x.campaign_id = campaign and not x.undone order by x.created_at desc limit 200
  ) r;
$$;

-- loadMarchingOrders (src/modules/expedition/marchingPlay.ts): each group's marching order, every column.
create function private.scene_part_marching_orders(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(o) order by o.group_number), '[]'::jsonb)
  from public.marching_orders o where o.campaign_id = campaign;
$$;

-- Each is called by the read function under the reader's rights, so the reader runs it; anon never.
do $$
declare
  part text;
begin
  foreach part in array array['scene_part_requests', 'scene_part_marching_orders'] loop
    execute format('revoke execute on function private.%I(uuid) from public, anon', part);
    execute format('grant execute on function private.%I(uuid) to authenticated, service_role', part);
  end loop;
end;
$$;

-- 2. The read function -----------------------------------------------------------------------------------------------

-- As 20261207083500_perf_727_shared_reader_parts.sql's, with the town's pieces beside the town (read as the reader or
-- the player named) and the requests and the marching orders beside the shared readers' parts (to someone reading as
-- themselves only).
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
    ) end
  );
end;
$$;
