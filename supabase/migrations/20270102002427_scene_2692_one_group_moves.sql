-- Move on takes one group while the party is split (#2692). public.move_between_places moved group 1 only, and refused while
-- anyone in play was in another group. Now it moves the group it is told (`group_no`), and the others keep their place. The
-- clock is one for the campaign, as in Next turn. A copy of the app from before this file sends no group: group 1, as it was.
-- The move's record (private.record_place_move), the shows of a return visit and the Undo already go by the visit's group.
-- Replaces one function, whose list of arguments grows, so it is dropped and made again. No table, no column, no new right.
-- builds on: public.move_between_places from 20261209150000_eb8_805_way_states.sql

drop function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text);

-- Move on (place.moveOn): the group `group_no` goes to `place` and the clock moves on `by_seconds` (the way's `turns`, in this
-- campaign's seconds: exactly its turns at the campaign's turn length), in one request. `way_by` and `way_name` are the way the
-- GM picked (for the log line); `rest` is Advance by…'s (the open rest flows' answers, or null); `mode_id` (EB7) the method of
-- the Area the party crosses into, when it differs from the expedition's (null: no crossing); `open_route` (EB8) the pack id of
-- a locked route the GM let them through, and `open_label` the lock's name for the line (null: no lock). Refused from an old
-- copy of the clock (`seen_version`), and then nothing moves; a repeat of the same request gives back what the first made.
-- Returns {"visit": the new group_places row, "clock": the clock, "back_shown": how many pieces came back shown}.
-- Security invoker: the GM's rules, and those of the functions it calls.
create function public.move_between_places(campaign uuid, place uuid, turns integer, by_seconds bigint,
  way_by text default null, way_name text default null, seen_version integer default null, rest jsonb default null,
  mode_id text default null, open_route text default null, open_label text default null, group_no integer default 1)
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('group_places');
  visit public.group_places;
  was public.group_places;
  clock public.campaign_clocks;
  back_shown integer := 0;
  turn_minutes text;
  turn_seconds bigint;
begin
  if made is not null then
    select * into visit from public.group_places gp where gp.id = made;
    select * into clock from public.campaign_clocks c where c.campaign_id = campaign;
    select count(*) into back_shown from public.piece_shows s where s.group_place_id = made and s.shown and not s.undone;
    return jsonb_build_object('visit', to_jsonb(visit), 'clock', to_jsonb(clock), 'back_shown', back_shown);
  end if;
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if turns is null or turns < 1 or turns > 1000 then
    raise exception 'A move takes a whole number of turns, from 1 to 1000.';
  end if;
  if by_seconds is null or by_seconds < 1 then
    raise exception 'Move the clock on by a whole amount above 0.';
  end if;
  -- The line says "N turns" and the clock moves by_seconds: they must be the same length of time. A turn is the
  -- campaign's (settings, time.turnMinutes; 10 minutes without one, as private.campaign_units reads it).
  select c.settings #>> '{time,turnMinutes}' into turn_minutes from public.campaigns c where c.id = campaign;
  turn_seconds := (case when turn_minutes ~ '^[0-9]{1,6}$' and turn_minutes::integer > 0 then turn_minutes::integer else 10 end) * 60;
  if by_seconds <> turns::bigint * turn_seconds then
    raise exception 'That time doesn''t match the turns: a turn is % minutes in this campaign.', turn_seconds / 60;
  end if;
  if length(trim(coalesce(way_by, ''))) > 60 then
    raise exception 'A way''s id is at most 60 characters.';
  end if;
  if length(trim(coalesce(way_name, ''))) > 200 then
    raise exception 'A way''s name is at most 200 characters.';
  end if;
  -- The place first (the GM, an expedition under way, a group and a place of this campaign), then its record, then the clock
  -- with everything Advance by… does, then the crossing's method (its count starts where the party arrives), then the
  -- lock left open (EB8). Any refusal undoes the whole request.
  perform private.place_in_campaign(campaign, place);
  was := private.current_group_place(campaign, group_no);
  visit := private.move_group_to(campaign, group_no, place);
  perform private.record_place_move(visit.id, was.id, way_by, way_name, turns, by_seconds);
  clock := public.advance_clock(campaign, by_seconds, seen_version, rest);
  back_shown := public.back_at_place(visit.id);
  if length(trim(coalesce(mode_id, ''))) > 0 then
    perform public.change_expedition_method(visit.expedition_id, mode_id);
  end if;
  if length(trim(coalesce(open_route, ''))) > 0 then
    perform private.open_locked_way(campaign, place, open_route, open_label);
  end if;
  return jsonb_build_object('visit', to_jsonb(visit), 'clock', to_jsonb(clock), 'back_shown', back_shown);
end;
$$;
revoke execute on function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text, integer) from public, anon;
grant execute on function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text, integer) to authenticated, service_role;
-- A move moves the clock: it keeps the longer time of 20270102002110_town_last_repairs.sql.
alter function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text, integer) set statement_timeout = '30s';
