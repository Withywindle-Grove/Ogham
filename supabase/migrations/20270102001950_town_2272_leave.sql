-- Leaving a town with a room (#2272; docs/specs/town.md, TWN11, "Leaving"; L8, L9; twn-48, twn-70, twn-76). Data and logic
-- only: the pop-ups (M94, M95, M144) come in a thread of their own.
--   1. public.town_leavings: one row for each room that a character who goes leaves behind: the question to the one who pays.
--      The answer is a row of its own beside it (`answers`). Every row stays.
--      WHO MAY READ IT: the GM all of it, a player the rows of their own characters (L9).
--   2. private.leave_towns: at Start expedition, for each one who goes: their rest ends, their share of another's room ends,
--      and each room of theirs that is not paid in advance gets its question. Start waits for nobody and takes no coin.
--   3. public.town_rooms_left: the open questions, for their player and for the GM.
--   4. public.answer_town_leaving: a room by the day is kept for some nights from the start on, paid at once, or given up;
--      one paid afterwards is paid. The first answer counts. Its Undo opens the question again.
--   5. private.dawn_lodging: a room whose question is open costs nothing and is not lost (twn-76); one that was kept costs
--      nothing until its last night, and is over then, wherever the character is.
--   6. private.start_undone, a trigger: the Undo of Start takes the questions and their answers back, with the coins, the
--      rooms, the shares and the rests. What can't go back stays as it is: that Undo is refused no more than before.
--   7. private.request_move_on_ask: one who stayed in a town asks nothing for the party that left (owed by #2254).
-- Adds one table with its rules, one trigger on public.expeditions, and functions. Replaces three functions (each names what
-- it builds on); drops, renames and deletes nothing; changes no row.

-- 1. The questions and their answers ----------------------------------------------------------------------------------------

create table public.town_leavings (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The start that made it. The row is written first, while the characters are still in their town.
  expedition_id uuid not null references public.expeditions (id) on delete cascade deferrable initially deferred,
  actor_id uuid not null references public.actors (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  -- The room that the question is about; empty: they left a share or a rest alone, and nothing is asked.
  room_id uuid references public.town_rooms (id) on delete cascade,
  -- The clock at the start: the nights count from there.
  left_seconds bigint not null,
  -- An answer: the question that it answers, and the nights that the room is kept for; 0: it is given up, or was paid.
  answers uuid references public.town_leavings (id) on delete cascade,
  nights integer check (nights >= 0),
  -- The dawn after the last of those nights.
  until_seconds bigint,
  -- What the answer took; empty: nothing.
  paid jsonb,
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_leavings_answer check ((answers is null) = (nights is null) and (answers is null or room_id is not null)),
  constraint town_leavings_until check ((until_seconds is not null) = (coalesce(nights, 0) > 0)),
  constraint town_leavings_paid check (paid is null or answers is not null)
);
-- A room is asked about once, and a question has one answer.
create unique index town_leavings_one_question on public.town_leavings (room_id) where answers is null and not undone;
create unique index town_leavings_one_answer on public.town_leavings (answers) where not undone;
create index town_leavings_campaign on public.town_leavings (campaign_id);
create index town_leavings_expedition on public.town_leavings (expedition_id);
create index town_leavings_actor on public.town_leavings (actor_id);
create index town_leavings_town on public.town_leavings (town_id);
create index town_leavings_room on public.town_leavings (room_id);
create index town_leavings_answers on public.town_leavings (answers);
create index town_leavings_author on public.town_leavings (created_by);

alter table public.town_leavings enable row level security;
revoke all on public.town_leavings from anon, authenticated;
grant select, update on public.town_leavings to authenticated;
grant select, insert, update, delete on public.town_leavings to service_role;
create policy "town leavings: the GM, and each player their own" on public.town_leavings
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through this one (private.town_rooms_by_functions).
create policy "town leavings: an undo" on public.town_leavings
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

create function private.town_leaving_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id)
      or not exists (select 1 from public.places p where p.id = new.town_id and p.campaign_id = new.campaign_id)
      or (new.room_id is not null and not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.actor_id = new.actor_id and r.town_id = new.town_id))
      or (new.answers is not null and not exists (
        select 1 from public.town_leavings q where q.id = new.answers and q.room_id = new.room_id and q.answers is null and not q.undone
      )) then
      raise exception 'That room isn''t in this campaign.';
    end if;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['undone', 'updated_at', 'created_by']) is distinct from (to_jsonb(old) - array['undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (new.undone <> old.undone and not reverting) then
    raise exception 'That can''t be changed.';
  end if;
  -- A person's Undo of an answer; that Undo is final, as of any payment. With its start undone, the row goes in any case.
  if new.undone <> old.undone and not exists (select 1 from public.expeditions x where x.id = new.expedition_id and x.undone) then
    if new.answers is null or not new.undone
      -- The nights that were kept are over, or the room was changed for another.
      or (new.nights > 0 and not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.ended_by is null and not r.undone)) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.town_leaving_rules() from public, anon, authenticated;

-- A line of a question or an answer is for the GM and the character's own player (L9).
create function private.log_audience_town_leavings(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_town_leavings(jsonb, jsonb) from public, anon, authenticated;

create trigger own_leaving_undone before update on public.town_leavings
  for each row execute function private.own_room_undone();
create trigger town_leaving_rules before insert or update on public.town_leavings
  for each row execute function private.town_leaving_rules();
create trigger town_leavings_by_functions before insert or update on public.town_leavings
  for each row execute function private.town_rooms_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_leavings
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_leavings
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.town_leavings
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger own_leaving_told after insert or update on public.town_leavings
  deferrable initially deferred for each row execute function private.own_room_told();

insert into public.undoable_tables (name) values ('town_leavings');
insert into public.undoable_makings (name) values ('lodging.answerLeaving');
insert into public.logged_commands (name, level, gm_only) values ('lodging.answerLeaving', 'simple', false), ('town.leave', 'simple', true);
insert into private.payment_commands (name, own_trade) values ('lodging.answerLeaving', true);

-- 2. Start expedition ----------------------------------------------------------------------------------------------------------

-- The nights that a character slept in a room paid afterwards and did not pay: each that a dawn counted, but those that were
-- free because of a way of living (#2275).
create function private.nights_owed(the_room uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.town_nights n
  where n.room_id = the_room and n.what = 'counted' and not n.undone
    and not exists (select 1 from public.lifestyle_days d where d.room_id = the_room and d.at_seconds = n.at_seconds and not d.undone);
$$;
revoke execute on function private.nights_owed(uuid) from public, anon, authenticated;

-- The characters `going` (null: everybody) leave the towns that they are in, with the expedition `trip`, whose row comes
-- after this. Nothing here refuses the start but a second start of the same moment.
--   A room is asked about when it is by the day, or paid afterwards. One of these that the character changed for another here
--   is asked about too, while nights of it are not paid. The nights paid in advance are kept, and nothing is asked.
create function private.leave_towns(campaign uuid, going uuid[], trip uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting', 'grimoire.own_trade'];
  kept text[];
  now_seconds bigint;
  one record;
  asked record;
  rests boolean;
  shares boolean;
  first uuid;
  made uuid;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- As private.stay_in_towns, for a start with no list.
  perform 1 from public.actors a where a.campaign_id = campaign and a.kind = 'pc' order by a.id for no key update;
  if exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'An expedition is already under way. End it first.';
  end if;
  now_seconds := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = leave_towns.campaign), 0);
  select array_agg(coalesce(current_setting(s.name, true), '') order by s.at) into kept from unnest(settings) with ordinality s(name, at);
  for one in
    select a.id, w.town from public.actors a cross join lateral private.town_where(campaign, a.id) w
    where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and w.town is not null
      and (going is null or a.id = any (going))
      and (exists (select 1 from public.town_rooms r where r.actor_id = a.id and not r.undone)
        or exists (select 1 from public.town_room_shares s where s.actor_id = a.id and s.ended_by is null and not s.undone)
        or exists (select 1 from public.town_rests r where r.actor_id = a.id and r.ended_by is null and not r.undone))
    order by a.id
  loop
    rests := exists (select 1 from public.town_rests r where r.actor_id = one.id and r.ended_by is null and not r.undone);
    shares := exists (
      select 1 from public.town_room_shares s join public.town_rooms r on r.id = s.room_id
      where s.actor_id = one.id and s.ended_by is null and not s.undone and r.ended_by is null and not r.undone
    );
    first := null;
    for asked in
      select r.id, r.name from public.town_rooms r
      where r.actor_id = one.id and r.town_id = one.town and not r.undone and r.pay <> 'inAdvance'
        and (r.ended_by is null or (r.pay = 'afterwards' and private.nights_owed(r.id) > 0))
        and not exists (select 1 from public.town_leavings q where q.room_id = r.id and q.answers is null and not q.undone)
      order by r.ended_by is not null, r.created_at, r.id
      for update of r
    loop
      made := gen_random_uuid();
      -- Lines of their own, for this character's player and the GM: the start's own line is everybody's.
      perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'town.leave', true), set_config('grimoire.reverting', '', true),
        set_config('grimoire.event_reason', jsonb_build_object('left', jsonb_build_object('who', one.id, 'room', left(asked.name, 120), 'rests', rests and first is null))::text, true);
      insert into public.town_leavings (id, campaign_id, expedition_id, actor_id, town_id, room_id, left_seconds)
      values (made, campaign, trip, one.id, one.town, asked.id, now_seconds);
      if first is null then
        first := made;
        perform private.end_town_rests(campaign, array[one.id]);
      end if;
    end loop;
    continue when first is null and not rests and not shares;
    if first is null then
      first := gen_random_uuid();
      perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'town.leave', true), set_config('grimoire.reverting', '', true),
        set_config('grimoire.event_reason', jsonb_build_object('left', jsonb_build_object('who', one.id, 'rests', rests))::text, true);
      insert into public.town_leavings (id, campaign_id, expedition_id, actor_id, town_id, left_seconds)
      values (first, campaign, trip, one.id, one.town, now_seconds);
      perform private.end_town_rests(campaign, array[one.id]);
    end if;
    if shares then
      perform private.lock_shares(campaign);
      perform private.end_share_of(one.id, first);
    end if;
  end loop;
  -- The start is everybody's news: what a share or a room set for itself ends here.
  perform set_config(s.name, kept[s.at], true) from unnest(settings) with ordinality s(name, at);
end;
$$;
revoke execute on function private.leave_towns(uuid, uuid[], uuid) from public, anon;
grant execute on function private.leave_towns(uuid, uuid[], uuid) to authenticated, service_role;

-- Added: each one who goes leaves the town, before the expedition is there.
-- builds on: private.begin_expedition from 20270102001870_town_2254_start_with_who_goes.sql
create or replace function private.begin_expedition(campaign uuid, mode_id text, place_name text, place uuid, who uuid[]) returns public.expeditions
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid;
  expedition public.expeditions;
  there uuid := place;
  there_name text;
  trip uuid := gen_random_uuid();
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  made := private.made_by_request('expeditions');
  if made is not null then
    select * into expedition from public.expeditions x where x.id = made and x.campaign_id = campaign;
    if expedition.id is null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return expedition;
  end if;
  if cardinality(who) = 0 then
    raise exception 'Pick who goes first.';
  end if;
  if exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'An expedition is already under way. End it first.';
  end if;
  if place is not null then
    select p.name into there_name from public.places p where p.id = private.place_in_campaign(campaign, place);
  elsif place_name is not null and length(trim(place_name)) > 200 then
    raise exception 'A place''s name is at most 200 characters.';
  elsif place_name is not null and length(trim(place_name)) > 0 then
    there_name := trim(place_name);
  end if;
  if who is not null then
    perform private.stay_in_towns(campaign, who);
  end if;
  perform private.leave_towns(campaign, who, trip);
  insert into public.expeditions (id, campaign_id, mode, who_went) values (trip, campaign, trim(mode_id), coalesce(who, '{}')) returning * into expedition;
  if there_name is not null then
    insert into public.expedition_places (campaign_id, expedition_id, name, mode)
    values (campaign, expedition.id, there_name, expedition.mode);
    if there is null then
      there := private.place_named(campaign, there_name);
    end if;
    insert into public.group_places (campaign_id, expedition_id, group_number, place_id)
    select campaign, expedition.id, g.n, there
    from (
      select distinct m.group_number as n from public.party_group_members m
      where m.campaign_id = campaign
      union select 1
    ) g
    where exists (select 1 from public.party_groups pg where pg.campaign_id = campaign and pg.number = g.n)
      -- A group whose characters all stay is not on the way.
      and (who is null or g.n in (select private.travelling_groups(campaign)));
  end if;
  update public.campaigns c set mode = 'adventure' where c.id = campaign and c.mode <> 'adventure';
  return expedition;
end;
$$;

-- 3. The read --------------------------------------------------------------------------------------------------------------------

-- What a question asks now, or no `price` when there is nothing to answer.
--   A room by the day: `price`, a night's; `nights`, those since the start, which any number to keep must pass. Not asked any
--   more once the room is over.
--   A room paid afterwards: `price`, the whole sum for the `nights` slept, here or elsewhere in that town since.
--   A room that is free because of a way of living (#2275) costs nothing.
create function private.leaving_terms(question public.town_leavings, out price jsonb, out nights integer, out room public.town_rooms)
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
    nights := greatest(private.next_dawn_or_dusk((question).campaign_id, now_seconds, 'dawn') / day - private.next_dawn_or_dusk((question).campaign_id, (question).left_seconds, 'dawn') / day, 0);
    if private.lifestyle_covers(private.lifestyles_now((question).campaign_id) -> room.actor_id::text ->> 'quality', room.quality) then
      each := 0;
    end if;
  end if;
  select jsonb_object_agg(c.key, c.value::bigint * each) into price from jsonb_each_text(room.price) c;
end;
$$;
revoke execute on function private.leaving_terms(public.town_leavings) from public, anon, authenticated;

-- Each open question about the rooms of the reader's characters; for the GM all, or as one player reads it (`as_player`):
-- [{ id, actor_id, room_id, name, pay, price, nights }], as private.leaving_terms has the last two.
create function public.town_rooms_left(campaign uuid, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  reader uuid := case when as_player is null then (select auth.uid()) when gm then as_player end;
begin
  if not private.is_member(campaign) then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'actor_id', q.actor_id, 'room_id', q.room_id, 'name', (t.room).name, 'pay', (t.room).pay, 'price', t.price, 'nights', t.nights)
      order by a.created_at, a.id, q.created_at, (t.room).created_at, q.id)
    from public.town_leavings q
    join public.actors a on a.id = q.actor_id
    cross join lateral private.leaving_terms(q) t
    where q.campaign_id = campaign and q.answers is null and q.room_id is not null and not q.undone and t.price is not null
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and ((gm and as_player is null) or (a.owner_type = 'user' and a.owner_user_id = reader))
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.town_rooms_left(uuid, uuid) from public, anon;
grant execute on function public.town_rooms_left(uuid, uuid) to authenticated, service_role;

-- 4. The answer ------------------------------------------------------------------------------------------------------------------

-- The question `question` is answered, for the character's player or the GM. `keep`: the room by the day stays taken for so
-- many nights from the start on, all paid now; 0: it is given up, or the room paid afterwards is paid. `seen_price`: as
-- public.town_rooms_left gave it. Answers the answer's row; the same request twice answers once. A question of another, one
-- that is over and one that does not exist: as for any row that is not there.
-- no-canary: its only answer is the id of the character's own row.
create function public.answer_town_leaving(campaign uuid, question uuid, keep integer, seen_price jsonb) returns uuid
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
    raise exception 'You can keep a room for 1 to 99 nights at a time.';
  elsif keep > 0 and keep <= terms.nights then
    raise exception 'Nights since you left: %. Keep the room for more than that, or give it up.', terms.nights;
  end if;
  perform private.pay_service(asked.actor_id, 'lodging.answerLeaving', terms.price, case when keep = 0 and (terms.room).pay = 'byDay' then terms.price else seen_price end,
    case when (terms.room).pay = 'afterwards' then 1 else keep end,
    jsonb_build_object('name', left((terms.room).name, 120), 'pay', (terms.room).pay, 'nights', case when (terms.room).pay = 'afterwards' then terms.nights else keep end));
  day := (select h.day from private.dawn_and_dusk(campaign) h);
  insert into public.town_leavings (campaign_id, expedition_id, actor_id, town_id, room_id, left_seconds, answers, nights, until_seconds, paid)
  values (campaign, asked.expedition_id, asked.actor_id, asked.town_id, asked.room_id, asked.left_seconds, asked.id, keep,
    case when keep > 0 then private.next_dawn_or_dusk(campaign, asked.left_seconds, 'dawn') + (keep - 1) * day end,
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
revoke execute on function public.answer_town_leaving(uuid, uuid, integer, jsonb) from public, anon;
grant execute on function public.answer_town_leaving(uuid, uuid, integer, jsonb) to authenticated, service_role;

-- 5. The dawn --------------------------------------------------------------------------------------------------------------------

-- Whether a room was left with a question before `at`, a dawn or a dusk: 'open', 'kept' (its nights are paid), or 'over' (the
-- last of them was the night before this dawn). Null: no question. By the day and not by the second, as the GM may change the
-- hour of dawn meanwhile.
create function private.room_left(the_room uuid, at bigint, day bigint) returns text
language sql stable security definer set search_path = '' as $$
  select case when a.until_seconds is null then 'open' when at / day >= a.until_seconds / day then 'over' else 'kept' end
  from public.town_leavings q left join public.town_leavings a on a.answers = q.id and not a.undone
  where q.room_id = the_room and q.answers is null and not q.undone and q.left_seconds < at;
$$;
revoke execute on function private.room_left(uuid, bigint, bigint) from public, anon, authenticated;

-- As there, with the room that was left: no price and no loss while its question is open or its nights are kept, and over with
-- the last of them, also when the character is not there. A night in the town meanwhile is counted, with no price.
-- builds on: private.dawn_lodging from 20270102001860_town_2275_lifestyle.sql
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
        and private.room_left(r.id, at, (here ->> 'day')::bigint) is null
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
      when left_it is not null then 'counted'
      when room.pay = 'byDay' and not private.lifestyle_covers(lives -> room.actor_id::text ->> 'quality', room.quality) then 'paid'
      when room.pay = 'inAdvance' and room.nights_slept + 1 >= room.nights_ahead then 'over'
      else 'counted' end);
  end loop;
  return true;
end;
$$;
revoke execute on function private.dawn_lodging(uuid, text, bigint, jsonb, boolean) from public, anon, authenticated;

-- 6. The Undo of Start ---------------------------------------------------------------------------------------------------------

-- The start `new` was undone: its questions go, with their answers. The coins come back as they were, or their sum when the
-- purse changed since, but to no dead character (as private.take_back_town_nights). A room, a rest and a share are open again
-- where they can be: a character who has another by now keeps that one. Under ids of their own: the start's Undo is one line.
create function private.start_undone() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting', 'grimoire.own_trade'];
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
          null;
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
        null;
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
revoke execute on function private.start_undone() from public, anon, authenticated;
create trigger start_undone after update of undone on public.expeditions
  for each row when (new.undone and not old.undone) execute function private.start_undone();

-- 7. The old way to ask to move on -----------------------------------------------------------------------------------------------

-- Added: the character of a caller who stayed in a town is not with the party that left (#2254).
-- builds on: private.request_move_on_ask from 20261211180000_dm_c_955_dungeon_maps.sql
create or replace function private.request_move_on_ask() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  caller text;
  kept jsonb;
begin
  select c.settings ->> 'caller' into caller from public.campaigns c where c.id = new.campaign_id;
  if new.direction <> 'playerAsks' or new.actor_id is null or caller is null or caller <> new.actor_id::text
    or private.is_gm(new.campaign_id) or private.stays_behind(new.actor_id) then
    raise exception 'Only the caller asks the GM to move on.' using errcode = '42501';
  end if;
  new.group_number := coalesce(
    (select m.group_number from public.party_group_members m where m.campaign_id = new.campaign_id and m.actor_id = new.actor_id limit 1),
    1);
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into kept
  from jsonb_each(case when jsonb_typeof(new.prompt) = 'object' then new.prompt else '{}'::jsonb end) e
  where e.key in ('to', 'place', 'way', 'word', 'time', 'by')
    and jsonb_typeof(e.value) = 'string' and length(e.value #>> '{}') <= 200;
  -- (DM-C, sb-2) The caller's path, checked, with its feet worked out here.
  new.prompt := kept || private.move_on_path(new.campaign_id, new.prompt);
  update public.requests r set status = 'withdrawn'
  where r.campaign_id = new.campaign_id and r.kind = 'moveOn' and r.status = 'waiting' and not r.undone
    and coalesce(r.group_number, 1) = new.group_number;
  return new;
end;
$$;
revoke execute on function private.request_move_on_ask() from public, anon, authenticated;
