-- Perf P5 (#729; spec docs/specs/performance-store.md, The read functions, The store (the border) and Moving the screens;
-- rulings pa-1, pa-5, pa-9; sitting B ⚑ 4, ⚑ 6, ⚑ 14, ⚑ 17): the Pack tab and the party stash read the campaign store.
-- Their lines, carriers, play row, finds marks, people and clock come from what public.scene_for_players already sends
-- (read once, for every tab); from this one new read, what only the Pack tab reads.
--   1. One new private part function: each purse the reader sees with its coins (the Pack's coin line picks its
--      character's, the stash's screen its stash's), its read as the screen made it (loadPurse, loadStashCoin: the same
--      table and filter, the coins with the purse's owner), under the reader's own rights (security invoker): a player
--      gets the purses their read rules give them (their own characters', the stash's) and no other player's coin.
--      scene_part_purses sends each purse's id only (for what is new), so the coin is not read twice.
--   2. public.pack_for_players(campaign, as_player): the role, the tick it was read at, the Carrying treasure switches
--      (private.player_tab_part_treasure_switches from 20261207120000_perf_728_player_tab_parts.sql, called as it is: one
--      copy of the read) and the purses, refused with P1's plain marker (⚑ 6) exactly as public.player_tab_for_players
--      refuses. Someone named (the GM's view as a player) gets no part: they would be the GM's own rows (⚑ 17).
-- Not here, on purpose: the hidden charge totals (inventory_line_secrets: its read rule is the GM's alone, so a player's
-- read of it gets no row; docs/09-new/perf-728-player-tab.md), the setting rules and the campaign's settings column
-- (outside, pa-9), the log (the stash's history and the finds' log half keep their own path, pa-9), pictures (⚑ 14).
-- Adds functions only. No table, column, policy or grant on a table changes; drops, renames and deletes nothing, and
-- writes no stored row.
-- builds on (calls, replaces nothing): public.campaign_ticks from 20261206234000_perf_723_ticks_and_scene_read.sql and
-- private.player_tab_part_treasure_switches from 20261207120000_perf_728_player_tab_parts.sql.

-- 1. The part function -----------------------------------------------------------------------------------------------

-- loadPurse and loadStashCoin (src/modules/inventory/purse.ts): each purse the reader sees, with its owner and coins.
create function private.pack_part_purses(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'actor_id', p.actor_id, 'location_id', p.location_id, 'coins', p.coins)), '[]'::jsonb)
  from public.purses p where p.campaign_id = campaign;
$$;

-- Called by the read function under the reader's rights, so the reader runs it; anon never.
revoke execute on function private.pack_part_purses(uuid) from public, anon;
grant execute on function private.pack_part_purses(uuid) to authenticated, service_role;

-- 2. The read function -----------------------------------------------------------------------------------------------

-- Refuses as public.player_tab_for_players does (20261207120000_perf_728_player_tab_parts.sql), with the same marker.
create function public.pack_for_players(campaign uuid, as_player uuid default null) returns jsonb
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
    'parts', case when reader is not null then '{}'::jsonb else jsonb_build_object(
      'treasure_switches', private.player_tab_part_treasure_switches(campaign),
      'purses', private.pack_part_purses(campaign)
    ) end
  );
end;
$$;

revoke execute on function public.pack_for_players(uuid, uuid) from public, anon;
grant execute on function public.pack_for_players(uuid, uuid) to authenticated, service_role;
