-- EB7 (ticket #804; docs/specs/encounter-loop-b.md, "A crossing", "By hand" and Implementation Decisions EB7; ruled
-- elb-2 C, elb-12 A and elb-13 A, docs/design/rulings/encounter-loop-b-a-2026-12-06.md; the count's ruling, Francis at
-- sitting B, 8 Dec 2026): an expedition's exploration method changes during the trip, by the GM's hand or when Move on
-- takes the party into an Area played another way. Until now nothing changed an expedition's method after Start.
--   1. expeditions.steps_from: where the campaign clock was at the last change of method. The band's step count reads
--      from it ("turn 1" after a change), so a crossing never shows the old time in the new step ("watch 1" after
--      seven dungeon turns, "turn 49" back in the dungeon). Null: no change yet, the count reads from started_at, as
--      before. Who reads and writes it: the expedition's own rules, unchanged ("expeditions: members read", "the GM
--      changes one"); players already read the method's id, and this is only a number on the clock.
--   2. public.change_expedition_method(expedition, mode_id): the GM's; refused on an undone or ended expedition. The
--      method's id is the app's (one of the setting's modes, or point to point's); the database reads no pack. The
--      same method again changes nothing and writes no line. Nothing else moves: no time passes, the lights burn on and
--      the rest count carries (elb-12 A); only the method and where its count starts change. Undo is the generic one:
--      the expedition's row is put back from the change's `before` (mode and steps_from together).
--   3. public.move_between_places gains `mode_id` (default null): a move into an Area played another way changes the
--      method in the same request, after the clock has moved, so the new count starts where the party arrives and
--      the move's one Undo puts back the party, the clock and the method. The app decides the crossing (it reads the
--      pack's Areas) and sends only the method's id: nothing of an Area's `mode` reaches the database or a player.
--      The body is otherwise the newest copy's, 20261111150000_dec_4c_move_between_places.sql (no later migration
--      redefines it). The old signature is dropped first, so the app's call names one function.
--   4. The command's logged_commands row: expedition.method, Simple, the GM's.
-- Adds one column (null by default), one function and one logged_commands row; replaces one function. Drops, renames
-- and deletes no data; no existing row is changed.

-- 1. Where the count starts ---------------------------------------------------------------------------------------

alter table public.expeditions add column steps_from bigint check (steps_from is null or steps_from >= 0);

comment on column public.expeditions.steps_from is 'The campaign clock at the last change of method (EB7): the band''s step count reads from here; null reads from started_at.';

-- 2. Change the method ----------------------------------------------------------------------------------------------

-- The GM picks another method for the expedition under way ("Exploration method…" in the band's ⋯), or Move on's
-- crossing asks for one (below). Returns the expedition as it is now. Security invoker: the GM's rules.
create function public.change_expedition_method(expedition uuid, mode_id text) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
declare
  found public.expeditions;
  picked text := trim(coalesce(mode_id, ''));
  now_at bigint;
begin
  select * into found from public.expeditions x where x.id = expedition;
  if found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone then
    raise exception 'That expedition was undone.';
  end if;
  if found.ended_at is not null then
    raise exception 'That expedition has ended.';
  end if;
  if length(picked) < 1 or length(picked) > 200 then
    raise exception 'Pick an exploration method.';
  end if;
  -- The same method (or the same request sent again): nothing changes, no line.
  if found.mode = picked then
    return found;
  end if;
  select c.seconds into now_at from public.campaign_clocks c where c.campaign_id = found.campaign_id;
  update public.expeditions x set mode = picked, steps_from = greatest(coalesce(now_at, found.started_at), found.started_at)
  where x.id = expedition returning * into found;
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;
revoke execute on function public.change_expedition_method(uuid, text) from public, anon;
grant execute on function public.change_expedition_method(uuid, text) to authenticated, service_role;

-- 3. Move on, with the crossing's method ---------------------------------------------------------------------------

drop function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb);

-- Move on (place.moveOn): the party goes to `place` and the clock moves on `by_seconds` (the way's `turns`, in this
-- campaign's seconds, as Advance by… sends them: exactly its turns at the campaign's turn length), in one request. `way_by` and `way_name` are the way the GM picked
-- (for the log line); `rest` is Advance by…'s (the open rest flows' answers, or null); `mode_id` (EB7) the method of
-- the Area the party crosses into, when it differs from the expedition's (null: no crossing). Refused from an old copy
-- of the clock (`seen_version`), and then nothing moves; a repeat of the same request gives back what the first made.
-- Returns {"visit": the new group_places row, "clock": the clock, "back_shown": how many pieces came back shown}.
-- Security invoker: the GM's rules, and those of the functions it calls.
create function public.move_between_places(campaign uuid, place uuid, turns integer, by_seconds bigint,
  way_by text default null, way_name text default null, seen_version integer default null, rest jsonb default null,
  mode_id text default null)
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
  -- No split party in this cut: someone in play is in a group other than the party's own.
  if exists (
    select 1 from public.party_group_members m join public.actors a on a.id = m.actor_id
    where m.campaign_id = campaign and m.group_number <> 1 and a.approval = 'approved' and a.status = 'active'
  ) then
    raise exception 'Join the party up first: for now a move between linked places takes the whole party.';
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
  -- The place first (the GM, an expedition under way, a place of this campaign), then its record, then the clock
  -- with everything Advance by… does, then the crossing's method (its count starts where the party arrives). Any
  -- refusal undoes the whole request.
  perform private.place_in_campaign(campaign, place);
  was := private.current_group_place(campaign, 1);
  visit := private.move_group_to(campaign, 1, place);
  perform private.record_place_move(visit.id, was.id, way_by, way_name, turns, by_seconds);
  clock := public.advance_clock(campaign, by_seconds, seen_version, rest);
  back_shown := public.back_at_place(visit.id);
  if length(trim(coalesce(mode_id, ''))) > 0 then
    perform public.change_expedition_method(visit.expedition_id, mode_id);
  end if;
  return jsonb_build_object('visit', to_jsonb(visit), 'clock', to_jsonb(clock), 'back_shown', back_shown);
end;
$$;
revoke execute on function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text) from public, anon;
grant execute on function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text) to authenticated, service_role;

-- 4. The command ----------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('expedition.method', 'simple', true);
