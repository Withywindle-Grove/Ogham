-- The town's data after its last review (PR 2354; docs/specs/town.md, TWN2, TWN11, TWN13, L3, L7, L13, twn-76, twn-84).
--
-- What it changes, plainly.
--   1. A room by the day that was left with a question, and nobody answered: back in that town, each dawn takes the day's
--      price again, and dusk takes the room when a night is due. While the character is away it waits, as before. "Keep" pays
--      for the nights that have no price of their own yet. The Undo of a "Keep" is refused once a night of it was slept.
--      The time set back to before a "Keep", over a night that was paid before it: the nights kept are still as many as were
--      paid for, so they end a night sooner.
--   2. A check's hit that the GM shows by hand, with characters picked for its encounter: only their players and the GM read
--      the row and its log lines, and only they are told. The encounter that stands says who is in it, not one undone.
--   3. The XP of a trip's encounter waits for one who stayed in a town, as the answers in it do, and opens after the return.
--   4. An item's name that was told and is hidden again: the asks to sell the item go by the name it shows now, and the log
--      lines of the town's trades that hold the hidden name are the GM's until the hide is undone.
--   5. A character that is no longer in play names no place of a town for its player, but for one that the GM's move named.
--   6. Small ones: Start downtime tells every player again also with a town's roll on record; nights paid late in one
--      payment and set back in two steps give back their sum and no more; a left item's service keeps its id to itself while
--      its place is not named; the Undo of a start hides no fault; two numbers in a refusal; and a place with no time to name
--      it by has no name.
-- It replaces fourteen functions (same signatures, settings and rights) and three triggers on public.requests (made again
-- with one more condition), and adds seven functions, three triggers and one read policy. It drops no data, and changes no
-- stored row: a hide made before it keeps what it left.

-- 1. A room after the return ------------------------------------------------------------------------------------------------

-- The nights in a room since `since` that have a price of their own, or none to pay: slept in the town, after the return.
create function private.nights_since(the_room public.town_rooms, since bigint) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.town_nights n
  where n.room_id = (the_room).id and n.actor_id = (the_room).actor_id and not n.undone and n.at_seconds > since
    and n.what in ('paid', 'due', 'paidLate', 'counted');
$$;
revoke execute on function private.nights_since(public.town_rooms, bigint) from public, anon, authenticated;

-- As there, but `nights` are those since the start that have no price of their own.
-- builds on: private.leaving_terms from 20270102001950_town_2272_leave.sql
create or replace function private.leaving_terms(question public.town_leavings, out price jsonb, out nights integer, out room public.town_rooms)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  now_seconds bigint;
  day bigint;
  each integer := 1;
begin
  select * into room from public.town_rooms r where r.id = (question).room_id;
  if room.id is null or room.undone or (question).undone or (question).answers is not null
    or exists (select 1 from public.town_leavings a where a.answers = (question).id and not a.undone) or (room.pay = 'byDay' and room.ended_by is not null) then
    return;
  end if;
  if room.pay = 'afterwards' then
    nights := private.nights_owed(room.id);
    each := nights;
  else
    now_seconds := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = (question).campaign_id), 0);
    day := (select h.day from private.dawn_and_dusk((question).campaign_id) h);
    nights := greatest(private.next_dawn_or_dusk((question).campaign_id, now_seconds, 'dawn') / day - private.next_dawn_or_dusk((question).campaign_id, (question).left_seconds, 'dawn') / day
      -- The nights slept there since, back in the town: each has its own price, paid or due.
      - private.nights_since(room, (question).left_seconds), 0);
    if private.lifestyle_covers(private.lifestyles_now((question).campaign_id) -> room.actor_id::text ->> 'quality', room.quality) then
      each := 0;
    end if;
  end if;
  select jsonb_object_agg(c.key, c.value::bigint * each) into price from jsonb_each_text(room.price) c;
end;
$$;

-- As there, and: the nights kept follow the last night that was slept there since; and the refusal says the two numbers.
-- builds on: public.answer_town_leaving from 20270102001950_town_2272_leave.sql
create or replace function public.answer_town_leaving(campaign uuid, question uuid, keep integer, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  asked public.town_leavings;
  guest public.actors;
  terms record;
  made uuid;
  day bigint;
begin
  select * into asked from public.town_leavings q where q.id = question and q.campaign_id = campaign and q.answers is null;
  guest := private.inn_guest(campaign, asked.actor_id);
  made := private.made_by_request('town_leavings');
  if made is not null then
    if not exists (select 1 from public.town_leavings a where a.id = made and a.answers = asked.id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return made;
  end if;
  -- The expedition first, as the Undo of its start holds it, then the purse, as the clock takes them; then the question, so
  -- that two answers wait for each other.
  perform 1 from public.expeditions x where x.id = asked.expedition_id for key share;
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = asked.actor_id));
  select * into asked from public.town_leavings q where q.id = question for update;
  perform 1 from public.town_rooms r where r.id = asked.room_id for update;
  if exists (select 1 from public.town_leavings a where a.answers = question and not a.undone) then
    raise exception 'That room was settled already. You paid nothing.' using errcode = 'GR427';
  end if;
  select * into terms from private.leaving_terms(asked);
  if terms.price is null then
    raise exception 'That room is over. You paid nothing.' using errcode = 'GR427';
  elsif (terms.room).pay = 'afterwards' and keep is distinct from 0 then
    raise exception 'This room is paid for the nights slept. You can''t keep it.';
  elsif keep is null or keep < 0 or keep > terms.nights + 99 then
    raise exception 'You can keep the room for % to % nights.', terms.nights + 1, terms.nights + 99;
  elsif keep > 0 and keep <= terms.nights then
    raise exception 'Nights since you left: %. Keep the room for more than that, or give it up.', terms.nights;
  end if;
  perform private.pay_service(asked.actor_id, 'lodging.answerLeaving', terms.price, case when keep = 0 and (terms.room).pay = 'byDay' then terms.price else seen_price end,
    case when (terms.room).pay = 'afterwards' then 1 else keep end,
    jsonb_build_object('name', left((terms.room).name, 120), 'pay', (terms.room).pay, 'nights', case when (terms.room).pay = 'afterwards' then terms.nights else keep end));
  day := (select h.day from private.dawn_and_dusk(campaign) h);
  insert into public.town_leavings (campaign_id, expedition_id, actor_id, town_id, room_id, left_seconds, answers, nights, until_seconds, paid)
  values (campaign, asked.expedition_id, asked.actor_id, asked.town_id, asked.room_id, asked.left_seconds, asked.id, keep,
    case when keep > 0 then private.next_dawn_or_dusk(campaign, asked.left_seconds, 'dawn') + (private.nights_since(terms.room, asked.left_seconds) + keep - 1) * day end,
    private.sum_to_pay((select jsonb_object_agg(c.key, c.value::bigint * case when (terms.room).pay = 'afterwards' then 1 else keep end) from jsonb_each_text(terms.price) c)))
  returning id into made;
  if keep = 0 then
    update public.town_rooms r set ended_by = 'left', ended_seconds = coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = answer_town_leaving.campaign), 0)
    where r.id = asked.room_id and r.ended_by is null;
  end if;
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when guest.owner_type = 'user' then guest.owner_user_id end);
  return made;
end;
$$;

-- As there, but a night with its own price that went back with the clock after the answer is no longer between the nights kept:
-- slept again it is one of them, so they end a day sooner. (A night that went back stays so: private.town_night_rules.)
-- In plpgsql, so that its plan is kept: each dawn asks it for each room, and a long step asks it thousands of times.
-- builds on: private.room_left from 20270102001950_town_2272_leave.sql
create or replace function private.room_left(the_room uuid, at bigint, day bigint) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select case when a.until_seconds is null then 'open'
    when at / day >= a.until_seconds / day - (
      select count(*) from public.town_nights n
      where n.room_id = the_room and n.actor_id = a.actor_id and n.undone and n.at_seconds > a.left_seconds and n.what in ('paid', 'due', 'paidLate', 'counted')
        and n.created_at < a.created_at and n.updated_at > a.created_at
    ) then 'over' else 'kept' end
  from public.town_leavings q left join public.town_leavings a on a.answers = q.id and not a.undone
  where q.room_id = the_room and q.answers is null and not q.undone and q.left_seconds < at);
end;
$$;

-- As there, but a question that is open keeps nothing for one who is in the town: the night is paid, and a due one loses the
-- room at dusk. (One who is away is in no town, so the room waits.)
-- builds on: private.dawn_lodging from 20270102001950_town_2272_leave.sql
create or replace function private.dawn_lodging(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  room public.town_rooms;
  day bigint;
  lives jsonb;
  one record;
  covered uuid;
  left_it text;
begin
  if step = 'ask' then
    -- The first ask of a step, before anyone's town is read: the ways are read again, once, at its first dawn.
    if here = '{}'::jsonb then
      perform set_config('ogham.dawn_lifestyles', '', true);
    end if;
    return exists (select 1 from public.town_rooms r where r.campaign_id = campaign and r.ended_by is null and not r.undone);
  elsif step = 'back' then
    perform private.take_back_town_nights(campaign, at, undo);
    return true;
  end if;
  perform private.lock_purses(array(
    select p.id from public.town_rooms r join public.purses p on p.actor_id = r.actor_id
    where r.campaign_id = campaign and r.ended_by is null and not r.undone and here ->> r.actor_id::text = r.town_id::text
    union
    select p.id from public.lifestyle_picks l join public.purses p on p.actor_id = l.actor_id
    where l.campaign_id = campaign and l.ended_seconds is null and not l.undone and here ? l.actor_id::text
  ));
  if step = 'dusk' then
    for room in
      select * from public.town_rooms r
      where r.campaign_id = campaign and r.ended_by is null and not r.undone and here ->> r.actor_id::text = r.town_id::text
        and private.room_left(r.id, at, (here ->> 'day')::bigint) is distinct from 'kept'
        and (
          exists (select 1 from public.town_nights n where n.room_id = r.id and n.what = 'due' and not n.undone and n.at_seconds < at)
          -- The room was free this night because of a way of living that is not paid.
          or exists (
            select 1 from public.lifestyle_days d
            where d.room_id = r.id and d.what = 'due' and not d.undone and d.at_seconds < at and d.at_seconds > at - (here ->> 'day')::bigint
          )
        )
      order by r.id for update
    loop
      perform private.write_town_night(room, at, 'lost');
    end loop;
    return true;
  end if;
  day := at / (here ->> 'day')::bigint;
  lives := nullif(current_setting('ogham.dawn_lifestyles', true), '')::jsonb;
  if lives is null then
    lives := private.lifestyles_now(campaign);
    perform set_config('ogham.dawn_lifestyles', lives::text, true);
  end if;
  -- The ways first: with too little coin for both, the way is paid.
  for one in
    select l.key::uuid as actor, (here ->> l.key)::uuid as town, l.value as way
    from jsonb_each(lives) l
    where here ? l.key and not (undo and (l.value ->> 'since')::bigint >= at)
      and not exists (
        select 1 from public.lifestyle_days d where d.actor_id = l.key::uuid and not d.undone
          and d.at_seconds between day * (here ->> 'day')::bigint and (day + 1) * (here ->> 'day')::bigint - 1
      )
    order by l.key
  loop
    select r.id into covered from public.town_rooms r
    where r.actor_id = one.actor and r.town_id = one.town and r.ended_by is null and not r.undone and r.pay <> 'inAdvance'
      and private.lifestyle_covers(one.way ->> 'quality', r.quality) and not (undo and r.taken_seconds >= at);
    -- A way that asks nothing and makes no room free leaves no trace.
    if covered is not null or private.sum_to_pay(one.way -> 'price') is not null then
      perform private.write_lifestyle_day(campaign, one.actor, one.town, one.way, covered, at);
    end if;
  end loop;
  for room in
    select * from public.town_rooms r
    where r.campaign_id = campaign and r.ended_by is null and not r.undone
      and (here ->> r.actor_id::text = r.town_id::text or private.room_left(r.id, at, (here ->> 'day')::bigint) = 'over')
      and not (undo and r.taken_seconds >= at)
      -- One night a day, also when the hour of dawn moved.
      and not exists (
        select 1 from public.town_nights n where n.room_id = r.id and n.actor_id = r.actor_id and not n.undone and n.what <> 'lost'
          and n.at_seconds between day * (here ->> 'day')::bigint and (day + 1) * (here ->> 'day')::bigint - 1
      )
    order by r.id for update
  loop
    left_it := private.room_left(room.id, at, (here ->> 'day')::bigint);
    perform private.write_town_night(room, at, case
      when left_it = 'over' then 'over'
      when left_it = 'kept' then 'counted'
      when room.pay = 'byDay' and not private.lifestyle_covers(lives -> room.actor_id::text ->> 'quality', room.quality) then 'paid'
      when room.pay = 'inAdvance' and room.nights_slept + 1 >= room.nights_ahead then 'over'
      else 'counted' end);
  end loop;
  return true;
end;
$$;

-- A person's Undo of a "Keep", once a night of it was slept in the room: refused, or that night would be free. The time set
-- back before that night takes the night back, and then the Undo goes. The Undo of the start itself always goes.
create function private.town_leaving_slept() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.expeditions x where x.id = new.expedition_id and x.undone) and exists (
    select 1 from public.town_nights n
    where n.room_id = new.room_id and not n.undone and n.what <> 'ended' and n.at_seconds > new.left_seconds and n.created_at > new.created_at
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return new;
end;
$$;
revoke execute on function private.town_leaving_slept() from public, anon, authenticated;
create trigger town_leaving_slept before update on public.town_leavings
  for each row when (new.undone and not old.undone and old.nights > 0) execute function private.town_leaving_slept();

-- As there, but only the refusal that is expected is passed over; any other stops the Undo.
-- builds on: private.start_undone from 20270102001950_town_2272_leave.sql
create or replace function private.start_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting', 'grimoire.own_trade'];
  -- The one refusal that is no fault here: they have another room, or another rest, by now.
  changed constant text := 'That''s changed since. Undo the later change first.';
  kept text[];
  asked public.town_leavings;
  answer public.town_leavings;
  said public.events;
  line public.events;
begin
  if not exists (select 1 from public.town_leavings q where q.expedition_id = new.id and not q.undone) then
    return null;
  end if;
  select array_agg(coalesce(current_setting(s.name, true), '') order by s.at) into kept from unnest(settings) with ordinality s(name, at);
  perform private.lock_purses(array(
    select p.id from public.purses p where p.actor_id in (select a.actor_id from public.town_leavings a where a.expedition_id = new.id and a.answers is not null and not a.undone)
  ));
  for asked in select * from public.town_leavings q where q.expedition_id = new.id and q.answers is null and not q.undone order by q.actor_id, q.id for update loop
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'event.undo', true), set_config('grimoire.event_reason', '', true);
    select * into answer from public.town_leavings a where a.answers = asked.id and not a.undone for update;
    if answer.id is not null then
      select * into said from public.events e where e.target_table = 'town_leavings' and e.target_id = answer.id and e.before is null;
      select * into line from public.events e where e.request_id = said.request_id and e.target_table = 'purses' and e.reverts_event_id is null;
      if line.id is not null and not exists (select 1 from public.actors a where a.id = answer.actor_id and a.status = 'dead') then
        perform set_config('grimoire.reverting', line.id::text, true);
        update public.purses p set coins = case when p.coins = line.after -> 'coins' then line.before -> 'coins' else p.coins || (
          select jsonb_object_agg(c.key, c.value::bigint + coalesce((p.coins ->> c.key)::bigint, 0)) from jsonb_each_text(answer.paid) c where c.value::bigint > 0
        ) end where p.id = line.target_id;
      end if;
      -- Given up, or its kept nights are over since.
      select * into line from public.events e
      where e.target_table = 'town_rooms' and e.target_id = answer.room_id and e.after ->> 'ended_by' in ('left', 'over')
        and not exists (select 1 from public.events v where v.reverts_event_id = e.id)
      order by e.seq desc limit 1;
      if line.id is not null then
        perform set_config('grimoire.reverting', line.id::text, true);
        begin
          update public.town_rooms r set ended_by = null, ended_seconds = null where r.id = answer.room_id and r.ended_by in ('left', 'over');
        exception when raise_exception then
          if sqlerrm <> changed then
            raise;
          end if;
        end;
      end if;
      perform set_config('grimoire.reverting', said.id::text, true);
      update public.town_leavings a set undone = true where a.id = answer.id;
    end if;
    select * into said from public.events e where e.target_table = 'town_leavings' and e.target_id = asked.id and e.before is null;
    select * into line from public.events e where e.request_id = said.request_id and e.target_table = 'town_rests' and e.reverts_event_id is null;
    if line.id is not null then
      perform set_config('grimoire.reverting', line.id::text, true);
      begin
        update public.town_rests r set ended_by = null, ended_seconds = null where r.id = line.target_id;
      exception when raise_exception then
        if sqlerrm <> changed then
          raise;
        end if;
      end;
    end if;
    perform set_config('grimoire.reverting', said.id::text, true);
    update public.town_leavings q set undone = true where q.id = asked.id;
    perform private.end_undone_reopens(asked.campaign_id, asked.id);
  end loop;
  perform set_config(s.name, kept[s.at], true) from unnest(settings) with ordinality s(name, at);
  return null;
end;
$$;

-- 2 and 3. What one who is not there reads ------------------------------------------------------------------------------------

-- Whether that expedition, or a thing of none made at that time, is news that this reader has not heard yet: each of their
-- characters stays in a town, and the party left without them on that trip or before it. The body that
-- private.check_result_untold_to had, for a result and for an encounter's XP.
create function private.trip_untold_to(campaign uuid, trip uuid, made_at timestamptz, reader uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  away record;
  since timestamptz := trip_untold_to.made_at;
  stays boolean;
begin
  select x.created_at, x.who_went, x.undone into away from public.expeditions x where x.id = trip_untold_to.trip;
  if found then
    since := away.created_at;
    -- What came of a trip whose start was undone stays with those who went.
    if away.undone and cardinality(away.who_went) > 0 then
      select not bool_or(a.id = any (away.who_went)) into stays
      from public.actors a
      where a.campaign_id = trip_untold_to.campaign and a.owner_type = 'user' and a.owner_user_id = trip_untold_to.reader
        and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
      return coalesce(stays, false);
    end if;
  end if;
  if not exists (
    select 1 from public.actors a join public.character_settlements s on s.actor_id = a.id and s.left_by is null and not s.undone
    where a.campaign_id = trip_untold_to.campaign and a.owner_type = 'user' and a.owner_user_id = trip_untold_to.reader
  ) then
    return false;
  end if;
  select bool_and(coalesce(since >= private.parted_since(a.id), false)) into stays
  from public.actors a
  where a.campaign_id = trip_untold_to.campaign and a.owner_type = 'user' and a.owner_user_id = trip_untold_to.reader
    and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
  return coalesce(stays, false);
end;
$$;
revoke execute on function private.trip_untold_to(uuid, uuid, timestamptz, uuid) from public, anon, authenticated;

-- Who reads what a check's hit brought: by its newest encounter that stands; with none, by the last one undone that had
-- characters picked, so that what was theirs stays theirs. Null: every member.
-- builds on: private.who_reads_hit from 20270102002060_town_2278_who_is_in_it.sql
create or replace function private.who_reads_hit(hit uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select private.who_is_in_encounter(w.id, null) from public.waiting_encounters w
  where w.check_result_id = hit and (not w.undone or w.who is not null)
  order by w.undone, w.created_at desc, w.id
  limit 1;
$$;

-- As there, but with characters picked for its encounter a hit is theirs alone: nobody else reads it, wherever they are.
-- builds on: private.check_result_untold_to from 20270102002060_town_2278_who_is_in_it.sql
create or replace function private.check_result_untold_to(result uuid, reader uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  readers uuid[] := private.who_reads_hit(check_result_untold_to.result);
begin
  if readers is not null then
    return not coalesce(check_result_untold_to.reader = any (readers), false);
  end if;
  return coalesce((
    select private.trip_untold_to(r.campaign_id, r.expedition_id, r.created_at, check_result_untold_to.reader)
    from public.check_results r where r.id = check_result_untold_to.result
  ), false);
end;
$$;

-- The signal of such a hit, shown by hand or changed since: the campaign hears no more than of any act of the GM's, and those
-- in it are told by a signal of their own. After the row's line of the log (by its name), which stays as it was: the mark
-- would make it the GM's.
create function private.town_hit_quiet() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  readers uuid[] := private.who_reads_hit(new.id);
begin
  if readers is not null then
    perform set_config('grimoire.own_trade', 'on', true);
    perform private.tick_person(new.campaign_id, r.id) from unnest(readers) r(id);
  end if;
  return null;
end;
$$;
revoke execute on function private.town_hit_quiet() from public, anon, authenticated;
create trigger town_hit_quiet after update on public.check_results
  for each row when (new.check_key like 'town:%' and (new.revealed or old.revealed)) execute function private.town_hit_quiet();

-- The expedition of the encounter that a line of XP came from, with nobody picked for it. Null: no such line.
create function private.xp_of_trip(from_kind text, from_ref text) returns uuid
language sql stable security definer set search_path = '' as $$
  select w.expedition_id from public.waiting_encounters w
  where w.who is null and w.id = case when from_kind = 'encounter' and from_ref ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then from_ref::uuid end;
$$;
revoke execute on function private.xp_of_trip(text, text) from public, anon, authenticated;

-- As there, and: the XP of a trip's encounter is not for a player who has not heard of that trip yet. Null: every member.
-- builds on: private.who_reads_party_xp from 20270102002060_town_2278_who_is_in_it.sql
create or replace function private.who_reads_party_xp(from_kind text, from_ref text) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  trip public.expeditions;
  told uuid[];
begin
  if from_kind is distinct from 'encounter' or from_ref !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then
    return null;
  end if;
  select x.* into trip from public.expeditions x where x.id = private.xp_of_trip(from_kind, from_ref);
  if trip.id is null then
    return private.who_is_in_encounter(from_ref::uuid, null);
  end if;
  -- Most trips leave nobody behind.
  if not exists (select 1 from public.character_settlements s where s.campaign_id = trip.campaign_id and s.left_by is null and not s.undone) and not trip.undone then
    return null;
  end if;
  select array_agg(m.user_id) filter (where not u.untold) into told
  from public.members m cross join lateral (select private.trip_untold_to(trip.campaign_id, trip.id, trip.created_at, m.user_id) as untold) u
  where m.campaign_id = trip.campaign_id and m.base_role <> 'gm'
  having bool_or(u.untold);
  if not found then
    return null;
  end if;
  return coalesce(told, '{}');
end;
$$;

-- As there, and: the XP of a trip's encounter, for one who has heard of that trip since.
-- builds on: private.trip_told from 20270102002050_town_2683_dawn_and_stayed.sql
create or replace function private.trip_told(campaign uuid, line bigint, at timestamptz default null) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  told record;
  trip record;
  one record;
  since timestamptz;
  -- The XP of an encounter of a trip: its expedition. Its line names its readers, and no group.
  xp_of uuid;
begin
  -- Most readers never stayed anywhere.
  if not exists (
    select 1 from public.actors a join public.character_settlements s on s.actor_id = a.id and not s.undone
    where a.campaign_id = trip_told.campaign and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
  ) then
    return false;
  end if;
  select e.target_table, e.target_id, e.audience, e.group_number, e.created_at into told from public.events e where e.campaign_id = trip_told.campaign and e.seq = trip_told.line;
  if told.audience = 'group' and told.target_table = 'party_xp_lines' then
    select private.xp_of_trip(l.from_kind, l.from_ref) into xp_of from public.party_xp_lines l where l.id = told.target_id;
  end if;
  -- Any other line with no group's number names its own few readers (a fight in a town, #2278): it is of no trip.
  if told.audience is distinct from 'group' or (xp_of is null and (told.group_number is null or told.target_table not in ('travel_groups', 'encounter_answers', 'scene_votes'))) then
    return false;
  end if;
  -- A start that was undone counts here: nobody comes back from that trip, so its lines stay with those who went.
  select x.id, x.created_at, x.who_went, x.undone into trip from public.expeditions x
  where x.campaign_id = trip_told.campaign and case when xp_of is null then x.created_at <= told.created_at else x.id = xp_of end
  order by x.created_at desc, x.id desc limit 1;
  if trip.created_at is null or trip.undone then
    return false;
  end if;
  for one in
    select a.id, stay.place_id from public.actors a
    cross join lateral (
      select s.place_id from public.character_settlements s
      where s.actor_id = a.id and not s.undone and s.created_at <= trip.created_at
      order by s.created_at desc, s.id desc limit 1
    ) stay
    where a.campaign_id = trip_told.campaign and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and not (a.id = any (trip.who_went))
  loop
    continue when xp_of is null and private.trip_group(trip.id, one.place_id) is distinct from told.group_number;
    since := private.parted_since(one.id);
    if since is null or greatest(told.created_at, trip_told.at) < since then
      return true;
    end if;
  end loop;
  return false;
end;
$$;

-- 4. Told, then hidden again ---------------------------------------------------------------------------------------------------

-- Made again as they were, but for the condition, which only the triggers that let a name follow its item meet (as in
-- 20270102001040_fix_1592_hide_everywhere.sql): an ask's new name is no step of the ask, and no news of its own.
drop trigger request_rules on public.requests;
create trigger request_rules before update on public.requests for each row
  when (not private.gone_account_cleared('public.requests', to_jsonb(old), to_jsonb(new))
    and nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.request_rules();
drop trigger log_change on public.requests;
create trigger log_change after insert or update on public.requests
  for each row when (nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.log_change();
drop trigger town_request_told on public.requests;
create trigger town_request_told after insert or update on public.requests
  for each row when (private.is_town_request(new.kind) and nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.town_request_told();

-- The town's part of private.names_follow, for the asks and the trades. The name of a line changed:
--   - The asks to sell it, or a stack merged into it since, go by the name that it shows now.
--   - Hidden, or a tell undone: the log lines of its trades that hold the hidden name are written down in
--     private.hidden_name_lines, with the hide's own line: a sale, an ask, an item left at a service. private.names_follow
--     takes them out again when the hide is undone. A name stands in such a line's `reason`, or in an ask's `prompt`.
create function private.town_names_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  -- A line of a trade holds the name plain and cut at 120 letters, so that form is looked for too.
  pattern text := nullif(concat_ws('|', private.names_pattern(old.name, old.item_data, new.name),
    private.names_pattern(left(private.plain_link_text(old.name), 120), null, left(private.plain_link_text(new.name), 120))), '');
  this_event uuid;
  after_seq bigint;
begin
  if not (old.revealed_fields <@ new.revealed_fields) and pattern is not null then
    -- As in private.names_follow: the line of this change, and, for the Undo of a tell, what was logged since that tell.
    select e.id into this_event from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.target_id = new.id
    order by e.seq desc limit 1;
    select e.seq into after_seq from public.events e where e.id = reverting and e.type in ('inventory.tell', 'inventory.reveal');
    -- With a line merged into this one (#1992), no older log line is left out: it follows the stack.
    if after_seq > 0 and exists (
      select 1 from public.events d
      where d.campaign_id = new.campaign_id and d.target_table = 'inventory_lines' and d.after is null and d.target_id <> new.id
        and d.request_id is not null
        and exists (
          select 1 from public.events j
          where j.request_id = d.request_id and j.target_table = 'inventory_lines' and j.target_id <> d.target_id
            and j.before ? 'qty' and j.after ? 'qty')
        and new.id in (select a.line_id from private.lines_absorbing(d.target_id) a)
    ) then
      after_seq := 0;
    end if;
    with named as materialized (
      select e.id, e.request_id, e.target_table, e.target_id from public.events e
      where e.campaign_id = new.campaign_id and e.seq > coalesce(after_seq, 0)
        and e.target_table in ('purses', 'requests', 'town_left_items', 'inventory_lines') and (e.reason like '{%' or e.target_table = 'requests')
        and concat_ws(E'\n', replace(replace(e.reason, '\"', '"'), '\\', '\'), e.before #>> '{prompt,name}', e.after #>> '{prompt,name}') ~* pattern
    ), moves as materialized (
      -- The changes of the item's own line, or of one merged into it since.
      select l.request_id, coalesce(l.after ->> 'left_item_id', l.before ->> 'left_item_id') as left_item
      from public.events l
      where l.campaign_id = new.campaign_id and l.target_table = 'inventory_lines'
        and (l.request_id in (select n.request_id from named n) or coalesce(l.after ->> 'left_item_id', l.before ->> 'left_item_id') is not null)
        and new.id in (select a.line_id from private.lines_absorbing(l.target_id) a)
    )
    insert into private.hidden_name_lines (event_id, hide_event, campaign_id)
    select n.id, this_event, new.campaign_id from named n
    where n.request_id in (select m.request_id from moves m)
      or (n.target_table = 'town_left_items' and n.target_id::text in (select m.left_item from moves m))
      or (n.target_table = 'requests' and exists (
        select 1 from public.requests r
        where r.id = n.target_id and r.kind = 'shopSell' and new.id in (select a.line_id from private.lines_absorbing((r.prompt ->> 'line')::uuid) a)))
    on conflict do nothing;
  end if;

  perform set_config('grimoire.names_follow', 'on', true);
  update public.requests r set prompt = r.prompt || jsonb_build_object('name', left(private.plain_link_text(new.name), 120))
  where r.campaign_id = new.campaign_id and r.kind = 'shopSell' and r.prompt ->> 'name' is distinct from left(private.plain_link_text(new.name), 120)
    and case when r.kind = 'shopSell' then new.id in (select a.line_id from private.lines_absorbing((r.prompt ->> 'line')::uuid) a) end;
  perform set_config('grimoire.names_follow', '', true);
  return null;
end;
$$;
revoke execute on function private.town_names_follow() from public, anon, authenticated;
-- Its name sorts after log_change and names_follow.
create trigger town_names_follow after update on public.inventory_lines
  for each row when (old.name is distinct from new.name) execute function private.town_names_follow();

-- Whether a line of the log is the GM's while a hide keeps it so. (private.gm_only_event asks this of three other tables.)
create function private.name_line_hidden(campaign uuid, event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.hidden_name_lines h where h.event_id = name_line_hidden.event_id) and not private.is_gm(name_line_hidden.campaign);
$$;
revoke execute on function private.name_line_hidden(uuid, uuid) from public, anon;
grant execute on function private.name_line_hidden(uuid, uuid) to authenticated, service_role;
-- `restrictive`: beside "events: read what you may see", never in place of it (as for a sprung trap's line, #1796).
create policy "events: a town's trade follows the name of its item" on public.events
  as restrictive for select to authenticated
  using (case when target_table = 'requests' or (target_table in ('purses', 'town_left_items', 'inventory_lines') and reason like '{%')
    then not private.name_line_hidden(campaign_id, id) else true end);

-- 5. A character in play ---------------------------------------------------------------------------------------------------------

-- As there, but the place where a character stands is named for its player only while the character is in play.
-- builds on: private.town_names_to from 20270102002090_town_2245_names_after_a_trip.sql
create or replace function private.town_names_to(the_town public.places, reader uuid)
returns table (entry_key text, name text, map_number text, in_key boolean, listed boolean, shop boolean, service boolean, common boolean)
language sql stable security definer set search_path = '' as $$
  select n.* from private.town_names(private.town_with_open(the_town, array(
    select distinct private.town_key_now(the_town, s.spot)
    from public.character_settlements s
    join public.actors a on a.id = s.actor_id and a.owner_type = 'user' and a.owner_user_id = town_names_to.reader
    where s.place_id = (the_town).id and s.spot is not null and not s.undone and (s.named_by_move or (
      s.left_by is null and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      -- As in private.characters_in_towns: no expedition took the character along since.
      and not exists (
        select 1 from public.expeditions x
        where x.campaign_id = a.campaign_id and not x.undone and a.id = any (x.who_went) and (x.ended_at is null or x.created_at > s.created_at)
      )
    ))
  ))) n;
$$;

-- 6. Small ones --------------------------------------------------------------------------------------------------------------------

-- As there, but a roll of a town that Start downtime leaves shut puts no mark on that start.
-- builds on: private.town_check_stays_gm from 20270102002010_town_2277_encounter_checks.sql
create or replace function private.town_check_stays_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.revealed := new.revealed_by_hand;
  -- Start downtime asks every result to open. One of a town that stays shut is no change, and that start is everybody's news.
  if not new.revealed and (tg_op = 'INSERT' or (not old.revealed and to_jsonb(new) - array['revealed', 'version', 'updated_at'] is distinct from to_jsonb(old) - array['revealed', 'version', 'updated_at'])) then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  return new;
end;
$$;

-- As there, but a payment for several nights is given back whole only when all of them go back now: when one went back
-- before, with its own price, each of the others gives its own too.
-- builds on: private.take_back_town_nights from 20270102001990_town_middle_repairs.sql
create or replace function private.take_back_town_nights(campaign uuid, back_to bigint, strict boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  changed constant text := 'That''s changed since. Undo the later change first.';
  night public.town_nights;
  room public.town_rooms;
  purse public.purses;
  paid public.events;
  line uuid;
  others boolean;
  -- Whether every night of its payment goes back now, none before, and the payments that are back already.
  whole boolean;
  given_back uuid[] := '{}';
begin
  if not exists (select 1 from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone) then
    return;
  end if;
  perform private.lock_purses(array(
    select p.id from public.purses p
    where p.actor_id in (select n.actor_id from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone)
  ));
  perform set_config('grimoire.event_type', 'event.undo', true), set_config('grimoire.event_reason', '', true);
  for night in
    select * from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone order by n.at_seconds desc, n.created_at desc, n.id for update
  loop
    if strict and night.what = 'paidLate' then
      raise exception '%', changed;
    end if;
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    -- The coins: of the dawn itself, or of the later payment.
    paid := null;
    if night.what = 'paid' then
      select * into paid from public.events e where e.request_id = night.id and e.target_table = 'purses' and e.reverts_event_id is null;
    elsif night.what = 'paidLate' then
      select p.* into paid from public.events e join public.events p on p.request_id = e.request_id and p.target_table = 'purses' and p.reverts_event_id is null
      where e.target_table = 'town_nights' and e.target_id = night.id and e.type = 'lodging.payNight' and e.campaign_id = campaign
      order by e.seq desc limit 1;
    end if;
    whole := night.what <> 'paidLate' or not exists (
      select 1 from public.events e join public.town_nights n on n.id = e.target_id
      where e.request_id = paid.request_id and e.target_table = 'town_nights' and e.type = 'lodging.payNight' and (n.at_seconds <= back_to or n.undone)
    );
    if paid.id is not null and paid.id <> all (given_back) then
      select * into purse from public.purses p where p.id = paid.target_id for update;
      perform set_config('grimoire.reverting', paid.id::text, true);
      if whole and purse.coins = paid.after -> 'coins' then
        update public.purses p set coins = paid.before -> 'coins' where p.id = purse.id;
        given_back := given_back || paid.id;
      elsif strict then
        raise exception '%', changed;
      elsif not exists (select 1 from public.actors a where a.id = night.actor_id and a.status = 'dead') then
        update public.purses p set coins = p.coins || (
          select jsonb_object_agg(c.key, c.value::bigint + coalesce((p.coins ->> c.key)::bigint, 0)) from jsonb_each_text(night.price) c where c.value::bigint > 0
        ) where p.id = purse.id;
      end if;
    end if;
    -- The room.
    if night.what <> 'ended' then
      select * into room from public.town_rooms r where r.id = night.room_id for update;
      others := night.what in ('over', 'lost') and exists (select 1 from public.town_rooms r where r.actor_id = night.actor_id and r.id <> room.id and r.ended_by is null and not r.undone);
      if strict and others then
        raise exception '%', changed;
      end if;
      select e.id into line from public.events e where e.request_id = night.id and e.target_table = 'town_rooms' and e.reverts_event_id is null;
      perform set_config('grimoire.reverting', coalesce(line, night.id)::text, true);
      update public.town_rooms r
      set nights_slept = greatest(r.nights_slept - case when night.what = 'lost' then 0 else 1 end, 0),
        ended_by = case when night.what in ('over', 'lost') and not others then null else r.ended_by end,
        ended_seconds = case when night.what in ('over', 'lost') and not others then null else r.ended_seconds end
      where r.id = room.id;
    end if;
    select e.id into line from public.events e where e.request_id = night.id and e.target_table = 'town_nights' and e.reverts_event_id is null;
    perform set_config('grimoire.reverting', coalesce(line::text, ''), true);
    update public.town_nights n set undone = true where n.id = night.id;
  end loop;
end;
$$;

-- As there, and: the id of the service is there only while its place is named to the reader, as the place's own.
-- builds on: public.left_items_for_players from 20270102001990_town_middle_repairs.sql
create or replace function public.left_items_for_players(campaign uuid, who uuid, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  now_at bigint;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  now_at := (select c.seconds from public.campaign_clocks c where c.campaign_id = left_items_for_players.campaign);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'key', k.named, 'ref', case when k.named is not null then t.service_ref end, 'service', t.service,
      'item', private.plain_link_text(l.name), 'ready_at', r.ready_at, 'ready', r.ready, 'here', private.at_left_item(t),
      'answer', case when r.ready then (select w.answer from public.town_left_answers w where w.id = t.id) end) order by t.created_at, t.id)
    from public.town_left_items t
    join public.inventory_lines l on l.left_item_id = t.id
    cross join lateral (select private.left_ready_at(t) as ready_at, coalesce(private.left_ready_at(t) <= coalesce(now_at, 0), false) as ready) r
    left join lateral (
      select n.entry_key as named from private.town_names_to(tw, reader) n where n.entry_key = private.town_key_now(tw, t.place_key) and n.listed limit 1
    ) k on true
    where t.actor_id = who and t.town_id = tw.id and t.ended_by is null and not t.undone
  ), '[]'::jsonb);
end;
$$;

-- As there, but for a place with no time to name it by.
-- builds on: private.visited_places from 20270102002050_town_2683_dawn_and_stayed.sql
create or replace function private.visited_places(campaign uuid, as_player uuid, known jsonb)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  reader uuid := private.town_reader(visited_places.campaign, visited_places.as_player);
begin
  return query
  -- The groups that the reader reads: all of it, or, for one who stays, what the group knew before it left (twn-84).
  with reads as materialized (
    select g.number, case when now_in.it then 'infinity'::timestamptz else private.trail_until(visited_places.campaign, g.number, reader) end as until
    from public.party_groups g
    cross join lateral (select private.group_read_as(visited_places.campaign, g.number, as_player) as it) now_in
    where g.campaign_id = visited_places.campaign
  ), visited as materialized (
    select v.group_number, (row_number() over (partition by v.group_number order by v.came, p.id))::integer as at, p.id as place_id,
      -- With no time to name it by, no name: today's could be news.
      coalesce(v.town_name, (select private.plain_link_text(private.place_called(p, g.until)) from reads g where g.number = v.group_number and g.until is not null)) as place_name, p.pack_id, p.pack_entry_id, k.format_version
    from (
      select c.group_number, c.place_id, min(c.came) as came, max(c.place_name) as town_name
      from (
        select gp.group_number, gp.place_id, gp.created_at as came, null::text as place_name
        from reads g
        cross join lateral private.group_visits(visited_places.campaign, g.number) gp
        where g.until is not null and gp.created_at < g.until
        union all
        -- The places in towns that the reader's own characters are or were at, where something is open (#2247).
        select k.group_number, k.place_id, k.came, k.place_name
        from jsonb_to_recordset(coalesce(visited_places.known, '[]'::jsonb)) k(group_number integer, place_id uuid, place_name text, came timestamptz)
      ) c
      group by c.group_number, c.place_id
    ) v
    join public.places p on p.id = v.place_id and not p.undone
    -- The pack, while it is attached.
    left join public.packs k on k.id = p.pack_id
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = visited_places.campaign and cp.pack_id = p.pack_id)
  ),
  -- Each place of a pack with the places it sits in: the part of each entry players may read.
  chains as materialized (
    select v.group_number, v.at, v.place_id, v.pack_id, c.depth, (c.entry).pack_entry_id as entry_id,
      nullif(private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then private.stock_trim((c.entry).data ->> 'type') end, v.format_version), '') as kind
    from visited v
    cross join lateral private.place_chain(v.pack_id, v.pack_entry_id) c
    where v.format_version is not null
  ),
  -- The places above whose names the group may know: those above a place shown to it, or shown to it themselves. Named
  -- once each, however many places sit in them.
  shown as materialized (
    select v.group_number, v.at from visited v
    join reads g on g.number = v.group_number and g.until is not null
    where v.format_version is not null and private.place_shown(visited_places.campaign, v.group_number, v.place_id)
      and (g.until = 'infinity' or private.place_shown_before(visited_places.campaign, v.group_number, v.place_id, g.until))
  ),
  known as materialized (
    select d.group_number, d.pack_id, d.entry_id, private.known_entry_name(visited_places.campaign, d.group_number, d.pack_id, d.entry_id) as name
    from (
      select distinct c.group_number, c.pack_id, c.entry_id from chains c
      join shown s on s.group_number = c.group_number and s.at = c.at
      where exists (select 1 from chains a where a.group_number = c.group_number and a.pack_id = c.pack_id and a.entry_id = c.entry_id and a.depth > 0)
    ) d
    join reads g on g.number = d.group_number
    -- For one who stays, a name that came or changed since is left out: what it was is not kept.
    where g.until = 'infinity' or not private.entry_named_since(visited_places.campaign, d.pack_id, d.entry_id, g.until)
  ),
  above as (
    select c.group_number, c.at as holds, c.depth, c.kind, c.pack_id, c.entry_id, k.name
    from chains c
    join known k on k.group_number = c.group_number and k.pack_id = c.pack_id and k.entry_id = c.entry_id and k.name <> ''
    where c.depth > 0
  ),
  -- Each place above, with the number it has as a place visited, if it is one.
  held as (
    select a.group_number, a.pack_id, a.entry_id, min(array[a.holds, -a.depth]) as met,
      (select min(o.at) from chains o where o.group_number = a.group_number and o.pack_id = a.pack_id and o.entry_id = a.entry_id and o.depth = 0) as own_at
    from above a
    group by a.group_number, a.pack_id, a.entry_id
  ),
  numbered as (
    select h.group_number, h.pack_id, h.entry_id, coalesce(h.own_at,
      (select count(*) from visited v where v.group_number = h.group_number)::integer
        + (row_number() over (partition by h.group_number, h.own_at is null order by h.met))::integer) as at
    from held h
  )
  select v.group_number, v.at, v.place_id, v.place_name,
    null::text, -- place_number: the GM's (sfm-3, #2045).
    (select c.kind from chains c where c.group_number = v.group_number and c.at = v.at and c.depth = 0),
    coalesce((
      select jsonb_agg(jsonb_build_object('at', n.at, 'name', a.name, 'kind', a.kind) order by a.depth desc)
      from above a
      join numbered n on n.group_number = a.group_number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
      where a.group_number = v.group_number and a.holds = v.at
    ), '[]'::jsonb)
  from visited v
  order by v.group_number, v.at;
end;
$$;

comment on function private.close_own_trade(text) is 'Ends the mark of an own trade, and puts back what stood before it. Where the mark goes off, EVERY deferred check of the transaction runs at that moment, not only the signals: also those of changes made before the trade, and those then read the mark as on. So call it last, when the rows of the whole request are as they should be; what is written after it waits for the end of the transaction again.';

-- The mark stays on for the rest of one command's transaction, by design: public.show_check_words and
-- public.take_back_check_words write their lines after the row. An Undo ends it (private.undo_body calls
-- private.close_own_trade). No command of the app does a second, public thing after one of these.
comment on function private.town_fight_quiet() is 'Marks what a fight in a town changes as an own trade, until the end of the command: its lines come after the row. A new command that writes public rows after it calls private.close_own_trade first.';
comment on function private.encounters_switch_quiet() is 'Marks the switch of a place''s encounters as an own trade, until the end of the command. A new command that writes public rows after it calls private.close_own_trade first.';

-- A long step of the clock in a town writes each dawn's nights, one line in the log for each. With six rooms and six paid ways
-- of living, 365 days take most of the 8 seconds that a request may take, and the Undo of such a step takes more than that. So
-- these may take longer: the two that write the clock, the six that move it through them, and the two that undo. The API reads
-- the time of the function that it calls, before it calls it (a hoisted setting), so each needs its own line.
-- A later file that makes one of them again repeats this line: `create or replace` takes it off.
alter function public.advance_clock(uuid, bigint, integer, jsonb, jsonb) set statement_timeout = '30s';
alter function public.set_clock(uuid, bigint, integer) set statement_timeout = '30s';
alter function public.answer_request(uuid, jsonb, text, bigint, integer) set statement_timeout = '30s';
alter function public.move_between_places(uuid, uuid, integer, bigint, text, text, integer, jsonb, text, text, text) set statement_timeout = '30s';
alter function public.take_turn(uuid, bigint, jsonb, integer, jsonb, jsonb) set statement_timeout = '30s';
alter function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) set statement_timeout = '30s';
alter function public.end_expedition_at(uuid, uuid, text, bigint, integer) set statement_timeout = '30s';
alter function public.fast_travel(uuid, text, uuid, bigint, uuid[]) set statement_timeout = '30s';
alter function public.undo_request(uuid) set statement_timeout = '30s';
alter function public.undo_request_said(uuid) set statement_timeout = '30s';
