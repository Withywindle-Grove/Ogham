-- Dawn and dusk take the price of a room in a town (#2271; docs/specs/town.md, TWN11, TWN1; L9; twn-53). Data and logic
-- only: the notice and the two hours on the settings page come in threads of their own.
--   1. The hours: private.dawn_and_dusk says when dawn and dusk are: the GM's own two hours; else the start of the pack's
--      part of the day with the id "dawn" or "dusk"; else a quarter and three quarters of the day. public.set_dawn_and_dusk
--      sets or takes away the GM's own; they count from the next dawn or dusk.
--   2. public.town_nights: one row for each dawn or dusk that did something to a room; every row stays.
--      WHO MAY READ IT: the GM all of it, a player the rows of their own characters (L9). One who shares a room that ends
--      has a row of their own, with no price and no reason.
--   3. A trigger on the clock, private.town_dawn: at each dawn and dusk that the clock passes, in order, it calls
--      private.dawn_lodging, private.dawn_rest and private.dawn_lifestyle. The last two are empty here: #2273 and #2274
--      write the rest, #2275 the lifestyle. When the clock goes back it calls the three in the other order.
--      It is a trigger so that every way the clock moves is caught, an Undo too: public.advance_clock, public.set_clock and
--      private.undo_put_back stay as they are, and so does the clock's own line of the log.
--   4. public.pay_town_night: the night that is due, paid before dusk.
--   5. public.town_nights_due: what is due and until when, for the notice.
--   6. What a dawn writes of one character is that character's own (L8, L9): five triggers wait for
--      private.town_night_told, which tells the character's own devices, and the campaign no more than that the clock moved.
-- builds on (calls, replaces nothing): private.pay_price, private.pay_service, private.town_where, private.room_sharers,
-- private.inn_guest, private.campaign_units, private.record_load_tier, private.tick_person.
-- Makes five triggers again, each with the same function and one more condition (6): tick_campaign on public.purses,
-- public.town_rooms, public.carrier_loads and public.events, and settle_load_tier_on_coin on public.purses. Adds one table
-- with its rules, and functions. Replaces no function; drops no data; changes no row.

-- 1. The hours ----------------------------------------------------------------------------------------------------------------

-- A part of a rules set as the campaign's choices make it (inPlay, src/modules/expedition/betweenAdventures.ts): null when
-- its option is off, else with its `byOption` on it.
create function private.rules_part_in_play(campaign uuid, part jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  choices jsonb;
  spec text;
  made jsonb := part - 'byOption';
  choice record;
begin
  if jsonb_typeof(part) is distinct from 'object' then
    return null;
  elsif not part ?| array['option', 'byOption'] then
    return part;
  end if;
  choices := private.choices_in_play(campaign);
  select string_agg(private.stock_trim(o.value #>> '{}'), ',') into spec
  from jsonb_array_elements(case jsonb_typeof(part -> 'option') when 'array' then part -> 'option' when 'string' then jsonb_build_array(part -> 'option') else '[]'::jsonb end) o(value)
  where jsonb_typeof(o.value) = 'string' and private.stock_trim(o.value #>> '{}') <> '';
  if spec is not null and not private.spec_in_play(choices, spec, false, false) then
    return null;
  end if;
  for choice in select b.key, b.value from jsonb_each(case when jsonb_typeof(part -> 'byOption') = 'object' then part -> 'byOption' else '{}'::jsonb end) b where jsonb_typeof(b.value) = 'object' loop
    if private.spec_in_play(choices, choice.key, true, false) then
      made := private.jsonb_deep_merge(made, choice.value);
    end if;
  end loop;
  return made;
end;
$$;
revoke execute on function private.rules_part_in_play(uuid, jsonb) from public, anon, authenticated;

-- When dawn and dusk are, in seconds from midnight, and the length of the day. As dawnAndDusk reads it
-- (src/modules/expedition/dawnAndDusk.ts); src/testing/dawnAndDuskCases.ts holds the two to one table.
--   `own`: false leaves the GM's own hours out. `first_day`: the day on which the GM changed the hours, which keeps the
--   hours beside it, so that no dawn of that day counts twice; null when there is none.
create function private.dawn_and_dusk(
  campaign uuid, own boolean default true,
  out dawn bigint, out dusk bigint, out day bigint, out first_day bigint, out first_dawn bigint, out first_dusk bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  units jsonb := private.campaign_units(campaign, sets);
  told jsonb := (select c.settings -> 'dawnAndDusk' from public.campaigns c where c.id = campaign);
  times jsonb;
  starts numeric;
  part jsonb;
begin
  day := (units ->> 'day')::bigint;
  if own and jsonb_typeof(told) = 'object' then
    if private.hours_of_day(told, day) then
      dawn := (told ->> 'dawn')::bigint;
      dusk := (told ->> 'dusk')::bigint;
    end if;
    if private.hours_of_day(told -> 'first', day) and jsonb_typeof(told -> 'first' -> 'day') = 'number' and (told -> 'first' ->> 'day') ~ '^\d{1,12}$' then
      first_day := (told -> 'first' ->> 'day')::bigint;
      first_dawn := (told -> 'first' ->> 'dawn')::bigint;
      first_dusk := (told -> 'first' ->> 'dusk')::bigint;
    end if;
    if dawn is not null then
      return;
    end if;
  end if;
  -- The parts of the day: from the top rules set whose section, as the choices make it, gives them.
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    times := nullif(private.rules_part_in_play(campaign, sets -> i -> 'betweenAdventures') -> 'time', 'null'::jsonb);
    exit when times is not null;
  end loop;
  times := private.rules_part_in_play(campaign, times);
  if jsonb_typeof(times -> 'parts') = 'array' then
    starts := case when jsonb_typeof(times -> 'startsAt') = 'number' and (times ->> 'startsAt')::numeric >= 0 then (times ->> 'startsAt')::numeric else 0 end * (units ->> 'hour')::bigint;
    for part in select p.value from jsonb_array_elements(times -> 'parts') with ordinality p(value, at) order by p.at loop
      continue when jsonb_typeof(part) is distinct from 'object' or private.book_words(part -> 'id') is null or private.book_words(part -> 'name') is null
        or jsonb_typeof(part -> 'hours') is distinct from 'number' or (part ->> 'hours')::numeric <= 0;
      if dawn is null and private.book_words(part -> 'id') = 'dawn' then
        dawn := round(starts)::bigint % day;
      elsif dusk is null and private.book_words(part -> 'id') = 'dusk' then
        dusk := round(starts)::bigint % day;
      end if;
      starts := starts + (part ->> 'hours')::numeric * (units ->> 'hour')::bigint;
    end loop;
  end if;
  dawn := coalesce(dawn, day / 4);
  dusk := coalesce(dusk, day * 3 / 4);
end;
$$;

-- Whether these are two hours of a day of this length: whole seconds from midnight, dawn before dusk.
create function private.hours_of_day(hours jsonb, day bigint) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    case when jsonb_typeof(hours -> 'dawn') = 'number' and jsonb_typeof(hours -> 'dusk') = 'number' and hours ->> 'dawn' ~ '^\d{1,9}$' and hours ->> 'dusk' ~ '^\d{1,9}$'
      then (hours ->> 'dawn')::bigint < (hours ->> 'dusk')::bigint and (hours ->> 'dusk')::bigint < day end, false);
$$;
revoke execute on function private.hours_of_day(jsonb, bigint) from public, anon, authenticated;
revoke execute on function private.dawn_and_dusk(uuid, boolean) from public, anon, authenticated;

-- The first dawn (`what` 'dawn') or dusk ('dusk') after a time on the clock.
create function private.next_dawn_or_dusk(campaign uuid, after_at bigint, what text) returns bigint
language sql stable security definer set search_path = '' as $$
  select min(t.at)
  from private.dawn_and_dusk(campaign) h
  cross join generate_series(0, 2) n(more)
  cross join lateral (
    select (after_at / h.day + n.more) * h.day + case what
      when 'dawn' then case when h.first_day = after_at / h.day + n.more then h.first_dawn else h.dawn end
      else case when h.first_day = after_at / h.day + n.more then h.first_dusk else h.dusk end end as at
  ) t
  where t.at > after_at;
$$;
revoke execute on function private.next_dawn_or_dusk(uuid, bigint, text) from public, anon, authenticated;

-- The GM's own hours of dawn and dusk, in seconds from midnight; both null takes them away, and the pack's count again.
-- They count from the next dawn or dusk: an hour of today that is past, by the old hours or the new, stays as it was today.
-- Security invoker: the campaign's own access rule lets the GM alone write. Answers the campaign.
-- no-canary: its only answer is the campaign's own id.
create function public.set_dawn_and_dusk(campaign uuid, dawn integer, dusk integer) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  kept jsonb;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  kept := private.dawn_and_dusk_set(campaign, dawn, dusk);
  update public.campaigns c
  set settings = case when kept is null then coalesce(c.settings, '{}'::jsonb) - 'dawnAndDusk' else coalesce(c.settings, '{}'::jsonb) || jsonb_build_object('dawnAndDusk', kept) end
  where c.id = campaign and c.settings -> 'dawnAndDusk' is distinct from kept;
  return campaign;
end;
$$;

-- What the settings keep for these hours, set now; null: nothing.
create function private.dawn_and_dusk_set(campaign uuid, dawn integer, dusk integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  was record;
  packs record;
  now_at bigint := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = dawn_and_dusk_set.campaign), 0);
  today bigint;
  since bigint;
  old_hours bigint[];
  new_hours bigint[];
  first_hours bigint[];
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into was from private.dawn_and_dusk(campaign);
  if (dawn is null) <> (dusk is null) or (dawn is not null and not private.hours_of_day(jsonb_build_object('dawn', dawn, 'dusk', dusk), was.day)) then
    raise exception 'Dawn must come before dusk, both within one day.';
  end if;
  select * into packs from private.dawn_and_dusk(campaign, false);
  today := now_at / was.day;
  since := now_at % was.day;
  old_hours := case when was.first_day = today then array[was.first_dawn, was.first_dusk] else array[was.dawn, was.dusk] end;
  new_hours := case when dawn is null then array[packs.dawn, packs.dusk] else array[dawn, dusk]::bigint[] end;
  first_hours := array(select case when least(o.hour, n.hour) <= since then o.hour else n.hour end from unnest(old_hours) with ordinality o(hour, at) join unnest(new_hours) with ordinality n(hour, at) using (at) order by at);
  -- The two mixed can stand in the wrong order: today keeps both as they were.
  if first_hours[1] >= first_hours[2] then
    first_hours := old_hours;
  end if;
  return nullif(
    case when dawn is null then '{}'::jsonb else jsonb_build_object('dawn', dawn, 'dusk', dusk) end
    || case when first_hours = new_hours then '{}'::jsonb else jsonb_build_object('first', jsonb_build_object('day', today, 'dawn', first_hours[1], 'dusk', first_hours[2])) end,
    '{}'::jsonb);
end;
$$;
revoke execute on function private.dawn_and_dusk_set(uuid, integer, integer) from public, anon;
grant execute on function private.dawn_and_dusk_set(uuid, integer, integer) to authenticated, service_role;
revoke execute on function public.set_dawn_and_dusk(uuid, integer, integer) from public, anon;
grant execute on function public.set_dawn_and_dusk(uuid, integer, integer) to authenticated, service_role;

-- 2. What each dawn and dusk did ----------------------------------------------------------------------------------------------

create table public.town_nights (
  -- The id its lines of the log are filed under too: they are never the clock's own.
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  room_id uuid not null references public.town_rooms (id) on delete cascade,
  -- The one who pays the room; in a row 'ended', one who shared it.
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The dawn or the dusk, on the clock.
  at_seconds bigint not null check (at_seconds >= 0),
  -- At dawn: a night counted and no price asked now ('counted'); its price taken ('paid'); not paid ('due'), and paid
  -- before dusk ('paidLate'); the last night of those paid in advance ('over'). At dusk: the room lost ('lost'). For each
  -- who shared a room that ended: 'ended', the same word for both.
  what text not null check (what in ('counted', 'paid', 'due', 'paidLate', 'over', 'lost', 'ended')),
  -- What was asked for this night, as the room's row has it.
  price jsonb,
  -- The clock went back before it.
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_nights_price check ((price is not null) = (what in ('paid', 'due', 'paidLate')))
);
-- One dawn never counts twice for one room.
create unique index town_nights_once on public.town_nights (room_id, actor_id, at_seconds) where not undone;
create index town_nights_since on public.town_nights (campaign_id, at_seconds) where not undone;
create index town_nights_due on public.town_nights (room_id) where what = 'due' and not undone;
create index town_nights_campaign on public.town_nights (campaign_id);
create index town_nights_room on public.town_nights (room_id);
create index town_nights_actor on public.town_nights (actor_id);
create index town_nights_author on public.town_nights (created_by);
-- The one look that a clock's move costs a campaign with no room.
create index town_rooms_live on public.town_rooms (campaign_id) where ended_by is null and not undone;

alter table public.town_nights enable row level security;
revoke all on public.town_nights from anon, authenticated;
grant select, update on public.town_nights to authenticated;
grant select, insert, update, delete on public.town_nights to service_role;
create policy "town nights: the GM, and each player their own" on public.town_nights
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through this one (private.town_nights_by_functions).
create policy "town nights: an undo" on public.town_nights
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

create function private.town_night_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  by_dawn boolean := coalesce(current_setting('grimoire.own_dawn', true), '') = 'on';
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.campaign_id = new.campaign_id)
      or not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
      raise exception 'That room isn''t in this campaign.';
    end if;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['what', 'undone', 'updated_at', 'created_by']) is distinct from (to_jsonb(old) - array['what', 'undone', 'updated_at', 'created_by'])
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    -- Taken back with the clock alone, and for good: the next time is a row of its own.
    or (new.undone <> old.undone and not (by_dawn and new.undone))
    or (new.what <> old.what and not (not reverting and old.what = 'due' and new.what = 'paidLate') and not (reverting and old.what = 'paidLate' and new.what = 'due')) then
    raise exception 'That can''t be changed.';
  end if;
  -- The Undo of a payment opens the night again. After its dusk the room would have been lost, so it stays paid.
  if new.what = 'due' and old.what = 'paidLate' and (
    old.undone
    or not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.ended_by is null and not r.undone)
    or private.next_dawn_or_dusk(new.campaign_id, new.at_seconds, 'dusk') <= (select c.seconds from public.campaign_clocks c where c.campaign_id = new.campaign_id)
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.town_night_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.town_rooms_by_functions).
create function private.town_nights_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- A line of a night is for the GM and the player of the character whose row it is (L9).
create function private.log_audience_town_nights(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_town_nights(jsonb, jsonb) from public, anon, authenticated;

-- 6 of the head. What a dawn changed of one character: at the end, after every lock of the work, the character's own devices
-- read again, and the word for their load is worked out. The campaign hears of the clock alone.
create function private.town_night_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  told text := coalesce(current_setting('ogham.told_nights', true), '');
  loads text := coalesce(current_setting('ogham.night_loads', true), '');
  own_trade text := coalesce(current_setting('grimoire.own_trade', true), '');
  own_dawn text := coalesce(current_setting('grimoire.own_dawn', true), '');
  moved_coin boolean := new.what in ('paid', 'paidLate') and position(new.actor_id::text in loads) = 0;
begin
  if not moved_coin and position(new.actor_id::text in told) > 0 then
    return null;
  end if;
  perform set_config('grimoire.own_trade', 'on', true), set_config('grimoire.own_dawn', 'on', true);
  -- The campaign's tick before any load and any person's (#2183).
  perform private.tick_campaign(new.campaign_id);
  if moved_coin then
    perform set_config('ogham.night_loads', loads || new.actor_id::text || ' ', true);
    -- A fault here must never stop the clock (as private.settle_load_tier_on_coin). A deadlock ends the whole tap, which
    -- the app then sends again: swallowed, it would leave the load old with no word (#2185).
    begin
      perform private.record_load_tier(new.actor_id);
    exception
    when deadlock_detected then
      raise;
    when others then
      raise warning 'The tier line was skipped: %', sqlerrm;
    end;
  end if;
  perform private.tick_person(new.campaign_id, (select a.owner_user_id from public.actors a where a.id = new.actor_id and a.owner_type = 'user'));
  perform set_config('ogham.told_nights', told || new.actor_id::text || ' ', true);
  perform set_config('grimoire.own_trade', own_trade, true), set_config('grimoire.own_dawn', own_dawn, true);
  return null;
end;
$$;
revoke execute on function private.town_night_told() from public, anon, authenticated;

create trigger town_night_rules before insert or update on public.town_nights
  for each row execute function private.town_night_rules();
create trigger town_nights_by_functions before insert or update on public.town_nights
  for each row execute function private.town_nights_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_nights
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_nights
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.town_nights
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
create constraint trigger town_night_told after insert or update on public.town_nights
  deferrable initially deferred for each row execute function private.town_night_told();

-- The five made again: a write of a dawn is left to private.town_night_told. The condition is read at the write itself, not
-- at the end, so what the same request changes besides is told as before.
drop trigger tick_campaign on public.purses;
create constraint trigger tick_campaign after insert or update or delete on public.purses
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
drop trigger tick_campaign on public.town_rooms;
create constraint trigger tick_campaign after insert or update or delete on public.town_rooms
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
drop trigger tick_campaign on public.carrier_loads;
create constraint trigger tick_campaign after insert or update or delete on public.carrier_loads
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
drop trigger tick_campaign on public.events;
create constraint trigger tick_campaign after insert or update or delete on public.events
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
drop trigger settle_load_tier_on_coin on public.purses;
create constraint trigger settle_load_tier_on_coin after update on public.purses
  deferrable initially deferred
  for each row when (new.actor_id is not null and new.coins is distinct from old.coins and coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.settle_load_tier_on_coin();

insert into public.undoable_tables (name) values ('town_nights');
insert into public.logged_commands (name, level, gm_only) values ('lodging.night', 'simple', true), ('lodging.payNight', 'simple', false), ('time.setDawnAndDusk', 'simple', true);
insert into private.payment_commands (name, own_trade) values ('lodging.night', true), ('lodging.payNight', true);

-- 3. The dawn and the dusk ------------------------------------------------------------------------------------------------------

-- One dawn or dusk of one room: its rows, its coins and its lines. The caller holds the purse and the room.
--   what: 'counted' or 'over' or 'lost'; 'paid' tries the room's price, and is 'due' when the purse can't pay it.
create function private.write_town_night(the_room public.town_rooms, at_dawn bigint, wanted text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := gen_random_uuid();
  told text := wanted;
  sharer uuid;
  sharers uuid[] := case when wanted in ('over', 'lost') then private.room_sharers((the_room).id) else '{}' end;
begin
  perform set_config('grimoire.request_id', made::text, true), set_config('grimoire.event_type', 'lodging.night', true),
    set_config('grimoire.event_reason', jsonb_build_object('night', jsonb_build_object('who', (the_room).actor_id, 'name', left((the_room).name, 120), 'what', wanted, 'sum', case when wanted = 'paid' then (the_room).price end))::text, true);
  if wanted = 'paid' then
    -- A purse that holds the price's own coins gives those, as private.pay_price does first. Here it goes without reading the
    -- setting's coins, which would be half the time of a step over many days.
    update public.purses p set coins = (
      select coalesce(jsonb_object_agg(c.key, c.left_over), '{}'::jsonb)
      from (select h.key, h.value::bigint - coalesce(((the_room).price ->> h.key)::bigint, 0) as left_over from jsonb_each_text(p.coins) h) c where c.left_over > 0
    )
    where p.actor_id = (the_room).actor_id
      and exists (select 1 from jsonb_each_text((the_room).price) c where c.value::bigint > 0)
      and not exists (select 1 from jsonb_each_text((the_room).price) c where c.value::bigint > coalesce((p.coins ->> c.key)::bigint, 0));
    if not found then
      begin
        perform private.pay_price((select p.id from public.purses p where p.actor_id = (the_room).actor_id), (the_room).price);
      exception
        -- Too little coin, or none that make the change: nothing is taken, and the night is due.
        when sqlstate 'GR425' or raise_exception then
          told := 'due';
      end;
    end if;
    if told = 'due' then
      perform set_config('grimoire.event_reason', jsonb_build_object('night', jsonb_build_object('who', (the_room).actor_id, 'name', left((the_room).name, 120), 'what', told, 'sum', (the_room).price))::text, true);
    end if;
  end if;
  insert into public.town_nights (id, campaign_id, room_id, actor_id, at_seconds, what, price)
  values (made, (the_room).campaign_id, (the_room).id, (the_room).actor_id, at_dawn, told, case when wanted = 'paid' then (the_room).price end);
  update public.town_rooms r
  set nights_slept = r.nights_slept + case when told = 'lost' then 0 else 1 end,
    ended_by = case told when 'over' then 'over' when 'lost' then 'unpaid' end,
    ended_seconds = case when told in ('over', 'lost') then at_dawn end
  where r.id = (the_room).id;
  -- One who shares reads that the room is over, never why (L9): a line of their own.
  foreach sharer in array sharers loop
    made := gen_random_uuid();
    perform set_config('grimoire.request_id', made::text, true),
      set_config('grimoire.event_reason', jsonb_build_object('night', jsonb_build_object('who', sharer, 'what', 'ended'))::text, true);
    insert into public.town_nights (id, campaign_id, room_id, actor_id, at_seconds, what)
    values (made, (the_room).campaign_id, (the_room).id, sharer, at_dawn, 'ended');
  end loop;
end;
$$;
revoke execute on function private.write_town_night(public.town_rooms, bigint, text) from public, anon, authenticated;

-- The clock went back to `back_to`: what each later dawn and dusk did to a room is taken back, the newest first. Its lines
-- name the ones they reverse, under ids of their own.
--   strict (an Undo): as the Undo of a payment, whole or refused: a purse changed since, a night paid since, or another
--   room taken in place of one that ended.
--   Else ("Set the time"): the price comes back whatever the purse did since, a dead character's apart; a room that ended
--   stays ended when the character has another now.
create function private.take_back_town_nights(campaign uuid, back_to bigint, strict boolean) returns void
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
    if paid.id is not null then
      select * into purse from public.purses p where p.id = paid.target_id for update;
      perform set_config('grimoire.reverting', paid.id::text, true);
      if purse.coins = paid.after -> 'coins' then
        update public.purses p set coins = paid.before -> 'coins' where p.id = purse.id;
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
revoke execute on function private.take_back_town_nights(uuid, bigint, boolean) from public, anon, authenticated;

-- What a dawn and a dusk do, in three functions of one shape. private.town_dawn alone calls them, in this order (the other
-- way when the clock goes back), with `grimoire.own_dawn` and `grimoire.own_trade` on, and puts every setting back after.
--   step  'ask':  is there anything here for a dawn or a dusk? One look at an index: a campaign with none must pay no more.
--                 The answer counts for this step alone; every other answer is not read.
--         'dawn', 'dusk': the clock passes this one, `at`; the clock's row holds the end of the whole step already.
--         'back': the clock went back to `at`: take back what each later dawn and dusk did, the newest first.
--   here  { "<character>": "<settlement>" }: who is in which town, worked out once for the step; empty for 'ask' and 'back'.
--   undo  the clock moves by an Undo. Back: all goes back, or raise "That's changed since. Undo the later change first."
--         Forward: only what was there at `at` counts.
-- A row that they write holds `at`, so that 'back' finds it, and is filed under an id of its own, never the clock's.
-- Rest reads the night of this dawn in public.town_nights (`at_seconds`): a room that ended just now was slept in.

-- The rooms.
create function private.dawn_lodging(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  room public.town_rooms;
  day bigint;
begin
  if step = 'ask' then
    return exists (select 1 from public.town_rooms r where r.campaign_id = campaign and r.ended_by is null and not r.undone);
  elsif step = 'back' then
    perform private.take_back_town_nights(campaign, at, undo);
    return true;
  end if;
  perform private.lock_purses(array(
    select p.id from public.town_rooms r join public.purses p on p.actor_id = r.actor_id
    where r.campaign_id = campaign and r.ended_by is null and not r.undone and here ->> r.actor_id::text = r.town_id::text
  ));
  if step = 'dusk' then
    for room in
      select * from public.town_rooms r
      where r.campaign_id = campaign and r.ended_by is null and not r.undone and here ->> r.actor_id::text = r.town_id::text
        and exists (select 1 from public.town_nights n where n.room_id = r.id and n.what = 'due' and not n.undone and n.at_seconds < at)
      order by r.id for update
    loop
      perform private.write_town_night(room, at, 'lost');
    end loop;
    return true;
  end if;
  day := at / (here ->> 'day')::bigint;
  for room in
    select * from public.town_rooms r
    where r.campaign_id = campaign and r.ended_by is null and not r.undone and here ->> r.actor_id::text = r.town_id::text
      and not (undo and r.taken_seconds >= at)
      -- One night a day, also when the hour of dawn moved.
      and not exists (
        select 1 from public.town_nights n where n.room_id = r.id and n.actor_id = r.actor_id and not n.undone and n.what <> 'lost'
          and n.at_seconds between day * (here ->> 'day')::bigint and (day + 1) * (here ->> 'day')::bigint - 1
      )
    order by r.id for update
  loop
    perform private.write_town_night(room, at, case
      when room.pay = 'byDay' then 'paid'
      when room.pay = 'inAdvance' and room.nights_slept + 1 >= room.nights_ahead then 'over'
      else 'counted' end);
  end loop;
  return true;
end;
$$;
revoke execute on function private.dawn_lodging(uuid, text, bigint, jsonb, boolean) from public, anon, authenticated;

-- The rest of the night, for #2273 and #2274.
create function private.dawn_rest(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  return false;
end;
$$;
revoke execute on function private.dawn_rest(uuid, text, bigint, jsonb, boolean) from public, anon, authenticated;

-- The lifestyle, for #2275.
create function private.dawn_lifestyle(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  return false;
end;
$$;
revoke execute on function private.dawn_lifestyle(uuid, text, bigint, jsonb, boolean) from public, anon, authenticated;

-- The clock moved from `old.seconds` to `new.seconds`: a dawn at the time it moves to counts, one at the time it leaves does
-- not, so a clock that stops exactly on dawn counts it once.
create function private.town_dawn() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid := new.campaign_id;
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting', 'grimoire.own_trade', 'grimoire.own_dawn'];
  kept text[];
  undo boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  back boolean := new.seconds < old.seconds;
  hours record;
  here jsonb := '{}'::jsonb;
  passed record;
begin
  if not back and not (
    private.dawn_lodging(campaign, 'ask', new.seconds, here, undo) or private.dawn_rest(campaign, 'ask', new.seconds, here, undo) or private.dawn_lifestyle(campaign, 'ask', new.seconds, here, undo)
  ) then
    return null;
  end if;
  select array_agg(coalesce(current_setting(s.name, true), '') order by s.at) into kept from unnest(settings) with ordinality s(name, at);
  perform set_config('grimoire.own_trade', 'on', true), set_config('grimoire.own_dawn', 'on', true), set_config('grimoire.reverting', '', true);
  if back then
    perform private.dawn_lifestyle(campaign, 'back', new.seconds, here, undo);
    perform private.dawn_rest(campaign, 'back', new.seconds, here, undo);
    perform private.dawn_lodging(campaign, 'back', new.seconds, here, undo);
  else
    select * into hours from private.dawn_and_dusk(campaign);
    for passed in
      select t.at, t.what
      from generate_series(old.seconds / hours.day, new.seconds / hours.day) d(day)
      cross join lateral (values
        (d.day * hours.day + case when d.day = hours.first_day then hours.first_dawn else hours.dawn end, 'dawn'),
        (d.day * hours.day + case when d.day = hours.first_day then hours.first_dusk else hours.dusk end, 'dusk')
      ) t(at, what)
      where t.at > old.seconds and t.at <= new.seconds
      order by t.at, t.what
    loop
      if here = '{}'::jsonb then
        select jsonb_build_object('day', hours.day) || coalesce(jsonb_object_agg(a.id, w.town), '{}'::jsonb) into here
        from public.actors a cross join lateral private.town_where(campaign, a.id) w
        where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and w.town is not null;
      end if;
      exit when not (
        private.dawn_lodging(campaign, 'ask', passed.at, here, undo) or private.dawn_rest(campaign, 'ask', passed.at, here, undo) or private.dawn_lifestyle(campaign, 'ask', passed.at, here, undo)
      );
      perform private.dawn_lodging(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_rest(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_lifestyle(campaign, passed.what, passed.at, here, undo);
    end loop;
  end if;
  perform set_config(s.name, kept[s.at], true) from unnest(settings) with ordinality s(name, at);
  return null;
end;
$$;
revoke execute on function private.town_dawn() from public, anon, authenticated;
-- After log_change, by its name: the clock's own line comes first.
create trigger town_dawn after update of seconds on public.campaign_clocks
  for each row when (new.seconds is distinct from old.seconds) execute function private.town_dawn();

-- 4. The night that is due, paid ----------------------------------------------------------------------------------------------

-- `actor` pays what is due for the room that they have, before dusk; for their player, or the GM. `seen_price`: the sum as
-- the reader had it (public.town_nights_due). They may be anywhere in the town. Answers the night's row; the same request
-- twice pays once. No room, one that is lost, and a room with nothing due get one answer.
-- no-canary: its only answer is the id of the character's own row.
create function public.pay_town_night(campaign uuid, actor uuid, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  room public.town_rooms;
  due jsonb;
  wrote uuid;
begin
  before_now := private.request_targets('town_nights');
  if cardinality(before_now) > 0 then
    return (select min(b.id::text)::uuid from unnest(before_now) b(id));
  end if;
  -- The purse first, as the clock takes them: a dusk at work is done before the night is read.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = pay_town_night.actor));
  select r.* into room from public.town_rooms r where r.actor_id = actor and r.campaign_id = campaign and r.ended_by is null and not r.undone for update;
  due := private.town_night_sum(room.id);
  if due is null then
    raise exception 'No night is due now. You paid nothing.' using errcode = 'GR427';
  end if;
  if (select w.town from private.town_where(campaign, actor) w) is distinct from room.town_id then
    raise exception '% isn''t in that town.', guest.name;
  end if;
  perform private.pay_service(actor, 'lodging.payNight', due, seen_price, 1, jsonb_build_object('name', left(room.name, 120)));
  with done as (
    update public.town_nights n set what = 'paidLate' where n.room_id = room.id and n.what = 'due' and not n.undone returning n.id
  )
  select min(d.id::text)::uuid into wrote from done d;
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when guest.owner_type = 'user' then guest.owner_user_id end);
  return wrote;
end;
$$;
revoke execute on function public.pay_town_night(uuid, uuid, jsonb) from public, anon;
grant execute on function public.pay_town_night(uuid, uuid, jsonb) to authenticated, service_role;

-- What is due for a room now, in coins; null when nothing is.
create function private.town_night_sum(the_room uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(s.key, s.n) from (
    select c.key, sum(c.value::bigint) as n from public.town_nights n cross join lateral jsonb_each_text(n.price) c
    where n.room_id = the_room and n.what = 'due' and not n.undone group by c.key
  ) s;
$$;
revoke execute on function private.town_night_sum(uuid) from public, anon, authenticated;

-- 5. The notice ---------------------------------------------------------------------------------------------------------------

-- Each night that is due now, for the characters of the reader who are in their room's town; for the GM, all of them, or as
-- one player reads it (`as_player`): [{ actor_id, room_id, name, price, dusk }], `dusk` on the clock. The one who shares the
-- room is told nothing (L9).
create function public.town_nights_due(campaign uuid, as_player uuid default null) returns jsonb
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
    select jsonb_agg(jsonb_build_object('actor_id', r.actor_id, 'room_id', r.id, 'name', r.name, 'price', d.price, 'dusk', d.dusk) order by a.created_at, a.id)
    from public.town_rooms r
    join public.actors a on a.id = r.actor_id
    cross join lateral (
      select private.town_night_sum(r.id) as price, private.next_dawn_or_dusk(campaign, (select c.seconds from public.campaign_clocks c where c.campaign_id = town_nights_due.campaign), 'dusk') as dusk
    ) d
    where r.campaign_id = campaign and r.ended_by is null and not r.undone
      and exists (select 1 from public.town_nights n where n.room_id = r.id and n.what = 'due' and not n.undone)
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and ((gm and as_player is null) or (a.owner_type = 'user' and a.owner_user_id = reader))
      and (select w.town from private.town_where(campaign, r.actor_id) w) = r.town_id
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.town_nights_due(uuid, uuid) from public, anon;
grant execute on function public.town_nights_due(uuid, uuid) to authenticated, service_role;
