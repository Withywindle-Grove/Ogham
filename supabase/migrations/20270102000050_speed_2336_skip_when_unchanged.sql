-- No whole read when nothing in it changed (#2336, parent #2309; it follows #2318's small first read).
--
-- What it adds:
--   1. public.campaign_ticks says two numbers more, of the campaign's own row: `place_at`, the tick at which a write of the
--      place last came, and `rest_at`, the tick at which a write of anything else but the clock last came. They hold ticks,
--      not counts of their own, so a device compares them with the tick of the answer it holds.
--   2. The kind of a write: private.tick_campaign_row says it by the table. A table is `rest` unless it is on one of the two
--      short lists there, so a new table is safe by itself: its change brings the whole read, as today. Every caller of
--      private.tick_campaign(uuid) (the campaign itself, a character's hidden part, a pack, a load) is `rest` too.
--   3. public.scene_now_for_players sends the two numbers, and public.scene_ways_for_players(campaign) sends the two parts
--      that a move changes: the ways on and the visited places, with the reader's own rights and the same refusal.
--
-- An eye (public.piece_shows) is `rest`: public.item_truths and private.magic_in_full read it, so an item's name can follow
-- it. A line of the log is the clock's, but for a line of an item and a line that takes another back: public.item_truths
-- reads those two.
--
-- Who may read what: as before. A member could always hear that something changed (pa-1). The two numbers say which of
-- three kinds it was: the clock, the place, or anything else. They never say what, whose or where. Nobody outside reads the
-- row.
--
-- One tick for one transaction, as before: a later write of another kind in the same transaction sets its number to that
-- tick.
--
-- builds on: private.tick_campaign from 20261206234000_perf_723_ticks_and_scene_read.sql
-- builds on: private.tick_campaign_row from 20261206234000_perf_723_ticks_and_scene_read.sql
-- builds on: public.scene_now_for_players from 20270102000040_speed_2318_scene_now.sql
-- builds on (calls, replaces nothing): the newest forms of public.campaign_ways_on and public.visited_place_names.
-- Adds two columns and two functions, and replaces three functions (same signatures, settings and rights). Drops, renames and
-- deletes nothing. The two numbers of each campaign's row start at its tick; a person's own row does not use them.

alter table public.campaign_ticks
  add column rest_at bigint not null default 1,
  add column place_at bigint not null default 1;
-- A device whose last read is older than this migration must read the whole: 1 would say that nothing changed since.
-- realtime-ok: one row for each campaign, its tick as it was: a device that holds that tick reads nothing for it.
update public.campaign_ticks set rest_at = tick, place_at = tick where user_id is null;

-- 1. The tick, with its kind -----------------------------------------------------------------------------------------

-- The campaign's row, one tick per transaction, and the kind of what changed: 'clock' raises the tick alone, 'place' its
-- number too, 'rest' its own; a kind it does not know is 'rest'. The transaction's kinds are kept beside its campaigns, so
-- each number is written once; the row is this transaction's until it ends, so its tick is still the one made here.
-- Skipped for a campaign being deleted.
create function private.tick_campaign_as(campaign uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ticked text := coalesce(current_setting('ogham.ticked_campaigns', true), '');
  kinds text := coalesce(current_setting('ogham.ticked_kinds', true), '');
  known text := case when kind in ('clock', 'place') then kind else 'rest' end;
  this text := known || ':' || campaign::text;
  first boolean := position(campaign::text in ticked) = 0;
begin
  if campaign is null or (not first and (known = 'clock' or position(this in kinds) > 0)) then
    return;
  end if;
  if first then
    perform set_config('ogham.ticked_campaigns', ticked || campaign::text || ' ', true);
  end if;
  perform set_config('ogham.ticked_kinds', kinds || this || ' ', true);
  if not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  if first then
    insert into public.campaign_ticks as t (campaign_id, user_id) values (campaign, null)
    on conflict (campaign_id) where user_id is null do update set
      tick = t.tick + 1,
      place_at = case when known = 'place' then t.tick + 1 else t.place_at end,
      rest_at = case when known = 'rest' then t.tick + 1 else t.rest_at end;
  elsif known = 'place' then
    update public.campaign_ticks t set place_at = t.tick where t.campaign_id = campaign and t.user_id is null;
  else
    update public.campaign_ticks t set rest_at = t.tick where t.campaign_id = campaign and t.user_id is null;
  end if;
end;
$$;
revoke execute on function private.tick_campaign_as(uuid, text) from public, anon, authenticated;

-- As there, now of the kind 'rest': whoever calls it with the campaign alone says nothing of what changed.
create or replace function private.tick_campaign(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick_campaign_as(campaign, 'rest');
end;
$$;

-- As there, with the kind of the write. A row that moves between two campaigns is 'rest' in both.
create or replace function private.tick_campaign_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kind text := 'rest';
begin
  if tg_table_name in ('campaign_clocks', 'character_play', 'turn_states', 'turn_actions', 'scene_votes', 'scene_ballots', 'rolls') then
    kind := 'clock';
  elsif tg_table_name in ('group_places', 'group_place_signals', 'place_notes', 'way_reveals', 'way_states') then
    kind := 'place';
  elsif tg_table_name in ('places', 'place_pieces') and tg_op = 'INSERT' then
    -- A new place or piece only: a change to one that is there may change an item's name.
    kind := 'place';
  elsif tg_table_name = 'events' and tg_op = 'INSERT' then
    if new.target_table is distinct from 'inventory_lines' and new.reverts_event_id is null then
      kind := 'clock';
    end if;
  end if;
  if tg_op = 'DELETE' then
    perform private.tick_campaign_as(old.campaign_id, kind);
  elsif tg_op = 'UPDATE' and old.campaign_id is distinct from new.campaign_id then
    perform private.tick_campaign_as(new.campaign_id, 'rest');
    perform private.tick_campaign_as(old.campaign_id, 'rest');
  else
    perform private.tick_campaign_as(new.campaign_id, kind);
  end if;
  return null;
end;
$$;

-- 2. The reads -------------------------------------------------------------------------------------------------------

-- As there, with the two numbers beside the tick.
create or replace function public.scene_now_for_players(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = (select auth.uid());
  -- Refused: someone outside the campaign.
  if my_role is null then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the numbers and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'rest_at', coalesce((select t.rest_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'place_at', coalesce((select t.place_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object(
        'mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day,
        'season_not_now_at', c.season_not_now_at, 'name', c.name, 'sigil_asset_id', c.sigil_asset_id
      )
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, null) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_town_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_pieces(campaign, null) with ordinality r), '[]'::jsonb),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, null) with ordinality r), '[]'::jsonb),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.group_exploration(campaign, null) with ordinality r), '[]'::jsonb),
      'scene_place_rows', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_place_rows(campaign, null) with ordinality r), '[]'::jsonb),
      'revealed_words', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.revealed_words(campaign) with ordinality r), '[]'::jsonb)
    ) || jsonb_build_object(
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
      'finds_seen', private.scene_part_finds_seen(campaign),
      'members', private.scene_part_members(campaign),
      'purses', private.scene_part_purses(campaign),
      'requests', private.scene_part_requests(campaign),
      'marching_orders', private.scene_part_marching_orders(campaign),
      'my_characters', private.scene_part_my_characters(campaign),
      'my_member', private.scene_part_my_member(campaign),
      'my_alignments', private.player_tab_part_alignments(campaign),
      'party', private.scene_part_party(campaign)
    )
  );
end;
$$;

-- What a move changes and the small read leaves out: the ways on and the visited places, as the whole read sends them to
-- the same reader, with the numbers of the same snapshot.
create function public.scene_ways_for_players(campaign uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = (select auth.uid());
  -- Refused: someone outside the campaign.
  if my_role is null then
    return jsonb_build_object('refused', true);
  end if;
  return jsonb_build_object(
    'role', my_role,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'rest_at', coalesce((select t.rest_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'place_at', coalesce((select t.place_at from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'parts', jsonb_build_object(
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, null) with ordinality r), '[]'::jsonb),
      'visited_place_names', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.visited_place_names(campaign, null) with ordinality r), '[]'::jsonb)
    )
  );
end;
$$;
revoke execute on function public.scene_ways_for_players(uuid) from public, anon;
grant execute on function public.scene_ways_for_players(uuid) to authenticated, service_role;
