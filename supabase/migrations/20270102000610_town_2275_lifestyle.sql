-- Ways of living in a town (#2275; docs/specs/town.md, TWN12; twn-32, twn-35, twn-62; L8, L9, L15). Data and logic only: the
-- pop-ups come in a thread of their own.
--   1. private.ways_of_living: the setting's `downtime.lifestyles` in play, each with its price a day in coins. The switch
--      is the option that the setting puts them behind, and nothing beside it: while it is off, no way is in play.
--   2. public.lifestyle_picks: how a character lives, in all towns, until it is changed. One live row a character; every
--      row stays. A pick whose way is not in play rests, and counts again when the way is back.
--      WHO MAY READ IT: the GM all of it, a player the rows of their own characters (L9).
--   3. public.lifestyle_days: one row for each dawn that asked the price of a way, or that made a room free. The same
--      readers. One who shares a room learns nothing of it.
--   4. The dawn. private.dawn_lodging asks the way's price first and then the room's, so the two are done there, and
--      private.dawn_lifestyle does no more than 'ask' and 'back'. A room of the way's quality, or a poorer one, costs
--      nothing: its night is counted, and the day's row names it. At dusk that room is lost while the day is due.
--      On the way back the last coins taken must come back first: private.take_back_lifestyle_days goes from the newest dawn
--      to the oldest, and takes back the rooms' nights of each dawn before its days of living.
--   5. public.pick_lifestyle, public.pay_lifestyle_day (before dusk), and the reads for the pop-ups and the notice.
--   6. public.town_rooms.quality: the room's quality when it was taken; null (a room of before this, too) is never free.
-- For #2272 (leaving): a night of a room paid "afterwards" that a way covered is free; such a night has a row of
-- public.lifestyle_days with that `room_id`, not undone. For #2273 (rest): private.lifestyles_now has each `onGoodRest`.
-- builds on (calls, replaces nothing): private.setting_list, private.town_price, private.pay_price, private.pay_service,
-- private.take_back_town_nights, private.write_town_night, private.inn_guest, private.own_room_undone,
-- private.own_room_told, private.town_night_told, private.town_rooms_by_functions.
-- Adds two tables with their rules, one column and functions. Replaces four functions (same signature, settings and
-- rights). Drops, renames and deletes nothing; changes no row.

-- 1. The ways of the setting ------------------------------------------------------------------------------------------------

-- The ways in play, in the setting's order. As readLifestyles reads them (src/modules/expedition/lifestyles.ts);
-- src/testing/lifestyleCases.ts holds the two to one table.
--   ref      its id, else its name in small letters; of two alike the first counts
--   price    coins a day; null when the setting gives no such sum (a dash): then nothing is ever taken
--   printed  the price as words, where the setting has words in its place
--   quality  'poor', 'common' or 'fancy', when its id or else its name is that word; null: it makes no room free
create function private.ways_of_living(campaign uuid) returns table (ref text, name text, note text, price jsonb, printed text, quality text, on_good_rest jsonb)
language sql stable security definer set search_path = '' as $$
  with told as (
    select row_number() over () as at, s.entry, coalesce(private.book_words(s.entry -> 'name'), private.book_words(s.entry -> 'tier')) as name,
      private.book_words(s.entry -> 'id') as id, coalesce(nullif(s.entry -> 'rate', 'null'::jsonb), s.entry -> 'cost') as rate
    from private.setting_list(campaign, 'downtime', 'lifestyles') s
  ), one as (
    select distinct on (coalesce(t.id, lower(t.name))) t.*, coalesce(t.id, lower(t.name)) as ref from told t where t.name is not null
    order by coalesce(t.id, lower(t.name)), t.at
  )
  select o.ref, o.name, coalesce(private.book_words(o.entry -> 'note'), ''), case when private.is_coin_map(p.price) then p.price end,
    coalesce(private.book_words(o.rate), ''),
    coalesce(
      (select q.word from unnest(array['poor', 'common', 'fancy']) q(word) where q.word = lower(o.id)),
      (select q.word from unnest(array['poor', 'common', 'fancy']) q(word) where q.word = lower(o.name))
    ),
    case when jsonb_typeof(o.entry -> 'onGoodRest') = 'array' then o.entry -> 'onGoodRest' end
  from one o
  cross join (select private.campaign_coin_worths(campaign) as worths) w
  cross join lateral (select private.town_price(o.rate, null, 100, w.worths) as price) p
  order by o.at;
$$;
revoke execute on function private.ways_of_living(uuid) from public, anon, authenticated;

-- Whether a way of this quality makes a room of that quality free (twn-35): the same one, or a poorer one.
create function private.lifestyle_covers(way text, room text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(array_position(array['poor', 'common', 'fancy'], way) >= array_position(array['poor', 'common', 'fancy'], room), false);
$$;
revoke execute on function private.lifestyle_covers(text, text) from public, anon, authenticated;

-- 2. How each character lives ------------------------------------------------------------------------------------------------

create table public.lifestyle_picks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- `ref` of private.ways_of_living, and its name then.
  way text not null check (length(way) between 1 and 440),
  name text not null check (length(name) between 1 and 200),
  -- The clock when it was picked, and when another took its place.
  picked_seconds bigint not null,
  ended_seconds bigint,
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index lifestyle_picks_one_live on public.lifestyle_picks (actor_id) where ended_seconds is null and not undone;
-- The one look that a clock's move costs a campaign with no pick.
create index lifestyle_picks_live on public.lifestyle_picks (campaign_id) where ended_seconds is null and not undone;
create index lifestyle_picks_actor on public.lifestyle_picks (actor_id);
create index lifestyle_picks_campaign on public.lifestyle_picks (campaign_id);
create index lifestyle_picks_author on public.lifestyle_picks (created_by);

alter table public.town_rooms add column quality text check (quality in ('poor', 'common', 'fancy'));

-- 3. What each dawn asked for it -----------------------------------------------------------------------------------------------

create table public.lifestyle_days (
  -- The id its lines of the log are filed under too: they are never the clock's own.
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  way text not null,
  name text not null,
  -- The dawn, on the clock.
  at_seconds bigint not null check (at_seconds >= 0),
  -- Its price taken ('paid'), not paid ('due'), paid before dusk ('paidLate'); no price ('free').
  what text not null check (what in ('paid', 'due', 'paidLate', 'free')),
  price jsonb,
  -- The room that was free this night because of it.
  room_id uuid references public.town_rooms (id) on delete cascade,
  -- The clock went back before it.
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint lifestyle_days_price check ((price is null) = (what = 'free'))
);
-- One dawn never counts twice for one character.
create unique index lifestyle_days_once on public.lifestyle_days (actor_id, at_seconds) where not undone;
create index lifestyle_days_since on public.lifestyle_days (campaign_id, at_seconds) where not undone;
create index lifestyle_days_campaign on public.lifestyle_days (campaign_id);
create index lifestyle_days_actor on public.lifestyle_days (actor_id);
create index lifestyle_days_town on public.lifestyle_days (town_id);
create index lifestyle_days_room on public.lifestyle_days (room_id);
create index lifestyle_days_author on public.lifestyle_days (created_by);

alter table public.lifestyle_picks enable row level security;
alter table public.lifestyle_days enable row level security;
revoke all on public.lifestyle_picks from anon, authenticated;
revoke all on public.lifestyle_days from anon, authenticated;
grant select, update on public.lifestyle_picks to authenticated;
grant select, update on public.lifestyle_days to authenticated;
grant select, insert, update, delete on public.lifestyle_picks to service_role;
grant select, insert, update, delete on public.lifestyle_days to service_role;
create policy "lifestyle picks: the GM, and each player their own" on public.lifestyle_picks
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
create policy "lifestyle days: the GM, and each player their own" on public.lifestyle_days
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through these two (private.town_rooms_by_functions).
create policy "lifestyle picks: an undo" on public.lifestyle_picks
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));
create policy "lifestyle days: an undo" on public.lifestyle_days
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

create function private.lifestyle_pick_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
      raise exception 'That character isn''t in this campaign.';
    end if;
    new.ended_seconds := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['ended_seconds', 'undone', 'updated_at', 'created_by']) is distinct from (to_jsonb(old) - array['ended_seconds', 'undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (not reverting and (new.undone <> old.undone or (old.ended_seconds is not null and new.ended_seconds is distinct from old.ended_seconds))) then
    raise exception 'That can''t be changed.';
  end if;
  if reverting and new.ended_seconds is null and not new.undone and exists (
    select 1 from public.lifestyle_picks p where p.actor_id = new.actor_id and p.id <> new.id and p.ended_seconds is null and not p.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.lifestyle_pick_rules() from public, anon, authenticated;

create function private.lifestyle_day_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  by_dawn boolean := coalesce(current_setting('grimoire.own_dawn', true), '') = 'on';
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id)
      or not exists (select 1 from public.places p where p.id = new.town_id and p.campaign_id = new.campaign_id)
      or (new.room_id is not null and not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.actor_id = new.actor_id)) then
      raise exception 'That character isn''t in this campaign.';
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
  -- The Undo of a payment opens the day again. After its dusk a room could have been lost for it, so it stays paid.
  if new.what = 'due' and old.what = 'paidLate' and (
    old.undone or private.next_dawn_or_dusk(new.campaign_id, new.at_seconds, 'dusk') <= (select c.seconds from public.campaign_clocks c where c.campaign_id = new.campaign_id)
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.lifestyle_day_rules() from public, anon, authenticated;

-- A line of either is for the GM and the character's own player (L9).
create function private.log_audience_lifestyle_picks(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_lifestyle_picks(jsonb, jsonb) from public, anon, authenticated;
create function private.log_audience_lifestyle_days(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_lifestyle_picks(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_lifestyle_days(jsonb, jsonb) from public, anon, authenticated;

-- A pick is told as a room is (#2269), a day of a dawn as a night is (#2271): the functions read the same columns.
create trigger own_pick_undone before update on public.lifestyle_picks
  for each row execute function private.own_room_undone();
create constraint trigger own_pick_told after insert or update on public.lifestyle_picks
  deferrable initially deferred for each row execute function private.own_room_told();
create trigger lifestyle_pick_rules before insert or update on public.lifestyle_picks
  for each row execute function private.lifestyle_pick_rules();
create trigger lifestyle_picks_by_functions before insert or update on public.lifestyle_picks
  for each row execute function private.town_rooms_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.lifestyle_picks
  for each row execute function private.refuse_when_retired();
create constraint trigger tick_campaign after insert or update or delete on public.lifestyle_picks
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create trigger log_change after insert or update on public.lifestyle_picks
  for each row execute function private.log_change();

create trigger lifestyle_day_rules before insert or update on public.lifestyle_days
  for each row execute function private.lifestyle_day_rules();
create trigger lifestyle_days_by_functions before insert or update on public.lifestyle_days
  for each row execute function private.town_rooms_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.lifestyle_days
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.lifestyle_days
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.lifestyle_days
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
create constraint trigger lifestyle_day_told after insert or update on public.lifestyle_days
  deferrable initially deferred for each row execute function private.town_night_told();

insert into public.undoable_tables (name) values ('lifestyle_picks'), ('lifestyle_days');
insert into public.undoable_makings (name) values ('lifestyle.pick');
insert into public.logged_commands (name, level, gm_only) values ('lifestyle.pick', 'simple', false), ('lifestyle.day', 'simple', true), ('lifestyle.payDay', 'simple', false);
-- A pick takes no coin; its row here makes its Undo the character's own (private.own_room_undone).
insert into private.payment_commands (name, own_trade) values ('lifestyle.pick', true), ('lifestyle.day', true), ('lifestyle.payDay', true);

-- How each character lives now: { "<character>": { ref, name, price, quality, onGoodRest, since } }, only the picks whose
-- way is in play; {} at the cost of one look at an index when nobody picked.
create function private.lifestyles_now(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if not exists (select 1 from public.lifestyle_picks p where p.campaign_id = campaign and p.ended_seconds is null and not p.undone) then
    return '{}'::jsonb;
  end if;
  return coalesce((
    select jsonb_object_agg(p.actor_id, jsonb_build_object('ref', w.ref, 'name', w.name, 'price', w.price, 'quality', w.quality, 'onGoodRest', w.on_good_rest, 'since', p.picked_seconds))
    from public.lifestyle_picks p join private.ways_of_living(campaign) w on w.ref = p.way
    where p.campaign_id = campaign and p.ended_seconds is null and not p.undone
  ), '{}'::jsonb);
end;
$$;
revoke execute on function private.lifestyles_now(uuid) from public, anon, authenticated;

-- 4. The dawn -------------------------------------------------------------------------------------------------------------------

-- What a price takes: itself, or null for no sum and for a sum of nothing.
create function private.sum_to_pay(price jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select price where jsonb_typeof(price) = 'object' and jsonb_path_exists(price, '$.* ? (@ > 0)');
$$;
revoke execute on function private.sum_to_pay(jsonb) from public, anon, authenticated;

-- One dawn of one character's way of living: the row, the coins and their lines, as private.write_town_night does for a
-- room. The caller holds the purse.
create function private.write_lifestyle_day(campaign uuid, actor uuid, town uuid, way jsonb, covered uuid, at_dawn bigint) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  made uuid := gen_random_uuid();
  sum jsonb := private.sum_to_pay(way -> 'price');
  told text := case when sum is null then 'free' else 'paid' end;
begin
  perform set_config('grimoire.request_id', made::text, true), set_config('grimoire.event_type', 'lifestyle.day', true),
    set_config('grimoire.event_reason', jsonb_build_object('day', jsonb_build_object('who', actor, 'name', left(way ->> 'name', 120), 'what', told, 'sum', sum))::text, true);
  if sum is not null then
    -- The price's own coins first, without reading the setting's coins (as private.write_town_night; change them together).
    update public.purses p set coins = (
      select coalesce(jsonb_object_agg(c.key, c.left_over), '{}'::jsonb)
      from (select h.key, h.value::bigint - coalesce((sum ->> h.key)::bigint, 0) as left_over from jsonb_each_text(p.coins) h) c where c.left_over > 0
    )
    where p.actor_id = actor and not exists (select 1 from jsonb_each_text(sum) c where c.value::bigint > coalesce((p.coins ->> c.key)::bigint, 0));
    if not found then
      begin
        perform private.pay_price((select p.id from public.purses p where p.actor_id = actor), sum);
      exception
        -- Too little coin, or none that make the change: nothing is taken, and the day is due.
        when sqlstate 'GR425' or raise_exception then
          told := 'due';
      end;
      if told = 'due' then
        perform set_config('grimoire.event_reason', jsonb_build_object('day', jsonb_build_object('who', actor, 'name', left(way ->> 'name', 120), 'what', told, 'sum', sum))::text, true);
      end if;
    end if;
  end if;
  insert into public.lifestyle_days (id, campaign_id, actor_id, town_id, way, name, at_seconds, what, price, room_id)
  values (made, campaign, actor, town, way ->> 'ref', left(way ->> 'name', 200), at_dawn, told, sum, covered);
end;
$$;
revoke execute on function private.write_lifestyle_day(uuid, uuid, uuid, jsonb, uuid, bigint) from public, anon, authenticated;

-- The clock went back to `back_to`: the days of living of each later dawn are taken back, the newest first, and before the
-- days of a dawn everything that rooms took from that dawn on: a dawn takes the day first and the room last.
--   strict (an Undo) and not: as private.take_back_town_nights has it.
create function private.take_back_lifestyle_days(campaign uuid, back_to bigint, strict boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  changed constant text := 'That''s changed since. Undo the later change first.';
  one public.lifestyle_days;
  purse public.purses;
  paid public.events;
  line uuid;
begin
  if not exists (select 1 from public.lifestyle_days d where d.campaign_id = campaign and d.at_seconds > back_to and not d.undone) then
    return;
  end if;
  -- The purses of both, in one go: two moves of the clock never wait for each other.
  perform private.lock_purses(array(
    select p.id from public.purses p
    where p.actor_id in (select d.actor_id from public.lifestyle_days d where d.campaign_id = campaign and d.at_seconds > back_to and not d.undone)
      or p.actor_id in (select n.actor_id from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone)
  ));
  for one in
    select * from public.lifestyle_days d where d.campaign_id = campaign and d.at_seconds > back_to and not d.undone order by d.at_seconds desc, d.id for update
  loop
    perform private.take_back_town_nights(campaign, one.at_seconds - 1, strict);
    if strict and one.what = 'paidLate' then
      raise exception '%', changed;
    end if;
    perform set_config('grimoire.event_type', 'event.undo', true), set_config('grimoire.event_reason', '', true), set_config('grimoire.request_id', gen_random_uuid()::text, true);
    -- The coins: of the dawn itself, or of the later payment.
    paid := null;
    if one.what = 'paid' then
      select * into paid from public.events e where e.request_id = one.id and e.target_table = 'purses' and e.reverts_event_id is null;
    elsif one.what = 'paidLate' then
      select p.* into paid from public.events e join public.events p on p.request_id = e.request_id and p.target_table = 'purses' and p.reverts_event_id is null
      where e.target_table = 'lifestyle_days' and e.target_id = one.id and e.type = 'lifestyle.payDay' and e.campaign_id = campaign
      order by e.seq desc limit 1;
    end if;
    if paid.id is not null then
      select * into purse from public.purses p where p.id = paid.target_id for update;
      perform set_config('grimoire.reverting', paid.id::text, true);
      if purse.coins = paid.after -> 'coins' then
        update public.purses p set coins = paid.before -> 'coins' where p.id = purse.id;
      elsif strict then
        raise exception '%', changed;
      elsif not exists (select 1 from public.actors a where a.id = one.actor_id and a.status = 'dead') then
        update public.purses p set coins = p.coins || (
          select jsonb_object_agg(c.key, c.value::bigint + coalesce((p.coins ->> c.key)::bigint, 0)) from jsonb_each_text(one.price) c where c.value::bigint > 0
        ) where p.id = purse.id;
      end if;
    end if;
    select e.id into line from public.events e where e.request_id = one.id and e.target_table = 'lifestyle_days' and e.reverts_event_id is null;
    perform set_config('grimoire.reverting', coalesce(line::text, ''), true);
    update public.lifestyle_days d set undone = true where d.id = one.id;
  end loop;
end;
$$;
revoke execute on function private.take_back_lifestyle_days(uuid, bigint, boolean) from public, anon, authenticated;

-- The way of living at a dawn and on the way back. The dawn itself is in private.dawn_lodging, which runs first.
-- builds on: private.dawn_lifestyle from 20270102000570_town_2271_dawn.sql
create or replace function private.dawn_lifestyle(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  if step = 'ask' then
    return exists (select 1 from public.lifestyle_picks p where p.campaign_id = campaign and p.ended_seconds is null and not p.undone);
  elsif step = 'back' then
    perform private.take_back_lifestyle_days(campaign, at, undo);
  end if;
  return true;
end;
$$;

-- As there, and: the day of living first, then the rooms; a room that the way covers costs nothing, and is lost at dusk
-- while that day is due.
-- builds on: private.dawn_lodging from 20270102000570_town_2271_dawn.sql
create or replace function private.dawn_lodging(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  room public.town_rooms;
  day bigint;
  lives jsonb;
  one record;
  covered uuid;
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
      when room.pay = 'byDay' and not private.lifestyle_covers(lives -> room.actor_id::text ->> 'quality', room.quality) then 'paid'
      when room.pay = 'inAdvance' and room.nights_slept + 1 >= room.nights_ahead then 'over'
      else 'counted' end);
  end loop;
  return true;
end;
$$;

-- 5. The pick, the payment and the reads -----------------------------------------------------------------------------------------

-- `actor` lives in this way (`way`: a `ref` of private.ways_of_living) from now on; for their player, or the GM, wherever the
-- character is. No coin is taken: each dawn in a town does that. Answers the pick's row; null when they lived so already.
-- The same request twice picks once.
-- no-canary: its only answer is the id of the character's own row.
create function public.pick_lifestyle(campaign uuid, actor uuid, way text) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  made uuid;
  called text;
  had public.lifestyle_picks;
  now_seconds bigint;
begin
  perform private.inn_guest(campaign, actor);
  made := private.made_by_request('lifestyle_picks');
  if made is not null then
    return made;
  end if;
  select w.name into called from private.ways_of_living(campaign) w where w.ref = way;
  if called is null then
    raise exception 'That way of living isn''t here now. Nothing changed.' using errcode = 'GR427';
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('lifestyle.pick');
  perform set_config('grimoire.event_reason', jsonb_build_object('lifestyle', jsonb_build_object('who', actor, 'name', left(called, 120)))::text, true);
  -- Two picks of one character, or a pick and a dawn, wait for each other.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = pick_lifestyle.actor));
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = pick_lifestyle.campaign;
  loop
    select * into had from public.lifestyle_picks p where p.actor_id = pick_lifestyle.actor and p.ended_seconds is null and not p.undone;
    exit when had.id is null;
    if had.way = way then
      perform private.end_coin_action();
      return null;
    end if;
    update public.lifestyle_picks p set ended_seconds = coalesce(now_seconds, 0) where p.id = had.id and p.ended_seconds is null and not p.undone;
  end loop;
  insert into public.lifestyle_picks (campaign_id, actor_id, way, name, picked_seconds)
  values (campaign, actor, way, left(called, 200), coalesce(now_seconds, 0)) returning id into made;
  perform private.end_coin_action();
  return made;
end;
$$;
revoke execute on function public.pick_lifestyle(uuid, uuid, text) from public, anon;
grant execute on function public.pick_lifestyle(uuid, uuid, text) to authenticated, service_role;

-- The day of living that this character can still pay: due, and its dusk is not past. No row: nothing.
create function private.lifestyle_day_due(the_actor uuid) returns setof public.lifestyle_days
language sql stable security definer set search_path = '' as $$
  select d.* from public.lifestyle_days d join public.campaign_clocks c on c.campaign_id = d.campaign_id
  where d.actor_id = the_actor and d.what = 'due' and not d.undone and private.next_dawn_or_dusk(d.campaign_id, d.at_seconds, 'dusk') > c.seconds
  order by d.at_seconds desc limit 1;
$$;
revoke execute on function private.lifestyle_day_due(uuid) from public, anon, authenticated;

-- `actor` pays the day of living that is due, before dusk; as public.pay_town_night does for a room. Answers the day's row.
-- no-canary: its only answer is the id of the character's own row.
create function public.pay_lifestyle_day(campaign uuid, actor uuid, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  due public.lifestyle_days;
begin
  before_now := private.request_targets('lifestyle_days');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  -- The purse first, as the clock takes them: a dusk at work is done before the day is read.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = pay_lifestyle_day.actor));
  select * into due from private.lifestyle_day_due(actor);
  if due.id is null then
    raise exception 'No day is due now. You paid nothing.' using errcode = 'GR427';
  end if;
  if (select w.town from private.town_where(campaign, actor) w) is distinct from due.town_id then
    raise exception '% isn''t in that town.', guest.name;
  end if;
  perform private.pay_service(actor, 'lifestyle.payDay', due.price, seen_price, 1, jsonb_build_object('name', left(due.name, 120)));
  update public.lifestyle_days d set what = 'paidLate' where d.id = due.id;
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when guest.owner_type = 'user' then guest.owner_user_id end);
  return due.id;
end;
$$;
revoke execute on function public.pay_lifestyle_day(uuid, uuid, jsonb) from public, anon;
grant execute on function public.pay_lifestyle_day(uuid, uuid, jsonb) to authenticated, service_role;

-- The ways as a person reads them: [{ ref, name, note, price, printed }]; null while none is in play.
create function private.ways_to_read(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('ref', w.ref, 'name', w.name, 'note', w.note, 'price', w.price, 'printed', w.printed)) from private.ways_of_living(campaign) w;
$$;
revoke execute on function private.ways_to_read(uuid) from public, anon, authenticated;

-- For the player of the character `who`: { ways, mine }, `mine` the `ref` of their pick, else null. Null while no way is in
-- play, as for one who may not read. `as_player`: the GM reads as that character's player.
create function public.lifestyles_for_players(campaign uuid, who uuid, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  ways jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  ways := private.ways_to_read(campaign);
  return case when ways is not null then jsonb_build_object('ways', ways, 'mine', private.lifestyles_now(campaign) -> who::text -> 'ref') end;
end;
$$;
revoke execute on function public.lifestyles_for_players(uuid, uuid, uuid) from public, anon;
grant execute on function public.lifestyles_for_players(uuid, uuid, uuid) to authenticated, service_role;

-- The same ways for the GM, and `living`: [{ actor_id, ref }], who lives how. Null while no way is in play: the GM's own
-- copy of the setting has the ways that are switched off (readLifestyles).
create function public.lifestyles_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  ways jsonb;
begin
  if not private.is_gm(campaign) then
    return null;
  end if;
  ways := private.ways_to_read(campaign);
  return case when ways is not null then jsonb_build_object('ways', ways, 'living', coalesce((
    select jsonb_agg(jsonb_build_object('actor_id', a.id, 'ref', l.value -> 'ref') order by a.created_at, a.id)
    from jsonb_each(private.lifestyles_now(campaign)) l join public.actors a on a.id = l.key::uuid
    where a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ), '[]'::jsonb)) end;
end;
$$;
revoke execute on function public.lifestyles_for_gm(uuid) from public, anon;
grant execute on function public.lifestyles_for_gm(uuid) to authenticated, service_role;

-- Each day of living that is due now, for the notice, beside public.town_nights_due and read by the same people:
-- [{ actor_id, day_id, name, price, dusk, room }]. `room`: the name of the room that goes with it at that dusk; else null.
create function public.lifestyle_days_due(campaign uuid, as_player uuid default null) returns jsonb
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
    select jsonb_agg(jsonb_build_object('actor_id', a.id, 'day_id', d.id, 'name', d.name, 'price', d.price, 'dusk', private.next_dawn_or_dusk(campaign, d.at_seconds, 'dusk'),
      'room', (select r.name from public.town_rooms r where r.id = d.room_id and r.ended_by is null and not r.undone)) order by a.created_at, a.id)
    from public.actors a cross join lateral private.lifestyle_day_due(a.id) d
    where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
      and ((gm and as_player is null) or (a.owner_type = 'user' and a.owner_user_id = reader))
      and (select w.town from private.town_where(campaign, a.id) w) = d.town_id
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.lifestyle_days_due(uuid, uuid) from public, anon;
grant execute on function public.lifestyle_days_due(uuid, uuid) to authenticated, service_role;

-- 6. Rooms while a way counts ---------------------------------------------------------------------------------------------------

-- As there, and `free` on each room and on `mine`: their way of living pays for it.
-- builds on: public.town_inn_for_players from 20270102000550_town_2270_share_room.sql
create or replace function public.town_inn_for_players(campaign uuid, who uuid, entry_key text, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  spot text;
  called text;
  inn jsonb;
  lives text;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select w.spot into spot from private.town_where(campaign, who) w;
  if spot is null or spot is distinct from entry_key then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  select n.name into called from private.town_names_to(tw, reader) n where n.entry_key = town_inn_for_players.entry_key and n.listed limit 1;
  if called is null then
    return null;
  end if;
  inn := private.town_inn(tw, entry_key);
  if inn is null then
    return null;
  end if;
  lives := private.lifestyles_now(campaign) -> who::text ->> 'quality';
  return (
    select jsonb_object_agg(k.part, coalesce((
      select jsonb_agg(jsonb_build_object('ref', r.value -> 'ref', 'item', case when r.value -> 'face' = 'null'::jsonb then r.value -> 'item' end,
        'name', r.value -> 'name', 'note', r.value -> 'note', 'per', r.value -> 'per', 'price', r.value -> 'price', 'sleeps', r.value -> 'sleeps')
        || case when k.part = 'rooms' then jsonb_build_object('free', private.lifestyle_covers(lives, r.value ->> 'quality')) else '{}'::jsonb end order by r.at)
      from jsonb_array_elements(inn -> k.part) with ordinality r(value, at) where private.inn_row_open(r.value)
    ), '[]'::jsonb))
    from (values ('rooms'), ('food')) k(part)
  ) || jsonb_build_object('name', called, 'pay', to_jsonb(private.lodging_pay(campaign)), 'mine', (
    select jsonb_build_object('id', t.id, 'here', t.town_id = tw.id and private.town_key_now(tw, t.inn) = entry_key, 'ref', t.room, 'name', t.name,
      'pay', t.pay, 'price', t.price, 'nights_ahead', t.nights_ahead, 'nights_slept', t.nights_slept,
      'free', t.pay <> 'inAdvance' and private.lifestyle_covers(lives, t.quality), 'sharers', to_jsonb(private.room_sharers(t.id)))
    from public.town_rooms t where t.actor_id = who and t.ended_by is null and not t.undone
  ), 'shared', (
    -- How it is paid, the sum and the nights are not here (L9). The words of a room at an inn that is not named to them
    -- are not here either.
    select jsonb_build_object('id', t.id, 'here', n.here, 'ref', case when n.told then t.room end, 'name', case when n.told then t.name end,
      'payer', t.actor_id, 'sharers', to_jsonb(array_remove(private.room_sharers(t.id), who)))
    from public.town_room_shares s
    join public.town_rooms t on t.id = s.room_id and t.ended_by is null and not t.undone
    join public.places p on p.id = t.town_id
    cross join lateral (select private.town_key_now(p, t.inn) as at) k
    cross join lateral (select t.town_id = tw.id and k.at = entry_key as here,
      exists (select 1 from private.town_names_to(p, reader) l where l.entry_key = k.at and l.listed) as told) n
    where s.actor_id = who and s.ended_by is null and not s.undone
  ));
end;
$$;

-- As there, and: the room's quality is kept, and a room that the way of living covers takes no coin, whatever the way to pay.
-- no-canary: its only answer is the id of the character's own row.
-- builds on: public.take_town_room from 20270102000550_town_2270_share_room.sql
create or replace function public.take_town_room(campaign uuid, actor uuid, entry_key text, room text, pay_way text, seen_price jsonb, nights integer default 0) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors;
  made uuid;
  picked record;
  ahead integer := case when pay_way = 'inAdvance' then nights else 0 end;
  -- How it is kept: a free room is never paid ahead.
  kept text := pay_way;
  free boolean;
  now_seconds bigint;
  had public.town_rooms;
begin
  guest := private.inn_guest(campaign, actor);
  made := private.made_by_request('town_rooms');
  if made is not null then
    return made;
  end if;
  if pay_way is null or not pay_way = any (private.lodging_pay(campaign)) then
    raise exception 'A room isn''t paid that way here.';
  elsif pay_way = 'inAdvance' and (nights is null or nights not between 1 and 99) then
    raise exception 'You can pay for 1 to 99 nights at a time.';
  end if;
  select * into picked from private.inn_row_for(campaign, actor, entry_key, 'rooms', room);
  -- The purse before the pick is read: a pick of the same moment is done, or waits.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = take_town_room.actor));
  free := private.lifestyle_covers(private.lifestyles_now(campaign) -> actor::text ->> 'quality', picked.line ->> 'quality');
  if free and pay_way = 'inAdvance' then
    kept := 'byDay';
    ahead := 0;
  end if;
  perform private.pay_service(actor, 'lodging.takeRoom', picked.line -> 'price', seen_price, ahead,
    jsonb_build_object('name', left(picked.line ->> 'name', 120), 'pay', kept) || case when free then '{"free": true}'::jsonb else '{}'::jsonb end);
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = take_town_room.campaign;
  -- Until none is live: an Undo that this waited for may have opened the one before.
  loop
    select * into had from public.town_rooms t where t.actor_id = take_town_room.actor and t.ended_by is null and not t.undone;
    exit when had.id is null;
    if had.town_id = picked.town and had.inn = entry_key and had.room = take_town_room.room and (had.pay = kept or had.pay = 'inAdvance') then
      raise exception '% has that room already. You paid nothing.', guest.name;
    end if;
    update public.town_rooms t set ended_by = 'another', ended_seconds = coalesce(now_seconds, 0) where t.id = had.id and t.ended_by is null and not t.undone;
  end loop;
  insert into public.town_rooms (campaign_id, actor_id, town_id, inn, room, name, price, pay, nights_ahead, taken_seconds, quality)
  values (campaign, actor, picked.town, entry_key, room, left(picked.line ->> 'name', 200), picked.line -> 'price', kept, ahead, coalesce(now_seconds, 0),
    case when picked.line ->> 'quality' in ('poor', 'common', 'fancy') then picked.line ->> 'quality' end)
  returning id into made;
  -- They sleep in their own room from now on: a room that they shared is not theirs any more.
  perform private.lock_shares(campaign);
  perform private.end_share_of(actor, made);
  perform private.end_coin_action();
  return made;
end;
$$;
