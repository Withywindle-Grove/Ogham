-- A room with a night not paid is given up (#2271; docs/specs/town.md, TWN11; the picture M96, "Give up the room"; L9, L10).
--   public.give_up_town_room: the character's own room ends before the dusk that would end it, and as that dusk ends it
--   (`unpaid`): a rest that began in it gives no night's healing after it (private.dawn_rest). Only a room that has a night due, and only from the room's own town: any
--   other room ends another way (another one taken, a question answered), so no night slept is left without its price asked.
--   * No coin moves: none is taken, and none that was paid comes back.
--   * Its night stays in public.town_nights as it is. With no live room nothing asks for it any more.
--   * Who shares the room is out of it at that moment, with no line and no reason, as when the payer takes another room
--     (private.room_sharers reads both; the trigger room_share_told has their devices read again).
--   * The line is for the character's player and the GM (private.log_audience_town_rooms).
--   Its Undo is the common one: the room is live again, with its night due and its shares. After the dusk of that day the
--   room would have been lost, so it stays given up then, as a night stays paid; and so it does once the character has left
--   the town, where no question at Start expedition was asked for it (private.town_room_given_up_undone).
-- builds on (calls, replaces nothing): private.inn_guest, private.request_targets, private.lock_purses,
-- private.town_night_sum, private.town_where, private.next_dawn_or_dusk, private.begin_coin_action, private.end_coin_action,
-- private.end_own_trade.
-- Adds two functions, one trigger and two rows of lists. Replaces, drops, renames and deletes nothing; changes no row.

-- `actor` gives up the room `room`, which is theirs and has a night due; for their player, or the GM. Answers the room's row;
-- the same request twice gives it up once. A room of another, one that is over, one with nothing due and one that does not
-- exist get one answer.
-- no-canary: its only answer is the id of the character's own row.
create function public.give_up_town_room(campaign uuid, actor uuid, room uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  mine public.town_rooms;
begin
  before_now := private.request_targets('town_rooms');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  perform private.begin_coin_action('lodging.giveUpRoom');
  -- The purse first, as the clock and a payment take them: a dusk at work is done before the night is read.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = give_up_town_room.actor));
  select r.* into mine from public.town_rooms r
  where r.id = room and r.actor_id = actor and r.campaign_id = campaign and r.ended_by is null and not r.undone for update;
  if private.town_night_sum(mine.id) is null then
    raise exception 'No night is due for that room now. Nothing changed.' using errcode = 'GR427';
  end if;
  if (select w.town from private.town_where(campaign, actor) w) is distinct from mine.town_id then
    raise exception '% isn''t in that town.', guest.name;
  end if;
  perform set_config('grimoire.own_trade', 'on', true),
    set_config('grimoire.event_reason', jsonb_build_object('gaveUp', jsonb_build_object('who', actor, 'name', left(mine.name, 120)))::text, true);
  update public.town_rooms r
  set ended_by = 'unpaid', ended_seconds = coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = give_up_town_room.campaign), 0)
  where r.id = mine.id;
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when guest.owner_type = 'user' then guest.owner_user_id end);
  return mine.id;
end;
$$;
revoke execute on function public.give_up_town_room(uuid, uuid, uuid) from public, anon;
grant execute on function public.give_up_town_room(uuid, uuid, uuid) to authenticated, service_role;

-- An Undo opens a room that was given up only before the dusk that would have ended it, and only while its guest is in the town.
create function private.town_room_given_up_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.events e where e.id = nullif(current_setting('grimoire.reverting', true), '')::uuid and e.type = 'lodging.giveUpRoom'
  ) and (
    private.next_dawn_or_dusk(old.campaign_id, old.ended_seconds, 'dusk') <= (select c.seconds from public.campaign_clocks c where c.campaign_id = old.campaign_id)
    or (select w.town from private.town_where(old.campaign_id, old.actor_id) w) is distinct from old.town_id
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return new;
end;
$$;
revoke execute on function private.town_room_given_up_undone() from public, anon, authenticated;
create trigger town_room_given_up_undone before update on public.town_rooms
  for each row when (old.ended_by = 'unpaid' and new.ended_by is null) execute function private.town_room_given_up_undone();

insert into public.logged_commands (name, level, gm_only) values ('lodging.giveUpRoom', 'simple', false);
-- No coin moves in it. The row marks its line and its Undo as the character's own (private.own_room_undone).
insert into private.payment_commands (name, own_trade) values ('lodging.giveUpRoom', true);
