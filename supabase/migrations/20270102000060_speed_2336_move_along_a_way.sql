-- A move along a way counts as the place's change, and what players ask and suggest as the clock's (#2336, parent #2309;
-- found when it was timed, 28 Dec 2026).
--
-- public.move_between_places writes a row of public.place_moves, the GM's record of the way taken and its turns. The table
-- was on neither short list of private.tick_campaign_row, so it counted as `rest`, and every move along a way brought the
-- whole read. It is `place` now. No part of the players' Scene reads it: only the log's line of the move does
-- (public.party_moves), outside the Scene's read.
--
-- public.requests (every ask to the GM), public.scene_suggestions and public.scene_suggestions_put_away are `clock` now: a
-- move answers the asks to move on that wait (closeWaitingAsks in the app) and ends the group's suggestions, so a move that
-- the players asked for would still have brought the whole read. The small read sends the asks anew each time, the page
-- reads the suggestions by themselves, and no part that a page skips reads any of the three
-- (supabase/tests/speed-2336-skip-when-unchanged.test.ts walks the catalogue for it). What an ask changes beside itself, such
-- as an item bought, is written to that thing's own table, which counts for itself.
--
-- What a move does that touches an item or an eye stays `rest`, by the tables it writes: a light that burns out, what was
-- shown at a place before and is shown again. So does, to be safe, the rest that a move may write: a status that ends, the
-- answers of a rest, another method of travel, a step on a level's grid, a day's travel, the town's switches put back in the
-- morning, and an Undo.
--
-- Who may read what: as before. A member could tell already that the place changed: the visit (public.group_places) sets
-- `place_at` in the same transaction. They now hear less of a move, an ask and a suggestion: no longer that something of
-- the rest changed.
--
-- builds on: private.tick_campaign_row from 20270102000050_speed_2336_skip_when_unchanged.sql
-- Replaces one function (same signature, settings and rights). Drops, renames and deletes nothing; changes no row.

-- As there, with the asks and the suggestions among the clock's tables and public.place_moves among the place's.
create or replace function private.tick_campaign_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  kind text := 'rest';
begin
  if tg_table_name in ('campaign_clocks', 'character_play', 'turn_states', 'turn_actions', 'scene_votes', 'scene_ballots', 'rolls', 'requests', 'scene_suggestions', 'scene_suggestions_put_away') then
    kind := 'clock';
  elsif tg_table_name in ('group_places', 'group_place_signals', 'place_moves', 'place_notes', 'way_reveals', 'way_states') then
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
